import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { advance, angles, fromAngles, newState, spinRoom, startSpin } from './flight.js';
import { PLANES, planeById } from './planes.js';
import { STARTS } from './places.js';
import { toXZ } from './geo.js';
import { decode, Terrain } from './terrain.js';
import { pavedAt, PAVE, toWorld } from './airport.js';
import { canLandFromHere, clearance, comingIn, finalFrom, finalSpot, helpLanding, leftLanding, lineUp, newLanding, pathY, pickRunway, stepLanding, toGo } from './landing.js';

const dir = new URL('../../public/world/', import.meta.url);
const load = (m) => decode(new Uint8Array(gunzipSync(readFileSync(new URL(`${m.id}.bin`, dir)))), m);
const meta = JSON.parse(readFileSync(new URL('world.json', dir)));
const T = new Terrain(load(meta.base), meta.patches.map(load));
const H = (x, z) => T.height(x, z);
const world = {
  ground: (x, z) => (pavedAt(T.air, x, z) >= 0 ? { h: H(x, z) + PAVE, runway: true, flat: true, water: false } : { h: H(x, z), water: T.shore(x, z) < 0, flat: false, runway: false }),
  hit: () => null,
};
const flat = { ground: () => ({ h: 0, runway: true, flat: true, water: false }), hit: () => null };
const ctl = (o = {}) => ({ pitch: 0, roll: 0, yaw: 0, throttle: 0.62, ab: false, brake: false, gear: false, assist: true, solid: true, ...o });
const put = (r, p) => {
  const j = finalSpot(r, p);
  const s = newState(p, j);
  const h = (j.hdg * Math.PI) / 180;
  return Object.assign(s, { vx: Math.sin(h) * j.v, vz: -Math.cos(h) * j.v, vy: -j.v * 0.05, speed: j.v, throttle: j.thr, gear: 1 });
};
const fly = (L, s, c, fps, storm = 0) => {
  let t = 0;
  let sink = 0;
  for (; t < 240 && !s.crashed && L.phase !== 'stop'; t += 1 / fps) {
    stepLanding(L, s, c);
    if (!s.onGround) sink = -s.vy;
    const b = storm * 0.3 * (s.onGround ? 0 : 1);
    advance(s, b ? { ...c, pitch: c.pitch + Math.sin(s.time * 1.7) * b, roll: c.roll + Math.sin(s.time * 1.1 + 4) * b * 1.3 } : c, 1 / fps, world);
  }
  return { t, sink };
};

describe('גלגול שלם', () => {
  for (const p of PLANES.filter((q) => !q.heli)) {
    it(`${p.name}: עושה 360 מעלות לשני הצדדים, ומסיים ישר ובגובה`, () => {
      for (const d of [1, -1]) for (const assist of [true, false]) for (const fps of [15, 60]) {
        const s = newState(p, { x: 0, y: 1500, z: 0, hdg: 90 });
        const c = ctl({ assist });
        for (let i = 0; i < fps; i += 1) advance(s, c, 1 / fps, flat);
        expect(startSpin(s, d)).toBe(null);
        let turned = 0;
        let was = angles(s.q).bank;
        let low = s.y;
        let upside = false;
        let t = 0;
        for (; t < 9; t += 1 / fps) {
          advance(s, c, 1 / fps, flat);
          const { bank } = angles(s.q);
          turned += Math.atan2(Math.sin(bank - was), Math.cos(bank - was));
          was = bank;
          upside ||= Math.abs(bank) > 2.9;
          low = Math.min(low, s.y);
        }
        expect(s.spin).toBe(null);
        expect(upside).toBe(true);
        expect(Math.abs(turned * d - Math.PI * 2)).toBeLessThan(0.25);
        expect(1500 - low, `${d} ${assist} ${fps}`).toBeLessThan(spinRoom(p) * 0.85);
      }
    });
  }
  for (const p of PLANES.filter((q) => !q.heli)) {
    it(`${p.name}: גם בתנאי הגרוע שעוד מותר, הגלגול לא נוגע בקרקע`, () => {
      for (const d of [1, -1]) for (const b of [0, 1, -1]) for (const vy of [0, -10]) for (const k of [1.61, 2.2]) {
        const v = p.vRot * k;
        const s = newState(p, { x: 0, y: spinRoom(p) + p.gear + 1, z: 0, hdg: 90 });
        Object.assign(s, { q: fromAngles(Math.PI / 2, 0, (b * p.bank * Math.PI) / 180), vx: v, vy, vs: vy, speed: v, agl: spinRoom(p) + 1 });
        const no = startSpin(s, d);
        if (no) continue;
        const c = ctl();
        for (let i = 0; i < 60 * 9; i += 1) advance(s, c, 1 / 60, { ground: () => ({ h: 0, water: true }), hit: () => null });
        expect(s.crashed, `${d} ${b} ${vy} ${k}`).toBe(null);
      }
    });
  }
  it('לא מתחיל על הקרקע, נמוך מדי או לאט מדי', () => {
    const p = planeById('liner');
    const s = newState(p, { x: 0, y: 1500, z: 0, hdg: 0 });
    expect(startSpin({ ...s, onGround: true }, 1)).toBe('ground');
    expect(startSpin({ ...s, agl: 90 }, 1)).toBe('low');
    expect(startSpin({ ...s, agl: 900, speed: 80 }, 1)).toBe('slow');
  });
});

