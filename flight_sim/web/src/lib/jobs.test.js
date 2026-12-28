// המסוקים, הסיפון, הריסוס, הכיבוי, הטנקים והספינות – עם טייס אוטומטי שמסיים כל משימה
import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { advance, angles, newState } from './flight.js';
import { clamp, rng } from './geo.js';
import { PLANES, planeById } from './planes.js';
import { decode, Terrain } from './terrain.js';
import { newArena, stepArena } from './combat.js';
import { DECK, deckGround, deckHit, deckSpot, ISLAND, newDeck, SPOTS } from './deck.js';
import { missionById, pip, startMission, stepMission } from './missions.js';
import { FIELD, laneEnd, guide } from './spray.js';

const dir = new URL('../../public/world/', import.meta.url);
const meta = JSON.parse(readFileSync(new URL('world.json', dir)));
const load = (m) => decode(new Uint8Array(gunzipSync(readFileSync(new URL(`${m.id}.bin`, dir)))), m);
const T = new Terrain(load(meta.base), meta.patches.map(load));
const flat = { ground: () => ({ h: 0, runway: false, flat: true, water: false }), hit: () => null };
const ctl = (o = {}) => ({ pitch: 0, roll: 0, yaw: 0, throttle: 0.5, ab: false, brake: false, gear: true, assist: true, solid: true, ...o });
const run = (s, c, sec, w = flat, fps = 60) => {
  for (let i = 0; i < sec * fps && !s.crashed; i += 1) advance(s, typeof c === 'function' ? c(s) : c, 1 / fps, w);
  return s;
};
const wrap = (a) => Math.atan2(Math.sin(a), Math.cos(a));
const side = (s, to) => wrap(Math.atan2(to.x - s.x, -(to.z - s.z)) - angles(s.q).hdg);
const start = (id, seed = 1) => {
  const def = missionById(id);
  const plane = planeById(def.planes[0]);
  const m = startMission(def, { plane, ground: (x, z) => T.height(x, z), shore: (x, z) => T.shore(x, z), air: T.air, seed });
  const world = {
    ground: (x, z) => deckGround(m.deck, x, z) || { h: T.height(x, z), water: T.shore(x, z) < 0, flat: true, runway: false },
    hit: (x, y, z) => deckHit(m.deck, x, y, z),
  };
  return { m, world, s: newState(plane, m.spawn) };
};

