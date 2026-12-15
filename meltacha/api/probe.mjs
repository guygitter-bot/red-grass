// בדיקה אמיתית מול Google ו-Claude (רצה ב-PR, עולה בערך 15 סנט):
// 1. Google מצייר דמות בדויה בצילום מראה עם טלפון ביד (אין תמונות של אנשים אמיתיים במאגר)
// 2. "התיקון" מוריד את הטלפון (ידיים בכיסים)  3. Claude מזהה את הבגדים בתמונה המתוקנת
// לא מדפיסים תמונות או תוכן – רק מה הצליח.
import { renderImage, readImage, pickModel } from './render.js';
import { analyzeOutfit } from './ai.js';

const env = { GEMINI_API_KEY: process.env.GEMINI_API_KEY, ANTHROPIC_API_KEY: process.env.ANTHROPIC_API_KEY, IMAGE_MODEL: process.env.IMAGE_MODEL };
if (!env.GEMINI_API_KEY || !env.ANTHROPIC_API_KEY) {
  console.log('::warning::Missing GEMINI_API_KEY or ANTHROPIC_API_KEY - probe skipped');
  process.exit(0);
}

// השם שבהגדרות, ואם הוא כבר לא קיים – מודל תמונות מהרשימה של Google (כמו ב-renderImage)
async function fixtureModel() {
  const res = await fetch('https://generativelanguage.googleapis.com/v1beta/models?pageSize=200', { headers: { 'x-goog-api-key': env.GEMINI_API_KEY } });
  const all = (await res.json().catch(() => ({}))).models || [];
  const names = all.map((m) => String(m.name).replace(/^models\//, ''));
  return names.includes(env.IMAGE_MODEL) ? env.IMAGE_MODEL : pickModel(all) || env.IMAGE_MODEL;
}

async function drawFixture() {
  const model = await fixtureModel();
  console.log('fixture model:', model, model === env.IMAGE_MODEL ? '(configured)' : `(configured ${env.IMAGE_MODEL} not listed)`);
  const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
    method: 'POST',
    headers: { 'content-type': 'application/json', 'x-goog-api-key': env.GEMINI_API_KEY },
    body: JSON.stringify({
      contents: [{ role: 'user', parts: [{ text: 'A photorealistic full-body mirror selfie of a fictional adult in a simple hallway, holding a smartphone in front of the chest with the right hand. Wearing dark blue straight jeans, a plain white button-up shirt and white sneakers. Portrait orientation, natural light.' }] }],
      generationConfig: { responseModalities: ['TEXT', 'IMAGE'] },
    }),
  });
  const raw = await res.text();
  if (!res.ok) throw new Error(`fixture ${res.status}: ${raw.slice(0, 300)}`);
  const im = readImage(JSON.parse(raw));
  if (!im) throw new Error('fixture: no image');
  return im;
}

try {
  const fixture = await drawFixture();
  console.log('fixture ok', fixture.media_type, Math.round(fixture.data.length / 1024), 'KB');
  const fixed = await renderImage(env, fixture, 'pockets');
  console.log('fix ok', fixed.model, fixed.media_type, Math.round(fixed.data.length / 1024), 'KB');
  const { items } = await analyzeOutfit(env, fixed, 'ג׳ינס כהה, חולצה לבנה מכופתרת, סניקרס לבנות', []);
  console.log('analyze ok:', items.length, 'items, categories:', items.map((i) => i.category).join(', '));
  if (items.length < 2) throw new Error('expected at least 2 items');
  if (!items.some((i) => i.category === 'pants')) throw new Error('expected pants');
} catch (e) {
  console.log(`::error::${e.message}${e.detail ? ` (${e.detail})` : ''}`);
  process.exit(1);
}
