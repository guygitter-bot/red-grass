// תא הטייס של מסך הפתיחה: סצנה משלנו שמצולמת פעם אחת לתמונה (לא נכנסת לאפליקציה).
// פתיחה: /art/cockpit.html?tall=0|1&w=&h=&view=<תמונת הנוף>. window.__rects = מיקום המסכים באחוזים.
import * as THREE from 'three';
import { RoundedBoxGeometry } from 'three/addons/geometries/RoundedBoxGeometry.js';
import { RoomEnvironment } from 'three/addons/environments/RoomEnvironment.js';
import { EffectComposer } from 'three/addons/postprocessing/EffectComposer.js';
import { RenderPass } from 'three/addons/postprocessing/RenderPass.js';
import { GTAOPass } from 'three/addons/postprocessing/GTAOPass.js';
import { UnrealBloomPass } from 'three/addons/postprocessing/UnrealBloomPass.js';
import { OutputPass } from 'three/addons/postprocessing/OutputPass.js';

const Q = new URLSearchParams(location.search);
const TALL = Q.get('tall') === '1';
const W = Number(Q.get('w')) || 1280;
const H = Number(Q.get('h')) || 720;
let seed = 7;
const rnd = () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };

const r = new THREE.WebGLRenderer({ canvas: document.getElementById('c'), antialias: true, preserveDrawingBuffer: true });
r.setSize(W, H);
r.shadowMap.enabled = true;
r.shadowMap.type = THREE.PCFSoftShadowMap;
r.toneMapping = THREE.ACESFilmicToneMapping;
r.toneMappingExposure = 1.15;
const scene = new THREE.Scene();
scene.background = new THREE.Color(0x12304d);
const pm = new THREE.PMREMGenerator(r);
scene.environment = pm.fromScene(new RoomEnvironment(), 0.03).texture;
scene.environmentIntensity = 0.16;

// חספוס עדין לפלסטיק ולעור
const grain = (size, amp, rep) => {
  const c = document.createElement('canvas');
  c.width = c.height = size;
  const x = c.getContext('2d');
  const d = x.createImageData(size, size);
  for (let i = 0; i < d.data.length; i += 4) { const v = 128 + (rnd() - 0.5) * amp; d.data[i] = d.data[i + 1] = d.data[i + 2] = v; d.data[i + 3] = 255; }
  x.putImageData(d, 0, 0);
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(rep, rep);
  return t;
};
const bump = grain(256, 220, 5);
const M = (color, rough, metal = 0, o = {}) => new THREE.MeshStandardMaterial({ color, roughness: rough, metalness: metal, ...o });
const shellM = M(0x54555a, 0.8, 0.05, { bumpMap: bump, bumpScale: 0.6 });
const hoodM = M(0x202328, 0.95, 0, { bumpMap: bump, bumpScale: 1.2 });
const panelM = M(0x3a3d42, 0.55, 0.25, { bumpMap: bump, bumpScale: 0.35 });
const panel2 = M(0x484c52, 0.5, 0.3, { bumpMap: bump, bumpScale: 0.3 });
const darkM = M(0x15181c, 0.45, 0.2);
const rubber = M(0x1b1e22, 0.6, 0.05);
const steel = M(0x9aa7b3, 0.32, 0.9);
const leather = M(0x8a6444, 0.7, 0, { bumpMap: bump, bumpScale: 0.8 });
const glow = (c, k) => new THREE.MeshBasicMaterial({ color: new THREE.Color(c).multiplyScalar(k) });
const G = { white: glow(0xdfefff, 1.4), green: glow(0x5fe08a, 1.5), blue: glow(0x4aa8ff, 2), red: glow(0xff3b30, 1.5), amber: glow(0x8ed0ff, 1.1), dim: M(0x26323d, 0.6) };

