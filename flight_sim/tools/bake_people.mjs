// אופה את האנשים והפרות של סימולטור הרכבת: דגמים מציאותיים של Microsoft Rocketbox (רישיון MIT) -> קבצים קטנים ב-web/public/folk.
// node tools/bake_people.mjs <Rocketbox/Assets> <node_modules/meshoptimizer> web/public/folk [שם...]
// התמונות: python3 -I tools/bake_people_tex.py <Rocketbox/Assets> web/public/folk
import { createRequire } from 'node:module';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const { chromium } = createRequire(import.meta.url)('playwright');
const [assets, mo, out, ...only] = process.argv.slice(2);
const three = path.join(path.dirname(fileURLToPath(import.meta.url)), '../web/node_modules/three');
const F = 'Animations/all_animations_max_motextr_static/';
const W = 'Animations/all_animations_max_motextr_xy/';
export const PEOPLE = JSON.parse(fs.readFileSync(new URL('./people.json', import.meta.url)));

const page$ = `<!doctype html><script type="importmap">{"imports":{"three":"/three/build/three.module.js","three/addons/":"/three/examples/jsm/"}}</script><script type="module">
import * as T from 'three';
import { FBXLoader } from 'three/addons/loaders/FBXLoader.js';
import { MeshoptSimplifier as S } from '/mo/meshopt_simplifier.js';
await S.ready;
const load = (p) => { const m = new T.LoadingManager(); m.setURLModifier((u) => (u.endsWith('.fbx') ? u : 'data:,')); return new FBXLoader(m).loadAsync('/a/' + p); };
const FACE = /Eye|Brow|Jaw|Lip|Mouth|Tongue|Cheek|Nose|Masseter|Caninus/i;
const V = () => new T.Vector3();

/** דגם אחד: קודקודים בלי כפילויות, עד 4 עצמות לקודקוד, שתי רמות פירוט */
async function model(file, tris, painted) {
  const g = await load(file);
  let mesh;
  g.traverse((o) => { if (o.isSkinnedMesh) mesh = o; });
  g.updateMatrixWorld(true);
  const sk = mesh.skeleton;
  const G = mesh.geometry.index ? mesh.geometry.toNonIndexed() : mesh.geometry;
  const head = sk.bones.findIndex((b) => b.name === 'Bip01_Head');
  const map = sk.bones.map((b, i) => (head >= 0 && FACE.test(b.name) ? head : i));
  const n = G.attributes.position.count;
  const mat = new Uint8Array(n);
  // body = 0, head = 1, opacity (שיער וריסים) = 2, לפי השם ולא לפי הסדר
  const part = [].concat(mesh.material).map((x) => (/head/.test(x.name) ? 1 : /opacity/.test(x.name) ? 2 : 0));
  for (const q of G.groups) mat.fill(part[q.materialIndex], q.start, q.start + q.count);
  const bind = mesh.bindMatrix;
  const nb = new T.Matrix3().getNormalMatrix(bind);
  const { position: P, normal: N, uv, skinIndex: I, skinWeight: Wt } = G.attributes;
  const seen = new Map();
  const vs = [];
  const idx = [];
  const p = V();
  const q = V();
  for (let i = 0; i < n; i += 1) {
    if (painted && mat[i] === 2) continue; // השיער הקצר מצויר על הראש, ורצועות השיער השקופות רק מקלקלות
    p.fromBufferAttribute(P, i).applyMatrix4(bind).multiplyScalar(0.01);
    q.fromBufferAttribute(N, i).applyMatrix3(nb).normalize();
    const w = {};
    for (let k = 0; k < 4; k += 1) { const b = map[I.getComponent(i, k)]; const a = Wt.getComponent(i, k); if (a > 0) w[b] = (w[b] || 0) + a; }
    const e = Object.entries(w).map(([b, a]) => [+b, a]).sort((a, b) => b[1] - a[1]).slice(0, 4);
    const v = { p: p.toArray(), n: q.toArray(), u: uv.getX(i), v: 1 - uv.getY(i), m: mat[i], w: e };
    const key = [...v.p.map((x) => Math.round(x * 5000)), ...v.n.map((x) => Math.round(x * 12)), Math.round(v.u * 4096), Math.round(v.v * 4096), v.m].join();
    if (!seen.has(key)) { seen.set(key, vs.length); vs.push(v); }
    idx.push(seen.get(key));
  }
  const all = new Uint32Array(idx);
  const pos = new Float32Array(vs.flatMap((v) => v.p));
  const att = new Float32Array(vs.flatMap((v) => [...v.n, v.u, v.v]));
  const lod = tris.map((t) => (t * 3 >= all.length ? all : S.simplifyWithAttributes(all, pos, 3, att, 5, [0.35, 0.35, 0.35, 0.6, 0.6], null, t * 3, 0.2, [])[0]));
  return { g, mesh, sk, vs, lod };
}

/** מטריצות העצמות בפריים אחד (3 שורות לעצם), במטרים */
function pose(M, used, y = 0) {
  M.g.updateMatrixWorld(true);
  const o = [];
  const m = new T.Matrix4();
  for (const b of used) {
    m.multiplyMatrices(M.sk.bones[b].matrixWorld, M.sk.boneInverses[b]);
    const e = m.elements;
    o.push(e[0], e[4], e[8], e[12] * 0.01, e[1], e[5], e[9], e[13] * 0.01 + y, e[2], e[6], e[10], e[14] * 0.01);
  }
  return o;
}

function low(M, used, f) {
  // הנקודה הנמוכה ביותר בפריים: כפות הרגליים
  let y = 9;
  const at = Object.fromEntries(used.map((b, i) => [b, i * 12]));
  for (const v of M.vs) {
    if (v.p[1] > 0.2) continue;
    let s = 0; let t = 0;
    for (const [b, a] of v.w) { const k = at[b] + 4; s += a * (f[k] * v.p[0] + f[k + 1] * v.p[1] + f[k + 2] * v.p[2] + f[k + 3]); t += a; }
    y = Math.min(y, s / t);
  }
  return y;
}

/** clip = { file, from, len, n, walk } */
async function animate(M, used, clip, R) {
  const a = await load(clip.file);
  const c = a.animations[0];
  const tr = {};
  for (const t of c.tracks) tr[t.name] = t.createInterpolant();
  const all = [];
  M.g.traverse((o) => { if (o.isBone) all.push(o); });
  const root = all.find((b) => b.name === 'Bip01');
  const len = clip.walk ? c.duration : Math.min(clip.len, c.duration - clip.from);
  const rp = tr['Bip01.position'];
  const p0 = [...rp.evaluate(0)];
  const p1 = [...rp.evaluate(c.duration)];
  const frames = [];
  const hands = [];
  for (let i = 0; i < clip.n; i += 1) {
    const t = clip.from + (len * i) / (clip.walk ? clip.n : clip.n - 1);
    for (const b of all) {
      const q = tr[b.name + '.quaternion'];
      if (q && !FACE.test(b.name)) b.quaternion.fromArray(q.evaluate(t));
    }
    const p = rp.evaluate(t);
    const k = t / c.duration;
    root.position.set(p[0] - (clip.walk ? p0[0] + (p1[0] - p0[0]) * k : p0[0]), p[1], p[2] - (clip.walk ? p0[2] + (p1[2] - p0[2]) * k : p0[2]));
    frames.push(pose(M, used));
    if (i === 3) R.snap?.(clip);
  }
  const lo = frames.map((f) => low(M, used, f)).sort((x, y) => x - y);
  const y = -lo[Math.floor(lo.length * (clip.walk ? 0.3 : 0.5))];
  for (const f of frames) for (let k = 7; k < f.length; k += 12) f[k] += y;
  return { n: clip.n, dur: len, walk: Boolean(clip.walk), stride: clip.walk ? Math.hypot(p1[0] - p0[0], p1[2] - p0[2]) * 0.01 : 0, frames };
}

/** הפרה: אין לה הנפשות מוכנות, אז ההליכה מחושבת מהעצמות. ארבע רגליים בסדר של הליכה אמיתית */
function cow(M, used) {
  const B = Object.fromEntries(M.sk.bones.map((b) => [b.name.replace('cow_', ''), b]));
  const rest = M.sk.bones.map((b) => b.quaternion.clone());
  const turn = (name, x = 0, y = 0, z = 0) => {
    const b = B[name];
    b.parent.updateWorldMatrix(true, false);
    const pq = b.parent.getWorldQuaternion(new T.Quaternion());
    b.quaternion.premultiply(pq.clone().invert().multiply(new T.Quaternion().setFromEuler(new T.Euler(x, y, z))).multiply(pq));
  };
  // הרגליים הקדמיות מחוברות לעצם הצוואר: כשהראש יורד הן צריכות להישאר על הקרקע
  M.g.updateMatrixWorld(true);
  const arms = ['L_Clavicle', 'R_Clavicle'].map((k) => [B[k], B[k].matrixWorld.clone(), B[k].position.clone()]);
  const make = (n, fn) => {
    const frames = [];
    for (let i = 0; i < n; i += 1) {
      M.sk.bones.forEach((b, k) => b.quaternion.copy(rest[k]));
      for (const [b, , at] of arms) b.position.copy(at);
      fn(i / n);
      for (const [b, w] of arms) {
        b.parent.updateWorldMatrix(true, false);
        b.parent.matrixWorld.clone().invert().multiply(w).decompose(b.position, b.quaternion, b.scale);
      }
      const f = pose(M, used);
      const y = low(M, used, f);
      for (let k = 7; k < f.length; k += 12) f[k] -= y;
      frames.push(f);
    }
    return frames;
  };
  const TAU = Math.PI * 2;
  const sin = (x) => Math.sin(x * TAU);
  const leg = (ph) => {
    const t = ((ph % 1) + 1) % 1;
    const st = 0.64;
    if (t < st) return { a: 1 - (2 * t) / st, f: 0 };
    const u = (t - st) / (1 - st);
    return { a: -Math.cos(u * Math.PI), f: Math.sin(u * Math.PI) ** 1.3 };
  };
  const A = 0.27;
  const idle = (k, down) => (t) => {
    turn('Neck', down * 0.42 + sin(t) * 0.02); turn('Neck1', down * 0.5, sin(t + 0.2) * 0.06); turn('Neck2', down * 0.42, sin(t) * 0.07); turn('Head', down * -0.25 + sin(t * 2) * 0.025, sin(t + 0.1) * 0.09);
    turn('Ear_L', 0, sin(t * 3) * 0.25); turn('Ear_R', 0, sin(t * 2 + 0.3) * 0.25);
    turn('Tail', 0, 0, sin(t * 2) * 0.16); turn('Tail1', 0, 0, sin(t * 2 - 0.1) * 0.2); turn('Tail2', 0, 0, sin(t * 2 - 0.2) * 0.25);
  };
  const walk = (t) => {
    for (const [s, h, f] of [['L', 0, 0.25], ['R', 0.5, 0.75]]) {
      const b = leg(t + h);
      turn(s + '_Thigh', -b.a * A - b.f * 0.16); turn(s + '_Calf', b.f * 0.62); turn(s + '_Foot', -b.f * 0.45); turn(s + '_Toe0', b.f * 0.5);
      const q = leg(t + f);
      turn(s + '_UpperArm', -q.a * A - q.f * 0.22); turn(s + '_Forearm', q.f * 0.75); turn(s + '_Hand', q.f * 0.35);
    }
    turn('Spine1', 0, sin(t) * 0.02, sin(t) * 0.015); turn('Neck', 0.12 + sin(t * 2) * 0.035); turn('Head', sin(t * 2 + 0.15) * 0.03);
    turn('Tail', 0, 0, sin(t) * 0.12); turn('Tail1', 0, 0, sin(t - 0.15) * 0.16);
  };
  return [
    { n: 24, dur: 6, loop: true, stride: 0, frames: make(24, idle(1, 0)) },
    { n: 24, dur: 7, loop: true, stride: 0, frames: make(24, idle(1, 1)) },
    { n: 24, dur: 1.5, walk: true, stride: (2 * 1.12 * Math.sin(A)) / 0.64, frames: make(24, walk) },
  ];
}

window.bake = async (J) => {
  const M = await model(J.fbx, J.tris, J.painted);
  const set = new Set(M.vs.flatMap((v) => v.w.map((e) => e[0])));
  let used = [...set].sort((a, b) => a - b);
  let clips = [];
  let phone = -1;
  if (J.cow) clips = cow(M, used);
  else {
    let hold;
    const R = { snap: (clip) => {
      if (!clip.phone) return;
      // הטלפון ביד: ממקמים אותו לפי האצבעות בתנוחת ההקלדה, וקושרים לכף היד
      const w = (x) => M.g.getObjectByName('Bip01_' + x).getWorldPosition(V());
      const s = w('R_Hand').y > w('L_Hand').y ? 'R' : 'L';
      const c = w(s + '_Finger1').add(w(s + '_Finger3')).multiplyScalar(0.5).lerp(w(s + '_Finger02'), 0.45).lerp(w(s + '_Finger22'), 0.2);
      const n = w('Head').add(V().set(0, 6, 8)).sub(c).normalize();
      const up = w(s + '_Finger2').sub(w(s + '_Hand')).normalize();
      up.addScaledVector(n, -up.dot(n)).normalize();
      const m = new T.Matrix4().makeBasis(V().crossVectors(up, n), up, n).setPosition(c.addScaledVector(up, 2.2).addScaledVector(n, 0.9));
      const b = M.sk.bones.findIndex((x) => x.name === 'Bip01_' + s + '_Hand');
      if (b < 0) return;
      hold = { b, m: new T.Matrix4().multiplyMatrices(M.sk.bones[b].matrixWorld, M.sk.boneInverses[b]).invert().multiply(m) };
    } };
    for (const c of J.clips) clips.push(await animate(M, used, c, R));
    if (hold) {
      // עצם נוספת לטלפון: זהה לכף היד בזמן ההקלדה, ונעלמת בשאר הזמן
      phone = used.length;
      const h = used.indexOf(hold.b) * 12;
      clips.forEach((c, i) => c.frames.forEach((f) => f.push(...(J.clips[i].phone ? f.slice(h, h + 12) : Array(12).fill(0)))));
      const box = new T.BoxGeometry(7.4, 15, 0.8).toNonIndexed().applyMatrix4(hold.m).scale(0.01, 0.01, 0.01);
      const add = [];
      for (let i = 0; i < 36; i += 1) { add.push(M.vs.length); M.vs.push({ p: V().fromBufferAttribute(box.attributes.position, i).toArray(), n: V().fromBufferAttribute(box.attributes.normal, i).toArray(), u: 0.5, v: 0.5, m: 3, w: [[-1, 1]] }); }
      M.lod = M.lod.map((l) => new Uint32Array([...l, ...add]));
    }
  }
  // רק הקודקודים שנשארו בשימוש, לפי סדר ההופעה
  const at = new Map();
  const lod = M.lod.map((l) => Array.from(l, (i) => { if (!at.has(i)) at.set(i, at.size); return at.get(i); }));
  const vs = [...at.keys()].map((i) => M.vs[i]);
  const bi = Object.fromEntries(used.map((b, i) => [b, i]));
  bi[-1] = phone;
  const n = vs.length;
  const pos = new Int16Array(n * 4); const nor = new Int8Array(n * 4); const uv = new Uint16Array(n * 2); const bone = new Uint8Array(n * 4); const wt = new Uint8Array(n * 4);
  const K = J.cow ? 12000 : 16000;
  const cl = (x) => Math.min(0.9985, Math.max(0.0015, x));
  vs.forEach((v, i) => {
    pos.set(v.p.map((x) => Math.round(x * K)), i * 4);
    nor.set(v.n.map((x) => Math.round(x * 127)), i * 4);
    let [a, b] = [cl(v.u), cl(v.v)];
    // body למעלה (1024x1024), head ו-opacity למטה (512x512 כל אחד), והטלפון בפינה כהה
    if (!J.cow) [a, b] = v.m === 0 ? [a, (b * 2) / 3] : v.m === 1 ? [a / 2, (2 + b) / 3] : v.m === 2 ? [0.5 + a / 2, (2 + b) / 3] : [0.004, 0.003];
    uv.set([Math.round(a * 65535), Math.round(b * 65535)], i * 2);
    const s = v.w.reduce((x, e) => x + e[1], 0);
    let left = 255;
    v.w.forEach(([b2, x], k) => { const q = k === v.w.length - 1 ? left : Math.min(left, Math.round((x / s) * 255)); left -= q; bone[i * 4 + k] = bi[b2]; wt[i * 4 + k] = q; });
  });
  const anim = clips.flatMap((c) => c.frames.flat());
  const half = new Uint16Array(anim.map((x) => T.DataUtils.toHalfFloat(x)));
  const index = new Uint16Array(lod.flat());
  const parts = [pos, nor, uv, bone, wt, half, index].map((x) => new Uint8Array(x.buffer));
  const head = { n, k: K, bones: used.length + (phone >= 0 ? 1 : 0), lod: lod.map((l) => l.length), clips: clips.map(({ frames, ...c }) => ({ ...c, dur: +c.dur.toFixed(3), stride: +c.stride.toFixed(3) })) };
  let s = '';
  for (const q of parts) { for (let i = 0; i < q.length; i += 8192) s += String.fromCharCode(...q.subarray(i, i + 8192)); }
  return { head, data: btoa(s) };
};
window.ready = 1;
</script>`;

