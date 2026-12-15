// השרת של "מלתחה" (Cloudflare Worker). כל הנתונים ב-Durable Object אחד (Closet, ראו closet.js).
//   GET  /health                      -> { ok, stylist, images } (אילו מפתחות מוגדרים)
// בלי סיסמה (המשתמש ביקש): מקבלים בקשות רק מכתובת האפליקציה (ALLOWED_ORIGIN_RE).
//   POST /get                         -> { items, outfits, sets }
//   POST /fix {image, pose}           -> { image } אותה תמונה בלי הטלפון ביד (Google; pose = pockets / sides)
//   POST /analyze {image, text}       -> { items: [{name, category, color, brand, matchId, box}] } (Claude)
//   POST /suggest {request, anchor?}  -> { sets: [{title, why, missing, itemIds}] } (Claude, רק פריטים מהארון)
//   POST /outfit {outfit, items, image?} · /outfit-delete {id} · /item {item} · /item-delete {id}
//   POST /merge {from, into} · /set {set} · /set-delete {id}
//   GET  /img/<id>                    -> התמונה של הלוק
//   POST /req/list | /req/send {text, image?, view?, device?} | /req/approve|reject|retry|reply {number, text?}
//                                     בקשות שינוי מתוך האפליקציה (ראו requests.js)
//   GET  /req/image?id=               צילום המסך של בקשה – רק לתהליך ב-GitHub (authorization: Bearer <GITHUB_TOKEN>)
// בשגיאה: { error (עברית), detail? (מה שענה השירות החיצוני, לאבחון) }. מקבלים בקשות רק מהאתר של האפליקציה.
import { Closet } from './closet.js';

export { Closet };

const MAX_BODY = 6 * 1024 * 1024;
const ROUTES = ['get', 'fix', 'analyze', 'suggest', 'outfit', 'outfit-delete', 'item', 'item-delete', 'merge', 'set', 'set-delete',
  'req/list', 'req/send', 'req/approve', 'req/reject', 'req/retry', 'req/reply'];

// השוואה בזמן קבוע (לטוקן של GitHub)
function safeEqual(a, b) {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

export function corsHeaders(request, env) {
  const origin = request.headers.get('origin') || '';
  const headers = {
    'access-control-allow-methods': 'GET, POST, OPTIONS',
    'access-control-allow-headers': 'content-type',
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
    const stub = env.CLOSET.get(env.CLOSET.idFromName('main'));
    // צילום המסך של בקשת שינוי – רק לתהליך ב-GitHub (בלי כתובת אתר, מזדהה עם אותו טוקן)
    if (pathname === '/req/image' && request.method === 'GET') {
      const auth = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      if (!env.GITHUB_TOKEN || !auth || !safeEqual(auth, env.GITHUB_TOKEN)) return reply(403, { error: 'אסור' });
      const id = new URL(request.url).searchParams.get('id') || '';
      return stub.fetch(new Request('https://closet/req/image', { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify({ id }) }));
    }
    // רק מהאפליקציה עצמה
    if (!cors['access-control-allow-origin']) return reply(403, { error: 'אסור' });

    const route = pathname.slice(1);
    const isImage = request.method === 'GET' && /^img\/[a-z0-9]{6,32}$/.test(route);
    if (!isImage && (request.method !== 'POST' || !ROUTES.includes(route))) return reply(404, { error: 'לא נמצא' });

    const text = isImage ? '' : await request.text();
    if (text.length > MAX_BODY) return reply(413, { error: 'התמונה גדולה מדי' });
    const res = await stub.fetch(new Request(`https://closet/${route}`, {
      method: isImage ? 'GET' : 'POST',
      headers: { 'content-type': 'application/json', 'x-origin': new URL(request.url).origin },
      body: isImage ? undefined : text || '{}',
    }));
    const headers = new Headers(res.headers);
    for (const [k, v] of Object.entries(cors)) headers.set(k, v);
    if (!isImage) headers.set('cache-control', 'no-store');
    return new Response(res.body, { status: res.status, headers });
  },
};