describe('נחיתה', () => {
  it('מכל מקום פתיחה, כל מטוס: יש מסלול מתאים בארץ, והדרך אליו פנויה', () => {
    for (const q of STARTS) for (const p of PLANES.filter((q) => !q.heli)) {
      const [x, z] = toXZ(q.lat, q.lon);
      const r = pickRunway(T.air, newState(p, { x, y: q.alt, z, hdg: q.hdg }), H);
      expect(r.air.region).toBeUndefined();
      expect(clearance(r, H, finalFrom(p) + 400), `${q.id} ${p.id} ${r.air.id} ${r.hdg}`).toBeGreaterThan(12);
    }
  });
  for (const p of PLANES.filter((q) => !q.heli)) {
    it(`${p.name}: הטייס האוטומטי נוחת רך ועוצר על המסלול, בכל שדה`, () => {
      const seen = new Set();
      for (const q of STARTS) for (const hdg of [0, 180]) {
        const [x, z] = toXZ(q.lat, q.lon);
        const r = pickRunway(T.air, newState(p, { x, y: 900, z, hdg }), H);
        const id = `${r.air.id} ${r.hdg}`;
        if (seen.has(id)) continue;
        seen.add(id);
        for (const fps of [15, 60]) {
          const s = put(r, p);
          expect(canLandFromHere(r, s), id).toBe(true);
          const L = newLanding(r);
          const { sink, t } = fly(L, s, ctl({ gear: true, throttle: 0.35 }), fps);
          expect(s.why, id).toBe(null);
          expect(L.phase, `${id} ${Math.round(t)}`).toBe('stop');
          expect(sink, id).toBeLessThan(2.4);
          expect(L.touch.on, id).toBe(true);
          expect(toGo(r, s).go, id).toBeGreaterThan(-r.len);
          // ומשם אפשר להמריא שוב
          const g = newState(p, lineUp(T.air, s));
          const c = ctl({ throttle: 1, gear: true });
          for (let i = 0; i < 40 * 30 && g.agl < 30; i += 1) {
            c.pitch = g.speed > p.vRot ? 0.5 : 0;
            advance(g, c, 1 / 30, world);
          }
          expect(g.crashed, id).toBe(null);
          expect(g.agl, id).toBeGreaterThan(25);
        }
      }
    });
    it(`${p.name}: שחקן שיורד לבד אל המסלול, גם מהר ובלי לגעת בגלגלים, לא מתרסק`, () => {
      const r = { x: 4000, z: 0, y: 0, dx: 1, dz: 0, hdg: 90, len: 3000, w: 45, air: { name: '' } };
      for (const [k, vs, thr, off] of [[1.5, -5, 0.3, 0], [2.2, -12, 0.3, 0], [1.8, -25, 0.3, 0], [2, -8, 0.62, 0], [2, -8, 0.62, 28], [1.8, -14, 0.8, -28]]) {
        const v = p.vRot * k;
        const a = (off * Math.PI) / 180;
        const far = (v * 320) / -vs;
        const s = Object.assign(newState(p, { x: 2700 - far * Math.cos(a), y: 320, z: -far * Math.sin(a), hdg: 90 + off }), { vx: v * Math.cos(a), vz: v * Math.sin(a) });
        const c = ctl({ throttle: thr });
        for (let i = 0; i < 60 * 150 && !s.crashed && !s.onGround; i += 1) {
          helpLanding([r], s, c, true, s.agl < 150);
          c.pitch = Math.max(-0.5, Math.min(0.5, (vs - s.vs) * 0.04));
          advance(s, c, 1 / 60, flat);
        }
        expect(s.why, `${k} ${vs} ${thr} ${off}`).toBe(null);
        expect(s.onGround, `${k} ${vs}`).toBe(true);
      }
    });
  }
  for (const p of PLANES.filter((q) => !q.heli)) {
    it(`${p.name}: "ממשיכים מכאן" עובד גם מהקצה: מהר, עקום, הצידה, גבוה ונמוך`, () => {
      const air = T.air.filter((q) => !q.air.region && q.len >= (p.short ? p.vRot * 20 : 2500));
      const r = air.sort((a, b) => a.len - b.len)[0];
      let n = 0;
      for (const go of [finalFrom(p) * 0.56, finalFrom(p) * 0.8, 6000]) for (const k of [1.25, 1.4, 1.58]) for (const side of [-0.075, 0, 0.075]) for (const turn of [-0.38, 0, 0.38]) for (const up of [-0.9, 0, 0.9]) {
        const [x, z] = toWorld(r, -r.len / 2 - go, side * go);
        const y = pathY(r, go) + (up > 0 ? up * (10 + go * 0.01) : up * go * 0.02);
        const h = (r.hdg * Math.PI) / 180 + turn;
        const v = p.vRot * k;
        const s = Object.assign(newState(p, { x, y, z, hdg: (h * 180) / Math.PI }), { vx: Math.sin(h) * v, vz: -Math.cos(h) * v, speed: v, throttle: 0.5 });
        if (!canLandFromHere(r, s)) continue;
        n += 1;
        const L = newLanding(r);
        const c = ctl({ gear: true });
        fly(L, s, c, 20);
        const id = `${r.air.id} ${go} ${k} ${side} ${turn} ${up}`;
        expect(s.why, id).toBe(null);
        expect(L.touch?.on, id).toBe(true);
        expect(toGo(r, s).go, id).toBeGreaterThan(-r.len - 20);
      }
      expect(n).toBeGreaterThan(8);
    });
  }
  it('מי שעוזב את הגישה יוצא ממצב נחיתה', () => {
    const r = T.air.find((q) => q.air.id === 'llbg');
    const s = put(r, planeById('liner'));
    const L = { ...newLanding(r), auto: false };
    expect(leftLanding(L, s)).toBe(false);
    expect(leftLanding(L, { ...s, vs: 6, agl: 300 })).toBe(true);
    expect(leftLanding({ ...L, auto: true }, { ...s, vs: 6, agl: 300 })).toBe(false);
  });
  it('הטייס האוטומטי נוחת גם בטלטלות', () => {
    for (const id of ['liner', 'cargo', 'light']) {
      const p = planeById(id);
      const r = T.air.find((q) => q.air.id === 'llbg');
      const s = put(r, p);
      const L = newLanding(r);
      fly(L, s, ctl({ gear: true, throttle: 0.35 }), 30, 0.5);
      expect(s.why, id).toBe(null);
      expect(L.touch.on, id).toBe(true);
    }
  });
  it('העזרה לא מתערבת כשסתם עוברים נמוך מעל המסלול בגז', () => {
    const r = T.air.find((q) => q.air.id === 'llbg');
    const s = put(r, planeById('fighter1'));
    expect(comingIn(T.air, s, 0.3)).toBeTruthy();
    expect(comingIn(T.air, s, 0.95)).toBe(null);
    expect(comingIn(T.air, { ...s, vs: 6 }, 0.3)).toBe(null);
  });
});
