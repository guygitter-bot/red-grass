// מה שקורה אחרי ציור העולם: עננים נפחיים, אובך אטמוספרי, זוהר, טשטוש תנועה וצבע
import * as THREE from 'three';
import { AIR, CLOUD, FULL, HASH, SKYUV } from './glsl.js';

const RAY = /* glsl */ `
uniform sampler2D uDepth; uniform mat4 uInvProj; uniform mat3 uRot; uniform float uCamY;
vec3 viewPos(vec2 uv, float z){ vec4 p = uInvProj*vec4(uv*2.0-1.0, z*2.0-1.0, 1.0); return p.xyz/p.w; }
`;

const CLOUDS = /* glsl */ `
precision highp float; precision highp sampler3D;
varying vec2 vUv;
uniform sampler2D uSky, uHist; uniform vec3 uSun, uSunCol; uniform float uTick, uNear, uKeep, uAmb; uniform mat4 uPrevVP; uniform vec3 uMove;
${HASH}${SKYUV}${AIR}${CLOUD}${RAY}
float hg(float m, float g){ return (1.0-g*g)/(4.0*PI_*pow(1.0+g*g-2.0*g*m,1.5)); }
void main(){
  float z = texture2D(uDepth, vUv).r;
  vec3 v = viewPos(vUv, z);
  float dist = z>=1.0 ? 1e9 : length(v);
  vec3 rd = normalize(uRot*v);
  gl_FragColor = vec4(0.0,0.0,0.0,1.0);
  if(uCloud.z<0.05) return;
  if(dist<uNear) dist = 1e9; // מאחורי המטוס ממשיכים לצייר ענן, אחרת נשאר שובל ריק כשהוא זז
  float t0, t1;
  float a = (uCloud.x-uCamY)/rd.y, b = (uCloud.y-uCamY)/rd.y;
  if(uCamY>uCloud.x && uCamY<uCloud.y){ t0 = 0.0; t1 = max(a,b); }
  else { t0 = min(a,b); t1 = max(a,b); if(t1<0.0) return; t0 = max(t0,0.0); }
  t1 = min(min(t1, dist), 48000.0);
  if(t0>=t1) return;
  float n = fract(h12(gl_FragCoord.xy)+uTick*0.618034);
  float mu = dot(rd,uSun);
  float ph = mix(hg(mu,0.62), hg(mu,-0.18), 0.42)*4.0*PI_;
  vec3 amb = texture2D(uSky, vec2(vUv.x, 0.85)).rgb*uAmb*3.2 + texture2D(uSky, skyUv(vec3(rd.x,0.12,rd.z))).rgb*0.55*uAmb;
  amb = mix(amb, vec3(dot(amb,vec3(0.3,0.5,0.2)))*1.15, 0.55);
  float T = 1.0; vec3 C = vec3(0.0); float hit = 0.0, wsum = 0.0;
  float span = t1-t0;
  // צעדים קצרים קרוב וארוכים רחוק
  float near = max(span/float(STEPS), 1.0), cur = t0, len = min(span, 14000.0+t0*0.4);
  for(int i=0;i<STEPS;i++){
    float k0 = float(i)/float(STEPS), k1 = float(i+1)/float(STEPS);
    float s0 = t0+len*pow(k0,1.5), s1 = t0+len*pow(k1,1.5);
    float t = mix(s0,s1,n), ds = s1-s0;
    if(t>t1) break;
    vec3 p = vec3(uCamMod.x+rd.x*t, uCamY+rd.y*t, uCamMod.y+rd.z*t);
    float d = cloudD(p, t<9000.0);
    if(d>0.004){
      float od = 0.0;
      for(int j=0;j<LIGHT;j++){ float l = 45.0*pow(2.1,float(j)); od += cloudD(p+uSun*l, false)*l*0.9; }
      float h = (p.y-uCloud.x)/(uCloud.y-uCloud.x);
      float beer = max(exp(-od*0.0075), exp(-od*0.0016)*0.42);
      float powder = 1.0-0.62*exp(-d*7.0);
      vec3 S = uSunCol*beer*powder*ph*1.05 + amb*(0.42+0.58*h);
      float e = exp(-d*ds*0.021);
      vec3 fog = airT(uCamY, p.y, t);
      vec3 ins = texture2D(uSky, skyUv(vec3(rd.x, max(rd.y,0.0), rd.z))).rgb;
      S = S*fog + ins*(1.0-fog);
      C += T*(1.0-e)*S; hit += T*(1.0-e)*t; wsum += T*(1.0-e);
      T *= e;
      if(T<0.02) break;
    }
  }
  vec4 o = vec4(C, T);
  float th = wsum>0.01 ? hit/wsum : (t0+min(t1,t0+len))*0.5;
  vec4 q = uPrevVP*vec4(rd*th+uMove, 1.0);
  vec2 pu = q.xy/q.w*0.5+0.5;
  if(q.w>0.0 && pu.x>0.0 && pu.x<1.0 && pu.y>0.0 && pu.y<1.0) o = mix(o, texture2D(uHist, pu), uKeep);
  gl_FragColor = o;
}`;

