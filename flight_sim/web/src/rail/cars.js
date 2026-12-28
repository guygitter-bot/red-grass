// הכלים על הפסים: קטרים, קרונות נוסעים וקרונות משא. z שלילי = קדימה, y=0 הוא ראש הפס. הצביעה שלנו, לא של חברת רכבות
import * as THREE from 'three';
import { C, Kit } from '../sea/parts.js';
import { LENGTH } from './trains.js';
import { K } from './paint.js';

const BLUE = [0.018, 0.10, 0.30];
const DARK = { c: [0.035, 0.037, 0.04], r: 0.8 };
const STEEL = { c: [0.20, 0.20, 0.21], r: 0.55, m: 0.6 };
const GLASS = { c: [0.012, 0.018, 0.024], r: 0.06 };

/** עגלה עם שני סרנים */
function bogie(kit, z, wheel = 0.46) {
  for (const a of [-1.25, 1.25]) {
    for (const s of [-1, 1]) {
      kit.cyl(wheel, wheel, 0.13, s * 0.80, wheel, z + a, { ...STEEL, rot: [0, 0, Math.PI / 2], seg: 18 });
      kit.box(0.2, 0.26, 0.34, s * 1.02, wheel + 0.02, z + a, DARK);
    }
    kit.cyl(0.08, 0.08, 1.6, 0.8, wheel, z + a, { ...DARK, rot: [0, 0, Math.PI / 2], seg: 6 });
  }
  for (const s of [-1, 1]) kit.box(0.12, 0.2, 3.3, s * 1.03, wheel + 0.2, z, DARK).box(0.18, 0.34, 0.5, s * 1.05, wheel + 0.12, z, { c: [0.09, 0.09, 0.1] });
  kit.box(2, 0.2, 0.7, 0, wheel + 0.28, z, DARK);
}
/** חתך רוחב עגול למעלה: [x, y] מצד לצד */
const hoop = (w, y0, y1, top, n = 7) => {
  const o = [[-w, y0], [-w, y0 + (y1 - y0) * 0.5], [-w * 0.985, y1]];
  for (let i = 1; i < n; i += 1) {
    const a = Math.PI * (1 - i / n);
    o.push([Math.cos(a) * w * 0.97, y1 + Math.sin(a) ** 0.8 * (top - y1)]);
  }
  o.push([w * 0.985, y1], [w, y0 + (y1 - y0) * 0.5], [w, y0]);
  return o;
};
/** גוף שנמתח בין חתכים: secs = [[z, חתך], ...] */
const loft = (kit, secs, o) => kit.grid(secs.map(([z, h]) => h.map(([x, y]) => [x, y, z])), o);
const cap = (kit, z, h, o) => {
  const s = new THREE.Shape(h.map(([x, y]) => new THREE.Vector2(x, y)));
  return kit.add(new THREE.ShapeGeometry(s).translate(0, 0, z), o);
};
function buffers(kit, z, f) {
  for (const s of [-1, 1]) kit.cyl(0.09, 0.09, 0.42, s * 0.88, 1.05, z, { ...DARK, rot: [(Math.PI / 2) * f, 0, 0], seg: 10 }).cyl(0.23, 0.23, 0.05, s * 0.88, 1.05, z + f * 0.42, { ...STEEL, rot: [Math.PI / 2, 0, 0], seg: 16 });
  kit.box(0.2, 0.26, 0.6, 0, 0.98, z + f * 0.25, DARK);
}

function coach() {
  const k = new Kit();
  const L = LENGTH.coach / 2 - 0.35;
  const h = hoop(1.45, 0.82, 3.45, 4.05);
  loft(k, [[-L, h], [L, h]], { c: BLUE, k: K.side });
  for (const s of [-1, 1]) cap(k, s * L, h, { c: [0.10, 0.11, 0.12], r: 0.7 }).box(1.1, 2.3, 0.5, 0, 2.1, s * (L + 0.18), { c: [0.03, 0.03, 0.03], r: 1 });
  k.box(2.7, 0.3, L * 2, 0, 0.78, 0, DARK);
  for (const [z, l] of [[-3.4, 3.2], [0.8, 2.6], [4, 2]]) k.box(2.4, 0.55, l, 0, 0.5, z, { c: [0.07, 0.075, 0.08], r: 0.8 });
  for (const z of [-6, 0, 6]) k.slab(1.7, 0.24, 3.4, 0, 3.92, z, { c: [0.33, 0.34, 0.35], r: 0.7 });
  for (const s of [-1, 1]) bogie(k, s * 8.7);
  return k.done();
}

