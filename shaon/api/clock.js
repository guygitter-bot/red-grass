// Durable Object אחד לכל האפליקציה: העובדים, ימי העבודה לפי חודש, וסיסמת הבעלים.
// הכול מאחורי סיסמה: בלי כניסה אין קריאה (get מחזיר רק האם נקבעה סיסמה).
// עובד: { id, name, phone, email, rate (מספר או null), order, active }
// יום: מפתח `${עובד}|${YYYY-MM-DD}` -> { t: ''|'work'|'vac'|'sick', s: 'HH:MM', e: 'HH:MM', n: הערה } – נשמר לפי חודש (`m:YYYY-MM`)

export const MAX_EMPLOYEES = 60;
export const TYPES = ['work', 'vac', 'sick'];
const MAX_NAME = 60;
const MAX_TEXT = 80;
const MAX_NOTE = 200;
const MAX_RATE = 100000;
const MAX_SESSIONS = 10;
const MAX_FAILS = 10;
const LOCK_MS = 15 * 60 * 1000;
// PBKDF2 ב-Cloudflare Workers מוגבל ל-100,000 סבבים
const ITERATIONS = 100000;

const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function sha256(s) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
}

export async function hashPassword(password, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: ITERATIONS }, key, 256));
}

function newSecret() {
  return hex(crypto.getRandomValues(new Uint8Array(24)));
}

function safeEqual(a, b) {
  a = String(a);
  b = String(b);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

const clean = (v, max) => String(v ?? '').replace(/[\u0000-\u001f]/g, '').trim().slice(0, max);

// חודש תקין: YYYY-MM
export const validMonth = (m) => typeof m === 'string' && /^\d{4}-(0[1-9]|1[0-2])$/.test(m);

// תאריך תקין: YYYY-MM-DD (כולל בדיקה שהיום קיים בחודש)
export function validDate(d) {
  if (typeof d !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(d)) return false;
  const [y, m, day] = d.split('-').map(Number);
  const dt = new Date(Date.UTC(y, m - 1, day));
  return dt.getUTCFullYear() === y && dt.getUTCMonth() === m - 1 && dt.getUTCDate() === day;
}

// שעה תקינה HH:MM (או ריק – יום שעוד לא מולא)
export const validTime = (t) => t === '' || (typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t));

const validId = (id) => typeof id === 'string' && /^[a-z0-9]{1,24}$/.test(id);

// שכר לשעה לא חובה: מספר 0-100000 או null
export function cleanRate(v) {
  if (v === null || v === undefined || v === '') return null;
  const n = Number(v);
  return Number.isFinite(n) && n >= 0 && n <= MAX_RATE ? Math.round(n * 100) / 100 : null;
}

// עובד תקין (או null אם אין שם). order ו-active נקבעים לפי הקיים
export function cleanEmployee(e, prev = null) {
  const name = clean(e?.name, MAX_NAME);
  if (!name) return null;
  return {
    id: prev?.id || e.id,
    name,
    phone: clean(e.phone, MAX_TEXT),
    email: clean(e.email, MAX_TEXT),
    rate: cleanRate(e.rate),
    order: prev ? prev.order : 0,
    active: e.active === false ? false : true,
  };
}

export class Clock {
  constructor(state, env = {}) {
    this.storage = state.storage;
    this.now = env.NOW || (() => Date.now());
    this.employees = null;
    this.auth = null;
  }

  async load() {
    if (!this.employees) this.employees = (await this.storage.get('employees')) || [];
    // auth = { salt, hash, fails, lockUntil, sessions: [sha256(סוד)] } – רק בשרת, לא נשלח לאפליקציה
    if (!this.auth) this.auth = (await this.storage.get('auth')) || null;
  }

  // מה שהאפליקציה רואה: רק למחובר – העובדים והימים של החודש
  async view(token, month) {
    const locked = !!this.auth;
    if (!(await this.isAuthed(token))) return { locked, auth: false };
    const m = validMonth(month) ? month : null;
    const days = m ? (await this.storage.get(`m:${m}`)) || {} : {};
    return { locked, auth: true, month: m, employees: this.employees, days };
  }

  async isAuthed(token) {
    if (!this.auth || !token) return false;
    const h = await sha256(token);
    return this.auth.sessions.some((s) => safeEqual(s, h));
  }

  async newSession() {
    const token = newSecret();
    this.auth.sessions = [...this.auth.sessions, await sha256(token)].slice(-MAX_SESSIONS);
    await this.storage.put('auth', this.auth);
    return token;
  }

