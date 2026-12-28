// הבמה של הרכבת: קו, רכבת, מצלמות ולולאת הציור. שמיים, עננים, גשם וצבע – אותו מנוע של הטיסה (three/sky.js, three/post.js)
import * as THREE from 'three';
import { clamp, lerp, rng, smooth } from '../lib/geo.js';
import { TIERS, allGood, makeWatch, mark, pixelRatio } from '../lib/quality.js';
import { Sky, TIMES, sunColor } from '../three/sky.js';
import { Post } from '../three/post.js';
import { Puffs } from '../three/puffs.js';
import { layers, leafTexture, noise3D, noiseTexture, waveTexture } from '../three/textures.js';
import { Kit } from '../sea/parts.js';
import { DWELL, advise, front, lamp, newGame, stepGame, task } from './game.js';
import { LENGTH, consist } from './trains.js';
import { DRIVERS, MODEL, driver, rod } from './cars.js';
import { HERD, doorsOf, heading, makeCrowd, personAt, turn } from './crowd.js';
import { CLIP, COWS, Folk } from './folk.js';
import { Cab, EYE, INSIDE } from './cab.js';
import { Way } from './way.js';
import { railMaterial } from './paint.js';

const DRIVER = [-0.85, 1.77, -0.35]; // איפה הנהג עומד בקטר הקיטור
const BASE = import.meta.env.BASE_URL || './';
export const VIEWS = [['cab', 'תא הנהג'], ['chase', 'מאחור'], ['side', 'מהצד'], ['top', 'מלמעלה'], ['trackside', 'מהשדה']];
const V = (x = 0, y = 0, z = 0) => new THREE.Vector3(x, y, z);

