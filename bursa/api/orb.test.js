import { test } from 'node:test';
import assert from 'node:assert/strict';
import { orbAnalyze, orbCandidate, orbReady, parseSpark, isUsSymbol, sessionDate } from './orb.js';
import { Market } from './market.js';
import { parseChart } from './data.js';

const START = 1_800_000_000 - (1_800_000_000 % 86400) + 13 * 3600 + 30 * 60; // 13:30 UTC
const session = { start: START, end: START + 6.5 * 3600, tz: 'America/New_York', gmtoffset: -18000 };
const bar = (k, o, h, l, c, v = 1000) => ({ t: START + k * 300, o, h, l, c, v });
// טווח: גבוה 101, נמוך 99; הנר הרביעי (k=3) נסגר 101.5 = פריצה
const base = [bar(0, 100, 101, 99, 100), bar(1, 100, 100.5, 99.5, 100.2), bar(2, 100.2, 100.8, 99.8, 100.5)];

test('orb: first completed close above the range high is the trigger', () => {
  const candles = [...base, bar(3, 100.5, 101.2, 100.4, 100.9), bar(4, 100.9, 102, 100.8, 101.5, 3000), bar(5, 101.5, 102.5, 101.4, 102)];
  const now = START + 6 * 300 + 10; // הנר ה-5 (k=5) הושלם, k=6 עוד לא קיים
  const r = orbAnalyze(candles, session, now);
  assert.equal(r.orHigh, 101);
  assert.equal(r.orLow, 99);
  assert.equal(r.orMid, 100);
  assert.equal(r.trigger.price, 101.5);
  assert.equal(r.trigger.time, START + 5 * 300);
  assert.equal(r.trigger.pct, 0.5);
  assert.equal(r.volRatio, 3);
  assert.equal(r.last, 102);
  assert.equal(r.lastPct, 0.99);
});

test('orb: wick above the range high without a close is not a breakout; in-progress bar does not count', () => {
  const wick = [...base, bar(3, 100.5, 102, 100.4, 100.9)];
  assert.equal(orbAnalyze(wick, session, START + 5 * 300).trigger, null);
  const running = [...base, bar(3, 100.5, 102, 100.4, 101.8)];
  assert.equal(orbAnalyze(running, session, START + 3 * 300 + 60).trigger, null); // הנר עוד רץ
  assert.ok(orbAnalyze(running, session, START + 4 * 300).trigger);
});

test('orb: incomplete range, other days and bars outside the session are ignored', () => {
  assert.equal(orbAnalyze(base.slice(0, 2), session, START + 3000), null);
  assert.equal(orbAnalyze([base[0], base[2], bar(3, 1, 1, 1, 1)], session, START + 3000), null);
  const old = base.map((b) => ({ ...b, t: b.t - 86400 }));
  assert.equal(orbAnalyze(old, session, START + 3000), null);
  assert.equal(orbReady(session, START + 20 * 60), false);
  assert.equal(orbReady(session, START + 20 * 60 + 5), true);
  assert.equal(orbReady(session, session.end), false);
  assert.equal(orbReady(null, START), false);
});

test('orb: stage-1 candidate from closes only, spark parsing, US symbols', () => {
  const closes = [...base, bar(3, 0, 0, 0, 100.4), bar(4, 0, 0, 0, 100.6)].map((b) => ({ t: b.t, c: b.c }));
  assert.ok(orbCandidate(closes, session, START + 6 * 300));
  assert.equal(orbCandidate(closes.slice(0, 4), session, START + 6 * 300), null);
  const doc = { spark: { result: [{ symbol: 'aapl', response: [{ timestamp: [1, 2, 3], indicators: { quote: [{ close: [1, null, 3] }] } }] }, { symbol: 'X', response: [] }] } };
  assert.deepEqual(parseSpark(doc), { AAPL: [{ t: 1, c: 1 }, { t: 3, c: 3 }] });
  assert.deepEqual(['AAPL', 'LUMI.TA', '^GSPC', 'ILS=X', 'BTC-USD', 'BRK.B'].filter(isUsSymbol), ['AAPL']);
  assert.equal(sessionDate(session), new Date((START - 18000) * 1000).toISOString().slice(0, 10));
});

