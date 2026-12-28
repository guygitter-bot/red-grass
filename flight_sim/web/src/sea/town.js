// המעגן והעיר שמאחוריו: רציפים, שוברי גלים, יאכטות עוגנות, בתים, הרים וציוני דרך. הכול בקוד, לפי התיאור של הנמל ב-ports.js
import * as THREE from 'three';
import { fbm, ihash, lerp, rng, smooth } from '../lib/geo.js';
import { buildingMaterial, groundMaterial, treeMaterial } from '../three/materials.js';
import { palmGeo, treeGeo, unitGeos } from '../three/world.js';
import { C, KIND, Kit, finishParts, partMaterial } from './parts.js';
import { MOUTH } from './harbor.js';
import { moored, motor } from './boat.js';

const QUAY = 1.35;
const st = { c: C.stone, k: KIND.stone };
const cc = { c: C.conc, k: KIND.concrete };

/** גובה הקרקע מאחורי הרציף (z שלילי = פנימה ליבשה) */
export function landAt(p, x, z) {
  const d = -z;
  if (d < 0) return -3;
  let y = QUAY - 0.03 + smooth(40, 500, d) * 7;
  const cliff = p.marks.includes('cliff') ? 17 * smooth(66, 92, d) * smooth(60, 190, Math.abs(x)) : 0;
  y += cliff;
  const H = p.hill;
  if (H) {
    const n = fbm(x / 900 + p.seed, z / 900, p.seed);
    const n2 = fbm(x / 240 + p.seed, z / 240, p.seed + 7);
    const start = H.d * (H.steep ? 0.28 : 0.35);
    const rise = smooth(start, H.d * 1.15 + 300, d + (n - 0.5) * H.d * 0.5);
    const r = H.steep ? rise ** 0.75 : rise;
    const jag = H.desert ? 0.75 : 0.42;
    y += H.h * r * (1 - jag + jag * 1.7 * Math.abs(n - 0.5) * 2 + 0.2 * n2) + 26 * r * (n2 - 0.5);
    y *= 1 - 0.85 * smooth(H.d + 2600, H.d + 4400, d);
  }
  if (p.marks.includes('volcano')) {
    const r = Math.hypot(x - 2900 * (p.flip ? -1 : 1), z + 6300) / 3300;
    y += 1180 * Math.max(0, 1 - r) ** 1.7 * (1 - 0.35 * smooth(0.16, 0.02, r)) * (0.94 + 0.12 * fbm(x / 300, z / 300, 3));
  }
  if (p.marks.includes('sugarloaf')) {
    const r = Math.hypot(x + 720, (z + 520) * 1.15) / 250;
    y += 330 * Math.max(0, 1 - r * r) ** 0.62 * (0.97 + 0.06 * fbm(x / 40, z / 40, 2));
    const q = Math.hypot(x + 1150, z + 620) / 300;
    y += 170 * Math.max(0, 1 - q * q) ** 0.8;
  }
  return y;
}

// סוגי בתים: [סגנון החזית, צורה, רוחב, עומק, קומות מ, עד, סיכוי למגדל, גובה מגדל, צבעים]
const PASTEL = [[1.05, 0.82, 0.62], [1.08, 0.94, 0.72], [1.02, 0.72, 0.58], [1.1, 1.02, 0.88], [0.98, 0.86, 0.74], [0.92, 0.95, 0.98]];
const TOWN = {
  israel: { st: [0], form: 'box', w: [16, 26], h: [3, 8], tower: 0.10, th: [38, 74], gap: 14, tint: [[1.12, 1.1, 1.06]] },
  city: { st: [0, 0, 1], form: 'box', w: [15, 25], h: [3, 7], tower: 0.16, th: [60, 170], gap: 12, tint: [[1.12, 1.1, 1.06]] },
  towers: { st: [0, 1], form: 'box', w: [17, 27], h: [4, 9], tower: 0.24, th: [55, 135], gap: 20, tint: [[1.14, 1.12, 1.08]] },
  stone: { st: [2], form: 'box', w: [9, 16], h: [2, 4], tower: 0, th: [0, 0], gap: 4, tint: [[1.05, 0.98, 0.86], [1, 0.93, 0.8]] },
  resort: { st: [0], form: 'box', w: [30, 62], h: [4, 11], tower: 0.06, th: [44, 62], gap: 40, tint: [[1.2, 1.14, 1.02], [1.2, 1.17, 1.12], [1.15, 0.98, 0.82]] },
  white: { st: [0], form: 'box', w: [7, 13], h: [1, 3], tower: 0, th: [0, 0], gap: 4, tint: [[1.55, 1.55, 1.56], [1.5, 1.5, 1.5]] },
  red: { st: [0], form: 'house', w: [10, 17], h: [3, 5], tower: 0, th: [0, 0], gap: 5, tint: PASTEL },
  venice: { st: [0], form: 'house', w: [11, 19], h: [4, 5], tower: 0, th: [0, 0], gap: 1.5, tint: [[1.08, 0.72, 0.55], [1.1, 0.9, 0.66], [1.02, 0.62, 0.5], [1.12, 1.02, 0.86]] },
  riviera: { st: [0], form: 'box', w: [16, 30], h: [5, 11], tower: 0.12, th: [44, 92], gap: 9, tint: [[1.15, 1.04, 0.86], [1.18, 1.12, 1], [1.12, 0.92, 0.76]] },
  skyline: { st: [1, 1, 3, 4], form: 'box', w: [26, 48], h: [9, 24], tower: 0.42, th: [110, 330], gap: 16, tint: [[1, 1, 1]] },
};