  async fetch(request) {
    const path = new URL(request.url).pathname.slice(1);
    const token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    await this.load();

    if (path === 'get') return json(200, await this.view(token, body.month));

    // פעם ראשונה: קובעים סיסמה
    if (path === 'setup') {
      if (this.auth) return json(409, { error: 'כבר נקבעה סיסמה – צריך להיכנס איתה' });
      const password = String(body.password || '');
      if (password.length < 4) return json(400, { error: 'הסיסמה צריכה להיות לפחות 4 תווים' });
      const salt = newSecret();
      this.auth = { salt, hash: await hashPassword(password, salt), fails: 0, lockUntil: 0, sessions: [] };
      const t = await this.newSession();
      return json(200, { token: t, ...(await this.view(t, body.month)) });
    }

    if (path === 'login') {
      if (!this.auth) return json(409, { error: 'עדיין לא נקבעה סיסמה' });
      if (this.auth.lockUntil > this.now()) return json(429, { error: 'יותר מדי ניסיונות. אפשר לנסות שוב בעוד רבע שעה' });
      const ok = safeEqual(await hashPassword(String(body.password || ''), this.auth.salt), this.auth.hash);
      if (!ok) {
        this.auth.fails = (this.auth.fails || 0) + 1;
        if (this.auth.fails >= MAX_FAILS) {
          this.auth.fails = 0;
          this.auth.lockUntil = this.now() + LOCK_MS;
        }
        await this.storage.put('auth', this.auth);
        return json(401, { error: 'הסיסמה לא נכונה' });
      }
      this.auth.fails = 0;
      const t = await this.newSession();
      return json(200, { token: t, ...(await this.view(t, body.month)) });
    }

    // מכאן – רק מחובר
    if (!(await this.isAuthed(token))) return json(403, { error: 'צריך להיכנס עם הסיסמה' });

    if (path === 'logout') {
      const h = await sha256(token);
      this.auth.sessions = this.auth.sessions.filter((s) => !safeEqual(s, h));
      await this.storage.put('auth', this.auth);
      return json(200, await this.view('', null));
    }

    // הוספה / עדכון עובד. בלי מזהה (או מזהה חדש) – נוצר עובד חדש
    if (path === 'employee') {
      const src = body.employee || {};
      const prev = validId(src.id) ? this.employees.find((x) => x.id === src.id) : null;
      if (!prev && this.employees.length >= MAX_EMPLOYEES) return json(400, { error: 'יש כבר יותר מדי עובדים' });
      const draft = { ...src, id: prev ? prev.id : validId(src.id) ? src.id : newSecret().slice(0, 12) };
      const emp = cleanEmployee(draft, prev);
      if (!emp) return json(400, { error: 'צריך שם לעובד' });
      if (prev) this.employees = this.employees.map((x) => (x.id === prev.id ? emp : x));
      else {
        emp.order = this.employees.reduce((m, x) => Math.max(m, x.order), 0) + 1;
        this.employees = [...this.employees, emp];
      }
      await this.storage.put('employees', this.employees);
      return json(200, { employee: emp, employees: this.employees });
    }

    // הסרת עובד מהרשימה (הימים שלו נשארים בשרת ולא מפריעים)
    if (path === 'employee/delete') {
      if (!this.employees.some((x) => x.id === body.id)) return json(404, { error: 'העובד לא נמצא' });
      this.employees = this.employees.filter((x) => x.id !== body.id);
      await this.storage.put('employees', this.employees);
      return json(200, { employees: this.employees });
    }

    // יום של עובד: מוחקים רק כשגם הסוג וגם ההערה ריקים (יום עם הערה בלבד נשמר)
    if (path === 'day') {
      if (!this.employees.some((x) => x.id === body.emp)) return json(404, { error: 'העובד לא נמצא' });
      if (!validDate(body.date)) return json(400, { error: 'תאריך לא תקין' });
      const key = `m:${body.date.slice(0, 7)}`;
      const month = (await this.storage.get(key)) || {};
      const k = `${body.emp}|${body.date}`;
      const t = body.t || '';
      if (t && !TYPES.includes(t)) return json(400, { error: 'סוג יום לא תקין' });
      if (body.n !== undefined && body.n !== null && typeof body.n !== 'string') return json(400, { error: 'הערה לא תקינה' });
      if (typeof body.n === 'string' && body.n.length > MAX_NOTE) return json(400, { error: 'ההערה ארוכה מדי' });
      const n = clean(body.n, MAX_NOTE);
      const s = t === 'work' ? body.s ?? '' : '';
      const e = t === 'work' ? body.e ?? '' : '';
      if (!validTime(s) || !validTime(e)) return json(400, { error: 'שעה לא תקינה' });
      if (!t && !n) delete month[k];
      else month[k] = { t, s, e, n };
      await this.storage.put(key, month);
      return json(200, { ok: true, key: k, day: month[k] || null });
    }

    return json(404, { error: 'לא נמצא' });
  }
}
