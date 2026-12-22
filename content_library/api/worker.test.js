import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker, { Library, originAllowed, sniff } from './worker.js';
import { itemTitles, norm, similar } from './youtube.js';
import { captionScore, itemCaptions, tiktokId } from './tiktok.js';
import { dayViews, safePhoto, safePlan, safeItem, safeStats, tickPlan, topicAverages, totalViews, youtubeId } from './model.js';

// זיכרון מדומה במקום האחסון של Durable Object ובמקום הדלי
function fakeEnv(opts = {}) {
  const map = new Map();
  const storage = {
    async get(k) {
      return structuredClone(map.get(k));
    },
    async put(k, v) {
      map.set(k, structuredClone(v));
    },
    async delete(k) {
      map.delete(k);
    },
    async list({ prefix }) {
      return new Map([...map].filter(([k]) => k.startsWith(prefix)).map(([k, v]) => [k, structuredClone(v)]));
    },
  };
  const files = new Map();
  const FILES = {
    files,
    async put(k, bytes, opts) {
      files.set(k, { bytes, type: opts?.httpMetadata?.contentType });
    },
    async head(k) {
      const f = files.get(k);
      return f ? { size: f.bytes.length } : null;
    },
    async get(k, opts) {
      const f = files.get(k);
      if (!f) return null;
      let bytes = f.bytes;
      let range;
      if (Number.isFinite(opts?.range?.offset)) {
        const part = bytes.slice(opts.range.offset, opts.range.offset + opts.range.length);
        return { size: bytes.length, arrayBuffer: async () => part.buffer.slice(part.byteOffset, part.byteOffset + part.byteLength) };
      }
      const h = opts?.range?.get?.('range');
      if (h) {
        const [, a, b] = h.match(/bytes=(\d+)-(\d*)/);
        const offset = Number(a);
        const end = b ? Number(b) : bytes.length - 1;
        range = { offset, length: end - offset + 1 };
        bytes = bytes.slice(offset, end + 1);
      }
      return { body: bytes, size: f.bytes.length, range, httpMetadata: { contentType: f.type } };
    },
    async delete(keys) {
      for (const k of [].concat(keys)) files.delete(k);
    },
  };
  let obj = null;
  return {
    FILES,
    ALLOWED_ORIGINS: 'https://sifriyat-tochen.pages.dev,https://*.sifriyat-tochen.pages.dev',
    LIBRARY: { idFromName: (n) => n, get: () => ({ fetch: (req) => (obj ||= new Library({ storage }, { NOW: () => 1000, FILES, ...opts })).fetch(req) }) },
  };
}

const ORIGIN = 'https://sifriyat-tochen.pages.dev';
async function call(env, path, body = {}, { origin = ORIGIN, token = env.token } = {}) {
  const headers = { 'content-type': 'application/json' };
  if (origin) headers.origin = origin;
  if (token) headers.authorization = `Bearer ${token}`;
  const res = await worker.fetch(new Request(`https://api${path}`, { method: 'POST', headers, body: JSON.stringify(body) }), env);
  return { status: res.status, data: await res.json() };
}
async function upload(env, bytes, token = env.token) {
  const res = await worker.fetch(new Request('https://api/upload', { method: 'PUT', headers: { authorization: `Bearer ${token}` }, body: bytes }), env);
  return { status: res.status, data: await res.json() };
}
async function ownerEnv(opts) {
  const env = fakeEnv(opts);
  env.token = (await call(env, '/setup', { password: '1234' })).data.token;
  return env;
}
const MP4 = new Uint8Array([0, 0, 0, 24, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 1, 2, 3, 4, 5, 6, 7, 8]);
const JPG = new Uint8Array([0xff, 0xd8, 0xff, 0xe0, 1, 2, 3]);

test('הכול נעול עד שנכנסים', async () => {
  const env = fakeEnv();
  assert.equal((await call(env, '/status')).data.setup, true);
  assert.equal((await call(env, '/get')).status, 401);
  assert.equal((await upload(env, MP4, 'x')).status, 401);
  const r = await call(env, '/setup', { password: '1234' });
  assert.ok(r.data.token);
  assert.equal((await call(env, '/setup', { password: '9999' })).status, 409);
  assert.equal((await call(env, '/login', { password: 'nope' })).status, 401);
  assert.equal((await call(env, '/login', { password: '1234' })).status, 200);
});

test('בקשה מאתר זר נחסמת', async () => {
  const env = await ownerEnv();
  assert.equal((await call(env, '/get', {}, { origin: 'https://evil.example' })).status, 403);
  assert.equal(originAllowed('https://abc.sifriyat-tochen.pages.dev', env.ALLOWED_ORIGINS), true);
});

test('Claude עם המפתח: מעלה סרטון, שומר פריט ומספרים, אבל לא מוחק', async () => {
  const env = await ownerEnv();
  const key = (await call(env, '/claude-key')).data.key;
  assert.match(key, /^cl_/);
  const claude = { origin: null, token: key };
  const v = await upload(env, MP4, key);
  const t = await upload(env, JPG, key);
  assert.equal(v.status, 200);
  assert.match(v.data.key, /^v\/[0-9a-f]{32}\.mp4$/);
  assert.match(t.data.key, /^t\/.*\.jpg$/);
  const item = { id: '2026-12-15-bruno', title: 'ברונו', topic: 'ברונו', order: 2, thumb: t.data.key, videos: [{ label: 'קצר', key: v.data.key, file: 'bruno.mp4' }], texts: [{ label: 'טיקטוק', text: 'Keep or sell?' }] };
  assert.equal((await call(env, '/item', { item }, claude)).status, 200);
  assert.equal((await call(env, '/stats', { id: item.id, stats: { tiktok: { views: '1200', posted: '2026-12-15' } } }, claude)).status, 200);
  const all = (await call(env, '/get', {}, claude)).data;
  assert.equal(all.role, 'claude');
  assert.equal(all.items[0].videos[0].key, v.data.key);
  assert.equal(all.stats[item.id].tiktok.views, 1200);
  // פריט ישן בלי עמוד = יונייטד; פריט של חיפה חוזר עם העמוד
  assert.equal(all.items[0].page, 'united');
  assert.equal((await call(env, '/item', { item: { ...item, id: 'haifa-one', page: 'haifa', order: 3 } }, claude)).status, 200);
  assert.equal((await call(env, '/get', {}, claude)).data.items.find((i) => i.id === 'haifa-one').page, 'haifa');
  assert.equal((await call(env, '/delete', { id: item.id }, claude)).status, 403);
  assert.equal((await call(env, '/claude-key', {}, claude)).status, 403);
  // מפתח חדש – הישן מפסיק לעבוד
  await call(env, '/claude-key');
  assert.equal((await call(env, '/get', {}, claude)).status, 401);
});