const add = (g, m, p, rot, parent = scene) => {
  const o = new THREE.Mesh(g, m);
  o.position.set(...p);
  if (rot) o.rotation.set(...rot);
  o.castShadow = o.receiveShadow = true;
  parent.add(o);
  return o;
};
const box = (w, h, d, m, p, rot, parent, rad = 0.006) => add(new RoundedBoxGeometry(w, h, d, 3, Math.min(rad, w / 2.1, h / 2.1, d / 2.1)), m, p, rot, parent);
const cyl = (a, b, h, m, p, rot, parent, n = 24) => add(new THREE.CylinderGeometry(a, b, h, n), m, p, rot, parent);
const poly = (pts, rad) => {
  // מצולע עם פינות מעוגלות
  const s = new THREE.Path();
  const n = pts.length;
  const at = (a, b, d) => { const l = Math.hypot(b[0] - a[0], b[1] - a[1]); const k = Math.min(d / l, 0.48); return [a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k]; };
  pts.forEach((p, i) => {
    const a = at(p, pts[(i + n - 1) % n], rad);
    const b = at(p, pts[(i + 1) % n], rad);
    if (i) s.lineTo(...a); else s.moveTo(...a);
    s.quadraticCurveTo(p[0], p[1], b[0], b[1]);
  });
  s.closePath();
  return s;
};

// ---------- הנוף ----------
const tex = await new THREE.TextureLoader().loadAsync(Q.get('view') || '/art/view.jpg');
tex.colorSpace = THREE.SRGBColorSpace;
{
  const h = 9.4;
  const sky = new THREE.Mesh(new THREE.PlaneGeometry(h * (tex.image.width / tex.image.height), h), new THREE.MeshBasicMaterial({ map: tex, toneMapped: false }));
  sky.position.set(0, TALL ? 1.95 : 1.85, -6.4);
  scene.add(sky);
}

// ---------- מסגרת החלונות ----------
const Z = -0.95;
{
  const s = new THREE.Shape([[-3, -1], [3, -1], [3, 3.4], [-3, 3.4]].map((p) => new THREE.Vector2(...p)));
  for (const k of [-1, 1]) {
    s.holes.push(poly([[k * 0.07, 1.02], [k * 0.07, 1.98], [k * 0.72, 1.93], [k * 1.06, 1.72], [k * 0.95, 1.02]], 0.09));
    s.holes.push(poly([[k * 1.12, 1.0], [k * 1.24, 1.68], [k * 1.8, 1.55], [k * 2.2, 1.2], [k * 2.1, 0.78], [k * 1.5, 0.72]], 0.13));
  }
  const g = new THREE.ExtrudeGeometry(s, { depth: 0.1, bevelEnabled: true, bevelSize: 0.028, bevelThickness: 0.03, bevelSegments: 5, curveSegments: 14 });
  add(g, shellM, [0, 0, Z]);
  // גומי סביב השמשות
  for (const h of s.holes) {
    const pts = h.getSpacedPoints(120).map((p) => new THREE.Vector3(p.x, p.y, Z + 0.14));
    add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(pts, true), 260, 0.014, 8, true), rubber, [0, 0, 0]);
  }
  // ברגים
  const b = new THREE.InstancedMesh(new THREE.CylinderGeometry(0.008, 0.008, 0.006, 10), steel, 120);
  const o = new THREE.Object3D();
  let i = 0;
  for (const h of s.holes) for (const p of h.getSpacedPoints(30)) {
    const c = h.getPoints().reduce((a, q) => a.add(q), new THREE.Vector2()).divideScalar(h.getPoints().length);
    const d = p.clone().sub(c).normalize().multiplyScalar(0.062);
    if (i >= 120 || Math.abs(p.x + d.x) < 0.03) continue;
    o.position.set(p.x + d.x, p.y + d.y, Z + 0.132); o.rotation.x = Math.PI / 2; o.updateMatrix(); b.setMatrixAt(i, o.matrix); i += 1;
  }
  b.count = i;
  scene.add(b);
  // מצפן בין השמשות
  box(0.17, 0.1, 0.09, darkM, [0, 1.24, Z + 0.18], null, scene, 0.02);
  box(0.12, 0.045, 0.01, G.amber, [0, 1.24, Z + 0.226]);
  for (let k = -2; k <= 2; k += 1) box(0.004, k ? 0.018 : 0.03, 0.004, darkM, [k * 0.022, 1.24, Z + 0.233]);
  // קירות צד, אדן ותקרה
  for (const k of [-1, 1]) {
    box(0.1, 3.4, 2.4, shellM, [k * 2.42, 1.2, 0.2], [0, k * 0.22, 0]);
    box(1.4, 0.09, 0.34, panel2, [k * 1.78, 0.62, Z + 0.24], [0, 0, k * 0.06], scene, 0.04);
    box(0.96, 0.05, 0.05, leather, [k * 1.94, 0.655, Z + 0.42], [0, 0, k * 0.06], scene, 0.02);
    box(1.2, 0.8, 0.12, shellM, [k * 1.8, 0.12, Z + 0.3], [0, k * -0.12, 0], scene, 0.05);
    // נורת קריאה
    cyl(0.012, 0.012, 0.22, darkM, [k * 0.93, 1.9, Z + 0.24], [1.1, 0, k * 0.5]);
    add(new THREE.ConeGeometry(0.055, 0.11, 24, 1, true), darkM, [k * 0.98, 1.815, Z + 0.32], [0.1, 0, 0]);
    add(new THREE.SphereGeometry(0.03, 16, 12), glow(0xffc890, 5), [k * 0.98, 1.785, Z + 0.32]);
    const sp = new THREE.SpotLight(0xffa862, 17, 6, 0.95, 0.9, 1.6);
    sp.position.set(k * 0.98, 1.77, Z + 0.36);
    sp.target.position.set(k * 1.05, 0.4, Z + 0.55);
    sp.castShadow = true; sp.shadow.mapSize.set(1024, 1024); sp.shadow.bias = -0.0006; sp.shadow.normalBias = 0.01;
    scene.add(sp, sp.target);
  }
}