// הצללת מגע: כמה כל נקודה מוסתרת על ידי מה שסביבה (בין בניינים, מתחת לעצים, לרגלי קירות)
const SHADE = /* glsl */ `
precision highp float; varying vec2 vUv; uniform float uNear, uAspect, uAoR;
${HASH}${RAY}
void main(){
  float z = texture2D(uDepth, vUv).r; vec3 P = viewPos(vUv, z); float D = length(P);
  gl_FragColor = vec4(1.0, min(D, 60000.0), 0.0, 1.0);
  if(z>=1.0 || D<uNear || D>4200.0) return;
  vec3 dx = dFdx(P), dy = dFdy(P); vec3 N = normalize(cross(dx,dy));
  float R = uAoR + D*0.006, rs = clamp(R/(-P.z)*0.9, 0.004, 0.16);
  float a0 = h12(gl_FragCoord.xy)*6.283, occ = 0.0;
  for(int i=0;i<TAPS;i++){
    float f = (float(i)+0.5)/float(TAPS), a = a0+float(i)*2.39996; vec2 u = vUv+vec2(cos(a)/uAspect,sin(a))*rs*f;
    float zz = texture2D(uDepth,u).r; vec3 Q = viewPos(u,zz); if(length(Q)<uNear) continue;
    vec3 d = Q-P; float l = length(d); occ += max(0.0, dot(d,N)/(l+0.001)-0.08-D*0.00002)*smoothstep(R*1.6,R*0.4,l);
  }
  gl_FragColor.r = clamp(1.0-occ/float(TAPS)*2.3, 0.0, 1.0);
}`;
const SOFT = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D uTex; uniform vec2 uPx;
void main(){ vec2 c = texture2D(uTex,vUv).rg; float s = 0.0, w = 0.0;
  for(int i=0;i<4;i++) for(int j=0;j<4;j++){ vec2 q = texture2D(uTex, vUv+(vec2(i,j)-1.5)*uPx).rg; float k = max(0.02, 1.0-abs(q.g-c.g)/(0.03*c.g+1.0)); s += q.r*k; w += k; }
  gl_FragColor = vec4(s/w, c.g, 0.0, 1.0); }`;

const COMPOSE = /* glsl */ `
precision highp float; precision highp sampler3D;
varying vec2 vUv;
uniform sampler2D uScene, uSky, uClouds, uAoTex; uniform float uAoOn; uniform vec3 uSun, uSunCol; uniform float uNear, uIn, uAtm, uCloudOn, uNight, uShade, uGloom, uFlash, uFog; uniform vec3 uFogCol;
${HASH}${SKYUV}${AIR}${CLOUD}${RAY}
void main(){
  float z = texture2D(uDepth, vUv).r;
  vec3 v = viewPos(vUv, z);
  float dist = length(v);
  vec3 rd = normalize(uRot*v);
  vec3 col = texture2D(uScene, vUv).rgb;
  vec3 sky = texture2D(uSky, skyUv(rd)).rgb;
  // סערה: השמיים והאובך מאפירים ומחשיכים
  vec3 murk = vec3(0.16,0.19,0.23)*dot(texture2D(uSky, skyUv(vec3(rd.x,0.1,rd.z))).rgb, vec3(0.45));
  murk *= 1.7*mix(1.0, 0.6, smoothstep(0.0,0.5,abs(rd.y))); sky = mix(sky, murk, uGloom);
  if(z>=1.0){
    if(uAtm>0.5){
      col = sky;
      float m = dot(rd,uSun)-uGloom*0.1;
      vec3 T = airT(uCamY, uCamY+max(rd.y,0.0)*60000.0, 60000.0);
      float disc = uNight>0.5 ? smoothstep(0.99994,0.99997,m)*2.2 : smoothstep(0.999955,0.99998,m)*90.0;
      col += disc*T*uSunCol + uSunCol*pow(max(m,0.0),900.0)*(uNight>0.5?0.05:0.6);
      if(uNight>0.5 && rd.y>0.0){
        vec3 g = rd*190.0; vec3 id = floor(g); float h = h12(id.xy+id.z*17.3);
        float s = smoothstep(0.35,0.0,length(fract(g)-0.5))*step(0.985,h);
        col += s*vec3(0.8,0.9,1.0)*(0.25+2.0*fract(h*913.0))*0.5*smoothstep(0.0,0.35,rd.y);
      }
    } else col = mix(vec3(0.42,0.68,0.95), vec3(0.16,0.42,0.86), clamp(rd.y*1.4,0.0,1.0));
  } else {
    if(dist>uNear){
      if(uAoOn>0.5){ float ao = mix(1.0, texture2D(uAoTex, vUv).r, 1.0-smoothstep(1800.0,4000.0,dist)); col *= mix(vec3(ao), vec3(1.0), 0.12); }
      if(uCloudOn>0.5 && uShade>0.0){
        // צל העננים על הקרקע
        float y = uCamY+rd.y*dist;
        if(y<uCloud.x){ vec2 w = uCamMod+rd.xz*dist+uSun.xz/max(uSun.y,0.12)*(uCloud.x+250.0-y); col *= 1.0-uShade*smoothstep(0.15,0.75,cover(w)); }
      }
      if(uAtm>0.5){
        vec3 T = airT(uCamY, uCamY+rd.y*dist, dist);
        vec3 h = texture2D(uSky, skyUv(normalize(vec3(rd.x, clamp(rd.y,0.012,0.25), rd.z)))).rgb;
        h = mix(h, murk, uGloom);
        col = col*T + h*(1.0-T);
        col = mix(col, murk, uGloom*(1.0-exp(-dist*0.00010)));
      }
    } else if(uIn>0.0) { float T = exp(-uIn*dist*0.012); col = mix(uFogCol, col, T); }
  }
  if(uCloudOn>0.5 && dist>uNear){ vec4 c = texture2D(uClouds, vUv); float w = dot(c.rgb,vec3(0.33)); vec3 k = mix(c.rgb, vec3(w*0.6+w*w*0.5)*vec3(0.26,0.30,0.36), uGloom); float far = uGloom*exp(-abs(rd.y)*11.0); k = mix(k*(1.0+uFlash*3.0), murk*(1.0-c.a), far); col = col*c.a + k; }
  if(dist>uNear) col += uFlash*vec3(0.30,0.36,0.55)*(z>=1.0 ? 0.5 : mix(0.15, 0.5, smoothstep(4000.0,40000.0,dist)));
  // ערפל על הקרקע: סמיך למטה, ודליל קצת כלפי מעלה
  if(uFog>0.0){ float D = z>=1.0 ? mix(2600.0, 420.0, smoothstep(0.0,0.7,rd.y)) : dist; vec3 f = texture2D(uSky, skyUv(normalize(vec3(rd.x,0.12,rd.z)))).rgb; col = mix(mix(f, vec3(dot(f,vec3(0.33))), 0.75)*0.92, col, exp(-D*uFog)); }
  gl_FragColor = vec4(min(col, vec3(120.0)), 1.0);
}`;

const BRIGHT = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D uTex; uniform vec2 uPx; uniform float uCut;
void main(){ vec3 c = vec3(0.0);
  for(int i=-1;i<=1;i++) for(int j=-1;j<=1;j++) c += min(texture2D(uTex, vUv+vec2(i,j)*uPx*1.3).rgb, vec3(24.0));
  c /= 9.0; float l = max(c.r,max(c.g,c.b)); gl_FragColor = vec4(c*smoothstep(uCut,uCut*2.2,l), 1.0); }`;
