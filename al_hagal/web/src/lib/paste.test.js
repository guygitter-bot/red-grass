import { describe, expect, it } from 'vitest';
import { detectSep, parseContactTable, splitLine } from './paste.js';

describe('splitLine', () => {
  it('מירכאות ב-CSV', () => {
    expect(splitLine('"כהן, דנה",a@b.co,"תחנה ""א"""', ',')).toEqual(['כהן, דנה', 'a@b.co', 'תחנה "א"']);
  });
  it('זיהוי מפריד', () => {
    expect(detectSep('a\tb')).toBe('\t');
    expect(detectSep('a;b')).toBe(';');
    expect(detectSep('a,b')).toBe(',');
  });
});

describe('parseContactTable', () => {
  it('טבלה עם כותרת בעברית (טאב)', () => {
    const t = 'שם\tמייל\tתחנה\tתפקיד\tמקור\nדנה\tdana@kan.il\tכאן 88\tעורך/ת מוזיקלי/ת\thttps://kan.il/submit';
    const { rows, hasHeader } = parseContactTable(t);
    expect(hasHeader).toBe(true);
    expect(rows).toEqual([{ name: 'דנה', email: 'dana@kan.il', outletName: 'כאן 88', role: 'editor', source: 'public', sourceUrl: 'https://kan.il/submit' }]);
  });
  it('כותרת באנגלית ועמודות בסדר אחר', () => {
    const { rows } = parseContactTable('email,name,url\nx@y.co,יוסי,https://y.co/p');
    expect(rows[0]).toMatchObject({ email: 'x@y.co', name: 'יוסי', sourceUrl: 'https://y.co/p' });
  });
  it('בלי כותרת – לפי סדר קבוע', () => {
    const { rows, hasHeader } = parseContactTable('דנה,dana@a.co,גלגלצ');
    expect(hasHeader).toBe(false);
    expect(rows[0]).toMatchObject({ name: 'דנה', email: 'dana@a.co', outletName: 'גלגלצ', role: 'other' });
  });
  it('שורות ריקות ותפקיד לא מוכר', () => {
    const { rows } = parseContactTable('\nשם,מייל,תפקיד\n\nא,a@b.co,בלה\n');
    expect(rows).toHaveLength(1);
    expect(rows[0].role).toBe('other');
  });
  it('קלט ריק', () => {
    expect(parseContactTable('').rows).toEqual([]);
  });
});
