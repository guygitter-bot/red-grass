// כל הנתונים של "על הגל" – Durable Object אחד ("main"). השרת בודק הרשאות לכל פעולה.
//
// אחסון:
//   owner            -> { salt, hash }   סיסמת בעל המערכת (נקבעת בכניסה הראשונה; PBKDF2, הסיסמה עצמה לא נשמרת)
//   settings         -> { signupOpen, mediaJoinOpen }
//   fails            -> { <כתובת>: { count, until } }   ניסיונות כניסה שנכשלו (נעילה ל-30 דקות אחרי 6)
//   day              -> { date, signups, joins }   מגבלות יומיות (הגנה מהצפה)
//   sess:<sha>       -> { role: owner|artist, uid, exp }   כניסות
//   artist:<id>      -> { id, name, email, salt, hash, bio, createdAt, blocked }
//   aemail:<email>   -> id של אמן
//   outlet:<id>      -> תחנה / ערוץ (model.js – cleanOutlet; + hidden)
//   contact:<id>     -> איש מדיה (model.js – safeContact) + key (הסוד לקישור האישי)
//   mkey:<sha>       -> id של איש מדיה (חיפוש לפי הקישור האישי)
//   cemail:<email>   -> id של איש מדיה (בלי כפילויות)
//   unsub:<email>    -> מתי ביקש להפסיק לקבל (לא שולחים לו יותר – גם אם יוסף מחדש)
//   release:<id>     -> שיר (model.js – safeRelease)
//   stat:<id>        -> { recipients, opens:{cid:t}, visits:{cid:t}, plays:{cid:n}, downloads:{cid:t}, reactions:{cid:{verdict,rating,note,at}} }
//   inbox:<cid>      -> [id של שיר]   מה נשלח לאיש המדיה (החדר האישי שלו)
//   file:<key>       -> { uid, kind, size, type, at }   קבצים שהועלו (רק בעל הקובץ יכול לצרף אותו לשיר)
//   digest:<id>      -> { id, date, createdAt, mode, releaseIds, recipients:[{ cid, releaseIds, sentAt, error }] }
//   lastWeekly       -> תאריך המייל השבועי האחרון שנבנה אוטומטית
import {
  SEED_OUTLETS, addDays, cleanContact, cleanOutlet, cleanReaction, cleanRelease, email as cleanEmail, fail, israelDate, israelHour,
  missing, safeContact, safeRelease, text, validReleaseDate, wants, HttpError,
} from './model.js';
import { htmlBody, mailMode, mailto, personalLink, sendOne, subjectOf, textBody } from './mail.js';

const SESSION_MS = 30 * 24 * 3600 * 1000;
const PBKDF2_ITER = 100000;
const MAX_FAILS = 6;
const LOCK_MS = 30 * 60 * 1000;
export const LIMITS = { signups: 40, joins: 60, releasesPerArtist: 300, contacts: 3000, inbox: 500, uploadsPerDay: 30, uploadBytesPerDay: 400 * 1024 * 1024 };

const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

