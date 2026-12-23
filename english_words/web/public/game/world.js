// העיר בתלת־ממד: כבישים, בניינים, ים, עצי דקל, פנסים ושלטים. הפרטים הקטנים מחושבים בכרטיס המסך –
// ולכן נשארים חדים בכל רזולוציה, גם ב-4K
import * as THREE from './lib/three.js';
import { PITCH, HALF, EDGE, CURB, ROADS, seeded, STREETS_X, STREETS_Z } from './city.js';

const NOISE = `
float h21(vec2 p){ p = fract(p * vec2(123.34, 456.21)); p += dot(p, p + 45.32); return fract(p.x * p.y); }
float vn(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.-2.*f); return mix(mix(h21(i),h21(i+vec2(1,0)),f.x), mix(h21(i+vec2(0,1)),h21(i+vec2(1,1)),f.x), f.y); }
float fb(vec2 p){ return vn(p)*.5 + vn(p*2.03)*.25 + vn(p*4.1)*.125 + vn(p*8.3)*.0625; }
`;

const v3 = (x, y, z) => new THREE.Vector3(x, y, z);

// חומר רגיל של Three.js עם תוספת קוד משלנו
function patched(params, { uniforms = {}, vertPars = '', vert = '', pars = '', color = '', rough = '', metal = '', normal = '', emissive = '' }, Mat = THREE.MeshStandardMaterial) {
  const m = new Mat(params);
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, uniforms);
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${vertPars}`)
      .replace('#include <project_vertex>', `#include <project_vertex>\n vec4 wp_ = vec4(transformed, 1.);\n#ifdef USE_INSTANCING\n wp_ = instanceMatrix * wp_;\n#endif\n vW = (modelMatrix * wp_).xyz;\n${vert}`);
    s.fragmentShader = s.fragmentShader.replace('#include <common>', `#include <common>\nvarying vec3 vW;\n${NOISE}\n${pars}`)
      .replace('#include <color_fragment>', `#include <color_fragment>\n${color}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
      .replace('#include <metalnessmap_fragment>', `#include <metalnessmap_fragment>\n${metal}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${emissive}`);
  };
  m.customProgramCacheKey = () => color + rough + metal + normal + emissive + vert;
  return m;
}

function box(w, h, d, x, y, z) {
  const g = new THREE.BoxGeometry(w, h, d);
  g.translate(x, y, z);
  return g;
}

// הרבה עותקים של אותו גוף. grid = מחלקים לאזורים, כדי לצייר רק את מה שבשדה הראייה
function instanced(geo, mat, list, { cast = true, receive = true, colors, grid = 0, far = 0, shared } = {}) {
  if (grid) {
    const cells = new Map(), g = new THREE.Group();
    for (const t of list) { const k = `${Math.floor(t.x / grid)},${Math.floor(t.z / grid)}`; if (!cells.has(k)) cells.set(k, []); cells.get(k).push(t); }
    for (const part of cells.values()) {
      const m = instanced(geo, mat, part, { cast, receive });
      g.add(m);
      // far = מאיזה מרחק לא מציירים את האזור בכלל
      if (far) shared.cull.push({ m, c: m.boundingSphere.center, d: far + m.boundingSphere.radius });
    }
    return g;
  }
  const m = new THREE.InstancedMesh(geo, mat, list.length);
  const o = new THREE.Object3D();
  list.forEach((t, i) => {
    o.position.set(t.x, t.y || 0, t.z);
    o.rotation.set(t.rx || 0, t.r || 0, t.rz || 0);
    const s = t.s ?? 1;
    o.scale.set(t.sx ?? s, t.sy ?? s, t.sz ?? s);
    o.updateMatrix();
    m.setMatrixAt(i, o.matrix);
    if (colors) m.setColorAt(i, colors[i]);
  });
  m.castShadow = cast;
  m.receiveShadow = receive;
  m.computeBoundingSphere();
  return m;
}

// ---- כביש ----
function makeRoads(scene, shared) {
  const mat = patched({ roughness: 0.9, metalness: 0 }, {
    uniforms: { uNight: shared.uNight, uWet: shared.uWet, uMirror: shared.uMirror, uMirrorOn: shared.uMirrorOn, uMirrorM: shared.uMirrorM },
    vertPars: 'uniform mat4 uMirrorM; varying vec4 vMir;',
    vert: 'vMir = uMirrorM * vec4(vW, 1.);',
    pars: `
uniform float uNight, uWet, uMirrorOn; uniform sampler2D uMirror; varying vec4 vMir;
float puddle, paintK;
float band(float v, float c, float w){ float a = fwidth(v) + .004; return smoothstep(w + a, w - a, abs(v - c)); }`,
    color: `
{
  vec2 P = vW.xz;
  vec2 g = abs(fract(P / ${PITCH}. + .5) - .5) * ${PITCH}.;
  bool vert_ = g.x < ${HALF}. , hor_ = g.y < ${HALF}.;
  bool cross_ = vert_ && hor_;
  // בכביש אנכי: a = מרחק מהאמצע, l = לאורך
  float a = vert_ && !cross_ ? g.x : g.y;
  float l = vert_ && !cross_ ? P.y : P.x;
  float n2 = vert_ && !cross_ ? g.y : g.x;
  float big = fb(P * .13), fine = vn(P * 9.) * .5 + vn(P * 31.) * .5;
  float near_ = clamp(1. - fwidth(P.x) * 14., 0., 1.);
  vec3 c = vec3(.052, .053, .057) * (.75 + big * .7) * mix(1., .72 + fine * .56, near_);
  float patch_ = smoothstep(.62, .66, vn(P * vec2(.09, .11) + 7.));
  c *= mix(1., .78, patch_);
  float crack = smoothstep(.035, .0, abs(vn(P * .55 + fb(P) * 2.) - .5)) * step(.52, vn(P * .06)) * near_;
  c *= 1. - crack * .55;
  float lane = min(abs(a - 1.4), min(abs(a - 3.1), min(abs(a - 5.9), abs(a - 7.6))));
  c *= 1. - .22 * smoothstep(.55, .0, lane) * (cross_ ? 0. : 1.);
  // סימונים
  float w = 0., y = 0.;
  if (!cross_) {
    float open_ = smoothstep(14.6, 14.7, n2);
    y = band(a, .2, .07) * open_;
    w = band(a, 4.5, .075) * step(fract(l / 9.), .38) * open_;
    w = max(w, band(a, 8.55, .07) * open_);
    w = max(w, band(n2, 14.1, .28) * step(a, 8.6) );
    w = max(w, band(n2, 11.3, 1.5) * step(.5, fract(a / 1.15 + .25)) * step(a, 8.4));
  }
  float wear = smoothstep(.2, .55, vn(P * 3.1) * .6 + big * .7);
  paintK = max(w, y) * mix(.45, .95, wear);
  c = mix(c, w > y ? vec3(.68) : vec3(.72, .42, .04), paintK);
  // אבן שפה מלוכלכת ליד המדרכה
  if (!cross_) c *= 1. - .4 * smoothstep(7.9, 9., a);
  puddle = smoothstep(.5, .72, fb(P * .085 + 3.) + (a > 7.6 && !cross_ ? .1 : 0.)) * uWet;
  c *= mix(1., .62, max(puddle, uWet * .35));
  diffuseColor.rgb = c;
}`,
    rough: 'roughnessFactor = mix(mix(.86, .4, uWet * .85), .05, puddle); roughnessFactor = mix(roughnessFactor, roughnessFactor*.8, paintK);',
    normal: `
{
  float k = clamp(1. - fwidth(vW.x) * 10., 0., 1.) * (1. - puddle);
  vec2 P = vW.xz * 7.; float e = .35;
  vec2 gr = vec2(vn(P + vec2(e, 0.)) - vn(P - vec2(e, 0.)), vn(P + vec2(0., e)) - vn(P - vec2(0., e)));
  normal = normalize(normal + (viewMatrix * vec4(-gr.x, 0., -gr.y, 0.)).xyz * .16 * k);
}`,
    emissive: `
{
  // אור הפנסים על הכביש (הפנסים עומדים כל 30 מטר, משני הצדדים)
  vec2 P = vW.xz; vec2 g = abs(fract(P / ${PITCH}. + .5) - .5) * ${PITCH}.;
  vec2 s = vec2(g.x < ${HALF}. ? g.x : g.y, g.x < ${HALF}. ? P.y : P.x);
  float q = abs(fract(s.y / 30.) - .5) * 30.;
  float pool = exp(-(pow(s.x - 6., 2.) + q * q) * .022);
  totalEmissiveRadiance += vec3(1., .62, .28) * diffuseColor.rgb * pool * uNight * uNight * mix(4., 1.6, paintK);
  if (uMirrorOn > .5) {
    vec2 uv = vMir.xy / vMir.w; float wob = mix(.022, .003, puddle);
    uv += (vec2(vn(P * 5.), vn(P * 5. + 9.)) - .5) * wob;
    vec3 r = texture2D(uMirror, uv).rgb;
    if (puddle < .9) r = (r + texture2D(uMirror, uv + vec2(0., .012)).rgb + texture2D(uMirror, uv - vec2(0., .012)).rgb + texture2D(uMirror, uv + vec2(0., .03)).rgb) * .25;
    float fr = pow(1. - max(dot(normalize(vViewPosition), normal), 0.), 4.);
    totalEmissiveRadiance += min(r, vec3(6.)) * mix(.06, .9, fr) * mix(.32, 1., puddle) * uWet;
  }
}`,
  });
  const size = (EDGE + HALF) * 2;
  const mesh = new THREE.Mesh(new THREE.PlaneGeometry(size, size).rotateX(-Math.PI / 2), mat);
  mesh.receiveShadow = true;
  scene.add(mesh);
  return mesh;
}

