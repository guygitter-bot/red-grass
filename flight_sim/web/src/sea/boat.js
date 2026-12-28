// היאכטה: מפרשית של 12.4 מטר. גוף, סיפון, תא הגה, תורן, מעקות, מפרשים שמתנפחים, פנדרים וחבלים. חרטום = z-, קו המים = y 0
import * as THREE from 'three';
import { lerp, smooth } from '../lib/geo.js';
import { HULL, REEF } from './yacht.js';
import { C, KIND, Kit, finishParts, partMaterial } from './parts.js';

const half = HULL.slice(0, 11); // [קדימה, חצי רוחב]
const wide = (f) => {
  for (let i = 1; i < half.length; i += 1) if (f >= half[i][0]) {
    const [a, b] = [half[i - 1], half[i]];
    const t = (f - b[0]) / (a[0] - b[0]);
    // מעט עגול בין החתכים
    return lerp(b[1], a[1], t);
  }
  return half.at(-1)[1];
};
const sheer = (f) => 1.06 + 0.30 * smooth(-3, 6.2, f) ** 1.4; // גובה הסיפון
export const MAST_Z = -1.15;
export const TOP = 17.4;
const BOOM_Y = 2.55;
const BOOM_L = 4.7;
const ROOF = 1.72;
const WELL = { z0: 1.35, z1: 5.55, w: 1.28, sole: 0.52 };
const steel = { c: C.steel, r: 0.22, m: 0.95 };
const wire = { c: C.steel, r: 0.35, m: 0.8, seg: 5 };

/** גוף וסיפון. low = יאכטה עוגנת: בלי תא הגה פתוח */
export function hullKit(K, low, lean) {
  const st = [];
  const N = lean ? 9 : low ? 14 : 34;
  for (let i = 0; i <= N; i += 1) st.push(6.2 - 12.4 * (i / N) ** 0.92);
  const M = lean ? 5 : low ? 7 : 16;
  const ribs = st.map((f) => {
    const w = wide(f);
    const y = sheer(f);
    const dc = 0.62 * smooth(-0.05, 0.42, (6.2 - f) / 12.4) * (1 - 0.72 * smooth(0.55, 1, (6.2 - f) / 12.4)) + 0.03;
    const v = 1.25 + 1.75 * smooth(0.02, 0.5, (6.2 - f) / 12.4);
    const row = [];
    for (let j = 0; j <= M; j += 1) {
      const t = (j / M) ** 0.9;
      const rake = 0.30 * t * smooth(4.2, 6.2, f); // החרטום נטוי מעט
      row.push([w * (1 - t ** v) ** (1 / 1.75) * (1 + 0.02 * Math.sin(t * 3)), y - (y + dc) * t, -(f - rake)]);
    }
    return row;
  });
  const skin = { k: KIND.hull, r: 0.18 };
  K.grid(ribs, { ...skin, flip: true });
  K.grid(ribs.map((r) => r.map(([x, y, z]) => [-x, y, z])), skin);
  // ירכתיים
  const last = ribs.at(-1);
  K.grid([last, last.map(([, y, z]) => [0, y, z])], skin);
  K.grid([last.map(([x, y, z]) => [-x, y, z]), last.map(([, y, z]) => [0, y, z])], { ...skin, flip: true });
  // שדרית והגה
  K.box(0.16, 1.5, 1.7, 0, -1.2, -0.1, { c: C.navy });
  K.box(0.07, 1.3, 0.42, 0, -0.9, 5.2, { c: C.navy });
  // סיפון: קמור מעט, עם חור לתא ההגה
  const camber = (x, w, y) => y + 0.07 * (1 - (x / Math.max(w, 0.05)) ** 2);
  const strip = (f0, f1, x0, x1, o, n = 10) => {
    const rows = [];
    for (let i = 0; i <= n; i += 1) {
      const f = lerp(f0, f1, i / n);
      const w = wide(f) + 0.012;
      const row = [];
      for (let j = 0; j <= 6; j += 1) {
        const x = lerp(x0(f, w), x1(f, w), j / 6);
        row.push([x, camber(x, w, sheer(f)), -f]);
      }
      rows.push(row);
    }
    K.grid(rows, { ...o, flip: true });
  };
  const deck = { c: [0.66, 0.67, 0.66], k: KIND.deck };
  const L = (f, w) => -w;
  const R = (f, w) => w;
  if (low) strip(6.18, -6.2, L, R, deck, lean ? 6 : 12);
  else {
    strip(6.18, -WELL.z0, L, R, deck, 22);
    strip(-WELL.z0, -WELL.z1, L, () => -WELL.w, { ...deck }, 12);
    strip(-WELL.z0, -WELL.z1, () => WELL.w, R, { ...deck }, 12);
    strip(-WELL.z1, -6.2, L, R, { k: KIND.teak }, 3);
  }
  if (lean) return;
  // שפת הסיפון (פס טיק)
  const n = low ? 10 : 30;
  for (const s of [-1, 1]) {
    const pts = [];
    for (let i = 0; i <= n; i += 1) {
      const f = 6.15 - (12.3 * i) / n;
      pts.push([s * (wide(f) - 0.01), sheer(f) + 0.025, -f]);
    }
    K.tube(pts, low ? 0.03 : 0.026, { c: low ? C.white : C.teak, r: 0.5, seg: 5 });
  }
}

