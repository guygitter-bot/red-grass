// ארבעת כלי הטיס הנוספים: מטוס ריסוס, מטוס כיבוי, מסוק קרב ומסוק ימי. הכלים לבנייה (גוף, כנף, רגל, רוטור) מגיעים מ-plane.js
import * as THREE from 'three';

export const PAINT_MORE = {
  duster: `vec3 paint(vec3 p, vec3 n, inout float ro, inout float me){
    vec3 c = vec3(0.88,0.89,0.87); vec3 g = vec3(0.045,0.23,0.075), d = vec3(0.018,0.10,0.045); float a = abs(p.x);
    if(a<0.75){ float s = p.y+0.10-0.055*p.z; if(s<0.0) c = g; if(abs(s-0.05)<0.028) c = d; if(p.z<-2.0&&n.y>0.62&&p.y>0.2) c = vec3(0.03); }
    if(a>6.1&&p.y<0.4) c = g; if(a>5.85&&a<6.0&&p.y<0.4) c = d;
    if(p.z>2.9&&p.y>0.65&&a<0.3){ float k = p.y*0.9-p.z*0.35; c = k<-0.42 ? c : g; if(abs(k+0.42)<0.05) c = d; }
    return c; }`,
  tanker: `vec3 paint(vec3 p, vec3 n, inout float ro, inout float me){
    vec3 c = vec3(0.88,0.885,0.89); vec3 r = vec3(0.56,0.035,0.022), b = vec3(0.015,0.09,0.30); float a = abs(p.x);
    if(a<1.5&&p.y<2.0){ float s = p.y+0.42-0.05*max(0.0,p.z-1.0)*1.7; if(s<0.0) c = r; if(s>0.06&&s<0.20) c = b; }
    if(p.y>2.15&&p.z>5.4&&a<0.4){ float k = p.y*0.62+p.z*0.5; c = k>6.15 ? r : k>5.95 ? vec3(0.88) : k>5.75 ? b : c; }
    if(a>12.6&&p.y>1.2) c = r; if(a>11.0&&p.y<1.2) c = r; if(a>2.6&&a<4.8&&p.z<-3.9) c = r;
    if(a>1.4&&a<11.0&&p.y>1.5&&p.z<-1.72&&p.z>-2.2) c = vec3(0.35);
    float w = -p.z; if(w>6.35&&w<8.0&&a<1.4&&p.y>0.72+max(0.0,w-7.2)*0.1&&p.y<1.58){ float an = atan(p.x,w-5.9); if(abs(fract(an*1.5+0.5)-0.5)>0.05||a>0.95){ c = vec3(0.010,0.014,0.018); ro = 0.04; } }
    if(a>1.0&&a<1.5&&p.z>-5.2&&p.z<4.0){ vec2 e = vec2(mod(p.z+0.2,1.9)-0.95, p.y-0.75); if(length(e)<0.2){ c = vec3(0.012,0.016,0.02); ro = 0.05; } }
    return c; }`,
  gunship: `vec3 paint(vec3 p, vec3 n, inout float ro, inout float me){
    vec3 q = p*0.5; float k = sin(q.x*2.1+sin(q.z*1.7+q.y)*1.6)+sin(q.z*2.4+sin(q.x*1.3+q.y*2.0)*1.5);
    vec3 c = mix(vec3(0.135,0.145,0.098), vec3(0.082,0.092,0.066), smoothstep(-0.04,0.04,k-0.1)); ro = 0.68;
    if(n.y<-0.5) c *= 1.25; if(p.z<-4.45) { c = vec3(0.03); ro = 0.35; }
    if(p.z>2.75&&p.z<3.6&&abs(p.x)>0.55) { c = vec3(0.045); ro = 0.8; }
    if(p.z>5.6&&p.z<5.85) c = vec3(0.42,0.43,0.38);
    return c; }`,
  navy: `vec3 paint(vec3 p, vec3 n, inout float ro, inout float me){
    vec3 c = vec3(0.235,0.275,0.315); float a = abs(p.x); ro = 0.5; if(p.y<-0.25-0.02*p.z||n.y<-0.6) c = vec3(0.48,0.52,0.55);
    if(p.z>5.9&&p.z<6.35) c = vec3(0.80,0.82,0.83); if(p.z>6.35&&p.z<6.55) c = vec3(0.02,0.10,0.28);
    if(p.z>8.6&&p.y>1.3) c = vec3(0.02,0.10,0.28);
    if(p.y>1.05&&p.z>1.9&&p.z<3.3) c = vec3(0.05);
    float w = -p.z; if(w>3.75&&w<5.3&&p.y>0.10+max(0.0,w-4.9)*0.3&&p.y<0.86){ float an = atan(p.x,w-3.4); if(abs(fract(an*1.35+0.5)-0.5)>0.045){ c = vec3(0.010,0.014,0.018); ro = 0.04; } }
    if(a>0.9&&p.y>0.12&&p.y<0.72&&p.z>-3.0&&p.z<1.4){ float e = abs(mod(p.z+3.0,1.45)-0.72); if(e<0.42){ c = vec3(0.012,0.016,0.02); ro = 0.05; } }
    if(a>0.95&&p.y<0.95&&p.y>-0.95&&min(abs(p.z+1.62),abs(p.z-0.05))<0.015) c *= 0.4;
    return c; }`,
};
export const GRID_MORE = { duster: 0.7, tanker: 1.5, gunship: 0.8, navy: 0.95 };

