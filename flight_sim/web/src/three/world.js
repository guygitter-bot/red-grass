// העולם סביב המטוס: משבצות קרקע (קטנות קרוב, גדולות רחוק), רובעי עיר, כבישים, מכוניות ועצים. נבנה בהדרגה, מעט בכל תמונה.
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { BU, BV, CI, CJ, fromStreet, hit, metroAt, metros, toStreet } from '../lib/city.js';
import { clamp, ihash, rng, smooth } from '../lib/geo.js';
import { buildingMaterial, groundMaterial, roadMaterial, treeMaterial } from './materials.js';
import { buildMarks } from './marks.js';

const SNAP = 8192;
const ROOT = 65536;
const LEAF = 1024;
const SUP = 2; // רובע־על = 2×2 רובעים

export function unitGeos() {
  const box = new THREE.BoxGeometry(1, 1, 1).toNonIndexed();
  // בלי תחתית
  const strip = (g, keep) => {
    const n = g.attributes.normal.array;
    const out = { position: [], normal: [], uv: [] };
    for (let i = 0; i < n.length / 3; i += 3) {
      if (!keep(n[i * 3 + 1])) continue;
      for (let k = 0; k < 3; k += 1) {
        out.position.push(...g.attributes.position.array.slice((i + k) * 3, (i + k) * 3 + 3));
        out.normal.push(...g.attributes.normal.array.slice((i + k) * 3, (i + k) * 3 + 3));
        out.uv.push(0, 0);
      }
    }
    const r = new THREE.BufferGeometry();
    r.setAttribute('position', new THREE.Float32BufferAttribute(out.position, 3));
    r.setAttribute('normal', new THREE.Float32BufferAttribute(out.normal, 3));
    r.setAttribute('uv', new THREE.Float32BufferAttribute(out.uv, 2));
    return r;
  };
  const b = strip(box, (y) => y > -0.5).translate(0, 0.5, 0);
  const cyl = strip(new THREE.CylinderGeometry(0.5, 0.5, 1, 28).toNonIndexed(), (y) => y > -0.5).translate(0, 0.5, 0);
  // בית עם גג רעפים: הקירות עד 0.68 והגג מעליהם
  const wall = strip(box, (y) => Math.abs(y) < 0.5).scale(1, 0.68, 1).translate(0, 0.34, 0);
  const e = 0.56;
  const tri = (pts) => {
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pts.flat(), 3));
    g.setAttribute('uv', new THREE.Float32BufferAttribute(new Float32Array((pts.length) * 2), 2));
    g.computeVertexNormals();
    return g;
  };
  const A = [-e, 0.66, -e];
  const B = [e, 0.66, -e];
  const C = [e, 0.66, e];
  const D = [-e, 0.66, e];
  const P = [-0.24, 1, 0];
  const Q = [0.24, 1, 0];
  const roof = tri([D, C, Q, D, Q, P, B, A, P, B, P, Q, A, D, P, C, B, Q]);
  const house = mergeGeometries([wall, roof]);
  // מגדל קטום פינות
  const s = new THREE.Shape();
  const k = 0.17;
  [[-0.5 + k, -0.5], [0.5 - k, -0.5], [0.5, -0.5 + k], [0.5, 0.5 - k], [0.5 - k, 0.5], [-0.5 + k, 0.5], [-0.5, 0.5 - k], [-0.5, -0.5 + k]].forEach(([x, y], i) => {
    if (i) s.lineTo(x, y);
    else s.moveTo(x, y);
  });
  const oct = strip(new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).rotateX(-Math.PI / 2), (y) => y > -0.5);
  return [b, cyl, house, oct];
}

/** גג ישראלי: חדר מדרגות, דודי שמש וקולטים */
function roofKit() {
  const parts = [];
  const add = (g, x, y, z, c) => {
    g = g.index ? g.toNonIndexed() : g;
    g.translate(x, y, z);
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) a.set(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    parts.push(g);
  };
  add(new THREE.BoxGeometry(3.4, 2.5, 3), 0, 1.25, 0, [0.6, 0.58, 0.53]);
  for (const [x, z] of [[-4.6, 1.6], [-4.6, -1.9], [4.2, 0.2]]) {
    add(new THREE.CylinderGeometry(0.36, 0.36, 1.5, 6, 1, true).rotateZ(Math.PI / 2), x, 1.35, z - 0.7, [0.82, 0.82, 0.82]);
    add(new THREE.PlaneGeometry(1.7, 1.5).rotateX(-0.95), x, 0.7, z + 0.2, [0.03, 0.05, 0.09]);
  }
  return mergeGeometries(parts);
}

