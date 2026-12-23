import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker, { Desk } from './worker.js';
import { CAPS } from './desk.js';
import { fakeEnv, fakeStorage } from './fake.js';
import { checkAnswers, cleanPhone, cleanEmail, formProblem, safeForm, safeLead, safeSettings, waPhone } from './model.js';

const ORIGIN = 'https://hashairu-pratim.pages.dev';
const START = Date.parse('2026-12-23T08:00:00Z');
const H = 3600 * 1000;

function boot() {
  const clock = { now: START };
  const pushed = [];
  const storage = fakeStorage();
  const env = fakeEnv({ NOW: () => clock.now, FETCH: async (url) => { pushed.push(url); return new Response('', { status: 201 }); } });
  const desk = new Desk({ storage, waitUntil() {} }, env);
  env.DESK = { idFromName: () => 'main', get: () => ({ fetch: (r) => desk.fetch(r) }) };
  const call = async (path, body = {}, token = '', { ip = '1.1.1.1', origin = ORIGIN } = {}) => {
    const res = await worker.fetch(new Request(`https://api${path}`, { method: 'POST', headers: { origin, 'cf-connecting-ip': ip, authorization: `Bearer ${token}` }, body: JSON.stringify(body) }), env);
    return { status: res.status, ...(await res.json()) };
  };
  return { clock, storage, desk, env, call, pushed };
}

const FORM = {
  title: 'בדיקת ביטוח',
  fields: [
    { id: 'n', type: 'name', label: 'שם מלא', required: true },
    { id: 'p', type: 'phone', label: 'טלפון', required: true },
    { id: 'k', type: 'radio', label: 'מה לבדוק?', options: ['חיים', 'משכנתא'], required: true },
    { id: 'b', type: 'text', label: 'באיזה בנק?', required: true, showIf: { field: 'k', value: 'משכנתא' } },
    { id: 'c', type: 'consent', label: 'אפשר לחזור אליי', required: true },
  ],
};
const GOOD = { n: 'ישראלה ישראלי', p: '050-000-0001', k: 'חיים', c: true };

async function ready() {
  const t = boot();
  const o = await t.call('/setup', { name: 'בעלים', email: 'owner@example.com', password: 'long-password' });
  const f = await t.call('/form/save', FORM, o.token);
  let n = 0;
  const send = (answers = GOOD, extra = {}, opt) => t.call('/submit', { id: f.id, sid: `submission-${++n}`, answers, ...extra }, '', opt);
  const member = async (name, role = 'agent') => {
    const m = await t.call('/member/save', { name, email: `${name}@example.com`, role }, o.token);
    const a = await t.call('/invite/accept', { code: m.code, password: 'agent-password' });
    return { id: m.id, token: a.token };
  };
  return { ...t, owner: o.token, recovery: o.recovery, formId: f.id, send, member };
}

test('המבנה זהה בשרת ובאפליקציה', () => {
  assert.equal(readFileSync(new URL('./model.js', import.meta.url), 'utf8'), readFileSync(new URL('../web/src/lib/model.js', import.meta.url), 'utf8'));
});

test('טלפון ומייל', () => {
  for (const p of ['050-123 4567', '+972501234567', '+972 050 1234567', '972501234567', '501234567', '00972501234567']) assert.equal(cleanPhone(p), '0501234567', p);
  assert.equal(cleanPhone('03-1234567'), '031234567');
  assert.equal(cleanPhone('+1 212 555 0100'), '+12125550100');
  for (const p of ['123', '05012345', 'abc', '', '01-2345678']) assert.equal(cleanPhone(p), '', p);
  assert.equal(waPhone('0501234567'), '972501234567');
  assert.equal(cleanEmail(' A@B.co '), 'a@b.co');
  for (const e of ['a@b', 'a b@c.co', '<a@b.co>', 'a@b.co,c@d.co']) assert.equal(cleanEmail(e), '', e);
});

