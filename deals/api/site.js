// Durable Object אחד לכל האתר ("main"): דילים, קופונים, קטגוריות, באנרים, הגדרות, תמונות, סיסמת הניהול והכניסות.
//   deal:<id>    -> דיל            img:<id>  -> { type, bytes } תמונה של דיל
//   coupons      -> [קופון]        categories / banners / settings
//   clicks       -> { <id>: מספר } כמה פעמים לחצו "לקנייה" (נספר ב-/go)
//   auth         -> { salt, iter, hash } הסיסמה (נקבעת בכניסה הראשונה)
//   sessions     -> { <hash של אסימון>: תפוגה }   fails -> ניסיונות כניסה שגויים
//   day:<תאריך>  -> כמה פעמים פנו היום ל-Claude
import { safeDeal, safeCoupon, safeCategory, safeBanner, safeSettings, DEFAULT_CATEGORIES, LIMITS, isId, isLive, couponLive } from './model.js';
import { writeDeal } from './ai.js';

const SESSION_MS = 30 * 24 * 60 * 60 * 1000;
const MAX_SESSIONS = 10;
const MAX_FAILS = 6;
const MAX_FAILS_ALL = 60;
const LOCK_MS = 30 * 60 * 1000;
const PBKDF2_ITER = 100000;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_B64 = 1.6 * 1024 * 1024;

const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
export const fail = (status, message) => Object.assign(new Error(message), { status });

export async function sha256(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function newSecret(bytes = 24) {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

async function pbkdf2(password, salt, iter = PBKDF2_ITER) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: iter }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a, b) {
  a = String(a);
  b = String(b);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export const israelDate = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date(ms));

// תמונה: סוג מותר ו-base64 בגודל סביר. null = לא תקין
export function cleanImage(im) {
  if (!im || !IMAGE_TYPES.includes(im.media_type) || typeof im.data !== 'string') return null;
  if (!im.data || im.data.length > MAX_IMAGE_B64 || !/^[A-Za-z0-9+/]+=*$/.test(im.data)) return null;
  return im;
}

// מה שהגולשים רואים מדיל (בלי שדות פנימיים)
export const publicDeal = (d) => {
  const { affiliate, url, active, expires, updatedAt, ...rest } = d;
  return { ...rest, link: Boolean(affiliate || url) };
};

export class Site {
  constructor(state, env = {}) {
    this.storage = state.storage;
    this.env = env;
    this.now = env.NOW || (() => Date.now());
  }

  async all(prefix) {
    return [...(await this.storage.list({ prefix })).values()];
  }

  async deals() {
    return (await this.all('deal:')).map(safeDeal).filter((d) => d.id);
  }

  async lists() {
    const got = await this.storage.get(['coupons', 'categories', 'banners', 'settings', 'clicks']);
    return {
      coupons: (got.get('coupons') || []).map(safeCoupon).filter((c) => c.id),
      categories: (got.get('categories') || DEFAULT_CATEGORIES).map(safeCategory).filter((c) => c.id),
      banners: (got.get('banners') || []).map(safeBanner).filter((b) => b.id),
      settings: safeSettings(got.get('settings') || {}),
      clicks: got.get('clicks') || {},
    };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname;
    try {
      // בלי גוף (GET): תמונה, קישור יציאה, ונתוני דיל לדף השיתוף
      if (path.startsWith('/img/')) return this.image(path.slice(5));
      if (path.startsWith('/go/')) return json(200, await this.go(path.slice(4)));
      if (path.startsWith('/deal-meta/')) return json(200, await this.dealMeta(path.slice(11)));

      let body;
      try {
        body = await request.json();
      } catch {
        return json(400, { error: 'בקשה לא תקינה' });
      }
      if (!body || typeof body !== 'object' || Array.isArray(body)) return json(400, { error: 'בקשה לא תקינה' });
      const ip = request.headers.get('x-client-ip') || 'unknown';

      if (path === '/site') return json(200, await this.site());
      if (path === '/auth/status') return json(200, { hasPassword: Boolean(await this.storage.get('auth')) });
      if (path === '/auth/setup') return json(200, await this.setup(body));
      if (path === '/auth/login') return json(200, await this.login(body, ip));

      const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      if (!(await this.who(token))) return json(401, { error: 'צריך להיכנס מחדש' });
      const handler = {
        '/auth/logout': () => this.logout(token),
        '/auth/password': () => this.changePassword(body, token),
        '/admin/state': () => this.adminState(),
        '/admin/deal': () => this.saveDeal(body),
        '/admin/deal-delete': () => this.deleteDeal(body),
        '/admin/coupons': () => this.saveList('coupons', body.coupons, safeCoupon, LIMITS.coupons),
        '/admin/categories': () => this.saveList('categories', body.categories, safeCategory, LIMITS.categories),
        '/admin/banners': () => this.saveList('banners', body.banners, safeBanner, LIMITS.banners),
        '/admin/settings': () => this.saveSettings(body.settings),
        '/admin/write': () => this.write(body),
      }[path];
      if (!handler) return json(404, { error: 'לא נמצא' });
      return json(200, await handler());
    } catch (e) {
      if (e.status) return json(e.status, { error: e.message, detail: e.detail || '' });
      return json(502, { error: e?.message || 'משהו השתבש. נסו שוב.', detail: e?.detail || '' });
    }
  }

