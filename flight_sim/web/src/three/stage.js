// הבמה: טוען את הארץ, מחזיק את הסצנות (עולם, מטוס, תא טייס), המצלמות ולולאת הציור
import * as THREE from 'three';
import { advance, angles, newState, startSpin } from '../lib/flight.js';
import { runwayName } from '../lib/airport.js';
import { FULL, canLandFromHere, finalSpot, helpLanding, leftLanding, lineUp, newLanding, pickRunway, stepLanding } from '../lib/landing.js';
import { clamp, lerp, smooth, toXZ } from '../lib/geo.js';
import { AIRPORTS, CITIES, STARTS } from '../lib/places.js';
import { MARKS } from '../lib/landmarks.js';
import { planeById } from '../lib/planes.js';
import { TIERS, allGood, makeWatch, mark, pixelRatio } from '../lib/quality.js';
import { Terrain, decode } from '../lib/terrain.js';
import { Country } from '../lib/city.js';
import { Sky, TIMES, sunColor } from './sky.js';
import { Post } from './post.js';
import { World } from './world.js';
import { buildPlane, parkedPlane } from './plane.js';
import { GroundShadow } from './shadow.js';
import { buildCockpit } from './cockpit.js';
import { Fx } from './fx.js';
import { Action } from './action.js';
import { deckGround, deckHit } from '../lib/deck.js';
import { missionById, pip, skipMission, startMission, stepMission } from '../lib/missions.js';
import { layers, leafTexture, gunzip, noise3D, noiseTexture, waveTexture } from './textures.js';

export const WEATHER = [
  { id: 'clear', name: 'בהיר', cover: 0.27, base: 1500, top: 2500 },
  { id: 'fair', name: 'מעונן חלקית', cover: 0.45, base: 1150, top: 2600 },
  { id: 'heavy', name: 'מעונן', cover: 0.66, base: 900, top: 2700 },
];
export const EFFECTS = [
  { id: 'geo', name: 'גאומטריה פרוצדורלית', note: 'מגדלים, רחובות וקו החוף' },
  { id: 'pbr', name: 'טקסטורות מבוססות פיזיקה', note: 'חלונות זכוכית, חול ושריטות על המטוס' },
  { id: 'atm', name: 'פיזור אור באטמוספירה', note: 'שמיים אמיתיים, והעיר נעלמת באופק' },
  { id: 'sea', name: 'סימולציית מים', note: 'גלים והשתקפויות בזמן אמת' },
  { id: 'clouds', name: 'עננים נפחיים', note: 'אפשר לטוס בתוכם' },
  { id: 'motion', name: 'טשטוש תנועה ושדה ראייה', note: 'תחושת מהירות' },
];
export const VIEWS = ['out', 'in', 'side'];

const BASE = import.meta.env.BASE_URL || './';
let cached = null;
/** פני השטח נטענים פעם אחת; הכתמים המפורטים מתווספים כשמגיעים */
async function loadLand(onStep) {
  if (!cached) {
    cached = (async () => {
      const meta = await (await fetch(`${BASE}world/world.json`)).json();
      const one = async (m) => decode(await gunzip(`${BASE}world/${m.id}.bin`), m);
      const [base, ...patches] = await Promise.all([meta.base, ...meta.patches].map(one));
      return new Country(new Terrain(base, patches));
    })();
    cached.catch(() => {
      cached = null;
    });
  }
  onStep('land');
  return cached;
}

/** יעד באירופה: נטען פעם אחת, ורק כשטסים אליו */
async function loadRegion(country, id) {
  const T = country.t;
  if (T.regions?.has(id)) return;
  const meta = await (await fetch(`${BASE}world/regions.json`)).json();
  const list = await Promise.all(meta[id].map(async (m) => decode(await gunzip(`${BASE}world/${m.id}.bin`), m)));
  if (!T.regions?.has(id)) T.addRegion(list, id);
}

const V = () => new THREE.Vector3();

