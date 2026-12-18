import { describe, expect, it, test } from 'vitest';
import { addDays, autoEntries, dayLabel, isDone, planDays, platformDone, weekStart } from './plan';
import { safeStats, totalViews } from './model';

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
    // עלה ביום אחר מהמתוכנן – עדיין עלה (מועד יחיד ברשת)
    expect(isDone(e, { tiktok: { posted: '2026-12-19' }, instagram: { posted: '2026-12-18' } })).toBe(true);
  });
  it('סדרה: כמה מועדים באותה רשת – רק לפי התאריך', () => {
    const plan = [1, 2].map((n) => ({ date: `2026-12-1${7 + n}`, platforms: ['tiktok'], done: false }));
    const stats = { tiktok: { posted: '2026-12-18' } };
    expect(isDone(plan[0], stats, plan)).toBe(true);
    expect(isDone(plan[1], stats, plan)).toBe(false);
  });
  it('העלאה בלי מועד בלוח מופיעה לבד', () => {
    const plan = [{ date: '2026-12-20', platforms: ['instagram'], done: false }];
    const auto = autoEntries(plan, { instagram: { posted: '2026-12-20' }, tiktok: { posted: '2026-12-21', time: '13:05' }, youtube: { posted: '2026-12-21', time: '13:05' } });
    expect(auto).toHaveLength(1);
    expect(auto[0]).toMatchObject({ date: '2026-12-21', time: '13:05', platforms: ['tiktok', 'youtube'], done: true });
    const days = planDays([{ id: 'a' }], { a: plan }, { a: { tiktok: { posted: '2026-12-21' } } }, '2026-12-20', 2);
    expect(days[1].entries[0].done).toBe(true);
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

test('סדרה בהמשכים: כל חלק מסומן לפי מה שנרשם לו', () => {
  const plan = [
    { key: 'a1', video: 'חלק 1', platforms: ['tiktok'], date: '2026-12-18', time: '21:00', done: false },
    { key: 'a2', video: 'חלק 2', platforms: ['tiktok'], date: '2026-12-19', time: '21:00', done: false },
  ];
  const stats = safeStats({ parts: [{ label: 'חלק 1', tiktok: { posted: '2026-12-18', views: 50 } }, { label: 'חלק 3', tiktok: { posted: '2026-12-20' } }] });
  expect(platformDone(plan[0], 'tiktok', stats, plan)).toBe(true);
  expect(platformDone(plan[1], 'tiktok', stats, plan)).toBe(false);
  const auto = autoEntries(plan, stats);
  expect(auto.map((e) => e.video)).toEqual(['חלק 3']);
  expect(totalViews(stats)).toBe(50);
});
