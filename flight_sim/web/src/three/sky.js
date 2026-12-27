// השמיים: פיזור אור באטמוספירה (Rayleigh + Mie) מחושב לטבלה קטנה, ומשמש גם לשמיים, גם לאובך וגם להשתקפויות
import * as THREE from 'three';
import { AIR, FULL, SKYUV } from './glsl.js';

export const TIMES = [
  { id: 'morning', name: 'בוקר', el: 24, az: 112, haze: 0.6, exp: 0.95 },
  { id: 'noon', name: 'צהריים', el: 47, az: 232, haze: 0.5, exp: 0.82 },
  { id: 'sunset', name: 'שקיעה', el: 5.5, az: 283, haze: 0.75, exp: 1.25, tint: [1.16, 0.93, 0.98] },
  { id: 'night', name: 'לילה', el: 34, az: 215, haze: 0.6, exp: 1, night: true },
];

export function sunDir(t) {
  const e = (t.el * Math.PI) / 180;
  const a = (t.az * Math.PI) / 180;
  return new THREE.Vector3(Math.sin(a) * Math.cos(e), Math.sin(e), -Math.cos(a) * Math.cos(e));
}
/** צבע השמש אחרי שעברה באטמוספירה, לפי גובה המטוס */
export function sunColor(t, alt) {
  const e = (t.el * Math.PI) / 180;
  const am = 1 / (Math.sin(e) + 0.15 * (t.el + 3.885) ** -1.253);
  const r = 8000 * Math.exp(-alt / 8000) * am;
  const m = 1500 * Math.exp(-alt / 1500) * am * 3.3e-5 * t.haze * 0.5;
  const c = [5.8e-6, 13.5e-6, 33.1e-6].map((b) => Math.exp(-b * r - m));
  return t.night ? [c[0] * 0.5, c[1] * 0.72, c[2] * 1.35] : c;
}

const LUT = /* glsl */ `
precision highp float;
varying vec2 vUv;
uniform vec3 uSun; uniform float uAlt; uniform float uNight;
${SKYUV}
${AIR}
const float R0 = 6360e3, R1 = 6440e3;
float sph(vec3 o, vec3 d, float r){ float b = dot(o,d), c = dot(o,o)-r*r, q = b*b-c; return q<0.0 ? -1.0 : -b+sqrt(q); }
vec2 dens(float h){ return vec2(exp(-h/HR), exp(-h/HM)); }
void main(){
  float az = (vUv.x-0.5)*2.0*PI_, el = vUv.y*vUv.y*PI_*0.5;
  el = max(el, 0.004);
  vec3 d = vec3(cos(az)*cos(el), sin(el), sin(az)*cos(el));
  vec3 o = vec3(0.0, R0+max(uAlt,10.0), 0.0);
  float L = sph(o,d,R1);
  const int N = 24;
  vec2 od = vec2(0.0); vec3 sr = vec3(0.0), sm = vec3(0.0), ms = vec3(0.0);
  float prev = 0.0;
  for(int i=0;i<N;i++){
    float t1 = L*pow(float(i+1)/float(N), 2.4), ds = t1-prev, t = prev+ds*0.5; prev = t1;
    vec3 p = o+d*t; float h = max(length(p)-R0, 0.0);
    vec2 k = dens(h)*ds; od += k;
    float LL = sph(p,uSun,R1); vec2 ol = vec2(0.0);
    for(int j=0;j<6;j++){ vec3 q = p+uSun*LL*(float(j)+0.5)/6.0; ol += dens(max(length(q)-R0,0.0))*LL/6.0; }
    vec3 T = exp(-(BR*(od.x+ol.x) + BM*1.1*(od.y+ol.y)));
    sr += k.x*T; sm += k.y*T;
    // פיזור חוזר, בקירוב: אור שמגיע מכל הכיוונים
    vec3 Tv = exp(-(BR*od.x + BM*1.1*od.y));
    ms += (k.x*BR + k.y*BM)*Tv*exp(-BR*ol.x*0.35);
  }
  float mu = dot(d,uSun), g = 0.77;
  float pr = 3.0/(16.0*PI_)*(1.0+mu*mu);
  float pm = 3.0/(8.0*PI_)*((1.0-g*g)*(1.0+mu*mu))/((2.0+g*g)*pow(1.0+g*g-2.0*g*mu,1.5));
  float up = clamp(uSun.y*2.5+0.12, 0.0, 1.0);
  vec3 c = 20.0*(sr*BR*pr + sm*BM*pm*0.75) + ms*1.05*up*vec3(0.92,1.0,1.08);
  if(uNight>0.5) c = dot(c,vec3(0.2,0.5,0.3))*vec3(0.030,0.050,0.105) + vec3(0.004,0.0045,0.006)*exp(-el*6.0);
  gl_FragColor = vec4(c,1.0);
}`;