const BLUR = /* glsl */ `
precision highp float; varying vec2 vUv; uniform sampler2D uTex; uniform vec2 uDir;
void main(){ vec3 c = texture2D(uTex,vUv).rgb*0.2; float w = 0.2;
  for(int i=1;i<7;i++){ float g = exp(-float(i*i)/14.0)*0.2; c += (texture2D(uTex,vUv+uDir*float(i)).rgb+texture2D(uTex,vUv-uDir*float(i)).rgb)*g; w += 2.0*g; }
  gl_FragColor = vec4(c/w,1.0); }`;

const FINAL = /* glsl */ `
precision highp float; varying vec2 vUv;
uniform sampler2D uTex, uB1, uB2; uniform mat4 uPrevVP; uniform vec3 uMove; uniform float uShutter, uNear, uExp, uBloom, uTick, uAspect, uSpeed, uFlash; uniform vec3 uSunScr, uTint; uniform float uRain, uRainAt, uDry; uniform vec4 uRainDir;
${HASH}${RAY}
// גשם: טיפות שזזות כולן באותו כיוון ביחס למצלמה. סביב הציר הזה כל שכבה היא גליל ברדיוס אחר
float rain(vec3 d){
  float c = dot(d,uRainDir.xyz); vec3 s = normalize(abs(uRainDir.y)<0.9 ? cross(uRainDir.xyz,vec3(0,1,0)) : cross(uRainDir.xyz,vec3(1,0,0))), t = cross(uRainDir.xyz,s);
  float a = atan(dot(d,t),dot(d,s))/6.2831853+0.5, k = c/max(sqrt(1.0-c*c),0.02), o = 0.0;
  for(int i=0;i<RAIN;i++){ float f = float(i), R = 1.3+f*2.1, L = 1.0+uRainDir.w*0.022, n = 110.0+f*90.0;
    float u = a*n, id = floor(u), h = h12(vec2(id,f*17.0+3.0)); float y = (k*R+uRainAt)/L+h*61.0, j = h12(vec2(id*1.7+f,mod(floor(y),997.0)));
    float w = abs(fract(u)-0.5-(h-0.5)*0.5); o += step(j,0.34)*smoothstep(0.16,0.0,w)*smoothstep(0.0,0.2,fract(y))*smoothstep(0.45,0.2,fract(y))*(0.75-f*0.13)*smoothstep(26.0,7.0,abs(k)*R); }
  return o;
}
vec3 aces(vec3 x){
  x = mat3(0.59719,0.07600,0.02840, 0.35458,0.90834,0.13383, 0.04823,0.01566,0.83777)*x;
  x = (x*(x+0.0245786)-0.000090537)/(x*(0.983729*x+0.4329510)+0.238081);
  return clamp(mat3(1.60475,-0.10208,-0.00327, -0.53108,1.10813,-0.07276, -0.07367,-0.00605,1.07602)*x, 0.0, 1.0);
}
void main(){
  float z = texture2D(uDepth, vUv).r;
  vec3 v = viewPos(vUv, min(z,0.99999));
  float dist = length(v);
  vec3 c = texture2D(uTex, vUv).rgb;
  #if TAPS > 0
  if(uShutter>0.0 && dist>uNear){
    // טשטוש תנועה: איפה הנקודה הזאת הייתה בתמונה הקודמת
    vec4 q = uPrevVP*vec4(uRot*v+uMove, 1.0);
    vec2 vel = (vUv-(q.xy/q.w*0.5+0.5))*uShutter;
    float l = length(vel); if(q.w<=0.0) vel = vec2(0.0); if(l>0.07) vel *= 0.07/l;
    float n = h12(gl_FragCoord.xy+uTick)-0.5, w = 1.0;
    for(int i=0;i<TAPS;i++){
      vec2 p = vUv-vel*((float(i)+0.5+n)/float(TAPS)-0.5);
      float d = length(viewPos(p, min(texture2D(uDepth,p).r,0.99999)));
      float k = d>uNear ? 1.0 : 0.0;
      c += texture2D(uTex,p).rgb*k; w += k;
    }
    c /= w;
  }
  #endif
  vec3 b = texture2D(uB1,vUv).rgb*0.6+texture2D(uB2,vUv).rgb*0.9;
  c += b*uBloom;
  if(uSunScr.z>0.0){ vec2 d = (vUv-uSunScr.xy)*vec2(uAspect,1.0); c += vec3(1.0,0.86,0.62)*uSunScr.z*(0.16*exp(-dot(d,d)*7.0)+0.10*exp(-abs(d.y)*70.0-abs(d.x)*2.5)); }
  // uDry: מה שקרוב מזה הוא פנים התא, ושם לא יורד גשם
  if(uRain>0.01 && dist>uDry) c += rain(normalize(v))*uRain*(vec3(0.012,0.014,0.017)+b*0.25+c*0.28);
  c *= uExp*uTint*(1.0+uFlash*0.35);
  c = aces(c*1.35);
  // צבע: מעט ניגוד, צללים קרירים ואורות חמים
  float l = dot(c,vec3(0.2126,0.7152,0.0722));
  c = mix(vec3(l), c, 1.10);
  c += (vec3(0.012,0.002,-0.014)*(l-0.45));
  vec2 e = (vUv-0.5)*vec2(min(uAspect,1.6),1.0); c *= 1.0-(0.17+0.25*uSpeed)*smoothstep(0.32,1.05,length(e));
  c = pow(clamp(c,0.0,1.0), vec3(1.0/2.2));
  c += (h12(gl_FragCoord.xy+uTick*7.0)-0.5)*0.014;
  gl_FragColor = vec4(c,1.0);
}`;

