// השרת של "שעון נוכחות" (Cloudflare Worker). כל הנתונים ב-Durable Object אחד (Clock, ראו clock.js).
// הכול מאחורי סיסמה – בלי כניסה אין קריאה בכלל.
//   POST /get {month}                  -> {locked, auth} בלבד כשלא מחוברים; אחרת {employees, days, month, locked, auth:true}
//   POST /setup {password}             -> {token, ...} פעם ראשונה: קביעת הסיסמה
//   POST /login {password}             -> {token, ...} כניסה
// מכאן רק מחוברים (authorization: Bearer <token>):
//   POST /logout
//   POST /employee {employee}         -> הוספה / עדכון עובד
//   POST /employee/delete {id}        -> הסרת עובד מהרשימה
//   POST /day {emp, date, t, s, e}    -> קביעת יום (t ריק = מחיקה)
// מקבלים בקשות רק מהאתר של האפליקציה.
import { Clock } from './clock.js';

export { Clock };

const MAX_BODY_BYTES = 8192;
const ROUTES = ['/get', '/setup', '/login', '/logout', '/employee', '/employee/delete', '/day'];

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
    'access-control-allow-methods': 'POST, OPTIONS',
    'access-control-allow-headers': 'content-type, authorization',
    'access-control-max-age': '86400',
    vary: 'origin',
  };
  if (originAllowed(origin, env.ALLOWED_ORIGINS)) headers['access-control-allow-origin'] = origin;
  return headers;
}

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    const reply = (status, data) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' } });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });

    const { pathname } = new URL(request.url);
    if (pathname === '/' || pathname === '/health') return reply(200, { ok: true });
    if (!env.CLOCK) return reply(503, { error: 'השרת לא מוגדר' });
    if (request.method !== 'POST' || !ROUTES.includes(pathname)) return reply(404, { error: 'לא נמצא' });
    // רק מהאפליקציה עצמה
    if (!cors['access-control-allow-origin']) return reply(403, { error: 'אסור' });

    const text = await request.text();
    if (text.length > MAX_BODY_BYTES) return reply(413, { error: 'גדול מדי' });
    const stub = env.CLOCK.get(env.CLOCK.idFromName('main'));
    const res = await stub.fetch(new Request(`https://clock${pathname}`, { method: 'POST', headers: { 'content-type': 'application/json', authorization: request.headers.get('authorization') || '' }, body: text || '{}' }));
    return reply(res.status, await res.json());
  },
};
