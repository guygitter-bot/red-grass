import { describe, expect, it } from 'vitest';
import { axes, stick } from './controls.js';
import { safeSettings } from './store.js';

describe('שליטה והגדרות', () => {
  it('גרירה למעלה = האף עולה, ובמצב "כמו במטוס" הפוך', () => {
    expect(stick(0, -60, 60, false).pitch).toBeCloseTo(1);
    expect(stick(0, -60, 60, true).pitch).toBeCloseTo(-1);
    expect(stick(60, 0, 60, false).roll).toBeCloseTo(1);
    expect(stick(2, 2, 60, false)).toEqual({ roll: 0, pitch: 0 });
  });
  it('מקלדת: שני מקשים מנוגדים מתאזנים', () => {
    expect(axes(new Set(['ArrowUp', 'ArrowRight']), false)).toEqual({ pitch: 1, roll: 1, yaw: 0, thr: 0 });
    expect(axes(new Set(['ArrowLeft', 'ArrowRight']), false).roll).toBe(0);
    expect(axes(new Set(['ArrowUp']), true).pitch).toBe(-1);
  });
  it('הגדרות ישנות או שבורות מקבלות ברירת מחדל', () => {
    expect(safeSettings(null).plane).toBe('fighter1');
    expect(safeSettings({ plane: 'x', quality: 9, assist: 'no' })).toMatchObject({ plane: 'fighter1', quality: null, assist: true });
    expect(safeSettings({ plane: 'cargo', ground: true })).toMatchObject({ plane: 'cargo', ground: true });
  });
});
