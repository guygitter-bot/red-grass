import { expect, it, vi } from 'vitest';
import { appBack, onBack, rideBack } from './back.js';

const hist = (at) => ({ state: at ? { at } : null, back: vi.fn() });

it('בלי נסיעה חוזרים מסך, ובמסך הבחירה יוצאים', () => {
  const h = hist('train');
  expect(appBack(h)).toBe(true);
  expect(h.back).toHaveBeenCalledTimes(1);
  expect(appBack(hist())).toBe(false);
  expect(appBack(hist('sims'))).toBe(false);
});
it('נסיעה פתוחה מטפלת במקום, ואחרי הסגירה הכול חוזר', () => {
  const h = hist('train');
  const fn = vi.fn();
  const off = onBack(fn);
  expect(appBack(h)).toBe(true);
  expect(fn).toHaveBeenCalledTimes(1);
  expect(h.back).not.toHaveBeenCalled();
  off();
  appBack(h);
  expect(fn).toHaveBeenCalledTimes(1);
  expect(h.back).toHaveBeenCalledTimes(1);
});
it('קודם הפסקה, ואז יציאה', () => {
  const pause = vi.fn();
  const leave = vi.fn();
  const at = (o) => rideBack({ go: true, over: false, paused: false, pause, leave, ...o });
  at();
  expect([pause.mock.calls.length, leave.mock.calls.length]).toEqual([1, 0]);
  at({ paused: true });
  at({ over: true });
  at({ go: false });
  expect([pause.mock.calls.length, leave.mock.calls.length]).toEqual([1, 3]);
});
