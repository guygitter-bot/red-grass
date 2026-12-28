// חמשת המטוסים הראשונים (השאר ב-plane-more.js), בנויים בקוד: גוף מחתכים, כנפיים מפרופיל כנף אמיתי, צביעה עם קווי פנלים, מסמרות, שריטות ולכלוך.
// מערכת הצירים: אף = ‎-z, ימין = ‎+x, למעלה = ‎+y
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { PLANES } from '../lib/planes.js';
import { hook } from './materials.js';
import { BUILD_MORE, GRID_MORE, PAINT_MORE } from './plane-more.js';

const V3 = (x, y, z) => new THREE.Vector3(x, y, z);

/** גוף מחתכים: [z, y מרכז, חצי רוחב, גובה למעלה, גובה למטה, מרובעות (2 = עגול)] */
export function loft(st, seg = 40, x0 = 0) {
  const pos = [];
  const idx = [];
  st.forEach(([z, y, w, up, dn, n = 2]) => {
    for (let i = 0; i <= seg; i += 1) {
      const a = (i / seg) * Math.PI * 2;
      const c = Math.cos(a);
      const s = Math.sin(a);
      const k = 2 / n;
      pos.push(x0 + Math.sign(c) * Math.abs(c) ** k * w, y + Math.sign(s) * Math.abs(s) ** k * (s > 0 ? up : dn), z);
    }
  });
  const m = seg + 1;
  for (let j = 0; j < st.length - 1; j += 1) for (let i = 0; i < seg; i += 1) idx.push(j * m + i, j * m + i + 1, (j + 1) * m + i, j * m + i + 1, (j + 1) * m + i + 1, (j + 1) * m + i);
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  // תפר: אותו נורמל בתחילת הטבעת ובסופה
  const nn = g.attributes.normal;
  for (let j = 0; j < st.length; j += 1) {
    const a = j * m;
    const b = a + seg;
    const v = V3(nn.getX(a) + nn.getX(b), nn.getY(a) + nn.getY(b), nn.getZ(a) + nn.getZ(b)).normalize();
    nn.setXYZ(a, v.x, v.y, v.z);
    nn.setXYZ(b, v.x, v.y, v.z);
  }
  return g.toNonIndexed();
}
/** מחליק רשימת חתכים (Catmull-Rom) */
export function smoothSt(st, per = 4) {
  const out = [];
  for (let i = 0; i < st.length - 1; i += 1) {
    const a = st[Math.max(0, i - 1)];
    const b = st[i];
    const c = st[i + 1];
    const d = st[Math.min(st.length - 1, i + 2)];
    for (let k = 0; k < per; k += 1) {
      const t = k / per;
      out.push([0, 1, 2, 3, 4, 5].map((q) => {
        const [A, B, C, D] = [a, b, c, d].map((e) => e[q] ?? 2);
        const v = q === 0 ? B + (C - B) * t : 0.5 * (2 * B + (C - A) * t + (2 * A - 5 * B + 4 * C - D) * t * t + (3 * B - A - 3 * C + D) * t * t * t);
        return q > 1 ? Math.max(0.004, v) : v;
      }));
    }
  }
  out.push(st[st.length - 1].concat(2).slice(0, 6));
  return out;
}

const FOIL = [0, 0.012, 0.04, 0.09, 0.17, 0.28, 0.42, 0.58, 0.74, 0.88, 1];
const thick = (t) => 5 * (0.2969 * Math.sqrt(t) - 0.126 * t - 0.3516 * t * t + 0.2843 * t ** 3 - 0.1036 * t ** 4);
/** כנף: חתכים [x, y, z של שפת ההתקפה, מיתר, עובי יחסי]. fin = כנף עומדת (העובי ב-x) */
export function wing(sec, { fin = false, mirror = false, camber = 0.012 } = {}) {
  const pos = [];
  const N = FOIL.length;
  const ring = (s) => {
    const [x, y, z, ch, th] = s;
    const p = [];
    const at = (t, side) => {
      const h = side * thick(t) * th * ch + (fin ? 0 : camber * ch * 4 * t * (1 - t));
      return fin ? [x + h, y, z + t * ch] : [x, y + h, z + t * ch];
    };
    for (let i = N - 1; i >= 0; i -= 1) p.push(at(FOIL[i], 1));
    for (let i = 1; i < N; i += 1) p.push(at(FOIL[i], -1));
    return p;
  };
  const R = sec.map(ring);
  const idx = [];
  R.forEach((r) => {
    r.forEach((p) => {
      pos.push(mirror ? -p[0] : p[0], p[1], p[2]);
    });
  });
  const m = R[0].length;
  for (let j = 0; j < R.length - 1; j += 1) for (let i = 0; i < m - 1; i += 1) idx.push(j * m + i, (j + 1) * m + i, j * m + i + 1, j * m + i + 1, (j + 1) * m + i, (j + 1) * m + i + 1);
  // קצה הכנף, סגור
  const e = (R.length - 1) * m;
  for (let i = 0; i < N - 1; i += 1) idx.push(e + i, e + m - 1 - i, e + i + 1, e + i + 1, e + m - 1 - i, e + m - 2 - i);
  // שהנורמל תמיד יפנה החוצה, גם בכנף ראי ובזנב עומד
  if (mirror !== fin) for (let i = 0; i < idx.length; i += 3) [idx[i], idx[i + 1]] = [idx[i + 1], idx[i]];
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g.toNonIndexed();
}
const both = (sec, o) => [wing(sec, o), wing(sec, { ...o, mirror: true })];

