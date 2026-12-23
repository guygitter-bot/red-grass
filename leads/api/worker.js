// השרת של מערכת הטפסים והלידים (Cloudflare Worker). כל הנתונים וההרשאות ב-Durable Object אחד (desk.js).
//   פתוח:   /public, /setup, /login, /recover, /invite, /invite/accept, /form (טופס להצגה), /submit (שליחת טופס)
//   צוות:   /state, /leads, /lead, /lead/save, /lead/update, /password, /push/*, /logout
//   מנהל:   /form/save, /form/delete, /lead/delete, /settings
//   בעלים:  /member/save, /member/remove, /member/invite
import { Desk, ROUTES } from './desk.js';

export { Desk };

const MAX_BODY_BYTES = 128 * 1024;

export function originAllowed(origin, list) {
  return (list || '')
    .split(',')
    .map((o) => o.trim())
    .filter(Boolean)
    .some((pattern) => new RegExp(`^${pattern.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[a-z0-9-]+')}$`).test(origin));
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('origin') || '';
    const headers = {
      'access-control-allow-methods': 'POST, OPTIONS',
      'access-control-allow-headers': 'content-type, authorization',
      'access-control-max-age': '86400',
      vary: 'origin',
    };
    const allowed = originAllowed(origin, env.ALLOWED_ORIGINS);
    if (allowed) headers['access-control-allow-origin'] = origin;
    const reply = (status, data) =>
      new Response(typeof data === 'string' ? data : JSON.stringify(data), { status, headers: { ...headers, 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' } });

    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers });
    const { pathname } = new URL(request.url);
    if (request.method === 'GET' && (pathname === '/' || pathname === '/health')) return reply(200, { ok: true });
    if (request.method !== 'POST' || !ROUTES.has(pathname)) return reply(404, { error: 'לא נמצא' });
    if (!allowed) return reply(403, { error: 'אסור' });

    if (Number(request.headers.get('content-length') || 0) > MAX_BODY_BYTES) return reply(413, { error: 'גדול מדי' });
    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return reply(413, { error: 'גדול מדי' });
    try {
      const res = await env.DESK.get(env.DESK.idFromName('main')).fetch(new Request(`https://desk${pathname}`, {
        method: 'POST',
        headers: {
          'content-type': 'application/json',
          authorization: request.headers.get('authorization') || '',
          // הכתובת של המבקר (Cloudflare קובע אותה) – להגנה מהצפה ומניחוש סיסמאות
          'x-client-ip': request.headers.get('cf-connecting-ip') || '',
        },
        body: text || '{}',
      }));
      return reply(res.status, await res.text());
    } catch {
      return reply(500, { error: 'שגיאה בשרת. נסו שוב' });
    }
  },
};
