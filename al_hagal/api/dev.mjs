// שרת מקומי לבדיקות מסכים (נתונים וקבצים בזיכרון): node dev.mjs  -> http://localhost:8787
// לא לפריסה – רק כדי לראות את המסכים מול הלוגיקה האמיתית של השרת.
import http from 'node:http';
import worker, { Hub } from './worker.js';

const map = new Map();
const clone = (v) => (v === undefined ? v : structuredClone(v));
const storage = {
  async get(k) { return Array.isArray(k) ? new Map(k.filter((x) => map.has(x)).map((x) => [x, clone(map.get(x))])) : clone(map.get(k)); },
  async put(k, v) {
    if (typeof k === 'object') for (const [a, b] of Object.entries(k)) map.set(a, clone(b));
    else map.set(k, clone(v));
  },
  async delete(k) { for (const x of [k].flat()) map.delete(x); },
  async list({ prefix = '' } = {}) {
    return new Map([...map.keys()].filter((x) => x.startsWith(prefix)).sort().map((x) => [x, clone(map.get(x))]));
  },
};
const files = new Map();
const FILES = {
  async put(k, bytes, opts) { files.set(k, { bytes: new Uint8Array(bytes), type: opts?.httpMetadata?.contentType }); },
  async get(k) {
    const o = files.get(k);
    return o ? { body: o.bytes, size: o.bytes.length, httpMetadata: { contentType: o.type } } : null;
  },
};
const env = {
  ALLOWED_ORIGINS: 'http://localhost:4173,http://localhost:5173',
  APP_URL: 'http://localhost:4173',
  API_URL: 'http://localhost:8787',
  FILES,
};
const hub = new Hub({ storage }, env);
env.HUB = { idFromName: () => 'main', get: () => ({ fetch: (req) => hub.fetch(req) }) };

http
  .createServer(async (req, res) => {
    const chunks = [];
    for await (const c of req) chunks.push(c);
    const body = Buffer.concat(chunks);
    const r = await worker.fetch(
      new Request(`http://localhost${req.url}`, { method: req.method, headers: req.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : body }),
      env,
      { waitUntil() {} },
    );
    res.writeHead(r.status, Object.fromEntries(r.headers));
    res.end(Buffer.from(await r.arrayBuffer()));
  })
  .listen(8787, () => console.log('http://localhost:8787'));