/** מוט בין שתי נקודות */
function rod(a, b, r, seg = 8) {
  const A = new THREE.Vector3(...a);
  const B = new THREE.Vector3(...b);
  const g = new THREE.CylinderGeometry(r, r, A.distanceTo(B), seg);
  g.applyQuaternion(new THREE.Quaternion().setFromUnitVectors(new THREE.Vector3(0, 1, 0), B.clone().sub(A).normalize()));
  const m = A.add(B).multiplyScalar(0.5);
  return g.translate(m.x, m.y, m.z);
}
const tubeZ = (x, y, z, r, l, r2 = r, seg = 16) => new THREE.CylinderGeometry(r, r2, l, seg).rotateX(-Math.PI / 2).translate(x, y, z);

function duster(h) {
  const { add, mesh, moving, elev, M, tyre, root, contacts, canopy, pilot, prop, loft, smoothSt, wing, both, fx, spec } = h;
  add(loft(smoothSt([[-4.55, 0, 0.2, 0.2, 0.22], [-4.2, 0, 0.36, 0.36, 0.4], [-3, 0, 0.47, 0.45, 0.52, 2.2], [-1.6, 0.02, 0.56, 0.62, 0.62, 2.6], [-0.4, 0.05, 0.58, 0.8, 0.66, 2.8], [0.4, 0.05, 0.56, 0.84, 0.64, 2.8], [1.4, 0.05, 0.5, 0.86, 0.58, 2.5], [2.8, 0.1, 0.34, 0.5, 0.42], [4.2, 0.15, 0.18, 0.27, 0.24], [5.1, 0.2, 0.05, 0.12, 0.1]])));
  add(both([[0.3, -0.5, -1.15, 2.05, 0.15], [4, -0.35, -1.12, 1.95, 0.15], [7.1, -0.2, -1.0, 1.75, 0.13], [7.6, -0.15, -0.75, 1.15, 0.09]], { camber: 0.022 }));
  for (const s of [-1, 1]) {
    elev.push(moving(wing([[0.08, 0.25, 3.95, 1.2, 0.08], [2.4, 0.25, 4.15, 0.85, 0.07]], { mirror: s < 0 }), 0, 0.25, 4.4));
    mesh(rod([s * 0.1, 1.15, 4.6], [s * 1.6, 0.28, 4.6], 0.022), M.strut);
    fx.tips.push([s * 7.6, -0.15, 0]);
    // מוט הריסוס מתחת לכנף, עם פיות
    mesh(rod([s * 0.5, -0.86, 0.95], [s * 6.5, -0.56, 0.95], 0.03), M.strut);
    for (let i = 0; i < 11; i += 1) {
      const x = 0.8 + i * 0.55;
      const y = -0.86 + ((x - 0.5) / 6) * 0.3;
      mesh(new THREE.CylinderGeometry(0.022, 0.034, 0.13, 6).translate(s * x, y - 0.07, 0.97), M.dark).castShadow = false;
      if (i % 4 === 1) mesh(rod([s * x, y, 0.95], [s * x, y + 0.42, 0.5], 0.018), M.strut);
    }
    // רגל נחיתה קבועה וקשיחה
    mesh(new THREE.BoxGeometry(0.09, 1.0, 0.24).rotateZ(s * 0.5).translate(s * 1.08, -0.92, -0.95), M.strut);
    const w = new THREE.Group();
    root.add(w);
    tyre(w, s * 1.38, -spec.gear + 0.42, -0.95, 0.42, 0.28);
    contacts.push([s * 1.38, -0.95]);
    // צינורות פליטה
    mesh(rod([s * 0.4, 0.12, -3.5], [s * 0.58, 0.02, -2.7], 0.09, 12), M.burnt);
  }
  mesh(rod([0, 0, 4.5], [0, -1.5, 4.72], 0.045), M.strut);
  tyre(root, 0, -spec.gear + 0.18, 4.75, 0.18, 0.12);
  contacts.push([0, 4.75]);
  add(wing([[0, 0.35, 2.9, 2.3, 0.06], [0, 1.1, 3.65, 1.55, 0.08], [0, 2.1, 4.25, 0.95, 0.08]], { fin: true }));
  // מאוורר קטן של משאבת הריסוס
  mesh(tubeZ(0, -0.88, -0.1, 0.13, 0.4, 0.07), M.metal);
  canopy([[-0.62, 0.72, 0.24, 0.04, 0.04], [-0.15, 0.74, 0.4, 0.5, 0.1], [0.45, 0.78, 0.42, 0.62, 0.1], [1.1, 0.8, 0.38, 0.5, 0.1], [1.8, 0.82, 0.1, 0.08, 0.06]], [[-0.1, 0.74, 0.41, 0.52], [0.8, 0.78, 0.42, 0.6]]);
  pilot(0, 1.12, 0.42);
  prop(0, 0, -4.62, 1.34, 3);
}

