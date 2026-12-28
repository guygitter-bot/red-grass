// הציור של המשימות החדשות: טנקים, תותחים, ספינות, נושאת המסוקים, שדות לריסוס, שריפות ומים. הלוגיקה ב-lib/
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { boxes } from './airfield.js';
import { DECK, ISLAND, SPOTS } from '../lib/deck.js';
import { FIELD, laneEnd } from '../lib/spray.js';

const OLIVE = 0x4a4d35;
const OLIVE2 = 0x3c3f2b;
const DARK = 0x191b1b;
const GREY = 0x7d868c;
const GREY2 = 0x69727a;
const GLASS = 0x10181e;

const tint = (g, c) => {
  g.deleteAttribute('uv');
  const q = g.index ? g.toNonIndexed() : g;
  const k = new THREE.Color(c);
  q.setAttribute('color', new THREE.Float32BufferAttribute(Array.from({ length: q.attributes.position.count }, () => [k.r, k.g, k.b]).flat(), 3));
  return q;
};
const join = (...l) => mergeGeometries(l.map((g) => (g.index ? g.toNonIndexed() : g)));
const cyl = (r1, r2, h, c, x, y, z, lie = '', seg = 14) => {
  const g = new THREE.CylinderGeometry(r1, r2, h, seg);
  if (lie === 'z') g.rotateX(-Math.PI / 2);
  if (lie === 'x') g.rotateZ(Math.PI / 2);
  return tint(g.translate(x, y, z), c);
};
/** גוף של ספינה מחתכים [z, חצי רוחב במים, חצי רוחב בסיפון, גובה הסיפון]. חרטום = ‎-z */
function hull(st, c, red = 0x5d2420) {
  const pos = [];
  const col = [];
  const [A, B] = [new THREE.Color(c), new THREE.Color(red)];
  const quad = (a, b, d, e, k) => {
    for (const p of [a, b, d, d, b, e]) {
      pos.push(...p);
      col.push(k.r, k.g, k.b);
    }
  };
  for (let i = 0; i < st.length - 1; i += 1) {
    const [z0, w0, d0, h0] = st[i];
    const [z1, w1, d1, h1] = st[i + 1];
    for (const s of [-1, 1]) {
      const p = (z, w, y) => [s * w, y, z];
      const f = (a, b, d, e, k) => (s > 0 ? quad(b, a, e, d, k) : quad(a, b, d, e, k));
      f(p(z0, w0 * 0.8, -5), p(z0, w0, 0.9), p(z1, w1 * 0.8, -5), p(z1, w1, 0.9), B);
      f(p(z0, w0, 0.9), p(z0, d0, h0), p(z1, w1, 0.9), p(z1, d1, h1), A);
    }
    quad([d0, h0, z0], [-d0, h0, z0], [d1, h1, z1], [-d1, h1, z1], A);
  }
  const [z, w, d, h] = st[st.length - 1];
  quad([-w, -3, z], [w, -3, z], [-d, h, z], [d, h, z], A);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.computeVertexNormals();
  return g;
}