// ---- מדרכות (לוח לכל גוש) ----
function makeSidewalks(scene, shared, parks) {
  const mat = patched({ roughness: 0.85 }, {
    uniforms: { uNight: shared.uNight, uWet: shared.uWet },
    pars: 'uniform float uNight, uWet; float wetS;',
    color: `
{
  vec2 P = vW.xz; float k = clamp(1. - fwidth(P.x) * 5., 0., 1.);
  vec2 t = P / 1.5; vec2 f = abs(fract(t) - .5); float e = fwidth(t.x) + .012;
  float joint = smoothstep(.5 - e, .5, max(f.x, f.y));
  vec3 c = mix(vec3(.30, .285, .27), vec3(.36, .33, .30), h21(floor(t)));
  c *= .72 + fb(P * .5) * .6; c *= mix(1., .82 + vn(P * 24.) * .36, k); c = mix(c, c * .42, joint * k);
  vec2 g = abs(fract(P / ${PITCH}. + .5) - .5) * ${PITCH}.; float ed = min(g.x, g.y);
  c = mix(c, vec3(.42, .41, .4) * (.8 + vn(P * 3.) * .3), smoothstep(${HALF}.36, ${HALF}.3, ed));
  c *= mix(1., .55, smoothstep(13.2, 14.2, ed) * .5);
  wetS = smoothstep(.5, .75, fb(P * .15)) * uWet; c *= 1. - .35 * wetS - .2 * uWet;
  diffuseColor.rgb = c;
}`,
    rough: 'roughnessFactor = mix(mix(.88, .55, uWet), .12, wetS * .8);',
    emissive: `
{
  vec2 P = vW.xz; vec2 g = abs(fract(P / ${PITCH}. + .5) - .5) * ${PITCH}.;
  vec2 s = g.x < g.y ? vec2(g.x, P.y) : vec2(g.y, P.x); float q = abs(fract(s.y / 30.) - .5) * 30.;
  totalEmissiveRadiance += vec3(1., .62, .28) * diffuseColor.rgb * exp(-(pow(s.x - 7.5, 2.) + q * q) * .024) * uNight * uNight * 2.6;
}`,
  });
  const S = PITCH - HALF * 2;
  const list = [];
  for (let i = -4; i <= 4; i++) for (let j = -4; j <= 4; j++) if (i > -4) list.push({ x: (i + 0.5) * PITCH, z: (j + 0.5) * PITCH, sx: S, sy: 1, sz: S });
  const m = instanced(box(1, 1, 1, 0, CURB - 0.5, 0), mat, list, { cast: false });
  scene.add(m);

  // דשא לפארקים
  const grass = patched({ roughness: 0.95 }, {
    color: `{ vec2 P = vW.xz; float k = clamp(1. - fwidth(P.x) * 6., 0., 1.); vec3 c = mix(vec3(.035,.09,.018), vec3(.10,.17,.035), fb(P * .35)); c *= mix(1., .55 + vn(P * vec2(26., 19.)) * .9, k);
      vec2 q = fract(P / ${PITCH}.) - .5; q *= ${PITCH}.; float path = smoothstep(2.1, 1.9, min(abs(q.x), abs(q.y))); float ring = smoothstep(1.4, 1.2, abs(length(q) - 13.));
      c = mix(c, vec3(.42,.33,.23) * (.75 + vn(P * 12.) * .4), max(path, ring)); diffuseColor.rgb = c; }`,
  });
  if (parks.length) scene.add(instanced(box(1, 0.1, 1, 0, CURB, 0), grass, parks.map((p) => ({ x: p.x, z: p.z, sx: p.size, sy: 1, sz: p.size })), { cast: false }));
}