function cabin(K, low) {
  // תא המגורים: מרים את הסיפון באמצע, חלונות כהים
  const rows = [];
  const N = low ? 8 : 20;
  for (let i = 0; i <= N; i += 1) {
    const t = i / N;
    const f = lerp(3.75, -WELL.z0, t);
    const w = Math.min(1.28, wide(f) - 0.52) * smooth(-0.35, 0.3, t);
    const y0 = sheer(f) + 0.01;
    const h = (ROOF - 1.1) * smooth(-0.02, 0.42, t) * (low ? 1.1 : 1);
    rows.push([[w + 0.10, y0, -f], [w + 0.05, y0 + h * 0.55, -f], [w - 0.02, y0 + h * 0.86, -f], [w - 0.14, y0 + h * 0.97, -f], [w * 0.4, y0 + h * 1.05, -f], [-w * 0.4, y0 + h * 1.05, -f], [-w + 0.14, y0 + h * 0.97, -f], [-w + 0.02, y0 + h * 0.86, -f], [-w - 0.05, y0 + h * 0.55, -f], [-w - 0.10, y0, -f]]);
  }
  K.grid(rows, { c: C.white, r: 0.32 });
  const e = rows.at(-1);
  K.grid([e, e.map(([x, , z]) => [x, sheer(-WELL.z0) - 0.6, z])], { c: C.white, r: 0.4 });
  for (const s of [-1, 1]) {
    const a = [];
    const b = [];
    for (let i = 0; i <= 10; i += 1) {
      const f = lerp(2.4, -0.9, i / 10);
      const t = (3.75 - f) / (3.75 + WELL.z0);
      const w = Math.min(1.28, wide(f) - 0.52);
      const h = (ROOF - 1.1) * smooth(-0.02, 0.42, t);
      const q = 0.5 * Math.sin((Math.PI * i) / 10) ** 0.3;
      a.push([s * (w + 0.068 - 0.01), sheer(f) + h * (0.52 - q * 0.42), -f]);
      b.push([s * (w + 0.026 - 0.01), sheer(f) + h * (0.52 + q * 0.62), -f]);
    }
    K.grid([a, b], { c: C.glass, r: 0.06, m: 0.2, flip: s > 0 });
  }
}

function mast(K, low) {
  const a = { c: C.alu, r: 0.35, m: 0.75 };
  K.cyl(0.105, 0.075, TOP - 1.5, 0, 1.5, MAST_Z, { ...a, seg: low ? 7 : 14 });
  const spread = [[6.6, 1.15], [11.7, 0.9]];
  for (const [y, w] of spread) K.tube([[-w, y + 0.06, MAST_Z + 0.22], [0, y, MAST_Z], [w, y + 0.06, MAST_Z + 0.22]], 0.032, { ...a, seg: 6 });
  const t = low ? 0.016 : 0.0065;
  for (const s of [-1, 1]) {
    const foot = [s * 1.78, 1.12, MAST_Z + 0.32];
    K.tube([foot, [s * 1.15, 6.66, MAST_Z + 0.22], [s * 0.9, 11.76, MAST_Z + 0.22], [0, TOP - 0.5, MAST_Z]], t, wire);
    if (!low) {
      K.tube([[s * 1.72, 1.12, MAST_Z + 0.6], [s * 0.09, 6.5, MAST_Z]], t, wire);
      K.tube([[s * 1.74, 1.12, MAST_Z + 0.05], [s * 0.09, 6.4, MAST_Z]], t, wire);
      K.tube([[s * 1.13, 6.66, MAST_Z + 0.22], [s * 0.09, 11.6, MAST_Z]], t, wire);
      K.cyl(0.02, 0.014, 0.34, s * 1.78, 1.12, MAST_Z + 0.32, { ...steel, seg: 8 });
    }
  }
  K.tube([[0, 1.45, -6.0], [0, TOP - 0.5, MAST_Z - 0.06]], low ? 0.035 : 0.022, { c: low ? C.white : C.steel, r: 0.6 }); // סטיי קדמי
  K.tube([[0, 1.2, 6.1], [0, TOP - 0.1, MAST_Z + 0.05]], t, wire);
  K.tube([[0.03, TOP, MAST_Z], [0.03, TOP + 0.85, MAST_Z]], 0.006, { c: C.black });
  K.tube([[-0.2, TOP + 0.12, MAST_Z - 0.35], [0, TOP + 0.05, MAST_Z]], 0.008, { c: C.black });
}

