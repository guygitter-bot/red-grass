import { describe, expect, it } from 'vitest';
import { partText, resolvePlatform, splitTitle, textsFor, todayTasks } from './today';

const item = (o = {}) => ({ id: 'a', title: 'A', videos: [{ label: 'קצר', key: 'k' }], texts: [], ...o });
const e = (o = {}) => ({ key: 'aaaa', video: '', platforms: ['tiktok', 'youtube'], date: '2026-12-22', time: '19:00', done: false, note: '', ...o });

describe('מסך היום', () => {
  it('היום, פוספס והבא בתור', () => {
    const items = [item(), item({ id: 'b' }), item({ id: 'c' })];
    const plans = { a: [e()], b: [e({ date: '2026-12-20', platforms: ['tiktok', 'instagram'] })], c: [e({ date: '2026-12-24' })] };
    const t = todayTasks(items, plans, { a: { youtube: { posted: '2026-12-22' } } }, '2026-12-22');
    expect(t.today.map((x) => [x.p, x.done])).toEqual([['tiktok', false], ['youtube', true]]);
    // אינסטגרם עולה מ"צוות" – לא "פוספס"
    expect(t.late.map((x) => [x.item.id, x.p])).toEqual([['b', 'tiktok']]);
    expect(t.next.item.id).toBe('c');
    expect(todayTasks([item()], {}, {}, '2026-12-22')).toEqual({ today: [], late: [], next: null });
    // ישן מאוד לא רודף אחרי המשתמש
    expect(todayTasks([item()], { a: [e({ date: '2026-11-01' })] }, {}, '2026-12-22').late).toEqual([]);
  });
  it('סימון רשת אחת: עלה / לדלג, והשאר נשאר פתוח', () => {
    const done = resolvePlatform([e()], 'aaaa', 'tiktok', 'done', 'bbbb');
    expect(done.map((x) => [x.key, x.platforms, x.done])).toEqual([['aaaa', ['youtube'], false], ['bbbb', ['tiktok'], true]]);
    expect(resolvePlatform([e({ platforms: ['tiktok'] })], 'aaaa', 'tiktok', 'done', 'bbbb')).toEqual([e({ platforms: ['tiktok'], done: true })]);
    expect(resolvePlatform([e()], 'aaaa', 'youtube', 'skip', 'x')).toEqual([e({ platforms: ['tiktok'] })]);
    expect(resolvePlatform([e({ platforms: ['tiktok'] })], 'aaaa', 'tiktok', 'skip', 'x')).toEqual([]);
  });
  it('סדרה: רק הטקסט של החלק, בלי ההוראות', () => {
    const text = '# Series (one part a day)\nHashtags: #X\n\nPart 1/2\nFirst one. Part 1/2 – more tomorrow.\n\nPart 2/2 (final)\nSecond one.';
    expect(partText(text, 2)).toBe('Second one.');
    expect(partText(text, 1)).toBe('First one. Part 1/2 – more tomorrow.');
    const s = item({ videos: [{ label: 'חלק 1' }, { label: 'חלק 2' }], texts: [{ label: 'כיתובים לכל החלקים', text }, { label: 'יוטיוב שורטס – כותרות ותיאורים לכל החלקים', text: 'Playlist: x\n\nPart 1/2\nTitle: One\nDescription:\nD1\n\nPart 2/2\nTitle: Two\nDescription:\nD2\n#t' }] });
    expect(textsFor(s, e({ video: 'חלק 2' }), 'tiktok')).toEqual([{ label: 'תיאור', text: 'Second one.' }]);
    expect(textsFor(s, e({ video: 'חלק 2' }), 'youtube')).toEqual([{ label: 'כותרת', text: 'Two' }, { label: 'תיאור', text: 'D2\n#t' }]);
  });
  it('יוטיוב: כותרת ותיאור נפרדים, בלי המילה Title', () => {
    expect(splitTitle('כותרת: שלום\n\nתיאור:\nשורה\nעוד')).toEqual({ title: 'שלום', desc: 'שורה\nעוד' });
    const i = item({ texts: [{ label: 'תיאור לטיקטוק ולאינסטגרם', text: 'cap' }, { label: 'תגובה ראשונה', text: 'c?' }, { label: 'כותרת ליוטיוב', text: 'T' }, { label: 'תיאור ליוטיוב', text: 'D' }] });
    expect(textsFor(i, e(), 'youtube').map((t) => [t.label, t.text])).toEqual([['כותרת', 'T'], ['תיאור', 'D'], ['תגובה ראשונה', 'c?']]);
    expect(textsFor(i, e(), 'tiktok').map((t) => t.text)).toEqual(['cap', 'c?']);
    expect(textsFor(i, e(), 'instagram').map((t) => t.text)).toEqual(['cap']);
  });
  it('קצר וארוך באותו פריט: לקצר הטקסט של השורטס, לארוך של יוטיוב', () => {
    const i = item({ videos: [{ label: 'קצר לאורך' }, { label: 'ארוך ליוטיוב' }], texts: [{ label: 'יוטיוב – כותרת ותיאור', text: 'Title: Long\n\nDescription:\nLD' }, { label: 'רילס / טיקטוק / שורטס', text: 'short text' }] });
    expect(textsFor(i, e({ video: 'קצר לאורך' }), 'youtube')).toEqual([{ label: 'תיאור', text: 'short text' }]);
    expect(textsFor(i, e({ video: 'ארוך ליוטיוב' }), 'youtube')[0].text).toBe('Long');
  });
});
