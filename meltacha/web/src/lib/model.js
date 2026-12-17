// המבנה של הנתונים – זהה ל-web/src/lib/model.js (בדיקה מוודאת). לשנות בשניהם.
//   פריט:  { id, name, category, color, brand, notes, photo (מזהה הלוק שהתמונה שלו מציגה את הפריט), box, createdAt, updatedAt }
//   לוק:   { id, date, wore, occasion, season (winter | spring | summer | autumn או ''), notes, compliments: [{ text, from }], itemIds, boxes: { itemId: box }, photo, createdAt, updatedAt }
//   סט:    { id, title, why, missing, itemIds, createdAt }
//   box = מיקום הפריט בתמונה, שברים 0-1: { x, y, w, h } (או null)
export const CATEGORIES = [
  ['tops', 'חולצות'],
  ['knitwear', 'סריגים וקפוצ׳ונים'],
  ['outerwear', 'ג׳קטים ומעילים'],
  ['pants', 'מכנסיים'],
  ['shorts', 'מכנסיים קצרים'],
  ['skirts', 'חצאיות'],
  ['dresses', 'שמלות ואוברולים'],
  ['suits', 'חליפות'],
  ['shoes', 'נעליים'],
  ['bags', 'תיקים'],
  ['accessories', 'אקססוריז'],
];
export const CATEGORY_KEYS = CATEGORIES.map(([k]) => k);

// עונות השנה של הלוק (או '' = לא נבחרה)
export const SEASONS = [
  ['winter', 'חורף'],
  ['spring', 'אביב'],
  ['summer', 'קיץ'],
  ['autumn', 'סתיו'],
];
export const SEASON_KEYS = SEASONS.map(([k]) => k);

export const LIMITS = { name: 60, color: 30, brand: 40, notes: 1000, wore: 1500, occasion: 60, compliment: 300, compliments: 30, items: 30, title: 60, why: 400 };

const str = (v, max) => (typeof v === 'string' ? v.replace(/[\u0000-\u0008\u000b-\u001f]/g, '').trim().slice(0, max) : '');
const num = (v) => (Number.isFinite(Number(v)) ? Number(v) : 0);
export const isId = (v) => typeof v === 'string' && /^[a-z0-9]{6,32}$/.test(v);

// מיקום בתמונה: 4 שברים בטווח, לא ריק. אחרת null
export function safeBox(b) {
  if (!b || typeof b !== 'object') return null;
  const c = (v) => Math.min(1, Math.max(0, Number(v)));
  const x = c(b.x), y = c(b.y);
  const w = Math.min(c(b.w), 1 - x), h = Math.min(c(b.h), 1 - y);
  if (![x, y, w, h].every(Number.isFinite) || w < 0.02 || h < 0.02) return null;
  const r = (v) => Math.round(v * 1000) / 1000;
  return { x: r(x), y: r(y), w: r(w), h: r(h) };
}

export const safeDate = (v) => (typeof v === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : '');

// פריט ישן / חסר שדות ממשיך לעבוד
export function safeItem(p) {
  return {
    id: isId(p?.id) ? p.id : '',
    name: str(p?.name, LIMITS.name),
    category: CATEGORY_KEYS.includes(p?.category) ? p.category : 'accessories',
    color: str(p?.color, LIMITS.color),
    brand: str(p?.brand, LIMITS.brand),
    notes: str(p?.notes, LIMITS.notes),
    photo: isId(p?.photo) ? p.photo : '',
    box: safeBox(p?.box),
    createdAt: num(p?.createdAt),
    updatedAt: num(p?.updatedAt),
  };
}

export function safeOutfit(o) {
  const ids = Array.isArray(o?.itemIds) ? [...new Set(o.itemIds.filter(isId))].slice(0, LIMITS.items) : [];
  const boxes = {};
  for (const id of ids) {
    const b = safeBox(o?.boxes?.[id]);
    if (b) boxes[id] = b;
  }
  return {
    id: isId(o?.id) ? o.id : '',
    date: safeDate(o?.date),
    wore: str(o?.wore, LIMITS.wore),
    occasion: str(o?.occasion, LIMITS.occasion),
    season: SEASON_KEYS.includes(o?.season) ? o.season : '',
    notes: str(o?.notes, LIMITS.notes),
    compliments: (Array.isArray(o?.compliments) ? o.compliments : [])
      .map((c) => ({ text: str(c?.text, LIMITS.compliment), from: str(c?.from, LIMITS.name) }))
      .filter((c) => c.text || c.from)
      .slice(0, LIMITS.compliments),
    itemIds: ids,
    boxes,
    photo: o?.photo === true,
    createdAt: num(o?.createdAt),
    updatedAt: num(o?.updatedAt),
  };
}

export function safeSet(s) {
  return {
    id: isId(s?.id) ? s.id : '',
    title: str(s?.title, LIMITS.title),
    why: str(s?.why, LIMITS.why),
    missing: str(s?.missing, LIMITS.why),
    itemIds: Array.isArray(s?.itemIds) ? [...new Set(s.itemIds.filter(isId))].slice(0, 12) : [],
    createdAt: num(s?.createdAt),
  };
}
