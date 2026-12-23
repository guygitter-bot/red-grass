// כל הנתונים וההרשאות של מערכת הטפסים והלידים – Durable Object אחד ("main").
// ב-console נרשמות רק שגיאות בלי תוכן: אין שמות, טלפונים או תשובות בלוגים.
//
// אחסון:
//   user:<id>             -> { id, name, email, role: owner|manager|agent, salt, hash, gen, active, createdAt }   gen עולה = כל הכניסות מתנתקות
//   uemail:<email>        -> id        recovery -> { salt, hash } קוד השחזור של הבעלים
//   invite:<sha>          -> { uid, exp }   קישור הזמנה חד־פעמי לאיש צוות (קובע לעצמו סיסמה)
//   sess:<sha>            -> { uid, gen, exp }
//   fails                 -> { <כתובת>: { count, until } }   נעילה אחרי ניסיונות כניסה שגויים
//   settings, rev         -> הגדרות, ומספר גרסה שעולה בכל שינוי (האפליקציה יודעת מתי לרענן)
//   form:<id>             -> טופס (model.js – safeForm)      fstat:<id> -> { views, submits, src: { <מקור>: { views, submits } } }
//   lead:<id>             -> ליד (model.js – safeLead). המזהה מתחיל בזמן, אז הרשימה מסודרת לפי תאריך
//   no                    -> המספר האחרון שחולק (מתחיל מ-101)
//   phone:<טלפון>         -> [id]      לזיהוי מי שכבר פנה
//   due:<זמן>:<ליד>       -> { leadId }   תזכורות חזרה (alarm)
//   sent:<תאריך>:<מזהה>   -> { leadId }   שליחה שכבר נקלטה (לחיצה כפולה / רשת חלשה לא יוצרת ליד כפול)
//   day                   -> { date, salt, total, ips, forms }   תקרות יומיות (כתובות נשמרות כטביעת אצבע ליום אחד)
//   vapid, sub:<uid>      -> התראות לטלפון
import {
  LOG_KINDS, ROLES, checkAnswers, cleanEmail, cleanPhone, cleanSource, cleanTags, formProblem, leadRow, safeForm, safeLead, safeSettings, text,
} from './model.js';
import { HttpError, fail, hashPassword, newSecret, plainCode, recoveryCode, sha256, verifyPassword } from './auth.js';
import { createVapidKeys, sendPush, validSubscription } from './push.js';

const DAY = 24 * 3600 * 1000;
const SESSION_MS = 30 * DAY;
const INVITE_MS = 7 * DAY;
const LOCK_MS = 30 * 60 * 1000;
export const CAPS = { fails: 6, perIp: 30, perForm: 1000, perDay: 3000, page: 500, log: 400, members: 50, forms: 200, sources: 60, subs: 8 };

const OPEN = {
  '/public': 'publicState', '/setup': 'setup', '/login': 'login', '/recover': 'recover',
  '/invite': 'inviteInfo', '/invite/accept': 'acceptInvite', '/form': 'publicForm', '/submit': 'submit',
};
const TEAM = {
  '/state': 'state', '/rev': 'revOnly', '/leads': 'leads', '/lead': 'lead', '/lead/save': 'saveLead', '/lead/update': 'updateLead',
  '/password': 'changePassword', '/logout': 'logout',
  '/push/key': 'pushKey', '/push/subscribe': 'subscribe', '/push/unsubscribe': 'unsubscribe', '/push/test': 'pushTest',
};
const MANAGER = { '/form/save': 'saveForm', '/form/delete': 'deleteForm', '/lead/delete': 'deleteLead', '/settings': 'saveSettings' };
const OWNER = { '/member/save': 'saveMember', '/member/remove': 'removeMember', '/member/invite': 'newInvite' };
export const ROUTES = new Set([OPEN, TEAM, MANAGER, OWNER].flatMap((r) => Object.keys(r)));