test('עדכון פריט לא מוחק את המספרים, ומוחק קבצים שהוחלפו', async () => {
  const env = await ownerEnv();
  const a = (await upload(env, MP4)).data.key;
  const b = (await upload(env, MP4)).data.key;
  await call(env, '/item', { item: { id: 'x', title: 'X', videos: [{ key: a }] } });
  await call(env, '/stats', { id: 'x', stats: { youtube: { views: 50 }, notes: 'טוב' } });
  await call(env, '/item', { item: { id: 'x', title: 'X2', videos: [{ key: b }] } });
  const all = (await call(env, '/get')).data;
  assert.equal(all.items[0].title, 'X2');
  assert.equal(all.stats.x.youtube.views, 50);
  assert.equal(all.stats.x.notes, 'טוב');
  assert.equal(env.FILES.files.has(a), false);
  assert.equal(env.FILES.files.has(b), true);
  await call(env, '/delete', { id: 'x' });
  assert.equal(env.FILES.files.has(b), false);
  assert.equal((await call(env, '/get')).data.items.length, 0);
});

test('קובץ: סוג לפי התוכן, וקפיצה בנגן (206)', async () => {
  const env = await ownerEnv();
  assert.equal(sniff(new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13])), null);
  assert.equal((await upload(env, new TextEncoder().encode('<html>hello there friend'))).status, 400);
  const key = (await upload(env, MP4)).data.key;
  const res = await worker.fetch(new Request(`https://api/file/${key}`, { headers: { range: 'bytes=0-3' } }), env);
  assert.equal(res.status, 206);
  assert.equal(res.headers.get('content-range'), `bytes 0-3/${MP4.length}`);
  assert.equal(res.headers.get('content-type'), 'video/mp4');
  const dl = await worker.fetch(new Request(`https://api/file/${key}?dl=bruno.mp4`), env);
  assert.match(dl.headers.get('content-disposition'), /attachment; filename="bruno.mp4"/);
  assert.equal((await worker.fetch(new Request('https://api/file/../secret'), env)).status, 404);
});

test('נתונים ישנים / חסרים לא שוברים', () => {
  const it = safeItem({ id: 'a', title: 'A' });
  assert.equal(it.topic, 'כללי');
  assert.deepEqual(it.videos, []);
  const s = safeStats(null);
  assert.equal(s.tiktok.views, null);
  assert.equal(s.notes, '');
  assert.equal(safeStats({ instagram: { likes: -5 } }).instagram.likes, null);
});

test('מה עובד: ממוצע צפיות לנושא, רק סרטונים שעלו', () => {
  const items = [safeItem({ id: 'a', title: 'A', topic: 'ברונו' }), safeItem({ id: 'b', title: 'B', topic: 'ברונו' }), safeItem({ id: 'c', title: 'C', topic: 'משחק' }), safeItem({ id: 'd', title: 'D', topic: 'משחק' })];
  const stats = {
    a: safeStats({ tiktok: { posted: '2026-12-15', views: 100 }, youtube: { posted: '2026-12-15', views: 100 } }),
    b: safeStats({ tiktok: { posted: '2026-12-16', views: 0 } }),
    c: safeStats({ tiktok: { posted: '2026-12-16', views: 500 } }),
  };
  assert.deepEqual(topicAverages(items, stats), [
    { topic: 'משחק', avg: 500, count: 1 },
    { topic: 'ברונו', avg: 100, count: 2 },
  ]);
});

test('המבנה זהה בשרת ובאפליקציה', () => {
  assert.equal(readFileSync(new URL('./model.js', import.meta.url), 'utf8'), readFileSync(new URL('../web/src/lib/model.js', import.meta.url), 'utf8'));
});

test('אחרי יום ואחרי שבוע: נשמרים בנפרד, וסרטון בלי "שבוע" נספר לפי "יום"', () => {
  const s = safeStats({ tiktok: { views: 900, day1: { views: '300', likes: 20 } }, youtube: { day1: { views: 50 } } });
  assert.equal(s.tiktok.day1.views, 300);
  assert.equal(s.tiktok.day1.likes, 20);
  assert.equal(s.instagram.day1.views, null);
  assert.equal(totalViews(s), 950);
  assert.equal(dayViews(s), 350);
  // נתון ישן בלי day1
  assert.equal(safeStats({ tiktok: { views: 5 } }).tiktok.day1.views, null);
});

test('שעת עלייה: רק HH:MM תקינה, ישן בלי שעה עובד', () => {
  assert.equal(safeStats({ tiktok: { time: '20:30' } }).tiktok.time, '20:30');
  assert.equal(safeStats({ tiktok: { time: '25:00' } }).tiktok.time, '');
  assert.equal(safeStats({ tiktok: { posted: '2026-12-15' } }).tiktok.time, '');
});

