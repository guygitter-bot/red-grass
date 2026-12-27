// החומרים של העולם: קרקע + ים, בניינים, כבישים ועצים. כולם MeshStandardMaterial עם תוספת שיידר, כדי לקבל אור, צל והשתקפויות.
import * as THREE from 'three';
import { HASH, SKYUV, STREETS } from './glsl.js';

/** U = המשתנים המשותפים (נוצרים ב-world.js) */
export function hook(m, key, U, { vHead = '', vBody = '', vEnd = '', fHead = '', color = '', rough = '', normal = '', emissive = '', out = '' }) {
  m.onBeforeCompile = (s) => {
    Object.assign(s.uniforms, U);
    s.vertexShader = `${vHead}\n${s.vertexShader}`.replace('#include <begin_vertex>', `#include <begin_vertex>\n${vBody}`).replace('#include <fog_vertex>', `#include <fog_vertex>\n${vEnd}`);
    s.fragmentShader = `${fHead}\n${s.fragmentShader}`
      .replace('#include <map_fragment>', `#include <map_fragment>\n${color}`)
      .replace('#include <roughnessmap_fragment>', `#include <roughnessmap_fragment>\n${rough}`)
      .replace('#include <normal_fragment_maps>', `#include <normal_fragment_maps>\n${normal}`)
      .replace('#include <emissivemap_fragment>', `#include <emissivemap_fragment>\n${emissive}`)
      .replace('#include <opaque_fragment>', `${out}\n#include <opaque_fragment>`);
  };
  m.customProgramCacheKey = () => key;
  return m;
}

const COMMON = /* glsl */ `
uniform sampler2D uNoise, uWave, uSky, uRefl; uniform float uTime, uPbr, uGeo, uSea, uNight, uReflOn, uAmbient; uniform vec3 uSunDir, uSunRgb, uEye; uniform mat4 uReflM; uniform vec2 uScreen;
${HASH}${SKYUV}
`;

