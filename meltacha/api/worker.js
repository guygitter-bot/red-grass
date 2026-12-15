// השרת של "מלתחה" (Cloudflare Worker). כל הנתונים ב-Durable Object אחד (Closet, ראו closet.js).
//   GET  /health                      -> { ok, stylist, images } (אילו מפתחות מוגדרים)
//   POST /status                      -> { ready (נקבעה סיסמה), owner (הסוד הזה בתוקף) }
//   POST /setup {password}            -> { token } פעם ראשונה: קביעת הסיסמה
//   POST /login {password}            -> { token }
// מכאן רק עם authorization: Bearer <token>:
//   POST /get                         -> { items, outfits, sets }
//   POST /fix {image, pose}           -> { image } אותה תמונה בלי הטלפון ביד (Google; pose = pockets / sides)
//   POST /analyze {image, text}       -> { items: [{name, category, color, brand, matchId, box}] } (Claude)
//   POST /suggest {request, anchor?}  -> { sets: [{title, why, missing, itemIds}] } (Claude, רק פריטים מהארון)
//   POST /outfit {outfit, items, image?} · /outfit-delete {id} · /item {item} · /item-delete {id}
//   POST /merge {from, into} · /set {set} · /set-delete {id} · /logout
//   GET  /img/<id>                    -> התמונה של הלוק
// בשגיאה: { error (עברית), detail? (מה שענה השירות החיצוני, לאבחון) }. מקבלים בקשות רק מהאתר של האפליקציה.
import { Closet } from './closet.js';

export { Closet };

const MAX_BODY = 6 * 1024 * 1024;
const ROUTES = ['status', 'setup', 'login', 'logout', 'get', 'fix', 'analyze', 'suggest', 'outfit', 'outfit-delete', 'item', 'item-delete', 'merge', 'set', 'set-delete'];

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

export default {
  async fetch(request, env) {
    const cors = corsHeaders(request, env);
    const reply = (status, data) => new Response(JSON.stringify(data), { status, headers: { ...cors, 'content-type': 'application/json', 'cache-control': 'no-store' } });
    if (request.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    const { pathname } = new URL(request.url);
    if (pathname === '/' || pathname === '/health') {
      return reply(200, { ok: true, stylist: Boolean(env.ANTHROPIC_API_KEY), images: Boolean(env.GEMINI_API_KEY) });
    }
    if (!env.CLOSET) return reply(503, { error: 'השרת לא מוגדר' });
    // רק מהאפליקציה עצמה
    if (!cors['access-control-allow-origin']) return reply(403, { error: 'אסור' });

    const route = pathname.slice(1);
    const isImage = request.method === 'GET' && /^img\/[a-z0-9]{6,32}$/.test(route);
    if (!isImage && (request.method !== 'POST' || !ROUTES.includes(route))) return reply(404, { error: 'לא נמצא' });

    const text = isImage ? '' : await request.text();
    if (text.length > MAX_BODY) return reply(413, { error: 'התמונה גדולה מדי' });
    const stub = env.CLOSET.get(env.CLOSET.idFromName('main'));
    const res = await stub.fetch(new Request(`https://closet/${route}`, {
      method: isImage ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', authorization: request.headers.get('authorization') || '' },
      body: isImage ? undefined : text || '{}',
    }));
    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(cors)) headers.set(k, v);
    if (!isImage) headers.set('cache-control', 'no-store');
    return new Response(res.body, { status: res.status, headers });
  },
};