// ---------- מתגים, כפתורים ונוריות (Instanced) ----------
const kit = [];
const inst = (geo, mat) => { const e = { geo, mat, m: [] }; kit.push(e); return e; };
const I = {
  base: inst(new RoundedBoxGeometry(1, 1, 1, 2, 0.12), darkM),
  lever: inst(new THREE.CapsuleGeometry(0.0045, 0.02, 4, 8), steel),
  key: inst(new RoundedBoxGeometry(1, 1, 1, 2, 0.12), M(0x5b6a77, 0.55, 0.15)),
  knob: inst(new THREE.CylinderGeometry(0.85, 1, 1, 20), M(0x1c252e, 0.4, 0.2)),
  ring: inst(new THREE.CylinderGeometry(1, 1, 1, 24), steel),
  white: inst(new THREE.BoxGeometry(1, 1, 1), G.white),
  green: inst(new THREE.BoxGeometry(1, 1, 1), G.green),
  blue: inst(new THREE.BoxGeometry(1, 1, 1), G.blue),
  red: inst(new THREE.BoxGeometry(1, 1, 1), G.red),
  amber: inst(new THREE.BoxGeometry(1, 1, 1), G.amber),
};
const T = new THREE.Object3D();
const put = (e, parent, p, s, rot = [0, 0, 0]) => {
  parent.updateMatrixWorld();
  T.position.set(...p); T.rotation.set(...rot); T.scale.set(...s); T.updateMatrix();
  e.m.push(new THREE.Matrix4().multiplyMatrices(parent.matrixWorld, T.matrix));
};
const toggle = (P, x, y, z) => { put(I.base, P, [x, y, z], [0.02, 0.026, 0.008]); put(I.lever, P, [x, y + 0.004, z + 0.014], [1, 1, 1], [1.2 + (rnd() > 0.5 ? 0.6 : -0.3), 0, 0]); put(I.white, P, [x, y + 0.022, z], [0.016, 0.0026, 0.002]); };
const push = (P, x, y, z, lit) => { put(I.base, P, [x, y, z], [0.03, 0.026, 0.01]); put(I.key, P, [x, y, z + 0.005], [0.024, 0.02, 0.008]); if (lit) put(I[lit], P, [x, y, z + 0.0095], [0.015, 0.0042, 0.001]); };
const knob = (P, x, y, z, s = 0.013) => { put(I.ring, P, [x, y, z], [s * 1.35, 0.004, s * 1.35], [Math.PI / 2, 0, 0]); put(I.knob, P, [x, y, z + 0.012], [s, 0.022, s], [Math.PI / 2, 0, 0]); put(I.white, P, [x, y + s * 0.4, z + 0.0235], [0.0022, s * 0.7, 0.001]); for (let a = -3; a <= 3; a += 1) put(I.white, P, [x + Math.sin(a * 0.7) * s * 1.75, y + Math.cos(a * 0.7) * s * 1.75, z], [0.0018, 0.0045, 0.001], [0, 0, -a * 0.7]); };
const lit = () => { const q = rnd(); return q < 0.42 ? null : q < 0.74 ? 'white' : q < 0.88 ? 'green' : q < 0.96 ? 'blue' : 'amber'; };

