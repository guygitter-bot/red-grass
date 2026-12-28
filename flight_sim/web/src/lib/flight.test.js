import { describe, expect, it } from 'vitest';
import { advance, angles, fromAngles, newState } from './flight.js';
import { PLANES, planeById } from './planes.js';

const flat = { ground: () => ({ h: 0, runway: true, flat: true, water: false }), hit: () => null };
const ctl = (o = {}) => ({ pitch: 0, roll: 0, yaw: 0, throttle: 0.62, ab: false, brake: false, gear: false, assist: true, ...o });
const run = (s, c, sec, fps = 60, w = flat) => {
  for (let i = 0; i < sec * fps && !s.crashed; i += 1) advance(s, typeof c === 'function' ? c(s, i / fps) : c, 1 / fps, w);
  return s;
};
const air = (id, y = 1500) => newState(planeById(id), { x: 0, y, z: 0, hdg: 90 });

describe('פיזיקת הטיסה', () => {
  it('זוויות הלוך ושוב', () => {
    const a = angles(fromAngles(1.2, 0.3, -0.4));
    expect([a.hdg, a.pitch, a.bank].map((v) => +v.toFixed(4))).toEqual([1.2, 0.3, -0.4]);
  });
  for (const p of PLANES.filter((q) => !q.heli)) {
    it(`${p.name}: מקל באמצע שומר גובה, בכל קצב תמונות`, () => {
      const ys = [20, 60, 144].map((fps) => run(air(p.id), ctl(), 40, fps).y);
      for (const y of ys) expect(Math.abs(y - 1500)).toBeLessThan(170);
      expect(Math.max(...ys) - Math.min(...ys)).toBeLessThan(25);
    });
    it(`${p.name}: פונה לכיוון המקל ומטפס כשמושכים`, () => {
      const s = run(air(p.id), ctl({ roll: 0.7 }), 6);
      expect(angles(s.q).bank).toBeGreaterThan(0.2);
      const d = angles(s.q).hdg - Math.PI / 2;
      expect(d).toBeGreaterThan(0.03);
      const t = run(air(p.id), ctl({ roll: -0.7 }), 6);
      expect(angles(t.q).hdg - Math.PI / 2).toBeLessThan(-0.03);
      expect(run(air(p.id), ctl({ pitch: 0.4, throttle: 1 }), 5).y).toBeGreaterThan(1530);
    });
    it(`${p.name}: ממריא מהמסלול`, () => {
      const s = newState(p, { x: 0, y: 0, z: 0, hdg: 90, ground: true });
      run(s, (q) => ctl({ throttle: 1, gear: true, pitch: q.speed > p.vRot ? 0.5 : 0 }), 60);
      expect(s.crashed).toBe(null);
      expect(s.y).toBeGreaterThan(60);
    });
    it(`${p.name}: מרחק ההמראה מתאים למסלול`, () => {
      const s = newState(p, { x: 0, y: 0, z: 0, hdg: 90, ground: true });
      for (let i = 0; i < 6000 && s.agl < 12; i += 1) advance(s, ctl({ throttle: 1, gear: true, pitch: s.speed > p.vRot ? 0.5 : 0 }), 1 / 60, flat);
      expect(s.x).toBeLessThan(p.short ? 1350 : 2300);
    });
    it(`${p.name}: לא נשבר בקלט קיצוני`, () => {
      let k = 0;
      const s = run(air(p.id, 6000), () => ctl({ pitch: Math.sin(k += 0.03), roll: Math.cos(k * 1.7), yaw: Math.sin(k * 3), throttle: 1, ab: true, assist: false }), 40);
      for (const v of [s.x, s.y, s.z, s.speed, ...s.q]) expect(Number.isFinite(v)).toBe(true);
      expect(Math.hypot(...s.q)).toBeCloseTo(1, 3);
    });
  }
  it('מטוס קרב מגיע ל-900 קמ"ש, המטוס הקל לא', () => {
    expect(run(air('fighter1'), ctl({ throttle: 1 }), 60).speed * 3.6).toBeGreaterThan(900);
    expect(run(air('fighter2'), ctl({ throttle: 1, ab: true }), 60).speed * 3.6).toBeGreaterThan(1150);
    expect(run(air('light'), ctl({ throttle: 1 }), 60).speed * 3.6).toBeLessThan(290);
    expect(run(air('liner'), ctl({ throttle: 1 }), 90).speed * 3.6).toBeGreaterThan(650);
  });
  it('בלי מנוע ועם אף למעלה – מזדקר ומאבד גובה', () => {
    let st = false;
    let top = 0;
    const s = run(air('light'), (q) => {
      st ||= q.stall;
      top = Math.max(top, q.y);
      return ctl({ throttle: 0, pitch: 0.6 });
    }, 40);
    expect(st).toBe(true);
    expect(top - s.y).toBeGreaterThan(80);
  });
  it('נחיתה רכה מצליחה, בלי גלגלים או במים – לא', () => {
    const land = (gear, w = flat) => {
      const s = newState(planeById('light'), { x: 0, y: 14, z: 0, hdg: 90 });
      s.vx = 36;
      return run(s, (q) => ctl({ throttle: 0.18, gear, pitch: q.agl < 5 ? 0.12 : 0 }), 60, 60, w);
    };
    expect(land(true).landed).toBe(true);
    const f = newState(planeById('fighter1'), { x: 0, y: 20, z: 0, hdg: 90 });
    f.vy = -9;
    expect(run(f, ctl({ throttle: 0, pitch: -0.2 }), 20).crashed).toBe('ground');
    expect(land(true, { ...flat, ground: () => ({ h: 0, water: true }) }).crashed).toBe('water');
  });
});