function rails(K, low) {
  const h = 0.62;
  const at = (s, f, up) => [s * (wide(f) - 0.08), sheer(f) + 0.04 + up, -f];
  const list = [3.9, 2.3, 0.7, -0.9, -2.5, -4.0];
  for (const s of [-1, 1]) {
    if (!low) for (const f of list) K.tube([at(s, f, 0), at(s, f, h)], 0.0125, { ...steel, seg: 7 });
    const line = [5.0, ...list, -4.9].map((f) => at(s, f, h - 0.02));
    K.tube(line, low ? 0.012 : 0.0055, wire);
    if (!low) K.tube([5.0, ...list, -4.9].map((f) => at(s, f, h * 0.5)), 0.005, wire);
  }
  const r = low ? 0.016 : 0.0135;
  const bow = [at(-1, 5.0, 0), at(-1, 5.0, h), at(-1, 5.7, h + 0.06), [0, sheer(6) + h + 0.12, -6.22], at(1, 5.7, h + 0.06), at(1, 5.0, h), at(1, 5.0, 0)];
  K.tube(bow, r, { ...steel, curve: true, n: low ? 14 : 44 });
  const s0 = (s) => [at(s, -4.9, 0), at(s, -4.9, h), at(s, -5.75, h), [s * 0.75, sheer(-6) + h + 0.04, 6.08], [s * 0.62, sheer(-6) + 0.05, 6.1]];
  for (const s of [-1, 1]) {
    K.tube(s0(s), r, { ...steel, curve: true, n: low ? 10 : 30 });
    if (!low) K.tube([at(s, -5.75, 0), at(s, -5.75, h)], r, steel);
  }
}