function tanker(h) {
  const { add, mesh, moving, elev, M, leg, prop, loft, smoothSt, wing, both, fx } = h;
  add(loft(smoothSt([[-9.95, -0.1, 0.05, 0.05, 0.05], [-9.4, -0.05, 0.62, 0.5, 0.58], [-8.4, 0, 1.02, 0.82, 1.08, 2.4], [-7.3, 0, 1.22, 1.35, 1.34, 2.6], [-6, 0, 1.3, 1.74, 1.48, 2.9], [-3, 0, 1.32, 1.76, 1.56, 3], [1.5, 0, 1.32, 1.76, 1.52, 3], [2.1, 0.1, 1.27, 1.66, 1.2, 3], [5, 0.5, 0.95, 1.24, 0.92, 2.5], [8.5, 0.95, 0.42, 0.66, 0.5], [10.3, 1.2, 0.08, 0.15, 0.15]]), 44));
  add(both([[0, 1.9, -2.1, 3.3, 0.17], [7, 1.95, -2.1, 3.3, 0.16], [13.9, 2.05, -1.8, 2.7, 0.14], [14.3, 2.08, -1.2, 1.4, 0.08]], { camber: 0.022 }));
  for (const s of [-1, 1]) {
    const x = s * 3.75;
    add(loft(smoothSt([[-4.75, 2.05, 0.3, 0.3, 0.3], [-4.3, 2.05, 0.46, 0.46, 0.52], [-2.6, 2.05, 0.54, 0.56, 0.66], [-0.4, 2.0, 0.46, 0.5, 0.55], [2.4, 1.98, 0.06, 0.08, 0.08]], 4), 26, x));
    mesh(new THREE.BoxGeometry(0.5, 0.2, 0.05).translate(x, 1.62, -4.42), M.dark);
    mesh(rod([x + s * 0.42, 1.95, -3.3], [x + s * 0.62, 1.9, -2.3], 0.13, 12), M.burnt);
    prop(x, 2.05, -4.8, 1.98, 4);
    // מצופים בקצות הכנפיים
    add(loft(smoothSt([[-2.6, 0.25, 0.04, 0.05, 0.05], [-1.9, 0.18, 0.28, 0.26, 0.3], [-0.6, 0.15, 0.36, 0.3, 0.42], [0.8, 0.2, 0.3, 0.26, 0.26], [2.1, 0.34, 0.03, 0.04, 0.04]], 4), 20, s * 11.9));
    add(wing([[s * 11.9, 0.3, -1.3, 1.6, 0.1], [s * 11.9, 2.0, -1.4, 1.9, 0.1]], { fin: true }));
    elev.push(moving(wing([[0.06, 3.9, 7.35, 2.2, 0.1], [5.3, 3.98, 7.85, 1.45, 0.09]], { mirror: s < 0 }), 0, 3.9, 8.6));
    fx.tips.push([s * 14.3, 2.08, 0]);
    leg(s * 1.55, -0.35, 0.3, 0.56, { fold: 'y', wide: 0.62 });
    mesh(new THREE.BoxGeometry(0.1, 0.05, 2.6).translate(s * 0.55, -1.52, 0.2), M.dark); // דלתות המים
  }
  leg(0, -1.1, -7.0, 0.36, { w: 2, nose: true, fold: 'y' });
  add(wing([[0, 1.35, 5.4, 4.5, 0.06], [0, 3.0, 6.9, 3.4, 0.1], [0, 6.1, 8.3, 2.1, 0.1]], { fin: true }));
}