export class RailStage {
  constructor(canvas, { tier, mission, time, onStep, onHud, onLost, onEvent }) {
    this.canvas = canvas;
    this.tier = { ...TIERS[tier] };
    this.on = { step: onStep, hud: onHud, lost: onLost, event: onEvent };
    this.m = mission;
    this.g = newGame(mission);
    this.t = TIMES.find((q) => q.id === (time || mission.time)) || TIMES[0];
    this.view = 'cab';
    this.look = { x: 0, y: 0, t: 0, hold: false };
    this.zoom = 1;
    this.scale = 1;
    this.time = 0;
    this.frames = 0;
    this.eye = 0; // כמה העין התרגלה לחושך של המנהרה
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
    const full = this.tier.id === 'full';
    const low = this.tier.id === 'low';
    const fa = full ? a : Math.min(a, 2);
    const [n3, det, facC, facH, leaf] = await Promise.all([
      noise3D(`${BASE}world/noise.bin`),
      layers(`${BASE}mat/det.webp`, 4, 12, low ? 256 : 512, Math.max(fa, low ? 1 : 4)),
      layers(`${BASE}mat/fac_c.webp`, 3, 9, low ? 512 : 1024, fa),
      layers(`${BASE}mat/fac_h.webp`, 3, 9, full ? 1024 : 512, fa),
      leafTexture(`${BASE}mat/leaf.webp`, a),
      document.fonts?.load('700 40px "IBM Plex Sans Hebrew"').catch(() => {}),
    ]);
    this.maps = [n3, det, facC, facH, leaf];
    if (this.dead) return;
    await step('sky', 1);
    this.sky = new Sky(this.r);
    this.post = new Post(this.r, this.tier, this.sky, n3);
    this.post.u.uAoR.value = 1.2;
    this.U = {
      uDet: v(det), uFacC: v(facC), uFacH: v(facH), uNoise: v(noiseTexture(512, a)), uWave: v(waveTexture(512, Math.max(a, 4))), uSky: v(this.sky.rt.texture), uRefl: v(null), uReflM: v(new THREE.Matrix4()), uReflOn: v(0), uTime: v(0),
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
    await step('plane', 2);
    if (this.dead) return;
    this.dim = v(1);
    this.trains();
    this.tierN = full ? 2 : low ? 0 : 1;
    this.doors = doorsOf(consist(this.m.train));
    this.crowds = new Map();
    this.folk = new Folk(this.scene, { tier: this.tierN, max: full ? 14 : 8, cows: this.block?.t.what === 'cows' });
    // הפנס של הקטר, רק בלילה ובקו עם מנהרות
    if (this.t.night || this.g.line.tunnels.length) {
      this.lamp = new THREE.SpotLight(0xfff0d0, 0, 360, 0.34, 1, 1.05);
      this.scene.add(this.lamp, this.lamp.target);
    }
    this.fx = new THREE.Scene();
    this.light = v(V(1, 1, 1));
    this.puffs = new Puffs({ low: 70, phone: 140, full: 260 }[this.tier.id], this.post.u.uDepth, this.U.uScreen, this.light);
    this.fx.add(this.puffs.mesh);
    await step('city', 3);
    if (this.dead) return;
    const { line, tasks } = this.g;
    const marks = tasks.filter((t) => t.k === 'red').flatMap((t) => [t.s, t.s - 1000]);
    for (let s = 1500; s < line.len; s += 2100) if (!line.inTunnel(s) && !line.crossings.some((c) => Math.abs(c - s) < 30) && !marks.some((q) => Math.abs(q - s) < 500)) marks.push(s);
    this.way = new Way(line, this.U, this.tier, leaf, { marks, flags: tasks.filter((t) => t.k === 'back').map((t) => t.s) });
    this.scene.add(this.way.root);
    this.setSky();
    this.resize();
    await step('first', 4);
    if (this.dead) return;
    this.place(0);
    await this.r.compileAsync(this.scene, this.cam).catch(() => {});
    if (this.dead) return;
    this.start();
  }

  geo(kind) {
    this.geos ||= {};
    this.geos[kind] ||= MODEL[kind]();
    return this.geos[kind];
  }

  car(kind, mat = this.mat) {
    const m = new THREE.Mesh(this.geo(kind), mat);
    m.castShadow = true;
    m.receiveShadow = true;
    const o = new THREE.Group();
    o.add(m);
    o.half = LENGTH[kind] * 0.34;
    if (kind === 'steam') {
      this.drv ||= driver();
      this.rodG ||= rod();
      o.wheels = DRIVERS.map((z) => {
        const w = new THREE.Mesh(this.drv, mat);
        w.position.set(0, 0.78, z);
        w.castShadow = true;
        o.add(w);
        return w;
      });
      o.rods = [-1, 1].map((s) => {
        const w = new THREE.Mesh(this.rodG, mat);
        w.position.x = s * 1.0;
        o.add(w);
        return w;
      });
    }
    this.scene.add(o);
    return o;
  }

  trains() {
    const { g } = this;
    this.mat = railMaterial(this.U, false, this.dim);
    this.mat2 = railMaterial(this.U);
    this.cars = consist(this.m.train).map((c) => Object.assign(this.car(c.kind), { at: c.at, kind: c.kind }));
    if (this.cars[0].kind !== 'steam') {
      this.cab = new Cab(this.U, this.dim);
      this.scene.add(this.cab.root);
    }
    // קרונות שמחכים לחיבור
    this.wait = [];
    const c = g.tasks.find((t) => t.k === 'couple');
    if (c) {
      let at = 0;
      for (const kind of c.cars) {
        this.wait.push(Object.assign(this.car(kind, this.mat), { at: at + LENGTH[kind] / 2, s0: c.s }));
        at += LENGTH[kind];
      }
    }
    // רכבת ממול
    this.other = null;
    if (g.line.double && !c) {
      this.other = { s: -1, v: -31, cars: consist('express').map((q) => Object.assign(this.car(q.kind, this.mat2), { at: q.at })) };
      this.other.next = 24;
      for (const o of this.other.cars) o.visible = false;
    }
    // מכשול
    const b = g.tasks.find((t) => t.k === 'block');
    if (b) this.block = b.what === 'cows' ? this.cows(b) : this.tree(b);
  }

  cows(t) {
    return { t, update: () => {
      const go = t.clear ? 1 : clamp((t.left - 0.6) / 7, 0, 1);
      this.off = lerp(this.off || 0, go, 0.05);
    } };
  }

  /** האנשים שעל הרציפים הקרובים, הפרות והנהג: כל אחד במקום ובתנועה של הרגע הזה */
  life(dt) {
    const { g, folk } = this;
    const { line } = g;
    folk.begin(this.cam.position);
    for (const st of line.stations) {
      if (Math.abs(st.s - (this.camS ?? g.s)) > 520 && Math.abs(st.s - g.s) > 520) continue;
      let c = this.crowds.get(st);
      if (!c) {
        // הנסיעה מתחילה כשחלק מהנוסעים כבר עלו
        c = { t: st === line.stations[0] ? DWELL - 2.5 : 0, front: st.stop, list: makeCrowd(st, this.doors, rng(Math.round(st.s) + 7), [10, 18, 34][this.tierN], { double: line.double, stay: DWELL, ids: folk.people }) };
        this.crowds.set(st, c);
      }
      const last = st === line.stations.at(-1);
      if (g.at === st && g.open) {
        if (!c.t) c.front = g.s;
        c.on = true;
      }
      if (c.on) c.t += dt;
      for (const e of c.list) {
        // בתחנה האחרונה רק יורדים, ובראשונה רק עולים
        if (e.role === 'out' && st === line.stations[0]) continue;
        const q = personAt(e, last && e.role === 'in' ? 0 : c.t, c.front, this.time, folk.clip(e.id, CLIP.walk)?.stride);
        if (!q) continue;
        const p = line.at(q.s, q.d, 0.95);
        folk.add({ ...q, id: e.id, n: e.n, size: e.size, x: p.x, y: p.y, z: p.z, rot: heading(q.face, p.h) });
      }
    }
    if (this.block?.t.what === 'cows') this.walkCows(dt);
    if (g.T.kind === 'steam' && this.view !== 'cab') {
      const p = V(...DRIVER).applyMatrix4(this.cars[0].matrixWorld);
      folk.add({ id: 'm1', x: p.x, y: p.y, z: p.z, rot: this.cars[0].rotation.y + Math.PI, clip: CLIP.other, ph: this.time / 5, dim: this.dim.value });
    }
    folk.end();
  }

  walkCows(dt) {
    const { t } = this.block;
    const { line } = this.g;
    this.herd ||= HERD.map(([s, d, face], i) => ({ s: t.s + 5 + s, d0: d, d, face, i, went: 0, w: 0 }));
    for (const c of this.herd) {
      const k = smooth(0, 1, (this.off || 0) * 1.25 - c.i * 0.035);
      const d = lerp(c.d0, 8.5 + (c.i % 3) * 2.6, k);
      const v = dt > 0 ? (d - c.d) / dt : 0;
      c.went += d - c.d;
      c.d = d;
      // נכנסת ויוצאת מהליכה בהדרגה, והרגליים זזות לפי הדרך שעברה באמת
      if (dt > 0) c.w += ((v > 0.12 ? 1 : 0) - c.w) * (1 - Math.exp(-dt * 5));
      const y = Math.abs(d) < 2 ? -0.16 : Math.max(-0.95, -0.16 - (Math.abs(d) - 2) * 0.32);
      const p = line.at(c.s, d, Math.abs(d) > 4.5 ? 0 : y);
      if (Math.abs(d) > 4.5) p.y = line.land(c.s, d);
      const id = COWS[c.i % 2];
      const st = this.folk.clip(id, CLIP.walk)?.stride || 0.93;
      const calm = { clip: c.i % 3 === 2 ? CLIP.other : CLIP.idle, ph: this.time / 6.5 + c.i * 0.31 };
      const walk = { clip: CLIP.walk, ph: c.went / st + c.i * 0.4 };
      const on = c.w > 0.5;
      this.folk.add({ id, x: p.x, y: p.y, z: p.z, rot: heading(turn(c.face, Math.PI / 2, smooth(0, 1, c.went / 1.6)), p.h), size: 1.02 - (c.i % 4) * 0.035, ...(on ? walk : calm), from: on ? calm : walk, mix: on ? c.w * 2 - 1 : 1 - c.w * 2 });
    }
  }


  tree(t) {
    const k = new Kit();
    const bark = { c: [0.13, 0.085, 0.05], k: 6, r: 0.95 };
    k.tube([[-6.5, 0.4, 0.5], [-1, 0.62, 0], [4, 0.85, -0.3], [8, 1.3, -0.8]], 0.3, { ...bark, curve: true, n: 14, seg: 9 });
    for (let i = 0; i < 9; i += 1) k.tube([[i * 0.9 - 0.5, 0.75, 0], [i * 0.9 + 0.8, 1.5 + (i % 3) * 0.5, (i % 2 ? 1 : -1) * (1 + (i % 4) * 0.5)]], 0.07, bark);
    for (let i = 0; i < 150; i += 1) {
      const u = (i * 0.618) % 1;
      const w = (i * 0.377) % 1;
      k.box(0.75, 0.03, 0.5, u * 9 - 0.6, 0.5 + 2.1 * ((i * 0.77) % 1), (w - 0.5) * 4.6, { c: [0.03 + 0.03 * w, 0.075 + 0.04 * u, 0.02], r: 0.9, rot: [i, i * 1.7, i * 0.6] });
    }
    this.treeG = k.done();
    const m = new THREE.Mesh(this.treeG, this.mat2);
    m.castShadow = true;
    this.scene.add(m);
    return { t, update: () => {
      const go = t.clear ? 1 : clamp((t.left - 2) / 7, 0, 1);
      this.off = lerp(this.off || 0, go, 0.05);
      const p = this.g.line.at(t.s + 5, 0.5 + this.off * 13, -0.35);
      if (this.off > 0.25) p.y = lerp(p.y, this.g.line.land(t.s + 5, 13), smooth(0.25, 0.9, this.off));
      m.position.set(p.x, p.y, p.z);
      m.rotation.y = -p.h + 0.25 + this.off * 1.1;
    } };
  }

  setSky() {
    this.scene.environment = this.sky.set(this.t, 10);
    this.U.uSunDir.value.copy(this.sky.u.uSun.value);
    this.post.u.uTint.value.set(...(this.t.tint || [1, 1, 1]));
    this.post.u.uShade.value = this.m.rain || this.m.fog ? 0 : 0.3;
    const { t } = this;
    const g = this.gloom = Math.max(this.m.rain || 0, 0) * 0.92;
    const f = this.m.fog || 0;
    const c = sunColor(t, 0);
    const k = (t.night ? 0.16 : 5.4) * (1 - 0.88 * g) * (1 - 0.86 * f);
    this.sun.color.setRGB(...c);
    this.sun.intensity = k;
    this.U.uSunRgb.value.set(...c).multiplyScalar(k / 3.14);
    this.U.uAmbient.value = t.night ? 0.012 : (0.16 + 0.22 * clamp(this.sky.u.uSun.value.y * 2, 0, 1)) * (1 - 0.45 * g);
    this.scene.environmentIntensity = 0.95 * (t.night ? 1.4 : 1) * (1 - 0.5 * g);
    this.U.uNight.value = Math.max(t.night ? 1 : t.id === 'sunset' ? 0.32 : 0, 0.5 * g, 0.4 * f);
    this.U.uWet.value = smooth(0.3, 0.9, g) * 0.8 + (this.m.rain ? 0.15 : 0);
    this.post.u.uSunCol.value.set(...c).multiplyScalar(t.night ? 0.035 : 1.25 * (1 - 0.8 * f));
    this.light.value.set(...c).multiplyScalar(t.night ? 0.04 : 0.75 * (1 - 0.75 * g)).addScalar(t.night ? 0.012 : 0.24);
    this.post.u.uFog.value = f ? 0.0042 : 0;
  }

  setView(v) {
    this.view = v;
    this.camPos = null;
    this.post1 = null;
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
      for (const s of this.g.say) this.on.event?.(s);
      this.g.say.length = 0;
    }
    this.draw(dt);
  }

