import { test } from 'node:test';
import assert from 'node:assert/strict';
import worker, { Hub, sniff } from './worker.js';
import { earliestRelease, validReleaseDate, wants, safeRelease, SEED_OUTLETS, GENRES, MEDIA, STATUSES, VERDICTS } from './model.js';
import { mailto, textBody } from './mail.js';
import * as webModel from '../web/src/lib/model.js';

const ORIGIN = 'https://al-hagal.pages.dev';
const MP3 = Uint8Array.from([0x49, 0x44, 0x33, 3, 0, 0, 0, 0, 0, 0, 1, 2, 3, 4, 5, 6]);
const PNG = Uint8Array.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 0, 0, 0, 0x0d, 1, 2, 3, 4]);
// יום שני, 7.12.2026, 10:00 בבוקר שעון ישראל
const MONDAY = Date.parse('2026-12-07T08:00:00Z');

function fakeStorage() {
  const map = new Map();
  const clone = (v) => (v === undefined ? v : structuredClone(v));
  return {
    map,
    async get(k) { return Array.isArray(k) ? new Map(k.filter((kk) => map.has(kk)).map((kk) => [kk, clone(map.get(kk))])) : clone(map.get(k)); },
    async put(k, v) {
      if (typeof k === 'object') for (const [kk, vv] of Object.entries(k)) map.set(kk, clone(vv));
      else map.set(k, clone(v));
    },
    async delete(k) {
      if ([k].flat().length > 128) throw new Error('too many keys');
      for (const kk of [k].flat()) map.delete(kk);
    },
    async list({ prefix = '' } = {}) {
      const keys = [...map.keys()].filter((kk) => kk.startsWith(prefix)).sort();
      return new Map(keys.map((kk) => [kk, clone(map.get(kk))]));
    },
  };
}

function fakeBucket() {
  const map = new Map();
  return {
    map,
    async put(k, bytes, opts) { map.set(k, { bytes: new Uint8Array(bytes), type: opts?.httpMetadata?.contentType }); },
    async get(k) {
      const o = map.get(k);
      return o ? { body: o.bytes, size: o.bytes.length, httpMetadata: { contentType: o.type } } : null;
    },
  };
}

function setup({ mailer } = {}) {
  const clock = { now: MONDAY };
  const sent = [];
  const env = {
    ALLOWED_ORIGINS: `${ORIGIN},http://localhost:5173`,
    APP_URL: ORIGIN,
    API_URL: 'https://al-hagal-api.example.dev',
    NOW: () => clock.now,
    FILES: fakeBucket(),
  };
  if (mailer) env.MAILER = { async send(m) { sent.push(m); } };
  const storage = fakeStorage();
  const hub = new Hub({ storage }, env);
  env.HUB = { idFromName: () => 'main', get: () => ({ fetch: (req) => hub.fetch(req) }) };
  const call = async (path, body = {}, token = '', ip = '1.1.1.1') => {
    const headers = { origin: ORIGIN, 'content-type': 'application/json', 'cf-connecting-ip': ip };
    if (token) headers.authorization = `Bearer ${token}`;
    const res = await worker.fetch(new Request(`https://api${path}`, { method: 'POST', headers, body: JSON.stringify(body) }), env);
    return { status: res.status, data: await res.json() };
  };
  const up = async (kind, bytes, token) => {
    const res = await worker.fetch(new Request(`https://api/upload?kind=${kind}`, { method: 'POST', headers: { origin: ORIGIN, authorization: `Bearer ${token}` }, body: bytes }), env);
    return { status: res.status, data: await res.json() };
  };
  const get = (path, headers = {}) => worker.fetch(new Request(`https://api${path}`, { headers }), env);
  return { env, storage, clock, call, up, get, sent };
}