// ---------- לוח עליון ----------
{
  const P = new THREE.Group();
  P.position.set(0, TALL ? 2.17 : 2.07, Z + 0.7);
  P.rotation.x = 1.0;
  scene.add(P);
  box(1.5, 0.98, 0.07, shellM, [0, 0, -0.045], null, P, 0.03);
  for (const [cx, w] of [[-0.48, 0.42], [0, 0.48], [0.48, 0.42]]) {
    for (let row = 0; row < 4; row += 1) {
      const y = -0.36 + row * 0.235;
      box(w, 0.215, 0.016, row % 2 ? panelM : panel2, [cx, y, 0], null, P, 0.005);
      const n = 8;
      for (let i = 0; i < n; i += 1) for (let j = 0; j < 3; j += 1) {
        const x = cx + (i - (n - 1) / 2) * ((w - 0.05) / (n - 1));
        const yy = y + (j - 1) * 0.066;
        const kind = (row * 5 + j * 3 + Math.floor(i / 4) + Math.round(cx * 4)) % 4;
        if (kind === 0) { if (i % 2) knob(P, x - 0.024, yy, 0.009, 0.012); } else if (kind === 1) toggle(P, x, yy - 0.004, 0.012); else push(P, x, yy, 0.012, lit());
      }
    }
  }
}

// ---------- לוח ראשי ----------
const FACE = Z + 0.42;
const P0 = new THREE.Group();
P0.position.set(0, 0, FACE);
scene.add(P0);
const screens = TALL
  ? [['missions', 0.268, 0.665, 0.46, 0.36], ['free', -0.268, 0.665, 0.46, 0.36], ['go', 0, 0.18, 0.62, 0.34]]
  : [['missions', 0.7, 0.665, 0.58, 0.38], ['go', 0, 0.665, 0.58, 0.38], ['free', -0.7, 0.665, 0.58, 0.38]];
