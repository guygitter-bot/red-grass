// חלקי שיידר משותפים: רעש, רשת הרחובות, אטמוספירה ועננים
import { BU, BV, WARP } from '../lib/city.js';

const f = (n) => (Number.isInteger(n) ? `${n}.0` : String(n));

export const HASH = /* glsl */ `
float ihash(ivec2 p, int s){
  int h = p.x*374761393 + p.y*668265263 + s*1274126177;
  h = (h ^ int(uint(h)>>13))*1103515245;
  h ^= int(uint(h)>>16);
  return float(uint(h)>>8)/16777216.0;
}
float h12(vec2 p){ vec3 q = fract(vec3(p.xyx)*.1031); q += dot(q, q.yzx+33.33); return fract((q.x+q.y)*q.z); }
`;

// WARP: אותו עיקול כמו ב-lib/city.js. מחזיר ב-.xy את המקום בבלוק, וב-id את מספר הבלוק
export const STREETS = /* glsl */ `
uniform vec4 uFrame; // cos, sin, היסט מהמטרו
vec2 toStreet(vec2 w){
  vec2 p = w + uFrame.zw;
  float u = uFrame.x*p.x + uFrame.y*p.y, v = -uFrame.y*p.x + uFrame.x*p.y;
  return vec2(u + ${f(WARP[0])}*sin(v*${f(WARP[1])}+${f(WARP[2])}) + ${f(WARP[3])}*sin(v*${f(WARP[4])}+${f(WARP[5])}),
              v + ${f(WARP[6])}*sin(u*${f(WARP[7])}+${f(WARP[8])}) + ${f(WARP[9])}*sin(u*${f(WARP[10])}+${f(WARP[11])}));
}
float roadU(int i){ return ((i%5)+5)%5==0 ? 14.0 : 6.5; }
float roadV(int j){ return ((j%6)+6)%6==0 ? 12.0 : 6.0; }
const vec2 BLOCK = vec2(${f(BU)}, ${f(BV)});
`;

export const SKYUV = /* glsl */ `
#define PI_ 3.14159265
vec2 skyUv(vec3 d){ return vec2(atan(d.z, d.x)/(2.0*PI_)+0.5, sqrt(clamp(asin(clamp(d.y,0.0,1.0))/(PI_*0.5), 0.0, 1.0))); }
`;

// פיזור אור: מקדמי Rayleigh (כחול) ו-Mie (אובך) ועומק אופטי לאורך קרן
export const AIR = /* glsl */ `
uniform float uHaze;
const vec3 BR = vec3(5.8e-6, 13.5e-6, 33.1e-6);
#define BM (3.3e-5*uHaze)
const float HR = 8000.0, HM = 1500.0;
float odepth(float H, float y0, float y1, float d){
  y0 = max(y0, -450.0); y1 = max(y1, -450.0);
  float dy = y1-y0;
  float e0 = exp(-y0/H), e1 = exp(-y1/H);
  return abs(dy) < 8.0 ? d*(e0+e1)*0.5 : d*H*(e0-e1)/dy;
}
vec3 airT(float y0, float y1, float d){ return exp(-(BR*1.15*odepth(HR,y0,y1,d) + BM*1.1*odepth(HM,y0,y1,d))); }
`;

export const CLOUD = /* glsl */ `
uniform highp sampler3D uN3;
uniform vec4 uCloud; // בסיס, גג, כיסוי, זמן
uniform vec2 uCamMod; // מקום המצלמה בעולם, מודולו 65536
float cover(vec2 w){
  w += vec2(uCloud.w*9.0, uCloud.w*4.0);
  float a = texture(uN3, vec3(w*(3.0/65536.0), 0.31)).r;
  float b = texture(uN3, vec3(w.yx*(8.0/65536.0), 0.77)).r;
  float c = a*0.62 + b*0.38;
  return smoothstep(1.0-uCloud.z, 1.0-uCloud.z+0.2, c);
}
float cloudD(vec3 p, bool fine){
  float h = (p.y-uCloud.x)/(uCloud.y-uCloud.x);
  if(h<=0.0||h>=1.0) return 0.0;
  vec3 q = p + vec3(uCloud.w*9.0, 0.0, uCloud.w*4.0);
  // עיוות לפי גובה: בלעדיו הענן נראה כמו עמוד ישר
  vec4 wob = texture(uN3, q/vec3(2048.0,1300.0,2048.0)+0.37);
  float c = cover(p.xz + (vec2(wob.r, wob.g)-0.5)*1100.0*smoothstep(0.0,0.35,h)) * (1.0-0.28*h);
  if(c<=0.01) return 0.0;
  float prof = smoothstep(0.0,0.10,h)*(1.0-smoothstep(0.22+0.55*c, 0.45+0.55*c, h));
  float s = texture(uN3, q/vec3(4096.0,1900.0,4096.0)).r;
  float d = c*prof - (1.0-s)*0.72;
  if(d<=0.0) return 0.0;
  if(fine){
    float t = texture(uN3, q/vec3(1024.0,900.0,1024.0)).g;
    d -= mix(t, 1.0-t, clamp(h*4.0,0.0,1.0))*0.26*(1.0-d);
  }
  return clamp(d*2.6, 0.0, 1.0);
}
`;

export const FULL = /* glsl */ `
varying vec2 vUv;
void main(){ vUv = uv; gl_Position = vec4(position.xy, 0.0, 1.0); }
`;