export function groundMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.95, metalness: 0 });
  return hook(m, 'mh-ground', U, {
    vHead: 'attribute vec4 aLand; attribute float aShore; varying vec3 vW; varying vec4 vLand; varying float vShore; varying vec3 vNW;',
    vBody: 'vW = (modelMatrix*vec4(position,1.0)).xyz; vLand = aLand; vShore = aShore; vNW = normal;',
    fHead: `varying vec3 vW; varying vec4 vLand; varying float vShore; varying vec3 vNW; ${COMMON}${STREETS}
      float gRough; float gBump; vec3 gEmit; bool isW;
      float edge(float d, float w){ return smoothstep(-w, w, d); }
      vec4 nz(vec2 p){ return texture2D(uNoise, p/8192.0); }
      // קרקע של עיר: כביש, קווים, מדרכה, חצר, מכוניות חונות
      vec3 town(vec2 w, float px, vec4 n, vec3 soil, out float ro, out float lamp){
        vec2 S = toStreet(w); vec2 g = S/BLOCK; ivec2 id = ivec2(floor(g)); vec2 q = S-vec2(id)*BLOCK;
        float a = roadU(id.x), b = roadU(id.x+1), c = roadV(id.y), d = roadV(id.y+1);
        float du = min(q.x-a, BLOCK.x-b-q.x), dv = min(q.y-c, BLOCK.y-d-q.y);
        float inside = min(du,dv);
        float aa = max(px*0.7, 0.12);
        vec3 asphalt = vec3(0.060,0.062,0.066)*(0.75+0.55*n.b)*(0.85+0.3*n.r);
        vec3 pave = vec3(0.36,0.34,0.31)*(0.8+0.35*n.b);
        float kind = ihash(id, 3);
        vec3 yard = mix(vec3(0.30,0.28,0.245), vec3(0.10,0.135,0.045), smoothstep(0.42,0.62,n.g))*(0.7+0.5*n.b);
        if(kind<0.07) yard = mix(vec3(0.085,0.15,0.035), vec3(0.055,0.10,0.03), n.g)*(0.75+0.5*n.b);
        yard = mix(yard, soil, 0.25);
        vec3 col = mix(asphalt, pave, edge(inside, aa));
        col = mix(col, yard, edge(inside-2.6, aa));
        // קווים לבנים ומכוניות
        bool alongV = (q.x<a||q.x>BLOCK.x-b);
        float cu = q.x<BLOCK.x*0.5 ? q.x : q.x-BLOCK.x, cv = q.y<BLOCK.y*0.5 ? q.y : q.y-BLOCK.y;
        float half_ = alongV ? (q.x<BLOCK.x*0.5?a:b) : (q.y<BLOCK.y*0.5?c:d);
        float cr = alongV ? cu : cv, al = alongV ? S.y : S.x;
        float fade = 1.0-smoothstep(0.25,1.1,px);
        if(inside<0.0 && fade>0.0 && !(du<0.0&&dv<0.0)){
          float dash = step(0.5, fract(al/6.0));
          float ln = 1.0-edge(abs(cr)-0.09, aa);
          if(half_>10.0){ ln = max((1.0-edge(abs(abs(cr)-0.9)-0.1,aa)), dash*(1.0-edge(abs(abs(cr)-half_*0.5)-0.08,aa)));
            col = mix(col, vec3(0.07,0.11,0.035), (1.0-edge(abs(cr)-0.75,aa))*fade); }
          else ln *= dash;
          col = mix(col, vec3(0.62), ln*fade*0.85);
        }
        if(inside<0.0 && !(du<0.5&&dv<0.5)){
          // מכוניות חונות לאורך המדרכה
          float off = half_-abs(cr)-1.25; float k = floor(al/5.4); float r = h12(vec2(k, float(alongV?id.x*2+(cr>0.0?1:0):id.y*2+7000+(cr>0.0?1:0))));
          vec2 e = vec2(abs(fract(al/5.4)-0.5)*5.4-2.15, abs(off)-0.88);
          float car = (1.0-edge(max(e.x,e.y), aa))*step(r,0.62)*(1.0-smoothstep(0.8,2.6,px));
          vec3 cc = r<0.25?vec3(0.62):r<0.38?vec3(0.03):r<0.48?vec3(0.24):r<0.53?vec3(0.28,0.02,0.02):r<0.58?vec3(0.03,0.07,0.2):vec3(0.42,0.4,0.36);
          float glass = step(abs(fract(al/5.4)-0.5)*5.4,1.25)*step(abs(off),0.72);
          col = mix(col, mix(cc, vec3(0.02,0.03,0.04), glass*step(0.35,abs(fract(al/5.4)-0.5)*5.4)), car);
        }
        float lampd = length(vec2(fract(al/32.0)*32.0-16.0, abs(cr)-half_*0.8));
        lamp = inside<3.0 ? exp(-lampd*lampd/70.0) : 0.12*exp(-inside*0.12);
        ro = inside<0.0 ? 0.82 : 0.92;
        // רחוק מאוד: ממוצע רך, בלי ריצוד
        vec3 avg = mix(vec3(0.17,0.165,0.15), yard, 0.35)*(0.8+0.4*n.a);
        return mix(col, avg, smoothstep(9.0,26.0,px));
      }`,
    color: `
      vec2 w = vW.xz; float px = length(fwidth(w))*0.7;
      vec4 n1 = nz(w), n2 = nz(w*8.0), n3 = nz(w*64.0), n4 = nz(w*512.0);
      float urb = vLand.x, arid = vLand.y, wood = vLand.z, park = vLand.w;
      float slope = 1.0-normalize(vNW).y;
      gRough = 0.95; gBump = 0.0; gEmit = vec3(0.0); isW = vShore<0.0;
      vec3 base;
      float mixn = n2.r*0.5+n3.g*0.35+n4.b*0.15;
      // ארץ ים־תיכונית: עשב יבש, אדמה חומה, חורש ושדות
      vec3 green = mix(vec3(0.125,0.125,0.055), vec3(0.235,0.20,0.115), smoothstep(0.3,0.7,mixn));
      green = mix(green, vec3(0.075,0.10,0.035), smoothstep(0.55,0.75,n3.r)*0.6);
      vec2 fr = vec2(w.x*0.94+w.y*0.34, -w.x*0.34+w.y*0.94)+ (n1.rg-0.5)*420.0;
      vec2 fg = vec2(fr.x/310.0, fr.y/190.0); fg.x += 0.5*mod(floor(fg.y),2.0); ivec2 fi = ivec2(floor(fg)); float fh = ihash(fi, 17);
      float flat_ = (1.0-smoothstep(0.006,0.03,slope))*(1.0-smoothstep(0.35,0.7,arid))*(1.0-smoothstep(0.05,0.3,wood))*step(0.18,ihash(fi,4));
      vec3 crop = fh<0.22?vec3(0.20,0.125,0.07):fh<0.42?vec3(0.095,0.145,0.04):fh<0.58?vec3(0.33,0.27,0.135):fh<0.76?vec3(0.06,0.10,0.032):fh<0.9?vec3(0.155,0.17,0.06):vec3(0.26,0.18,0.105);
      vec2 fe = abs(fract(fg)-0.5)*vec2(310.0,190.0); float fd = min(155.0-fe.x, 95.0-fe.y);
      float rows = sin((fh<0.5?fr.x:fr.y)*1.6)*(1.0-smoothstep(0.6,2.0,px));
      crop *= 0.86+0.26*n4.b+0.10*rows*step(fh,0.8); 
      crop = mix(vec3(0.22,0.18,0.12), crop, smoothstep(1.5,3.5+px,fd));
      green = mix(green, crop, flat_);
      // יער אורנים
      float crown = smoothstep(0.35,0.62, n4.a*0.55+n4.g*0.45);
      green = mix(green, mix(vec3(0.018,0.030,0.012), vec3(0.055,0.080,0.026), crown)*(0.8+0.5*n3.b), smoothstep(0.25,0.6,wood+ (n3.g-0.5)*0.7));
      // מדבר: לס, חצץ ושכבות סלע במצוקים
      float strat = sin(vW.y*0.16+n2.r*7.0)*0.5+0.5, st2 = sin(vW.y*0.9+n3.r*5.0)*0.5+0.5;
      vec3 loess = mix(vec3(0.42,0.325,0.21), vec3(0.32,0.235,0.15), mixn);
      vec3 rock = mix(vec3(0.36,0.255,0.17), vec3(0.23,0.155,0.105), strat*0.7+st2*0.3)*(0.72+0.55*n3.b);
      vec3 des = mix(loess, rock, smoothstep(0.03,0.16,slope+(n3.r-0.5)*0.08));
      des = mix(des, vec3(0.17,0.125,0.09), smoothstep(0.62,0.8,n2.g)*0.55);
      base = mix(green, des, smoothstep(0.25,0.75,arid+(n2.r-0.5)*0.4));
      base = mix(base, vec3(0.33,0.31,0.27)*(0.7+0.5*n3.b), smoothstep(0.10,0.24,slope)*(1.0-arid)*0.75);
      base = mix(base, vec3(0.095,0.145,0.045)*(0.65+0.7*n3.b), park);
      gBump = (n4.b*0.5+n3.b*0.8)*(1.0-smoothstep(0.35,4.0,px))*(1.0-park*0.7);
      float ro = 0.95, lamp = 0.0;
      if(urb>0.12){
        vec3 t = town(w, px, vec4(n2.r,n3.g,n4.b,n3.a), base, ro, lamp);
        float k = smoothstep(0.14,0.26,urb+(n3.r-0.5)*0.1)*(1.0-park);
        base = mix(base, t, k); gRough = mix(gRough, ro, k); gBump *= 1.0-k*0.8; lamp *= k;
        gEmit += uNight*vec3(1.0,0.62,0.28)*lamp*0.55;
      }
      // חוף: חול, וחול רטוב ליד המים
      if(vShore<150.0 && vShore>0.0){
        float sandW = 62.0+30.0*(n2.g-0.5);
        float s = (1.0-smoothstep(sandW-8.0,sandW+8.0,vShore))*(1.0-smoothstep(0.05,0.14,slope));
        vec3 sand = mix(vec3(0.58,0.47,0.315), vec3(0.50,0.39,0.25), n3.r)*(0.82+0.34*n4.b);
        sand *= 0.93+0.10*sin(vShore*1.9+n4.r*5.0)*(1.0-smoothstep(0.2,0.9,px));
        float wet = 1.0-smoothstep(2.0,11.0,vShore+(n3.b-0.5)*9.0+2.5*sin(uTime*0.45+n2.r*20.0));
        sand = mix(sand, sand*0.42, wet);
        base = mix(base, sand, s); gRough = mix(gRough, mix(0.9,0.28,wet), s); gBump = mix(gBump, n4.b*1.2, s); gEmit *= 1.0-s;
      }
      vec3 plain = vShore<0.0 ? vec3(0.10,0.34,0.68) : mix(vec3(0.34,0.60,0.24), vec3(0.72,0.60,0.38), smoothstep(0.4,0.6,arid));
      if(vShore>0.0 && vShore<62.0 && uGeo>0.5) plain = vec3(0.80,0.68,0.40);
      if(uGeo>0.5 && urb>0.14 && vShore>62.0){ vec2 S = toStreet(w); ivec2 id = ivec2(floor(S/BLOCK)); vec2 q = S-vec2(id)*BLOCK;
        float ins = min(min(q.x-roadU(id.x), BLOCK.x-roadU(id.x+1)-q.x), min(q.y-roadV(id.y), BLOCK.y-roadV(id.y+1)-q.y)); plain = mix(vec3(0.36,0.37,0.39), vec3(0.50,0.68,0.38), step(0.0,ins)); }
      base = mix(plain, base, uPbr); gEmit *= uPbr;
      diffuseColor.rgb = base;`,
    rough: 'roughnessFactor = mix(1.0, gRough, uPbr);',
    normal: `if(uPbr>0.5 && !isW){ vec3 dx = dFdx(vW), dy = dFdy(vW); float hx = dFdx(gBump), hy = dFdy(gBump);
        vec3 Nw = normalize(vNW); vec3 r1 = cross(dy,Nw), r2 = cross(Nw,dx); float det = dot(dx,r1);
        vec3 gr = sign(det)*(hx*r1+hy*r2)*1.1; vec3 nn = normalize(abs(det)*Nw - gr); if(dot(nn,Nw)>0.2) normal = normalize((viewMatrix*vec4(nn,0.0)).xyz); }`,
    emissive: 'totalEmissiveRadiance += gEmit;',
    out: `if(isW && uSea>0.5){
        // הים: גלים בכמה גדלים שזזים עם הרוח, השתקפות השמיים והעיר, ונצנוץ השמש
        vec3 V = normalize(uEye-vW); float D = length(uEye-vW); float t = uTime;
        vec2 p = vW.xz;
        vec2 g = (texture2D(uWave, p/1024.0+vec2(t*0.0042,t*0.0016)).rg-0.5)*0.85
               + (texture2D(uWave, p.yx/372.36+vec2(-t*0.006,t*0.0085)).rg-0.5).yx*0.8
               + (texture2D(uWave, p/128.0+vec2(t*0.021,t*0.013)).rg-0.5)*0.75*(1.0-smoothstep(300.0,2600.0,D))
               + (texture2D(uWave, p.yx/39.0+vec2(t*0.05,-t*0.035)).rg-0.5).yx*0.6*(1.0-smoothstep(40.0,500.0,D));
        float calm = mix(0.45,1.0,smoothstep(0.0,-260.0,vShore))*(0.75+0.5*n1.r);
        g *= 0.48*calm;
        float graz = clamp(V.y,0.0,1.0);
        vec3 N = normalize(vec3(-g.x, 1.0, -g.y)*vec3(1.0,1.0,1.0));
        vec3 Nf = normalize(mix(vec3(0.0,1.0,0.0), N, 0.35+0.65*smoothstep(0.0,0.25,graz)));
        vec3 R = reflect(-V, Nf); R.y = abs(R.y)+0.015; R = normalize(R);
        float F = 0.02+0.98*pow(1.0-max(dot(Nf,V),0.0), 5.0); F = min(F, 0.86);
        vec3 sky = texture2D(uSky, skyUv(R)).rgb;
        if(uReflOn>0.5){ vec4 q = uReflM*vec4(vW,1.0); vec2 u = q.xy/q.w+N.xz*vec2(0.055,0.11)*clamp(90.0/D+0.35,0.0,1.6); vec4 c = texture2D(uRefl,u); 
          float e = c.a*(1.0-smoothstep(2500.0,12000.0,D))*step(abs(u.x-0.5),0.5)*step(abs(u.y-0.5),0.5); sky = mix(sky, c.rgb, e); }
        float dep = smoothstep(0.0,-420.0,vShore+(n2.r-0.5)*70.0), sh = smoothstep(0.0,-95.0,vShore+(n3.r-0.5)*25.0);
        vec3 body = mix(vec3(0.115,0.215,0.185), vec3(0.018,0.108,0.128), sh); body = mix(body, vec3(0.0055,0.034,0.058), dep);
        float sun = max(uSunDir.y,0.05);
        vec3 col = body*(uSunRgb*sun*0.75+uAmbient)*(1.0+0.35*(g.x+g.y));
        col = mix(col, sky, F);
        vec3 H = normalize(V+uSunDir); float r = mix(0.0022,0.018,smoothstep(80.0,9000.0,D));
        float nh = max(dot(N,H),0.0), a = nh*nh*(r-1.0)+1.0;
        float sp = r/(3.14159*a*a)*(0.02+0.98*pow(1.0-max(dot(V,H),0.0),5.0));
        col += uSunRgb*min(sp*0.42, 26.0)*step(0.0,uSunDir.y);
        // קצף: פסגות גלים, ופסי גל נשברים ליד החוף
        float foam = smoothstep(0.71,0.86, texture2D(uWave,p/1024.0+vec2(t*0.0042,t*0.0016)).b*0.5+texture2D(uWave,p/210.0+vec2(t*0.012,0.0)).b*0.5)*0.35*calm*(1.0-smoothstep(1500.0,7000.0,D));
        float br = sin(vShore*0.115+t*0.62+n2.r*9.0+n3.g*2.5);
        float lineF = smoothstep(0.78,1.0,br)*smoothstep(-115.0,-22.0,vShore)*smoothstep(0.32,0.62,n3.r*0.6+n4.g*0.5);
        float edgeF = smoothstep(-9.0-4.0*sin(t*0.45+n2.r*20.0),-1.0,vShore)*smoothstep(0.25,0.6,n4.b);
        foam = clamp(foam+lineF*0.85+edgeF*0.8,0.0,1.0)*step(-3000.0,vShore);
        col = mix(col, vec3(0.86,0.9,0.92)*(uSunRgb*sun*0.32+uAmbient*0.9), foam);
        outgoingLight = col;
      } else if(isW) outgoingLight = vec3(0.075,0.24,0.46)*(uSunRgb*0.32+uAmbient);`,
  });
}

