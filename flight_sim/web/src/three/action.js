// הציור של המשימות: מטרות, מטוסי אויב, טילים, ארגזים, טבעות, קו ההסעה, הגרר והברקים. הלוגיקה ב-lib/missions.js ו-lib/combat.js
import * as THREE from 'three';
import { boxes } from './airfield.js';
import { buildPlane } from './plane.js';
import { GEO_MORE, SHIPS, TOP, burn, carrier, cropMaterial, field, flags, mist, paintField, pour, scorch, skim, wake, wash } from './jobs.js';
import { planeById } from '../lib/planes.js';

const SAND = 0x8d7d5c;
const GREEN = 0x4b5138;
const DARK = 0x1c1f1f;
const CONC = 0x9a968a;
const GEO = {
  radar: () => boxes([[0, 1, 0, 15, 6, 12, CONC], [0, 6, 0, 5, 6, 5, SAND], [0, 11.5, -1, 15, 7, 0.7, 0x5d6358], [0, 11.5, -1.6, 13.5, 0.3, 0.3, DARK], [0, 11.5, 0.4, 1, 5, 2, DARK], [9.5, 0.5, 2, 3, 4, 6, GREEN]]),
  bunker: () => boxes([[0, 0.5, 0, 26, 7, 18, CONC], [0, 5, 0, 20, 3, 13, 0x86826f], [0, 1.8, 9.2, 5, 4.2, 0.8, DARK], [-6, 9, 0, 0.3, 9, 0.3, DARK], [6, 8, 2, 0.3, 7, 0.3, DARK]]),
  sam: () => boxes([[0, 1.5, 0, 3, 1.1, 10, GREEN], [0, 2.4, -4, 2.8, 2, 2.2, GREEN], [0, 2.7, -5.15, 2.4, 0.9, 0.1, DARK], ...[-1.4, 1.4].flatMap((x) => [-3.8, 0.8, 2.3, 3.8].map((z) => [x, 0.7, z, 0.5, 1.4, 1.4, 0x111111]))]),
  truck: () => boxes([[0, 1.2, 0, 2.6, 0.6, 8, DARK], [0, 2.3, -2.9, 2.5, 2, 2, GREEN], [0, 2.8, 1.2, 2.6, 2.8, 5.4, SAND], ...[-1.2, 1.2].flatMap((x) => [-2.8, 1.4, 2.9].map((z) => [x, 0.6, z, 0.4, 1.2, 1.2, 0x111111]))]),
  hangar: () => {
    const l = [[0, 0, 0, 36, 1.4, 42, CONC]];
    // גג מקומר ממקטעים
    for (let i = 0; i < 9; i += 1) {
      const a = (Math.PI * (i + 0.5)) / 9;
      l.push([Math.cos(a) * 15.5, 0.5 + Math.sin(a) * 11.5, 0, 2.2, 6.1, 38, i % 2 ? 0x7f7c6a : 0x757361, 0, a]);
    }
    l.push([0, 5, -18.4, 25, 10, 0.5, DARK]);
    return boxes(l);
  },
  tank: () => boxes([0, 1, 2, 3, 4, 5].map((i) => [0, 4.5, 0, 17.4, 13, 4.8, i % 2 ? 0xb9b6a6 : 0xaeab9b, (i * Math.PI) / 6]).concat([[0, 11.3, 0, 13, 0.6, 13, 0xa09d8c], [9, 5, 0, 0.6, 12, 1.4, DARK]])),
};
Object.assign(GEO, GEO_MORE);
const missileGeo = () => {
  const g = boxes([[0, 0, 0, 0.32, 0.32, 3.6, 0xe4e4e0], [0, 0, -1.95, 0.2, 0.2, 0.5, 0x8a1d1d], [0, 0, 1.5, 1.3, 0.05, 0.6, 0x44484a], [0, 0, 1.5, 0.05, 1.3, 0.6, 0x44484a]]);
  return g;
};
const bombGeo = () => boxes([[0, 0, 0, 0.5, 0.5, 2.1, 0x4a5236], [0, 0, 0, 0.36, 0.36, 2.8, 0x4a5236], [0, 0, 1.4, 1, 0.05, 0.6, 0x33392a], [0, 0, 1.4, 0.05, 1, 0.6, 0x33392a]]);