export async function sha256(s) {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function newSecret(bytes = 24) {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}
const newId = () => newSecret(9);

async function pbkdf2(password, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  const bits = await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: PBKDF2_ITER }, key, 256);
  return [...new Uint8Array(bits)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

function safeEqual(a, b) {
  a = String(a);
  b = String(b);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

function checkPassword(pw) {
  const p = String(pw || '');
  if (p.length < 8) throw fail(400, 'הסיסמה צריכה להיות לפחות 8 תווים');
  if (p.length > 200) throw fail(400, 'הסיסמה ארוכה מדי');
  return p;
}

const emptyStat = () => ({ recipients: 0, opens: {}, visits: {}, plays: {}, downloads: {}, reactions: {} });

export class Hub {
  constructor(state, env = {}) {
    this.storage = state.storage;
    this.env = env;
    this.now = env.NOW || (() => Date.now());
  }

  async get(k, def) {
    const v = await this.storage.get(k);
    return v === undefined ? def : v;
  }

  async list(prefix) {
    return [...(await this.storage.list({ prefix })).values()];
  }

  async fetch(request) {
    const path = new URL(request.url).pathname;
    let body;
    try {
      body = await request.json();
    } catch {
      return json(400, { error: 'בקשה לא תקינה' });
    }
    if (!body || typeof body !== 'object' || Array.isArray(body)) return json(400, { error: 'בקשה לא תקינה' });
    const ip = request.headers.get('x-client-ip') || 'unknown';
    try {
      // פתוח לכולם
      const open = {
        '/public': () => this.publicState(),
        '/setup': () => this.setup(body),
        '/login': () => this.login(body, ip),
        '/signup': () => this.signup(body),
        '/media/join': () => this.join(body),
        '/media/room': () => this.room(body),
        '/media/event': () => this.event(body),
        '/media/react': () => this.react(body),
        '/media/unsubscribe': () => this.unsubscribe(body),
        // רק מה-Worker (לא נחשפות החוצה – ה-Worker לא מעביר אותן מבחוץ)
        '/internal/auth': () => this.auth(body.token),
        '/internal/file': () => this.recordFile(body),
        '/internal/upload-ok': () => this.uploadOk(body),
        '/internal/audio': () => this.audioAccess(body),
        '/internal/open': () => this.open(body),
        '/internal/weekly': () => this.weekly(),
      }[path];
      if (open) return json(200, await open());

      const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      const me = await this.auth(token);
      if (!me.role) return json(401, { error: 'צריך להתחבר מחדש' });
      if (path === '/logout') return json(200, await this.logout(token));

      if (me.role === 'artist') {
        const handler = {
          '/me': () => this.artistState(me.uid),
          '/profile': () => this.saveProfile(me.uid, body),
          '/release/save': () => this.saveRelease(me.uid, body),
          '/release/submit': () => this.submitRelease(me.uid, body),
          '/release/delete': () => this.deleteRelease(me.uid, body),
        }[path];
        if (handler) return json(200, await handler());
        return json(403, { error: 'אין הרשאה' });
      }

      const handler = {
        '/admin/state': () => this.adminState(),
        '/admin/review': () => this.review(body),
        '/admin/outlet': () => this.saveOutlet(body),
        '/admin/contact': () => this.saveContact(body),
        '/admin/contact-delete': () => this.deleteContact(body),
        '/admin/contact-import': () => this.importContacts(body),
        '/admin/contact-link': () => this.newContactLink(body),
        '/admin/digest-build': () => this.buildDigest(),
        '/admin/digest-mark': () => this.markSent(body),
        '/admin/digest-send': () => this.sendDigest(body),
        '/admin/artist-block': () => this.blockArtist(body),
        '/admin/settings': () => this.saveSettings(body),
        '/admin/password': () => this.changeOwnerPassword(body),
      }[path];
      if (handler) return json(200, await handler());
      return json(404, { error: 'לא נמצא' });
    } catch (e) {
      if (e instanceof HttpError) return json(e.status, { error: e.message });
      console.log('hub error', path, e?.message);
      return json(500, { error: 'שגיאה בשרת. נסו שוב' });
    }
  }

  // ---------- הגדרות ומגבלות ----------
  async settings() {
    return { signupOpen: true, mediaJoinOpen: true, ...(await this.get('settings', {})) };
  }

  async countToday(field, max, message) {
    const today = israelDate(this.now());
    const day = await this.get('day', {});
    const d = day.date === today ? day : { date: today };
    if ((d[field] || 0) >= max) throw fail(429, message);
    d[field] = (d[field] || 0) + 1;
    await this.storage.put('day', d);
  }

  async outlets() {
    const saved = await this.list('outlet:');
    if (saved.length) return saved;
    // פעם ראשונה – רשימת התחנות ההתחלתית
    await this.storage.put(Object.fromEntries(SEED_OUTLETS.map((o) => [`outlet:${o.id}`, o])));
    return SEED_OUTLETS.map((o) => ({ ...o }));
  }

  async publicState() {
    const s = await this.settings();
    const outlets = (await this.outlets()).filter((o) => !o.hidden).map(({ id, name, medium, kind, region }) => ({ id, name, medium, kind, region }));
    return { hasOwner: !!(await this.get('owner')), signupOpen: s.signupOpen, mediaJoinOpen: s.mediaJoinOpen, outlets };
  }

  // ---------- כניסות ----------
  async newSession(role, uid) {
    const token = newSecret(32);
    await this.storage.put(`sess:${await sha256(token)}`, { role, uid, exp: this.now() + SESSION_MS });
    return token;
  }

  async auth(token) {
    if (!token || String(token).length < 20) return { role: '' };
    const key = `sess:${await sha256(String(token))}`;
    const s = await this.get(key);
    if (!s || s.exp < this.now()) return { role: '' };
    if (s.role === 'artist') {
      const a = await this.get(`artist:${s.uid}`);
      if (!a || a.blocked) return { role: '' };
    }
    return { role: s.role, uid: s.uid };
  }

  async logout(token) {
    await this.storage.delete(`sess:${await sha256(String(token))}`);
    return { ok: true };
  }

  async setup({ password }) {
    if (await this.get('owner')) throw fail(409, 'הסיסמה כבר נקבעה. היכנסו עם הסיסמה');
    const pw = checkPassword(password);
    const salt = newSecret(12);
    await this.storage.put('owner', { salt, hash: await pbkdf2(pw, salt) });
    return { token: await this.newSession('owner', 'owner'), role: 'owner' };
  }

  async changeOwnerPassword({ password }) {
    const pw = checkPassword(password);
    const salt = newSecret(12);
    await this.storage.put('owner', { salt, hash: await pbkdf2(pw, salt) });
    // מנתקים את כל הכניסות של הבעלים, חוץ מחדשה
    const old = await this.storage.list({ prefix: 'sess:' });
    const del = [...old.entries()].filter(([, s]) => s.role === 'owner').map(([k]) => k);
    for (let i = 0; i < del.length; i += 128) await this.storage.delete(del.slice(i, i + 128));
    return { token: await this.newSession('owner', 'owner'), role: 'owner' };
  }

  async login({ email, password }, ip) {
    const fails = await this.get('fails', {});
    const f = fails[ip];
    if (f && f.until > this.now()) throw fail(429, 'יותר מדי ניסיונות. נסו שוב בעוד חצי שעה');
    const pw = String(password || '').slice(0, 200);
    let ok = null;
    const mail = cleanEmail(email);
    if (!email) {
      const owner = await this.get('owner');
      if (owner && safeEqual(await pbkdf2(pw, owner.salt), owner.hash)) ok = { role: 'owner', uid: 'owner' };
    } else if (mail) {
      const id = await this.get(`aemail:${mail}`);
      const a = id && (await this.get(`artist:${id}`));
      // תמיד מחשבים (גם כשאין משתמש) – שלא יהיה אפשר לנחש לפי הזמן אם המייל רשום
      const hash = await pbkdf2(pw, a?.salt || 'x');
      if (a && !a.blocked && safeEqual(hash, a.hash)) ok = { role: 'artist', uid: a.id };
    }
    if (!ok) {
      const n = (f && f.until && f.until <= this.now() ? 0 : f?.count || 0) + 1;
      fails[ip] = { count: n, until: n >= MAX_FAILS ? this.now() + LOCK_MS : 0 };
      // לא נותנים לרשימה לגדול בלי סוף
      const keys = Object.keys(fails);
      if (keys.length > 500) delete fails[keys[0]];
      await this.storage.put('fails', fails);
      throw fail(401, email ? 'המייל או הסיסמה לא נכונים' : 'סיסמה לא נכונה');
    }
    if (f) {
      delete fails[ip];
      await this.storage.put('fails', fails);
    }
    return { token: await this.newSession(ok.role, ok.uid), role: ok.role };
  }

  async signup({ name, email, password }) {
    if (!(await this.settings()).signupOpen) throw fail(403, 'ההרשמה לאמנים סגורה כרגע');
    const n = text(name, 80);
    const mail = cleanEmail(email);
    if (!n) throw fail(400, 'צריך שם');
    if (!mail) throw fail(400, 'כתובת המייל לא תקינה');
    const pw = checkPassword(password);
    if (await this.get(`aemail:${mail}`)) throw fail(409, 'המייל הזה כבר רשום. היכנסו עם הסיסמה');
    await this.countToday('signups', LIMITS.signups, 'הגענו למספר ההרשמות להיום. נסו שוב מחר');
    const id = newId();
    const salt = newSecret(12);
    await this.storage.put({
      [`artist:${id}`]: { id, name: n, email: mail, salt, hash: await pbkdf2(pw, salt), bio: '', createdAt: this.now(), blocked: false },
      [`aemail:${mail}`]: id,
    });
    return { token: await this.newSession('artist', id), role: 'artist' };
  }

  // ---------- אמן ----------
  async myReleases(uid) {
    return (await this.list('release:')).map(safeRelease).filter((r) => r.artistId === uid).sort((a, b) => b.createdAt - a.createdAt);
  }

  // הנתונים של שיר – לאמן (בלי מיילים של אנשי המדיה)
  async statFor(r) {
    const s = { ...emptyStat(), ...(await this.get(`stat:${r.id}`, {})) };
    const ids = new Set([...Object.keys(s.reactions), ...Object.keys(s.plays), ...Object.keys(s.downloads)]);
    const who = {};
    for (const cid of ids) {
      const c = await this.get(`contact:${cid}`);
      if (c) who[cid] = c;
    }
    const label = (cid) => {
      const c = who[cid];
      if (!c) return { name: 'איש מדיה', outlet: '' };
      return { name: c.source === 'signup' ? c.name : c.outletName || c.name, outlet: c.outletName || '', role: c.role, show: c.show || '' };
    };
    // "קיבלו" = מי שהמייל באמת יצא אליו (בשליחה ידנית – אחרי "סמן כנשלח"); queued = עוד מחכים לשליחה
    const d = r.digestId ? await this.get(`digest:${r.digestId}`) : null;
    const recs = (d?.recipients || []).filter((x) => x.releaseIds.includes(r.id));
    return {
      recipients: recs.filter((x) => x.sentAt).length,
      queued: recs.filter((x) => !x.sentAt).length,
      opened: Object.keys(s.opens).length,
      visited: Object.keys(s.visits).length,
      played: Object.keys(s.plays).length,
      downloaded: Object.keys(s.downloads).length,
      reactions: Object.entries(s.reactions)
        .map(([cid, x]) => ({ ...label(cid), ...x }))
        .sort((a, b) => b.at - a.at),
      listeners: [...ids].map((cid) => ({ ...label(cid), played: !!s.plays[cid], downloaded: !!s.downloads[cid] })),
    };
  }

  async artistState(uid) {
    const a = await this.get(`artist:${uid}`);
    const releases = await this.myReleases(uid);
    const out = [];
    for (const r of releases) out.push({ ...r, stats: r.status === 'sent' ? await this.statFor(r) : null });
    const today = israelDate(this.now());
    return { role: 'artist', artist: { id: a.id, name: a.name, email: a.email, bio: a.bio || '' }, releases: out, today };
  }

  async saveProfile(uid, { name, bio }) {
    const a = await this.get(`artist:${uid}`);
    a.name = text(name, 80) || a.name;
    a.bio = text(bio, 1000);
    await this.storage.put(`artist:${uid}`, a);
    return this.artistState(uid);
  }

  async ownFile(uid, key, kind) {
    if (!key) return '';
    const f = await this.get(`file:${key}`);
    if (!f || f.uid !== uid || f.kind !== kind) throw fail(400, 'הקובץ לא נמצא. העלו אותו שוב');
    return key;
  }

  async saveRelease(uid, body) {
    const fields = cleanRelease(body);
    let r;
    if (body.id) {
      r = safeRelease(await this.get(`release:${text(body.id, 40)}`));
      if (!r.id || r.artistId !== uid) throw fail(404, 'השיר לא נמצא');
      if (r.status === 'approved' || r.status === 'sent') throw fail(409, 'השיר כבר אושר – אי אפשר לשנות אותו. כתבו לנו אם צריך תיקון');
    } else {
      if ((await this.myReleases(uid)).length >= LIMITS.releasesPerArtist) throw fail(429, 'הגעתם למספר השירים המרבי');
      r = safeRelease({ id: newId(), artistId: uid, status: 'draft', createdAt: this.now() });
    }
    await this.ownFile(uid, fields.audioKey, 'audio');
    await this.ownFile(uid, fields.coverKey, 'cover');
    await this.ownFile(uid, fields.videoKey, 'video');
    // שינוי בשיר שמחכה לאישור – נשאר מחכה; שיר שהוחזר – חוזר לטיוטה עד שליחה מחדש
    const status = r.status === 'rejected' ? 'draft' : r.status;
    const next = { ...r, ...fields, status, updatedAt: this.now() };
    if (status === 'pending') {
      const err = validReleaseDate(next.releaseDate, israelDate(this.now())) || (missing(next).length ? `חסר: ${missing(next).join(', ')}` : '');
      if (err) throw fail(400, err);
    }
    await this.storage.put(`release:${r.id}`, next);
    return { release: next, state: await this.artistState(uid) };
  }

  async submitRelease(uid, { id }) {
    const r = safeRelease(await this.get(`release:${text(id, 40)}`));
    if (!r.id || r.artistId !== uid) throw fail(404, 'השיר לא נמצא');
    if (!['draft', 'rejected'].includes(r.status)) throw fail(409, 'השיר כבר נשלח לאישור');
    const lack = missing(r);
    if (lack.length) throw fail(400, `חסר: ${lack.join(', ')}`);
    const err = validReleaseDate(r.releaseDate, israelDate(this.now()));
    if (err) throw fail(400, err);
    await this.storage.put(`release:${r.id}`, { ...r, status: 'pending', submittedAt: this.now(), updatedAt: this.now() });
    return this.artistState(uid);
  }

  async deleteRelease(uid, { id }) {
    const r = safeRelease(await this.get(`release:${text(id, 40)}`));
    if (!r.id || r.artistId !== uid) throw fail(404, 'השיר לא נמצא');
    if (r.status === 'approved' || r.status === 'sent') throw fail(409, 'אי אפשר למחוק שיר שכבר אושר');
    await this.storage.delete(`release:${r.id}`);
    return this.artistState(uid);
  }

  // מכסה יומית לכל אמן – לפני השמירה בדלי (הרשמה פתוחה, קבצים גדולים)
  async uploadOk({ uid, size }) {
    const today = israelDate(this.now());
    const key = `upq:${text(uid, 40)}`;
    const q = await this.get(key, {});
    const d = q.date === today ? q : { date: today, files: 0, bytes: 0 };
    if (d.files >= LIMITS.uploadsPerDay || d.bytes + (Number(size) || 0) > LIMITS.uploadBytesPerDay) {
      throw fail(429, 'הגעתם למכסת ההעלאות להיום. נסו שוב מחר');
    }
    await this.storage.put(key, { date: today, files: d.files + 1, bytes: d.bytes + (Number(size) || 0) });
    return { ok: true };
  }

  async recordFile({ key, uid, kind, size, type }) {
    await this.storage.put(`file:${text(key, 120)}`, { uid: text(uid, 40), kind: text(kind, 10), size: Number(size) || 0, type: text(type, 40), at: this.now() });
    return { ok: true };
  }

  // ---------- איש מדיה ----------
  async contactByKey(k) {
    if (!k || String(k).length < 20) throw fail(404, 'הקישור לא תקין. בקשו קישור חדש');
    const cid = await this.get(`mkey:${await sha256(String(k))}`);
    const c = cid && (await this.get(`contact:${cid}`));
    if (!c) throw fail(404, 'הקישור לא תקין. בקשו קישור חדש');
    return safeContact(c);
  }

  async join(body) {
    if (!(await this.settings()).mediaJoinOpen) throw fail(403, 'ההרשמה סגורה כרגע');
    if (body.consent !== true) throw fail(400, 'צריך לאשר שתרצו לקבל שירים במייל');
    const c = cleanContact({ ...body, source: 'signup', sourceUrl: '' });
    if (!c.name) throw fail(400, 'צריך שם');
    if (!c.email) throw fail(400, 'כתובת המייל לא תקינה');
    if (!c.outletId && !c.outletName) throw fail(400, 'באיזו תחנה / ערוץ?');
    if (c.outletId) {
      const o = (await this.outlets()).find((x) => x.id === c.outletId);
      if (!o) throw fail(400, 'התחנה לא נמצאה');
      c.outletName = o.name;
    }
    await this.countToday('joins', LIMITS.joins, 'הגענו למספר ההרשמות להיום. נסו שוב מחר');
    // כבר רשום – לא משנים כלום (הטופס פתוח לכולם: אסור שמישהו אחר ידרוס פרטים או יבטל "להפסיק לקבל").
    // אותה תשובה בכל מקרה, כדי שלא יהיה אפשר לבדוק מי רשום
    if (await this.get(`cemail:${c.email}`)) return { ok: true };
    const id = newId();
    await this.storage.put({
      [`contact:${id}`]: { ...c, id, status: 'pending', createdAt: this.now(), consentAt: this.now() },
      [`cemail:${c.email}`]: id,
    });
    return { ok: true };
  }

  async room({ k }) {
    const c = await this.contactByKey(k);
    const ids = await this.get(`inbox:${c.id}`, []);
    const releases = [];
    for (const id of [...ids].reverse()) {
      const r = await this.get(`release:${id}`);
      if (!r) continue;
      const s = await this.get(`stat:${id}`, emptyStat());
      const x = safeRelease(r);
      releases.push({
        id: x.id, title: x.title, artistName: x.artistName, genre: x.genre, credits: x.credits, lyrics: x.lyrics, press: x.press,
        links: x.links, coverKey: x.coverKey, releaseDate: x.releaseDate, sentAt: x.sentAt, durationSec: x.durationSec,
        mine: s.reactions?.[c.id] || null,
      });
    }
    return { contact: { name: c.name, outletName: c.outletName, status: c.status, genres: c.genres }, releases };
  }

  async touchStat(rid, fn) {
    const s = { ...emptyStat(), ...(await this.get(`stat:${rid}`, {})) };
    fn(s);
    await this.storage.put(`stat:${rid}`, s);
  }

  async ensureInInbox(c, releaseId) {
    const ids = await this.get(`inbox:${c.id}`, []);
    if (!ids.includes(releaseId)) throw fail(404, 'השיר לא נמצא');
  }

  async event({ k, releaseId, type }) {
    const c = await this.contactByKey(k);
    const rid = text(releaseId, 40);
    if (!['visit', 'play', 'download'].includes(type)) throw fail(400, 'בקשה לא תקינה');
    await this.ensureInInbox(c, rid);
    await this.touchStat(rid, (s) => {
      if (type === 'visit') s.visits[c.id] ||= this.now();
      if (type === 'play') s.plays[c.id] = Math.min(999, (s.plays[c.id] || 0) + 1);
      if (type === 'download') s.downloads[c.id] ||= this.now();
    });
    return { ok: true };
  }

  async react({ k, releaseId, ...rest }) {
    const c = await this.contactByKey(k);
    const rid = text(releaseId, 40);
    await this.ensureInInbox(c, rid);
    const x = cleanReaction(rest);
    if (!x.verdict && !x.rating && !x.note) throw fail(400, 'בחרו תגובה');
    await this.touchStat(rid, (s) => {
      s.reactions[c.id] = { ...x, at: this.now() };
    });
    return { ok: true, mine: { ...x, at: this.now() } };
  }

  async unsubscribe({ k }) {
    const c = await this.contactByKey(k);
    // הרשומה המלאה (עם הקישור האישי) – משנים רק את הסטטוס
    const raw = await this.get(`contact:${c.id}`);
    await this.storage.put({ [`contact:${c.id}`]: { ...raw, status: 'paused' }, [`unsub:${c.email}`]: this.now() });
    return { ok: true };
  }

  // מי רשאי לשמוע / להוריד את השיר: איש מדיה שקיבל אותו, האמן שלו, או הבעלים
  async audioAccess({ releaseId, k, token }) {
    const r = safeRelease(await this.get(`release:${text(releaseId, 40)}`));
    if (!r.id || !r.audioKey) throw fail(404, 'לא נמצא');
    const filename = `${r.artistName} - ${r.title}`.replace(/[\\/:*?"<>|]/g, '').slice(0, 100);
    if (k) {
      const c = await this.contactByKey(k);
      await this.ensureInInbox(c, r.id);
      return { key: r.audioKey, filename };
    }
    const me = await this.auth(token);
    if (me.role === 'owner' || (me.role === 'artist' && me.uid === r.artistId)) return { key: r.audioKey, filename };
    throw fail(403, 'אין הרשאה');
  }

  async open({ digestId, cid }) {
    const d = await this.get(`digest:${text(digestId, 40)}`);
    const rec = d?.recipients.find((x) => x.cid === text(cid, 40));
    if (!rec) return { ok: true };
    for (const rid of rec.releaseIds) await this.touchStat(rid, (s) => { s.opens[rec.cid] ||= this.now(); });
    return { ok: true };
  }

  // ---------- ניהול ----------
  async adminState() {
    const releases = (await this.list('release:')).map(safeRelease).sort((a, b) => (b.submittedAt || b.createdAt) - (a.submittedAt || a.createdAt));
    const artists = (await this.list('artist:')).map(({ salt, hash, ...a }) => a);
    const contacts = (await this.list('contact:')).map((c) => ({ ...safeContact(c), link: c.key ? personalLink(this.env.APP_URL || '', c.key) : '' }));
    const unsub = new Set((await this.storage.list({ prefix: 'unsub:' })).keys());
    const digests = (await this.list('digest:')).sort((a, b) => b.createdAt - a.createdAt).slice(0, 20);
    const withStats = [];
    for (const r of releases) withStats.push({ ...r, stats: r.status === 'sent' ? await this.statFor(r) : null });
    return {
      role: 'owner',
      today: israelDate(this.now()),
      mailMode: mailMode(this.env),
      settings: await this.settings(),
      outlets: await this.outlets(),
      artists,
      releases: withStats,
      contacts: contacts.map((c) => ({ ...c, unsubscribed: unsub.has(`unsub:${c.email}`) })),
      digests: digests.map((d) => this.digestView(d, contacts)),
      upcoming: (await this.digestPlan()).releases.map((r) => r.id),
    };
  }

  async review({ id, decision, note }) {
    const r = safeRelease(await this.get(`release:${text(id, 40)}`));
    if (!r.id) throw fail(404, 'השיר לא נמצא');
    if (r.status !== 'pending' && !(decision === 'reject' && r.status === 'approved')) throw fail(409, 'השיר לא מחכה לאישור');
    if (decision === 'approve') r.status = 'approved';
    else if (decision === 'reject') r.status = 'rejected';
    else throw fail(400, 'בקשה לא תקינה');
    r.adminNote = text(note, 600);
    r.updatedAt = this.now();
    await this.storage.put(`release:${r.id}`, r);
    return this.adminState();
  }

  async saveOutlet(body) {
    const o = cleanOutlet(body);
    if (!o.name) throw fail(400, 'צריך שם');
    const id = text(body.id, 40) || newId();
    const prev = (await this.get(`outlet:${id}`)) || {};
    await this.storage.put(`outlet:${id}`, { ...prev, ...o, id, hidden: body.hidden === true });
    return this.adminState();
  }

  async putContact(c) {
    const prevId = await this.get(`cemail:${c.email}`);
    if (prevId && prevId !== c.id) throw fail(409, `כבר יש איש מדיה עם המייל ${c.email}`);
    await this.storage.put({ [`contact:${c.id}`]: c, [`cemail:${c.email}`]: c.id });
  }

  async saveContact(body) {
    const fields = cleanContact(body);
    if (!fields.email) throw fail(400, 'כתובת המייל לא תקינה');
    if (fields.source === 'public' && !fields.sourceUrl) throw fail(400, 'לכתובת ציבורית צריך קישור למקור (הדף שבו התחנה מפרסמת אותה)');
    const id = text(body.id, 40);
    let prev = {};
    if (id) {
      prev = await this.get(`contact:${id}`);
      if (!prev) throw fail(404, 'לא נמצא');
      if (prev.email !== fields.email) await this.storage.delete(`cemail:${prev.email}`);
    } else if ((await this.storage.list({ prefix: 'contact:' })).size >= LIMITS.contacts) throw fail(429, 'יותר מדי אנשי מדיה');
    if (fields.outletId) {
      const o = (await this.outlets()).find((x) => x.id === fields.outletId);
      if (o) fields.outletName = o.name;
    }
    const status = ['pending', 'active', 'paused'].includes(body.status) ? body.status : prev.status || 'active';
    const c = { ...prev, ...fields, id: id || newId(), status, createdAt: prev.createdAt || this.now(), checkedAt: fields.source === 'public' ? this.now() : prev.checkedAt || 0 };
    await this.putContact(c);
    if (c.status === 'active' && !c.key) await this.newContactLink({ id: c.id });
    return this.adminState();
  }

  async deleteContact({ id }) {
    const c = await this.get(`contact:${text(id, 40)}`);
    if (!c) throw fail(404, 'לא נמצא');
    const keys = [`contact:${c.id}`, `cemail:${c.email}`, `inbox:${c.id}`];
    if (c.keyHash) keys.push(`mkey:${c.keyHash}`);
    await this.storage.delete(keys);
    return this.adminState();
  }

  // ייבוא רשימה (מהדבקה של טבלה): רק כתובות ציבוריות עם מקור, או אנשים שאישרו
  async importContacts({ rows }) {
    if (!Array.isArray(rows) || rows.length > 500) throw fail(400, 'עד 500 שורות בכל פעם');
    const outlets = await this.outlets();
    let added = 0;
    const skipped = [];
    for (const row of rows) {
      const f = cleanContact(row);
      if (!f.email) { skipped.push(`${text(row?.email, 60) || '?'}: מייל לא תקין`); continue; }
      if (f.source === 'public' && !f.sourceUrl) { skipped.push(`${f.email}: חסר קישור למקור`); continue; }
      if (await this.get(`cemail:${f.email}`)) { skipped.push(`${f.email}: כבר קיים`); continue; }
      const o = outlets.find((x) => x.id === f.outletId || x.name === f.outletName);
      if (o) Object.assign(f, { outletId: o.id, outletName: o.name, medium: o.medium });
      const c = { ...f, id: newId(), status: 'active', createdAt: this.now(), checkedAt: this.now() };
      await this.putContact(c);
      await this.newContactLink({ id: c.id });
      added += 1;
    }
    return { added, skipped, state: await this.adminState() };
  }

  async newContactLink({ id }) {
    const c = await this.get(`contact:${text(id, 40)}`);
    if (!c) throw fail(404, 'לא נמצא');
    if (c.keyHash) await this.storage.delete(`mkey:${c.keyHash}`);
    const key = newSecret(24);
    const keyHash = await sha256(key);
    await this.storage.put({ [`contact:${c.id}`]: { ...c, key, keyHash }, [`mkey:${keyHash}`]: c.id });
    return { link: personalLink(this.env.APP_URL || '', key) };
  }

  async blockArtist({ id, blocked }) {
    const a = await this.get(`artist:${text(id, 40)}`);
    if (!a) throw fail(404, 'לא נמצא');
    await this.storage.put(`artist:${a.id}`, { ...a, blocked: blocked === true });
    return this.adminState();
  }

  async saveSettings(body) {
    const s = await this.settings();
    await this.storage.put('settings', { signupOpen: body.signupOpen ?? s.signupOpen, mediaJoinOpen: body.mediaJoinOpen ?? s.mediaJoinOpen });
    return this.adminState();
  }

  // ---------- המייל השבועי ----------
  // נכנסים: שירים שאושרו ותאריך ההפצה שלהם עד 7 ימים מהיום (כך התחנות מקבלות אותם לפני / ביום ההפצה)
  async digestPlan() {
    const today = israelDate(this.now());
    const releases = (await this.list('release:')).map(safeRelease)
      .filter((r) => r.status === 'approved' && r.releaseDate <= addDays(today, 7))
      .sort((a, b) => a.releaseDate.localeCompare(b.releaseDate));
    const contacts = (await this.list('contact:')).map((c) => ({ ...safeContact(c), key: c.key }));
    const unsub = new Set([...(await this.storage.list({ prefix: 'unsub:' })).keys()].map((k) => k.slice(6)));
    const recipients = contacts
      .filter((c) => c.status === 'active' && c.key && !unsub.has(c.email))
      .map((c) => ({ c, releases: releases.filter((r) => wants(c, r)) }))
      .filter((x) => x.releases.length);
    return { today, releases, recipients };
  }

  async buildDigest() {
    const { today, releases, recipients } = await this.digestPlan();
    if (!releases.length) throw fail(409, 'אין שירים מאושרים שמחכים למייל');
    if (!recipients.length) throw fail(409, 'אין אנשי מדיה פעילים שמתאימים לשירים');
    const id = newId();
    const mode = mailMode(this.env);
    const digest = {
      id, date: today, createdAt: this.now(), mode,
      releaseIds: releases.map((r) => r.id),
      recipients: recipients.map(({ c, releases: rs }) => ({ cid: c.id, releaseIds: rs.map((r) => r.id), sentAt: 0, error: '' })),
    };
    const puts = { [`digest:${id}`]: digest };
    for (const r of releases) {
      const n = digest.recipients.filter((x) => x.releaseIds.includes(r.id)).length;
      // שיר שאף אחד לא מתאים לו – נשאר מאושר ויחכה לשבוע הבא
      if (!n) continue;
      puts[`release:${r.id}`] = { ...r, status: 'sent', sentAt: this.now(), digestId: id };
      const s = { ...emptyStat(), ...(await this.get(`stat:${r.id}`, {})) };
      puts[`stat:${r.id}`] = { ...s, recipients: s.recipients + n };
    }
    for (const rec of digest.recipients) {
      const inbox = await this.get(`inbox:${rec.cid}`, []);
      puts[`inbox:${rec.cid}`] = [...new Set([...inbox, ...rec.releaseIds])].slice(-LIMITS.inbox);
    }
    await this.storage.put(puts);
    if (mode === 'auto') await this.sendDigest({ id });
    return this.adminState();
  }

  // מה נשלח לכל אחד (נושא + גוף) – גם לשליחה הידנית
  async messageFor(digest, rec) {
    const c = await this.get(`contact:${rec.cid}`);
    if (!c?.key) return null;
    const app = this.env.APP_URL || '';
    const api = this.env.API_URL || '';
    const releases = [];
    for (const id of rec.releaseIds) {
      const r = await this.get(`release:${id}`);
      if (r) releases.push(r);
    }
    const d = { releases };
    const link = personalLink(app, c.key);
    const unsubscribe = `${app.replace(/\/$/, '')}/#/m/${c.key}/stop`;
    const args = { name: c.source === 'signup' ? c.name : '', releases, link, unsubscribe };
    return {
      to: c.email,
      subject: subjectOf(d),
      text: textBody(args),
      html: htmlBody({ ...args, coverUrl: (k) => `${api}/cover/${k}`, pixel: api ? `${api}/o/${digest.id}/${c.id}.gif` : '' }),
      unsubscribe,
    };
  }

  digestView(d, contacts) {
    const byId = new Map(contacts.map((c) => [c.id, c]));
    return {
      ...d,
      recipients: d.recipients.map((x) => {
        const c = byId.get(x.cid);
        return { ...x, name: c?.name || '', outletName: c?.outletName || '', email: c?.email || '' };
      }),
    };
  }

  // שליחה אוטומטית (כשיש דומיין). מי שנכשל – אפשר לנסות שוב
  async sendDigest({ id }) {
    const d = await this.get(`digest:${text(id, 40)}`);
    if (!d) throw fail(404, 'לא נמצא');
    if (mailMode(this.env) !== 'auto') throw fail(409, 'שליחה אוטומטית עוד לא מוגדרת – שולחים ידנית');
    for (const rec of d.recipients) {
      if (rec.sentAt) continue;
      const msg = await this.messageFor(d, rec);
      if (!msg) { rec.error = 'אין קישור'; continue; }
      rec.error = await sendOne(this.env, msg);
      if (!rec.error) rec.sentAt = this.now();
    }
    await this.storage.put(`digest:${d.id}`, d);
    return { ok: true };
  }

  // שליחה ידנית: המסך מבקש את ה-mailto המוכן, ואחרי השליחה מסמן "נשלח"
  async markSent({ id, cid, sent, compose }) {
    const d = await this.get(`digest:${text(id, 40)}`);
    const rec = d?.recipients.find((x) => x.cid === text(cid, 40));
    if (!rec) throw fail(404, 'לא נמצא');
    if (compose) {
      const msg = await this.messageFor(d, rec);
      if (!msg) throw fail(409, 'לאיש המדיה אין קישור אישי');
      return { mailto: mailto(msg.to, msg.subject, msg.text), subject: msg.subject, text: msg.text, to: msg.to };
    }
    rec.sentAt = sent === false ? 0 : this.now();
    await this.storage.put(`digest:${d.id}`, d);
    return this.adminState();
  }

  // ה-cron: ביום ראשון ב-09:00 (שעון ישראל) – פעם אחת
  async weekly() {
    const now = this.now();
    const today = israelDate(now);
    if (new Date(`${today}T12:00:00Z`).getUTCDay() !== 0 || israelHour(now) !== 9) return { skipped: 'not-now' };
    if ((await this.get('lastWeekly')) === today) return { skipped: 'done' };
    await this.storage.put('lastWeekly', today);
    try {
      await this.buildDigest();
      return { built: true };
    } catch (e) {
      return { skipped: e.message };
    }
  }
}