// ---- בניינים ----
const FACADE = {
  vertPars: 'attribute vec4 aInfo; attribute vec3 aDim; varying vec3 vL; flat varying vec3 vN0, vDim; flat varying vec4 vInfo;',
  vert: 'vL = position * aDim; vN0 = normal; vDim = aDim; vInfo = aInfo;',
  pars: `
uniform float uNight, uTime; varying vec3 vL; flat varying vec3 vN0, vDim; flat varying vec4 vInfo;
float glassK; vec3 room; 
vec3 hue(float t){ return .55 + .45 * cos(6.2831 * (t + vec3(0., .33, .67))); }`,
  color: `
{
  glassK = 0.; room = vec3(0.);
  float seed = vInfo.x, type = vInfo.y;
  vec3 base = diffuseColor.rgb;
  float grime = fb(vec2(vL.x + vL.z, vL.y * .35) * .4 + seed * 50.);
  base *= .74 + grime * .5;
  if (abs(vN0.y) < .5) {
    bool sx = abs(vN0.x) > .5;
    float half_ = (sx ? vDim.z : vDim.x) * .5, u = sx ? vL.z : vL.x, v = vL.y;
    float fh = type > 2.5 ? 4.6 : 3.4, ww = type < .5 ? 3.1 : type < 1.5 ? 1.75 : type < 2.5 ? 4.4 : 5.2;
    float cols = max(1., floor((half_ * 2. - 1.) / ww)); ww = (half_ * 2. - 1.) / cols;
    vec2 cell = vec2((u + half_ - .5) / ww, v / fh), id = floor(cell), f = fract(cell);
    vec2 aa = fwidth(cell) + .0015; float fade = clamp(1.25 - max(aa.x, aa.y) * 2.2, 0., 1.);
    vec2 lo = type < .5 ? vec2(.2, .24) : type < 1.5 ? vec2(.035, .05) : type < 2.5 ? vec2(.02, .3) : vec2(.05, .08);
    vec2 hi = type < .5 ? vec2(.8, .84) : type < 1.5 ? vec2(.965, .97) : type < 2.5 ? vec2(.98, .9) : vec2(.95, .78);
    vec2 e = smoothstep(lo - aa, lo + aa, f) * smoothstep(hi + aa, hi - aa, f);
    float in_ = e.x * e.y * step(abs(u), half_ - .5) * step(id.y * fh + fh, vDim.y + .3);
    float cover = (hi.x - lo.x) * (hi.y - lo.y);
    // מסגרת בהירה סביב החלון ופס בין קומות
    vec2 lo2 = lo - .035, hi2 = hi + .035; vec2 e2 = smoothstep(lo2 - aa, lo2 + aa, f) * smoothstep(hi2 + aa, hi2 - aa, f);
    if (type < .5) base = mix(base, base * 1.5 + .05, (e2.x * e2.y - in_) * fade);
    base *= 1. - .38 * smoothstep(aa.y + .02, 0., abs(f.y - .02)) * fade;
    // חדר אמיתי מאחורי הזכוכית: קרן מהעין אל קירות החדר
    vec3 dir = normalize(vW - cameraPosition);
    vec3 r = vec3(dir.x * (sx ? 0. : 1.) + dir.z * (sx ? 1. : 0.), dir.y, -(sx ? dir.x * vN0.x : dir.z * vN0.z));
    r.z = max(r.z, .05);
    vec3 size = vec3(ww, fh, type > 2.5 ? 6. : 4.2); vec3 p = vec3(f * size.xy, 0.);
    vec3 t3 = (step(0., r) * size - p) / mix(vec3(1e-4), r, step(vec3(1e-4), abs(r))); float t = min(t3.x, min(t3.y, t3.z)); bool backW = t3.z <= t3.x && t3.z <= t3.y, flatW = !backW && t3.y <= t3.x;
    vec3 hit = (p + r * t) / size;
    float rnd = h21(id + seed * 91. + (sx ? 17. : 0.) + (vN0.x + vN0.z) * 5.), rnd2 = h21(id * 1.7 + seed * 33.);
    vec3 wall = mix(vec3(.75, .62, .47), hue(rnd2) , .35);
    vec3 rc = backW ? wall * (.55 + .45 * step(.35, hit.y)) : flatW ? (r.y > 0. ? vec3(.95) : vec3(.3, .2, .13)) : wall * .72;
    if (backW) { vec2 q = hit.xy - vec2(.2 + rnd * .5, .0); rc = mix(rc, hue(rnd * 3.) * .35, step(abs(q.x), .13) * step(q.y, .42)); rc = mix(rc, hue(rnd2 * 5.), step(abs(hit.x - .3 - rnd2 * .4), .1) * step(abs(hit.y - .62), .1)); }
    // חנות: מדפים עם מוצרים צבעוניים
    if (type > 2.5 && backW && hit.y > .1 && hit.y < .74) { vec2 sh = vec2(hit.x * 9., (hit.y - .1) * 6.25), si = floor(sh), sf = fract(sh); float r3 = h21(si + floor(rnd * 90.)); rc = wall * .32; rc = mix(rc, hue(r3 + rnd) * (.5 + r3 * .5), step(abs(sf.x - .5), .22 + r3 * .2) * step(.1, sf.y) * step(sf.y, .4 + r3 * .45)); rc = mix(rc, vec3(.5, .36, .22), step(sf.y, .1)); }
    rc *= 1.15 - hit.z * .55;
    float on = step(rnd, type > 2.5 ? .92 : mix(.05, .46, uNight));
    vec3 lampc = mix(vec3(1., .72, .42), vec3(.75, .88, 1.), step(.72, rnd2));
    float curtain = step(.62, rnd2) * step(f.x, lo.x + (hi.x - lo.x) * (.15 + rnd * .3)) * step(type, 2.4);
    rc = mix(rc, vec3(.8, .74, .66) * .6, curtain);
    vec3 far_ = wall * .6 * (type > 2.5 ? .92 : mix(.05, .46, uNight));
    vec3 lit = mix(far_, rc * on, fade) * lampc;
    float mask = mix(cover, in_, fade) * step(abs(u), half_ - .5);
    // משקוף באמצע חלון גדול
    float mull = type > 2.5 ? smoothstep(aa.x + .006, .006, abs(f.x - .5)) * fade : 0.;
    glassK = mask * (1. - mull);
    room = lit * glassK * (type > 2.5 ? mix(.35, 1.9, uNight) : mix(.12, 1.25, uNight));
    base = mix(base, type < .5 ? vec3(.17, .2, .24) : type < 1.5 ? vec3(.34, .4, .46) : type < 2.5 ? vec3(.24, .28, .32) : vec3(.05), glassK);
    base *= mix(.5, 1., smoothstep(-.5, 5., v));
  } else { base = mix(vec3(.16, .155, .15), base, .25) * (.7 + fb(vW.xz * .8) * .6); }
  diffuseColor.rgb = base;
}`,
  rough: 'roughnessFactor = mix(roughnessFactor, .06, glassK);',
  metal: 'metalnessFactor = glassK * .92;',
  emissive: 'totalEmissiveRadiance += room;',
};