/** תא ההגה והציוד על הסיפון, רק ביאכטה שלנו */
function cockpit(K) {
  const { z0, z1, w, sole } = WELL;
  const zc = (z0 + z1) / 2;
  const lz = z1 - z0;
  const wh = { c: C.white, r: 0.4 };
  K.box(w * 2, 0.04, lz, 0, sole, zc, { k: KIND.teak });
  for (const s of [-1, 1]) {
    K.box(0.05, 0.75, lz, s * w, sole + 0.36, zc, wh);
    // ספסל עם כרית
    K.slab(0.56, 0.42, 2.25, s * 0.98, sole, 2.55, wh);
    K.slab(0.54, 0.08, 2.2, s * 0.97, sole + 0.42, 2.55, { c: [0.03, 0.09, 0.24], r: 0.85, round: 0.08 });
    K.slab(0.24, 0.34, 3.3, s * 1.4, 1.1, 2.95, { ...wh, round: 0.1 });
    // כננות וידיות
    for (const z of [2.15, 3.75]) {
      K.cyl(0.11, 0.1, 0.09, s * 1.4, 1.44, z, { ...steel, r: 0.3 });
      K.cyl(0.075, 0.085, 0.13, s * 1.4, 1.53, z, { ...steel, r: 0.18, seg: 18 });
      K.cyl(0.1, 0.1, 0.03, s * 1.4, 1.65, z, { c: C.black, seg: 18 });
    }
    K.tube([[s * 1.4, 1.69, 2.15], [s * 1.36, 1.7, 1.88]], 0.014, steel);
    K.cyl(0.012, 0.012, 0.09, s * 1.36, 1.68, 1.88, { c: C.black });
    // חבל מגולגל
    for (let i = 0; i < 4; i += 1) K.add(new THREE.TorusGeometry(0.12 - i * 0.012, 0.012, 6, 20).rotateX(Math.PI / 2).translate(s * 1.62, 1.16 + i * 0.02, -0.4 + i * 0.01), { c: C.rope, r: 0.9 });
    // מסילות גנואה, קליטים, מאחזי יד
    K.box(0.035, 0.025, 2.6, s * 1.5, 1.21, 0.2, { c: C.black, r: 0.4 });
    K.tube([[s * 0.95, 1.74, -2.0], [s * 0.98, 1.83, -1.9], [s * 1.0, 1.84, 0.5], [s * 1.0, 1.74, 0.6]], 0.014, steel);
    for (const f of [5.2, 0, -5.3]) K.tube([[s * (wide(f) - 0.13), sheer(f) + 0.09, -f - 0.12], [s * (wide(f) - 0.13), sheer(f) + 0.09, -f + 0.12]], 0.017, steel);
  }
  K.box(w * 2, 0.75, 0.05, 0, sole + 0.36, z1, wh);
  // פתח וסולם לתא
  K.box(0.72, 0.88, 0.03, 0, 1.18, z0 + 0.02, { c: C.teak, r: 0.5 });
  K.box(0.60, 0.76, 0.03, 0, 1.18, z0 + 0.04, { c: C.brown, r: 0.35 });
  for (let i = 0; i < 8; i += 1) K.box(0.46, 0.035, 0.03, 0, 1.24 + i * 0.042, z0 + 0.058, { c: C.teak, r: 0.5, rot: [0.6, 0, 0] });
  for (const s of [-1, 1]) K.slab(0.3, 0.22, 0.04, s * 0.72, 1.2, z0 + 0.05, { c: C.black, r: 0.15, round: 0.03 }).cyl(0.09, 0.09, 0.02, s * 0.72, 1.06, z0 + 0.03, { c: C.black, rot: [Math.PI / 2, 0, 0] });
  K.box(0.70, 0.05, 0.95, 0, 1.79, 0.95, { c: C.glass, r: 0.1 });
  // הגג של החרטום: צוהרים
  for (const [x, z, a] of [[0, -4.35, 0.5], [0, -2.2, 0.55], [-0.55, -0.35, 0.36], [0.55, -0.35, 0.36]]) {
    const y = z < -3 ? sheer(-z) + 0.055 : 1.735;
    K.slab(a + 0.07, 0.04, a + 0.07, x, y, z, { c: C.alu, r: 0.4, m: 0.6, round: 0.06 });
    K.slab(a, 0.05, a, x, y + 0.003, z, { c: C.glass, r: 0.05, round: 0.05 });
  }
  // כיסוי נגד רסס
  const hood = [];
  for (let i = 0; i <= 8; i += 1) {
    const t = i / 8;
    const z = 0.12 + t * 1.15;
    const row = [];
    for (let j = 0; j <= 16; j += 1) {
      const a = (j / 16) * Math.PI;
      const up = Math.sin(a) ** 0.55 * (0.62 * Math.sin((0.12 + 0.88 * t) * Math.PI * 0.5) ** 0.8);
      row.push([Math.cos(a) * (1.12 + 0.1 * t), 1.62 + up, z]);
    }
    hood.push(row);
  }
  K.grid(hood.slice(3), { c: [0.035, 0.10, 0.27], r: 0.9 });
  K.grid(hood.slice(0, 4), { c: [0.10, 0.13, 0.15], r: 0.1, m: 0.3 });
  K.tube(hood.at(-1), 0.014, { ...steel, curve: true, n: 30 });
  // עמוד ההגה, לוח המכשירים ומצפן
  K.slab(0.24, 0.86, 0.2, 0, sole, 3.98, { ...wh, round: 0.08 });
  K.slab(0.64, 0.34, 0.13, 0, 1.36, 3.92, { c: C.black, r: 0.45, round: 0.05, rot: [-0.32, 0, 0] });
  K.ball(0.09, 0, 1.76, 3.78, { c: C.black, r: 0.08, half: true });
  K.tube([[-0.36, 1.2, 3.9], [-0.36, 1.78, 3.8], [0.36, 1.78, 3.8], [0.36, 1.2, 3.9]], 0.016, steel);
  // ידית המנוע ליד ההגה
  K.box(0.06, 0.12, 0.16, 0.22, 1.12, 4.02, { c: C.black });
  // כיסא ההגאי מאחור, גלגל הצלה, עוגן ומנוע קטן
  K.slab(1.5, 0.4, 0.42, 0, sole + 0.02, 5.3, wh);
  K.slab(1.46, 0.07, 0.4, 0, sole + 0.42, 5.3, { c: [0.03, 0.09, 0.24], r: 0.85 });
  K.add(new THREE.TorusGeometry(0.27, 0.065, 10, 26).rotateY(0.3).translate(1.35, 1.5, 5.72), { c: [0.75, 0.13, 0.03], r: 0.6 });
  K.tube([[0, 1.36, -6.0], [0, 1.3, -6.42], [0, 1.02, -6.5]], 0.03, steel);
  K.box(0.32, 0.03, 0.2, 0, 1.02, -6.48, steel);
  K.cyl(0.09, 0.09, 0.14, 0, 1.4, -5.15, { ...steel, r: 0.4 });
  for (let i = 0; i < 5; i += 1) K.add(new THREE.TorusGeometry(0.16 - i * 0.018, 0.013, 6, 22).rotateX(Math.PI / 2).translate(-0.5, 1.31 + i * 0.018, -4.6), { c: C.rope, r: 0.95 });
  // מכ״ם על התורן, אנטנות, אורות ניווט
  K.cyl(0.27, 0.25, 0.2, 0, 7.6, MAST_Z - 0.36, { c: C.white, r: 0.35, seg: 22 });
  K.box(0.1, 0.05, 0.3, 0, 7.56, MAST_Z - 0.16, { c: C.alu });
  K.box(0.07, 0.07, 0.09, -0.35, 2.02, -5.95, { c: [0.9, 0.02, 0.02], k: KIND.lamp });
  K.box(0.07, 0.07, 0.09, 0.35, 2.02, -5.95, { c: [0.02, 0.7, 0.2], k: KIND.lamp });
  K.box(0.07, 0.07, 0.07, 0.75, 1.75, 6.12, { c: [0.9, 0.85, 0.7], k: KIND.lamp });
}

