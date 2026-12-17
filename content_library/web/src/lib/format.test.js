import { test, expect } from 'vitest';
import { heDate } from './format';
import { safeLibrary } from './api';

test('תאריך בפורמט ישראלי', () => {
  expect(heDate('2026-12-15')).toBe('15.12.2026');
  expect(heDate('')).toBe('');
});

test('ספרייה מעותק ישן או שבור', () => {
  expect(safeLibrary(null)).toEqual({ items: [], stats: {}, plans: {} });
  const lib = safeLibrary({ items: [{ id: 'a', title: 'A', order: 1 }, { title: 'בלי מזהה' }], stats: { a: { tiktok: { views: '5' } } } });
  expect(lib.items.length).toBe(1);
  expect(lib.stats.a.tiktok.views).toBe(5);
});
