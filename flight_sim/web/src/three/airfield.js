// שדה תעופה: אספלט עם סימונים, מסוף, שערים עם שרוולים, מטוסים חונים, מגדל פיקוח ואורות. המידות ב-lib/airport.js
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PAVE, layout, runwayName } from '../lib/airport.js';
import { pavedMaterial } from './materials.js';

/** כמה קופסאות עם צבע לכל אחת: [x, y, z, רוחב, גובה, עומק, צבע, סיבוב, הטיה] */
export function boxes(list) {
  return mergeGeometries(list.map(([x, y, z, w, h, d, c, ry = 0, rz = 0]) => {
    const g = new THREE.BoxGeometry(w, h, d).rotateZ(rz).rotateY(ry).translate(x, y, z);
    g.deleteAttribute('uv');
    const k = new THREE.Color(c);
    g.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: 24 }, () => [k.r, k.g, k.b]).flat(), 3));
    return g;
  }));
}

export class Airfield {
  constructor(world) {
    this.w = world;
    this.mat = {
      pave: pavedMaterial(world.U),
      paint: new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.55 }),
      glass: new THREE.MeshStandardMaterial({ color: 0x0d1820, roughness: 0.08, metalness: 0.2 }),
      lamp: new THREE.MeshBasicMaterial({ color: 0xffffff }),
    };
    if (world.tier.id !== 'full') this.mat.pave.defines = { ...this.mat.pave.defines, LITE: 1 };
    this.digits = new Map();
    this.bridges = new Map();
    this.open = {}; // מזהה שדה → { gate, k: 0 מחובר .. 1 התרחק }
  }

  /** מספר המסלול, צבוע על האספלט */
  number(name) {
    if (!this.digits.has(name)) {
      const c = document.createElement('canvas');
      c.width = 128;
      c.height = 160;
      const x = c.getContext('2d');
      x.fillStyle = '#e4e4de';
      x.font = '700 150px "Arial Narrow", Arial, sans-serif';
      x.textAlign = 'center';
      x.textBaseline = 'middle';
      x.fillText(name, 64, 86, 122);
      const t = new THREE.CanvasTexture(c);
      t.colorSpace = THREE.SRGBColorSpace;
      t.anisotropy = this.w.aniso;
      this.digits.set(name, new THREE.MeshStandardMaterial({ map: t, transparent: true, roughness: 0.8, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -60 }));
    }
    return this.digits.get(name);
  }

  build(a) {
    const p = layout(a);
    const g = new THREE.Group();
    g.userData = { x: a.x, z: a.z };
    const in_ = new THREE.Group();
    in_.rotation.y = (-a.hdg * Math.PI) / 180;
    in_.position.y = a.y;
    g.add(in_);
    const mesh = (geo, mat, cast = true) => {
      const m = new THREE.Mesh(geo, mat);
      m.castShadow = cast;
      m.receiveShadow = true;
      in_.add(m);
      return m;
    };
    // אספלט: לכל נקודה המקום שלה בתוך המלבן (לרוחב, לאורך), הסוג וחצי הגודל
    const pave = p.rects.map((q) => {
      const wide = q.across;
      const geo = new THREE.PlaneGeometry(q.hv * 2, q.hu * 2, 1, Math.max(1, Math.round(q.hu / 60))).rotateX(-Math.PI / 2);
      const pos = geo.attributes.position;
      const at = [];
      const size = [];
      for (let i = 0; i < pos.count; i += 1) {
        const x = pos.getX(i);
        const z = pos.getZ(i);
        at.push(wide ? z : x, wide ? x : -z, q.kind);
        size.push(wide ? q.hu : q.hv, wide ? q.hv : q.hu);
      }
      geo.setAttribute('aPave', new THREE.Float32BufferAttribute(at, 3));
      geo.setAttribute('aSize', new THREE.Float32BufferAttribute(size, 2));
      return geo.translate(q.v, PAVE, -q.u);
    });
    mesh(mergeGeometries(pave), this.mat.pave, false);
    for (const e of [1, -1]) {
      const m = mesh(new THREE.PlaneGeometry(9, 14).rotateX(-Math.PI / 2), this.number(runwayName(a.hdg + (e > 0 ? 0 : 180))), false);
      m.position.set(0, PAVE + 0.01, e * (a.len / 2 - 58));
      m.rotation.y = e > 0 ? 0 : Math.PI;
    }
    this.terminal(a, p, in_, mesh);
    this.lights(a, p, in_);
    if (p.gates.length) this.gates(a, p, in_);
    g.traverse((o) => {
      if (o !== g) o.updateMatrix();
    });
    return g;
  }

  terminal(a, p, in_, mesh) {
    const w = this.w;
    const big = a.air.big;
    const list = big
      ? [[p.face + 21, 0, 42, 15, 350, 4], [p.face + 62, 0, 40, 23, 190, 4], [p.face + 18, -250, 36, 12, 110, 3], [p.face + 18, 250, 36, 12, 110, 3]]
      : [[p.face + 14, -60, 26, 9, 44, 3], [p.face + 14, 0, 26, 10, 40, 4], [p.face + 14, 58, 26, 9, 44, 3]];
    const H = big ? 58 : 22;
    const tz = big ? 215 : 100;
    list.push([p.face + (big ? 74 : 12), tz, big ? 9 : 6, H, big ? 9 : 6, 3]);
    const geo = w.geos[0].clone();
    const im = new THREE.InstancedMesh(geo, w.mat.building, list.length);
    const info = new Float32Array(list.length * 3);
    list.forEach(([v, z, sx, h, sz, style], i) => {
      w.d.position.set(p.s * v, 0, z);
      w.d.rotation.set(0, 0, 0);
      w.d.scale.set(sx, h, sz);
      w.d.updateMatrix();
      im.setMatrixAt(i, w.d.matrix);
      info.set([style, 0.62 + i * 0.05, 0], i * 3);
    });
    geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(info, 3));
    im.castShadow = true;
    im.receiveShadow = true;
    in_.add(im);
    // תא הפיקוח
    const k = big ? 1 : 0.6;
    const x = p.s * (p.face + (big ? 74 : 12));
    mesh(new THREE.CylinderGeometry(9 * k, 6.6 * k, 5 * k, 12).translate(x, H + 2.5 * k, tz), this.mat.glass);
    mesh(boxes([[x, H + 5.4 * k, tz, 14 * k, 0.8 * k, 14 * k, 0xd8dad8], [x, H - 0.4 * k, tz, 13 * k, 0.8 * k, 13 * k, 0xc9ccca], [x, H + 9 * k, tz, 0.4 * k, 7 * k, 0.4 * k, 0xb03028]]), this.mat.paint);
  }

  lights(a, p, in_) {
    const n = 61;
    const im = new THREE.InstancedMesh(new THREE.BoxGeometry(0.42, 0.4, 0.42), this.mat.lamp, n * 4 + 20);
    const o = this.w.d;
    const c = new THREE.Color();
    let k = 0;
    const put = (x, z, r, g, b) => {
      o.position.set(x, PAVE + 0.2, z);
      o.rotation.set(0, 0, 0);
      o.scale.setScalar(1);
      o.updateMatrix();
      im.setMatrixAt(k, o.matrix);
      im.setColorAt(k, c.setRGB(r, g, b));
      k += 1;
    };
    for (let i = 0; i < n; i += 1) {
      const t = (i / (n - 1) - 0.5) * 2;
      for (const s of [-1, 1]) {
        put(s * (a.w / 2 + 1.5), (t * a.len) / 2, 1, 1, 0.9);
        put(p.s * 135 + s * ((a.air.big ? 12 : 8) + 1), t * p.end, 0.05, 0.2, 1);
      }
    }
    for (const e of [-1, 1]) for (let i = 0; i < 10; i += 1) put((i / 9 - 0.5) * a.w, e * (a.len / 2 + 1.5), e > 0 ? 0.1 : 1, e > 0 ? 1 : 0.1, 0.1);
    in_.add(im);
  }

  /** שערים: שרוול לכל שער, ומטוסים חונים בחלק מהם */
  gates(a, p, in_) {
    const L = 14.2;
    const wall = 0xdfe2e2;
    const roof = 0x9aa3a8;
    const fixed = boxes([[-16, 5, 1.2, 3.2, 3, 4.6, wall], [-16, 1.8, 3.2, 1.1, 3.8, 1.1, 0x777d80], [-16, 5, 3.4, 4.4, 3.4, 4.4, roof]]);
    // המנהרה נפתחת מהציר לכיוון הדלת (‎+x)
    const tube = boxes([[L * 0.3, 4.75, 0, L * 0.62, 2.9, 3, wall], [L * 0.72, 4.7, 0, L * 0.5, 2.6, 2.6, roof], [L * 0.3, 5, 0, L * 0.6, 0.9, 3.06, 0x1d2a33], [L * 0.72, 4.95, 0, L * 0.49, 0.8, 2.66, 0x1d2a33],
      [L * 0.74, 2.2, 0, 0.5, 3, 0.5, 0x777d80], [L * 0.74, 0.8, 0, 0.7, 0.9, 2.6, 0x33383b], [L - 0.6, 4.7, 0, 2.6, 3, 3.6, wall], [L + 0.55, 4.7, 0, 0.5, 2.8, 3.3, 0x22282c]]);
    const cone = boxes([[0, 0.12, 0, 0.3, 0.02, 30, 0xd9a514], [0, 0.12, -14, 5, 0.02, 0.4, 0xd9a514]]);
    const list = [];
    p.gates.forEach((q, i) => {
      const g = new THREE.Group();
      g.position.set(q.v, PAVE, -q.u);
      g.rotation.y = (-90 * p.s * Math.PI) / 180;
      const pivot = new THREE.Group();
      pivot.position.set(-16, 0, 3.4);
      const parts = [[g, fixed], [pivot, tube], [g, cone]];
      for (const [to, geo] of parts) {
        const m = new THREE.Mesh(geo, this.mat.paint);
        m.castShadow = geo !== cone;
        m.receiveShadow = true;
        m.position.z = geo === cone ? 24 : 0;
        to.add(m);
      }
      pivot.rotation.y = -0.47;
      g.add(pivot);
      in_.add(g);
      list[i] = { g, pivot };
    });
    this.bridges.set(a.air.id, list);
    const parked = this.w.parkedPlane?.();
    if (parked) {
      const at = [0, 2, 5];
      const im = parked.map((m) => {
        const q = new THREE.InstancedMesh(m.geometry, m.material, at.length);
        q.castShadow = true;
        q.receiveShadow = true;
        q.userData.shared = true;
        return q;
      });
      at.forEach((i, n) => {
        const o = this.w.d;
        o.position.set(p.gates[i].v - p.s * 24.3, PAVE + 3.65, -p.gates[i].u);
        o.rotation.set(0, (-90 * p.s * Math.PI) / 180, 0);
        o.scale.setScalar(1);
        o.updateMatrix();
        im.forEach((q) => {
          q.setMatrixAt(n, o.matrix);
        });
      });
      in_.add(...im);
    }
  }

  /** k: 0 = השרוול צמוד לדלת, 1 = התרחק */
  bridge(air, gate, k) {
    const b = this.bridges.get(air)?.[gate];
    if (!b) return;
    b.pivot.rotation.y = -0.47 + k * 0.95;
    b.pivot.scale.x = 1 - 0.28 * k;
  }

  dispose() {
    this.digits.forEach((m) => {
      m.map.dispose();
      m.dispose();
    });
    Object.values(this.mat).forEach((m) => {
      m.dispose();
    });
  }
}