/** מפרשית עוגנת. lean = לטלפון, בלי מעקות */
export function moored(lean) {
  const K = new Kit();
  hullKit(K, true, lean);
  cabin(K, true);
  mast(K, true);
  if (!lean) rails(K, true);
  K.tube([[0, BOOM_Y, MAST_Z + 0.1], [0, BOOM_Y + 0.12, MAST_Z + BOOM_L]], 0.07, { c: C.alu, r: 0.4, m: 0.6 });
  K.tube([[0, BOOM_Y + 0.26, MAST_Z + 0.1], [0, BOOM_Y + 0.22, MAST_Z + BOOM_L * 0.95]], 0.17, { c: [0.03, 0.10, 0.29], r: 0.95, seg: 8 });
  K.box(2.1, 0.5, 2.6, 0, 1.25, 2.9, { c: [0.55, 0.55, 0.53], r: 0.6 });
  K.box(1.5, 0.1, 2.4, 0, 1.48, 2.9, { c: [0.05, 0.055, 0.06], r: 0.8 });
  K.grid([[[-1.2, 1.55, 1.1], [0, 1.6, 1.1], [1.2, 1.55, 1.1]], [[-1.1, 2.3, 0.7], [0, 2.42, 0.7], [1.1, 2.3, 0.7]], [[-1, 1.7, -0.2], [0, 1.75, -0.2], [1, 1.7, -0.2]]], { c: [0.03, 0.10, 0.29], r: 0.95 });
  K.add(new THREE.TorusGeometry(0.6, 0.025, 5, 16).translate(0, 1.95, 3.7), steel);
  return K.done();
}

/** יאכטת מנוע עוגנת */
export function motor() {
  const K = new Kit();
  const w = 1.9;
  const rows = [];
  for (let i = 0; i <= 16; i += 1) {
    const f = 6.2 - 12.4 * (i / 16);
    const ww = w * Math.sin(Math.min(1, ((6.25 - f) / 12.4) * 2.1 + 0.02) * Math.PI * 0.5) ** 0.75;
    const y = 1.35 + 0.55 * smooth(-1, 6.2, f);
    rows.push([[ww, y, -f], [ww * 1.0, y - 0.5, -f], [ww * 0.93, 0.35, -f + 0.05], [ww * 0.78, 0, -f + 0.2], [0, -0.4, -f + 0.5]]);
  }
  const skin = { k: KIND.hull, r: 0.15 };
  K.grid(rows, { ...skin, flip: true }).grid(rows.map((r) => r.map(([x, y, z]) => [-x, y, z])), skin);
  K.grid(rows.map(([p]) => [[-p[0], p[1], p[2]], [0, p[1] + 0.08, p[2]], [p[0], p[1], p[2]]]), { c: [0.62, 0.62, 0.6], k: KIND.deck, flip: true });
  K.box(w * 2, 1.7, 0.1, 0, 0.5, 6.2, { c: C.white });
  const house = (x, y0, y1, z0, z1, r0, r1, o) => K.grid([[[-x, y0, z0], [x, y0, z0], [x, y0, z1], [-x, y0, z1], [-x, y0, z0]], [[-x * 0.9, y1, z0 + r0], [x * 0.9, y1, z0 + r0], [x * 0.9, y1, z1 - r1], [-x * 0.9, y1, z1 - r1], [-x * 0.9, y1, z0 + r0]]], o);
  house(1.55, 1.45, 2.05, -3.6, 3.6, 0.9, 0, { c: C.white, r: 0.25, flip: true });
  house(1.41, 2.05, 2.75, -2.7, 3.6, 1.1, 0.1, { c: C.glass, r: 0.05, flip: true });
  K.slab(2.9, 0.16, 6.6, 0, 2.74, 1.6, { c: C.white, r: 0.3, round: 0.5 });
  house(1.15, 2.9, 3.35, -0.6, 2.6, 0.5, 0.1, { c: C.white, r: 0.3, flip: true });
  K.box(2, 0.3, 0.03, 0, 3.45, -0.2, { c: C.glass, r: 0.08, rot: [0.5, 0, 0] });
  K.tube([[-1.2, 2.9, 3.9], [-1.1, 4.4, 3.1], [1.1, 4.4, 3.1], [1.2, 2.9, 3.9]], 0.07, { c: C.white, r: 0.3 });
  K.cyl(0.3, 0.28, 0.2, 0, 4.45, 3.1, { c: C.white });
  K.tube([[0.8, 4.4, 3.1], [0.8, 6.6, 3.5]], 0.012, { c: C.white });
  K.tube([[-1.7, 2.35, 0], [-1.35, 2.6, -3.6], [0, 2.7, -6.1], [1.35, 2.6, -3.6], [1.7, 2.35, 0]], 0.018, { ...steel, curve: true, n: 20 });
  for (const s of [-1, 1]) for (const z of [-4.6, -3, -1.4]) K.tube([[s * 1.5, 1.7, z], [s * 1.52, 2.55, z]], 0.014, steel);
  return K.done();
}

const SAIL_FRAG = {
  fHead: 'varying vec2 vS; varying vec3 vWn; uniform vec3 uSunDir, uSunRgb;',
  vHead: 'attribute vec2 aS; varying vec2 vS; varying vec3 vWn;',
  vBody: 'vS = aS; vWn = mat3(modelMatrix)*normal;',
  color: `{ float px = fwidth(vS.y*14.0); float seam = smoothstep(0.03+px,0.01,abs(fract(vS.y*14.0+vS.x*1.1)-0.5)*1.0-0.0); float s2 = 1.0-smoothstep(0.0,0.05+px,abs(fract(vS.y*14.0+vS.x*1.1)-0.5));
    diffuseColor.rgb = vec3(0.80,0.795,0.77)*(1.0-0.10*s2*(1.0-smoothstep(0.1,0.5,px))); float e = max(smoothstep(0.965,0.985,vS.x), smoothstep(0.025,0.012,vS.y)); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(0.05,0.14,0.36), e*0.8); }`,
  // אור השמש עובר דרך הבד
  emissive: 'totalEmissiveRadiance += diffuseColor.rgb*uSunRgb*0.30*abs(dot(normalize(vWn),uSunDir));',
};

