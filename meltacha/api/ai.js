// Claude בתפקיד הסטייליסט:
//   analyzeOutfit – מסתכל על התמונה ועל מה שנכתב, ומחזיר את רשימת הבגדים (ומתאים לפריטים שכבר בארון)
//   suggestSets   – מרכיב סטים רק מפריטים שבארון, לפי הבקשה, ההיסטוריה והמחמאות
import { CATEGORIES, CATEGORY_KEYS, safeBox } from './model.js';

export const MODEL = 'claude-opus-5-5';
export const MAX_SETS = 4;

const clean = (s) => String(s ?? '').replace(/\s+/g, ' ').trim();

// שגיאות מ-Anthropic בעברית
export function aiMessage(status, text) {
  const t = String(text || '').toLowerCase();
  if (/credit balance|billing|purchase credits/.test(t)) return 'נגמר הקרדיט בחשבון Anthropic (console.anthropic.com ← Billing).';
  if (status === 401 || status === 403) return 'מפתח ה-API של Anthropic לא תקין. צריך לעדכן אותו בסודות של GitHub.';
  if (status === 429 || status === 529 || status >= 500 || /overloaded|rate.?limit/.test(t)) return 'יש עומס כרגע. נסו שוב בעוד דקה.';
  return 'הסטייליסט לא הצליח לענות. נסו שוב.';
}

// הקלט של הכלי -> { room, ideas } נקי, או null אם אין בו הצעות
export function readIdeas(input) {
  if (!input || !Array.isArray(input.ideas)) return null;
  const ideas = input.ideas
    .map((i) => ({ title: clean(i?.title), why: clean(i?.why), prompt: clean(i?.prompt) }))
    .filter((i) => i.title && i.prompt)
    .slice(0, 6);
  return ideas.length ? { room: clean(input.room), ideas } : null;
}

export const imageBlock = (image) => ({ type: 'image', source: { type: 'base64', media_type: image.media_type, data: image.data } });

async function ask(env, body) {
  let res;
  try {
    res = await fetch('https://api.anthropic.com/v1/messages', {
      method: 'POST',
      headers: {
        'content-type': 'application/json',
        'x-api-key': env.ANTHROPIC_API_KEY,
        'anthropic-version': '2023-06-01',
        // אם המודל מסרב – השרת של Anthropic מנסה לבד מודל אחר
        'anthropic-beta': 'server-side-fallback-2026-07-01',
      },
      body: JSON.stringify({ model: MODEL, fallbacks: 'default', ...body }),
    });
  } catch {
    throw new Error('אין חיבור לסטייליסט כרגע. נסו שוב.');
  }
  const raw = await res.text();
  if (!res.ok) {
    // detail = ההודעה של Anthropic עצמה, לאבחון
    const e = new Error(aiMessage(res.status, raw));
    let msg = '';
    try { msg = JSON.parse(raw)?.error?.message || ''; } catch { msg = ''; }
    e.detail = `${res.status} ${MODEL}: ${String(msg || raw).replace(/\s+/g, ' ').slice(0, 300)}`;
    throw e;
  }
  let data;
  try { data = JSON.parse(raw); } catch { throw new Error('הסטייליסט לא הצליח לענות. נסו שוב.'); }
  if (data.stop_reason === 'refusal') throw new Error('הסטייליסט לא יכול לעבוד עם התמונה הזאת. נסו תמונה אחרת.');
  return data;
}

// שיחה עם Claude שמסתיימת בכלי אחד (strict). serverTools = כלים שרצים אצל Anthropic (חיפוש ברשת).
// מחזיר { input, blocks }: הקלט של הכלי (או null אם Claude לא קרא לו) וכל הבלוקים שחזרו בדרך (כולל תוצאות החיפוש).
// זורק Error עם הודעה בעברית כשהקריאה עצמה נכשלה.
export async function callTool(env, { system, tool, content, serverTools = [], maxTokens = 8000 }) {
  const messages = [{ role: 'user', content }];
  const blocks = [];
  let nudged = false;
  for (let step = 0; step < 6; step++) {
    const data = await ask(env, { max_tokens: maxTokens, system, tools: [...serverTools, tool], messages });
    const got = data.content || [];
    blocks.push(...got);
    const use = got.find((b) => b.type === 'tool_use' && b.name === tool.name);
    if (use) return { input: use.input || null, blocks };
    // חיפוש ארוך נעצר באמצע: שולחים את התשובה חזרה כמו שהיא, והשרת ממשיך מאותה נקודה
    if (data.stop_reason === 'pause_turn') {
      messages.push({ role: 'assistant', content: got });
      continue;
    }
    // Claude ענה בטקסט בלי לקרוא לכלי – מבקשים פעם אחת
    if (data.stop_reason === 'end_turn' && !nudged && got.length) {
      nudged = true;
      messages.push({ role: 'assistant', content: got }, { role: 'user', content: `Now call ${tool.name} with your final answer.` });
      continue;
    }
    break;
  }
  return { input: null, blocks };
}