const PAINT = {
  // כל צביעה: p = מקום על המטוס, n = כיוון המשטח. מחזירה צבע ומשנה חספוס / מתכתיות
  light: `vec3 paint(vec3 p, vec3 n, inout float ro, inout float me){
    vec3 c = vec3(0.86,0.87,0.86); float s = p.y-(-0.12+0.10*sin((p.z+1.5)*0.55));
    if(abs(p.x)<0.75){ if(s<0.0) c = vec3(0.015,0.115,0.105); if(abs(s-0.045)<0.03) c = vec3(0.80,0.42,0.05); 
      float w = p.z+0.0; bool win = p.y>0.30&&p.y<0.80&&w>-1.62&&w<1.55; float post = min(min(abs(w+0.72),abs(w-0.28)),abs(w-1.0));
      if(w<-0.75 && p.y>0.30+max(0.0,(-0.9-w))*0.7 && p.y<0.86 && w>-1.75) win = true;
      if(win&&(post>0.035)){ c = vec3(0.012,0.018,0.022); ro = 0.04; } if(p.z<-3.86){ c = vec3(0.7); me = 0.9; ro = 0.2; } }
    if(p.y>0.8&&abs(p.x)>4.7) c = vec3(0.015,0.115,0.105); if(p.z>2.9&&p.y>0.95) c = mix(vec3(0.015,0.115,0.105), vec3(0.80,0.42,0.05), step(0.0, sin((p.y+p.z*0.8)*5.0)-0.72));
    return c; }`,
  fighter1: `vec3 paint(vec3 p, vec3 n, inout float ro, inout float me){
    vec3 c = vec3(0.74,0.76,0.78); if(n.y<-0.35) c = vec3(0.52,0.56,0.60);
    float a = abs(p.x); vec3 b = vec3(0.018,0.085,0.30);
    float s = p.y-0.28-0.012*(p.z+6.0); if(a<1.0&&p.z<3.0&&abs(s)<0.055&&n.y<0.8) c = b; if(a<1.0&&p.z<3.0&&abs(s+0.10)<0.016&&n.y<0.8) c = b;
    if(p.z<-8.25) { c = vec3(0.10,0.11,0.12); ro = 0.5; }
    if(p.z<-3.9&&p.z>-7.0&&p.y>0.42+0.10*(p.z+5.0)*0.4&&a<0.42) { c = vec3(0.025); ro = 0.85; }
    if(p.y>1.15&&a>1.2){ float k = p.y*0.8+p.z*0.35; c = k>4.25? b : k>4.08 ? vec3(0.8) : k>3.92 ? b : c; }
    if(a>5.35&&p.y<0.8&&p.z<5.0) c = b; if(p.z>6.9&&a>3.55) c = b;
    if(p.z>7.2&&a<1.6&&p.y<0.95){ c = vec3(0.30,0.28,0.27); me = 0.85; ro = 0.42; }
    return c; }`,
  fighter2: `vec3 paint(vec3 p, vec3 n, inout float ro, inout float me){
    vec3 q = p*0.42; float k = sin(q.x*2.1+sin(q.z*1.7)*1.6)+sin(q.z*2.3+sin(q.x*1.3+1.0)*1.5);
    vec3 c = mix(vec3(0.50,0.385,0.245), vec3(0.265,0.185,0.115), smoothstep(-0.04,0.04,k-0.35)); c = mix(c, vec3(0.215,0.235,0.135), smoothstep(-0.04,0.04,-k-0.75));
    if(n.y<-0.3) c = vec3(0.47,0.53,0.57); if(p.z<-6.75) { c = vec3(0.045); ro = 0.55; }
    if(p.y>1.5&&p.z>3.0){ float s = p.y*0.7+p.z*0.5; if(s>4.62&&s<4.95) c = vec3(0.62,0.10,0.04); if(s>5.02&&s<5.10) c = vec3(0.62,0.10,0.04); }
    if(p.z>6.2&&abs(p.x)<0.8&&p.y<0.95){ c = vec3(0.27,0.25,0.24); me = 0.85; ro = 0.42; }
    return c; }`,
  cargo: `vec3 paint(vec3 p, vec3 n, inout float ro, inout float me){
    vec3 q = p*0.17; float k = sin(q.x*2.1+sin(q.z*1.7+q.y)*1.6)+sin(q.z*2.6+sin(q.x*1.3+q.y*2.0)*1.5);
    vec3 c = mix(vec3(0.165,0.185,0.125), vec3(0.285,0.225,0.150), smoothstep(-0.03,0.03,k-0.2)); c = mix(c, vec3(0.095,0.115,0.085), smoothstep(-0.03,0.03,-k-0.9));
    if(n.y<-0.45) c = vec3(0.40,0.43,0.44); ro = 0.62;
    if(p.z<-13.95) c = vec3(0.035);
    float w = -p.z; bool g = w>11.6&&w<13.55&&p.y>0.95+max(0.0,w-12.4)*0.10&&p.y<2.05&&abs(p.x)<1.95; 
    if(g){ float a = atan(p.x, w-10.6); float f = abs(fract(a*3.4+0.5)-0.5); float low = 1.02+max(0.0,w-12.4)*0.10; if(f>0.045&&p.y>low&&p.y<1.88&&abs(p.y-1.42)>0.03){ c = vec3(0.010,0.014,0.018); ro = 0.04; } }
    if(abs(p.x)>1.6&&abs(p.x)<2.3&&p.y>0.45&&p.y<0.95&&abs(mod(p.z+0.0,3.4)-1.7)<0.22&&p.z<6.0&&p.z>-9.0){ c = vec3(0.012,0.016,0.02); ro = 0.05; }
    return c; }`,
  liner: `vec3 paint(vec3 p, vec3 n, inout float ro, inout float me){
    vec3 c = vec3(0.87,0.88,0.89); vec3 b = vec3(0.012,0.095,0.33), s2 = vec3(0.12,0.42,0.72); float a = abs(p.x); ro = 0.22;
    bool body = a<2.02&&p.y<2.2;
    if(body&&p.y<-0.85) c = vec3(0.50,0.53,0.56);
    float sw = p.z*0.17-1.05-p.y*0.62; if(body&&sw>0.0) c = sw<0.22? s2 : b; 
    if(p.y>1.9&&p.z>9.0){ float k = (p.z-p.y*0.85); c = b; if(sin(k*1.7)>0.55) c = s2; if(p.y>7.2) c = vec3(0.87); }
    if(a>16.9) c = b;
    if(a<2.02&&p.z>-15.0&&p.z<13.5){ vec2 e = vec2(abs(fract(p.z/0.53)-0.5)*0.53, abs(p.y-0.62)); if(length(max(e-vec2(0.035,0.09),0.0))<0.075){ c = vec3(0.015,0.02,0.026); ro = 0.05; } }
    if(a<2.02){ float d = min(abs(p.z+15.6),min(abs(p.z-14.4),abs(p.z+1.0))); float dd = min(abs(d-0.45),1.0); if(d<0.46&&p.y>-0.55&&p.y<1.3&&(dd<0.018||abs(p.y+0.53)<0.018||abs(p.y-1.28)<0.018)) c *= 0.45; }
    float w = -p.z; if(w>16.2&&w<18.15&&p.y>0.60+0.05*(w-16.2)&&p.y<1.17+0.02*(w-16.0)&&a<1.9){ float an = atan(p.x,w-15.2); if(abs(fract(an*1.95+0.5)-0.5)>0.035){ c = vec3(0.010,0.014,0.018); ro = 0.03; } }
    if(a>1.9&&p.y<0.4&&n.y>0.4&&a<16.9){ c = vec3(0.56,0.58,0.60); ro = 0.34; }
    if(a>4.3&&a<7.2&&p.y<-0.6){ if(p.z<-4.95){ c = vec3(0.75); me = 1.0; ro = 0.16; } else if(p.z>-1.6){ c = vec3(0.25); me = 0.8; ro = 0.35; } else c = b; }
    return c; }`,
};

Object.assign(PAINT, PAINT_MORE);
const SHINY = ['liner', 'light', 'fighter1', 'duster', 'tanker'];

