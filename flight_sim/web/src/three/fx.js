// אש מבער אחורי, שובלי אדים מקצות הכנפיים, דיסקת המדחף ואורות. מצויר אחרי האובך, ולכן בודק עומק בעצמו.
import * as THREE from 'three';
import { Puffs } from './puffs.js';

const N = 150;
const HEAD = 'uniform sampler2D uDepth; uniform vec2 uScreen; bool hid(){ return texture2D(uDepth, gl_FragCoord.xy/uScreen).r < gl_FragCoord.z-1e-6; }';

export class Fx {
  constructor(depth, screen, max = 300) {
    this.scene = new THREE.Scene();
    this.scene.matrixWorldAutoUpdate = true;
    this.u = { uDepth: depth, uScreen: screen, uTime: { value: 0 }, uAb: { value: 0 }, uThr: { value: 0 }, uLight: { value: new THREE.Vector3(1, 1, 1) }, uRpm: { value: 0 } };
    this.group = new THREE.Group();
    this.scene.add(this.group);
    this.flameMat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, side: THREE.DoubleSide,
      vertexShader: 'varying vec3 vP; varying vec3 vN; varying vec3 vV; void main(){ vP = position; vN = normalize(normalMatrix*normal); vec4 m = modelViewMatrix*vec4(position,1.0); vV = normalize(-m.xyz); gl_Position = projectionMatrix*m; }',
      fragmentShader: `varying vec3 vP; varying vec3 vN; varying vec3 vV; uniform float uTime, uAb, uThr; ${HEAD}
        void main(){ if(hid()) discard; float t = vP.z; // 0 = הנחיר, 1 = הקצה
          float f = pow(abs(dot(normalize(vN),normalize(vV))),1.4);
          float dia = 0.62+0.38*sin(t*34.0-0.6)*exp(-t*1.6);
          float fl = 0.88+0.12*sin(uTime*70.0+t*20.0)*sin(uTime*47.0);
          vec3 c = mix(vec3(1.7,2.0,4.6), vec3(4.2,1.55,0.42), smoothstep(0.0,0.5,t)); c = mix(vec3(6.5,5.6,4.6), c, smoothstep(0.0,0.22,t));
          float a = f*exp(-t*3.0)*(1.0-t)*dia*fl;
          gl_FragColor = vec4(c*a*(uAb*2.2), 1.0); }`,
    });
    this.glowMat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending,
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec2 vU; uniform float uAb, uThr; ${HEAD} void main(){ if(hid()) discard; float r = length(vU-0.5)*2.0; if(r>1.0) discard;
        vec3 c = mix(vec3(0.9,0.22,0.05)*uThr*0.55, vec3(7.0,3.6,1.6), uAb); gl_FragColor = vec4(c*(1.0-r*r*0.6),1.0); }`,
    });
    this.discMat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'varying vec2 vU; void main(){ vU = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec2 vU; uniform float uTime, uRpm; uniform vec3 uLight; ${HEAD} void main(){ if(hid()) discard; vec2 p = vU-0.5; float r = length(p)*2.0; if(r>1.0||r<0.12) discard;
        float a = atan(p.y,p.x); float s = 0.5+0.5*sin(a*2.0+uTime*3.1)*sin(a*3.0-uTime*5.0); float tip = smoothstep(0.93,0.96,r);
        gl_FragColor = vec4(mix(vec3(0.10),vec3(0.42),tip)*uLight*0.7, (0.10+0.10*s+tip*0.10)*uRpm); }`,
    });
    this.lampMat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, blending: THREE.AdditiveBlending, vertexColors: true,
      vertexShader: 'varying vec3 vC; uniform float uTime; void main(){ vC = color; vec4 m = modelViewMatrix*vec4(position,1.0); gl_Position = projectionMatrix*m; gl_PointSize = clamp(260.0/-m.z, 5.0, 34.0); }',
      fragmentShader: `varying vec3 vC; ${HEAD} void main(){ if(hid()) discard; float r = length(gl_PointCoord-0.5)*2.0; gl_FragColor = vec4(vC*(exp(-r*r*9.0)*2.4+exp(-r*r*2.2)*0.16)*step(r,1.0),1.0); }`,
    });
    this.trailMat = new THREE.ShaderMaterial({
      uniforms: this.u, transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide,
      vertexShader: 'attribute vec2 aT; varying vec2 vT; void main(){ vT = aT; gl_Position = projectionMatrix*viewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec2 vT; uniform vec3 uLight; ${HEAD} void main(){ if(hid()) discard; float e = 1.0-vT.x*vT.x; gl_FragColor = vec4(uLight, e*e*vT.y); }`,
    });
    this.trails = [];
    this.puffs = new Puffs(max, this.u.uDepth, this.u.uScreen, this.u.uLight);
    this.scene.add(this.puffs.mesh);
  }

  attach(plane) {
    this.group.clear();
    this.trails.forEach((t) => {
      this.scene.remove(t.mesh);
      t.mesh.geometry.dispose();
    });
    this.trails = [];
    this.flames = [];
    for (const n of plane.fx.nozzles) {
      for (const [k, w] of [[1, 1], [0.62, 0.72]]) {
        const g = new THREE.CylinderGeometry(0.12, 1, 1, 24, 12, true).rotateX(Math.PI / 2).translate(0, 0, 0.5);
        const m = new THREE.Mesh(g, this.flameMat);
        m.position.set(n.x, n.y, n.z);
        m.userData = { r: n.r * w, l: 7.5 * k };
        this.group.add(m);
        this.flames.push(m);
      }
      const d = new THREE.Mesh(new THREE.PlaneGeometry(n.r * 2, n.r * 2), this.glowMat);
      d.position.set(n.x, n.y, n.z - 0.5);
      this.group.add(d);
    }
    for (const p of plane.fx.props) {
      if (p.fan) continue;
      const d = new THREE.Mesh(new THREE.PlaneGeometry(p.r * 2, p.r * 2), this.discMat);
      d.position.set(p.x, p.y, p.z);
      if (p.axis === 'y') d.rotation.x = -Math.PI / 2;
      if (p.axis === 'x') d.rotation.y = Math.PI / 2;
      this.group.add(d);
    }
    const L = plane.fx.lights;
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(L.flatMap((l) => l.p), 3));
    g.setAttribute('color', new THREE.Float32BufferAttribute(L.flatMap((l) => l.c), 3));
    this.lamps = new THREE.Points(g, this.lampMat);
    this.lamps.frustumCulled = false;
    this.lampList = L;
    this.group.add(this.lamps);
    for (const t of plane.fx.tips) {
      const geo = new THREE.BufferGeometry();
      geo.setAttribute('position', new THREE.BufferAttribute(new Float32Array(N * 6), 3).setUsage(THREE.DynamicDrawUsage));
      geo.setAttribute('aT', new THREE.BufferAttribute(new Float32Array(N * 4), 2).setUsage(THREE.DynamicDrawUsage));
      const idx = [];
      for (let i = 0; i < N - 1; i += 1) idx.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
      geo.setIndex(idx);
      const mesh = new THREE.Mesh(geo, this.trailMat);
      mesh.frustumCulled = false;
      this.scene.add(mesh);
      this.trails.push({ mesh, tip: new THREE.Vector3(...t), pts: [], last: 0 });
    }
  }

  reset() {
    this.puffs.clear();
    this.trails.forEach((t) => {
      t.pts = [];
    });
  }

  /** s = מצב הטיסה, obj = המטוס בסצנה, eye = המצלמה בעולם, cam = ראשית הצירים */
  update(s, obj, eye, cam, time, light, night) {
    this.u.uTime.value = time % 1000;
    this.u.uAb.value = s.ab;
    this.u.uThr.value = s.throttle;
    this.u.uRpm.value = Math.min(1, s.throttle * 2 + 0.45);
    this.u.uLight.value.copy(light);
    this.group.position.copy(obj.position);
    this.group.quaternion.copy(obj.quaternion);
    this.flames.forEach((f) => {
      const k = 0.35 + 0.65 * s.ab + 0.04 * Math.sin(time * 61);
      f.scale.set(f.userData.r, f.userData.r, f.userData.l * k);
      f.visible = s.ab > 0.02;
    });
    const col = this.lamps.geometry.attributes.color;
    this.lampList.forEach((l, i) => {
      const k = (l.blink ? (time % 1.1 < 0.09 ? 7 : 0) : 1) * (night ? 1 : 0.35);
      col.setXYZ(i, l.c[0] * k, l.c[1] * k, l.c[2] * k);
    });
    col.needsUpdate = true;
    // שובלים: ככל שהעומס גדול יותר ובגובה רב הם עבים יותר
    const load = Math.min(1, Math.max(0, (Math.abs(s.g) - 1.6) / 3.2)) * Math.min(1, s.speed / 160);
    const high = s.y > 7500 ? 0.8 : 0;
    const a = Math.max(load, high, s.speed > 235 && s.plane.ab ? 0.32 : 0, s.plane.ab ? s.ab * 0.35 : 0) * (s.onGround ? 0 : 1);
    const v = new THREE.Vector3();
    const side = new THREE.Vector3();
    const dir = new THREE.Vector3();
    for (const t of this.trails) {
      v.copy(t.tip).applyQuaternion(obj.quaternion);
      const p = { x: s.x + v.x, y: s.y + v.y, z: s.z + v.z, a, t: time };
      const last = t.pts[0];
      if (!last || time - t.last > 0.028) {
        t.pts.unshift(p);
        t.last = time;
        if (t.pts.length > N) t.pts.pop();
      } else t.pts[0] = { ...p, t: last.t };
      const pos = t.mesh.geometry.attributes.position;
      const at = t.mesh.geometry.attributes.aT;
      const n = t.pts.length;
      let any = false;
      for (let i = 0; i < N; i += 1) {
        const q = t.pts[Math.min(i, n - 1)];
        const r = t.pts[Math.min(i + 1, n - 1)] || q;
        const o = t.pts[Math.max(0, Math.min(i, n - 1) - 1)];
        const age = time - q.t;
        dir.set(o.x - r.x, o.y - r.y, o.z - r.z);
        v.set(q.x - cam.x, q.y - cam.y, q.z - cam.z);
        side.set(q.x - eye.x, q.y - eye.y, q.z - eye.z).cross(dir).normalize().multiplyScalar(0.05 + age * 0.22 + Math.sqrt(age) * 0.1);
        if (!Number.isFinite(side.x)) side.set(0, 0, 0);
        pos.setXYZ(i * 2, v.x + side.x, v.y + side.y, v.z + side.z);
        pos.setXYZ(i * 2 + 1, v.x - side.x, v.y - side.y, v.z - side.z);
        const al = i >= n - 1 ? 0 : q.a * Math.exp(-age * 0.75) * Math.min(1, i / 2) * 0.62;
        any ||= al > 0.01;
        at.setXY(i * 2, -1, al);
        at.setXY(i * 2 + 1, 1, al);
      }
      t.mesh.visible = any;
      pos.needsUpdate = true;
      at.needsUpdate = true;
    }
  }

  dispose() {
    this.puffs.dispose();
    this.scene.traverse((o) => {
      o.geometry?.dispose();
    });
    [this.flameMat, this.glowMat, this.discMat, this.lampMat, this.trailMat].forEach((m) => {
      m.dispose();
    });
  }
}