const HW = TALL ? 0.66 : 1.2;
{
  // לוח הפנים
  const s = new THREE.Shape();
  s.moveTo(-HW, 0.38); s.lineTo(-HW, 0.72); s.quadraticCurveTo(-HW, 0.93, -HW + 0.26, 0.955); s.lineTo(HW - 0.26, 0.955); s.quadraticCurveTo(HW, 0.93, HW, 0.72); s.lineTo(HW, 0.38); s.closePath();
  add(new THREE.ExtrudeGeometry(s, { depth: 0.06, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.01, bevelSegments: 4 }), panelM, [0, 0, -0.07], null, P0);
  // הגג מעל המכשירים
  const hp = [];
  for (let i = 0; i <= 60; i += 1) { const t = (i / 60) * 2 - 1; hp.push(new THREE.Vector3(t * (HW + 0.05), 1.0 - 0.2 * Math.abs(t) ** 7, 0)); }
  const top = new THREE.Shape(); hp.forEach((p, i) => (i ? top.lineTo(p.x, p.y + 0.028) : top.moveTo(p.x, p.y + 0.028))); [...hp].reverse().forEach((p) => top.lineTo(p.x, p.y - 0.022)); top.closePath();
  add(new THREE.ExtrudeGeometry(top, { depth: 0.36, bevelEnabled: true, bevelSize: 0.012, bevelThickness: 0.02, bevelSegments: 5 }), hoodM, [0, 0, -0.26], null, P0);
  // פס הטייס האוטומטי
  const mw = TALL ? 0.86 : 1.2;
  box(mw, 0.075, 0.03, panel2, [0, 0.92, 0.012], null, P0, 0.008);
  for (let i = 0; i < (TALL ? 5 : 7); i += 1) {
    const x = (i - (TALL ? 2 : 3)) * 0.165;
    box(0.07, 0.026, 0.006, darkM, [x, 0.936, 0.028], null, P0, 0.003);
    for (let d = 0; d < 3; d += 1) put(I.amber, P0, [x - 0.018 + d * 0.018, 0.936, 0.032], [0.007, 0.013, 0.001]);
    knob(P0, x, 0.903, 0.027, 0.009);
    if (i) push(P0, x - 0.0825, 0.92, 0.03, i % 2 ? 'green' : 'white');
  }
  for (const k of [-1, 1]) { box(0.045, 0.034, 0.02, darkM, [k * (mw / 2 + 0.05), 0.92, 0.01], null, P0); box(0.035, 0.024, 0.006, G.red, [k * (mw / 2 + 0.05), 0.92, 0.022], null, P0); }
}
// המסכים
const screenM = glow(0x0d4f86, 0.55);
for (const [id, x, y, w, h] of screens) {
  const S = new THREE.Group(); S.position.set(x, y, 0); P0.add(S);
  box(w + 0.075, h + 0.062, 0.03, darkM, [0, 0, 0.004], null, S, 0.014);
  box(w + 0.02, h + 0.02, 0.012, rubber, [0, 0, 0.018], null, S, 0.01);
  const m = new THREE.Mesh(new THREE.PlaneGeometry(w, h), screenM); m.position.z = 0.0255; S.add(m); m.name = id;
  for (let i = 0; i < 7; i += 1) for (const k of [-1, 1]) { const yy = (i - 3) * (h / 7.4); put(I.key, S, [k * (w / 2 + 0.023), yy, 0.02], [0.019, 0.024, 0.01]); put(I[i % 3 === 1 ? 'green' : 'white'], S, [k * (w / 2 + 0.023), yy, 0.0255], [0.011, 0.0028, 0.001]); }
  for (const a of [-1, 1]) for (const b of [-1, 1]) put(I.ring, S, [a * (w / 2 + 0.026), b * (h / 2 + 0.02), 0.019], [0.005, 0.003, 0.005], [Math.PI / 2, 0, 0]);
  const l = new THREE.PointLight(0x4fa4ea, 0.16, 1.3, 1.9); l.position.set(x, y - 0.02, FACE + 0.2); scene.add(l);
}
// שורת כפתורים מתחת למסכים
box(HW * 2 - 0.06, 0.07, 0.03, panel2, [0, 0.424, 0.005], null, P0, 0.008);
for (let i = -12; i <= 12; i += 1) { const x = i * ((HW - 0.12) / 12); if (Math.abs(i) % 4 === 2) knob(P0, x, 0.424, 0.021, 0.012); else if (Math.abs(i) % 4 === 0) toggle(P0, x, 0.42, 0.023); else push(P0, x, 0.424, 0.023, lit()); }
if (!TALL) for (const k of [-1, 1]) for (const y of [0.74, 0.57]) { cyl(0.05, 0.05, 0.014, darkM, [k * 1.105, y, 0.0], [Math.PI / 2, 0, 0], P0, 40); add(new THREE.TorusGeometry(0.05, 0.006, 10, 40), steel, [k * 1.105, y, 0.01], null, P0); for (let a = -4; a <= 4; a += 1) put(I.white, P0, [k * 1.105 + Math.sin(a * 0.55) * 0.038, y + Math.cos(a * 0.55) * 0.038, 0.009], [0.002, 0.009, 0.001], [0, 0, -a * 0.55]); put(I.amber, P0, [k * 1.105 + 0.008, y + 0.012, 0.01], [0.003, 0.036, 0.001], [0, 0, -0.6]); }