describe('מסוקים', () => {
  for (const p of PLANES.filter((q) => q.heli)) {
    const air = (o) => newState(p, { x: 0, y: 200, z: 0, hdg: 0, ...o });
    it(`${p.name}: בלי לגעת בכלום שומר גובה, כיוון ומהירות`, () => {
      const s = run(air(), ctl(), 30);
      expect(Math.abs(s.y - 200)).toBeLessThan(2);
      expect(s.speed).toBeGreaterThan(40);
      expect(Math.abs(s.x)).toBeLessThan(2);
    });
    it(`${p.name}: עוצר לריחוף, מסתובב במקום, ומאיץ קדימה כשדוחפים את המקל`, () => {
      const s = run(air(), ctl({ brake: true }), 12);
      expect(s.speed).toBeLessThan(0.6);
      const { x, z } = s;
      run(s, ctl({ roll: 1 }), 2);
      expect(wrap(angles(s.q).hdg)).toBeGreaterThan(1.2);
      expect(Math.hypot(s.x - x, s.z - z)).toBeLessThan(4);
      run(s, ctl({ pitch: 1 }), 14);
      expect(s.speed).toBeGreaterThan(p.vMax * 0.9);
      expect(angles(s.q).pitch).toBeLessThan(-0.05);
      run(s, ctl({ pitch: -1 }), 12);
      expect(Math.hypot(s.vx, s.vz)).toBeLessThan(12);
    });
    it(`${p.name}: ידית למטה עד הסוף = נחיתה רכה, וידית למעלה ממריאה`, () => {
      const s = run(air({ y: 60 }), ctl({ brake: true }), 10);
      run(s, ctl({ throttle: 0 }), 40);
      expect(s.crashed).toBe(null);
      expect(s.onGround).toBe(true);
      expect(s.landed).toBe(true);
      run(s, ctl(), 3);
      expect(s.onGround).toBe(true);
      run(s, ctl({ throttle: 1 }), 5);
      expect(s.agl).toBeGreaterThan(20);
    });
    it(`${p.name}: עולה לבד מעל גבעה, ומתרסק במים`, () => {
      const hill = { ...flat, ground: (x, z) => ({ h: 150 * Math.exp(-(((z + 1500) / 500) ** 2)), water: false, flat: true }) };
      expect(run(air({ y: 40 }), ctl({ pitch: 1 }), 50, hill).crashed).toBe(null);
      const s = run(air({ y: 30 }), ctl({ throttle: 0, brake: true }), 40, { ...flat, ground: () => ({ h: 0, water: true }) });
      expect(s.crashed).toBe('water');
    });
    it(`${p.name}: לא נשבר בקלט קיצוני`, () => {
      let k = 0;
      const s = run(air({ y: 900 }), () => ctl({ pitch: Math.sin(k += 0.05), roll: Math.cos(k * 1.7), yaw: Math.sin(k * 3), throttle: 0.5 + 0.5 * Math.sin(k * 0.7) }), 40);
      for (const v of [s.x, s.y, s.z, s.speed, ...s.q]) expect(Number.isFinite(v)).toBe(true);
    });
  }
  it('סיפון: קרקע רק מעל האונייה, המגדל חוסם, ועיגולי הנחיתה פנויים', () => {
    const d = newDeck(1000, -500, 350);
    for (const u of SPOTS) {
      const p = deckSpot(d, u);
      expect(deckGround(d, p.x, p.z)).toMatchObject({ h: DECK.y, water: false, deck: true });
      expect(deckHit(d, p.x, DECK.y + 3, p.z, 2.6)).toBe(null);
    }
    const i = deckSpot(d, ISLAND[0], ISLAND[1]);
    expect(deckHit(d, i.x, DECK.y + 5, i.z)).toBe('building');
    expect(deckGround(d, 1000, -380)).toBe(null);
    expect(deckGround(null, 0, 0)).toBe(null);
  });
  it('כניסה מהצד לתוך גוף האונייה היא התנגשות, לא נחיתה', () => {
    const d = newDeck(0, 0, 0);
    const s = newState(planeById('navy'), { x: 60, y: 8, z: 0, hdg: 270 });
    s.vx = -10;
    s.want = 10;
    s.vz = 0;
    run(s, ctl({ assist: false }), 10, { ground: (x, z) => deckGround(d, x, z) || { h: 0, water: true }, hit: () => null });
    expect(s.crashed).toBeTruthy();
    expect(s.why).toBe('hull');
  });
});

describe('נשק של מסוק', () => {
  const arena = (units, o = {}) => newArena({ units, ground: () => 0, rand: rng(4), heli: true, ...o });
  const me = (y = 60) => Object.assign(newState(planeById('gunship'), { x: 0, y, z: 0, hdg: 0 }), { vx: 0, vz: 0, speed: 0 });
  it('טיל פוגע בטנק נוסע', () => {
    const a = arena([{ kind: 'armor', x: 0, y: 0, z: -2000, r: 13, goal: true, loop: { x: -500, z: -2000, r: 500, a: 0, w: 0.016 } }]);
    const s = me();
    stepArena(a, s, {}, 0.02);
    expect(a.lock).toBe('u0');
    stepArena(a, s, { missile: true }, 0.02);
    for (let t = 0; t < 14; t += 0.02) stepArena(a, s, {}, 0.02);
    expect(a.kills.ground).toBe(1);
  });
  it('רקטות והתותח מסיימים טנק', () => {
    for (const act of [{ bomb: true }, { gun: true }]) {
      const a = arena([{ kind: 'armor', x: 150, y: 0, z: -900, r: 13, goal: true }]);
      const s = me();
      for (let t = 0; t < 25 && !a.kills.ground; t += 0.02) stepArena(a, s, act.gun ? act : { bomb: Math.round(t * 50) % 40 === 5 }, 0.02);
      expect(a.kills.ground, JSON.stringify(act)).toBe(1);
    }
  });
  it('תותח נ״מ פוגע במי שמרחף במקום, פחות במי שזז, ובכלל לא מאחורי גבעה', () => {
    const hurt = (v, hill) => {
      let n = 0;
      for (const k of [1, 2, 3, 4]) {
        const a = arena([{ kind: 'flak', x: 0, y: 0, z: -1200, r: 13 }], { rand: rng(k), ground: hill ? (x, z) => (Math.abs(z + 600) < 200 ? 200 : 0) : () => 0 });
        const s = me();
        for (let t = 0; t < 30; t += 0.02) stepArena(a, Object.assign(s, { vx: v }), {}, 0.02);
        n += 100 - a.hp;
      }
      return n;
    };
    expect(hurt(0)).toBeGreaterThan(40);
    expect(hurt(65)).toBeLessThan(hurt(0) * 0.8);
    expect(hurt(0, true)).toBe(0);
  });
});