function hull(U, id) {
  const m = new THREE.MeshPhysicalMaterial({ roughness: 0.38, metalness: 0.05, clearcoat: SHINY.includes(id) ? 0.7 : 0.08, clearcoatRoughness: 0.18, side: THREE.DoubleSide });
  const grid = { light: 0.62, fighter1: 0.95, fighter2: 0.85, cargo: 1.9, liner: 2.1, ...GRID_MORE }[id];
  return hook(m, `mh-hull-${id}`, U, {
    vHead: 'attribute vec3 aP; varying vec3 vP; varying vec3 vN0;',
    vBody: 'vP = aP; vN0 = normal;',
    fHead: `varying vec3 vP; varying vec3 vN0; uniform sampler2D uNoise; uniform float uPbr; float hR, hM, hB; ${PAINT[id]}
      float ln(float v, float s, float w, float px){ float d = abs(fract(v/s+0.5)-0.5)*s; return (1.0-smoothstep(w,w+px,d))*min(1.0,w*2.6/px); }`,
    color: `hR = 0.34; hM = 0.03; hB = 0.0; vec3 nn = normalize(vN0); vec3 q = vP; vec3 c = paint(q, nn, hR, hM);
      float px = max(length(fwidth(q))*0.6, 0.0015);
      vec3 an = abs(nn); vec2 uv = an.y>max(an.x,an.z) ? q.xz : an.x>an.z ? q.zy : q.xy;
      // קווי פנלים ומסמרות
      float G = ${grid.toFixed(2)}; float row = floor(uv.y/G); float off = fract(sin(row*12.99)*43758.5)*G;
      float l1 = ln(uv.y, G, 0.004, px), l2 = ln(uv.x+off, G*1.55, 0.004, px); float pan = max(l1,l2);
      float rv = 0.0; { vec2 r = abs(fract(uv/0.07)-0.5)*0.07; float nearL = max(1.0-smoothstep(0.03,0.045,abs(abs(fract(uv.y/G+0.5)-0.5)*G-0.035)), 1.0-smoothstep(0.03,0.045,abs(abs(fract((uv.x+off)/(G*1.55)+0.5)-0.5)*G*1.55-0.035)));
        rv = (1.0-smoothstep(0.006,0.010,length(r)))*nearL*(1.0-smoothstep(0.006,0.02,px)); }
      vec4 n1 = texture2D(uNoise, uv*0.09), n2 = texture2D(uNoise, uv*vec2(0.6,0.6)), n3 = texture2D(uNoise, vec2(uv.x*0.16, uv.y*2.6));
      float pid = fract(sin(dot(floor(vec2((uv.x+off)/(G*1.55), uv.y/G)), vec2(12.98,78.2)))*43758.5);
      c *= 0.955+0.07*pid; c *= 0.90+0.16*n1.r;
      // לכלוך שנמרח לאחור ושריטות עד המתכת
      float gr = smoothstep(0.50,0.90,n3.r*0.75+n1.g*0.35); c = mix(c, c*vec3(0.70,0.67,0.62), gr*0.42*(hM>0.5?1.5:1.0));
      vec2 sv = uv+n1.ba*0.4; float sc = 0.0;
      for(int i=0;i<3;i++){ float a = 0.35+float(i)*1.13; vec2 d = mat2(cos(a),-sin(a),sin(a),cos(a))*sv*vec2(1.0,1.0); vec2 ce = vec2(floor(d.x/0.9), floor(d.y/0.23)); float h = fract(sin(dot(ce,vec2(41.3,289.1)+float(i)*7.0))*45758.5);
        vec2 f_ = vec2(fract(d.x/0.9)*0.9, (fract(d.y/0.23)-0.2-0.6*fract(h*17.0))*0.23); sc += step(0.80,h)*(1.0-smoothstep(0.0012,0.0012+px,abs(f_.y+0.012*sin(f_.x*9.0*h))))*smoothstep(0.0,0.1,f_.x)*smoothstep(0.15+0.7*fract(h*31.0),0.1,f_.x)*min(1.0,0.004/px); }
      sc = clamp(sc,0.0,1.0);
      float chip = smoothstep(0.735,0.76,n2.b*0.7+n1.a*0.4)*(1.0-smoothstep(0.004,0.03,px));
      if(hR>0.1){ c = mix(c, vec3(0.60,0.60,0.59), max(sc*0.65, chip*0.45)); hM = mix(hM, 0.8, max(sc,chip)*0.7); c *= 1.0-pan*0.62; c *= 1.0-rv*0.30; hR = clamp(hR+0.22*gr+0.12*(n2.r-0.5)+0.25*sc, 0.04, 1.0); hB = -pan*0.5-rv*0.12; }
      diffuseColor.rgb = mix(paint(q, nn, hR, hM), c, uPbr);`,
    rough: 'roughnessFactor = mix(0.75, hR, uPbr);',
    normal: `metalnessFactor = hM*uPbr; { float hx = dFdx(hB), hy = dFdy(hB); vec3 s1 = dFdx(-vViewPosition), s2 = dFdy(-vViewPosition); vec3 r1 = cross(s2,normal), r2 = cross(normal,s1); float dt = dot(s1,r1)*faceDirection;
      vec3 g_ = sign(dt)*(hx*r1+hy*r2)*0.006*uPbr; normal = normalize(abs(dt)*normal-g_); }`,
  });
}

function withP(g, off = [0, 0, 0]) {
  const p = g.attributes.position;
  const a = new Float32Array(p.count * 3);
  for (let i = 0; i < p.count; i += 1) a.set([p.getX(i) + off[0], p.getY(i) + off[1], p.getZ(i) + off[2]], i * 3);
  g.setAttribute('aP', new THREE.BufferAttribute(a, 3));
  g.deleteAttribute('uv');
  return g;
}

/** מטוס נוסעים חונה לשדה התעופה: אותו גוף, עם גלגלים פשוטים */
export function parkedPlane(U) {
  const p = buildPlane({ ...PLANES[4], id: 'liner' }, U);
  const extra = [];
  for (const [x, z, r] of [[-3.4, 1.2, 0.6], [3.4, 1.2, 0.6], [0, -14, 0.42]]) {
    extra.push(new THREE.CylinderGeometry(0.14, 0.14, 2.6, 8).translate(x, -3.65 + r + 1.3, z));
    for (const s of [-1, 1]) extra.push(new THREE.CylinderGeometry(r, r, 0.36, 16).rotateZ(Math.PI / 2).translate(x + s * 0.32, -3.65 + r, z));
  }
  for (const s of [-1, 1]) extra.push(new THREE.CircleGeometry(0.98, 24).rotateY(Math.PI).translate(s * 5.75, -1.72, -4.6));
  extra.forEach((g) => {
    g.deleteAttribute('uv');
  });
  const list = [{ geometry: p.body.geometry, material: p.mat.hull }, { geometry: mergeGeometries(extra), material: new THREE.MeshStandardMaterial({ color: 0x15171a, roughness: 0.8, side: THREE.DoubleSide }) }];
  p.root.traverse((o) => {
    if (o.isMesh && o !== p.body) o.geometry.dispose();
  });
  return list;
}

