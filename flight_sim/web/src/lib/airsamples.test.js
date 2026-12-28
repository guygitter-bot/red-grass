import { existsSync, readdirSync, statSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LOOPS, SHOTS, airMix, airShot, engineOf, loopsFor } from './airsamples.js';
import { PLANES } from './planes.js';

const at = (o = {}) => ({ throttle: 0.7, speed: 120, ab: 0, crashed: false, ...o });
const sum = (m) => Object.values(m).reduce((a, [v]) => a + v, 0);

describe('קולות הטיסה', () => {
  it('לכל קול יש הקלטה, ואין קבצים מיותרים', () => {
    for (const n of [...Object.keys(LOOPS), ...SHOTS]) expect(existsSync(`public/snd/${n}.mp3`), n).toBe(true);
    const files = readdirSync('public/snd/air');
    expect(files.length).toBe([...Object.keys(LOOPS), ...SHOTS].filter((n) => n.startsWith('air/')).length);
    expect(files.reduce((s, f) => s + statSync(`public/snd/air/${f}`).size, 0)).toBeLessThan(1.5e6);
  });
  it('לכל כלי טיס מנוע משלו, וכל מה שמתנגן גם נטען', () => {
    expect(PLANES.map(engineOf)).toEqual(expect.arrayContaining(['heli', 'jet', 'piston', 'turboprop']));
    for (const p of PLANES) {
      for (const inside of [true, false]) {
        const m = airMix(p, at({ ab: 1 }), inside, 1);
        expect(Object.keys(m).filter((n) => !loopsFor(p)[n]), p.id).toEqual([]);
        for (const [v, rate] of Object.values(m)) expect(v >= 0 && v < 1.6 && rate > 0.5 && rate < 1.6).toBe(true);
      }
    }
  });
  it('יותר גז = חזק וגבוה יותר, ואחרי התרסקות המנוע שותק', () => {
    for (const p of PLANES.filter((q) => !q.heli)) {
      const n = Object.keys(loopsFor(p))[0];
      const lo = airMix(p, at({ throttle: 0.1 }), false)[n];
      const hi = airMix(p, at({ throttle: 1 }), false)[n];
      expect(hi[0]).toBeGreaterThan(lo[0]);
      expect(hi[1]).toBeGreaterThan(lo[1]);
    }
    for (const p of PLANES) expect(sum(airMix(p, at({ crashed: true, ab: 1 }), true))).toBe(0);
  });
  it('פיצוץ רחוק: חלש ומאוחר יותר', () => {
    const a = airShot('boom', 100, 0.99);
    const b = airShot('boom', 3000, 0.99);
    expect(b.far).toBeGreaterThan(a.far);
    expect(b.wait).toBeGreaterThan(a.wait);
    for (const n of ['gun', 'launch', 'sam', 'flare', 'boom', 'hurt', 'crash', 'thunder', 'touch']) expect(SHOTS).toContain(airShot(n, 500).name);
    expect(airShot('lock')).toBe(null);
  });
});