test('בדיקת תשובות: חובה, רשימה, ושאלה מותנית', () => {
  const form = safeForm({ ...FORM, id: 'x' });
  assert.equal(formProblem(form), '');
  assert.deepEqual(Object.keys(checkAnswers(form, {}).errors), ['n', 'p', 'k', 'c']);
  assert.ok(checkAnswers(form, { ...GOOD, k: 'משהו אחר' }).errors.k);
  assert.ok(checkAnswers(form, { ...GOOD, c: 'true' }).errors.c);
  assert.ok(checkAnswers(form, { ...GOOD, k: 'משכנתא' }).errors.b);
  // תשובה לשאלה מוסתרת, או לשדה שלא קיים, לא נשמרת
  assert.deepEqual(checkAnswers(form, { ...GOOD, b: 'סודי', zzz: 1 }).answers.map((a) => a.id), ['n', 'p', 'k', 'c']);
  // תנאי שמצביע על שאלה שלא קיימת לפניה – מתבטל, ולא מעלים את השאלה לנצח
  assert.equal(safeForm({ fields: [{ id: 'a', type: 'text', label: 'א', showIf: { field: 'none', value: 'x' } }] }).fields[0].showIf, null);
  assert.ok(formProblem(safeForm({ title: 'x', fields: [{ id: 'a', type: 'text', label: 'א' }] })).includes('טלפון או מייל'));
});

test('נתונים ישנים בלי שדות חדשים', () => {
  assert.deepEqual(safeLead({ id: 'a' }).tags, []);
  assert.equal(safeLead({ id: 'a' }).followUp, null);
  assert.equal(safeSettings({}).stages[0].id, 'new');
});

test('הקמה פעם אחת, כניסה, נעילה וקוד שחזור', async () => {
  const t = await ready();
  assert.equal((await t.call('/setup', { name: 'גנב', email: 'x@example.com', password: 'long-password' })).status, 409);
  assert.equal((await t.call('/login', { email: 'OWNER@example.com', password: 'long-password' })).status, 200);
  for (let i = 0; i < CAPS.fails; i++) assert.equal((await t.call('/login', { email: 'owner@example.com', password: 'bad' }, '', { ip: '9.9.9.9' })).status, 401);
  assert.equal((await t.call('/login', { email: 'owner@example.com', password: 'long-password' }, '', { ip: '9.9.9.9' })).status, 429);
  t.clock.now += H;
  assert.equal((await t.call('/login', { email: 'owner@example.com', password: 'long-password' }, '', { ip: '9.9.9.9' })).status, 200);
  assert.equal((await t.call('/recover', { code: 'AAAA', password: 'new-password' })).status, 401);
  const r = await t.call('/recover', { code: t.recovery.toLowerCase(), password: 'new-password' });
  assert.equal(r.status, 200);
  assert.notEqual(r.recovery, t.recovery);
  assert.equal((await t.call('/state', {}, t.owner)).status, 401); // כל הכניסות הישנות נותקו
  assert.equal((await t.call('/state', {}, r.token)).status, 200);
  assert.ok(!JSON.stringify([...t.storage.map]).includes('new-password'));
});

test('הדף הציבורי מקבל רק את הטופס', async () => {
  const t = await ready();
  const r = await t.call('/form', { id: t.formId, view: true, src: 'וואטסאפ' });
  assert.deepEqual(Object.keys(r.form).sort(), ['button', 'color', 'fields', 'id', 'intro', 'title']);
  const s = await t.call('/state', {}, t.owner);
  assert.deepEqual(s.forms[0].stats, { views: 1, submits: 0, src: { 'וואטסאפ': { views: 1, submits: 0 } } });
  assert.equal((await t.call('/form', { id: 'none' })).status, 404);
  assert.equal((await t.call('/leads', {})).status, 401);
  assert.equal((await t.call('/form', { id: t.formId }, '', { origin: 'https://evil.example' })).status, 403);
  assert.equal((await t.call('/constructor', {}, t.owner)).status, 404);
});

test('שליחת טופס יוצרת ליד אחד עם מספר, מקור ותשובות', async () => {
  const t = await ready();
  const body = { id: t.formId, sid: 'same-submission', answers: GOOD, src: 'וואטסאפ<script>' };
  const a = await t.call('/submit', body);
  const b = await t.call('/submit', body); // שליחה חוזרת
  assert.equal(a.no, 101);
  assert.equal(b.no, 101);
  const { leads } = await t.call('/leads', {}, t.owner);
  assert.equal(leads.length, 1);
  assert.equal(leads[0].phone, '0500000001');
  assert.equal(leads[0].source, 'וואטסאפscript');
  assert.equal(leads[0].answers, undefined);
  const { lead } = await t.call('/lead', { id: leads[0].id }, t.owner);
  assert.equal(lead.answers.find((x) => x.id === 'c').label, 'אפשר לחזור אליי');
  // שתי לחיצות באותו רגע
  await Promise.all([1, 2].map(() => t.call('/submit', { ...body, sid: 'double-click' })));
  assert.equal((await t.call('/leads', {}, t.owner)).leads.length, 2);
});

