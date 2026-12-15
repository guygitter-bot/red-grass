// Durable Object אחד לכל הארון ("main"): סיסמה, פריטים, לוקים, סטים שמורים ותמונות.
// כל הנתונים כאן – כך שהטלפון והמחשב רואים את אותו ארון.
//   auth          -> { salt, hash, fails, lockUntil, sessions: [sha256(סוד)] } (לא נשלח לאפליקציה)
//   item:<id>     -> פריט      outfit:<id> -> לוק      set:<id> -> סט שמור
//   img:<id>      -> { type, bytes } התמונה של הלוק (אחרי התיקון)
//   day:<תאריך>   -> { fix, ai } כמה פעמים פנו היום ל-Google / ל-Claude (תקרה יומית)
import { safeItem, safeOutfit, safeSet, isId } from './model.js';
import { analyzeOutfit, suggestSets } from './ai.js';
import { renderImage, POSES } from './render.js';

const MAX_SESSIONS = 12;
const MAX_FAILS = 10;
const LOCK_MS = 15 * 60 * 1000;
const ITERATIONS = 100000; // PBKDF2 ב-Cloudflare Workers מוגבל ל-100,000 סבבים
const MAX_ITEMS = 3000;
const MAX_OUTFITS = 5000;
const MAX_SETS = 300;
const IMAGE_TYPES = ['image/jpeg', 'image/png', 'image/webp'];
const MAX_IMAGE_B64 = 2.5 * 1024 * 1024; // בערך 1.9MB – מתחת לגבול של ערך אחד באחסון

const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function sha256(s) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
}

export async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: ITERATIONS }, key, 256));
}

const newSecret = () => hex(crypto.getRandomValues(new Uint8Array(24)));

function safeEqual(a, b) {
  a = String(a);
  b = String(b);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

// תמונה: סוג מותר ו-base64 בגודל סביר. null = לא תקין
export function cleanImage(im) {
  if (!im || !IMAGE_TYPES.includes(im.media_type) || typeof im.data !== 'string') return null;
  if (!im.data || im.data.length > MAX_IMAGE_B64 || !/^[A-Za-z0-9+/]+=*$/.test(im.data)) return null;
  return { media_type: im.media_type, data: im.data };
}

const toBytes = (b64) => Uint8Array.from(atob(b64), (c) => c.charCodeAt(0));
const cleanText = (s, max = 600) => (typeof s === 'string' ? s.trim().slice(0, max) : '');

// סטטיסטיקה לכל פריט: כמה פעמים נלבש, כמה מחמאות קיבל, מתי נלבש לאחרונה
export function itemStats(outfits) {
  const stats = {};
  for (const o of outfits) {
    for (const id of o.itemIds) {
      const s = (stats[id] ||= { worn: 0, compliments: 0, last: '' });
      s.worn++;
      s.compliments += o.compliments.length;
      if (o.date > s.last) s.last = o.date;
    }
  }
  return stats;
}

// הלוקים האחרונים כטקסט לסטייליסט (רק מזהים, תאריך ומספר מחמאות – בלי ההערות האישיות)
export function historyLines(outfits, max = 40) {
  return [...outfits]
    .sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt)
    .slice(0, max)
    .map((o) => `${o.date || '?'} | ${o.itemIds.join(' ')} | ${o.compliments.length} compliments`)
    .join('\n');
}

export class Closet {
  constructor(ctx, env) {
    this.ctx = ctx;
    this.storage = ctx.storage;
    this.env = env;
  }

  now() {
    return Date.now();
  }

  async all(prefix) {
    return [...(await this.storage.list({ prefix })).values()];
  }

  // Durable Object מקבל עד 128 מפתחות בכתיבה אחת – כתיבה גדולה (פריט שנלבש הרבה פעמים) נחלקת לקבוצות
  async putMany(writes) {
    const entries = Object.entries(writes);
    for (let i = 0; i < entries.length; i += 100) await this.storage.put(Object.fromEntries(entries.slice(i, i + 100)));
  }

  async auth() {
    return (await this.storage.get('auth')) || null;
  }

  async isOwner(auth, token) {
    if (!auth || !token) return false;
    const h = await sha256(token);
    return auth.sessions.some((s) => safeEqual(s, h));
  }

