// הצל של המטוס על הקרקע כשהוא נמוך: משטח שדוגם את מפת הצל החדה של המטוס (pSun), ועוד כתם מגע כהה מתחת לכל גלגל
import * as THREE from 'three';
import { smooth } from '../lib/geo.js';

const N = 10;

export class GroundShadow {
  constructor() {
    const g = new THREE.PlaneGeometry(1, 1, N, N).rotateX(-Math.PI / 2);
    this.u = { uMap: { value: null }, uM: { value: new THREE.Matrix4() }, uPx: { value: 1 }, uSoft: { value: 1 }, uA: { value: 0 }, uW: { value: Array.from({ length: 6 }, () => new THREE.Vector3(0, 0, 0)) }, uTouch: { value: 0 } };
    this.mesh = new THREE.Mesh(g, new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthWrite: false, polygonOffset: true, polygonOffsetFactor: 0, polygonOffsetUnits: -90,
      vertexShader: 'uniform mat4 uM; varying vec3 vS; varying vec3 vW; void main(){ vec4 w = modelMatrix*vec4(position,1.0); vW = w.xyz; vS = (uM*w).xyz; gl_Position = projectionMatrix*viewMatrix*w; }',
      fragmentShader: `#include <packing>
        varying vec3 vS; varying vec3 vW; uniform sampler2D uMap; uniform float uPx, uSoft, uA, uTouch; uniform vec3 uW[6];
        float at(vec2 p){ if(p.x<0.002||p.y<0.002||p.x>0.998||p.y>0.998) return 0.0; return step(unpackRGBAToDepth(texture2D(uMap,p)), 0.9995); }
        void main(){ float s = 0.0; for(int i=0;i<12;i++){ float a = float(i)*2.39996, r = sqrt((float(i)+0.5)/12.0); s += at(vS.xy+vec2(cos(a),sin(a))*r*uPx*uSoft); }
          s /= 12.0; float t = 0.0; for(int i=0;i<6;i++){ float d = length(vW-uW[i]); t = max(t, uW[i].x==0.0&&uW[i].z==0.0 ? 0.0 : exp(-d*d*3.2)); }
          float k = 1.0-(1.0-s*uA)*(1.0-t*uTouch); if(k<0.004) discard; gl_FragColor = vec4(vec3(0.004,0.006,0.010), k); }`,
    }));
    this.mesh.frustumCulled = false;
    this.mesh.renderOrder = -1;
  }

  /** מחזיר כמה הצל החד חזק עכשיו (0..1) */
  update(st, obj, O, inside) {
    const { s, spec } = st;
    const k = inside ? 0 : 1 - smooth(45, 70, s.agl);
    this.mesh.visible = k > 0.01;
    if (!this.mesh.visible) return 0;
    const sd = st.sky.u.uSun.value;
    const L = Math.max(spec.span, spec.len) * 0.62;
    const on = st.groundAt(s.x, s.z);
    const y = on.h;
    // לאן הצל נופל: המשך של קרן השמש עד הקרקע
    const f = Math.min((s.y - y) / Math.max(0.09, sd.y), L * 7);
    const cx = obj.position.x - sd.x * f;
    const cz = obj.position.z - sd.z * f;
    const size = Math.min(L * 9, (L * 2.1) / Math.max(0.2, sd.y));
    const p = this.mesh.geometry.attributes.position;
    this.mesh.position.set(cx, 0, cz);
    for (let i = 0; i < p.count; i += 1) {
      const x = ((i % (N + 1)) / N - 0.5) * size;
      const z = (Math.floor(i / (N + 1)) / N - 0.5) * size;
      p.setXYZ(i, x, (on.deck ? y + 0.05 : st.world.ground(cx + x + O.x, cz + z + O.z).h) + 0.03, z);
    }
    p.needsUpdate = true;
    const sh = st.pSun.shadow;
    this.u.uMap.value = sh.map?.texture || null;
    this.u.uM.value = sh.matrix;
    this.u.uPx.value = 1 / sh.mapSize.x;
    this.u.uSoft.value = 1.3 + s.agl * 0.35;
    this.u.uA.value = sh.map ? k * (st.t.night ? 0.35 : 0.8) * (1 - 0.7 * (st.fog || 0)) : 0;
    this.u.uTouch.value = (st.t.night ? 0.5 : 0.72) * Math.max(0, 1 - s.agl / 1.5);
    this.u.uW.value.forEach((w, i) => {
      const c = st.plane.contacts[i];
      if (c) w.set(c[0], -spec.gear, c[1]).applyQuaternion(obj.quaternion).add(obj.position);
      else w.set(0, 0, 0);
    });
    return k;
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mesh.material.dispose();
  }
}
