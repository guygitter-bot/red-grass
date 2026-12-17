import { describe, it, expect } from 'vitest';
import { itemStats, sortItems, categoryCounts, latestCompliments, shortDate, today, focusStyle, itemPhoto, looksWith } from './closet.js';
import { safeOutfit, safeItem } from './model.js';

const o = (id, date, itemIds, compliments = 0) => safeOutfit({ id, date, itemIds, photo: true, compliments: Array.from({ length: compliments }, (_, i) => ({ text: `מחמאה ${i}` })) });
describe('עונה בלוק', () => {
  it('לוק ישן בלי עונה מקבל ריק, ערך לא חוקי נפסל', () => {
    expect(safeOutfit({ id: 'look009' }).season).toBe('');
    expect(safeOutfit({ id: 'look009', season: 'x' }).season).toBe('');
    expect(safeOutfit({ id: 'look009', season: 'winter' }).season).toBe('winter');
  });
});

const outfits = [o('look001', '2026-11-01', ['aaaaaa1', 'bbbbbb1'], 2), o('look002', '2026-12-01', ['aaaaaa1'])];
const items = [safeItem({ id: 'aaaaaa1', name: 'א', category: 'pants', createdAt: 1 }), safeItem({ id: 'bbbbbb1', name: 'ב', category: 'tops', createdAt: 2 }), safeItem({ id: 'cccccc1', name: 'ג', category: 'tops', createdAt: 3 })];

describe('הארון', () => {
  it('סטטיסטיקה לפריט', () => {
    const s = itemStats(outfits);
    expect(s.aaaaaa1).toEqual({ worn: 2, compliments: 2, last: '2026-12-01' });
    expect(s.cccccc1).toBeUndefined();
  });

  it('מיון', () => {
    const s = itemStats(outfits);
    expect(sortItems(items, s, 'worn').map((i) => i.id)).toEqual(['aaaaaa1', 'bbbbbb1', 'cccccc1']);
    expect(sortItems(items, s, 'new')[0].id).toBe('cccccc1');
    expect(sortItems(items, s, 'forgotten')[0].id).toBe('cccccc1');
    expect(sortItems(items, s, 'compliments')[2].id).toBe('cccccc1');
  });

  it('קטגוריות בסדר הקבוע ורק עם פריטים', () => {
    expect(categoryCounts(items)).toEqual([{ key: 'tops', label: 'חולצות', count: 2 }, { key: 'pants', label: 'מכנסיים', count: 1 }]);
  });

  it('מחמאות אחרונות, לוקים עם פריט, תמונה לפריט', () => {
    expect(latestCompliments(outfits).length).toBe(2);
    expect(looksWith(outfits, 'aaaaaa1').map((x) => x.id)).toEqual(['look002', 'look001']);
    expect(itemPhoto(items[1], outfits)).toEqual({ outfitId: 'look001', box: null });
    expect(itemPhoto(items[2], outfits)).toBeNull();
  });

  it('תאריכים', () => {
    expect(shortDate('2026-12-03')).toBe('3.12.26');
    expect(shortDate('')).toBe('');
    expect(today(new Date(2026, 0, 5))).toBe('2026-01-05');
  });

  it('מיקוד על פריט בתוך התמונה', () => {
    expect(focusStyle(null, 0.75)).toBeNull();
    // תמונה 3:4 ופריט שתופס את כולה – מוצג כמו שהוא
    expect(focusStyle({ x: 0, y: 0, w: 1, h: 1 }, 0.75)).toEqual({ width: 100, left: -0, top: -0 });
    // נעליים בתחתית: מוגדל, וזז למטה בלי לצאת מהתמונה
    const f = focusStyle({ x: 0.3, y: 0.85, w: 0.4, h: 0.15 }, 0.75);
    expect(f.width).toBeGreaterThan(150);
    expect(f.top).toBeLessThan(0);
    // התחתית של התמונה לא עולה מעל תחתית המסגרת
    const imgHeightPct = (f.width / 100) * (4 / 3) * 0.75 * 100;
    expect(f.top + imgHeightPct).toBeGreaterThanOrEqual(99.9);
  });
});
