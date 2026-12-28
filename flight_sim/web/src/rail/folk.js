// האנשים והפרות: דגמים מציאותיים (public/folk, נאפו ב-tools/bake_people.mjs) שנעים לפי עצמות. התנוחות שמורות בתמונה, והשיידר מזיז את הקודקודים
import * as THREE from 'three';

const BASE = import.meta.env?.BASE_URL || './';
export const FOLK = ['f1', 'm1', 'f2', 'm2', 'f3', 'm5', 'f4', 'm3', 'f5', 'm4'];
export const COWS = ['c1', 'c2'];
export const CLIP = { idle: 0, other: 1, walk: 2 };
const NEAR = [9, 14, 26]; // עד איזה מרחק מציירים את הדגם המפורט, לפי רמת הטלפון

const HEAD = `varying float vDim; uniform highp sampler2D uPose; attribute vec4 aBone; attribute vec4 aWeight; attribute vec4 aAnim;
  mat4 folkBone(float b, float f){ ivec2 p = ivec2(int(b)*3, int(f)); vec4 x = texelFetch(uPose,p,0), y = texelFetch(uPose,p+ivec2(1,0),0), z = texelFetch(uPose,p+ivec2(2,0),0); return transpose(mat4(x,y,z,vec4(0.0,0.0,0.0,1.0))); }
  mat4 folkAt(float f){ return folkBone(aBone.x,f)*aWeight.x + folkBone(aBone.y,f)*aWeight.y + folkBone(aBone.z,f)*aWeight.z + folkBone(aBone.w,f)*aWeight.w; }
  mat4 folkM(){ return folkAt(aAnim.x)*(1.0-aAnim.z) + folkAt(aAnim.y)*aAnim.z; }`;

/** התמונה, בלי להכפיל בשקיפות (אחרת קצות השיער יוצאים שחורים). k = הקטנה לטלפון */
async function picture(url, k) {
  const blob = await fetch(url).then((r) => (r.ok ? r.blob() : Promise.reject(r.status)));
  const o = { premultiplyAlpha: 'none', colorSpaceConversion: 'none' };
  const full = await createImageBitmap(blob, o);
  if (k === 1) return full;
  const small = await createImageBitmap(blob, { ...o, resizeWidth: full.width * k, resizeHeight: full.height * k, resizeQuality: 'high' }).catch(() => null);
  if (!small) return full;
  full.close();
  return small;
}

/** קובץ .bin -> קודקודים ותנוחות. הסדר זהה ל-bake_people.mjs */
export function readFolk(buf) {
  const len = new DataView(buf).getUint32(0, true);
  const head = JSON.parse(new TextDecoder().decode(new Uint8Array(buf, 4, len)));
  const { n } = head;
  const frames = head.clips.reduce((a, c) => a + c.n, 0);
  let at = 4 + len;
  const take = (T, count) => {
    const a = new T(buf.slice(at, at + count * T.BYTES_PER_ELEMENT));
    at += count * T.BYTES_PER_ELEMENT;
    return a;
  };
  const out = { head, frames, pos: take(Int16Array, n * 4), nor: take(Int8Array, n * 4), uv: take(Uint16Array, n * 2), bone: take(Uint8Array, n * 4), wt: take(Uint8Array, n * 4), pose: take(Uint16Array, frames * head.bones * 12) };
  out.index = head.lod.map((c) => take(Uint16Array, c));
  let f = 0;
  for (const c of head.clips) {
    c.at = f;
    f += c.n;
  }
  return out;
}

/** איפה בתנועה: [פריים, הבא, כמה ביניהם]. ph = כמה מחזורים עברו */
export function frameAt(c, ph) {
  let f;
  if (c.walk || c.loop) {
    f = (((ph % 1) + 1) % 1) * c.n;
    const a = Math.floor(f) % c.n;
    return [c.at + a, c.at + ((a + 1) % c.n), f % 1];
  }
  // עמידה: הלוך וחזור, בלי קפיצה
  const u = ((ph % 2) + 2) % 2;
  f = (u > 1 ? 2 - u : u) * (c.n - 1);
  const a = Math.min(c.n - 2, Math.floor(f));
  return [c.at + a, c.at + a + 1, f - a];
}

export class Folk {
  constructor(scene, { tier = 2, cows = false, max = 12 } = {}) {
    Object.assign(this, { scene, tier, max, kinds: {}, near: NEAR[tier], dead: false });
    this.people = tier === 2 ? FOLK : FOLK.slice(0, 6); // בטלפון פחות דמויות, כדי שייטען מהר
    this.ids = [...this.people, ...(cows ? COWS : [])];
    this.o = new THREE.Object3D();
    this.ready = Promise.all(this.ids.map((id) => this.load(id).catch(() => {})));
  }

