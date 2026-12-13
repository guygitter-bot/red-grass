import { describe, expect, it } from 'vitest';
import { delayText, fmtDay, isLate, memberChips, ownerLabel, typeInfo } from './congress';
import { fmtBig, fmtEps, fmtMargin, fmtYoy, maybeUsFiler, periodLabel } from './earnings';

describe('congress', () => {
  it('סוג עסקה וכיוון', () => {
    expect(typeInfo('purchase')).toEqual({ label: 'קנייה', side: 'buy' });
    expect(typeInfo('partial sale').side).toBe('sell');
    expect(typeInfo('???').side).toBe('other');
  });
  it('תאריך, איחור ובעלות', () => {
    expect(fmtDay('2026-03-07')).toBe('7.3.26');
    expect(fmtDay('bad')).toBe('');
    expect(delayText(0)).toBe('דווח באותו יום');
    expect(delayText(1)).toBe('דווח אחרי יום');
    expect(delayText(12)).toBe('דווח אחרי 12 ימים');
    expect(isLate(46)).toBe(true);
    expect(isLate(45)).toBe(false);
    expect(ownerLabel('SP')).toBe('בן/בת זוג');
    expect(ownerLabel('')).toBe('');
  });
  it('כפתורי חברים: פלוסי ראשונה, בלי כפילות', () => {
    const chips = memberChips([{ name: 'Nancy Pelosi', n: 9 }, { name: 'Jane Doe', n: 5 }]);
    expect(chips.map((c) => c.name)).toEqual(['Pelosi', 'Jane Doe']);
    expect(memberChips(null)).toHaveLength(1);
  });
});

describe('earnings format', () => {
  it('סכומים ואחוזים', () => {
    expect(fmtBig(114477000000)).toBe('$114.5B');
    expect(fmtBig(9.2e9)).toBe('$9.20B');
    expect(fmtBig(850e6)).toBe('$850M');
    expect(fmtBig(-30e6)).toBe('-$30.0M');
    expect(fmtBig(null)).toBe('–');
    expect(fmtMargin(31.14)).toBe('31.1%');
    expect(fmtEps(2.114)).toBe('$2.11');
    expect(fmtEps(-0.5)).toBe('-$0.50');
    expect(fmtYoy(11.7)).toBe('+11.7%');
    expect(fmtYoy(-3)).toBe('-3.0%');
  });
  it('סמל אמריקאי ותווית תקופה', () => {
    expect(maybeUsFiler('aapl')).toBe(true);
    expect(maybeUsFiler('BRK-B')).toBe(true);
    expect(maybeUsFiler('LUMI.TA')).toBe(false);
    expect(maybeUsFiler('^GSPC')).toBe(false);
    expect(periodLabel('2026-09-26')).toMatch(/26/);
  });
});
