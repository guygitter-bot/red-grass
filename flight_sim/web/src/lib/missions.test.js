import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { advance, angles, newState, rot } from './flight.js';
import { clamp, rng, toXZ } from './geo.js';
import { planeById } from './planes.js';
import { AIRPORTS, CITIES } from './places.js';
import { decode, Terrain } from './terrain.js';
import { Country } from './city.js';
import { layout, pavedAt, PAVE, taxiRoute, toLocal } from './airport.js';
import { newArena, SAM_R, stepArena, turn } from './combat.js';
import { glide, MISSIONS, missionsFor, pip, pushPath, skipMission, startMission, stepMission } from './missions.js';
import { PLANES } from './planes.js';

const dir = new URL('../../public/world/', import.meta.url);
const json = (f) => JSON.parse(readFileSync(new URL(f, dir)));
const load = (m) => decode(new Uint8Array(gunzipSync(readFileSync(new URL(`${m.id}.bin`, dir)))), m);
const meta = json('world.json');
const T = new Terrain(load(meta.base), meta.patches.map(load));
Object.values(json('regions.json')).forEach((p) => {
  T.addRegion(p.map(load));
});
const C = new Country(T);
const world = {
  ground: (x, z) => (pavedAt(T.air, x, z) >= 0 ? { h: T.height(x, z) + PAVE, runway: true, flat: true, water: false } : { h: T.height(x, z), water: T.shore(x, z) < 0, flat: false, runway: false }),
  hit: () => null,
};
const env = (plane, seed = 1) => ({ plane: planeById(plane), ground: (x, z) => world.ground(x, z).h, shore: (x, z) => T.shore(x, z), air: T.air, seed });
const ctl0 = () => ({ pitch: 0, roll: 0, yaw: 0, throttle: 0.7, ab: false, brake: false, gear: false, assist: true, solid: true });

/** טייס אוטומטי לבדיקה: פונה לנקודה ומחזיק גובה */
function fly(s, c, to, y) {
  const a = angles(s.q);
  let e = Math.atan2(to.x - s.x, -(to.z - s.z)) - a.hdg;
  e = Math.atan2(Math.sin(e), Math.cos(e));
  c.roll = s.onGround ? clamp(e * 2.4, -1, 1) : clamp(e * 1.6, -0.75, 0.75);
  const vs = clamp((y - s.y) * 0.12, -14, 14);
  c.pitch = clamp((vs - s.vs) * (s.plane.nmax > 5 ? 0.02 : 0.05), -0.5, 0.5);
}

describe('המשימות', () => {
  it('לכל מטוס יש משימה, והמזהים שונים', () => {
    for (const p of PLANES) expect(missionsFor(p.id).length, p.name).toBeGreaterThan(0);
    expect(new Set(MISSIONS.map((m) => m.id)).size).toBe(MISSIONS.length);
    for (const m of MISSIONS) if (m.dest) expect(AIRPORTS.some((a) => a.id === m.dest)).toBe(true);
  });
  it('מטרות: בתוך המפה, על היבשה, ורחוק מכל עיר', () => {
    const b = T.base;
    for (const m of MISSIONS.filter((q) => q.units?.length)) {
      const g = startMission(m, env(m.planes[0]));
      // מי שנוסע נבדק לאורך כל הדרך שלו
      const spots = g.arena.units.flatMap((u) => (u.loop ? [0, 1, 2, 3, 4, 5, 6, 7].map((i) => ({ kind: u.kind, x: u.loop.x + Math.cos(i * 0.785) * u.loop.r, z: u.loop.z + Math.sin(i * 0.785) * u.loop.r })) : [u]));
      for (const u of spots) {
        if (m.kind === 'naval') {
          expect(T.shore(u.x, u.z)).toBeLessThan(-900);
          expect(T.height(u.x, u.z)).toBeCloseTo(0);
          continue;
        }
        expect(u.x).toBeLessThan(b.x0 + (b.nx - 1) * b.step - 6000);
        expect(u.z).toBeGreaterThan(b.z0 + 6000);
        expect(T.shore(u.x, u.z)).toBeGreaterThan(300);
        expect(C.urban(u.x, u.z)[0], `${m.id} ${u.kind}`).toBeLessThan(0.05);
        expect(C.roadDist(u.x, u.z)).toBeGreaterThan(200);
        for (const [n, la, lo, r] of CITIES) {
          const [x, z] = toXZ(la, lo);
          expect(Math.hypot(x - u.x, z - u.z), n).toBeGreaterThan(r + 3000);
        }
      }
    }
  });
  it('נקודת הפתיחה מעל הקרקע, והדרך אל המטרה פנויה', () => {
    for (const m of MISSIONS.filter((q) => q.from && !['spray', 'naval'].includes(q.kind))) {
      const low = planeById(m.planes[0]).heli ? 25 : 90;
      const g = startMission(m, env(m.planes[0]));
      const h = (g.spawn.hdg * Math.PI) / 180;
      for (let d = 0; d < 4000; d += 100) expect(g.spawn.y - T.height(g.spawn.x + Math.sin(h) * d, g.spawn.z - Math.cos(h) * d), m.id).toBeGreaterThan(low);
    }
  });
});