function makeBuildings(scene, shared, buildings) {
  const rand = seeded(5);
  const parts = [];
  const add = (x, y, z, w, h, d, type, color, seed) => parts.push({ x, y, z, w, h, d, type, color, seed });
  const palettes = ['#d8c4a8', '#c9b7a6', '#b98e74', '#9aa5b0', '#e2d6c4', '#8a7f86', '#c4785a', '#d9b48f', '#7f8d9b', '#b7c0c4'];
  const beachy = ['#f1c9bd', '#bfe3dc', '#f4e2b8', '#f7f0e6', '#d9c7ec', '#f6b9a0'];
  const extras = { ledges: [], units: [], awnings: [], tanks: [] };
  for (const b of buildings) {
    const pal = b.beach ? beachy : palettes;
    const col = new THREE.Color(b.type === 1 && !b.beach ? ['#2c3640', '#3b3a44', '#24303a'][Math.floor(b.hue * 3)] : pal[Math.floor(b.hue * pal.length)]);
    const pod = 5.2;
    add(b.x, CURB, b.z, b.w, pod, b.d, 3, col.clone().multiplyScalar(0.8), b.seed);
    extras.ledges.push({ x: b.x, y: CURB + pod, z: b.z, sx: b.w + 0.9, sy: 0.35, sz: b.d + 0.9, c: col });
    const inset = b.h > 45 ? 1.4 : 0.5;
    let y = CURB + pod, h = b.h - pod, w = b.w - inset, d = b.d - inset;
    const steps = b.h > 60 ? 3 : b.h > 34 ? 2 : 1;
    for (let s = 0; s < steps; s++) {
      const part = s === steps - 1 ? h : h * (steps === 3 ? 0.5 : 0.65);
      add(b.x, y, b.z, w, part, d, b.type, col, b.seed + s * 0.13);
      y += part; h -= part;
      extras.ledges.push({ x: b.x, y, z: b.z, sx: w + 0.5, sy: 0.7, sz: d + 0.5, c: col });
      w *= 0.8; d *= 0.8;
    }
    w /= 0.8; d /= 0.8;
    for (let k = 0; k < 3; k++) extras.units.push({ x: b.x + (rand() - 0.5) * w * 0.6, y: y + 0.7, z: b.z + (rand() - 0.5) * d * 0.6, sx: 1.5 + rand() * 3, sy: 1 + rand() * 2.2, sz: 1.5 + rand() * 3 });
    if (b.inside) {
      for (const [nx, nz, len] of [[1, 0, b.d], [-1, 0, b.d], [0, 1, b.w], [0, -1, b.w]]) {
        for (let t = -len / 2 + 3.6; t < len / 2 - 3; t += 5.2) {
          if (rand() < 0.45) extras.awnings.push({ x: b.x + nx * (b.w / 2 + 0.75) + (nz ? t : 0), y: CURB + 3.75, z: b.z + nz * (b.d / 2 + 0.75) + (nx ? t : 0), r: Math.atan2(nx, nz), c: new THREE.Color().setHSL(rand(), 0.65, 0.38) });
        }
      }
    }
  }
  // בניינים שסוגרים את קצה הרחובות
  for (const i of ROADS) for (const [x, z] of [[i * PITCH, -EDGE - 150], [i * PITCH, EDGE + 150], [EDGE + 170, i * PITCH]]) add(x, 0, z, 40, 40 + rand() * 70, 34, Math.floor(rand() * 3), new THREE.Color(palettes[Math.floor(rand() * palettes.length)]), rand());
  // קו רקיע רחוק – הרבה מגדלים אחרי העיר
  for (let k = 0; k < 150; k++) {
    const a = -Math.PI * 0.42 + rand() * Math.PI * 0.84, r = 520 + rand() * 520;
    const x = Math.cos(a) * r, z = Math.sin(a) * r * 1.15;
    if (x < 420 && Math.abs(z) < 440) continue;
    const w = 22 + rand() * 26;
    add(x, 0, z, w, 30 + rand() * rand() * 190, w * (0.7 + rand() * 0.6), Math.floor(rand() * 3), new THREE.Color(palettes[Math.floor(rand() * palettes.length)]).multiplyScalar(0.8), rand());
  }
  const mat = patched({ roughness: 0.82, metalness: 0.02 }, { uniforms: { uNight: shared.uNight, uTime: shared.uTime }, ...FACADE });
  const geo = box(1, 1, 1, 0, 0.5, 0);
  const near = instanced(geo, mat, parts.map((p) => ({ x: p.x, y: p.y, z: p.z, sx: p.w, sy: p.h, sz: p.d })), { colors: parts.map((p) => p.color) });
  geo.setAttribute('aInfo', new THREE.InstancedBufferAttribute(new Float32Array(parts.flatMap((p) => [p.seed % 1, p.type, 0, 0])), 4));
  geo.setAttribute('aDim', new THREE.InstancedBufferAttribute(new Float32Array(parts.flatMap((p) => [p.w, p.h, p.d])), 3));
  scene.add(near);

  const plain = patched({ roughness: 0.8 }, { color: 'diffuseColor.rgb *= .7 + fb(vW.xz * .7 + vW.y) * .55;' });
  scene.add(instanced(box(1, 1, 1, 0, 0.5, 0), plain, extras.ledges, { colors: extras.ledges.map((l) => l.c.clone().multiplyScalar(0.85)) }));
  scene.add(instanced(box(1, 1, 1, 0, 0.5, 0), new THREE.MeshStandardMaterial({ color: '#8b8f94', roughness: 0.55, metalness: 0.5 }), extras.units));
  // סוככים מפוספסים מעל חנויות
  const awn = new THREE.PlaneGeometry(4.2, 1.7, 8, 1).rotateX(-Math.PI / 2 + 0.45);
  const awnMat = patched({ roughness: 0.9, side: THREE.DoubleSide }, { vertPars: 'varying float vS;', vert: 'vS = position.x;', pars: 'varying float vS;', color: 'diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.86,.82,.75), step(.5, fract(vS / 1.05)));' });
  scene.add(instanced(awn, awnMat, extras.awnings, { colors: extras.awnings.map((a) => a.c) }));
}

// ---- חוף וים ----
function makeSea(scene, shared) {
  const x0 = -EDGE - HALF;
  const prom = patched({ roughness: 0.75 }, {
    color: '{ vec2 P = vW.xz; float k = clamp(1. - fwidth(P.x) * 4., 0., 1.); float w = sin(P.y * .35) * 1.6; float s = smoothstep(-.06, .06, sin((P.x + w) * 1.4)); vec3 c = mix(vec3(.5,.42,.36), vec3(.2,.17,.17), s); diffuseColor.rgb = c * (.75 + fb(P * .7) * .5) * mix(1., .85 + vn(P * 14.) * .3, k); }',
  });
  const p = new THREE.Mesh(box(18, 1, 1400, x0 - 9, CURB - 0.5, 0), prom);
  p.receiveShadow = true;
  scene.add(p);
  const sandMat = patched({ roughness: 0.95 }, {
    color: '{ vec2 P = vW.xz; float k = clamp(1. - fwidth(P.x) * 5., 0., 1.); vec3 c = mix(vec3(.60,.47,.32), vec3(.74,.61,.44), fb(P * .2)); c *= mix(1., .8 + vn(P * 11.) * .4, k); float wet = smoothstep(-.75, -1.05, vW.y); diffuseColor.rgb = mix(c, c * .45, wet); }',
    rough: 'roughnessFactor = mix(.95, .25, smoothstep(-.75, -1.05, vW.y));',
    normal: '{ vec2 P = vW.xz * vec2(1.3, 2.2); float k = clamp(1. - fwidth(vW.x) * 3., 0., 1.); normal = normalize(normal + (viewMatrix * vec4(vn(P + .2) - vn(P - .2), 0., vn(P.yx + .2) - vn(P.yx - .2), 0.)).xyz * .55 * k); }',
  });
  const sg = new THREE.PlaneGeometry(70, 1400, 14, 1).rotateX(-Math.PI / 2);
  const a = sg.attributes.position;
  for (let i = 0; i < a.count; i++) a.setY(i, CURB - Math.max(0, 35 - a.getX(i)) * 0.055);
  sg.translate(x0 - 18 - 35, 0, 0);
  sg.computeVertexNormals();
  const sand = new THREE.Mesh(sg, sandMat);
  sand.receiveShadow = true;
  scene.add(sand);

  const sea = patched({ color: '#04222e', roughness: 0.07, metalness: 0.0, transparent: true }, {
    uniforms: { uTime: shared.uTime }, pars: 'uniform float uTime; float shore;',
    color: `{ shore = smoothstep(-338., -322., vW.x + sin(vW.z * .05 + uTime * .5) * 2.4 + sin(uTime * .7) * 1.6);
      diffuseColor.rgb = mix(vec3(.004,.03,.045), vec3(.02,.17,.17), smoothstep(-395., -328., vW.x));
      float foam = smoothstep(.42, .62, vn(vW.xz * .9 + uTime * .3) * .6 + shore * .55) * smoothstep(0.02, .4, shore); diffuseColor.rgb = mix(diffuseColor.rgb, vec3(.75), foam * .8);
      diffuseColor.a = mix(1., .0, smoothstep(.75, 1., shore)); }`,
    rough: 'roughnessFactor = mix(.08, .6, shore * .6) + clamp(length(vViewPosition) * .00012, 0., .12);',
    normal: `{ vec2 P = vW.xz; float t = uTime; float d = length(vViewPosition); vec2 g = vec2(0.);
      for (int i = 0; i < 4; i++) { float s = pow(2.1, float(i)) * .09; vec2 q = P * s + vec2(t * (.25 + .12 * float(i)), -t * .17 * float(i + 1)); g += vec2(vn(q + vec2(.3, 0.)) - vn(q - vec2(.3, 0.)), vn(q + vec2(0., .3)) - vn(q - vec2(0., .3))) * exp(-d * s * .045); }
      normal = normalize(normal + (viewMatrix * vec4(-g.x, 0., -g.y, 0.)).xyz * .42); }`,
  });
  const water = new THREE.Mesh(new THREE.PlaneGeometry(3000, 5200).rotateX(-Math.PI / 2).translate(x0 - 40 - 1500, -1.15, 0), sea);
  scene.add(water);
  // ערים רחוקות מצפון ומדרום יושבות על קרקע
  const land = new THREE.Mesh(new THREE.PlaneGeometry(2600, 5200).rotateX(-Math.PI / 2).translate(x0 + 1300, -0.35, 0), new THREE.MeshStandardMaterial({ color: '#2c2b2c', roughness: 1 }));
  scene.add(land);
}

