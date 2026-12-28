// הפיזיקה של הטיסה, בלי ציור: עילוי, גרר, דחף וכובד, הזדקרות, ריצה על המסלול, נחיתה והתרסקות.
// המקל מבקש עומס (g) וגלגול כמו במטוס "טוס על חוט": מקל באמצע = המטוס שומר על הכיוון.
// חרטום = ‎-z, למעלה = ‎+y, ימין = ‎+x
import { clamp, lerp } from './geo.js';
import { heliStep, lookAhead } from './heli.js';

const G = 9.81;
const STEP = 1 / 120;
export const rho = (h) => 1.225 * Math.exp(-Math.max(-450, h) / 9200);
export const MACH = 340;

export const rot = (q, x, y, z) => {
  const [a, b, c, w] = q;
  const tx = 2 * (b * z - c * y);
  const ty = 2 * (c * x - a * z);
  const tz = 2 * (a * y - b * x);
  return [x + w * tx + b * tz - c * ty, y + w * ty + c * tx - a * tz, z + w * tz + a * ty - b * tx];
};
const unrot = (q, x, y, z) => rot([-q[0], -q[1], -q[2], q[3]], x, y, z);
const mul = (a, b) => [
  a[3] * b[0] + a[0] * b[3] + a[1] * b[2] - a[2] * b[1],
  a[3] * b[1] - a[0] * b[2] + a[1] * b[3] + a[2] * b[0],
  a[3] * b[2] + a[0] * b[1] - a[1] * b[0] + a[2] * b[3],
  a[3] * b[3] - a[0] * b[0] - a[1] * b[1] - a[2] * b[2],
];
/** כיוון (0 = צפון, עם השעון), עלרוד וגלגול (חיובי = ימינה) ל-quaternion */
export function fromAngles(hdg, pitch = 0, bank = 0) {
  const s = (a) => Math.sin(a / 2);
  const c = (a) => Math.cos(a / 2);
  return mul(mul([0, s(-hdg), 0, c(-hdg)], [s(pitch), 0, 0, c(pitch)]), [0, 0, s(-bank), c(-bank)]);
}
export function angles(q) {
  const f = rot(q, 0, 0, -1);
  const r = rot(q, 1, 0, 0);
  const u = rot(q, 0, 1, 0);
  return { hdg: (Math.atan2(f[0], -f[2]) + Math.PI * 2) % (Math.PI * 2), pitch: Math.asin(clamp(f[1], -1, 1)), bank: Math.atan2(-r[1], u[1]) };
}

export function newState(plane, { x, y, z, hdg, ground = false }) {
  const h = (hdg * Math.PI) / 180;
  const v = ground ? 0 : plane.vStart;
  return {
    plane, x, y: ground ? y + plane.gear : y, z, q: fromAngles(h, ground ? 0 : 0.02), vx: Math.sin(h) * v, vy: 0, vz: -Math.cos(h) * v,
    throttle: plane.heli ? 0.5 : ground ? 0 : 0.62, want: v, ahead: -1e9, skim: false, ab: 0, alpha: 0, beta: 0, g: 1, speed: v, onGround: ground, gear: ground || plane.fixed ? 1 : 0, flaps: ground && !plane.heli ? 1 : 0, brake: 0,
    wp: 0, wr: 0, wy: 0, spin: null, stall: false, crashed: null, why: null, landed: false, flew: !ground, time: 0, acc: 0, agl: 0, vs: 0,
  };
}

/** גלגול שלם: כמה מהר, וכמה גובה צריך מתחת. הכבדים מתגלגלים כאן מהר יותר מהמציאות, אחרת הם נופלים באמצע */
export const spinRate = (p) => clamp(p.roll, 1.5, 3.2);
export const spinRoom = (p) => (p.nmax > 5 ? 100 : p.span < 12 ? 130 : 230);
/** מתחיל גלגול שלם (dir: ‎1 ימינה, ‎-1 שמאלה). מחזיר null, או את הסיבה שאי אפשר: ground / low / slow */
export function startSpin(s, dir) {
  if (s.crashed || s.onGround) return 'ground';
  if (s.spin) return null;
  if (s.agl < spinRoom(s.plane)) return 'low';
  if (s.stall || s.speed < s.plane.vRot * 1.6) return 'slow';
  const d = dir < 0 ? -1 : 1;
  s.spin = { d, left: Math.PI * 2 - d * angles(s.q).bank, vy: clamp(s.vy, -4, 12) };
  return null;
}

/** דחף בניוטון. לבוכנה / טורבו־פרופ ההספק קבוע, לכן הדחף יורד עם המהירות */
export function thrust(p, throttle, ab, v, y) {
  const d = rho(y) / 1.225;
  if (p.prop) return Math.min(p.T, p.prop / Math.max(v, 12)) * throttle * d;
  return (p.T * throttle * (0.92 + 0.08 * Math.min(1, v / 200)) + (p.ab ? (p.ab - p.T) * ab : 0)) * d ** 0.75;
}