test('צוות ממלא אינסטגרם ופייסבוק לבד: רק עם הסוד, בלי למחוק מספרים אחרים, והטופס לא דורס', async () => {
  const env = await ownerEnv();
  env.TEAM_LINK = 'L'.repeat(64);
  const item = { id: '2026-12-17-maguire', title: 'מגוואיר', topic: 'מגוואיר', videos: [], texts: [] };
  await call(env, '/item', { item });
  await call(env, '/stats', { id: item.id, stats: { tiktok: { views: 500, posted: '2026-12-17' }, notes: 'הערה' } });
  const team = (body, link = env.TEAM_LINK) => worker.fetch(new Request('https://api/team/stats', { method: 'POST', headers: { 'content-type': 'application/json', 'x-team-link': link }, body: JSON.stringify(body) }), env).then(async (r) => ({ status: r.status, data: await r.json() }));
  // בלי הסוד / סוד שגוי / בלי TEAM_LINK בשרת – נדחה
  assert.equal((await team({ id: item.id, platform: 'instagram', phase: 'day1', counts: { views: 1 } }, 'bad')).status, 403);
  assert.equal((await team({ id: item.id, platform: 'instagram', phase: 'day1', counts: { views: 1 } }, '')).status, 403);
  // /team-stats לא נגיש ישירות
  assert.equal((await call(env, '/team-stats', { id: item.id, platform: 'instagram', counts: { views: 9 } })).status, 404);
  // אחרי יום: רק המספרים שהגיעו; תאריך ושעה מהפרסום
  let r = await team({ id: item.id, platform: 'instagram', phase: 'day1', counts: { views: 1500, likes: 80 }, posted: '2026-12-17', time: '20:00' });
  assert.equal(r.status, 200);
  assert.equal(r.data.stats.instagram.day1.views, 1500);
  assert.equal(r.data.stats.instagram.day1.shares, null);
  assert.equal(r.data.stats.instagram.posted, '2026-12-17');
  assert.equal(r.data.stats.instagram.time, '20:00');
  assert.equal(r.data.stats.tiktok.views, 500);
  assert.equal(r.data.stats.notes, 'הערה');
  r = await team({ id: item.id, platform: 'facebook', phase: 'week', counts: { views: 300, comments: 4 }, posted: '2026-12-17', time: '20:00' });
  assert.equal(r.data.stats.facebook.views, 300);
  assert.equal((await team({ id: item.id, platform: 'myspace', phase: 'week', counts: {} })).status, 400);
  assert.equal((await team({ id: 'nope', platform: 'instagram', phase: 'week', counts: {} })).status, 404);
  // הטופס פתוח מלפני העדכון (שדות ריקים) – לא מוחק את מה שצוות מילא
  await call(env, '/stats', { id: item.id, stats: { tiktok: { views: 700, posted: '2026-12-17' } } });
  const s = (await call(env, '/get')).data.stats[item.id];
  assert.equal(s.tiktok.views, 700);
  assert.equal(s.instagram.day1.views, 1500);
  assert.equal(s.facebook.views, 300);
  // פייסבוק נספר בסך הצפיות
  assert.equal(totalViews(s), 700 + 1500 + 300);
  delete env.TEAM_LINK;
  assert.equal((await team({ id: item.id, platform: 'instagram', phase: 'day1', counts: { views: 1 } }, 'x')).status, 403);
});

test('קטגוריה: ברירת מחדל לפי נושא, וערך מפורש נשמר', () => {
  assert.equal(safeItem({ id: 'a', topic: 'סיפור' }).category, 'story');
  assert.equal(safeItem({ id: 'b', topic: 'ניתוח משחק' }).category, 'now');
  assert.equal(safeItem({ id: 'c', topic: 'ברונו', category: 'story' }).category, 'story');
  assert.equal(safeItem({ id: 'd', category: 'bogus' }).category, 'now');
});

test('עמוד: פריט ישן = יונייטד, חיפה נשמר', () => {
  assert.equal(safeItem({ id: 'a' }).page, 'united');
  assert.equal(safeItem({ id: 'b', page: 'bogus' }).page, 'united');
  assert.equal(safeItem({ id: 'c', page: 'haifa' }).page, 'haifa');
});

test('לוח תכנון: נשמר בנפרד, מסונן, ונמחק עם הסרטון', async () => {
  const env = await ownerEnv();
  await call(env, '/item', { item: { id: 'p', title: 'P' } });
  const plan = [
    { key: 'abcd1', video: 'חלק 1', platforms: ['tiktok', 'bogus'], date: '2026-12-18', time: '21:00' },
    { video: 'בלי רשת', platforms: [], date: '2026-12-19' },
    { video: 'בלי תאריך', platforms: ['youtube'] },
  ];
  const r = await call(env, '/plan', { id: 'p', plan });
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.plan, [{ key: 'abcd1', video: 'חלק 1', platforms: ['tiktok'], date: '2026-12-18', time: '21:00', done: false, note: '' }]);
  assert.equal((await call(env, '/plan', { id: 'nope', plan })).status, 404);
  // עדכון הפריט לא נוגע בתכנון
  await call(env, '/item', { item: { id: 'p', title: 'P2' } });
  assert.equal((await call(env, '/get')).data.plans.p.length, 1);
  await call(env, '/delete', { id: 'p' });
  assert.equal((await call(env, '/get')).data.plans.p, undefined);
  assert.equal(safePlan('x').length, 0);
});

