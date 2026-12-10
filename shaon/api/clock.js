// Durable Object אחד לכל האפליקציה: העובדים וימי העבודה לפי חודש. בלי סיסמה (המשתמש ביקש, רק הוא משתמש).
// נתוני סיסמה ישנים (`auth`) שעוד שמורים כאן – מתעלמים מהם.
// עובד: { id, name, phone, email, rate (מספר או null), order, active }
// יום: מפתח `${עובד}|${YYYY-MM-DD}` -> { t: ''|'work'|'vac'|'sick', s: 'HH:MM', e: 'HH:MM', n: הערה } – נשמר לפי חודש (`m:YYYY-MM`)

export const MAX_EMPLOYEES = 60;
export const TYPES = ['work', 'vac', 'sick'];
const MAX_NAME = 60;
const MAX_TEXT = 80;
const MAX_NOTE = 200;
const MAX_RATE = 100000;

const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });

// מזהה אקראי לעובד חדש
function newSecret() {
  return [...crypto.getRandomValues(new Uint8Array(24))].map((b) => b.toString(16).padStart(2, '0')).join('');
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
  }

  async load() {
    if (!this.employees) this.employees = (await this.storage.get('employees')) || [];
  }

  // מה שהאפליקציה רואה: העובדים והימים של החודש
  async view(month) {
    const m = validMonth(month) ? month : null;
    const days = m ? (await this.storage.get(`m:${m}`)) || {} : {};
    return { month: m, employees: this.employees, days };
  }

  async fetch(request) {
    const path = new URL(request.url).pathname.slice(1);
    let body = {};
    try {
      body = await request.json();
    } catch {
      body = {};
    }
    await this.load();

    if (path === 'get') return json(200, await this.view(body.month));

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