export class Stage {
  constructor(canvas, { tier, mission, onStep, onHud, onEnd, onLost, onJump, onDone, onSay, onSound, onLand }) {
    this.canvas = canvas;
    this.tier = { ...TIERS[tier] };
    this.on = { step: onStep, hud: onHud, end: onEnd, lost: onLost, jump: onJump, done: onDone, say: onSay, sound: onSound, land: onLand };
    this.def = missionById(mission);
    this.land = null; // נחיתה עם עזרה: lib/landing.js
    this.fxOn = Object.fromEntries(EFFECTS.map((e) => [e.id, true]));
    this.ctl = { pitch: 0, roll: 0, yaw: 0, throttle: 0.62, ab: false, brake: false, gear: false, assist: true, solid: true };
    this.input = { pitch: 0, roll: 0, yaw: 0 };
    this.autoGear = true;
    this.view = 'out';
    this.look = { x: 0, y: 0, t: 0 };
    this.labels = [];
    this.scale = 1;
    this.time = 0;
    this.running = false;
    const r = new THREE.WebGLRenderer({ canvas, antialias: this.tier.id !== 'low', powerPreference: 'high-performance', alpha: false });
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
    const step = async (s) => {
      this.on.step?.(s);
      await mark(s);
      await new Promise((ok) => {
        setTimeout(ok, 20);
      });
    };
    await step('land');
    this.country = await loadLand(() => {});
    if (this.def?.dest) await loadRegion(this.country, AIRPORTS.find((a) => a.id === this.def.dest).region);
    if (this.dead) return;
    await step('sky');
    const n3 = await noise3D(`${BASE}world/noise.bin`);
    if (this.dead) return;
    const a = Math.min(this.tier.aniso, this.r.capabilities.getMaxAnisotropy());
    const v = (x) => ({ value: x });
    this.sky = new Sky(this.r);
    this.post = new Post(this.r, this.tier, this.sky, n3);
    this.n3 = n3;
    // חומרים מצולמים וחזיתות. בטלפון מפת העומק קטנה יותר
    const big = this.tier.id === 'low' ? 512 : 1024;
    const fa = this.tier.id === 'full' ? a : Math.min(a, 2);
    const [det, facC, facH, leaf] = await Promise.all([
      layers(`${BASE}mat/det.webp`, 4, 12, this.tier.id === 'low' ? 256 : 512, fa),
      layers(`${BASE}mat/fac_c.webp`, 3, 9, big, fa),
      layers(`${BASE}mat/fac_h.webp`, 3, 9, this.tier.id === 'full' ? 1024 : 512, fa),
      leafTexture(`${BASE}mat/leaf.webp`, a),
    ]);
    this.maps = [det, facC, facH, leaf];
    if (this.dead) {
      this.maps.forEach((t) => {
        t.dispose();
      });
      return;
    }
    const small = this.tier.id === 'low' ? 256 : 512;
    this.refl = this.tier.refl ? new THREE.WebGLRenderTarget(this.tier.refl, this.tier.refl, { type: THREE.HalfFloatType }) : null;
    this.U = {
      uDet: v(det), uFacC: v(facC), uFacH: v(facH), uNoise: v(noiseTexture(512, a)), uWave: v(waveTexture(small, a)), uSky: v(this.sky.rt.texture), uRefl: v(this.refl?.texture ?? null), uReflM: v(new THREE.Matrix4()), uReflOn: v(0), uTime: v(0),
      uPbr: v(1), uGeo: v(1), uSea: v(1), uNight: v(0), uWet: v(0), uAmbient: v(0.3), uSunDir: v(V()), uSunRgb: v(V()), uEye: v(V()), uFrame: v(new THREE.Vector4(1, 0, 0, 0)), uScreen: v(new THREE.Vector2(1, 1)),
    };
    this.post.u.uDepth.value = this.post.main.depthTexture;
    this.scene = new THREE.Scene();
    let park = null;
    this.world = new World(this.country, this.tier, this.U, { anisotropy: a, maps: { leaf } });
    this.world.parkedPlane = () => {
      park ||= parkedPlane(this.U);
      return park;
    };
    this.scene.add(this.world.root);
    this.sun = new THREE.DirectionalLight(0xffffff, 1);
    this.scene.add(this.sun, this.sun.target);
    if (this.tier.shadow) {
      this.sun.castShadow = true;
      this.sun.shadow.mapSize.set(this.tier.shadow, this.tier.shadow);
      this.sun.shadow.bias = -0.0006;
      this.sun.shadow.normalBias = 1.1;
      this.sun.shadow.radius = 1.6;
    }
    // המטוס בסצנה משלו, כדי שיהיה לו צל עצמי חד
    this.pScene = new THREE.Scene();
    this.pSun = new THREE.DirectionalLight(0xffffff, 1);
    this.pScene.add(this.pSun, this.pSun.target);
    if (this.tier.shadow) {
      this.pSun.castShadow = true;
      this.pSun.shadow.mapSize.set(this.tier.id === 'full' ? 2048 : 1024, this.tier.id === 'full' ? 2048 : 1024);
      this.pSun.shadow.bias = -0.0008;
      this.pSun.shadow.normalBias = 0.03;
    }
    this.shade = this.tier.shadow ? new GroundShadow() : null;
    if (this.shade) this.pScene.add(this.shade.mesh);
    this.cScene = new THREE.Scene();
    this.cam = new THREE.PerspectiveCamera(60, 1, 2, 120000);
    this.inCam = new THREE.PerspectiveCamera(60, 1, 0.02, 30);
    this.mirror = new THREE.PerspectiveCamera();
    this.fx = new Fx(this.post.u.uDepth, this.U.uScreen, { low: 170, phone: 320, full: 560 }[this.tier.id]);
    this.action = new Action(this);
    this.pins = [];
    this.gloom = 0;
    this.map = {
      places: [...CITIES.filter((c) => c[0]).map(([name, la, lo]) => ({ name, x: toXZ(la, lo)[0], z: toXZ(la, lo)[1] })), ...AIRPORTS.map((p) => ({ name: p.name, air: true, x: toXZ(p.runways[0].lat, p.runways[0].lon)[0], z: toXZ(p.runways[0].lat, p.runways[0].lon)[1] }))],
      x0: this.country.t.base.x0, z0: this.country.t.base.z0, w: (this.country.t.base.nx - 1) * this.country.t.base.step, h: (this.country.t.base.nz - 1) * this.country.t.base.step, img: null,
    };
    const im = new Image();
    im.src = `${BASE}world/map.webp`;
    im.onload = () => {
      this.map.img = im;
    };
    this.spots = [...this.map.places, ...MARKS.filter((m) => !m.region || this.country.t.regions?.has(m.region)).map((m) => ({ name: m.name, mark: true, x: toXZ(m.lat, m.lon)[0], z: toXZ(m.lat, m.lon)[1] }))].map((p) => ({ ...p, y: this.country.t.height(p.x, p.z) + (p.mark ? 150 : 90) }));
    this.resize();
  }

