import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { Clock, originAllowed } from './worker.js';
import { cleanEmployee, validDate, validTime } from './clock.js';

// זיכרון מדומה במקום האחסון של Durable Object
function fakeEnv(seed = {}) {
  const map = new Map(Object.entries(seed));
  const storage = {
    map,
    async get(k) {
      return structuredClone(map.get(k));
    },
    async put(k, v) {
      map.set(k, structuredClone(v));
    },
  };
  let obj = null;
  return {
    storage,
    ALLOWED_ORIGINS: 'https://shaon-nochechut-177.pages.dev,https://*.shaon-nochechut-177.pages.dev',
    CLOCK: { idFromName: (n) => n, get: () => ({ fetch: (req) => (obj ||= new Clock({ storage }, { NOW: () => 1000 })).fetch(req) }) },
    restart: () => {
      obj = null;
    },
  };
}

const ORIGIN = 'https://shaon-nochechut-177.pages.dev';
async function call(env, path, body = {}, origin = ORIGIN) {
  const headers = { origin, 'content-type': 'application/json' };
  const res = await worker.fetch(new Request(`https://api${path}`, { method: 'POST', headers, body: JSON.stringify(body) }), env);
  return { status: res.status, data: await res.json() };
}

// סביבה עם עובד אחד
async function loggedEnv() {
  const env = fakeEnv();
  const r = await call(env, '/employee', { employee: { name: 'דנה', phone: '050-1234567', email: 'd@x.co', rate: 45.5 } });
  env.emp = r.data.employee.id;
  return env;
}

test('בלי סיסמה: הכול פתוח, ונתיבי הסיסמה הישנים לא קיימים', async () => {
  const env = fakeEnv();
  const r = await call(env, '/get', { month: '2026-12' });
  assert.deepEqual(r.data, { month: '2026-12', employees: [], days: {} });
  for (const p of ['/setup', '/login', '/logout']) assert.equal((await call(env, p, { password: '1234' })).status, 404);
  assert.equal((await call(env, '/employee', { employee: { name: 'x' } })).status, 200);
});

test('נתוני סיסמה ישנים בשרת לא מפריעים', async () => {
  const env = fakeEnv({ auth: { salt: 's', hash: 'h', fails: 0, lockUntil: 0, sessions: ['x'] }, employees: [] });
  const r = await call(env, '/get', { month: '2026-12' });
  assert.equal(r.status, 200);
  assert.equal(r.data.auth, undefined);
  assert.equal((await call(env, '/employee', { employee: { name: 'דנה' } })).status, 200);
});

test('עובדים: הוספה, עדכון, אימות והסרה', async () => {
  const env = await loggedEnv();
  let r = await call(env, '/get', { month: '2026-12' });
  assert.equal(r.data.employees.length, 1);
  const e = r.data.employees[0];
  assert.equal(e.name, 'דנה');
  assert.equal(e.rate, 45.5);
  assert.equal(e.active, true);
  assert.equal(e.order, 1);
  // עדכון לפי מזהה
  r = await call(env, '/employee', { employee: { id: e.id, name: 'דנה כהן', phone: '', email: '', rate: '' } });
  assert.equal(r.data.employees.length, 1);
  assert.equal(r.data.employee.rate, null);
  assert.equal(r.data.employee.name, 'דנה כהן');
  // עובד שני מקבל סדר גבוה יותר
  r = await call(env, '/employee', { employee: { name: 'יוסי' } });
  assert.equal(r.data.employee.order, 2);
  // אימות
  assert.equal((await call(env, '/employee', { employee: { name: '   ' } })).status, 400);
  const long = await call(env, '/employee', { employee: { name: 'א'.repeat(100), phone: '1'.repeat(200), rate: -3 } });
  assert.equal(long.data.employee.name.length, 60);
  assert.equal(long.data.employee.phone.length, 80);
  assert.equal(long.data.employee.rate, null);
  // הסרה
  assert.equal((await call(env, '/employee/delete', { id: 'nope' })).status, 404);
  r = await call(env, '/employee/delete', { id: e.id });
  assert.equal(r.data.employees.length, 2);
  assert.ok(!r.data.employees.some((x) => x.id === e.id));
  assert.equal((await call(env, '/day', { emp: e.id, date: '2026-12-01', t: 'vac' })).status, 404);
});