// אמן עם שיר מוכן שנשלח לאישור
async function artistWithSong(t, { genre = 'pop' } = {}) {
  const s = await t.call('/signup', { name: 'נועה', email: 'Noa@Example.com', password: 'password123' });
  assert.equal(s.status, 200, JSON.stringify(s.data));
  const token = s.data.token;
  const audio = await t.up('audio', MP3, token);
  assert.equal(audio.status, 200, JSON.stringify(audio.data));
  const cover = await t.up('cover', PNG, token);
  const saved = await t.call('/release/save', {
    title: 'שיר ראשון', artistName: 'נועה', genre, audioKey: audio.data.key, coverKey: cover.data.key, rightsOk: true,
    releaseDate: earliestRelease('2026-12-07'), credits: 'מילים ולחן: נועה',
  }, token);
  assert.equal(saved.status, 200, JSON.stringify(saved.data));
  const sub = await t.call('/release/submit', { id: saved.data.release.id }, token);
  assert.equal(sub.status, 200, JSON.stringify(sub.data));
  return { token, id: saved.data.release.id };
}

async function owner(t) {
  const r = await t.call('/setup', { password: 'owner-pass-1' });
  assert.equal(r.status, 200);
  return r.data.token;
}

test('תאריך הפצה: 5 ימי עבודה, לא שישי ושבת', () => {
  // שני 7.12 -> שלישי..חמישי (3), ראשון..שני (5) = 14.12
  assert.equal(earliestRelease('2026-12-07'), '2026-12-14');
  // חמישי 10.12 -> ראשון 13 ... חמישי 17
  assert.equal(earliestRelease('2026-12-10'), '2026-12-17');
  assert.match(validReleaseDate('2026-12-19', '2026-12-07'), /שישי ובשבת/);
  assert.match(validReleaseDate('2026-12-10', '2026-12-07'), /5 ימי עבודה/);
  assert.equal(validReleaseDate('2026-12-14', '2026-12-07'), '');
});

test('אותם קבועים באפליקציה ובשרת', () => {
  assert.deepEqual(webModel.GENRES.map((g) => g.id), GENRES);
  assert.deepEqual(webModel.MEDIA.map((g) => g.id), MEDIA);
  assert.deepEqual(Object.keys(webModel.STATUS_LABEL), STATUSES);
  assert.deepEqual(webModel.VERDICTS.map((v) => v.id), VERDICTS);
  assert.equal(webModel.earliestRelease('2026-12-07'), earliestRelease('2026-12-07'));
  assert.equal(webModel.earliestRelease('2026-12-10'), earliestRelease('2026-12-10'));
});

test('רשימת התחנות ההתחלתית – בלי מיילים, מזהים ייחודיים', () => {
  assert.equal(new Set(SEED_OUTLETS.map((o) => o.id)).size, SEED_OUTLETS.length);
  assert.ok(SEED_OUTLETS.every((o) => !JSON.stringify(o).includes('@')));
  assert.ok(SEED_OUTLETS.some((o) => o.medium === 'tv'));
});

test('שיר ישן בלי שדות חדשים עדיין נקרא', () => {
  const r = safeRelease({ id: 'x', title: 'ישן', status: 'sent' });
  assert.equal(r.medium, 'radio');
  assert.deepEqual(r.links, []);
  assert.equal(r.videoKey, '');
});

test('מכסת העלאות יומית לאמן', async () => {
  const t = setup();
  const token = (await t.call('/signup', { name: 'א', email: 'a@example.com', password: 'password123' })).data.token;
  for (let i = 0; i < 30; i++) assert.equal((await t.up('cover', PNG, token)).status, 200);
  assert.equal((await t.up('cover', PNG, token)).status, 429);
});

test('זיהוי קבצים לפי התוכן', () => {
  assert.equal(sniff(MP3.buffer).kind, 'audio');
  assert.equal(sniff(PNG.buffer).kind, 'cover');
  assert.equal(sniff(new TextEncoder().encode('<script>').buffer), null);
});

test('רק מהאתר של האפליקציה', async () => {
  const t = setup();
  const res = await worker.fetch(new Request('https://api/public', { method: 'POST', headers: { origin: 'https://evil.example' }, body: '{}' }), t.env);
  assert.equal(res.status, 403);
});

test('סיסמת הבעלים נקבעת פעם אחת, ונעילה אחרי 6 טעויות', async () => {
  const t = setup();
  assert.equal((await t.call('/public')).data.hasOwner, false);
  await owner(t);
  assert.equal((await t.call('/setup', { password: 'another-pass' })).status, 409);
  for (let i = 0; i < 6; i++) assert.equal((await t.call('/login', { password: 'wrong-pass' })).status, 401);
  assert.equal((await t.call('/login', { password: 'owner-pass-1' })).status, 429);
  // מכתובת אחרת – עובד
  assert.equal((await t.call('/login', { password: 'owner-pass-1' }, '', '2.2.2.2')).status, 200);
});

