import { test } from 'node:test';
import assert from 'node:assert/strict';
import { buildEarnings, changesOf, loadEarnings, pickRevenue, quarterly, SEC_UA } from './earnings.js';

// עובדה מדומה בפורמט של SEC (companyconcept)
const f = (start, end, val, form = '10-Q', filed = '2026-01-01') => ({ start, end, val, form, filed, accn: `${end}-${val}` });

// שנה אחת: שלושה רבעונים + שנה שלמה (10-K) -> רבעון 4 נגזר
const FY25 = [
  f('2024-10-01', '2024-12-31', 100), f('2025-01-01', '2025-03-31', 110), f('2025-04-01', '2025-06-30', 120),
  f('2024-10-01', '2025-09-30', 460, '10-K'),
];
const FY26 = [
  f('2025-10-01', '2025-12-31', 112), f('2026-01-01', '2026-03-31', 121), f('2026-04-01', '2026-06-30', 132),
  f('2025-10-01', '2026-09-30', 500, '10-K'),
];

test('quarterly: three-month values, and Q4 = year minus three quarters', () => {
  const q = quarterly([...FY25, ...FY26]);
  assert.equal(q['2025-03-31'].value, 110);
  assert.equal(q['2025-09-30'].value, 130); // 460 - 100 - 110 - 120
  assert.equal(q['2025-09-30'].derived, true);
  assert.equal(q['2025-09-30'].start, '2025-07-01');
  assert.equal(q['2026-09-30'].value, 135); // 500 - 112 - 121 - 132
  assert.equal(Object.keys(quarterly([...FY25, ...FY26], false)).length, 6);
});

test('quarterly: ignores half-year / nine-month periods, bad rows and forms; the later filing wins', () => {
  const q = quarterly([
    f('2025-01-01', '2025-06-30', 230), f('2025-01-01', '2025-09-30', 360), // תקופות מצטברות
    f('2025-10-01', '2025-12-31', 50, '8-K'), { start: '2025-10-01', end: '2025-12-31', val: 'x', form: '10-Q' },
    f('2025-10-01', '2025-12-31', 100, '10-Q', '2026-02-01'), f('2025-10-01', '2025-12-31', 105, '10-Q/A', '2026-03-01'),
  ]);
  assert.deepEqual(Object.keys(q), ['2025-12-31']);
  assert.equal(q['2025-12-31'].value, 105);
});

test('pickRevenue: the tag with the newest quarter wins', () => {
  const old = { '2018-03-31': { value: 1 }, '2018-06-30': { value: 1 } };
  const fresh = { '2026-06-30': { value: 9 } };
  assert.equal(pickRevenue([old, fresh]), fresh);
  assert.deepEqual(pickRevenue([{}, {}]), {});
});

test('buildEarnings: margins, yoy, ttm and plain-Hebrew changes', () => {
  const q = (arr) => quarterly(arr);
  const revenue = q([...FY25, ...FY26]);
  const operating = q([f('2025-10-01', '2025-12-31', 30), f('2026-01-01', '2026-03-31', 30), f('2026-04-01', '2026-06-30', 30), f('2025-10-01', '2026-09-30', 100, '10-K'),
    f('2024-10-01', '2024-12-31', 30), f('2025-01-01', '2025-03-31', 33), f('2025-04-01', '2025-06-30', 36), f('2024-10-01', '2025-09-30', 130, '10-K')]);
  const net = q([...FY25, ...FY26].map((x) => ({ ...x, val: x.val / 10 })));
  const b = buildEarnings({ revenue, operating, net }, { quarters: 6, now: Date.parse('2026-10-15') });
  assert.equal(b.rows.length, 6);
  assert.equal(b.latestEnd, '2026-09-30');
  const cur = b.rows[0];
  assert.equal(cur.revenue, 135);
  assert.equal(cur.revenueYoy, 3.8); // 135 מול 130
  assert.equal(cur.netMargin, 10);
  assert.equal(cur.operatingMargin, 7.4); // (100 - 30*3) / 135
  assert.equal(b.ttm.revenue, 500);
  assert.equal(b.stale, false);
  assert.ok(b.changes.some((s) => s.startsWith('ההכנסות עלו 4% לעומת הרבעון המקביל אשתקד')));
  assert.equal(buildEarnings({}), null);
});

