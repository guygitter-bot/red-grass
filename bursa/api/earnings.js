// דוחות רבעוניים של חברות אמריקאיות, ישירות מהדוחות הרשמיים ב-SEC EDGAR (XBRL), בלי מפתח.
// השיטה מבוססת על trader-analyst/facts.py (day-trader-skill, MIT): רבעון = ערך של כ-3 חודשים;
// רבעון 4 = השנה (10-K) פחות שלושת הרבעונים. רק מספרים – בלי המלצה, ולא ייעוץ השקעות.
// עד 8 בקשות ל-SEC בכל חישוב: מיפוי סמל->CIK (רק כשחסר), עד 3 תגיות הכנסות, ועוד 4 מדדים.
// פונקציות החישוב טהורות (בבדיקות); הרשת והאחסון בפונקציה `loadEarnings`.

// SEC דורש זיהוי של האפליקציה (בלי מייל)
export const SEC_UA = 'bursa-app/1.0 (+https://bursa-app.pages.dev)';
const TICKERS_URL = 'https://www.sec.gov/files/company_tickers.json';
const CONCEPT_URL = (cik, tag) => `https://data.sec.gov/api/xbrl/companyconcept/CIK${cik}/us-gaap/${tag}.json`;

// תגיות ההכנסות לפי הסדר של facts.py (הקבצים של חברות שונות משתמשים בתגיות שונות; בוחרים את הטרייה ביותר)
export const REVENUE_TAGS = ['RevenueFromContractWithCustomerExcludingAssessedTax', 'Revenues', 'RevenuesNetOfInterestExpense'];
const EARN_TTL = 12 * 3600 * 1000;
const CIK_TTL = 90 * 24 * 3600 * 1000;
const NOT_FOUND_TTL = 7 * 24 * 3600 * 1000;
const DAY = 86400000;
const FORMS = ['10-Q', '10-K', '20-F', '40-F'];

export const US_FILER_RE = /^[A-Z]{1,5}(-[A-Z])?$/;
const MSG_NOT_US = 'דוחות רבעוניים מה-SEC קיימים רק לחברות אמריקאיות (לא למניות בתל אביב, מדדים או מטבעות).';
const MSG_NOT_FOUND = 'לא נמצאו דוחות רבעוניים לסמל הזה – ייתכן שזו קרן סל, מדד, או חברה שאינה מדווחת ל-SEC.';
const MSG_SEC_DOWN = 'לא הצלחנו להגיע לדוחות הרשמיים (SEC) כרגע. נסו שוב עוד מעט.';

const dayMs = (iso) => Date.parse(`${iso}T00:00:00Z`);
const daysBetween = (a, b) => Math.round((dayMs(b) - dayMs(a)) / DAY);
const r1 = (x) => (x == null || !Number.isFinite(x) ? null : Math.round(x * 10) / 10);
const addDays = (iso, n) => new Date(dayMs(iso) + n * DAY).toISOString().slice(0, 10);

// ---------- חישוב (פונקציות טהורות) ----------

// {end: {value, start, end, derived, filed}} של ערכי רבעון, מתוך רשימת העובדות הגולמית של תגית אחת.
// ערך שדווח כמה פעמים (דוח מאוחר חוזר עליו כהשוואה) – הדיווח המאוחר גובר (תיקונים)
export function quarterly(facts, deriveQ4 = true) {
  const latest = new Map();
  for (const f of facts || []) {
    if (!f || !f.start || !f.end || !Number.isFinite(f.val) || !FORMS.includes(String(f.form || '').split('/')[0])) continue;
    const key = `${f.start}|${f.end}`;
    const cur = latest.get(key);
    if (!cur || `${f.filed || ''}${f.accn || ''}` > `${cur.filed || ''}${cur.accn || ''}`) latest.set(key, f);
  }
  const q = {};
  const years = [];
  for (const f of latest.values()) {
    const days = daysBetween(f.start, f.end);
    if (days >= 80 && days <= 100) q[f.end] = { value: f.val, start: f.start, end: f.end, derived: false, filed: f.filed || null };
    else if (days >= 350 && days <= 380) years.push(f);
  }
  if (deriveQ4) {
    for (const y of years) {
      if (q[y.end]) continue;
      const inside = Object.values(q).filter((v) => v.start >= y.start && v.end < y.end).sort((a, b) => (a.end < b.end ? -1 : 1));
      if (inside.length !== 3) continue;
      q[y.end] = { value: y.val - inside.reduce((s, v) => s + v.value, 0), start: addDays(inside[2].end, 1), end: y.end, derived: true, filed: y.filed || null };
    }
  }
  return q;
}

// הערך מאותו רבעון שנה קודם (365 ימים ± 10)
function yearAgo(series, end) {
  const target = dayMs(end) - 365 * DAY;
  let best = null;
  for (const e of Object.keys(series)) {
    const gap = Math.abs(dayMs(e) - target) / DAY;
    if (gap <= 10 && (!best || gap < best[0])) best = [gap, e];
  }
  return best ? series[best[1]] : null;
}