test('רובוט, שגיאות, טופס סגור ותקרה', async () => {
  const t = await ready();
  assert.equal((await t.send(GOOD, { website: 'http://spam' })).status, 200);
  const bad = await t.send({ ...GOOD, p: '12' });
  assert.equal(bad.status, 400);
  assert.ok(bad.errors.p);
  assert.equal((await t.call('/leads', {}, t.owner)).leads.length, 0);
  for (let i = 0; i < CAPS.perIp; i++) assert.equal((await t.send()).status, 200);
  assert.equal((await t.send()).status, 429);
  assert.equal((await t.send(GOOD, {}, { ip: '2.2.2.2' })).status, 200);
  assert.ok(!JSON.stringify(t.storage.map.get('day')).includes('1.1.1.1'));
  t.clock.now += 24 * H;
  assert.equal((await t.send()).status, 200);
  await t.call('/form/save', { ...FORM, id: t.formId, active: false }, t.owner);
  assert.equal((await t.send()).status, 410);
  assert.equal((await t.call('/form', { id: t.formId })).closed, true);
});

test('סוכן רואה ומשנה רק את הלידים שלו', async () => {
  const t = await ready();
  const dana = await t.member('dana');
  const yoav = await t.member('yoav');
  await t.send();
  const { leads: [l] } = await t.call('/leads', {}, t.owner);
  assert.equal((await t.call('/leads', {}, dana.token)).leads.length, 0);
  assert.equal((await t.call('/lead', { id: l.id }, dana.token)).status, 404);
  assert.equal((await t.call('/lead/update', { id: l.id, status: 'won' }, dana.token)).status, 404);
  await t.call('/lead/update', { id: l.id, assignee: dana.id }, t.owner);
  assert.equal((await t.call('/leads', {}, dana.token)).leads.length, 1);
  assert.equal((await t.call('/leads', {}, yoav.token)).leads.length, 0);
  assert.equal((await t.call('/lead/update', { id: l.id, status: 'contacted', note: 'דיברנו' }, dana.token)).lead.status, 'contacted');
  assert.equal((await t.call('/lead/update', { id: l.id, assignee: yoav.id }, dana.token)).status, 403);
  for (const p of ['/lead/delete', '/form/save', '/form/delete', '/settings', '/member/save', '/member/invite', '/member/remove']) assert.equal((await t.call(p, { id: l.id }, dana.token)).status, 403, p);
  assert.equal((await t.call('/leads', { full: true }, dana.token)).status, 403);
  const s = await t.call('/state', {}, dana.token);
  assert.equal(s.members.length, 1);
  assert.equal(s.forms[0].stats, undefined);
  // מנהל לא נוגע בצוות
  const boss = await t.member('boss', 'manager');
  assert.equal((await t.call('/leads', {}, boss.token)).leads.length, 1);
  assert.equal((await t.call('/member/remove', { id: dana.id }, boss.token)).status, 403);
  // עזב: מנותק מיד, והליד חוזר לבלי שיוך
  assert.equal((await t.call('/member/remove', { id: dana.id }, t.owner)).freed, 1);
  assert.equal((await t.call('/state', {}, dana.token)).status, 401);
  assert.equal((await t.call('/leads', {}, t.owner)).leads[0].assignee, '');
  assert.ok(!JSON.stringify(s).includes('hash'));
});

test('הזמנה חד־פעמית, ושיוך לפי תור', async () => {
  const t = await ready();
  const m = await t.call('/member/save', { name: 'רון', email: 'ron@example.com', role: 'agent' }, t.owner);
  assert.equal((await t.call('/invite', { code: m.code })).name, 'רון');
  assert.equal((await t.call('/invite/accept', { code: m.code, password: 'short' })).status, 400);
  assert.equal((await t.call('/invite/accept', { code: m.code, password: 'agent-password' })).status, 200);
  assert.equal((await t.call('/invite/accept', { code: m.code, password: 'agent-password' })).status, 404);
  t.clock.now += 1000;
  const gal = await t.member('gal');
  await t.call('/form/save', { ...FORM, id: t.formId, assign: 'round' }, t.owner);
  for (let i = 0; i < 3; i++) { t.clock.now += 1000; await t.send(); }
  assert.deepEqual((await t.call('/leads', {}, t.owner)).leads.map((l) => l.assignee), [m.id, gal.id, m.id]);
});