function old() {
  // קרון עץ ישן
  const k = new Kit();
  const L = LENGTH.old / 2 - 0.35;
  const wood = { c: [0.17, 0.055, 0.03], r: 0.5 };
  k.box(2.75, 1.05, L * 2, 0, 1.55, 0, wood).box(2.75, 0.42, L * 2, 0, 3.08, 0, wood);
  for (let i = 0; i <= 9; i += 1) k.box(2.76, 0.9, 0.26, 0, 2.45, -L + 0.13 + (i / 9) * (L * 2 - 0.26), wood);
  k.box(2.62, 0.85, L * 2 - 0.3, 0, 2.46, 0, { c: [1, 0.72, 0.4], k: K.lamp, r: 0.2 }).box(2.64, 0.85, L * 2 - 0.32, 0, 2.46, 0, { c: [0.03, 0.028, 0.025], r: 0.12 });
  k.box(2.79, 0.06, L * 2, 0, 2.02, 0, { c: C.gold, r: 0.5 });
  loft(k, [[-L - 0.35, hoop(1.5, 3.25, 3.3, 3.85)], [L + 0.35, hoop(1.5, 3.25, 3.3, 3.85)]], { c: [0.16, 0.16, 0.165], r: 0.85 });
  k.box(2.6, 0.3, L * 2, 0, 0.92, 0, DARK);
  for (const s of [-1, 1]) {
    bogie(k, s * (L - 2.6), 0.43);
    buffers(k, s * L, s);
  }
  return k.done();
}

