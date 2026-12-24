// השרת של "מכונית קטנה" (Cloudflare Worker): מרוצים לעד 4.
//   POST /create {world, level} -> {code}   מרוץ של חברים
//   POST /quick  {world, level} -> {code}   מרוץ מהיר: המרוץ שפתוח עכשיו לכולם, או חדש
//   GET  /ws/<code>  (WebSocket)            החיבור למרוץ; ההודעות מתוארות ב-room.js
import { CODE_RE } from './model.js';
import { Lobby, Room } from './room.js';

export { Lobby, Room };

// בלי אותיות ומספרים שמתבלבלים (O/0, I/1/L)
const CHARS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789';
export const newCode = () => [...crypto.getRandomValues(new Uint8Array(5))].map((b) => CHARS[b % CHARS.length]).join('');

export function originAllowed(origin, list) {
  return (list || '').split(',').map((o) => o.trim()).filter(Boolean)
    .some((p) => new RegExp(`^${p.replace(/[.+?^${}()|[\]\\]/g, '\\$&').replace(/\*/g, '[a-z0-9-]+')}$`).test(origin));
}

export default {
  async fetch(request, env) {
    const origin = request.headers.get('origin') || '';
    const ok = originAllowed(origin, env.ALLOWED_ORIGINS);
    const cors = { vary: 'origin', 'access-control-allow-headers': 'content-type', 'access-control-max-age': '86400', ...(ok ? { 'access-control-allow-origin': origin } : {}) };
    const reply = (status, data) => Response.json(data, { status, headers: cors });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const { pathname } = new URL(request.url);
    if (pathname === '/' || pathname === '/health') return reply(200, { ok: true });
    if (!ok) return reply(403, { error: 'לא מותר' });

    const ws = pathname.match(/^\/ws\/(\w{1,8})$/);
    if (ws) {
      if (!CODE_RE.test(ws[1])) return reply(404, { error: 'קוד לא תקין' });
      return env.ROOMS.get(env.ROOMS.idFromName(ws[1])).fetch(request);
    }
    if (request.method !== 'POST' || !['/create', '/quick'].includes(pathname)) return reply(404, { error: 'לא נמצא' });
    const text = await request.text();
    let body;
    try {
      body = text.length < 500 ? JSON.parse(text) : null;
    } catch {
      body = null;
    }
    if (!body || typeof body !== 'object') return reply(400, { error: 'בקשה לא תקינה' });
    const setup = { world: body.world, level: body.level };
    if (pathname === '/quick') {
      const res = await env.LOBBY.get(env.LOBBY.idFromName('main')).fetch(new Request('https://lobby/', { method: 'POST', body: JSON.stringify({ ...setup, code: newCode() }) }));
      return reply(200, await res.json());
    }
    for (let i = 0; i < 5; i++) {
      const code = newCode();
      const res = await env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(new Request('https://room/make', { method: 'POST', body: JSON.stringify({ ...setup, code }) }));
      if (res.ok) return reply(200, { code });
    }
    return reply(503, { error: 'נסו שוב' });
  },
};