test('יוטיוב: מזהה מקישור', () => {
  assert.equal(youtubeId('https://youtube.com/shorts/abcdefghijk?feature=share'), 'abcdefghijk');
  assert.equal(youtubeId('https://www.youtube.com/watch?v=abcdefghijk&t=3'), 'abcdefghijk');
  assert.equal(youtubeId('https://youtu.be/abcdefghijk'), 'abcdefghijk');
  assert.equal(youtubeId('https://evil.com/shorts/abcdefghijk'), '');
  assert.equal(youtubeId('https://youtube.com/shorts/short'), '');
  // נתונים ישנים בלי קישור
  assert.equal(safeStats({ youtube: { views: 3 } }).youtube.link, '');
  assert.equal(safeStats({ youtube: { link: 'javascript:alert(1)' } }).youtube.link, '');
});

test('יוטיוב: מפתח רק לבעלים, מספרים מתמלאים לבד (גם בחלק של סדרה), בלי שיתופים', async () => {
  const now = Date.parse('2026-12-20T18:00:00Z');
  const calls = [];
  const FETCH = async (url, init) => {
    calls.push({ url, key: init?.headers?.['x-goog-api-key'] });
    return new Response(
      JSON.stringify({
        items: [
          { id: 'AAAAAAAAAAA', snippet: { publishedAt: '2026-12-19T16:00:00Z' }, statistics: { viewCount: '1200', likeCount: '90', commentCount: '7' } },
          { id: 'BBBBBBBBBBB', snippet: { publishedAt: '2026-12-15T16:00:00Z' }, statistics: { viewCount: '5000', likeCount: '300' } },
        ],
      }),
      { status: 200 },
    );
  };
  const env = await ownerEnv({ NOW: () => now, FETCH });
  const KEY = 'AIza' + 'x'.repeat(35);
  await call(env, '/item', { item: { id: 's', title: 'S', videos: [] } });
  await call(env, '/stats', {
    id: 's',
    stats: { youtube: { link: 'https://youtube.com/shorts/AAAAAAAAAAA' }, parts: [{ label: 'חלק 2', youtube: { link: 'https://youtu.be/BBBBBBBBBBB' } }, { label: 'חלק 3', youtube: { link: 'https://youtu.be/CCCCCCCCCCC' } }] },
  });
  assert.equal((await call(env, '/youtube-sync')).status, 400);
  assert.equal((await call(env, '/youtube-key', { key: 'nope' })).status, 400);
  const r = await call(env, '/youtube-key', { key: KEY });
  assert.equal(r.status, 200);
  assert.equal(r.data.last.ok, true);
  assert.match(r.data.last.note, /נמצאו 2/);
  assert.match(r.data.last.note, /1 קישורים לא נמצאו/);
  // המפתח בכותרת, לא בכתובת
  assert.equal(calls[0].key, KEY);
  assert.ok(!calls[0].url.includes(KEY));
  const info = (await call(env, '/youtube-info')).data;
  assert.equal(info.has, true);
  assert.ok(!JSON.stringify(info).includes(KEY));
  const s = (await call(env, '/get')).data.stats.s;
  assert.equal(s.youtube.views, 1200);
  assert.equal(s.youtube.day1.views, 1200);
  assert.equal(s.youtube.shares, null);
  assert.equal(s.youtube.posted, '2026-12-19');
  assert.equal(s.youtube.time, '18:00');
  const p2 = s.parts.find((p) => p.label === 'חלק 2');
  assert.equal(p2.youtube.views, 5000);
  // בן 10 ימים – "אחרי יום" לא מתמלא במספר מאוחר
  assert.equal(p2.youtube.day1.views, null);
  assert.equal(p2.youtube.comments, null);
  // שמירה מהטופס בלי הקישור לא מוחקת אותו
  await call(env, '/stats', { id: 's', stats: { tiktok: { views: 5 } } });
  assert.equal((await call(env, '/get')).data.stats.s.youtube.link, 'https://youtube.com/shorts/AAAAAAAAAAA');
  // שגיאה מגוגל – בלי כתובות
  const bad = await ownerEnv({ NOW: () => now, FETCH: async () => new Response(JSON.stringify({ error: { message: 'API key not valid. See https://x.y/z?key=abc' } }), { status: 400 }) });
  await call(bad, '/item', { item: { id: 's', title: 'S' } });
  await call(bad, '/stats', { id: 's', stats: { youtube: { link: 'https://youtu.be/AAAAAAAAAAA' } } });
  const e = (await call(bad, '/youtube-key', { key: KEY })).data.last;
  assert.match(e.error, /API key not valid/);
  assert.ok(!e.error.includes('http'));
  // מחיקה
  assert.equal((await call(env, '/youtube-key', { key: '' })).data.has, false);
});

test('יוטיוב: כותרות מהפריט, כולל חלקים בסדרה', () => {
  const series = safeItem({
    id: 'm', title: 'M', videos: ['חלק 1', 'חלק 2'].map((label, i) => ({ label, key: `v/${String(i).repeat(32)}.mp4` })),
    texts: [{ label: 'יוטיוב שורטס – כותרות ותיאורים לכל החלקים', text: 'YouTube Shorts\nPart 1/2\nTitle: The flight home 🕊️ Munich · Part 1/2 #shorts\nDescription:\nbla\n\nPart 2/2\nTitle: They never made it home 🕊️ #shorts' }],
  });
  assert.deepEqual(itemTitles(series), [{ title: norm('The flight home Munich Part 1 2'), part: 'חלק 1' }, { title: norm('They never made it home'), part: 'חלק 2' }]);
  const one = safeItem({ id: 'o', title: 'O', texts: [{ label: 'כותרת ליוטיוב', text: 'Bottom at Christmas? Only 4 of 34 survived 😳 #shorts' }, { label: 'תיאור ליוטיוב', text: 'long description here' }] });
  assert.deepEqual(itemTitles(one), [{ title: 'bottom at christmas only 4 of 34 survived', part: '' }]);
  assert.ok(similar(norm('Bottom at Christmas? Only 4 of 34 survived #shorts'), itemTitles(one)[0].title) === 1);
  assert.ok(similar(norm('Something else entirely'), itemTitles(one)[0].title) < 0.75);
  // כותרת מקוצרת (בלי Part 1/2) עדיין מזוהה, עם החלק
  assert.ok(similar(norm('The flight home 🕊️ Munich'), norm('The flight home Munich Part 1 2')) < 0.75);
  assert.ok(similar(norm('The flight home they never finished 🕊️ Munich 1958'), norm('The flight home they never finished Munich 1958 Part 1/5')) >= 0.75);
});

