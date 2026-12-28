// העולם שלאורך הקו: קרקע, מסילה, חוטי חשמל, גשרים, מנהרות, תחנות, בתים, עצים, רמזורים וכבישים.
// הכול נבנה פעם אחת, בקטעים של 800 מטר; רחוק מהרכבת מוסתרים הפרטים ונשארת הקרקע
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { fbm, ihash, lerp, rng, smooth } from '../lib/geo.js';
import { buildingMaterial, groundMaterial, treeMaterial } from '../three/materials.js';
import { palmGeo, treeGeo, unitGeos } from '../three/world.js';
import { C, Kit } from '../sea/parts.js';
import { HALF } from './lines.js';
import { K, railMaterial } from './paint.js';

const CH = 800; // אורך קטע
const DS = 20;
const SIDE = [3, 8, 16, 28, 44, 64, 90, 125, 170, 230, 310, 420, 560, 740, 960, 1220, 1500];
const cc = { c: [0.40, 0.39, 0.37], k: K.concrete };
const DARK = { c: [0.05, 0.055, 0.06], r: 0.7 };
const POLE = { c: [0.33, 0.34, 0.35], r: 0.6, m: 0.4 };

/** מסובב חלק שנבנה סביב הראשית (x ימינה, z שלילי קדימה) למקומו על הקו */
const M4 = (line, s, d = 0, up = 0) => {
  const p = line.at(s, d, up);
  return new THREE.Matrix4().makeRotationY(-p.h).setPosition(p.x, p.y, p.z);
};

