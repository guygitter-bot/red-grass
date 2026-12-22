// Durable Object אחד לכל הספרייה: פריטים (item:<id>), מספרים (stats:<id>), סיסמה, כניסות ו"המפתח ל-Claude".
// הכול נעול: רק מי שנכנס עם הסיסמה (owner) או Claude עם המפתח שלו (claude) קורא וכותב.
// Claude מוסיף ומעדכן פריטים ומספרים; רק הבעלים מוחק, ורק הבעלים רואה/מחליף את המפתח ל-Claude.
import { ID_RE, PAGES, PHOTO_KINDS, keepFilled, safePhoto, patchStats, safeItem, safeStats, safePlan, tickPlan } from './model.js';
import { EVERY_MS, HANDLE_RE, KEY_RE_YT, syncYoutube } from './youtube.js';
import { CLIENT_KEY, SECRET_RE, authorizeUrl, canUpload, draftStatus, finishConnect, linkTiktok, sendDraft, syncTiktok } from './tiktok.js';

const MAX_SESSIONS = 10;
const MAX_FAILS = 10;
const LOCK_MS = 15 * 60 * 1000;
// כל כמה זמן פתיחה של "היום" בודקת שוב מה עלה
const REFRESH_MS = 5 * 60 * 1000;
// PBKDF2 ב-Cloudflare Workers מוגבל ל-100,000 סבבים
const ITERATIONS = 100000;

const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function sha256(s) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
}

async function hashPassword(password, salt) {
  const k = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: ITERATIONS }, k, 256));
}

export const newSecret = (bytes = 24) => hex(crypto.getRandomValues(new Uint8Array(bytes)));

