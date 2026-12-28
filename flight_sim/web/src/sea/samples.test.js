import { readFileSync, readdirSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { GULLS, LOOPS, SHOTS, engineRate, gullGap, mix } from './samples.js';

const at = (o = {}, b = {}) => ({ H: null, storm: 0, sea: { h: 0.8 }, ...o, b: { z: 60, u: 0, aw: 6, eng: 0, hoist: 0, luff: 0, rpm: 900, ...b } });

describe('קולות הים', () => {
  it('לכל קול יש הקלטה, ואין קבצים מיותרים', () => {
    const files = readdirSync('public/snd').filter((f) => f.endsWith('.mp3')).sort();
    expect(files).toEqual([...Object.keys(LOOPS), ...SHOTS].map((n) => `${n}.mp3`).sort());
    expect(files.reduce((s, f) => s + readFileSync(`public/snd/${f}`).length, 0)).toBeLessThan(2e6);
  });
  it('המעגן נשמע אחרת מהים הפתוח', () => {
    const port = mix(at({ H: {}, sea: { h: 0.2 } }));
    const open = mix(at());
    expect(port.dock).toBeGreaterThan(0.8);
    expect(open.dock + open.rig).toBe(0);
    expect(open.sea).toBeGreaterThan(port.sea);
  });
  it('בסערה הגלים, הרוח והגשם חזקים, והמפרשים בלי מנוע', () => {
    const s = mix(at({ storm: 1, sea: { h: 3 } }, { aw: 17, hoist: 1 }));
    const c = mix(at());
    expect(s.surf).toBeGreaterThan(c.surf + 0.8);
    expect(s.wind).toBeGreaterThan(c.wind * 2);
    expect(s.rain).toBe(1);
    expect(s.engine).toBe(0);
    expect(c.engine).toBeGreaterThan(0);
  });
  it('תמיד עוצמות תקינות', () => {
    for (const g of [at({}, { z: -50, aw: 0 }), at({ H: {}, sea: { h: 9 }, storm: 1 }, { aw: 60, u: -9, eng: -1, hoist: 1, luff: 1 })]) {
      for (const [n, v] of Object.entries(mix(g))) expect(v >= 0 && v < 1.6, `${n} ${v}`).toBe(true);
    }
    expect(engineRate(2600)).toBeGreaterThan(engineRate(900));
  });
  it('שחפים: הרבה במעגן, מעט בים, ובסערה אין', () => {
    expect(GULLS.length).toBeGreaterThan(4);
    expect(gullGap(at({ H: {} }), false, 1)).toBeLessThan(gullGap(at(), false, 0));
    expect(gullGap(at(), true, 0)).toBeGreaterThan(gullGap(at(), false, 1));
    expect(gullGap(at({ storm: 1 }), false)).toBe(null);
  });
});
