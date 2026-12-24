import { test, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { money, until, search, hottest, similar, dateToMs, msToDate } from './format.js';
import { safeDeal, discountOf } from './model.js';

test('model.js זהה לשרת', () => {
  expect(readFileSync(new URL('./model.js', import.meta.url), 'utf8')).toBe(readFileSync(new URL('../../../api/model.js', import.meta.url), 'utf8'));
});

test('מחיר והנחה', () => {
  expect(money(0)).toBe('');
  expect(money(17.4)).toContain('17.4');
  expect(discountOf(25, 100)).toBe(75);
});

test('תוקף', () => {
  const now = new Date(2026, 11, 24, 10).getTime();
  expect(until(0, now)).toBe('');
  expect(until(now - 1, now)).toBe('נגמר');
  expect(until(now + 3600e3, now)).toBe('נגמר היום');
  expect(until(new Date(2026, 11, 31).getTime(), now)).toBe('בתוקף עד 31.12');
  expect(msToDate(dateToMs('2027-01-05'))).toBe('2027-01-05');
});

test('חיפוש, חמים ודומים', () => {
  const deals = [
    safeDeal({ id: 'a1', title: 'מתלה מפתחות לקיר', category: 'home', price: 10, was: 20 }),
    safeDeal({ id: 'b2', title: 'אוזניות בלוטות׳', category: 'audio', price: 10, was: 50 }),
    safeDeal({ id: 'c3', title: 'כרית לספה', category: 'home', hot: true }),
  ];
  expect(search(deals, 'מתלה קיר').map((d) => d.id)).toEqual(['a1']);
  expect(search(deals, 'בלוטות').map((d) => d.id)).toEqual(['b2']);
  expect(search(deals, 'לבית', [{ id: 'home', name: 'לבית' }]).length).toBe(2);
  expect(search(deals, ' ')).toEqual([]);
  expect(hottest(deals).map((d) => d.id)).toEqual(['c3', 'b2', 'a1']);
  expect(similar(deals, deals[0]).map((d) => d.id)).toEqual(['c3', 'b2']);
});
