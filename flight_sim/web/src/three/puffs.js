// עשן, אש, ניצוצות, קליעים וברקים: כולם ריבועים שפונים למצלמה, בקריאת ציור אחת. מצויר אחרי האובך (בסצנה של fx.js).
import * as THREE from 'three';

export class Puffs {
  constructor(max, depth, screen, light) {
    this.max = max;
    this.list = [];
    this.lines = [];
    const g = new THREE.InstancedBufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0], 3));
    g.setIndex([0, 1, 2, 0, 2, 3]);
    const at = (n, k) => {
      const a = new THREE.InstancedBufferAttribute(new Float32Array(max * k), k).setUsage(THREE.DynamicDrawUsage);
      g.setAttribute(n, a);
      return a;
    };
    this.a = { at: at('aAt', 4), dir: at('aDir', 4), col: at('aCol', 4) };
    g.instanceCount = 0;
    this.mat = new THREE.ShaderMaterial({
      uniforms: { uDepth: depth, uScreen: screen, uLight: light },
      transparent: true, side: THREE.DoubleSide, depthTest: false, depthWrite: false, blending: THREE.CustomBlending, blendSrc: THREE.OneFactor, blendDst: THREE.OneMinusSrcAlphaFactor,
      // aAt: מקום + חצי רוחב · aDir: כיוון ואורך של פס (0 = עיגול) + זרע · aCol: צבע + אטימות (שלילי = אור בלבד)
      vertexShader: `attribute vec4 aAt, aDir, aCol; varying vec2 vU; varying vec4 vC; varying float vS, vL;
        void main(){ vec4 m = viewMatrix*vec4(aAt.xyz,1.0); vU = position.xy; vC = aCol; vS = aDir.w; vL = dot(aDir.xyz,aDir.xyz);
          if(vL>0.0){ vec3 a = m.xyz, b = (viewMatrix*vec4(aAt.xyz+aDir.xyz,1.0)).xyz; vec3 s = cross(b-a, a); s *= max(aAt.w, -a.z*0.0013)/max(length(s),1e-5);
            m.xyz = mix(a,b,position.y*0.5+0.5)+s*position.x; }
          else { float c = cos(vS*6.28), n = sin(vS*6.28); m.xy += mat2(c,n,-n,c)*position.xy*aAt.w; }
          gl_Position = projectionMatrix*m;
          // ענן גדול נבדק מול הקרקע קצת קרוב יותר, כדי שלא ייחתך בקו ישר
          if(vL==0.0){ float k = min(aCol.a<0.0 ? 0.8 : 0.6, max(0.0, aAt.w-2.0)*(aCol.a<0.0 ? 1.8 : 0.8)/max(1.0,-m.z)); vec4 d = projectionMatrix*vec4(m.xyz*(1.0-k),1.0); gl_Position.z = d.z/d.w*gl_Position.w; } }`,
      fragmentShader: `varying vec2 vU; varying vec4 vC; varying float vS, vL; uniform vec3 uLight; uniform sampler2D uDepth; uniform vec2 uScreen;
        float h(vec2 p){ return fract(sin(dot(p,vec2(127.1,311.7)))*43758.5); }
        float ns(vec2 p){ vec2 i = floor(p), f = fract(p); f = f*f*(3.0-2.0*f); return mix(mix(h(i),h(i+vec2(1,0)),f.x),mix(h(i+vec2(0,1)),h(i+vec2(1,1)),f.x),f.y); }
        void main(){ if(texture2D(uDepth, gl_FragCoord.xy/uScreen).r < gl_FragCoord.z-1e-6) discard;
          if(vL>0.0){ float e = 1.0-vU.x*vU.x; gl_FragColor = vec4(vC.rgb*e*e, 0.0); return; }
          float r = length(vU); if(r>1.0) discard;
          if(vC.a<0.0){ gl_FragColor = vec4(vC.rgb*(exp(-r*r*5.0)-0.0067)*-vC.a, 0.0); return; }
          vec2 q = vU*1.7+vS*37.0; float n = ns(q)*0.6+ns(q*2.3)*0.4;
          float a = smoothstep(1.0,0.25,r+(n-0.5)*0.75)*vC.a; 
          float lit = 0.62+0.5*n+0.22*vU.y;
          vec3 c = vC.r>1.2 ? vC.rgb*(0.35+1.3*n*n) : vC.rgb*uLight*lit;
          gl_FragColor = vec4(c*a, a); }`,
    });
    this.mesh = new THREE.Mesh(g, this.mat);
    this.mesh.frustumCulled = false;
    this.mesh.visible = false;
  }

  /** עשן או אש. hot = כמה זמן הוא זוהר לפני שהוא נעשה עשן */
  add(p) {
    if (this.list.length >= this.max) this.list.shift();
    this.list.push({ vx: 0, vy: 0, vz: 0, r: 2, grow: 3, life: 2, age: 0, hot: 0, drag: 0.8, rise: 1.2, c: [0.3, 0.3, 0.3], a: 0.6, s: Math.random(), glow: false, ...p });
  }

  /** פס אור לתמונה אחת */
  line(a, b, w, c) {
    this.lines.push([a, b, w, c]);
  }

  clear() {
    this.list.length = 0;
    this.lines.length = 0;
  }

  boom({ x, y, z }, k = 1, ground = false) {
    const R = () => Math.random() - 0.5;
    const n = Math.round((this.max > 300 ? 16 : 10) * Math.min(1.5, k));
    this.add({ x, y, z, r: 20 * k, grow: 60 * k, life: 0.28, glow: true, c: [9, 6, 3], a: 1 });
    for (let i = 0; i < n; i += 1) {
      const v = 26 * k;
      this.add({ x: x + R() * 7 * k, y: y + (ground ? 3 * k : R() * 7 * k), z: z + R() * 7 * k, vx: R() * v, vy: ground ? Math.random() * v * 1.15 : R() * v, vz: R() * v, r: (3 + Math.random() * 4) * k, grow: 5 * k, life: 2.5 + Math.random() * (ground ? 6 : 3), hot: 0.35 + Math.random() * 0.5, c: [0.11, 0.1, 0.095], a: 0.85, drag: 1.4, rise: 3.5 });
    }
    for (let i = 0; i < n * 0.7; i += 1) this.add({ x, y, z, vx: R() * 130 * k, vy: (ground ? Math.random() : R()) * 110 * k, vz: R() * 130 * k, r: 1.1 * k, grow: 0, life: 0.7 + Math.random(), glow: true, c: [5, 2.4, 0.7], a: 1, drag: 0.9, rise: -9 });
  }

  update(dt, O, eye) {
    this.list = this.list.filter((p) => {
      p.age += dt;
      if (p.age >= p.life) return false;
      const k = Math.exp(-p.drag * dt);
      p.vx *= k;
      p.vy = (p.vy - p.rise) * k + p.rise;
      p.vz *= k;
      p.x += p.vx * dt;
      p.y += p.vy * dt;
      p.z += p.vz * dt;
      p.r += p.grow * dt * Math.exp(-p.age * 0.35);
      p.d = (p.x - eye.x) ** 2 + (p.y - eye.y) ** 2 + (p.z - eye.z) ** 2;
      return true;
    });
    const draw = this.list.slice().sort((a, b) => b.d - a.d);
    const { at, dir, col } = this.a;
    let i = 0;
    for (const p of draw) {
      if (i >= this.max) break;
      const t = p.age / p.life;
      at.setXYZW(i, p.x - O.x, p.y, p.z - O.z, p.r);
      dir.setXYZW(i, 0, 0, 0, p.s);
      if (p.glow) col.setXYZW(i, ...p.c, -p.a * (1 - t));
      else {
        const f = p.hot ? Math.max(0, 1 - p.age / p.hot) : 0;
        const fade = Math.min(1, p.age * 12) * (1 - t) ** 1.3 * p.a;
        if (f > 0) col.setXYZW(i, 1.3 + 5 * f, 0.45 + 2.2 * f * f, 0.12 + 0.6 * f ** 3, fade);
        else col.setXYZW(i, ...p.c, fade);
      }
      i += 1;
    }
    for (const [a, b, w, c] of this.lines) {
      if (i >= this.max) break;
      at.setXYZW(i, a.x - O.x, a.y, a.z - O.z, w);
      dir.setXYZW(i, b.x - a.x, b.y - a.y, b.z - a.z, 0);
      col.setXYZW(i, c[0], c[1], c[2], 1);
      i += 1;
    }
    this.lines.length = 0;
    this.mesh.geometry.instanceCount = i;
    this.mesh.visible = i > 0;
    if (i) [at, dir, col].forEach((q) => {
      q.needsUpdate = true;
    });
  }

  dispose() {
    this.mesh.geometry.dispose();
    this.mat.dispose();
  }
}
