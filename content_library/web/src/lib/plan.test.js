import { describe, expect, it } from 'vitest';
import { addDays, dayLabel, isDone, planDays, weekStart } from './plan';

describe('לוח תכנון', () => {
  it('ימים ושבועות', () => {
    expect(addDays('2026-12-31', 1)).toBe('2027-01-01');
    expect(weekStart('2026-12-18')).toBe('2026-12-13');
    expect(dayLabel('2026-12-18')).toBe('שישי 18.12');
  });
  it('עלה – ידנית או לפי המספרים', () => {
    const e = { date: '2026-12-18', platforms: ['tiktok', 'instagram'], done: false };
    expect(isDone(e, { tiktok: { posted: '2026-12-18' } })).toBe(false);
    expect(isDone(e, { tiktok: { posted: '2026-12-18' }, instagram: { posted: '2026-12-18' } })).toBe(true);
    expect(isDone({ ...e, done: true }, {})).toBe(true);
  });
  it('מועדים לפי יום ושעה', () => {
    const items = [{ id: 'a' }, { id: 'b' }];
    const plans = {
      a: [{ date: '2026-12-18', time: '21:00', platforms: ['tiktok'] }],
      b: [
        { date: '2026-12-18', time: '20:00', platforms: ['instagram'] },
        { date: '2026-12-25', time: '', platforms: ['youtube'] },
      ],
    };
    const days = planDays(items, plans, {}, '2026-12-17', 3);
    expect(days.map((d) => d.entries.length)).toEqual([0, 2, 0]);
    expect(days[1].entries.map((x) => x.item.id)).toEqual(['b', 'a']);
  });
});