test('יוטיוב: סרטון חדש בערוץ מתחבר לבד לפי הכותרת, ולא מזוהה – לחיבור ידני', async () => {
  const now = Date.parse('2026-12-20T18:00:00Z');
  const urls = [];
  const FETCH = async (url) => {
    urls.push(url);
    const body = url.includes('/channels?')
      ? { items: [{ contentDetails: { relatedPlaylists: { uploads: 'UUxyz' } } }] }
      : url.includes('/playlistItems?')
        ? {
            items: [
              { snippet: { title: 'They never made it home 🕊️ #shorts', publishedAt: '2026-12-19T19:00:00Z', resourceId: { videoId: 'PPPPPPPPPPP' } } },
              { snippet: { title: 'Bottom at Christmas? Only 4 of 34 survived 😳 #shorts', publishedAt: '2026-12-18T19:00:00Z', resourceId: { videoId: 'RRRRRRRRRRR' } } },
              { snippet: { title: 'Random vlog', publishedAt: '2026-12-19T10:00:00Z', resourceId: { videoId: 'XXXXXXXXXXX' } } },
            ],
          }
        : { items: [{ id: 'PPPPPPPPPPP', snippet: { publishedAt: '2026-12-19T19:00:00Z' }, statistics: { viewCount: '50' } }, { id: 'RRRRRRRRRRR', snippet: { publishedAt: '2026-12-18T19:00:00Z' }, statistics: { viewCount: '70' } }, { id: 'XXXXXXXXXXX', snippet: { publishedAt: '2026-12-19T10:00:00Z' }, statistics: { viewCount: '9' } }] };
    return new Response(JSON.stringify(body), { status: 200 });
  };
  const env = await ownerEnv({ NOW: () => now, FETCH });
  await call(env, '/item', { item: { id: 'm', title: 'M', page: 'united', videos: ['חלק 1', 'חלק 2'].map((label, i) => ({ label, key: `v/${String(i).repeat(32)}.mp4` })), texts: [{ label: 'יוטיוב שורטס', text: 'Part 1/2\nTitle: The flight home\nPart 2/2\nTitle: They never made it home 🕊️ #shorts' }] } });
  await call(env, '/item', { item: { id: 'r', title: 'R', page: 'united', texts: [{ label: 'כותרת ליוטיוב', text: 'Bottom at Christmas? Only 4 of 34 survived 😳 #shorts' }] } });
  assert.equal((await call(env, '/youtube-channel', { page: 'united', handle: 'bad handle!' })).status, 400);
  assert.equal((await call(env, '/youtube-channel', { page: 'united', handle: 'WeloveUnited777' })).data.channels.united, '@WeloveUnited777');
  const r = await call(env, '/youtube-key', { key: 'AIza' + 'k'.repeat(35) });
  assert.match(r.data.last.note, /חוברו לבד 2/);
  assert.match(r.data.last.note, /1 סרטונים חדשים לא זוהו/);
  const st = (await call(env, '/get')).data.stats;
  assert.equal(st.m.parts.find((p) => p.label === 'חלק 2').youtube.views, 50);
  assert.equal(st.r.youtube.views, 70);
  const info = (await call(env, '/youtube-info')).data;
  assert.deepEqual(info.unmatched.map((u) => u.vid), ['XXXXXXXXXXX']);
  // הערוץ נשמר – בבדיקה הבאה לא שואלים שוב
  const before = urls.filter((u) => u.includes('/channels?')).length;
  await call(env, '/youtube-sync');
  assert.equal(urls.filter((u) => u.includes('/channels?')).length, before);
  // חיבור ידני
  const l = await call(env, '/youtube-link', { vid: 'XXXXXXXXXXX', id: 'm', part: 'חלק 1' });
  assert.equal(l.status, 200);
  assert.deepEqual(l.data.unmatched, []);
  assert.equal(l.data.stats.parts.find((p) => p.label === 'חלק 1').youtube.views, 9);
});

test('טיק-טוק: כיתובים מהפריט וזיהוי', () => {
  const series = safeItem({
    id: 'm', title: 'M', videos: ['חלק 1', 'חלק 2'].map((label, i) => ({ label, key: `v/${String(i).repeat(32)}.mp4` })),
    texts: [{ label: 'כיתובים לכל החלקים', text: '# Munich – TikTok series\nHashtags for all parts: #MUFC\n\nPart 1/2\nThe most exciting young team in England. And a flight home they never finished. 🕊️\n\nPart 2/2 (final)\nThey made the semi-finals. They never made it home.' }, { label: 'תגובה ראשונה', text: 'Who do you remember?' }],
  });
  const c = itemCaptions(series);
  assert.deepEqual(c.map((x) => x.part), ['חלק 1', 'חלק 2']);
  const tk = norm('They made the semi-finals. They never made it home. 🕊️ #ManchesterUnited #MUFC (AI-generated illustrations)').split(' ').slice(0, 15);
  assert.ok(captionScore(tk, c[1].words) >= 0.7);
  assert.ok(captionScore(tk, c[0].words) < 0.7);
  const he = safeItem({ id: 'h', title: 'H', texts: [{ label: 'תיאור לטיקטוק ולאינסטגרם', text: '10:0 על מכבי תל אביב 😳💚 ההפסד הכי גדול\n#מכביחיפה' }] });
  assert.equal(itemCaptions(he).length, 1);
  assert.equal(tiktokId('https://www.tiktok.com/@fc.green.love/video/7449999999999999999?x=1'), '7449999999999999999');
  assert.equal(tiktokId('https://evil.com/@a/video/123456789'), '');
});