test('ימים: קביעה, עדכון, מחיקה והפרדה בין חודשים', async () => {
  const env = await loggedEnv();
  const emp = env.emp;
  let r = await call(env, '/day', { emp, date: '2026-12-03', t: 'work', s: '08:00', e: '16:30' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.day, { t: 'work', s: '08:00', e: '16:30', n: '' });
  await call(env, '/day', { emp, date: '2026-12-04', t: 'sick' });
  await call(env, '/day', { emp, date: '2027-01-02', t: 'vac' });
  r = await call(env, '/get', { month: '2026-12' });
  assert.deepEqual(Object.keys(r.data.days).sort(), [`${emp}|2026-12-03`, `${emp}|2026-12-04`]);
  assert.deepEqual(r.data.days[`${emp}|2026-12-04`], { t: 'sick', s: '', e: '', n: '' });
  r = await call(env, '/get', { month: '2027-01' });
  assert.deepEqual(Object.keys(r.data.days), [`${emp}|2027-01-02`]);
  // עדכון ומחיקה
  await call(env, '/day', { emp, date: '2026-12-03', t: 'work', s: '22:00', e: '06:00' });
  assert.equal((await call(env, '/get', { month: '2026-12' })).data.days[`${emp}|2026-12-03`].e, '06:00');
  await call(env, '/day', { emp, date: '2026-12-03', t: '' });
  assert.equal(Object.keys((await call(env, '/get', { month: '2026-12' })).data.days).length, 1);
  // יום שהוחלף לחופש מאבד שעות
  await call(env, '/day', { emp, date: '2026-12-04', t: 'vac', s: '08:00', e: '09:00' });
  assert.deepEqual((await call(env, '/get', { month: '2026-12' })).data.days[`${emp}|2026-12-04`], { t: 'vac', s: '', e: '', n: '' });
  // חודש לא תקין – בלי ימים
  assert.deepEqual((await call(env, '/get', { month: 'x' })).data.days, {});
  // נשמר גם אחרי הפעלה מחדש
  env.restart();
  assert.equal(Object.keys((await call(env, '/get', { month: '2027-01' })).data.days).length, 1);
});

test('הערות: יום עם הערה בלבד נשמר, ונמחק רק כשהכול ריק', async () => {
  const env = await loggedEnv();
  const emp = env.emp;
  const get = async () => (await call(env, '/get', { month: '2026-12' })).data.days;
  let r = await call(env, '/day', { emp, date: '2026-12-10', t: '', n: '  איחרה בגלל גשם ' });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.day, { t: '', s: '', e: '', n: 'איחרה בגלל גשם' });
  assert.deepEqual((await get())[`${emp}|2026-12-10`], { t: '', s: '', e: '', n: 'איחרה בגלל גשם' });
  // הערה על יום עבודה
  await call(env, '/day', { emp, date: '2026-12-11', t: 'work', s: '08:00', e: '12:00', n: 'חצי יום' });
  assert.equal((await get())[`${emp}|2026-12-11`].n, 'חצי יום');
  // מחיקת הסוג משאירה את ההערה; מחיקת ההערה אחרי זה מוחקת את היום
  await call(env, '/day', { emp, date: '2026-12-11', t: '', n: 'חצי יום' });
  assert.deepEqual((await get())[`${emp}|2026-12-11`], { t: '', s: '', e: '', n: 'חצי יום' });
  await call(env, '/day', { emp, date: '2026-12-11', t: '', n: '' });
  await call(env, '/day', { emp, date: '2026-12-10' });
  assert.deepEqual(await get(), {});
  // אימות
  assert.equal((await call(env, '/day', { emp, date: '2026-12-10', t: '', n: 'x'.repeat(201) })).status, 400);
  assert.equal((await call(env, '/day', { emp, date: '2026-12-10', t: '', n: 5 })).status, 400);
  assert.equal((await call(env, '/day', { emp, date: '2026-12-10', t: '', n: 'x'.repeat(200) })).status, 200);
});

test('ימים: אימות קלט', async () => {
  const env = await loggedEnv();
  const emp = env.emp;
  const bad = (b) => call(env, '/day', { emp, date: '2026-12-03', t: 'work', s: '08:00', e: '16:00', ...b });
  assert.equal((await bad({ date: '2026-02-30' })).status, 400);
  assert.equal((await bad({ date: '03/12/2026' })).status, 400);
  assert.equal((await bad({ t: 'party' })).status, 400);
  assert.equal((await bad({ s: '8:00' })).status, 400);
  assert.equal((await bad({ e: '24:00' })).status, 400);
  assert.equal((await bad({ e: '16:60' })).status, 400);
  assert.equal((await bad({ emp: 'nobody' })).status, 404);
  // יום שהתחיל ועוד לא הסתיים
  assert.equal((await bad({ e: '' })).status, 200);
  assert.equal(Object.keys((await call(env, '/get', { month: '2026-12' })).data.days).length, 1);
});

test('גוף גדול מדי, מקור לא מורשה ונתיב לא קיים', async () => {
  const env = await loggedEnv();
  assert.equal((await call(env, '/employee', { employee: { name: 'x'.repeat(9000) } })).status, 413);
  assert.equal((await call(env, '/get', {}, 'https://evil.example')).status, 403);
  assert.equal((await call(env, '/nope')).status, 404);
  assert.equal((await call(env, '/get', {}, 'https://abc.shaon-nochechut-177.pages.dev')).status, 200);
});

test('פונקציות עזר', () => {
  assert.equal(originAllowed('https://a.shaon-nochechut-177.pages.dev', 'https://*.shaon-nochechut-177.pages.dev'), true);
  assert.equal(originAllowed('https://evil.dev', 'https://shaon-nochechut-177.pages.dev'), false);
  assert.equal(validDate('2028-02-29'), true);
  assert.equal(validDate('2027-02-29'), false);
  assert.equal(validTime(''), true);
  assert.equal(validTime('23:59'), true);
  assert.equal(validTime('7:00'), false);
  assert.equal(cleanEmployee({ id: 'a', name: '' }), null);
  assert.equal(cleanEmployee({ id: 'a', name: 'ב', active: false }).active, false);
});