function treeGeo() {
  const parts = [];
  const add = (g, c) => {
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) a.set(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    parts.push(g);
  };
  const r = rng(5);
  for (const [x, y, z, s] of [[0, 4.4, 0, 2.1], [1.1, 3.5, 0.5, 1.5], [-0.9, 3.6, -0.8, 1.6]]) {
    const g = new THREE.IcosahedronGeometry(s, 0);
    const p = g.attributes.position;
    for (let i = 0; i < p.count; i += 1) p.setXYZ(i, p.getX(i) * (0.95 + r() * 0.1) + x, p.getY(i) * 0.82 + y, p.getZ(i) * (0.95 + r() * 0.1) + z);
    // נורמלים עגולים – נראה כמו צמרת ולא כמו יהלום
    const n = g.attributes.normal;
    for (let i = 0; i < p.count; i += 1) {
      const v = new THREE.Vector3(p.getX(i) - x * 0.5, p.getY(i) - y + 0.8, p.getZ(i) - z * 0.5).normalize();
      n.setXYZ(i, v.x, v.y, v.z);
    }
    add(g, [0, 1, 0]);
  }
  add(new THREE.CylinderGeometry(0.14, 0.22, 2.8, 5, 1, true).toNonIndexed().translate(0, 1.4, 0), [1, 0, 0]);
  return mergeGeometries(parts);
}

function carGeo() {
  const parts = [];
  const add = (g, x, y, z, c) => {
    g = g.toNonIndexed().translate(x, y, z);
    const n = g.attributes.position.count;
    const a = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) a.set(c, i * 3);
    g.setAttribute('color', new THREE.BufferAttribute(a, 3));
    parts.push(g);
  };
  add(new THREE.BoxGeometry(1.85, 0.75, 4.4), 0, 0.65, 0, [1, 1, 1]);
  add(new THREE.BoxGeometry(1.6, 0.6, 2.3), 0, 1.3, 0.2, [0.12, 0.14, 0.16]);
  return mergeGeometries(parts);
}

const COLORS = [[0.75, 0.75, 0.75], [0.75, 0.75, 0.75], [0.05, 0.05, 0.055], [0.3, 0.31, 0.32], [0.35, 0.03, 0.03], [0.04, 0.09, 0.22], [0.5, 0.48, 0.42]];

