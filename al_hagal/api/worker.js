// השרת של "על הגל" (Cloudflare Worker) – הפצת שירים לרדיו (ובהמשך לערוצי קליפים).
//   פתוח: POST /public, /setup, /login, /signup, /media/join, /media/room, /media/event, /media/react, /media/unsubscribe
//   אמן (authorization: Bearer): /me, /profile, /release/save, /release/submit, /release/delete, /logout
//         POST /upload?kind=audio|cover (הקובץ עצמו בגוף הבקשה) -> { key }
//   בעלים: /admin/state, /admin/review, /admin/outlet, /admin/contact, /admin/contact-delete, /admin/contact-import,
//          /admin/contact-link, /admin/digest-build, /admin/digest-mark, /admin/digest-send, /admin/artist-block,
//          /admin/settings, /admin/password
//   GET /cover/<key>                    -> עטיפה (ציבורי – מופיעה במייל)
//   GET /audio/<id>?k=<קישור אישי>       -> השיר (איש מדיה שקיבל אותו); ?t=<כניסה> לאמן / בעלים; &dl=1 = הורדה
//   GET /o/<digest>/<איש מדיה>.gif       -> "פתח את המייל" (רק בשליחה אוטומטית)
//   cron ביום ראשון בבוקר -> המייל השבועי
import { Hub } from './hub.js';
import { newSecret } from './hub.js';

export { Hub };

const MAX_BODY_BYTES = 64 * 1024;
export const MAX_FILE = { audio: 60 * 1024 * 1024, cover: 6 * 1024 * 1024 };
const ROUTES = new Set([
  '/public', '/setup', '/login', '/signup', '/logout', '/me', '/profile', '/release/save', '/release/submit', '/release/delete',
  '/media/join', '/media/room', '/media/event', '/media/react', '/media/unsubscribe',
  '/admin/state', '/admin/review', '/admin/outlet', '/admin/contact', '/admin/contact-delete', '/admin/contact-import', '/admin/contact-link',
  '/admin/digest-build', '/admin/digest-mark', '/admin/digest-send', '/admin/artist-block', '/admin/settings', '/admin/password',
]);
// ייבוא רשימה יכול להיות גדול יותר
const BIG = new Set(['/admin/contact-import']);
const GIF = Uint8Array.from(atob('R0lGODlhAQABAIAAAAAAAP///yH5BAEAAAAALAAAAAABAAEAAAIBRAA7'), (c) => c.charCodeAt(0));
const KEY_RE = /^(a|c)\/[A-Za-z0-9_-]{16,40}\.(mp3|wav|m4a|flac|jpg|png|webp)$/;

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
    'access-control-allow-methods': 'POST, GET, OPTIONS',
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
  if (originAllowed(origin, env.ALLOWED_ORIGINS)) headers['access-control-allow-origin'] = origin;
  return headers;
}

// זיהוי הקובץ לפי התוכן (לא לפי מה שהדפדפן אומר)
export function sniff(bytes) {
  const b = new Uint8Array(bytes.slice(0, 16));
  const s = (i, str) => [...str].every((ch, j) => b[i + j] === ch.charCodeAt(0));
  if (s(0, 'ID3') || (b[0] === 0xff && (b[1] & 0xe0) === 0xe0)) return { kind: 'audio', ext: 'mp3', type: 'audio/mpeg' };
  if (s(0, 'RIFF') && s(8, 'WAVE')) return { kind: 'audio', ext: 'wav', type: 'audio/wav' };
  if (s(0, 'fLaC')) return { kind: 'audio', ext: 'flac', type: 'audio/flac' };
  if (s(4, 'ftyp') && (s(8, 'M4A') || s(8, 'mp42') || s(8, 'isom'))) return { kind: 'audio', ext: 'm4a', type: 'audio/mp4' };
  if (b[0] === 0xff && b[1] === 0xd8 && b[2] === 0xff) return { kind: 'cover', ext: 'jpg', type: 'image/jpeg' };
  if (b[0] === 0x89 && s(1, 'PNG')) return { kind: 'cover', ext: 'png', type: 'image/png' };
  if (s(0, 'RIFF') && s(8, 'WEBP')) return { kind: 'cover', ext: 'webp', type: 'image/webp' };
  return null;
}

const hub = (env) => env.HUB.get(env.HUB.idFromName('main'));

async function ask(env, path, body, headers = {}) {
  const res = await hub(env).fetch(new Request(`https://hub${path}`, { method: 'POST', headers: { 'content-type': 'application/json', ...headers }, body: JSON.stringify(body) }));
  return { status: res.status, data: await res.json().catch(() => ({})) };
}