function electric(diesel = false) {
  const k = new Kit();
  const L = LENGTH.electric / 2 - 0.5;
  const w = 1.48;
  const body = diesel ? [0.62, 0.64, 0.66] : [0.80, 0.81, 0.82];
  const h = hoop(w, 0.95, 3.2, 3.85);
  const lean = (z, f) => h.map(([x, y]) => [x * (1 - 0.06 * f), y - (y > 3 ? 0.12 * f : 0)]).map((p) => [...p, z]);
  // החזית משופעת: כל נקודה גבוהה יותר נסוגה לאחור
  const rows = [];
  const nose = (s) => {
    const f = [];
    for (const t of [1, 0.5, 0]) f.push(lean(0, t).map(([x, y]) => [x, y, s * (L - (1 - t) * 1.3 - t * Math.max(0, y - 1.75) * 0.42)]));
    return f;
  };
  const a = nose(-1);
  const b = nose(1).reverse();
  rows.push(...a, ...b);
  k.grid(rows, { c: body, r: 0.32 });
  for (const s of [-1, 1]) {
    // פנים: מצח כחול, שמשה, פנסים
    const at = (y, o = 0) => s * (L - Math.max(0, y - 1.75) * 0.42 + o);
    const quad = (y0, y1, w0, w1, c) => k.grid([[[-w0, y0, at(y0, 0.015)], [w0, y0, at(y0, 0.015)]], [[-w1, y1, at(y1, 0.015)], [w1, y1, at(y1, 0.015)]]], c);
    quad(0.95, 1.75, 1.39, 1.39, { c: BLUE, r: 0.35 });
    quad(1.75, 2.15, 1.39, 1.37, { c: BLUE, r: 0.35 });
    quad(2.15, 3.12, 1.3, 1.18, GLASS);
    k.box(0.07, 1.05, 0.07, 0, 2.63, at(2.63, 0.02), { c: BLUE, rot: [s * -0.4, 0, 0] });
    quad(3.12, 3.62, 1.3, 0.8, { c: body, r: 0.32 });
    for (const x of [-1, 1]) {
      k.cyl(0.15, 0.15, 0.06, x * 1.02, 1.45, at(1.45), { c: [1, 0.95, 0.8], k: s < 0 ? K.glow : K.lamp, rot: [Math.PI / 2, 0, 0], seg: 14 }).cyl(0.09, 0.09, 0.06, x * 0.70, 1.45, at(1.45), { c: [0.5, 0.02, 0.01], r: 0.2, rot: [Math.PI / 2, 0, 0], seg: 12 });
      k.box(0.03, 0.75, 0.55, x * 1.475, 2.65, s * (L - 1.35), GLASS).box(0.03, 1.9, 0.06, x * 1.475, 2.05, s * (L - 1.85), DARK);
    }
    k.cyl(0.13, 0.13, 0.05, 0, 3.42, at(3.42, -0.02), { c: [1, 0.95, 0.8], k: s < 0 ? K.glow : K.lamp, rot: [Math.PI / 2, 0, 0], seg: 12 });
    k.box(2.6, 0.5, 0.18, 0, 0.62, s * (L - 0.05), DARK);
    buffers(k, s * (L + 0.05), s);
    bogie(k, s * 5.1, 0.56);
  }
  for (const s of [-1, 1]) {
    // הצד: פס כחול ורשתות אוורור
    k.box(0.02, 0.5, L * 2 - 1.1, s * (w + 0.002), 1.25, 0, { c: BLUE, r: 0.35 });
    for (let i = 0; i < 6; i += 1) k.box(0.03, 0.62, 1.5, s * w, 2.62, -4.6 + i * 1.85, { c: [0.10, 0.105, 0.11], r: 0.7 });
    for (let i = 0; i < 6; i += 1) for (let j = 0; j < 5; j += 1) k.box(0.035, 0.03, 1.44, s * (w + 0.01), 2.38 + j * 0.12, -4.6 + i * 1.85, { c: [0.3, 0.31, 0.32], r: 0.5 });
  }
  k.box(2.5, 0.65, 4.6, 0, 0.62, 0, { c: [0.08, 0.085, 0.09], r: 0.8 });
  if (diesel) {
    k.slab(1.7, 0.4, 3.6, 0, 3.78, 1.4, { c: [0.18, 0.18, 0.19] }).box(0.6, 0.5, 0.35, 0, 4.0, -2.2, DARK).cyl(0.62, 0.62, 0.08, 0, 4.15, 2.3, { ...DARK, seg: 18 }).cyl(0.62, 0.62, 0.08, 0, 4.15, 0.6, { ...DARK, seg: 18 });
  } else {
    // פנטוגרף: נוגע בחוט שבגובה 5.5
    k.slab(1.9, 0.3, 9, 0, 3.72, 0, { c: [0.36, 0.37, 0.38], r: 0.7 });
    for (const x of [-0.45, 0.45]) k.tube([[x, 4.05, 4.6], [x * 0.7, 4.75, 5.9], [x * 0.9, 5.45, 4.5]], 0.035, { c: [0.35, 0.03, 0.02], r: 0.5 });
    k.box(1.7, 0.05, 0.3, 0, 5.46, 4.5, DARK).box(1.2, 0.1, 1.4, 0, 4.06, 4.7, STEEL);
    for (const x of [-0.7, 0.7]) for (const z of [4, 5.4]) k.cyl(0.07, 0.07, 0.3, x, 3.9, z, { c: [0.3, 0.12, 0.06], seg: 8 });
  }
  return k.done();
}

