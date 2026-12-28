// תא הנהג: דלפק, שמשה, מסכים חיים, וידית שזזה יחד עם הידית שעל המסך. הראשית = חזית הקטר, בגובה הפסים
import * as THREE from 'three';
import { clamp } from '../lib/geo.js';
import { Kit } from '../sea/parts.js';
import { railMaterial } from './paint.js';

const GREY = { c: [0.17, 0.185, 0.20], r: 0.75 };
const DARK = { c: [0.035, 0.038, 0.042], r: 0.8 };
const LIGHT = { c: [0.42, 0.44, 0.45], r: 0.8 };
export const EYE = [-0.42, 2.72, 1.95];
export const INSIDE = 3.2; // כל התא קרוב מזה לעין הנהג, וכל מה שבחוץ רחוק יותר

export class Cab {
  constructor(U, dim, name) {
    this.root = new THREE.Group();
    this.mat = railMaterial(U, false, dim);
    this.name = name;
    const k = new Kit();
    // מסגרת השמשה: עמודים דקים, מצח ומדף
    for (const s of [-1, 1]) {
      k.tube([[s * 1.40, 1.9, 0.55], [s * 1.26, 3.35, 1.1]], 0.055, { ...GREY, seg: 10 });
      k.box(0.08, 1.25, 2.6, s * 1.45, 1.25, 1.95, GREY).box(0.08, 0.5, 2.6, s * 1.45, 3.5, 2.0, LIGHT).box(0.1, 1.5, 0.16, s * 1.44, 2.6, 1.7, GREY).box(0.1, 1.5, 0.6, s * 1.44, 2.6, 2.95, LIGHT);
    }
    k.box(0.05, 1.5, 0.05, 0.36, 2.62, 0.83, { ...DARK, rot: [0.36, 0, 0] });
    k.box(2.9, 0.42, 0.7, 0, 3.52, 1.25, LIGHT).box(2.9, 0.05, 2.6, 0, 3.7, 2.2, LIGHT).box(2.5, 0.14, 0.05, 0, 3.28, 1.02, DARK);
    k.box(2.9, 2.9, 0.1, 0, 2.3, 3.3, LIGHT).box(2.9, 0.06, 3, 0, 0.98, 1.9, DARK);
    // הדלפק: משטח משופע עם שתי כנפיים
    const deck = (x0, x1, z0, z1, y0, y1, o) => k.grid([[[x0, y0, z0], [x1, y0, z0]], [[x0, y1, z1], [x1, y1, z1]]], o);
    deck(-1.42, 1.42, 0.5, 0.98, 1.98, 1.96, DARK);
    k.box(2.84, 0.05, 0.5, 0, 1.965, 0.75, DARK).box(2.84, 0.42, 0.06, 0, 1.76, 0.99, { ...GREY, rot: [-0.5, 0, 0] });
    k.slab(2.84, 0.06, 0.62, 0, 1.6, 1.34, { ...GREY, round: 0.18 }).box(2.84, 0.6, 0.06, 0, 1.3, 1.05, GREY);
    k.box(1.24, 0.46, 0.05, -0.42, 2.14, 0.75, { ...DARK, rot: [-0.42, 0, 0] }).box(1.24, 0.03, 0.16, -0.42, 2.35, 0.745, DARK).box(0.5, 0.3, 0.05, 0.62, 2.03, 0.80, { ...GREY, rot: [-0.5, -0.25, 0] });
    for (let i = 0; i < 8; i += 1) k.cyl(0.02, 0.02, 0.02, 0.47 + (i % 4) * 0.1, 1.98 + (i > 3 ? 0.1 : 0), 0.84 - (i > 3 ? 0.05 : 0), { c: [[0.02, 0.35, 0.12], [0.5, 0.5, 0.5], [0.05, 0.2, 0.5], [0.5, 0.03, 0.02]][i % 4], k: 7, r: 0.4, rot: [1.1, 0, 0], seg: 10 });
    // כפתורים ומתגים
    for (let i = 0; i < 9; i += 1) k.cyl(0.018, 0.018, 0.02, 0.44 + (i % 3) * 0.07, 1.66, 1.28 + Math.floor(i / 3) * 0.07, { c: [[0.55, 0.04, 0.02], [0.6, 0.6, 0.6], [0.04, 0.3, 0.12]][i % 3], r: 0.4, seg: 10 });
    k.cyl(0.045, 0.045, 0.04, 0.78, 1.66, 1.33, { c: [0.6, 0.03, 0.02], r: 0.35, seg: 16 });
    k.box(0.34, 0.015, 0.24, 0.98, 1.67, 1.38, { c: [0.75, 0.74, 0.7], r: 0.9, rot: [0, -0.2, 0] });
    // מגבים, מחוץ לזכוכית
    for (const x of [-0.95, 0.75]) k.tube([[x, 2.02, 0.5], [x + 0.42, 2.12, 0.55], [x + 0.62, 2.5, 0.68]], 0.012, DARK);
    this.body = new THREE.Mesh(k.done(), this.mat);
    this.body.receiveShadow = true;
    this.body.castShadow = true;
    const h = new Kit().box(0.035, 0.24, 0.05, 0, 0.12, 0, { c: [0.5, 0.51, 0.52], r: 0.3, m: 0.8 }).slab(0.15, 0.05, 0.07, 0, 0.23, 0, { ...DARK, round: 0.03 });
    this.lever = new THREE.Mesh(h.done(), this.mat);
    this.lever.position.set(-0.98, 1.64, 1.33);
    const base = new THREE.Mesh(new Kit().slab(0.16, 0.04, 0.36, -0.98, 1.64, 1.33, { ...DARK, round: 0.04 }).done(), this.mat);
    this.root.add(this.body, this.lever, base);
    // מסך אחד רחב: מהירות באמצע, תחנה הבאה, ובלמים
    this.c = document.createElement('canvas');
    this.c.width = 1024;
    this.c.height = 340;
    this.x = this.c.getContext('2d');
    this.tex = new THREE.CanvasTexture(this.c);
    this.tex.colorSpace = THREE.SRGBColorSpace;
    this.tex.anisotropy = 4;
    this.scr = new THREE.MeshBasicMaterial({ map: this.tex });
    const plate = new THREE.Mesh(new THREE.PlaneGeometry(1.14, 0.378), this.scr);
    plate.position.set(-0.42, 2.15, 0.785);
    plate.rotation.x = -0.42;
    this.root.add(plate);
    this.n = 0;
  }