export const GEO_MORE = {
  armor: () => {
    const l = [boxes([[0, 1.35, 0.2, 2.5, 0.7, 6.6, OLIVE], [0, 1.75, 0.5, 3.4, 0.35, 6, OLIVE2], [0, 1.95, 2.6, 2.9, 0.22, 1.7, DARK]])];
    // משטח משופע מלפנים
    l.push(tint(new THREE.BoxGeometry(3, 0.14, 1.9).rotateX(0.42).translate(0, 1.52, -3.1), OLIVE));
    for (const s of [-1, 1]) {
      l.push(boxes([[s * 1.45, 1.42, 0.1, 0.12, 0.55, 6.8, OLIVE2], [s * 1.42, 0.12, 0, 0.58, 0.14, 5.4, DARK], [s * 1.42, 1.22, 0, 0.58, 0.12, 6.6, DARK]]));
      for (let i = 0; i < 6; i += 1) l.push(cyl(0.4, 0.4, 0.5, 0x2a2c22, s * 1.42, 0.52, -2.4 + i * 0.96, 'x', 12));
      l.push(cyl(0.34, 0.34, 0.56, DARK, s * 1.42, 0.82, -3.25, 'x', 12), cyl(0.34, 0.34, 0.56, DARK, s * 1.42, 0.82, 3.3, 'x', 12));
    }
    return join(...l);
  },
  armorTop: () => join(
    tint(new THREE.CylinderGeometry(1.15, 1.6, 0.8, 8).scale(1, 1, 1.35).translate(0, 0.42, 0.2), OLIVE),
    cyl(0.09, 0.1, 4.9, OLIVE2, 0, 0.45, -4.1, 'z'), cyl(0.15, 0.15, 0.8, OLIVE2, 0, 0.45, -3.9, 'z'), cyl(0.24, 0.2, 0.7, DARK, 0, 0.45, -1.8, 'z'),
    cyl(0.36, 0.36, 0.2, OLIVE2, -0.5, 0.9, 0.5), cyl(0.03, 0.03, 1.2, DARK, -0.5, 1.15, -0.1, 'z', 6), cyl(0.015, 0.02, 2.4, DARK, 0.8, 2, 1.3, '', 5),
    boxes([[0, 0.5, 2.2, 2.1, 0.55, 0.8, OLIVE2]]),
  ),
  flak: () => join(boxes([[0, 0.6, 0, 2.2, 0.35, 4.6, OLIVE2], [0, 0.35, -2.4, 5, 0.16, 0.3, DARK], [0, 0.35, 2.4, 5, 0.16, 0.3, DARK]]), ...[-1, 1].flatMap((s) => [-1.5, 1.5].map((z) => cyl(0.45, 0.45, 0.3, DARK, s * 1.2, 0.45, z, 'x'))), ...Array.from({ length: 14 }, (_, i) => tint(new THREE.SphereGeometry(0.55, 7, 5).scale(1.3, 0.7, 1).translate(Math.cos(i * 0.449) * 4.6, 0.3, Math.sin(i * 0.449) * 4.6), 0x8a7a58))),
  flakTop: () => join(boxes([[0, 0.7, 0.4, 1.7, 1.1, 1.5, OLIVE], [0, 0.8, -0.5, 2.1, 1.3, 0.1, OLIVE2]]), ...[-0.42, 0.42].flatMap((x) => [tint(new THREE.CylinderGeometry(0.06, 0.08, 3.8, 10).rotateX(-Math.PI / 2 + 0.5).translate(x, 1.9, -2.2), DARK), tint(new THREE.CylinderGeometry(0.13, 0.13, 0.4, 10).rotateX(-Math.PI / 2 + 0.5).translate(x, 2.8, -3.8), DARK)])),
  boat: () => join(
    hull([[-19, 0.05, 0.3, 4.6], [-14, 1.5, 2.8, 4], [-7, 2.9, 3.8, 3.4], [4, 3.4, 4, 3], [17, 3.3, 3.8, 2.8]], GREY),
    boxes([[0, 4.7, -3, 5.2, 3, 7.5, GREY], [0, 6.9, -2.6, 4, 1.7, 4.6, GREY2], [0, 6.8, -4.95, 3.7, 0.7, 0.12, GLASS], [0, 7, -2.6, 4.08, 0.6, 3.8, GLASS], [0, 4, 4, 3.6, 1.6, 5, GREY2], [0, 9.6, -1.4, 0.3, 4.4, 0.3, GREY2], [0, 11, -1.4, 2.8, 0.25, 0.3, GREY2], [0, 4.3, -11.5, 1.7, 1.1, 1.9, GREY2]]),
    cyl(0.1, 0.1, 3.2, DARK, 0, 4.6, -13.6, 'z'), tint(new THREE.SphereGeometry(0.9, 14, 10).translate(0, 8.5, -1), 0xc9ced1),
    ...[-1, 1].flatMap((s) => [0, 1].map((i) => tint(new THREE.BoxGeometry(1.1, 1.1, 5).rotateX(0.24).rotateY(s * 0.35).translate(s * 1.9, 4.5, 9 + i * 1.6), OLIVE2))),
  ),
  ship: () => join(
    hull([[-52, 0.05, 0.7, 10.5], [-42, 2.6, 5.4, 9], [-28, 5.4, 7.2, 7.6], [0, 6.6, 7.6, 6.6], [32, 6.4, 7.4, 6.2], [48, 5.6, 6.9, 6]], GREY),
    boxes([[0, 9.6, -14, 12, 6.4, 20, GREY], [0, 14.2, -16, 9.6, 3, 12, GREY], [0, 14.4, -22.08, 9, 1.1, 0.16, GLASS], [0, 14.4, -18, 9.7, 1, 8, GLASS], [0, 16.4, -13, 7, 1.6, 8, GREY2], [0, 9, 6, 11, 5.2, 13, GREY], [0, 13, 7, 6, 4, 6.5, GREY2], [0, 15.2, 7, 5, 0.6, 5.5, DARK], [0, 9.4, 24, 12, 6.4, 13, GREY], [0, 9, 30.6, 8, 5, 0.15, GREY2], [0, 6.35, 39.5, 12.4, 0.3, 16, 0x3f4549],
      [0, 21.5, -10, 1, 10, 1, GREY2], [0, 22, -10, 6.5, 0.4, 0.5, GREY2], [0, 24.5, -10, 4, 0.35, 0.4, GREY2], [0, 9.4, -32, 4.2, 2.6, 5, GREY2], [0, 8.4, -26, 6, 1, 5, DARK], [0, 13.6, 21, 3.4, 2.2, 3.4, GREY2]]),
    cyl(0.17, 0.2, 7, DARK, 0, 10, -37.5, 'z'), tint(new THREE.SphereGeometry(1.7, 16, 12).translate(0, 18.4, -14), 0xc9ced1), tint(new THREE.SphereGeometry(1.2, 14, 10).translate(0, 15.8, 21), 0xc9ced1),
    tint(new THREE.BoxGeometry(5.4, 2.6, 0.5).rotateX(-0.2).translate(0, 27.4, -10), GREY2),
    ...[-1, 1].map((s) => tint(new THREE.BoxGeometry(1.4, 1.4, 6).rotateX(0.25).rotateY(s * 1.1).translate(s * 2.2, 8.6, -1.6), OLIVE2)),
  ),
};
export const TOP = { armor: ['armorTop', 1.9], flak: ['flakTop', 0.9] };
export const SHIPS = ['boat', 'ship'];