const b = await chromium.launch();
const p = await b.newPage();
p.on('pageerror', (e) => console.log('ERR', e.message));
const type = (f) => (f.endsWith('.js') ? 'text/javascript' : 'application/octet-stream');
await p.route('http://bake/**', (r) => {
  const u = decodeURIComponent(new URL(r.request().url()).pathname);
  if (u === '/') return r.fulfill({ contentType: 'text/html', body: page$ });
  const [, k, ...rest] = u.split('/');
  const f = path.join({ three, mo, a: assets }[k] || '/none', rest.join('/'));
  return fs.existsSync(f) ? r.fulfill({ contentType: type(f), body: fs.readFileSync(f) }) : r.fulfill({ status: 404 });
});
await p.goto('http://bake/');
await p.waitForFunction(() => window.ready);
fs.mkdirSync(out, { recursive: true });
for (const e of PEOPLE) {
  if (only.length && !only.includes(e.id)) continue;
  const x = e.sex;
  const J = e.cow
    ? { fbx: `Animals/${e.src}/Export/${e.src}.fbx`, tris: [2564, 700], cow: true }
    : { fbx: `Avatars/${e.src}/Export/${e.src.split('/')[1]}.fbx`, tris: [5200, 1700], painted: e.painted, clips: [
      { file: `${F}${x}_${e.idle}.max.fbx`, from: 0.5, len: 7, n: 30 },
      e.text ? { file: `${F}${x}_cell_phone_textmessage.max.fbx`, from: 8, len: 6, n: 24, phone: true } : { file: `${F}${x}_idle_look_around_01.max.fbx`, from: 0, len: 7, n: 28 },
      { file: `${W}${x}_${e.walk}.max.fbx`, from: 0, n: 20, walk: true },
    ] };
  const r = await p.evaluate((q) => window.bake(q), J);
  const h = Buffer.from(JSON.stringify(r.head));
  const pad = Buffer.concat([h, Buffer.alloc((4 - (h.length % 4)) % 4, 32)]);
  const len = Buffer.alloc(4);
  len.writeUInt32LE(pad.length);
  const file = Buffer.concat([len, pad, Buffer.from(r.data, 'base64')]);
  fs.writeFileSync(path.join(out, `${e.id}.bin`), file);
  console.log(e.id, file.length, JSON.stringify(r.head));
}
await b.close();
