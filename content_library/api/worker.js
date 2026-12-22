// השרת של "ספריית תוכן" (Cloudflare Worker). הנתונים ב-Durable Object אחד (Library, ראו library.js),
// הסרטונים והתמונות בדלי R2 (FILES).
//   POST /status                    -> {setup} האם עוד לא נקבעה סיסמה (פתוח)
//   POST /setup {password}          -> {token} פעם ראשונה: קביעת סיסמה
//   POST /login {password}          -> {token}
// מכאן רק מחובר (authorization: Bearer <token של כניסה, או המפתח ל-Claude>):
//   POST /get                       -> {role, items, stats}
//   POST /item {item}               -> שמירת פריט (התוכן בלבד)
//   POST /stats {id, stats}         -> שמירת המספרים של סרטון
//   POST /plan {id, plan}            -> לוח תכנון: מתי מעלים (רשימת מועדים לסרטון)
//   POST /delete {id}               -> מחיקת סרטון וקבציו (רק הבעלים)
//   POST /claude-key                -> מפתח חדש ל-Claude (רק הבעלים)   POST /claude-key-info -> {has, at}
//   POST /youtube-key {key}         -> המפתח של גוגל ליוטיוב (רק הבעלים; ריק = מחיקה)   POST /youtube-info -> {has, at, last}
//   POST /youtube-channel {page, handle} -> ערוץ לעמוד (סרטון חדש מתחבר לבד לפי הכותרת)   POST /youtube-link {vid, id, part}
//   POST /youtube-sync              -> לבדוק עכשיו את המספרים ביוטיוב (youtube.js; וגם לבד כל 3 שעות)
//   POST /refresh -> כמו /get, אחרי בדיקה מול יוטיוב וטיק-טוק (לכל היותר פעם ב-5 דקות) וסימון הלוח · { drafts }
//   POST /tiktok-app {secret} · /tiktok-connect {page} -> {url} · /tiktok-info · /tiktok-sync · /tiktok-link · /tiktok-disconnect (tiktok.js)
//   POST /tiktok-draft {id, video} -> שליחת הסרטון כטיוטה לתיבה בטיק-טוק · /tiktok-drafts {id?} -> הטיוטות והמצב שלהן
//   GET  /tiktok/callback?code&state -> חזרה מטיק-טוק אחרי האישור, ואז לאפליקציה
//   POST /team/stats {id, platform, phase, counts, posted, time}  -> מ"צוות" בלבד: כותרת x-team-link = TEAM_LINK (סוד)
//   POST /logout
//   PUT  /upload?type=mp4|jpg|png|webp  (גוף = הקובץ) -> {key}
//   PUT  /photo-upload?page&name&kind&w&h (גוף = JPG/PNG/WEBP עד 8MB) -> {photo}   POST /photos {page?} · /photo-update {id, name, kind} · /photo-delete {id} (רק הבעלים) – בנק תמונות
//   GET  /file/<key>[?dl=<שם>]      -> הקובץ (עם Range לנגן). המפתח אקראי וארוך – מי שאין לו אותו לא יכול לנחש.
// מהדפדפן מקבלים רק מהאתר של האפליקציה; בלי origin (Claude) – רק עם מפתח.
import { Library } from './library.js';
import { KEY_RE, MAX_PHOTO_BYTES, PAGES, PHOTO_KINDS } from './model.js';
import { newSecret, safeEqual } from './library.js';

export { Library };

const MAX_BODY_BYTES = 64 * 1024;
// מגבלת Workers היא 100MB לבקשה
export const MAX_FILE_BYTES = 95 * 1024 * 1024;
const ROUTES = ['/status', '/setup', '/login', '/logout', '/get', '/refresh', '/item', '/stats', '/delete', '/plan', '/claude-key', '/claude-key-info', '/youtube-key', '/youtube-info', '/youtube-sync', '/youtube-channel', '/youtube-link', '/tiktok-app', '/tiktok-connect', '/tiktok-disconnect', '/tiktok-info', '/tiktok-sync', '/tiktok-link', '/tiktok-draft', '/tiktok-drafts', '/photos', '/photo-update', '/photo-delete'];
const TYPES = { mp4: 'video/mp4', jpg: 'image/jpeg', png: 'image/png', webp: 'image/webp' };