  retry() {
    this.g = newGame(this.m);
    const b = this.g.tasks.find((t) => t.k === 'block');
    if (this.block && b) {
      // המכשול חוזר למקום
      this.off = 0;
      this.reuse(b);
    }
    this.crowds.clear();
    this.herd = null;
    this.camPos = null;
    this.post1 = null;
    this.post.fresh = true;
  }

  /** אותו מכשול, עם המשימה החדשה */
  reuse(b) {
    const { t } = this.block;
    for (const n of Object.keys(t)) delete t[n];
    this.g.tasks[this.g.tasks.indexOf(b)] = Object.assign(t, b);
  }

  /** מניח כלי על הפסים: שתי העגלות קובעות את הכיוון */
  put(o, s, d = 0, flip = false) {
    const a = this.g.line.at(s + o.half, d);
    const b = this.g.line.at(s - o.half, d);
    o.position.set((a.x + b.x) / 2, (a.y + b.y) / 2, (a.z + b.z) / 2);
    const h = Math.atan2(a.x - b.x, -(a.z - b.z));
    const p = Math.atan2(a.y - b.y, o.half * 2);
    // התנדנדות קלה לפי המהירות
    const v = Math.min(1, Math.abs(flip ? 31 : this.g.v) / 30);
    const r = v * 0.0035 * Math.sin(s * 0.11) * Math.sin(s * 0.043 + d);
    o.rotation.set(flip ? -p : p, -h + (flip ? Math.PI : 0), r, 'YXZ');
  }