test('טיק-טוק: חיבור חשבון, מספרים מתמלאים לבד, ומה שלא זוהה – לחיבור ידני', async () => {
  const now = Date.parse('2026-12-21T12:00:00Z');
  const sec = (iso) => Date.parse(iso) / 1000;
  const calls = [];
  const FETCH = async (url, init = {}) => {
    calls.push({ url, init });
    if (url.includes('/oauth/token/')) {
      const p = new URLSearchParams(init.body);
      if (p.get('code') === 'bad') return new Response(JSON.stringify({ error: 'invalid_grant', error_description: 'Authorization code is expired.' }), { status: 400 });
      return new Response(JSON.stringify({ access_token: 'act.1', refresh_token: 'rft.1', expires_in: 86400, refresh_expires_in: 31536000, open_id: 'o1' }));
    }
    if (url.includes('/user/info/')) return new Response(JSON.stringify({ data: { user: { display_name: 'FC Green Love' } } }));
    if (url.includes('/video/list/')) {
      assert.equal(init.headers.authorization, 'Bearer act.1');
      return new Response(JSON.stringify({ data: { has_more: false, videos: [
        { id: '7000000000000000001', video_description: '10:0 על מכבי תל אביב 😳💚 ההפסד הכי גדול בתולדות הצהובים #מכביחיפה', create_time: sec('2026-12-20T09:00:00Z'), share_url: 'https://www.tiktok.com/@fc.green.love/video/7000000000000000001?is_from_webapp=1', view_count: 4100, like_count: 230, comment_count: 41, share_count: 12 },
        { id: '7000000000000000002', video_description: 'משהו אחר לגמרי', create_time: sec('2026-12-19T09:00:00Z'), share_url: 'https://www.tiktok.com/@fc.green.love/video/7000000000000000002', view_count: 50, like_count: 1, comment_count: 0, share_count: 0 },
      ] }, error: { code: 'ok' } }));
    }
    return new Response('{}', { status: 404 });
  };
  const env = await ownerEnv({ NOW: () => now, FETCH, PUBLIC_API: 'https://api.test' });
  await call(env, '/item', { item: { id: 'h', title: 'הקלאסיקו', page: 'haifa', created: '2026-12-19', texts: [{ label: 'תיאור לטיקטוק ולאינסטגרם', text: '10:0 על מכבי תל אביב 😳💚 ההפסד הכי גדול בתולדות הצהובים – בחיפה.\n#מכביחיפה' }] } });
  await call(env, '/item', { item: { id: 'o', title: 'אחר', page: 'haifa', created: '2026-12-18' } });
  assert.equal((await call(env, '/tiktok-connect', { page: 'haifa' })).status, 400);
  assert.equal((await call(env, '/tiktok-app', { secret: 'x' })).status, 400);
  assert.equal((await call(env, '/tiktok-app', { secret: 'S'.repeat(32), key: 'bad key!' })).status, 400);
  assert.equal((await call(env, '/tiktok-app', { secret: 'S'.repeat(32), key: 'sbawtestkey123' })).status, 200);
  const info0 = (await call(env, '/tiktok-info')).data;
  assert.equal(info0.app, true);
  assert.ok(!JSON.stringify(info0).includes('SSSS'));
  const { url } = (await call(env, '/tiktok-connect', { page: 'haifa' })).data;
  const u = new URL(url);
  assert.equal(u.searchParams.get('client_key'), 'sbawtestkey123');
  assert.equal(u.searchParams.get('redirect_uri'), 'https://api.test/tiktok/callback');
  assert.match(u.searchParams.get('scope'), /video\.list/);
  const state = u.searchParams.get('state');
  // state מזויף – נדחה
  let r = await worker.fetch(new Request('https://api/tiktok/callback?code=c&state=nope'), env);
  assert.equal(r.status, 400);
  // /tiktok-callback לא נגיש ב-POST
  assert.equal((await call(env, '/tiktok-callback', { code: 'c', state })).status, 404);
  r = await worker.fetch(new Request(`https://api/tiktok/callback?code=c&state=${state}`), env);
  assert.equal(r.status, 200);
  assert.match(await r.text(), /חובר/);
  // אותו state לא עובד פעמיים
  assert.equal((await worker.fetch(new Request(`https://api/tiktok/callback?code=c&state=${state}`), env)).status, 400);
  const info = (await call(env, '/tiktok-info')).data;
  assert.equal(info.accounts.haifa.name, 'FC Green Love');
  assert.ok(!JSON.stringify(info).includes('act.1'));
  assert.match(info.last.note, /חוברו לבד 1/);
  const s = (await call(env, '/get')).data.stats.h;
  assert.equal(s.tiktok.views, 4100);
  assert.equal(s.tiktok.shares, 12);
  assert.equal(s.tiktok.day1.views, 4100);
  assert.equal(s.tiktok.link, 'https://www.tiktok.com/@fc.green.love/video/7000000000000000001');
  assert.equal(s.tiktok.posted, '2026-12-20');
  assert.deepEqual(info.unmatched.map((x) => x.vid), ['7000000000000000002']);
  const l = await call(env, '/tiktok-link', { vid: '7000000000000000002', id: 'o', part: '' });
  assert.equal(l.status, 200);
  assert.equal(l.data.stats.tiktok.views, 50);
  assert.deepEqual(l.data.unmatched, []);
  // ניתוק
  await call(env, '/tiktok-disconnect', { page: 'haifa' });
  assert.deepEqual((await call(env, '/tiktok-info')).data.accounts, {});
});