export function drag0(p, v, flaps, gear, brake) {
  const m = v / MACH;
  const wave = p.ab ? 1 + 2.1 * clamp((m - 0.88) / 0.22, 0, 1) - 0.9 * clamp((m - 1.15) / 0.6, 0, 1) : 1 + 14 * Math.max(0, m - 0.74);
  return p.cd0 * wave + flaps * 0.022 + (p.fixed ? 0 : gear * 0.018) + brake * 0.055;
}

/** ctl: pitch (חיובי = למעלה), roll (חיובי = ימינה), yaw, throttle 0..1, ab, brake, gear, assist, solid=false → בלי התרסקות
    world: ground(x, z) → { h, water, flat, runway } · hit(x, y, z) → שם המכשול או null */
export function advance(s, ctl, dt, world) {
  s.acc = Math.min(s.acc + dt, 0.12);
  if (s.plane.heli) s.ahead = ctl.assist && !s.onGround ? lookAhead(s, world) : -1e9;
  else if (ctl.low && ctl.assist && !s.onGround) {
    // משימות נמוכות: מסתכלים על הקרקע שלפנינו, כדי להתחיל לעלות לפני ההר
    s.rise = -99;
    for (let t = 1; t <= 8; t += 1) s.rise = Math.max(s.rise, (world.ground(s.x + s.vx * t, s.z + s.vz * t).h + (s.plane.sea ? 1 : 5) - s.y + s.plane.gear) / t);
  }
  while (s.acc >= STEP && !s.crashed) {
    s.acc -= STEP;
    (s.plane.heli ? heliStep : step)(s, ctl, STEP, world);
  }
  return s;
}