/** בניינים. aInfo = סגנון, אקראי, צורה (1 = עגול), מרחק */
export function buildingMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  return hook(m, 'mh-building', U, {
    vHead: 'attribute vec3 aInfo; varying vec3 vL; varying vec3 vOn; varying vec3 vInfo; varying vec3 vSize; varying vec3 vW;',
    vBody: `vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      vL = position*vSize; vOn = normal; vInfo = aInfo; vW = (modelMatrix*instanceMatrix*vec4(position,1.0)).xyz;`,
    fHead: `varying vec3 vL; varying vec3 vOn; varying vec3 vInfo; varying vec3 vSize; varying vec3 vW; ${COMMON}
      float gR; float gM; vec3 gE; vec2 gN; vec3 gT;
      float bx(float d, float w){ return 1.0-smoothstep(-w,w,d); }`,
    color: `
      float st = floor(vInfo.x+0.5), sd = vInfo.y; gR = 0.9; gM = 0.0; gE = vec3(0.0); gN = vec2(0.0);
      vec3 on = normalize(vOn); vec3 c;
      float big = texture2D(uNoise, vW.xz/230.0+vW.y/190.0).r, fine = texture2D(uNoise, (vW.xz+vW.yy)/17.0).b;
      vec3 wall = sd<0.30?vec3(0.62,0.58,0.51):sd<0.52?vec3(0.55,0.485,0.39):sd<0.70?vec3(0.68,0.665,0.63):sd<0.84?vec3(0.44,0.39,0.33):sd<0.94?vec3(0.52,0.405,0.31):vec3(0.36,0.37,0.38);
      if(st==2.0) wall = mix(vec3(0.70,0.605,0.455), vec3(0.60,0.50,0.36), sd)*(0.88+0.2*fine);
      if(st==5.0) wall = vec3(0.70,0.70,0.68);
      if(on.y>0.5){
        // גג: זיפות לבן, כתמים, מעקה, או רעפים
        vec2 e = vSize.xz*0.5-abs(vL.xz); float rim = min(e.x,e.y); float px = length(fwidth(vL.xz));
        c = st==3.0 ? vec3(0.42,0.44,0.45)*(0.9+0.12*step(0.5,fract(vL.x/1.1))) : mix(vec3(0.50,0.49,0.465), vec3(0.66,0.655,0.63), step(0.45,fract(sd*7.3)));
        if(st==1.0||st==5.0) c = vec3(0.30,0.31,0.32);
        c *= 0.70+0.42*big; c *= 0.86+0.2*fine;
        if(on.y<0.97){ c = mix(vec3(0.42,0.135,0.065), vec3(0.50,0.20,0.10), fract(sd*5.1))*(0.75+0.4*fine)*(0.86+0.16*sin(vL.y*18.0)*(1.0-smoothstep(0.03,0.16,px))); }
        else if(vInfo.z<0.5) { c = mix(c*1.12, c, smoothstep(0.35,0.5,rim)); c *= 0.72+0.28*smoothstep(0.5,1.5,rim);
          // מזגנים ומתקני גג מצוירים
          vec2 k = floor(vL.xz/3.6); vec2 f_ = abs(fract(vL.xz/3.6)-0.5)*3.6; float hh = h12(k+sd*91.0);
          float ac = bx(max(f_.x-0.55-hh*0.3,f_.y-0.5),max(px,0.05))*step(0.80,hh)*step(1.6,rim)*(1.0-smoothstep(0.8,2.5,px)); c = mix(c, vec3(0.75)*(0.5+hh*0.5), ac); }
      } else {
        float h; float W;
        if(vInfo.z>0.5){ h = atan(vL.z,vL.x)*vSize.x*0.5; W = 1e4; } else { bool xf = abs(on.x)>abs(on.z)*1.001; h = xf?vL.z:vL.x; W = xf?vSize.z:vSize.x; if(abs(abs(on.x)-abs(on.z))<0.35){ h = dot(vL.xz, vec2(-on.z,on.x)); } }
        float y = vL.y-1.5; float FL = st==1.0?3.7:st==4.0?3.6:st==5.0?3.55:3.1; float fl = floor(y/FL), fy = fract(y/FL)*FL;
        float top = vSize.y-vL.y; float py = fwidth(vL.y)+1e-4, ph = fwidth(h); if(ph>40.0) ph = 0.05; float aa = max(py,ph)*0.7;
        float far = smoothstep(1.2,3.6,max(py,ph));
        vec3 glass = vec3(0.035,0.055,0.075); float g = 0.0; float cell; float room;
        if(st==1.0||st==4.0){
          // מגדל זכוכית / משרדים עם פסי חלונות
          float mw = st==1.0?1.5:2.7; cell = floor(h/mw); float fx = abs(fract(h/mw)-0.5)*mw;
          float slab = st==1.0?0.55:1.35; g = bx(slab-fy,aa)*bx(fx-(mw*0.5-(st==1.0?0.055:0.22)),aa); g = mix(g, (1.0-slab/FL)*0.92, far);
          room = h12(vec2(cell,fl)+sd*57.0);
          wall = st==1.0 ? mix(vec3(0.30,0.33,0.36), vec3(0.58,0.59,0.59), step(0.5,fract(sd*3.7))) : wall;
          vec3 tint = sd<0.35?vec3(0.20,0.33,0.44):sd<0.6?vec3(0.16,0.27,0.30):sd<0.8?vec3(0.30,0.36,0.40):vec3(0.24,0.22,0.19);
          glass = mix(glass, tint, 0.8)*(0.8+0.35*room); gN = (vec2(h12(vec2(cell,fl)),h12(vec2(fl,cell)+3.0))-0.5)*0.018;
          float core = step(0.86,fract(sd*11.0))*bx(abs(h)-W*0.09,aa); g *= 1.0-core;
        } else if(st==5.0){
          // הקיר של עזריאלי: סבכה לבנה וחלונות מרובעים
          cell = floor(h/3.0); float fx = abs(fract(h/3.0)-0.5)*3.0; g = bx(fx-1.05,aa)*bx(abs(fy-1.9)-1.12,aa); g = mix(g,0.46,far); room = h12(vec2(cell,fl)+sd*57.0);
          glass = vec3(0.12,0.19,0.25)*(0.8+0.4*room); gN = (vec2(room,h12(vec2(fl,cell)))-0.5)*0.014;
        } else if(st==3.0){
          wall = mix(vec3(0.48,0.50,0.50), vec3(0.55,0.51,0.44), step(0.5,sd))*(0.92+0.1*step(0.5,fract(h/0.9))); cell = floor(h/6.0); g = bx(abs(y-vSize.y+4.2)-0.5,aa)*(1.0-far); room = 0.3;
        } else {
          // בית מגורים: חלונות, תריסים ומרפסות
          float mw = st==2.0?2.9:3.3; cell = floor(h/mw+0.5); float cx = (fract(h/mw+0.5)-0.5)*mw; float ch = h12(vec2(cell,sd*131.0)); room = h12(vec2(cell,fl)+sd*57.0);
          float ed = W*0.5-abs(h); float ww = ch<0.4?0.5:0.78;
          bool balc = st==0.0 && ch>0.62 && ed>1.6 && fl>0.0;
          g = balc ? bx(max(abs(cx)-1.45, abs(fy-1.55)-1.12),aa) : bx(max(abs(cx)-ww, abs(fy-1.65)-0.66),aa)*step(0.9,ed);
          g *= step(0.0,y)*step(1.0,top);
          float shut = step(room,0.36)*(balc?0.0:1.0); 
          if(balc){ wall = mix(wall, wall*0.62, bx(abs(cx)-1.6,aa)*(1.0-bx(abs(fy-0.5)-0.55,aa))*(1.0-far)); }
          glass = mix(glass, wall*0.82, shut*0.85); if(balc) glass *= 0.7;
          g = mix(g, balc?0.30:0.16, far); if(st==2.0) wall *= 0.93+0.08*step(0.08,fract(y/0.5))*(1.0-far);
          if(fl<0.5 && st==0.0 && sd<0.6) wall *= 0.72;
        }
        wall *= 0.80+0.30*big; wall *= 1.0-0.22*smoothstep(0.45,0.85,texture2D(uNoise,vec2(h/9.0+sd*7.0,y/140.0)).b)*smoothstep(18.0,0.0,top);
        wall *= 0.62+0.38*smoothstep(0.0,14.0,y);
        c = mix(wall, glass, g); gR = mix(0.88, 0.09, g*(st==0.0||st==2.0?0.75:1.0)); gM = g*(st==1.0||st==4.0||st==5.0?0.86:0.35);
        gN *= g*(1.0-far);
        float on_ = step(st==1.0||st==4.0||st==5.0?0.62:0.58, h12(vec2(cell*3.1+sd*97.0, fl*1.7))); vec3 lc = mix(vec3(1.0,0.62,0.28), vec3(0.75,0.88,1.0), step(0.72,room)*step(0.5,st));
        gE = uNight*g*mix(on_,0.42,far)*lc*(0.35+0.9*room)*0.85;
      }
      c = mix(mix(vec3(0.86,0.82,0.74), sd<0.33?vec3(0.72,0.80,0.88):sd<0.66?vec3(0.93,0.80,0.66):vec3(0.80,0.84,0.80), 0.65)*0.52, c, uPbr); gE *= uPbr;
      if(uGeo<0.5) c = vec3(0.62,0.62,0.65);
      diffuseColor.rgb = c;`,
    rough: 'roughnessFactor = mix(1.0, gR, uPbr);',
    normal: 'if(uPbr>0.5) normal = normalize(normal + mat3(viewMatrix)*vec3(gN.x, gN.y, gN.x*0.7));\n metalnessFactor = gM*uPbr;',
    emissive: 'totalEmissiveRadiance += gE;',
  });
}

