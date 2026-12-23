// שרת מקומי לבדיקות מסכים (הכול בזיכרון): node dev.mjs [--demo]  -> http://localhost:8787
// --demo: צוות, טפסים ולידים מומצאים. כניסה: demo@example.com / demo-password
import http from 'node:http';
import worker, { Desk } from './worker.js';
import { fakeEnv, fakeStorage } from './fake.js';
import { DEMO_FORMS, seedDemo } from './seed.js';

const env = fakeEnv();
const storage = fakeStorage();
const clock = { shift: 0 };
env.NOW = () => Date.now() + clock.shift;
const desk = new Desk({ storage, waitUntil() {} }, env);
env.DESK = { idFromName: () => 'main', get: () => ({ fetch: (r) => desk.fetch(r) }) };

if (process.argv.includes('--demo')) {
  await seedDemo(desk, storage, clock);
  console.log('demo forms:', DEMO_FORMS.map((f) => f.id).join(' '));
}

http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const r = await worker.fetch(new Request(`http://localhost${req.url}`, { method: req.method, headers: req.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : Buffer.concat(chunks) }), env);
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(8787, () => console.log('http://localhost:8787'));
