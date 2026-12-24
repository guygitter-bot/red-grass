import { describe, expect, it } from 'vitest';
import sprites from '../data/sprites.json';
import { COLOR_IDS, CUPS, TRAIL_IDS, LEVELS as RACE_LEVELS, WORLD_IDS } from '../../../api/model.js';
import { COLORS, PRESENT_STARS, TRAILS_LIST, waitingPresents, withPresent, isOpen, nextLevel, safeProgress, totalStars, withResult } from './progress.js';
import { makeWatch, pickTier, pixelRatio, TIERS } from './quality.js';
import { autopilot, LIVES, newRun, starsFor, step } from './sim.js';
import { rankOf, Trail } from './rivals.js';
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
  it.each(all)('מסלול %#: גם לאט מאוד וגם עם גז מלא עוברים כל מקפצה', (w, l) => {
    const t = buildTrack(w, l);
    const time = {};
    for (const pace of [0.35, 1, 'fast']) {
      const { st, log } = drive(t, (s) => autopilot(s, t, 1 / 60, pace), 500);
      expect(log.filter(([e]) => e === 'fall')).toEqual([]);
      expect(st.phase).toBe('done');
      time[pace] = st.time;
    }
    expect(time.fast).toBeLessThan(time[1] * 0.93);
  });
  it('בלי גז לא זזים, הבלם עוצר, ובמרוץ הלבבות לא נגמרים', () => {
    const t = buildTrack(WORLDS[1], 0);
    expect(drive(t, () => ({}), 5).st.s).toBeCloseTo(2, 1);
    const st = newRun(t);
    for (let i = 0; i < 60; i++) step(st, t, { gas: 1 }, 1 / 60);
    expect(st.v).toBeGreaterThan(5);
    for (let i = 0; i < 60; i++) step(st, t, { brake: 1 }, 1 / 60);
    expect(st.v).toBe(0);
    const r = newRun(t, { race: true });
    for (let i = 0; i < 60 * 300; i++) step(r, t, { gas: 1 }, 1 / 60);
    expect(r.falls).toBeGreaterThan(2);
    expect(r.lives).toBe(LIVES);
    expect(r.phase).not.toBe('over');
  });
  it('בלי לגעת בהגה נופלים, ואחרי שהלבבות נגמרים – סוף', () => {
    const t = buildTrack(WORLDS[0], 1);
    const { st } = drive(t, () => ({ gas: 1 }));
    expect(st.phase).toBe('over');
    expect(st.falls).toBe(LIVES);
    expect(starsFor(st, t)).toBe(0);
  });
});

describe('מרוץ מול אחרים', () => {
  it('השרת והאפליקציה מסכימים על עולמות, שלבים וצבעים', () => {
    expect(WORLD_IDS).toEqual(WORLDS.map((w) => w.id));
    expect(RACE_LEVELS).toBe(LEVELS);
    expect([...COLOR_IDS].sort()).toEqual(COLORS.map((c) => c.id).sort());
    expect(TRAIL_IDS).toEqual(TRAILS_LIST.map((t) => t.id));
    expect(CUPS.at(-1)).toBe(WORLDS.length);
  });
  it('מכונית אחרת לא יכולה לדחוף מעבר לשפה', () => {
    const t = buildTrack(WORLDS[1], 0);
    const st = newRun(t, { race: true });
    for (let i = 0; i < 300; i++) step(st, t, { push: 5 }, 1 / 60);
    expect(st.falls).toBe(0);
    expect(Math.abs(st.d)).toBeLessThan(sample(t, st.s).w / 2);
  });
  it('תנועת היריבים חלקה גם כשהודעות מתעכבות', () => {
    const r = new Trail([4, 0, 1, 0, 0, 0, 0]);
    expect(r.at(1e6)[0]).toBe(4);
    for (let i = 0; i < 9; i++) r.add([10 + i, 0, 1, 8, 0, 0, 5], 1000 + i * 125);
    expect(r.at(1000 + 180 + 62.5)[0]).toBeCloseTo(10.5);
    expect(r.at(1000 + 180 + 62.5)[6]).toBe(5);
    expect(r.at(2000 + 180 + 100)[0]).toBeCloseTo(18.8);
    expect(r.at(9000)[0]).toBeLessThan(21);
    expect(rankOf(10, [12, 5, 11])).toBe(3);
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
  it('כל 200 כוכבי זהב נותנים מתנה, עד שנגמרו', () => {
    let p = safeProgress({ coins: PRESENT_STARS * 2 + 5, trail: 'rainbow' });
    expect(p.trail).toBe('none');
    expect(waitingPresents(p)).toBe(2);
    p = withPresent(withPresent(withPresent(p)));
    expect([p.presents, p.trail, waitingPresents(p)]).toEqual([2, 'ice', 0]);
    expect(waitingPresents(safeProgress({ coins: 1e6, presents: 99 }))).toBe(0);
  });
  it('לכל עולם יש 8 חפצים באטלס', () => {
    for (const w of WORLDS) expect(sprites[w.id]).toHaveLength(8);
  });
});

describe('איכות לפי המכשיר', () => {
  it('טלפון מתחיל קל, ואחרי קריסה – הכי קל', () => {
    expect(pickTier({ touch: true, crashed: false })).toBe(1);
    expect(pickTier({ touch: false, crashed: false })).toBe(2);
    expect(pickTier({ touch: false, crashed: true })).toBe(0);
    expect(TIERS[0].demo || TIERS[1].demo).toBe(false);
  });
  it('מסך גדול של טלפון מתקפל לא עובר את תקרת הנקודות', () => {
    for (const t of TIERS) {
      for (const [w, h] of [[755, 950], [412, 915], [1920, 1080]]) {
        const r = pixelRatio(t, w, h, 3);
        expect(w * h * r * r).toBeLessThanOrEqual(t.px * 1.01);
      }
    }
  });
  it('מכשיר איטי מאוד מוריד איכות מהר, ואם לא עוזר – עוצר', () => {
    const m = makeWatch(3);
    const said = [];
    for (let i = 0; i < 40; i++) said.push(m.add(0.6));
    expect(said.filter((x) => x === 'down')).toHaveLength(3);
    expect(said.indexOf('down')).toBeLessThan(4);
    expect(said).toContain('stop');
    const ok = makeWatch(3);
    for (let i = 0; i < 300; i++) expect(ok.add(1 / 60)).toBe(null);
  });
});
