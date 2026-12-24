// עזרים לתצוגה: מחיר, הנחה, תוקף, חיפוש ודילים דומים (פונקציות טהורות + בדיקות)
import { discountOf } from './model.js';

export const money = (n) => (n > 0 ? `${Number(n).toLocaleString('he-IL', { maximumFractionDigits: 2 })} ₪` : '');
export const off = (d) => discountOf(d.price, d.was);

// "בתוקף עד 31.12" / "נגמר היום" / ""
export function until(ms, now = Date.now()) {
  if (!ms) return '';
  const day = 24 * 60 * 60 * 1000;
  if (ms < now) return 'נגמר';
  if (ms - now < day) return 'נגמר היום';
  const d = new Date(ms);
  return `בתוקף עד ${d.getDate()}.${d.getMonth() + 1}`;
}

const norm = (s) => String(s || '').toLowerCase().replace(/[׳'"״]/g, '').replace(/\s+/g, ' ').trim();

// חיפוש: כל מילה צריכה להופיע בכותרת, בתיאור, בחנות או בשם הקטגוריה
export function search(deals, q, categories = []) {
  const words = norm(q).split(' ').filter(Boolean);
  if (!words.length) return [];
  const cat = Object.fromEntries(categories.map((c) => [c.id, c.name]));
  return deals.filter((d) => {
    const hay = norm(`${d.title} ${d.text} ${d.store} ${cat[d.category] || ''}`);
    return words.every((w) => hay.includes(w));
  });
}

// "הכי שווים": מסומנים כחמים קודם, ואז לפי אחוז ההנחה
export const hottest = (deals) => [...deals].sort((a, b) => Number(b.hot) - Number(a.hot) || off(b) - off(a) || b.createdAt - a.createdAt);

// דילים דומים: אותה קטגוריה קודם, בלי הדיל עצמו
export const similar = (deals, deal, n = 6) =>
  deals.filter((d) => d.id !== deal.id).sort((a, b) => Number(b.category === deal.category) - Number(a.category === deal.category)).slice(0, n);

// תאריך מתוך שדה date (YYYY-MM-DD) -> סוף היום. ולהפך
export const dateToMs = (s) => (s ? new Date(`${s}T23:59:59`).getTime() : 0);
export const msToDate = (ms) => {
  if (!ms) return '';
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};
