import { test, beforeEach } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import worker from './worker.js';
import { fakeNamespace } from './fake.js';
import { itemStats, historyLines, cleanImage } from './closet.js';
import { readItems, readSets, ITEMS_TOOL, SETS_TOOL, MODEL } from './ai.js';
import { editPrompt, backgroundPrompt, forgetModel } from './render.js';
import { safeBox, safeItem, safeOutfit, CATEGORIES } from './model.js';

const ORIGIN = 'https://meltacha.pages.dev';
const IMG = { media_type: 'image/jpeg', data: 'QUJD' };
let env;
const realFetch = globalThis.fetch;

beforeEach(() => {
  forgetModel();
  globalThis.fetch = realFetch;
  env = {
    ANTHROPIC_API_KEY: 'a', GEMINI_API_KEY: 'g', IMAGE_MODEL: 'img-1', DAILY_FIX: '2', DAILY_AI: '50',
    ALLOWED_ORIGIN_RE: readFileSync(new URL('./wrangler.toml', import.meta.url), 'utf8').match(/ALLOWED_ORIGIN_RE = "(.*)"/)[1].replace(/\\\\/g, '\\'),
  };
  env.CLOSET = fakeNamespace(env);
});

// בלי סיסמה: הפרמטר השלישי נשאר רק כדי לא לשנות את הקריאות (מתעלמים ממנו)
const call = async (path, body = {}, _unused = '', origin = ORIGIN) => {
  const r = await worker.fetch(new Request('https://x/' + path, {
    method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body),
  }), env);
  return { status: r.status, data: await r.json() };
};
const login = async () => '';
const json = (data, status = 200) => new Response(JSON.stringify(data), { status });
const claude = (name, input) => json({ stop_reason: 'tool_use', content: [{ type: 'tool_use', name, input }] });

test('CORS: רק מכתובת האפליקציה (גם עם סיומת של Pages)', async () => {
  assert.equal((await call('get', {}, '', 'https://evil.example')).status, 403);
  assert.equal((await call('get', {}, '', '')).status, 403);
  assert.equal((await call('get', {}, '', 'https://meltacha-4ab.pages.dev')).status, 200);
  assert.equal((await call('get', {}, '', 'https://abc123.meltacha.pages.dev')).status, 200);
  assert.equal((await call('get', {}, '', 'http://localhost:5173')).status, 200);
});

test('בלי סיסמה: הארון נפתח ישר, וכתובות הסיסמה הישנות לא קיימות', async () => {
  assert.deepEqual((await call('get')).data, { items: [], outfits: [], sets: [] });
  assert.equal((await call('login', { password: 'x' })).status, 404);
  assert.equal((await call('setup', { password: 'xxxxxx' })).status, 404);
});

test('שמירת לוק: פריטים חדשים מקבלים את התמונה והמיקום, תמונה נשמרת ומוגשת', async () => {
  const token = await login();
  const box = { x: 0.2, y: 0.1, w: 0.5, h: 0.3 };
  const r = await call('outfit', {
    outfit: { id: 'look001', date: '2026-12-01', wore: 'ג׳ינס וחולצה', itemIds: ['jeans01', 'shirt01', 'ghost01'], boxes: { jeans01: box }, compliments: [{ text: 'איזה ג׳ינס', from: 'דנה' }, { text: '' }] },
    items: [{ id: 'jeans01', name: 'ג׳ינס כהה', category: 'pants', color: 'כחול' }, { id: 'shirt01', name: 'חולצה לבנה', category: 'nope' }],
    image: IMG,
  }, token);
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.outfit.itemIds, ['jeans01', 'shirt01']);
  assert.equal(r.data.outfit.compliments.length, 1);
  assert.equal(r.data.outfit.photo, true);
  const { data } = await call('get', {}, token);
  const jeans = data.items.find((i) => i.id === 'jeans01');
  assert.equal(jeans.photo, 'look001');
  assert.deepEqual(jeans.box, box);
  assert.equal(data.items.find((i) => i.id === 'shirt01').category, 'accessories');

  const img = await worker.fetch(new Request('https://x/img/look001', { headers: { origin: ORIGIN } }), env);
  assert.equal(img.status, 200);
  assert.equal(img.headers.get('content-type'), 'image/jpeg');
  assert.equal(new TextDecoder().decode(await img.arrayBuffer()), 'ABC');
  const no = await worker.fetch(new Request('https://x/img/look001', { headers: { origin: 'https://evil.example' } }), env);
  assert.equal(no.status, 403);

  // לוק שני עם אותו ג׳ינס: התמונה של הפריט נשארת מהראשון
  await call('outfit', { outfit: { id: 'look002', itemIds: ['jeans01'], boxes: { jeans01: { x: 0, y: 0, w: 1, h: 1 } } }, items: [{ id: 'jeans01', name: 'ג׳ינס כהה', category: 'pants' }], image: IMG }, token);
  // מחיקת הלוק הראשון: הפריט עובר לתמונה של השני
  await call('outfit-delete', { id: 'look001' }, token);
  const after = (await call('get', {}, token)).data;
  assert.equal(after.items.find((i) => i.id === 'jeans01').photo, 'look002');
  assert.equal(after.items.find((i) => i.id === 'shirt01').photo, '');
});