export class Action {
  constructor(st) {
    this.st = st;
    this.group = new THREE.Group();
    st.scene.add(this.group);
    this.paint = new THREE.MeshStandardMaterial({ vertexColors: true, roughness: 0.75 });
    this.asph = new THREE.MeshStandardMaterial({ color: 0x34363a, roughness: 0.92, polygonOffset: true, polygonOffsetFactor: -1, polygonOffsetUnits: -40 });
    this.guideMat = new THREE.MeshBasicMaterial({ color: new THREE.Color(0.3, 3, 0.7) });
    this.ring = [new THREE.MeshBasicMaterial({ color: new THREE.Color(0.7, 3.6, 1.3) }), new THREE.MeshBasicMaterial({ color: new THREE.Color(1.5, 1.6, 1.7) })];
    this.canopy = new THREE.MeshStandardMaterial({ color: 0xd8602a, roughness: 0.9, side: THREE.DoubleSide });
    this.geo = {};
    this.items = [];
    this.pool = { missile: [], bomb: [], crate: [], bandit: [] };
    this.bolts = [];
    this.flash = 0;
    this.nextBolt = 3;
    this.calm = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    this.emit = 0;
  }

  g(k, make) {
    this.geo[k] ||= make();
    return this.geo[k];
  }

  put(o, x, y, z, more) {
    o.userData.at = { x, y, z };
    this.items.push(o);
    this.group.add(o);
    o.traverse((q) => {
      if (q.isMesh && !more?.flat) q.castShadow = q.receiveShadow = true;
    });
    return o;
  }

