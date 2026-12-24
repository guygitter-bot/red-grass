// שרת מקומי לבדיקת המסכים (בזיכרון, Claude מדומה): node dev.mjs [port] [--empty = בלי דוגמאות, כמו אתר חדש]
// הדילים כאן לדוגמה בלבד – הם לא נכנסים לאתר האמיתי.
import { createServer } from 'node:http';
import worker from './worker.js';
import { fakeNamespace } from './fake.js';

const port = Number(process.argv[2]) || 8799;
const env = {
  ANTHROPIC_API_KEY: 'dev', DAILY_AI: '50', SITE_URL: 'http://localhost:5173', ALLOWED_ORIGIN_RE: '^http://localhost:[0-9]+$',
  FETCH: async () => new Response(JSON.stringify({ stop_reason: 'tool_use', content: [{ type: 'tool_use', name: 'write_deal', input: { title: 'מנורת שולחן נטענת בעיצוב פטרייה', text: 'מנורה קטנה עם שלוש עוצמות אור. נטענת ב-USB-C ומחזיקה ערב שלם.', category: 'home', store: 'AliExpress' } }] })),
};
env.SITE = fakeNamespace(env);

// דוגמאות (seed): נכנסות ישר לאחסון בזיכרון
const s = env.SITE.storage;
const now = Date.now();
const EMPTY = process.argv.includes('--empty');
const SAMPLE = [
  ['קופסת אחסון שקופה עם מכסה למקרר', 'home', 23.9, 64, true],
  ['מקציף חלב חשמלי קטן', 'kitchen', 41.5, 99, false],
  ['אוזניות אלחוטיות קטנות לספורט', 'audio', 89, 249, true],
  ['מטען לרכב עם שתי יציאות', 'tech', 54.9, 120, false],
  ['שטיח אמבטיה סופג נגד החלקה', 'home', 79, 180, false],
  ['פנס קמפינג נטען עם וו תלייה', 'sport', 39, 0, false],
  ['כבל טעינה קלוע באורך שני מטר', 'tech', 12.5, 35, false],
  ['כפכפי בית רכים לחורף', 'shoes', 119, 260, true],
  ['עמדת טעינה לשלושה מכשירים', 'tech', 64, 130, false],
  ['פאזל עץ לגיל 3', 'kids', 99, 150, false],
];
if (!EMPTY) SAMPLE.forEach(([title, category, price, was, hot], i) => {
  const id = `sample${i}`;
  s.map.set(`deal:${id}`, { id, title, category, price, was, hot, url: 'https://www.aliexpress.com/item/1.html', text: 'דוגמה בלבד – לבדיקת המסכים.', image: i < 7 ? `simg${i % 7}` : '', createdAt: now - i * 3600e3, active: true });
});
if (!EMPTY) s.map.set('coupons', [{ id: 'c1', code: 'WINTER5', title: '5$ הנחה בקנייה מעל 39$', store: 'AliExpress', expires: now + 6 * 864e5, active: true }]);
if (!EMPTY) s.map.set('banners', [{ id: 'b1', title: 'הכול לחורף: שמיכות, תנורים ומעילים', sub: 'במחיר שלא תמצאו בחנות', category: 'home' }, { id: 'b2', title: 'גאדג׳טים מתחת ל-50 ₪', category: 'tech' }]);
s.map.set('settings', { siteName: 'Roni’s Wishlist', tagline: 'קישורים לאלי אקספרס – הדברים שאני באמת אוהבת', telegram: 'https://t.me/example' });
// תמונות לדוגמה: ריבועי צבע (נוצרות ב-dev-images/ אם הקבצים קיימים)
import { readFileSync, existsSync } from 'node:fs';
for (let i = 0; i < 7; i++) {
  const f = new URL(`./dev-images/${i}.png`, import.meta.url);
  if (existsSync(f)) s.map.set(`img:simg${i}`, { type: 'image/png', bytes: new Uint8Array(readFileSync(f)) });
}

createServer(async (req, res) => {
  const chunks = [];
  for await (const c of req) chunks.push(c);
  const body = Buffer.concat(chunks);
  const r = await worker.fetch(new Request(`http://localhost:${port}${req.url}`, { method: req.method, headers: req.headers, body: ['GET', 'HEAD'].includes(req.method) ? undefined : body }), env);
  res.writeHead(r.status, Object.fromEntries(r.headers));
  res.end(Buffer.from(await r.arrayBuffer()));
}).listen(port, () => console.log(`dev api on http://localhost:${port}`));
