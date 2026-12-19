import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker, { Library, originAllowed, sniff } from './worker.js';
import { itemTitles, norm, similar } from './youtube.js';
import { dayViews, safePlan, safeItem, safeStats, topicAverages, totalViews, youtubeId } from './model.js';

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
    async get(k, opts) {
      const f = files.get(k);
      if (!f) return null;
      let bytes = f.bytes;
      let range;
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
    LIBRARY: { idFromName: (n) => n, get: () => ({ fetch: (req) => (obj ||= new Library({ storage }, { NOW: () => 1000, ...opts })).fetch(req) }) },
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
          { id: 'BBBBBBBBBBB', snippet: { publishedAt: '2026-12-10T16:00:00Z' }, statistics: { viewCount: '5000', likeCount: '300' } },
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