function gunship(h) {
  const { add, mesh, moving, elev, M, leg, canopy, pilot, rotor, loft, smoothSt, wing, both, fx, root } = h;
  add(loft(smoothSt([[-4.95, -0.4, 0.1, 0.1, 0.12], [-4.4, -0.34, 0.36, 0.3, 0.36, 2.4], [-3.4, -0.18, 0.48, 0.4, 0.58, 2.8], [-1.8, -0.02, 0.55, 0.52, 0.74, 3.2], [0.5, 0.05, 0.62, 0.9, 0.8, 3.2], [2.2, 0.12, 0.54, 0.86, 0.62, 2.8], [4, 0.22, 0.32, 0.46, 0.36, 2.4], [8, 0.42, 0.2, 0.3, 0.24], [9.3, 0.5, 0.12, 0.18, 0.16]])));
  for (const s of [-1, 1]) {
    // מנועים בצדדים, עם פתח ומפזר חום
    add(loft(smoothSt([[-0.9, 0.72, 0.3, 0.3, 0.3, 2.6], [-0.5, 0.72, 0.38, 0.38, 0.38, 2.6], [1.6, 0.74, 0.4, 0.4, 0.4, 2.4], [2.8, 0.78, 0.3, 0.32, 0.3, 2.4], [3.4, 0.86, 0.2, 0.2, 0.18]], 4), 22, s * 0.88));
    mesh(new THREE.CircleGeometry(0.27, 20).rotateY(Math.PI).translate(s * 0.88, 0.72, -0.905), M.dark);
    mesh(rod([s * 0.92, 0.84, 3.0], [s * 1.12, 0.95, 3.5], 0.17, 14), M.burnt);
    fx.tips.push([s * 2.6, -0.16, 0.4]);
    // כנפון עם טילים וכוורת רקטות
    const X = s * 1.45;
    mesh(new THREE.BoxGeometry(0.1, 0.3, 0.7).translate(X, -0.38, 0.1), M.dark);
    for (const [i, j] of [[-1, 0], [1, 0], [-1, 1], [1, 1]]) {
      const [x, y] = [X + i * 0.17, -0.6 - j * 0.3];
      mesh(tubeZ(x, y, -0.05, 0.085, 1.55), M.door);
      mesh(new THREE.SphereGeometry(0.084, 14, 8).translate(x, y, -0.82), M.dark);
      mesh(new THREE.BoxGeometry(0.34, 0.015, 0.14).rotateZ(0.78).translate(x, y, 0.6), M.door);
    }
    const Y = s * 2.3;
    mesh(new THREE.BoxGeometry(0.1, 0.24, 0.6).translate(Y, -0.36, 0.1), M.dark);
    mesh(tubeZ(Y, -0.68, 0.02, 0.23, 1.5, 0.23, 24), M.door);
    mesh(new THREE.CircleGeometry(0.215, 24).rotateY(Math.PI).translate(Y, -0.68, -0.735), M.dark);
    for (let i = 0; i < 7; i += 1) mesh(new THREE.CircleGeometry(0.05, 10).rotateY(Math.PI).translate(Y + (i ? Math.cos(i * 1.047) * 0.135 : 0), -0.68 + (i ? Math.sin(i * 1.047) * 0.135 : 0), -0.74), M.metal).castShadow = false;
    elev.push(moving(wing([[0.08, 0.2, 8.55, 0.95, 0.1], [1.65, 0.2, 8.7, 0.8, 0.09]], { mirror: s < 0 }), 0, 0.2, 8.9));
    leg(s * 1.0, -0.45, -1.7, 0.4, { tilt: 0.55, wide: 0.55 });
    mesh(rod([s * 0.45, -0.3, -1.7], [s * 1.0, -0.6, -1.7], 0.1, 10), M.strut);
  }
  leg(0, 0.35, 8.1, 0.22, { nose: true, tilt: 0.2, thick: 0.28 });
  add(both([[0.45, -0.14, -0.4, 1.15, 0.14], [2.6, -0.2, -0.3, 0.95, 0.12]]));
  add(wing([[0, 0.45, 7.3, 2.2, 0.12], [0, 1.4, 8.15, 1.6, 0.13], [0, 2.7, 9.1, 1.0, 0.11]], { fin: true }));
  // כדור החיישנים באף, ותותח שמסתובב אל המטרה
  mesh(new THREE.SphereGeometry(0.25, 22, 16).translate(0, -0.5, -4.85), M.dark);
  mesh(new THREE.CircleGeometry(0.1, 16).rotateY(Math.PI).translate(0.08, -0.46, -5.105), M.chrome);
  const gun = new THREE.Group();
  gun.position.set(0, -0.78, -3.1);
  mesh(new THREE.CylinderGeometry(0.24, 0.2, 0.26, 18), M.dark, gun);
  mesh(tubeZ(0, -0.16, -0.75, 0.045, 1.7), M.metal, gun);
  mesh(tubeZ(0, -0.16, -1.55, 0.065, 0.16), M.dark, gun);
  mesh(new THREE.BoxGeometry(0.22, 0.2, 0.6).translate(0, -0.14, 0.02), M.dark, gun);
  root.add(gun);
  h.out.gun = gun;
  canopy([[-4.1, 0.0, 0.04, 0.03, 0.03], [-3.6, 0.06, 0.36, 0.34, 0.1], [-2.9, 0.16, 0.45, 0.66, 0.1], [-2.3, 0.3, 0.46, 0.6, 0.1], [-1.8, 0.4, 0.46, 0.8, 0.1], [-1.0, 0.5, 0.44, 0.66, 0.1], [-0.35, 0.6, 0.3, 0.3, 0.1]], [[-3.35, 0.1, 0.42, 0.5], [-2.35, 0.28, 0.465, 0.63], [-1.2, 0.48, 0.455, 0.7]]);
  pilot(0, 0.5, -2.9);
  pilot(0, 0.92, -1.62);
  // ראש הרוטור והמכ"ם שמעליו
  add(loft(smoothSt([[-1.1, 1.1, 0.05, 0.05, 0.1], [-0.4, 1.05, 0.34, 0.42, 0.3, 2.6], [0.9, 1.0, 0.36, 0.42, 0.3, 2.6], [2.6, 0.85, 0.08, 0.1, 0.1]], 4), 20));
  mesh(new THREE.CylinderGeometry(0.1, 0.14, 0.9, 14).translate(0, 1.75, 0), M.metal);
  rotor(0, 2.12, 0, 7.3, 4, { chord: 0.5 });
  mesh(new THREE.CapsuleGeometry(0.34, 0.12, 6, 20).translate(0, 2.55, 0), M.door);
  rotor(-0.36, 1.95, 9.55, 1.42, 4, { axis: 'x', chord: 0.24 });
}

