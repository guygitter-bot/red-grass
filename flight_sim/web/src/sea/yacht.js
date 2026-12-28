// הפיזיקה של היאכטה: מנוע ומדחף, הגה, שדרית, רוח על הגוף, מפרשים והטיה. פונקציות טהורות.
// h = כיוון החרטום (רדיאנים, 0 = z-, עם השעון) · u = קדימה · v = הצידה לימין · r = קצב פנייה
import { clamp, lerp } from '../lib/geo.js';
import { height } from './waves.js';

export const KN = 0.514444;
export const LEN = 12.4;
export const BEAM = 4;
const M = 9500;
const MU = 10400;
const MV = 16500;
const IZ = 118000;
export const REEF = [1, 0.66, 0.36];
const D = Math.PI / 180;
export const wrap = (a) => {
  const q = (a + Math.PI) % (2 * Math.PI);
  return (q < 0 ? q + 2 * Math.PI : q) - Math.PI;
};

export function newBoat(o = {}) {
  return {
    x: 0, z: 0, h: 0, u: 0, v: 0, r: 0,
    y: 0, vy: 0, pitch: 0, vp: 0, roll: 0, vr: 0, heel: 0,
    eng: 0, rpm: 0, rud: 0, hoist: 0, torn: false, boom: 0.2, side: 1, luff: 0, heavy: 0, aw: 0, awa: 0, power: 0,
    fend: { l: false, r: false, b: false }, tied: false, ...o,
  };
}
/** wheel -1..1 · lever -1..1 · sails למעלה / למטה · reef 0..2 · trim 0 (הדוק) .. 1 (פתוח) · auto = כיוון מפרשים אוטומטי · bow = מדחף חרטום · keep = הגה אוטומטי (כיוון או null) */
export const newCtl = () => ({ wheel: 0, lever: 0, sails: false, reef: 0, trim: 0.4, auto: true, bow: 0, keep: null });

/** הרוח שמרגישים על הסיפון: עוצמה, וזווית מהחרטום (חיובי = מימין) */
export function apparent(b, wind) {
  const ax = -Math.sin(wind.from) * wind.v;
  const az = Math.cos(wind.from) * wind.v;
  const fx = Math.sin(b.h);
  const fz = -Math.cos(b.h);
  const rx = ax - (b.u * fx + b.v * -fz);
  const rz = az - (b.u * fz + b.v * fx);
  const f = rx * fx + rz * fz;
  const s = rx * -fz + rz * fx;
  return { v: Math.hypot(rx, rz), a: Math.atan2(-s, -f), f, s };
}
/** זווית המנור הטובה ביותר לזווית הרוח */
export const bestBoom = (a) => clamp(Math.abs(a) - 19 * D, 7 * D, 82 * D);

function sail(b, c, w, dt) {
  const up = (c.sails && !b.torn ? 1 : 0) - b.hoist;
  b.hoist = clamp(b.hoist + clamp(up, -dt / 5, dt / 7), 0, 1);
  const want = c.auto ? bestBoom(w.a) : lerp(7 * D, 82 * D, c.trim);
  const side = w.a >= 0 ? 1 : -1;
  b.gybe = false;
  if (side !== b.side && Math.abs(w.a) > 4 * D && Math.abs(w.a) < 176 * D) {
    b.gybe = b.hoist > 0.5 && Math.abs(w.a) > 120 * D && w.v > 6;
    b.side = side;
    b.boom = -b.boom * 0.9; // המנור עובר צד ומתחיל להיפתח מהצד השני
  }
  b.boom += clamp(want - b.boom, -1.6 * dt, 1.6 * dt);
  const al = Math.abs(w.a) - Math.max(b.boom, 0);
  b.luff += (clamp(1 - al / (9 * D), 0, 1) - b.luff) * Math.min(1, dt * 4);
  if (b.hoist < 0.02) {
    b.power = 0;
    return { X: 0, Y: 0 };
  }
  const area = 78 * REEF[c.reef] * b.hoist;
  const q = 0.6 * area * w.v * w.v * Math.cos(b.heel) ** 2;
  const cl = al <= 0 ? 0 : 1.42 * Math.sin(Math.min(al * 2.6, Math.PI / 2)) * Math.max(0, Math.cos(Math.max(0, al - 26 * D)));
  const cd = 0.09 + 1.2 * Math.sin(Math.max(0, al)) ** 2;
  const s = Math.sin(Math.abs(w.a));
  const k = Math.cos(w.a);
  const X = q * (cl * s - cd * k);
  b.power = clamp(X / 5200, 0, 1.4);
  return { X, Y: -side * q * (cl * k + cd * s) };
}