test('אמן: הרשמה, העלאה, שמירה ושליחה לאישור', async () => {
  const t = setup();
  const { token, id } = await artistWithSong(t);
  const me = await t.call('/me', {}, token);
  assert.equal(me.data.releases[0].status, 'pending');
  assert.equal(me.data.artist.email, 'noa@example.com');
  // לא נכנס עם סיסמה שגויה
  assert.equal((await t.call('/login', { email: 'noa@example.com', password: 'nope-nope' })).status, 401);
  assert.equal((await t.call('/login', { email: 'noa@example.com', password: 'password123' })).status, 200);
  // אמן לא יכול לנהל
  assert.equal((await t.call('/admin/state', {}, token)).status, 403);
  // שיר שמחכה – אפשר לתקן, אבל רק עם תאריך תקין
  assert.equal((await t.call('/release/save', { id, title: 'שיר ראשון', artistName: 'נועה', releaseDate: '2026-12-08', rightsOk: true }, token)).status, 400);
});

test('אמן לא יכול לצרף קובץ של אמן אחר, ולא קובץ שאינו שמע', async () => {
  const t = setup();
  const a = (await t.call('/signup', { name: 'א', email: 'a@example.com', password: 'password123' })).data.token;
  const b = (await t.call('/signup', { name: 'ב', email: 'b@example.com', password: 'password123' })).data.token;
  const key = (await t.up('audio', MP3, a)).data.key;
  assert.equal((await t.call('/release/save', { title: 'x', audioKey: key }, b)).status, 400);
  assert.equal((await t.up('audio', PNG, a)).status, 400);
  assert.equal((await t.up('audio', MP3, 'not-a-real-token-123456789')).status, 401);
});

test('שליחה לאישור בלי מה שחסר – נדחית', async () => {
  const t = setup();
  const token = (await t.call('/signup', { name: 'א', email: 'a@example.com', password: 'password123' })).data.token;
  const id = (await t.call('/release/save', { title: 'רק שם' }, token)).data.release.id;
  const r = await t.call('/release/submit', { id }, token);
  assert.equal(r.status, 400);
  assert.match(r.data.error, /קובץ השיר/);
});