async function upload(request, env, reply) {
  const kind = new URL(request.url).searchParams.get('kind');
  if (!MAX_FILE[kind]) return reply(400, { error: 'סוג קובץ לא נתמך' });
  const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
  const me = await ask(env, '/internal/auth', { token });
  if (me.data.role !== 'artist') return reply(401, { error: 'צריך להתחבר מחדש' });
  if (Number(request.headers.get('content-length') || 0) > MAX_FILE[kind]) return reply(413, { error: kind === 'audio' ? 'הקובץ גדול מ-60MB' : 'התמונה גדולה מ-6MB' });
  const bytes = await request.arrayBuffer();
  if (bytes.byteLength > MAX_FILE[kind]) return reply(413, { error: 'הקובץ גדול מדי' });
  const t = sniff(bytes);
  if (!t || t.kind !== kind) return reply(400, { error: kind === 'audio' ? 'צריך קובץ MP3, WAV, M4A או FLAC' : 'צריך תמונה JPG, PNG או WEBP' });
  const ok = await ask(env, '/internal/upload-ok', { uid: me.data.uid, size: bytes.byteLength });
  if (ok.status !== 200) return reply(ok.status, ok.data);
  const key = `${kind === 'audio' ? 'a' : 'c'}/${newSecret(15)}.${t.ext}`;
  await env.FILES.put(key, bytes, { httpMetadata: { contentType: t.type } });
  await ask(env, '/internal/file', { key, uid: me.data.uid, kind, size: bytes.byteLength, type: t.type });
  return reply(200, { key });
}

// קובץ מהדלי, כולל קפיצה בנגן (Range)
async function serveFile(request, env, key, extra = {}) {
  if (!KEY_RE.test(key) || !env.FILES) return new Response('Not found', { status: 404 });
  const range = request.headers.get('range');
  const obj = await env.FILES.get(key, range ? { range: request.headers } : undefined);
  if (!obj) return new Response('Not found', { status: 404 });
  const headers = {
    'content-type': obj.httpMetadata?.contentType || 'application/octet-stream',
    'x-content-type-options': 'nosniff',
    'content-security-policy': "default-src 'none'; sandbox",
    'cross-origin-resource-policy': 'cross-origin',
    'accept-ranges': 'bytes',
    ...extra,
  };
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

async function audio(request, env, id) {
  const u = new URL(request.url);
  const res = await ask(env, '/internal/audio', { releaseId: id, k: u.searchParams.get('k') || '', token: u.searchParams.get('t') || '' });
  if (res.status !== 200) return new Response('Forbidden', { status: res.status });
  const extra = { 'cache-control': 'private, max-age=3600' };
  if (u.searchParams.get('dl') === '1') {
    const ext = res.data.key.split('.').pop();
    extra['content-disposition'] = `attachment; filename="song.${ext}"; filename*=UTF-8''${encodeURIComponent(`${res.data.filename}.${ext}`)}`;
  }
  return serveFile(request, env, res.data.key, extra);
}

export default {
  async scheduled(event, env, ctx) {
    ctx.waitUntil(ask(env, '/internal/weekly', {}).then((r) => console.log('weekly', JSON.stringify(r.data))));
  },

  async fetch(request, env, ctx) {
    const cors = corsHeaders(request, env);
    const reply = (status, data) =>
      new Response(JSON.stringify(data), { status, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const { pathname } = new URL(request.url);
    if (pathname === '/' || pathname === '/health') return reply(200, { ok: true });
    if (!env.HUB) return reply(503, { error: 'השרת לא מוגדר' });

    if (request.method === 'GET' || request.method === 'HEAD') {
      if (pathname.startsWith('/cover/')) return serveFile(request, env, pathname.slice(7), { 'cache-control': 'public, max-age=31536000, immutable', 'access-control-allow-origin': '*' });
      const a = pathname.match(/^\/audio\/([A-Za-z0-9_-]{6,40})$/);
      if (a) return audio(request, env, a[1]);
      const o = pathname.match(/^\/o\/([A-Za-z0-9_-]{6,40})\/([A-Za-z0-9_-]{6,40})\.gif$/);
      if (o) {
        const p = ask(env, '/internal/open', { digestId: o[1], cid: o[2] });
        if (ctx?.waitUntil) ctx.waitUntil(p);
        else await p;
        return new Response(GIF, { headers: { 'content-type': 'image/gif', 'cache-control': 'no-store' } });
      }
      return reply(404, { error: 'לא נמצא' });
    }

    if (request.method !== 'POST') return reply(404, { error: 'לא נמצא' });
    // רק מהאתר של האפליקציה
    if (!cors['access-control-allow-origin']) return reply(403, { error: 'אסור' });
    if (pathname === '/upload') return upload(request, env, reply);
    if (!ROUTES.has(pathname)) return reply(404, { error: 'לא נמצא' });

    const max = BIG.has(pathname) ? 512 * 1024 : MAX_BODY_BYTES;
    if (Number(request.headers.get('content-length') || 0) > max) return reply(413, { error: 'גדול מדי' });
    const text = await request.text();
    if (text.length > max) return reply(413, { error: 'גדול מדי' });
    const res = await hub(env).fetch(new Request(`https://hub${pathname}`, {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        authorization: request.headers.get('authorization') || '',
        // הכתובת של המבקר (Cloudflare קובע אותה) – לנעילה אחרי ניסיונות כניסה שגויים
        'x-client-ip': request.headers.get('cf-connecting-ip') || '',
      },
      body: text || '{}',
    }));
    try {
      return reply(res.status, await res.json());
    } catch {
      return reply(500, { error: 'שגיאה בשרת. נסו שוב' });
    }
  },
};