// ---- עצי דקל, עצים ושיחים ----
function frondGeometry() {
  const pos = [], idx = [], tint = [];
  const L = 3.6;
  const curve = (t) => [t * L * (1 - 0.16 * t), 0.75 * t - 2.5 * t * t]; // לאורך, ולמעלה/למטה
  const N = 15;
  for (let i = 1; i <= N; i++) {
    const t = i / N, [x, y] = curve(t), [x0] = curve(t - 0.05);
    const len = 1.05 * Math.sin(Math.PI * Math.min(1, t * 0.86 + 0.14)) + 0.16, wdt = 0.085;
    for (const s of [-1, 1]) {
      const b = pos.length / 3;
      const tx = x + len * 0.55, ty = y - len * 0.42, tz = s * len * 0.8;
      pos.push(x - wdt, y, 0, x + wdt, y + 0.01, 0, (x + tx) / 2 + wdt, (y + ty) / 2 + 0.1, tz / 2, tx, ty, tz);
      idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
      const c = 0.75 + t * 0.4;
      tint.push(c * 0.7, c * 0.7, c * 0.7, c * 0.7, c * 0.7, c * 0.7, c, c, c, c * 1.15, c * 1.15, c * 0.9);
    }
    const b = pos.length / 3;
    const [xa, ya] = curve(Math.max(0, t - 1 / N));
    pos.push(xa, ya, -0.035, xa, ya, 0.035, x, y, 0.02, x, y, -0.02);
    idx.push(b, b + 1, b + 2, b, b + 2, b + 3);
    for (let k = 0; k < 4; k++) tint.push(1.3, 1.1, 0.6);
    void x0;
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setAttribute('color', new THREE.Float32BufferAttribute(tint, 3));
  g.setIndex(idx);
  g.computeVertexNormals();
  return g;
}

const swayPars = 'uniform float uTime;';
function leafMat(color, shared, sway) {
  const m = new THREE.MeshStandardMaterial({ color, roughness: 0.55, side: THREE.DoubleSide, vertexColors: true });
  m.onBeforeCompile = (s) => {
    s.uniforms.uTime = shared.uTime;
    s.uniforms.uSunDir = shared.uSunDir; s.uniforms.uSunCol = shared.uSunCol;
    s.vertexShader = s.vertexShader.replace('#include <common>', `#include <common>\n${swayPars}`)
      .replace('#include <begin_vertex>', `#include <begin_vertex>\n{ float ph = instanceMatrix[3].x * .3 + instanceMatrix[3].z * .2; float k = length(position.xz); transformed.y += sin(uTime * 1.6 + ph + position.x) * .035 * k * ${sway.toFixed(1)}; transformed.x += sin(uTime * 1.1 + ph) * .02 * k * ${sway.toFixed(1)}; }`);
    // אור שעובר דרך העלים
    s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nuniform vec3 uSunDir, uSunCol;')
      .replace('#include <emissivemap_fragment>', '#include <emissivemap_fragment>\n{ vec3 L = (viewMatrix * vec4(uSunDir, 0.)).xyz; float b = pow(max(dot(normalize(vViewPosition), -L), 0.), 3.); totalEmissiveRadiance += diffuseColor.rgb * uSunCol * (.03 + b * .35); }');
  };
  return m;
}

function makePlants(scene, shared, parks) {
  const rand = seeded(11), lite = shared.lite;
  const palms = [];
  const add = (x, z, s = 1) => palms.push({ x, y: 0.1, z, r: rand() * 6.28, s: s * (0.85 + rand() * 0.4) });
  for (let z = -300; z <= 300; z += 15) { add(-EDGE - HALF - 2.6, z + rand() * 2, 1.15); if (rand() < 0.6) add(-EDGE - HALF - 15 - rand() * 6, z + 7 + rand() * 4, 1.05); }
  for (const i of [-2, 0, 2]) for (let k = -3; k < 3; k++) for (const o of [-22, 0, 22]) for (const s of [-1, 1]) add((k + 0.5) * PITCH + o + 7, i * PITCH + s * (HALF + 1.4), 0.9);
  for (const p of parks) for (let k = 0; k < 7; k++) { const a = rand() * 6.28, r = 17 + rand() * 9; add(p.x + Math.cos(a) * r, p.z + Math.sin(a) * r); }

  // גזע
  const H = 8.2;
  const curve = new THREE.CatmullRomCurve3([v3(0, 0, 0), v3(0.18, H * 0.35, 0), v3(0.55, H * 0.7, 0), v3(1.15, H, 0)]);
  const trunk = new THREE.TubeGeometry(curve, 26, 0.2, 9);
  const tp = trunk.attributes.position;
  for (let i = 0; i <= 26; i++) {
    const c = curve.getPointAt(i / 26), k = (1.45 - 0.65 * (i / 26)) * (i % 2 ? 1.1 : 0.94) * (i === 0 ? 1.35 : 1);
    for (let j = 0; j <= 9; j++) { const q = i * 10 + j; tp.setXYZ(q, c.x + (tp.getX(q) - c.x) * k, c.y + (tp.getY(q) - c.y) * k, c.z + (tp.getZ(q) - c.z) * k); }
  }
  trunk.computeVertexNormals();
  scene.add(instanced(trunk, patched({ color: '#7d6550', roughness: 0.95 }, { color: 'diffuseColor.rgb *= .6 + .5 * step(.35, fract(vW.y * 3.1)) * (.7 + vn(vW.xz * 20. + vW.y * 9.) * .5);' }), palms, { grid: 140, far: lite ? 260 : 0, shared }));
  // כתר של כפות
  const frond = frondGeometry();
  const crown = [];
  const F = lite ? 11 : 17;
  for (let i = 0; i < F; i++) {
    const g = frond.clone();
    g.rotateZ(i < 9 ? 0.12 + (i % 3) * 0.16 : -0.45 + (i % 2) * 0.3);
    g.scale(1, 1, 1);
    g.rotateY((i / F) * Math.PI * 2 * 2.03 + i * 0.13);
    g.translate(1.15, H + 0.05, 0);
    crown.push(g);
  }
  scene.add(instanced(THREE.mergeGeometries(crown), leafMat('#3f7a24', shared, 1), palms, { grid: 140, far: lite ? 260 : 0, shared }));

  // עצי צל עגולים ושיחים – אשכולות של עלים
  const leaf = [];
  const lr = seeded(3);
  for (let i = 0; i < 520; i++) {
    const u = lr() * 2 - 1, a = lr() * 6.283, r = Math.cbrt(0.45 + lr() * 0.55), q = Math.sqrt(1 - u * u);
    const lob = 1 + 0.22 * Math.sin(a * 3) * q + 0.15 * Math.sin(u * 5 + a);
    const g = new THREE.PlaneGeometry(0.42, 0.3, 1, 1);
    g.rotateX(lr() * 3); g.rotateY(lr() * 6); g.rotateZ(lr() * 3);
    g.translate(Math.cos(a) * q * r * lob, u * r * 0.8, Math.sin(a) * q * r * lob);
    const c = 0.45 + r * 0.45 + u * 0.22 + lr() * 0.15, col = new Float32Array(12);
    for (let k = 0; k < 4; k++) { col[k * 3] = c; col[k * 3 + 1] = c; col[k * 3 + 2] = c * 0.8; }
    g.setAttribute('color', new THREE.BufferAttribute(col, 3));
    // הנורמל פונה החוצה – כדי שהצמרת תיראה עגולה ורכה
    const n = g.attributes.normal;
    for (let k = 0; k < 4; k++) n.setXYZ(k, Math.cos(a) * q, u + 0.25, Math.sin(a) * q);
    leaf.push(g);
  }
  const crownGeo = THREE.mergeGeometries(lite ? leaf.filter((_, i) => i % 2) : leaf);
  const trees = [], bushes = [];
  for (const i of [-1, 1, 3]) for (let k = -3; k < 3; k++) for (const o of [-24, -8, 8, 24]) for (const s of [-1, 1]) if (!(i === 3 && s > 0)) trees.push({ x: (k + 0.5) * PITCH + o + 7, z: i * PITCH + s * (HALF + 1.5), y: CURB, r: rand() * 6, s: 0.85 + rand() * 0.35 });
  for (const p of parks) {
    for (let k = 0; k < 10; k++) { const a = rand() * 6.28, r = 16 + rand() * 13; trees.push({ x: p.x + Math.cos(a) * r, z: p.z + Math.sin(a) * r, y: CURB, r: rand() * 6, s: 1.1 + rand() * 0.6 }); }
    for (let t = -28; t <= 28; t += 2) for (const [x, z] of [[t, 30], [t, -30], [30, t], [-30, t]]) if (Math.abs(t) > 4) bushes.push({ x: p.x + x, z: p.z + z, y: 0.55, r: rand() * 6, sx: 1.25, sy: 0.75, sz: 1.25 });
  }
  scene.add(instanced(new THREE.CylinderGeometry(0.11, 0.2, 3.4, 7).translate(0, 1.7, 0), new THREE.MeshStandardMaterial({ color: '#4b3a2c', roughness: 1 }), trees));
  const lm = leafMat('#4d7a2a', shared, 0.4);
  scene.add(instanced(crownGeo.clone().scale(1.9, 1.75, 1.9).translate(0, 4.5, 0), lm, trees, { grid: 140, far: lite ? 230 : 0, shared, cast: !lite }));
  scene.add(instanced(THREE.mergeGeometries(leaf.filter((_, i) => i % (lite ? 5 : 2) === 0)).scale(1.05, 1.05, 1.05), lm, bushes, { grid: 90, far: lite ? 90 : 220, shared, cast: !lite }));
}

// ---- פנסים, רמזורים וריהוט רחוב ----
function makeStreet(scene, shared) {
  const poles = [];
  for (const i of ROADS) for (let q = -255; q <= 255; q += 30) {
    const near = Math.abs(q - Math.round(q / PITCH) * PITCH);
    if (near < 12) continue;
    for (const s of [-1, 1]) {
      poles.push({ x: i * PITCH + s * (HALF + 0.7), z: q, y: CURB, r: s > 0 ? Math.PI : 0 });
      poles.push({ x: q, z: i * PITCH + s * (HALF + 0.7), y: CURB, r: s > 0 ? Math.PI / 2 : -Math.PI / 2 });
    }
  }
  const metal = new THREE.MeshStandardMaterial({ color: '#23272c', roughness: 0.45, metalness: 0.75 });
  const arm = new THREE.TubeGeometry(new THREE.CatmullRomCurve3([v3(0, 6.4, 0), v3(0.15, 7.4, 0), v3(0.9, 7.9, 0), v3(2.4, 8, 0)]), 14, 0.055, 7);
  const pole = THREE.mergeGeometries([new THREE.CylinderGeometry(0.07, 0.11, 6.5, 9).translate(0, 3.25, 0), new THREE.CylinderGeometry(0.17, 0.2, 0.8, 10).translate(0, 0.4, 0), arm, box(1, 0.12, 0.34, 2.5, 8, 0)].map((g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; }));
  scene.add(instanced(pole, metal, poles, { grid: 180, far: shared.lite ? 200 : 0, shared, cast: !shared.lite }));
  const lamp = patched({ color: '#000' }, { uniforms: { uNight: shared.uNight }, pars: 'uniform float uNight;', emissive: 'totalEmissiveRadiance += vec3(1., .68, .34) * (uNight * uNight * 9. + .25);' });
  scene.add(instanced(box(0.86, 0.04, 0.26, 2.5, 7.92, 0), lamp, poles, { cast: false, receive: false }));
  // קונוס אור עדין מתחת לפנס
  const cone = new THREE.ShaderMaterial({
    transparent: true, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide, uniforms: { uNight: shared.uNight },
    vertexShader: 'varying float vY; varying vec3 vN2, vV; void main(){ vY = position.y / 7.9; vec4 mv = modelViewMatrix * instanceMatrix * vec4(position, 1.); vN2 = normalize(mat3(modelViewMatrix) * mat3(instanceMatrix) * normal); vV = normalize(-mv.xyz); gl_Position = projectionMatrix * mv; }',
    fragmentShader: 'uniform float uNight; varying float vY; varying vec3 vN2, vV; void main(){ float f = pow(abs(dot(vN2, vV)), 2.5); gl_FragColor = vec4(vec3(1., .65, .32) * f * pow(vY, 2.2) * .13 * uNight * uNight, 1.); }',
  });
  scene.add(instanced(new THREE.CylinderGeometry(0.3, 3.4, 7.9, 22, 1, true).translate(2.5, 3.95, 0), cone, poles, { cast: false, receive: false }));

  // רמזורים: שתי קבוצות (צפון-דרום, מזרח-מערב)
  const posts = [], bulbs = [[], []];
  for (const i of ROADS) for (const j of ROADS) {
    for (const [dx, dz, axis] of [[0, -1, 0], [0, 1, 0], [-1, 0, 1], [1, 0, 1]]) {
      // הרמזור עומד מעבר לצומת, מימין לנוסע בכיוון (dx,dz)
      const x = i * PITCH + dx * 10.6 - dz * 10.2, z = j * PITCH + dz * 10.6 + dx * 10.2;
      if (Math.abs(x) > EDGE + HALF + 4 || Math.abs(z) > EDGE + HALF + 4) continue;
      const t = { x, z, y: CURB, r: Math.atan2(-dx, -dz) };
      posts.push(t); bulbs[axis].push(t);
    }
  }
  const post = THREE.mergeGeometries([new THREE.CylinderGeometry(0.075, 0.1, 5.8, 9).translate(0, 2.9, 0), new THREE.CylinderGeometry(0.05, 0.06, 4.2, 8).rotateZ(Math.PI / 2).translate(-2.1, 5.7, 0), box(0.42, 1.25, 0.3, -4.1, 5.55, 0), box(0.42, 1.25, 0.3, 0, 3.6, 0.2)].map((g) => { const n = g.toNonIndexed(); n.deleteAttribute('uv'); return n; }));
  scene.add(instanced(post, metal, posts));
  const lights = [];
  for (let axis = 0; axis < 2; axis++) for (let k = 0; k < 3; k++) {
    const color = ['#ff2a18', '#ffb000', '#16ff6a'][k];
    const m = new THREE.MeshStandardMaterial({ color: '#111', emissive: color, emissiveIntensity: 0 });
    const g = THREE.mergeGeometries([new THREE.CircleGeometry(0.15, 18).translate(-4.1, 5.95 - k * 0.4, 0.16), new THREE.CircleGeometry(0.15, 18).translate(0, 4 - k * 0.4, 0.36)]);
    scene.add(instanced(g, m, bulbs[axis], { cast: false, receive: false }));
    lights.push({ axis, k, m });
  }
  shared.trafficLights = lights;
  shared.lamps = poles.map((p) => ({ x: p.x + Math.cos(p.r) * 2.5, z: p.z - Math.sin(p.r) * 2.5 }));

  // ספסלים, פחים, ברזי כיבוי
  const rand = seeded(21), benches = [], bins = [], hyd = [];
  for (const p of poles) {
    const nx = Math.sin(p.r + Math.PI / 2), nz = Math.cos(p.r + Math.PI / 2);
    const k = rand(), bx = p.x + (Math.abs(nx) > 0.5 ? 0 : 4), bz = p.z + (Math.abs(nx) > 0.5 ? 4 : 0);
    if (k < 0.18) benches.push({ x: bx, z: bz, y: CURB, r: p.r + Math.PI / 2 }); else if (k < 0.34) bins.push({ x: bx, z: bz, y: CURB }); else if (k < 0.42) hyd.push({ x: bx, z: bz, y: CURB });
  }
  const strip = (g) => { const n = g.index ? g.toNonIndexed() : g; n.deleteAttribute('uv'); return n; };
  const bench = THREE.mergeGeometries([0, 1, 2].map((k) => box(1.9, 0.05, 0.13, 0, 0.46, -0.17 + k * 0.17)).concat([0, 1].map((k) => box(1.9, 0.14, 0.05, 0, 0.68 + k * 0.2, -0.3 - k * 0.04)), [-0.75, 0.75].map((x) => box(0.07, 0.46, 0.5, x, 0.23, -0.05))));
  scene.add(instanced(bench, new THREE.MeshStandardMaterial({ color: '#7a4a26', roughness: 0.7 }), benches));
  scene.add(instanced(THREE.mergeGeometries([new THREE.CylinderGeometry(0.3, 0.26, 0.95, 16).translate(0, 0.48, 0), new THREE.CylinderGeometry(0.33, 0.33, 0.08, 16).translate(0, 0.98, 0)]), new THREE.MeshStandardMaterial({ color: '#1f4d3a', roughness: 0.5, metalness: 0.4 }), bins));
  scene.add(instanced(THREE.mergeGeometries([strip(new THREE.CylinderGeometry(0.13, 0.16, 0.6, 12).translate(0, 0.3, 0)), strip(new THREE.SphereGeometry(0.15, 12, 8).translate(0, 0.62, 0)), strip(new THREE.CylinderGeometry(0.06, 0.06, 0.48, 8).rotateZ(Math.PI / 2).translate(0, 0.42, 0))]), new THREE.MeshStandardMaterial({ color: '#c4200f', roughness: 0.35, metalness: 0.3 }), hyd));

  // מחסומים בקצה העיר
  const bars = [];
  for (const i of ROADS) for (let o = -7.5; o <= 7.5; o += 3) { bars.push({ x: i * PITCH + o, z: -EDGE - HALF - 2.4 }, { x: i * PITCH + o, z: EDGE + HALF + 2.4 }, { x: EDGE + HALF + 2.4, z: i * PITCH + o, r: Math.PI / 2 }); }
  scene.add(instanced(THREE.mergeGeometries([box(2.8, 0.75, 0.35, 0, 0.38, 0), box(2.8, 0.3, 0.6, 0, 0.15, 0)]), patched({ roughness: 0.7 }, { color: 'diffuseColor.rgb = mix(vec3(.75), vec3(.7,.05,.02), step(.5, fract((vW.x + vW.z + vW.y) * .7)));' }), bars));
}

// ---- שלטי ניאון ושלטי חוצות עם מילים מהמבחן ----
const SIGNS = [
  ['SCHOOL', '#ffd23c'], ['MUSIC', '#ff3fa4'], ['ART', '#37e0ff'], ['PET SHOP', '#7dff5a'], ['LUNCH', '#ff8a2a'], ['SPORT', '#3f8cff'],
  ['COMPUTERS', '#29ffd0'], ['FOOD', '#ff4a3a'], ['CHOCOLATE', '#ff9d5c'], ['FISH & CHIPS', '#6fd3ff'], ['PHONE', '#c07bff'], ['PHOTO', '#ffe95c'],
  ['SHOES', '#ff5fd0'], ['CHEESE', '#ffc93c'], ['FRIENDS', '#5cffa0'], ['MATH', '#9aa8ff'], ['PENCIL CASE', '#ffb04a'], ['CHAIRS', '#4fe3ff'],
];
const BOARDS = [
  ['My favorite food is pizza!', '🍕', '#c2185b', '#ff7043'], ['I live in a nice town', '🏘️', '#0d47a1', '#26c6da'], ['How old are you?', '🎂', '#6a1b9a', '#ec407a'],
  ['I have a new computer', '💻', '#00695c', '#9ccc65'], ['My favorite sport is football', '⚽', '#1b5e20', '#c0ca33'], ['Meet my friend!', '🤝', '#e65100', '#ffca28'],
];
function makeSigns(scene, shared, buildings) {
  const W = 2048, H = 2048, cols = 3, rowH = 170;
  const cv = document.createElement('canvas');
  cv.width = W; cv.height = H;
  const c = cv.getContext('2d');
  c.fillStyle = '#000'; c.fillRect(0, 0, W, H);
  c.textAlign = 'center'; c.textBaseline = 'middle';
  const cw = W / cols;
  SIGNS.forEach(([t, color], i) => {
    const x = (i % cols) * cw, y = Math.floor(i / cols) * rowH;
    c.fillStyle = '#07070c'; c.fillRect(x, y, cw, rowH);
    c.strokeStyle = color; c.lineWidth = 7; c.shadowColor = color; c.shadowBlur = 22;
    c.strokeRect(x + 16, y + 16, cw - 32, rowH - 32);
    c.font = `800 ${t.length > 9 ? 78 : 104}px "Rubik", system-ui, sans-serif`;
    c.fillStyle = color; c.fillText(t, x + cw / 2, y + rowH / 2 + 5);
    c.shadowBlur = 0; c.globalAlpha = 0.65; c.fillStyle = '#fff'; c.fillText(t, x + cw / 2, y + rowH / 2 + 5); c.globalAlpha = 1;
  });
  const by = 6 * rowH + 10, bh = 330, bw = W / 2;
  BOARDS.forEach(([t, e, a, b], i) => {
    const x = (i % 2) * bw, y = by + Math.floor(i / 2) * bh;
    const g = c.createLinearGradient(x, y, x + bw, y + bh); g.addColorStop(0, a); g.addColorStop(1, b);
    c.fillStyle = g; c.fillRect(x, y, bw, bh);
    c.fillStyle = 'rgba(255,255,255,.14)'; c.beginPath(); c.arc(x + bw * 0.86, y + bh * 0.5, 210, 0, 7); c.fill();
    c.font = '170px "Apple Color Emoji","Segoe UI Emoji","Noto Color Emoji",sans-serif'; c.fillStyle = '#fff'; c.fillText(e, x + bw * 0.84, y + bh / 2 + 10);
    c.font = '800 84px "Rubik", system-ui, sans-serif';
    const words = t.split(' '), lines = ['']; for (const w of words) { if (c.measureText(`${lines[lines.length - 1]} ${w}`).width > bw * 0.62) lines.push(w); else lines[lines.length - 1] = `${lines[lines.length - 1]} ${w}`.trim(); }
    lines.forEach((l, k) => c.fillText(l, x + bw * 0.36, y + bh / 2 + (k - (lines.length - 1) / 2) * 96));
  });
  const tex = new THREE.CanvasTexture(cv);
  tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const quad = (w, h, u0, v0, u1, v1) => {
    const g = new THREE.PlaneGeometry(w, h), uv = g.attributes.uv;
    for (let i = 0; i < 4; i++) uv.setXY(i, u0 + uv.getX(i) * (u1 - u0), 1 - (v1 + uv.getY(i) * (v0 - v1)));
    return g;
  };
  const rand = seeded(77), faces = [], backs = [];
  const put = (g, x, y, z, r, w, h) => {
    g.rotateY(r); g.translate(x + Math.sin(r) * 0.18, y, z + Math.cos(r) * 0.18); faces.push(g);
    const bk = new THREE.BoxGeometry(w + 0.15, h + 0.15, 0.3); bk.rotateY(r); bk.translate(x, y, z); backs.push(bk);
  };
  let n = 0;
  for (const b of buildings) {
    if (!b.inside) continue;
    for (const [nx, nz] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      // רק צד שפונה לרחוב
      const ex = b.x + nx * (b.w / 2 + 8), ez = b.z + nz * (b.d / 2 + 8);
      const gx = Math.abs(ex - Math.round(ex / PITCH) * PITCH), gz = Math.abs(ez - Math.round(ez / PITCH) * PITCH);
      if (nx ? gx > 14 : gz > 14) continue;
      const r = Math.atan2(nx, nz), i = n % SIGNS.length;
      if (rand() < 0.72) {
        n++;
        const u = (i % cols) / cols, v = Math.floor(i / cols) * rowH / H, w = 6.6, h = w * rowH / cw;
        const off = (rand() - 0.5) * ((nx ? b.d : b.w) - 9);
        put(quad(w, h, u, v, u + 1 / cols, v + rowH / H), b.x + nx * (b.w / 2 + 0.55) + (nz ? off : 0), CURB + 6.7, b.z + nz * (b.d / 2 + 0.55) + (nx ? off : 0), r, w, h);
      } else if (b.h > 22 && rand() < 0.8) {
        const k = Math.floor(rand() * BOARDS.length), u = (k % 2) / 2, v = (by + Math.floor(k / 2) * bh) / H, w = 15, h = w * bh / bw;
        put(quad(w, h, u, v, u + 0.5, v + bh / H), b.x + nx * (b.w / 2 + 0.3), CURB + 14, b.z + nz * (b.d / 2 + 0.3), r, w, h);
      }
    }
  }
  const glow = patched({ map: tex, color: '#b8b8b8', roughness: 0.6 }, { uniforms: { uNight: shared.uNight }, pars: 'uniform float uNight;', emissive: 'totalEmissiveRadiance += diffuseColor.rgb * mix(.25, 1.35, uNight);' });
  scene.add(new THREE.Mesh(THREE.mergeGeometries(faces), glow));
  const bm = new THREE.Mesh(THREE.mergeGeometries(backs), new THREE.MeshStandardMaterial({ color: '#15171b', roughness: 0.5, metalness: 0.6 }));
  bm.castShadow = true;
  scene.add(bm);
}

// שלטי רחוב ירוקים בצמתים
function makeStreetNames(scene) {
  const names = [...STREETS_Z, ...STREETS_X], cv = document.createElement('canvas');
  cv.width = 1024; cv.height = 1024;
  const c = cv.getContext('2d'), rh = 1024 / 14;
  c.textAlign = 'center'; c.textBaseline = 'middle';
  names.forEach((t, i) => { c.fillStyle = '#0b5a34'; c.fillRect(0, i * rh, 1024, rh); c.strokeStyle = '#fff'; c.lineWidth = 4; c.strokeRect(6, i * rh + 6, 1012, rh - 12); c.fillStyle = '#fff'; c.font = '700 50px "Rubik", system-ui, sans-serif'; c.fillText(t, 512, i * rh + rh / 2 + 3); });
  const tex = new THREE.CanvasTexture(cv); tex.colorSpace = THREE.SRGBColorSpace; tex.anisotropy = 8;
  const geos = [];
  for (let i = 0; i < 7; i++) for (let j = 0; j < 7; j++) {
    const x = ROADS[i] * PITCH + 10.4, z = ROADS[j] * PITCH - 10.4;
    if (x > EDGE + HALF + 6) continue;
    for (const [k, r, y] of [[i, Math.PI / 2, 3.1], [i, -Math.PI / 2, 3.1], [7 + j, 0, 2.72], [7 + j, Math.PI, 2.72]]) {
      const g = new THREE.PlaneGeometry(2.7, 0.34), uv = g.attributes.uv;
      for (let q = 0; q < 4; q++) uv.setY(q, 1 - (k + 1 - uv.getY(q)) / 14);
      g.rotateY(r); g.translate(x + Math.sin(r) * 0.12, y, z + Math.cos(r) * 0.12); geos.push(g);
    }
  }
  scene.add(new THREE.Mesh(THREE.mergeGeometries(geos), new THREE.MeshStandardMaterial({ map: tex, emissiveMap: tex, emissive: '#fff', emissiveIntensity: 0.22, roughness: 0.5 })));
}

export function buildWorld(scene, shared, city) {
  const road = makeRoads(scene, shared);
  makeSidewalks(scene, shared, city.parks);
  makeBuildings(scene, shared, city.buildings);
  makeSea(scene, shared);
  makePlants(scene, shared, city.parks);
  makeStreet(scene, shared);
  makeSigns(scene, shared, city.buildings);
  makeStreetNames(scene);
  return { road };
}

// השתקפות העיר בכביש רטוב (רק באיכות גבוהה): מציירים את העיר פעם נוספת "מתחת" לכביש
export function createMirror(renderer, shared, size = 0.5) {
  const target = new THREE.WebGLRenderTarget(16, 16, { type: THREE.HalfFloatType });
  const cam = new THREE.PerspectiveCamera();
  const plane = new THREE.Plane(), q = new THREE.Vector4(), clip = new THREE.Vector4();
  const flip = new THREE.Matrix4().makeScale(1, -1, 1);
  shared.uMirror.value = target.texture;
  return {
    enabled: false,
    resize(w, h) { target.setSize(Math.max(16, Math.floor(w * size)), Math.max(16, Math.floor(h * size))); },
    render(scene, camera, road) {
      shared.uMirrorOn.value = 0;
      if (!this.enabled || shared.uWet.value < 0.3) return;
      // מצלמת ראי: היפוך סביב y=0, ואז היפוך ציר מקומי כדי לשמור על כיוון המשולשים
      cam.matrixAutoUpdate = false;
      cam.matrixWorldAutoUpdate = false;
      cam.matrixWorld.copy(camera.matrixWorld).premultiply(flip).multiply(flip);
      cam.matrixWorldInverse.copy(cam.matrixWorld).invert();
      cam.projectionMatrix.copy(camera.projectionMatrix);
      shared.uMirrorM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(cam.projectionMatrix).multiply(cam.matrixWorldInverse);
      // חותכים את מה שמתחת לכביש
      plane.set(v3(0, 1, 0), -0.02).applyMatrix4(cam.matrixWorldInverse);
      clip.set(plane.normal.x, plane.normal.y, plane.normal.z, plane.constant);
      const e = cam.projectionMatrix.elements;
      q.set((Math.sign(clip.x) + e[8]) / e[0], (Math.sign(clip.y) + e[9]) / e[5], -1, (1 + e[10]) / e[14]);
      clip.multiplyScalar(2 / clip.dot(q));
      e[2] = clip.x; e[6] = clip.y; e[10] = clip.z + 1; e[14] = clip.w;
      cam.projectionMatrixInverse.copy(cam.projectionMatrix).invert();
      const shadows = renderer.shadowMap.autoUpdate;
      renderer.shadowMap.autoUpdate = false;
      road.visible = false;
      const old = renderer.getRenderTarget();
      renderer.setRenderTarget(target);
      renderer.clear();
      renderer.render(scene, cam);
      renderer.setRenderTarget(old);
      road.visible = true;
      renderer.shadowMap.autoUpdate = shadows;
      shared.uMirrorOn.value = 1;
    },
  };
}