export function safeEqual(a, b) {
  a = String(a);
  b = String(b);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

// הקבצים שפריט משתמש בהם (סרטונים + תמונה ממוזערת)
export const itemKeys = (it) => [it.thumb, ...it.videos.map((v) => v.key)].filter(Boolean);

export class Library {
  constructor(state, env = {}) {
    this.storage = state.storage;
    this.now = env.NOW || (() => Date.now());
    this.fetchFn = env.FETCH || ((...a) => fetch(...a));
    this.env = env;
  }

  // יש מה לבדוק? (מפתח יוטיוב או חשבון טיק-טוק מחובר)
  async auto() {
    if (await this.storage.get('yt:key')) return true;
    return (await this.storage.list({ prefix: 'tt:acct:' })).size > 0;
  }

  // בדיקת יוטיוב וטיק-טוק כל כמה שעות (alarm)
  async arm() {
    if (!this.storage.setAlarm || !(await this.auto())) return;
    const at = await this.storage.getAlarm?.();
    if (!at) await this.storage.setAlarm(this.now() + 60e3);
  }

  async youtube() {
    const r = await syncYoutube(this.storage, this.fetchFn, this.now()).catch(() => ({ error: 'תקלה בבדיקה' }));
    await this.storage.put('yt:last', { at: this.now(), ...r });
    await this.tick();
    return r;
  }

  async tiktok() {
    const r = await syncTiktok(this.storage, this.fetchFn, this.now()).catch(() => ({ error: 'תקלה בבדיקה' }));
    await this.storage.put('tt:last', { at: this.now(), ...r });
    await this.tick();
    return r;
  }

  // הלוח מתעדכן לבד: מועד שכל הרשתות שלו כבר עלו (גם אם הועלה ידנית) נשמר כ"עלה"
  async tick() {
    for (const [k, v] of await this.storage.list({ prefix: 'plan:' })) {
      const next = tickPlan(safePlan(v), safeStats(await this.storage.get(`stats:${k.slice(5)}`)));
      if (next) await this.storage.put(k, next);
    }
  }

  async alarm() {
    if (!(await this.auto())) return;
    if (await this.storage.get('yt:key')) await this.youtube();
    if ((await this.storage.list({ prefix: 'tt:acct:' })).size) await this.tiktok();
    await this.storage.setAlarm(this.now() + EVERY_MS);
  }

  async auth() {
    return (await this.storage.get('auth')) || null;
  }

  // מי שולח את הבקשה: 'owner' / 'claude' / null
  async role(request) {
    const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim();
    if (!token) return null;
    const auth = await this.auth();
    if (!auth) return null;
    const h = await sha256(token);
    if ((auth.sessions || []).some((s) => safeEqual(s, h))) return 'owner';
    if (auth.claudeKey && safeEqual(auth.claudeKey, h)) return 'claude';
    return null;
  }

  async startSession(auth) {
    const token = newSecret();
    auth.sessions = [...(auth.sessions || []), await sha256(token)].slice(-MAX_SESSIONS);
    await this.storage.put('auth', auth);
    return token;
  }

  async all() {
    const items = [...(await this.storage.list({ prefix: 'item:' })).values()].map(safeItem).sort((a, b) => b.order - a.order);
    const stats = {};
    for (const [k, v] of await this.storage.list({ prefix: 'stats:' })) stats[k.slice(6)] = safeStats(v);
    const plans = {};
    for (const [k, v] of await this.storage.list({ prefix: 'plan:' })) plans[k.slice(5)] = safePlan(v);
    return { items, stats, plans };
  }

  async fetch(request) {
    const path = new URL(request.url).pathname;
    const body = await request.json().catch(() => ({}));

    if (path === '/status') return json(200, { setup: !(await this.auth()) });

    if (path === '/setup') {
      if (await this.auth()) return json(409, { error: 'כבר נקבעה סיסמה' });
      const password = String(body.password ?? '');
      if (password.length < 4 || password.length > 100) return json(400, { error: 'סיסמה של 4 תווים לפחות' });
      const salt = newSecret(16);
      const auth = { salt, hash: await hashPassword(password, salt), sessions: [], fails: 0, lockedUntil: 0 };
      return json(200, { token: await this.startSession(auth) });
    }

    if (path === '/login') {
      const auth = await this.auth();
      if (!auth) return json(409, { error: 'עוד לא נקבעה סיסמה' });
      if (auth.lockedUntil > this.now()) return json(429, { error: 'יותר מדי ניסיונות. לנסות שוב בעוד רבע שעה' });
      if (!safeEqual(await hashPassword(String(body.password ?? ''), auth.salt), auth.hash)) {
        auth.fails = (auth.fails || 0) + 1;
        if (auth.fails >= MAX_FAILS) {
          auth.fails = 0;
          auth.lockedUntil = this.now() + LOCK_MS;
        }
        await this.storage.put('auth', auth);
        return json(401, { error: 'סיסמה לא נכונה' });
      }
      auth.fails = 0;
      return json(200, { token: await this.startSession(auth) });
    }

    // עדכון אוטומטי מ"צוות" (אחרי יום / שבוע). מגיע רק דרך worker.js, אחרי בדיקת x-team-link – לא מהאינטרנט
    if (path === '/team-stats') {
      const id = String(body.id ?? '');
      if (!ID_RE.test(id) || !(await this.storage.get(`item:${id}`))) return json(404, { error: 'הסרטון לא נמצא' });
      const stats = patchStats(await this.storage.get(`stats:${id}`), body);
      if (!stats) return json(400, { error: 'רשת לא מוכרת' });
      await this.storage.put(`stats:${id}`, stats);
      await this.tick();
      return json(200, { id, stats });
    }

    // החזרה מטיק-טוק אחרי האישור (מגיע רק דרך worker.js, GET /tiktok/callback). מוגן ב-state אקראי שנשמר רק כאן
    if (path === '/tiktok-callback') {
      try {
        const page = await finishConnect(this.storage, this.fetchFn, this.env, body, this.now());
        await this.arm();
        await this.tiktok();
        return json(200, { ok: true, page });
      } catch (e) {
        return json(400, { error: String(e.message || 'החיבור נכשל') });
      }
    }

    // מכאן רק מי שמחובר
    const role = await this.role(request);
    if (!role) return json(401, { error: 'צריך להיכנס' });

    if (path === '/whoami') return json(200, { role });
    if (path === '/get') return json(200, { role, ...(await this.all()) });

    // פתיחת מסך "היום": בדיקה מול יוטיוב וטיק-טוק מה כבר עלה – רק אם עברו 5 דקות מהבדיקה הקודמת – והספרייה המעודכנת
    if (path === '/refresh') {
      const stale = async (k) => this.now() - ((await this.storage.get(k))?.at || 0) > REFRESH_MS;
      const jobs = [];
      if ((await this.storage.get('yt:key')) && (await stale('yt:last'))) jobs.push(() => this.youtube());
      if ((await this.storage.list({ prefix: 'tt:acct:' })).size && (await stale('tt:last'))) jobs.push(() => this.tiktok());
      // אחד אחרי השני: שניהם כותבים לאותם מספרים
      for (const job of jobs) await job();
      if (!jobs.length) await this.tick();
      const drafts = ((await this.storage.get('tt:drafts')) || []).filter((d) => this.now() - d.at < 7 * 24 * 3600e3 && !['PUBLISH_COMPLETE', 'FAILED'].includes(d.status));
      return json(200, { role, ...(await this.all()), drafts: drafts.map((d) => ({ id: d.id, label: d.label })) });
    }

    if (path === '/logout') {
      if (role !== 'owner') return json(403, { error: 'אסור' });
      const auth = await this.auth();
      const h = await sha256((request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '').trim());
      auth.sessions = auth.sessions.filter((s) => !safeEqual(s, h));
      await this.storage.put('auth', auth);
      return json(200, { ok: true });
    }

    // פריט חדש או עדכון של פריט (התוכן בלבד – המספרים נשמרים בנפרד ולא נוגעים בהם).
    // מחזיר את הקבצים שהפריט כבר לא משתמש בהם, כדי למחוק אותם מהדלי.
    if (path === '/item') {
      const item = safeItem(body.item);
      if (!item.id) return json(400, { error: 'חסר מזהה (id) תקין' });
      if (!item.title) return json(400, { error: 'חסרה כותרת' });
      const old = await this.storage.get(`item:${item.id}`);
      await this.storage.put(`item:${item.id}`, item);
      const keep = new Set(itemKeys(item));
      const removed = old ? itemKeys(safeItem(old)).filter((k) => !keep.has(k)) : [];
      return json(200, { item, removed });
    }

    if (path === '/stats') {
      const id = String(body.id ?? '');
      if (!ID_RE.test(id) || !(await this.storage.get(`item:${id}`))) return json(404, { error: 'הסרטון לא נמצא' });
      // שדה ריק בטופס לא מוחק מספר שכבר נשמר (צוות ממלא אינסטגרם ופייסבוק לבד)
      const stats = keepFilled(body.stats, await this.storage.get(`stats:${id}`));
      await this.storage.put(`stats:${id}`, stats);
      await this.tick();
      await this.arm();
      return json(200, { id, stats });
    }

    // יוטיוב: המפתח של גוגל – רק הבעלים שומר / מוחק (key ריק = מחיקה). המפתח לא חוזר לדפדפן אף פעם
    if (path === '/youtube-key') {
      if (role !== 'owner') return json(403, { error: 'אסור' });
      const key = String(body.key ?? '').trim();
      if (!key) {
        await this.storage.delete('yt:key');
        await this.storage.delete('yt:last');
        return json(200, { has: false, last: null });
      }
      if (!KEY_RE_YT.test(key)) return json(400, { error: 'זה לא נראה כמו מפתח של גוגל (מתחיל ב-AIza)' });
      await this.storage.put('yt:key', { key, at: this.now() });
      const last = await this.youtube();
      await this.arm();
      return json(200, { has: true, at: this.now(), last: { at: this.now(), ...last } });
    }

    if (path === '/youtube-info') {
      const saved = await this.storage.get('yt:key');
      return json(200, {
        has: !!saved,
        at: saved?.at || 0,
        last: (await this.storage.get('yt:last')) || null,
        channels: (await this.storage.get('yt:channels')) || {},
        unmatched: (await this.storage.get('yt:unmatched')) || [],
      });
    }

    // ערוץ יוטיוב לעמוד (@handle; ריק = בלי ערוץ). לא סוד – גם Claude יכול לשמור
    if (path === '/youtube-channel') {
      const page = String(body.page ?? '');
      if (!PAGES.some(([p]) => p === page)) return json(400, { error: 'עמוד לא מוכר' });
      let handle = String(body.handle ?? '').trim();
      if (handle && !handle.startsWith('@')) handle = `@${handle}`;
      if (handle && !HANDLE_RE.test(handle)) return json(400, { error: 'שם ערוץ כמו @WeloveUnited777' });
      const channels = { ...((await this.storage.get('yt:channels')) || {}), [page]: handle };
      await this.storage.put('yt:channels', channels);
      return json(200, { channels });
    }

    // חיבור ידני של סרטון שלא זוהה לפריט (ולחלק בסדרה)
    if (path === '/youtube-link') {
      if (role !== 'owner') return json(403, { error: 'אסור' });
      const id = String(body.id ?? '');
      const vid = String(body.vid ?? '');
      if (!/^[A-Za-z0-9_-]{11}$/.test(vid)) return json(400, { error: 'סרטון לא תקין' });
      if (!ID_RE.test(id) || !(await this.storage.get(`item:${id}`))) return json(404, { error: 'הסרטון לא נמצא' });
      const stats = safeStats(await this.storage.get(`stats:${id}`));
      const part = String(body.part ?? '');
      let target = stats;
      if (part) {
        target = stats.parts.find((p) => p.label === part);
        if (!target) stats.parts.push((target = safeStats({ parts: [{ label: part }] }).parts[0]));
      }
      target.youtube.link = `https://www.youtube.com/shorts/${vid}`;
      await this.storage.put(`stats:${id}`, stats);
      const unmatched = ((await this.storage.get('yt:unmatched')) || []).filter((u) => u.vid !== vid);
      await this.storage.put('yt:unmatched', unmatched);
      const last = (await this.storage.get('yt:key')) ? await this.youtube() : null;
      return json(200, { id, stats: safeStats(await this.storage.get(`stats:${id}`)), unmatched: (await this.storage.get('yt:unmatched')) || [], last: last && { at: this.now(), ...last } });
    }

    // טיק-טוק: ה-Client secret של אפליקציית המפתחים (רק הבעלים; לא חוזר לדפדפן)
    if (path === '/tiktok-app') {
      if (role !== 'owner') return json(403, { error: 'אסור' });
      const secret = String(body.secret ?? '').trim();
      if (!SECRET_RE.test(secret)) return json(400, { error: 'זה לא נראה כמו Client secret' });
      // Client key (לא סוד): של ה-Sandbox שונה מזה של Production
      const key = String(body.key ?? '').trim() || String(this.env.TIKTOK_CLIENT_KEY || CLIENT_KEY);
      if (!/^[A-Za-z0-9]{8,40}$/.test(key)) return json(400, { error: 'Client key לא תקין' });
      await this.storage.put('tt:app', { key, secret, at: this.now() });
      return json(200, { app: true, key });
    }

    // "לחבר טיק-טוק" לעמוד: כתובת האישור בטיק-טוק
    if (path === '/tiktok-connect') {
      if (role !== 'owner') return json(403, { error: 'אסור' });
      const page = String(body.page ?? '');
      if (!PAGES.some(([p]) => p === page)) return json(400, { error: 'עמוד לא מוכר' });
      const app = await this.storage.get('tt:app');
      if (!app?.secret) return json(400, { error: 'קודם לשמור את ה-Client secret' });
      const state = newSecret(16);
      await this.storage.put(`tt:state:${state}`, { page, at: this.now() });
      return json(200, { url: authorizeUrl(app, this.env, state) });
    }

    if (path === '/tiktok-disconnect') {
      if (role !== 'owner') return json(403, { error: 'אסור' });
      await this.storage.delete(`tt:acct:${String(body.page ?? '')}`);
      return json(200, { ok: true });
    }

    if (path === '/tiktok-info') {
      const accounts = {};
      for (const [k, v] of await this.storage.list({ prefix: 'tt:acct:' })) accounts[k.slice(8)] = { name: v.name || '', at: v.at || 0, upload: canUpload(v) };
      return json(200, {
        app: !!(await this.storage.get('tt:app'))?.secret,
        key: (await this.storage.get('tt:app'))?.key || '',
        accounts,
        last: (await this.storage.get('tt:last')) || null,
        unmatched: (await this.storage.get('tt:unmatched')) || [],
      });
    }

    // 📤 טיוטה לטיק-טוק (הבעלים או Claude): הסרטון נכנס לתיבת ההתראות בטיק-טוק, ומפרסמים משם ידנית
    if (path === '/tiktok-draft') {
      const id = String(body.id ?? '');
      const raw = ID_RE.test(id) ? await this.storage.get(`item:${id}`) : null;
      if (!raw) return json(404, { error: 'הסרטון לא נמצא' });
      const item = safeItem(raw);
      const video = item.videos[Number(body.video) || 0];
      if (!video?.key) return json(400, { error: 'אין קובץ סרטון' });
      try {
        const { publishId } = await sendDraft(this.storage, this.fetchFn, this.env.FILES, { page: item.page, key: video.key }, this.now());
        const drafts = [{ id, label: video.label, page: item.page, publishId, at: this.now(), status: 'sent' }, ...((await this.storage.get('tt:drafts')) || [])].slice(0, 30);
        await this.storage.put('tt:drafts', drafts);
        return json(200, { ok: true, publishId });
      } catch (e) {
        return json(400, { error: e.message || 'השליחה נכשלה' });
      }
    }

    // הטיוטות האחרונות + המצב שלהן בטיק-טוק
    if (path === '/tiktok-drafts') {
      const drafts = (await this.storage.get('tt:drafts')) || [];
      for (const d of drafts.slice(0, 10)) {
        if (['PUBLISH_COMPLETE', 'FAILED'].includes(d.status) || this.now() - d.at > 7 * 24 * 3600e3) continue;
        d.status = (await draftStatus(this.storage, this.fetchFn, d, this.now()).catch(() => '')) || d.status;
      }
      await this.storage.put('tt:drafts', drafts);
      return json(200, { drafts: drafts.filter((d) => !body.id || d.id === body.id) });
    }

    if (path === '/tiktok-sync') {
      const last = await this.tiktok();
      return json(200, { last: { at: this.now(), ...last }, unmatched: (await this.storage.get('tt:unmatched')) || [] });
    }

    if (path === '/tiktok-link') {
      if (role !== 'owner') return json(403, { error: 'אסור' });
      const id = String(body.id ?? '');
      const vid = String(body.vid ?? '');
      if (!/^\d{8,25}$/.test(vid)) return json(400, { error: 'סרטון לא תקין' });
      if (!ID_RE.test(id) || !(await this.storage.get(`item:${id}`))) return json(404, { error: 'הסרטון לא נמצא' });
      const u = ((await this.storage.get('tt:unmatched')) || []).find((x) => x.vid === vid);
      await linkTiktok(this.storage, { vid, id, part: String(body.part ?? ''), url: u?.url || '' });
      const last = await this.tiktok();
      return json(200, { id, stats: safeStats(await this.storage.get(`stats:${id}`)), unmatched: (await this.storage.get('tt:unmatched')) || [], last: { at: this.now(), ...last } });
    }

    // "לבדוק עכשיו"
    if (path === '/youtube-sync') {
      if (!(await this.storage.get('yt:key'))) return json(400, { error: 'אין מפתח של יוטיוב' });
      const last = await this.youtube();
      return json(200, { last: { at: this.now(), ...last }, unmatched: (await this.storage.get('yt:unmatched')) || [] });
    }

    // לוח תכנון: כל רשימת המועדים של סרטון אחד (גם Claude עם המפתח – הוא מתכנן סרטון שהכין)
    if (path === '/plan') {
      const id = String(body.id ?? '');
      if (!ID_RE.test(id) || !(await this.storage.get(`item:${id}`))) return json(404, { error: 'הסרטון לא נמצא' });
      const plan = safePlan(body.plan);
      await this.storage.put(`plan:${id}`, plan);
      return json(200, { id, plan });
    }

    // מחיקה – רק הבעלים
    // ---- בנק תמונות (photo:<id>). הבעלים ו-Claude מעלים ומעדכנים; מחיקה רק לבעלים ----
    // /photo-add מגיע מ-worker.js אחרי שהקובץ כבר בדלי (PUT /photo-upload)
    if (path === '/photo-add') {
      const photo = safePhoto({ ...body.photo, id: newSecret(8), created: this.now() });
      if (!photo.key) return json(400, { error: 'קובץ לא תקין' });
      await this.storage.put(`photo:${photo.id}`, photo);
      return json(200, { photo });
    }

    if (path === '/photos') {
      const page = String(body.page ?? '');
      const photos = [...(await this.storage.list({ prefix: 'photo:' })).values()]
        .map(safePhoto)
        .filter((p) => p.id && (!page || p.page === page))
        .sort((a, b) => b.created - a.created);
      return json(200, { photos });
    }

    if (path === '/photo-update') {
      const id = String(body.id ?? '');
      const old = await this.storage.get(`photo:${id}`);
      if (!old) return json(404, { error: 'התמונה לא נמצאה' });
      const photo = safePhoto({ ...old, name: body.name ?? old.name, kind: PHOTO_KINDS.some(([k]) => k === body.kind) ? body.kind : old.kind });
      await this.storage.put(`photo:${id}`, photo);
      return json(200, { photo });
    }

    if (path === '/photo-delete') {
      if (role !== 'owner') return json(403, { error: 'רק הבעלים מוחק' });
      const id = String(body.id ?? '');
      const old = await this.storage.get(`photo:${id}`);
      if (!old) return json(404, { error: 'התמונה לא נמצאה' });
      await this.storage.delete(`photo:${id}`);
      return json(200, { removed: [safePhoto(old).key].filter(Boolean) });
    }

    if (path === '/delete') {
      if (role !== 'owner') return json(403, { error: 'רק הבעלים מוחק' });
      const id = String(body.id ?? '');
      const old = ID_RE.test(id) ? await this.storage.get(`item:${id}`) : null;
      if (!old) return json(404, { error: 'הסרטון לא נמצא' });
      await this.storage.delete(`item:${id}`);
      await this.storage.delete(`stats:${id}`);
      await this.storage.delete(`plan:${id}`);
      return json(200, { removed: itemKeys(safeItem(old)) });
    }

    // המפתח ל-Claude: נוצר מחדש בכל בקשה (המפתח הקודם מפסיק לעבוד). נשמר רק כ-hash – לכן אי אפשר "להציג שוב"
    if (path === '/claude-key') {
      if (role !== 'owner') return json(403, { error: 'אסור' });
      const auth = await this.auth();
      const key = `cl_${newSecret()}`;
      auth.claudeKey = await sha256(key);
      auth.claudeKeyAt = this.now();
      await this.storage.put('auth', auth);
      return json(200, { key });
    }

    if (path === '/claude-key-info') {
      const auth = await this.auth();
      return json(200, { has: !!auth.claudeKey, at: auth.claudeKeyAt || 0 });
    }

    return json(404, { error: 'לא נמצא' });
  }
}
