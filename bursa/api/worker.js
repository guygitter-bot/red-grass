// השרת של "בורסאי" (Cloudflare Worker): נתוני שוק חיים, ניתוח ותחזיות, תיק, התראות לטלפון וצ'אט עם AI.
// כל הבקשות: POST עם JSON. חוץ מ-/status, /setup, /login – צריך Authorization: Bearer <token>.
//   /status -> {hasPassword} · /setup {password} -> {token} (פעם ראשונה) · /login {password} -> {token} · /logout
//   /home -> {indices, open, outlook, buys, sells, scanned, unread, orb} (orb = פריצות בוקר: {t, date, minutes, items, scanned, note} או null)
//   /quotes {symbols} -> {quotes} · /stock {symbol, range} -> {quote, candles, analysis, forecast, backtest, news, opinion}
//   /bars {symbol, mode: 'daily'|'intraday'} -> {candles} (יומי ל-2 שנים / 5 דקות ל-60 יום; למכונת הזמן ולמתכנן העסקה)
//   /opinion {symbol, refresh?} -> {opinion} (AI) · /search {q} -> {results}
//   /data -> {watch, holdings, demo, palerts, settings, signals}
//   /watch {symbol, remove?} · /holding {holding} · /holding/delete {id} · /demo/trade {symbol, side, qty} · /demo/reset
//   /price-alert {symbol, op, price} · /price-alert/delete {id} · /alerts · /alerts/read · /settings {...}
//   /chat {text} -> {messages} · /chat/history · /chat/clear
//   /push/key · /push/subscribe {sub} · /push/unsubscribe {endpoint} · /push/test
//   /earnings {symbol} -> {earnings} | {unavailable} (דוחות רבעוניים מ-SEC EDGAR, רק חברות אמריקאיות; earnings.js)
//   /congress {symbol?, member?} -> {rows, members, updated} (עסקאות חברי קונגרס, דיווחי PTR ציבוריים; congress.js)
//   איסוף הדיווחים מ-GitHub Actions (bursa-congress.yml): /congress/known -> {docs} · /congress/ingest {reports} -> {ok, docs, rows, alerts}
//     רק עם כותרת x-ingest-key (HMAC של טקסט קבוע עם ANTHROPIC_API_KEY, `ingestKey`) – אף כתובת אחרת לא מקבלת אותה, ובלי סיסמה היא לא עובדת
//   חיבור מאפליקציית "צוות" (הבוט 📈 בורסאי, tsevet/api/bursa.js): כותרת x-team-link עם מפתח שנגזר מהמפתח של Claude
//   (אותו סוד בשני השרתים, ולכן אין סוד חדש להגדיר). מותרות רק הפעולות שב-TEAM_ROUTES.
// הפרטים והמנוע שרץ ברקע: market.js
import { Market } from './market.js';

// מה הבוט של "צוות" יכול לעשות כאן: לקרוא נתונים ולנהל רשימת מעקב, תיק (רישום), תיק דמה והתראות מחיר.
// בלי סיסמה, כניסה, התראות לטלפון, איפוס תיק הדמה או מחיקת הצ'אט
export const TEAM_ROUTES = ['/home', '/quotes', '/stock', '/opinion', '/search', '/data', '/watch', '/holding', '/holding/delete',
  '/demo/trade', '/price-alert', '/price-alert/delete', '/alerts'];

// המפתח המשותף: HMAC של טקסט קבוע עם המפתח של Claude (אותה פונקציה ב-tsevet/api/bursa.js)
export async function teamKey(secret) {
  if (!secret) return '';
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('tsevet->bursa link v1'));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

// מפתח האיסוף של דיווחי הקונגרס: אותה נגזרת גם ב-workflow (Python), כך שאין סוד חדש להגדיר
export async function ingestKey(secret) {
  if (!secret) return '';
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const sig = await crypto.subtle.sign('HMAC', key, new TextEncoder().encode('bursa congress ingest v1'));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

const INGEST_PATHS = ['/congress/known', '/congress/ingest'];

function safeEqual(a, b) {
  a = String(a);
  b = String(b);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export { Market };

const MAX_BODY_BYTES = 64 * 1024;

function corsHeaders(request, env) {
  const origin = request.headers.get('origin') || '';
  const allowed = (env.ALLOWED_ORIGINS || '').split(',').map((o) => o.trim()).filter(Boolean);
  const headers = {
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
  if (allowed.includes(origin)) headers['access-control-allow-origin'] = origin;
  return headers;
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    const reply = (status, data) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'content-type': 'application/json' } });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const { pathname } = new URL(request.url);
    if (pathname === '/' || pathname === '/health') return reply(200, { ok: true, disabled: env.DISABLED === 'true' });
    // מושבתת: כל הכתובות עונות "הושבתה" (גם לבוט של "צוות" ולאיסוף הקונגרס)
    if (env.DISABLED === 'true') return reply(410, { error: 'האפליקציה הושבתה', disabled: true });
    if (!env.MARKET) return reply(503, { error: 'השרת לא מוגדר' });
    if (request.method !== 'POST' || !/^\/[a-z/-]{2,30}$/.test(pathname)) return reply(404, { error: 'לא נמצא' });

    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return reply(413, { error: 'גדול מדי' });

    // הבוט של "צוות": רק עם המפתח הנכון ורק לפעולות המותרות
    const link = request.headers.get('x-team-link');
    let team = false;
    if (link) {
      const expected = await teamKey(env.ANTHROPIC_API_KEY);
      if (!expected || !safeEqual(link, expected) || !TEAM_ROUTES.includes(pathname)) return reply(403, { error: 'אסור' });
      team = true;
    }

    // איסוף הקונגרס: רק עם המפתח הנכון ורק לשתי הכתובות שלו; המפתח בכתובת אחרת – אסור
    const ingestHeader = request.headers.get('x-ingest-key');
    const isIngestPath = INGEST_PATHS.includes(pathname);
    let ingest = false;
    if (isIngestPath || ingestHeader) {
      const expected = await ingestKey(env.ANTHROPIC_API_KEY);
      if (!isIngestPath || !ingestHeader || !expected || !safeEqual(ingestHeader, expected)) return reply(403, { error: 'אסור' });
      ingest = true;
    }

    const stub = env.MARKET.get(env.MARKET.idFromName('main'));
    const res = await stub.fetch(new Request(`https://market${pathname}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: request.headers.get('authorization') || '', ...(team ? { 'x-team': '1' } : {}), ...(ingest ? { 'x-ingest': '1' } : {}) },
      body: text,
    }));
    return reply(res.status, await res.json());
  },
};
