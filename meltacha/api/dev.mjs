// שרת מקומי לבדיקת המסכים (בלי Cloudflare ובלי AI אמיתי): node dev.mjs  ->  http://localhost:8787
// Claude ו-Google מדומים: הזיהוי מחזיר פריטים קבועים, ו"התיקון" מחזיר את אותה תמונה.
import http from 'node:http';
import worker from './worker.js';
import { fakeNamespace } from './fake.js';

const env = { ANTHROPIC_API_KEY: 'dev', GEMINI_API_KEY: 'dev', IMAGE_MODEL: 'dev', DAILY_FIX: '99', DAILY_AI: '999', ALLOWED_ORIGIN_RE: '^http://localhost:[0-9]+$' };
// GitHub מדומה לבקשות השינוי: כל בקשה חדשה "מוכנה לאישור" מיד, עם הסבר מ-Claude
const gh = { issues: new Map(), next: 1 };
const ghReply = (data, status = 200) => new Response(JSON.stringify(data), { status });
env.GITHUB_TOKEN = 'dev';
env.GITHUB_REPO = 'o/r';
env.FETCH = async (url, init = {}) => {
  const path = new URL(url).pathname.replace('/repos/o/r', '');
  const body = init.body ? JSON.parse(init.body) : {};
  let m;
  if (path === '/issues') {
    const issue = { number: gh.next++, title: body.title, state: 'open', labels: [{ name: 'meltacha-fix' }, { name: 'meltacha-ready' }], created_at: new Date().toISOString() };
    gh.issues.set(issue.number, issue);
    return ghReply(issue, 201);
  }
  if ((m = path.match(/^\/issues\/(\d+)$/))) return ghReply(Object.assign(gh.issues.get(+m[1]), init.method === 'PATCH' ? { state: body.state } : {}));
  if (path.endsWith('/comments')) return ghReply([{ user: { login: 'github-actions[bot]' }, body: '✅ הוספתי מיון לפי צבע במסך הארון. אחרי העלייה: לפתוח את הארון ולבחור "צבע" במיון.' }]);
  if ((m = path.match(/^\/issues\/(\d+)\/labels$/))) return ghReply((gh.issues.get(+m[1]).labels = body.labels.map((name) => ({ name }))));
  if (path === '/pulls') return ghReply([{ number: 9 }]);
  return ghReply({});
};
env.CLOSET = fakeNamespace(env);

const reply = (data) => new Response(JSON.stringify(data), { headers: { 'content-type': 'application/json' } });
const FAKE_ITEMS = [
  { name: 'ג׳ינס סטרייט כהה', category: 'pants', color: 'כחול כהה', brand: '', match_id: '', box: { x: 0.3, y: 0.48, w: 0.4, h: 0.4 } },
  { name: 'חולצה מכופתרת לבנה', category: 'tops', color: 'לבן', brand: '', match_id: '', box: { x: 0.27, y: 0.2, w: 0.46, h: 0.3 } },
  { name: 'סניקרס לבנות', category: 'shoes', color: 'לבן', brand: '', match_id: '', box: { x: 0.3, y: 0.86, w: 0.4, h: 0.12 } },
];
globalThis.fetch = async (url, init) => {
  const body = JSON.parse(init?.body || '{}');
  await new Promise((r) => setTimeout(r, 1200));
  if (String(url).includes('anthropic')) {
    const tool = body.tools.at(-1).name;
    const text = body.messages[0].content.at(-1).text;
    if (tool === 'catalog_outfit') {
      // פריט שכבר בארון – מותאם לפי השם
      const ids = Object.fromEntries([...text.matchAll(/^(\w+) \| \w+ \| ([^|]+?) \|/gm)].map((m) => [m[2], m[1]]));
      return reply({ content: [{ type: 'tool_use', name: tool, input: { items: FAKE_ITEMS.map((i) => ({ ...i, match_id: ids[i.name] || '' })) } }] });
    }
    const ids = [...text.matchAll(/^(\w+) \| /gm)].map((m) => m[1]);
    return reply({ content: [{ type: 'tool_use', name: tool, input: { sets: [
      { title: 'קלאסי נקי', why: 'הג׳ינס הכהה עם הלבן תמיד עובד, והוא קיבל הכי הרבה מחמאות.', item_ids: ids.slice(0, 3), missing: 'חגורת עור חומה' },
      { title: 'ערב רגוע', why: 'שכבה אחת מעל, נעליים נוחות.', item_ids: ids.slice(1, 4), missing: '' },
    ] } }] });
  }
  const part = body.contents[0].parts[0].inlineData;
  return reply({ candidates: [{ content: { parts: [{ inlineData: part }] } }] });
};

http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const r = await worker.fetch(new Request(`http://localhost${req.url}`, {
    method: req.method, headers: req.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : Buffer.concat(chunks),
  }), env);
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(8787, () => console.log('meltacha dev api: http://localhost:8787'));