describe('קרב', () => {
  const flat = () => 0;
  const me = (o = {}) => ({ ...newState(planeById('fighter1'), { x: 0, y: 2000, z: 0, hdg: 0 }), ...o });
  it('פנייה של טיל מוגבלת, ולא מתקלקלת כשהמטרה בדיוק מאחור', () => {
    const a = turn([0, 0, -1], [1, 0, 0], 0.1);
    expect(Math.acos(-a[2])).toBeCloseTo(0.1, 5);
    for (const v of turn([0, 0, -1], [0, 0, 1], 0.1)) expect(Number.isFinite(v)).toBe(true);
  });
  it('טיל על מטרה נעולה פוגע במטוס אויב', () => {
    const a = newArena({ bandits: [{ x: 300, y: 2050, z: -4000, d: [1, 0, 0] }], ground: flat, rand: rng(3) });
    const s = me();
    let t = 0;
    stepArena(a, s, {}, 0.02);
    expect(a.lock).toBe('b0');
    stepArena(a, s, { missile: true }, 0.02);
    for (; t < 20 && !a.kills.air; t += 0.02) {
      s.z -= 250 * 0.02;
      stepArena(a, s, {}, 0.02);
    }
    expect(a.kills.air).toBe(1);
  });
  it('פצצה עם עזרת הכוונה משמידה מטרה', () => {
    const a = newArena({ units: [{ kind: 'tank', x: 30, y: 0, z: -3000, r: 20, goal: true }], ground: flat, rand: rng(1) });
    const s = me({ y: 600 });
    for (let t = 0; t < 30 && !a.kills.ground; t += 0.02) {
      s.z += s.vz * 0.02;
      const p = -s.vz * Math.sqrt((2 * 600) / 9.81);
      stepArena(a, s, { bomb: s.z - p < -2980 && !a.bombs.length && a.ammo.bombs === 6 }, 0.02);
    }
    expect(a.kills.ground).toBe(1);
  });
  const sam = (seed, flares, y = 2000) => {
    const a = newArena({ units: [{ kind: 'sam', x: 0, y: 0, z: -6000, r: 26 }], ground: flat, rand: rng(seed) });
    a.units[0].next = 0;
    const s = me({ y });
    let last = -9;
    let shots = 0;
    for (let t = 0; t < 14; t += 0.02) {
      s.x += s.vx * 0.02;
      s.z += s.vz * 0.02;
      const go = flares && a.warn && a.warn.d < 2500 && t - last > 1.2;
      if (go) last = t;
      stepArena(a, s, { flare: go }, 0.02);
      shots += a.events.filter((e) => e.type === 'sam').length;
      a.events.length = 0;
    }
    return { hp: a.hp, shots };
  };
  it('טיל נ"מ פוגע במי שטס ישר, נורים מצילים ברוב המקרים, וטיסה נמוכה מסתירה', () => {
    expect(SAM_R).toBeGreaterThan(6000);
    expect(sam(1, false).hp).toBeLessThan(100);
    const saved = [1, 2, 3, 4, 5, 6, 7, 8, 9, 10].filter((k) => sam(k, true).hp === 100).length;
    expect(saved).toBeGreaterThanOrEqual(7);
    expect(sam(1, false, 90).shots).toBe(0);
  });
  it('קרב אוויר: מטוסי האויב לא נתקעים בקרקע, לא מתפוצצים מספרים, ואפשר לנצח', () => {
    const def = MISSIONS.find((m) => m.id === 'dogfight');
    const m = startMission(def, env('fighter1', 5));
    const s = newState(planeById('fighter1'), m.spawn);
    const c = ctl0();
    c.solid = false;
    const dt = 1 / 30;
    let next = 0;
    for (let t = 0; t < 420 && !m.result && !m.fail; t += dt) {
      const a = m.arena;
      const foe = a.bandits.filter((b) => !b.dead && !b.down).sort((p, q) => Math.hypot(p.x - s.x, p.z - s.z) - Math.hypot(q.x - s.x, q.z - s.z))[0];
      const to = foe || m.home;
      fly(s, c, to, foe ? Math.max(700, foe.y) : 1800);
      c.throttle = 0.85;
      const nose = rot(s.q, 0, 0, -1);
      const near = foe && ((foe.x - s.x) * nose[0] + (foe.z - s.z) * nose[2]) / Math.hypot(foe.x - s.x, foe.z - s.z) > 0.96;
      const shoot = near && a.lock && t > next && a.ammo.missiles > 0;
      if (shoot) next = t + 6;
      m.act = { gun: Boolean(near), missile: shoot, flare: Boolean(a.warn && a.warn.d < 2200 && a.rand() < 0.03) };
      advance(s, c, dt, world);
      stepMission(m, s, c, dt);
      for (const b of a.bandits) {
        expect(Number.isFinite(b.x + b.y + b.z + b.bank)).toBe(true);
        if (!b.down) expect(b.y).toBeGreaterThan(T.height(b.x, b.z) + 60);
      }
      a.events.length = 0;
    }
    expect(m.arena.kills.air).toBeGreaterThanOrEqual(2);
  });
});

