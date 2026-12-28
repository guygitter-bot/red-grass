// בונה גופים מחלקים קטנים לתוך גאומטריה אחת. לכל חלק צבע, חספוס, מתכתיות ו"סוג" (kind) שהשיידר מצייר לפיו
import * as THREE from 'three';
import { mergeGeometries } from 'three/addons/utils/BufferGeometryUtils.js';
import { hook } from '../three/materials.js';
import { HASH } from '../three/glsl.js';

export const KIND = { plain: 0, hull: 1, teak: 2, deck: 3, stone: 4, concrete: 5, wood: 6, lamp: 7 };
export const C = {
  white: [0.80, 0.80, 0.78], cream: [0.70, 0.67, 0.60], navy: [0.02, 0.045, 0.12], steel: [0.62, 0.63, 0.64], alu: [0.55, 0.56, 0.57], black: [0.025, 0.027, 0.03], glass: [0.015, 0.025, 0.035], grey: [0.30, 0.31, 0.32], teak: [0.42, 0.25, 0.13],
  red: [0.52, 0.03, 0.025], green: [0.02, 0.27, 0.10], blue: [0.03, 0.12, 0.34], stone: [0.42, 0.36, 0.27], conc: [0.40, 0.39, 0.36], rope: [0.62, 0.60, 0.52], gold: [0.72, 0.43, 0.10], sky: [0.05, 0.27, 0.52], brown: [0.16, 0.09, 0.05],
};
const V = (a) => (a.isVector3 ? a : new THREE.Vector3(...a));

export class Kit {
  constructor() {
    this.list = [];
  }

  /** o: c צבע, r חספוס, m מתכת, k סוג */
  add(g, o = {}) {
    let q = g.index ? g.toNonIndexed() : g;
    if (q === g) q = g.clone();
    for (const n of Object.keys(q.attributes)) if (!['position', 'normal'].includes(n)) q.deleteAttribute(n);
    if (!q.attributes.normal) q.computeVertexNormals();
    const n = q.attributes.position.count;
    const c = new Float32Array(n * 3);
    const p = new Float32Array(n * 3);
    for (let i = 0; i < n; i += 1) {
      c.set(o.c || C.white, i * 3);
      p.set([o.r ?? 0.5, o.m ?? 0, o.k ?? 0], i * 3);
    }
    q.setAttribute('color', new THREE.BufferAttribute(c, 3));
    q.setAttribute('aPart', new THREE.BufferAttribute(p, 3));
    this.list.push(q);
    return this;
  }