  /** choice: { place, plane, time, weather, ground } */
  async start(choice) {
    const step = async (s) => {
      this.on.step?.(s);
      await mark(s);
      await new Promise((ok) => {
        setTimeout(ok, 20);
      });
    };
    this.running = false;
    this.choice = choice;
    const spec = planeById(choice.plane);
    await step('plane');
    if (this.dead) return;
    if (this.spec !== spec) {
      this.plane && this.pScene.remove(this.plane.root);
      this.plane?.dispose();
      this.spec = spec;
      this.plane = buildPlane(spec, this.U);
      this.pScene.add(this.plane.root);
      this.fx.attach(this.plane);
      this.proxy && this.scene.remove(this.proxy);
      // צל המטוס על הקרקע
      this.proxy = new THREE.Mesh(this.plane.body.geometry, new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }));
      this.proxy.castShadow = true;
      this.scene.add(this.proxy);
      if (this.cockpit) {
        this.cScene.remove(this.cockpit.root);
        this.cockpit.dispose();
        this.cockpit = null;
      }
    }
    this.respawn();
    await step('city');
    await this.fill((left) => this.on.step?.('city', left));
    if (this.dead) return;
    await step('first');
    if (!this.cockpit) this.makeCockpit();
    this.post.fresh = true;
    this.running = true;
    this.frames = 0;
    this.watch = makeWatch({ max: 4 });
    this.last = performance.now();
    if (!window.__MH_MANUAL) this.loop();
  }

  /** בונים את כל מה שקרוב לפני שמתחילים */
  async fill(tell) {
    const dir = V().set(this.s.vx, 0, this.s.vz).normalize();
    if (dir.length() < 0.5) dir.set(0, 0, -1);
    const t0 = performance.now();
    let left = 1;
    while (left > 0 && performance.now() - t0 < 25000 && !this.dead) {
      left = this.world.update(this.s, dir, 0, 60, 0);
      tell?.(left);
      await new Promise((ok) => {
        setTimeout(ok, 0);
      });
    }
    this.filled = { x: this.s.x, z: this.s.z };
  }

  /** מתחילים מחדש. אם התרחקנו – בונים קודם את המקום, מאחורי מסך מעבר */
  async again() {
    const { s } = this;
    this.respawn();
    if (Math.hypot(this.s.x - s.x, this.s.z - s.z) < 6000) return;
    await this.cross({ text: 'חוזרים להתחלה', sub: '' });
  }

  /** מעבר בזמן: "כעבור שעתיים". המסך מחשיך, המטוס עובר ליעד, והעולם נבנה סביבו */
  async cross(j) {
    this.running = false;
    this.jumping = true;
    cancelAnimationFrame(this.raf);
    this.on.jump?.(j);
    await new Promise((ok) => {
      setTimeout(ok, 450);
    });
    if (this.dead) return;
    if (j.ground) {
      this.s = newState(this.spec, j);
      Object.assign(this.ctl, { throttle: 0, gear: true, ab: false, brake: false, pitch: 0, roll: 0 });
      this.autoGear = true;
      this.camPos = null;
      this.low = null;
      this.fx.reset();
    } else if (j.land) {
      this.s = newState(this.spec, { x: j.x, y: j.y, z: j.z, hdg: j.hdg });
      const h = (j.hdg * Math.PI) / 180;
      Object.assign(this.s, { vx: Math.sin(h) * j.v, vz: -Math.cos(h) * j.v, vy: -j.v * 0.05, speed: j.v, throttle: j.thr, gear: 1 });
      Object.assign(this.ctl, { throttle: j.thr, gear: true, ab: false, brake: false, pitch: 0, roll: 0 });
      this.autoGear = false; // בנחיתה הגלגלים כבר בחוץ
      this.camPos = null;
      this.gloom = 0;
      this.setSky(j.time, j.weather);
      this.fx.reset();
    }
    await this.fill();
    if (this.dead) return;
    this.post.fresh = true;
    this.jumping = false;
    this.on.jump?.(null);
    this.running = true;
    this.last = performance.now();
    if (!window.__MH_MANUAL) this.loop();
  }

  /** גלגול שלם, לכיוון שאליו מטים את המקל. מחזיר סיבה אם אי אפשר */
  spin() {
    const { s } = this;
    if (this.spec.heli || this.jumping || this.ended || this.m?.hold) return 'ground';
    if (this.land?.auto) return 'landing';
    const b = angles(s.q).bank;
    const way = this.input.roll || (Math.abs(b) > 0.25 ? b : 1);
    return startSpin(s, way);
  }

  /** אפשר לבקש נחיתה: בטיסה חופשית תמיד, ובטיסה לאירופה כשמתקרבים ליעד */
  get canLand() {
    if (this.spec.heli) return false; // מסוק נוחת בכל מקום, עם הידית
    return !this.m || (this.m.phase === 'approach' && !this.m.jump);
  }

  /** הכפתור "נחיתה": הטייס האוטומטי נוחת במסלול הקרוב. על הקרקע אחרי עצירה – חזרה לתחילת המסלול */
  goLand() {
    const { s, m } = this;
    if (this.jumping || this.ended || !this.canLand) return null;
    const T = this.country.t;
    if (s.onGround) {
      if (m || s.speed > 3) return null;
      this.land = null;
      const j = lineUp(T.air, s);
      if (j.far < 150) return 'ready';
      this.cross({ ...j, text: 'חוזרים לתחילת המסלול', sub: '' });
      return null;
    }
    if (this.land?.auto) {
      this.noLand();
      return 'off';
    }
    const keep = this.land && canLandFromHere(this.land.r, s) ? this.land.r : null;
    const r = m ? m.dest : keep || pickRunway(T.air, s, (x, z) => T.height(x, z));
    s.spin = null;
    this.land = newLanding(r);
    if (canLandFromHere(r, s)) {
      this.ctl.gear = true;
      this.autoGear = false;
      return 'auto';
    }
    this.cross({ ...finalSpot(r, this.spec), land: true, time: this.t.id, weather: this.w.id, text: `נוחתים ב${r.air.name}`, sub: `מסלול ${runwayName(r.hdg)}` });
    return 'auto';
  }

  skip() {
    if (!this.m || this.jumping || this.ended) return;
    const { x, z } = this.s;
    skipMission(this.m, this.s);
    this.leap();
    if (Math.hypot(this.s.x - x, this.s.z - z) > 30) this.camPos = null;
  }

  makeCockpit() {
    this.cockpit = buildCockpit(this.spec, this.map, this.sky.env.texture);
    this.cScene.add(this.cockpit.root);
    this.lightCockpit();
  }

  respawn() {
    const c = this.choice;
    const p = STARTS.find((q) => q.id === c.place) || STARTS[0];
    const T = this.country.t;
    const d = this.def;
    this.land = null;
    this.m = d ? startMission(d, { plane: this.spec, air: T.air, ground: (x, z) => T.height(x, z), shore: (x, z) => T.shore(x, z) }) : null;
    this.setSky(d ? d.time : c.time, d ? d.weather : c.weather);
    let low = c.ground;
    if (this.m) {
      low = Boolean(this.m.spawn.ground);
      this.s = newState(this.spec, this.m.spawn);
      this.ctl.throttle = low && !this.spec.heli ? 0 : this.s.throttle;
    } else if (c.ground) {
      const id = this.spec.short ? p.port : p.portBig;
      const r = T.air.find((q) => q.air.id === id);
      const k = r.len / 2 - 60;
      this.s = newState(this.spec, { x: r.x - r.dx * k, y: r.y + 0.3, z: r.z - r.dz * k, hdg: r.hdg, ground: true });
      this.ctl.throttle = this.spec.heli ? 0.5 : 0;
    } else {
      const [x, z] = toXZ(p.lat, p.lon);
      this.s = newState(this.spec, { x, y: p.alt, z, hdg: p.hdg });
      this.ctl.throttle = this.s.throttle;
    }
    this.ctl.gear = low || Boolean(this.spec.fixed);
    this.autoGear = true;
    this.ctl.ab = false;
    this.ctl.brake = false;
    this.ctl.low = Boolean(this.m?.low);
    this.ended = false;
    this.camPos = null;
    this.low = null;
    this.look = { x: 0, y: 0, t: 0 };
    this.fov = null;
    this.fx.reset();
    this.gloom = 0;
    this.action.begin(this.m);
    if (this.post) this.post.fresh = true;
  }

  setSky(time, weather) {
    const t = TIMES.find((q) => q.id === time) || TIMES[1];
    const w = WEATHER.find((q) => q.id === weather) || WEATHER[1];
    this.t = t;
    this.w = w;
    const env = this.sky.set(t, this.s?.y ?? 400);
    this.scene.environment = env;
    this.pScene.environment = env;
    const e = t.night ? 1.4 : 1;
    this.scene.environmentIntensity = 0.95 * e;
    this.pScene.environmentIntensity = 1.05 * e;
    this.post.u.uCloud.value.set(w.base, w.top, w.cover, 0);
    this.post.u.uTint.value.set(...(t.tint || [1, 1, 1]));
    this.post.u.uShade.value = t.night ? 0.25 : 0.55;
    this.U.uSunDir.value.copy(this.sky.u.uSun.value);
    this.light(this.s?.y ?? 400);
    if (this.cockpit) {
      this.cockpit.root.traverse((o) => {
        if (o.material?.envMap) o.material.envMap = env;
      });
      this.lightCockpit();
    }
  }

  light(alt) {
    const c = sunColor(this.t, alt);
    const k = (this.t.night ? 0.16 : 5.4) * (1 - 0.86 * (this.gloom || 0));
    this.sun.color.setRGB(c[0], c[1], c[2]);
    this.sun.intensity = k;
    this.pSun.color.copy(this.sun.color);
    this.pSun.intensity = k;
    this.U.uSunRgb.value.set(c[0], c[1], c[2]).multiplyScalar(k / 3.14);
    this.U.uAmbient.value = this.t.night ? 0.012 : (0.16 + 0.22 * clamp(this.sky.u.uSun.value.y * 2, 0, 1)) * (1 - 0.4 * (this.gloom || 0));
    const e = (this.t.night ? 1.4 : 1) * (1 - 0.55 * (this.gloom || 0));
    this.scene.environmentIntensity = 0.95 * e;
    this.pScene.environmentIntensity = 1.05 * e;
    this.U.uNight.value = this.t.night ? 1 : this.t.id === 'sunset' ? 0.32 : 0;
    this.post.u.uSunCol.value.set(c[0], c[1], c[2]).multiplyScalar(this.t.night ? 0.035 : 1.25);
  }

  lightCockpit() {
    const c = this.cockpit;
    c.sun.color.copy(this.sun.color);
    c.sun.intensity = this.sun.intensity * 0.8;
    c.hemi.intensity = this.t.night ? 0.03 : 0.75;
    c.hemi.color.setRGB(0.65, 0.78, 1);
    this.cScene.environment = this.sky.env.texture;
    this.cScene.environmentIntensity = 0.55;
  }

  setEffects(f) {
    this.fxOn = { ...f };
    this.U.uPbr.value = f.pbr ? 1 : 0;
    this.U.uGeo.value = f.geo ? 1 : 0;
    this.U.uSea.value = f.sea ? 1 : 0;
    if (this.world) this.world.geoOn = f.geo;
    if (this.post) this.post.fresh = true;
  }

  setView(v) {
    this.view = v;
    this.camPos = null;
    this.look = { x: 0, y: 0, t: 0 };
    if (this.post) this.post.fresh = true;
  }

  resize() {
    const w = this.canvas.clientWidth || innerWidth;
    const h = this.canvas.clientHeight || innerHeight;
    const pr = pixelRatio(this.tier, w, h, window.devicePixelRatio, this.scale);
    this.r.setPixelRatio(pr);
    this.r.setSize(w, h, false);
    const d = this.r.getDrawingBufferSize(new THREE.Vector2());
    this.post?.size(d.x, d.y);
    this.U?.uScreen.value.copy(d);
    if (this.post) this.post.u.uDepth.value = this.post.main.depthTexture;
    this.wh = [w, h];
    if (this.cam) {
      this.cam.aspect = w / h;
      this.inCam.aspect = w / h;
    }
  }

  /** צפיפות הענן במקום מסוים – כדי שהמטוס ייעלם בערפל כשהוא בתוך ענן */
  cloudAt(x, y, z) {
    const c = this.post.u.uCloud.value;
    const h = (y - c.x) / (c.y - c.x);
    if (h <= 0 || h >= 1 || !this.fxOn.clouds) return 0;
    const d = this.n3.image.data;
    const s = (a, b, e, ch) => {
      const i = (q) => ((Math.floor(q * 64) % 64) + 64) % 64;
      return d[(i(e) * 4096 + i(b) * 64 + i(a)) * 2 + ch] / 255;
    };
    const wx = x + c.w * 9;
    const wz = z + c.w * 4;
    const w = (ch) => (s(wx / 2048 + 0.37, y / 1300 + 0.37, wz / 2048 + 0.37, ch) - 0.5) * 1100 * smooth(0, 0.35, h);
    const cx = wx + w(0);
    const cz = wz + w(1);
    const cc = s((cx * 3) / 65536, (cz * 3) / 65536, 0.31, 0) * 0.62 + s((cz * 8) / 65536, (cx * 8) / 65536, 0.77, 0) * 0.38;
    const cov = smooth(1 - c.z, 1.2 - c.z, cc) * (1 - 0.28 * h);
    const prof = smooth(0, 0.1, h) * (1 - smooth(0.22 + 0.55 * cov, 0.45 + 0.55 * cov, h));
    return clamp((cov * prof - (1 - s(wx / 4096, y / 1900, wz / 4096, 0)) * 0.72) * 2.6, 0, 1);
  }

  loop = () => {
    if (!this.running || this.dead) return;
    this.raf = requestAnimationFrame(this.loop);
    const now = performance.now();
    const dt = Math.min(0.1, (now - this.last) / 1000);
    this.last = now;
    if (this.paused) return;
    this.frame(dt);
    if (this.frames === 60) allGood();
    const k = this.frames > 90 && this.watch.add(dt);
    if (k) {
      this.scale = k;
      this.world.lod = this.tier.city * (k < 0.75 ? 0.75 : 1);
      this.resize();
    }
  };

  /** הקרקע כאן, או הסיפון של נושאת המסוקים */
  groundAt(x, z) {
    return deckGround(this.m?.deck, x, z) || this.world.ground(x, z);
  }

  frame(dt, draw = true) {
    if (this.jumping) return;
    this.frames += 1;
    this.time += dt;
    const { s, ctl } = this;
    // החלקת הקלט
    const k = 1 - Math.exp(-dt * (this.spec.nmax > 5 ? 11 : 7));
    ctl.pitch += (this.input.pitch - ctl.pitch) * k;
    ctl.roll += (this.input.roll - ctl.roll) * k;
    ctl.yaw += (this.input.yaw - ctl.yaw) * k;
    const { m } = this;
    if (this.autoGear && !this.spec.fixed) {
      if (ctl.gear && !s.onGround && s.agl > 45 && s.vs > 0) ctl.gear = false;
      if (!ctl.gear && s.agl < 160 && s.speed < this.spec.vRot * 1.45 && s.vs < 0) ctl.gear = true;
      if (this.spec.sea && ctl.gear && !s.onGround && this.world.ground(s.x, s.z).water) ctl.gear = false; // על המים מחליקים בלי גלגלים
    }
    if (this.spec.heli) {
      if (ctl.brake && this.input.pitch > 0.3) ctl.brake = false; // מקל קדימה משחרר את הריחוף
    } else if (!m?.hold && !m?.low) {
      const low = s.agl < 150 && !m?.arena ? this.world.ground(s.x, s.z) : null;
      helpLanding(this.country.t.air, s, ctl, this.autoGear, Boolean(low && !low.water && (low.flat || low.runway)));
      if (this.land) this.landing(ctl);
    }
    const pad = this.spec.span * 0.16;
    const was = s.onGround;
    const vs = s.vy;
    if (!m?.hold) advance(s, m?.storm ? this.bumps(ctl, m.storm) : ctl, dt, { ground: (x, z) => this.groundAt(x, z), hit: (x, y, z) => deckHit(m?.deck, x, y, z, pad) || this.world.hit(x, y, z, pad) });
    if (this.spec.heli) {
      if (s.onGround && !was) ctl.brake = false;
    } else if (s.onGround && !was && !s.crashed) {
      this.touchdown(vs);
      // נגענו עם גז נמוך: בלימה לבד. גז משחרר את הבלם
      if (ctl.assist && ctl.throttle < FULL) Object.assign(ctl, { throttle: 0, ab: false, brake: true });
    } else if (s.onGround && ctl.brake && this.held !== ctl.throttle && ctl.throttle > 0.3) ctl.brake = false;
    this.held = ctl.throttle;
    if (m) this.mission(m, dt);
    if (s.crashed && !this.ended) {
      this.ended = true;
      if (s.crashed !== 'water') this.fx.puffs.boom(s, Math.max(1, this.spec.span / 14), true);
      this.on.end?.(s.crashed === 'ground' && s.why && s.vy > -20 ? s.why : s.crashed); // צלילה לקרקע היא לא ניסיון נחיתה
    }
    if (draw) this.draw(dt);
  }

  /** ביטול הנחיתה: חוזרים לטיסה רגילה */
  noLand() {
    const { s, ctl } = this;
    this.land = null;
    this.autoGear = true;
    ctl.brake = false;
    if (s.agl > 45 && !this.spec.fixed) ctl.gear = false;
    if (ctl.throttle < 0.5) ctl.throttle = 0.62;
  }

  /** נחיתה עם עזרה: נגיעה במקל לוקחת את ההגה מהטייס האוטומטי */
  landing(ctl) {
    const L = this.land;
    const { s, input } = this;
    if (L.auto && !s.onGround && Math.abs(input.pitch) + Math.abs(input.roll) > 0.25) {
      L.auto = false;
      ctl.brake = false;
      this.on.land?.('manual');
    }
    if (leftLanding(L, s)) {
      this.noLand();
      return;
    }
    stepLanding(L, s, ctl);
    if (L.phase === 'stop') {
      this.land = null;
      this.autoGear = true;
      ctl.brake = false;
      s.landed = false;
      if (!this.m) this.on.land?.('stop');
    }
  }

  /** טלטלות בסערה: דחיפות קטנות ואקראיות על ההגאים */
  bumps(ctl, storm) {
    const t = this.s.time;
    const n = (a, b) => Math.sin(t * a + b) * 0.5 + Math.sin(t * a * 2.3 + b * 3) * 0.3 + Math.sin(t * a * 4.1 + b * 7) * 0.2;
    const k = this.s.onGround ? 0 : storm * 0.3;
    return { ...ctl, pitch: clamp(ctl.pitch + n(1.7, 1) * k, -1, 1), roll: clamp(ctl.roll + n(1.1, 4) * k * 1.3, -1, 1) };
  }

  /** נגיעה בקרקע: עשן קטן מהצמיגים */
  touchdown(vs) {
    const { s } = this;
    if (s.speed < 20 || this.U.uWet.value > 0.5) return;
    this.on.sound?.('touch', 0);
    const h = angles(s.q).hdg;
    this.plane.contacts.forEach(([x, z]) => {
      if (z < -this.spec.len * 0.1) return;
      for (let i = 0; i < 6; i += 1) this.fx.puffs.add({ x: s.x + Math.cos(h) * x - Math.sin(h) * z, y: s.y - this.spec.gear + 0.3, z: s.z + Math.sin(h) * x + Math.cos(h) * z, vx: s.vx * 0.35 * Math.random(), vy: 1, vz: s.vz * 0.35 * Math.random(), r: 0.5 + Math.random() * 0.4, grow: 2.2 + Math.min(3, -vs), life: 1.3 + Math.random(), c: [0.75, 0.75, 0.76], a: 0.5, rise: 0.8, drag: 2 });
    });
  }

  /** התותח של המסוק מסתובב אל המטרה הנעולה */
  aimGun(m, s) {
    const a = m.arena;
    const t = a?.lock && [...a.units, ...a.bandits].find((u) => u.id === a.lock);
    const h = t ? Math.atan2(t.x - s.x, -(t.z - s.z)) - angles(s.q).hdg : 0;
    s.gunAim = clamp(-Math.atan2(Math.sin(h), Math.cos(h)), -1.4, 1.4);
  }

  /** המשימה ביקשה לעבור ליעד: עוברים מיד, לפני שהיא נבדקת שוב במקום הישן */
  leap() {
    const j = this.m.jump;
    if (!j) return;
    this.m.jump = null;
    this.cross(j);
  }

  mission(m, dt) {
    if (this.ended) return;
    const { s } = this;
    m.act.gun = Boolean(this.gun);
    if (this.spec.heli) this.aimGun(m, s);
    stepMission(m, s, this.ctl, dt);
    this.leap();
    while (m.say.length) this.on.say?.(m.say.shift());
    if (m.fail) {
      if (m.fail === 'shot') s.crashed = 'shot';
      else {
        this.ended = true;
        this.on.end?.(m.fail);
      }
    } else if (m.result) {
      this.ended = true;
      this.on.done?.(m.result);
    }
    // ענני הסערה: העננים הרגילים מתפוגגים, ומעלינו נסגרת תקרה כהה
    const over = m.phase === 'climb' || m.phase === 'storm' ? m.storm : 0;
    const wet = this.w.id === 'heavy' && m.storm > 0.2 ? 1 : 0;
    this.gloom = lerp(this.gloom, Math.max(over, m.storm * 0.75), 1 - Math.exp(-dt * 0.7));
    this.U.uWet.value = wet;
    const g = over > 0 ? this.gloom : 0;
    const { w } = this;
    const c = this.post.u.uCloud.value;
    if (g < 0.3) c.set(w.base, w.top, w.cover * (1 - smooth(0, 0.3, g)), c.w);
    else c.set(3500, 6200, 0.72 * smooth(0.3, 0.75, g), c.w);
  }

  draw(dt) {
    const { s, U, r, post } = this;
    r.info.reset();
    const dir = V().set(s.vx, 0, s.vz);
    if (dir.length() < 1) dir.set(Math.sin(angles(s.q).hdg), 0, -Math.cos(angles(s.q).hdg));
    dir.normalize();
    this.world.update(s, dir, dt, this.tier.id === 'full' ? 7 : 5, this.time);
    const O = this.world.origin;
    U.uTime.value = this.time % 3600;
    post.u.uCloud.value.w = this.time % 7281;
    this.sky.update(s.y);
    if (this.frames % 30 === 1) this.light(s.y);
    const obj = this.plane.root;
    obj.position.set(s.x - O.x, s.y, s.z - O.z);
    obj.quaternion.set(...s.q);
    this.plane.update(s, this.ctl, dt);
    const inside = this.view === 'in';
    const world = this.camera(dt, obj, O);
    const cam = this.cam;
    U.uEye.value.copy(cam.position);
    const agl = Math.max(2, world.y - this.country.t.height(world.x, world.z));
    cam.near = inside ? clamp(agl * 0.25, 1.2, 60) : clamp(this.dist * 0.3, 1.2, 30);
    cam.far = 130000;
    cam.updateProjectionMatrix();
    cam.updateMatrixWorld();
    // אורות וצללים
    const sd = this.sky.u.uSun.value;
    const half = [650, 1000, 1500][agl < 220 ? 0 : agl < 700 ? 1 : 2] * (this.tier.id === 'full' ? 1 : 0.7);
    if (this.tier.shadow) {
      const S = this.sun.shadow.camera;
      const fx = s.x + dir.x * half * 0.62;
      const fz = s.z + dir.z * half * 0.62;
      const q = (half * 2) / this.tier.shadow;
      // הצמדה לרשת כדי שהצללים לא ירצדו
      const right = V().crossVectors(sd, V().set(0, 1, 0)).normalize();
      const up = V().crossVectors(right, sd).normalize();
      const f = V().set(fx - O.x, this.country.t.height(s.x, s.z), fz - O.z);
      const a = f.dot(right);
      const b = f.dot(up);
      f.addScaledVector(right, Math.round(a / q) * q - a).addScaledVector(up, Math.round(b / q) * q - b);
      this.sun.target.position.copy(f);
      this.sun.position.copy(f).addScaledVector(sd, 3000);
      if (S.right !== half) {
        Object.assign(S, { left: -half, right: half, top: half, bottom: -half, near: 200, far: 6500 });
        S.updateProjectionMatrix();
      }
      const L = Math.max(this.spec.span, this.spec.len) * 0.62;
      const P = this.pSun.shadow.camera;
      this.pSun.target.position.copy(obj.position);
      this.pSun.position.copy(obj.position).addScaledVector(sd, L * 3);
      if (P.right !== L) {
        Object.assign(P, { left: -L, right: L, top: L, bottom: -L, near: L, far: L * 5 });
        P.updateProjectionMatrix();
      }
    } else {
      this.sun.position.copy(sd);
      this.pSun.position.copy(sd);
    }
    // בתוך צל של ענן או בתוך הענן האור נחלש
    const fog = this.cloudAt(world.x, world.y, world.z);
    this.fog = lerp(this.fog || 0, fog, 1 - Math.exp(-dt * 5));
    this.pSun.intensity = this.sun.intensity * (1 - 0.75 * this.fog);
    this.proxy.position.copy(obj.position);
    this.proxy.quaternion.copy(obj.quaternion);
    // נמוך: צל חד ממפת הצל של המטוס עצמו. גבוה: הצל הרגיל של העולם
    const crisp = this.shade?.update(this, obj, O, inside) || 0;
    this.proxy.visible = s.agl < 500 && crisp < 0.5;
    r.setClearColor(0x000000, 0);
    r.autoClear = true;
    r.toneMapping = THREE.NoToneMapping;
    this.reflect(world, agl, O);
    r.setRenderTarget(post.main);
    r.render(this.scene, cam);
    if (!inside) {
      r.autoClear = false;
      r.render(this.pScene, cam);
    }
    const kmh = s.speed * 3.6;
    const fast = clamp((kmh - 150) / 850, 0, 1);
    post.u.uNear.value = inside ? 0 : this.dist + Math.max(this.spec.span, this.spec.len) * 0.62;
    post.u.uIn.value = this.fog;
    post.u.uFogCol.value.setFromColor(this.sun.color).multiplyScalar(this.t.night ? 0.01 : 0.42).addScalar(this.t.night ? 0.004 : 0.2);
    post.u.uAmb.value = 1;
    post.u.uSpeed.value = this.fxOn.motion ? fast * 0.8 + s.ab * 0.2 : 0;
    const sp = V().copy(sd).multiplyScalar(1000).add(cam.position).project(cam);
    const see = sp.z < 1 && Math.abs(sp.x) < 1.25 && Math.abs(sp.y) < 1.25 && !this.t.night && this.fxOn.atm ? 0.4 * (1 - this.fog) : 0;
    post.u.uSunScr.value.set(sp.x * 0.5 + 0.5, sp.y * 0.5 + 0.5, see * (inside ? 0.6 : 1));
    const li = V().setFromColor(this.sun.color).multiplyScalar(this.t.night ? 0.03 : 0.75).addScalar(this.t.night ? 0.008 : 0.22);
    this.fx.update(s, obj, world, O, this.time, li, this.t.night);
    this.fx.group.visible = !inside;
    const { m } = this;
    this.action.update(dt, O, world, this.fx.puffs, this.on.sound);
    this.fx.puffs.update(dt, O, world);
    const pu = post.u;
    pu.uGloom.value = this.gloom;
    pu.uFlash.value = this.action.flash;
    // גשם: כיוון הטיפות ביחס למצלמה שטסה
    const wetness = m ? smooth(0.2, 0.9, m.storm) * (world.y < pu.uCloud.value.x + 300 ? 1 : 0.2) : 0;
    pu.uRain.value = wetness;
    if (wetness > 0.01) {
      const v = V().set(-s.vx, -9 - s.vy, -s.vz);
      const l = v.length();
      v.divideScalar(l).applyQuaternion(cam.quaternion.clone().invert());
      pu.uRainDir.value.set(v.x, v.y, v.z, l);
      pu.uRainAt.value = (pu.uRainAt.value - l * dt) % 9973;
    }
    post.render(cam, world, dt, { pbr: this.fxOn.pbr, blur: this.fxOn.motion ? 0.35 + 0.65 * fast : 0, atm: this.fxOn.atm, clouds: this.fxOn.clouds, exp: this.t.exp * (this.t.night ? 2.3 : 1) * (1 - 0.25 * this.gloom), cut: this.t.night ? 0.35 : 2.6 }, this.fx.scene);
    if (inside) this.drawCockpit(s, dt);
    this.project(cam, O, world);
    this.on.hud?.(this);
  }

  /** ההשתקפות של העיר והחוף במים: מציירים את העולם פעם נוספת, הפוך */
  reflect(world, agl, O) {
    const U = this.U;
    const near = this.country.t.shore(world.x, world.z) < 2500 && world.y < 1400 && world.y > 1 && this.refl && this.fxOn.sea && this.fxOn.geo;
    U.uReflOn.value = 0;
    if (!near) return;
    // בטלפון – פעם בשתי תמונות
    if (this.tier.lite && this.frames % 2 && this.hadRefl) {
      U.uReflOn.value = 1;
      return;
    }
    const c = this.cam;
    const m = this.mirror;
    const f = V().set(0, 0, -1).applyQuaternion(c.quaternion);
    const up = V().set(0, 1, 0).applyQuaternion(c.quaternion);
    m.position.set(c.position.x, -c.position.y, c.position.z);
    m.up.set(up.x, -up.y, up.z).negate();
    m.lookAt(m.position.x + f.x, m.position.y - f.y, m.position.z + f.z);
    m.projectionMatrix.copy(c.projectionMatrix);
    m.updateMatrixWorld();
    m.matrixWorldInverse.copy(m.matrixWorld).invert();
    U.uReflM.value.set(0.5, 0, 0, 0.5, 0, 0.5, 0, 0.5, 0, 0, 0.5, 0.5, 0, 0, 0, 1).multiply(m.projectionMatrix).multiply(m.matrixWorldInverse);
    // חותכים את מה שמתחת למים
    const pl = new THREE.Plane(V().set(0, 1, 0), -0.6).applyMatrix4(m.matrixWorldInverse);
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
    const back = this.world.mirrorMode();
    U.uRefl.value = this.U.uNoise.value;
    this.r.setRenderTarget(this.refl);
    this.r.render(this.scene, m);
    U.uRefl.value = this.refl.texture;
    back();
    this.r.shadowMap.autoUpdate = auto;
    U.uReflOn.value = 1;
    this.hadRefl = true;
  }

  camera(dt, obj, O) {
    const { s, cam, spec } = this;
    const fast = clamp((s.speed * 3.6 - 120) / 900, 0, 1);
    // שדה ראייה דינמי: ככל שמהר יותר – רחב יותר
    const tall = cam.aspect < 1;
    const base = (this.view === 'in' ? 58 : 48) + (tall ? 14 : 0);
    const want = base + (this.fxOn.motion ? 24 * fast ** 1.2 + 9 * s.ab : 0);
    this.fov = this.fov === null || this.fov === undefined ? want : lerp(this.fov, want, 1 - Math.exp(-dt * 2.2));
    cam.fov = this.fov;
    const q = obj.quaternion;
    // סיבוב מבט באצבע / בעכבר, וחזרה לבד אחרי שעוזבים
    this.look.t += dt;
    if (!this.look.hold && this.look.t > 1.6) {
      this.look.x *= Math.exp(-dt * 2.4);
      this.look.y *= Math.exp(-dt * 2.4);
    }
    const shake = this.fxOn.motion && !this.ended ? (0.0009 * fast + 0.0016 * s.ab + (s.stall ? 0.004 : 0) + (this.m ? (s.onGround ? 0 : 0.0035 * this.m.storm) + 0.012 * (this.m.arena?.shake || 0) : 0) + (s.onGround ? 0.0012 * Math.min(1, s.speed / 40) : 0)) : 0;
    const sx = shake * Math.sin(this.time * 47) + shake * 0.6 * Math.sin(this.time * 83 + 1);
    const sy = shake * Math.sin(this.time * 53 + 2);
    if (this.view === 'in') {
      this.dist = 0;
      cam.position.copy(V().set(...spec.eye).applyQuaternion(q)).add(obj.position);
      const tilt = new THREE.Quaternion().setFromEuler(new THREE.Euler(clamp(this.look.y, -0.9, 0.7) + sy - (tall ? 0.05 : 0.02), clamp(this.look.x, -2.3, 2.3) + sx, 0, 'YXZ'));
      this.head = tilt;
      cam.quaternion.copy(q).multiply(tilt);
    } else if (this.view === 'side') {
      // מצלמה קולנועית: טסה ליד המטוס
      const a = this.time * 0.11 + this.look.x * 2;
      const d = spec.cam * 1.02 * (tall ? 1.35 : 1);
      const h = angles(s.q).hdg;
      const off = V().set(Math.sin(a - h + 1.4) * d, d * (0.16 + this.look.y * 0.9 + 0.12 * Math.sin(this.time * 0.17)), Math.cos(a - h + 1.4) * d);
      cam.position.copy(obj.position).add(off);
      const gy = this.floor(O) + 2;
      cam.position.y = Math.max(cam.position.y, gy);
      cam.up.set(0, 1, 0);
      cam.lookAt(obj.position);
      this.dist = d;
    } else {
      // במסוק היא גבוהה יותר, כדי שהמטרה שלפניו לא תוסתר
      // מאחור: המצלמה עוקבת אחרי הכיוון ומתעכבת מעט בפנייה
      const d = spec.cam * (1 + 0.1 * s.ab) * (tall ? 1.4 : 1);
      const e = angles(s.q);
      const target = new THREE.Quaternion().copy(q);
      const level = new THREE.Quaternion().setFromEuler(new THREE.Euler(spec.heli ? e.pitch * 0.3 - 0.06 : e.pitch, -e.hdg, s.spin ? 0 : -e.bank * (spec.heli ? 0.15 : 0.32), 'YXZ'));
      const steep = smooth(1.1, 1.45, Math.abs(e.pitch));
      // בגלגול שלם המצלמה נשארת ישרה, ורואים את המטוס מסתובב
      target.copy(level).slerp(q, s.spin ? 0 : spec.nmax > 5 && !this.ctl.assist ? Math.max(steep, 0.55) : steep);
      if (!this.camPos) this.camPos = target.clone();
      else this.camPos.slerp(target, 1 - Math.exp(-dt * (spec.nmax > 5 ? 4.6 : 3)));
      // על הקרקע המצלמה יורדת וזזה הצידה, כדי שיראו את הגלגלים והמסלול
      this.low = lerp(this.low ?? (s.onGround ? 1 : 0), s.onGround ? 1 : 0, 1 - Math.exp(-dt * 1.1));
      const { low } = this;
      const spin = new THREE.Quaternion().setFromEuler(new THREE.Euler(clamp((spec.heli ? -0.15 : -0.13) + 0.055 * low + this.look.y, -1.3, 1.2), this.look.x + low * (0.1 + 0.32 * Math.exp(-s.speed / 9)), 0, 'YXZ'));
      const w = this.camPos.clone().multiply(spin);
      cam.quaternion.copy(w);
      cam.position.set(0, d * ((spec.heli ? 0.16 : 0.055) + 0.035 * low), d).applyQuaternion(w).add(obj.position);
      const gy = this.floor(O) + 1.6;
      if (cam.position.y < gy) cam.position.y = gy;
      cam.quaternion.multiply(new THREE.Quaternion().setFromEuler(new THREE.Euler(sy, sx, 0)));
      this.dist = d;
    }
    return V().set(cam.position.x + O.x, cam.position.y, cam.position.z + O.z);
  }

  /** הקרקע (או הסיפון) מתחת למצלמה */
  floor(O) {
    const [x, z] = [this.cam.position.x + O.x, this.cam.position.z + O.z];
    return deckGround(this.m?.deck, x, z)?.h ?? this.country.t.height(x, z);
  }

  info() {
    const { s } = this;
    const a = angles(s.q);
    return { x: s.x, z: s.z, kmh: s.speed * 3.6, alt: s.y, agl: s.agl, vs: s.vs, hdg: (a.hdg * 180) / Math.PI, pitch: a.pitch, bank: a.bank, thr: s.throttle, ab: s.ab, gear: s.gear, flaps: s.flaps, brake: s.brake, g: s.g, alpha: s.alpha, beta: s.beta, stall: s.stall, t: this.time, ground: s.onGround };
  }

  drawCockpit(s, dt) {
    if (!this.cockpit) this.makeCockpit();
    const { r, inCam: c, cockpit: k } = this;
    c.fov = this.cam.fov;
    c.quaternion.copy(this.head);
    c.position.set(clamp(-s.beta * 0.1, -0.02, 0.02), clamp((1 - s.g) * 0.004, -0.02, 0.02), 0);
    c.updateProjectionMatrix();
    // השמש ביחס למטוס: כתמי האור זזים בתא כשפונים
    const l = this.sky.u.uSun.value.clone().applyQuaternion(this.plane.root.quaternion.clone().invert());
    k.sun.position.copy(l).multiplyScalar(5);
    k.sun.intensity = this.pSun.intensity * 0.8;
    k.update(s, this.ctl, this.info(), this.t.night, dt);
    r.setRenderTarget(null);
    r.autoClear = false;
    r.clearDepth();
    r.toneMapping = THREE.ACESFilmicToneMapping;
    r.toneMappingExposure = this.t.exp * (this.t.night ? 1.6 : 1.1);
    r.render(this.cScene, c);
    r.toneMapping = THREE.NoToneMapping;
  }

  /** שמות של מקומות על המסך */
  project(cam, O, w) {
    this.labels.length = 0;
    this.pinDown(cam, O);
    const v = V();
    const near = [];
    for (const p of this.spots) {
      const d = Math.hypot(p.x - w.x, p.z - w.z);
      if (d > (p.mark ? 7000 : p.air ? 16000 : 26000) || d < 350) continue;
      v.set(p.x - O.x, p.y, p.z - O.z).project(cam);
      if (v.z > 1 || Math.abs(v.x) > 1 - 150 / this.wh[0] || v.y > (this.m ? 0.35 : 0.8) || v.y < -0.7) continue;
      if (this.pins.some((q) => Math.abs(q.x - (v.x * 0.5 + 0.5) * this.wh[0]) < 130 && Math.abs(q.y - (0.5 - v.y * 0.5) * this.wh[1]) < 46)) continue;
      near.push({ name: p.name, d, kind: p.mark ? 'mark' : p.air ? 'air' : 'city', x: (v.x * 0.5 + 0.5) * this.wh[0], y: (0.5 - v.y * 0.5) * this.wh[1] });
    }
    near.sort((a, b) => a.d * (a.kind === 'mark' ? 0.7 : 1) - b.d * (b.kind === 'mark' ? 0.7 : 1));
    for (const n of near) {
      if (this.labels.length >= 7) break;
      if (this.labels.some((q) => Math.abs(q.x - n.x) < 150 && Math.abs(q.y - n.y) < 34)) continue;
      this.labels.push(n);
    }
  }

  /** סימוני המשימה על המסך; מה שמחוץ למסך נצמד לשוליים עם חץ */
  pinDown(cam, O) {
    const { m, s } = this;
    const [W, H] = this.wh;
    this.pins.length = 0;
    this.nose = null;
    this.pip = null;
    const marks = m ? m.marks : this.land?.marks;
    if (!marks || this.ended) return;
    const v = V();
    const at = (x, y, z) => {
      v.set(x - O.x, y, z - O.z).applyMatrix4(cam.matrixWorldInverse);
      const back = v.z > 0;
      v.applyMatrix4(cam.projectionMatrix);
      return { x: v.x, y: v.y, back };
    };
    const px = (p) => [(p.x * 0.5 + 0.5) * W, (0.5 - p.y * 0.5) * H];
    const tall = W < H;
    const list = marks.map((k) => ({ ...k, d: Math.hypot(k.x - s.x, k.y - s.y, k.z - s.z) }));
    list.sort((a, b) => (b.id === m?.arena?.lock) - (a.id === m?.arena?.lock) || a.d - b.d);
    for (const k of list.slice(0, 6)) {
      const p = at(k.x, k.y, k.z);
      let [x, y] = px(p);
      let turn = null;
      const mx = 34;
      const top = H * (tall ? 0.24 : 0.2);
      const low = H * (tall ? 0.6 : 0.72);
      if (p.back || x < mx || x > W - mx || y < top || y > low) {
        // כיוון מהמרכז; מאחור – הפוך
        let dx = p.x * (p.back ? -1 : 1) * W;
        let dy = -p.y * (p.back ? -1 : 1) * H;
        if (p.back && Math.abs(dx) < W * 0.2) dx = (dx < 0 ? -1 : 1) * W * 0.6;
        const cy = (top + low) / 2;
        if (!p.back) dy = y - cy;
        if (!p.back) dx = x - W / 2;
        const f = Math.min((W / 2 - mx) / Math.max(1, Math.abs(dx)), (low - top) / 2 / Math.max(1, Math.abs(dy)));
        if (f < 1 || p.back) {
          x = W / 2 + dx * f;
          y = cy + dy * f;
          turn = Math.atan2(dy, dx);
        }
      }
      // סימונים צפופים: רק הראשון מקבל שם
      const quiet = this.pins.some((o) => Math.abs(o.x - x) < 105 && Math.abs(o.y - y) < 40);
      this.pins.push({ id: k.id, quiet, name: k.name, kind: k.kind, d: k.d, x, y, turn, lock: k.id === m?.arena?.lock });
    }
    if (!m) return;
    if (m.arena) {
      const f = V().set(0, 0, -1).applyQuaternion(this.plane.root.quaternion);
      const p = at(s.x + f.x * 900, s.y + f.y * 900, s.z + f.z * 900);
      if (!p.back) this.nose = px(p);
    }
    const q = pip(m, s);
    if (q) {
      const p = at(q.x, q.y, q.z);
      if (!p.back && Math.abs(p.x) < 1 && Math.abs(p.y) < 1) this.pip = px(p);
    }
  }

  dispose() {
    this.dead = true;
    this.running = false;
    cancelAnimationFrame(this.raf);
    this.plane?.dispose();
    this.cockpit?.dispose();
    this.shade?.dispose();
    this.action?.dispose();
    this.fx?.dispose();
    this.world?.dispose();
    this.post?.dispose();
    this.sky?.dispose();
    this.refl?.dispose();
    ['uNoise', 'uWave'].forEach((k) => {
      this.U?.[k].value.dispose();
    });
    this.maps?.forEach((t) => {
      t.dispose();
    });
    this.n3?.dispose();
    this.r.dispose();
  }
}