  async newSession(auth) {
    const token = newSecret();
    auth.sessions = [...auth.sessions, await sha256(token)].slice(-MAX_SESSIONS);
    await this.storage.put('auth', auth);
    return token;
  }

  // תקרה יומית (לפי שעון ישראל בערך – UTC+2 מספיק לספירה)
  async spend(kind, limit) {
    const day = new Date(this.now() + 2 * 3600 * 1000).toISOString().slice(0, 10);
    const key = `day:${day}`;
    const used = (await this.storage.get(key)) || { fix: 0, ai: 0 };
    if ((used[kind] || 0) >= limit) return false;
    used[kind] = (used[kind] || 0) + 1;
    await this.storage.put(key, used);
    return true;
  }

  async view() {
    const [items, outfits, sets] = await Promise.all([this.all('item:'), this.all('outfit:'), this.all('set:')]);
    return { items: items.map(safeItem), outfits: outfits.map(safeOutfit), sets: sets.map(safeSet) };
  }

  async fetch(request) {
    const url = new URL(request.url);
    const path = url.pathname.slice(1);
    const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    const auth = await this.auth();

    if (path === 'status') return json(200, { ready: !!auth, owner: await this.isOwner(auth, token) });

    // תמונה של לוק (GET, עם הסוד בכותרת)
    if (path.startsWith('img/')) {
      if (!(await this.isOwner(auth, token))) return json(403, { error: 'צריך להיכנס' });
      const id = path.slice(4);
      const im = isId(id) ? await this.storage.get(`img:${id}`) : null;
      if (!im) return json(404, { error: 'אין תמונה' });
      return new Response(im.bytes, { headers: { 'content-type': im.type, 'cache-control': 'private, max-age=31536000, immutable' } });
    }

    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }

    // פעם ראשונה: מי שקובע את הסיסמה הוא בעל הארון
    if (path === 'setup') {
      if (auth) return json(409, { error: 'כבר נקבעה סיסמה – צריך להיכנס איתה' });
      const password = String(body.password || '');
      if (password.length < 6) return json(400, { error: 'הסיסמה צריכה להיות לפחות 6 תווים' });
      const salt = newSecret();
      const fresh = { salt, hash: await hashPassword(password, salt), fails: 0, lockUntil: 0, sessions: [] };
      return json(200, { token: await this.newSession(fresh) });
    }

    if (path === 'login') {
      if (!auth) return json(409, { error: 'עדיין לא נקבעה סיסמה' });
      if (auth.lockUntil > this.now()) return json(429, { error: 'יותר מדי ניסיונות. אפשר לנסות שוב בעוד רבע שעה' });
      if (!safeEqual(await hashPassword(String(body.password || ''), auth.salt), auth.hash)) {
        auth.fails = (auth.fails || 0) + 1;
        if (auth.fails >= MAX_FAILS) {
          auth.fails = 0;
          auth.lockUntil = this.now() + LOCK_MS;
        }
        await this.storage.put('auth', auth);
        return json(401, { error: 'הסיסמה לא נכונה' });
      }
      auth.fails = 0;
      return json(200, { token: await this.newSession(auth) });
    }

    // מכאן – רק בעל הארון
    if (!(await this.isOwner(auth, token))) return json(401, { error: 'צריך להיכנס מחדש', code: 'auth' });