test('המסלול המלא: אישור, מייל שבועי ידני, חדר אישי, תגובה ונתונים לאמן', async () => {
  const t = setup();
  const own = await owner(t);
  const { token: artist, id } = await artistWithSong(t);

  // איש מדיה נרשם בעצמו (מחכה לאישור), ואחד מכתובת ציבורית עם מקור
  assert.equal((await t.call('/media/join', { name: 'דנה', email: 'dana@example.com', outletId: 'kan-gimel', role: 'host', genres: ['pop'] })).status, 400);
  { const j = await t.call('/media/join', { name: 'דנה', email: 'dana@example.com', outletId: 'kan-gimel', role: 'host', genres: ['pop'], consent: true }); assert.equal(j.status, 200, JSON.stringify(j.data)); }
  assert.equal((await t.call('/admin/contact', { email: 'music@station.example', outletId: 'r103', source: 'public' }, own)).status, 400);
  assert.equal((await t.call('/admin/contact', { email: 'music@station.example', outletId: 'r103', source: 'public', sourceUrl: 'https://station.example/contact' }, own)).status, 200);
  // איש מדיה שאוהב רק רוק – לא יקבל
  await t.call('/admin/contact', { name: 'רוקר', email: 'rock@example.com', genres: ['rock'], source: 'signup' }, own);

  let st = (await t.call('/admin/state', {}, own)).data;
  const dana = st.contacts.find((c) => c.email === 'dana@example.com');
  assert.equal(dana.status, 'pending');
  st = (await t.call('/admin/contact', { ...dana, status: 'active' }, own)).data;

  // לפני אישור אין מה לשלוח
  assert.equal((await t.call('/admin/digest-build', {}, own)).status, 409);
  st = (await t.call('/admin/review', { id, decision: 'approve' }, own)).data;
  assert.equal(st.releases[0].status, 'approved');
  assert.deepEqual(st.upcoming, [id]);
  st = (await t.call('/admin/digest-build', {}, own)).data;
  assert.equal(st.mailMode, 'manual');
  const d = st.digests[0];
  assert.equal(d.recipients.length, 2);
  assert.ok(!d.recipients.some((r) => r.email === 'rock@example.com'));
  assert.equal(st.releases[0].status, 'sent');

  // שליחה ידנית: mailto מוכן עם הקישור האישי
  const rec = d.recipients.find((r) => r.email === 'dana@example.com');
  const comp = (await t.call('/admin/digest-mark', { id: d.id, cid: rec.cid, compose: true }, own)).data;
  assert.match(comp.mailto, /^mailto:dana%40example\.com\?subject=/);
  const key = comp.text.match(/#\/m\/([A-Za-z0-9_-]+)/)[1];
  st = (await t.call('/admin/digest-mark', { id: d.id, cid: rec.cid }, own)).data;
  assert.ok(st.digests[0].recipients.find((r) => r.cid === rec.cid).sentAt > 0);

  // החדר האישי
  const room = (await t.call('/media/room', { k: key })).data;
  assert.equal(room.releases.length, 1);
  assert.equal(room.releases[0].title, 'שיר ראשון');
  assert.equal(room.releases[0].audioKey, undefined);
  assert.equal((await t.call('/media/room', { k: 'x'.repeat(30) })).status, 404);

  // שמיעה והורדה – רק עם הקישור
  const audio = await t.get(`/audio/${id}?k=${key}&dl=1`);
  assert.equal(audio.status, 200);
  assert.match(audio.headers.get('content-disposition'), /attachment/);
  assert.equal((await t.get(`/audio/${id}?k=${'y'.repeat(30)}`)).status, 404);
  assert.equal((await t.get(`/audio/${id}`)).status, 403);
  assert.equal((await t.get(`/audio/${id}?t=${artist}`)).status, 200);

  await t.call('/media/event', { k: key, releaseId: id, type: 'visit' });
  await t.call('/media/event', { k: key, releaseId: id, type: 'play' });
  await t.call('/media/event', { k: key, releaseId: id, type: 'download' });
  assert.equal((await t.call('/media/react', { k: key, releaseId: id })).status, 400);
  const re = await t.call('/media/react', { k: key, releaseId: id, verdict: 'play', rating: 5, note: 'נשמיע ביום שלישי' });
  assert.equal(re.status, 200);
  // שיר שלא נשלח אליו – אסור
  assert.equal((await t.call('/media/react', { k: key, releaseId: 'other-song', verdict: 'play' })).status, 404);

  // האמן רואה את הנתונים – בלי מיילים
  const me = (await t.call('/me', {}, artist)).data;
  const s = me.releases[0].stats;
  // נשלח בפועל רק לדנה (השני עוד מחכה לשליחה ידנית)
  assert.equal(s.recipients, 1);
  assert.equal(s.queued, 1);
  assert.equal(s.played, 1);
  assert.equal(s.downloaded, 1);
  assert.equal(s.reactions[0].verdict, 'play');
  assert.equal(s.reactions[0].name, 'דנה');
  assert.ok(!JSON.stringify(me).includes('dana@example.com'));

  // הפסקת קבלה – לא נכלל במייל הבא, והקישור האישי נשאר
  assert.equal((await t.call('/media/unsubscribe', { k: key })).status, 200);
  assert.equal((await t.call('/media/room', { k: key })).status, 200);
  // הרשמה מחדש מבחוץ לא מבטלת את ההפסקה ולא דורסת פרטים
  assert.equal((await t.call('/media/join', { name: 'מתחזה', email: 'dana@example.com', outletName: 'אחר', consent: true })).status, 200);
  const again = (await t.call('/admin/state', {}, own)).data.contacts.find((c) => c.email === 'dana@example.com');
  assert.equal(again.name, 'דנה');
  assert.equal(again.status, 'paused');
  const { id: id2 } = await artistWithSong2(t);
  await t.call('/admin/review', { id: id2, decision: 'approve' }, own);
  t.clock.now += 60000;
  st = (await t.call('/admin/digest-build', {}, own)).data;
  assert.ok(!st.digests[0].recipients.some((r) => r.email === 'dana@example.com'));
});

async function artistWithSong2(t) {
  const token = (await t.call('/login', { email: 'noa@example.com', password: 'password123' }, '', '9.9.9.9')).data.token;
  const audio = (await t.up('audio', MP3, token)).data.key;
  const cover = (await t.up('cover', PNG, token)).data.key;
  const id = (await t.call('/release/save', { title: 'שיר שני', artistName: 'נועה', genre: 'pop', audioKey: audio, coverKey: cover, rightsOk: true, releaseDate: earliestRelease('2026-12-07') }, token)).data.release.id;
  await t.call('/release/submit', { id }, token);
  return { id };
}

test('שליחה אוטומטית (כשיש דומיין) + פתיחת מייל', async () => {
  const t = setup({ mailer: true });
  const own = await owner(t);
  const { token: artist, id } = await artistWithSong(t);
  await t.call('/admin/contact', { name: 'דנה', email: 'dana@example.com', source: 'signup' }, own);
  await t.call('/admin/review', { id, decision: 'approve' }, own);
  const st = (await t.call('/admin/digest-build', {}, own)).data;
  assert.equal(st.mailMode, 'auto');
  assert.equal(t.sent.length, 1);
  assert.match(t.sent[0].html, /להאזנה ותגובה/);
  const cid = st.digests[0].recipients[0].cid;
  assert.ok(st.digests[0].recipients[0].sentAt > 0);
  const gif = await t.get(`/o/${st.digests[0].id}/${cid}.gif`);
  assert.equal(gif.headers.get('content-type'), 'image/gif');
  assert.equal((await t.call('/me', {}, artist)).data.releases[0].stats.opened, 1);
});

test('המייל השבועי רץ רק ביום ראשון ב-9 ופעם אחת', async () => {
  const t = setup();
  const own = await owner(t);
  const { id } = await artistWithSong(t);
  await t.call('/admin/contact', { name: 'דנה', email: 'dana@example.com', source: 'signup' }, own);
  await t.call('/admin/review', { id, decision: 'approve' }, own);
  const hub = new Hub({ storage: t.storage }, t.env);
  assert.equal((await hub.weekly()).skipped, 'not-now');
  // ראשון 13.12.2026 09:00 שעון ישראל = 07:00 UTC
  t.clock.now = Date.parse('2026-12-13T07:00:00Z');
  assert.equal((await hub.weekly()).built, true);
  assert.equal((await hub.weekly()).skipped, 'done');
});

test('ייבוא רשימה: בלי מקור – לא נכנס', async () => {
  const t = setup();
  const own = await owner(t);
  const r = await t.call('/admin/contact-import', { rows: [
    { email: 'a@station.example', outletName: 'כאן גימל', source: 'public', sourceUrl: 'https://station.example' },
    { email: 'b@station.example', source: 'public' },
    { email: 'not-an-email' },
  ] }, own);
  assert.equal(r.data.added, 1);
  assert.equal(r.data.skipped.length, 2);
  const c = r.data.state.contacts.find((x) => x.email === 'a@station.example');
  assert.equal(c.outletId, 'kan-gimel');
  assert.match(c.link, /#\/m\//);
});

test('מתאים לסגנון ולמדיה', () => {
  assert.equal(wants({ medium: 'radio', genres: [] }, { medium: 'radio', genre: 'rock' }), true);
  assert.equal(wants({ medium: 'radio', genres: ['pop'] }, { medium: 'radio', genre: 'rock' }), false);
  assert.equal(wants({ medium: 'tv', genres: [] }, { medium: 'radio', genre: 'pop' }), false);
});

test('טקסט המייל ו-mailto', () => {
  const body = textBody({ name: 'דנה', releases: [{ title: 'א', artistName: 'ב' }], link: 'https://x/#/m/k', unsubscribe: 'https://x/#/m/k/stop' });
  assert.match(body, /להפסיק לקבל/);
  assert.match(mailto('a@b.co', 'נושא', body), /^mailto:a%40b\.co\?subject=/);
});