/** קטר קיטור: דוד שחור, ארובה, תא נהג וטנדר. הגלגלים המניעים נפרדים (wheels) */
function steam() {
  const k = new Kit();
  const blk = { c: [0.022, 0.024, 0.027], r: 0.32 };
  const red = { c: [0.36, 0.02, 0.012], r: 0.5 };
  const brass = { c: [0.78, 0.50, 0.16], m: 0.85, r: 0.25 };
  const lie = (r, l, y, z, o) => k.cyl(r, r, l, 0, y, z, { rot: [Math.PI / 2, 0, 0], seg: 28, ...o });
  // z = -8.4 החזית. דוד מ-‎7.6- עד ‎2.0-
  lie(0.86, 1.5, 2.62, -7.7, blk);
  lie(0.80, 4.6, 2.62, -6.2, { c: [0.03, 0.055, 0.04], r: 0.28 });
  for (const z of [-6.15, -4.9, -3.7, -2.4]) lie(0.815, 0.07, 2.62, z, brass);
  k.cyl(0.7, 0.7, 0.05, 0, 2.62, -7.76, { ...blk, rot: [Math.PI / 2, 0, 0], seg: 26 }).cyl(0.09, 0.09, 0.12, 0, 2.62, -7.85, { ...brass, rot: [Math.PI / 2, 0, 0], seg: 12 });
  k.cyl(0.2, 0.17, 0.75, 0, 3.4, -7.15, { ...blk, seg: 20 }).cyl(0.24, 0.27, 0.14, 0, 4.12, -7.15, { ...brass, seg: 20 });
  k.cyl(0.3, 0.3, 0.38, 0, 3.32, -5.2, { ...brass, seg: 20 }).ball(0.3, 0, 3.7, -5.2, { ...brass, half: true, seg: 20 }).cyl(0.27, 0.27, 0.35, 0, 3.32, -3.4, { ...blk, seg: 18 }).ball(0.27, 0, 3.66, -3.4, { ...blk, half: true });
  k.cyl(0.05, 0.05, 0.4, 0.25, 3.35, -2.5, brass);
  // שלדה, מגיני גלגלים וצילינדרים
  k.box(1.1, 0.4, 8.6, 0, 1.25, -3.9, blk).box(2.7, 0.07, 7.2, 0, 1.78, -4.2, blk).box(2.72, 0.12, 7.2, 0, 1.70, -4.2, red);
  k.box(2.6, 0.42, 0.2, 0, 1.05, -8.35, red);
  for (const s of [-1, 1]) {
    k.cyl(0.3, 0.3, 1.0, s * 1.13, 0.86, -6.75, { ...blk, rot: [Math.PI / 2, 0, 0], seg: 18 }).cyl(0.31, 0.31, 0.05, s * 1.13, 0.86, -7.72, { ...brass, rot: [Math.PI / 2, 0, 0], seg: 18 });
    for (const z of [-7.55, -6.15]) k.cyl(0.4, 0.4, 0.12, s * 0.78, 0.4, z + 0.2, { ...red, rot: [0, 0, Math.PI / 2], seg: 16 });
    k.tube([[s * 0.92, 3.0, -7.4], [s * 0.98, 3.0, -2.2]], 0.025, brass);
    k.cyl(0.14, 0.14, 0.16, s * 0.85, 1.55, -8.5, { ...brass, rot: [Math.PI / 2, 0, 0], seg: 14 }).cyl(0.115, 0.115, 0.03, s * 0.85, 1.55, -8.53, { c: [1, 0.86, 0.6], k: K.glow, rot: [Math.PI / 2, 0, 0], seg: 14 });
  }
  buffers(k, -8.4, -1);
  // תא הנהג
  const cab = { c: [0.03, 0.055, 0.04], r: 0.35 };
  for (const s of [-1, 1]) k.box(0.07, 1.15, 2.3, s * 1.36, 2.3, -0.75, cab).box(0.07, 0.9, 0.35, s * 1.36, 3.25, -1.72, cab).box(0.07, 0.9, 0.3, s * 1.36, 3.25, 0.25, cab).box(0.08, 0.05, 2.3, s * 1.37, 2.88, -0.75, brass);
  k.box(2.7, 1.2, 0.07, 0, 2.3, -1.88, cab);
  for (const x of [-0.98, 0, 0.98]) k.box(x ? 0.2 : 1.0, 0.95, 0.06, x * 1.24, 3.3, -1.88, cab);
  loft(k, [[-2.2, hoop(1.52, 3.7, 3.72, 4.08)], [0.8, hoop(1.52, 3.7, 3.72, 4.08)]], { c: [0.022, 0.024, 0.027], r: 0.6 });
  k.box(2.6, 0.1, 2.6, 0, 1.72, -0.7, DARK).box(1.5, 1.7, 0.4, 0, 2.6, -1.65, { c: [0.05, 0.045, 0.04], r: 0.7 }).cyl(0.24, 0.24, 0.05, 0, 2.2, -1.42, { c: [1, 0.35, 0.06], k: K.glow, rot: [Math.PI / 2, 0, 0], seg: 14 });
  // טנדר עם פחם
  k.box(2.65, 1.5, 6.2, 0, 2.05, 4.9, cab).box(2.67, 0.05, 6.2, 0, 2.78, 4.9, brass).box(2.5, 0.35, 6.3, 0, 1.15, 4.9, blk);
  for (let i = 0; i < 46; i += 1) {
    const x = ((i * 0.618) % 1) - 0.5;
    const z = ((i * 0.377) % 1) - 0.5;
    k.box(0.5, 0.36, 0.5, x * 1.9, 2.85 + 0.28 * (1 - Math.abs(x) * 1.6), 4.2 + z * 4.2, { c: [0.012, 0.012, 0.014], r: 0.35, rot: [i, i * 2.1, i * 0.7] });
  }
  bogie(k, 3.1, 0.45);
  bogie(k, 6.6, 0.45);
  buffers(k, 8, 1);
  return k.done();
}
/** גלגל מניע אדום עם חישורים; המרכז בראשית */
export function driver() {
  const k = new Kit();
  const red = { c: [0.36, 0.02, 0.012], r: 0.5 };
  for (const s of [-1, 1]) {
    k.add(new THREE.TorusGeometry(0.72, 0.06, 6, 26).rotateY(Math.PI / 2).translate(s * 0.80, 0, 0), STEEL).add(new THREE.TorusGeometry(0.64, 0.045, 6, 24).rotateY(Math.PI / 2).translate(s * 0.80, 0, 0), red);
    for (let i = 0; i < 6; i += 1) k.box(0.07, 1.26, 0.07, s * 0.80, 0, 0, { ...red, rot: [(i / 6) * Math.PI, 0, 0] });
    k.cyl(0.14, 0.14, 0.14, s * 0.80 + 0.07, 0, 0, { ...STEEL, rot: [0, 0, Math.PI / 2] }).box(0.1, 0.42, 0.62, s * 0.80, -0.36, 0, red);
  }
  return k.done();
}
export const DRIVERS = [-5.15, -3.75, -2.35];
/** מוט שמחבר את הגלגלים */
export function rod() {
  return new Kit().box(0.06, 0.13, 2.95, 0, 0, 0, { c: [0.6, 0.6, 0.62], m: 0.9, r: 0.25 }).done();
}