    try {
      return await this.route(path, body, auth, token);
    } catch (e) {
      return json(502, { error: e?.message || 'משהו השתבש. נסו שוב.', detail: e?.detail || '' });
    }
  }

  async route(path, body, auth, token) {
    const env = this.env;
    if (path === 'logout') {
      const h = await sha256(token);
      auth.sessions = auth.sessions.filter((s) => !safeEqual(s, h));
      await this.storage.put('auth', auth);
      return json(200, { ok: true });
    }

    if (path === 'get') return json(200, await this.view());

    // הורדת הטלפון מהיד (Google)
    if (path === 'fix') {
      const image = cleanImage(body.image);
      if (!image) return json(400, { error: 'חסרה תמונה תקינה' });
      const pose = Object.hasOwn(POSES, body.pose) ? body.pose : 'sides';
      if (!env.GEMINI_API_KEY) return json(503, { error: 'עריכת התמונה עוד לא מחוברת (חסר מפתח Google בשרת).', code: 'no_key' });
      if (!(await this.spend('fix', Number(env.DAILY_FIX) || 30))) return json(429, { error: 'הגעתם לתקרת התיקונים להיום. מחר אפשר שוב, או להמשיך עם התמונה המקורית.' });
      const { model, ...out } = await renderImage(env, image, pose);
      return json(200, { image: out, model });
    }

    // זיהוי הבגדים בתמונה (Claude)
    if (path === 'analyze') {
      const image = cleanImage(body.image);
      if (!image) return json(400, { error: 'חסרה תמונה תקינה' });
      if (!env.ANTHROPIC_API_KEY) return json(503, { error: 'הסטייליסט עוד לא מחובר (חסר מפתח Claude בשרת).', code: 'no_key' });
      if (!(await this.spend('ai', Number(env.DAILY_AI) || 120))) return json(429, { error: 'הגעתם לתקרה היומית של הסטייליסט. אפשר לרשום את הפריטים ידנית.' });
      const items = (await this.all('item:')).map(safeItem);
      return json(200, await analyzeOutfit(env, image, cleanText(body.text, 1500), items));
    }

    // סטים מהארון (Claude)
    if (path === 'suggest') {
      const { items, outfits } = await this.view();
      if (items.length < 2) return json(400, { error: 'צריך קודם להוסיף לוקים לארון' });
      if (!env.ANTHROPIC_API_KEY) return json(503, { error: 'הסטייליסט עוד לא מחובר (חסר מפתח Claude בשרת).', code: 'no_key' });
      if (!(await this.spend('ai', Number(env.DAILY_AI) || 120))) return json(429, { error: 'הגעתם לתקרה היומית של הסטייליסט. מחר אפשר שוב.' });
      const anchor = isId(body.anchor) ? body.anchor : '';
      return json(200, await suggestSets(env, { request: cleanText(body.request), items, stats: itemStats(outfits), history: historyLines(outfits), anchor }));
    }

    // שמירת לוק (חדש או עריכה) + הפריטים שלו + התמונה (רק בפעם הראשונה או כשמחליפים)
    if (path === 'outfit') return this.saveOutfit(body);
    if (path === 'outfit-delete') return this.deleteOutfit(body.id);

    if (path === 'item') {
      const old = isId(body.item?.id) ? await this.storage.get(`item:${body.item.id}`) : null;
      if (!old) return json(404, { error: 'הפריט לא נמצא' });
      const item = safeItem({ ...body.item, photo: old.photo, createdAt: old.createdAt, updatedAt: this.now() });
      if (!item.name) return json(400, { error: 'לפריט צריך שם' });
      await this.storage.put(`item:${item.id}`, item);
      return json(200, { item });
    }
    if (path === 'item-delete') return this.deleteItem(body.id);
    if (path === 'merge') return this.merge(body.from, body.into);

    if (path === 'set') {
      const set = safeSet({ ...body.set, createdAt: this.now() });
      if (!set.id || set.itemIds.length < 2) return json(400, { error: 'סט לא תקין' });
      if ((await this.storage.list({ prefix: 'set:' })).size >= MAX_SETS) return json(400, { error: 'יש כבר יותר מדי סטים שמורים' });
      await this.storage.put(`set:${set.id}`, set);
      return json(200, { set });
    }
    if (path === 'set-delete') {
      if (isId(body.id)) await this.storage.delete(`set:${body.id}`);
      return json(200, { ok: true });
    }

    return json(404, { error: 'לא נמצא' });
  }

  async saveOutfit(body) {
    const now = this.now();
    const input = safeOutfit(body.outfit);
    if (!input.id) return json(400, { error: 'לוק לא תקין' });
    const old = await this.storage.get(`outfit:${input.id}`);
    if (!old && (await this.storage.list({ prefix: 'outfit:' })).size >= MAX_OUTFITS) return json(400, { error: 'הארון מלא' });
    const image = body.image ? cleanImage(body.image) : null;
    if (body.image && !image) return json(400, { error: 'התמונה גדולה מדי או לא תקינה' });

    // פריטים חדשים / מעודכנים שהגיעו עם הלוק
    const incoming = (Array.isArray(body.items) ? body.items : []).slice(0, 30).map(safeItem).filter((i) => i.id && i.name);
    const existing = (await this.storage.list({ prefix: 'item:' })).size;
    const writes = {};
    let added = 0;
    for (const it of incoming) {
      const prev = await this.storage.get(`item:${it.id}`);
      if (!prev && existing + ++added > MAX_ITEMS) return json(400, { error: 'הארון מלא' });
      const hasPhoto = image || old?.photo;
      // התמונה של הפריט: נשארת מהלוק הראשון שלו, אלא אם אין לו עדיין
      const photo = prev?.photo || (hasPhoto ? input.id : '');
      const box = prev?.photo ? prev.box : input.boxes[it.id] || null;
      writes[`item:${it.id}`] = safeItem({ ...prev, ...it, photo, box, createdAt: prev?.createdAt || now, updatedAt: now });
    }
    // הלוק מצביע רק על פריטים שקיימים
    const ids = [];
    for (const id of input.itemIds) if (writes[`item:${id}`] || (await this.storage.get(`item:${id}`))) ids.push(id);
    const outfit = safeOutfit({ ...input, itemIds: ids, photo: !!(image || old?.photo), createdAt: old?.createdAt || now, updatedAt: now });
    writes[`outfit:${outfit.id}`] = outfit;
    if (image) await this.storage.put(`img:${outfit.id}`, { type: image.media_type, bytes: toBytes(image.data) });
    await this.putMany(writes);
    return json(200, { outfit, items: Object.entries(writes).filter(([k]) => k.startsWith('item:')).map(([, v]) => v) });
  }

  // פריט שהתמונה שלו באה מהלוק הזה – עובר ללוק אחר שהוא מופיע בו
  async rehome(items, outfits, goneId) {
    const writes = {};
    for (const it of items) {
      if (it.photo !== goneId) continue;
      const other = outfits.find((o) => o.id !== goneId && o.photo && o.itemIds.includes(it.id));
      writes[`item:${it.id}`] = { ...it, photo: other?.id || '', box: other?.boxes[it.id] || null };
    }
    await this.putMany(writes);
  }

  async deleteOutfit(id) {
    if (!isId(id)) return json(400, { error: 'לוק לא תקין' });
    const { items, outfits } = await this.view();
    await this.rehome(items, outfits, id);
    await this.storage.delete([`outfit:${id}`, `img:${id}`]);
    return json(200, { ok: true });
  }

  async deleteItem(id) {
    if (!isId(id)) return json(400, { error: 'פריט לא תקין' });
    const { outfits, sets } = await this.view();
    const writes = {};
    for (const o of outfits) {
      if (!o.itemIds.includes(id)) continue;
      const boxes = { ...o.boxes };
      delete boxes[id];
      writes[`outfit:${o.id}`] = { ...o, itemIds: o.itemIds.filter((x) => x !== id), boxes };
    }
    for (const s of sets) if (s.itemIds.includes(id)) writes[`set:${s.id}`] = { ...s, itemIds: s.itemIds.filter((x) => x !== id) };
    await this.putMany(writes);
    await this.storage.delete(`item:${id}`);
    return json(200, { ok: true });
  }

  // שני פריטים שהם בעצם אותו בגד: from נמחק, וכל הלוקים והסטים עוברים ל-into
  async merge(from, into) {
    if (!isId(from) || !isId(into) || from === into) return json(400, { error: 'צריך לבחור שני פריטים שונים' });
    const a = await this.storage.get(`item:${from}`);
    const b = await this.storage.get(`item:${into}`);
    if (!a || !b) return json(404, { error: 'הפריט לא נמצא' });
    const { outfits, sets } = await this.view();
    const swap = (list) => [...new Set(list.map((x) => (x === from ? into : x)))];
    const writes = {};
    for (const o of outfits) {
      if (!o.itemIds.includes(from)) continue;
      const boxes = { ...o.boxes };
      if (boxes[from] && !boxes[into]) boxes[into] = boxes[from];
      delete boxes[from];
      writes[`outfit:${o.id}`] = { ...o, itemIds: swap(o.itemIds), boxes };
    }
    for (const s of sets) if (s.itemIds.includes(from)) writes[`set:${s.id}`] = { ...s, itemIds: swap(s.itemIds) };
    const merged = safeItem({ ...b, photo: b.photo || a.photo, box: b.photo ? b.box : a.box, brand: b.brand || a.brand, notes: b.notes || a.notes, updatedAt: this.now() });
    writes[`item:${into}`] = merged;
    await this.putMany(writes);
    await this.storage.delete(`item:${from}`);
    return json(200, { item: merged });
  }
}
