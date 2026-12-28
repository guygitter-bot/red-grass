// הפיזיקה של המסוקים: טיסה "כמו רחפן". המקל קובע מהירות ופנייה, והידית השמאלית – לעלות ולרדת (באמצע = שומרים על הגובה).
import { angles, fromAngles } from './flight.js';
import { clamp, lerp } from './geo.js';

const G = 9.81;
const HOVER = 5; // מתחת למהירות הזו, מקל חופשי = עוצרים באוויר

export const climbOf = (thr) => {
  const t = clamp((thr - 0.5) * 2, -1, 1);
  return Math.abs(t) < 0.1 ? 0 : (t - Math.sign(t) * 0.1) / 0.9;
};
/** גובה הקרקע (או הסיפון) הכי גבוה ב-3.5 השניות הבאות, כדי לעלות לבד מעל גבעות */
export function lookAhead(s, world) {
  if (s.speed < 12) return -1e9;
  let h = -1e9;
  for (let t = 0.5; t <= 3.6; t += 0.6) h = Math.max(h, world.ground(s.x + s.vx * t, s.z + s.vz * t).h);
  return h;
}

/** צעד אחד. s.want = המהירות קדימה שהטייס ביקש; היא נשמרת כשעוזבים את המקל */
export function heliStep(s, c, dt, world) {
  const p = s.plane;
  s.time += dt;
  s.throttle += clamp(c.throttle - s.throttle, -dt * 3, dt * 3);
  s.brake += clamp((c.brake ? 1 : 0) - s.brake, -dt * 2.5, dt * 2.5);
  const gr = world.ground(s.x, s.z);
  const a = angles(s.q);
  const f = [Math.sin(a.hdg), -Math.cos(a.hdg)];
  const fwd = s.vx * f[0] + s.vz * f[1];
  const side = s.vx * -f[1] + s.vz * f[0];
  const up = climbOf(s.throttle);
  s.alpha = 0;
  s.beta = 0;
  s.stall = false;
  if (s.onGround) {
    s.want = 0;
    const k = Math.exp(-dt * 2.2);
    s.vx *= k;
    s.vz *= k;
    s.vy = 0;
    s.g = 1;
    s.q = fromAngles(a.hdg, a.pitch * Math.exp(-dt * 5), a.bank * Math.exp(-dt * 5));
    if (up > 0.12) {
      s.onGround = false;
      s.flew = true;
      s.vy = 0.8;
    }
  } else {
    if (c.brake) s.want += clamp(-s.want, -dt * 11, dt * 11);
    else if (Math.abs(c.pitch) > 0.04) s.want += c.pitch * dt * (c.pitch * s.want < 0 ? 15 : 10);
    else if (Math.abs(s.want) < HOVER) s.want *= Math.exp(-dt * 2);
    s.want = clamp(s.want, -10, p.vMax);
    const V = Math.abs(fwd);
    // במקום מסתובבים מהר; בטיסה זו פנייה עם הטיה
    const rate = clamp(c.roll * lerp(1.15, 0.3, clamp(V / p.vMax, 0, 1)) + c.yaw * lerp(0.9, 0.2, clamp(V / p.vMax, 0, 1)), -1.3, 1.3);
    s.wy += (rate - s.wy) * (1 - Math.exp(-dt * 4.5));
    const above = s.y - p.gear - gr.h;
    let vy = up * (up > 0 ? p.climb : p.sink);
    if (c.assist) {
      vy = Math.max(vy, -(0.9 + 0.2 * Math.max(0, above))); // ככל שקרובים לקרקע יורדים לאט יותר
      if (s.ahead > -1e8) vy = Math.max(vy, clamp((s.ahead + 14 - (s.y - p.gear)) * 0.7, -99, 16));
    }
    if (s.y > 3500) vy = Math.min(vy, (3500 - s.y) * 0.2);
    const af = clamp((s.want - fwd) * 1.4, -9, 8);
    const as = clamp(-side * 1.6, -14, 14);
    const ay = clamp((vy - s.vy) * 2, -7, 9);
    s.vx += (f[0] * af - f[1] * as) * dt;
    s.vz += (f[1] * af + f[0] * as) * dt;
    s.vy += ay * dt;
    const pitch = clamp(-af * 0.032 - 0.13 * (fwd / p.vMax), -0.42, 0.34);
    const bank = clamp(Math.atan((s.wy * fwd) / G) + s.wy * 0.08, -1.05, 1.05);
    const k = 1 - Math.exp(-dt * 3.2);
    s.q = fromAngles(a.hdg + s.wy * dt, lerp(a.pitch, pitch, k), lerp(a.bank, bank, k));
    s.g = (1 + ay / G) / Math.max(0.4, Math.cos(a.bank));
  }
  s.x += s.vx * dt;
  s.y += s.vy * dt;
  s.z += s.vz * dt;
  s.speed = Math.hypot(s.vx, s.vy, s.vz);
  s.vs = s.vy;
  s.agl = s.y - p.gear - gr.h;
  if (s.onGround) {
    s.y = gr.h + p.gear;
    return;
  }
  const low = s.y - p.gear;
  if (low <= gr.h) {
    const flat = Math.hypot(s.vx, s.vz);
    // נכנסנו מהצד לתוך גוף האונייה, ולא מלמעלה אל הסיפון
    const wall = gr.deck && low < gr.h - 2.5;
    s.why = wall ? 'hull' : gr.water ? 'water' : flat > (c.assist ? 16 : 9) ? 'fast' : s.vy < (c.assist ? -7.5 : -5) ? 'sink' : null;
    if (!s.why) {
      s.onGround = true;
      s.landed = s.flew;
      s.vy = 0;
      s.y = gr.h + p.gear;
    } else if (c.solid === false) {
      s.y = gr.h + p.gear + 0.3;
      s.vy = 5;
    } else s.crashed = gr.water ? 'water' : 'ground';
  }
  if (!s.onGround && !s.crashed && world.hit?.(s.x, s.y, s.z)) {
    if (c.solid === false) s.y += 60 * dt;
    else s.crashed = 'building';
  }
}
