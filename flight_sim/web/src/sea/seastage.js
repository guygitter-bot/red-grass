// הבמה של היאכטה: ים, מעגן, יאכטה, מצלמות ולולאת הציור. שמיים, עננים, גשם וצבע – אותו מנוע של הטיסה (three/sky.js, three/post.js)
import * as THREE from 'three';
import { clamp, lerp, smooth } from '../lib/geo.js';
import { TIERS, allGood, makeWatch, mark, pixelRatio } from '../lib/quality.js';
import { Sky, TIMES, sunColor } from '../three/sky.js';
import { Post } from '../three/post.js';
import { Puffs } from '../three/puffs.js';
import { layers, leafTexture, noise3D, noiseTexture, waveTexture } from '../three/textures.js';
import { height, shelter } from './waves.js';
import { depthAt } from './harbor.js';
import { compass, newGame, retry, skip, stepGame } from './voyage.js';
import { speedKn, toWorld } from './yacht.js';
import { C, Kit, finishParts, partMaterial } from './parts.js';
import { Water } from './water.js';
import { Yacht } from './boat.js';
import { Town } from './town.js';

const BASE = import.meta.env.BASE_URL || './';
export const VIEWS = [['helm', 'מההגה'], ['chase', 'מאחור'], ['bow', 'חרטום'], ['aft', 'לאחור'], ['top', 'מלמעלה'], ['dock', 'מהרציף']];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class SeaStage {
  constructor(canvas, { tier, opts, time, onStep, onHud, onLost, onEvent }) {
    this.canvas = canvas;
    this.tier = { ...TIERS[tier] };
    this.on = { step: onStep, hud: onHud, lost: onLost, event: onEvent };
    this.opts = opts;
    this.g = newGame(opts);
    this.t = TIMES.find((q) => q.id === time) || TIMES[0];
    this.view = 'helm';
    this.look = { x: 0, y: 0, t: 0, hold: false };
    this.zoom = 1;
    this.scale = 1;
    this.time = 0;
    this.frames = 0;
    this.gloom = 0;
    const r = new THREE.WebGLRenderer({ canvas, antialias: false, powerPreference: 'high-performance', alpha: false });
    this.r = r;
    r.outputColorSpace = THREE.SRGBColorSpace;
    r.toneMapping = THREE.NoToneMapping;
    r.shadowMap.enabled = true;
    r.shadowMap.type = THREE.PCFSoftShadowMap;
    r.info.autoReset = false;
    canvas.addEventListener('webglcontextlost', (e) => {
      e.preventDefault();
      if (this.dead) return; // יצאנו לתפריט ושחררנו את הגרפיקה בעצמנו
      this.running = false;
      this.on.lost?.();
    });
  }

  async load() {
    const step = async (s, n) => {
      this.on.step?.(n);
      await mark(s);
      await new Promise((ok) => {
        setTimeout(ok, 20);
      });
    };
    await step('start', 0);
    const a = Math.min(this.tier.aniso, this.r.capabilities.getMaxAnisotropy());
    const v = (x) => ({ value: x });
    const low = this.tier.id === 'low';
    const fa = this.tier.id === 'full' ? a : Math.min(a, 2);
    const [n3, det, facC, facH, leaf] = await Promise.all([
      noise3D(`${BASE}world/noise.bin`),
      layers(`${BASE}mat/det.webp`, 4, 12, low ? 256 : 512, fa),
      layers(`${BASE}mat/fac_c.webp`, 3, 9, low ? 512 : 1024, fa),
      layers(`${BASE}mat/fac_h.webp`, 3, 9, this.tier.id === 'full' ? 1024 : 512, fa),
      leafTexture(`${BASE}mat/leaf.webp`, a),
    ]);
    this.maps = [n3, det, facC, facH, leaf];
    this.leaf = leaf;
    if (this.dead) return;
    await step('sky', 1);
    this.sky = new Sky(this.r);
    this.post = new Post(this.r, this.tier, this.sky, n3);
    this.post.u.uAoR.value = 1; // רדיוס ההצללה קצר: כאן הכול קרוב
    const size = { low: 0, phone: 512, full: 1024 }[this.tier.id];
    this.refl = size ? new THREE.WebGLRenderTarget(size, size, { type: THREE.HalfFloatType }) : null;
    this.U = {
      uDet: v(det), uFacC: v(facC), uFacH: v(facH), uNoise: v(noiseTexture(512, a)), uWave: v(waveTexture(512, Math.max(a, 4))), uSky: v(this.sky.rt.texture), uRefl: v(this.refl?.texture ?? null), uReflM: v(new THREE.Matrix4()), uReflOn: v(0), uTime: v(0),
      uPbr: v(1), uGeo: v(1), uSea: v(1), uNight: v(0), uWet: v(0), uAmbient: v(0.3), uSunDir: v(V()), uSunRgb: v(V()), uEye: v(V()), uFrame: v(new THREE.Vector4(1, 0, 0, 0)), uScreen: v(new THREE.Vector2(1, 1)),
    };
    this.maps.push(this.U.uNoise.value, this.U.uWave.value);
    this.scene = new THREE.Scene();
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.scene.add(this.sun, this.sun.target);
    if (this.tier.shadow) {
      this.sun.castShadow = true;
      const s = this.tier.shadow;
      this.sun.shadow.mapSize.set(s, s);
      this.sun.shadow.bias = -0.0004;
      this.sun.shadow.normalBias = 0.05;
      this.sun.shadow.radius = 1.4;
    }
    this.cam = new THREE.PerspectiveCamera(60, 1, 0.12, 60000);
    this.mirror = new THREE.PerspectiveCamera();
    this.water = new Water(this.U, this.tier);
    this.scene.add(this.water.mesh, this.water.trail);
    await step('plane', 2);
    if (this.dead) return;
    this.yacht = new Yacht(this.U, this.tier);
    this.scene.add(this.yacht.root);
    this.props();
    this.fx = new THREE.Scene();
    this.light = v(V(1, 1, 1));
    this.puffs = new Puffs({ low: 90, phone: 170, full: 320 }[this.tier.id], this.post.u.uDepth, this.U.uScreen, this.light);
    this.fx.add(this.puffs.mesh);
    await step('city', 3);
    if (this.dead) return;
    this.place();
    this.setSky();
    this.resize();
    await step('first', 4);
    if (this.dead) return;
    await this.r.compileAsync(this.scene, this.cam).catch(() => {});
    if (this.dead) return;
    this.start();
  }

  /** בונה את המעגן של השלב הנוכחי, או ים פתוח */
  place() {
    const id = this.g.port?.id ?? null;
    if (id === this.placed) return;
    this.placed = id;
    if (this.town) {
      this.scene.remove(this.town.root);
      this.town.dispose();
      this.town = null;
    }
    if (this.g.H) {
      this.town = new Town(this.g.H, this.U, this.tier, this.leaf);
      this.scene.add(this.town.root);
    }
    this.water.clear();
    if (this.sky?.env) this.turnSun();
    this.camPos = null;
    this.post.fresh = true;
  }

  /** המסגרת של העגינה, העיגול של התרגילים והמצופים */
  props() {
    const mat = finishParts(partMaterial(this.U));
    this.propMat = mat;
    const K = new Kit();
    K.cyl(0.95, 0.95, 0.9, 0, -0.3, 0, { c: C.red, r: 0.5, seg: 20 }).cyl(0.6, 0.12, 2.2, 0, 0.6, 0, { c: C.white, r: 0.5, seg: 12 }).ball(0.22, 0, 3, 0, { c: [1, 0.9, 0.7], k: 7 });
    this.buoys = [0, 1].map(() => new THREE.Mesh(K.list.length ? this.buoyGeo = K.done() : this.buoyGeo, mat));
    this.scene.add(...this.buoys);
    // סימון על המים: קו לבן שמצויר בסצנת האפקטים, כדי שלא יושפע מהאור
    const line = new THREE.ShaderMaterial({
      transparent: true, depthTest: false, depthWrite: false, side: THREE.DoubleSide, uniforms: { uT: this.U.uTime, uOk: { value: 0 }, uDepth: this.post.u.uDepth, uScreen: this.U.uScreen, uK: { value: 1 } },
      vertexShader: 'varying vec2 vP; void main(){ vP = uv; gl_Position = projectionMatrix*modelViewMatrix*vec4(position,1.0); }',
      fragmentShader: `varying vec2 vP; uniform float uT, uOk, uK; uniform sampler2D uDepth; uniform vec2 uScreen;
        void main(){ if(texture2D(uDepth, gl_FragCoord.xy/uScreen).r < gl_FragCoord.z-0.00003) discard; float d = step(0.42, fract(vP.x-uT*0.25)); gl_FragColor = vec4(mix(vec3(2.2),vec3(0.5,2.4,1.0),uOk), 0.9*max(d,uOk)*uK); }`,
    });
    this.line = line;
    const band = (pts, w) => {
      const pos = [];
      const uv = [];
      const idx = [];
      let l = 0;
      pts.forEach((p, i) => {
        const a = pts[(i + 1) % pts.length];
        const d = Math.hypot(a[0] - p[0], a[1] - p[1]);
        const nx = (-(a[1] - p[1]) / d) * w;
        const nz = ((a[0] - p[0]) / d) * w;
        const k = pos.length / 3;
        pos.push(p[0] - nx, 0.1, p[1] - nz, p[0] + nx, 0.1, p[1] + nz, a[0] - nx, 0.1, a[1] - nz, a[0] + nx, 0.1, a[1] + nz);
        uv.push(l, 0, l, 1, l + d, 0, l + d, 1);
        idx.push(k, k + 1, k + 2, k + 1, k + 3, k + 2);
        l += d;
      });
      const g = new THREE.BufferGeometry();
      g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
      g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2));
      g.setIndex(idx);
      return new THREE.Mesh(g, line);
    };
    const rect = (w, l) => [[-w / 2, -l / 2], [w / 2, -l / 2], [w / 2, l / 2], [-w / 2, l / 2]];
    this.frame = { side: band(rect(5, 15.5), 0.16), slip: band(rect(5, 14), 0.16), ring: band(Array.from({ length: 64 }, (_, i) => [Math.cos((i / 64) * 6.2832), Math.sin((i / 64) * 6.2832)]), 0.022) };
    // חבלי עגינה
    this.ropes = [0, 1].map(() => {
      const m = new THREE.Mesh(new Kit().cyl(0.022, 0.022, 1, 0, 0, 0, { c: C.rope, r: 0.95, seg: 6 }).done(), mat);
      m.frustumCulled = false;
      this.scene.add(m);
      return m;
    });
  }

  setSky() {
    const env = this.sky.set(this.t, 10);
    this.scene.environment = env;
    this.post.u.uTint.value.set(...(this.t.tint || [1, 1, 1]));
    this.post.u.uShade.value = 0;
    this.turnSun();
    this.lit();
  }

  /** צפון המקומי שונה בכל נמל, ולכן השמש מסתובבת איתו */
  turnSun() {
    const p = this.g.port;
    const t = { ...this.t, az: this.t.az - (p ? p.sea - 180 : 0) };
    const env = this.sky.set(t, 10);
    this.scene.environment = env;
    this.U.uSunDir.value.copy(this.sky.u.uSun.value);
  }

  lit() {
    const { t, gloom: g } = this;
    const c = sunColor(t, 0);
    const k = (t.night ? 0.16 : 5.4) * (1 - 0.88 * g);
    this.sun.color.setRGB(c[0], c[1], c[2]);
    this.sun.intensity = k;
    this.U.uSunRgb.value.set(c[0], c[1], c[2]).multiplyScalar(k / 3.14);
    this.U.uAmbient.value = t.night ? 0.012 : (0.16 + 0.22 * clamp(this.sky.u.uSun.value.y * 2, 0, 1)) * (1 - 0.45 * g);
    this.scene.environmentIntensity = 0.95 * (t.night ? 1.4 : 1) * (1 - 0.5 * g);
    this.U.uNight.value = Math.max(t.night ? 1 : t.id === 'sunset' ? 0.32 : 0, 0.5 * g);
    this.U.uWet.value = smooth(0.3, 0.9, g);
    this.post.u.uSunCol.value.set(c[0], c[1], c[2]).multiplyScalar(t.night ? 0.035 : 1.25);
    this.light.value.set(c[0], c[1], c[2]).multiplyScalar(t.night ? 0.04 : 0.75 * (1 - 0.75 * g)).addScalar(t.night ? 0.01 : 0.24);
  }

  setView(v) {
    this.view = v;
    this.camPos = null;
    this.zoom = 1;
    this.look = { x: 0, y: 0, t: 0, hold: false };
    this.post.fresh = true;
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    this.r.setPixelRatio(pixelRatio(this.tier, w, h, window.devicePixelRatio, this.scale));
    this.r.setSize(w, h, false);
    const d = this.r.getDrawingBufferSize(new THREE.Vector2());
    this.post.size(d.x, d.y);
    this.U.uScreen.value.copy(d);
    this.post.u.uDepth.value = this.post.main.depthTexture;
    this.wh = [w, h];
    this.cam.aspect = w / h;
    this.cam.updateProjectionMatrix();
  }

  start() {
    this.running = true;
    this.last = performance.now();
    const watch = makeWatch();
    const loop = (now) => {
      if (!this.running) return;
      this.raf = requestAnimationFrame(loop);
      const dt = Math.min(0.1, (now - this.last) / 1000);
      this.last = now;
      if (this.frames > 40 && !document.hidden && !this.manual && !this.paused) {
        const k = watch.add(dt);
        if (k) {
          this.scale = k;
          this.resize();
        }
      }
      if (this.frames === 20) allGood();
      if (!this.manual) this.tick(this.paused ? 0 : dt);
    };
    this.raf = requestAnimationFrame(loop);
  }

  tick(dt) {
    this.frames += 1;
    if (dt > 0) {
      this.time += dt;
      stepGame(this.g, dt);
      this.after();
    }
    this.draw(dt);
  }

  after() {
    const { g } = this;
    if (g.jump) {
      this.on.event?.({ jump: g.jump });
      this.place();
      this.turnSun();
    }
    for (const s of g.say) this.on.event?.(s);
    g.say.length = 0;
  }

  retry() {
    retry(this.g);
    this.place();
    this.after();
    this.camPos = null;
    this.water.clear();
  }

  skip() {
    skip(this.g);
    this.after();
    this.camPos = null;
    this.water.clear();
    this.post.fresh = true;
  }

  restart() {
    this.g = newGame(this.opts);
    this.placed = undefined;
    this.place();
    this.after();
  }

  draw(dt) {
    const { g, U, r, post, cam } = this;
    const { b } = g;
    r.info.reset();
    this.gloom = lerp(this.gloom, g.storm * 0.95, 1 - Math.exp(-dt * 0.8));
    if (this.frames % 20 === 1 || g.storm > 0.02) this.lit();
    U.uTime.value = this.time % 3600;
    this.yacht.update(b, g.c, dt, this.frames, { kn: speedKn(b), depth: depthAt(g.H, b.x, b.z), hdg: compass(g, b.h), wind: b.aw / 0.5144, awa: b.awa });
    this.town?.update(this.time, b);
    this.camera(dt);
    U.uEye.value.copy(cam.position);
    this.water.update(cam.position, b, g.sea, g.wind, { gloom: this.gloom, warm: g.port?.red ? 1 : 0.35 }, dt);
    this.drawProps(dt);
    this.shadows();
    r.setClearColor(0x000000, 0);
    r.autoClear = true;
    this.reflect();
    r.setRenderTarget(post.main);
    r.render(this.scene, cam);
    const u = post.u;
    const cl = u.uCloud.value;
    const s = this.gloom;
    const w0 = this.g.wx.id === 'calm' ? 0.28 : this.g.wx.id === 'good' ? 0.42 : 0.5;
    cl.set(lerp(1300, 700, s), lerp(2500, 2300, s), lerp(w0, 0.86, s), this.time % 7281);
    u.uNear.value = 0;
    u.uIn.value = 0;
    u.uSpeed.value = 0;
    u.uGloom.value = s;
    u.uFlash.value = g.flash;
    const wet = smooth(0.35, 0.9, s);
    u.uRain.value = wet;
    if (wet > 0.01) {
      const v = V(-Math.sin(g.wind.from) * g.wind.v * 0.8, -9, Math.cos(g.wind.from) * g.wind.v * 0.8);
      const l = v.length();
      v.divideScalar(l).applyQuaternion(cam.quaternion.clone().invert());
      u.uRainDir.value.set(v.x, v.y, v.z, l);
      u.uRainAt.value = (u.uRainAt.value - l * dt) % 9973;
    }
    const sp = V().copy(U.uSunDir.value).multiplyScalar(1000).add(cam.position).project(cam);
    u.uSunScr.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5, sp.z < 1 && Math.abs(sp.x) < 1.2 && Math.abs(sp.y) < 1.2 && !this.t.night ? 0.32 * (1 - s) : 0);
    this.spray(dt);
    this.puffs.update(dt, { x: 0, y: 0, z: 0 }, cam.position);
    post.render(cam, cam.position, dt, { pbr: true, blur: 0, atm: true, clouds: true, exp: this.t.exp * (this.t.night ? 3.3 : 1) * (1 - 0.34 * s), cut: this.t.night ? 0.35 : 2.6 }, this.fx);
    this.on.hud?.(this);
  }

  drawProps() {
    const { g } = this;
    const { b } = g;
    const q = g.path.filter((p) => p.buoy);
    this.buoys.forEach((m, i) => {
      m.visible = Boolean(q[i]);
      if (!q[i]) return;
      m.position.set(q[i].x, height(g.sea, q[i].x, q[i].z), q[i].z);
      m.rotation.set(0.14 * Math.sin(this.time * 1.3 + i), 0, 0.14 * Math.sin(this.time * 1.1 + i));
    });
    for (const m of Object.values(this.frame)) this.fx.remove(m);
    const show = (m, x, z, h, s) => {
      m.position.set(x, 0, z);
      m.rotation.y = -h;
      m.scale.set(s, 1, s);
      this.fx.add(m);
    };
    if (g.spot && !b.tied) {
      show(this.frame[g.spot.kind], g.spot.x, g.spot.z, g.spot.h, 1);
      this.line.uniforms.uOk.value = g.fit?.ok ? 1 : 0;
    } else if (g.ring) {
      show(this.frame.ring, g.ring.x, g.ring.z, 0, g.ring.r);
      this.line.uniforms.uOk.value = g.hold > 0 ? 1 : 0;
    }
    this.ropes.forEach((m, i) => {
      m.visible = b.tied && Boolean(g.H);
      if (!m.visible) return;
      const side = Math.abs(b.x - g.H.side.x) < 4;
      const right = Math.sin(b.h) * 0 + Math.cos(b.h) * (side ? -g.H.m : 0);
      const s = side ? Math.sign(right) || 1 : i ? 1 : -1;
      const f = side ? (i ? 4.6 : -4.6) : -5;
      const A = toWorld(b, f, s * (side ? 1.35 : 1.6));
      const B = side ? { x: (142 + 1.1) * g.H.m, z: A.z + (i ? 1 : -1) * 2.2 * Math.sign(-Math.cos(b.h) || 1) } : { x: (30 + 1.1) * g.H.m, z: g.H.slip.z + (i ? 1.2 : -1.2) };
      if (!side) Object.assign(A, toWorld(b, Math.sign(Math.sin(b.h)) * -g.H.m * 5.4, s * 1.2));
      const from = V(A.x, 1.2 + b.y, A.z);
      const to = V(B.x, 0.8, B.z);
      const d = to.clone().sub(from);
      m.position.copy(from);
      m.scale.set(1, d.length(), 1);
      m.quaternion.setFromUnitVectors(V(0, 1, 0), d.normalize());
    });
  }

  /** רסס מהחרטום כשהוא נכנס לגל */
  spray(dt) {
    const { b, sea, storm } = this.g;
    if (!dt) return;
    const p = toWorld(b, 5.6, 0);
    const slam = b.vy * -1 + -b.vp * 5.2;
    const need = height(sea, p.x, p.z) - (b.y + Math.sin(b.pitch) * 5.6 + 0.2);
    this.wetT = (this.wetT || 0) - dt;
    if (b.u > 1.2 && (need > 0.35 || slam > 1.1) && this.wetT <= 0) {
      this.wetT = 0.35;
      const n = Math.round(clamp(need * 6 + slam * 3, 3, this.tier.id === 'full' ? 22 : 11));
      for (let i = 0; i < n; i += 1) {
        const s = Math.random() < 0.5 ? -1 : 1;
        const q = toWorld(b, 4.4 + Math.random() * 1.6, s * (0.6 + Math.random() * 0.8));
        const o = toWorld({ ...b, x: 0, z: 0 }, b.u * 0.6 + Math.random(), s * (1.5 + Math.random() * 3));
        this.puffs.add({ x: q.x, y: b.y + 0.7, z: q.z, vx: o.x - Math.sin(this.g.wind.from) * this.g.wind.v * 0.35, vy: 2.4 + Math.random() * 3.6, vz: o.z + Math.cos(this.g.wind.from) * this.g.wind.v * 0.35, r: 0.22 + Math.random() * 0.4, grow: 1.1, life: 0.7 + Math.random() * 0.6, c: [0.85, 0.9, 0.92], a: 0.34, drag: 0.6, rise: -8.5 });
      }
      if (need > 0.6 && storm > 0.4) this.on.event?.({ snd: 'splash' });
    }
  }

  shadows() {
    const sd = this.U.uSunDir.value;
    const { b, H } = this.g;
    if (!this.tier.shadow) {
      this.sun.position.copy(sd);
      return;
    }
    const top = this.view === 'top' || this.view === 'dock';
    const half = H ? (this.tier.id === 'full' ? 78 : 46) * (top ? 1.2 : 1) : 17;
    const f = this.view === 'aft' ? -1 : 1;
    const k = H ? half * 0.5 * f * (top ? 0 : 1) : 0;
    const at = V(b.x + Math.sin(b.h) * k, 2, b.z - Math.cos(b.h) * k);
    const S = this.sun.shadow.camera;
    const q = (half * 2) / this.sun.shadow.mapSize.x;
    const right = V().crossVectors(sd, V(0, 1, 0)).normalize();
    const up = V().crossVectors(right, sd).normalize();
    const x = at.dot(right);
    const y = at.dot(up);
    at.addScaledVector(right, Math.round(x / q) * q - x).addScaledVector(up, Math.round(y / q) * q - y);
    this.sun.target.position.copy(at);
    this.sun.position.copy(at).addScaledVector(sd, 500);
    if (S.right !== half) {
      Object.assign(S, { left: -half, right: half, top: half, bottom: -half, near: 100, far: 900 });
      S.updateProjectionMatrix();
    }
  }

  /** השתקפות: מציירים את הסצנה פעם נוספת, הפוכה. בים גבוה אין מה לראות בה */
  reflect() {
    const { U, g } = this;
    const c = this.cam;
    U.uReflOn.value = 0;
    if (!this.refl || g.sea.h * shelter(c.position.z, g.sea.port) > 0.75) return;
    if (this.tier.lite && this.frames % 2 && this.had) {
      U.uReflOn.value = 1;
      return;
    }
    const m = this.mirror;
    const f = V(0, 0, -1).applyQuaternion(c.quaternion);
    const up = V(0, 1, 0).applyQuaternion(c.quaternion);
    m.position.set(c.position.x, -c.position.y, c.position.z);
    m.up.set(up.x, -up.y, up.z).negate();
    m.lookAt(m.position.x + f.x, m.position.y - f.y, m.position.z + f.z);
    m.projectionMatrix.copy(c.projectionMatrix);
    m.updateMatrixWorld();
    m.matrixWorldInverse.copy(m.matrixWorld).invert();
    U.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    const pl = new THREE.Plane(V(0, 1, 0), 0.02).applyMatrix4(m.matrixWorldInverse);
    const cp = new THREE.Vector4(pl.normal.x, pl.normal.y, pl.normal.z, pl.constant);
    const p = m.projectionMatrix;
    const q = new THREE.Vector4((Math.sign(cp.x) + p.elements[8]) / p.elements[0], (Math.sign(cp.y) + p.elements[9]) / p.elements[5], -1, (1 + p.elements[10]) / p.elements[14]);
    cp.multiplyScalar(2 / cp.dot(q));
    p.elements[2] = cp.x;
    p.elements[6] = cp.y;
    p.elements[10] = cp.z + 1;
    p.elements[14] = cp.w;
    m.projectionMatrixInverse.copy(p).invert();
    const auto = this.r.shadowMap.autoUpdate;
    this.r.shadowMap.autoUpdate = false;
    this.water.mesh.visible = false;
    this.water.trail.visible = false;
    U.uRefl.value = U.uNoise.value;
    this.r.setRenderTarget(this.refl);
    this.r.render(this.scene, m);
    U.uRefl.value = this.refl.texture;
    this.water.mesh.visible = true;
    this.water.trail.visible = true;
    this.r.shadowMap.autoUpdate = auto;
    U.uReflOn.value = 1;
    this.had = true;
  }

  camera(dt) {
    const { cam, look, g } = this;
    const { b } = g;
    const tall = cam.aspect < 1;
    look.t += dt;
    if (!look.hold && look.t > 2.5 && ['helm', 'chase'].includes(this.view)) {
      const k = Math.exp(-dt * 1.6);
      look.x *= k;
      look.y *= k;
    }
    const on = (x, y, z) => V(x, y, z).applyEuler(this.yacht.root.rotation).add(this.yacht.root.position);
    const wave = (p) => height(g.sea, p.x, p.z);
    let fov = tall ? 74 : 58;
    cam.up.set(0, 1, 0);
    // על הסיפון הראש מתייצב קצת מול הנדנוד
    const deck = (eye, yaw, pitch) => {
      cam.position.copy(on(...eye));
      const e = this.yacht.root.rotation;
      cam.quaternion.setFromEuler(new THREE.Euler(e.x * 0.72, e.y, e.z * 0.62, 'YXZ')).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(clamp(pitch + look.y, -1.2, 0.9), yaw + look.x, 0, 'YXZ')));
    };
    const v = this.view;
    if (v === 'helm') deck([(tall ? 0.5 : 0.34) * (Math.abs(b.heel) > 0.06 ? Math.sign(-b.heel) : 1), 2.62, 5.2], 0, tall ? -0.13 : -0.09);
    else if (v === 'bow') deck(b.hoist > 0.3 ? [0.95 * b.side, 2.7, -4.3] : [0.35, 2.75, -4.4], b.hoist > 0.3 ? -0.3 * b.side : 0, -0.16);
    else if (v === 'aft') deck([0, 2.7, 4.0], Math.PI, -0.2);
    else if (v === 'dock') {
      const s = g.H ? (g.spot || g.H.side) : null;
      const m = g.H?.m || 1;
      const p = s ? (s.kind === 'side' ? V(142 * m, 3.4, s.z - 17) : V(29.5 * m, 4.2, s.z + 7)) : toWorld(b, 14, 18);
      cam.position.set(p.x, s ? p.y : 3 + wave(p), p.z);
      cam.lookAt(b.x, 1.6, b.z);
      cam.rotateOnWorldAxis(V(0, 1, 0), look.x);
      cam.rotateX(look.y);
      if (Math.hypot(b.x - p.x, b.z - p.z) > 60) fov *= 0.6;
    } else {
      // מאחור ומלמעלה: המצלמה רודפת ברכות
      const top = v === 'top';
      const near = g.H ? 19 : 24 - 5 * g.storm;
      const a = b.h + look.x * (top ? 1 : 1);
      const el = top ? clamp(1.36 + look.y, 0.7, 1.5) : clamp((g.H ? 0.26 : 0.24 - 0.12 * g.storm) + look.y, 0.04, 1.2);
      const R = (top ? 46 : near) * this.zoom * (tall ? 1.3 : 1);
      const to = V(b.x, (top ? 0 : 3.6) + b.y * 0.7, b.z);
      const want = V(to.x - Math.sin(a) * Math.cos(el) * R, to.y + Math.sin(el) * R, to.z + Math.cos(a) * Math.cos(el) * R);
      want.y = Math.max(want.y, wave(want) + 0.9);
      if (!this.camPos) this.camPos = want.clone();
      const k = 1 - Math.exp(-dt * (look.hold ? 14 : 3.2));
      this.camPos.lerp(want, k);
      // הרדיפה לא משאירה מרחק כשהיאכטה מהירה
      cam.position.copy(this.camPos);
      if (top) cam.up.set(Math.sin(a), 0, -Math.cos(a));
      cam.lookAt(to.x, to.y + (top ? 0 : 1.5), to.z);
      fov = tall ? 62 : 50;
    }
    if (g.bump) this.shake = Math.min(0.05, g.bump.hit * 0.05);
    this.shake = (this.shake || 0) * Math.exp(-dt * 5);
    if (this.shake > 0.0005) cam.rotateZ(this.shake * Math.sin(this.time * 50));
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
  }

  /** מקום של נקודה בעולם על המסך (פיקסלים), או null כשהיא מאחור */
  project(x, y, z) {
    const p = V(x, y, z).applyMatrix4(this.cam.matrixWorldInverse);
    const back = p.z > -0.3;
    p.applyMatrix4(this.cam.projectionMatrix);
    return { x: (p.x * 0.5 + 0.5) * this.wh[0], y: (0.5 - p.y * 0.5) * this.wh[1], back };
  }

  dispose() {
    this.dead = true;
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.town?.dispose();
    this.yacht?.dispose();
    this.post?.dispose();
    this.sky?.dispose();
    this.refl?.dispose();
    this.maps?.forEach((t) => {
      t.dispose();
    });
    this.r.dispose();
    this.r.forceContextLoss?.();
  }
}