  place(dt) {
    const { g } = this;
    const { line } = g;
    for (const o of this.cars) this.put(o, g.s - o.at);
    const [loco] = this.cars;
    if (loco.wheels) {
      const a = -(g.dist * Math.sign(g.dir)) / 0.78;
      for (const w of loco.wheels) w.rotation.x = a;
      loco.rods.forEach((w, i) => {
        const q = a + (i ? Math.PI / 2 : 0);
        w.position.set(w.position.x, 0.78 - Math.cos(q) * 0.36, DRIVERS[1] - Math.sin(q) * 0.36);
      });
    }
    for (const o of this.wait) this.put(o, (g.cars.length ? g.s : o.s0) + o.at);
    const { other } = this;
    if (other) {
      other.next -= dt;
      if (other.next < 0 && g.s + 1700 < line.len && Math.abs(g.v) > 8) {
        other.next = 75;
        other.told = false;
        other.s = g.s + 1650;
      }
      const on = other.s > 0 && other.s > g.s - 900;
      if (on) other.s += other.v * dt;
      if (on && !other.told && (other.s - g.s) / Math.max(1, g.v - other.v) < 4) {
        other.told = true;
        this.on.event?.({ snd: 'pass' });
      }
      for (const o of other.cars) {
        o.visible = on && other.s + o.at < line.len;
        if (o.visible) this.put(o, other.s + o.at, 4.5, true);
      }
    }
    if (this.block) this.block.update();
  }

