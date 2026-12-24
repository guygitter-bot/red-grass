// השרת של אתר הדילים (Cloudflare Worker). כל הנתונים ב-Durable Object אחד (Site, ראו site.js).
//   לגולשים:
//     POST /site                -> { settings, categories, banners, coupons, deals }  (רק מה שפעיל)
//     GET  /img/<id>            -> תמונה של דיל
//     GET  /go/<id>             -> 302 לחנות (קישור השותפים, אחרת קישור המוצר) + ספירת לחיצה
//     GET  /d/<id>              -> דף קטן עם כותרת ותמונה לשיתוף (וואטסאפ / טלגרם), שמעביר לדף הדיל באתר
//   ניהול (סיסמה שנקבעת בכניסה הראשונה -> authorization: Bearer <token>):
//     /auth/status, /auth/setup, /auth/login, /auth/logout, /auth/password
//     /admin/state, /admin/deal, /admin/deal-delete, /admin/coupons, /admin/categories, /admin/banners, /admin/settings, /admin/write (Claude)
// בקשות POST מתקבלות רק מכתובת האתר (ALLOWED_ORIGIN_RE); כל פעולת ניהול נבדקת בסיסמה בשרת.
import { Site } from './site.js';
import { isId } from './model.js';

export { Site };

const MAX_BODY = 2.5 * 1024 * 1024;
const ROUTES = [
  '/site', '/auth/status', '/auth/setup', '/auth/login', '/auth/logout', '/auth/password',
  '/admin/state', '/admin/deal', '/admin/deal-delete', '/admin/coupons', '/admin/categories', '/admin/banners', '/admin/settings', '/admin/write',
];

export function corsHeaders(request, env) {
  const origin = request.headers.get('origin') || '';
  const headers = {
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
  if (origin && env.ALLOWED_ORIGIN_RE && new RegExp(env.ALLOWED_ORIGIN_RE).test(origin)) headers['access-control-allow-origin'] = origin;
  return headers;
}

const esc = (s) => String(s ?? '').replace(/[&<>"']/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' })[c]);

// דף השיתוף: וואטסאפ וטלגרם קוראים ממנו כותרת ותמונה, ואדם שנכנס מועבר מיד לדף הדיל באתר
export function sharePage({ meta, id, site, self }) {
  const to = meta.title ? `${site}/#/deal/${id}` : `${site}/`;
  const title = meta.title ? `${meta.title}${meta.price ? ` – ${meta.price} ₪` : ''}` : meta.siteName;
  const image = meta.image ? `${self}/img/${meta.image}` : '';
  return `<!doctype html><html lang="he" dir="rtl"><head><meta charset="utf-8">
<title>${esc(title)}</title>
<meta property="og:type" content="product"><meta property="og:site_name" content="${esc(meta.siteName)}">
<meta property="og:title" content="${esc(title)}"><meta property="og:description" content="${esc(meta.text || '')}">
${image ? `<meta property="og:image" content="${esc(image)}"><meta name="twitter:card" content="summary_large_image">` : ''}
<meta property="og:url" content="${esc(to)}"><meta http-equiv="refresh" content="0;url=${esc(to)}">
</head><body><a href="${esc(to)}">${esc(title)}</a></body></html>`;
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    const reply = (status, data) =>
      new Response(JSON.stringify(data), { status, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const url = new URL(request.url);
    const { pathname } = url;
    if (pathname === '/' || pathname === '/health') return reply(200, { ok: true, writer: Boolean(env.ANTHROPIC_API_KEY) });
    if (!env.SITE) return reply(503, { error: 'השרת לא מוגדר' });
    const stub = env.SITE.get(env.SITE.idFromName('main'));
    const site = (env.SITE_URL || '').replace(/\/$/, '');
    const inner = (path, init = {}) => stub.fetch(new Request(`https://site${path}`, init));

    if (request.method === 'GET') {
      const [, kind, id] = pathname.split('/');
      if (kind === 'img' && isId(id)) {
        const res = await inner(`/img/${id}`);
        const headers = new Headers(res.headers);
        headers.set('x-content-type-options', 'nosniff');
        headers.set('content-security-policy', "default-src 'none'; sandbox");
        headers.set('cross-origin-resource-policy', 'cross-origin');
        headers.set('access-control-allow-origin', '*');
        return new Response(res.body, { status: res.status, headers });
      }
      if (kind === 'go' && isId(id)) {
        const { to } = await (await inner(`/go/${id}`)).json();
        return new Response(null, { status: 302, headers: { location: to || `${site}/`, 'cache-control': 'no-store', 'referrer-policy': 'no-referrer-when-downgrade' } });
      }
      if (kind === 'd' && isId(id)) {
        const meta = await (await inner(`/deal-meta/${id}`)).json();
        const html = sharePage({ meta, id, site, self: url.origin });
        return new Response(html, { headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'public, max-age=300', 'x-content-type-options': 'nosniff', 'content-security-policy': "default-src 'none'; img-src *" } });
      }
      return reply(404, { error: 'לא נמצא' });
    }

    if (request.method !== 'POST' || !ROUTES.includes(pathname)) return reply(404, { error: 'לא נמצא' });
    // רק מהאתר עצמו
    if (!cors['access-control-allow-origin']) return reply(403, { error: 'אסור' });
    const text = await request.text();
    if (text.length > MAX_BODY) return reply(413, { error: 'הבקשה גדולה מדי (התמונה?)' });
    const res = await inner(pathname, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: request.headers.get('authorization') || '', 'x-client-ip': request.headers.get('cf-connecting-ip') || 'unknown' },
      body: text || '{}',
    });
    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(cors)) headers.set(k, v);
    headers.set('cache-control', 'no-store');
    return new Response(res.body, { status: res.status, headers });
  },
};
