// שרת מקומי לבדיקות מסכים (הכול בזיכרון): node dev.mjs [--demo]  -> http://localhost:8787
// --demo: צוות, טפסים ולידים מומצאים. כניסה: demo@example.com / demo-password
import http from 'node:http';
import worker, { Desk } from './worker.js';
import { fakeEnv, fakeStorage } from './fake.js';

const env = fakeEnv();
const storage = fakeStorage();
const clock = { shift: 0 };
env.NOW = () => Date.now() + clock.shift;
const desk = new Desk({ storage, waitUntil() {} }, env);
env.DESK = { idFromName: () => 'main', get: () => ({ fetch: (r) => desk.fetch(r) }) };

if (process.argv.includes('--demo')) {
  const H = 3600e3;
  const call = async (path, body, token = '') => {
    const r = await worker.fetch(new Request(`http://x${path}`, { method: 'POST', headers: { origin: 'http://localhost:4173', authorization: `Bearer ${token}` }, body: JSON.stringify(body) }), env);
    const d = await r.json();
    if (!r.ok) throw new Error(`${path}: ${d.error}`);
    return d;
  };
  const { token } = await call('/setup', { name: 'בעל העסק', email: 'demo@example.com', password: 'demo-password', business: 'סוכנות לדוגמה' });
  const agents = [];
  for (const [i, name] of ['נועם', 'טל'].entries()) {
    const m = await call('/member/save', { name, email: `agent${i}@example.com`, role: 'agent' }, token);
    await call('/invite/accept', { code: m.code, password: 'demo-password' });
    agents.push(m.id);
  }
  const f = (id, type, label, required = true, more = {}) => ({ id, type, label, required, ...more });
  const forms = [];
  forms.push((await call('/form/save', { title: 'בדיקת ביטוח חיים ומשכנתא', intro: 'משאירים פרטים, ואנחנו בודקים אם אפשר לשלם פחות. הבדיקה בלי עלות ובלי התחייבות.', button: 'לבדיקה בלי עלות', color: 'yellow', fields: [
    f('n', 'name', 'שם מלא'), f('p', 'phone', 'טלפון'), f('k', 'checks', 'אילו ביטוחים יש לך היום?', true, { options: ['ביטוח חיים', 'ביטוח משכנתא', 'ביטוח בריאות', 'לא בטוח/ה'] }),
    f('b', 'text', 'באיזה בנק המשכנתא?', false, { showIf: { field: 'k', value: 'ביטוח משכנתא' } }), f('w', 'radio', 'מתי נוח שנתקשר?', false, { options: ['בוקר', 'צהריים', 'ערב'] }),
    f('c', 'consent', 'אפשר לחזור אליי בטלפון או בוואטסאפ בנוגע לפנייה הזאת'),
  ] }, token)).id);
  forms.push((await call('/form/save', { title: 'הרשמה לערב הדרכה', color: 'pink', fields: [f('n', 'name', 'שם מלא'), f('p', 'phone', 'טלפון'), f('g', 'number', 'כמה תגיעו?', false)] }, token)).id);
  const names = ['אביגיל לדוגמה', 'משה הדגמה', 'רינת מבחן', 'יוסי לדוגמה', 'הילה הדגמה', 'דורון מבחן', 'סיגל לדוגמה', 'אלון הדגמה', 'מירב מבחן', 'גדי לדוגמה', 'ליאת הדגמה', 'עמית מבחן', 'שרון לדוגמה', 'בני הדגמה'];
  const src = ['וואטסאפ', 'פייסבוק', 'וואטסאפ', '', 'שלט במשרד'];
  const st = ['won', 'lost', 'offer', 'won', 'meeting', 'contacted', 'offer', 'contacted', 'meeting', 'contacted', 'new', 'new', 'new', 'new'];
  for (const [i, name] of names.entries()) {
    clock.shift = -(names.length - i) * 11 * H + (i > 10 ? 8 * H : 0);
    const formId = forms[i % 4 === 3 ? 1 : 0];
    for (let v = 0; v < 3; v++) await call('/form', { id: formId, view: true, src: src[i % 5] });
    await call('/submit', { id: formId, sid: `demo-submission-${i}`, src: src[i % 5], answers: { n: name, p: `050000${String(1000 + (i === 12 ? 3 : i))}`, k: i % 2 ? ['ביטוח חיים'] : ['ביטוח חיים', 'ביטוח משכנתא'], b: 'בנק לדוגמה', w: 'ערב', g: '2', c: true } });
    const [l] = [...(await storage.list({ prefix: 'lead:', reverse: true, limit: 1 })).values()];
    clock.shift += H;
    if (st[i] !== 'new') await call('/lead/update', { id: l.id, status: st[i], assignee: agents[i % 2], note: 'דיברנו בטלפון, מעוניין לשמוע עוד' }, token);
    if (['won', 'offer'].includes(st[i])) await call('/lead/save', { ...l, value: 1200 + i * 350, tags: ['משפחה'] }, token);
    if ([5, 7, 8].includes(i)) {
      clock.shift = 0;
      await call('/lead/update', { id: l.id, followUp: { at: Date.now() + { 5: -20 * H, 7: -1 * H, 8: 2 * H }[i], text: { 5: 'לשלוח השוואת מחירים', 7: 'ביקש שנחזור אחרי העבודה', 8: 'לאשר את הפגישה' }[i] } }, token);
    }
  }
  clock.shift = 0;
  console.log('demo forms:', forms.join(' '));
}

http.createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const r = await worker.fetch(new Request(`http://localhost${req.url}`, { method: req.method, headers: req.headers, body: ['GET', 'HEAD', 'OPTIONS'].includes(req.method) ? undefined : Buffer.concat(chunks) }), env);
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(8787, () => console.log('http://localhost:8787'));
