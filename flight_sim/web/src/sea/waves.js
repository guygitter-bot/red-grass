// גלי הים: סכום של שישה גלים. אותה נוסחה בדיוק כאן (היאכטה עולה ויורדת) ובשיידר (water.js, WAVE_GLSL)
import { smooth } from '../lib/geo.js';

export const G = 9.81;
const LEN = [6.5, 11, 19, 33, 57, 96];
const TURN = [0.75, -0.5, 0.32, -0.24, 0.12, -0.05]; // כמה כל גל סוטה מכיוון הרוח
export const N = LEN.length;
export const K = LEN.map((l) => (2 * Math.PI) / l);
const W = K.map((k) => Math.sqrt(G * k));

/** גובה הגלים (מטר, מקו השפל לפסגה בגלים הגדולים) לפי עוצמת הרוח בים פתוח */
export const seaFor = (ms) => Math.min(3.9, 0.12 + 0.014 * ms * ms);

/** dir = לאן הגלים נוסעים (רדיאנים, 0 = צפון המקומי) */
export function newSea(dir) {
  return { h: 0.2, port: 0, amp: new Array(N).fill(0), phase: LEN.map((_, i) => i * 1.9), dir: TURN.map((t) => [Math.sin(dir + t), -Math.cos(dir + t)]) };
}

export function stepSea(s, dt) {
  const peak = 11 + 24 * s.h;
  let sum = 0;
  const w = LEN.map((l) => {
    const q = Math.log(l / peak) / 0.62;
    const v = Math.exp(-q * q * 0.5) + 0.05;
    sum += v * v;
    return v;
  });
  for (let i = 0; i < N; i += 1) {
    // גובה הגלים = 4 סטיות תקן; וגל לא תלול מדי, אחרת הוא נראה כמו שן
    s.amp[i] = Math.min(0.21 / K[i], ((s.h / 4) * Math.SQRT2 * w[i]) / Math.sqrt(sum));
    s.phase[i] = (s.phase[i] + W[i] * dt) % (2 * Math.PI);
  }
}

/** בתוך המעגן המים כמעט שקטים. port = 1 כשיש נמל בסצנה (שובר הגלים בקו z = 210) */
export const shelter = (z, port) => 1 - port * (1 - (0.05 + 0.95 * smooth(200, 460, z)));

export function height(s, x, z) {
  let y = 0;
  const m = shelter(z, s.port);
  for (let i = 0; i < N; i += 1) {
    const a = s.amp[i] * m;
    const t = K[i] * (s.dir[i][0] * x + s.dir[i][1] * z) - s.phase[i];
    y += a * Math.cos(t) + 0.5 * K[i] * a * a * Math.cos(2 * t);
  }
  return y;
}

const f = (n) => (Number.isInteger(n) ? `${n}.0` : n.toFixed(6));
export const WAVE_GLSL = /* glsl */ `
uniform float uAmp[${N}]; uniform float uPhase[${N}]; uniform vec2 uDir[${N}]; uniform float uPort;
float shelter(float z){ return 1.0-uPort*(1.0-(0.05+0.95*smoothstep(200.0,460.0,z))); }
float waveK(int i){ return ${K.map((k, i) => (i < N - 1 ? `i==${i}?${f(k)}:` : f(k))).join('')}; }
// מחזיר גובה ב-x ושיפוע ב-yz
vec3 wave(vec2 p, float fade){
  vec3 o = vec3(0.0); float m = shelter(p.y)*fade;
  for(int i=0;i<${N};i++){ float k = waveK(i), a = uAmp[i]*m, t = k*dot(uDir[i],p)-uPhase[i], c = cos(t), s = sin(t);
    o.x += a*c+0.5*k*a*a*(2.0*c*c-1.0); o.yz -= uDir[i]*(k*a*s+2.0*k*k*a*a*s*c); }
  return o; }
`;
