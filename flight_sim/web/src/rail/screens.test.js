import { readFileSync, readdirSync, existsSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { LINES } from './lines.js';
import { missionById } from './missions.js';
import { newGame } from './game.js';
import { LOOPS, SHOTS, mix, rates } from './samples.js';
import { addStars, nextMission, safeRail } from './store.js';

describe('קולות הרכבת', () => {
  const at = (id, o = {}) => Object.assign(newGame(missionById(id)), o);
  it('לכל קול יש הקלטה, ואין קבצים מיותרים', () => {
    const files = readdirSync('public/snd/rail').map((f) => `rail/${f}`).sort();
    const all = [...Object.keys(LOOPS), ...SHOTS];
    expect(files).toEqual(all.filter((n) => n.startsWith('rail/')).map((n) => `${n}.mp3`).sort());
    for (const n of all) expect(existsSync(`public/snd/${n}.mp3`), n).toBe(true);
    expect(files.reduce((s, f) => s + readFileSync(`public/snd/${f}`).length, 0)).toBeLessThan(1e6);
  });
  it('כל רכבת נשמעת אחרת, ובעמידה שקט', () => {
    expect(mix(at('steam', { v: 10, pull: 1 }), true)['rail/chuff']).toBeGreaterThan(0.8);
    expect(mix(at('first', { v: 10, pull: 1 }), true)['rail/chuff']).toBe(0);
    expect(mix(at('cows'), false)['rail/diesel']).toBeGreaterThan(0.3);
    expect(mix(at('first'), true)['rail/roll']).toBe(0);
    expect(mix(at('first', { press: 0.8, v: 3 }), false)['rail/squeal']).toBeGreaterThan(0.5);
  });
  it('תמיד עוצמות תקינות', () => {
    for (const id of ['first', 'steam', 'storm', 'freight', 'cows']) for (const v of [-6, 0, 3, 45]) for (const inside of [true, false]) {
      const g = at(id, { v, pull: 1, press: 1 });
      for (const [n, x] of [...Object.entries(mix(g, inside)), ...Object.entries(rates(g))]) expect(x >= 0 && x < 2.2, `${n} ${x}`).toBe(true);
    }
  });
});
describe('מה שנשמר', () => {
  it('ערך לא מוכר חוזר לברירת מחדל', () => {
    expect(safeRail(null).mission).toBe('first');
    const s = safeRail({ mission: 'x', line: 'moon', train: 'shunter', time: 5, stars: { first: 3, cows: 9, nope: 2 } });
    expect(s).toMatchObject({ mission: 'first', line: 'coast', train: 'express', time: 'morning', stars: { first: 3 } });
    expect(Object.keys(s.stars)).toEqual(['first']);
  });
  it('כוכבים רק עולים, והמשימה הבאה מסומנת', () => {
    let s = addStars(safeRail(null), 'first', 2);
    s = addStars(s, 'first', 1);
    expect(s.stars.first).toBe(2);
    expect(addStars(s, null, 3)).toBe(s);
    expect(nextMission(s, 'first')).toBe('clock');
    expect(nextMission(addStars(s, 'clock', 1), 'first')).toBe('cows');
  });
  it('לכל קו יש תמונה בתפריט', () => {
    for (const id of Object.keys(LINES)) expect(existsSync(`public/img/rail-${id}.webp`), id).toBe(true);
  });
});