test('תזכורת חזרה: התראה בזמן, פעם אחת, ולמי שמטפל', async () => {
  const t = await ready();
  await t.send();
  const { leads: [l] } = await t.call('/leads', {}, t.owner);
  const ua = await crypto.subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']);
  const p256dh = Buffer.from(await crypto.subtle.exportKey('raw', ua.publicKey)).toString('base64url');
  const sub = { endpoint: 'https://fcm.googleapis.com/fcm/send/x', keys: { p256dh, auth: Buffer.alloc(16, 1).toString('base64url') } };
  assert.equal((await t.call('/push/subscribe', { sub: { ...sub, endpoint: 'https://evil.example/x' } }, t.owner)).status, 400);
  assert.equal((await t.call('/push/subscribe', { sub }, t.owner)).status, 200);
  await t.call('/lead/update', { id: l.id, followUp: { at: t.clock.now + 5 * H, text: 'לשלוח הצעה' } }, t.owner);
  await t.call('/lead/update', { id: l.id, followUp: { at: t.clock.now + 2 * H, text: 'לשלוח הצעה' } }, t.owner);
  assert.equal([...t.storage.map.keys()].filter((k) => k.startsWith('due:')).length, 1);
  assert.equal(t.storage.alarmAt, t.clock.now + 2 * H);
  await t.desk.alarm();
  assert.equal(t.pushed.length, 0);
  t.clock.now += 2 * H;
  await t.desk.alarm();
  await t.desk.alarm();
  assert.equal(t.pushed.length, 1);
  await t.send();
  await t.desk.pending;
  assert.equal(t.pushed.length, 2); // ליד חדש
});

test('פנייה חוזרת, עריכה ומחיקה אמיתית', async () => {
  const t = await ready();
  await t.send();
  t.clock.now += 1000;
  await t.send();
  const { leads: [b, a] } = await t.call('/leads', {}, t.owner);
  assert.equal(b.earlier, 1);
  assert.equal((await t.call('/lead', { id: b.id }, t.owner)).related[0].id, a.id);
  await t.call('/lead/save', { id: b.id, name: 'שם מתוקן', phone: '050-000-0002', value: 1200, tags: ['דחוף', 'דחוף'] }, t.owner);
  const { lead } = await t.call('/lead', { id: b.id }, t.owner);
  assert.deepEqual([lead.name, lead.value, lead.tags, lead.answers.length], ['שם מתוקן', 1200, ['דחוף'], 4]);
  await t.call('/lead/update', { id: b.id, followUp: { at: t.clock.now + H, text: '' } }, t.owner);
  await t.call('/lead/delete', { id: b.id }, t.owner);
  await t.call('/lead/delete', { id: a.id }, t.owner);
  const left = JSON.stringify([...t.storage.map]);
  for (const x of [a.id, b.id, '050000000', 'ישראלה', 'מתוקן']) assert.ok(!left.includes(x), x);
});

test('שלבים: אי אפשר למחוק שלב שיש בו לידים', async () => {
  const t = await ready();
  const { settings } = await t.call('/state', {}, t.owner);
  await t.send();
  const { leads: [l] } = await t.call('/leads', {}, t.owner);
  assert.equal((await t.call('/lead/update', { id: l.id, status: 'nope' }, t.owner)).status, 400);
  await t.call('/lead/update', { id: l.id, status: 'offer' }, t.owner);
  const fewer = settings.stages.filter((s) => s.id !== 'offer');
  assert.equal((await t.call('/settings', { stages: fewer }, t.owner)).status, 409);
  await t.call('/lead/update', { id: l.id, status: 'won' }, t.owner);
  assert.equal((await t.call('/settings', { stages: fewer, business: 'סוכנות לדוגמה' }, t.owner)).stages.length, 5);
  assert.equal((await t.call('/public')).business, 'סוכנות לדוגמה');
});

test('דפדוף ביותר מעמוד אחד', async () => {
  const t = await ready();
  for (let i = 0; i < CAPS.page + 3; i++) { t.clock.now += 10; await t.desk.createLead({ name: `א${i}` }, 'בדיקה'); }
  const one = await t.call('/leads', {}, t.owner);
  const two = await t.call('/leads', { before: one.next }, t.owner);
  assert.equal(one.leads.length, CAPS.page);
  assert.equal(two.leads.length, 3);
  assert.equal(two.next, '');
  assert.equal(new Set([...one.leads, ...two.leads].map((l) => l.id)).size, CAPS.page + 3);
});