  async load(id) {
    const [buf, img] = await Promise.all([
      fetch(`${BASE}folk/${id}.bin`).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(r.status))),
      picture(`${BASE}folk/${id}.webp`, this.tier === 2 ? 1 : 0.75),
    ]);
    if (this.dead) return;
    const d = readFolk(buf);
    const map = new THREE.Texture(img);
    Object.assign(map, { flipY: false, colorSpace: THREE.SRGBColorSpace, anisotropy: 4, generateMipmaps: true, minFilter: THREE.LinearMipmapLinearFilter, needsUpdate: true });
    const pose = new THREE.DataTexture(d.pose, d.head.bones * 3, d.frames, THREE.RGBAFormat, THREE.HalfFloatType);
    pose.needsUpdate = true;
    const skin = (s) => {
      s.uniforms.uPose = { value: pose };
      s.vertexShader = `${HEAD}\n${s.vertexShader}`
        .replace('#include <beginnormal_vertex>', '#include <beginnormal_vertex>\n objectNormal = mat3(folkM())*normal;')
        .replace('#include <begin_vertex>', `#include <begin_vertex>\n vDim = aAnim.w; transformed = (folkM()*vec4(position*${(32767 / d.head.k).toFixed(6)},1.0)).xyz;`);
      s.fragmentShader = `varying float vDim;\n${s.fragmentShader}`.replace('#include <map_fragment>', '#include <map_fragment>\n diffuseColor.rgb *= vDim;');
    };
    const mat = new THREE.MeshStandardMaterial({ map, roughness: 0.82, alphaTest: 0.3, side: THREE.DoubleSide });
    mat.onBeforeCompile = skin;
    mat.customProgramCacheKey = () => `folk${d.head.k}`;
    const depth = new THREE.MeshDepthMaterial({ depthPacking: THREE.RGBADepthPacking });
    depth.onBeforeCompile = skin;
    depth.customProgramCacheKey = () => `folk-d${d.head.k}`;
    const A = { position: new THREE.BufferAttribute(d.pos, 4, true), normal: new THREE.BufferAttribute(d.nor, 4, true), uv: new THREE.BufferAttribute(d.uv, 2, true), aBone: new THREE.BufferAttribute(d.bone, 4), aWeight: new THREE.BufferAttribute(d.wt, 4, true) };
    const meshes = d.index.map((index) => {
      const g = new THREE.BufferGeometry();
      for (const [n, a] of Object.entries(A)) g.setAttribute(n, a);
      g.setIndex(new THREE.BufferAttribute(index, 1));
      g.setAttribute('aAnim', new THREE.InstancedBufferAttribute(new Float32Array(this.max * 4), 4));
      const m = new THREE.InstancedMesh(g, mat, this.max);
      m.customDepthMaterial = depth;
      m.castShadow = true;
      m.receiveShadow = true;
      m.frustumCulled = false;
      m.count = 0;
      this.scene.add(m);
      return m;
    });
    this.kinds[id] = { clips: d.head.clips, meshes, trash: [mat, depth, map, pose] };
  }

  begin(eye) {
    this.eye = eye;
    for (const k of Object.values(this.kinds)) for (const m of k.meshes) m.count = 0;
  }

  /** e = { id, x, y, z, rot, size, clip, ph } ; from + mix: מעבר חלק מהתנועה הקודמת */
  add(e) {
    const k = this.kinds[e.id];
    if (!k) return;
    const D = Math.hypot(e.x - this.eye.x, e.y - this.eye.y, e.z - this.eye.z);
    if (D > 520) return;
    let m = k.meshes[D < this.near ? 0 : 1];
    if (m.count >= this.max) m = k.meshes[1];
    if (m.count >= this.max) return;
    const i = m.count;
    m.count += 1;
    const { o } = this;
    o.position.set(e.x, e.y, e.z);
    o.rotation.set(0, e.rot, 0);
    o.scale.setScalar(e.size || 1);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    let f = frameAt(k.clips[e.clip], e.ph);
    if (e.from && e.mix < 1) {
      const p = frameAt(k.clips[e.from.clip], e.from.ph);
      f = [p[0], f[0], e.mix];
    }
    m.geometry.attributes.aAnim.setXYZW(i, f[0], f[1], f[2], e.dim ?? 1);
  }

  end() {
    for (const k of Object.values(this.kinds)) for (const m of k.meshes) {
      m.visible = m.count > 0;
      if (!m.count) continue;
      m.instanceMatrix.needsUpdate = true;
      m.geometry.attributes.aAnim.needsUpdate = true;
    }
  }

  clip(id, c) {
    return this.kinds[id]?.clips[c];
  }

  dispose() {
    this.dead = true;
    for (const k of Object.values(this.kinds)) {
      for (const m of k.meshes) {
        m.removeFromParent();
        m.geometry.dispose();
        m.dispose();
      }
      for (const t of k.trash) {
        t.image?.close?.();
        t.dispose();
      }
    }
    this.kinds = {};
  }
}