describe('טיסה לאירופה', () => {
  it('הדחיפה לאחור נשארת על הרחבה, בלי קפיצות, ומסתיימת על מסלול ההסעה', () => {
    const r = T.air.find((q) => q.air.id === 'llbg');
    for (const d of [1, -1]) {
      let old = null;
      for (let t = 0; t <= 1.0001; t += 0.02) {
        const p = pushPath(r, layout(r).gates[3], planeById('liner'), d, t);
        expect(pavedAt(T.air, p.x, p.z), `${d} ${t}`).toBeGreaterThan(0);
        if (old) {
          expect(Math.hypot(p.x - old.x, p.z - old.z)).toBeLessThan(6);
          expect(Math.abs(p.hdg - old.hdg)).toBeLessThan(14);
        }
        old = p;
      }
      // האף בסוף הדחיפה פונה אל תחילת מסלול ההסעה
      const [a, b] = taxiRoute(r, layout(r).gates[3], d);
      const go = Math.atan2(b.x - old.x, -(b.z - old.z));
      expect(Math.cos(go - (old.hdg * Math.PI) / 180), `${d}`).toBeGreaterThan(0.9);
      expect(a).toBeTruthy();
    }
  });
  for (const id of ['athens', 'rome', 'barcelona']) {
    it(`${id}: מהשער ועד עצירה ביעד, עם טייס אוטומטי`, () => {
      const def = MISSIONS.find((m) => m.id === id);
      for (const seed of [1, 4]) {
        const m = startMission(def, env('liner', seed));
        const s = newState(planeById('liner'), m.spawn);
        const c = { ...ctl0(), gear: true, throttle: 0 };
        const seen = new Set();
        const dt = 1 / 30;
        let t = 0;
        for (; t < 1100 && !m.result && !m.fail && !s.crashed; t += dt) {
          seen.add(m.phase);
          if (m.jump) {
            const j = m.jump;
            m.jump = null;
            Object.assign(s, newState(s.plane, { x: j.x, y: j.y, z: j.z, hdg: j.hdg }), { speed: j.v });
            const h = (j.hdg * Math.PI) / 180;
            s.vx = Math.sin(h) * j.v;
            s.vz = -Math.cos(h) * j.v;
          }
          const k = m.marks[0];
          c.gear = s.onGround || m.phase === 'approach';
          c.brake = false;
          if (m.phase === 'taxi' && k) {
            fly(s, c, k, s.y);
            c.pitch = 0;
            c.throttle = s.speed < 9 ? 0.25 : 0.05;
            c.brake = s.speed > 12 || (Math.hypot(k.x - s.x, k.z - s.z) < 60 && s.speed > 6);
          } else if (m.phase === 'takeoff') {
            c.throttle = 1;
            const p = m.route.at(-1);
            fly(s, c, { x: p.x + Math.sin(((m.r.hdg + (m.dir > 0 ? 0 : 180)) * Math.PI) / 180) * 9000, z: p.z - Math.cos(((m.r.hdg + (m.dir > 0 ? 0 : 180)) * Math.PI) / 180) * 9000 }, 900);
            c.pitch = s.speed > s.plane.vRot ? 0.4 : 0;
          } else if (m.phase === 'climb' || m.phase === 'storm') {
            if (k) fly(s, c, k, k.y);
            c.throttle = 0.85;
          } else if (m.phase === 'approach' && k) {
            // על קו הגלישה עד 9 מטר, ואז נגיעה עדינה
            const flare = s.agl < 9;
            const [u] = toLocal(m.dest, s.x, s.z);
            fly(s, c, k, s.y);
            const vs = flare ? -1.3 : clamp(-s.speed * 0.0524 + (glide(m.dest, Math.max(0, -u - m.dest.len / 2 + 300)) + 3 - s.y) * 0.15, -9, 4);
            c.pitch = clamp((vs - s.vs) * (flare ? 0.12 : 0.05), -0.4, 0.6);
            c.throttle = flare ? 0.04 : clamp(0.32 + (s.plane.vRot * 1.15 - s.speed) * 0.04, 0.05, 1);
          } else if (m.phase === 'roll') {
            c.throttle = 0;
            c.brake = true;
            c.pitch = 0;
            c.roll = 0;
          }
          if (!m.hold) advance(s, c, dt, world);
          stepMission(m, s, c, dt);
        }
        expect(s.crashed, `${id} ${seed} ${m.phase} ${Math.round(t)}`).toBe(null);
        expect(m.result, `${id} ${seed} ${m.phase} ${m.text}`).toBeTruthy();
        for (const p of ['gate', 'push', 'taxi', 'takeoff', 'climb', 'storm', 'approach', 'roll']) expect(seen.has(p), p).toBe(true);
        expect(m.result.stars).toBeGreaterThanOrEqual(2);
      }
    });
  }
  it('דילוג מביא אל תחילת המסלול', () => {
    const m = startMission(MISSIONS.find((q) => q.id === 'athens'), env('cargo', 2));
    const s = newState(planeById('cargo'), m.spawn);
    skipMission(m, s);
    expect(m.phase).toBe('taxi');
    skipMission(m, s);
    expect(m.phase).toBe('takeoff');
    expect(pavedAt(T.air, s.x, s.z)).toBe(0);
  });
});

