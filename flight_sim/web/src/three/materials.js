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
uniform sampler2D uNoise, uWave, uSky, uRefl; uniform float uTime, uPbr, uGeo, uSea, uNight, uReflOn, uAmbient, uWet; uniform vec3 uSunDir, uSunRgb, uEye; uniform mat4 uReflM; uniform vec2 uScreen;
${HASH}${SKYUV}
// uDet = צילומי חומרים מחולקים בממוצע (det מחזיר יחס סביב 1). uFacC / uFacH = חזיתות: צבע, ו-גובה / זכוכית / ברק
uniform highp sampler2DArray uDet, uFacC, uFacH;
vec3 det(float l, vec2 p){ return pow(texture(uDet, vec3(p, l)).rgb, vec3(2.2))*2.6; }
// LITE = טלפון / טאבלט: פחות דגימות לכל נקודה
#ifdef LITE
#define SH 2
#define NEARD 110.0, 260.0
#define SHD(i) (float(i)*float(i)*0.22+0.08)
#define FARD 450.0
#else
#define SH 4
#define NEARD 160.0, 420.0
#define SHD(i) (float(i)*float(i)*0.055+0.05)
#define FARD 900.0
#endif
vec3 det2(float l, vec2 p, float s){
#ifdef LITE
  return det(l, p/s);
#endif
  return det(l, p/s)*mix(vec3(1.0), det(l, p.yx/(s*8.0)+0.37), 0.55); }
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
        float kind = ihash(id, 3);
        // כל מגרש אחר: גינה, חצר מרוצפת, חניה או אדמה
        vec2 lot = floor(vec2((q.x-a)/(BLOCK.x-a-b)*4.0, (q.y-c)/(BLOCK.y-c-d)*2.0)); float lk = h12(lot+vec2(id)*7.31);
        #ifdef LITE
        // דגימה אחת: רק החומר שבאמת נמצא בנקודה הזאת
        vec3 tA = det(inside<0.0?0.0 : inside<2.6?1.0 : lk<0.34?1.0 : lk<0.52?0.0 : lk<0.80?3.0 : 2.0, w/16.0), tP = tA, tG = tA, tD = tA, tS = tA;
        #else
        vec3 tA = det2(0.0,w,16.0), tP = det2(1.0,w,8.0), tG = det2(3.0,w,16.0), tD = det2(2.0,w,16.0), tS = tP;
        #endif
        vec3 asphalt = vec3(0.070,0.070,0.070)*tA*(0.8+0.4*n.r), pave = vec3(0.235,0.225,0.205)*tP*(0.75+0.45*n.r);
        vec3 grass = vec3(0.070,0.092,0.034)*tG, dirt = vec3(0.185,0.155,0.115)*tD, slab = vec3(0.20,0.19,0.17)*tS;
        vec3 yard = lk<0.34 ? slab : lk<0.52 ? asphalt*1.25 : lk<0.80 ? mix(dirt,grass,smoothstep(0.35,0.6,n.g)) : dirt;
        yard = mix(yard, grass, smoothstep(0.62,0.74,n.a)*0.9);
        if(kind<0.07) yard = mix(vec3(0.075,0.115,0.030)*det2(11.0,w,8.0), grass, smoothstep(0.3,0.8,n.g));
        yard = mix(yard, soil, 0.18);
        // צמרות עצים בחצרות, גם במקום שהעצים עצמם כבר לא מצוירים
        float crown = kind<0.07 ? 0.0 : smoothstep(0.47,0.64, texture2D(uNoise, w/38.0+vec2(id)*0.37).b*0.62+n.g*0.42);
        yard = mix(yard, vec3(0.036,0.054,0.022)*mix(det(10.0,w/40.0),vec3(1.0),smoothstep(4.0,14.0,px)), crown*0.8);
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
        if(inside<0.0){
          // מכוניות חונות לאורך המדרכה
          float off = half_-abs(cr)-1.25, k = floor(al/5.4), mid = (k+0.5)*5.4; int line = alongV ? (q.x<BLOCK.x*0.5?id.x:id.x+1) : (q.y<BLOCK.y*0.5?id.y:id.y+1);
          float r = ihash(ivec2(int(k), line*2+(cr>0.0?1:0)), alongV?31:32);
          float m0 = alongV ? mid-float(id.y)*BLOCK.y : mid-float(id.x)*BLOCK.x; if(alongV ? (m0<c+3.4||m0>BLOCK.y-d-3.4) : (m0<a+3.4||m0>BLOCK.x-b-3.4)) r = 1.0;
          float ca = al-mid; vec2 e = vec2(abs(ca)-1.75, abs(off)-0.45); float sd_ = length(max(e,0.0))+min(max(e.x,e.y),0.0)-0.42;
          float here = step(r,0.62)*(1.0-smoothstep(0.8,2.6,px)); float car = (1.0-edge(sd_, aa))*here;
          col *= 1.0-0.62*here*(1.0-smoothstep(-0.05,0.6,sd_));
          vec3 cc = r<0.20?vec3(0.50):r<0.29?vec3(0.025):r<0.40?vec3(0.16):r<0.44?vec3(0.16,0.02,0.02):r<0.48?vec3(0.03,0.05,0.11):vec3(0.30,0.295,0.28);
          cc *= 0.55+0.45*smoothstep(-0.05,-0.35,sd_);
          // קרוב יש כאן מכונית אמיתית, ולכן נשאר רק הצל שלה
          cc *= mix(0.06, 1.0, smoothstep(35.0,90.0,length(uEye-vW)));
          float glass = max(step(0.55,ca)*step(ca,1.05)*step(abs(off),0.72), max(step(ca,-1.05)*step(-1.45,ca)*step(abs(off),0.68), step(-1.1,ca)*step(ca,0.6)*step(0.66,abs(off))*step(abs(off),0.78)));
          col = mix(col, mix(cc, vec3(0.02,0.03,0.04), glass), car);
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
      float slope = 1.0-normalize(vNW).y; bool nearG = px<14.0;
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
      if(nearG) green *= mix(det2(2.0,w,16.0), det2(3.0,w,16.0), smoothstep(0.35,0.65,n3.g));
      // יער אורנים
      float crown = smoothstep(0.35,0.62, n4.a*0.55+n4.g*0.45);
      green = mix(green, mix(vec3(0.018,0.030,0.012), vec3(0.055,0.080,0.026), crown)*(0.8+0.5*n3.b)*mix(det(10.0,w/64.0),vec3(1.0),smoothstep(6.0,20.0,px)), smoothstep(0.25,0.6,wood+ (n3.g-0.5)*0.7));
      // מדבר: לס, חצץ ושכבות סלע במצוקים
      float strat = sin(vW.y*0.16+n2.r*7.0)*0.5+0.5, st2 = sin(vW.y*0.9+n3.r*5.0)*0.5+0.5;
      vec3 loess = mix(vec3(0.42,0.325,0.21), vec3(0.32,0.235,0.15), mixn);
      vec3 rock = mix(vec3(0.36,0.255,0.17), vec3(0.23,0.155,0.105), strat*0.7+st2*0.3)*(0.72+0.55*n3.b);
      vec3 des = mix(loess, rock, smoothstep(0.03,0.16,slope+(n3.r-0.5)*0.08));
      des = mix(des, vec3(0.17,0.125,0.09), smoothstep(0.62,0.8,n2.g)*0.55);
      if(nearG) des *= mix(det2(5.0,w,32.0), det2(6.0,w,32.0), smoothstep(0.05,0.2,slope));
      base = mix(green, des, smoothstep(0.25,0.75,arid+(n2.r-0.5)*0.4));
      base = mix(base, vec3(0.33,0.31,0.27)*(0.7+0.5*n3.b), smoothstep(0.10,0.24,slope)*(1.0-arid)*0.75);
      { vec3 lawn = mix(vec3(0.082,0.112,0.036), vec3(0.150,0.140,0.066), smoothstep(0.42,0.72,n2.g*0.6+n3.r*0.4))*(0.72+0.5*n3.b);
        if(nearG) lawn *= mix(det2(3.0,w,32.0), det2(11.0,w,16.0), 0.45);
        // שבילים מתפתלים בפארק
        float path = abs(fract((w.x+46.0*sin(w.y*0.021)+0.5*w.y)/96.0)-0.5)*96.0; path = min(path, abs(fract((w.y+38.0*sin(w.x*0.017))/150.0)-0.5)*150.0);
        lawn = mix(vec3(0.27,0.245,0.20)*det2(1.0,w,8.0), lawn, max(smoothstep(1.5-px,1.9+px,path), 1.0-smoothstep(0.92,0.99,park)));
        base = mix(base, lawn, park); }
      gBump = (n4.b*0.10+n3.b*0.30)*(1.0-smoothstep(0.08,0.7,px))*(1.0-park*0.7);
      float ro = 0.95, lamp = 0.0;
      if(urb>0.12){
        vec3 t = town(w, px, vec4(n2.r,n3.g,n4.b,n3.a), base, ro, lamp);
        float k = smoothstep(0.14,0.26,urb+(n3.r-0.5)*0.1)*(1.0-park);
        base = mix(base, t, k); gRough = mix(gRough, ro, k); gBump *= 1.0-k; lamp *= k;
        gEmit += uNight*vec3(1.0,0.62,0.28)*lamp*0.24;
      }
      // חוף: חול, וחול רטוב ליד המים
      if(vShore<150.0 && vShore>0.0){
        float sandW = 62.0+30.0*(n2.g-0.5);
        float s = (1.0-smoothstep(sandW-8.0,sandW+8.0,vShore))*(1.0-smoothstep(0.05,0.14,slope));
        vec3 sand = mix(vec3(0.58,0.47,0.315), vec3(0.50,0.39,0.25), n3.r)*(0.9+0.2*n4.b)*det2(4.0,w,16.0);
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

/** בניינים. aInfo = סגנון, אקראי, צורה (1 = עגול). החזיתות נאפו מראש (tools/bake_facades.py): 8 מפתחים על 8 קומות בכל שכבה */
export function buildingMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  return hook(m, 'mh-building', U, {
    vHead: 'attribute vec3 aInfo; varying vec3 vL; varying vec3 vOn; varying vec3 vInfo; varying vec3 vSize; varying vec3 vW; varying vec3 vNb;',
    vBody: `vSize = vec3(length(instanceMatrix[0].xyz), length(instanceMatrix[1].xyz), length(instanceMatrix[2].xyz));
      vL = position*vSize; vOn = normal; vInfo = aInfo; vW = (modelMatrix*instanceMatrix*vec4(position,1.0)).xyz;
      vNb = mat3(modelMatrix)*(mat3(instanceMatrix)*(normal/(vSize*vSize)));`,
    fHead: `varying vec3 vL; varying vec3 vOn; varying vec3 vInfo; varying vec3 vSize; varying vec3 vW; varying vec3 vNb; ${COMMON}
      float gR; float gM; vec3 gE; vec3 gTilt;
      float facH(vec2 u, float l, vec2 dx, vec2 dy){ return textureGrad(uFacH, vec3(u,l), dx, dy).r*2.0-0.5; }`,
    color: `
      float st = floor(vInfo.x+0.5), sd = vInfo.y; gR = 0.9; gM = 0.0; gE = vec3(0.0); gTilt = vec3(0.0);
      vec3 on = normalize(vOn), Nw = normalize(vNb); vec3 c;
      float big = texture2D(uNoise, vW.xz/256.0+vW.y/190.0).r;
      // גוון לכל בניין: לבן מלוכלך, שמנת, אפור, חול
      vec3 tint = sd<0.30?vec3(1.0,0.98,0.94):sd<0.52?vec3(0.98,0.89,0.76):sd<0.70?vec3(1.08,1.07,1.04):sd<0.84?vec3(0.82,0.76,0.68):sd<0.94?vec3(0.94,0.80,0.67):vec3(0.72,0.74,0.75);
      tint *= 0.86+0.22*fract(sd*37.0);
      if(on.y>0.97){
        // גג שטוח: יריעות זיפות מסוידות, כתמים ומעקה
        vec2 e = vSize.xz*0.5-abs(vL.xz); float rim = min(e.x,e.y); if(vInfo.z>0.5) rim = vSize.x*0.5-length(vL.xz);
        float a = floor(sd*4.0)*1.5708; vec2 rp = mat2(cos(a),sin(a),-sin(a),cos(a))*vL.xz + sd*97.0;
        vec3 rc = st==3.0 ? vec3(0.30,0.31,0.31) : (st==1.0||st==5.0) ? vec3(0.20,0.205,0.21) : fract(sd*7.3)<0.62 ? vec3(0.46,0.45,0.425) : fract(sd*7.3)<0.85 ? vec3(0.27,0.255,0.235) : vec3(0.36,0.31,0.26);
        c = rc*det(8.0, rp/12.0)*(0.68+0.55*big);
        if(rim<0.28) c = vec3(0.50,0.49,0.455)*det(7.0, vL.xz/6.0); else c *= 0.45+0.55*smoothstep(0.28,1.5,rim);
        gR = 0.92;
      } else if(on.y>0.2){
        // גג רעפים
        vec2 T2 = normalize(vec2(on.z,-on.x)); vec2 uv = vec2(dot(vL.xz,T2), vL.y/max(0.25,sqrt(1.0-on.y*on.y)));
        c = mix(vec3(0.255,0.120,0.075), vec3(0.330,0.185,0.125), fract(sd*5.1))*det(9.0, uv/2.6+sd*3.0)*(0.62+0.6*big)*(0.8+0.4*fract(sd*17.0));
        gR = 0.85;
      } else {
        vec2 T2 = normalize(vec2(on.z,-on.x)); float h, W;
        if(vInfo.z>0.5){ W = 3.14159*vSize.x; h = -atan(vL.z,vL.x)*vSize.x*0.5; } else { h = dot(vL.xz,T2); W = abs(on.x)>0.9?vSize.z:abs(on.z)>0.9?vSize.x:vSize.x*0.24; }
        float n = max(1.0, floor(W/3.3+0.5)); float FL = st==1.0?3.7:st==4.0?3.6:st==5.0?3.55:3.1;
        bool home = vSize.y<9.5; bool res = st==0.0||st==2.0;
        // הסגנון: מגורים ותיק / שיכון / חדש, אבן, משרדים, זכוכית, עזריאלי, תעשייה
        float ly = st==1.0 ? (fract(sd*3.7)<0.68?5.0:2.0) : st==2.0 ? 3.0 : st==3.0 ? 7.0 : st==4.0 ? 4.0 : st==5.0 ? 6.0 : vSize.y>34.0 ? (sd<0.6?2.0:0.0) : fract(sd*5.3)<0.44?0.0:fract(sd*5.3)<0.74?1.0:2.0;
        bool cap = vSize.y<3.2; float y = vL.y-(cap?0.0:1.5), fl = floor(y/FL), top = vSize.y-vL.y;
        vec2 cu = vec2((h/W+0.5)*n + floor(sd*41.0), y/FL + floor(sd*23.0));
        vec2 dx = dFdx(vec2(h/W*n, y/FL))/8.0, dy = dFdy(vec2(h/W*n, y/FL))/8.0; if(abs(dx.x)+abs(dy.x)>n*0.05) dx.x = dy.x = 0.0;
        if(fl==0.0 && !home && st!=5.0 && st!=3.0){ ly = 8.0; cu.y = fract(y/FL)*0.98 + ((st==1.0||st==4.0||fract(sd*13.0)<0.3) ? floor(fract(sd*29.0)*3.0) : 3.0+floor(fract(sd*29.0)*5.0)); }
        vec2 uv = cu/8.0; vec2 m2u = vec2(n/W, 1.0/FL)/8.0;
        vec3 Tw = normalize(cross(vec3(0.0,1.0,0.0), Nw)), Vw = normalize(uEye-vW);
        float D = length(uEye-vW); float close = 1.0-smoothstep(NEARD,D);
        float ln = dot(uSunDir,Nw);
        #ifndef LITE
        if(close>0.0){
          // עומק: מזיזים את החזית לפי הזווית, כך שמרפסות וחלונות נראים בולטים ושקועים
          vec2 vt = vec2(dot(Vw,Tw), Vw.y)/max(dot(Vw,Nw),0.35);
          float h0 = facH(uv,ly,dx,dy); uv += vt*h0*0.55*close*m2u; h0 = facH(uv,ly,dx,dy);
        }
        #endif
        vec4 fc = textureGrad(uFacC, vec3(uv,ly), dx, dy), fh = textureGrad(uFacH, vec3(uv,ly), dx, dy);
        c = pow(fc.rgb, vec3(2.2)); float G = fh.g;
        if(ln>0.02 && D<FARD && fh.g<0.98){
          // צל אמיתי של מרפסות ואדני חלונות על הקיר, לפי כיוון השמש
          vec2 lt = vec2(dot(uSunDir,Tw), uSunDir.y)/max(ln,0.22); float H0 = fh.r*2.0-0.5, sh = 0.0;
          for(int i=1;i<=SH;i++){ float d = SHD(i); sh = max(sh, smoothstep(0.0,0.12, facH(uv+lt*d*m2u,ly,dx,dy)-H0-d)); }
          c *= 1.0-0.62*sh*(1.0-smoothstep(FARD*0.55,FARD,D));
        }
        bool plain = y<0.0 || (top<(cap?0.25:0.95) && st!=1.0 && st!=5.0);
        
        if(plain){ vec3 wall = (st==2.0?vec3(0.50,0.42,0.31):st==3.0?vec3(0.38):vec3(0.50,0.485,0.45))*det(7.0, vec2(h,vL.y)/8.0+sd); c = wall*0.95; G = 0.0; fh.b = 0.1; if(top<0.95) c *= 0.8+0.25*step(top,0.2); }
        c *= mix(st==1.0&&ly==5.0?vec3(1.0):st==5.0?vec3(1.06):tint, vec3(1.0), G);
        if(close>0.0) c *= mix(vec3(1.0), det(7.0, vec2(h,vL.y)/5.0+sd*3.0), 0.6*(1.0-G)*close);
        c *= mix(0.78+0.36*big, 1.0, G); c *= 0.60+0.40*smoothstep(-1.0,11.0,cap?12.0:y);
        float cell = floor(cu.x*(ly==5.0?2.0:1.0)), room = h12(vec2(cell,fl)+sd*57.0);
        gR = 1.0-fh.b*0.93; gM = 0.0;
        if(ly==5.0){ // גוון הזכוכית: כחול, ירקרק, אפור־כחול או נייטרלי, והקיר מחזיר את השמיים
          float gl = dot(c,vec3(0.3,0.5,0.2)); vec3 gt = sd<0.35?vec3(0.80,1.0,1.18):sd<0.6?vec3(0.84,1.0,1.06):sd<0.85?vec3(0.90,1.0,1.12):vec3(1.02,1.0,0.98);
          c = mix(c, mix(vec3(gl),c,0.35)*gt*(2.1+0.5*fract(sd*19.0)), G); gM = 0.78*G; }
        else { c *= 1.0+(ly==6.0?1.6:0.7)*G; gM = (ly==6.0?0.62:0.34)*G; }
        float flat_ = 1.0-smoothstep(500.0,1500.0,D);
        gTilt = (Tw*(h12(vec2(cell,fl)+sd)-0.5)+vec3(0.0,h12(vec2(fl,cell)+3.0+sd)-0.5,0.0))*0.022*G*flat_;
        if(close>0.0){ vec2 q = vec2(0.035)*m2u; float hx = facH(uv+vec2(q.x,0.0),ly,dx,dy)-facH(uv-vec2(q.x,0.0),ly,dx,dy), hy = facH(uv+vec2(0.0,q.y),ly,dx,dy)-facH(uv-vec2(0.0,q.y),ly,dx,dy);
          if(!plain) gTilt -= (Tw*clamp(hx*4.0,-0.8,0.8)+vec3(0.0,clamp(hy*4.0,-0.8,0.8),0.0))*close*(1.0-0.8*G); }
        float on_ = step(res?0.66:0.74, h12(vec2(cell*3.1+sd*97.0, fl*1.7))); vec3 lc = mix(vec3(1.0,0.62,0.28), vec3(0.75,0.88,1.0), step(0.72,room)*step(0.5,st));
        // חדר מואר: מנורה בתקרה, חשוך יותר למטה, ורוב החדרים חלשים
        gE = uNight*G*mix(on_,0.30,smoothstep(900.0,2600.0,D))*lc*(0.10+0.95*room*room*room)*(0.55+0.75*fract(cu.y))*0.62;
      }
      c = mix(mix(vec3(0.86,0.82,0.74), sd<0.33?vec3(0.72,0.80,0.88):sd<0.66?vec3(0.93,0.80,0.66):vec3(0.80,0.84,0.80), 0.65)*0.52, c, uPbr); gE *= uPbr;
      if(uGeo<0.5) c = vec3(0.62,0.62,0.65);
      diffuseColor.rgb = c;`,
    rough: 'roughnessFactor = mix(1.0, clamp(gR,0.06,1.0), uPbr);',
    normal: 'if(uPbr>0.5) normal = normalize(normal + mat3(viewMatrix)*gTilt);\n metalnessFactor = gM*uPbr;',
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
      vec3 c = vec3(0.072,0.072,0.073)*det2(0.0,vW.xz,16.0)*(0.85+0.3*n.r); float a = abs(x);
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

export function treeMaterial(U, map) {
  const m = new THREE.MeshStandardMaterial({ map, roughness: 0.9, metalness: 0, side: THREE.DoubleSide, alphaTest: 0.42 });
  m.envMapIntensity = 0.7;
  return hook(m, 'mh-tree', U, {
    vHead: 'attribute vec2 aLeaf; varying vec2 vLf; varying float vS;',
    vBody: 'vS = fract(instanceMatrix[3].x*0.137+instanceMatrix[3].z*0.071); vLf = aLeaf;',
    fHead: `varying vec2 vLf; varying float vS; ${COMMON}`,
    // aLeaf: x = בהירות (פנים הצמרת כהה), y = עלים / גזע. שקיפות מתחזקת מרחוק כדי שהצמרת לא תתדלדל
    color: `vec2 tx = vMapUv*1024.0; float mip = max(0.0, 0.5*log2(max(dot(dFdx(tx),dFdx(tx)), dot(dFdy(tx),dFdy(tx)))));
      if(vLf.y<0.5){ diffuseColor = vec4(vec3(0.115,0.090,0.066)*(0.7+0.6*texture2D(uNoise,vMapUv*3.0).b),1.0); }
      else { diffuseColor.a *= 1.0+mip*0.28; vec3 leaf = diffuseColor.rgb; float l = dot(leaf,vec3(0.3,0.6,0.1));
        leaf = mix(vec3(l), leaf, 0.72)*mix(vec3(0.62,0.70,0.62), vec3(1.0,0.92,0.72), vS)*vLf.x;
        diffuseColor.rgb = mix(vec3(0.35,0.62,0.26), leaf, uPbr); }`,
    // עלים: אור רך משני הצדדים
    normal: 'if(vLf.y>0.5) normal = normalize(vNormal);',
  });
}

/** מתקני גג: צבע לכל חלק, ומעליו לכלוך ומרקם מצולם */
export function kitMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
  return hook(m, 'mh-kit', U, {
    vHead: 'varying vec3 vK;',
    vBody: 'vK = position+instanceMatrix[3].xyz;',
    fHead: `varying vec3 vK; ${COMMON}`,
    color: 'diffuseColor.rgb *= mix(vec3(1.0), det(7.0, vec2(vK.x+vK.z, vK.y)/5.0)*det(8.0, vK.xz/9.0+vK.yy/13.0), 0.6*uPbr);',
  });
}

/** מסלולים, מסלולי הסעה ורחבות: אספלט ובטון עם סימונים אמיתיים. aPave = לרוחב, לאורך, סוג (0 מסלול, 1 הסעה, 2 רחבה) */
export function pavedMaterial(U) {
  const m = new THREE.MeshStandardMaterial({ roughness: 0.9, metalness: 0 });
  return hook(m, 'mh-pave', U, {
    vHead: 'attribute vec3 aPave; attribute vec2 aSize; varying vec3 vP; varying vec2 vS; varying vec3 vW;',
    vBody: 'vP = aPave; vS = aSize; vW = (modelMatrix*vec4(position,1.0)).xyz;',
    vEnd: '{ vec4 mv = viewMatrix*vec4(vW,1.0); float k = 0.001+0.007*smoothstep(700.0,7000.0,-mv.z); mv.xyz *= 1.0-k; gl_Position = projectionMatrix*mv; }',
    fHead: `varying vec3 vP; varying vec2 vS; varying vec3 vW; ${COMMON} float gRo; vec3 gE;
      float bar(float d, float w, float a){ return (1.0-smoothstep(w-a,w+a,abs(d)))*min(1.0,w/a); }`,
    color: `float x = vP.x, al = vP.y, k = vP.z; float ax = max(fwidth(x)*0.7,0.02), ay = max(fwidth(al)*0.7,0.03);
      vec4 n = texture2D(uNoise, vec2(x,al)/70.0), n2 = texture2D(uNoise, vec2(x,al)/9.0); vec3 c; gRo = 0.92; gE = vec3(0.0); float e = vS.y-abs(al);
      vec3 asp = vec3(0.088,0.088,0.090)*det2(0.0, vec2(x,al), 11.0)*(0.80+0.40*n.r);
      if(k<0.5){ c = asp;
        // תפרים לאורך, וגומי שחור באזור הנגיעה
        c *= 1.0-0.22*bar(fract(x/7.5+0.5)*7.5-3.75, 0.05, ax)-0.16*bar(fract(al/60.0)*60.0-30.0, 0.06, ay);
        float tz = smoothstep(150.0,330.0,e)*(1.0-smoothstep(620.0,980.0,e)), gx = exp(-pow((abs(x)-3.6)/2.6,2.0));
        c = mix(c, vec3(0.018), clamp(tz*gx*(0.35+0.85*texture2D(uNoise, vec2(x/5.0, al/260.0)).g),0.0,0.86));
        c *= 1.0-0.28*exp(-x*x/30.0)*(0.6+0.6*n.g);
        float w = 0.0; w = max(w, bar(vS.x-1.6-abs(x), 0.45, ax));
        if(e>90.0) w = max(w, bar(x,0.40,ax)*smoothstep(-ay,ay,15.0-abs(fract(al/50.0)*50.0-25.0)));
        // פסי הסף, נקודת הכיוון ופסי הנגיעה
        float key = step(0.5,floor(abs(x)/1.8))*smoothstep(-ax,ax,0.45-abs(fract(abs(x)/1.8)-0.5)*1.8+0.0); w = max(w, step(abs(x),vS.x-3.0)*key*bar(e-23.0,15.0,ay));
        w = max(w, bar(abs(x)-8.5,2.6,ax)*bar(e-330.0,24.0,ay));
        for(int i=0;i<3;i++){ float q = 180.0+float(i)*300.0; if(i==1) continue; w = max(w, bar(e-q,11.0,ay)*max(bar(abs(x)-7.0,0.9,ax), bar(abs(x)-10.0,0.9,ax))); }
        c = mix(c, vec3(0.66)*(0.82+0.3*n2.r), clamp(w,0.0,1.0)*(0.95-0.35*smoothstep(0.45,0.8,n2.g))); gRo = 0.86;
      } else {
        // לוחות בטון
        vec2 s = k>1.5 ? vec2(7.5) : vec2(6.0); vec2 g = vec2(x,al)/s; vec2 id = floor(g); vec2 f = (abs(fract(g)-0.5)-0.5)*s;
        c = (k>1.5 ? vec3(0.27,0.265,0.25) : vec3(0.155,0.155,0.152))*det2(0.0, vec2(x,al), 13.0)*(0.88+0.16*h12(id))*(0.78+0.44*n.r);
        c *= 1.0-0.45*max(bar(f.x,0.03,ax),bar(f.y,0.03,ay));
        c = mix(c, vec3(0.03), 0.35*smoothstep(0.62,0.85,n2.b*0.6+n.g*0.5));
        if(k<1.5){ float y = max(bar(x,0.16,ax), max(bar(vS.x-1.4-abs(x),0.10,ax), bar(vS.x-1.9-abs(x),0.10,ax))); c = mix(c, vec3(0.62,0.40,0.03), y*0.9); }
      }
      c = mix(vec3(0.42,0.43,0.45), c, uPbr); diffuseColor.rgb = c;
      { float d = k<0.5 ? length(vec2(vS.x-abs(x), fract(al/60.0)*60.0-30.0)) : 99.0; gE = uNight*uPbr*(vec3(1.0,0.92,0.75)*exp(-d*d/9.0)*0.22 + (k>1.5 ? vec3(1.0,0.8,0.5)*0.05 : vec3(0.0))); }`,
    rough: 'roughnessFactor = mix(1.0, gRo-uWet*0.62, uPbr); diffuseColor.rgb *= 1.0-0.35*uWet;',
    emissive: 'totalEmissiveRadiance += gE;',
  });
}