const COLORS = [[0.30, 0.045, 0.02], [0.02, 0.12, 0.28], [0.25, 0.25, 0.26], [0.03, 0.17, 0.10]];
function wagon(kind) {
  const k = new Kit();
  const L = LENGTH.box / 2 - 0.45;
  k.box(2.5, 0.28, L * 2, 0, 1.05, 0, DARK);
  for (const s of [-1, 1]) {
    bogie(k, s * (L - 1.9));
    buffers(k, s * L, s);
  }
  if (kind === 'tank') {
    k.cyl(1.32, 1.32, L * 2 - 1.1, 0, 2.55, -L + 0.55, { c: [0.52, 0.53, 0.54], r: 0.4, rot: [Math.PI / 2, 0, 0], seg: 26 });
    for (const s of [-1, 1]) k.ball(1.32, 0, 2.55, s * (L - 0.55), { c: [0.52, 0.53, 0.54], r: 0.4, scale: [1, 1, 0.3], seg: 24 });
    k.cyl(0.35, 0.35, 0.3, 0, 3.8, 0, STEEL).box(0.7, 0.05, 8, 0, 3.92, 0, STEEL).box(2.67, 0.35, 2.4, 0, 2.6, 0, { c: BLUE, r: 0.5 });
  } else if (kind === 'flat') {
    // מכולה אחת ארוכה
    k.box(2.44, 2.6, L * 2 - 1.2, 0, 2.5, 0, { c: COLORS[1], r: 0.6 });
    for (let z = -L + 0.8; z < L - 0.7; z += 0.42) k.box(2.5, 2.4, 0.16, 0, 2.5, z, { c: COLORS[1].map((v) => v * 0.8), r: 0.65 });
  } else {
    k.box(2.7, 2.35, L * 2 - 0.2, 0, 2.38, 0, { c: COLORS[0], r: 0.75 });
    for (let z = -L + 0.3; z < L; z += 1.12) k.box(2.8, 2.3, 0.1, 0, 2.38, z, { c: COLORS[0].map((v) => v * 0.7), r: 0.8 });
    k.box(2.82, 2.05, 2.5, 0, 2.3, 0, { c: COLORS[0].map((v) => v * 1.25), r: 0.7 });
    loft(k, [[-L, hoop(1.42, 3.5, 3.55, 3.95)], [L, hoop(1.42, 3.5, 3.55, 3.95)]], { c: [0.22, 0.21, 0.2], r: 0.85 });
  }
  return k.done();
}
export const MODEL = { coach, old, electric: () => electric(false), diesel: () => electric(true), steam, box: () => wagon('box'), tank: () => wagon('tank'), flat: () => wagon('flat') };