it('הצנחה: הסימון מדויק, ושלושה ארגזים טובים נותנים שלושה כוכבים', () => {
  const m = startMission(MISSIONS.find((q) => q.id === 'drop'), env('cargo'));
  const s = newState(planeById('cargo'), m.spawn);
  const c = ctl0();
  for (let t = 0; t < 600 && !m.result && !m.fail && !s.crashed; t += 1 / 30) {
    const k = m.marks[0];
    if (k) {
      const far = Math.hypot(k.x - s.x, k.z - s.z);
      fly(s, c, k, Math.max(k.y, world.ground(s.x, s.z).h, world.ground(s.x + s.vx * 6, s.z + s.vz * 6).h) + 260);
      c.throttle = 0.6;
      const p = pip(m, s);
      m.act = { bomb: far < 900 && Math.hypot(p.x - k.x, p.z - k.z) < 30 && !m.crates.some((q) => !q.down) };
    }
    advance(s, c, 1 / 30, world);
    stepMission(m, s, c, 1 / 30);
  }
  expect(s.crashed).toBe(null);
  expect(m.result?.stars).toBe(3);
});

it('טבעות: אפשר לעבור בכולן', () => {
  const m = startMission(MISSIONS.find((q) => q.id === 'tour'), env('light'));
  const s = newState(planeById('light'), m.spawn);
  const c = ctl0();
  for (let t = 0; t < 600 && !m.result && !m.fail && !s.crashed; t += 1 / 30) {
    const k = m.marks[0];
    if (k) fly(s, c, k, k.y);
    c.throttle = 0.6;
    advance(s, c, 1 / 30, world);
    stepMission(m, s, c, 1 / 30);
  }
  expect(s.crashed).toBe(null);
  expect(m.result?.stars).toBeGreaterThanOrEqual(2);
});