/** צעד אחד. sea = גלים (waves.js), ease = עזרה בעגינה: רוח חלשה יותר על הגוף ופחות החלקה */
export function stepBoat(b, c, wind, sea, dt, { ease = false } = {}) {
  if (c.keep !== null && !b.tied) c.wheel = clamp(wrap(c.keep - b.h) * 2.4 - b.r * 4.2, -1, 1) * (b.u < -0.2 ? -1 : 1);
  b.rud += clamp(c.wheel - b.rud, -1.5 * dt, 1.5 * dt);
  b.eng += (c.lever - b.eng) * Math.min(1, dt * 1.5);
  if (Math.abs(b.eng) < 0.004) b.eng = 0;
  b.rpm = 850 + Math.abs(b.eng) * 1950;
  const w = apparent(b, wind);
  b.aw = w.v;
  b.awa = w.a;
  const S = sail(b, c, w, dt);
  // המדחף: קדימה חזק, אחורה חלש ומושך את הירכתיים שמאלה
  const slip = clamp(1 - (b.u * Math.sign(b.eng || 1)) / 6.2, 0, 1.25);
  const T = b.eng * (b.eng > 0 ? 5600 : 3700) * slip;
  const walk = b.eng < 0 ? -T * 0.13 * clamp(1 + b.u / 2.2, 0.15, 1) : 0;
  // ההגה עובד רק כשמים זורמים עליו: מהמהירות, או מהזרם של המדחף
  const U = b.u + (b.eng > 0 ? 2.5 * b.eng * clamp(1 - b.u / 6, 0, 1) : 0);
  const de = b.rud * 34 * D;
  const F = 410 * U * Math.abs(U) * Math.sin(2 * de) * 0.98;
  const wk = (ease ? 0.4 : 1) * 13.5;
  const Wx = wk * 0.38 * w.f * w.v;
  const Wy = wk * w.s * w.v;
  const over = Math.max(0, Math.abs(b.u) - 3.9);
  const X = T + S.X + Wx - 70 * b.u - 165 * b.u * Math.abs(b.u) - 1900 * over * over * Math.sign(b.u) - 60 * Math.abs(F * de) * 0.01 * Math.sign(b.u);
  const Y = S.Y + Wy - F - walk + c.bow * 1000 - (ease ? 1500 : 500) * b.v - 6600 * Math.abs(b.u) * b.v - 7000 * b.v * Math.abs(b.v);
  const Nz = F * 5.2 + walk * 5 + c.bow * 1000 * 4.9 + Wy * 0.55 + S.Y * -0.22 * Math.sin(Math.abs(b.heel)) * 2
    - (15000 + 46000 * Math.abs(b.u)) * b.r - 160000 * b.r * Math.abs(b.r);
  if (b.tied) {
    b.u *= Math.exp(-dt * 3);
    b.v *= Math.exp(-dt * 3);
    b.r *= Math.exp(-dt * 3);
  } else {
    const du = (X + M * b.v * b.r) / MU;
    const dv = (Y - M * b.u * b.r) / MV;
    b.u += du * dt;
    b.v += dv * dt;
    b.r += (Nz / IZ) * dt;
  }
  const sh = Math.sin(b.h);
  const ch = Math.cos(b.h);
  // על הגלים: דוגמים את הים מתחת לחרטום, לירכתיים ולצדדים
  const at = (f, s) => height(sea, b.x + sh * f + ch * s, b.z - ch * f + sh * s);
  const bow = at(4.6, 0);
  const st = at(-4.6, 0);
  const rt = at(0, 1.8);
  const lf = at(0, -1.8);
  const slope = (bow - st) / 9.2;
  const lean = (lf - rt) / 3.6; // חיובי = נטייה לימין
  if (!b.tied) {
    b.u -= 1.15 * slope * dt * 4.2;
    b.r += clamp(((at(4.6, 1.2) - at(4.6, -1.2)) - (at(-4.6, 1.2) - at(-4.6, -1.2))) * -0.1, -0.12, 0.12) * dt;
  }
  b.x += (b.u * sh + b.v * ch) * dt;
  b.z += (-b.u * ch + b.v * sh) * dt;
  b.h = wrap(b.h + b.r * dt);
  const heelTo = clamp((S.Y * 7.4 + Wy * 2.2) / (M * 9.81 * 1.18), -1.05, 1.05);
  b.heel += (heelTo - b.heel) * Math.min(1, dt * 1.3);
  const spring = (p, vel, to, k, d) => {
    b[vel] += ((to - b[p]) * k - b[vel] * d) * dt;
    b[p] += b[vel] * dt;
  };
  spring('y', 'vy', (bow + st + rt + lf) / 4, 26, 7);
  spring('pitch', 'vp', Math.atan(slope) + clamp(b.u * 0.004, 0, 0.02), 13, 4.6);
  spring('roll', 'vr', b.heel + lean * 0.55 + b.r * b.u * 0.09, 7, 2.6);
  // יותר מדי מפרש ברוח חזקה: אחרי כמה שניות המפרש נקרע
  const load = b.hoist * REEF[c.reef] * w.v * w.v;
  b.heavy = clamp(b.heavy + (load > 118 ? dt * (load / 118) : -dt * 1.5), 0, 16);
  if (b.heavy >= 15 && !b.torn) {
    b.torn = true;
    c.sails = false;
    b.tore = true;
  }
}

/** קו המתאר של הסיפון: [קדימה, ימינה]. הראשון הוא החרטום */
export const HULL = (() => {
  const half = [[6.2, 0.05], [5.5, 0.62], [4.5, 1.18], [3.2, 1.62], [1.8, 1.9], [0.4, 2], [-1.1, 2], [-2.6, 1.96], [-4.1, 1.86], [-5.4, 1.74], [-6.2, 1.62]];
  return [...half, [-6.2, 0.55], ...half.slice(1).map(([f, s]) => [f, -s]), [-6.2, -0.55]];
})();
export const toWorld = (b, f, s) => ({ x: b.x + Math.sin(b.h) * f + Math.cos(b.h) * s, z: b.z - Math.cos(b.h) * f + Math.sin(b.h) * s });
export const speedKn = (b) => Math.hypot(b.u, b.v) / KN;