test('מחיקה ואיחוד של פריטים מעדכנים את הלוקים והסטים', async () => {
  const token = await login();
  await call('outfit', { outfit: { id: 'look001', itemIds: ['aaaaaa1', 'bbbbbb1', 'cccccc1'] }, items: [
    { id: 'aaaaaa1', name: 'א', category: 'tops' }, { id: 'bbbbbb1', name: 'ב', category: 'tops' }, { id: 'cccccc1', name: 'ג', category: 'pants' },
  ] }, token);
  await call('set', { set: { id: 'set0001', title: 'סט', itemIds: ['bbbbbb1', 'cccccc1'] } }, token);
  assert.equal((await call('merge', { from: 'bbbbbb1', into: 'aaaaaa1' }, token)).status, 200);
  let d = (await call('get', {}, token)).data;
  assert.deepEqual(d.outfits[0].itemIds, ['aaaaaa1', 'cccccc1']);
  assert.deepEqual(d.sets[0].itemIds, ['aaaaaa1', 'cccccc1']);
  assert.equal(d.items.length, 2);
  await call('item-delete', { id: 'cccccc1' }, token);
  d = (await call('get', {}, token)).data;
  assert.deepEqual(d.outfits[0].itemIds, ['aaaaaa1']);
  // עריכת פריט
  const e = await call('item', { item: { id: 'aaaaaa1', name: 'חולצה חדשה', category: 'tops', color: 'שחור' } }, token);
  assert.equal(e.data.item.name, 'חולצה חדשה');
  assert.equal((await call('item', { item: { id: 'zzzzzz1', name: 'x' } }, token)).status, 404);
});

test('פריט שנלבש יותר מ-128 פעמים: איחוד ומחיקה עובדים (כתיבה בקבוצות)', async () => {
  const token = await login();
  const items = [{ id: 'aaaaaa1', name: 'א', category: 'tops' }, { id: 'bbbbbb1', name: 'ב', category: 'tops' }];
  for (let n = 0; n < 140; n++) {
    const store = env.CLOSET.storage;
    await store.put(`outfit:look${String(n).padStart(4, '0')}`, safeOutfit({ id: `look${String(n).padStart(4, '0')}`, itemIds: ['bbbbbb1'] }));
  }
  await call('outfit', { outfit: { id: 'lookxxxx', itemIds: ['aaaaaa1', 'bbbbbb1'] }, items }, token);
  assert.equal((await call('merge', { from: 'bbbbbb1', into: 'aaaaaa1' }, token)).status, 200);
  let d = (await call('get', {}, token)).data;
  assert.equal(d.outfits.filter((o) => o.itemIds.includes('aaaaaa1')).length, 141);
  assert.equal((await call('item-delete', { id: 'aaaaaa1' }, token)).status, 200);
  d = (await call('get', {}, token)).data;
  assert.equal(d.outfits.filter((o) => o.itemIds.length).length, 0);
});

