import { describe, expect, it } from 'vitest';
import { fmtDuration, pct, starsText, statCards } from './stats.js';

describe('stats', () => {
  it('אחוזים', () => {
    expect(pct(1, 4)).toBe(25);
    expect(pct(3, 0)).toBe(0);
  });
  it('אורך שיר', () => {
    expect(fmtDuration(187)).toBe('3:07');
    expect(fmtDuration(0)).toBe('0:00');
    expect(fmtDuration(undefined)).toBe('0:00');
  });
  it('כרטיסי סטטיסטיקה', () => {
    const c = statCards({ recipients: 10, opened: 5, visited: 4, played: 2, downloaded: 1 });
    expect(c.map((x) => x.n)).toEqual([10, 5, 4, 2, 1]);
    expect(c[3].p).toBe(20);
    expect(statCards(null)[0].n).toBe(0);
    expect(statCards({ recipients: 3, opened: 0, visited: 2 }).some((x) => x.id === 'opened')).toBe(false);
  });
  it('כוכבים', () => {
    expect(starsText(4)).toBe('★★★★☆');
    expect(starsText(9)).toBe('★★★★★');
    expect(starsText(0)).toBe('☆☆☆☆☆');
  });
});
