import { describe, expect, it } from 'vitest';
import {
  buildDailyPool, historyDaily, historyIntraday, intradayContext, lean, mulberry32, runTimeMachine, simulate, splitSessions, verdictHistory, verdictSim,
} from './timemachine';

// נרות יומיים מדומים (תנודה דטרמיניסטית)
function daily(n, amp = 0.01) {
  const r = mulberry32(5);
  let p = 100;
  const out = [];
  for (let i = 0; i < n; i++) {
    const c = p * (1 + (r() - 0.5) * 2 * amp);
    out.push({ t: 1700000000 + i * 86400, o: p, h: Math.max(p, c) * (1 + amp / 2), l: Math.min(p, c) * (1 - amp / 2), c });
    p = c;
  }
  return out;
}

// נרות של 5 דקות: days ימים של 78 נרות, ימי חול (תאריכי UTC שונים)
function fiveMin(days, perDay = 78, lastPartial = 0) {
  const r = mulberry32(9);
  const out = [];
  let p = 100;
  const start = Date.UTC(2026, 5, 1, 13, 30) / 1000;
  for (let d = 0; d < days; d++) {
    const n = d === days - 1 && lastPartial ? lastPartial : perDay;
    for (let i = 0; i < n; i++) {
      const c = p * (1 + (r() - 0.5) * 0.004);
      out.push({ t: start + d * 86400 + i * 300, o: p, h: Math.max(p, c) * 1.001, l: Math.min(p, c) * 0.999, c });
      p = c;
    }
  }
  return out;
}

describe('mulberry32', () => {
  it('אותו זרע = אותה סדרה, בין 0 ל-1', () => {
    const a = mulberry32(1);
    const b = mulberry32(1);
    for (let i = 0; i < 20; i++) {
      const x = a();
      expect(x).toBe(b());
      expect(x).toBeGreaterThanOrEqual(0);
      expect(x).toBeLessThan(1);
    }
    expect(mulberry32(2)()).not.toBe(mulberry32(1)());
  });
});

describe('simulate', () => {
  it('נר שנוגע בסטופ וביעד באותו נר נחשב סטופ', () => {
    const pool = [[1.1, 0.9, 1]]; // תמיד גבוה 110 ונמוך 90
    const r = simulate({ entry: 100, stop: 95, target: 105, steps: 3, poolAt: () => pool, runs: 100 });
    expect(r.pStop).toBe(1);
    expect(r.pTarget).toBe(0);
    expect(r.avgR).toBe(-1);
  });

  it('יעד בלבד -> כל המסלולים מנצחים עם R של היעד', () => {
    const pool = [[1.1, 0.99, 1]];
    const r = simulate({ entry: 100, stop: 90, target: 105, steps: 2, poolAt: () => pool, runs: 100 });
    expect(r.pTarget).toBe(1);
    expect(r.avgR).toBeCloseTo(0.5, 6);
  });

  it('בלי נגיעה: הכול נשאר פתוח והתוצאה לפי מחיר הסיום', () => {
    const pool = [[1.001, 0.999, 1.001]];
    const r = simulate({ entry: 100, stop: 90, target: 120, steps: 5, poolAt: () => pool, runs: 50 });
    expect(r.pOpen).toBe(1);
    expect(r.avgR).toBeGreaterThan(0);
    expect(r.median).toBeCloseTo(100 * 1.001 ** 5, 6);
  });

  it('דטרמיניסטי עם זרע, והסכום 100%', () => {
    const pool = buildDailyPool(daily(300, 0.02));
    const run = () => simulate({ entry: 100, stop: 95, target: 110, steps: 20, poolAt: () => pool, runs: 2000, seed: 7 });
    const a = run();
    const b = run();
    expect(a).toEqual(b);
    expect(a.pTarget + a.pStop + a.pOpen).toBeCloseTo(1, 10);
    expect(a.hist.bins.reduce((x, y) => x + y, 0)).toBeGreaterThan(1900);
    expect(a.p5).toBeLessThan(a.p95);
  });
});

describe('buildDailyPool / runTimeMachine', () => {
  it('מדלג על נרות שבורים', () => {
    const c = [...daily(10), { t: 1, h: NaN, l: 1, c: 1 }];
    expect(buildDailyPool(c).length).toBe(9);
    expect(buildDailyPool([]).length).toBe(0);
    expect(buildDailyPool(null).length).toBe(0);
  });

  it('מעט היסטוריה -> שגיאה בעברית', () => {
    const r = runTimeMachine({ mode: 'daily', candles: daily(20), entry: 100, stop: 95, target: 110 });
    expect(r.ok).toBe(false);
    expect(r.error).toMatch(/היסטוריה/);
    expect(runTimeMachine({ mode: 'daily', candles: [], entry: 100, stop: 95, target: 110 }).ok).toBe(false);
  });

  it('סטופ/יעד הפוכים -> שגיאה', () => {
    expect(runTimeMachine({ mode: 'daily', candles: daily(300), entry: 100, stop: 105, target: 110 }).ok).toBe(false);
  });

  it('יומי: תוצאה מלאה, 10,000 מסלולים, והיסטוריה', () => {
    const r = runTimeMachine({ mode: 'daily', candles: daily(500, 0.015), entry: 100, stop: 95, target: 110, horizon: 20 });
    expect(r.ok).toBe(true);
    expect(r.sim.runs).toBe(10000);
    expect(r.history.n).toBe(500 - 20);
    expect(r.history.target + r.history.stop + r.history.open).toBe(r.history.n);
    expect(r.verdict.sim.length).toBeGreaterThan(10);
  });
});

