// בנק תמונות: פונקציות טהורות (הקטנה, סינון, קיבוץ) – בלי דפדפן, כדי שאפשר לבדוק.
import { PHOTO_KINDS } from './model';

export const MAX_SIDE = 1600;

// גודל אחרי הקטנה: הצלע הארוכה לא עוברת max; לא מגדילים תמונה קטנה
export function fitSize(w, h, max = MAX_SIDE) {
  const W = Math.max(1, Math.round(Number(w) || 0));
  const H = Math.max(1, Math.round(Number(h) || 0));
  const long = Math.max(W, H);
  if (long <= max) return { w: W, h: H };
  const k = max / long;
  return { w: Math.max(1, Math.round(W * k)), h: Math.max(1, Math.round(H * k)) };
}

export const kindLabel = (kind) => PHOTO_KINDS.find(([k]) => k === kind)?.[1] || 'אחר';

// סינון לפי סוג ('all' = הכול) ולפי חיפוש בשם (בלי רגישות לאותיות)
export function filterPhotos(photos, kind = 'all', query = '') {
  const q = String(query).trim().toLowerCase();
  return photos.filter((p) => (kind === 'all' || p.kind === kind) && (!q || p.name.toLowerCase().includes(q)));
}

// כמה תמונות מכל סוג (רק סוגים שיש בהם), בסדר הרשימה הקבועה
export function countByKind(photos) {
  return PHOTO_KINDS.map(([k, label]) => ({ kind: k, label, count: photos.filter((p) => p.kind === k).length })).filter((x) => x.count > 0);
}

// שם קובץ ללא סיומת, כהצעה לשם בתמונה (למשל "bruno_1.jpg" -> "bruno 1"); שמות מצלמה כמו IMG_1234 לא מוצעים
export function suggestName(filename) {
  const base = String(filename || '').replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').trim();
  return /^(img|dsc|pxl|photo|screenshot|image)?\s*\d*[\s\d]*$/i.test(base) ? '' : base.slice(0, 80);
}