function navy(h) {
  const { add, mesh, moving, elev, M, leg, rotor, loft, smoothSt, wing, fx } = h;
  add(loft(smoothSt([[-6.15, -0.3, 0.08, 0.08, 0.1], [-5.75, -0.27, 0.6, 0.38, 0.5, 2.3], [-5.05, -0.15, 0.95, 0.72, 0.84, 2.6], [-4, -0.1, 1.08, 1.14, 0.98, 3], [-2, -0.1, 1.12, 1.2, 1.0, 3.6], [1.5, -0.1, 1.12, 1.2, 1.0, 3.6], [3, 0.05, 0.9, 1.05, 0.72, 2.8], [5, 0.4, 0.46, 0.56, 0.42], [8.6, 0.75, 0.24, 0.32, 0.26], [9.9, 0.88, 0.1, 0.14, 0.1]]), 44));
  // בית המנועים והתיבה שמעל התא
  add(loft(smoothSt([[-3.1, 1.12, 0.1, 0.1, 0.15], [-2.3, 1.2, 0.5, 0.5, 0.3, 2.8], [-0.4, 1.25, 0.56, 0.72, 0.4, 2.8], [1.6, 1.2, 0.5, 0.56, 0.4, 2.6], [3.6, 0.95, 0.12, 0.14, 0.15]], 4), 24));
  for (const s of [-1, 1]) {
    add(loft(smoothSt([[-2.0, 1.3, 0.24, 0.24, 0.24], [-1.6, 1.3, 0.31, 0.31, 0.31], [0.8, 1.28, 0.33, 0.33, 0.33], [2.0, 1.24, 0.26, 0.26, 0.26]], 4), 20, s * 0.78));
    mesh(new THREE.CircleGeometry(0.215, 18).rotateY(Math.PI).translate(s * 0.78, 1.3, -2.005), M.dark);
    mesh(tubeZ(s * 0.78, 1.24, 2.15, 0.25, 0.5, 0.22), M.burnt);
    // בליטת הגלגל, זרוע נשק וטיל נגד ספינות
    add(loft(smoothSt([[-3.7, -0.75, 0.04, 0.04, 0.04], [-3.0, -0.72, 0.28, 0.26, 0.26], [-1.6, -0.7, 0.28, 0.28, 0.26], [0.1, -0.68, 0.04, 0.04, 0.04]], 4), 18, s * 1.2));
    mesh(rod([s * 1.0, -0.1, 0.6], [s * 1.75, -0.25, 0.6], 0.09, 10), M.strut);
    mesh(tubeZ(s * 1.8, -0.55, 0.35, 0.17, 2.7), M.door);
    mesh(new THREE.SphereGeometry(0.168, 16, 10).scale(1, 1, 1.7).translate(s * 1.8, -0.55, -1.0), M.dark);
    for (const z of [0.2, 1.5]) for (const r of [0, 1]) mesh(new THREE.BoxGeometry(0.8, 0.02, 0.3).rotateZ(0.785 + r * 1.571).translate(s * 1.8, -0.55, z), M.door);
    fx.tips.push([s * 1.8, -0.4, 1.7]);
    elev.push(moving(wing([[0.1, 0.72, 8.1, 1.05, 0.1], [2.1, 0.75, 8.25, 0.85, 0.09]], { mirror: s < 0 }), 0, 0.72, 8.5));
    leg(s * 1.28, -0.65, -2.4, 0.38, { wide: 0.6, tilt: 0.15 });
  }
  leg(0, 0.05, 5.2, 0.24, { w: 2, nose: true, tilt: 0.3 });
  add(wing([[0, 0.7, 8.2, 2.1, 0.12], [0, 1.6, 9.0, 1.5, 0.13], [0, 2.75, 9.9, 1.05, 0.11]], { fin: true }));
  // מכ"ם חיפוש מתחת לאף, ומצלמה
  mesh(new THREE.CylinderGeometry(0.62, 0.5, 0.26, 28).translate(0, -1.2, -3.4), M.dark);
  mesh(new THREE.SphereGeometry(0.19, 18, 12).translate(0, -0.62, -5.95), M.dark);
  mesh(new THREE.CylinderGeometry(0.12, 0.17, 0.7, 14).translate(0, 2.1, -0.2), M.metal);
  rotor(0, 2.42, -0.2, 8.2, 4, { chord: 0.55 });
  mesh(new THREE.CapsuleGeometry(0.2, 0.05, 6, 16).translate(0, 2.55, -0.2), M.metal);
  rotor(0.4, 2.05, 10.25, 1.62, 4, { axis: 'x', chord: 0.27 });
}

export const BUILD_MORE = { duster, tanker, gunship, navy };
