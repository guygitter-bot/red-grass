// עסקאות חברי הקונגרס (בית הנבחרים): דיווחי PTR ציבוריים לפי חוק STOCK, כפי שמפורסמים ב-disclosures-clerk.house.gov.
// קובצי ה-PDF לא נקראים בשרת (Worker) – פעמיים ביום `.github/workflows/bursa-congress.yml` קורא אותם
// (`bursa/congress/sync.py`, trader-pelosi, MIT) ושולח לכאן שורות מוכנות ל-/congress/ingest (עם מפתח נגזר, ראו worker.js).
// כל שדה שמגיע מבחוץ נבדק ומקוצר כאן. הדיווחים מגיעים ימים עד שבועות אחרי העסקה, הסכומים הם טווחים –
// לא מידע פנימי ולא ייעוץ השקעות.

export const MAX_ROWS = 1500;
export const MAX_DOCS = 3000;
export const CHUNK = 250; // שורות בכל מפתח אחסון (מגבלת ערך ב-Durable Object היא 128KB)
export const TYPES = ['purchase', 'sale', 'partial sale', 'exchange'];
export const TYPE_HE = { purchase: 'קנייה', sale: 'מכירה', 'partial sale': 'מכירה חלקית', exchange: 'חילופין' };
const OWNERS = ['', 'SP', 'JT', 'DC'];
const DOC_RE = /^\d{6,10}$/;
const TICKER_RE = /^[A-Z][A-Z0-9.\-]{0,9}$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;
const DISTRICT_RE = /^[A-Z]{2}\d{0,2}$/;
const DAY = 86400000;

const clean = (s, max) => String(s ?? '').replace(/[\u0000-\u001f<>]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, max);
const validDate = (s) => typeof s === 'string' && DATE_RE.test(s) && !Number.isNaN(Date.parse(`${s}T00:00:00Z`)) && new Date(`${s}T00:00:00Z`).toISOString().slice(0, 10) === s;
const daysBetween = (a, b) => Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / DAY);

export const ptrUrl = (year, doc) => `https://disclosures-clerk.house.gov/public_disc/ptr-pdfs/${year}/${doc}.pdf`;

// מנקה גוף בקשת ingest: {reports:[{doc, year, member, district, filed, rows:[{owner, ticker, asset, type, date, amount}]}]}
// מחזיר {docs: [מזהים תקינים], rows: [שורות נקיות]}; דיווח או שורה לא תקינים מדולגים
export function sanitizeReports(body, today = new Date().toISOString().slice(0, 10)) {
  const docs = [];
  const rows = [];
  for (const rep of (Array.isArray(body?.reports) ? body.reports : []).slice(0, 10)) {
    const doc = String(rep?.doc ?? '');
    if (!DOC_RE.test(doc) || !validDate(rep?.filed) || rep.filed > today) continue;
    docs.push(doc);
    const member = clean(rep.member, 60);
    if (!member) continue;
    const year = Number(rep.year) >= 2012 && Number(rep.year) <= 2100 ? Number(rep.year) : Number(rep.filed.slice(0, 4));
    const district = DISTRICT_RE.test(String(rep.district || '')) ? rep.district : '';
    (Array.isArray(rep.rows) ? rep.rows : []).slice(0, 80).forEach((r, i) => {
      const ticker = String(r?.ticker || '').toUpperCase();
      if (!TICKER_RE.test(ticker) || !TYPES.includes(r?.type) || !validDate(r?.date) || r.date > rep.filed) return;
      const owner = OWNERS.includes(String(r.owner || '')) ? String(r.owner || '') : '';
      rows.push({
        id: `${doc}:${i}`, doc, year, member, district, owner, ticker,
        asset: clean(r.asset, 80), type: r.type, date: r.date, filed: rep.filed,
        amount: clean(r.amount, 60), lateDays: Math.max(0, daysBetween(r.date, rep.filed)),
      });
    });
  }
  return { docs, rows };
}

// מיזוג שורות חדשות לרשימה: בלי כפילויות (doc + מספר שורה), החדשות ביותר לפי תאריך דיווח, עד MAX_ROWS
export function mergeRows(existing, incoming, max = MAX_ROWS) {
  const byId = new Map();
  for (const r of existing || []) byId.set(r.id, r);
  const added = [];
  for (const r of incoming || []) {
    if (!byId.has(r.id)) added.push(r);
    byId.set(r.id, r);
  }
  const all = [...byId.values()].sort((a, b) => (a.filed < b.filed ? 1 : a.filed > b.filed ? -1 : a.date < b.date ? 1 : a.date > b.date ? -1 : a.id < b.id ? 1 : -1)).slice(0, max);
  const kept = new Set(all.map((r) => r.id));
  return { rows: all, added: added.filter((r) => kept.has(r.id)) };
}

export function mergeDocs(existing, incoming, max = MAX_DOCS) {
  return [...new Set([...(incoming || []), ...(existing || [])])].slice(0, max);
}

export const chunkRows = (rows, size = CHUNK) => {
  const out = [];
  for (let i = 0; i < rows.length; i += size) out.push(rows.slice(i, i + size));
  return out;
};

// סינון לתצוגה: לפי מניה ו/או חבר קונגרס; עד 100 שורות, ורשימת החברים הפעילים ביותר
export function viewCongress(rows, { symbol, member } = {}) {
  const counts = new Map();
  for (const r of rows) counts.set(r.member, (counts.get(r.member) || 0) + 1);
  const members = [...counts.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1)).slice(0, 12).map(([name, n]) => ({ name, n }));
  const sym = String(symbol || '').toUpperCase();
  const mem = clean(member, 60).toLowerCase();
  const picked = rows.filter((r) => (!sym || r.ticker === sym) && (!mem || r.member.toLowerCase().includes(mem))).slice(0, 100)
    .map((r) => ({ ...r, url: ptrUrl(r.year, r.doc) }));
  return { rows: picked, members };
}

// שורות שמצדיקות התראה: דיווח שהוגש בשבוע האחרון, במניה שאצל המשתמשת; התראה אחת לכל מסמך+מניה
export function alertTargets(added, personal, today = new Date().toISOString().slice(0, 10), maxAlerts = 10) {
  const mine = new Set((personal || []).map((s) => String(s).toUpperCase()));
  const since = new Date(Date.parse(`${today}T00:00:00Z`) - 7 * DAY).toISOString().slice(0, 10);
  const seen = new Set();
  const out = [];
  for (const r of added) {
    const key = `${r.doc}:${r.ticker}`;
    if (!mine.has(r.ticker) || r.filed < since || seen.has(key)) continue;
    seen.add(key);
    out.push(r);
    if (out.length >= maxAlerts) break;
  }
  return out;
}
