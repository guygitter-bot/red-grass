// הים מקרוב: רשת שעולה ויורדת עם הגלים (אותה נוסחה כמו הפיזיקה), השתקפות של השמיים והמעגן, קצף, ושובל מאחורי היאכטה
import * as THREE from 'three';
import { HASH, SKYUV } from '../three/glsl.js';
import { N, WAVE_GLSL } from './waves.js';

const V2 = () => new THREE.Vector2();
export function seaUniforms(U) {
  const v = (x) => ({ value: x });
  return {
    uAmp: v(new Array(N).fill(0)), uPhase: v(new Array(N).fill(0)), uDir: v(Array.from({ length: N }, V2)), uPort: v(0), uWind: v(0.2), uWindDir: v(V2()), uGloomS: v(0),
    uBoat: v(new THREE.Vector4(0, 0, 0, 1)), uGo: v(0), uWarm: v(0),
    uTime: U.uTime, uWave: U.uWave, uNoise: U.uNoise, uSky: U.uSky, uRefl: U.uRefl, uReflM: U.uReflM, uReflOn: U.uReflOn, uSunDir: U.uSunDir, uSunRgb: U.uSunRgb, uAmbient: U.uAmbient, uEye: U.uEye,
  };
}

/** טבעות סביב המצלמה: צפופות קרוב, רחוקות עד האופק */
function disc(rings, segs) {
  const pos = [0, 0, 0];
  const idx = [];
  let r = 0.6;
  for (let i = 0; i < rings; i += 1) {
    for (let k = 0; k < segs; k += 1) {
      const a = (k / segs) * Math.PI * 2;
      pos.push(Math.cos(a) * r, 0, Math.sin(a) * r);
    }
    r += Math.max(0.42, r * (i > rings * 0.72 ? 0.2 : 0.052));
  }
  pos.forEach((_, i) => {
    pos[i] *= 1;
  });
  for (let k = 0; k < segs; k += 1) {
    idx.push(0, 1 + ((k + 1) % segs), 1 + k);
    for (let i = 0; i < rings - 1; i += 1) {
      const a = 1 + i * segs + k;
      const b = 1 + i * segs + ((k + 1) % segs);
      idx.push(a, b, a + segs, b, b + segs, a + segs);
    }
  }
  const g = new THREE.BufferGeometry();
  g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
  g.setIndex(idx);
  return g;
}