function step(s, c, dt, world) {
  const p = s.plane;
  s.time += dt;
  s.throttle += clamp(c.throttle - s.throttle, -dt * 0.9, dt * 0.55);
  s.ab += clamp((c.ab && p.ab && s.throttle > 0.9 ? 1 : 0) - s.ab, -dt * 3, dt * 1.6);
  s.brake += clamp((c.brake || c.slow ? 1 : 0) - s.brake, -dt * 2.5, dt * 2.5);
  if (!p.fixed) s.gear += clamp((c.gear ? 1 : 0) - s.gear, -dt * 0.35, dt * 0.35);
  const V = Math.max(0.01, Math.hypot(s.vx, s.vy, s.vz));
  const vStall = p.vRot * 0.92;
  s.flaps += clamp(clamp((vStall * 1.75 - V) / (vStall * 0.55), 0, 1) - s.flaps, -dt * 0.35, dt * 0.35);
  const q = 0.5 * rho(s.y) * V * V;
  const f = rot(s.q, 0, 0, -1);
  const r = rot(s.q, 1, 0, 0);
  const u = rot(s.q, 0, 1, 0);
  const bv = unrot(s.q, s.vx, s.vy, s.vz);
  const slow = V < 3;
  s.alpha = slow ? 0 : Math.atan2(-bv[1], -bv[2]);
  s.beta = slow ? 0 : Math.asin(clamp(bv[0] / V, -1, 1));
  // עילוי: ישר עד זווית ההזדקרות, ואחריה נופל
  const clMax = p.cl0 + p.cla * p.amax + p.flaps * s.flaps;
  let cl = p.cl0 + p.cla * s.alpha + p.flaps * s.flaps;
  const over = Math.abs(s.alpha) - p.amax;
  if (over > 0) cl = Math.sign(cl) * Math.max(0.35, Math.min(Math.abs(cl), clMax) - over * 5);
  s.stall = !s.onGround && s.alpha > p.amax * 0.94 && V < p.vStart;
  const L = q * p.S * cl;
  const cd = drag0(p, V, s.flaps, s.gear, s.brake) + p.k * cl * cl + (over > 0 ? over * 1.8 : 0);
  const Dg = q * p.S * cd;
  const T = thrust(p, s.throttle, s.ab, V, s.y);
  const vh = slow ? f : [s.vx / V, s.vy / V, s.vz / V];
  // כיוון העילוי: מאונך למהירות, במישור המטוס
  let lx = r[1] * vh[2] - r[2] * vh[1];
  let ly = r[2] * vh[0] - r[0] * vh[2];
  let lz = r[0] * vh[1] - r[1] * vh[0];
  const ln = Math.hypot(lx, ly, lz) || 1;
  lx /= ln;
  ly /= ln;
  lz /= ln;
  const side = -q * p.S * 1.1 * s.beta;
  const ax = (L * lx - Dg * vh[0] + T * f[0] + side * r[0]) / p.m;
  let ay = (L * ly - Dg * vh[1] + T * f[1] + side * r[1]) / p.m - G;
  const az = (L * lz - Dg * vh[2] + T * f[2] + side * r[2]) / p.m;
  s.g = (ax * u[0] + (ay + G) * u[1] + az * u[2]) / G;

  const gr = world.ground(s.x, s.z);
  const auth = clamp((V / (vStall * 1.25)) ** 2, 0.04, 1);
  const bank = Math.atan2(-r[1], u[1]);
  const pitch = Math.asin(clamp(f[1], -1, 1));

  if (s.onGround) {
    // ריצה על הקרקע: היגוי בגלגל האף, והחרטום עולה רק אחרי מהירות ההמראה
    const want = c.pitch > 0.05 && V > p.vRot * 0.86 ? 0.17 * c.pitch : 0;
    const np = lerp(pitch, want, 1 - Math.exp(-dt * 1.7));
    const hdg = Math.atan2(f[0], -f[2]) + clamp(c.yaw + c.roll, -1, 1) * dt * clamp(14 / Math.max(V, 8), 0.02, 0.6) * Math.min(1, V / 4);
    s.q = fromAngles(hdg, np, bank * Math.exp(-dt * 6));
    const nf = [Math.sin(hdg), -Math.cos(hdg)];
    // בבלימה נפתחים מעצורי האוויר, והמשקל עובר מהכנפיים לגלגלים
    const stop = c.brake || c.throttle < 0.03;
    const load = Math.max(0, p.m * G - L * ly * (stop ? 0.25 : 1) - T * f[1]);
    // מחוץ למסלול האדמה הרכה בולמת. בלי עזרה זו התרסקות כבר במהירות נמוכה
    const wild = !gr.runway && !gr.flat;
    const mu = wild ? 0.5 : stop ? 0.38 : 0.02;
    let v = s.vx * nf[0] + s.vz * nf[1];
    const push = ax * nf[0] + az * nf[1];
    v += push * dt;
    v -= Math.sign(v) * Math.min(Math.abs(v), ((mu * load) / p.m) * dt);
    s.vx = nf[0] * v;
    s.vz = nf[1] * v;
    s.vy = ay > 0 ? s.vy + ay * dt : 0;
    s.wr = 0;
    s.wp = 0;
    if (V > p.vRot * 0.9) s.flew = s.flew || ay > 0;
    if (wild && V > (c.assist ? 40 : 14) && c.solid !== false) {
      s.crashed = 'ground';
      s.why = 'off';
    }
  } else {
    // עומס מבוקש ← זווית התקפה מבוקשת ← קצב עלרוד
    const cosG = Math.sqrt(Math.max(0, 1 - vh[1] * vh[1]));
    const hold = c.assist && Math.abs(bank) < 1.4 ? cosG / Math.max(0.2, Math.cos(bank)) : u[1] * cosG;
    let n = clamp(hold, p.nmin, p.nmax) + (c.pitch > 0 ? c.pitch * (p.nmax - 1) : c.pitch * (1 - p.nmin));
    // עזרת ייצוב: לא מתהפכים ולא צוללים ישר למטה
    if (c.assist && pitch > 0.9 && c.pitch > 0) n = Math.min(n, hold - (pitch - 0.9) * 4);
    if (c.assist && pitch < -0.85 && c.pitch < 0) n = Math.max(n, hold + (-0.85 - pitch) * 4);
    // ריכוך לפני נגיעה: מעל מסלול או שטח ישר, עם גלגלים בחוץ, הירידה נבלמת לבד ככל שמתקרבים
    const above = s.y - p.gear - gr.h;
    const sea = Boolean(p.sea && gr.water && !c.gear); // מטוס הכיבוי יורד על המים כדי לשאוב
    const cushion = c.assist && !s.spin && above < 90 && (sea || (!c.low && (s.gear > 0.5 || c.gear) && !gr.water && (gr.runway || gr.flat)));
    if (cushion) {
      const sink = -(1.1 + 0.2 * Math.max(0, above));
      if (s.vy < sink) n = Math.max(n, hold + (sink - s.vy) * 0.35);
    }
    // ריסוס: טסים מטרים ספורים מעל השדה, והעזרה לא נותנת לגעת בו
    if (c.low && c.assist && !sea) {
      const sink = Math.max(-0.3 * (above - 4), Math.min(14, s.rise ?? -99));
      if (s.vy < sink) n = Math.max(n, hold + (sink - s.vy) * 0.35);
    }
    // בזמן גלגול שלם העומס רק שומר על הגובה: למעלה כשהמטוס ישר, ולמטה כשהוא הפוך
    if (s.spin) n = clamp((1 + (s.spin.vy - s.vy) * 0.25) * u[1] * (p.nmax > 5 ? 1.7 : 2.2), p.nmin, p.nmax);
    n = clamp(n, p.nmin, p.nmax);
    const aCmd = clamp(((n * p.m * G) / Math.max(q * p.S, 1) - p.cl0 - p.flaps * s.flaps) / p.cla, -p.amax * 0.5, p.amax);
    const pathUp = (ax * lx + ay * ly + az * lz) / Math.max(V, 15);
    const pathR = (ax * r[0] + ay * r[1] + az * r[2]) / Math.max(V, 15);
    const maxW = p.nmax > 5 ? 1.1 : 0.45;
    s.wp += (clamp((aCmd - s.alpha) * 3.2 + pathUp, -maxW, maxW) * clamp(auth * 1.6, 0, 1) - 0.35 * (1 - auth) - s.wp) * (1 - Math.exp(-dt * 7));
    let wr;
    if (s.spin) wr = s.spin.d * Math.min(spinRate(p), 0.35 + s.spin.left * 2.5);
    else if (c.assist) wr = clamp((c.roll * (cushion ? clamp(above / 25, 0.12, 1) : c.low ? clamp(above / 32, 0.25, 1) : 1) * p.bank * (Math.PI / 180) - bank) * 2.4, -p.roll, p.roll);
    else wr = c.roll * p.roll;
    s.wr += (wr * (s.spin ? 1 : auth) - s.wr) * (1 - Math.exp(-dt * (p.nmax > 5 ? 8 : 4)));
    if (s.spin) {
      s.spin.left -= s.spin.d * s.wr * dt;
      if (s.spin.left <= 0.02) {
        s.spin = null;
        s.wr *= 0.3;
      }
    }
    s.wy += (pathR + s.beta * 1.6 + c.yaw * 0.18 * auth - s.wy) * (1 - Math.exp(-dt * 6));
    const h = dt / 2;
    const dq = [s.wp * h, -s.wy * h, -s.wr * h, 1];
    const k = Math.hypot(...dq);
    s.q = mul(s.q, dq.map((e) => e / k));
    s.vx += ax * dt;
    s.vy += ay * dt;
    s.vz += az * dt;
  }
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.z += s.vz * dt;
  s.speed = Math.hypot(s.vx, s.vy, s.vz);
  s.vs = s.vy;
  s.agl = s.y - p.gear - gr.h;

  const low = s.y - (s.gear > 0.8 ? p.gear : p.gear * 0.35);
  s.skim = false;
  if (low <= gr.h && p.sea && gr.water && !s.onGround && Math.abs(bank) < 0.5 && s.vy > -7.5 && pitch > -0.2) {
    // מחליקים על המים כמו סירה
    s.skim = true;
    s.vy = Math.max(0, s.vy);
    const k = Math.exp(-dt * (0.03 + (s.speed < p.vRot ? 0.05 : 0)));
    s.vx *= k;
    s.vz *= k;
    s.q = fromAngles(Math.atan2(f[0], -f[2]) + c.roll * dt * 0.25, lerp(pitch, 0.05 + 0.12 * Math.max(0, c.pitch), 1 - Math.exp(-dt * 3)), bank * Math.exp(-dt * 4));
    s.y = gr.h + (s.y - low);
  } else if (low <= gr.h) {
    if (!s.onGround) {
      const easy = c.assist ? 1.4 : 1;
      s.why = gr.water ? 'water' : !gr.runway && !gr.flat ? 'rough' : s.gear <= 0.8 ? 'gear' : Math.abs(bank) >= 0.45 ? 'bank' : s.vy <= -5.2 * easy ? 'sink' : pitch <= -0.12 * easy ? 'nose' : null;
      if (!s.why) {
        s.onGround = true;
        s.spin = null;
        s.landed = s.flew;
      } else if (c.solid === false) {
        s.vy = Math.abs(s.vy) * 0.3 + 6;
        s.q = fromAngles(Math.atan2(f[0], -f[2]), Math.max(pitch, 0.12), bank * 0.5);
      } else s.crashed = gr.water ? 'water' : 'ground';
    }
    s.y = gr.h + (s.y - low);
  } else if (s.onGround && low > gr.h + 0.25) {
    // בור קטן בדרך: ממשיכים להתגלגל; עלייה אמיתית: באוויר
    if (s.vy > 0.4 || low > gr.h + 2) {
      s.onGround = false;
      s.flew = true;
    } else s.y = gr.h + p.gear;
  } else if (s.onGround && ay <= 0) s.y = gr.h + p.gear;
  if (!s.onGround && !s.crashed) {
    const w = world.hit?.(s.x, s.y, s.z);
    if (w) {
      if (c.solid === false) s.y += 60 * dt;
      else s.crashed = 'building';
    }
  }
}