const CATEGORY_LIST = CATEGORIES.map(([k, he]) => `${k} (${he})`).join(', ');

export const ITEMS_TOOL = {
  name: 'catalog_outfit',
  description: 'List every clothing item, shoe and accessory the person is wearing in the photo.',
  strict: true,
  input_schema: {
    type: 'object',
    properties: {
      items: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            name: { type: 'string', description: 'Hebrew, 2-5 words, like a product name in a store: type + main detail (e.g. "ג׳ינס סקיני כהה")' },
            category: { type: 'string', enum: CATEGORY_KEYS },
            color: { type: 'string', description: 'Hebrew, main color in 1-2 words' },
            brand: { type: 'string', description: 'Only if the owner wrote it or a logo is clearly readable, else empty' },
            match_id: { type: 'string', description: 'id of the SAME item from the existing wardrobe list, or empty if it is a new item' },
            box: {
              type: 'object',
              description: 'Where the item is in the photo, fractions of width/height from the top-left corner',
              properties: { x: { type: 'number' }, y: { type: 'number' }, w: { type: 'number' }, h: { type: 'number' } },
              required: ['x', 'y', 'w', 'h'],
              additionalProperties: false,
            },
          },
          required: ['name', 'category', 'color', 'brand', 'match_id', 'box'],
          additionalProperties: false,
        },
      },
    },
    required: ['items'],
    additionalProperties: false,
  },
};

export const ITEMS_SYSTEM = `You catalog a person's own wardrobe from photos of what they wore. You get one photo \
(usually a full-body mirror selfie) and the owner's own words about what they wore (Hebrew, may be partial or empty), \
plus the list of items already in their wardrobe.

- List each visible garment, shoe and accessory as a separate item, once. The owner's words win: if they name an item, \
brand or color, use it; if they mention an item you cannot see (e.g. socks, a watch), still include it with a box \
around where it would be.
- Categories: ${CATEGORY_LIST}.
- Matching: if an item is clearly the same piece as one in the existing wardrobe (same type, color and details, or \
the owner says so), put its id in match_id and reuse its name. When unsure, leave match_id empty - a duplicate is \
easier to fix than a wrong merge.
- Do not describe the person's body, face or looks. Only the clothes.
- Names in natural Israeli Hebrew, like a clothing store would write them.
Always finish by calling catalog_outfit.`;

export const SETS_TOOL = {
  name: 'propose_sets',
  description: 'Propose outfits built only from items in the owner\'s wardrobe.',
  strict: true,
  input_schema: {
    type: 'object',
    properties: {
      sets: {
        type: 'array',
        items: {
          type: 'object',
          properties: {
            title: { type: 'string', description: 'Hebrew, 2-5 words, a name for the look' },
            why: { type: 'string', description: 'Hebrew, 1-2 sentences: why this works for the request' },
            item_ids: { type: 'array', items: { type: 'string' }, description: 'ids from the wardrobe list only' },
            missing: { type: 'string', description: 'Hebrew, optional: one item they do not own that would complete it, else empty' },
          },
          required: ['title', 'why', 'item_ids', 'missing'],
          additionalProperties: false,
        },
      },
    },
    required: ['sets'],
    additionalProperties: false,
  },
};

export const SETS_SYSTEM = `You are a personal stylist with access to the owner's real wardrobe (a catalog built from \
photos of outfits they wore). Build outfits ONLY from the item ids in the list - never invent an item.

- Each set is a complete, wearable outfit (top + bottom or a dress/suit, plus shoes when the wardrobe has any; \
outer layer and accessories when they fit the request). No two items of the same role.
- Follow the request (occasion, weather, mood). Use the history: items and combinations that got compliments are a \
strong signal; prefer fresh combinations over repeating a past outfit exactly, and bring back items not worn for a while.
- If the owner chose an item to build around, every set must include it.
- Sets must be clearly different from each other.
- Hebrew, short and warm, like a stylist in a store. Use "missing" only for one concrete piece worth buying.
Return up to ${MAX_SETS} sets. Always finish by calling propose_sets.`;