export class World {
  constructor(country, tier, U, { anisotropy }) {
    this.c = country;
    this.t = country.t;
    this.tier = tier;
    this.U = U;
    this.root = new THREE.Group();
    this.origin = new THREE.Vector3();
    this.chunks = new Map();
    this.quarters = new Map();
    this.data = new Map();
    this.roads = new Map();
    this.queue = [];
    this.geos = unitGeos();
    this.kit = roofKit();
    this.tree = treeGeo();
    this.mat = { ground: groundMaterial(U), building: buildingMaterial(U), road: roadMaterial(U), tree: treeMaterial(U), kit: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.7 }), car: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.35, metalness: 0.3 }) };
    this.res = tier.res;
    this.index = this.gridIndex(this.res);
    this.aniso = anisotropy;
    this.marks = buildMarks(country, this.mat, this.geos);
    this.root.add(this.marks.group);
    this.cars = new THREE.InstancedMesh(carGeo(), this.mat.car, tier.cars);
    this.cars.frustumCulled = false;
    this.cars.count = 0;
    for (let i = 0; i < tier.cars; i += 1) this.cars.setColorAt(i, new THREE.Color(1, 1, 1));
    this.root.add(this.cars);
    this.plain = this.plainBoxes();
    this.root.add(this.plain);
    this.lod = tier.city;
    this.geoOn = true;
    this.d = new THREE.Object3D();
  }

  gridIndex(n) {
    // רשת רגילה ועוד "חצאית" מסביב שמסתירה סדקים בין משבצות בגדלים שונים
    const idx = [];
    const w = n + 3;
    for (let j = 0; j < n + 2; j += 1) {
      for (let i = 0; i < n + 2; i += 1) {
        const a = j * w + i;
        idx.push(a, a + w, a + 1, a + 1, a + w, a + w + 1);
      }
    }
    return new THREE.Uint16BufferAttribute(idx, 1);
  }

  chunk(size, ix, iz) {
    const n = this.res;
    const w = n + 3;
    const s = size / n;
    const x0 = ix * size;
    const z0 = iz * size;
    const m = n + 5;
    const H = new Float32Array(m * m);
    const S = new Float32Array(m * m);
    let lo = 1e9;
    let hi = -1e9;
    for (let j = 0; j < m; j += 1) {
      for (let i = 0; i < m; i += 1) {
        const a = this.t.at(x0 + (i - 2) * s, z0 + (j - 2) * s);
        H[j * m + i] = a[0];
        S[j * m + i] = a[1];
        lo = Math.min(lo, a[0]);
        hi = Math.max(hi, a[0]);
      }
    }
    const pos = new Float32Array(w * w * 3);
    const nor = new Float32Array(w * w * 3);
    const land = new Float32Array(w * w * 4);
    const shore = new Float32Array(w * w);
    const drop = size * 0.03 + 6;
    for (let j = 0; j < w; j += 1) {
      for (let i = 0; i < w; i += 1) {
        const k = j * w + i;
        const ci = clamp(i, 1, n + 1);
        const cj = clamp(j, 1, n + 1);
        const e = (cj + 1) * m + ci + 1;
        const x = (ci - 1) * s;
        const z = (cj - 1) * s;
        const skirt = i !== ci || j !== cj;
        pos[k * 3] = x;
        pos[k * 3 + 1] = H[e] - (skirt ? drop : 0);
        pos[k * 3 + 2] = z;
        const dx = (H[e + 1] - H[e - 1]) / (2 * s);
        const dz = (H[e + m] - H[e - m]) / (2 * s);
        const l = Math.hypot(dx, 1, dz);
        nor[k * 3] = -dx / l;
        nor[k * 3 + 1] = 1 / l;
        nor[k * 3 + 2] = -dz / l;
        shore[k] = S[e];
        if (S[e] > -s * 1.5) {
          const wx = x0 + x;
          const wz = z0 + z;
          const ar = this.c.arid(wx, wz, H[e]);
          const run = size <= 4096 ? smooth(60, 260, this.c.runwayDist(wx, wz)) : 1;
          land[k * 4] = this.c.urban(wx, wz)[0] * run;
          land[k * 4 + 1] = ar;
          land[k * 4 + 2] = this.c.forest(wx, wz, ar, 1 - 1 / l) * run;
          land[k * 4 + 3] = size <= 8192 ? Math.max(this.c.park(wx, wz), (1 - run) * (1 - ar)) : 0;
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.BufferAttribute(nor, 3));
    g.setAttribute('aLand', new THREE.BufferAttribute(land, 4));
    g.setAttribute('aShore', new THREE.BufferAttribute(shore, 1));
    g.setIndex(this.index);
    g.boundingSphere = new THREE.Sphere(new THREE.Vector3(size / 2, (lo + hi) / 2, size / 2), Math.hypot(size * 0.71, (hi - lo) / 2 + drop));
    const mesh = new THREE.Mesh(g, this.mat.ground);
    mesh.receiveShadow = this.tier.shadow > 0;
    mesh.userData = { x: x0, z: z0, size, wet: hi < 0.5 };
    mesh.visible = false;
    this.place(mesh);
    this.root.add(mesh);
    return mesh;
  }

  place(m) {
    m.position.set(m.userData.x - this.origin.x, 0, m.userData.z - this.origin.z);
    m.updateMatrix();
    m.matrixAutoUpdate = false;
  }

  /** מזיז את ראשית הצירים ליד המטוס, כדי שהמספרים יישארו קטנים ומדויקים */
  rebase(p) {
    const x = Math.round(p.x / SNAP) * SNAP;
    const z = Math.round(p.z / SNAP) * SNAP;
    if (x === this.origin.x && z === this.origin.z) return false;
    this.origin.set(x, 0, z);
    for (const m of this.chunks.values()) if (m) this.place(m);
    for (const q of this.quarters.values()) q.group && this.place(q.group);
    for (const r of this.roads.values()) this.place(r);
    this.place(this.marks.group);
    return true;
  }

  select(p, view) {
    const want = new Map();
    const walk = (size, ix, iz) => {
      const cx = (ix + 0.5) * size;
      const cz = (iz + 0.5) * size;
      const d = Math.hypot(Math.max(0, Math.abs(p.x - cx) - size / 2), Math.max(0, Math.abs(p.z - cz) - size / 2), Math.max(0, p.y - 400) * 0.8);
      if (d > view) return;
      if (size > LEAF && d < size * (this.tier.id === 'full' ? 1.3 : 1.05)) {
        for (let k = 0; k < 4; k += 1) walk(size / 2, ix * 2 + (k & 1), iz * 2 + (k >> 1));
      } else want.set(`${size}:${ix}:${iz}`, [size, ix, iz, d]);
    };
    const r = Math.ceil(view / ROOT);
    const a = Math.floor(p.x / ROOT);
    const b = Math.floor(p.z / ROOT);
    for (let i = -r; i <= r; i += 1) for (let j = -r; j <= r; j += 1) walk(ROOT, a + i, b + j);
    return want;
  }

  /** מעדכן מה מוצג ובונה את החסר. budget באלפיות שנייה */
  update(p, dir, dt, budget, time) {
    const t0 = performance.now();
    this.rebase(p);
    const m = metroAt(p.x, p.z);
    this.U.uFrame.value.set(m.c, m.s, this.origin.x - m.x, this.origin.z - m.z);
    const want = this.select(p, this.tier.view);
    let missing = [];
    for (const [k, v] of want) if (!this.chunks.has(k)) missing.push([k, v]);
    missing.sort((x, y) => x[1][3] - y[1][3] || x[1][0] - y[1][0]);
    let left = missing.length;
    for (const [k, v] of missing) {
      if (performance.now() - t0 > budget) break;
      this.chunks.set(k, this.chunk(v[0], v[1], v[2]));
      left -= 1;
    }
    if (left === 0 || !this.shown) {
      // רק כשהכול מוכן מחליפים – כך אין חורים
      if (left === 0) {
        this.shown = want;
        for (const [k, c] of this.chunks) {
          c.visible = want.has(k);
          if (!c.visible) {
            c.userData.idle = (c.userData.idle || 0) + 1;
            if (c.userData.idle > 240) {
              this.root.remove(c);
              c.geometry.setIndex(null);
              c.geometry.dispose();
              this.chunks.delete(k);
            }
          } else c.userData.idle = 0;
        }
      }
    }
    const cityLeft = this.city(p, dir, t0, budget, left > 0);
    this.roadsNear(p);
    this.traffic(p, time);
    this.marks.update?.(p, time);
    return left + cityLeft;
  }

  city(p, dir, t0, budget, busy) {
    const on = this.geoOn;
    this.marks.group.visible = on;
    this.cars.visible = on;
    this.plain.visible = !on;
    if (!on) {
      for (const q of this.quarters.values()) if (q.group) q.group.visible = false;
      const gx = Math.round(p.x / 800) * 800;
      const gz = Math.round(p.z / 800) * 800;
      if (this.plainAt !== `${gx}:${gz}`) {
        // רק על היבשה, ובגובה הקרקע; כל קופסה שייכת למשבצת קבועה בעולם
        this.plainAt = `${gx}:${gz}`;
        let i = 0;
        for (let a = -6; a <= 6; a += 1) {
          for (let b = -6; b <= 6; b += 1) {
            const u = gx / 800 + a;
            const v = gz / 800 + b;
            const x = (u + 0.8 * (ihash(u, v, 1) - 0.5)) * 800;
            const z = (v + 0.8 * (ihash(u, v, 2) - 0.5)) * 800;
            const ok = this.t.shore(x, z) > 120;
            this.d.position.set(x - gx, ok ? this.t.height(x, z) - 3 : -9000, z - gz);
            this.d.rotation.set(0, 0, 0);
            this.d.scale.set(45 + 60 * ihash(u, v, 3), 35 + 130 * ihash(u, v, 4), 45 + 60 * ihash(u, v, 5));
            this.d.updateMatrix();
            this.plain.setMatrixAt(i, this.d.matrix);
            i += 1;
          }
        }
        this.plain.instanceMatrix.needsUpdate = true;
      }
      this.plain.position.set(gx - this.origin.x, 0, gz - this.origin.z);
      return 0;
    }
    for (const q of this.quarters.values()) if (q.group) q.group.visible = true;
    const near = 2300 * this.lod;
    const far = 12500 * this.lod;
    const W = BU * CI * SUP;
    const D = BV * CJ * SUP;
    const list = [];
    for (const m of metros) {
      if (Math.hypot(m.x - p.x, m.z - p.z) > far + 45000) continue;
      const [U, V] = toStreet(m, p.x, p.z);
      const a = Math.floor(U / W);
      const b = Math.floor(V / D);
      const ru = Math.ceil(far / W);
      const rv = Math.ceil(far / D);
      for (let i = a - ru; i <= a + ru; i += 1) {
        for (let j = b - rv; j <= b + rv; j += 1) {
          const key = `${m.id}:${i}:${j}`;
          let q = this.data.get(key);
          if (!q) {
            const [x, z] = fromStreet(m, (i + 0.5) * W, (j + 0.5) * D);
            // האם בכלל יש כאן עיר של האזור הזה
            let any = false;
            for (let e = 0; e < 25 && !any; e += 1) {
              const [ex, ez] = fromStreet(m, (i + (e % 5) / 4) * W, (j + Math.floor(e / 5) / 4) * D);
              any = this.c.urban(ex, ez)[0] > 0.2 && metroAt(ex, ez) === m;
            }
            q = { key, m, i, j, x, z, any };
            this.data.set(key, q);
          }
          if (!q.any) continue;
          const dx = q.x - p.x;
          const dz = q.z - p.z;
          const d = Math.hypot(dx, dz);
          if (d > far + 900) continue;
          const front = d > 1500 && (dx * dir.x + dz * dir.z) / d < -0.2;
          list.push([d + (front ? 5000 : 0), q, d < near + 850 ? 1 : 0]);
        }
      }
    }
    list.sort((x, y) => x[0] - y[0]);
    const seen = new Set();
    let left = 0;
    for (const [, q, detail] of list) {
      const dkey = `${q.key}:${detail}`;
      seen.add(q.key);
      const cur = this.quarters.get(q.key);
      if (cur && cur.detail === detail && !cur.next) {
        const dd = Math.hypot(q.x - p.x, q.z - p.z, p.y - this.origin.y);
        this.thin(cur, dd);
        continue;
      }
      left += 1;
      if (busy || performance.now() - t0 > budget) continue;
      this.make(q, detail, dkey, t0, budget);
    }
    for (const [k, v] of this.quarters) {
      if (seen.has(k)) continue;
      v.idle = (v.idle || 0) + 1;
      if (v.idle > 120) {
        this.drop(v);
        this.quarters.delete(k);
      }
    }
    return left;
  }

  /** ככל שהרובע רחוק יותר – פחות עצים ומתקני גג (הסדר שלהם מעורבב, אז הדילול אחיד) */
  thin(v, dd) {
    const part = (o, near, far, all) => {
      if (!o) return;
      const k = 1 - smooth(near, far, dd);
      o.visible = k > 0.02;
      o.count = Math.max(1, Math.ceil(all * k));
    };
    part(v.kit, 700 * this.lod + 250, 1700 * this.lod + 300, v.kit?.userData.n);
    part(v.trees, 650 * this.lod + 250, 2500 * this.lod + 300, v.trees?.userData.n);
  }

  /** לפני ציור ההשתקפות מסתירים את מה שלא רואים במים; מחזיר פונקציה שמחזירה הכול */
  mirrorMode() {
    const off = [];
    const hide = (o) => {
      if (o?.visible) {
        o.visible = false;
        off.push(o);
      }
    };
    hide(this.cars);
    for (const q of this.quarters.values()) {
      hide(q.kit);
      hide(q.trees);
    }
    for (const r of this.roads.values()) hide(r);
    for (const c of this.chunks.values()) if (c?.userData.wet) hide(c);
    return () => {
      for (const o of off) o.visible = true;
    };
  }

  drop(v) {
    if (!v.group) return;
    this.root.remove(v.group);
    v.group.traverse((o) => {
      if (o.isInstancedMesh) {
        o.geometry.dispose();
        o.dispose();
      }
    });
  }

  /** בונה רובע־על, רובע אחד בכל פעם; מחליף את הישן רק כשהחדש שלם */
  make(q, detail, dkey, t0, budget) {
    let cur = this.quarters.get(q.key);
    if (!cur) {
      cur = { detail: -1, group: null };
      this.quarters.set(q.key, cur);
    }
    if (!cur.next || cur.next.detail !== detail) cur.next = { detail, step: 0, B: [], trees: [] };
    const nx = cur.next;
    while (nx.step < SUP * SUP) {
      const r = this.c.quarter(q.m, q.i * SUP + (nx.step % SUP), q.j * SUP + Math.floor(nx.step / SUP), !detail);
      if (r) {
        for (const b of r.B) nx.B.push(b);
        for (const t of r.trees) nx.trees.push(t);
      }
      nx.step += 1;
      if (performance.now() - t0 > budget && nx.step < SUP * SUP) return;
    }
    const g = new THREE.Group();
    g.userData = { x: q.x, z: q.z };
    const o = this.d;
    const by = [[], [], [], []];
    for (const b of nx.B) by[b.shape].push(b);
    by.forEach((list, s) => {
      if (!list.length) return;
      const geo = this.geos[s].clone();
      const info = new Float32Array(list.length * 3);
      const im = new THREE.InstancedMesh(geo, this.mat.building, list.length);
      list.forEach((b, i) => {
        o.position.set(b.x - q.x, b.y, b.z - q.z);
        o.rotation.set(0, b.rot, 0);
        o.scale.set(b.w, b.h, b.shape === 1 ? b.w : b.d);
        o.updateMatrix();
        im.setMatrixAt(i, o.matrix);
        info.set([b.style, b.seed, s === 1 ? 1 : 0], i * 3);
      });
      geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 3));
      im.castShadow = detail === 1 && this.tier.shadow > 0;
      im.receiveShadow = this.tier.shadow > 0;
      im.computeBoundingSphere();
      g.add(im);
    });
    let kit = null;
    let trees = null;
    if (detail) {
      const flat = nx.B.filter((b) => b.shape === 0 && b.style !== 3 && b.w > 11 && b.d > 9 && b.h < 45).sort((a, b) => a.seed - b.seed);
      if (flat.length) {
        kit = new THREE.InstancedMesh(this.kit, this.mat.kit, flat.length);
        flat.forEach((b, i) => {
          o.position.set(b.x - q.x, b.y + b.h, b.z - q.z);
          o.rotation.set(0, b.rot + (b.seed > 0.5 ? Math.PI : 0), 0);
          o.scale.setScalar(clamp(Math.min(b.w / 13, b.d / 9), 0.7, 1.15));
          o.updateMatrix();
          kit.setMatrixAt(i, o.matrix);
        });
        kit.castShadow = this.tier.id === 'full';
        kit.computeBoundingSphere();
        g.add(kit);
      }
      if (nx.trees.length && this.tier.trees) {
        nx.trees.sort((a, b) => ((a[4] * 97) % 1) - ((b[4] * 97) % 1));
        const max = Math.min(nx.trees.length, this.tier.trees);
        trees = new THREE.InstancedMesh(this.tree, this.mat.tree, max);
        for (let i = 0; i < max; i += 1) {
          const [x, y, z, s, r] = nx.trees[i];
          o.position.set(x - q.x, y - 0.2, z - q.z);
          o.rotation.set(0, r * 6.28, 0);
          o.scale.set(s * 1.25, s * (1 + r * 0.35), s * 1.25);
          o.updateMatrix();
          trees.setMatrixAt(i, o.matrix);
        }
        trees.castShadow = this.tier.id === 'full';
        trees.receiveShadow = true;
        trees.computeBoundingSphere();
        g.add(trees);
      }
    }
    // הגאומטריה המשותפת של הגג והעצים לא נמחקת עם הרובע
    if (kit) {
      kit.geometry = this.kit.clone();
      kit.userData.n = kit.count;
    }
    if (trees) {
      trees.geometry = this.tree.clone();
      trees.userData.n = trees.count;
    }
    this.place(g);
    this.root.add(g);
    this.drop(cur);
    this.quarters.set(q.key, { detail, group: g, B: detail ? nx.B : null, kit, trees, q });
  }

  roadsNear(p) {
    const R = 14000 * Math.max(0.7, this.lod);
    const seg = 36;
    const vis = new Set();
    for (const r of this.c.roads) {
      for (let i = 0; i < r.pts.length - 1; i += seg) {
        const mid = r.pts[Math.min(i + seg / 2, r.pts.length - 1)];
        if (Math.hypot(mid[0] - p.x, mid[1] - p.z) > R) continue;
        const k = `${r.id}:${i}`;
        vis.add(k);
        if (!this.roads.has(k)) this.roads.set(k, this.ribbon(r, i, Math.min(i + seg, r.pts.length - 1), mid));
        this.roads.get(k).visible = this.geoOn;
      }
    }
    for (const a of this.t.air) {
      const k = `air:${a.air.id}:${a.hdg}`;
      if (Math.hypot(a.x - p.x, a.z - p.z) > 22000) continue;
      vis.add(k);
      if (!this.roads.has(k)) this.roads.set(k, this.runway(a));
    }
    for (const [k, m] of this.roads) {
      if (vis.has(k)) continue;
      this.root.remove(m);
      m.geometry?.dispose();
      this.roads.delete(k);
    }
  }

  ribbon(r, i0, i1, mid) {
    const pos = [];
    const nor = [];
    const info = [];
    const idx = [];
    const A = 6;
    let al = 0;
    for (let i = i0; i <= i1; i += 1) {
      const a = r.pts[Math.max(0, i - 1)];
      const b = r.pts[Math.min(r.pts.length - 1, i + 1)];
      const l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1;
      const nx = -(b[1] - a[1]) / l;
      const nz = (b[0] - a[0]) / l;
      if (i > i0) al += Math.hypot(r.pts[i][0] - r.pts[i - 1][0], r.pts[i][1] - r.pts[i - 1][1]);
      const yc = this.t.height(r.pts[i][0], r.pts[i][1]);
      for (let k = 0; k <= A; k += 1) {
        const s = (k / A) * 2 - 1;
        const x = r.pts[i][0] + nx * s * r.half;
        const z = r.pts[i][1] + nz * s * r.half;
        pos.push(x - mid[0], Math.max(this.t.height(x, z), yc - 1) + 0.9, z - mid[1]);
        nor.push(0, 1, 0);
        info.push(s * r.half, al, r.half);
        if (i < i1 && k < A) {
          const q = (i - i0) * (A + 1) + k;
          idx.push(q, q + 1, q + A + 1, q + 1, q + A + 2, q + A + 1);
        }
      }
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3));
    g.setAttribute('aRoad', new THREE.Float32BufferAttribute(info, 3));
    g.setIndex(idx);
    const m = new THREE.Mesh(g, this.mat.road);
    this.mat.road.side = THREE.DoubleSide;
    m.receiveShadow = this.tier.shadow > 0;
    m.userData = { x: mid[0], z: mid[1] };
    this.place(m);
    this.root.add(m);
    return m;
  }

  runway(a) {
    if (!this.rwTex) {
      const c = document.createElement('canvas');
      c.width = 256;
      c.height = 4096;
      const x = c.getContext('2d');
      x.fillStyle = '#3b3c3e';
      x.fillRect(0, 0, 256, 4096);
      const r = rng(3);
      for (let i = 0; i < 2600; i += 1) {
        x.fillStyle = `rgba(${r() < 0.5 ? '0,0,0' : '255,255,255'},${r() * 0.05})`;
        x.fillRect(r() * 256, r() * 4096, 6 + r() * 60, 6 + r() * 90);
      }
      x.fillStyle = 'rgba(0,0,0,.4)';
      for (const y of [260, 3500]) for (let i = 0; i < 90; i += 1) x.fillRect(70 + r() * 36 + (i % 2) * 80, y + r() * 330, 5, 60 + r() * 110);
      x.fillStyle = '#e9e9e4';
      for (let y = 420; y < 3700; y += 70) x.fillRect(125, y, 6, 42);
      x.fillRect(8, 0, 5, 4096);
      x.fillRect(243, 0, 5, 4096);
      for (const y of [30, 3966]) for (let i = 0; i < 8; i += 1) x.fillRect(26 + i * 26 + (i > 3 ? 12 : 0), y, 12, 100);
      for (const y of [470, 3530]) {
        x.fillRect(64, y, 26, 100);
        x.fillRect(166, y, 26, 100);
      }
      this.rwTex = new THREE.CanvasTexture(c);
      this.rwTex.colorSpace = THREE.SRGBColorSpace;
      this.rwTex.anisotropy = this.aniso;
      this.mat.runway = new THREE.MeshStandardMaterial({ map: this.rwTex, roughness: 0.85, polygonOffset: true, polygonOffsetFactor: -4, polygonOffsetUnits: -40 });
      this.mat.apron = new THREE.MeshStandardMaterial({ color: 0x55565a, roughness: 0.9, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -20 });
      this.mat.lamp = new THREE.MeshBasicMaterial({ color: 0xffffff });
    }
    const g = new THREE.Group();
    g.userData = { x: a.x, z: a.z };
    const in_ = new THREE.Group();
    in_.rotation.y = (-a.hdg * Math.PI) / 180;
    in_.position.y = a.y;
    g.add(in_);
    const strip = new THREE.Mesh(new THREE.PlaneGeometry(a.w, a.len, 1, 24).rotateX(-Math.PI / 2).translate(0, 0.35, 0), this.mat.runway);
    strip.receiveShadow = true;
    in_.add(strip);
    // מסלול הסעה, רחבה, מסוף וסככות
    const side = a.air.id === 'llbg' && a.hdg === 84 ? -1 : 1;
    const taxi = new THREE.Mesh(new THREE.PlaneGeometry(18, a.len * 0.92).rotateX(-Math.PI / 2).translate(side * 135, 0.25, 0), this.mat.apron);
    const apron = new THREE.Mesh(new THREE.PlaneGeometry(130, Math.min(700, a.len * 0.4)).rotateX(-Math.PI / 2).translate(side * 205, 0.22, 0), this.mat.apron);
    in_.add(taxi, apron);
    for (const k of [-0.45, 0, 0.45]) in_.add(new THREE.Mesh(new THREE.PlaneGeometry(135, 18).rotateX(-Math.PI / 2).translate((side * 135) / 2, 0.24, k * a.len), this.mat.apron));
    const L = Math.min(700, a.len * 0.4);
    const n = a.air.big ? 7 : 4;
    const geo = this.geos[0].clone();
    const im = new THREE.InstancedMesh(geo, this.mat.building, n + 1);
    const info = new Float32Array((n + 1) * 3);
    for (let i = 0; i < n; i += 1) {
      this.d.position.set(side * 300, 0, (i / (n - 1) - 0.5) * L * 0.95);
      this.d.rotation.set(0, 0, 0);
      this.d.scale.set(a.air.big ? 52 : 34, a.air.big && i > 1 && i < 5 ? 19 : 11, (L / n) * (a.air.big && i > 1 && i < 5 ? 1 : 0.7));
      this.d.updateMatrix();
      im.setMatrixAt(i, this.d.matrix);
      info.set([a.air.big && i > 1 && i < 5 ? 4 : 3, 0.62 + i * 0.03, 0], i * 3);
    }
    this.d.position.set(side * 345, 0, L * 0.18);
    this.d.scale.set(9, a.air.big ? 52 : 24, 9);
    this.d.updateMatrix();
    im.setMatrixAt(n, this.d.matrix);
    info.set([1, 0.9, 0], n * 3);
    geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 3));
    im.castShadow = true;
    in_.add(im);
    const lamps = new THREE.InstancedMesh(new THREE.BoxGeometry(0.5, 0.5, 0.5), this.mat.lamp, 122);
    for (let i = 0; i < 122; i += 1) {
      this.d.position.set((i % 2 ? 1 : -1) * (a.w / 2 + 2), 0.6, (Math.floor(i / 2) / 60 - 0.5) * a.len);
      this.d.scale.setScalar(1);
      this.d.updateMatrix();
      lamps.setMatrixAt(i, this.d.matrix);
    }
    in_.add(lamps);
    this.place(g);
    this.root.add(g);
    g.traverse((o) => {
      if (o !== g) o.updateMatrix();
    });
    return g;
  }

  traffic(p, time) {
    let n = 0;
    const max = this.tier.cars;
    const o = this.d;
    if (p.y < 1500) {
      for (const r of this.c.roads) {
        for (let i = 0; i < r.pts.length - 1 && n < max; i += 1) {
          const a = r.pts[i];
          if (Math.abs(a[0] - p.x) > 1500 || Math.abs(a[1] - p.z) > 1500) continue;
          const b = r.pts[i + 1];
          const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
          if (L < 5) continue;
          const lanes = Math.max(1, Math.floor((r.half - (r.half > 12 ? 1.6 : 0) - 2.2) / 3.6));
          for (let d = 0; d < 2; d += 1) {
            for (let l = 0; l < lanes && n < max; l += 1) {
              // מכונית k נמצאת לאורך הכביש ב-k*46 ± מהירות*זמן, ולכן היא עוברת חלק מקטע לקטע
              const v = 24 + (lanes - l) * 2.5;
              const off = (d ? -1 : 1) * v * time + ihash(l, d, 4) * 40;
              const id = Math.ceil((r.len[i] - off) / 46);
              const t = (id * 46 + off - r.len[i]) / L;
              if (t >= 1 || ihash(id, l * 2 + d, 9) > 0.62) continue;
              const s = (d ? -1 : 1) * ((r.half > 12 ? 1.6 : 0) + 0.5 + (l + 0.5) * 3.6);
              const nx = -(b[1] - a[1]) / L;
              const nz = (b[0] - a[0]) / L;
              const x = a[0] + (b[0] - a[0]) * t + nx * s;
              const z = a[1] + (b[1] - a[1]) * t + nz * s;
              o.position.set(x - this.origin.x, this.t.height(x, z) + 1.1, z - this.origin.z);
              o.rotation.set(0, Math.atan2(b[0] - a[0], b[1] - a[1]) + (d ? Math.PI : 0), 0);
              const big = ihash(id, l * 2 + d, 5) > 0.93;
              o.scale.set(big ? 1.3 : 1, big ? 2.4 : 1, big ? 2.4 : 1);
              o.updateMatrix();
              this.cars.setMatrixAt(n, o.matrix);
              const c = COLORS[Math.floor(ihash(id, l * 2 + d, 6) * COLORS.length)];
              this.cars.instanceColor.setXYZ(n, c[0], c[1], c[2]);
              n += 1;
            }
          }
        }
      }
    }
    this.cars.count = n;
    this.cars.instanceMatrix.needsUpdate = true;
    this.cars.instanceColor.needsUpdate = true;
  }

  /** "לפני": קופסאות אפורות בודדות על משטח ירוק, כמו בתחילת הסרטון */
  plainBoxes() {
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(1, 1, 1).translate(0, 0.5, 0), new THREE.MeshLambertMaterial({ color: 0x9a9aa4, emissive: 0x74747e }), 169);
    im.frustumCulled = false;
    im.visible = false;
    return im;
  }

  /** מה יש מתחת / סביב – לפיזיקה */
  ground(x, z) {
    const [h, s] = this.t.at(x, z);
    const flat = Math.abs(this.t.height(x + 25, z) - this.t.height(x - 25, z)) < 3.5 && Math.abs(this.t.height(x, z + 25) - this.t.height(x, z - 25)) < 3.5;
    return { h, water: s < 0, runway: this.c.runwayDist(x, z) < 12, flat: flat && this.c.urban(x, z)[0] < 0.2 };
  }

  hit(x, y, z, pad) {
    if (!this.geoOn) return null;
    for (const q of this.quarters.values()) {
      if (!q.B || !q.q || Math.abs(q.q.x - x) > 1500 || Math.abs(q.q.z - z) > 1500) continue;
      for (const b of q.B) if (Math.abs(b.x - x) < 90 && Math.abs(b.z - z) < 90 && hit(b, x, y, z, pad)) return 'building';
    }
    return this.marks.hit(x, y, z, pad);
  }

  dispose() {
    this.root.traverse((o) => {
      o.geometry?.dispose?.();
      if (o.isInstancedMesh) o.dispose();
    });
    this.rwTex?.dispose();
    Object.values(this.mat).forEach((m) => {
      m.dispose();
    });
  }
}