const json = (status, data) => new Response(JSON.stringify(data), { status, headers: { 'content-type': 'application/json' } });
const pad = (n) => String(n).padStart(15, '0');
const israelDate = (t) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date(t));
const isManager = (me) => me.role === 'owner' || me.role === 'manager';
const publicUser = (u) => ({ id: u.id, name: u.name, email: u.email, role: u.role, active: u.active, pending: !u.hash });

export class Desk {
  constructor(state, env = {}) {
    this.runtime = state;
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
    try {
      const body = await request.json().catch(() => null);
      if (!body || typeof body !== 'object' || Array.isArray(body)) throw fail(400, 'בקשה לא תקינה');
      const ctx = { ip: request.headers.get('x-client-ip') || 'unknown' };
      if (Object.hasOwn(OPEN, path)) return json(200, await this[OPEN[path]](body, ctx));

      ctx.token = (request.headers.get('authorization') || '').replace(/^Bearer\s+/i, '');
      const me = await this.auth(ctx.token);
      if (!me) throw fail(401, 'צריך להתחבר מחדש');
      const name = (Object.hasOwn(TEAM, path) && TEAM[path])
        || (isManager(me) && Object.hasOwn(MANAGER, path) && MANAGER[path])
        || (me.role === 'owner' && Object.hasOwn(OWNER, path) && OWNER[path]);
      if (!name) throw fail(403, 'אין לך הרשאה לפעולה הזאת');
      return json(200, await this[name](body, me, ctx));
    } catch (e) {
      if (e instanceof HttpError) return json(e.status, { error: e.message, ...e.extra });
      console.error('desk', path, e?.name || 'error');
      return json(500, { error: 'שגיאה בשרת. נסו שוב' });
    }
  }

  async bump() {
    await this.storage.put('rev', (await this.get('rev', 0)) + 1);
  }

  settings() {
    return this.get('settings', {}).then(safeSettings);
  }

  users() {
    return this.list('user:');
  }

  // ---------- כניסות ----------
  async auth(token) {
    if (!token || token.length < 20) return null;
    const s = await this.get(`sess:${await sha256(token)}`);
    if (!s || s.exp < this.now()) return null;
    const u = await this.get(`user:${s.uid}`);
    return u?.active && u.gen === s.gen ? u : null;
  }

  async session(u) {
    const token = newSecret(32);
    await this.storage.put(`sess:${await sha256(token)}`, { uid: u.id, gen: u.gen, exp: this.now() + SESSION_MS });
    return { token };
  }

  async publicState() {
    const s = await this.settings();
    return { ready: !!(await this.get('recovery')), appName: s.appName, business: s.business };
  }

  // הכניסה הראשונה: מי שמקים את המערכת הוא הבעלים
  async setup(b) {
    if (await this.get('recovery')) throw fail(409, 'המערכת כבר מוגדרת. אפשר להתחבר');
    const name = text(b.name, 60);
    const email = cleanEmail(b.email);
    if (!name) throw fail(400, 'חסר שם');
    if (!email) throw fail(400, 'כתובת המייל לא תקינה');
    const pass = await hashPassword(b.password);
    const code = recoveryCode();
    const recovery = await hashPassword(plainCode(code));
    if (await this.get('recovery')) throw fail(409, 'המערכת כבר מוגדרת. אפשר להתחבר');
    const u = { id: newSecret(9), name, email, role: 'owner', ...pass, gen: 1, active: true, createdAt: this.now() };
    await this.storage.put({ recovery, [`user:${u.id}`]: u, [`uemail:${email}`]: u.id, settings: { business: text(b.business, 80) } });
    return { ...(await this.session(u)), recovery: code };
  }

  async guard(ip) {
    const fails = await this.get('fails', {});
    if (fails[ip]?.count >= CAPS.fails && fails[ip].until > this.now()) throw fail(429, 'יותר מדי ניסיונות. נסו שוב בעוד חצי שעה');
  }

  async failed(ip, message) {
    const now = this.now();
    const fails = Object.fromEntries(Object.entries(await this.get('fails', {})).filter(([, f]) => f.until > now));
    fails[ip] = { count: (fails[ip]?.count || 0) + 1, until: now + LOCK_MS };
    await this.storage.put('fails', fails);
    throw fail(401, message);
  }