/** טייס מסוק: פונה אל המטרה, שומר מרחק, ויורה */
function hunt(id, seed) {
  const { m, world, s } = start(id, seed);
  const c = ctl();
  const dt = 1 / 30;
  let next = 0;
  let t = 0;
  for (; t < 900 && !m.result && !m.fail && !s.crashed; t += dt) {
    const a = m.arena;
    const foe = m.phase === 'attack' ? a.units.filter((u) => u.goal && !u.dead).sort((p, q) => Math.hypot(p.x - s.x, p.z - s.z) - Math.hypot(q.x - s.x, q.z - s.z))[0] : null;
    c.brake = false;
    c.pitch = 0;
    if (foe) {
      const d = Math.hypot(foe.x - s.x, foe.z - s.z);
      const e = side(s, foe);
      c.roll = clamp(e * 1.6, -1, 1);
      const want = Math.abs(e) > 0.8 ? 15 : d > 2600 ? 60 : d > 900 ? 25 : 0;
      c.pitch = clamp((want - s.want) * 0.15, -1, 1);
      const y = world.ground(s.x, s.z).h + 48;
      c.throttle = clamp(0.5 + (y - s.y) * 0.03, 0, 1);
      const lock = a.lock && Math.abs(e) < 0.4;
      m.act = { gun: d < 1400 && lock, missile: lock && t > next && d < 3800, bomb: lock && t > next - 1 && d < 1800, flare: Boolean(a.warn && a.warn.d < 1200 && a.rand() < 0.04) };
      if (m.act.missile) next = t + 5;
    } else if (m.deck) {
      const to = deckSpot(m.deck, SPOTS[0]);
      const d = Math.hypot(to.x - s.x, to.z - s.z);
      c.roll = d > 6 ? clamp(side(s, to) * 1.6, -1, 1) : 0;
      const want = d < 4 ? 0 : Math.min(60, d * 0.13);
      c.pitch = clamp((want - s.want) * 0.3, -1, 1);
      c.brake = d < 4;
      c.throttle = d < 4 ? 0.1 : clamp(0.5 + ((d > 300 ? 55 : 32) - s.y) * 0.04, 0, 1);
    } else {
      c.roll = clamp(side(s, m.home) * 1.6, -1, 1);
      c.pitch = clamp((60 - s.want) * 0.2, -1, 1);
      c.throttle = clamp(0.5 + (world.ground(s.x, s.z).h + 60 - s.y) * 0.03, 0, 1);
    }
    advance(s, c, dt, world);
    stepMission(m, s, c, dt);
    m.arena.events.length = 0;
  }
  return { m, s, t };
}
describe('המשימות החדשות, מההתחלה עד הסוף', () => {
  for (const id of ['tanks', 'ships']) {
    it(id, () => {
      const all = [1, 2, 3, 4].map((k) => hunt(id, k));
      for (const { s } of all) expect(s.crashed).toBe(null);
      const won = all.filter((q) => q.m.result);
      console.log(id, all.map((q) => [q.m.phase, q.m.fail, Math.round(q.t), Math.round(q.m.arena.hp), q.m.result?.stars, q.m.arena.ammo.missiles, q.m.arena.ammo.bombs, q.m.arena.ammo.shells].join(' ')));
      expect(won.length).toBeGreaterThanOrEqual(3);
      for (const q of won) expect(q.t).toBeGreaterThan(60);
    });
  }
  it('ריסוס: שני מעברים בכל שדה', () => {
    const { m, world, s } = start('spray');
    const c = ctl({ throttle: 0.6, low: true });
    let t = 0;
    const half = FIELD.len / 2;
    for (; t < 900 && !m.result && !m.fail && !s.crashed; t += 1 / 30) {
      const n = guide(m, s);
      if (n) {
        // מכוונים לנקודה על קו הפס, לפנינו; אם עברנו את הכניסה – מתרחקים קודם
        const to = laneEnd(n.f, n.lane, n.dir * (n.on || n.in ? n.go + 220 : -half - 800));
        c.roll = clamp(side(s, to) * 1.7, -1, 1);
        const near = n.on || (n.in && n.go > -half - 500);
        const y = Math.max(world.ground(s.x, s.z).h, world.ground(s.x + s.vx * 2, s.z + s.vz * 2).h) + (near ? 14 : 40);
        c.pitch = clamp((clamp((y - s.y) * 0.4, -5, 8) - s.vs) * 0.06, -0.5, 0.6);
        m.act = { gun: n.on };
      }
      advance(s, c, 1 / 30, world);
      stepMission(m, s, c, 1 / 30);
    }
    console.log('spray', Math.round(t), m.result?.lines, m.tank, s.crashed, s.why);
    expect(s.crashed).toBe(null);
    expect(m.result?.stars).toBeGreaterThanOrEqual(2);
  });
  it('כיבוי: מטילים, שואבים מהכינרת, וחוזרים', () => {
    const { m, world, s } = start('fire');
    const c = ctl({ throttle: 0.7, gear: false, low: true });
    let t = 0;
    let scooped = 0;
    let away = 0;
    for (; t < 1500 && !m.result && !m.fail && !s.crashed; t += 1 / 30) {
      const k = m.marks.reduce((a, b) => (!a || (b.kind === a.kind && Math.hypot(b.x - s.x, b.z - s.z) < Math.hypot(a.x - s.x, a.z - s.z)) ? b : a), null);
      const full = m.ready && m.water > 0.25;
      const g = world.ground;
      const wet = [0, 3, 6, 9].every((q) => g(s.x + s.vx * q, s.z + s.vz * q).water);
      let to = full ? k : m.lake;
      if (!full && wet) to = { x: s.x + s.vx * 50, z: s.z + s.vz * 50 };
      if (full && Math.hypot(to.x - s.x, to.z - s.z) < 1300 && Math.abs(side(s, to)) > 0.7) away = t + 16;
      if (t < away) to = { x: s.x + s.vx * 50, z: s.z + s.vz * 50 };
      c.roll = clamp(side(s, to) * 1.5, -0.8, 0.8);
      const top = Math.max(...[0, 3, 6, 9, 13].map((q) => g(s.x + s.vx * q, s.z + s.vz * q).h));
      const y = !full && m.water < 1 && wet ? -210 : top + 130;
      c.pitch = clamp((clamp((y - s.y) * 0.15, wet && s.agl < 30 ? -2.5 : -9, 11) - s.vs) * 0.06, -0.5, 0.9);
      c.throttle = s.agl < 40 ? 0.75 : 0.85;
      const p = pip(m, s);
      m.act = { bomb: Boolean(full && p && Math.hypot(p.x - to.x, p.z - to.z) < 40) };
      advance(s, c, 1 / 30, world);
      stepMission(m, s, c, 1 / 30);
      if (m.scoop) scooped += 1 / 30;
    }
    console.log('fire', Math.round(t), m.result?.lines, m.loads, Math.round(scooped), s.crashed, s.why, m.text, m.fires.map((f) => f.heat.toFixed(2)));
    expect(s.crashed).toBe(null);
    expect(scooped).toBeGreaterThan(5);
    expect(m.result?.stars).toBeGreaterThanOrEqual(2);
  });
});