describe('בתוך היום', () => {
  it('מפצל ימים ומזהה יום חלקי טרי כשהשוק פתוח', () => {
    const c = fiveMin(8, 78, 30);
    expect(splitSessions(c).length).toBe(8);
    const now = c[c.length - 1].t + 60;
    const ctx = intradayContext(c, now);
    expect(ctx.live).toBe(true);
    expect(ctx.k).toBe(29);
    expect(ctx.slotsLeft).toBe(78 - 1 - 29);
    expect(ctx.past.length).toBe(7);
  });

  it('שוק סגור -> מתחילים מהפתיחה (סלוט 0)', () => {
    const c = fiveMin(8);
    const ctx = intradayContext(c, c[c.length - 1].t + 3 * 3600);
    expect(ctx.live).toBe(false);
    expect(ctx.k).toBe(0);
    expect(ctx.past.length).toBe(8);
  });

  it('מעט ימים -> null ושגיאה', () => {
    expect(intradayContext(fiveMin(3))).toBeNull();
    const r = runTimeMachine({ mode: 'intraday', candles: fiveMin(3), entry: 100, stop: 99, target: 102 });
    expect(r.ok).toBe(false);
  });

  it('הדמיה והיסטוריה בתוך היום', () => {
    const c = fiveMin(30, 78, 20);
    const r = runTimeMachine({ mode: 'intraday', candles: c, entry: 100, stop: 99.5, target: 101, runs: 2000, nowSec: c[c.length - 1].t + 60 });
    expect(r.ok).toBe(true);
    expect(r.steps).toBe(78 - 1 - 19);
    expect(r.history.n).toBe(29);
    expect(r.sim.pTarget + r.sim.pStop + r.sim.pOpen).toBeCloseTo(1, 10);
  });

  it('היסטוריה: כל יום מלא נספר פעם אחת', () => {
    const c = fiveMin(10);
    const ctx = intradayContext(c, c[c.length - 1].t + 9999);
    const h = historyIntraday(ctx.past, ctx.full, 10, { stopPct: 0.5, targetPct: 0.5 });
    expect(h.n).toBe(10);
  });
});

describe('historyDaily', () => {
  it('נר שנוגע בשניהם נספר סטופ', () => {
    const c = Array.from({ length: 10 }, () => ({ h: 111, l: 89, c: 100 }));
    const h = historyDaily(c, { stopPct: 0.05, targetPct: 0.05, horizon: 3 });
    expect(h.n).toBe(7);
    expect(h.stop).toBe(7);
  });
  it('ריק -> אפס', () => {
    expect(historyDaily([], { stopPct: 0.05, targetPct: 0.05, horizon: 3 }).n).toBe(0);
  });
});

describe('מסקנה במילים', () => {
  it('הטלת מטבע כשהפער קטן', () => {
    expect(verdictSim({ pTarget: 0.42, pStop: 0.4, pOpen: 0.18, rTarget: 1 })).toMatch(/קרוב להטלת מטבע/);
  });
  it('נוטה לסטופ ונוטה חזק', () => {
    expect(verdictSim({ pTarget: 0.3, pStop: 0.5, pOpen: 0.2, rTarget: 1 })).toMatch(/נוטה לכיוון הסטופ/);
    expect(verdictSim({ pTarget: 0.1, pStop: 0.8, pOpen: 0.1, rTarget: 1 })).toMatch(/נוטה חזק לכיוון הסטופ/);
  });
  it('יחס 2R: נקודת האיזון היא שליש', () => {
    const l = lean(0.33, 0.67, 2);
    expect(l.even).toBeCloseTo(1 / 3, 6);
    expect(Math.abs(l.gap)).toBeLessThan(0.01);
  });
  it('בלי נגיעות', () => {
    expect(verdictSim({ pTarget: 0, pStop: 0, pOpen: 1, rTarget: 2 })).toMatch(/המחיר בסוף התקופה/);
  });
  it('היסטוריה: לטובתך / נגדך / מעט מקרים', () => {
    expect(verdictHistory({ n: 100, target: 60, stop: 30, open: 10 }, 1)).toMatch(/לטובתך/);
    expect(verdictHistory({ n: 100, target: 20, stop: 70, open: 10 }, 1)).toMatch(/נגדך/);
    expect(verdictHistory({ n: 100, target: 3, stop: 4, open: 93 }, 1)).toMatch(/מעט מדי/);
    expect(verdictHistory({ n: 0 }, 1)).toMatch(/אין מספיק/);
  });
});