  async login(b, { ip }) {
    await this.guard(ip);
    const uid = await this.get(`uemail:${cleanEmail(b.email)}`);
    const u = uid && (await this.get(`user:${uid}`));
    if (!(await verifyPassword(u, b.password)) || !u.active) await this.failed(ip, 'המייל או הסיסמה לא נכונים');
    return this.session(u);
  }

  // הבעלים שכח סיסמה: נכנס עם קוד השחזור (ומקבל קוד חדש)
  async recover(b, { ip }) {
    await this.guard(ip);
    if (!(await verifyPassword(await this.get('recovery'), plainCode(b.code)))) await this.failed(ip, 'קוד השחזור לא נכון');
    const owner = (await this.users()).find((u) => u.role === 'owner');
    const u = { ...owner, ...(await hashPassword(b.password)), gen: owner.gen + 1 };
    const code = recoveryCode();
    await this.storage.put({ [`user:${u.id}`]: u, recovery: await hashPassword(plainCode(code)) });
    return { ...(await this.session(u)), recovery: code, email: u.email };
  }

  async changePassword(b, me, { ip }) {
    await this.guard(ip);
    if (!(await verifyPassword(me, b.current))) {
      await this.failed(ip, 'הסיסמה הנוכחית לא נכונה').catch((e) => { throw fail(400, e.message); });
    }
    const u = { ...me, ...(await hashPassword(b.password)), gen: me.gen + 1 };
    await this.storage.put(`user:${u.id}`, u);
    return this.session(u);
  }

  async logout(b, me, { token }) {
    await this.storage.delete(`sess:${await sha256(token)}`);
    if (b.endpoint) await this.unsubscribe(b, me);
    return { ok: true };
  }

  // ---------- צוות ----------
  async invite(uid) {
    const code = newSecret(24);
    await this.storage.put(`invite:${await sha256(code)}`, { uid, exp: this.now() + INVITE_MS });
    return code;
  }

  async readInvite(code) {
    const key = `invite:${await sha256(String(code || ''))}`;
    const inv = await this.get(key);
    const u = inv && inv.exp > this.now() && (await this.get(`user:${inv.uid}`));
    if (!u?.active) throw fail(404, 'ההזמנה כבר לא בתוקף. אפשר לבקש קישור חדש');
    return { key, u };
  }

  async inviteInfo(b) {
    const { u } = await this.readInvite(b.code);
    return { name: u.name, email: u.email };
  }

  async acceptInvite(b) {
    const pass = await hashPassword(b.password);
    const { key, u } = await this.readInvite(b.code);
    const next = { ...u, ...pass, gen: u.gen + 1 };
    await this.storage.delete(key);
    await this.storage.put(`user:${u.id}`, next);
    await this.bump();
    return this.session(next);
  }

  async saveMember(b) {
    const old = b.id ? await this.get(`user:${b.id}`) : null;
    if (b.id && (!old || old.role === 'owner')) throw fail(404, 'איש הצוות לא נמצא');
    const name = text(b.name, 60);
    const email = cleanEmail(b.email);
    if (!name) throw fail(400, 'חסר שם');
    if (!email) throw fail(400, 'כתובת המייל לא תקינה');
    if (!ROLES.some((r) => r.id === b.role)) throw fail(400, 'חסר תפקיד');
    const taken = await this.get(`uemail:${email}`);
    if (taken && taken !== old?.id) throw fail(409, 'המייל הזה כבר רשום');
    if (!old && (await this.users()).length >= CAPS.members) throw fail(400, 'הגעתם למספר המרבי של אנשי צוות');
    const u = { ...(old || { id: newSecret(9), gen: 1, active: true, createdAt: this.now() }), name, email, role: b.role };
    if (old && old.email !== email) await this.storage.delete(`uemail:${old.email}`);
    await this.storage.put({ [`user:${u.id}`]: u, [`uemail:${email}`]: u.id });
    await this.bump();
    return { id: u.id, ...(old ? {} : { code: await this.invite(u.id) }) };
  }

