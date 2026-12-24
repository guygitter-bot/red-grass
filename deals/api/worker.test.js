import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker, { sharePage } from './worker.js';
import { fakeNamespace } from './fake.js';
import { safeDeal, safeCoupon, safeUrl, discountOf, isLive } from './model.js';
import { readWrite, WRITE_TOOL } from './ai.js';

const ORIGIN = 'https://ronis-wishlist.pages.dev';
let env;
let now;

beforeEach(() => {
  now = Date.UTC(2026, 11, 24, 10);
  env = {
    ANTHROPIC_API_KEY: 'k', DAILY_AI: '2', SITE_URL: ORIGIN, NOW: () => now,
    ALLOWED_ORIGIN_RE: readFileSync(new URL('./wrangler.toml', import.meta.url), 'utf8').match(/ALLOWED_ORIGIN_RE = "(.*)"/)[1].replace(/\\\\/g, '\\'),
  };
  env.SITE = fakeNamespace(env);
});

const call = async (path, body = {}, token = '', origin = ORIGIN) => {
  const r = await worker.fetch(new Request('https://api.test' + path, {
    method: 'POST', headers: { origin, 'content-type': 'application/json', authorization: token ? `Bearer ${token}` : '' }, body: JSON.stringify(body),
  }), env);
  return { status: r.status, data: await r.json() };
};
const get = (path) => worker.fetch(new Request('https://api.test' + path), env);
const admin = async () => (await call('/auth/setup', { password: 'secret123' })).data.token;

test('model.js זהה בשרת ובאתר', () => {
  assert.equal(readFileSync(new URL('./model.js', import.meta.url), 'utf8'), readFileSync(new URL('../web/src/lib/model.js', import.meta.url), 'utf8'));
});

test('דיל ישן / חסר לא נשבר, הנחה מחושבת, רק קישורי https', () => {
  const d = safeDeal({ title: '  מתלה  ', price: '19.9', was: 10, url: 'http://x.com' });
  assert.equal(d.title, 'מתלה');
  assert.equal(d.was, 0); // מחיר "לפני" נמוך מהמחיר – לא נחשב
  assert.equal(d.url, '');
  assert.equal(d.active, true);
  assert.equal(safeUrl('javascript:alert(1)'), '');
  assert.equal(safeUrl('https://s.click.aliexpress.com/e/_abc'), 'https://s.click.aliexpress.com/e/_abc');
  assert.equal(discountOf(30, 100), 70);
  assert.equal(discountOf(30, 0), 0);
  assert.equal(safeCoupon({ code: ' SAVE 5 ' }).code, 'SAVE5');
  assert.equal(isLive(safeDeal({ title: 'x', url: 'https://a.com', expires: 5 }), 10), false);
});

test('CORS: בקשות רק מהאתר', async () => {
  assert.equal((await call('/site', {}, '', 'https://evil.example')).status, 403);
  assert.equal((await call('/site', {}, '', 'https://abc123.ronis-wishlist.pages.dev')).status, 200);
  assert.equal((await call('/site', {}, '', 'https://ronis-wishlist-x.pages.dev')).status, 403);
  assert.equal((await call('/site', {}, '', 'https://ronis-wishlist.pages.dev.evil.com')).status, 403);
});

test('סיסמה: נקבעת פעם אחת, כניסה, נעילה אחרי 6 טעויות, החלפה מנתקת', async () => {
  assert.deepEqual((await call('/auth/status')).data, { hasPassword: false });
  assert.equal((await call('/admin/state')).status, 401);
  assert.equal((await call('/auth/setup', { password: 'short' })).status, 400);
  const t = await admin();
  assert.equal((await call('/auth/setup', { password: 'other1234' })).status, 409);
  assert.equal((await call('/admin/state', {}, t)).status, 200);
  for (let i = 0; i < 5; i++) assert.equal((await call('/auth/login', { password: 'wrong' })).status, 401);
  assert.equal((await call('/auth/login', { password: 'secret123' })).status, 200);
  for (let i = 0; i < 6; i++) await call('/auth/login', { password: 'wrong' });
  assert.equal((await call('/auth/login', { password: 'secret123' })).status, 429);
  now += 31 * 60 * 1000;
  const t2 = (await call('/auth/login', { password: 'secret123' })).data.token;
  assert.ok(t2);
  assert.equal((await call('/auth/password', { password: 'nope', newPassword: 'newpass123' }, t2)).status, 401);
  const t3 = (await call('/auth/password', { password: 'secret123', newPassword: 'newpass123' }, t2)).data.token;
  assert.equal((await call('/admin/state', {}, t)).status, 401);
  assert.equal((await call('/admin/state', {}, t3)).status, 200);
});