  /** בונה את החפצים של משימה חדשה */
  begin(m) {
    this.items.forEach((o) => {
      this.group.remove(o);
      if (o.userData.own) o.geometry.dispose();
      o.userData.free?.();
    });
    this.items = [];
    Object.values(this.pool).forEach((l) => {
      l.forEach((o) => {
        o.visible = false;
      });
    });
    this.bolts = [];
    this.flash = 0;
    this.route = null;
    this.guide = null;
    this.tug = null;
    this.m = m;
    if (!m) return;
    const T = this.st.country.t;
    if (m.arena) {
      m.arena.units.forEach((u) => {
        const o = new THREE.Mesh(this.g(u.kind, GEO[u.kind]), this.paint);
        o.rotation.y = u.kind === 'hangar' ? -Math.PI / 2 : u.kind === 'truck' ? 1.2 : u.loop ? -u.hdg : u.kind === 'flak' ? 0.3 + (u.x % 1) : 0.3;
        if (u.kind === 'sam') {
          // המשגר מסתובב אל המטוס
          const top = new THREE.Mesh(this.g('launcher', () => boxes([[0, 0.3, 0, 2.2, 0.8, 2.2, GREEN], ...[-0.8, 0.8].flatMap((x) => [0.9, 2].map((y) => [x, y, 0.4, 0.95, 0.95, 5.4, SAND]))]).rotateX(-0.42)), this.paint);
          top.position.set(0, 2.9, 1.6);
          o.add(top);
          o.userData.top = top;
        }
        if (TOP[u.kind]) {
          const top = new THREE.Mesh(this.g(TOP[u.kind][0], GEO[TOP[u.kind][0]]), this.paint);
          top.position.y = TOP[u.kind][1];
          o.add(top);
          o.userData.top = top;
        }
        u.mesh = this.put(o, u.x, u.y, u.z);
        if (SHIPS.includes(u.kind)) {
          this.foam ||= new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 1 });
          const w = new THREE.Mesh(this.g(`wake-${u.kind}`, () => (u.kind === 'ship' ? wake(100, 7) : wake(38, 4))), this.foam);
          o.add(w);
          o.userData.wake = w;
        }
      });
      if (m.def.strip) this.strip(m.center, T);
    }
    const h = (x, z) => T.height(x, z);
    if (m.deck) this.put(carrier(this.paint), m.deck.x, 0, m.deck.z).rotation.y = (-m.deck.hdg * Math.PI) / 180;
    m.fields?.forEach((f) => {
      this.crop ||= cropMaterial();
      f.mesh = this.put(field(f, h, this.crop), f.x, f.y, f.z, { flat: true });
      f.mesh.receiveShadow = true;
      const k = this.put(new THREE.Mesh(flags(f, h), this.paint), f.x, f.y, f.z);
      k.userData.own = true;
    });
    m.fires?.forEach((f) => {
      this.char ||= new THREE.MeshStandardMaterial({ vertexColors: true, transparent: true, depthWrite: false, roughness: 1, polygonOffset: true, polygonOffsetFactor: -2, polygonOffsetUnits: -60 });
      this.put(new THREE.Mesh(scorch(f, h), this.char), f.x, f.y, f.z, { flat: true }).userData.own = true;
    });
    m.rings.forEach((r) => {
      const o = new THREE.Mesh(this.g('ring', () => new THREE.TorusGeometry(42, 1.5, 10, 56)), this.ring[1]);
      o.rotation.y = -r.hdg;
      r.mesh = this.put(o, r.x, r.y, r.z, { flat: true });
    });
  }

  /** מסלול האויב: רצועת אספלט שיושבת על השטח */
  strip(c, T) {
    const n = 60;
    const pos = [];
    const idx = [];
    for (let i = 0; i <= n; i += 1) {
      const z = (i / n - 0.5) * 2400;
      for (const x of [-20, 20]) pos.push(x, T.height(c.x + x, c.z + z) - T.height(c.x, c.z) + 0.7, z);
      if (i) idx.push(i * 2 - 2, i * 2, i * 2 - 1, i * 2 - 1, i * 2, i * 2 + 1);
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3));
    g.setIndex(idx);
    g.computeVertexNormals();
    const o = new THREE.Mesh(g, this.asph);
    o.userData.own = true;
    this.put(o, c.x, T.height(c.x, c.z), c.z, { flat: true });
    o.receiveShadow = true;
  }

  /** מאגר של עצמים זהים: מציג בדיוק כמה שצריך */
  each(kind, list, make, fn) {
    const p = this.pool[kind];
    while (p.length < list.length) {
      const o = make();
      o.traverse((q) => {
        q.castShadow = q.isMesh;
      });
      this.group.add(o);
      p.push(o);
    }
    p.forEach((o, i) => {
      o.visible = i < list.length;
      if (o.visible) fn(o, list[i]);
    });
  }

  aim(o, x, y, z, d, bank = 0) {
    o.position.set(x - this.O.x, y, z - this.O.z);
    const h = Math.atan2(d[0], -d[2]);
    const p = Math.asin(Math.max(-1, Math.min(1, d[1] / (Math.hypot(...d) || 1))));
    o.rotation.set(p, -h, -bank, 'YXZ');
  }

  bandit() {
    if (!this.foe) {
      this.foe = buildPlane(planeById('fighter2'), this.st.U);
      this.foe.update({ throttle: 0.8, gear: 0, onGround: false, speed: 200, vy: 0 }, { pitch: 0, roll: 0, yaw: 0 }, 0.1);
    }
    return this.foe.root.clone();
  }

  /** eye = המצלמה בעולם */
  update(dt, O, eye, puffs, sound) {
    this.O = O;
    const { m, st } = this;
    for (const o of this.items) o.position.set(o.userData.at.x - O.x, o.userData.at.y, o.userData.at.z - O.z);
    this.emit += dt;
    const tick = this.emit > 0.045;
    if (tick) this.emit = 0;
    const { s } = st;
    if (tick && s.plane.heli) wash(puffs, s, st.groundAt(s.x, s.z));
    if (tick && (s.skim || m?.scoop)) skim(puffs, s, s.y - s.plane.gear - s.agl);
    if (!m) return;
    if (m.fields) m.fields.forEach((f) => paintField(f.mesh, f, dt));
    if (tick && m.spraying) mist(puffs, s, new THREE.Vector3(1, 0, 0).applyQuaternion(st.plane.root.quaternion));
    if (tick && m.fires) {
      const rate = { low: 0.45, phone: 0.75, full: 1 }[st.tier.id];
      m.fires.forEach((f) => burn(puffs, f, eye, rate));
      if (m.blobs.length) pour(puffs, m);
    }
    m.splash?.forEach((q) => puffs.add({ ...q, y: q.y + 3, vy: 9, r: 6, grow: 9, life: 2.6, c: [0.86, 0.9, 0.93], a: 0.6, rise: 3 }));
    if (m.arena) this.war(m.arena, puffs, tick, sound, eye);
    m.rings.forEach((r, i) => {
      r.mesh.visible = i >= m.i;
      r.mesh.material = this.ring[i === m.i ? 0 : 1];
    });
    this.each('crate', m.crates, () => {
      const g = new THREE.Group();
      g.add(new THREE.Mesh(this.g('crate', () => boxes([[0, 0, 0, 2.4, 2, 2.4, 0x9a7a48], [0, 0, 0, 2.5, 0.3, 2.5, 0x3d3a30], [0, 0, 0, 0.3, 2.06, 2.5, 0x3d3a30]])), this.paint));
      const c = new THREE.Mesh(this.g('chute', () => new THREE.SphereGeometry(7.5, 20, 6, 0, Math.PI * 2, 0, 1.15).translate(0, 4.5, 0)), this.canopy);
      g.add(c);
      const l = new THREE.LineSegments(this.g('cords', () => new THREE.BufferGeometry().setAttribute('position', new THREE.Float32BufferAttribute(Array.from({ length: 8 }, (_, i) => [0, 1, 0, Math.cos((i * Math.PI) / 4) * 6.8, 7.6, Math.sin((i * Math.PI) / 4) * 6.8]).flat(), 3))), new THREE.LineBasicMaterial({ color: 0xcfcabb }));
      g.add(l);
      g.userData.soft = [c, l];
      return g;
    }, (o, c) => {
      o.position.set(c.x - O.x, c.y, c.z - O.z);
      const k = Math.min(1, Math.max(0.05, 1 - Math.max(0, -11 - c.vy) / 30, (c.open = Math.min(1, (c.open || 0) + dt * 0.7))));
      o.userData.soft.forEach((q) => {
        q.visible = !c.down;
        q.scale.set(k, 0.6 + 0.4 * k, k);
      });
    });
    if (m.zones && tick) {
      m.zones.forEach((z) => {
        if (z.best === null && Math.hypot(z.x - eye.x, z.z - eye.z) < 9000 && Math.random() < 0.55) puffs.add({ x: z.x, y: z.y + 1, z: z.z, vx: 2.5, vy: 7, vz: 1, r: 3, grow: 5, life: 7, c: [0.75, 0.07, 0.05], a: 0.8, rise: 5, drag: 0.3 });
      });
    }
    if (m.bridge) st.world.fields.bridge(m.bridge.air, m.bridge.gate, m.bridge.k);
    this.taxi(m);
    this.weather(m, dt, puffs, sound);
  }

  war(a, puffs, tick, sound, eye) {
    const wrecks = a.units.filter((u) => u.dead).length;
    a.units.forEach((u) => {
      const ship = SHIPS.includes(u.kind);
      if (u.loop || (ship && u.dead)) this.drive(u, ship);
      if (u.mesh.userData.top && u.aim !== undefined) u.mesh.userData.top.rotation.y = u.aim + Math.PI - u.mesh.rotation.y;
      if (u.dead && !u.gone && (ship || TOP[u.kind])) {
        u.gone = true;
        u.mesh.material = this.burnt ||= new THREE.MeshStandardMaterial({ color: 0x15130f, roughness: 1 });
        const { top, wake: w } = u.mesh.userData;
        if (w) w.visible = false;
        if (top) {
          top.material = this.burnt; // הצריח עף הצידה
          top.position.add(new THREE.Vector3(0.7, 0.15, 0.4));
          top.rotation.z = 0.35;
        }
      }
      if (u.dead && !u.gone) {
        // נשאר גל שרוף ועשן
        u.gone = true;
        u.mesh.scale.y = 0.32;
        u.mesh.material = this.burnt ||= new THREE.MeshStandardMaterial({ color: 0x15130f, roughness: 1 });
        if (u.mesh.userData.top) u.mesh.userData.top.visible = false;
      }
      if (u.dead && tick && (u.sunk || 0) < 0.7 && Math.random() < 0.8 / Math.max(2, wrecks) && Math.hypot(u.x - eye.x, u.z - eye.z) < 14000) puffs.add({ x: u.x, y: u.y + 3, z: u.z, vx: 3, vy: 11, vz: 1, r: 5, grow: 6, life: 7, hot: 0.4, c: [0.07, 0.065, 0.06], a: 0.75, rise: 8, drag: 0.3 });
    });
    if (a.bandits.length) {
      this.each('bandit', a.bandits.filter((b) => !b.dead), () => this.bandit(), (o, b) => {
        this.aim(o, b.x, b.y, b.z, b.d, b.bank);
      });
    }
    this.each('missile', a.shots, () => new THREE.Mesh(this.g('missile', missileGeo), this.paint), (o, q) => {
      this.aim(o, q.x, q.y, q.z, q.d);
      o.scale.setScalar(q.mine ? 1 : 1.5);
    });
    this.each('bomb', a.bombs, () => new THREE.Mesh(this.g('bomb', bombGeo), this.paint), (o, q) => {
      this.aim(o, q.x, q.y, q.z, [q.vx, q.vy, q.vz]);
    });
    for (const q of a.shots) {
      const back = { x: q.x - q.d[0] * 3, y: q.y - q.d[1] * 3, z: q.z - q.d[2] * 3 };
      puffs.line(back, { x: back.x - q.d[0] * 9, y: back.y - q.d[1] * 9, z: back.z - q.d[2] * 9 }, 0.7, [9, 5, 2]);
      if (tick) {
        // שובל צפוף: כמה ענני עשן בין התמונות
        const step = q.v * 0.05;
        for (let i = 0; i < 2; i += 1) puffs.add({ x: back.x - q.d[0] * step * (i / 2), y: back.y - q.d[1] * step * (i / 2), z: back.z - q.d[2] * step * (i / 2), r: 1.6, grow: 2.4, life: 3.2, c: [0.85, 0.85, 0.87], a: 0.6, rise: 0.4 });
      }
    }
    for (const b of a.bandits) {
      if (b.dead) continue;
      const e = { x: b.x - b.d[0] * 7, y: b.y - b.d[1] * 7, z: b.z - b.d[2] * 7 };
      puffs.line(e, { x: e.x - b.d[0] * 7, y: e.y - b.d[1] * 7, z: e.z - b.d[2] * 7 }, 0.55, [4, 2.2, 1.6]);
      if (tick && b.down) puffs.add({ ...e, r: 3, grow: 5, life: 5, hot: 0.5, c: [0.05, 0.05, 0.05], a: 0.8 });
    }
    for (const t of a.tracers) {
      const k = 0.017;
      puffs.line(t, { x: t.x + t.vx * k, y: t.y + t.vy * k, z: t.z + t.vz * k }, 0.16, t.foe ? [9, 2, 1] : [9, 6.5, 2.2]);
    }
    for (const f of a.flares) {
      puffs.line({ x: f.x, y: f.y + 0.6, z: f.z }, { x: f.x, y: f.y - 0.6, z: f.z }, 1.4, [14, 11, 8]);
      if (tick) puffs.add({ x: f.x, y: f.y, z: f.z, r: 1.2, grow: 1.6, life: 2, c: [0.9, 0.9, 0.9], a: 0.5 });
    }
    const s = this.st.s;
    if (a.hp < 45 && tick && !s.onGround) puffs.add({ x: s.x, y: s.y, z: s.z, r: 1.2, grow: 3, life: 2.4, c: [0.1, 0.1, 0.1], a: a.hp < 20 ? 0.8 : 0.45 });
    for (const e of a.events) {
      const d = Math.hypot(e.x - eye.x, e.y - eye.y, e.z - eye.z);
      if (e.type === 'boom') puffs.boom(e, e.size, e.ground);
      else if (e.type === 'spark' || e.type === 'puff') puffs.add({ x: e.x, y: e.y + 2, z: e.z, r: 1.5, grow: 14, life: 0.5, hot: 0.2, c: [0.3, 0.3, 0.3], a: 0.8 });
      else if (e.type === 'sam' && e.y < 3000) for (let i = 0; i < 8; i += 1) puffs.add({ x: e.x, y: e.y + 2, z: e.z, vx: (Math.random() - 0.5) * 40, vy: 4, vz: (Math.random() - 0.5) * 40, r: 4, grow: 7, life: 4, c: [0.62, 0.56, 0.46], a: 0.7 });
      sound?.(e.type, d, e);
    }
    a.events.length = 0;
  }

  /** טנק וספינה שזזים: מקום, כיוון, נטייה לפי הקרקע, ושקיעה */
  drive(u, ship) {
    const o = u.mesh;
    const sink = u.sunk || 0;
    const y = ship ? -sink * sink * (u.kind === 'ship' ? 34 : 15) : u.y;
    o.userData.at = { x: u.x, y, z: u.z };
    o.position.set(u.x - this.O.x, y, u.z - this.O.z);
    o.rotation.order = 'YXZ';
    if (u.loop) o.rotation.y = -u.hdg;
    if (ship) o.rotation.set(sink * 0.3, o.rotation.y, sink * 0.42 + Math.sin(this.st.time * 0.7 + u.x) * 0.012);
    else if (!u.dead) {
      const T = this.st.country.t;
      const [f, r] = [[Math.sin(u.hdg), -Math.cos(u.hdg)], [Math.cos(u.hdg), Math.sin(u.hdg)]];
      const d = (v) => (T.height(u.x + v[0] * 3, u.z + v[1] * 3) - T.height(u.x - v[0] * 3, u.z - v[1] * 3)) / 6;
      o.rotation.x = Math.atan(d(f));
      o.rotation.z = Math.atan(d(r));
      if (Math.random() < 0.12) this.st.fx.puffs.add({ x: u.x - f[0] * 4, y: u.y + 0.6, z: u.z - f[1] * 4, vx: 1, vy: 1, vz: 0, r: 1.2, grow: 2.2, life: 2, c: [0.62, 0.55, 0.43], a: 0.35 });
    }
  }

  /** אורות ירוקים לאורך דרך ההסעה, והגרר שדוחף לאחור */
  taxi(m) {
    const { O } = this;
    if (m.guide !== this.route) {
      this.route = m.guide;
      if (!this.guide) {
        this.guide = new THREE.InstancedMesh(this.g('dot', () => new THREE.BoxGeometry(0.7, 0.12, 2.6)), this.guideMat, 420);
        this.guide.frustumCulled = false;
        this.put(this.guide, 0, 0, 0, { flat: true });
      }
      let n = 0;
      const d = new THREE.Object3D();
      const pts = m.guide || [];
      // רק הנקודות; המקום יחסי לנקודה הראשונה כדי לשמור על דיוק
      const o = pts[0] || { x: 0, z: 0 };
      this.guide.userData.at = { x: o.x, y: m.r ? m.r.y + 0.42 : 0, z: o.z };
      for (let i = 1; i < pts.length; i += 1) {
        const a = pts[i - 1];
        const b = pts[i];
        const L = Math.hypot(b.x - a.x, b.z - a.z);
        for (let t = 6; t < L && n < 420; t += 8) {
          d.position.set(a.x + ((b.x - a.x) * t) / L - o.x, 0, a.z + ((b.z - a.z) * t) / L - o.z);
          d.rotation.y = Math.atan2(b.x - a.x, b.z - a.z);
          d.updateMatrix();
          this.guide.setMatrixAt(n, d.matrix);
          n += 1;
        }
      }
      this.guide.count = n;
      this.guide.instanceMatrix.needsUpdate = true;
      this.guide.position.set(this.guide.userData.at.x - O.x, this.guide.userData.at.y, this.guide.userData.at.z - O.z);
    }
    if (m.tug && !this.tug) {
      this.tug = this.put(new THREE.Mesh(this.g('tug', () => boxes([[0, 1.1, 0, 2.8, 1.3, 6.4, 0xd9b21a], [0, 2.2, -1.6, 2.4, 1.1, 1.9, DARK], [0, 2.9, -1.6, 2.5, 0.2, 2, 0xe8e8e4], [0, 0.6, 5, 0.25, 0.25, 4, 0x55595c], ...[-1.2, 1.2].flatMap((x) => [-2, 2].map((z) => [x, 0.65, z, 0.5, 1.3, 1.3, 0x111111]))])), this.paint), 0, 0, 0);
    }
    if (this.tug) {
      if (m.tug) {
        const h = (m.tug.hdg * Math.PI) / 180;
        const k = this.st.spec.len / 2 + 2;
        this.tug.userData.at = { x: m.tug.x + Math.sin(h) * k, y: m.r.y + 0.3, z: m.tug.z - Math.cos(h) * k };
        this.tug.rotation.y = -h;
      }
      this.tug.visible = m.phase === 'push' || m.phase === 'taxi';
      this.tug.position.set(this.tug.userData.at.x - O.x, this.tug.userData.at.y, this.tug.userData.at.z - O.z);
    }
  }

  /** ברקים: קו שבור מהענן לים, הבזק, ורעם שמגיע לפי המרחק */
  weather(m, dt, puffs, sound) {
    this.flash = Math.max(0, this.flash - dt * 3.4);
    const { s } = this.st;
    const calm = this.calm ? 0.15 : 1; // מי שביקש פחות תנועה – כמעט בלי הבזקים
    if (m.strike) {
      m.strike = false;
      this.bolt(s.x + 30, s.y + 900, s.z - 40, s.x + 2, s.y + 1, s.z, 0.5);
      this.bolt(s.x, s.y - 1, s.z, s.x - 160, 0, s.z + 90, 0.5);
      this.flash = calm;
      sound?.('thunder', 0, s);
    }
    if (m.storm > 0.5) {
      this.nextBolt -= dt;
      if (this.nextBolt <= 0) {
        this.nextBolt = 2.6 + Math.random() * 5 * (1.6 - m.storm);
        // לרוב מלפנים, כדי שיראו
        const h = Math.atan2(s.vx, -s.vz) + (Math.random() - 0.5) * 0.9;
        const d = 2500 + Math.random() * 7500;
        const x = s.x + Math.sin(h) * d;
        const z = s.z - Math.cos(h) * d;
        const y = this.st.post.u.uCloud.value.x + 150;
        this.bolt(x + (Math.random() - 0.5) * 900, Math.max(y, 900), z + (Math.random() - 0.5) * 900, x, Math.max(0, this.st.country.t.height(x, z)), z, 0.42);
        this.flash = Math.max(this.flash, (0.75 - d / 20000) * calm);
        sound?.('thunder', d, { x, y: 1000, z });
      }
    }
    this.bolts = this.bolts.filter((b) => (b.life -= dt) > 0);
    for (const b of this.bolts) {
      const k = b.life / b.full;
      const f = k > 0.55 ? 1 : k > 0.42 ? 0.15 : k * 2; // מהבהב פעם אחת
      for (const [p, q, w] of b.seg) puffs.line(p, q, w * b.w, [26 * f, 30 * f, 46 * f]);
    }
  }

  bolt(x0, y0, z0, x1, y1, z1, life) {
    const seg = [];
    const w = Math.max(0.35, Math.hypot(x1 - this.st.s.x, z1 - this.st.s.z) / 1500);
    const walk = (a, b, n, wide) => {
      let p = a;
      const L = Math.hypot(b.x - a.x, b.y - a.y, b.z - a.z);
      for (let i = 1; i <= n; i += 1) {
        const t = i / n;
        const j = i === n ? 0 : L * 0.075;
        const q = { x: a.x + (b.x - a.x) * t + (Math.random() - 0.5) * j, y: a.y + (b.y - a.y) * t + (Math.random() - 0.5) * j * 0.4, z: a.z + (b.z - a.z) * t + (Math.random() - 0.5) * j };
        seg.push([p, q, wide]);
        if (wide > 0.5 && i > 1 && i < n - 1 && Math.random() < 0.3) walk(q, { x: q.x + (Math.random() - 0.5) * L * 0.4, y: q.y - L * 0.22 * Math.random() - L * 0.05, z: q.z + (Math.random() - 0.5) * L * 0.4 }, 4, 0.35);
        p = q;
      }
    };
    walk({ x: x0, y: y0, z: z0 }, { x: x1, y: y1, z: z1 }, 13, 1);
    this.bolts.push({ seg, life, full: life, w });
  }

  dispose() {
    this.foe?.dispose();
    this.items.forEach((o) => {
      if (o.userData.own) o.geometry.dispose();
      o.userData.free?.();
    });
    this.crop?.map.dispose();
    Object.values(this.geo).forEach((g) => {
      g.dispose();
    });
    [this.paint, this.asph, this.guideMat, this.canopy, this.burnt, this.foam, this.crop, this.char, ...this.ring].forEach((q) => {
      q?.dispose();
    });
  }
}