  async newInvite(b) {
    const u = await this.get(`user:${b.id}`);
    if (!u || u.role === 'owner') throw fail(404, 'איש הצוות לא נמצא');
    return { code: await this.invite(u.id) };
  }

  // איש צוות שעזב: הכניסה נחסמת מיד, והלידים שלו חוזרים ל"בלי שיוך"
  async removeMember(b) {
    const u = await this.get(`user:${b.id}`);
    if (!u || u.role === 'owner') throw fail(404, 'איש הצוות לא נמצא');
    await this.storage.delete([`user:${u.id}`, `uemail:${u.email}`, `sub:${u.id}`]);
    for (const f of await this.list('form:')) if (f.assign === u.id) await this.storage.put(`form:${f.id}`, { ...f, assign: '' });
    let freed = 0;
    for await (const l of this.eachLead()) {
      if (l.assignee !== u.id) continue;
      await this.storage.put(`lead:${l.id}`, { ...l, assignee: '', updatedAt: this.now() });
      freed++;
    }
    await this.bump();
    return { freed };
  }

  // ---------- מצב כללי ----------
  async revOnly() {
    return { rev: await this.get('rev', 0) };
  }

  async state(b, me) {
    const manager = isManager(me);
    const users = await this.users();
    const forms = await this.list('form:');
    const stats = await this.storage.list({ prefix: 'fstat:' });
    return {
      rev: await this.get('rev', 0),
      me: { id: me.id, name: me.name, email: me.email, role: me.role },
      settings: await this.settings(),
      members: manager ? users.sort((a, c) => a.createdAt - c.createdAt).map(publicUser) : [{ id: me.id, name: me.name, role: me.role, active: true }],
      forms: forms.map(safeForm).sort((a, c) => c.createdAt - a.createdAt)
        .map((f) => (manager ? { ...f, stats: stats.get(`fstat:${f.id}`) || { views: 0, submits: 0, src: {} } } : { id: f.id, title: f.title, archived: f.archived })),
    };
  }

  async saveSettings(b) {
    const old = await this.settings();
    const next = safeSettings({ ...old, ...b });
    if (Array.isArray(b.stages)) {
      if (next.stages.length !== b.stages.length || !b.stages.some((s) => s.id === 'new')) throw fail(400, 'לכל שלב צריך שם, והשלב הראשון נשאר');
      const gone = old.stages.filter((s) => !next.stages.some((n) => n.id === s.id)).map((s) => s.id);
      if (gone.length) for await (const l of this.eachLead()) if (gone.includes(l.status)) throw fail(409, `יש לידים בשלב "${old.stages.find((s) => s.id === l.status).name}". צריך להעביר אותם לפני שמוחקים אותו`);
    }
    await this.storage.put('settings', next);
    await this.bump();
    return next;
  }

  // ---------- טפסים ----------
  async saveForm(b) {
    const old = b.id ? await this.get(`form:${b.id}`) : null;
    if (b.id && !old) throw fail(404, 'הטופס לא נמצא');
    const form = safeForm({ ...b, id: old?.id || newSecret(9), createdAt: old?.createdAt || this.now(), updatedAt: this.now() });
    const problem = formProblem(form);
    if (problem) throw fail(400, problem);
    if (form.assign && form.assign !== 'round' && !(await this.get(`user:${form.assign}`))) form.assign = '';
    if (!old && (await this.list('form:')).length >= CAPS.forms) throw fail(400, 'הגעתם למספר המרבי של טפסים');
    await this.storage.put(`form:${form.id}`, form);
    await this.bump();
    return { id: form.id };
  }

  // מוחק רק את הטופס. הלידים שנאספו נשארים
  async deleteForm(b) {
    if (!(await this.get(`form:${b.id}`))) throw fail(404, 'הטופס לא נמצא');
    await this.storage.delete([`form:${b.id}`, `fstat:${b.id}`, `turn:${b.id}`]);
    await this.bump();
    return { ok: true };
  }

