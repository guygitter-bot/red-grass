import { expect, test } from 'vitest';
import { readFileSync } from 'node:fs';
import { addResult, safeYacht } from './store.js';
import { frame } from './chart.js';
import { HOME, WORLD, route } from './ports.js';

test('בחירות פגומות או ישנות מקבלות ברירת מחדל', () => {
  const d = safeYacht(null);
  expect(d).toMatchObject({ mode: 'trip', from: 'herzliya', to: 'limassol', easy: true, ports: {}, lessons: {} });
  expect(safeYacht({ from: 'newyork', to: 'x', wx: 7, ports: { rio: 3, x: 2, athens: 9 } })).toMatchObject({ from: 'herzliya', to: 'limassol', wx: 'good', ports: { rio: 3 } });
  expect(safeYacht({ from: 'haifa', to: 'haifa' }).to).toBe('limassol');
});
test('נשמרת רק תוצאה טובה יותר', () => {
  let s = safeYacht({ to: 'rio' });
  s = addResult(s, 'trip', { stars: 2 });
  s = addResult(s, 'trip', { stars: 1 });
  expect(s.ports.rio).toBe(2);
  expect(addResult(s, 'free', { stars: 3 })).toBe(s);
});
test('כל דרך נכנסת במלואה למפה', () => {
  const maps = JSON.parse(readFileSync(new URL('../../public/world/coast.json', import.meta.url)));
  for (const a of HOME) for (const b of WORLD) {
    const f = frame(maps, route(a.id, b.id).pts);
    for (const [x, y] of f.xy) {
      expect(x).toBeGreaterThan(f.view[0]);
      expect(x).toBeLessThan(f.view[0] + f.view[2]);
      expect(y).toBeGreaterThan(f.view[1]);
      expect(y).toBeLessThan(f.view[1] + f.view[3]);
    }
  }
});