// כתובת מותרת? (* בהגדרה = כל רצף אותיות)
export function originAllowed(origin, list) {
  return (list || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
    .some((pattern) => new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[a-z0-9-]+')}$`).test(origin));
}

function corsHeaders(request, env) {
  const origin = request.headers.get('origin') || '';
  const headers = {
    'access-control-allow-methods': 'GET, POST, PUT, OPTIONS',
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
  if (originAllowed(origin, env.ALLOWED_ORIGINS)) headers['access-control-allow-origin'] = origin;
  return headers;
}

// בדיקת סוג הקובץ לפי התוכן (לא לפי השם)
export function sniff(b) {
  if (b.length > 12 && b[4] === 0x66 && b[5] === 0x74 && b[6] === 0x79 && b[7] === 0x70) return 'mp4';
  if (b.length > 3 && b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return 'jpg';
  if (b.length > 8 && b[0] === 0x89 && b[1] === 0x50 && b[2] === 0x4e && b[3] === 0x47) return 'png';
  if (b.length > 12 && b[0] === 0x52 && b[1] === 0x49 && b[2] === 0x46 && b[3] === 0x46 && b[8] === 0x57 && b[9] === 0x45) return 'webp';
  return null;
}

// קובץ מהדלי, כולל קפיצה בנגן (Range)
async function serveFile(request, env, key, filename) {
  if (!KEY_RE.test(key) || !env.FILES) return new Response('Not found', { status: 404 });
  const range = request.headers.get('range');
  const obj = await env.FILES.get(key, range ? { range: request.headers } : undefined);
  if (!obj) return new Response('Not found', { status: 404 });
  const headers = {
    'content-type': obj.httpMetadata?.contentType || 'application/octet-stream',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; sandbox",
    'cross-origin-resource-policy': 'cross-origin',
    'access-control-allow-origin': '*',
    'accept-ranges': 'bytes',
    'cache-control': 'private, max-age=31536000, immutable',
  };
  if (filename) {
    const safe = filename.replace(/[^\w.-]/g, '_').slice(0, 80) || 'video.mp4';
    headers['content-disposition'] = `attachment; filename="${safe}"`;
  }
  if (obj.range && obj.size) {
    const offset = obj.range.offset ?? obj.size - obj.range.suffix;
    const length = obj.range.length ?? obj.size - offset;
    headers['content-range'] = `bytes ${offset}-${offset + length - 1}/${obj.size}`;
    headers['content-length'] = String(length);
    return new Response(obj.body, { status: 206, headers });
  }
  if (obj.size) headers['content-length'] = String(obj.size);
  return new Response(obj.body, { headers });
}

const lib = (env) => env.LIBRARY.get(env.LIBRARY.idFromName('main'));

async function ask(env, path, body, authorization = '') {
  const res = await lib(env).fetch(new Request(`https://library${path}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization }, body: JSON.stringify(body || {}) }));
  return { status: res.status, data: await res.json() };
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    const reply = (status, data) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' } });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const url = new URL(request.url);
    const { pathname } = url;
    if (pathname === '/' || pathname === '/health') return reply(200, { ok: true });
    if (request.method === 'GET' && pathname.startsWith('/file/')) return serveFile(request, env, pathname.slice(6), url.searchParams.get('dl'));
    if (!env.LIBRARY) return reply(503, { error: 'השרת לא מוגדר' });

    // חזרה מטיק-טוק (דפדפן, בלי סיסמה): הבדיקה לפי ה-state שנשמר ב-/tiktok-connect
    if (request.method === 'GET' && pathname === '/tiktok/callback') {
      const q = url.searchParams;
      const res = q.get('error') ? { status: 400, data: { error: q.get('error_description') || 'הבקשה בוטלה' } } : await ask(env, '/tiktok-callback', { code: q.get('code') || '', state: q.get('state') || '' });
      const app = String(env.APP_URL || 'https://sifriyat-tochen.pages.dev').replace(/\/$/, '');
      const msg = res.status === 200 ? 'טיק-טוק חובר ✓' : `החיבור לא הצליח: ${String(res.data.error || '').slice(0, 150)}`;
      const esc = (t) => t.replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[c]);
      const html = `<!doctype html><html lang="he" dir="rtl"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>טיק-טוק</title><body style="font-family:system-ui;text-align:center;padding:48px 16px"><h1 style="font-size:22px">${esc(msg)}</h1><p><a href="${app}/#/settings" style="font-size:18px">חזרה לספרייה</a></p></body></html>`;
      return new Response(html, { status: res.status === 200 ? 200 : 400, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'" } });
    }

    // מהדפדפן – רק מהאתר של האפליקציה
    const origin = request.headers.get('origin');
    if (origin && !cors['access-control-allow-origin']) return reply(403, { error: 'אסור' });
    const authorization = request.headers.get('authorization') || '';

    if (request.method === 'PUT' && pathname === '/upload') {
      const who = await ask(env, '/whoami', {}, authorization);
      if (who.status !== 200) return reply(who.status, who.data);
      if (!env.FILES) return reply(503, { error: 'אין דלי קבצים' });
      const declared = Number(request.headers.get('content-length') || 0);
      if (declared > MAX_FILE_BYTES) return reply(413, { error: 'הקובץ גדול מ-95MB' });
      const bytes = new Uint8Array(await request.arrayBuffer());
      if (bytes.byteLength > MAX_FILE_BYTES) return reply(413, { error: 'הקובץ גדול מ-95MB' });
      const ext = sniff(bytes);
      if (!ext) return reply(400, { error: 'צריך MP4, JPG, PNG או WEBP' });
      const key = `${ext === 'mp4' ? 'v' : 't'}/${newSecret(16)}.${ext}`;
      await env.FILES.put(key, bytes, { httpMetadata: { contentType: TYPES[ext] } });
      return reply(200, { key, size: bytes.byteLength });
    }

    // בנק תמונות: תמונה לדלי (p/…) + רשומה. עד 8MB, רק JPG / PNG / WEBP (לפי התוכן)
    if (request.method === 'PUT' && pathname === '/photo-upload') {
      const who = await ask(env, '/whoami', {}, authorization);
      if (who.status !== 200) return reply(who.status, who.data);
      if (!env.FILES) return reply(503, { error: 'אין דלי קבצים' });
      const q = url.searchParams;
      const page = q.get('page') || '';
      const kind = q.get('kind') || 'other';
      if (!PAGES.some(([p]) => p === page)) return reply(400, { error: 'עמוד לא מוכר' });
      if (!PHOTO_KINDS.some(([k]) => k === kind)) return reply(400, { error: 'סוג לא מוכר' });
      if (Number(request.headers.get('content-length') || 0) > MAX_PHOTO_BYTES) return reply(413, { error: 'התמונה גדולה מ-8MB' });
      const bytes = new Uint8Array(await request.arrayBuffer());
      if (bytes.byteLength > MAX_PHOTO_BYTES) return reply(413, { error: 'התמונה גדולה מ-8MB' });
      const ext = sniff(bytes);
      if (!['jpg', 'png', 'webp'].includes(ext)) return reply(400, { error: 'צריך JPG, PNG או WEBP' });
      const key = `p/${newSecret(16)}.${ext}`;
      await env.FILES.put(key, bytes, { httpMetadata: { contentType: TYPES[ext] } });
      const res = await ask(env, '/photo-add', { photo: { page, kind, name: q.get('name') || '', w: q.get('w'), h: q.get('h'), key } }, authorization);
      if (res.status !== 200) await env.FILES.delete([key]);
      return reply(res.status, res.data);
    }

    // "צוות" ממלא את המספרים של אינסטגרם ופייסבוק לבד (tsevet/api/stats.js). הסוד נגזר במשותף ב-workflow
    if (request.method === 'POST' && pathname === '/team/stats') {
      const link = request.headers.get('x-team-link') || '';
      if (!env.TEAM_LINK || !link || !safeEqual(link, env.TEAM_LINK)) return reply(403, { error: 'אסור' });
      const text = await request.text();
      if (text.length > MAX_BODY_BYTES) return reply(413, { error: 'גדול מדי' });
      let body = {};
      try {
        body = JSON.parse(text || '{}');
      } catch {
        return reply(400, { error: 'בקשה לא תקינה' });
      }
      const res = await ask(env, '/team-stats', body);
      return reply(res.status, res.data);
    }

    if (request.method !== 'POST' || !ROUTES.includes(pathname)) return reply(404, { error: 'לא נמצא' });
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return reply(413, { error: 'גדול מדי' });
    let body = {};
    try {
      body = text ? JSON.parse(text) : {};
    } catch {
      return reply(400, { error: 'בקשה לא תקינה' });
    }
    const res = await ask(env, pathname, body, authorization);
    // קבצים שכבר לא בשימוש – מוחקים מהדלי
    if (res.status === 200 && Array.isArray(res.data.removed) && env.FILES) {
      const keys = res.data.removed.filter((k) => KEY_RE.test(k));
      if (keys.length) await env.FILES.delete(keys);
    }
    return reply(res.status, res.data);
  },
};