  async count(formId, field, source) {
    const key = `fstat:${formId}`;
    const s = await this.get(key, { views: 0, submits: 0, src: {} });
    s[field]++;
    const known = Object.hasOwn(s.src, source);
    const src = source && (known || Object.keys(s.src).length < CAPS.sources) ? source : source && 'אחר';
    if (src) {
      s.src = { ...s.src, [src]: { views: 0, submits: 0, ...(Object.hasOwn(s.src, src) ? s.src[src] : {}) } };
      s.src[src][field]++;
    }
    await this.storage.put(key, s);
  }

  async publicForm(b) {
    const f = await this.get(`form:${text(b.id, 40)}`);
    if (!f) throw fail(404, 'הטופס לא נמצא');
    const s = await this.settings();
    const form = safeForm(f);
    if (!form.active || form.archived) return { closed: true, title: form.title, business: s.business };
    if (b.view === true) await this.count(form.id, 'views', cleanSource(b.src));
    const { id, title, intro, button, color, fields } = form;
    return { business: s.business, form: { id, title, intro, button, color, fields } };
  }

  // תקרות יומיות נגד הצפה. נבדק רק אחרי שהתשובות תקינות
  async checkCaps(formId, ip) {
    const date = israelDate(this.now());
    let day = await this.get('day');
    if (day?.date !== date) {
      day = { date, salt: newSecret(12), total: 0, ips: {}, forms: {} };
      const yesterday = israelDate(this.now() - DAY);
      const old = [...(await this.storage.list({ prefix: 'sent:' })).keys()].filter((k) => k.slice(5, 15) < yesterday);
      for (let i = 0; i < old.length; i += 100) await this.storage.delete(old.slice(i, i + 100));
      await this.storage.put('day', day);
    }
    const who = (await sha256(day.salt + ip)).slice(0, 16);
    // אחרי החישוב קוראים שוב – ייתכן שנקלטה בינתיים עוד פנייה
    day = await this.get('day');
    if ((day.ips[who] || 0) >= CAPS.perIp || (day.forms[formId] || 0) >= CAPS.perForm || day.total >= CAPS.perDay) throw fail(429, 'נשלחו היום יותר מדי פניות. נסו שוב מחר');
    day.total++;
    day.ips[who] = (day.ips[who] || 0) + 1;
    day.forms[formId] = (day.forms[formId] || 0) + 1;
    await this.storage.put('day', day);
  }

  async pickAssignee(form) {
    if (form.assign !== 'round') return form.assign && (await this.get(`user:${form.assign}`))?.active ? form.assign : '';
    const agents = (await this.users()).filter((u) => u.role === 'agent' && u.active && u.hash).sort((a, b) => a.createdAt - b.createdAt);
    if (!agents.length) return '';
    const turn = await this.get(`turn:${form.id}`, 0);
    await this.storage.put(`turn:${form.id}`, turn + 1);
    return agents[turn % agents.length].id;
  }

  async submit(b, { ip }) {
    const saved = await this.get(`form:${text(b.id, 40)}`);
    if (!saved) throw fail(404, 'הטופס לא נמצא');
    const form = safeForm(saved);
    if (!form.active || form.archived) throw fail(410, 'הטופס כבר לא פעיל');
    const done = async (leadId) => ({ ok: true, thanks: form.thanks, no: leadId ? (await this.get(`lead:${leadId}`))?.no || 0 : 0 });
    // שדה נסתר שרק רובוטים ממלאים
    if (b.website) return done();
    const sid = /^[A-Za-z0-9_-]{8,60}$/.test(b.sid || '') ? b.sid : '';
    if (!sid) throw fail(400, 'בקשה לא תקינה');
    const { errors, answers } = checkAnswers(form, b.answers && typeof b.answers === 'object' ? b.answers : {});
    if (Object.keys(errors).length) throw fail(400, 'יש שדות שצריך להשלים', { errors });

    const already = async () => (await this.get(`sent:${israelDate(this.now())}:${sid}`)) || this.get(`sent:${israelDate(this.now() - DAY)}:${sid}`);
    let before = await already();
    if (before) return done(before.leadId);
    await this.checkCaps(form.id, ip);
    before = await already();
    if (before) return done(before.leadId);

    const first = (type) => answers.find((a) => a.type === type)?.value || '';
    const source = cleanSource(b.src);
    const lead = await this.createLead({
      formId: form.id, formTitle: form.title, name: first('name'), phone: first('phone'), email: first('email'), source, answers, assignee: await this.pickAssignee(form),
    }, 'הגיע מהטופס');
    await this.storage.put(`sent:${israelDate(this.now())}:${sid}`, { leadId: lead.id });
    await this.count(form.id, 'submits', source);
    this.later(this.notifyNew(lead));
    return done(lead.id);
  }