test('תיקון תמונה: שולח ל-Google את התמונה וההוראה, ונעצר בתקרה היומית', async () => {
  const token = await login();
  let sent;
  globalThis.fetch = async (u, init) => { sent = JSON.parse(init.body); return json({ candidates: [{ content: { parts: [{ inlineData: { mimeType: 'image/png', data: 'UE5H' } }] } }] }); };
  const r = await call('fix', { image: IMG, pose: 'pockets' }, token);
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.image, { media_type: 'image/png', data: 'UE5H' });
  assert.match(sent.contents[0].parts[1].text, /pockets/);
  assert.equal((await call('fix', { image: IMG, pose: 'background' }, token)).status, 200);
  assert.match(sent.contents[0].parts[1].text, /uniform light-gray/);
  assert.equal((await call('fix', { image: IMG }, token)).status, 429);
  assert.equal((await call('fix', {}, token)).status, 400);
});

test('בלי מפתח Google – הודעה ברורה', async () => {
  const token = await login();
  env.GEMINI_API_KEY = '';
  const r = await call('fix', { image: IMG }, token);
  assert.equal(r.status, 503);
  assert.equal(r.data.code, 'no_key');
});

test('זיהוי בגדים: שולח את הארון הקיים, ומקבל רק התאמות לפריטים שקיימים', async () => {
  const token = await login();
  await call('outfit', { outfit: { id: 'look001', itemIds: ['jeans01'] }, items: [{ id: 'jeans01', name: 'ג׳ינס כהה', category: 'pants', color: 'כחול' }] }, token);
  let sent;
  globalThis.fetch = async (u, init) => {
    sent = JSON.parse(init.body);
    return claude('catalog_outfit', { items: [
      { name: 'ג׳ינס כהה', category: 'pants', color: 'כחול', brand: '', match_id: 'jeans01', box: { x: 0.2, y: 0.5, w: 0.4, h: 0.4 } },
      { name: 'סניקרס לבנות', category: 'shoes', color: 'לבן', brand: 'Nike', match_id: 'invented', box: { x: 0.2, y: 0.9, w: 0.4, h: 0.1 } },
    ] });
  };
  const r = await call('analyze', { image: IMG, text: 'ג׳ינס וסניקרס נייקי' }, token);
  assert.equal(r.status, 200);
  assert.equal(r.data.items[0].matchId, 'jeans01');
  assert.equal(r.data.items[1].matchId, '');
  assert.equal(sent.model, MODEL);
  assert.equal(sent.tool_choice, undefined); // המודל דוחה tool_choice כפוי
  assert.match(sent.messages[0].content[1].text, /jeans01 \| pants \| ג׳ינס כהה/);
});

test('סטייליסט: רק פריטים מהארון, ופריט עוגן בכל סט', async () => {
  const token = await login();
  const items = ['top0001', 'pant001', 'shoe001'].map((id, i) => ({ id, name: `פריט ${i}`, category: ['tops', 'pants', 'shoes'][i] }));
  await call('outfit', { outfit: { id: 'look001', date: '2026-11-01', itemIds: ['top0001', 'pant001'], compliments: [{ text: 'יפה' }] }, items }, token);
  let sent;
  globalThis.fetch = async (u, init) => {
    sent = JSON.parse(init.body);
    return claude('propose_sets', { sets: [
      { title: 'ערב', why: 'כי', item_ids: ['top0001', 'pant001', 'fake'], missing: '' },
      { title: 'בלי עוגן', why: 'כי', item_ids: ['pant001', 'shoe001'], missing: '' },
      { title: 'קצר', why: 'כי', item_ids: ['top0001'], missing: '' },
    ] });
  };
  const r = await call('suggest', { request: 'ערב', anchor: 'top0001' }, token);
  assert.equal(r.status, 200);
  assert.deepEqual(r.data.sets.map((s) => s.itemIds), [['top0001', 'pant001']]);
  assert.match(sent.messages[0].content[0].text, /worn 1x, 1 compliments/);
  assert.match(sent.messages[0].content[0].text, /Build every set around this item: top0001/);
});