  box(w, h, d, x, y, z, o = {}) {
    const g = new THREE.BoxGeometry(w, h, d);
    if (o.rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...o.rot)));
    return this.add(g.translate(x, y, z), o);
  }

  /** תיבה עם פינות מעוגלות במבט מלמעלה, ומעט צרה למעלה */
  slab(w, h, d, x, y, z, o = {}) {
    const r = Math.min(o.round ?? 0.12, w / 2.05, d / 2.05);
    const s = new THREE.Shape();
    const a = w / 2;
    const b = d / 2;
    s.moveTo(-a + r, -b).lineTo(a - r, -b).quadraticCurveTo(a, -b, a, -b + r).lineTo(a, b - r).quadraticCurveTo(a, b, a - r, b).lineTo(-a + r, b).quadraticCurveTo(-a, b, -a, b - r).lineTo(-a, -b + r).quadraticCurveTo(-a, -b, -a + r, -b);
    const bv = Math.min(o.bevel ?? 0.03, h / 3);
    const g = new THREE.ExtrudeGeometry(s, { depth: h - bv * 2, bevelEnabled: true, bevelSize: bv, bevelThickness: bv, bevelOffset: -bv, bevelSegments: 2, curveSegments: 4 });
    g.rotateX(-Math.PI / 2).translate(0, bv, 0);
    if (o.rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...o.rot)));
    return this.add(g.translate(x, y, z), o);
  }

  cyl(r1, r2, h, x, y, z, o = {}) {
    const g = new THREE.CylinderGeometry(r2, r1, h, o.seg || 14).translate(0, h / 2, 0);
    if (o.rot) g.applyMatrix4(new THREE.Matrix4().makeRotationFromEuler(new THREE.Euler(...o.rot)));
    return this.add(g.translate(x, y, z), o);
  }

  ball(r, x, y, z, o = {}) {
    const g = new THREE.SphereGeometry(r, o.seg || 16, o.seg2 || 10, 0, Math.PI * 2, 0, o.half ? Math.PI / 2 : Math.PI);
    if (o.scale) g.scale(...o.scale);
    return this.add(g.translate(x, y, z), o);
  }

  /** צינור או כבל לאורך נקודות. curve = עובר חלק ביניהן */
  tube(pts, r, o = {}) {
    const P = pts.map(V);
    if (o.curve) return this.add(new THREE.TubeGeometry(new THREE.CatmullRomCurve3(P, Boolean(o.closed)), o.n || P.length * 6, r, o.seg || 7, Boolean(o.closed)), o);
    for (let i = 1; i < P.length; i += 1) {
      const d = P[i].clone().sub(P[i - 1]);
      const l = d.length();
      const g = new THREE.CylinderGeometry(r, r, l, o.seg || 6, 1, true).translate(0, l / 2, 0);
      g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), d.normalize())).translate(P[i - 1].x, P[i - 1].y, P[i - 1].z);
      this.add(g, o);
    }
    return this;
  }

  /** משטח מרשת נקודות rows[i][j] = [x, y, z] */
  grid(rows, o = {}) {
    const pos = [];
    const idx = [];
    const n = rows[0].length;
    rows.forEach((r) => r.forEach((p) => pos.push(...p)));
    for (let i = 0; i < rows.length - 1; i += 1) for (let j = 0; j < n - 1; j += 1) {
      const a = i * n + j;
      const t = [a, a + 1, a + n, a + 1, a + n + 1, a + n];
      idx.push(...(o.flip ? t.reverse() : t));
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    return this.add(g, o);
  }

  done() {
    const g = mergeGeometries(this.list);
    this.list = [];
    return g;
  }
}