  // ---------- לידים ----------
  async createLead(data, why, by = '') {
    const now = this.now();
    const phoneKey = data.phone && `phone:${data.phone}`;
    const same = phoneKey ? await this.get(phoneKey, []) : [];
    const no = (await this.get('no', 100)) + 1;
    const lead = safeLead({
      ...data, no, id: `${now.toString(36).padStart(9, '0')}${newSecret(6)}`, status: 'new', earlier: same.length, createdAt: now, updatedAt: now, log: [{ at: now, by, kind: 'created', text: why }],
    });
    await this.storage.put({ no, [`lead:${lead.id}`]: lead, ...(phoneKey ? { [phoneKey]: [...same, lead.id].slice(-50) } : {}) });
    await this.bump();
    return lead;
  }

  async *eachLead() {
    let startAfter;
    for (;;) {
      const page = await this.storage.list({ prefix: 'lead:', limit: CAPS.page, ...(startAfter ? { startAfter } : {}) });
      yield* page.values();
      if (page.size < CAPS.page) return;
      startAfter = [...page.keys()].pop();
    }
  }

  // עמוד לידים מהחדש לישן. full = עם כל התשובות (ייצוא ל-Excel, רק מנהלים)
  async leads(b, me) {
    const manager = isManager(me);
    if (b.full && !manager) throw fail(403, 'אין לך הרשאה לפעולה הזאת');
    const end = /^[A-Za-z0-9_-]{8,40}$/.test(b.before || '') ? { end: `lead:${b.before}` } : {};
    const page = [...(await this.storage.list({ prefix: 'lead:', reverse: true, limit: CAPS.page, ...end })).values()];
    const mine = manager ? page : page.filter((l) => l.assignee === me.id);
    return { leads: mine.map(b.full ? safeLead : leadRow), next: page.length === CAPS.page ? page.at(-1).id : '' };
  }

  async readLead(id, me) {
    const l = await this.get(`lead:${text(id, 40)}`);
    // סוכן לא יודע אפילו אם ליד של מישהו אחר קיים
    if (!l || (!isManager(me) && l.assignee !== me.id)) throw fail(404, 'הליד לא נמצא');
    return safeLead(l);
  }

  async lead(b, me) {
    const l = await this.readLead(b.id, me);
    const others = l.phone ? (await this.get(`phone:${l.phone}`, [])).filter((x) => x !== l.id) : [];
    const related = [];
    for (const id of others.slice(-10)) {
      const o = await this.get(`lead:${id}`);
      if (o && (isManager(me) || o.assignee === me.id)) related.push(leadRow(o));
    }
    return { lead: l, related };
  }

  contact(b) {
    const phone = b.phone ? cleanPhone(b.phone) : '';
    const email = b.email ? cleanEmail(b.email) : '';
    if (b.phone && !phone) throw fail(400, 'מספר הטלפון לא תקין');
    if (b.email && !email) throw fail(400, 'כתובת המייל לא תקינה');
    const name = text(b.name, 120);
    if (!name && !phone && !email) throw fail(400, 'צריך לפחות שם או טלפון');
    return { name, phone, email, value: b.value, tags: cleanTags(b.tags), source: cleanSource(b.source) };
  }