export function roadMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.86, metalness: 0 });
  return hook(m, 'mh-road', U, {
    vHead: 'attribute vec3 aRoad; varying vec3 vR; varying vec3 vW;',
    // מקרבים מעט למצלמה כדי שהקרקע לא תבצבץ דרך הכביש מרחוק (המקום על המסך לא משתנה)
    vBody: 'vR = aRoad; vW = (modelMatrix*vec4(position,1.0)).xyz;',
    vEnd: '{ vec4 mv = viewMatrix*vec4(vW,1.0); float k = 0.004+0.004*smoothstep(1500.0,9000.0,-mv.z); mv.xyz *= 1.0-k; gl_Position = projectionMatrix*mv; }',
    fHead: `varying vec3 vR; varying vec3 vW; ${COMMON} vec3 gE;`,
    color: `float x = vR.x, al = vR.y, H = vR.z; float px = fwidth(x); float aa = max(px*0.7,0.05); vec4 n = texture2D(uNoise, vW.xz/64.0);
      vec3 c = vec3(0.062,0.064,0.068)*(0.8+0.45*n.b); float a = abs(x);
      float lane = 3.6; float md = H>12.0?1.6:0.0; float q = (a-md-0.5)/lane; float nl = floor((H-md-2.2)/lane);
      float wear = 0.5+0.5*cos((q-0.5)*6.283*2.0); c *= 0.92+0.12*wear;
      float dash = step(0.62, fract(al/12.0)); dash = mix(dash,0.38,smoothstep(3.0,9.0,fwidth(al)));
      float k = floor(q+0.5); float ln = (1.0-smoothstep(0.08-aa,0.08+aa,abs(q-k)*lane))*((k<0.5||k>nl-0.5)?1.0:dash)*step(-0.4,q)*step(q,nl+0.4);
      c = mix(c, vec3(0.70), clamp(ln*min(1.0,0.18/aa),0.0,1.0));
      if(md>0.0) c = mix(c, mix(vec3(0.42,0.41,0.39), vec3(0.07,0.10,0.035), step(a,0.8)), 1.0-smoothstep(md-aa,md+aa,a));
      c = mix(c, vec3(0.30,0.28,0.24)*(0.7+0.5*n.r), smoothstep(H-1.4-aa,H-1.4+aa,a));
      c = mix(vec3(0.36,0.37,0.39), c, uPbr); diffuseColor.rgb = c;
      float l = length(vec2(fract(al/42.0)*42.0-21.0, x)); gE = uNight*uPbr*vec3(1.0,0.66,0.34)*exp(-l*l/260.0)*0.34;`,
    emissive: 'totalEmissiveRadiance += gE;',
  });
}

export function treeMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ roughness: 1, metalness: 0, vertexColors: true });
  return hook(m, 'mh-tree', U, {
    vHead: 'varying vec3 vP; varying float vS;',
    vBody: 'vP = position; vS = fract(instanceMatrix[3].x*0.137+instanceMatrix[3].z*0.071);',
    fHead: `varying vec3 vP; varying float vS; ${COMMON}`,
    color: `float n = texture2D(uNoise, vP.xz*0.21+vP.yy*0.13+vS).b; vec3 leaf = mix(vec3(0.030,0.050,0.018), vec3(0.075,0.088,0.036), vS)*(0.55+0.95*n)*(0.35+0.15*vP.y);
      diffuseColor.rgb = vColor.g>0.5 ? mix(vec3(0.35,0.62,0.26), leaf, uPbr) : vec3(0.12,0.085,0.055);`,
  });
}