test('changesOf: sentences come only from the numbers', () => {
  const row = { revenueYoy: -12.4, operatingMargin: 20, prevOperatingMargin: 25.2, grossMargin: 40.2, prevGrossMargin: 40, netIncome: 5, netIncomeYoy: -50, operatingIncome: 8, eps: 1.234, epsYoy: -48.7, derived: false };
  const out = changesOf([row]);
  assert.ok(out.includes('ההכנסות ירדו 12% לעומת הרבעון המקביל אשתקד'));
  assert.ok(out.includes('שולי הרווח התפעולי ירדו מ-25.2% ל-20%'));
  assert.ok(!out.some((s) => s.includes('הגולמי'))); // הפרש קטן מנקודה – לא מוזכר
  assert.ok(out.includes('הרווח הנקי ירד 50% לעומת הרבעון המקביל אשתקד'));
  assert.ok(out.some((s) => s.startsWith('הרווח למניה ירד ל-$1.23')));
  assert.ok(changesOf([{ netIncome: -3, derived: false }]).includes('החברה הפסידה ברבעון האחרון'));
  assert.ok(changesOf([{ netIncome: 3, netIncomeYoy: 150, derived: false }]).length === 1);
  assert.deepEqual(changesOf([]), []);
});

// ---- רשת מדומה של SEC ----
function fakeSec(log = []) {
  const conceptBody = (arr) => ({ units: { USD: arr } });
  return async (url, opts) => {
    log.push({ url, ua: opts?.headers?.['user-agent'] });
    if (url.endsWith('company_tickers.json')) return Response.json({ 0: { cik_str: 320193, ticker: 'AAPL', title: 'Apple' } });
    if (url.includes('/CIK0000320193/us-gaap/RevenueFromContractWithCustomerExcludingAssessedTax.json')) return Response.json(conceptBody([...FY25, ...FY26]));
    if (url.includes('/NetIncomeLoss.json')) return Response.json(conceptBody([...FY25, ...FY26].map((x) => ({ ...x, val: x.val / 10 }))));
    if (url.includes('/EarningsPerShareDiluted.json')) return Response.json({ units: { 'USD/shares': [f('2026-04-01', '2026-06-30', 1.5)] } });
    if (url.includes('/CIK0000000001/')) return new Response('', { status: 500 });
    return new Response('', { status: 404 });
  };
}
const memStorage = () => {
  const m = new Map();
  return { m, get: async (k) => structuredClone(m.get(k)), put: async (k, v) => { m.set(k, structuredClone(v)); } };
};

test('loadEarnings: US symbol -> summary, cached CIK only, identity header, request budget', async () => {
  const log = [];
  const storage = memStorage();
  const now = Date.parse('2026-10-15');
  const r = await loadEarnings({ fetchFn: fakeSec(log), storage, symbol: 'aapl', now });
  assert.equal(r.earnings.symbol, 'AAPL');
  assert.equal(r.earnings.rows[0].revenue, 135);
  assert.ok(log.length <= 8);
  assert.ok(log.every((x) => x.ua === SEC_UA));
  assert.deepEqual(storage.m.get('cik:AAPL').cik, '0000320193');
  assert.ok(!JSON.stringify([...storage.m.values()]).includes('Apple')); // לא נשמר הקובץ הגדול
  // פעם שנייה: מהמטמון, בלי רשת
  const before = log.length;
  assert.deepEqual(await loadEarnings({ fetchFn: fakeSec(log), storage, symbol: 'AAPL', now: now + 3600e3 }), r);
  assert.equal(log.length, before);
  // אחרי 12 שעות: מחשבים שוב, בלי להוריד שוב את קובץ הסמלים
  await loadEarnings({ fetchFn: fakeSec(log), storage, symbol: 'AAPL', now: now + 13 * 3600e3 });
  assert.equal(log.slice(before).filter((x) => x.url.endsWith('company_tickers.json')).length, 0);
});

test('loadEarnings: unavailable for .TA, indices, unknown symbols and SEC errors (soft, Hebrew)', async () => {
  const storage = memStorage();
  const now = Date.parse('2026-10-15');
  for (const s of ['LUMI.TA', '^GSPC', 'ILS=X', '']) assert.match((await loadEarnings({ fetchFn: fakeSec(), storage, symbol: s, now })).unavailable, /אמריקאיות/);
  const none = await loadEarnings({ fetchFn: fakeSec(), storage, symbol: 'SPY', now });
  assert.match(none.unavailable, /לא נמצאו/);
  assert.equal(storage.m.get('cik:SPY').cik, ''); // "לא נמצא" נשמר (7 ימים)
  const down = await loadEarnings({ fetchFn: async () => { throw new Error('boom'); }, storage: memStorage(), symbol: 'AAPL', now });
  assert.match(down.unavailable, /SEC/);
  const s500 = memStorage();
  await s500.put('cik:BOOM', { cik: '0000000001', t: now });
  assert.match((await loadEarnings({ fetchFn: fakeSec(), storage: s500, symbol: 'BOOM', now })).unavailable, /SEC/);
});