  // ליד שנוסף ביד, או תיקון פרטי הקשר
  async saveLead(b, me) {
    const data = this.contact(b);
    if (!b.id) {
      const lead = await this.createLead({ ...data, source: data.source || 'נוסף ידנית', assignee: isManager(me) ? '' : me.id }, 'נוסף ידנית', me.id);
      return { lead };
    }
    const old = await this.readLead(b.id, me);
    const lead = safeLead({ ...old, ...data, updatedAt: this.now() });
    if (old.phone !== lead.phone) {
      if (old.phone) await this.unindexPhone(old);
      if (lead.phone) await this.storage.put(`phone:${lead.phone}`, [...(await this.get(`phone:${lead.phone}`, [])), lead.id].slice(-50));
    }
    await this.storage.put(`lead:${lead.id}`, lead);
    await this.bump();
    return { lead };
  }

  async unindexPhone(l) {
    const rest = (await this.get(`phone:${l.phone}`, [])).filter((x) => x !== l.id);
    if (rest.length) await this.storage.put(`phone:${l.phone}`, rest);
    else await this.storage.delete(`phone:${l.phone}`);
  }

  // שלב, שיוך, תזכורת והערה – כל שינוי נרשם ביומן הליד
  async updateLead(b, me) {
    const l = await this.readLead(b.id, me);
    const now = this.now();
    const add = (kind, t) => l.log.push({ at: now, by: me.id, kind, text: t });
    if (b.status !== undefined && b.status !== l.status) {
      const { stages } = await this.settings();
      const to = stages.find((s) => s.id === b.status);
      if (!to) throw fail(400, 'השלב לא קיים');
      add('status', to.name);
      l.status = to.id;
      l.closedAt = to.kind === 'open' ? 0 : now;
    }
    if (b.assignee !== undefined && b.assignee !== l.assignee) {
      if (!isManager(me)) throw fail(403, 'רק מנהל משייך לידים');
      const to = b.assignee && (await this.get(`user:${text(b.assignee, 40)}`));
      if (b.assignee && !to?.active) throw fail(400, 'איש הצוות לא נמצא');
      add('assign', to ? to.name : 'בלי שיוך');
      l.assignee = to ? to.id : '';
      if (to && to.id !== me.id) this.later(this.push([to.id], { title: 'ליד חדש שויך אליך', body: l.name || l.phone, url: `#/lead/${l.id}`, tag: `lead-${l.id}` }));
    }
    if (b.followUp !== undefined) {
      if (l.followUp) await this.storage.delete(`due:${pad(l.followUp.at)}:${l.id}`);
      const at = Number(b.followUp?.at) || 0;
      if (at && (at < now - DAY || at > now + 3 * 366 * DAY)) throw fail(400, 'התאריך של התזכורת לא תקין');
      if (!at && l.followUp) add('followDone', l.followUp.text);
      l.followUp = at ? { at, text: text(b.followUp.text, 200) } : null;
      if (at) {
        add('follow', String(at));
        if (at > now) {
          await this.storage.put(`due:${pad(at)}:${l.id}`, { leadId: l.id });
          await this.schedule();
        }
      }
    }
    const note = text(b.note, 3000);
    if (note || (b.kind && b.kind !== 'note')) add(LOG_KINDS.includes(b.kind) ? b.kind : 'note', note);
    l.log = l.log.slice(-CAPS.log);
    l.updatedAt = now;
    await this.storage.put(`lead:${l.id}`, l);
    await this.bump();
    return { lead: safeLead(l) };
  }

  // מחיקה אמיתית: הליד, האינדקס, התזכורת וסימון השליחה
  async deleteLead(b, me) {
    const l = await this.readLead(b.id, me);
    if (l.phone) await this.unindexPhone(l);
    const sent = [...(await this.storage.list({ prefix: 'sent:' }))].filter(([, v]) => v.leadId === l.id).map(([k]) => k);
    await this.storage.delete([`lead:${l.id}`, ...(l.followUp ? [`due:${pad(l.followUp.at)}:${l.id}`] : []), ...sent]);
    await this.bump();
    return { ok: true };
  }

  // ---------- התראות ----------
  // עבודה ברקע שלא מעכבת את התשובה (ולא מפילה אותה)
  later(promise) {
    const p = promise.catch((e) => console.error('later', e?.name || 'error'));
    this.runtime.waitUntil?.(p);
    this.pending = p;
  }