class Sail {
  constructor(mat, nx, ny) {
    this.nx = nx;
    this.ny = ny;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(new Float32Array((nx + 1) * (ny + 1) * 3), 3).setUsage(THREE.DynamicDrawUsage));
    const s = [];
    const idx = [];
    for (let j = 0; j <= ny; j += 1) for (let i = 0; i <= nx; i += 1) {
      s.push(i / nx, j / ny);
      if (i < nx && j < ny) {
        const a = j * (nx + 1) + i;
        idx.push(a, a + 1, a + nx + 1, a + 1, a + nx + 2, a + nx + 1);
      }
    }
    g.setAttribute('aS', new THREE.Float32BufferAttribute(s, 2));
    g.setIndex(idx);
    this.mesh = new THREE.Mesh(g, mat);
    this.mesh.frustumCulled = false;
    this.mesh.castShadow = true;
    this.mesh.receiveShadow = true;
  }

  /** at(s, t) = מקום הנקודה, s לאורך הקשת 0..1, t לגובה 0..1 */
  set(at) {
    const p = this.mesh.geometry.attributes.position;
    let k = 0;
    for (let j = 0; j <= this.ny; j += 1) for (let i = 0; i <= this.nx; i += 1) {
      p.setXYZ(k, ...at(i / this.nx, j / this.ny));
      k += 1;
    }
    p.needsUpdate = true;
    this.mesh.geometry.computeVertexNormals();
  }
}