export class Sky {
  constructor(renderer) {
    this.r = renderer;
    this.rt = new THREE.WebGLRenderTarget(256, 128, { type: THREE.HalfFloatType, depthBuffer: false, wrapS: THREE.RepeatWrapping, wrapT: THREE.ClampToEdgeWrapping });
    this.u = { uSun: { value: new THREE.Vector3() }, uAlt: { value: 0 }, uHaze: { value: 1 }, uNight: { value: 0 } };
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2), new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: FULL, fragmentShader: LUT, depthTest: false, depthWrite: false }));
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    this.cam = new THREE.Camera();
    this.alt = -1e9;
    // סביבה להשתקפויות על המתכת והזכוכית: אותם שמיים, עם קרקע מתחת
    this.envScene = new THREE.Scene();
    this.envU = { uSky: { value: this.rt.texture }, uGround: { value: new THREE.Color() } };
    this.envScene.add(new THREE.Mesh(new THREE.SphereGeometry(10, 48, 24), new THREE.ShaderMaterial({
      side: THREE.BackSide, uniforms: this.envU, depthWrite: false,
      vertexShader: 'varying vec3 vD; void main(){ vD = position; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec3 vD; uniform sampler2D uSky; uniform vec3 uGround; ${SKYUV}
        void main(){ vec3 d = normalize(vD); vec3 s = texture2D(uSky, skyUv(d)).rgb;
          vec3 g = mix(texture2D(uSky, skyUv(vec3(d.x,0.02,d.z))).rgb*0.75, uGround, smoothstep(0.0,-0.35,d.y));
          float city = step(d.y, 0.05+0.05*fract(sin(floor(atan(d.z,d.x)*22.0)*12.9)*437.5));
          s = mix(s, s*0.45+uGround*0.35, city);
          gl_FragColor = vec4(d.y>0.0 ? s : g, 1.0); }`,
    })));
    this.pmrem = new THREE.PMREMGenerator(renderer);
  }

  set(time, alt) {
    this.time = time;
    this.u.uSun.value.copy(sunDir(time));
    this.u.uHaze.value = time.haze;
    this.u.uNight.value = time.night ? 1 : 0;
    this.alt = -1e9;
    this.update(alt);
    const c = sunColor(time, 0);
    const k = time.night ? 0.008 : 0.27 * Math.max(0.16, this.u.uSun.value.y);
    this.envU.uGround.value.setRGB(0.86 * c[0] * k * 1.6, 0.8 * c[1] * k * 1.6, 0.68 * c[2] * k * 1.6);
    const old = this.env;
    this.env = this.pmrem.fromScene(this.envScene, 0, 0.1, 100);
    old?.dispose();
    return this.env.texture;
  }

  update(alt) {
    if (Math.abs(alt - this.alt) < 60 + this.alt * 0.04) return;
    this.alt = Math.max(0, alt);
    this.u.uAlt.value = this.alt;
    const p = this.r.getRenderTarget();
    this.r.setRenderTarget(this.rt);
    this.r.render(this.scene, this.cam);
    this.r.setRenderTarget(p);
  }

  dispose() {
    this.rt.dispose();
    this.env?.dispose();
    this.pmrem.dispose();
  }
}
