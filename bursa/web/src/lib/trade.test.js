import { describe, expect, it } from 'vitest';
import { atr, DEFAULT_PLAN, planTrade, roundPrice, safePlan } from './trade';

const plan = (o = {}) => ({ ...DEFAULT_PLAN, ...o });

describe('atr', () => {
  it('מחשב טווח אמיתי ממוצע', () => {
    const c = [{ h: 11, l: 9, c: 10 }, { h: 12, l: 10, c: 11 }, { h: 13, l: 11, c: 12 }];
    expect(atr(c, 14)).toBeCloseTo(2, 5);
  });
  it('כולל פער מהסגירה הקודמת', () => {
    const c = [{ h: 10, l: 9, c: 10 }, { h: 16, l: 15, c: 15.5 }, { h: 16, l: 15, c: 16 }];
    expect(atr(c)).toBeCloseTo((1 + 6 + 1) / 3, 5);
  });
  it('בלי מספיק נרות -> null', () => {
    expect(atr([])).toBeNull();
    expect(atr([{ h: 2, l: 1, c: 1 }])).toBeNull();
    expect(atr(null)).toBeNull();
  });
});

describe('planTrade', () => {
  it('סטופ באחוזים, יעד 2R, הכמות מוגבלת בהפסד', () => {
    const r = planTrade({ entry: 100, plan: plan({ stopMode: 'pct', stopPct: 5, targetR: 2, maxLoss: 100, amount: 100000 }) });
    expect(r.ok).toBe(true);
    expect(r.stop).toBe(95);
    expect(r.target).toBe(110);
    expect(r.rr).toBe(2);
    expect(r.shares).toBe(20); // 100 / 5
    expect(r.limitedBy).toBe('loss');
    expect(r.lossAtStop).toBe(100);
    expect(r.gainAtTarget).toBe(200);
    expect(r.cost).toBe(2000);
  });

  it('הכמות מוגבלת בסכום שיש', () => {
    const r = planTrade({ entry: 100, plan: plan({ stopMode: 'pct', stopPct: 5, maxLoss: 10000, amount: 1050 }) });
    expect(r.shares).toBe(10);
    expect(r.limitedBy).toBe('amount');
  });

  it('סטופ לפי ATR', () => {
    const r = planTrade({ entry: 100, atr: 2.5, plan: plan({ stopMode: 'atr', atrMult: 2 }) });
    expect(r.stop).toBe(95);
  });

  it('ATR חסר -> סירוב', () => {
    const r = planTrade({ entry: 100, atr: null, plan: plan({ stopMode: 'atr' }) });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/ATR/);
  });

  it('סטופ במחיר ידני: מעל הכניסה נדחה', () => {
    const r = planTrade({ entry: 100, plan: plan({ stopMode: 'price', stopPrice: 101 }) });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/מתחת למחיר הכניסה/);
    expect(planTrade({ entry: 100, plan: plan({ stopMode: 'price', stopPrice: 100 }) }).ok).toBe(false);
  });

  it('יעד ידני מתחת לכניסה נדחה', () => {
    const r = planTrade({ entry: 100, plan: plan({ stopMode: 'pct', targetMode: 'price', targetPrice: 99 }) });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/מעל מחיר הכניסה/);
  });

  it('סטופ צמוד מדי (פחות מ-0.2%) נדחה', () => {
    const r = planTrade({ entry: 100, plan: plan({ stopMode: 'price', stopPrice: 99.9 }) });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/צמוד מדי/);
  });

  it('הפסד מקסימלי קטן מדי -> 0 מניות והסבר', () => {
    const r = planTrade({ entry: 100, plan: plan({ stopMode: 'pct', stopPct: 5, maxLoss: 3 }) });
    expect(r.ok).toBe(false);
    expect(r.shares).toBe(0);
    expect(r.errors[0]).toMatch(/ההפסד המקסימלי קטן מדי/);
    expect(r.stop).toBe(95); // עדיין מציגים את הסטופ והיעד
  });

  it('סכום קטן ממניה אחת', () => {
    const r = planTrade({ entry: 100, plan: plan({ stopMode: 'pct', maxLoss: 1000, amount: 50 }) });
    expect(r.ok).toBe(false);
    expect(r.errors[0]).toMatch(/הסכום לא מספיק/);
  });

  it('אין מחיר', () => {
    expect(planTrade({ entry: null, plan: plan() }).ok).toBe(false);
  });

  it('מחיר נמוך מ-1 מעוגל ל-4 ספרות', () => {
    expect(roundPrice(0.123456)).toBe(0.1235);
    expect(roundPrice(12.3456)).toBe(12.35);
  });
});

describe('safePlan', () => {
  it('שדות חסרים או שבורים מקבלים ברירת מחדל', () => {
    expect(safePlan(null)).toEqual(DEFAULT_PLAN);
    expect(safePlan({ amount: -5, horizon: 7, stopMode: 'x', intraday: 'yes' })).toEqual(DEFAULT_PLAN);
    expect(safePlan({ maxLoss: 50 }).maxLoss).toBe(50);
  });
});