  update(g, { limit, advise, next, left }) {
    this.lever.rotation.x = -g.lever * 0.55;
    if (this.n++ % 4) return;
    const x = this.x;
    const v = Math.abs(g.v) * 3.6;
    const F = (px, w = 600) => {
      x.font = `${w} ${px}px "IBM Plex Sans Hebrew", Arial, sans-serif`;
    };
    x.fillStyle = '#04121f';
    x.fillRect(0, 0, 1024, 340);
    // מד המהירות
    const cx = 330;
    const cy = 184;
    const R = 142;
    const max = Math.max(100, Math.ceil(g.T.max / 20) * 20);
    const an = (q) => Math.PI * (0.8 + 1.4 * clamp(q / max, 0, 1.02));
    x.lineCap = 'butt';
    x.lineWidth = 12;
    x.strokeStyle = '#2b5d8b';
    x.beginPath();
    x.arc(cx, cy, R, an(0), an(max));
    x.stroke();
    x.strokeStyle = '#fff';
    x.beginPath();
    x.arc(cx, cy, R, an(0), an(Math.min(limit, max)));
    x.stroke();
    x.fillStyle = '#dcecfb';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    F(22);
    for (let q = 0; q <= max; q += 20) {
      const a = an(q);
      x.fillText(String(q), cx + Math.cos(a) * (R - 32), cy + Math.sin(a) * (R - 32));
    }
    const a = an(v);
    x.strokeStyle = v > limit + 3 ? '#ff5b4d' : '#7cc4ff';
    x.lineWidth = 9;
    x.beginPath();
    x.moveTo(cx, cy);
    x.lineTo(cx + Math.cos(a) * (R - 12), cy + Math.sin(a) * (R - 12));
    x.stroke();
    x.fillStyle = '#04121f';
    x.beginPath();
    x.arc(cx, cy, 52, 0, 7);
    x.fill();
    x.fillStyle = '#fff';
    F(58, 700);
    x.fillText(String(Math.round(v)), cx, cy + 3);
    // בלם וכוח
    const bar = (at, k, c, t) => {
      x.fillStyle = '#12324f';
      x.fillRect(at, 60, 38, 220);
      x.fillStyle = c;
      x.fillRect(at, 280 - 220 * clamp(k, 0, 1), 38, 220 * clamp(k, 0, 1));
      x.fillStyle = '#dcecfb';
      F(24);
      x.fillText(t, at + 19, 308);
    };
    bar(48, g.pull, '#7cc4ff', 'כוח');
    bar(112, g.press, '#fff', 'בלם');
    x.textAlign = 'right';
    x.direction = 'rtl';
    x.fillStyle = '#9fc6ea';
    F(30);
    x.fillText('התחנה הבאה', 984, 62);
    x.fillText('מהירות מומלצת', 984, 214);
    x.fillStyle = '#fff';
    F(46, 700);
    x.fillText(next || '—', 984, 112);
    x.fillText(String(Math.max(0, Math.round(advise * 3.6))), 984, 266);
    x.textAlign = 'left';
    if (left != null) x.fillText(left > 1000 ? `${(left / 1000).toFixed(1)} ק״מ` : `${Math.max(0, Math.round(left))} מ׳`, 560, 112);
    this.tex.needsUpdate = true;
  }

  dispose() {
    this.root.traverse((o) => o.geometry?.dispose());
    this.mat.dispose();
    this.scr.dispose();
    this.tex.dispose();
  }
}