// ---------- קונסולה מרכזית ----------
{
  const w = TALL ? 0.86 : 0.6;
  if (TALL) { box(w, 0.5, 0.08, panelM, [0, 0.17, -0.036], null, P0, 0.02); }
  const P = new THREE.Group();
  P.position.set(0, TALL ? -0.2 : 0.18, FACE + (TALL ? 0.3 : 0.24));
  P.rotation.x = TALL ? -0.95 : -0.72;
  scene.add(P);
  box(w, 0.78, 0.1, panelM, [0, 0, -0.05], null, P, 0.02);
  for (const k of [-1, 1]) box(0.03, 0.8, 0.13, leather, [k * (w / 2 + 0.006), 0, -0.045], null, P, 0.012);
  // ידיות גז
  box(0.26, 0.3, 0.02, darkM, [0, 0.02, 0.008], null, P, 0.01);
  for (const k of [-1, 1]) {
    box(0.012, 0.25, 0.006, rubber, [k * 0.045, 0.02, 0.019], null, P);
    box(0.02, 0.022, 0.16, steel, [k * 0.045, 0.03, 0.09], [-0.25, 0, 0], P, 0.006);
    box(0.066, 0.05, 0.05, M(0x6b737b, 0.45, 0.1), [k * 0.045, 0.05, 0.175], [-0.25, 0, 0], P, 0.016);
    box(0.02, 0.02, 0.1, steel, [k * 0.108, -0.05, 0.06], null, P); cyl(0.022, 0.022, 0.026, k > 0 ? G.red : rubber, [k * 0.108, -0.05, 0.115], [Math.PI / 2, 0, 0], P);
    for (let i = 0; i < 7; i += 1) put(I.white, P, [k * 0.082, -0.08 + i * 0.033, 0.0192], [0.012, 0.0024, 0.001]);
    // לוחות רדיו
    const pw = w / 2 - 0.17;
    for (let q = 0; q < 3; q += 1) {
      const y = 0.27 - q * 0.235; const x = k * (0.15 + pw / 2);
      box(pw, 0.215, 0.012, panel2, [x, y, 0.004], null, P, 0.005);
      box(pw - 0.03, 0.05, 0.006, darkM, [x, y + 0.066, 0.011], null, P); for (let d = 0; d < 4; d += 1) put(I.green, P, [x - 0.03 + d * 0.02, y + 0.066, 0.0145], [0.008, 0.017, 0.001]);
      for (let i = -1; i <= 1; i += 1) for (let j = 0; j < 2; j += 1) push(P, x + i * 0.04, y + 0.012 - j * 0.036, 0.012, lit());
      knob(P, x - 0.03, y - 0.072, 0.012, 0.013); knob(P, x + 0.035, y - 0.072, 0.012, 0.013);
    }
  }
  box(0.27, 0.13, 0.012, panel2, [0, 0.27, 0.004], null, P, 0.005);
  for (let i = -2; i <= 2; i += 1) { push(P, i * 0.048, 0.3, 0.012, lit()); toggle(P, i * 0.048, 0.25, 0.012); }
}