  // ---------- לגולשים ----------

  async site() {
    const now = this.now();
    const [deals, lists] = await Promise.all([this.deals(), this.lists()]);
    // דיל מוסתר רק כשהקטגוריה שלו קיימת ומוסתרת (קטגוריה שנמחקה לא מעלימה את הדילים שלה)
    const hidden = new Set(lists.categories.filter((c) => c.hidden).map((c) => c.id));
    return {
      settings: lists.settings,
      categories: lists.categories.filter((c) => !c.hidden),
      banners: lists.banners,
      coupons: lists.coupons.filter((c) => couponLive(c, now)).map(({ active, ...c }) => c),
      deals: deals
        .filter((d) => isLive(d, now) && !hidden.has(d.category))
        .sort((a, b) => b.createdAt - a.createdAt)
        .map(publicDeal),
    };
  }

  async image(id) {
    const im = isId(id) ? await this.storage.get(`img:${id}`) : null;
    if (!im) return new Response('Not found', { status: 404 });
    return new Response(im.bytes, { headers: { 'content-type': im.type, 'cache-control': 'public, max-age=31536000, immutable' } });
  }

  // לחיצה על "לקנייה": סופרים, ומחזירים לאן להפנות (רק https ששמור בדיל)
  async go(id) {
    const d = isId(id) ? await this.storage.get(`deal:${id}`) : null;
    const deal = d && safeDeal(d);
    if (!deal || !isLive(deal, this.now())) return { to: '' };
    const clicks = (await this.storage.get('clicks')) || {};
    clicks[id] = (clicks[id] || 0) + 1;
    await this.storage.put('clicks', clicks);
    return { to: deal.affiliate || deal.url };
  }

  async dealMeta(id) {
    const d = isId(id) ? await this.storage.get(`deal:${id}`) : null;
    const deal = d && safeDeal(d);
    const { settings } = await this.lists();
    if (!deal || !isLive(deal, this.now())) return { siteName: settings.siteName };
    return { siteName: settings.siteName, title: deal.title, text: deal.text, price: deal.price, image: deal.image };
  }

  // ---------- כניסה ----------

  // הסיסמה נקבעת פעם אחת, בכניסה הראשונה למסך הניהול
  async setup({ password }) {
    if (await this.storage.get('auth')) throw fail(409, 'כבר נקבעה סיסמה. היכנסו איתה.');
    const pw = String(password || '');
    if (pw.length < 8) throw fail(400, 'סיסמה של 8 תווים לפחות');
    const salt = newSecret(16);
    await this.storage.put('auth', { salt, iter: PBKDF2_ITER, hash: await pbkdf2(pw, salt) });
    return this.openSession();
  }

  // ניסיון נרשם כטעות *לפני* הבדיקה, כדי שבקשות במקביל לא יעקפו את הנעילה. הצלחה מבטלת אותו.
  async login({ password }, ip) {
    const auth = await this.storage.get('auth');
    if (!auth) throw fail(409, 'עוד לא נקבעה סיסמה');
    const now = this.now();
    const fails = (await this.storage.get('fails')) || { ips: {}, all: { count: 0, first: now, until: 0 } };
    const fresh = (c) => (c && c.until <= now && now - (c.first || 0) < LOCK_MS ? c : { count: 0, first: now, until: 0 });
    if ((fails.ips[ip]?.until || 0) > now || (fails.all.until || 0) > now) throw fail(429, 'יותר מדי ניסיונות. נסו שוב בעוד חצי שעה');
    const mine = fresh(fails.ips[ip]);
    const all = fresh(fails.all);
    mine.count += 1;
    all.count += 1;
    if (mine.count >= MAX_FAILS) mine.until = now + LOCK_MS;
    if (all.count >= MAX_FAILS_ALL) all.until = now + LOCK_MS;
    fails.ips[ip] = mine;
    fails.all = all;
    await this.storage.put('fails', fails);
    const ok = safeEqual(await pbkdf2(String(password || ''), auth.salt, auth.iter), auth.hash);
    if (!ok) {
      fails.ips = Object.fromEntries(Object.entries(fails.ips).filter(([, c]) => c.until > now || now - c.first < LOCK_MS).slice(-500));
      await this.storage.put('fails', fails);
      throw fail(401, 'הסיסמה לא נכונה');
    }
    delete fails.ips[ip];
    fails.all.count = Math.max(0, fails.all.count - 1);
    await this.storage.put('fails', fails);
    return this.openSession();
  }