export class Water {
  constructor(U, tier) {
    this.u = seaUniforms(U);
    const full = tier.id === 'full';
    const defines = tier.lite ? { LITE: 1 } : {};
    this.mat = new THREE.ShaderMaterial({
      uniforms: this.u, defines,
      vertexShader: /* glsl */ `varying vec3 vW; varying float vFade; ${WAVE_GLSL}
        void main(){ vec4 p = modelMatrix*vec4(position,1.0); float r = length(position.xz); vFade = 1.0-smoothstep(500.0,2600.0,r);
          p.y += wave(p.xz, vFade).x; vW = p.xyz; gl_Position = projectionMatrix*viewMatrix*p; }`,
      fragmentShader: /* glsl */ `precision highp float; varying vec3 vW; varying float vFade;
        uniform sampler2D uWave, uNoise, uSky, uRefl; uniform mat4 uReflM; uniform float uReflOn, uTime, uAmbient, uWind, uGo, uWarm, uGloomS; uniform vec3 uSunDir, uSunRgb, uEye; uniform vec2 uWindDir; uniform vec4 uBoat;
        ${HASH}${SKYUV}${WAVE_GLSL}
        vec2 slope(vec2 p){ return texture2D(uWave,p).rg-0.5; }
        void main(){
          vec2 p = vW.xz; vec2 d = p-uBoat.xy; vec2 L = vec2(d.x*uBoat.z-d.y*uBoat.w, d.x*uBoat.w+d.y*uBoat.z); // קדימה, ימינה
          float q = clamp((L.x+6.2)/12.4,0.0,1.0); float hw = 2.0*(1.0-pow(clamp((q-0.42)/0.58,0.0,1.0),2.1))*mix(0.8,1.0,smoothstep(0.0,0.4,q));
          float in_ = max(abs(L.x)-6.2, abs(L.y)-hw);
          if(in_<-0.22) discard; // בתוך גוף היאכטה אין מים
          vec3 V = uEye-vW; float D = length(V); V /= D; float t = uTime;
          vec3 wv = wave(p, vFade); float sh = shelter(p.y);
          float rough_ = mix(0.35,1.0,sh)*uWind;
          vec2 g = -wv.yz*0.0;
          float gust = 0.55+0.9*texture2D(uNoise, p/420.0-uWindDir*t*0.006).r; // כתמי רוח שזזים על המים
          vec2 w = uWindDir*t;
          vec2 rip = slope(p/11.0-w*0.034)*0.9 + slope(p.yx/4.7-w.yx*0.06).yx*0.8*(1.0-smoothstep(30.0,190.0,D))
          #ifndef LITE
            + slope(p/1.9-w*0.11)*0.55*(1.0-smoothstep(6.0,46.0,D))
          #endif
            + slope(p/39.0-w*0.012)*0.9 + slope(p.yx/143.0-w.yx*0.006).yx*0.9;
          g += rip*(0.10+0.62*rough_)*gust*(1.0-0.55*smoothstep(200.0,3000.0,D));
          vec2 big = wv.yz; 
          vec3 N = normalize(vec3(-big.x-g.x, 1.0, -big.y-g.y));
          float nv = dot(N,V); if(nv<0.04){ N = normalize(N+V*(0.04-nv)*1.4); nv = max(dot(N,V),0.03); }
          vec3 R = reflect(-V,N); R.y = abs(R.y)+0.012; R = normalize(R);
          float F = 0.02+0.98*pow(1.0-nv,5.0); F = min(F, mix(0.90,0.62,clamp(rough_*1.1,0.0,1.0)));
          vec3 sky = texture2D(uSky, skyUv(R)).rgb;
          vec3 murk = vec3(0.16,0.19,0.23)*dot(texture2D(uSky, skyUv(vec3(R.x,0.12,R.z))).rgb, vec3(0.45))*0.95; sky = mix(sky, murk, uGloomS);
          if(uReflOn>0.5){ vec4 c4 = uReflM*vec4(vW.x,0.0,vW.z,1.0); vec2 u = c4.xy/c4.w+(g*vec2(0.55,1.0)+big*0.4)*clamp(26.0/D+0.10,0.0,0.42)*vec2(0.55,1.0);
            float e = smoothstep(0.0,0.02,u.y); u.x = clamp(u.x,0.003,0.997); u.y = min(u.y,0.997); float bl = 0.004+0.012*smoothstep(30.0,300.0,D); vec4 c = texture2D(uRefl,u);
            #ifndef LITE
            c = c*0.4+0.3*texture2D(uRefl,u+vec2(0.0,bl))+0.3*texture2D(uRefl,u-vec2(0.0,bl));
            #endif
            sky = mix(sky, c.rgb, c.a*e); }
          // גוף המים: כחול עמוק בים, ירקרק במעגן ובים סוף, ואור שעובר דרך ראש הגל
          vec3 deep = mix(vec3(0.0045,0.030,0.052), vec3(0.003,0.040,0.066), uWarm), harb = mix(vec3(0.012,0.043,0.058), vec3(0.007,0.074,0.100), uWarm);
          vec3 body = mix(harb, deep, sh)*(1.0+1.1*nv); // מלמעלה רואים יותר לתוך המים
          float sun = max(uSunDir.y,0.05); float thin = clamp(wv.x*0.32+0.12,0.0,1.0)*sh;
          float back = pow(max(dot(-V,normalize(uSunDir*vec3(1.0,0.35,1.0))),0.0),3.0);
          vec3 lit = uSunRgb*sun*0.75+uAmbient;
          vec3 col = body*lit*(1.0+0.6*dot(g+big,uSunDir.xz)) + vec3(0.010,0.070,0.066)*thin*lit*(0.45+1.5*back)*(1.0-0.5*uGloomS);
          col = mix(col, sky, F);
          vec3 H = normalize(V+uSunDir); float r = mix(0.0016+0.004*rough_,0.018,smoothstep(60.0,6000.0,D)); float nh = max(dot(N,H),0.0), a = nh*nh*(r-1.0)+1.0;
          col += uSunRgb*min(r/(3.14159*a*a)*(0.02+0.98*pow(1.0-max(dot(V,H),0.0),5.0))*0.42, 22.0)*(1.0-uGloomS);
          // קצף: ראשי גלים שנשברים ברוח, פסי רוח בסערה, וסביב היאכטה
          float fn = texture2D(uWave, p/17.0-w*0.02).b*0.55+texture2D(uWave, p.yx/6.3+0.3).b*0.45; float fn2 = texture2D(uNoise, p/3.4).b;
          float crest = wv.x/(0.25+0.9*uAmp[3]+uAmp[4]+0.8*uAmp[5]) + (length(big)*2.2-0.25);
          float cap = smoothstep(0.75-0.22*uGloomS,1.35-0.15*uGloomS, crest+(fn-0.45)*1.7+(gust-1.0)*0.4)*smoothstep(0.32,0.62,uWind)*sh*(1.0-smoothstep(900.0,3500.0,D));
          float cr = dot(p,vec2(uWindDir.y,-uWindDir.x)), al = dot(p,uWindDir);
          float streak = smoothstep(0.56,0.80, texture2D(uNoise, vec2(cr/7.0, al/110.0)).r)*smoothstep(0.75,1.0,uWind)*0.42*sh*(1.0-smoothstep(120.0,900.0,D));
          float go = clamp(uGo*0.27,0.0,1.4), arm = (6.0-L.x);
          float edge = exp(-max(in_,0.0)*mix(7.0,2.6,clamp(go,0.0,1.0)))*go*smoothstep(7.4,4.5,L.x)*step(-6.6,L.x);
          float vk = arm>0.0 ? exp(-pow((abs(L.y)-0.25-arm*0.335)/(0.22+arm*0.030),2.0))*go*exp(-arm*0.050)*0.95 : 0.0;
          float foam = cap*(0.55+0.6*fn2)+streak+smoothstep(0.30,0.72,(edge*1.25+vk)*(0.45+fn2*0.9+fn*0.35))*0.85;
          foam = clamp(foam,0.0,0.94)*(0.70+0.45*fn2);
          col = mix(col, vec3(0.80,0.86,0.88)*mix(uSunRgb*(sun*0.34+0.10)+uAmbient*0.95, vec3(0.50,0.54,0.58)*(0.25+uAmbient*2.2), uGloomS), clamp(foam,0.0,0.92));
          // מתחת לשמיים קודרים הכול כהה יותר
          gl_FragColor = vec4(col, 1.0); }`,
    });
    this.mesh = new THREE.Mesh(disc(full ? 170 : tier.id === 'phone' ? 128 : 100, full ? 220 : 150), this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = 1;
    // השובל: רצועה לפי המסלול האחרון, יושבת על אותם גלים
    this.max = 70;
    const g = new THREE.BufferGeometry();
    this.tp = new THREE.BufferAttribute(new Float32Array(this.max * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    this.ta = new THREE.BufferAttribute(new Float32Array(this.max * 2 * 3), 3).setUsage(THREE.DynamicDrawUsage);
    g.setAttribute('position', this.tp);
    g.setAttribute('aT', this.ta);
    const ix = [];
    for (let i = 0; i < this.max - 1; i += 1) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    g.setIndex(ix);
    this.trailMat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: /* glsl */ `attribute vec3 aT; varying vec3 vT; varying vec2 vP; ${WAVE_GLSL}
        void main(){ vec3 p = position; p.y = wave(p.xz,1.0).x+0.03; vT = aT; vP = p.xz; vec4 m = viewMatrix*vec4(p,1.0); m.xyz *= 0.992; gl_Position = projectionMatrix*m; }`,
      fragmentShader: /* glsl */ `varying vec3 vT; varying vec2 vP; uniform sampler2D uNoise, uWave; uniform vec3 uSunRgb, uSunDir; uniform float uAmbient, uGloomS;
        void main(){ float n = texture2D(uNoise, vP/2.6).b*0.55+texture2D(uWave, vP/5.0).b*0.6; float e = 1.0-vT.x*vT.x; float a = vT.y*e*smoothstep(0.42,0.86,n+vT.y*0.32*e);
          gl_FragColor = vec4(vec3(0.78,0.85,0.87)*mix(uSunRgb*(max(uSunDir.y,0.05)*0.34+0.10)+uAmbient*0.95, vec3(0.50,0.54,0.58)*(0.25+uAmbient*2.2), uGloomS), a*0.8); }`,
    });
    this.trail = new THREE.Mesh(g, this.trailMat);
    this.trail.frustumCulled = false;
    this.trail.renderOrder = 2;
    this.path = [];
  }

  clear() {
    this.path = [];
  }

  /** eye = מקום המצלמה, b = היאכטה, sea = הגלים, wind = הרוח */
  update(eye, b, sea, wind, { gloom, warm }, dt) {
    const { u } = this;
    this.mesh.position.set(Math.round(eye.x / 2) * 2, 0, Math.round(eye.z / 2) * 2);
    sea.amp.forEach((a, i) => {
      u.uAmp.value[i] = a;
      u.uPhase.value[i] = sea.phase[i];
      u.uDir.value[i].set(...sea.dir[i]);
    });
    u.uPort.value = sea.port;
    u.uWind.value = Math.min(1.1, wind.v / 15);
    u.uWindDir.value.set(-Math.sin(wind.from), Math.cos(wind.from));
    u.uBoat.value.set(b.x, b.z, Math.sin(b.h), Math.cos(b.h));
    u.uGo.value = Math.abs(b.u);
    u.uGloomS.value = gloom;
    u.uWarm.value = warm;
    // השובל
    const s = this.path[0];
    const bx = b.x - Math.sin(b.h) * 5.6;
    const bz = b.z + Math.cos(b.h) * 5.6;
    for (const p of this.path) p.age += dt;
    if (!s || Math.hypot(s.x - bx, s.z - bz) > 0.9) {
      this.path.unshift({ x: bx, z: bz, nx: Math.cos(b.h), nz: Math.sin(b.h), age: 0, k: Math.min(1, Math.abs(b.u) * 0.2 + (b.eng > 0 ? b.eng * 0.55 : -b.eng * 0.4)) });
      if (this.path.length > this.max) this.path.pop();
    }
    for (let i = 0; i < this.max; i += 1) {
      const p = this.path[Math.min(i, this.path.length - 1)];
      const w = 0.85 + p.age * 0.16;
      const a = p.k * Math.exp(-p.age * 0.11) * (1 - i / this.max);
      for (const [k, sg] of [[0, -1], [1, 1]]) {
        this.tp.setXYZ(i * 2 + k, p.x + p.nx * w * sg, 0, p.z + p.nz * w * sg);
        this.ta.setXYZ(i * 2 + k, sg, a, p.age);
      }
    }
    this.tp.needsUpdate = true;
    this.ta.needsUpdate = true;
  }
}