/** מושך חתך [[d, up], ...] לאורך הקו. color(d, s, up) מחזיר את מה שהשיידר צריך */
function sweep(line, prof, s0, s1, step, o) {
  const pos = [];
  const col = [];
  const part = [];
  const idx = [];
  const n = Math.max(1, Math.round((s1 - s0) / step));
  // כל פאה מקבלת קודקודים משלה, כדי שהפינות יישארו חדות
  for (let j = 0; j < prof.length - 1; j += 1) {
    const base = pos.length / 3;
    for (let i = 0; i <= n; i += 1) {
      const s = lerp(s0, s1, i / n);
      for (const [d, u] of [prof[j], prof[j + 1]]) {
        const up = u + (o.sag ? o.sag(s) : 0);
        const p = line.at(s, d, up);
        pos.push(p.x, p.y, p.z);
        col.push(...(o.color ? o.color(d, s, up) : o.c));
        part.push(o.r ?? 0.6, o.m ?? 0, o.k ?? 0);
      }
      if (i < n) {
        const a = base + i * 2;
        idx.push(a, a + 2, a + 1, a + 1, a + 2, a + 3);
      }
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setAttribute('aPart', new THREE.Float32BufferAttribute(part, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** לוח עם טקסט */
export function board(text, w, h, { bg = '#0b3f78', fg = '#fff', size = 0.62 } = {}) {
  const c = document.createElement('canvas');
  c.width = 512;
  c.height = Math.round((512 * h) / w);
  const x = c.getContext('2d');
  x.fillStyle = bg;
  x.fillRect(0, 0, c.width, c.height);
  x.strokeStyle = fg;
  x.lineWidth = 6;
  x.strokeRect(9, 9, c.width - 18, c.height - 18);
  x.fillStyle = fg;
  x.direction = 'rtl';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  let px = c.height * size;
  do {
    x.font = `700 ${px}px "IBM Plex Sans Hebrew", Arial, sans-serif`;
    px *= 0.93;
  } while (x.measureText(text).width > c.width * 0.86);
  x.fillText(text, c.width / 2, c.height * 0.54);
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 4;
  return new THREE.MeshStandardMaterial({ map: t, emissiveMap: t, emissive: 0xffffff, emissiveIntensity: 0.12, roughness: 0.5 });
}

export class Way {
  constructor(line, U, tier, leaf, { marks = [], flags = [] } = {}) {
    this.line = line;
    this.U = U;
    this.tier = tier;
    this.full = tier.id === 'full';
    this.low = tier.id === 'low';
    this.root = new THREE.Group();
    this.signals = [];
    this.gates = [];
    this.trash = [];
    this.slDim = { value: 1 };
    this.mat = { sleep: railMaterial(U, false, this.slDim), solid: railMaterial(U), inst: railMaterial(U, true), ground: groundMaterial(U), build: buildingMaterial(U), tree: treeMaterial(U, leaf) };
    this.leafDepth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking, map: leaf, alphaTest: 0.35, side: THREE.DoubleSide });
    this.marks = [...marks, ...line.stations.map((q) => q.stop + 16)];
    this.chunks = [];
    for (let s = 0; s < line.len; s += CH) {
      const g = new THREE.Group();
      g.s0 = s;
      this.chunks.push(g);
      this.root.add(g);
    }
    this.ground();
    this.geos = { tree: treeGeo(this.full ? 24 : 12), bush: treeGeo(this.full ? 14 : 7), palm: palmGeo(), mast: this.mast(), units: unitGeos() };
    for (const g of this.chunks) this.fill(g);
    for (const st of line.stations) this.station(st);
    for (const c of line.crossings) this.crossing(c);
    for (const s of marks) this.signal(s);
    for (const s of flags) this.flag(s);
    this.sleepers();
  }

  chunk(s) {
    return this.chunks[Math.min(this.chunks.length - 1, Math.max(0, Math.floor(s / CH)))];
  }

  add(g, geo, mat, cast = true) {
    const m = new THREE.Mesh(geo, mat);
    m.castShadow = cast;
    m.receiveShadow = true;
    g.add(m);
    return m;
  }

  /** עותקים. e = { p: [s, d, up], q: סיבוב, s: גודל, t: צבע, info } */
  copies(g, geo, list, mat, { info = false, cast = true, tint = false } = {}) {
    if (!list.length) return null;
    // לכל קטע תכונות משלו, מעל אותם קודקודים
    const q = new THREE.BufferGeometry();
    for (const [n, a] of Object.entries(geo.attributes)) q.setAttribute(n, a);
    if (geo.index) q.setIndex(geo.index);
    const im = new THREE.InstancedMesh(q, mat, list.length);
    const o = new THREE.Object3D();
    const col = new THREE.Color();
    list.forEach((e, i) => {
      const p = this.line.at(e.p[0], e.p[1]);
      o.position.set(p.x, e.y ?? p.y + (e.p[2] || 0), p.z);
      o.rotation.set(0, -p.h + (e.q || 0), 0);
      o.scale.set(...(e.s || [1, 1, 1]));
      o.updateMatrix();
      im.setMatrixAt(i, o.matrix);
      if (info) im.setColorAt(i, col.setRGB(...e.t));
    });
    if (info) q.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((e) => e.info)), 3));
    if (tint) q.setAttribute('aTint', new THREE.InstancedBufferAttribute(new Float32Array(list.flatMap((e) => e.t || [1, 1, 1])), 3));
    im.castShadow = cast;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    g.add(im);
    return im;
  }

  ground() {
    const { line } = this;
    const [l, r] = line.bed;
    const ds = [...SIDE.map((x) => l - x).reverse(), l, 0, r, ...SIDE.map((x) => r + x)];
    const W = ds.length;
    const N = Math.floor(line.len / DS) + 1;
    const pos = new Float32Array(N * W * 3);
    const land = new Float32Array(N * W * 4);
    const shore = new Float32Array(N * W);
    let k = 0;
    for (let i = 0; i < N; i += 1) for (let j = 0; j < W; j += 1) {
      const s = i * DS;
      const d = ds[j];
      const p = line.at(s, d);
      const c = line.coast(s);
      const sea = c + d; // חיובי = יבשה
      pos.set([p.x, line.sea && sea < 0 ? 0 : line.land(s, d), p.z], k * 3);
      const z = line.zone(s);
      const n = fbm(p.x / 330, p.z / 330, line.seed + 2);
      const wood = z === 'forest' ? smooth(0.36, 0.5, n + 0.1) * smooth(10, 40, Math.abs(d)) : z === 'rock' || z === 'stone' ? 0.6 * smooth(0.48, 0.62, n) : 0;
      const town = z === 'city' || z === 'stone' || z === 'suburb';
      land.set([0, line.arid + (z === 'rock' ? 0.12 : 0), wood, town ? 0.35 * smooth(0.45, 0.6, n) : 0], k * 4);
      shore[k] = line.sea ? sea : 400;
      k += 1;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('aLand', new THREE.BufferAttribute(land, 4));
    g.setAttribute('aShore', new THREE.BufferAttribute(shore, 1));
    const skip = (i, j) => {
      // הפתח של המנהרה
      if (ds[j] < l - 0.1 || ds[j + 1] > r + 0.1) return false;
      return line.tunnels.some(([a, b]) => i * DS === a || (i + 1) * DS === b);
    };
    const all = [];
    const per = CH / DS;
    const parts = [];
    for (let c = 0; c * per < N - 1; c += 1) {
      const idx = [];
      for (let i = c * per; i < Math.min(N - 1, (c + 1) * per); i += 1) for (let j = 0; j < W - 1; j += 1) {
        if (skip(i, j)) continue;
        const a = i * W + j;
        idx.push(a, a + 1, a + W, a + 1, a + W + 1, a + W);
      }
      parts.push(idx);
      all.push(...idx);
    }
    g.setIndex(all);
    g.computeVertexNormals();
    parts.forEach((idx) => {
      const q = new THREE.BufferGeometry();
      for (const [n, a] of Object.entries(g.attributes)) q.setAttribute(n, a);
      q.setIndex(idx);
      const b = new THREE.Box3();
      const v = new THREE.Vector3();
      for (const i of idx) b.expandByPoint(v.fromArray(pos, i * 3));
      q.boundingBox = b;
      q.boundingSphere = b.getBoundingSphere(new THREE.Sphere());
      const m = new THREE.Mesh(q, this.mat.ground);
      m.receiveShadow = true;
      this.root.add(m);
    });
    // מה שמעבר לשולי הרשת: ים עד האופק, או יבשה
    const f = new THREE.PlaneGeometry(60000, 60000, 1, 1).rotateX(-Math.PI / 2);
    f.setAttribute('aLand', new THREE.Float32BufferAttribute([0, 1, 2, 3].flatMap(() => [0, line.arid, 0.2, 0]), 4));
    f.setAttribute('aShore', new THREE.Float32BufferAttribute([0, 1, 2, 3].map(() => (line.sea ? -3000 : 400)), 1));
    this.floor = new THREE.Mesh(f, this.mat.ground);
    this.floor.frustumCulled = false;
    this.root.add(this.floor);
  }

  mast() {
    // עמוד שמחזיק את החוט; הזרוע פונה ימינה
    const k = new Kit();
    k.box(0.24, 8.1, 0.24, 0, 3.4, 0, POLE).box(0.7, 0.5, 0.7, 0, -0.5, 0, cc);
    k.tube([[0, 6.9, 0], [2.9, 7.0, 0]], 0.045, POLE).tube([[0, 5.7, 0], [2.9, 6.95, 0]], 0.04, POLE).tube([[0.4, 5.75, 0], [3.1, 5.62, 0]], 0.03, POLE);
    for (const y of [6.9, 5.72]) k.cyl(0.09, 0.09, 0.4, 0.62, y - 0.02, 0, { c: [0.3, 0.12, 0.06], rot: [0, 0, Math.PI / 2], seg: 8 });
    return k.done();
  }

  fill(g) {
    const { line } = this;
    const a = g.s0;
    const b = Math.min(line.len, a + CH);
    const two = line.double;
    const tracks = two ? [0, 4.5] : [0];
    const e = two ? 4.5 : 0;
    const big = [];
    const ds = (d, s) => [d, s, (two ? 1 : 0) + (line.inTunnel(s) ? 2 : 0)];
    big.push(sweep(line, [[-3.3, -0.66], [-1.95, -0.17], [e + 1.95, -0.17], [e + 3.3, -0.66]], a, b, 10, { k: K.ballast, color: ds }));
    for (const t of tracks) for (const x of [-0.752, 0.752]) big.push(sweep(line, [[t + x - 0.075, -0.17], [t + x - 0.034, -0.14], [t + x - 0.034, 0], [t + x + 0.034, 0], [t + x + 0.034, -0.14], [t + x + 0.075, -0.17]], a, b, 10, { k: K.rail, color: (d, s) => (line.inTunnel(s) ? [0.2, 0.2, 0.2] : [1, 1, 1]), m: 0.75 }));
    const thin = [];
    if (line.wire) {
      const sag = (s) => -1.05 * Math.sin(Math.PI * ((s / 50) % 1));
      for (const t of tracks) {
        const tri = (y, r) => [[t - r, y], [t, y + r * 1.7], [t + r, y], [t - r, y]];
        thin.push(sweep(line, tri(5.5, 0.02), a, b, 10, { c: [0.10, 0.07, 0.05], r: 0.6 }), sweep(line, tri(6.95, 0.022), a, b, 10, { c: [0.10, 0.08, 0.06], r: 0.6, sag }));
      }
    }
    // גשרים ומנהרות
    for (const [p, q] of line.bridges) {
      const s0 = Math.max(a, p);
      const s1 = Math.min(b, q);
      if (s0 >= s1) continue;
      const L = -4.6;
      const R = e + 4.6;
      big.push(sweep(line, [[L, 0.55], [L, -1.15], [L + 2.2, -1.5], [L + 2.8, -3.1], [R - 2.8, -3.1], [R - 2.2, -1.5], [R, -1.15], [R, 0.55], [R - 0.28, 0.55], [R - 0.28, -0.62], [L + 0.28, -0.62], [L + 0.28, 0.55], [L, 0.55]], s0, s1, 10, { c: [0.47, 0.46, 0.43], k: K.concrete, r: 0.9 }));
      const kit = new Kit();
      for (let s = Math.ceil((s0 - p) / 40) * 40 + p; s < s1; s += 40) {
        const low = Math.min(line.land(s, -4), line.land(s, e + 4)) - 3;
        const h = line.height(s) - 3.1 - low;
        if (h < 4 || s === p) continue;
        kit.list.push(new Kit().slab(5.4, h, 2.4, e / 2, -3.1 - h, 0, { c: [0.45, 0.44, 0.41], k: K.concrete, round: 1 }).box(6.6, 0.9, 3, e / 2, -3.5, 0, { c: [0.45, 0.44, 0.41], k: K.concrete }).done().applyMatrix4(M4(line, s)));
      }
      if (kit.list.length) this.add(g, kit.done(), this.mat.solid);
    }
    for (const [p, q] of line.tunnels) {
      const s0 = Math.max(a, p);
      const s1 = Math.min(b, q);
      const c = e / 2;
      const w = e / 2 + 3.2;
      const arch = [[c - w, -0.7], [c - w, 3.6]];
      for (let i = 1; i < 10; i += 1) arch.push([c - Math.cos((Math.PI * i) / 10) * w, 3.6 + Math.sin((Math.PI * i) / 10) * 4.2]);
      arch.push([c + w, 3.6], [c + w, -0.7]);
      if (s0 < s1) this.add(g, mergeGeometries([sweep(line, arch, s0, s1, 10, { k: K.dark, color: (d, s, u) => [d, s, u] }), sweep(line, [[c - w, -0.6], [c + w, -0.6]], s0, s1, 20, { c: [0.10, 0.10, 0.10], r: 1 })]), this.mat.solid);
      for (const [s, f] of [[p, 1], [q, -1]]) {
        if (s < a || s >= b) continue;
        const o = new THREE.Shape([[-17, -3], [-17, 7.5], [-10, 12.2], [10, 12.2], [17, 7.5], [17, -3]].map(([x, y]) => new THREE.Vector2(x, y)));
        const hole = new THREE.Path();
        arch.forEach(([x, y], i) => (i ? hole.lineTo(x - c, Math.max(y, -0.7)) : hole.moveTo(x - c, y)));
        o.holes.push(hole);
        const face = new THREE.ExtrudeGeometry(o, { depth: 1.4, bevelEnabled: false, curveSegments: 8 }).translate(c, 0, f > 0 ? -0.7 : -0.7);
        const kit = new Kit().add(face, { c: [0.50, 0.47, 0.41], k: K.stone }).box(21, 0.7, 2.1, c, 12.4, 0, cc).box(20, 0.6, 21, c, 11.9, -10.5 * f, cc);
        for (const x of [-1, 1]) kit.box(0.9, 9, 20, c + x * (w + 1.2), 4.4, -10 * f, cc);
        const m = this.add(g, kit.done().applyMatrix4(M4(line, s)), this.mat.solid);
        m.castShadow = true;
      }
    }
    this.add(g, mergeGeometries(big), this.mat.solid);
    if (thin.length) this.add(g, mergeGeometries(thin), this.mat.solid, false);
    // עמודי חשמל: מסילה בלי חשמל מקבלת עמודי טלגרף מעץ
    const masts = [];
    if (line.wire) {
      for (let s = Math.ceil(a / 50) * 50; s < b; s += 50) {
        if (line.inTunnel(s)) continue;
        if (!this.marks.some((q) => Math.abs(q - s) < 9)) masts.push({ p: [s, -3.05] });
        if (two) masts.push({ p: [s, e + 3.05], q: Math.PI });
      }
      this.copies(g, this.geos.mast, masts, this.mat.solid);
    } else {
      const wood = { c: [0.16, 0.10, 0.06], r: 0.95 };
      const kit = new Kit().cyl(0.14, 0.1, 7.6, 0, -1.2, 0, { ...wood, seg: 7 }).box(1.7, 0.12, 0.12, 0, 5.9, 0, wood).box(1.3, 0.12, 0.12, 0, 5.3, 0, wood);
      for (const x of [-0.7, -0.3, 0.3, 0.7]) kit.cyl(0.05, 0.05, 0.16, x, 5.96, 0, { c: [0.5, 0.55, 0.55], r: 0.2, seg: 6 });
      const pole = kit.done();
      this.trash.push(pole);
      for (let s = Math.ceil(a / 50) * 50; s < b; s += 50) if (!line.onBridge(s) && !line.stations.some((q) => Math.abs(q.s - s) < HALF + 10) && !line.crossings.some((q) => Math.abs(q - s) < 12)) masts.push({ p: [s, 7.4], y: line.land(s, 7.4) + 1.1 });
      this.copies(g, pole, masts, this.mat.solid);
      const cable = [-0.7, 0.7].map((x) => sweep(line, [[7.4 + x - 0.012, 6.2], [7.4 + x, 6.225], [7.4 + x + 0.012, 6.2]], a, b, 10, { c: [0.03, 0.03, 0.03], sag: (s) => -1.2 - 0.7 * Math.sin(Math.PI * ((s / 50) % 1)) }));
      this.add(g, mergeGeometries(cable), this.mat.solid, false);
    }
    this.scenery(g, a, b);
  }

  /** בתים ועצים לפי סוג האזור */
  scenery(g, a, b) {
    const { line } = this;
    const R = rng(line.seed * 991 + a);
    const [, right] = line.bed;
    const q = this.low ? 0.45 : this.full ? 1 : 0.6;
    const busy = (s, d) => line.crossings.some((c) => Math.abs(c - s) < 9 && Math.abs(d) < 200) || line.stations.some((t) => Math.abs(t.s - s) < HALF + 30 && d > -44 && d < right + 14);
    const ok = (s, d, w) => {
      const dry = d > -line.coast(s) + 45 + w;
      const tun = line.tunnels.some(([p, e]) => s > p - 60 && s < e + 60);
      const br = line.bridges.some(([p, e]) => s > p - 20 && s < e + 20);
      return dry && !tun && !br && !busy(s, d);
    };
    const box = [];
    const house = [];
    const trees = [];
    const bushes = [];
    const palms = [];
    const put = (list, s, d, k) => list.push({ p: [s, d], y: line.land(s, d) - 0.2, q: R() * 6, s: [k * (0.9 + R() * 0.3), k * (0.85 + R() * 0.4), k * (0.9 + R() * 0.3)] });
    for (let s = a; s < b; s += 100) {
      const z = line.zone(s + 50);
      const town = { city: [1, 0.12, 3, 8, 16, 27], suburb: [0.45, 0, 2, 4, 12, 20], stone: [0.9, 0.05, 3, 6, 14, 26], village: [0.16, 0, 1, 2, 9, 14] }[z];
      if (town) {
        const [dens, tower, f0, f1, w0, w1] = town;
        const rows = Math.round((z === 'village' ? 4 : 9) * (0.55 + 0.45 * q));
        for (const side of [-1, 1]) {
          let d = side < 0 ? 24 : right + 16;
          for (let i = 0; i < rows; i += 1) {
            const deep = lerp(12, 20, R());
            for (let x = 0; x < 100;) {
              const w = lerp(w0, w1, R());
              const at = s + x + w / 2;
              x += w + lerp(5, 16, R()) / Math.max(0.35, dens);
              const D = side * (d + deep / 2 + R() * 4);
              if (at > b || !ok(at, D, deep) || R() > dens + 0.05) continue;
              const y = line.land(at, D);
              const tw = i > 1 && R() < tower;
              const fl = Math.round(lerp(f0, f1, R() ** 1.3));
              const h = tw ? lerp(45, 105, R() ** 1.5) : fl * 3.1 + 0.8;
              const t = z === 'stone' ? [1.05, 0.98, 0.86] : [[1.12, 1.1, 1.06], [1.1, 1.04, 0.94], [1.04, 1.02, 1]][Math.floor(R() * 3)];
              const c = { p: [at, D], y: y - 3, s: [deep, h + 3, w], q: (R() - 0.5) * 0.08, info: [z === 'stone' ? 2 : tw && R() < 0.5 ? [1, 4, 3][Math.floor(R() * 3)] : 0, R(), 0], t };
              if (fl <= 2 && !tw) {
                c.s[1] = (h + 1) * 1.32;
                c.y = y - 0.8;
                c.t = [[1.1, 0.9, 0.7], [1.12, 1.05, 0.92], [1.05, 0.8, 0.62]][Math.floor(R() * 3)];
                house.push(c);
              } else box.push(c);
            }
            d += deep + lerp(9, 18, R());
          }
        }
      }
      if (!this.tier.trees) continue;
      const n = Math.round({ forest: 74, city: 16, suburb: 26, stone: 20, village: 26, field: 9, rock: 13, grove: 8, palms: 6 }[z] * q);
      for (let i = 0; i < n; i += 1) {
        const at = s + R() * 100;
        const far = z === 'forest' ? 11 + R() ** 1.7 * 260 : 13 + R() ** 1.5 * 190;
        const d = R() < 0.5 ? -far : right + far - 4;
        if (ok(at, d, 0) && (z !== 'city' || !box.some((o) => Math.abs(o.p[0] - at) < 16 && Math.abs(o.p[1] - d) < 13))) put(R() < 0.35 && z !== 'forest' ? bushes : trees, at, d, z === 'forest' ? 1.25 : 1);
      }
      // שיחים נמוכים ליד המסילה נותנים תחושת מהירות
      if (z !== 'city') for (let i = 0; i < 9 * q; i += 1) {
        const at = s + R() * 100;
        const d = (R() < 0.5 ? -1 : 1) * (R() * 7 + 8) + (right - 4.4) / 2;
        if (ok(at, d, 0)) put(bushes, at, d, 0.24 + R() * 0.2);
      }
      if (z === 'grove' || z === 'palms') {
        // מטע: שורות ישרות
        const [gap, rows] = z === 'grove' ? [6.5, 9] : [9, 6];
        for (let x = 0; x < 100; x += gap / Math.max(0.6, q)) for (let i = 0; i < rows * (0.5 + q / 2); i += 1) for (const side of [-1, 1]) {
          const d = side * (17 + i * gap);
          if (side > 0 && z === 'palms' && s % 200) continue;
          if (ok(s + x, d, 0)) (z === 'grove' ? bushes : palms).push({ p: [s + x, d], y: line.land(s + x, d) - 0.1, q: ihash(i, x | 0, 3) * 6, s: z === 'grove' ? [0.62, 0.6, 0.62] : [1, 1 + 0.2 * R(), 1] });
        }
      }
    }
    const [ub, , uh] = this.geos.units;
    this.copies(g, ub, box, this.mat.build, { info: true });
    this.copies(g, uh, house, this.mat.build, { info: true });
    for (const [geo, list] of [[this.geos.tree, trees], [this.geos.bush, bushes], [this.geos.palm, palms]]) {
      const im = this.copies(g, geo, list, this.mat.tree);
      if (im) im.customDepthMaterial = this.leafDepth;
    }
    this.count = (this.count || 0) + box.length + house.length;
  }

  station(st) {
    const { line } = this;
    const g = this.chunk(st.s);
    const k = new Kit();
    const old = line.id === 'valley';
    const far = line.double ? 4.5 : null;
    const top = old ? { c: [0.46, 0.41, 0.33], k: K.stone } : { c: [0.46, 0.45, 0.42], k: K.concrete };
    const deck = (x0, x1, edge) => {
      const w = x1 - x0;
      k.box(w, 3.2, HALF * 2, (x0 + x1) / 2, 0.95 - 1.6, 0, top);
      k.box(0.55, 0.03, HALF * 2, edge + (edge < 0 ? -0.75 : 0.75), 0.965, 0, { c: [0.72, 0.72, 0.70], r: 0.8 }).box(0.5, 0.16, HALF * 2, edge + (edge < 0 ? -0.2 : 0.2), 0.89, 0, { c: [0.55, 0.54, 0.5], k: K.concrete });
    };
    deck(-9.2, -1.72, -1.72);
    if (far) deck(far + 1.72, far + 8, far + 1.72);
    const sides = far ? [[-6.2, -1], [far + 5.4, 1]] : [[-6.2, -1]];
    for (const [x, f] of sides) {
      for (let z = -HALF + 8; z < HALF; z += 24) {
        k.cyl(0.07, 0.05, 5.2, x + f * 1.4, 0.95, z, { ...POLE, seg: 8 }).box(1.1, 0.08, 0.3, x + f * 0.95, 6.1, z, POLE).box(0.8, 0.05, 0.24, x + f * 0.9, 6.04, z, { c: [1, 0.86, 0.62], k: K.lamp });
        k.box(0.5, 0.08, 2, x + f * 0.9, 1.42, z + 9, { c: [0.30, 0.17, 0.08], r: 0.7 }).box(0.08, 0.5, 2, x + f * 1.13, 1.72, z + 9, { c: [0.30, 0.17, 0.08], r: 0.7 });
        for (const q of [-0.8, 0.8]) k.box(0.4, 0.45, 0.06, x + f * 0.9, 1.18, z + 9 + q, POLE);
      }
      // סככה
      const roof = old ? { c: [0.30, 0.10, 0.05], r: 0.85 } : { c: [0.62, 0.64, 0.66], r: 0.4 };
      const span = old ? 15 : 38;
      for (let z = -span; z <= span; z += old ? 7.5 : 9.5) {
        if (old) k.box(0.18, 3.1, 0.18, x + f * 0.2, 2.5, z, { c: [0.20, 0.12, 0.07], r: 0.9 });
        else k.cyl(0.13, 0.11, 3.6, x + f * 0.4, 0.95, z, { c: [0.7, 0.71, 0.72], r: 0.4, seg: 12 }).tube([[x + f * 0.4, 3.4, z], [x - f * 2.3, 4.5, z]], 0.06, { c: [0.7, 0.71, 0.72], r: 0.4 }).tube([[x + f * 0.4, 3.4, z], [x + f * 2.2, 4.7, z]], 0.06, { c: [0.7, 0.71, 0.72], r: 0.4 });
      }
      k.box(old ? 4.2 : 5.4, 0.14, span * 2 + 3, x + f * 0.1, old ? 4.1 : 4.66, 0, { ...roof, rot: [0, 0, f * (old ? 0.1 : -0.05)] });
      if (!old) for (let z = -30; z <= 30; z += 10) k.box(0.18, 0.05, 6, x + f * 0.1, 4.5, z, { c: [1, 0.93, 0.8], k: K.lamp });
      if (!old) k.box(0.5, 1.9, 0.9, x + f * 1, 1.9, -20, { c: [0.03, 0.16, 0.36], r: 0.3 }).box(0.03, 1.2, 0.7, x + f * 0.74, 2.1, -20, { c: [0.6, 0.8, 1], k: K.lamp, r: 0.2 });
    }
    // הבניין
    if (old) {
      const s = { c: [0.52, 0.45, 0.33], k: K.stone };
      k.box(8, 7.2, 20, -15.5, 3.2, 0, s).box(7, 4.4, 9, -15.5, 1.8, 14, s);
      for (let z = -8; z <= 8; z += 4) k.box(0.12, 2.1, 1.2, -11.48, 2.3, z, { c: [0.03, 0.06, 0.05], r: 0.3 }).box(0.12, 1.4, 1.1, -11.48, 5.3, z, { c: [0.025, 0.03, 0.035], r: 0.1 }).box(0.2, 0.24, 1.6, -11.5, 3.5, z, { c: [0.62, 0.56, 0.44] });
      for (const [z, l, y] of [[0, 21.4, 6.8], [14.4, 10, 4]]) k.add(new THREE.CylinderGeometry(0.02, 5.6, 2.6, 4, 1).rotateY(Math.PI / 4).scale(1.15, 1, l / 8).translate(-15.5, y + 1.3, z), { c: [0.36, 0.11, 0.05], r: 0.9 });
      // מגדל מים
      k.cyl(1.4, 1.2, 6, -14, -0.5, -26, { ...s, seg: 14 }).cyl(2.1, 2.1, 2.6, -14, 5.5, -26, { c: [0.10, 0.11, 0.12], r: 0.6, seg: 20 }).cyl(2.2, 0.1, 1, -14, 8.1, -26, { c: [0.10, 0.11, 0.12], r: 0.6, seg: 20 });
    } else {
      k.box(14, 7.5, 46, -20, 3, 4, { c: [0.62, 0.60, 0.56], k: K.concrete }).box(14.3, 4, 42, -19.9, 3, 4, { c: C.glass, r: 0.07 }).box(10.5, 4, 46.3, -20, 3, 4, { c: C.glass, r: 0.07 }).box(17, 0.5, 50, -19, 7.1, 4, { c: [0.72, 0.73, 0.74], r: 0.4 });
      for (let z = -16; z <= 24; z += 4) k.box(0.16, 4.2, 0.16, -12.7, 3, z, { c: [0.7, 0.71, 0.72], r: 0.4 });
      // גשר להולכי רגל
      const zb = 62;
      const x1 = far + 6.2;
      k.box(x1 + 9, 0.35, 3, (x1 - 9) / 2 + 0.5, 7.9, zb, cc);
      for (const q of [-1.5, 1.5]) k.box(x1 + 9, 1.15, 0.05, (x1 - 9) / 2 + 0.5, 8.65, zb + q, { c: [0.10, 0.16, 0.2], r: 0.1 });
      k.box(x1 + 9.4, 0.16, 3.5, (x1 - 9) / 2 + 0.5, 10.7, zb, { c: [0.62, 0.64, 0.66], r: 0.4 });
      for (const x of [-7.4, x1 - 0.6]) {
        k.box(2.6, 10, 2.8, x, 5.7, zb, { c: [0.36, 0.40, 0.44], r: 0.25 });
        k.box(2, 0.25, 13.6, x, 4.4, zb + 7.4, { ...cc, rot: [0.52, 0, 0] });
      }
    }
    // קו העצירה והשלט
    const zs = -(st.stop - st.s);
    k.box(0.1, 3.0, 0.1, -2.55, 2.4, zs, POLE).box(4.6, 0.03, 0.45, -4.6, 0.97, zs, { c: [0.9, 0.9, 0.9], r: 0.6 });
    for (const z of [-46, 20, 70]) {
      k.box(0.06, 1.1, 4.5, -8.64, 3.1, z, DARK).box(0.08, 2.2, 0.08, -8.66, 2, z - 1.6, POLE).box(0.08, 2.2, 0.08, -8.66, 2, z + 1.6, POLE);
      if (far) k.box(0.06, 1.1, 4.5, far + 7.44, 3.1, z + 6, DARK).box(0.08, 2.2, 0.08, far + 7.46, 2, z + 4.4, POLE).box(0.08, 2.2, 0.08, far + 7.46, 2, z + 7.6, POLE);
    }
    k.box(1.4, 0.72, 0.05, -2.55, 3.6, zs + 0.03, DARK);
    const m = M4(line, st.s);
    this.add(g, k.done().applyMatrix4(m), this.mat.solid);
    const plate = (mat, w, h, x, y, z, ry) => {
      const q = this.add(g, new THREE.PlaneGeometry(w, h).rotateY(ry).translate(x, y, z).applyMatrix4(m), mat, false);
      this.trash.push(mat, mat.map);
      return q;
    };
    const name = board(st.name, 4.4, 1);
    for (const z of [-46, 20, 70]) {
      plate(name, 4.4, 1, -8.6, 3.1, z, Math.PI / 2);
      if (far) plate(name, 4.4, 1, far + 7.4, 3.1, z + 6, -Math.PI / 2);
    }
    plate(name, 3, 0.68, -5.4, 3.7, 60, 0);
    plate(board('עצירה', 1.3, 0.62, { bg: '#fff', fg: '#0b3f78' }), 1.3, 0.62, -2.55, 3.6, zs + 0.07, 0);
    this.signal(st.stop + 16);
  }


  signal(s) {
    if (this.signals.some((q) => Math.abs(q.s - s) < 5) || s > this.line.len - 20) return;
    this.lens ||= Object.fromEntries([['red', [1, 0.006, 0.004]], ['yellow', [1, 0.36, 0.003]], ['green', [0.004, 1, 0.16]]].map(([n, c]) => [n, new THREE.MeshBasicMaterial({ color: new THREE.Color(...c).multiplyScalar(2.2) })]));
    this.ball ||= new THREE.SphereGeometry(0.13, 12, 8);
    const g = this.chunk(s);
    const d = -2.75;
    const blk = { c: [0.02, 0.02, 0.022], r: 0.6 };
    const k = new Kit().cyl(0.09, 0.08, 5.2, 0, -0.7, 0, { ...POLE, seg: 8 }).box(0.62, 1.7, 0.16, 0, 4.6, 0, blk).box(0.7, 0.1, 0.5, 0, 0, 0, cc);
    for (const y of [5.12, 4.6, 4.08]) k.cyl(0.19, 0.19, 0.24, 0, y, 0.06, { ...blk, rot: [Math.PI / 2, 0, 0], seg: 12 });
    for (let i = 0; i < 9; i += 1) k.box(0.34, 0.03, 0.03, 0.2, 0.2 + i * 0.38, -0.05, POLE);
    this.add(g, k.done().applyMatrix4(M4(this.line, s, d)), this.mat.solid);
    const m = new THREE.Mesh(this.ball, this.lens.green);
    g.add(m);
    this.signals.push({ s, m, at: (c) => this.line.at(s - 0.24, d, { red: 4.08, yellow: 4.6, green: 5.12 }[c]) });
  }

  flag(s) {
    // דגל הסיום של משימת התמרון
    const k = new Kit();
    for (const d of [-2.7, 7.2]) k.cyl(0.06, 0.05, 5, d, -0.5, 0, { c: [0.8, 0.8, 0.8], seg: 8 }).grid([0, 1, 2, 3, 4].map((i) => [[d + i * 0.4, 4.4, Math.sin(i) * 0.08], [d + i * 0.4, 3.3, Math.sin(i + 0.4) * 0.08]]), { c: [0.02, 0.16, 0.5], r: 0.8 });
    this.add(this.chunk(s), k.done().applyMatrix4(M4(this.line, s)), this.mat.solid);
  }

  crossing(s) {
    const { line } = this;
    const g = this.chunk(s);
    const m = M4(line, s);
    const e = line.double ? 4.5 : 0;
    const r = line.bed[1];
    // הכביש עולה אל המסילה ויורד ממנה
    const ds = [-190, -120, -60, -26, -13, -4, e + 4, r + 9, r + 22, 60, 120, 190];
    const y0 = line.height(s);
    const pos = [];
    const col = [];
    const idx = [];
    ds.forEach((d, i) => {
      for (const b of [-3.6, 3.6]) {
        const p = line.at(s + b, d);
        const y = d >= -13 && d <= r + 9 ? (Math.abs(d - e / 2) < 9 ? y0 - 0.02 : y0 - 0.12) : Math.max(line.land(s, d), Math.abs(d) < 130 ? y0 - 0.72 : -99) + 0.12;
        pos.push(p.x, y, p.z);
        col.push(d, b, 3.6);
      }
      if (i) idx.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
    });
    const road = new THREE.BufferGeometry();
    road.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    road.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
    road.setAttribute('aPart', new THREE.Float32BufferAttribute(ds.flatMap(() => [0.85, 0, K.road, 0.85, 0, K.road]), 3));
    road.setIndex(idx);
    road.computeVertexNormals();
    this.add(g, road, this.mat.solid, false);
    const k = new Kit();
    const arms = [];
    for (const [x, z, f] of [[-6.2, 4.6, 1], [r + 1.9, -4.6, -1]]) {
      k.box(0.7, 1.1, 0.5, x, 0.4, z, { c: [0.5, 0.5, 0.5], r: 0.6 }).cyl(0.07, 0.06, 3.6, x + 0.1, -0.4, z + f * 0.7, { ...POLE, seg: 8 });
      for (const q of [-0.6, 0.6]) k.box(0.14, 1.5, 0.05, x - f * 0.05, 2.9, z + f * 0.7, { c: [0.8, 0.8, 0.8], rot: [q, 0, 0] });
      const a = new Kit();
      for (let i = 0; i < 8; i += 1) a.box(0.07, 0.13, 0.95, 0, 0, -f * (i * 0.95 + 0.4), { c: i % 2 ? [0.8, 0.8, 0.8] : [0.6, 0.03, 0.02], r: 0.5 });
      const arm = this.add(g, a.done(), this.mat.solid);
      const p = line.at(s - z, x, 0.95);
      arm.position.set(p.x, p.y, p.z);
      arm.rotation.order = 'YXZ';
      arm.rotation.y = -p.h;
      const l = new THREE.Mesh(this.ball ||= new THREE.SphereGeometry(0.13, 12, 8), this.flash ||= new THREE.MeshBasicMaterial({ color: 0x000000 }));
      const o = line.at(s - z - f * 0.7, x - f * 0.12, 2.35);
      l.position.set(o.x, o.y, o.z);
      g.add(l);
      arms.push({ arm, f });
    }
    // שלט "לצפור" לפני המפגש
    this.add(g, k.done().applyMatrix4(m), this.mat.solid);
    const w = board('לצפור', 1.3, 0.8, { bg: '#fff', fg: '#0b3f78' });
    this.trash.push(w, w.map);
    const post = new Kit().cyl(0.05, 0.05, 2.6, 0, -0.6, 0, { ...POLE, seg: 6 }).done();
    this.add(this.chunk(s - 480), post.applyMatrix4(M4(line, s - 480, -3.1)), this.mat.solid);
    this.add(this.chunk(s - 480), new THREE.PlaneGeometry(1.3, 0.8).translate(0, 2.3, 0.06).applyMatrix4(M4(line, s - 480, -3.1)), w, false);
    // מכוניות מחכות
    this.car ||= new Kit().slab(1.75, 0.62, 4.2, 0, 0.32, 0, { k: K.tint, round: 0.5, bevel: 0.1, r: 0.25 }).slab(1.5, 0.56, 2.2, 0, 0.92, 0.15, { c: [0.015, 0.02, 0.025], r: 0.07, round: 0.4, bevel: 0.12 }).slab(1.36, 0.08, 1.5, 0, 1.44, 0.15, { k: K.tint, round: 0.3, r: 0.25 })
      .box(1.5, 0.12, 0.06, 0, 0.66, -2.1, { c: [1, 0.95, 0.85], k: K.lamp }).box(1.5, 0.12, 0.06, 0, 0.7, 2.1, { c: [0.8, 0.03, 0.02], k: K.lamp })
      .cyl(0.32, 0.32, 1.8, 0.9, 0.32, -1.3, { c: C.black, rot: [0, 0, Math.PI / 2], seg: 14 }).cyl(0.32, 0.32, 1.8, 0.9, 0.32, 1.3, { c: C.black, rot: [0, 0, Math.PI / 2], seg: 14 }).done();
    const col2 = [[0.7, 0.7, 0.7], [0.03, 0.1, 0.25], [0.45, 0.04, 0.03], [0.25, 0.26, 0.27], [0.08, 0.08, 0.09]];
    const cars = [];
    for (let i = 0; i < 5; i += 1) {
      const lt = i < 3;
      const d = lt ? -9.6 - i * 6.2 : r + 5.4 + (i - 3) * 6.4;
      const y = d < -13 || d > r + 9 ? lerp(y0 - 0.12, y0 - 0.5, smooth(0, 13, lt ? -13 - d : d - r - 9)) : y0 - 0.1;
      cars.push({ p: [s + (lt ? 1.8 : -1.8) * -1, d], y, q: lt ? -Math.PI / 2 : Math.PI / 2, t: col2[Math.floor(ihash(i, s, 4) * 5)] });
    }
    this.copies(g, this.car, cars, this.mat.inst, { tint: true });
    this.gates.push({ s, arms, a: 0 });
  }

  /** אדנים אמיתיים רק ליד המצלמה. רחוק יותר הם מצוירים על החצץ */
  sleepers() {
    const n = this.low ? 0 : this.full ? 260 : 130;
    if (!n) return;
    const tr = this.line.double ? 2 : 1;
    const g = new Kit().slab(2.5, 0.2, 0.27, 0, -0.30, 0, { c: [0.42, 0.405, 0.375], r: 0.95, round: 0.03, bevel: 0.03 }).box(0.3, 0.07, 0.2, -0.752, -0.09, 0, { c: [0.09, 0.07, 0.055] }).box(0.3, 0.07, 0.2, 0.752, -0.09, 0, { c: [0.09, 0.07, 0.055] }).done();
    this.sl = new THREE.InstancedMesh(g, this.mat.sleep, n * tr);
    this.sl.receiveShadow = true;
    this.sl.frustumCulled = false;
    this.sl.n = n;
    this.root.add(this.sl);
  }

  update(eye, s, time, g) {
    this.floor.position.set(eye.x, this.line.sea ? -0.7 : this.line.height(s) - 26, eye.z);
    const far = this.full ? 3000 : this.low ? 1500 : 2100;
    for (const c of this.chunks) c.visible = c.s0 < s + far && c.s0 + CH > s - (this.full ? 1500 : 900);
    this.slDim.value = this.line.inTunnel(s + 20) ? 0.12 : this.night ? 0.45 : 1; // ליד הפנס האדנים לא נשרפים ללבן
    if (this.sl) {
      const k = Math.floor((s - 14) / 0.6);
      if (k !== this.slAt) {
        this.slAt = k;
        const tr = this.sl.count / this.sl.n;
        for (let i = 0; i < this.sl.n; i += 1) for (let t = 0; t < tr; t += 1) this.sl.setMatrixAt(i * tr + t, M4(this.line, (k + i) * 0.6 + 0.3, t * 4.5));
        this.sl.instanceMatrix.needsUpdate = true;
      }
    }
    const blink = Math.floor(time * 2.4) % 2;
    let near = false;
    for (const q of this.gates) {
      const shut = g.s < q.s + g.len + 10 && g.s > q.s - 900;
      near ||= shut;
      q.a += ((shut ? 1 : 0) - q.a) * 0.03;
      for (const { arm, f } of q.arms) arm.rotation.x = f * (1 - q.a) * 1.35;
    }
    if (this.flash) this.flash.color.setRGB(near && blink ? 7 : 0.08, 0.02, 0.01);
  }

  dispose() {
    this.root.traverse((o) => {
      o.geometry?.dispose();
      o.dispose?.();
    });
    for (const g of [...Object.values(this.geos).flat(), this.car, this.ball, ...this.trash]) g?.dispose?.();
    for (const m of [...Object.values(this.mat), ...Object.values(this.lens || {}), this.flash, this.leafDepth]) m?.dispose();
  }
}
