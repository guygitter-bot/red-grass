import { describe, expect, it } from 'vitest';
import { countByKind, filterPhotos, fitSize, kindLabel, suggestName } from './photos';
import { safePhoto } from './model';

const P = (name, kind) => safePhoto({ id: 'abcdef12', name, kind });

describe('בנק תמונות', () => {
  it('הקטנה: הצלע הארוכה עד 1600, יחס נשמר, לא מגדילים', () => {
    expect(fitSize(4000, 3000)).toEqual({ w: 1600, h: 1200 });
    expect(fitSize(3000, 4000)).toEqual({ w: 1200, h: 1600 });
    expect(fitSize(800, 600)).toEqual({ w: 800, h: 600 });
    expect(fitSize(0, 0)).toEqual({ w: 1, h: 1 });
  });

  it('סינון לפי סוג וחיפוש בשם', () => {
    const all = [P('Bruno Fernandes', 'player'), P('Old Trafford', 'stadium'), P('ברונו', 'player')];
    expect(filterPhotos(all, 'player')).toHaveLength(2);
    expect(filterPhotos(all, 'all', 'bruno')).toHaveLength(1);
    expect(filterPhotos(all, 'player', 'ברונו')).toHaveLength(1);
    expect(filterPhotos(all, 'all', '')).toHaveLength(3);
  });

  it('ספירה לפי סוג ותוויות', () => {
    const c = countByKind([P('a', 'player'), P('b', 'player'), P('c', 'crest')]);
    expect(c.map((x) => [x.kind, x.count])).toEqual([['player', 2], ['crest', 1]]);
    expect(kindLabel('coach')).toBe('מאמן');
    expect(kindLabel('???')).toBe('אחר');
  });

  it('הצעת שם מקובץ', () => {
    expect(suggestName('IMG_1234.jpg')).toBe('');
    expect(suggestName('bruno_goal.png')).toBe('bruno goal');
  });
});
