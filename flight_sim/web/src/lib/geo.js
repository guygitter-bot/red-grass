// המרה בין קו אורך / רוחב למטרים: x = מזרחה, z = דרומה, y = למעלה. חייב להיות זהה ל-tools/bake_terrain.py
export const LAT0 = 31.6;
export const LON0 = 34.8;
export const MX = 111320 * Math.cos((LAT0 * Math.PI) / 180);
export const MZ = 110900;

export const toXZ = (lat, lon) => [(lon - LON0) * MX, -(lat - LAT0) * MZ];
export const toLatLon = (x, z) => [LAT0 - z / MZ, LON0 + x / MX];

export const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
export const lerp = (a, b, t) => a + (b - a) * t;
export const smooth = (a, b, v) => {
  const t = clamp((v - a) / (b - a), 0, 1);
  return t * t * (3 - 2 * t);
};

/** גיבוב של שני מספרים שלמים ל-0..1. זהה בדיוק לפונקציה ihash בשיידרים (three/glsl.js) */
export function ihash(i, j, s = 0) {
  let h = (Math.imul(i | 0, 374761393) + Math.imul(j | 0, 668265263) + Math.imul(s | 0, 1274126177)) | 0;
  h = Math.imul(h ^ (h >>> 13), 1103515245);
  h ^= h >>> 16;
  return (h >>> 8) / 16777216;
}

/** רעש חלק דו־ממדי, 0..1 */
export function noise2(x, y, s = 0) {
  const i = Math.floor(x);
  const j = Math.floor(y);
  const fx = x - i;
  const fy = y - j;
  const u = fx * fx * (3 - 2 * fx);
  const v = fy * fy * (3 - 2 * fy);
  return lerp(lerp(ihash(i, j, s), ihash(i + 1, j, s), u), lerp(ihash(i, j + 1, s), ihash(i + 1, j + 1, s), u), v);
}
export const fbm = (x, y, s = 0) => noise2(x, y, s) * 0.55 + noise2(x * 2.1, y * 2.1, s + 1) * 0.3 + noise2(x * 4.3, y * 4.3, s + 2) * 0.15;

/** אקראי עם זרע */
export function rng(seed) {
  let a = seed | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