test('דיל: נשמר בניהול, מוצג בלי שדות פנימיים, /go סופר ומפנה רק לקישור השמור', async () => {
  const t = await admin();
  assert.equal((await call('/admin/deal', { deal: { title: 'x' } }, t)).status, 400);
  const img = { media_type: 'image/jpeg', data: btoa('JPEG') };
  const saved = (await call('/admin/deal', { deal: { title: 'כוס זכוכית כפולה', price: 17.4, was: 52, url: 'https://www.aliexpress.com/item/1.html', affiliate: 'https://s.click.aliexpress.com/e/_x', category: 'kitchen' }, image: img }, t)).data.deal;
  assert.ok(saved.id && saved.image);
  await call('/admin/deal', { deal: { title: 'מוסתר', url: 'https://a.com', active: false } }, t);
  const site = (await call('/site')).data;
  assert.equal(site.deals.length, 1);
  assert.equal(site.deals[0].affiliate, undefined);
  assert.equal(site.deals[0].url, undefined);
  assert.equal(site.deals[0].link, true);
  assert.equal(site.categories.length, 12);

  const img2 = await get(`/img/${saved.image}`);
  assert.equal(img2.headers.get('content-type'), 'image/jpeg');
  assert.equal(new TextDecoder().decode(await img2.arrayBuffer()), 'JPEG');

  const go = await get(`/go/${saved.id}`);
  assert.equal(go.status, 302);
  assert.equal(go.headers.get('location'), 'https://s.click.aliexpress.com/e/_x');
  assert.equal((await get('/go/nope')).headers.get('location'), `${ORIGIN}/`);
  assert.equal((await call('/admin/state', {}, t)).data.clicks[saved.id], 1);

  // דף שיתוף עם כותרת ותמונה
  const share = await (await get(`/d/${saved.id}`)).text();
  assert.match(share, /og:title" content="כוס זכוכית כפולה – 17.4 ₪"/);
  assert.match(share, new RegExp(`og:image" content="https://api.test/img/${saved.image}"`));
  assert.match(share, new RegExp(`url=${ORIGIN}/#/deal/${saved.id}`));

  // פג תוקף -> לא מוצג ולא מפנה
  await call('/admin/deal', { deal: { ...saved, expires: now - 1 } }, t);
  assert.equal((await call('/site')).data.deals.length, 0);
  assert.equal((await get(`/go/${saved.id}`)).headers.get('location'), `${ORIGIN}/`);

  assert.equal((await call('/admin/deal-delete', { id: saved.id }, t)).status, 200);
  assert.equal((await get(`/img/${saved.image}`)).status, 404);
});

test('דף שיתוף: בורח מתווים מיוחדים', () => {
  const html = sharePage({ meta: { siteName: 'x', title: '"><script>', price: 1 }, id: 'a1', site: ORIGIN, self: 'https://api' });
  assert.ok(!html.includes('<script>'));
});

test('קופונים, קטגוריות, באנרים והגדרות', async () => {
  const t = await admin();
  await call('/admin/coupons', { coupons: [{ code: 'IL5', title: '5$ הנחה', expires: now + 1000 }, { code: 'OLD', expires: now - 1 }, { code: 'OFF', active: false }] }, t);
  await call('/admin/categories', { categories: [{ id: 'tech', name: 'טק', emoji: '📱' }, { id: 'home', name: 'בית', hidden: true }] }, t);
  await call('/admin/banners', { banners: [{ title: 'דילים לחורף', category: 'tech' }] }, t);
  await call('/admin/settings', { settings: { siteName: 'שם חדש', telegram: 'https://t.me/x', whatsapp: 'javascript:x' } }, t);
  const site = (await call('/site')).data;
  assert.deepEqual(site.coupons.map((c) => c.code), ['IL5']);
  assert.deepEqual(site.categories.map((c) => c.id), ['tech']);
  assert.equal(site.banners[0].title, 'דילים לחורף');
  assert.equal(site.settings.siteName, 'שם חדש');
  assert.equal(site.settings.whatsapp, '');
  assert.equal((await call('/admin/coupons', { coupons: [] })).status, 401);
  // דיל בקטגוריה מוסתרת – לא מוצג; בקטגוריה שנמחקה – כן
  await call('/admin/deal', { deal: { title: 'בבית', url: 'https://a.com', category: 'home' } }, t);
  await call('/admin/deal', { deal: { title: 'במטבח', url: 'https://a.com', category: 'kitchen' } }, t);
  assert.deepEqual((await call('/site')).data.deals.map((d) => d.title), ['במטבח']);
});

test('כתיבה אוטומטית: רק בניהול, קטגוריה רק מהרשימה, תקרה יומית', async () => {
  const t = await admin();
  let sent;
  env.FETCH = async (url, init) => {
    sent = JSON.parse(init.body);
    return new Response(JSON.stringify({ stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'write_deal', input: { title: 'מתלה מפתחות לקיר', text: 'מתלה מנירוסטה עם 4 ווים.', category: 'home', store: 'AliExpress' } }] }));
  };
  assert.equal((await call('/admin/write', { source: 'x' })).status, 401);
  assert.equal((await call('/admin/write', { source: '' }, t)).status, 400);
  const r = await call('/admin/write', { source: 'Stainless Key Holder Wall 4 hooks' }, t);
  assert.equal(r.data.title, 'מתלה מפתחות לקיר');
  assert.equal(r.data.category, 'home');
  assert.equal(sent.tool_choice, undefined); // המודל דוחה tool_choice כפוי
  assert.equal(sent.model, 'claude-opus-5-5');
  assert.equal(readWrite({ title: 'x', text: '', category: 'nope', store: '' }, [{ id: 'home' }]).category, '');
  await call('/admin/write', { source: 'x' }, t);
  assert.equal((await call('/admin/write', { source: 'x' }, t)).status, 429);
  assert.equal(WRITE_TOOL.strict, true);
});