export class Yacht {
  constructor(U, tier) {
    this.root = new THREE.Group();
    this.root.rotation.order = 'YXZ';
    const mat = finishParts(partMaterial(U));
    this.mat = mat;
    const mesh = (g) => {
      const m = new THREE.Mesh(g, mat);
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      this.root.add(m);
      return m;
    };
    const K = new Kit();
    hullKit(K, false);
    cabin(K, false);
    mast(K, false);
    rails(K, false);
    cockpit(K);
    this.body = mesh(K.done());
    // ההגה
    K.add(new THREE.TorusGeometry(0.74, 0.021, 10, 60), { c: C.black, r: 0.7 });
    for (let i = 0; i < 6; i += 1) K.tube([[0, 0, 0], [Math.sin((i * Math.PI) / 3) * 0.74, Math.cos((i * Math.PI) / 3) * 0.74, 0]], 0.008, steel);
    K.cyl(0.05, 0.05, 0.08, 0, 0, -0.04, { ...steel, rot: [Math.PI / 2, 0, 0] });
    K.add(new THREE.TorusGeometry(0.74, 0.027, 8, 6, 0.16).rotateZ(Math.PI / 2 - 0.08), { c: C.rope, r: 0.9 });
    this.wheel = mesh(K.done());
    this.wheel.position.set(0, 1.42, 4.22);
    this.wheel.rotation.order = 'XYZ';
    // ידית המנוע
    K.cyl(0.012, 0.012, 0.2, 0, 0, 0, steel).ball(0.026, 0, 0.21, 0, { c: C.black });
    this.lever = mesh(K.done());
    this.lever.position.set(0.27, 1.17, 4.02);
    // המנור (הבום) עם שק למפרש
    K.tube([[0, 0, 0.1], [0, 0.1, BOOM_L]], 0.07, { c: C.alu, r: 0.35, m: 0.7, seg: 12 }).ball(0.074, 0, 0.1, BOOM_L, { c: C.black, r: 0.5 });
    K.tube([[0, -0.55, 0.25], [0, 0.0, 1.5]], 0.025, { c: C.alu, r: 0.4, m: 0.6 });
    this.boom = mesh(K.done());
    this.boom.position.set(0, BOOM_Y, MAST_Z);
    K.tube([[0, 0.17, 0.12], [0, 0.22, 1.6], [0, 0.24, BOOM_L * 0.94]], 0.16, { c: [0.035, 0.10, 0.27], r: 0.95, seg: 12, curve: true }).ball(0.16, 0, 0.24, BOOM_L * 0.94, { c: [0.035, 0.10, 0.27], r: 0.95, scale: [1, 1, 0.5] });
    for (let z = 0.7; z < 4.2; z += 0.7) K.add(new THREE.TorusGeometry(0.168, 0.012, 5, 18).translate(0, 0.2, z), { c: C.white, r: 0.9 });
    this.bag = mesh(K.done());
    this.bag.position.copy(this.boom.position);
    // פנדרים
    this.fend = {};
    const fender = (x, z) => {
      K.cyl(0.115, 0.115, 0.52, x, 0.32, z, { c: C.navy, r: 0.55 }).ball(0.115, x, 0.84, z, { c: C.navy, r: 0.55 }).ball(0.115, x, 0.32, z, { c: C.navy, r: 0.55 });
      K.tube([[x, 0.95, z], [x * 0.96, 1.66, z]], 0.008, { c: C.rope, r: 0.9 });
    };
    for (const [id, s] of [['l', -1], ['r', 1]]) {
      for (const f of [2.6, 0, -2.7]) fender(s * (wide(f) + 0.12), -f);
      this.fend[id] = mesh(K.done());
    }
    for (const x of [-0.8, 0.8]) fender(x, 6.36);
    this.fend.b = mesh(K.done());
    // מפרשים
    const sm = new THREE.MeshStandardMaterial({ side: THREE.DoubleSide, roughness: 0.75 });
    // הוק ידני קטן, כדי לשתף את משתני השמש
    sm.onBeforeCompile = (s) => {
      Object.assign(s.uniforms, { uSunDir: U.uSunDir, uSunRgb: U.uSunRgb });
      s.vertexShader = `${SAIL_FRAG.vHead}\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\n${SAIL_FRAG.vBody}`);
      s.fragmentShader = `${SAIL_FRAG.fHead}\n${s.fragmentShader}`.replace('#include <map_fragment>', `#include <map_fragment>\n${SAIL_FRAG.color}`).replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${SAIL_FRAG.emissive}`);
    };
    this.sailMat = sm;
    const n = tier.id === 'full' ? 1 : 0.7;
    this.main = new Sail(sm, Math.round(12 * n), Math.round(20 * n));
    this.genoa = new Sail(sm, Math.round(12 * n), Math.round(20 * n));
    this.root.add(this.main.mesh, this.genoa.mesh);
    this.flag();
    this.screen();
    this.t = 0;
  }

  flag() {
    const c = document.createElement('canvas');
    c.width = 220;
    c.height = 160;
    const x = c.getContext('2d');
    x.fillStyle = '#fff';
    x.fillRect(0, 0, 220, 160);
    x.fillStyle = x.strokeStyle = '#0038b8';
    x.fillRect(0, 15, 220, 25);
    x.fillRect(0, 120, 220, 25);
    x.lineWidth = 5;
    for (const k of [1, -1]) {
      x.beginPath();
      for (let i = 0; i < 3; i += 1) x.lineTo(110 + Math.sin((i * Math.PI * 2) / 3) * 26, 80 - k * Math.cos((i * Math.PI * 2) / 3) * 26);
      x.closePath();
      x.stroke();
    }
    const t = new THREE.CanvasTexture(c);
    t.colorSpace = THREE.SRGBColorSpace;
    const g = new THREE.PlaneGeometry(0.75, 0.52, 10, 3).translate(0.375, 0, 0);
    this.flagBase = g.attributes.position.array.slice();
    this.flagMesh = new THREE.Mesh(g, new THREE.MeshStandardMaterial({ map: t, side: THREE.DoubleSide, roughness: 0.8 }));
    this.flagMesh.position.set(-0.95, 2.35, 6.12);
    const pole = new THREE.Mesh(new THREE.CylinderGeometry(0.012, 0.014, 1.6, 8), this.sailMat.clone());
    pole.material.onBeforeCompile = () => {};
    pole.material.color.setRGB(0.3, 0.16, 0.08);
    pole.position.set(-0.95, 1.85, 6.12);
    this.root.add(this.flagMesh, pole);
  }

  /** מסך המכשירים שליד ההגה: מהירות, עומק ורוח אמיתיים */
  screen() {
    const c = document.createElement('canvas');
    c.width = 512;
    c.height = 224;
    this.sx = c.getContext('2d');
    this.st = new THREE.CanvasTexture(c);
    this.st.colorSpace = THREE.SRGBColorSpace;
    const m = new THREE.Mesh(new THREE.PlaneGeometry(0.56, 0.245), new THREE.MeshBasicMaterial({ map: this.st }));
    m.position.set(0, 1.545, 3.948);
    m.rotation.x = -0.32;
    m.translateZ(0.022);
    this.plot = m;
    this.root.add(m);
  }

  drawScreen(q) {
    const x = this.sx;
    x.fillStyle = '#05243d';
    x.fillRect(0, 0, 512, 224);
    x.textAlign = 'center';
    x.direction = 'ltr';
    const cell = (cx, label, val) => {
      x.fillStyle = '#7fc4f0';
      x.font = '600 26px sans-serif';
      x.fillText(label, cx, 46);
      x.fillStyle = '#f2fbff';
      x.font = '700 84px sans-serif';
      x.fillText(val, cx, 142);
    };
    cell(92, 'SPEED', q.kn.toFixed(1));
    cell(262, 'DEPTH', q.depth > 99 ? '---' : q.depth.toFixed(1));
    x.fillStyle = '#7fc4f0';
    x.font = '600 26px sans-serif';
    x.fillText('HDG', 92, 200);
    x.fillStyle = '#f2fbff';
    x.fillText(`${String(Math.round(q.hdg) % 360).padStart(3, '0')}°`, 262, 200);
    x.save();
    x.translate(424, 112);
    x.strokeStyle = '#7fc4f0';
    x.lineWidth = 5;
    x.beginPath();
    x.arc(0, 0, 72, 0, 7);
    x.stroke();
    x.fillStyle = '#f2fbff';
    x.font = '700 36px sans-serif';
    x.fillText(Math.round(q.wind), 0, 14);
    x.rotate(q.awa);
    x.beginPath();
    x.moveTo(0, -46);
    x.lineTo(-15, -80);
    x.lineTo(15, -80);
    x.fill();
    x.restore();
    this.st.needsUpdate = true;
  }

  update(b, c, dt, frame, info) {
    this.t += dt;
    const { t, root } = this;
    root.position.set(b.x, b.y, b.z);
    root.rotation.set(b.pitch, -b.h, -b.roll);
    this.wheel.rotation.set(-0.12, 0, -b.rud * 3.4);
    this.lever.rotation.x = -b.eng * 0.75;
    for (const k of ['l', 'r', 'b']) this.fend[k].visible = b.fend[k];
    const sd = -b.side;
    const an = Math.max(0, b.boom) * smooth(0.03, 0.3, b.hoist);
    this.boom.rotation.y = sd * an;
    this.bag.rotation.y = sd * an;
    this.bag.visible = b.hoist < 0.85;
    this.bag.scale.set(1, 1, 1);
    const up = b.hoist;
    const reef = lerp(this.reef ?? REEF[c.reef], REEF[c.reef], 1 - Math.exp(-dt * 0.9));
    this.reef = reef;
    const flap = b.luff * up * Math.min(1, b.aw / 6);
    this.main.mesh.visible = up > 0.03;
    this.genoa.mesh.visible = true;
    const shake = (s, v) => flap * 0.28 * s * Math.sin(t * 17 - s * 9 + v * 6) + (1 - b.luff) * 0.012 * Math.sin(t * 5 - s * 6 + v * 3) * s;
    if (up > 0.03) {
      const y0 = BOOM_Y + 0.12;
      const H = (TOP - 0.6 - y0) * up * lerp(0.42, 1, (reef - 0.36) / 0.64);
      const E = BOOM_L * 0.95;
      this.main.set((s, v) => {
        const a = an + 0.24 * v * Math.min(1, an + 0.35); // המפרש נפתח יותר למעלה
        const ch = E * ((1 - v) ** 0.86 * 0.97 + 0.035) * lerp(1, 0.93, 1 - reef);
        const bel = ch * 0.115 * (1 - b.luff * 0.8) * Math.sin(Math.PI * s ** 0.78) * Math.sin(Math.PI * Math.min(1, v * 1.3 + 0.12)) ** 0.5 + shake(s, v);
        const d = s * ch;
        return [sd * (Math.sin(a) * d + Math.cos(a) * bel), y0 + 0.02 * s * E + v * H, MAST_Z + 0.1 + Math.cos(a) * d - Math.sin(a) * bel];
      });
    }
    // המפרש הקדמי נפתח מגלגלת על הכבל
    {
      const open = up * lerp(0.55, 1, (reef - 0.36) / 0.64);
      const T = [0, 1.62, -5.92];
      const P = [0, TOP - 1.0, MAST_Z - 0.12];
      const a = Math.min(an * 0.92 + 0.16, 1.25);
      const J = 5.5 * open;
      this.genoa.set((s, v) => {
        const lx = 0;
        const ly = lerp(T[1], P[1], v);
        const lz = lerp(T[2], P[2], v);
        const ch = J * ((1 - v) ** 1.02) + 0.03 + 0.05 * (1 - open);
        const tw = a + 0.26 * v;
        const bel = ch * 0.135 * (1 - b.luff * 0.8) * Math.sin(Math.PI * s ** 0.8) + shake(s, v) * 1.2;
        const d = s * ch;
        return [lx + sd * (Math.sin(tw) * d + Math.cos(tw) * bel), ly + s * ch * 0.10 + (v < 0.02 ? 0 : 0), lz + Math.cos(tw) * d - Math.sin(tw) * bel];
      });
    }
    // הדגל עם הרוח
    const p = this.flagMesh.geometry.attributes.position;
    const f0 = this.flagBase;
    for (let i = 0; i < p.count; i += 1) {
      const u = f0[i * 3] / 0.75;
      p.setXYZ(i, f0[i * 3], f0[i * 3 + 1] - u * u * 0.12 * (1 - Math.min(1, b.aw / 5)), Math.sin(t * (5 + b.aw * 0.6) - u * 6) * 0.05 * u);
    }
    p.needsUpdate = true;
    this.flagMesh.rotation.y = -b.awa + Math.PI / 2 + Math.PI;
    if (frame % 12 === 0) this.drawScreen(info);
  }

  dispose() {
    this.root.traverse((o) => {
      o.geometry?.dispose();
    });
    this.mat.dispose();
    this.sailMat.dispose();
    this.st.dispose();
  }
}
