import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { COWS, CLIP, FOLK, frameAt, readFolk } from './folk.js';
import { doorsOf, makeCrowd, personAt } from './crowd.js';
import { DWELL } from './game.js';
import { rng } from '../lib/geo.js';
import { HALF, lineOf } from './lines.js';
import { consist } from './trains.js';

const st = lineOf('coast').stations[1];
const doors = doorsOf(consist('express'));
const crowds = [1, 2, 3, 4, 5, 6].map((k) => makeCrowd(st, doors, rng(k), 34, { double: true, stay: DWELL }));

describe('האנשים על הרציף', () => {
  it('עומדים על הרציף ולא על הפסים, ולא אחד בתוך השני', () => {
    for (const list of crowds) {
      const wait = list.filter((e) => e.role !== 'out');
      expect(wait.length).toBeGreaterThan(24);
      wait.forEach((e, i) => {
        expect(e.d < -3 || e.d > 7.5, `מרחק ${e.d}`).toBe(true);
        expect(Math.abs(e.s - st.s)).toBeLessThan(HALF);
        for (const q of wait.slice(i + 1)) expect(Math.hypot(e.s - q.s, e.d - q.d)).toBeGreaterThan(0.74);
      });
    }
  });
  it('מי שעולה מגיע לדלת לפני שהיא נסגרת, ומי שיורד נשאר על הרציף', () => {
    for (const list of crowds) {
      expect(list.some((e) => e.role === 'in')).toBe(true);
      expect(list.some((e) => e.role === 'out')).toBe(true);
      for (const e of list) {
        const end = personAt(e, 60, st.stop, 60);
        if (e.role === 'in') expect(personAt(e, DWELL, st.stop, DWELL)).toBe(null);
        else expect(Math.abs(end.d)).toBeGreaterThan(2.9);
        if (e.role === 'out') expect(personAt(e, 0, st.stop, 0)).toBe(null);
      }
    }
  });
  it('הולכים ברצף, בלי קפיצות', () => {
    for (const e of crowds[0].filter((q) => q.role)) {
      let was = null;
      for (let t = 0; t < 25; t += 0.05) {
        const p = personAt(e, t, st.stop, t);
        if (p && was) expect(Math.hypot(p.s - was.s, p.d - was.d)).toBeLessThan(0.12);
        was = p;
      }
    }
  });
});

describe('הדמויות', () => {
  it.each([...FOLK, ...COWS])('%s: הקובץ שלם, והתנועות בתוך הטווח', (id) => {
    const b = readFileSync(`public/folk/${id}.bin`);
    const f = readFolk(b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength));
    expect(f.index).toHaveLength(2);
    expect(f.index[1].length).toBeLessThan(f.index[0].length);
    for (const l of f.index) expect(l.reduce((a, x) => Math.max(a, x), 0)).toBeLessThan(f.head.n);
    expect(f.pose).toHaveLength(f.frames * f.head.bones * 12);
    for (const k of Object.values(CLIP)) for (let ph = -2; ph < 3; ph += 0.13) {
      const c = f.head.clips[k];
      const [a, q, mix] = frameAt(c, ph);
      expect(Math.min(a, q)).toBeGreaterThanOrEqual(c.at);
      expect(Math.max(a, q)).toBeLessThan(c.at + c.n);
      expect(mix >= 0 && mix <= 1).toBe(true);
    }
    expect(readFileSync(`public/folk/${id}.webp`).length).toBeGreaterThan(20000);
  });
});