  async openSession() {
    const now = this.now();
    const token = newSecret();
    const sessions = (await this.storage.get('sessions')) || {};
    const keep = Object.entries(sessions).filter(([, exp]) => exp > now).sort((a, b) => b[1] - a[1]).slice(0, MAX_SESSIONS - 1);
    await this.storage.put('sessions', Object.fromEntries([[await sha256(token), now + SESSION_MS], ...keep]));
    return { token };
  }

  async who(token) {
    if (!token || token.length < 20 || token.length > 100) return false;
    const sessions = (await this.storage.get('sessions')) || {};
    return (sessions[await sha256(token)] || 0) > this.now();
  }

  async logout(token) {
    const sessions = (await this.storage.get('sessions')) || {};
    delete sessions[await sha256(token)];
    await this.storage.put('sessions', sessions);
    return { ok: true };
  }

  // החלפת סיסמה: צריך את הישנה; כל שאר המכשירים מתנתקים
  async changePassword({ password, newPassword }, token) {
    const auth = await this.storage.get('auth');
    if (!safeEqual(await pbkdf2(String(password || ''), auth.salt, auth.iter), auth.hash)) throw fail(401, 'הסיסמה הנוכחית לא נכונה');
    const pw = String(newPassword || '');
    if (pw.length < 8) throw fail(400, 'סיסמה חדשה של 8 תווים לפחות');
    const salt = newSecret(16);
    await this.storage.put('auth', { salt, iter: PBKDF2_ITER, hash: await pbkdf2(pw, salt) });
    await this.storage.put('sessions', {});
    return this.openSession();
  }

  // ---------- ניהול ----------

  async adminState() {
    const [deals, lists] = await Promise.all([this.deals(), this.lists()]);
    return { deals: deals.sort((a, b) => b.createdAt - a.createdAt), ...lists };
  }

  async saveDeal({ deal, image }) {
    const now = this.now();
    const old = isId(deal?.id) ? await this.storage.get(`deal:${deal.id}`) : null;
    if (!old && (await this.storage.list({ prefix: 'deal:' })).size >= LIMITS.deals) throw fail(400, 'הגעתם למספר הדילים המקסימלי. מחקו דילים ישנים.');
    const d = safeDeal({ ...deal, id: old ? deal.id : newId(), createdAt: old?.createdAt || now, updatedAt: now });
    if (!d.title) throw fail(400, 'חסרה כותרת');
    if (!d.url && !d.affiliate) throw fail(400, 'חסר קישור למוצר (https)');
    const writes = {};
    if (image) {
      const im = cleanImage(image);
      if (!im) throw fail(400, 'התמונה לא תקינה או גדולה מדי');
      d.image = newId();
      writes[`img:${d.image}`] = { type: im.media_type, bytes: Uint8Array.from(atob(im.data), (c) => c.charCodeAt(0)) };
    }
    writes[`deal:${d.id}`] = d;
    await this.storage.put(writes);
    // תמונה שהוחלפה – נמחקת
    if (image && old?.image && old.image !== d.image) await this.storage.delete(`img:${old.image}`);
    return { deal: d };
  }

  async deleteDeal({ id }) {
    const d = isId(id) ? await this.storage.get(`deal:${id}`) : null;
    if (!d) throw fail(404, 'הדיל לא נמצא');
    await this.storage.delete([`deal:${id}`, ...(d.image ? [`img:${d.image}`] : [])]);
    return { ok: true };
  }

  // רשימה שלמה (קופונים / קטגוריות / באנרים) – כל פריט עובר ניקוי, מזהה חדש למי שאין לו
  async saveList(key, list, safe, max) {
    if (!Array.isArray(list)) throw fail(400, 'בקשה לא תקינה');
    const now = this.now();
    const seen = new Set();
    const clean = list.slice(0, max).map((x) => {
      const item = safe({ ...x, id: isId(x?.id) && !seen.has(x.id) ? x.id : newId(), createdAt: x?.createdAt || now });
      seen.add(item.id);
      return item;
    });
    await this.storage.put(key, clean);
    return { [key]: clean };
  }

  async saveSettings(settings) {
    const s = safeSettings(settings || {});
    await this.storage.put('settings', s);
    return { settings: s };
  }

  // Claude כותב כותרת ותיאור בעברית ומציע קטגוריה (תקרה יומית)
  async write({ source, image }) {
    if (!this.env.ANTHROPIC_API_KEY) throw fail(503, 'הכתיבה האוטומטית עוד לא מחוברת (חסר מפתח Claude בשרת)');
    const textIn = String(source || '').slice(0, 4000).trim();
    const im = image ? cleanImage(image) : null;
    if (!textIn && !im) throw fail(400, 'הדביקו את שם המוצר או התיאור שלו מהחנות');
    const key = `day:${israelDate(this.now())}`;
    const used = (await this.storage.get(key)) || 0;
    if (used >= (Number(this.env.DAILY_AI) || 100)) throw fail(429, 'הגעתם לתקרה היומית של הכתיבה האוטומטית. מחר אפשר שוב.');
    await this.storage.put(key, used + 1);
    const { categories } = await this.lists();
    return writeDeal(this.env, { text: textIn, image: im, categories });
  }
}