test('טיק-טוק: שליחת סרטון כטיוטה לתיבה (בחלקים), רק אחרי חיבור עם העלאה', async () => {
  const now = Date.parse('2026-12-21T12:00:00Z');
  const puts = [];
  let scope = 'user.info.basic,video.list';
  const FETCH = async (url, init = {}) => {
    if (url.includes('/oauth/token/')) return new Response(JSON.stringify({ access_token: 'act.1', refresh_token: 'rft.1', expires_in: 86400, open_id: 'o1', scope }));
    if (url.includes('/user/info/')) return new Response(JSON.stringify({ data: { user: { display_name: 'FC Green Love' } } }));
    if (url.includes('/video/list/')) return new Response(JSON.stringify({ data: { has_more: false, videos: [] }, error: { code: 'ok' } }));
    if (url.includes('/inbox/video/init/')) {
      const b = JSON.parse(init.body);
      assert.equal(b.source_info.source, 'FILE_UPLOAD');
      puts.push({ init: b.source_info });
      return new Response(JSON.stringify({ data: { publish_id: 'v_inbox_1', upload_url: 'https://upload.tiktok.test/u?x=1' }, error: { code: 'ok' } }));
    }
    if (url.startsWith('https://upload.tiktok.test/')) {
      assert.equal(init.method, 'PUT');
      puts.push({ range: init.headers['content-range'], len: init.body.byteLength });
      return new Response('', { status: puts.length % 3 === 0 ? 201 : 206 });
    }
    if (url.includes('/status/fetch/')) return new Response(JSON.stringify({ data: { status: 'SEND_TO_USER_INBOX' }, error: { code: 'ok' } }));
    return new Response('{}', { status: 404 });
  };
  const env = await ownerEnv({ NOW: () => now, FETCH });
  const big = new Uint8Array(23 * 1024 * 1024);
  big.set([0, 0, 0, 0x18, 0x66, 0x74, 0x79, 0x70, 0x69, 0x73, 0x6f, 0x6d, 0, 0]);
  const key = (await upload(env, big)).data.key;
  await call(env, '/item', { item: { id: 'h', title: 'ה-3:1', page: 'haifa', videos: [{ label: 'קצר', key, file: 'a.mp4' }] } });
  // לא מחובר
  assert.match((await call(env, '/tiktok-draft', { id: 'h' })).data.error, /לא מחובר/);
  await call(env, '/tiktok-app', { secret: 'S'.repeat(32), key: 'sbawtestkey123' });
  const connect = async () => {
    const st = new URL((await call(env, '/tiktok-connect', { page: 'haifa' })).data.url).searchParams.get('state');
    await worker.fetch(new Request(`https://api/tiktok/callback?code=c&state=${st}`), env);
  };
  await connect();
  // חיבור ישן בלי video.upload – צריך לחבר מחדש
  assert.equal((await call(env, '/tiktok-info')).data.accounts.haifa.upload, false);
  assert.match((await call(env, '/tiktok-draft', { id: 'h' })).data.error, /לחבר מחדש/);
  scope = 'user.info.basic,video.list,video.upload';
  await connect();
  assert.equal((await call(env, '/tiktok-info')).data.accounts.haifa.upload, true);
  const r = await call(env, '/tiktok-draft', { id: 'h', video: 0 });
  assert.equal(r.status, 200);
  assert.equal(r.data.publishId, 'v_inbox_1');
  const size = big.length;
  assert.deepEqual(puts[0].init, { source: 'FILE_UPLOAD', video_size: size, chunk_size: 10 * 1024 * 1024, total_chunk_count: 2 });
  assert.equal(puts[1].range, `bytes 0-${10 * 1024 * 1024 - 1}/${size}`);
  assert.equal(puts[2].range, `bytes ${10 * 1024 * 1024}-${size - 1}/${size}`);
  assert.equal(puts[1].len + puts[2].len, size);
  const d = (await call(env, '/tiktok-drafts', { id: 'h' })).data.drafts;
  assert.equal(d[0].status, 'SEND_TO_USER_INBOX');
  // סרטון לא קיים
  assert.equal((await call(env, '/tiktok-draft', { id: 'nope' })).status, 404);
  // בלי כניסה – אסור
  assert.equal((await call(env, '/tiktok-draft', { id: 'h' }, { token: 'x' })).status, 401);
});

test('טיק-טוק: חלוקה לחלקים', async () => {
  const { chunkPlan } = await import('./tiktok.js');
  const MB = 1024 * 1024;
  assert.deepEqual(chunkPlan(3 * MB), { chunk: 3 * MB, count: 1 });
  assert.deepEqual(chunkPlan(7 * MB), { chunk: 7 * MB, count: 1 });
  assert.deepEqual(chunkPlan(12 * MB), { chunk: 12 * MB, count: 1 });
  assert.deepEqual(chunkPlan(20565663), { chunk: 20565663, count: 1 });
  assert.deepEqual(chunkPlan(25 * MB), { chunk: 10 * MB, count: 2 });
  assert.deepEqual(chunkPlan(95 * MB), { chunk: 10 * MB, count: 9 });
});

// ---- בנק תמונות ----
const PNG = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, 1, 2, 3, 4]);
async function photoUp(env, bytes, params, token = env.token) {
  const q = new URLSearchParams(params).toString();
  const res = await worker.fetch(new Request(`https://api/photo-upload?${q}`, { method: 'PUT', headers: { authorization: `Bearer ${token}` }, body: bytes }), env);
  return { status: res.status, data: await res.json() };
}