// ---------- הגאים ומושבים ----------
if (!TALL) for (const k of [-1, 1]) {
  const Y = new THREE.Group(); Y.position.set(k * 0.76, 0.3, FACE + 0.26); Y.rotation.x = -0.28; scene.add(Y);
  cyl(0.03, 0.036, 0.4, rubber, [0, -0.04, -0.2], [Math.PI / 2 - 0.1, 0, 0], Y);
  box(0.12, 0.1, 0.055, darkM, [0, 0, 0], null, Y, 0.024);
  box(0.062, 0.03, 0.01, steel, [0, 0.004, 0.028], null, Y, 0.004);
  for (const q of [-1, 1]) {
    const c = new THREE.CatmullRomCurve3([[0.04, 0, 0], [0.1, -0.012, 0.004], [0.155, 0.012, 0.012], [0.176, 0.075, 0.018], [0.168, 0.14, 0.012]].map(([a, b, d]) => new THREE.Vector3(a * q, b, d)));
    add(new THREE.TubeGeometry(c, 40, 0.0175, 14), rubber, [0, 0, 0], null, Y);
    add(new THREE.SphereGeometry(0.021, 18, 14), rubber, [0.168 * q, 0.145, 0.012], null, Y);
    cyl(0.007, 0.007, 0.012, G.red, [0.166 * q, 0.142, 0.034], [Math.PI / 2, 0, 0], Y);
  }
  // גב המושב
  box(0.62, 0.5, 0.16, leather, [k * 0.98, -0.42, 0.42], [-0.25, 0, 0], scene, 0.07);
}
for (const e of kit) {
  const m = new THREE.InstancedMesh(e.geo, e.mat, e.m.length);
  e.m.forEach((q, i) => m.setMatrixAt(i, q));
  m.castShadow = m.receiveShadow = !e.mat.isMeshBasicMaterial;
  scene.add(m);
}

// ---------- אור ----------
scene.add(new THREE.HemisphereLight(0x8fb4d8, 0x7a5232, 0.42));
const sun = new THREE.DirectionalLight(0xffb27a, 1.1); sun.position.set(-1.5, 2.4, -3); scene.add(sun);
const win = new THREE.PointLight(0x9cc0e4, 1.1, 5, 1.6); win.position.set(0, 1.55, 0.35); scene.add(win);
const low = new THREE.PointLight(0xffa460, 1.5, 2.6, 1.7); low.position.set(0, 0.5, 0.75); scene.add(low);

// ---------- מצלמה: מבט ישר (המסכים נשארים מלבנים) עם הסטה אנכית ----------
const cam = new THREE.PerspectiveCamera(TALL ? 72 : 64, W / H, 0.05, 40);
cam.position.set(0, TALL ? 1.02 : 1.2, TALL ? 1.1 : 1.02);
const shift = TALL ? 0.12 : 0.13;
cam.setViewOffset(W, H, 0, Math.round(H * shift), W, H);
cam.updateProjectionMatrix();
cam.updateMatrixWorld();

const comp = new EffectComposer(r, new THREE.WebGLRenderTarget(W, H, { type: THREE.HalfFloatType, samples: 4 }));
comp.addPass(new RenderPass(scene, cam));
const ao = new GTAOPass(scene, cam, W, H); ao.updateGtaoMaterial({ radius: 0.12, distanceExponent: 1.4, thickness: 0.6 }); ao.blendIntensity = 0.9; comp.addPass(ao);
comp.addPass(new UnrealBloomPass(new THREE.Vector2(W, H), 0.22, 0.5, 0.95));
comp.addPass(new OutputPass());
comp.render();

window.__rects = Object.fromEntries(screens.map(([id, x, y, w, h]) => {
  const p = (a, b) => { const v = new THREE.Vector3(a, b, FACE + 0.0255).project(cam); return [(v.x + 1) * 50, (1 - v.y) * 50]; };
  const [l, t] = p(x - w / 2, y + h / 2); const [q, b] = p(x + w / 2, y - h / 2);
  return [id, [l, t, q - l, b - t].map((n) => Number(n.toFixed(2)))];
}));