// הקלט של הכלי -> פריטים נקיים. ids = מזהי הפריטים שבארון (match_id אחר נמחק)
export function readItems(input, ids) {
  const known = new Set(ids || []);
  if (!input || !Array.isArray(input.items)) return null;
  const seen = new Set();
  const items = input.items
    .map((i) => ({
      name: clean(i?.name).slice(0, 60),
      category: CATEGORY_KEYS.includes(i?.category) ? i.category : 'accessories',
      color: clean(i?.color).slice(0, 30),
      brand: clean(i?.brand).slice(0, 40),
      matchId: known.has(i?.match_id) ? i.match_id : '',
      box: safeBox(i?.box),
    }))
    .filter((i) => i.name)
    // אותו פריט קיים פעמיים – פעם אחת מספיקה
    .filter((i) => !i.matchId || (!seen.has(i.matchId) && seen.add(i.matchId)))
    .slice(0, 30);
  return { items };
}

// הקלט של הכלי -> סטים עם פריטים שבאמת קיימים בארון (לפחות 2). anchor = פריט שחייב להיות בכל סט
export function readSets(input, ids, anchor = '') {
  const known = new Set(ids || []);
  if (!input || !Array.isArray(input.sets)) return null;
  return input.sets
    .map((s) => ({
      title: clean(s?.title).slice(0, 60),
      why: clean(s?.why).slice(0, 400),
      missing: clean(s?.missing).slice(0, 400),
      itemIds: [...new Set((Array.isArray(s?.item_ids) ? s.item_ids : []).filter((id) => known.has(id)))].slice(0, 12),
    }))
    .filter((s) => s.title && s.itemIds.length >= 2 && (!anchor || s.itemIds.includes(anchor)))
    .slice(0, MAX_SETS);
}

// שורה לכל פריט בארון (בלי תמונות – רק טקסט, זול ומהיר)
export function wardrobeLines(items, stats = {}) {
  return items.map((i) => {
    const s = stats[i.id] || {};
    const extra = [i.brand && `brand ${i.brand}`, s.worn != null && `worn ${s.worn}x`, s.compliments && `${s.compliments} compliments`, s.last && `last ${s.last}`]
      .filter(Boolean).join(', ');
    return `${i.id} | ${i.category} | ${i.name} | ${i.color}${extra ? ` | ${extra}` : ''}`;
  }).join('\n');
}

// image: { media_type, data }. text: מה המשתמש כתב שלבש. items: הארון הקיים
export async function analyzeOutfit(env, image, text, items) {
  const content = [
    imageBlock(image),
    {
      type: 'text',
      text: `What the owner wrote they wore:\n"""\n${text || '(nothing)'}\n"""\n\nExisting wardrobe (id | category | name | color):\n${wardrobeLines(items) || '(empty)'}`,
    },
  ];
  const { input } = await callTool(env, { system: ITEMS_SYSTEM, tool: ITEMS_TOOL, content, maxTokens: 6000 });
  const out = readItems(input, items.map((i) => i.id));
  if (!out) throw new Error('הסטייליסט לא החזיר רשימת בגדים. נסו שוב.');
  return out;
}

// request: מה צריך (אירוע, מזג אוויר). history: שורות על לוקים קודמים. anchor: פריט שחייב להיות בסט
export async function suggestSets(env, { request, items, stats, history, anchor }) {
  const anchorItem = items.find((i) => i.id === anchor);
  const text = [
    `Request: ${request || 'Surprise me with good everyday outfits.'}`,
    anchorItem ? `Build every set around this item: ${anchorItem.id} (${anchorItem.name}).` : '',
    `Wardrobe (id | category | name | color | stats):\n${wardrobeLines(items, stats)}`,
    history ? `Recent outfits (date | items | compliments):\n${history}` : '',
  ].filter(Boolean).join('\n\n');
  const { input } = await callTool(env, { system: SETS_SYSTEM, tool: SETS_TOOL, content: [{ type: 'text', text }], maxTokens: 6000 });
  const sets = readSets(input, items.map((i) => i.id), anchorItem ? anchor : '');
  if (!sets?.length) throw new Error('הסטייליסט לא מצא סט מתאים מהארון. נסו בקשה אחרת או הוסיפו עוד לוקים.');
  return { sets };
}