export class Town {
  constructor(H, U, tier, leaf) {
    this.root = new THREE.Group();
    const p = H.port;
    this.p = p;
    this.tier = tier;
    this.H = H;
    const inst = finishParts(partMaterial(U, true));
    const solid = finishParts(partMaterial(U));
    this.mat = { inst, solid, build: buildingMaterial(U), ground: groundMaterial(U), tree: treeMaterial(U, leaf) };
    this.shade = [];
    this.ground(p);
    this.port(H, p);
    this.boats(H);
    this.town(p);
    this.trees(p, leaf);
  }

  mesh(g, m, cast = true) {
    const o = new THREE.Mesh(g, m);
    o.castShadow = cast;
    o.receiveShadow = true;
    this.root.add(o);
    return o;
  }

  ground(p) {
    const xs = [];
    const zs = [];
    const full = this.tier.id === 'full';
    for (let i = -60; i <= 60; i += 1) xs.push(Math.sign(i) * (Math.abs(i / 60) ** 1.9 * 7200 + Math.abs(i) * 3));
    for (let i = 0; i <= (full ? 84 : 60); i += 1) zs.push(-(3 + (i / (full ? 84 : 60)) ** 2 * 8800));
    const pos = [];
    const land = [];
    const shore = [];
    const idx = [];
    const arid = p.red ? 1 : p.town === 'white' ? 0.55 : p.town === 'israel' || p.town === 'city' ? 0.2 : 0.12;
    for (const z of zs) for (const x of xs) {
      const y = landAt(p, x, z);
      pos.push(x, y, z);
      const wood = p.red ? 0 : (p.hill?.green || 0) * smooth(12, 60, y) * smooth(0.3, 0.55, fbm(x / 400, z / 400, 11) + 0.18);
      land.push(0, arid, wood, p.red || y > 40 ? 0 : 0.35 * smooth(0.4, 0.6, fbm(x / 160, z / 160, 5)));
      shore.push(Math.abs(x) > 205 ? -z * 1.4 + 1 : 400);
    }
    const n = xs.length;
    for (let j = 0; j < zs.length - 1; j += 1) for (let i = 0; i < n - 1; i += 1) {
      const a = j * n + i;
      idx.push(a, a + 1, a + n, a + 1, a + n + 1, a + n);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('aLand', new THREE.Float32BufferAttribute(land, 4));
    g.setAttribute('aShore', new THREE.Float32BufferAttribute(shore, 1));
    g.setIndex(idx);
    g.computeVertexNormals();
    this.mesh(g, this.mat.ground, false).frustumCulled = false;
  }

  /** רציפים, מזחים, שוברי גלים ומגדלורים */
  port(H, p) {
    const K = new Kit();
    const { m } = H;
    // הרציף הראשי: קיר אבן, שפה ורחבה
    K.box(424, 4.4, 34, 0, QUAY - 2.2, -17, p.town === 'skyline' || p.town === 'towers' ? cc : st);
    K.box(424, 0.22, 0.7, 0, QUAY + 0.08, -0.3, { c: [0.52, 0.5, 0.45], k: KIND.concrete });
    for (let x = -200; x <= 200; x += 11) K.cyl(0.16, 0.13, 0.42, x, QUAY + 0.15, -1, { c: C.black, r: 0.5 }).cyl(0.2, 0.2, 0.1, x, QUAY + 0.55, -1, { c: C.black, r: 0.5 });
    // מזחי עץ צפים
    const pier = (x, l) => {
      K.box(2.6, 0.34, l, x * m, 0.52, l / 2, { c: [0.40, 0.33, 0.25], k: KIND.wood });
      for (const s of [-1, 1]) K.box(0.1, 0.42, l, x * m + s * 1.32, 0.46, l / 2, { c: C.grey, r: 0.8 });
      K.box(2.2, 0.5, l - 2, x * m, 0.1, l / 2, { c: [0.3, 0.3, 0.29], k: KIND.concrete });
      for (let z = 9; z < l; z += 18) {
        K.cyl(0.15, 0.15, 3.4, (x + 1.05) * m, -1, z, { c: [0.24, 0.22, 0.2], r: 0.9 }).cyl(0.16, 0.02, 0.2, (x + 1.05) * m, 2.4, z, { c: C.white });
      }
      for (let z = 6; z < l; z += 10.6) {
        // עמודי חשמל ומים, וקליטים
        K.box(0.22, 0.95, 0.2, (x - 0.95) * m, 1.15, z, { c: C.white, r: 0.4 }).box(0.16, 0.1, 0.22, (x - 0.95) * m, 1.55, z, { c: [1, 0.85, 0.6], k: KIND.lamp });
        for (const s of [-1, 1]) K.box(0.08, 0.1, 0.34, x * m + s * 1.15, 0.76, z + 3, { c: C.steel, m: 0.8, r: 0.4 });
      }
      K.box(1.6, 0.08, 6, x * m, 1.0, 1.4, { c: C.steel, r: 0.5, m: 0.6, rot: [0.13, 0, 0] });
    };
    for (const w of H.walls) if (w.kind === 'pier') pier(w.x1 * m, w.z2);
    // שוברי גלים: גוף בטון, חומה נמוכה, וסלעים משני הצדדים
    const R = rng(p.seed);
    const rocks = [];
    for (const w of H.walls) {
      if (w.kind !== 'rock') continue;
      const dx = w.x2 - w.x1;
      const dz = w.z2 - w.z1;
      const l = Math.hypot(dx, dz);
      const a = Math.atan2(dx, dz);
      K.box(5.2, 3.6, l + 2.5, (w.x1 + w.x2) / 2, 0.4, (w.z1 + w.z2) / 2, { ...cc, rot: [0, a, 0] });
      const nx = -dz / l;
      const nz = dx / l;
      const step = this.tier.id === 'full' ? 1.5 : 2.1;
      for (let t = 0; t < l; t += step) for (const s of [-1, 1]) for (let q = 0; q < 2; q += 1) {
        const o = s * (3.1 + q * 1.9 + R() * 0.8);
        rocks.push([w.x1 + (dx * t) / l + nx * o, 1.0 - q * 1.15 + R() * 0.5, w.z1 + (dz * t) / l + nz * o, 0.95 + R() * 0.75, R()]);
      }
    }
    const rg = new THREE.DodecahedronGeometry(1, 0);
    const rp = rg.attributes.position;
    for (let i = 0; i < rp.count; i += 1) {
      const k = 0.86 + 0.3 * ihash(Math.round(rp.getX(i) * 50), Math.round(rp.getY(i) * 50) + Math.round(rp.getZ(i) * 70), 3);
      rp.setXYZ(i, rp.getX(i) * k * 1.2, rp.getY(i) * k * 0.8, rp.getZ(i) * k);
    }
    rg.computeVertexNormals();
    const rk = new Kit().add(rg, { c: p.red ? [0.35, 0.27, 0.2] : [0.36, 0.34, 0.3], k: KIND.concrete }).done();
    rg.dispose();
    this.instances(rk, rocks.map(([x, y, z, s, r]) => ({ p: [x, y, z], s: [s, s, s], q: [r * 6, r * 17, r * 11], t: [1, 1, 1] })), this.mat.inst);
    // המגדלורים של הכניסה: אדום וירוק
    for (const l of H.lights) {
      const c = l.red ? C.red : C.green;
      K.cyl(2.6, 2.5, 1.2, l.x, 1.6, l.z, { ...cc, seg: 20 }).cyl(0.95, 0.72, 5.6, l.x, 2.8, l.z, { c, r: 0.5, seg: 20 }).cyl(1.15, 1.15, 0.16, l.x, 8.4, l.z, { c: C.white, seg: 20 });
      K.cyl(0.62, 0.62, 0.95, l.x, 8.55, l.z, { c: l.red ? [0.9, 0.05, 0.03] : [0.04, 0.8, 0.3], k: KIND.lamp, r: 0.1, seg: 14 }).cyl(0.75, 0.05, 0.6, l.x, 9.5, l.z, { c, r: 0.5, seg: 20 });
      K.cyl(0.98, 0.9, 1.1, l.x, 4.7, l.z, { c: C.white, r: 0.5, seg: 20 });
      for (let i = 0; i < 10; i += 1) K.cyl(0.025, 0.025, 0.8, l.x + Math.cos(i * 0.628) * 1.1, 8.5, l.z + Math.sin(i * 0.628) * 1.1, { c: C.white, seg: 5 });
    }
    // הטיילת: פנסים, ספסלים, שמשיות, ומשרד המעגן
    for (let x = -196; x <= 196; x += 28) {
      K.cyl(0.09, 0.06, 5.4, x, QUAY, -5, { c: C.black, r: 0.5, seg: 8 }).ball(0.24, x, QUAY + 5.5, -5, { c: [1, 0.84, 0.56], k: KIND.lamp, r: 0.3, seg: 10, seg2: 8 });
      K.box(1.8, 0.09, 0.5, x + 9, QUAY + 0.48, -6, { c: C.teak, r: 0.8 }).box(1.8, 0.5, 0.07, x + 9, QUAY + 0.75, -6.25, { c: C.teak, r: 0.8 });
      for (const s of [-0.7, 0.7]) K.box(0.08, 0.48, 0.45, x + 9 + s, QUAY + 0.24, -6, { c: C.black });
      if (ihash(x, 3, p.seed) < 0.6) for (let i = 0; i < 3; i += 1) {
        const ux = x + 13 + i * 3.6;
        const col = ihash(x, 9, p.seed) < 0.5 ? C.white : [0.05, 0.19, 0.42];
        K.cyl(0.035, 0.035, 2.5, ux, QUAY, -12, { c: C.white, seg: 6 }).cyl(1.6, 0.05, 0.6, ux, QUAY + 2.2, -12, { c: col, r: 0.9, seg: 8 }).cyl(0.5, 0.5, 0.05, ux, QUAY + 0.74, -12, { c: C.white, seg: 12 });
      }
    }
    K.slab(16, 4.2, 8, 176 * m, QUAY, -14, { c: C.white, r: 0.6, round: 0.4 }).slab(15.6, 1.7, 8.1, 176 * m, QUAY + 1.4, -14, { c: C.glass, r: 0.08, round: 0.3 }).slab(18, 0.35, 10, 176 * m, QUAY + 4.2, -14, { c: C.white, round: 0.4 });
    K.cyl(0.07, 0.05, 9, 166 * m, QUAY + 4, -14, { c: C.white, seg: 8 });
    this.marks(K, p, m);
    this.mesh(K.done(), this.mat.solid);
  }

  /** ציוני דרך: כל אחד פונקציה קטנה */
  marks(K, p, m) {
    const y = (x, z) => landAt(p, x, z);
    const dome = (x, h, z, r, c, o = {}) => K.ball(r, x, h, z, { c, half: true, seg: 26, seg2: 12, r: 0.35, ...o });
    const M = {
      terraces: () => {
        // גינות מדורגות וכיפה זהובה באמצע המדרון
        for (let i = 0; i < 19; i += 1) {
          const z = -430 - i * 37;
          const h = y(20, z);
          const w = 26 + 26 * Math.sin((Math.PI * (i + 1)) / 20) ** 0.5;
          K.box(w, 7, 21, 20, h - 1.2, z, { c: [0.07, 0.15, 0.04], r: 0.95 }).box(w + 2, 7.4, 1.4, 20, h - 1, z + 10.6, st).box(3.4, 7.8, 24, 20, h - 1.2, z, { c: [0.6, 0.56, 0.48], k: KIND.stone });
        }
        const z = -800;
        const h = y(20, z) + 3;
        K.box(34, 9, 30, 20, h + 4, z, { c: [0.66, 0.6, 0.48], k: KIND.stone }).box(20, 8, 20, 20, h + 12, z, { c: [0.68, 0.62, 0.5], k: KIND.stone });
        K.cyl(8, 8, 6, 20, h + 16, z, { c: [0.68, 0.62, 0.5], seg: 24 });
        dome(20, h + 22, z, 8.4, C.gold, { m: 0.8, r: 0.25, scale: [1, 1.25, 1] });
      },
      cranes: () => {
        for (let i = 0; i < 6; i += 1) {
          const x = (-420 - i * 78) * m;
          const c = i % 3 ? [0.05, 0.16, 0.36] : [0.52, 0.07, 0.03];
          const o = { c, r: 0.6 };
          for (const a of [-9, 9]) for (const b of [-26, -8]) K.box(1.5, 44, 1.5, x + a, 22, b, o);
          for (const b of [-26, -8]) K.box(19, 2, 1.6, x, 42, b, o).box(19, 1.6, 1.6, x, 16, b, o);
          for (const a of [-9, 9]) K.box(1.4, 1.8, 19, x + a, 42, -17, o);
          K.box(3, 2.8, 92, x, 46, 12, o).box(2, 26, 2, x, 58, -12, o);
          K.tube([[x, 70, -12], [x, 47, 52]], 0.35, o).tube([[x, 70, -12], [x, 47, 24]], 0.35, o).tube([[x, 70, -12], [x, 47, -32]], 0.35, o);
          K.box(5, 4, 9, x, 49, -26, { c: C.white });
        }
        const col = [[0.42, 0.06, 0.03], [0.04, 0.14, 0.3], [0.5, 0.24, 0.04], [0.06, 0.24, 0.16], [0.4, 0.4, 0.4]];
        for (let i = 0; i < 120; i += 1) K.box(12, 2.6, 2.5, (-400 - (i % 24) * 19) * m, QUAY + 1.3 + Math.floor(ihash(i, 1, 2) * 4) * 2.6, -44 - Math.floor(i / 24) * 3.2, { c: col[Math.floor(ihash(i, 5, 1) * 5)], r: 0.7 });
        K.box(980, 4.4, 60, -700 * m, QUAY - 2.2, -30, cc);
      },
      wall: () => {
        // חומת אבן עם שיניים ומגדלים, מאחורי הרציף
        const z = -40;
        K.box(300, 13, 6, -20, QUAY + 6.5, z, st);
        for (let x = -168; x < 128; x += 3.4) K.box(1.8, 1.6, 1.2, x, QUAY + 13.6, z + 2.4, st);
        for (const x of [-170, -96, -20, 56, 130]) {
          K.cyl(9, 8, 19, x, QUAY, z, { ...st, seg: 24 });
          for (let i = 0; i < 14; i += 1) K.box(1.6, 1.8, 1.4, x + Math.cos(i * 0.449) * 7.4, QUAY + 19.7, z + Math.sin(i * 0.449) * 7.4, { ...st, rot: [0, -i * 0.449, 0] });
        }
        K.box(7, 8, 7, 18, QUAY + 4, z + 0.4, { c: [0.05, 0.04, 0.035] });
      },
      mosque: () => {
        const z = -120;
        const h = y(40, z);
        K.box(24, 11, 24, 40, h + 5.5, z, st).cyl(9.6, 9.6, 3.5, 40, h + 11, z, { ...st, seg: 24 });
        dome(40, h + 14.5, z, 9.6, [0.05, 0.30, 0.20], { r: 0.5 });
        K.cyl(1.9, 1.6, 34, 56, h, z + 6, { ...st, seg: 14 }).cyl(2.5, 2.5, 1, 56, h + 27, z + 6, { ...st, seg: 14 }).cyl(1.8, 0.05, 6, 56, h + 34, z + 6, { c: [0.05, 0.28, 0.19], seg: 14 });
      },
      chimney: () => {
        K.cyl(7, 4.6, 120, -330 * m, 2, -190, { c: [0.62, 0.6, 0.57], k: KIND.concrete, seg: 26 }).cyl(4.95, 4.7, 8, -330 * m, 105, -190, { c: C.red, seg: 26 }).cyl(5.35, 5.1, 8, -330 * m, 89, -190, { c: C.red, seg: 26 });
        K.box(70, 28, 40, -380 * m, 15, -200, cc);
      },
      mills: () => {
        for (let i = 0; i < 3; i += 1) {
          const x = (-150 + i * 46) * m;
          const z = MOUTH + 1;
          K.cyl(3.4, 2.7, 8, x, 1.8, z, { ...st, seg: 18 }).cyl(3.1, 0.1, 3, x, 9.8, z, { c: [0.33, 0.22, 0.13], r: 0.95, seg: 18 });
          for (let a = 0; a < 8; a += 1) {
            const q = a * 0.785 + i;
            K.tube([[x, 9, z - 3.4], [x + Math.cos(q) * 5, 9 + Math.sin(q) * 5, z - 3.4]], 0.09, { c: C.brown });
            K.grid([[[x + Math.cos(q) * 1.4, 9 + Math.sin(q) * 1.4, z - 3.45], [x + Math.cos(q + 0.28) * 1.6, 9 + Math.sin(q + 0.28) * 1.6, z - 3.45]], [[x + Math.cos(q) * 4.9, 9 + Math.sin(q) * 4.9, z - 3.45], [x + Math.cos(q + 0.36) * 4.3, 9 + Math.sin(q + 0.36) * 4.3, z - 3.45]]], { c: C.white, r: 0.9 });
          }
        }
      },
      towers2: () => {
        const x = -206 * m;
        K.cyl(15, 13.5, 15, x, 0, 60, { ...st, seg: 30 }).cyl(9, 8.4, 9, x, 15, 60, { ...st, seg: 26 });
        for (let i = 0; i < 22; i += 1) K.box(2, 1.8, 1.4, x + Math.cos(i * 0.2856) * 12.9, 15.8, 60 + Math.sin(i * 0.2856) * 12.9, { ...st, rot: [0, -i * 0.2856, 0] });
      },
      domes: () => {
        for (let i = 0; i < 9; i += 1) {
          const x = -330 + i * 84 + ihash(i, 2, 1) * 30;
          const z = -(150 + ihash(i, 1, 1) * 190);
          const h = y(x, z);
          K.box(10, 7, 12, x, h + 3.5, z, { c: C.white, r: 0.8 });
          dome(x, h + 7, z, 4.6, [0.02, 0.13, 0.44], { r: 0.4 });
          K.box(1.2, 8, 3.4, x + 7, h + 8, z, { c: C.white, r: 0.8 });
        }
      },
      temple: () => {
        const x = 260;
        const z = -1050;
        const h = y(x, z);
        const w = { c: [0.66, 0.60, 0.48], r: 0.8 };
        K.box(190, 60, 130, x, h + 6, z, { c: [0.4, 0.34, 0.26], k: KIND.stone }).box(84, 4, 44, x, h + 38, z, w).box(84, 6, 44, x, h + 59, z, w).box(70, 5, 30, x, h + 64, z, w);
        for (let i = 0; i < 13; i += 1) for (const s of [-1, 1]) K.cyl(2.2, 1.8, 17, x - 38 + i * 6.35, h + 40, z + s * 18, { ...w, seg: 10 });
        for (let i = 1; i < 5; i += 1) for (const s of [-1, 1]) K.cyl(2.2, 1.8, 17, x + s * 38, h + 40, z - 18 + i * 7.2, { ...w, seg: 10 });
      },
      campanile: () => {
        const x = -34;
        const z = -58;
        K.box(13, 56, 13, x, 29, z, { c: [0.40, 0.17, 0.10], k: KIND.stone }).box(14.5, 11, 14.5, x, 61, z, { c: [0.62, 0.58, 0.5] }).box(13, 6, 13, x, 69, z, { c: [0.40, 0.17, 0.10] });
        K.add(new THREE.ConeGeometry(9.2, 20, 4).rotateY(Math.PI / 4).translate(x, 82, z), { c: [0.10, 0.26, 0.21], r: 0.6 }).ball(0.9, x, 92.5, z, { c: C.gold, m: 0.8, r: 0.3 });
        K.box(74, 20, 34, x + 72, 11, z - 4, { c: [0.68, 0.56, 0.48], k: KIND.stone });
        for (let i = 0; i < 17; i += 1) K.box(2, 9, 0.6, x + 37.5 + i * 4.3, 5.5, z + 13.2, { c: [0.72, 0.68, 0.6] }).box(2.2, 7.4, 0.3, x + 39.7 + i * 4.3, 5, z + 13.1, { c: [0.05, 0.045, 0.05] });
        for (const [dx, r] of [[96, 9], [118, 6.4], [138, 6.4]]) dome(x + dx, 27, z - 52, r, [0.40, 0.44, 0.45], { scale: [1, 1.2, 1] }).cyl(r, r, 12, x + dx, 15, z - 52, { c: [0.6, 0.55, 0.48], seg: 20 });
      },
      fort: () => {
        const x = -250 * m;
        K.box(60, 26, 46, x, 13, -20, st);
        for (const a of [-30, 30]) for (const b of [-43, 3]) K.cyl(9.5, 8.4, 34, x + a, 0, b, { ...st, seg: 22 });
      },
      twins: () => {
        for (const [x, c] of [[300, C.glass], [360, [0.35, 0.36, 0.38]]]) K.box(32, 150, 32, x * m, 76, -90, { c, r: 0.12, m: 0.4 });
        for (let i = 0; i < 38; i += 1) for (const x of [300, 360]) K.box(33, 0.7, 33, x * m, 5 + i * 3.9, -90, { c: C.white, r: 0.5 });
        K.grid([[[-262, 3, -20], [-262, 3, -44]], [[-245, 40, -20], [-245, 40, -44]], [[-222, 74, -22], [-222, 74, -42]], [[-226, 92, -26], [-226, 92, -38]]].map((r) => r.map(([a, b, c]) => [a * m, b, c])), { c: C.glass, r: 0.08, m: 0.5 });
      },
      flag: () => {
        const x = 300 * m;
        K.cyl(1.4, 0.7, 118, x, 2, -60, { c: C.white, r: 0.4, seg: 14 });
        const f = (a, b, c, o = 0) => K.grid([[[x, a, -60], [x + 46, a, -60 + 3]], [[x, b, -60], [x + 46, b, -60 + 3]]], { c, r: 0.9, o });
        f(118, 110, C.black);
        f(110, 102, C.white);
        f(102, 94, [0.02, 0.24, 0.09]);
        K.grid([[[x, 118, -59.7], [x, 118, -59.7]], [[x, 106, -59.7], [x + 22, 106, -58.2]], [[x, 94, -59.7], [x, 94, -59.7]]], { c: C.red, r: 0.9 });
      },
      statue: () => {
        const x = -560;
        const z = 560;
        const g = { c: [0.16, 0.36, 0.29], r: 0.75 };
        K.cyl(60, 54, 5, x, -1.5, z, { ...st, seg: 11 }).box(26, 22, 26, x, 14, z, st).box(17, 26, 17, x, 36, z, st);
        K.cyl(5.6, 3.2, 31, x, 49, z, { ...g, seg: 14 }).ball(2.7, x, 83.5, z, { ...g, scale: [0.9, 1.2, 0.9] }).cyl(1.5, 1.5, 3, x, 79, z, g);
        K.tube([[x + 2.4, 78, z], [x + 5, 86, z + 1], [x + 5.4, 94, z + 2]], 1.15, g).ball(1.7, x + 5.4, 96, z + 2, { c: C.gold, m: 0.7, r: 0.3 });
        K.tube([[x - 2.6, 78, z], [x - 4.6, 71, z + 2.6]], 1.2, g).box(3, 5, 1, x - 4.4, 71, z + 3.6, g);
        for (let i = 0; i < 7; i += 1) K.tube([[x, 85.5, z], [x + Math.cos(i * 0.524) * 5, 86 + Math.sin(i * 0.524) * 4.6, z]], 0.25, g);
        K.cyl(130, 120, 4, x - 40, -2.6, z + 6, { c: [0.13, 0.17, 0.07], seg: 18 });
      },
      sugarloaf: () => {},
      volcano: () => {},
      cliff: () => {},
      palms: () => {},
      arch: () => {
        // גשר קשת מפלדה מעל המים, משמאל למעגן
        const x0 = -760;
        const z = 40;
        const o = { c: [0.17, 0.18, 0.19], r: 0.7 };
        const top = (t) => 62 + 74 * (1 - (2 * t - 1) ** 2);
        const low = (t) => 12 + 104 * (1 - (2 * t - 1) ** 2);
        const N = 26;
        for (const s of [-18, 18]) for (let i = 0; i < N; i += 1) {
          const a = i / N;
          const b = (i + 1) / N;
          const X = (t) => x0 + t * 500;
          K.tube([[X(a), top(a), z + s], [X(b), top(b), z + s]], 1.7, o).tube([[X(a), low(a), z + s], [X(b), low(b), z + s]], 1.7, o).tube([[X(a), top(a), z + s], [X(b), low(b), z + s]], 0.8, o).tube([[X(b), top(b), z + s], [X(b), low(b), z + s]], 0.8, o);
          if (low(b) > 52) K.tube([[X(b), low(b), z + s], [X(b), 52, z + s]], 0.5, o);
        }
        K.box(620, 4, 42, x0 + 250, 50, z, o);
        for (const x of [x0 - 8, x0 + 508]) for (const s of [-18, 18]) K.box(17, 90, 13, x, 44, z + s, st);
      },
      shells: () => {
        const X = 335;
        const Z = 30;
        K.box(150, 9, 96, X, 2.5, Z, { c: [0.42, 0.33, 0.28], k: KIND.concrete });
        const shell = (x, z, s, d) => {
          for (const q of [-1, 1]) {
            const rows = [];
            for (let i = 0; i <= 8; i += 1) {
              const t = i / 8;
              const row = [];
              for (let j = 0; j <= 6; j += 1) {
                const a = j / 6;
                row.push([x + d * s * (0.95 * t ** 1.5 - 0.42 * a * (1 - t)), 7 + s * 1.12 * Math.sin(t * Math.PI * 0.5) * (1 - 0.30 * a * (1 - t)) , z + q * s * 0.52 * a ** 0.7 * (1 - t ** 1.6)]);
              }
              rows.push(row);
            }
            K.grid(rows, { c: [0.84, 0.83, 0.79], r: 0.25 });
          }
        };
        for (const [z, k] of [[Z - 24, 1], [Z + 22, 0.82]]) for (const [x, s, d] of [[30, 34, 1], [6, 50, 1], [-20, 38, 1], [-42, 27, -1]]) shell(X + x, z, s * k, d);
      },
    };
    for (const k of p.marks) M[k]?.();
  }

  instances(geo, list, mat, { cast = true, tint = true } = {}) {
    if (!list.length) return null;
    const im = new THREE.InstancedMesh(geo, mat, list.length);
    const o = new THREE.Object3D();
    const t = new Float32Array(list.length * 3);
    list.forEach((e, i) => {
      o.position.set(...e.p);
      o.rotation.set(...(e.q || [0, 0, 0]));
      o.scale.set(...(e.s || [1, 1, 1]));
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
      if (tint) t.set(e.t, i * 3);
    });
    if (tint) geo.setAttribute('aTint', new THREE.InstancedBufferAttribute(t, 3));
    im.castShadow = cast;
    im.receiveShadow = true;
    im.frustumCulled = false;
    this.root.add(im);
    return im;
  }

  boats(H) {
    const tint = (r) => (r < 0.62 ? [1, 1, 1] : r < 0.74 ? [0.2, 3.5, 1.2] : r < 0.82 ? [18, 0.8, 0.3] : r < 0.93 ? [-0.02, -0.05, -0.14] : [-0.25, -0.03, -0.03]);
    this.fleet = [];
    for (const [kind, geo] of [['sail', moored(this.tier.id !== 'full')], ['motor', motor()]]) {
      const list = H.boats.filter((b) => b.kind === kind);
      const im = this.instances(geo, list.map((b) => {
        const k = b.len / 12.4;
        return { p: [b.x, 0, b.z], q: [0, -b.h, 0], s: [b.beam / (kind === 'sail' ? 4 : 3.8), k * (0.94 + 0.12 * b.tint), k], t: tint(b.tint) };
      }), this.mat.inst);
      if (!im) continue;
      const f = { im, list, tint, near: list.length };
      // לצל מציירים רק את היאכטות שליד היאכטה שלנו (הן ראשונות ברשימה)
      im.onBeforeShadow = () => {
        im.count = f.near;
      };
      im.onAfterShadow = () => {
        im.count = f.list.length;
      };
      this.fleet.push(f);
    }
  }

  /** הקרובות קודם. near = כמה מהן יכולות להטיל צל בתוך התחום של seastage.shadows */
  sortBoats(at) {
    this.at = { x: at.x, z: at.z };
    const reach = this.tier.id === 'full' ? 200 : 130;
    for (const f of this.fleet) {
      const d = (b) => Math.hypot(b.x - at.x, b.z - at.z);
      f.list.sort((a, b) => d(a) - d(b));
      const far = f.list.findIndex((b) => d(b) > reach);
      f.near = far < 0 ? f.list.length : far;
      const t = f.im.geometry.attributes.aTint;
      f.list.forEach((b, i) => t.set(f.tint(b.tint), i * 3));
      t.needsUpdate = true;
    }
  }

  /** היאכטות העוגנות מתנדנדות מעט */
  update(t, at) {
    if (!this.at || Math.hypot(at.x - this.at.x, at.z - this.at.z) > 10) this.sortBoats(at);
    const o = new THREE.Object3D();
    o.rotation.order = 'YXZ';
    for (const { im, list } of this.fleet) {
      const sail = list[0].kind === 'sail';
      list.forEach((b, i) => {
        const k = b.len / 12.4;
        o.position.set(b.x, 0.035 * Math.sin(t * 0.9 + b.z), b.z);
        o.rotation.set(0.004 * Math.sin(t * 0.8 + b.x), -b.h, 0.013 * Math.sin(t * 1.05 + b.z * 0.7 + b.x));
        o.scale.set(b.beam / (sail ? 4 : 3.8), k * (0.94 + 0.12 * b.tint), k);
        o.updateMatrix();
        im.setMatrixAt(i, o.matrix);
      });
      im.instanceMatrix.needsUpdate = true;
    }
  }

  town(p) {
    const T = TOWN[p.town];
    const R = rng(p.seed * 31);
    const [ub, uc, uh, uo] = unitGeos();
    const box = [];
    const house = [];
    const max = { low: 420, phone: 800, full: 1500 }[this.tier.id];
    const behind = p.marks.includes('wall') ? -58 : p.town === 'venice' ? -38 : -48;
    const block = [[-50, 110, -90, 'campanile'], [-10, 90, -150, 'mosque']].filter((b) => p.marks.includes(b[3]));
    let z = behind;
    let row = 0;
    const deep = p.town === 'resort' ? 700 : p.hill?.steep ? 420 : 1700;
    while (-z < deep && box.length + house.length < max) {
      const d = lerp(...T.w, R()) * 0.75;
      const reach = Math.min(1500, 330 + row * 95);
      let x = -reach + R() * 20;
      while (x < reach && box.length + house.length < max) {
        const w = lerp(...T.w, R());
        const cx = x + w / 2;
        x += w + T.gap * (0.4 + R() * 1.3) + (R() < 0.12 ? 14 : 0);
        const zz = z - d / 2 - R() * 4;
        const y = landAt(p, cx, zz);
        const dy = Math.abs(landAt(p, cx, zz - d / 2) - landAt(p, cx, zz + d / 2));
        if (dy > d * (p.red ? 0.3 : 0.75) || y > (p.red ? 45 : 230) || R() < (row > 9 ? 0.3 : 0.06)) continue;
        if (p.marks.includes('terraces') && Math.abs(cx - 20) < (zz < -330 ? 46 : 16) + w / 2) continue;
        // על ההר יש פחות בתים ויותר ירוק
        if (p.hill?.green && y > 32 && R() < 0.35 + p.hill.green * 0.45) continue;
        if (block.some((b) => cx > b[0] - w / 2 && cx < b[1] + w / 2 && zz > b[2])) continue;
        const far = p.marks.includes('sugarloaf') && y > 60;
        if (far) continue;
        const tw = row > 0 && y < 34 && R() < T.tower;
        const fl = Math.round(lerp(...T.h, R() ** (p.town === 'skyline' ? 0.8 : 1.2)));
        const h = tw ? lerp(...T.th, R() ** 1.6) : fl * 3.1 + 0.9;
        const s = tw && p.town !== 'riviera' && p.town !== 'israel' && R() < 0.55 ? [1, 4, 3][Math.floor(R() * 3)] : T.st[Math.floor(R() * T.st.length)];
        const e = { p: [cx, y - 1.5 - dy * 0.6, zz], s: [tw ? Math.min(w, 30) : w, h + 1.5 + dy * 0.6, tw ? Math.min(d * 1.3, 28) : d], q: [0, (R() - 0.5) * 0.12, 0], info: [s, R(), 0], t: T.tint[Math.floor(R() * T.tint.length)] };
        if (T.form === 'house' && !tw && R() < 0.93) {
          e.s[1] *= 1.32;
          e.q[1] += R() < 0.35 ? Math.PI / 2 : 0;
          house.push(e);
        } else box.push(e);
      }
      z -= d + T.gap * (0.7 + R() * 0.5) + (row % 3 === 2 ? 8 : 0);
      row += 1;
    }
    for (const [g, list] of [[ub, box], [uh, house]]) {
      if (!list.length) continue;
      const q = g.clone();
      q.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((e) => e.info)), 3));
      const im = this.instances(q, list, this.mat.build, { tint: false });
      const col = new THREE.Color();
      list.forEach((e, i) => im.setColorAt(i, col.setRGB(...e.t)));
    }
    [ub, uc, uh, uo].forEach((g) => {
      g.dispose();
    });
    this.count = box.length + house.length;
  }

  trees(p, leaf) {
    const R = rng(p.seed + 3);
    const n = this.tier.trees ? (this.tier.id === 'full' ? 900 : 260) : 0;
    const palms = [];
    const list = [];
    if (p.marks.includes('palms') || ['israel', 'city', 'towers', 'resort', 'riviera'].includes(p.town)) for (let x = -198; x < 200; x += p.marks.includes('palms') ? 11 : 19) palms.push({ p: [x + R() * 3, QUAY, -20 - R() * 3], s: [1, 0.9 + R() * 0.4, 1], q: [0, R() * 6, 0] });
    for (let i = 0; i < n; i += 1) {
      const x = (R() - 0.5) * 1300;
      const z = -30 - R() ** 1.6 * 700;
      const y = landAt(p, x, z);
      if (p.town === 'white' && y > 40) continue;
      const e = { p: [x, y - 0.2, z], s: [0.9 + R() * 0.6, 0.9 + R() * 0.7, 0.9 + R() * 0.6], q: [0, R() * 6, 0] };
      if (p.red || (p.marks.includes('palms') && R() < 0.3)) {
        if (z > -260) palms.push(e);
      } else list.push(e);
    }
    this.leafDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leaf, alphaTest: 0.35, side: THREE.DoubleSide });
    for (const [g, l] of [[palmGeo(), palms], [treeGeo(this.tier.id === 'full' ? 28 : 15), list]]) {
      const im = this.instances(g, l, this.mat.tree, { tint: false });
      if (im) im.customDepthMaterial = this.leafDepth;
      else g.dispose();
    }
  }

  dispose() {
    this.root.traverse((o) => {
      o.geometry?.dispose();
      o.dispose?.();
    });
    Object.values(this.mat).forEach((m) => {
      m.dispose();
    });
    this.leafDepth?.dispose();
  }
}