  async vapid() {
    const old = await this.get('vapid');
    if (old) return old;
    const made = await createVapidKeys();
    const raced = await this.get('vapid');
    if (raced) return raced;
    await this.storage.put('vapid', made);
    return made;
  }

  async pushKey() {
    return { publicKey: (await this.vapid()).publicKey };
  }

  async subscribe(b, me) {
    if (!b.sub || !validSubscription(b.sub)) throw fail(400, 'המכשיר הזה לא תומך בהתראות');
    const { endpoint, keys } = b.sub;
    // מכשיר אחד = משתמש אחד (כשמישהו אחר נכנס באותו טלפון, ההתראות עוברות אליו)
    for (const [k, subs] of await this.storage.list({ prefix: 'sub:' })) {
      if (k !== `sub:${me.id}` && subs.some((s) => s.endpoint === endpoint)) await this.storage.put(k, subs.filter((s) => s.endpoint !== endpoint));
    }
    const mine = (await this.get(`sub:${me.id}`, [])).filter((s) => s.endpoint !== endpoint);
    await this.storage.put(`sub:${me.id}`, [...mine, { endpoint, keys: { p256dh: keys.p256dh, auth: keys.auth } }].slice(-CAPS.subs));
    return { ok: true };
  }

  async unsubscribe(b, me) {
    await this.storage.put(`sub:${me.id}`, (await this.get(`sub:${me.id}`, [])).filter((s) => s.endpoint !== b.endpoint));
    return { ok: true };
  }

  async pushTest(b, me) {
    return { sent: await this.push([me.id], { title: 'ההתראות עובדות', body: 'כאן יופיעו לידים חדשים ותזכורות', url: '#/', tag: 'test' }) };
  }

  async push(uids, message) {
    const app = this.env.APP_URL || 'https://hashairu-pratim.pages.dev/';
    const vapid = await this.vapid();
    const payload = { ...message, url: app + message.url };
    let sent = 0;
    for (const uid of new Set(uids)) {
      const subs = await this.get(`sub:${uid}`, []);
      const res = await Promise.all(subs.map((s) => sendPush(s, payload, vapid, app, this.env.FETCH || fetch).catch(() => 'error')));
      sent += res.filter((r) => r === 'ok').length;
      const gone = subs.filter((s, i) => res[i] === 'gone').map((s) => s.endpoint);
      if (gone.length) await this.storage.put(`sub:${uid}`, (await this.get(`sub:${uid}`, [])).filter((s) => !gone.includes(s.endpoint)));
    }
    return sent;
  }

  async managers() {
    return (await this.users()).filter((u) => u.active && isManager(u)).map((u) => u.id);
  }

  async notifyNew(l) {
    await this.push([...(await this.managers()), ...(l.assignee ? [l.assignee] : [])], {
      title: `ליד חדש: ${l.name || l.phone || l.email}`, body: `${l.formTitle}${l.source ? ` · ${l.source}` : ''}`, url: `#/lead/${l.id}`, tag: `lead-${l.id}`,
    });
  }

  async schedule() {
    const [next] = (await this.storage.list({ prefix: 'due:', limit: 1 })).keys();
    if (next) await this.storage.setAlarm(Math.max(Number(next.slice(4, 19)), this.now() + 1000));
  }

  // הגיע הזמן לחזור ללקוח
  async alarm() {
    const due = await this.storage.list({ prefix: 'due:', end: `due:${pad(this.now() + 1)}` });
    for (const [key, { leadId }] of due) {
      await this.storage.delete(key);
      const l = await this.get(`lead:${leadId}`);
      if (!l?.followUp) continue;
      await this.push(l.assignee ? [l.assignee] : await this.managers(), { title: `לחזור אל ${l.name || l.phone}`, body: l.followUp.text || 'הגיע הזמן שקבעת', url: `#/lead/${l.id}`, tag: `due-${l.id}` })
        .catch((e) => console.error('alarm', e?.name || 'error'));
    }
    await this.schedule();
  }
}
