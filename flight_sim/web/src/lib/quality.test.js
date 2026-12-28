import { describe, expect, it } from 'vitest';
import { PLUS, TIERS, isStrong, makeWatch, pickTier, pixelRatio } from './quality.js';

/** מריץ כמה שניות בקצב נתון, ומחזיר את השינויים */
const run = (w, fps, sec) => {
  const out = [];
  for (let i = 0; i < fps * sec; i += 1) {
    const k = w.add(1 / fps);
    if (k) out.push(k);
  }
  return out;
};

describe('בחירת רמה', () => {
  it('טלפון חזק מקבל את כל הפרטים, חלש רגיל, מחשב גבוה', () => {
    expect(pickTier({ touch: true, strong: true })).toBe(PLUS);
    expect(pickTier({ touch: true, strong: false })).toBe(1);
    expect(pickTier({ touch: false, strong: false, crashed: null })).toBe(2);
    expect(TIERS[PLUS].id).toBe('full');
  });
  it('קריסה מורידה רמה אחת, ורק קריסה ברמה הרגילה מגיעה לקלה', () => {
    expect(pickTier({ touch: true, strong: true, crashed: PLUS })).toBe(1);
    expect(pickTier({ touch: true, strong: true, crashed: 1 })).toBe(0);
    expect(pickTier({ touch: true, strong: true, crashed: 0 })).toBe(0);
    expect(pickTier({ touch: true, strong: false, crashed: true })).toBe(0);
    expect(pickTier({ touch: true, crashed: 2, pref: 2 })).toBe(1);
  });
  it('מזהה מכשיר חזק', () => {
    expect(isStrong({ deviceMemory: 8 }, { width: 400, height: 800 })).toBe(true);
    expect(isStrong({ deviceMemory: 4, hardwareConcurrency: 8 }, { width: 800, height: 1200 })).toBe(false);
    expect(isStrong({ hardwareConcurrency: 8 }, { width: 820, height: 1180 })).toBe(true);
    expect(isStrong({ hardwareConcurrency: 6 }, { width: 390, height: 844 })).toBe(false);
  });
  it('לא עובר את תקרת הנקודות', () => {
    for (const t of TIERS) {
      const k = pixelRatio(t, 755, 1000, 2.5);
      expect(755 * 1000 * k * k).toBeLessThanOrEqual(t.px * 1.001);
    }
  });
});

describe('שמירה על קצב', () => {
  it('חלק – לא נוגעים', () => {
    expect(run(makeWatch(), 60, 60)).toEqual([]);
    expect(run(makeWatch(), 31, 60)).toEqual([]);
  });
  it('איטי ולא משתפר (חיסכון בסוללה) – החדות חוזרת ונשארת', () => {
    const got = run(makeWatch(), 22, 60);
    expect(got).toEqual([0.85, 1]);
  });
  it('ירידה שעוזרת נשארת, וכשחלק עולים שוב', () => {
    const w = makeWatch();
    expect(run(w, 20, 1.5)).toEqual([0.85]);
    expect(run(w, 30, 10)).toEqual([]);
    expect(run(w, 60, 10)).toEqual([1]);
  });
  it('יש רצפה', () => {
    const w = makeWatch({ max: 2 });
    const got = [];
    for (let f = 5; f < 26; f += 2) got.push(...run(w, f, 1.6));
    expect(Math.min(...got)).toBeCloseTo(0.7225);
  });
});