test('פונקציות טהורות', () => {
  assert.equal(safeBox({ x: 0.9, y: 0, w: 0.5, h: 0.5 }).w, 0.1);
  assert.equal(safeBox({ x: 0, y: 0, w: 0, h: 1 }), null);
  assert.equal(safeBox(null), null);
  assert.equal(safeItem({}).category, 'accessories');
  assert.deepEqual(safeOutfit({ id: 'abcdef1' }).compliments, []);
  assert.equal(cleanImage({ media_type: 'image/gif', data: 'QUJD' }), null);
  const outfits = [safeOutfit({ id: 'aaaaaa1', date: '2026-01-02', itemIds: ['x123456'], compliments: [{ text: 'a' }, { text: 'b' }] }), safeOutfit({ id: 'bbbbbb1', date: '2026-03-01', itemIds: ['x123456'] })];
  assert.deepEqual(itemStats(outfits).x123456, { worn: 2, compliments: 2, last: '2026-03-01' });
  assert.match(historyLines(outfits).split('\n')[0], /^2026-03-01/);
  assert.equal(readItems({ items: [{ name: 'x', match_id: 'a' }, { name: 'y', match_id: 'a' }] }, ['a']).items.length, 1);
  assert.equal(readSets({ sets: [] }, []).length, 0);
  assert.deepEqual(ITEMS_TOOL.input_schema.properties.items.items.properties.category.enum, CATEGORIES.map(([k]) => k));
  assert.ok(SETS_TOOL.strict);
  assert.match(editPrompt('sides'), /sides of the body/);
  assert.match(editPrompt('x'), /sides of the body/);
  assert.match(backgroundPrompt(), /uniform light-gray/);
});

test('המבנה זהה בשרת ובאפליקציה', () => {
  const a = readFileSync(new URL('./model.js', import.meta.url), 'utf8');
  const b = readFileSync(new URL('../web/src/lib/model.js', import.meta.url), 'utf8');
  assert.equal(a, b);
});

// GitHub מדומה לבקשות השינוי
function fakeGithub() {
  const gh = { issues: new Map(), comments: new Map(), prs: [], merged: [], next: 1 };
  const ok = (data, status = 200) => new Response(JSON.stringify(data), { status });
  gh.fetch = async (url, init = {}) => {
    const path = new URL(url).pathname.replace(/^\/repos\/o\/r/, '');
    const method = init.method || 'GET';
    const body = init.body ? JSON.parse(init.body) : {};
    let m;
    if (path === '/issues' && method === 'POST') {
      const issue = { number: gh.next++, title: body.title, body: body.body, labels: body.labels.map((name) => ({ name })), state: 'open', created_at: '2026-12-15' };
      gh.issues.set(issue.number, issue);
      return ok(issue, 201);
    }
    if ((m = path.match(/^\/issues\/(\d+)$/))) {
      const issue = gh.issues.get(+m[1]);
      if (method === 'PATCH') Object.assign(issue, { state: body.state });
      return ok(issue);
    }
    if ((m = path.match(/^\/issues\/(\d+)\/comments$/))) {
      const list = gh.comments.get(+m[1]) || [];
      if (method === 'POST') list.push({ user: { login: 'owner' }, body: body.body });
      gh.comments.set(+m[1], list);
      return ok(list);
    }
    if ((m = path.match(/^\/issues\/(\d+)\/labels$/))) {
      const issue = gh.issues.get(+m[1]);
      const names = body.labels.map((name) => ({ name }));
      issue.labels = method === 'PUT' ? names : [...issue.labels, ...names];
      return ok(issue.labels);
    }
    if (path === '/pulls') {
      const head = new URL(url).searchParams.get('head').split(':')[1];
      return ok(gh.prs.filter((p) => p.branch === head));
    }
    if ((m = path.match(/^\/pulls\/(\d+)\/merge$/))) {
      gh.merged.push(+m[1]);
      return ok({ merged: true });
    }
    if (path.startsWith('/git/refs/')) return new Response(null, { status: 204 });
    return ok({}, 404);
  };
  return gh;
}

