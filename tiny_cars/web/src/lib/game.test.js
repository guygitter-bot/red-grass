import { describe, expect, it } from 'vitest';
import sprites from '../data/sprites.json';
import { isOpen, nextLevel, safeProgress, totalStars, withResult } from './progress.js';
import { autopilot, newRun, starsFor, step } from './sim.js';
import { buildTrack, sample, STEP } from './track.js';
import { LEVELS, WORLDS } from './worlds.js';

const all = WORLDS.flatMap((w) => Array.from({ length: LEVELS }, (_, l) => [w, l]));

function drive(track, control, seconds = 200, dt = 1 / 60) {
  const st = newRun(track);
  const log = [];
  for (let t = 0; t < seconds && st.phase !== 'done' && st.phase !== 'over'; t += dt) {
    step(st, track, control(st), dt);
    for (const e of st.events) log.push([e, st.s]);
    st.events.length = 0;
  }
  return { st, log };
}

describe('מסלולים', () => {
  it.each(all)('מסלול %#: רציף, מתקדם קדימה ומעל הקרקע', (w, l) => {
    const t = buildTrack(w, l);
    expect(buildTrack(w, l).pts).toEqual(t.pts);
    for (let i = 1; i < t.pts.length; i++) {
      const a = t.pts[i - 1];
      const b = t.pts[i];
      expect(Math.hypot(a.x - b.x, a.z - b.z)).toBeLessThan(STEP * 1.01);
      expect(b.z).toBeLessThan(a.z);
      expect(b.y).toBeGreaterThan(0.2);
      expect(b.y).toBeLessThan(4);
    }
    for (const c of t.coins) expect(Math.abs(c.d)).toBeLessThan(sample(t, c.s).w / 2);
  });
  it('כל שלב ארוך ומהיר מהקודם', () => {
    for (const w of WORLDS) {
      const s = Array.from({ length: LEVELS }, (_, l) => buildTrack(w, l));
      for (let i = 1; i < s.length; i++) expect(s[i].spec.speed).toBeGreaterThan(s[i - 1].spec.speed);
    }
  });
});

describe('נסיעה', () => {
  it.each(all)('מסלול %#: אפשר לסיים בלי ליפול', (w, l) => {
    for (const dt of [1 / 60, 1 / 30, 1 / 120]) {
      const t = buildTrack(w, l);
      const { st, log } = drive(t, (s) => autopilot(s, t, dt), 200, dt);
      const bad = log.filter(([e]) => ['fall', 'hit'].includes(e));
      expect(bad).toEqual([]);
      expect(st.phase).toBe('done');
      expect(starsFor(st, t)).toBe(3);
    }
  });
  it('בלי לגעת בהגה נופלים, ואחרי שלוש פעמים נגמר', () => {
    const t = buildTrack(WORLDS[0], 1);
    const { st } = drive(t, () => ({ move: 0, dir: 0 }));
    expect(st.phase).toBe('over');
    expect(st.falls).toBe(3);
    expect(starsFor(st, t)).toBe(0);
  });
});

describe('התקדמות', () => {
  it('נתונים ישנים או שבורים לא מפילים', () => {
    for (const raw of [null, 5, {}, { stars: { garden: 'x', kids: [9, -2] }, coins: 'a', world: 'zzz' }]) {
      const p = safeProgress(raw);
      expect(p.stars.garden).toHaveLength(LEVELS);
      expect(p.world).toBe('garden');
      expect(p.coins).toBe(0);
    }
  });
  it('שלב נפתח אחרי הקודם, והשיא נשמר', () => {
    let p = safeProgress(null);
    expect(isOpen(p, 'snow', 0)).toBe(true);
    expect(isOpen(p, 'snow', 1)).toBe(false);
    p = withResult(p, 'snow', 0, 3, 10);
    p = withResult(p, 'snow', 0, 1, 5);
    expect(totalStars(p)).toBe(3);
    expect(p.coins).toBe(15);
    expect(isOpen(p, 'snow', 1)).toBe(true);
    expect(nextLevel(p, 'snow')).toBe(1);
  });
  it('לכל עולם יש 8 חפצים באטלס', () => {
    for (const w of WORLDS) expect(sprites[w.id]).toHaveLength(8);
  });
});