  draw(dt) {
    const { g, U, r, post, cam } = this;
    r.info.reset();
    U.uTime.value = this.time % 3600;
    this.place(dt);
    this.camera(dt);
    U.uEye.value.copy(cam.position);
    this.way.night = Boolean(this.t.night);
    this.way.update(cam.position, g.s, this.time, g);
    for (const q of this.way.signals) {
      if (Math.abs(q.s - g.s) > 2200) continue;
      const c = lamp(g, q.s);
      const p = q.at(c);
      q.m.position.set(p.x, p.y, p.z);
      q.m.material = this.way.lens[c];
      // נורה רחוקה עדיין נראית
      const D = Math.hypot(p.x - cam.position.x, p.z - cam.position.z);
      if (D < 1100 && q.s > g.s - 5 && (this.m.fog || this.t.night)) {
        const r = 0.35 + D * 0.0045;
        this.puffs.add({ x: p.x, y: p.y, z: p.z, r, grow: 0, life: Math.max(dt, 0.016) * 1.9, age: 0, rise: 0, glow: true, c: { red: [2.6, 0.12, 0.06], yellow: [2.4, 1.0, 0.06], green: [0.1, 2, 0.7] }[c], a: 1 });
      }
      q.m.scale.setScalar(Math.max(1, Math.hypot(p.x - cam.position.x, p.z - cam.position.z) / 260));
    }
    // בתוך מנהרה: בלי שמש, והעין מתרגלת לחושך
    const inside = g.line.inTunnel(g.s - 6);
    this.dim.value += ((inside ? 0.10 : 1) - this.dim.value) * (dt ? 1 - Math.exp(-dt * 5) : 1);
    this.eye += ((inside && g.line.inTunnel(this.camS ?? g.s) ? 1 : 0) - this.eye) * (dt ? 1 - Math.exp(-dt * 1.6) : 1);
    if (this.lamp) {
      const a = g.line.at(g.s + 1, 0, 2.2);
      const b = g.line.at(g.s + 90, 0, 0.4);
      this.lamp.position.set(a.x, a.y, a.z);
      this.lamp.target.position.set(b.x, b.y, b.z);
      this.lamp.intensity = this.t.night ? 300 : inside ? 420 : 0;
    }
    if (this.cab) {
      const t = task(g);
      const st = g.tasks.slice(g.n).find((q) => q.k === 'stop');
      this.cab.update(g, { limit: g.line.limit(front(g)), advise: advise(g), next: st?.st.name || { couple: 'קרונות', back: 'דגל' }[t?.k], left: st || t ? Math.abs((st || t).s - (!st && t.k === 'back' ? g.s : front(g))) : null });
    }
    this.life(dt);
    this.smoke(dt);
    this.shadows();
    r.setClearColor(0x000000, 0);
    r.autoClear = true;
    r.setRenderTarget(post.main);
    r.render(this.scene, cam);
    const u = post.u;
    const s = this.gloom;
    u.uCloud.value.set(lerp(1300, 700, s), lerp(2500, 2300, s), lerp(this.m.fog ? 0.7 : 0.44, 0.86, s), this.time % 7281);
    u.uGloom.value = s;
    const wet = (this.m.rain || 0) * (1 - this.eye);
    u.uRain.value = wet;
    u.uDry.value = this.cab?.root.visible ? INSIDE : 0;
    if (wet > 0.01) {
      const h = g.line.at(g.s).h;
      const v = V(-Math.sin(h) * g.v * 0.8, -9, Math.cos(h) * g.v * 0.8);
      const l = v.length();
      v.divideScalar(l).applyQuaternion(cam.quaternion.clone().invert());
      u.uRainDir.value.set(v.x, v.y, v.z, l);
      u.uRainAt.value = (u.uRainAt.value - l * dt) % 9973;
    }
    const sp = V().copy(U.uSunDir.value).multiplyScalar(1000).add(cam.position).project(cam);
    u.uSunScr.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5, sp.z < 1 && Math.abs(sp.x) < 1.2 && Math.abs(sp.y) < 1.2 && !this.t.night && !inside ? 0.32 * (1 - s) * (1 - (this.m.fog || 0)) : 0);
    this.puffs.update(dt, { x: 0, y: 0, z: 0 }, cam.position);
    post.render(cam, cam.position, dt, { pbr: true, blur: 0, atm: true, clouds: true, exp: this.t.exp * (this.t.night ? 3.3 : 1) * (1 - 0.3 * s) * (1 + this.eye * (this.t.night ? 0.2 : 1.2)), cut: this.t.night ? 0.35 : 2.6 }, this.fx);
    this.on.hud?.(this);
  }

  smoke(dt) {
    const { g } = this;
    const { kind } = g.T;
    if (!dt || kind === 'electric' || g.line.inTunnel(g.s)) return;
    this.puffT = (this.puffT || 0) - dt;
    if (this.puffT > 0) return;
    const [loco] = this.cars;
    const at = (x, y, z) => V(x, y, z).applyMatrix4(loco.matrixWorld);
    const dir = V(0, 0, -g.v).applyQuaternion(loco.quaternion);
    loco.updateMatrixWorld();
    const R = () => Math.random() - 0.5;
    if (kind === 'steam') {
      this.puffT = Math.abs(g.v) > 1 ? clamp(1.3 / Math.abs(g.v), 0.07, 0.3) : 0.3;
      const p = at(0, 4.35, -7.15);
      const w = 0.25 + g.pull;
      const c = lerp(0.95, 0.42, clamp(g.fire * g.pull, 0, 1));
      this.puffs.add({ x: p.x, y: p.y, z: p.z, vx: dir.x * 0.75 + R() * 0.8, vy: 4 + 5 * w, vz: dir.z * 0.75 + R() * 0.8, r: 0.35, grow: 1.7 + w, life: 3.2, drag: 1.1, rise: 1.3, c: [c, c, c * 1.02], a: 0.35 + 0.35 * Math.min(1, w) });
      // קיטור מהצילינדרים כשיוצאים לדרך
      if (Math.abs(g.v) < 4 && g.pull > 0.1) for (const s of [-1, 1]) {
        const q = at(s * 1.3, 0.7, -7.6);
        const o = V(s * 3.5, 0.3, -1).applyQuaternion(loco.quaternion);
        this.puffs.add({ x: q.x, y: q.y, z: q.z, vx: o.x + R(), vy: 0.4, vz: o.z + R(), r: 0.2, grow: 1.5, life: 1.5, drag: 1.6, rise: 0.5, c: [0.95, 0.96, 0.98], a: 0.34 });
      }
      if (g.horn > 0) {
        const q = at(0.25, 4, -2.5);
        this.puffs.add({ x: q.x, y: q.y, z: q.z, vx: dir.x * 0.8 + R(), vy: 6, vz: dir.z * 0.8 + R(), r: 0.12, grow: 1.4, life: 1, drag: 1.6, rise: 0.5, c: [1, 1, 1], a: 0.6 });
      }
    } else {
      this.puffT = 0.16;
      if (g.pull < 0.12) return;
      const p = at(0, 4.3, -2.2);
      this.puffs.add({ x: p.x, y: p.y, z: p.z, vx: dir.x * 0.8 + R(), vy: 3, vz: dir.z * 0.8 + R(), r: 0.3, grow: 1.3, life: 1.5, drag: 1, rise: 1, c: [0.16, 0.16, 0.17], a: 0.10 + 0.20 * g.pull });
    }
  }

  camera(dt) {
    const { cam, look, g } = this;
    const { line } = g;
    const tall = cam.aspect < 1;
    look.t += dt;
    if (!look.hold && look.t > 3) {
      const k = Math.exp(-dt * 1.6);
      look.x *= k;
      look.y *= k;
    }
    let { view } = this;
    const dark = line.inTunnel(g.s - 10) || line.inTunnel(g.s + 4);
    // מבחוץ אי אפשר לראות רכבת בתוך הר: עוברים לחזית
    if (dark && view !== 'cab') view = 'nose';
    if (view !== this.was) {
      this.was = view;
      this.camPos = null;
      this.post.fresh = true;
    }
    const steam = this.cars[0].kind === 'steam';
    const back = g.dir < 0 && !steam;
    const inCab = view === 'cab' && !steam;
    if (this.cab) this.cab.root.visible = inCab;
    this.cars[0].children[0].visible = !(inCab || (view === 'nose' && !steam));
    let fov = tall ? 74 : 58;
    cam.up.set(0, 1, 0);
    if (view === 'cab' || view === 'nose') {
      const s = back ? g.s - LENGTH[this.cars[0].kind] : g.s;
      const f = back ? -1 : 1;
      const p = line.at(s);
      const q = line.at(s - 9 * f);
      const h = Math.atan2(p.x - q.x, -(p.z - q.z));
      const pitch = Math.atan2(p.y - q.y, 9);
      const n = Math.min(1, Math.abs(g.v) / 30);
      const w = n * (Math.sin(this.time * 9.3) * 0.0011 + Math.sin(this.time * 13.7) * 0.0008);
      const base = new THREE.Euler(pitch + w - g.accel * 0.008, -h, w * 0.8, 'YXZ');
      const o = V(p.x, p.y + w * 3, p.z);
      if (this.cab) {
        this.cab.root.position.copy(o);
        this.cab.root.rotation.copy(base);
      }
      const eye = view === 'nose' ? V(0, 3.1, steam ? -0.3 : -0.4) : steam ? V(-1.86, 3.35, 7.05) : V(tall ? -0.3 : EYE[0], EYE[1], EYE[2] + (tall ? 0.15 : 0));
      cam.position.copy(eye.applyEuler(base).add(o));
      cam.quaternion.setFromEuler(base).multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(clamp((view === 'nose' ? -0.02 : tall ? -0.13 : -0.085) + look.y, -1.1, 0.8), (steam ? -0.12 : 0) + look.x, 0, 'YXZ')));
      this.camS = s;
      fov = tall ? 78 : 62;
    } else if (view === 'trackside') {
      // מצלמה שעומדת בשדה, והרכבת עוברת לידה
      const mid = g.s - Math.min(60, g.len / 2);
      if (!this.post1 || this.post1.s < mid - 140 || this.post1.s > mid + 420) {
        let s = clamp(mid + 170, 60, line.len - 60);
        while ((line.inTunnel(s) || line.onBridge(s) || line.stations.some((q) => Math.abs(q.s - s) < 120)) && s < line.len - 60) s += 30;
        const d = -(10 + 8 * ((s * 0.37) % 1));
        const p = line.at(s, d);
        this.post1 = { s, p: V(p.x, line.land(s, d) + 2.1, p.z) };
        this.post.fresh = true;
      }
      const a = line.at(g.s - 12, 0, 2.4);
      cam.position.copy(this.post1.p);
      cam.lookAt(a.x, a.y, a.z);
      cam.rotateOnWorldAxis(V(0, 1, 0), look.x);
      const D = Math.hypot(a.x - cam.position.x, a.z - cam.position.z);
      fov = clamp(1500 / Math.max(24, D), 14, tall ? 80 : 62);
      this.camS = this.post1.s;
    } else {
      const top = view === 'top';
      const side = view === 'side';
      const at = g.s - (side ? 13 : top ? 25 : 7);
      const p = line.at(at, 0, side ? 2.2 : 3);
      const h = p.h + (side ? -1.15 : 0) + look.x + (back && !side ? 0 : 0);
      const el = clamp((top ? 1.2 : side ? (line.stations.some((q) => Math.abs(q.s - g.s) < 150) ? 0.3 : 0.05) : 0.21) + look.y, 0.02, 1.5);
      const R = (top ? 85 : side ? 25 : 46) * this.zoom * (tall ? 1.35 : 1);
      const want = V(p.x - Math.sin(h - (side ? 0 : 0.2)) * Math.cos(el) * R, p.y + Math.sin(el) * R, p.z + Math.cos(h - (side ? 0 : 0.2)) * Math.cos(el) * R);
      // לא מתחת לקרקע
      const l = line.at(at);
      const dx = want.x - l.x;
      const dz = want.z - l.z;
      const ds = dx * Math.sin(l.h) - dz * Math.cos(l.h);
      const dd = dx * Math.cos(l.h) + dz * Math.sin(l.h);
      want.y = Math.max(want.y, line.land(clamp(at + ds, 0, line.len), dd) + 1.4);
      this.camS = at + ds;
      const rel = want.sub(V(p.x, p.y, p.z));
      if (!this.camPos) this.camPos = rel.clone();
      this.camPos.lerp(rel, 1 - Math.exp(-dt * (look.hold ? 14 : 4)));
      cam.position.set(p.x, p.y, p.z).add(this.camPos);
      if (top) cam.up.set(Math.sin(p.h), 0, -Math.cos(p.h));
      cam.lookAt(p.x, p.y + (side ? 0.6 : 0.4), p.z);
      fov = tall ? 62 : 50;
    }
    if (Math.abs(cam.fov - fov) > 0.05) {
      cam.fov = fov;
      cam.updateProjectionMatrix();
    }
    cam.updateMatrixWorld();
  }

  shadows() {
    const sd = this.U.uSunDir.value;
    if (!this.tier.shadow) {
      this.sun.position.copy(sd);
      return;
    }
    const { g, view } = this;
    const full = this.tier.id === 'full';
    const half = (full ? 95 : 52) * (view === 'top' ? 1.25 : 1);
    const p = g.line.at(g.s + { cab: g.dir * half * 0.7, chase: half * 0.35, trackside: 0 }[view] || g.s);
    const at = V(p.x, p.y, p.z);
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
    this.way?.dispose();
    this.folk?.dispose();
    this.cab?.dispose();
    for (const x of [...Object.values(this.geos || {}), this.drv, this.rodG, this.treeG, this.mat, this.mat2]) x?.dispose();
    this.post?.dispose();
    this.sky?.dispose();
    this.maps?.forEach((t) => {
      t.dispose();
    });
    this.r.dispose();
    this.r.forceContextLoss?.();
  }
}
