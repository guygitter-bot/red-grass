import { describe, expect, it } from 'vitest';
import { GIFT_STARS, hasFx, ITEMS, MAX_GIFTS, packFx, pickGift } from './items.js';
import { affect, autopilot, LIVES, newRun, step, useGift } from './sim.js';
import { buildTrack, sample } from './track.js';
import { WORLDS } from './worlds.js';

const DT = 1 / 60;
const BAD = ['lemon', 'peel'];

describe('הפתעות על המסלול', () => {
  it.each(WORLDS.map((w) => [w.id, w]))('%s: יש מספיק, על הקרש, ותמיד יש איפה לעקוף', (_, w) => {
    for (const l of [0, 2, 4]) {
      for (const seed of [0, 1, 7]) {
        const t = buildTrack(w, l, seed);
        expect(buildTrack(w, l, seed).items).toEqual(t.items);
        expect(t.items.filter((o) => ITEMS[o.kind].good).length).toBeGreaterThan(5);
        for (const o of t.items) {
          const p = sample(t, o.s);
          expect(p.solid).toBe(true);
          expect(Math.abs(o.d)).toBeLessThan(p.w / 2);
          if (BAD.includes(o.kind)) expect(p.w / 2 + Math.abs(o.d) - 0.3).toBeGreaterThan(0.75);
        }
      }
    }
  });
  // השפעה חדשה כל שנייה וחצי בכל מקום במסלול: על מקפצה, בעיקול, בקטע צר
  it.each(['chili', 'donut', 'bubble', 'magnet', 'lemon', 'peel', 'zap', 'ink'])('%s לא מפיל אף פעם מהמסלול', (kind) => {
    for (const w of WORLDS) {
      for (const [l, seed] of [[0, 0], [2, 3], [4, 0]]) {
        const t = buildTrack(w, l, seed);
        const st = newRun(t);
        const falls = [];
        let n = 0;
        for (let i = 0; i < 60 * 400 && st.phase !== 'done'; i++) {
          if (i % 90 === l * 7) affect(st, kind);
          const go = autopilot(st, t, DT);
          if (st.fx.turbo) Object.assign(go, { gas: 1, brake: 0 });
          step(st, t, go, DT);
          for (const e of st.events) {
            if (e === 'fall' || e === 'save') falls.push([w.id, l, st.s]);
            if (e === kind) n += 1;
          }
          st.events.length = 0;
        }
        expect(falls).toEqual([]);
        expect(st.phase).toBe('done');
        expect(n).toBeGreaterThan(5);
      }
    }
  });
});

describe('מה כל הפתעה עושה', () => {
  const t = buildTrack(WORLDS[1], 0);
  const run = (kind, gas = 1) => {
    const st = newRun(t);
    const flat = { ...t, items: [], obstacles: [], avoid: [] };
    st.v = 8;
    if (kind) affect(st, kind);
    let max = 0;
    for (let i = 0; i < 60; i++) {
      step(st, flat, { gas, move: -st.target }, DT);
      max = Math.max(max, st.v);
    }
    return { st, max };
  };
  it('פלפל מאיץ, לימון מאט, קליפה מאטה', () => {
    expect(run('chili').st.s).toBeGreaterThan(run().st.s + 1);
    expect(run('lemon').st.s).toBeLessThan(run().st.s - 1.5);
    expect(run('peel').st.s).toBeLessThan(run().st.s - 1.5);
  });
  it('בועה מגינה מדברים רעים, ומצילה מנפילה אחת בלי לאבד לב', () => {
    const st = newRun(t);
    affect(st, 'bubble');
    expect(affect(st, 'lemon')).toBe(false);
    expect(st.fx.tiny || 0).toBe(0);
    st.v = 9;
    for (let i = 0; i < 200 && !st.events.includes('respawn'); i++) step(st, t, { gas: 1, dir: 1 }, DT);
    expect(st.events).toContain('save');
    expect(st.lives).toBe(LIVES);
    expect(st.falls).toBe(0);
    expect(st.fx.bubble).toBe(0);
  });
  it('ענק מעיף מכשולים', () => {
    const o = t.obstacles.find((x) => x.type === 'block');
    const st = newRun(t, { s: o.s - 3, d: o.d });
    affect(st, 'donut');
    st.v = 8;
    for (let i = 0; i < 40; i++) step(st, t, { gas: 1, move: o.d - st.target }, DT);
    expect(st.smashed.has(o)).toBe(true);
    expect(st.bumps).toBe(0);
  });
  it('כוכבים ממלאים מד ונותנים מתנה, ובכפתור משתמשים בה', () => {
    const st = newRun(t);
    const flat = { ...t, items: [] };
    let gifts = 0;
    for (let i = 0; i < 60 * 200 && st.phase !== 'done'; i++) {
      step(st, flat, autopilot(st, flat, DT), DT);
      gifts += st.events.filter((e) => e === 'gift').length;
      st.events.length = 0;
      expect(st.gifts.length).toBeLessThanOrEqual(MAX_GIFTS);
      if (st.gifts.length === MAX_GIFTS) expect(useGift(st)).toBeTruthy();
    }
    expect(gifts).toBeGreaterThanOrEqual(Math.floor((t.coins.length * 0.9) / GIFT_STARS) - 1);
    expect(useGift(newRun(t))).toBe(null);
  });
  it('מוביל המרוץ לא מקבל ברק, והאחרון לא מקבל הגנה', () => {
    for (let i = 0; i < 40; i++) {
      expect(['zap', 'ink']).not.toContain(pickGift(i / 40, { race: true, rank: 0 }));
      expect(['peel', 'bubble', 'heart']).not.toContain(pickGift(i / 40, { race: true, rank: 1 }));
      expect(ITEMS[pickGift(i / 40, { lives: 5 })].rude).toBeFalsy();
      expect(pickGift(i / 40, { lives: 5 })).not.toBe('heart');
    }
  });
  it('ההשפעות נשלחות ליריבים כמספר אחד', () => {
    const bits = packFx({ turbo: 1, tiny: 0.2, flip: 0 });
    expect([hasFx(bits, 'turbo'), hasFx(bits, 'tiny'), hasFx(bits, 'flip'), hasFx(bits, 'ink')]).toEqual([true, true, false, false]);
  });
});