const pct = (a, b) => (a == null || !b ? null : r1((100 * (a - b)) / Math.abs(b)));
const margin = (part, whole) => (part == null || !whole ? null : r1((100 * part) / whole));

// מבין כמה תגיות הכנסות: זו עם הרבעון הכי חדש (ובשוויון – עם יותר רבעונים)
export function pickRevenue(seriesList) {
  let best = null;
  for (const s of seriesList) {
    const ends = Object.keys(s || {}).sort();
    if (!ends.length) continue;
    const key = [ends.at(-1), ends.length];
    if (!best || key[0] > best.key[0] || (key[0] === best.key[0] && key[1] > best.key[1])) best = { key, s };
  }
  return best ? best.s : {};
}

// הטבלה: עד n רבעונים אחרונים, עם שולי רווח וצמיחה לעומת הרבעון המקביל אשתקד
export function buildEarnings({ revenue = {}, gross = {}, operating = {}, net = {}, eps = {} }, { quarters = 6, now = Date.now() } = {}) {
  const ends = [...new Set([...Object.keys(revenue), ...Object.keys(net)])].sort().reverse().slice(0, quarters);
  if (!ends.length) return null;
  const rows = ends.map((end) => {
    const r = revenue[end]?.value ?? null;
    const gp = gross[end]?.value ?? null;
    const oi = operating[end]?.value ?? null;
    const ni = net[end]?.value ?? null;
    const e = eps[end]?.value ?? null;
    const prior = { revenue: yearAgo(revenue, end), net: yearAgo(net, end), eps: yearAgo(eps, end), gross: yearAgo(gross, end), operating: yearAgo(operating, end) };
    const priorRev = prior.revenue?.value ?? null;
    return {
      end,
      derived: !!(revenue[end]?.derived || net[end]?.derived),
      revenue: r, grossProfit: gp, operatingIncome: oi, netIncome: ni,
      eps: e == null ? null : Math.round(e * 100) / 100,
      grossMargin: margin(gp, r), operatingMargin: margin(oi, r), netMargin: margin(ni, r),
      revenueYoy: pct(r, priorRev),
      netIncomeYoy: pct(ni, prior.net?.value),
      epsYoy: pct(e, prior.eps?.value),
      // שולי הרווח התפעולי של הרבעון המקביל אשתקד (להשוואה במשפטים)
      prevOperatingMargin: margin(prior.operating?.value ?? null, priorRev),
      prevGrossMargin: margin(prior.gross?.value ?? null, priorRev),
      prevNetMargin: margin(prior.net?.value ?? null, priorRev),
    };
  });
  const ttm = {};
  for (const [key, s] of [['revenue', revenue], ['netIncome', net]]) {
    const last4 = Object.keys(s).sort().slice(-4);
    if (last4.length === 4 && daysBetween(last4[0], last4[3]) < 300) ttm[key] = last4.reduce((sum, e) => sum + s[e].value, 0);
  }
  const lastEnd = rows[0].end;
  const filed = [revenue[lastEnd]?.filed, net[lastEnd]?.filed].filter(Boolean).sort().at(-1) || null;
  const out = { rows, ttm, latestEnd: lastEnd, filed, stale: (now - dayMs(lastEnd)) / DAY > 200 };
  out.changes = changesOf(rows);
  return out;
}

const word = (v, up, down, same = 'כמעט לא השתנו') => (v == null ? null : Math.abs(v) < 0.5 ? same : v > 0 ? up : down);

// משפטים פשוטים בעברית: מה השתנה ברבעון האחרון, רק מתוך המספרים
export function changesOf(rows) {
  const cur = rows?.[0];
  if (!cur) return [];
  const out = [];
  const abs = (v) => Math.abs(v).toFixed(0);
  if (cur.revenueYoy != null) {
    const w = word(cur.revenueYoy, 'עלו', 'ירדו');
    out.push(w === 'כמעט לא השתנו' ? 'ההכנסות כמעט לא השתנו לעומת הרבעון המקביל אשתקד' : `ההכנסות ${w} ${abs(cur.revenueYoy)}% לעומת הרבעון המקביל אשתקד`);
  }
  const margins = [['שולי הרווח הגולמי', cur.grossMargin, cur.prevGrossMargin], ['שולי הרווח התפעולי', cur.operatingMargin, cur.prevOperatingMargin], ['שולי הרווח הנקי', cur.netMargin, cur.prevNetMargin]];
  for (const [name, now, before] of margins) {
    if (now != null && before != null && Math.abs(now - before) >= 1) out.push(`${name} ${now > before ? 'עלו' : 'ירדו'} מ-${before}% ל-${now}%`);
  }
  if (cur.netIncome != null) {
    const before = cur.netIncome !== 0 && cur.netIncomeYoy != null ? cur.netIncome / (1 + cur.netIncomeYoy / 100) : null;
    if (cur.netIncome < 0) out.push('החברה הפסידה ברבעון האחרון');
    else if (before != null && before < 0) out.push('החברה עברה מהפסד לרווח לעומת הרבעון המקביל אשתקד');
    else if (cur.netIncomeYoy != null) {
      const w = word(cur.netIncomeYoy, 'עלה', 'ירד', null);
      if (w) out.push(`הרווח הנקי ${w} ${abs(cur.netIncomeYoy)}% לעומת הרבעון המקביל אשתקד`);
    }
  }
  if (cur.eps != null && cur.epsYoy != null) {
    const w = word(cur.epsYoy, 'עלה', 'ירד', null);
    if (w) out.push(`הרווח למניה ${w} ל-$${cur.eps.toFixed(2)} (${cur.epsYoy > 0 ? '+' : '-'}${abs(cur.epsYoy)}%)`);
  }
  if (cur.netIncome != null && cur.operatingIncome != null && cur.netIncome > cur.operatingIncome && cur.operatingIncome > 0) {
    out.push('הרווח הנקי גבוה מהרווח התפעולי – כנראה יש רווחים מחוץ לעסק (השקעות, מס). כדאי לקרוא את הדוח');
  }
  if (cur.derived) out.push('הרבעון האחרון חושב מהדוח השנתי פחות שלושת הרבעונים הקודמים');
  return out.slice(0, 6);
}

