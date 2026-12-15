// חישובים על הארון (פונקציות טהורות + בדיקות ב-closet.test.js)
import { CATEGORIES } from './model.js';

export const CATEGORY_LABEL = Object.fromEntries(CATEGORIES);
export const categoryLabel = (k) => CATEGORY_LABEL[k] || 'אחר';

export const newId = () => `${Date.now().toString(36)}${Math.random().toString(36).slice(2, 8)}`;

// התאריך של היום בשעון המקומי (YYYY-MM-DD)
export function today(d = new Date()) {
  const p = (n) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())}`;
}

// 2026-12-03 -> 3.12.26
export function shortDate(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${Number(m[3])}.${Number(m[2])}.${m[1].slice(2)}` : '';
}

// לכל פריט: כמה פעמים נלבש, כמה מחמאות קיבלו הלוקים שלו, מתי נלבש לאחרונה
export function itemStats(outfits) {
  const stats = {};
  for (const o of outfits) {
    for (const id of o.itemIds) {
      const s = (stats[id] ||= { worn: 0, compliments: 0, last: '' });
      s.worn++;
      s.compliments += o.compliments.length;
      if ((o.date || '') > s.last) s.last = o.date;
    }
  }
  return stats;
}

const EMPTY = { worn: 0, compliments: 0, last: '' };
export const statOf = (stats, id) => stats[id] || EMPTY;

export const SORTS = [
  ['worn', 'הכי נלבש'],
  ['compliments', 'הכי מחמיא'],
  ['new', 'חדש בארון'],
  ['forgotten', 'לא נלבש מזמן'],
];

export function sortItems(items, stats, mode) {
  const s = (i) => statOf(stats, i.id);
  const list = [...items];
  if (mode === 'compliments') return list.sort((a, b) => s(b).compliments - s(a).compliments || s(b).worn - s(a).worn);
  if (mode === 'new') return list.sort((a, b) => b.createdAt - a.createdAt);
  if (mode === 'forgotten') return list.sort((a, b) => (s(a).last || '').localeCompare(s(b).last || '') || s(a).worn - s(b).worn);
  return list.sort((a, b) => s(b).worn - s(a).worn || b.createdAt - a.createdAt);
}

// כמה פריטים יש בכל קטגוריה (רק קטגוריות שיש בהן משהו, בסדר הקבוע)
export function categoryCounts(items) {
  const counts = {};
  for (const i of items) counts[i.category] = (counts[i.category] || 0) + 1;
  return CATEGORIES.filter(([k]) => counts[k]).map(([k, label]) => ({ key: k, label, count: counts[k] }));
}

// לוקים מהחדש לישן
export const sortOutfits = (outfits) => [...outfits].sort((a, b) => (b.date || '').localeCompare(a.date || '') || b.createdAt - a.createdAt);

export const looksWith = (outfits, itemId) => sortOutfits(outfits.filter((o) => o.itemIds.includes(itemId)));

// המחמאות האחרונות (לפס ההודעות העליון)
export function latestCompliments(outfits, max = 6) {
  const out = [];
  for (const o of sortOutfits(outfits)) {
    for (const c of o.compliments) {
      if (c.text) out.push({ ...c, outfitId: o.id });
      if (out.length >= max) return out;
    }
  }
  return out;
}

// מה מציגים כתמונה של פריט: הלוק שממנו הוא בא והמיקום בתוכו
export function itemPhoto(item, outfits) {
  if (item.photo) return { outfitId: item.photo, box: item.box };
  const o = outfits.find((x) => x.photo && x.itemIds.includes(item.id));
  return o ? { outfitId: o.id, box: o.boxes[item.id] || null } : null;
}

// מיקום התמונה כדי שהפריט (box) ימלא מסגרת ביחס frame (רוחב/גובה), עם שוליים.
// ratio = רוחב/גובה של התמונה. מחזיר אחוזים: { left, top, width } או null (להציג את התמונה כולה)
export function focusStyle(box, ratio, frame = 3 / 4, pad = 0.18) {
  if (!box || !(ratio > 0)) return null;
  // כל הגדלים ביחידות של רוחב התמונה = 1
  const imgH = 1 / ratio;
  const bw = box.w * (1 + pad * 2);
  const bh = box.h * imgH * (1 + pad * 2);
  const cx = box.x + box.w / 2;
  const cy = (box.y + box.h / 2) * imgH;
  // המסגרת: רוחב F, גובה F/frame. בוחרים F כך שהפריט נכנס כולו
  let F = Math.max(bw, bh * frame);
  F = Math.min(F, 1, imgH * frame); // לא יותר גדול מהתמונה עצמה
  const H = F / frame;
  let x0 = Math.min(Math.max(cx - F / 2, 0), 1 - F);
  let y0 = Math.min(Math.max(cy - H / 2, 0), imgH - H);
  x0 = Math.max(0, x0);
  y0 = Math.max(0, y0);
  const r = (v) => Math.round(v * 10) / 10;
  return { width: r(100 / F), left: r((-x0 / F) * 100), top: r((-y0 / H) * 100) };
}