export class Post {
  constructor(renderer, tier, sky, n3) {
    this.r = renderer;
    this.tier = tier;
    this.cam = new THREE.Camera();
    this.quad = new THREE.Mesh(new THREE.PlaneGeometry(2, 2));
    this.quad.frustumCulled = false;
    this.scene = new THREE.Scene();
    this.scene.add(this.quad);
    const v = (x) => ({ value: x });
    // משתנים משותפים לכל השלבים
    this.u = {
      uDepth: v(null), uInvProj: v(new THREE.Matrix4()), uRot: v(new THREE.Matrix3()), uCamY: v(0), uHaze: sky.u.uHaze, uSky: v(sky.rt.texture), uSun: sky.u.uSun, uSunCol: v(new THREE.Vector3()),
      uN3: v(n3), uCloud: v(new THREE.Vector4(1150, 2500, 0.5, 0)), uCamMod: v(new THREE.Vector2()), uTick: v(0), uNear: v(0), uPrevVP: v(new THREE.Matrix4()), uMove: v(new THREE.Vector3()), uNight: sky.u.uNight,
      uHist: v(null), uKeep: v(0.86), uAmb: v(1), uScene: v(null), uClouds: v(null), uIn: v(0), uFog: v(0), uAtm: v(1), uCloudOn: v(1), uShade: v(0.5), uFogCol: v(new THREE.Vector3(1, 1, 1)),
      uTex: v(null), uB1: v(null), uB2: v(null), uShutter: v(0), uDry: v(0), uExp: v(1), uBloom: v(0.12), uAspect: v(1), uAoR: v(9), uSpeed: v(0), uSunScr: v(new THREE.Vector3()), uTint: v(new THREE.Vector3(1, 1, 1)), uPx: v(new THREE.Vector2()), uGloom: v(0), uFlash: v(0), uRain: v(0), uRainAt: v(0), uRainDir: v(new THREE.Vector4(0, -1, 0, 0)), uCut: v(2.2), uAoTex: v(null), uAoOn: v(0), uDir: v(new THREE.Vector2()),
    };
    const mat = (fs, defines) => new THREE.ShaderMaterial({ uniforms: this.u, vertexShader: FULL, fragmentShader: fs, ...(defines ? { defines } : {}), depthTest: false, depthWrite: false });
    this.m = {
      clouds: mat(CLOUDS, { STEPS: tier.steps, LIGHT: tier.id === 'full' ? 5 : 3 }),
      shade: mat(SHADE, { TAPS: tier.ao || 1 }), soft: mat(SOFT), compose: mat(COMPOSE), bright: mat(BRIGHT), blur: mat(BLUR), final: mat(FINAL, { TAPS: tier.blur, RAIN: tier.id === 'full' ? 4 : tier.id === 'phone' ? 3 : 2 }),
    };
    const hf = (extra) => new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, depthBuffer: false, ...extra });
    const depth = new THREE.DepthTexture(4, 4, THREE.FloatType);
    depth.format = THREE.DepthFormat;
    this.main = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: tier.msaa, depthTexture: depth });
    this.comp = hf();
    this.c = [hf(), hf()];
    this.a = [hf(), hf()];
    this.b = [hf(), hf(), hf(), hf()];
    this.prevCam = new THREE.Vector3();
    this.vp = new THREE.Matrix4();
    this.fresh = true;
  }

  size(w, h) {
    this.w = Math.max(8, Math.round(w));
    this.h = Math.max(8, Math.round(h));
    this.main.setSize(this.w, this.h);
    this.comp.setSize(this.w, this.h);
    const s = (t, k) => t.setSize(Math.max(4, Math.round(this.w * k)), Math.max(4, Math.round(this.h * k)));
    this.c.forEach((t) => {
      s(t, this.tier.cloud);
    });
    this.a.forEach((t) => {
      s(t, 0.5);
    });
    s(this.b[0], 1 / 4);
    s(this.b[1], 1 / 4);
    s(this.b[2], 1 / 14);
    s(this.b[3], 1 / 14);
    this.u.uAspect.value = this.w / this.h;
    this.fresh = true;
  }

  pass(m, rt) {
    this.quad.material = m;
    this.r.setRenderTarget(rt);
    this.r.render(this.scene, this.cam);
  }

  /** camera = המצלמה (קרובה ל-0), world = מקומה האמיתי בעולם. fx = סצנת אש / שובלים שמצוירת אחרי האובך */
  render(camera, world, dt, o, fx) {
    const u = this.u;
    const r = this.r;
    camera.updateMatrixWorld();
    u.uDepth.value = this.main.depthTexture;
    u.uInvProj.value.copy(camera.projectionMatrixInverse);
    u.uRot.value.setFromMatrix4(camera.matrixWorld);
    u.uCamY.value = world.y;
    const mod = (a) => ((a % 65536) + 65536) % 65536;
    u.uCamMod.value.set(mod(world.x), mod(world.z));
    u.uTick.value = (u.uTick.value + 1) % 1024;
    if (this.fresh) this.prevCam.copy(world);
    u.uMove.value.subVectors(world, this.prevCam);
    const rotOnly = new THREE.Matrix4().extractRotation(camera.matrixWorldInverse);
    const vp = new THREE.Matrix4().multiplyMatrices(camera.projectionMatrix, rotOnly);
    u.uPrevVP.value.copy(this.fresh ? vp : this.vp);
    u.uKeep.value = this.fresh ? 0 : 0.88;
    u.uShutter.value = this.fresh || !o.blur ? 0 : Math.min(1.5, (0.55 * (1 / 45)) / Math.max(dt, 1 / 240)) * o.blur;
    u.uAtm.value = o.atm ? 1 : 0;
    u.uCloudOn.value = o.clouds ? 1 : 0;
    u.uExp.value = o.exp;
    r.autoClear = false;
    if (o.clouds) {
      u.uHist.value = this.c[1].texture;
      this.pass(this.m.clouds, this.c[0]);
      u.uClouds.value = this.c[0].texture;
      this.c.reverse();
    }
    const ao = this.tier.ao && o.pbr !== false;
    u.uAoOn.value = ao ? 1 : 0;
    if (ao) {
      this.pass(this.m.shade, this.a[0]);
      u.uTex.value = this.a[0].texture;
      u.uPx.value.set(1 / this.a[0].width, 1 / this.a[0].height);
      this.pass(this.m.soft, this.a[1]);
      u.uAoTex.value = this.a[1].texture;
    }
    u.uScene.value = this.main.texture;
    this.pass(this.m.compose, this.comp);
    if (fx) r.render(fx, camera);
    u.uTex.value = this.comp.texture;
    u.uPx.value.set(1 / this.w, 1 / this.h);
    this.pass(this.m.bright, this.b[0]);
    const blur = (a, b, k) => {
      u.uTex.value = a.texture;
      u.uDir.value.set(k / a.width, 0);
      this.pass(this.m.blur, b);
      u.uTex.value = b.texture;
      u.uDir.value.set(0, k / a.height);
      this.pass(this.m.blur, a);
    };
    blur(this.b[0], this.b[1], 1);
    u.uTex.value = this.b[0].texture;
    u.uCut.value = 0.0001;
    this.pass(this.m.bright, this.b[2]);
    u.uCut.value = o.cut ?? 2.2;
    blur(this.b[2], this.b[3], 1.2);
    u.uB1.value = this.b[0].texture;
    u.uB2.value = this.b[2].texture;
    u.uTex.value = this.comp.texture;
    this.pass(this.m.final, null);
    this.vp.copy(vp);
    this.prevCam.copy(world);
    this.fresh = false;
  }

  dispose() {
    [this.main, this.comp, ...this.c, ...this.a, ...this.b].forEach((t) => {
      t.dispose();
    });
    this.main.depthTexture?.dispose();
    Object.values(this.m).forEach((m) => {
      m.dispose();
    });
  }
}
