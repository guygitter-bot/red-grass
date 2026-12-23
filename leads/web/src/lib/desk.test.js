import { expect, test } from 'vitest';
import { ago, buildQueue, fillTemplate, filterLeads, formLink, retryTime, summary, toCsv, waLink } from './desk.js';
import { safeLead, safeSettings } from './model.js';
import { parseRoute } from './route.js';

const S = safeSettings({});
const NOW = new Date(2026, 11, 23, 12, 0).getTime();
const H = 3600e3;
const L = (id, x = {}) => safeLead({ id, no: 1, createdAt: NOW - H, name: id, ...x });

test('התור: קודם תזכורות שעבר זמנן, אחר כך חדשים לפי סדר הגעה', () => {
  const q = buildQueue([
    L('new2', { createdAt: NOW - H }), L('new1', { createdAt: NOW - 5 * H }), L('due', { status: 'offer', followUp: { at: NOW - 1 } }),
    L('later', { status: 'new', followUp: { at: NOW + H } }), L('won', { status: 'won', followUp: { at: NOW - 9 } }), L('contacted', { status: 'contacted' }),
  ], S, NOW);
  expect(q.queue.map((l) => l.id)).toEqual(['due', 'new1', 'new2']);
  expect(q.later.map((l) => l.id)).toEqual(['later']);
});

test('ניסיון חוזר: בעוד 3 שעות, לא בערב ולא בשבת', () => {
  const at = (d, h) => new Date(retryTime(new Date(2026, 11, d, h).getTime()));
  expect([at(23, 10).getDate(), at(23, 10).getHours()]).toEqual([23, 13]);
  expect([at(23, 17).getDate(), at(23, 17).getHours()]).toEqual([24, 10]);
  expect([at(23, 23).getDate(), at(23, 23).getHours()]).toEqual([24, 10]);
  expect([at(25, 18).getDate(), at(25, 18).getHours()]).toEqual([27, 10]); // שישי בערב -> ראשון
});

test('חיפוש לפי שם, מספר בתור וטלפון', () => {
  const all = [L('דנה', { phone: '0500000001', no: 123 }), L('יוסי', { phone: '0500000002', tags: ['דחוף'] })];
  expect(filterLeads(all, { q: '000-0002' }).length).toBe(1);
  expect(filterLeads(all, { q: '123' }).length).toBe(1);
  expect(filterLeads(all, { q: 'דחוף' })[0].id).toBe('יוסי');
  expect(filterLeads(all, { assignee: 'none' }).length).toBe(2);
});

test('סיכום', () => {
  const s = summary([L('a', { status: 'won', value: 100, source: 'wa' }), L('b', { value: 50, source: 'wa' }), L('old', { createdAt: 1, value: 7 })], S, NOW - 24 * H);
  expect([s.total, s.won, s.wonValue, s.openValue]).toEqual([2, 1, 100, 57]);
  expect(s.bySource).toEqual([{ id: 'wa', total: 2, won: 1 }]);
});

test('Excel: עברית, מירכאות ונוסחאות', () => {
  const csv = toCsv([L('=1+1', { answers: [{ id: 'x', type: 'text', label: 'הערה', value: 'אמר "כן"' }], phone: '+12125550100' })], S);
  expect(csv.startsWith('\ufeff')).toBe(true);
  expect(csv).toContain('"\'=1+1"');
  expect(csv).toContain('"\'+12125550100"');
  expect(csv).toContain('"אמר ""כן"""');
});

test('קישורים, הודעות וכתובות', () => {
  expect(waLink('0501234567', 'היי')).toBe('https://wa.me/972501234567?text=%D7%94%D7%99%D7%99');
  expect(fillTemplate('היי {שם}, מה נשמע?', { name: 'דנה כהן' })).toBe('היי דנה, מה נשמע?');
  expect(fillTemplate('היי {שם}, מה נשמע?', { name: '' })).toBe('היי, מה נשמע?');
  const link = formLink('abc', 'שלט בכניסה', 'https://x.dev/');
  expect(parseRoute(link.slice(link.indexOf('#')))).toEqual({ screen: 'public', id: 'abc', src: 'שלט בכניסה' });
  expect(parseRoute('#/?x=1').screen).toBe('today');
  expect(ago(NOW - 2 * H, NOW)).toBe('שעתיים');
});