test('בקשת שינוי מהאפליקציה: נשלחת ל-GitHub, צילום המסך נשאר בשרת, ומאשרים מהאפליקציה', async () => {
  const gh = fakeGithub();
  Object.assign(env, { FETCH: gh.fetch, GITHUB_TOKEN: 'gh-token', GITHUB_REPO: 'o/r' });
  assert.equal((await call('req/send', { text: 'שינוי' }, '', 'https://evil.example')).status, 403);
  assert.equal((await call('req/send', { text: '  ' })).status, 400);
  const img = `data:image/jpeg;base64,${btoa('JPEGDATA')}`;
  const sent = await call('req/send', { text: 'כפתור גדול יותר\nבמסך הארון', image: img, view: '#/closet' });
  assert.equal(sent.status, 200);
  const issue = gh.issues.get(sent.data.number);
  assert.deepEqual(issue.labels.map((l) => l.name), ['meltacha-fix']);
  assert.match(issue.title, /^מלתחה – שינוי מהאפליקציה: כפתור גדול יותר/);
  // ב-issue (ציבורי) רק קישור, לא התמונה
  assert.ok(!issue.body.includes(btoa('JPEGDATA')));
  const shotUrl = issue.body.match(/meltacha-fix-screenshot: (\S+) -->/)[1];
  assert.match(shotUrl, /^https:\/\/x\/req\/image\?id=[A-Za-z0-9_-]{24}$/);

  // את התמונה מקבלים רק עם הטוקן של GitHub (בלי כתובת אתר)
  const get = (auth) => worker.fetch(new Request(shotUrl, { headers: auth ? { authorization: `Bearer ${auth}` } : {} }), env);
  assert.equal((await get('')).status, 403);
  assert.equal((await get('wrong')).status, 403);
  const shot = await get('gh-token');
  assert.equal(shot.status, 200);
  assert.equal(new TextDecoder().decode(await shot.arrayBuffer()), 'JPEGDATA');
  // ומבחוץ אי אפשר לפנות ישר לנתיב הפנימי
  assert.equal((await call('req/image', { id: 'x' })).status, 404);

  // Claude הכין שינוי
  issue.labels = [{ name: 'meltacha-fix' }, { name: 'meltacha-ready' }];
  gh.comments.set(issue.number, [{ user: { login: 'github-actions[bot]' }, body: '✅ הכפתור גדול יותר <!-- x --> (עלות משוערת: $0.40)' }]);
  gh.prs.push({ number: 77, branch: `meltacha-fix/${issue.number}` });
  const list = await call('req/list');
  assert.deepEqual(list.data.requests.map((r) => [r.status, r.message, r.title]), [['ready', '✅ הכפתור גדול יותר', 'כפתור גדול יותר']]);

  // בקשה שלא נשלחה מכאן – אסור
  assert.equal((await call('req/approve', { number: 999 })).status, 403);
  assert.equal((await call('req/approve', { number: issue.number })).status, 200);
  assert.deepEqual(gh.merged, [77]);
  assert.equal(issue.state, 'closed');
  assert.ok(issue.labels.some((l) => l.name === 'meltacha-done'));
  assert.equal((await call('req/reply', { number: issue.number, text: 'עוד' })).status, 409);
});

test('בקשת שינוי: תשובה ל-Claude, ניסיון חוזר, דחייה ותקרה של 5 ביום', async () => {
  const gh = fakeGithub();
  Object.assign(env, { FETCH: gh.fetch, GITHUB_TOKEN: 'gh-token', GITHUB_REPO: 'o/r' });
  const n = (await call('req/send', { text: 'משהו' })).data.number;
  assert.equal((await call('req/reply', { number: n, text: 'במסך הבית' })).status, 200);
  assert.equal(gh.comments.get(n)[0].body, 'במסך הבית');
  gh.issues.get(n).labels = [{ name: 'meltacha-fix' }, { name: 'meltacha-working' }];
  assert.equal((await call('req/retry', { number: n })).status, 409);
  gh.issues.get(n).labels = [{ name: 'meltacha-fix' }, { name: 'meltacha-failed' }];
  assert.equal((await call('req/retry', { number: n })).status, 200);
  assert.ok(gh.issues.get(n).labels.some((l) => l.name === 'meltacha-retry'));
  assert.equal((await call('req/reject', { number: n })).status, 200);
  assert.equal(gh.issues.get(n).state, 'closed');
  for (let i = 0; i < 4; i++) assert.equal((await call('req/send', { text: 'עוד' })).status, 200);
  assert.equal((await call('req/send', { text: 'עוד' })).status, 429);
});

test('בקשת שינוי בלי טוקן של GitHub – המסך כבוי', async () => {
  assert.deepEqual((await call('req/list')).data, { enabled: false, requests: [] });
  assert.equal((await call('req/send', { text: 'x' })).status, 503);
  assert.equal((await worker.fetch(new Request('https://x/req/image?id=x', { headers: { authorization: 'Bearer ' } }), env)).status, 403);
});