// ---------- רשת ואחסון ----------

class SecError extends Error {}

async function secJson(fetchFn, url) {
  let res;
  try {
    res = await fetchFn(url, { headers: { 'user-agent': SEC_UA, accept: 'application/json' }, signal: AbortSignal.timeout(12000) });
  } catch {
    throw new SecError('network');
  }
  if (res.status === 404) return null;
  if (!res.ok) throw new SecError(`SEC ${res.status}`);
  try {
    return await res.json();
  } catch {
    throw new SecError('bad json');
  }
}

// סמל -> CIK (10 ספרות). הקובץ הגדול נטען רק כשחסר, ונשמר רק ה-CIK של הסמל הזה
async function cikFor(fetchFn, storage, symbol, now) {
  const stored = await storage.get(`cik:${symbol}`);
  if (stored && now - stored.t < (stored.cik ? CIK_TTL : NOT_FOUND_TTL)) return stored.cik || null;
  const all = await secJson(fetchFn, TICKERS_URL);
  if (!all) throw new SecError('no tickers');
  const hit = Object.values(all).find((x) => String(x?.ticker || '').toUpperCase() === symbol);
  const cik = hit ? String(hit.cik_str).padStart(10, '0') : '';
  await storage.put(`cik:${symbol}`, { cik, t: now });
  return cik || null;
}

async function conceptSeries(fetchFn, cik, tag, unit = 'USD', deriveQ4 = true) {
  const data = await secJson(fetchFn, CONCEPT_URL(cik, tag));
  return quarterly(data?.units?.[unit] || [], deriveQ4);
}

// הכנסות: מנסים תגיות לפי הסדר ועוצרים כשיש רבעון טרי (עד 3 בקשות)
async function revenueSeries(fetchFn, cik, now) {
  const found = [];
  for (const tag of REVENUE_TAGS) {
    const s = await conceptSeries(fetchFn, cik, tag);
    found.push(s);
    const last = Object.keys(s).sort().at(-1);
    if (last && (now - dayMs(last)) / DAY < 150) break;
  }
  return pickRevenue(found);
}

// הכול ביחד: {earnings} או {unavailable}. storage = {get, put} של ה-Durable Object
export async function loadEarnings({ fetchFn, storage, symbol, now = Date.now() }) {
  const sym = String(symbol || '').toUpperCase();
  if (!US_FILER_RE.test(sym)) return { unavailable: MSG_NOT_US };
  try {
    const cached = await storage.get(`earn:${sym}`);
    if (cached && now - cached.t < EARN_TTL) return cached.data;
    const cik = await cikFor(fetchFn, storage, sym, now);
    if (!cik) return { unavailable: MSG_NOT_FOUND };
    const [revenue, gross, operating, net, eps] = await Promise.all([
      revenueSeries(fetchFn, cik, now),
      conceptSeries(fetchFn, cik, 'GrossProfit'),
      conceptSeries(fetchFn, cik, 'OperatingIncomeLoss'),
      conceptSeries(fetchFn, cik, 'NetIncomeLoss'),
      conceptSeries(fetchFn, cik, 'EarningsPerShareDiluted', 'USD/shares'),
    ]);
    const built = buildEarnings({ revenue, gross, operating, net, eps }, { now });
    if (!built) return { unavailable: MSG_NOT_FOUND };
    const data = { earnings: { symbol: sym, ...built, source: 'SEC EDGAR' } };
    await storage.put(`earn:${sym}`, { t: now, data });
    return data;
  } catch (e) {
    if (e instanceof SecError) return { unavailable: MSG_SEC_DOWN };
    throw e;
  }
}