/** שובל לבן מאחורי ספינה: משטח דק שמתרחב ונעלם */
export function wake(len, w) {
  const n = 14;
  const pos = [];
  const col = [];
  const idx = [];
  for (let i = 0; i <= n; i += 1) {
    const t = i / n;
    const z = -len * 0.42 + t * len * 4.2;
    const half = w * (0.35 + 2.3 * Math.sqrt(t));
    for (const [x, a] of [[-half, 0], [-half * 0.72, 0.7], [0, 0.32], [half * 0.72, 0.7], [half, 0]]) {
      pos.push(x, 0.5, z);
      col.push(1, 1, 1, a * (1 - t) ** 1.5 * Math.min(1, t * 8 + 0.3));
    }
    if (i) for (let k = 0; k < 4; k += 1) {
      const a = (i - 1) * 5 + k;
      idx.push(a, a + 5, a + 1, a + 1, a + 5, a + 6);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

/** ציור הסיפון: אספלט כהה, קווים ועיגולי נחיתה ממוספרים */
function deckTexture() {
  const c = document.createElement('canvas');
  c.width = 2048;
  c.height = 336;
  const x = c.getContext('2d');
  const k = 2048 / DECK.len;
  x.fillStyle = '#34393d';
  x.fillRect(0, 0, 2048, 336);
  for (let i = 0; i < 2600; i += 1) {
    const v = Math.random();
    x.fillStyle = v < 0.5 ? 'rgba(20,22,24,.10)' : 'rgba(120,126,130,.07)';
    x.fillRect(Math.random() * 2048, Math.random() * 336, 6 + Math.random() * 90, 1 + Math.random() * 4);
  }
  x.strokeStyle = '#e9edef';
  x.lineWidth = 5;
  x.strokeRect(9, 9, 2030, 318);
  // למעלה בתמונה = שמאל האונייה. קו האמצע של הנחיתה 3 מ' שמאלה מהמרכז
  const at = (u, v) => [(u + DECK.len / 2) * k, (v + DECK.w / 2) * k];
  const [, y] = at(0, -3);
  x.setLineDash([46, 30]);
  x.beginPath();
  x.moveTo(24, y);
  x.lineTo(2024, y);
  x.stroke();
  x.setLineDash([]);
  SPOTS.forEach((u, i) => {
    const [a] = at(u, 0);
    x.fillStyle = '#34393d';
    x.beginPath();
    x.arc(a, y, 9.5 * k, 0, 7);
    x.fill();
    x.lineWidth = 9;
    x.stroke();
    x.lineWidth = 4;
    x.beginPath();
    x.arc(a, y, 3.2 * k, 0, 7);
    x.stroke();
    x.save();
    x.translate(a, y);
    x.rotate(Math.PI / 2);
    x.fillStyle = '#e9edef';
    x.font = '700 58px sans-serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(String(i + 1), 0, 3);
    x.restore();
  });
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.anisotropy = 8;
  return t;
}

/** נושאת המסוקים. חרטום = ‎-z, ימין = ‎+x */
export function carrier(paint) {
  const o = new THREE.Group();
  const { len, w, y } = DECK;
  const H = len / 2;
  const [iu, iv, il, iw] = ISLAND;
  const body = join(
    hull([[-H + 2, 1.5, 15.6, y - 1.2], [-H + 24, 8.5, 15.8, y - 1.2], [-H + 56, 12.6, 15.8, y - 1.2], [40, 13.4, 15.8, y - 1.2], [H - 4, 12, 15.6, y - 1.2]], 0x747d84),
    boxes([[0, y - 0.62, 0, w, 1.16, len, 0x5e666c],
      // צידי האונייה: פתחים, גשרונים וסירות
      ...[-1, 1].flatMap((s) => [-52, -20, 18, 54].map((z) => [s * 15.75, y - 6, z, 0.4, 5, 11, 0x2c3236])), ...[-1, 1].flatMap((s) => [-36, 0, 36].map((z) => [s * 16.6, y - 2.4, z, 1.8, 0.4, 14, 0x6a7278])), [0, y - 8, H - 3.8, 22, 6, 0.5, 0x2c3236],
      // מגדל הפיקוד
      [iv, y + 3.4, -iu, iw * 2, 6.8, il * 2, 0x7d868c], [iv, y + 8.6, -iu - 4, iw * 1.8, 3.8, il * 1.35, 0x7d868c], [iv, y + 9.2, -iu - 4, iw * 1.83, 1.1, il * 1.3, GLASS], [iv, y + 12, -iu - 9, iw * 1.5, 3, 11, 0x7d868c], [iv, y + 12.5, -iu - 9, iw * 1.53, 1, 10.4, GLASS],
      [iv, y + 11.6, -iu + 11, iw * 1.2, 6, 8, 0x6a7278], [iv, y + 14.9, -iu + 11, iw * 1.1, 0.6, 7, DARK], [iv, y + 18, -iu - 3, 1, 12, 1, 0x6a7278], [iv, y + 20, -iu - 3, 7, 0.4, 0.6, 0x6a7278], [iv, y + 22.5, -iu - 3, 4.6, 0.35, 0.5, 0x6a7278],
      ...[-20, -8, 6, 18].map((z) => [iv - iw - 0.04, y + 1.5, -iu + z, 0.1, 2.4, 1.3, 0x3a4146]),
      // רכבי סיפון קטנים ליד המגדל
      [12, y + 0.7, 34, 2, 1.1, 3.6, 0xc9ced1], [12.4, y + 0.7, 40, 2, 1.1, 3.6, 0x9aa3a8]]),
    tint(new THREE.SphereGeometry(2.1, 18, 14).translate(iv, y + 15.6, -iu - 10), 0xd2d7da), tint(new THREE.SphereGeometry(1.5, 16, 12).translate(iv, y + 12.4, -iu + 20), 0xd2d7da),
    tint(new THREE.BoxGeometry(6.4, 2.4, 0.5).rotateX(-0.15).translate(iv, y + 25, -iu - 3), 0x5e666c),
  );
  const map = deckTexture();
  const top = new THREE.Mesh(new THREE.PlaneGeometry(len, w).rotateX(-Math.PI / 2).rotateY(Math.PI / 2).translate(0, y + 0.02, 0), new THREE.MeshStandardMaterial({ map, roughness: 0.93 }));
  const foam = new THREE.Mesh(wake(len, 15), new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 1 }));
  foam.scale.z = 0.35;
  o.add(new THREE.Mesh(body, paint), top, foam);
  o.userData.free = () => {
    [body, top.geometry, foam.geometry, map, top.material, foam.material].forEach((q) => {
      q.dispose();
    });
  };
  return o;
}

/** שדה לריסוס: משטח שיושב על הקרקע, וכל ריבוע בו מתכהה כשמרססים אותו */
export function field(f, height, tex) {
  const along = FIELD.cells;
  const rows = FIELD.lanes * 2; // שני משולשי רוחב לכל פס, כדי להיצמד לקרקע
  const pos = [];
  const uv = [];
  const col = [];
  const idx = [];
  const du = FIELD.len / along;
  const W = FIELD.lanes * FIELD.w;
  for (let r = 0; r < rows; r += 1) for (let i = 0; i < along; i += 1) {
    const b = pos.length / 3;
    for (const [a, c] of [[0, 0], [1, 0], [0, 1], [1, 1]]) {
      const u = -FIELD.len / 2 + (i + a) * du;
      const v = -W / 2 + ((r + c) * W) / rows;
      const x = f.dx * u - f.dz * v;
      const z = f.dz * u + f.dx * v;
      pos.push(x, height(f.x + x, f.z + z) - f.y + 0.45, z);
      uv.push(u / 6, v / 6);
      col.push(1, 1, 1);
    }
    idx.push(b, b + 2, b + 1, b + 1, b + 2, b + 3);
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  const m = new THREE.Mesh(g, tex);
  m.userData.own = true;
  m.userData.v = -1;
  return m;
}
const DRY = new THREE.Color(0xa7a653);
const WET = new THREE.Color(0x1f7a35);
export function paintField(o, f, dt) {
  const c = o.geometry.attributes.color;
  o.userData.k ||= new Float32Array(f.wet.length);
  const { k } = o.userData;
  let moving = o.userData.v < 0;
  o.userData.v = 1;
  for (let i = 0; i < k.length; i += 1) {
    if (k[i] >= f.wet[i]) continue;
    k[i] = Math.min(1, k[i] + dt * 0.8); // הצבע מתחלף בהדרגה, כשהתרסיס שוקע
    moving = true;
  }
  if (!moving) return;
  const q = new THREE.Color();
  for (let r = 0; r < FIELD.lanes * 2; r += 1) for (let i = 0; i < FIELD.cells; i += 1) {
    const l = Math.floor(r / 2);
    q.copy(DRY).lerp(WET, k[l * FIELD.cells + i]).multiplyScalar(0.94 + 0.1 * ((i * 7 + l * 3) % 5) / 5);
    for (let e = 0; e < 4; e += 1) c.setXYZ((r * FIELD.cells + i) * 4 + e, q.r, q.g, q.b);
  }
  c.needsUpdate = true;
}
/** שורות של שתילים */
export function cropMaterial() {
  const c = document.createElement('canvas');
  c.width = c.height = 128;
  const x = c.getContext('2d');
  x.fillStyle = '#8d8064';
  x.fillRect(0, 0, 128, 128);
  for (let i = 0; i < 900; i += 1) {
    const r = Math.floor(Math.random() * 4);
    const v = 150 + Math.random() * 105;
    x.fillStyle = `rgb(${v},${v},${v * 0.92})`;
    x.beginPath();
    x.arc(Math.random() * 128, r * 32 + 16 + (Math.random() - 0.5) * 17, 1.5 + Math.random() * 3.4, 0, 7);
    x.fill();
  }
  const t = new THREE.CanvasTexture(c);
  t.colorSpace = THREE.SRGBColorSpace;
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.anisotropy = 8;
  return new THREE.MeshStandardMaterial({ map: t, vertexColors: true, roughness: 0.95, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -60 });
}
/** דגלונים לבנים בפינות השדה */
export function flags(f, height) {
  const l = [];
  for (const u of [-1, 1]) for (const lane of [-0.5, FIELD.lanes / 2 - 0.5, FIELD.lanes - 0.5]) {
    const p = laneEnd(f, lane, (u * FIELD.len) / 2);
    const y = height(p.x, p.z) - f.y;
    l.push([p.x - f.x, y + 2, p.z - f.z, 0.16, 4, 0.16, 0xffffff], [p.x - f.x + 0.9, y + 3.5, p.z - f.z, 1.8, 1, 0.08, 0xf4f6f7]);
  }
  return boxes(l);
}
/** כתם שרוף מתחת לשריפה, צמוד לקרקע */
export function scorch(f, height) {
  const pos = [0, height(f.x, f.z) - f.y + 0.5, 0];
  const col = [0.03, 0.026, 0.022, 1];
  const idx = [];
  const n = 26;
  [16, 34, 52].forEach((r, j) => {
    for (let i = 0; i < n; i += 1) {
      const a = (i / n) * Math.PI * 2;
      const R = r * (1 + 0.16 * Math.sin(a * 3 + f.x) + 0.1 * Math.sin(a * 5 + f.z));
      const x = Math.cos(a) * R;
      const z = Math.sin(a) * R;
      pos.push(x, height(f.x + x, f.z + z) - f.y + 0.5, z);
      col.push(0.04, 0.034, 0.028, [1, 0.85, 0][j]);
      const k = 1 + j * n + i;
      const k1 = 1 + j * n + ((i + 1) % n);
      if (!j) idx.push(0, k1, k);
      else idx.push(k - n, k1 - n, k, k1 - n, k1, k);
    }
  });
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 4));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const R = () => Math.random() - 0.5;
/** להבות ועשן. rate = כמה חלקיקים המכשיר מרשה */
export function burn(puffs, f, eye, rate) {
  const far = Math.hypot(f.x - eye.x, f.z - eye.z);
  if (far > 16000) return;
  const h = f.heat;
  if (h > 0) {
    const w = 26 * (0.35 + 0.65 * h);
    if (Math.random() < rate * 1.1) puffs.add({ x: f.x + R() * w * 2, y: f.y + 2, z: f.z + R() * w * 2, vx: 1.5, vy: 9 + Math.random() * 9 * h, vz: 0.5, r: 3.5 + 5 * h * Math.random(), grow: 2.5, life: 0.9 + Math.random() * 0.5, glow: true, c: [4.6, 1.7, 0.4], a: 0.75, rise: 9, drag: 0.4 });
    if (Math.random() < rate * (0.14 + 0.2 * h)) puffs.add({ x: f.x + R() * w, y: f.y + 8, z: f.z + R() * w, vx: 4, vy: 17, vz: 1.5, r: 8 + 6 * h, grow: 8, life: 12, hot: 0.5, c: [0.13, 0.12, 0.115], a: 0.62, rise: 10, drag: 0.25 });
  } else if (Math.random() < rate * 0.1) puffs.add({ x: f.x + R() * 40, y: f.y + 2, z: f.z + R() * 40, vx: 3, vy: 4, vz: 1, r: 4, grow: 5, life: 6, c: [0.82, 0.83, 0.84], a: 0.35, rise: 4 });
}
/** התרסיס שיוצא ממוטות הריסוס */
export function mist(puffs, s, side) {
  for (const k of [-0.36, -0.12, 0.12, 0.36]) {
    const w = s.plane.span * (k + R() * 0.2);
    puffs.add({ x: s.x + side.x * w, y: s.y + side.y * w - 0.9, z: s.z + side.z * w, vx: s.vx * 0.25, vy: -4, vz: s.vz * 0.25, r: 0.9, grow: 3.4, life: 1.5, c: [0.93, 0.96, 0.98], a: 0.34, rise: -3.5, drag: 1.6 });
  }
}
export function pour(puffs, m) {
  for (const b of m.blobs) puffs.add({ x: b.x + R() * 3, y: b.y + R() * 3, z: b.z + R() * 3, vx: b.vx * 0.7, vy: b.vy * 0.8, vz: b.vz * 0.7, r: 1.6 + b.age * 1.5, grow: 3, life: 0.7, c: [1.08, 1.13, 1.18], a: 0.5, rise: -9 });
}
/** רוח הרוטור: אבק מהקרקע או רסס מהמים, כשמרחפים נמוך */
export function wash(puffs, s, on) {
  if (s.agl > 16 || s.crashed || on.paved || on.deck) return;
  const wet = on.water;
  const a = Math.random() * 6.283;
  const r = s.plane.span * 0.5;
  puffs.add({ x: s.x + Math.cos(a) * r, y: s.y - s.agl - s.plane.gear + 0.5, z: s.z + Math.sin(a) * r, vx: Math.cos(a) * 14, vy: 1.5, vz: Math.sin(a) * 14, r: 1.6, grow: 4, life: 1.3, c: wet ? [0.88, 0.92, 0.95] : [0.6, 0.53, 0.42], a: 0.42 * (1 - s.agl / 18), drag: 1.5 });
}
/** רסס מאחורי מטוס הכיבוי כשהוא מחליק על המים */
export function skim(puffs, s, y) {
  for (const k of [-1, 1, -0.4, 0.4]) puffs.add({ x: s.x + R() * 3, y: y + 0.6, z: s.z + R() * 3, vx: s.vx * 0.45 + R() * 10 - s.vz * 0.12 * k, vy: 4 + Math.random() * 6, vz: s.vz * 0.45 + R() * 10 + s.vx * 0.12 * k, r: 1, grow: 4.5, life: 1, c: [1.17, 1.18, 1.19], a: 0.34, rise: -9, drag: 1.4 });
}