test('בנק תמונות: העלאה, רשימה לפי עמוד ועדכון', async () => {
  const env = await ownerEnv();
  const claudeKey = (await call(env, '/claude-key')).data.key;
  const a = await photoUp(env, JPG, { page: 'united', name: 'שחקן א', kind: 'player', w: '800', h: '600' });
  assert.equal(a.status, 200);
  assert.match(a.data.photo.key, /^p\/[0-9a-f]{32}\.jpg$/);
  assert.equal(a.data.photo.w, 800);
  assert.ok(env.FILES.files.has(a.data.photo.key));
  // Claude יכול להעלות
  const b = await photoUp(env, PNG, { page: 'haifa', name: 'אצטדיון', kind: 'stadium' }, claudeKey);
  assert.equal(b.status, 200);
  assert.match(b.data.photo.key, /\.png$/);
  assert.equal((await call(env, '/photos')).data.photos.length, 2);
  const haifa = (await call(env, '/photos', { page: 'haifa' })).data.photos;
  assert.deepEqual(haifa.map((p) => p.name), ['אצטדיון']);
  // עדכון שם וסוג (גם Claude); סוג לא מוכר לא משנה
  const up = await call(env, '/photo-update', { id: a.data.photo.id, name: 'שם חדש', kind: 'coach' }, { origin: null, token: claudeKey });
  assert.equal(up.data.photo.name, 'שם חדש');
  assert.equal(up.data.photo.kind, 'coach');
  assert.equal((await call(env, '/photo-update', { id: a.data.photo.id, kind: 'nope' })).data.photo.kind, 'coach');
  assert.equal((await call(env, '/photo-update', { id: 'ffffffff' })).status, 404);
  // הקובץ מוגש
  const file = await worker.fetch(new Request(`https://api/file/${a.data.photo.key}`), env);
  assert.equal(file.status, 200);
});

test('בנק תמונות: Claude לא מוחק, הבעלים מוחק (והקובץ יוצא מהדלי)', async () => {
  const env = await ownerEnv();
  const claudeKey = (await call(env, '/claude-key')).data.key;
  const { photo } = (await photoUp(env, JPG, { page: 'united', name: 'x', kind: 'fans' })).data;
  assert.equal((await call(env, '/photo-delete', { id: photo.id }, { origin: null, token: claudeKey })).status, 403);
  assert.equal((await call(env, '/photos')).data.photos.length, 1);
  assert.equal((await call(env, '/photo-delete', { id: photo.id })).status, 200);
  assert.equal((await call(env, '/photos')).data.photos.length, 0);
  assert.equal(env.FILES.files.has(photo.key), false);
  assert.equal((await call(env, '/photo-delete', { id: photo.id })).status, 404);
});

test('בנק תמונות: סוג קובץ, גודל, עמוד וסיסמה', async () => {
  const env = await ownerEnv();
  assert.equal((await photoUp(env, MP4, { page: 'united', kind: 'player' })).status, 400);
  assert.equal((await photoUp(env, new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13]), { page: 'united', kind: 'player' })).status, 400);
  const big = new Uint8Array(8 * 1024 * 1024 + 1);
  big.set([0xff, 0xd8, 0xff]);
  assert.equal((await photoUp(env, big, { page: 'united', kind: 'player' })).status, 413);
  assert.equal((await photoUp(env, JPG, { page: 'nowhere', kind: 'player' })).status, 400);
  assert.equal((await photoUp(env, JPG, { page: 'united', kind: 'nope' })).status, 400);
  assert.equal((await photoUp(env, JPG, { page: 'united', kind: 'player' }, 'bad')).status, 401);
  assert.equal(env.FILES.files.size, 0);
});

test('safePhoto: רשומה חסרה מקבלת ברירות מחדל', () => {
  assert.deepEqual(safePhoto({ id: 'abcdef12', name: ' x ' }), { id: 'abcdef12', page: 'united', name: 'x', kind: 'other', key: '', w: 0, h: 0, created: 0 });
  assert.equal(safePhoto(null).id, '');
});

test('סימון אוטומטי בלוח: סרטון שנרשם שעלה נסגר לבד, ומועד שחסרה בו רשת נשאר פתוח', async () => {
  const plan = safePlan([
    { key: 'aaaa', platforms: ['tiktok'], date: '2026-12-22' },
    { key: 'bbbb', platforms: ['youtube', 'instagram'], date: '2026-12-22' },
  ]);
  const next = tickPlan(plan, safeStats({ tiktok: { posted: '2026-12-22' }, youtube: { posted: '2026-12-22' } }));
  assert.deepEqual(next.map((e) => e.done), [true, false]);
  assert.equal(tickPlan(next, safeStats({ tiktok: { posted: '2026-12-22' } })), null);
  // קצר וארוך באותה רשת: רק המועד של יום ההעלאה
  const two = safePlan([{ key: 'aaaa', video: 'ארוך', platforms: ['youtube'], date: '2026-12-20' }, { key: 'bbbb', video: 'קצר', platforms: ['youtube'], date: '2026-12-22' }]);
  assert.deepEqual(tickPlan(two, safeStats({ youtube: { posted: '2026-12-20' } })).map((e) => e.done), [true, false]);
});

test('/refresh: נעול, מחזיר את הספרייה, והלוח נשמר מסומן', async () => {
  const env = fakeEnv();
  assert.equal((await call(env, '/refresh')).status, 401);
  env.token = (await call(env, '/setup', { password: '1234' })).data.token;
  await call(env, '/item', { item: { id: 'x', title: 'X' } });
  await call(env, '/plan', { id: 'x', plan: [{ key: 'aaaa', platforms: ['tiktok'], date: '2026-12-22' }] });
  await call(env, '/stats', { id: 'x', stats: { tiktok: { posted: '2026-12-22' } } });
  const r = (await call(env, '/refresh')).data;
  assert.equal(r.plans.x[0].done, true);
  assert.equal(r.items.length, 1);
  assert.deepEqual(r.drafts, []);
});
