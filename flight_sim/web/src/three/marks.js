// ציוני הדרך בתלת־ממד: עזריאלי, מגדלים, הגנים הבהאיים, הר הבית, גשר המיתרים, נמל חיפה ומצדה
import * as THREE from 'three';
import { AZRIELI } from '../lib/landmarks.js';
import { hit as inside } from '../lib/city.js';

export function buildMarks(country, mat, geos) {
  const group = new THREE.Group();
  group.userData = { x: 0, z: 0 };
  const solids = [];
  const T = country.t;
  const M = Object.fromEntries(country.marks.map((m) => [m.id, m]));
  const o = new THREE.Object3D();
  const gold = new THREE.MeshStandardMaterial({ color: 0xd9a22e, metalness: 1, roughness: 0.22 });
  const stone = new THREE.MeshStandardMaterial({ color: 0xc9b48c, roughness: 0.9 });
  const white = new THREE.MeshStandardMaterial({ color: 0xe8e6df, roughness: 0.55 });
  const blue = new THREE.MeshStandardMaterial({ color: 0x1d5a8c, roughness: 0.35 });
  const green = new THREE.MeshStandardMaterial({ color: 0x3c5d22, roughness: 1 });
  const red = new THREE.MeshStandardMaterial({ color: 0xa8321f, roughness: 0.6 });
  const add = (geo, m, x, y, z, ry = 0, root = group) => {
    const q = new THREE.Mesh(geo, m);
    q.position.set(x, y, z);
    q.rotation.y = ry;
    q.castShadow = true;
    q.receiveShadow = true;
    root.add(q);
    return q;
  };
  /** בניין עם חזית של עיר */
  const tower = (geo, x, z, w, h, d, { style = 1, seed = 0.4, round = 0, rot = 0, y = null, solid = true, shape = 0 }) => {
    const g = geo.clone();
    g.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array([style, seed, round]), 3));
    const im = new THREE.InstancedMesh(g, mat.building, 1);
    const base = y ?? T.height(x, z) - 2;
    // המיקום נשאר על האובייקט (ולא במטריצת המופע) כדי לשמור על דיוק
    o.position.set(0, 0, 0);
    o.rotation.set(0, 0, 0);
    o.scale.set(w, h, d);
    o.updateMatrix();
    im.setMatrixAt(0, o.matrix);
    im.position.set(x, base, z);
    im.rotation.y = rot;
    im.castShadow = true;
    im.receiveShadow = true;
    im.computeBoundingSphere();
    group.add(im);
    if (solid) solids.push({ x, y: base, z, w, d, h, rot, shape });
    return im;
  };
  const [box, cyl, , oct] = geos;
  const triGeo = (() => {
    // משולש שווה צלעות עם פינות קטומות
    const s = new THREE.Shape();
    const p = [];
    for (let i = 0; i < 3; i += 1) {
      const a = Math.PI / 2 + (i * 2 * Math.PI) / 3;
      const v = [Math.cos(a) * 0.62, Math.sin(a) * 0.62];
      const t = [-Math.sin(a) * 0.085, Math.cos(a) * 0.085];
      p.push([v[0] * 0.9 - t[0], v[1] * 0.9 - t[1]], [v[0] * 0.9 + t[0], v[1] * 0.9 + t[1]]);
    }
    p.forEach(([x, y], i) => {
      if (i) s.lineTo(x, y);
      else s.moveTo(x, y);
    });
    return new THREE.ExtrudeGeometry(s, { depth: 1, bevelEnabled: false }).rotateX(-Math.PI / 2);
  })();

  // עזריאלי: שלושה מגדלים מעל קניון משותף
  {
    const { x, z } = M.azrieli;
    const y = Math.min(T.height(x, z), T.height(x - 60, z), T.height(x + 60, z)) - 2;
    for (const a of AZRIELI) {
      const w = a.r * 2;
      const px = x + a.dx;
      const pz = z + a.dz;
      if (a.kind === 'round') tower(new THREE.CylinderGeometry(0.5, 0.5, 1, 56).translate(0, 0.5, 0), px, pz, w, a.h, w, { style: 5, seed: 0.2, round: 1, y, shape: 1 });
      else if (a.kind === 'tri') tower(triGeo, px, pz, w, a.h, w, { style: 5, seed: 0.5, y, shape: 1 });
      else tower(box, px, pz, w, a.h, w, { style: 5, seed: 0.8, y, rot: -0.26 });
      add(new THREE.CylinderGeometry(a.kind === 'round' ? a.r * 0.62 : 7, a.kind === 'round' ? a.r * 0.62 : 7, 7, 24), white, px, y + a.h + 3, pz);
    }
    add(new THREE.CylinderGeometry(0.35, 0.7, 24, 6), white, x + AZRIELI[0].dx, y + 199, z + AZRIELI[0].dz);
    tower(box, x + 2, z + 4, 150, 17, 178, { style: 4, seed: 0.1, y, rot: -0.26 });
  }
  tower(oct, M.sarona.x, M.sarona.z, 46, 240, 46, { style: 1, seed: 0.42, rot: 0.4 });
  tower(oct, M.sarona.x, M.sarona.z, 38, 252, 38, { style: 1, seed: 0.42, rot: 0.85, solid: false });
  tower(cyl, M.aviv.x, M.aviv.z, 42, 218, 42, { style: 1, seed: 0.7, round: 1, shape: 1 });
  tower(cyl, M.aviv.x, M.aviv.z, 32, 238, 32, { style: 1, seed: 0.7, round: 1, shape: 1 });
  tower(box, M.shalom.x, M.shalom.z, 78, 40, 48, { style: 4, seed: 0.12, rot: -0.26 });
  tower(box, M.shalom.x, M.shalom.z, 66, 132, 24, { style: 4, seed: 0.6, rot: -0.26 });
  {
    const { x, z } = M.reading;
    const y = T.height(x, z);
    tower(box, x, z, 92, 34, 44, { style: 3, seed: 0.3, rot: -0.2 });
    add(new THREE.CylinderGeometry(3.4, 5.6, 150, 20), white, x + 62, y + 75, z + 6);
    for (const k of [128, 143]) add(new THREE.CylinderGeometry(3.95, 4.1, 7, 20), red, x + 62, y + k, z + 6);
    solids.push({ x: x + 62, y, z: z + 6, w: 11, d: 11, h: 150, rot: 0, shape: 1 });
  }
  // חיפה: הטרסות והמקדש עם כיפת הזהב, על המדרון שפונה למפרץ
  {
    const { x, z } = M.bahai;
    const y = T.height(x, z);
    let gx = T.height(x + 80, z) - T.height(x - 80, z);
    let gz = T.height(x, z + 80) - T.height(x, z - 80);
    const l = Math.hypot(gx, gz) || 1;
    gx /= l;
    gz /= l;
    const ry = Math.atan2(gx, gz);
    for (let i = -9; i <= 9; i += 1) {
      if (i === 0) continue;
      const px = x + gx * i * 24;
      const pz = z + gz * i * 24;
      const w = 74 - Math.abs(i) * 4.2;
      const h = T.height(px, pz);
      add(new THREE.CylinderGeometry(w / 2, w / 2 + 1.5, 7, 32, 1, false, 0, Math.PI * 2).scale(1, 1, 0.3), green, px, h - 1.2, pz, ry);
      add(new THREE.CylinderGeometry(w / 2 + 0.8, w / 2 + 0.8, 0.9, 32).scale(1, 1, 0.31), white, px, h + 1.9, pz, ry);
    }
    add(new THREE.BoxGeometry(9, 1.2, 456), white, x, 0, z).visible = false;
    const base = y + 1;
    add(new THREE.CylinderGeometry(46, 48, 8, 40), stone, x, base - 1, z);
    tower(box, x, z, 32, 13, 32, { style: 2, seed: 0.05, y: base + 2, rot: ry });
    add(new THREE.CylinderGeometry(9.5, 10.5, 11, 24), white, x, base + 20, z);
    add(new THREE.SphereGeometry(9.6, 32, 20, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.25, 1), gold, x, base + 25, z);
    add(new THREE.CylinderGeometry(0.4, 1.5, 6, 10), gold, x, base + 39, z);
    solids.push({ x, y: base, z, w: 34, d: 34, h: 38, rot: 0, shape: 0 });
  }
  // מגדל המפרש
  tower(box, M.sail.x, M.sail.z, 30, 96, 26, { style: 1, seed: 0.1, rot: 0.5 });
  {
    const s = new THREE.Shape();
    s.moveTo(-15, 0);
    s.lineTo(15, 0);
    s.lineTo(15, 137);
    s.quadraticCurveTo(-13, 105, -15, 0);
    const g = new THREE.ExtrudeGeometry(s, { depth: 5, bevelEnabled: false });
    add(g, new THREE.MeshStandardMaterial({ color: 0x9fb6c4, roughness: 0.12, metalness: 0.85 }), M.sail.x + 9, T.height(M.sail.x, M.sail.z), M.sail.z + 9, 0.5);
  }
  {
    const { x, z } = M.eshkol;
    tower(box, x, z, 230, 17, 44, { style: 4, seed: 0.2, rot: 0.55 });
    tower(box, x, z, 38, 102, 24, { style: 4, seed: 0.58, rot: 0.55 });
  }
  // נמל חיפה: מנופים, מכולות ואוניות
  {
    const cr = (x, z, ry) => {
      const g = new THREE.Group();
      g.position.set(x, 2, z);
      g.rotation.y = ry;
      const B = (w, h, d, px, py, pz, m) => add(new THREE.BoxGeometry(w, h, d), m, px, py, pz, 0, g);
      for (const a of [-12, 12]) for (const b of [-9, 9]) B(1.6, 44, 1.6, b, 22, a, blue);
      B(20, 2, 2, 0, 30, -12, blue);
      B(20, 2, 2, 0, 30, 12, blue);
      B(3, 3, 92, 0, 45, -22, blue);
      B(1.6, 24, 1.6, 0, 57, 2, blue);
      group.add(g);
    };
    const { x, z } = M.port;
    const pal = [0xa33a26, 0x1f5b86, 0x2e6b46, 0xc98a1e, 0x9aa0a3].map((c) => new THREE.MeshStandardMaterial({ color: c, roughness: 0.7 }));
    const quay = add(new THREE.BoxGeometry(900, 6, 90), new THREE.MeshStandardMaterial({ color: 0x8a8780, roughness: 0.95 }), x + 480, 0.2, z - 260, -0.42);
    quay.updateMatrix();
    const at = (u, v) => new THREE.Vector3(u, 0, v).applyAxisAngle(new THREE.Vector3(0, 1, 0), -0.42).add(new THREE.Vector3(x + 480, 0, z - 260));
    for (let i = 0; i < 5; i += 1) {
      const p = at(-330 + i * 150, -20);
      cr(p.x, p.z, -0.42);
    }
    const boxes = pal.map((m) => {
      const im = new THREE.InstancedMesh(new THREE.BoxGeometry(12.2, 2.6, 2.44), m, 70);
      im.castShadow = true;
      group.add(im);
      im.position.set(x + 480, 0, z - 260);
      im.rotation.y = -0.42;
      return im;
    });
    boxes.forEach((im, k) => {
      for (let i = 0; i < 70; i += 1) {
        const n = i * 5 + k;
        o.position.set(-420 + (n % 25) * 14 * 2.4, 4.5 + 2.6 * Math.floor((n * 7919) % 4), 14 + ((n * 31) % 9) * 2.7);
        o.rotation.set(0, 0, 0);
        o.scale.setScalar(1);
        o.updateMatrix();
        im.setMatrixAt(i, o.matrix);
      }
      im.computeBoundingSphere();
    });
    const ship = (px, pz, ry, len, m) => {
      const g = new THREE.Group();
      g.position.set(px, 0, pz);
      g.rotation.y = ry;
      const s = new THREE.Shape();
      s.moveTo(-len / 2, -13);
      s.lineTo(len * 0.38, -13);
      s.quadraticCurveTo(len * 0.47, -9, len / 2, 0);
      s.quadraticCurveTo(len * 0.47, 9, len * 0.38, 13);
      s.lineTo(-len / 2, 13);
      add(new THREE.ExtrudeGeometry(s, { depth: 14, bevelEnabled: false }).rotateX(-Math.PI / 2), m, 0, -2, 0, 0, g);
      add(new THREE.BoxGeometry(14, 24, 22), white, -len * 0.38, 22, 0, 0, g);
      for (let i = 0; i < 7; i += 1) add(new THREE.BoxGeometry(12, 8 + ((i * 5) % 3) * 2.6, 23), pal[i % 5], -len * 0.26 + i * (len * 0.09), 16, 0, 0, g);
      group.add(g);
    };
    const s1 = at(-120, -72);
    ship(s1.x, s1.z, -0.42, 230, red);
    ship(x + 900, z - 2600, 0.7, 210, blue);
    ship(M.reading.x - 5200, M.reading.z + 900, 1.2, 190, red);
  }
  // הר הבית וחומות העיר העתיקה
  {
    const { x, z } = M.dome;
    const y = Math.max(T.height(x, z), T.height(x + 60, z), T.height(x - 60, z + 60)) + 2;
    add(new THREE.BoxGeometry(290, 40, 460), stone, x, y - 20, z, -0.12);
    add(new THREE.BoxGeometry(150, 4, 170), stone, x + 4, y + 2, z - 12, -0.12);
    add(new THREE.CylinderGeometry(27, 27, 12, 8), blue, x, y + 10, z, 0.27);
    add(new THREE.CylinderGeometry(11.5, 11.5, 9, 24), blue, x, y + 20, z);
    add(new THREE.SphereGeometry(12, 40, 24, 0, Math.PI * 2, 0, Math.PI / 2).scale(1, 1.05, 1), gold, x, y + 24, z);
    add(new THREE.CylinderGeometry(0.2, 0.5, 4, 8), gold, x, y + 38, z);
    tower(box, x - 14, z + 195, 58, 13, 78, { style: 2, seed: 0.6, y, rot: -0.12 });
    add(new THREE.SphereGeometry(7, 24, 14, 0, Math.PI * 2, 0, Math.PI / 2), new THREE.MeshStandardMaterial({ color: 0x6b7378, roughness: 0.5, metalness: 0.4 }), x - 18, y + 15, z + 228);
    solids.push({ x, y, z, w: 40, d: 40, h: 38, rot: 0, shape: 1 });
    // החומה: מצולע מסביב לעיר העתיקה
    const pts = [[-100, -330], [-420, -360], [-800, -250], [-930, 30], [-900, 330], [-560, 470], [-150, 330]];
    for (let i = 0; i < pts.length - 1; i += 1) {
      const [ax, az] = pts[i];
      const [bx, bz] = pts[i + 1];
      const L = Math.hypot(bx - ax, bz - az);
      const n = Math.ceil(L / 28);
      for (let k = 0; k < n; k += 1) {
        const px = x + ax + ((bx - ax) * (k + 0.5)) / n;
        const pz = z + az + ((bz - az) * (k + 0.5)) / n;
        const big = k % 4 === 0;
        add(new THREE.BoxGeometry(big ? 9 : 3.2, big ? 26 : 22, big ? 9 : L / n + 1.5), stone, px, T.height(px, pz) + 1, pz, Math.atan2(bx - ax, bz - az));
      }
    }
  }
  {
    const { x, z } = M.chords;
    const y = T.height(x, z);
    const pole = add(new THREE.CylinderGeometry(0.9, 2.2, 118, 10), white, x, y + 57, z);
    pole.rotation.z = 0.12;
    const top = new THREE.Vector3(x - 7, y + 114, z);
    const line = [];
    for (let i = 0; i < 34; i += 1) {
      const a = -1.2 + (i / 33) * 2.4;
      line.push(top.x, top.y - i * 1.6, top.z, x + 62 * Math.cos(a) - 22, y + 11, z + 88 * Math.sin(a));
    }
    const lg = new THREE.BufferGeometry();
    lg.setAttribute('position', new THREE.Float32BufferAttribute(line.map((v, i) => v - [x, y, z][i % 3]), 3));
    const ls = new THREE.LineSegments(lg, new THREE.LineBasicMaterial({ color: 0xd8dcdf }));
    ls.position.set(x, y, z);
    group.add(ls);
    for (let i = 0; i < 24; i += 1) {
      const a = -1.2 + (i / 23) * 2.4;
      add(new THREE.BoxGeometry(12, 2, 10), white, x + 62 * Math.cos(a) - 22, y + 10, z + 88 * Math.sin(a), -a * 0.8);
    }
  }
  {
    const { x, z } = M.masada;
    const y = T.height(x, z);
    for (let i = 0; i < 26; i += 1) {
      const a = (i * 2.399) % 6.28;
      const r = 30 + ((i * 37) % 130);
      const px = x + Math.cos(a) * r * 0.55;
      const pz = z + Math.sin(a) * r;
      if (Math.abs(T.height(px, pz) - y) < 25) add(new THREE.BoxGeometry(9 + (i % 4) * 5, 5, 8 + (i % 3) * 6), stone, px, T.height(px, pz) + 1, pz, i);
    }
  }
  const inst = (geo, m, list) => {
    const q = new THREE.InstancedMesh(geo, m, list.length);
    const [cx, cy, cz] = list.at;
    list.forEach(([px, py, pz, ry = 0, sx = 1, sy = 1, sz = 1], i) => {
      o.position.set(px, py, pz);
      o.rotation.set(0, ry, 0);
      o.scale.set(sx, sy, sz);
      o.updateMatrix();
      q.setMatrixAt(i, o.matrix);
    });
    q.position.set(cx, cy, cz);
    q.castShadow = q.receiveShadow = true;
    q.computeBoundingSphere();
    group.add(q);
  };
  const dark = new THREE.MeshStandardMaterial({ color: 0x2a2118, roughness: 1 });
  // אתונה: הפרתנון על גבעת האקרופוליס
  if (T.regions?.has('athens')) {
    const { x, z } = M.acropolis;
    const y = T.height(x, z) + 1.5;
    const marble = new THREE.MeshStandardMaterial({ color: 0xd8c9a4, roughness: 0.75 });
    add(new THREE.CylinderGeometry(1, 1.06, 26, 28).scale(150, 1, 78), stone, x, y - 13.5, z);
    for (const [w, h, d, e] of [[74, 1.2, 35, 0.6], [72, 1.2, 33, 1.7]]) add(new THREE.BoxGeometry(w, h, d), marble, x + 10, y + e, z + 14);
    const cols = [];
    for (let i = 0; i < 17; i += 1) for (const e of [-1, 1]) cols.push([(i / 16 - 0.5) * 66, 7.3, e * 14.4]);
    for (let i = 1; i < 7; i += 1) for (const e of [-1, 1]) cols.push([e * 33, 7.3, (i / 7 - 0.5) * 28.8]);
    cols.at = [x + 10, y, z + 14];
    inst(new THREE.CylinderGeometry(0.8, 1.05, 10.4, 10), marble, cols);
    add(new THREE.BoxGeometry(46, 10, 18), marble, x + 14, y + 7.3, z + 14);
    for (const e of [-1, 1]) {
      add(new THREE.BoxGeometry(70, 3, 2.6), marble, x + 10, y + 14, z + 14 + e * 14.2);
      add(new THREE.BoxGeometry(2.6, 3, 31), marble, x + 10 + e * 33.6, y + 14, z + 14);
      add(new THREE.CylinderGeometry(0.1, 17.5, 4.6, 4, 1).rotateY(Math.PI / 4).scale(0.13, 1, 1.24), marble, x + 10 + e * 33.4, y + 17.8, z + 14);
    }
    add(new THREE.BoxGeometry(24, 9, 13), marble, x - 20, y + 4.5, z - 34);
    add(new THREE.BoxGeometry(26, 9, 22), marble, x - 108, y + 4.5, z + 2);
    solids.push({ x: x + 10, y, z: z + 14, w: 74, d: 35, h: 19, rot: 0, shape: 0 });
  }
  // רומא: הקולוסיאום, עם צד אחד שבור
  if (T.regions?.has('rome')) {
    const { x, z } = M.colosseum;
    const y = Math.min(T.height(x - 80, z), T.height(x + 80, z), T.height(x, z)) - 1;
    const trav = new THREE.MeshStandardMaterial({ color: 0xc8b08a, roughness: 0.9, side: THREE.DoubleSide });
    const wall = (r, h, a0, a1) => add(new THREE.CylinderGeometry(r, r, h, 64, 1, true, a0, a1).scale(1, 1, 0.83), trav, x, y + h / 2, z);
    wall(94, 34, 0, Math.PI * 2);
    wall(94.2, 49, 0.6, 3.5);
    wall(86, 47, 0.6, 3.5);
    add(new THREE.RingGeometry(86, 94.2, 48, 1, 0.6 - Math.PI / 2, 3.5).rotateX(-Math.PI / 2).scale(1, 1, 0.83), trav, x, y + 49, z);
    add(new THREE.CylinderGeometry(88, 42, 29, 64, 6, true).scale(1, 1, 0.8), trav, x, y + 17, z);
    add(new THREE.CircleGeometry(43, 40).rotateX(-Math.PI / 2).scale(1, 1, 0.75), dark, x, y + 3.2, z);
    const arc = [];
    for (let i = 0; i < 72; i += 1) {
      const a = (i / 72) * Math.PI * 2;
      const hi = a > 0.62 && a < 4.08;
      for (const [h, s] of hi ? [[6, 1], [18, 1], [30, 1], [42.5, 0.45]] : [[6, 1], [18, 1], [28.5, 0.8]]) arc.push([Math.sin(a) * 94.3, h, Math.cos(a) * 94.3 * 0.83, a, 1, s, 1]);
    }
    arc.at = [x, y, z];
    inst(new THREE.BoxGeometry(4.6, 7.6, 1.4), dark, arc);
    solids.push({ x, y, z, w: 188, d: 156, h: 49, rot: 0, shape: 1 });
  }
  // ברצלונה: סגרדה פמיליה, אשכול מגדלים מחודדים
  if (T.regions?.has('barcelona')) {
    const { x, z } = M.sagrada;
    const y = T.height(x, z) - 1;
    const sand = new THREE.MeshStandardMaterial({ color: 0xb79d78, roughness: 0.9 });
    add(new THREE.BoxGeometry(86, 42, 44), sand, x, y + 21, z);
    add(new THREE.BoxGeometry(44, 42, 62), sand, x + 6, y + 21, z);
    const spire = [[0.02, 1], [0.16, 0.93], [0.42, 0.72], [0.72, 0.42], [0.9, 0.16], [1, 0]].map(([r, h]) => new THREE.Vector2(r, h));
    const sp = [[6, 0, 0, 0, 15, 172, 15], [24, 0, 2, 0, 11, 138, 11]];
    for (const [a, b] of [[-6, -13], [18, -13], [-6, 13], [18, 13]]) sp.push([a, 0, b, 0, 9.5, 135, 9.5]);
    for (const e of [-1, 1]) for (const [q, h] of [[-15, 98], [-5, 112], [5, 112], [15, 98]]) sp.push([6 + q, 0, e * 34, 0, 5.2, h, 5.2]);
    for (const [q, h] of [[-15, 100], [-5, 118], [5, 118], [15, 100]]) sp.push([-46, 0, q, 0, 5.2, h, 5.2]);
    sp.at = [x, y, z];
    inst(new THREE.LatheGeometry(spire.reverse(), 14), sand, sp);
    add(new THREE.SphereGeometry(2.6, 12, 8), gold, x + 6, y + 173, z);
    solids.push({ x: x + 6, y, z, w: 86, d: 62, h: 95, rot: 0, shape: 0 }, { x: x + 6, y, z, w: 16, d: 16, h: 172, rot: 0, shape: 1 });
  }
  // רחוק מהמקום לא מציירים: כל אובייקט נבדק לפי מרחק
  const items = group.children.map((c) => [c, c.position.x, c.position.z]);
  group.traverse((c) => {
    if (c !== group) c.updateMatrix();
  });
  return {
    group,
    update(p) {
      for (const [c, x, z] of items) c.visible = (Math.abs(x - p.x) < 16000 && Math.abs(z - p.z) < 16000);
    },
    hit(x, y, z, pad) {
      for (const s of solids) if (Math.abs(s.x - x) < 200 && Math.abs(s.z - z) < 200 && inside(s, x, y, z, pad)) return 'building';
      return null;
    },
  };
}