/** חומר אחד לכל מה שנבנה כאן. עובד גם על עותקים (InstancedMesh); צבע העותק צובע רק את הגוף */
export function partMaterial(U, inst = false) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, side: THREE.DoubleSide });
  return hook(m, inst ? 'sea-part-i' : 'sea-part', U, {
    vHead: `attribute vec3 aPart; varying vec3 vPart; varying vec3 vL; varying vec3 vNl; varying vec3 vTintI; varying float vPy; ${inst ? 'attribute vec3 aTint;' : ''}`,
    vBody: `vPart = aPart; vL = position; vNl = normal; vPy = ${inst ? '(instanceMatrix*vec4(position,1.0)).y' : 'position.y'}; vTintI = ${inst ? 'aTint' : 'vec3(1.0)'};`,
    fHead: `varying vec3 vPart; varying float vPy; varying vec3 vL; varying vec3 vNl; varying vec3 vTintI; uniform sampler2D uNoise; uniform highp sampler2DArray uDet; uniform float uNight, uWet; float gR;
      vec3 dt(float l, vec2 p){ return pow(texture(uDet, vec3(p,l)).rgb, vec3(2.2))*2.6; } ${HASH}`,
    color: `float kd = floor(vPart.z+0.5); gR = vPart.x; float px = length(fwidth(vL));`,
    rough: 'roughnessFactor = clamp(gR*(1.0-0.45*uWet),0.05,1.0);',
    normal: 'metalnessFactor = vPart.y;',
    emissive: 'if(kd==7.0) totalEmissiveRadiance += vColor*uNight*7.0;',
  }, true);
}
/** הציור לפי סוג חייב לבוא אחרי צבע הקודקוד */
export function finishParts(m) {
  const old = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    old(s);
    s.fragmentShader = s.fragmentShader.replace('#include <color_fragment>', `#include <color_fragment>
      { vec3 c = diffuseColor.rgb;
      if(kd==1.0){ // גוף היאכטה: לבן מבריק, פס בצבע, קו מים וצבע תחתית
        float aa = max(px,0.004); vec3 hullc = vTintI.x<0.0 ? -vTintI : vec3(0.80,0.80,0.785);
        vec3 band = vTintI.x<0.0 ? vec3(0.80) : vTintI*vec3(0.022,0.060,0.19);
        c = hullc; float y = vL.y;
        c = mix(c, band, smoothstep(-aa,aa,0.045-abs(y-(0.86+0.014*vL.z*vL.z*0.10-vL.z*0.012))));
        c = mix(c, band, smoothstep(aa,-aa,y-0.20)); c = mix(c, hullc, smoothstep(aa,-aa,y-0.12)*smoothstep(-aa,aa,y-0.08));
        c = mix(c, vec3(0.022,0.040,0.085), smoothstep(aa,-aa,y-0.08));
        float st = texture2D(uNoise, vec2(vL.z*0.3, y*0.12)).b; c *= 0.93+0.10*st; gR = 0.16+0.10*st; }
      else if(kd==2.0){ // סיפון טיק: לוחות עם חריצים שחורים
        float x = vL.x/0.062, fx = abs(fract(x)-0.5); float id = floor(x); float z = (vL.z+h12(vec2(id,3.0))*2.2)/2.2; 
        vec3 wood = vec3(0.38,0.245,0.135)*(0.78+0.42*h12(vec2(id,floor(z))))*(0.75+0.55*texture2D(uNoise, vec2(vL.x*2.2, vL.z*0.13)).b);
        float ln = smoothstep(0.42-px*8.0,0.46,fx)+smoothstep(0.004+px,0.0,abs(fract(z)-0.5)*0.0+0.02); ln = clamp(smoothstep(0.42,0.46,fx),0.0,1.0)*(1.0-smoothstep(0.02,0.05,px));
        c = mix(wood, vec3(0.02), ln*0.9); c = mix(c, vec3(0.34,0.225,0.13), smoothstep(0.02,0.06,px)); gR = 0.72; }
      else if(kd==3.0){ // סיפון פיברגלס עם נקודות נגד החלקה
        vec2 g = fract(vL.xz*60.0)-0.5; c *= 0.96-0.10*smoothstep(0.30,0.20,length(g))*(1.0-smoothstep(0.002,0.008,px)); c *= 0.94+0.10*texture2D(uNoise,vL.xz*0.16).r; gR = 0.62; }
      else if(kd==4.0||kd==5.0||kd==6.0){ // אבן, בטון, עץ של רציף
        vec3 an = abs(normalize(vNl)); vec2 q = an.y>0.6 ? vL.xz : an.x>an.z ? vL.zy : vL.xy;
        if(kd==4.0){ vec2 b = q/vec2(1.15,0.52); b.x += 0.5*mod(floor(b.y),2.0); vec2 f = abs(fract(b)-0.5); float j = max(smoothstep(0.46,0.5,f.x),smoothstep(0.43,0.5,f.y));
          c *= dt(7.0,q/6.0)*(0.80+0.34*h12(floor(b)))*(1.0-0.45*j*(1.0-smoothstep(0.05,0.3,px))); }
        else if(kd==5.0){ c *= dt(7.0,q/9.0)*(0.75+0.45*texture2D(uNoise,q/31.0).r); if(an.y>0.6){ vec2 f = abs(fract(q/3.0)-0.5); c *= 1.0-0.3*smoothstep(0.492-px*0.2,0.5,max(f.x,f.y)); } }
        else { float x = vL.z/0.145; float id = floor(x); c *= (0.70+0.55*h12(vec2(id,floor(vL.x/9.0))))*(0.78+0.45*texture2D(uNoise,vec2(vL.x*0.35,vL.z*2.2)).b); c *= 1.0-0.7*smoothstep(0.42,0.5,abs(fract(x)-0.5))*(1.0-smoothstep(0.03,0.12,px)); }
        // רטוב וירוק ליד קו המים
        c *= mix(vec3(0.34,0.38,0.30), vec3(1.0), smoothstep(0.25,0.75,vPy+0.2*texture2D(uNoise,q/3.0).r)); gR = 0.9; }
      diffuseColor.rgb = c; }`);
  };
  return m;
}
