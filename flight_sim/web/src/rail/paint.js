// החומר של כל מה שברכבת: החלקים של היאכטה (sea/parts.js) ועוד סוגים שמצוירים בשיידר
import { finishParts, partMaterial } from '../sea/parts.js';

/** ballast: color = (d, s, מסילה כפולה) · side: דופן קרון, color = צבע הפס · dark: מנהרה, color = (d, s, 0) · tint: צבע לכל עותק · road: color = (לאורך, לרוחב, חצי רוחב) · glow: דולק תמיד */
export const K = { plain: 0, stone: 4, concrete: 5, wood: 6, lamp: 7, glow: 9, ballast: 10, rail: 11, side: 12, dark: 13, tint: 15, road: 14 };

/** dim = { value } מחשיך את הכול (הרכבת בתוך מנהרה) */
export function railMaterial(U, inst = false, dim = { value: 1 }) {
  const m = finishParts(partMaterial(U, inst));
  const old = m.onBeforeCompile;
  m.onBeforeCompile = (s) => {
    old(s);
    s.uniforms.uDim = dim;
    s.fragmentShader = s.fragmentShader
      .replace('float gR;', 'float gR; float gWin; uniform float uDim;')
      .replace('if(kd==7.0) totalEmissiveRadiance', 'if(kd==9.0) totalEmissiveRadiance += vColor*5.0; totalEmissiveRadiance += gWin*vec3(1.0,0.80,0.52); if(kd==7.0) totalEmissiveRadiance')
      .replace('diffuseColor.rgb = c; }', `diffuseColor.rgb = c; }
      gWin = 0.0;
      if(kd==10.0){ // חצץ, אדנים וכתמי שמן בין הפסים
        float d = vColor.x, s = vColor.y; vec2 q = vec2(d,s); float x = d>2.25&&mod(vColor.z,2.0)>0.5 ? d-4.5 : d;
        vec3 c = vec3(0.30,0.275,0.245)*mix(vec3(1.0),dt(5.0,q/2.6),0.9)*(0.62+0.75*texture2D(uNoise,q/3.1).b)*(0.8+0.4*texture2D(uNoise,q/27.0).r);
        float st = 1.0-smoothstep(0.02,0.10,px);
        c = mix(c, c*(0.75+0.5*h12(floor(q*22.0))), st);
        c *= 1.0-0.35*exp(-x*x/0.35)*(0.5+0.7*texture2D(uNoise,vec2(d,s/9.0)).g);
        c = mix(c, vec3(0.34,0.23,0.16)*0.8, 0.30*exp(-pow((abs(x)-0.75)/0.22,2.0)));
        float sl = smoothstep(0.17,0.13,abs(fract(s/0.6)-0.5)*0.6)*smoothstep(1.32,1.25,abs(x)); float far = smoothstep(0.10,0.28,px);
        c = mix(c, vec3(0.30,0.285,0.26)*(0.8+0.3*h12(vec2(floor(s/0.6),1.0))), mix(sl,0.42*step(abs(x),1.25),far));
        diffuseColor.rgb = c*(vColor.z>1.5 ? 0.12 : 1.0); gR = 0.95; }
      else if(kd==11.0){ // פסי פלדה: למעלה מבריק מהגלגלים, בצדדים חלודה
        float top = smoothstep(0.6,0.95,abs(normalize(vNl).y)); vec3 c = mix(vec3(0.17,0.095,0.055)*(0.7+0.6*texture2D(uNoise,vL.xz*0.7).b), vec3(0.52,0.53,0.55), top); diffuseColor.rgb = c*vColor; gR = mix(0.9,0.28,top); }
      else if(kd==12.0){ // דופן של קרון נוסעים: פס, חלונות ודלתות
        float y = vL.y, z = vL.z, aa = max(px,0.006); vec3 band = vColor; vec3 c = vec3(0.78,0.79,0.80); float az = abs(z);
        c = mix(c, band, smoothstep(-aa,aa,1.42-y)); c = mix(c, vec3(0.78), smoothstep(aa,0.0,abs(y-1.34)-0.035));
        c = mix(c, vec3(0.44,0.455,0.47), smoothstep(-aa,aa,y-3.40)); c = mix(c, vec3(0.03,0.035,0.04), smoothstep(aa,-aa,abs(y-2.42)-0.60)*step(az,11.9));
        float dr = abs(az-8.6); vec2 w = vec2(abs(fract(z/2.05+0.5)-0.5)*2.05-0.86, abs(y-2.42)-0.50); float r = length(max(w+0.12,0.0))-0.12; float win = smoothstep(aa,-aa,r)*step(1.0,dr)*step(az,11.6);
        // דלתות: שתי כנפיים עם חלון צר
        float door = smoothstep(aa,-aa,dr-0.72)*step(0.95,y)*step(y,3.12); c = mix(c, band*1.0+0.02, door); c *= 1.0-0.8*door*smoothstep(0.018+aa,0.0,dr);
        c *= 1.0-0.55*smoothstep(0.02+aa,0.0,abs(dr-0.72))*step(0.95,y)*step(y,3.12);
        vec2 dw = vec2(abs(dr-0.36)-0.20, abs(y-2.35)-0.52); float dwin = smoothstep(aa,-aa,max(dw.x,dw.y))*step(abs(vNl.y),0.4); win = max(win,dwin);
        win *= step(abs(normalize(vNl).y),0.45);
        float id = h12(vec2(floor(z/2.05+0.5), 3.0)); vec3 gl = vec3(0.012,0.018,0.024)*(0.7+0.8*id);
        c *= 0.92+0.12*texture2D(uNoise,vec2(z*0.08,y*0.3)).r; c *= mix(1.0,0.80,smoothstep(1.3,0.9,y));
        c = mix(c, gl, win); gR = mix(0.34,0.06,win); gWin = win*uNight*(0.55+0.55*id)*(0.72+0.5*smoothstep(2.9,2.2,y)); diffuseColor.rgb = c; }
      else if(kd==13.0){ // קיר מנהרה: בטון כהה, ושורת מנורות
        float d = vColor.x, s = vColor.y, u = vColor.z; float ln = exp(-pow((fract(s/24.0)-0.5)*24.0/3.2,2.0))*exp(-pow((u-3.1)/2.2,2.0)); float lamp = smoothstep(0.55,0.45,abs(fract(s/24.0)-0.5)*24.0)*smoothstep(0.12,0.08,abs(u-3.6));
        vec3 c = vec3(0.115,0.112,0.105)*dt(7.0,vec2(s,u)/5.0)*(0.75+0.4*texture2D(uNoise,vec2(s,u)/11.0).r)*(1.0-0.35*smoothstep(0.03,0.0,abs(fract(s/8.0)-0.5)*8.0-0.02));
        diffuseColor.rgb = c*0.35; gR = 0.95; gWin = lamp*3.4+ln*0.20*c.r*6.0; }
      else if(kd==14.0){ // כביש
        float a = vColor.x, b = vColor.y; vec3 c = vec3(0.075)*mix(vec3(1.0),dt(0.0,vec2(a,b)/8.0),0.9)*(0.8+0.4*texture2D(uNoise,vec2(a,b)/21.0).r); float aa = max(px,0.02);
        c = mix(c, vec3(0.55), smoothstep(aa,-aa,abs(b)-0.07)*step(0.45,fract(a/7.0))*step(11.0,abs(a-2.25)));
        c = mix(c, vec3(0.6), smoothstep(aa,-aa,abs(abs(a-2.25)-10.4)-0.22)); diffuseColor.rgb = c; gR = 0.85; }
      else if(kd==15.0) diffuseColor.rgb = vTintI*(0.8+0.3*vPart.y);
      diffuseColor.rgb *= uDim; `);
  };
  m.customProgramCacheKey = () => `rail-part${inst ? '-i' : ''}`;
  return m;
}