test('parseChart exposes the regular session from Yahoo meta', () => {
  const p = parseChart({ meta: { symbol: 'SPY', exchangeTimezoneName: 'America/New_York', currentTradingPeriod: { regular: { start: 10, end: 20, gmtoffset: -18000 } } }, timestamp: [], indicators: { quote: [{}] } });
  assert.deepEqual(p.session, { start: 10, end: 20, tz: 'America/New_York', gmtoffset: -18000 });
  assert.equal(parseChart({ meta: { symbol: 'X' }, timestamp: [], indicators: { quote: [{}] } }).session, null);
});

function fakeStorage() {
  const m = new Map();
  return { get: async (k) => m.get(k), put: async (k, v) => void m.set(k, v), delete: async (k) => void m.delete(k), getAlarm: async () => null, setAlarm: async () => {} };
}

test('orbScan: spark filter, confirmation fetches, storage, soft failure and 10-minute throttle', async () => {
  const log = [];
  const full = [...base, bar(3, 100.5, 101.2, 100.4, 100.9), bar(4, 100.9, 102, 100.8, 101.5, 3000)];
  const chartDoc = (symbol, cs) => ({ chart: { result: [{ meta: { symbol, currency: 'USD', longName: `${symbol} Inc`, currentTradingPeriod: { regular: session } }, timestamp: cs.map((c) => c.t), indicators: { quote: [{ open: cs.map((c) => c.o), high: cs.map((c) => c.h), low: cs.map((c) => c.l), close: cs.map((c) => c.c), volume: cs.map((c) => c.v) }] } }] } });
  let sparkFails = false;
  const fetchFn = async (url) => {
    log.push(url);
    const u = new URL(url);
    if (u.pathname.startsWith('/v7/finance/spark')) {
      if (sparkFails) return new Response('', { status: 500 });
      const syms = u.searchParams.get('symbols').split(',');
      assert.ok(syms.length <= 20);
      const mk = (symbol, cs) => ({ symbol, response: [{ timestamp: cs.map((c) => c.t), indicators: { quote: [{ close: cs.map((c) => c.c) }] } }] });
      return Response.json({ spark: { result: syms.filter((s) => ['AAPL', 'MSFT'].includes(s)).map((s) => mk(s, s === 'AAPL' ? full : base)) } });
    }
    const symbol = decodeURIComponent(u.pathname.split('/').pop());
    return Response.json(chartDoc(symbol, full));
  };
  const market = new Market({ storage: fakeStorage() }, { FETCH: fetchFn });
  const now = START + 6 * 300 + 5;
  assert.equal(await market.orbScan(false, now), null);
  assert.equal(log.length, 0);
  assert.equal(await market.orbScan(true, START + 600), null); // הטווח עוד לא נסגר
  const res = await market.orbScan(true, now);
  assert.equal(res.items.length, 1);
  assert.equal(res.items[0].symbol, 'AAPL');
  assert.equal(res.items[0].trigger.price, 101.5);
  assert.equal(res.scanned, 2);
  assert.ok(log.filter((u) => u.includes('/v8/')).length <= 1 + 8);
  assert.equal((await market.home()).orb.items[0].symbol, 'AAPL');
  const calls = log.length;
  await market.orbScan(true, now + 60); // מוקדם מדי – מהאחסון
  assert.equal(log.length, calls);
  // כשל ב-spark לא מפיל: note בעברית
  const m2 = new Market({ storage: fakeStorage() }, { FETCH: fetchFn });
  sparkFails = true;
  const bad = await m2.orbScan(true, now);
  assert.equal(bad.items.length, 0);
  assert.match(bad.note, /לא נטענו/);
});