export function buildPlane(spec, U) {
  const root = new THREE.Group();
  const fx = { nozzles: [], tips: [], props: [], lights: [] };
  const mat = hull(U, spec.id);
  const M = {
    hull: mat,
    dark: new THREE.MeshStandardMaterial({ color: 0x0b0c0e, roughness: 0.7, side: THREE.DoubleSide }),
    metal: new THREE.MeshStandardMaterial({ color: 0x8d9094, roughness: 0.32, metalness: 1, side: THREE.DoubleSide }),
    burnt: new THREE.MeshStandardMaterial({ color: 0x4a4340, roughness: 0.4, metalness: 0.95, side: THREE.DoubleSide }),
    tire: new THREE.MeshStandardMaterial({ color: 0x0c0c0d, roughness: 0.92 }),
    strut: new THREE.MeshStandardMaterial({ color: spec.id === 'gunship' ? 0x4a4d3c : 0xd4d6d6, roughness: 0.42, metalness: 0.15 }),
    chrome: new THREE.MeshStandardMaterial({ color: spec.id === 'gunship' ? 0x777b7c : 0xe8ebee, roughness: spec.id === 'gunship' ? 0.35 : 0.12, metalness: 1 }),
    rim: new THREE.MeshStandardMaterial({ color: 0xc2c5c7, roughness: 0.4, metalness: 0.55, side: THREE.DoubleSide }),
    lamp: new THREE.MeshStandardMaterial({ color: 0xffffff, emissive: 0xfff2d8, emissiveIntensity: 3 }),
    door: new THREE.MeshStandardMaterial({ color: { fighter1: 0xb4babe, fighter2: 0x9aa4ab, cargo: 0x6b7067, liner: 0xc9cdd0, gunship: 0x3c4031, navy: 0xb9bfc2 }[spec.id] || 0xcccccc, roughness: 0.5 }),
    glass: new THREE.MeshPhysicalMaterial({ color: 0x0a1014, roughness: 0.03, metalness: 0, clearcoat: 1, clearcoatRoughness: 0.02, transparent: true, opacity: 0.55, envMapIntensity: 1.6, side: THREE.DoubleSide }),
    suit: new THREE.MeshStandardMaterial({ color: 0x3a4030, roughness: 0.9 }),
    helm: new THREE.MeshStandardMaterial({ color: 0xd8d8d4, roughness: 0.3 }),
  };
  const mesh = (g, m, parent = root) => {
    const q = new THREE.Mesh(g, m);
    q.castShadow = true;
    q.receiveShadow = true;
    parent.add(q);
    return q;
  };
  const parts = [];
  const add = (...g) => {
    g.flat().forEach((e) => {
      parts.push(withP(e));
    });
  };
  /** משטח היגוי שמסתובב סביב ציר */
  const moving = (g, x, y, z) => {
    const p = new THREE.Group();
    p.position.set(x, y, z);
    withP(g);
    g.translate(-x, -y, -z);
    mesh(g, mat, p);
    root.add(p);
    return p;
  };
  const elev = [];
  const gear = new THREE.Group();
  root.add(gear);
  const legs = [];
  const contacts = []; // איפה הגלגלים נוגעים בקרקע [x, z]
  const rolling = []; // כל הגלגלים, כדי שיסתובבו
  const tyre = (parent, x, y, z, r, w) => {
    const t = new THREE.Group();
    t.position.set(x, y, z);
    // פרופיל של צמיג: סוליה ישרה, כתפיים וחריצים
    const h = w / 2;
    const prof = [[0.6, -h * 0.82], [0.72, -h * 0.98], [0.88, -h], [0.965, -h * 0.82], [1, -h * 0.55], [1, -h * 0.3], [0.975, -h * 0.26], [1, -h * 0.22], [1, h * 0.22], [0.975, h * 0.26], [1, h * 0.3], [1, h * 0.55], [0.965, h * 0.82], [0.88, h], [0.72, h * 0.98], [0.6, h * 0.82]];
    mesh(new THREE.LatheGeometry(prof.map(([a, b]) => new THREE.Vector2(a * r, b)), 28).rotateZ(Math.PI / 2), M.tire, t);
    for (const s of [-1, 1]) {
      mesh(new THREE.LatheGeometry([[0.62, 0.72], [0.56, 0.8], [0.5, 0.5], [0.26, 0.42], [0.2, 0.7], [0, 0.72]].map(([a, b]) => new THREE.Vector2(a * r, s * b * h)), 20).rotateZ(-Math.PI / 2), M.rim, t);
      for (let i = 0; i < 6; i += 1) mesh(new THREE.CylinderGeometry(r * 0.07, r * 0.07, 0.02, 6).rotateZ(Math.PI / 2).translate(s * h * 0.5, Math.cos(i * 1.047) * r * 0.38, Math.sin(i * 1.047) * r * 0.38), M.dark, t).castShadow = false;
    }
    parent.add(t);
    rolling.push({ t, r });
  };
  /** רגל נחיתה: x, y, z = נקודת החיבור לגוף, r = רדיוס הגלגל. האורך נקבע כך שהצמיג נוגע בדיוק בקרקע */
  const leg = (x, y, z, r, { w = 1, fold = 'z', wide = 0.62, thick: th = 0.24, door = 0, nose = false, tilt = 0.35, bogie = 0 } = {}) => {
    const p = new THREE.Group();
    p.position.set(x, y, z);
    const len = y + spec.gear - r;
    const a = Math.max(0.055, r * th);
    const low = new THREE.Group(); // החלק שנע בבולם
    p.add(low);
    mesh(new THREE.CylinderGeometry(a, a * 0.94, len * 0.56, 16).translate(0, -len * 0.27, 0), M.strut, p);
    mesh(new THREE.CylinderGeometry(a * 1.22, a * 1.22, len * 0.07, 16).translate(0, -len * 0.55, 0), M.strut, p);
    mesh(new THREE.CylinderGeometry(a * 0.64, a * 0.64, len * 0.6, 14).translate(0, -len * 0.7, 0), M.chrome, low);
    // תמוכה אלכסונית, צינור בלם ומספריים
    const dz = (nose ? 1 : -1) * len * tilt;
    const br = new THREE.CylinderGeometry(a * 0.42, a * 0.42, Math.hypot(len * 0.5, dz), 8).rotateX(-Math.atan2(dz, len * 0.5)).translate(0, -len * 0.25, dz / 2);
    mesh(br, M.strut, p);
    const back = nose ? 1 : -1;
    mesh(new THREE.BoxGeometry(a * 1.1, len * 0.2, a * 0.35).rotateX(back * 0.62).translate(0, -len * 0.64, back * a * 1.9), M.strut, p);
    mesh(new THREE.BoxGeometry(a * 1.1, len * 0.2, a * 0.35).rotateX(-back * 0.62).translate(0, -len * 0.8, back * a * 1.9), M.strut, low);
    mesh(new THREE.CylinderGeometry(a * 0.13, a * 0.13, len * 0.8, 6).translate(a * 0.9, -len * 0.45, a * 0.5), M.dark, p);
    const W = r * wide;
    const gap = W + a * 1.5;
    const zs = bogie ? [-bogie / 2, bogie / 2] : [0];
    if (bogie) mesh(new THREE.BoxGeometry(a * 1.5, a * 1.5, bogie).translate(0, -len, 0), M.strut, low);
    for (const q of zs) {
      const off = w === 1 ? 0 : gap / 2;
      mesh(new THREE.CylinderGeometry(a * 0.6, a * 0.6, w === 1 ? W + a * 2.4 : gap + W * 0.5, 10).rotateZ(Math.PI / 2).translate(0, -len, q), M.strut, low);
      if (w === 1) for (const s of [-1, 1]) mesh(new THREE.BoxGeometry(a * 0.7, r * 1.25, a * 1.3).translate(s * (W / 2 + a * 0.75), -len + r * 0.5, q), M.strut, low);
      if (w === 1) mesh(new THREE.BoxGeometry(W + a * 2.2, a * 1.1, a * 1.5).translate(0, -len + r * 1.14, q), M.strut, low);
      for (const s of w === 1 ? [0] : [-1, 1]) tyre(low, s * off, -len, q, r, W);
      contacts.push([x, z + q]);
    }
    if (nose) mesh(new THREE.CylinderGeometry(a * 0.75, a * 0.75, 0.05, 14).rotateX(Math.PI / 2).translate(0, -len * 0.42, -a * 1.35), M.lamp, p);
    if (door) {
      const s = nose ? 0 : Math.sign(x);
      const g = nose ? [[-1, 0.34], [1, 0.34]] : [[s, 0]];
      for (const [e, k] of g) mesh(new THREE.BoxGeometry(0.035, len * 0.58, door).toNonIndexed().rotateZ(nose ? e * 0.16 : s * 0.05).translate(nose ? e * (a + k) : s * (a * 1.6 + 0.02), -len * 0.29, 0), M.door, p);
    }
    p.userData = { fold, low, nose, ext: r * 0.32 };
    gear.add(p);
    legs.push(p);
  };
  const nozzle = (x, y, z, r, len, flame) => {
    const pts = [[r * 1.0, 0], [r * 1.02, len * 0.35], [r * 0.86, len], [r * 0.8, len], [r * 0.9, len * 0.4], [r * 0.82, 0]].map(([a, b]) => new THREE.Vector2(a, b));
    mesh(new THREE.LatheGeometry(pts, 30).rotateX(Math.PI / 2).translate(x, y, z), M.burnt);
    // קפלים של הנחיר
    for (let i = 0; i < 15; i += 1) mesh(new THREE.BoxGeometry(0.018, 0.02, len * 0.85).translate(0, r * 0.985, z + len * 0.52).rotateZ((i / 15) * Math.PI * 2).translate(x, y, 0), M.dark).castShadow = false;
    mesh(new THREE.CircleGeometry(r * 0.83, 24).translate(x, y, z + len * 0.05), M.dark);
    if (flame) fx.nozzles.push({ x, y, z: z + len * 0.9, r: r * 0.78 });
  };
  const canopy = (st, frames) => {
    const g = loft(smoothSt(st, 5), 32);
    const q = mesh(g, M.glass);
    q.renderOrder = 5;
    q.castShadow = false;
    for (const [z, y, w, h] of frames) mesh(new THREE.TorusGeometry(1, 0.026, 6, 24, Math.PI).scale(w, h, 1.4).translate(0, y, z), M.dark);
  };
  const pilot = (x, y, z) => {
    mesh(new THREE.SphereGeometry(0.155, 20, 14).scale(1, 1.08, 1.12).translate(x, y, z), M.helm);
    mesh(new THREE.SphereGeometry(0.158, 20, 10, 0, Math.PI * 2, 1.1, 0.85).scale(0.96, 1.05, 1.1).rotateX(0.5).translate(x, y + 0.0, z - 0.025), M.dark);
    mesh(new THREE.CapsuleGeometry(0.2, 0.3, 4, 12).translate(x, y - 0.42, z + 0.06), M.suit);
    mesh(new THREE.BoxGeometry(0.46, 1.0, 0.16).rotateX(-0.25).translate(x, y - 0.25, z + 0.3), M.dark);
  };
  const prop = (x, y, z, r, blades) => {
    const p = new THREE.Group();
    p.position.set(x, y, z);
    mesh(loft(smoothSt([[-r * 0.2, 0, 0.004, 0.004, 0.004], [-r * 0.12, 0, r * 0.065, r * 0.065, r * 0.065], [0.06, 0, r * 0.1, r * 0.1, r * 0.1]], 4), 20), M.metal, p);
    const bl = new THREE.Group();
    for (let i = 0; i < blades; i += 1) {
      const g = new THREE.BoxGeometry(r * 0.11, r, r * 0.018, 1, 8, 1);
      const a = g.attributes.position;
      for (let k = 0; k < a.count; k += 1) {
        const t = a.getY(k) / r + 0.5;
        const tw = 0.95 - t * 0.7;
        const X = a.getX(k) * (0.75 + 0.6 * Math.sin(Math.min(1, t * 1.15) * 2.6));
        const Z = a.getZ(k);
        a.setXYZ(k, X * Math.cos(tw) - Z * Math.sin(tw), a.getY(k) + r / 2, X * Math.sin(tw) + Z * Math.cos(tw));
      }
      g.computeVertexNormals();
      g.rotateZ((i / blades) * Math.PI * 2);
      mesh(g, M.dark, bl);
    }
    p.add(bl);
    root.add(p);
    fx.props.push({ group: bl, x, y, z, r });
  };

  /** רוטור של מסוק: axis = 'y' מעל הגוף, 'x' = רוטור הזנב */
  const rotor = (x, y, z, r, blades, { axis = 'y', chord = 0.5 } = {}) => {
    const p = new THREE.Group();
    p.position.set(x, y, z);
    if (axis === 'x') p.rotation.z = Math.PI / 2;
    const bl = new THREE.Group();
    mesh(new THREE.CylinderGeometry(chord * 0.5, chord * 0.62, chord * 0.5, 16), M.metal, bl);
    for (let i = 0; i < blades; i += 1) {
      const a = (i / blades) * Math.PI * 2;
      // להב שמתכופף מעט, וזרוע שמחברת אותו לראש
      const g = new THREE.BoxGeometry(r * 0.86, chord * 0.1, chord, 6, 1, 1).translate(r * 0.57, 0, 0);
      const v = g.attributes.position;
      for (let k = 0; k < v.count; k += 1) v.setY(k, v.getY(k) + (axis === 'y' ? -0.012 * r * (v.getX(k) / r) ** 2 : 0) + v.getZ(k) * 0.09);
      g.computeVertexNormals();
      mesh(g.rotateY(a), M.dark, bl);
      mesh(new THREE.BoxGeometry(r * 0.14, chord * 0.2, chord * 0.32).translate(r * 0.09, 0, 0).rotateY(a), M.metal, bl);
    }
    p.add(bl);
    root.add(p);
    fx.props.push({ group: bl, x, y, z, r, axis });
  };
  const out = {};

  BUILD_MORE[spec.id]?.({ spec, root, M, fx, add, mesh, moving, elev, leg, tyre, contacts, canopy, pilot, prop, rotor, loft, smoothSt, wing, both, out });
  if (spec.id === 'fighter1') {
    add(loft(smoothSt([[-9.1, -0.12, 0.01, 0.01, 0.01], [-8.7, -0.1, 0.13, 0.13, 0.13], [-7.8, -0.04, 0.34, 0.33, 0.33], [-6.6, 0.04, 0.52, 0.5, 0.52], [-5, 0.1, 0.62, 0.66, 0.66], [-3.2, 0.14, 0.68, 0.78, 0.72], [-1, 0.16, 0.86, 0.86, 0.74, 2.3], [2, 0.16, 1.0, 0.74, 0.74, 2.6], [5, 0.16, 0.95, 0.56, 0.66, 2.6], [8, 0.15, 0.3, 0.2, 0.3, 2]])));
    for (const s of [-1, 1]) {
      add(loft(smoothSt([[-2.3, -0.12, 0.42, 0.5, 0.52, 4.5], [-1.2, -0.12, 0.5, 0.56, 0.58, 4], [1, -0.08, 0.62, 0.66, 0.66, 3], [4.5, 0.02, 0.7, 0.7, 0.7, 2.2], [8.1, 0.05, 0.66, 0.66, 0.66, 2]], 4), 32, s * 0.98));
      mesh(new THREE.PlaneGeometry(0.74, 0.92).translate(s * 0.98, -0.12, -2.27), M.dark).rotation.y = 0;
      nozzle(s * 0.98, 0.05, 8.1, 0.64, 1.15, true);
      fx.tips.push([s * 6.25, 0.16, 4.3]);
    }
    add(both([[0.5, 0.24, -5.4, 9.6, 0.012], [0.9, 0.22, -4.0, 8.4, 0.02], [1.35, 0.2, -1.7, 6.2, 0.045]]));
    add(both([[1.0, 0.18, -1.1, 5.4, 0.05], [3.6, 0.16, 0.75, 3.5, 0.045], [6.25, 0.13, 2.55, 1.75, 0.04]]));
    for (const mirror of [false, true]) {
      const s = mirror ? -1 : 1;
      elev.push(moving(wing([[1.55, 0.02, 6.0, 2.9, 0.045], [4.25, -0.06, 7.95, 1.35, 0.035]], { mirror }), s * 1.5, 0, 7.6));
      add(wing([[1.35, 0.55, 3.4, 3.3, 0.05], [1.85, 2.1, 4.75, 2.3, 0.045], [2.25, 3.35, 5.85, 1.45, 0.04]], { fin: true, mirror }));
      // מיכל קטן בקצה הכנף
      add(loft(smoothSt([[1.7, 0.13, 0.01, 0.01, 0.01], [2.1, 0.13, 0.07, 0.07, 0.07], [4.4, 0.13, 0.07, 0.07, 0.07], [4.7, 0.13, 0.03, 0.03, 0.03]], 2), 12, s * 6.28));
    }
    canopy([[-6.55, 0.5, 0.02, 0.02, 0.02], [-5.9, 0.52, 0.34, 0.34, 0.1], [-4.7, 0.56, 0.44, 0.66, 0.1], [-3.4, 0.62, 0.44, 0.62, 0.1], [-1.9, 0.72, 0.28, 0.3, 0.1], [-1.2, 0.85, 0.05, 0.04, 0.04]], [[-5.55, 0.52, 0.4, 0.47], [-3.3, 0.6, 0.45, 0.62]]);
    pilot(0, 0.93, -4.55);
    leg(0, -0.42, -4.7, 0.34, { w: 2, nose: true, door: 1.3 });
    leg(1.5, -0.3, 2.0, 0.48, { door: 1.5 });
    leg(-1.5, -0.3, 2.0, 0.48, { door: 1.5 });
  }
  if (spec.id === 'fighter2') {
    add(loft(smoothSt([[-7.45, -0.05, 0.01, 0.01, 0.01], [-7, -0.03, 0.14, 0.14, 0.14], [-5.9, 0.03, 0.37, 0.36, 0.36], [-4.4, 0.08, 0.52, 0.56, 0.54], [-2.6, 0.12, 0.62, 0.7, 0.62], [0, 0.12, 0.8, 0.82, 0.72, 2.3], [3, 0.12, 0.8, 0.78, 0.74, 2.2], [6.4, 0.12, 0.62, 0.62, 0.62, 2]])));
    add(loft(smoothSt([[-3.1, -0.62, 0.5, 0.24, 0.34, 3.6], [-2, -0.6, 0.6, 0.4, 0.42, 3.2], [0.5, -0.45, 0.68, 0.5, 0.48, 2.6], [3.5, -0.2, 0.6, 0.4, 0.45, 2.2]], 4), 32));
    mesh(new THREE.PlaneGeometry(0.9, 0.48).translate(0, -0.66, -3.08), M.dark);
    nozzle(0, 0.12, 6.35, 0.62, 1.1, true);
    add(both([[0.55, 0.02, -2.2, 8.1, 0.045], [1.4, 0.0, -0.75, 6.5, 0.045], [3.2, -0.03, 2.35, 3.2, 0.04], [4.55, -0.05, 4.55, 1.05, 0.035]]));
    for (const mirror of [false, true]) {
      const s = mirror ? -1 : 1;
      elev.push(moving(wing([[0.55, 0.42, -3.75, 1.75, 0.05], [2.35, 0.52, -2.55, 0.65, 0.04]], { mirror }), s * 0.55, 0.42, -2.9));
      fx.tips.push([s * 4.55, -0.05, 5.6]);
      add(loft(smoothSt([[3.4, -0.05, 0.01, 0.01, 0.01], [3.8, -0.05, 0.06, 0.06, 0.06], [5.8, -0.05, 0.06, 0.06, 0.06]], 2), 12, s * 4.58));
    }
    elev.front = true;
    add(wing([[0, 0.7, 1.6, 5.0, 0.045], [0, 2.0, 3.35, 3.35, 0.045], [0, 3.55, 5.35, 1.55, 0.035]], { fin: true }));
    canopy([[-5.45, 0.42, 0.02, 0.02, 0.02], [-4.9, 0.44, 0.31, 0.33, 0.1], [-3.8, 0.5, 0.41, 0.62, 0.1], [-2.7, 0.58, 0.4, 0.56, 0.1], [-1.3, 0.7, 0.26, 0.26, 0.1], [-0.5, 0.82, 0.05, 0.04, 0.04]], [[-4.55, 0.45, 0.37, 0.45]]);
    pilot(0, 0.86, -3.5);
    leg(0, -0.85, -1.7, 0.32, { nose: true, door: 1 });
    leg(1.45, -0.12, 1.9, 0.44, { door: 1.35 });
    leg(-1.45, -0.12, 1.9, 0.44, { door: 1.35 });
  }
  if (spec.id === 'light') {
    add(loft(smoothSt([[-3.95, -0.02, 0.2, 0.2, 0.2, 2.4], [-3.7, -0.02, 0.44, 0.34, 0.4, 2.8], [-2.8, -0.03, 0.53, 0.38, 0.5, 3], [-1.95, -0.02, 0.56, 0.44, 0.55, 3.2], [-1.1, 0.0, 0.57, 0.9, 0.58, 3.4], [0, 0, 0.57, 0.93, 0.58, 3.4], [1.1, 0.02, 0.53, 0.86, 0.52, 3], [2.0, 0.08, 0.36, 0.5, 0.36, 2.5], [3.3, 0.16, 0.18, 0.24, 0.2, 2.2], [4.15, 0.2, 0.06, 0.14, 0.12, 2]])));
    const w = [[0, 0.95, -0.95, 1.62, 0.13], [2.6, 0.98, -0.95, 1.62, 0.13], [5.3, 1.04, -0.82, 1.15, 0.12], [5.5, 1.06, -0.62, 0.7, 0.08]];
    add(both(w, { camber: 0.022 }));
    for (const s of [-1, 1]) {
      const strut = new THREE.CylinderGeometry(0.035, 0.035, 2.35, 8).scale(1, 1, 2.2);
      const q = mesh(strut, M.strut);
      q.position.set(s * 1.55, 0.24, -0.3);
      q.rotation.z = s * -0.92;
      elev.push(moving(wing([[0.06, 0.24, 3.15, 1.1, 0.08], [1.7, 0.24, 3.4, 0.72, 0.07]], { mirror: s < 0 }), 0, 0.24, 3.5));
      fx.tips.push([s * 5.5, 1.06, 0.1]);
      const f = new THREE.Group();
      f.position.set(s * 0.5, -0.45, 0.25);
      mesh(new THREE.BoxGeometry(1.0, 0.05, 0.16).translate(0.5, 0, 0).rotateZ(-0.62), M.strut, f);
      tyre(f, 0.86, -0.55, 0, 0.25, 0.17);
      mesh(loft(smoothSt([[-0.42, -0.5, 0.01, 0.01, 0.01], [-0.2, -0.48, 0.1, 0.13, 0.1], [0.1, -0.48, 0.1, 0.12, 0.08], [0.5, -0.46, 0.01, 0.01, 0.01]], 3), 14, 0.86), M.helm, f);
      f.scale.x = s;
      root.add(f);
    }
    mesh(new THREE.CylinderGeometry(0.035, 0.035, 0.7, 8).translate(0, -0.72, -3.0), M.strut);
    tyre(root, 0, -spec.gear + 0.23, -3.0, 0.23, 0.15);
    contacts.push([1.36, 0.25], [-1.36, 0.25], [0, -3]);
    add(wing([[0, 0.28, 2.4, 1.75, 0.07], [0, 0.75, 2.95, 1.22, 0.08], [0, 1.6, 3.5, 0.78, 0.08]], { fin: true }));
    mesh(new THREE.BoxGeometry(0.22, 0.1, 0.03).translate(0.24, 0.05, -3.93), M.dark);
    mesh(new THREE.BoxGeometry(0.22, 0.1, 0.03).translate(-0.24, 0.05, -3.93), M.dark);
    prop(0, -0.02, -4.05, 0.98, 2);
  }
  if (spec.id === 'cargo') {
    add(loft(smoothSt([[-15, -0.55, 0.12, 0.1, 0.1], [-14.6, -0.5, 0.75, 0.62, 0.62], [-13.6, -0.25, 1.4, 1.35, 1.2], [-12.2, 0, 1.85, 2.0, 1.65], [-10.6, 0.05, 2.05, 2.15, 1.85, 2.1], [-4, 0.05, 2.1, 2.15, 1.9, 2.15], [4, 0.05, 2.1, 2.15, 1.9, 2.15], [7, 0.35, 1.95, 1.85, 1.75, 2.1], [10.5, 0.95, 1.35, 1.2, 1.15], [13.5, 1.4, 0.7, 0.68, 0.6], [15, 1.6, 0.2, 0.2, 0.2]])));
    add(both([[0, 2.0, -3.6, 4.9, 0.16], [6.5, 2.08, -3.6, 4.9, 0.15], [19.6, 2.3, -2.7, 2.6, 0.12], [20.2, 2.32, -2.2, 1.5, 0.08]], { camber: 0.02 }));
    for (const s of [-1, 1]) {
      for (const [x, z] of [[5.1, -6.0], [10.3, -5.6]]) {
        add(loft(smoothSt([[z, 1.72, 0.42, 0.42, 0.42], [z + 0.5, 1.7, 0.55, 0.55, 0.62], [z + 2.2, 1.72, 0.6, 0.62, 0.72], [z + 4.6, 1.85, 0.48, 0.5, 0.55], [z + 6.4, 2.0, 0.12, 0.14, 0.14]], 4), 24, s * x));
        mesh(new THREE.BoxGeometry(0.6, 0.22, 0.05).translate(s * x, 1.2, z + 0.22), M.dark);
        prop(s * x, 1.72, z - 0.05, 2.05, 6);
      }
      // בליטת גלגלי הנסיעה
      add(loft(smoothSt([[-4.4, -1.25, 0.02, 0.02, 0.02], [-3.2, -1.2, 0.5, 0.62, 0.55, 2.4], [2.2, -1.2, 0.55, 0.65, 0.55, 2.4], [4.4, -1.1, 0.02, 0.02, 0.02]], 5), 24, s * 1.95));
      leg(s * 1.95, -1.1, -1.2, 0.66, { fold: 'y', wide: 0.7 });
      leg(s * 1.95, -1.1, 0.75, 0.66, { fold: 'y', wide: 0.7 });
      elev.push(moving(wing([[0.2, 1.75, 10.8, 3.4, 0.11], [7.9, 1.85, 11.7, 1.9, 0.09]], { mirror: s < 0 }), 0, 1.75, 12.6));
      fx.tips.push([s * 20.2, 2.32, -0.6]);
    }
    leg(0, -1.3, -11.2, 0.5, { w: 2, nose: true, door: 1.5 });
    add(wing([[0, 1.4, 7.0, 7.4, 0.06], [0, 3.0, 9.0, 5.2, 0.1], [0, 8.6, 11.4, 2.7, 0.1]], { fin: true }));
  }
  if (spec.id === 'liner') {
    add(loft(smoothSt([[-19.3, -0.6, 0.05, 0.05, 0.05], [-18.9, -0.55, 0.62, 0.55, 0.52], [-17.9, -0.3, 1.18, 1.12, 1.0], [-16.4, -0.05, 1.62, 1.68, 1.55], [-14.4, 0, 1.9, 1.96, 1.9], [-12, 0, 1.96, 1.98, 1.98], [4, 0, 1.96, 1.98, 1.98], [9.5, 0.15, 1.86, 1.86, 1.75], [14, 0.72, 1.3, 1.28, 1.15], [17.6, 1.15, 0.62, 0.66, 0.58], [19.3, 1.35, 0.16, 0.2, 0.2]]), 48));
    add(loft(smoothSt([[-5.6, -1.35, 0.1, 0.1, 0.1], [-3.8, -1.3, 1.9, 0.9, 0.85, 2.4], [2.6, -1.3, 2.0, 0.9, 0.9, 2.4], [6.2, -1.1, 0.1, 0.1, 0.1]], 5), 36));
    add(both([[1.2, -1.15, -5.6, 8.2, 0.13], [5.9, -0.72, -2.35, 4.6, 0.115], [16.6, 0.3, 4.2, 1.75, 0.1], [17.3, 0.62, 4.85, 1.35, 0.09], [17.65, 1.5, 5.7, 1.0, 0.08], [17.8, 2.6, 6.7, 0.55, 0.08]], { camber: 0.016 }));
    for (const s of [-1, 1]) {
      const x = s * 5.75;
      const pts = [[0.72, 0.42], [0.98, 0.05], [1.05, 0], [1.13, 0.12], [1.2, 0.9], [1.16, 2.2], [0.98, 3.4], [0.93, 3.42], [0.9, 2.6]].map(([a, b]) => new THREE.Vector2(a, b));
      add(new THREE.LatheGeometry(pts, 44).rotateX(Math.PI / 2).translate(x, -1.72, -5.2).toNonIndexed());
      add(loft(smoothSt([[-3.0, -1.72, 0.62, 0.62, 0.62], [-1.5, -1.72, 0.55, 0.55, 0.55], [-0.6, -1.72, 0.36, 0.36, 0.36]], 3), 28, x));
      mesh(new THREE.ConeGeometry(0.26, 0.9, 20).rotateX(Math.PI / 2).translate(x, -1.72, -1.5), M.burnt);
      add(wing([[x, -0.75, -4.3, 4.3, 0.09], [x, -0.2, -2.7, 3.4, 0.09]], { fin: true }));
      // מניפה
      const fan = new THREE.Group();
      fan.position.set(x, -1.72, -4.72);
      mesh(new THREE.CircleGeometry(0.95, 40).rotateY(Math.PI).translate(0, 0, 0.12), M.dark, fan);
      const bl = new THREE.Group();
      for (let i = 0; i < 20; i += 1) mesh(new THREE.BoxGeometry(0.17, 0.72, 0.012).rotateY(0.7).translate(0, 0.56, 0).rotateZ((i / 20) * Math.PI * 2), M.metal, bl).castShadow = false;
      mesh(new THREE.ConeGeometry(0.26, 0.5, 24).rotateX(-Math.PI / 2).translate(0, 0, -0.16), M.dark, bl);
      fan.add(bl);
      root.add(fan);
      fx.props.push({ group: bl, fan: true });
      elev.push(moving(wing([[0.5, 1.05, 14.6, 3.5, 0.1], [6.2, 1.55, 17.9, 1.35, 0.09]], { mirror: s < 0 }), 0, 1.1, 16.6));
      fx.tips.push([s * 17.75, 2.3, 6.9]);
      leg(s * 3.6, -1.0, 1.2, 0.6, { w: 2, fold: 'x', door: 1.1 });
    }
    leg(0, -1.7, -14, 0.42, { w: 2, nose: true, door: 1.7 });
    add(wing([[0, 1.5, 8.2, 8.6, 0.05], [0, 2.7, 11.6, 5.6, 0.1], [0, 8.4, 16.1, 2.3, 0.09]], { fin: true }));
  }
  const body = mergeGeometries(parts.map((g) => {
    for (const k of Object.keys(g.attributes)) if (!['position', 'normal', 'aP'].includes(k)) g.deleteAttribute(k);
    return g;
  }));
  const main = mesh(body, mat);
  main.name = 'body';
  const tip = fx.tips;
  if (tip.length === 2) fx.lights.push({ p: tip[1] || tip[0], c: [0.1, 1, 0.25] }, { p: tip[0], c: [1, 0.08, 0.05] });
  // ירוק מימין, אדום משמאל
  fx.lights.forEach((l) => {
    l.c = l.p[0] > 0 ? [0.1, 1, 0.3] : [1, 0.06, 0.04];
  });
  fx.lights.push({ p: [0, spec.id === 'liner' ? -2.2 : -0.75, 0], c: [1, 0.05, 0.03], blink: true });

  let spin = 0;
  let press = 0; // כמה הבולמים לחוצים
  let was = 0;
  return {
    root, fx, body: main, mat: M, contacts, ...out,
    update(s, ctl, dt) {
      const rpm = 14 + 60 * s.throttle;
      spin += dt * rpm;
      for (const p of fx.props) {
        if (p.axis) p.group.rotation.y = -s.time * (p.axis === 'x' ? 37 : 29); // הרוטור תמיד באותה מהירות
        else p.group.rotation.z = p.fan ? spin * 0.7 : spin;
      }
      if (out.gun) out.gun.rotation.y += ((s.gunAim || 0) - out.gun.rotation.y) * (1 - Math.exp(-dt * 8));
      elev.forEach((e, i) => {
        const side = i % 2 ? -1 : 1;
        const t = (elev.front ? 1 : -1) * ctl.pitch * 0.3 - (spec.nmax > 5 ? side * ctl.roll * 0.14 : 0);
        e.rotation.x += (t - e.rotation.x) * (1 - Math.exp(-dt * 9));
      });
      gear.visible = s.gear > 0.02;
      // הבולמים נפתחים באוויר, נלחצים בנגיעה וחוזרים; גלגל האף פונה עם ההגה
      const hit = s.onGround ? 1 + Math.min(1, Math.max(0, -was) / 4) : 0;
      press += (hit - press) * (1 - Math.exp(-dt * (s.onGround ? 14 : 5)));
      if (s.onGround) was *= Math.exp(-dt * 5);
      else was = s.vy;
      const v = s.onGround ? s.speed : 0;
      for (const w of rolling) w.t.rotation.x -= (v * dt) / w.r;
      const steer = s.onGround ? Math.max(-1, Math.min(1, ctl.roll + ctl.yaw)) * -0.6 * Math.max(0.05, 1 - s.speed / 25) : 0;
      for (const l of legs) {
        const a = (1 - s.gear) * 1.55;
        l.userData.low.position.y = -(1 - Math.min(1, press)) * l.userData.ext;
        l.userData.low.rotation.y = l.userData.nose ? steer : 0;
        l.rotation.set(l.userData.fold === 'z' ? a : 0, 0, l.userData.fold === 'x' ? Math.sign(l.position.x) * -a : 0);
        l.scale.y = l.userData.fold === 'y' ? Math.max(0.05, s.gear) : 1;
      }
    },
    dispose() {
      root.traverse((o) => {
        o.geometry?.dispose();
      });
      Object.values(M).forEach((m) => {
        m.dispose();
      });
    },
  };
}
