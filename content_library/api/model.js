// המבנה של פריט ושל המספרים – זהה ב-api/model.js וב-web/src/lib/model.js (בדיקה מוודאת). לשנות בשניהם.
//
// פריט (נכתב על ידי Claude): { id, title, topic, kind, created, order, thumb, summary,
//   videos: [{ label, key, file }], texts: [{ label, text }], ai }
// מספרים (נכתבים על ידי המשתמש), בנפרד מהפריט – כדי שעדכון של פריט לא ימחק אותם:
//   { tiktok: { posted, views, likes, comments, shares, updated }, instagram: {...}, youtube: {...}, notes }

export const PLATFORMS = [
  ['tiktok', 'טיקטוק'],
  ['instagram', 'אינסטגרם'],
  ['youtube', 'יוטיוב שורטס'],
];
export const COUNTS = ['views', 'likes', 'comments', 'shares'];

export const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const KEY_RE = /^[vt]\/[0-9a-f]{32}\.(mp4|jpg|png|webp)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const str = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const date = (v) => (DATE_RE.test(String(v ?? '')) ? String(v) : '');
const key = (v) => (KEY_RE.test(String(v ?? '')) ? String(v) : '');
const count = (v) => {
  if (v === null || v === undefined || v === '') return null;
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n >= 0 && n <= 1e10 ? n : null;
};

// פריט תקין (גם פריט ישן / חסר שדות)
export function safeItem(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    id: ID_RE.test(String(r.id ?? '')) ? String(r.id) : '',
    title: str(r.title, 120),
    topic: str(r.topic, 40) || 'כללי',
    kind: str(r.kind, 40),
    created: date(r.created),
    order: Number.isFinite(Number(r.order)) ? Number(r.order) : 0,
    thumb: key(r.thumb),
    summary: str(r.summary, 1000),
    videos: (Array.isArray(r.videos) ? r.videos : [])
      .map((v) => ({ label: str(v?.label, 80), key: key(v?.key), file: str(v?.file, 80).replace(/[^\w.-]/g, '_') || 'video.mp4' }))
      .filter((v) => v.key)
      .slice(0, 6),
    texts: (Array.isArray(r.texts) ? r.texts : [])
      .map((t) => ({ label: str(t?.label, 60), text: String(t?.text ?? '').slice(0, 3000) }))
      .filter((t) => t.text.trim())
      .slice(0, 12),
    ai: str(r.ai, 300),
  };
}

// מספרים תקינים לפריט אחד
export function safeStats(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const out = { notes: String(r.notes ?? '').slice(0, 2000) };
  for (const [p] of PLATFORMS) {
    const s = r[p] && typeof r[p] === 'object' ? r[p] : {};
    out[p] = { posted: date(s.posted), updated: date(s.updated) };
    for (const c of COUNTS) out[p][c] = count(s[c]);
  }
  return out;
}

// סך הצפיות בכל הרשתות
export const totalViews = (stats) => PLATFORMS.reduce((a, [p]) => a + (stats?.[p]?.views || 0), 0);
// עלה לפחות לרשת אחת?
export const isPosted = (stats) => PLATFORMS.some(([p]) => stats?.[p]?.posted);

// "מה עובד": ממוצע צפיות לסרטון לכל נושא – רק סרטונים שעלו. מהגבוה לנמוך
export function topicAverages(items, statsById) {
  const by = {};
  for (const it of items) {
    const s = statsById[it.id];
    if (!isPosted(s)) continue;
    (by[it.topic] ||= []).push(totalViews(s));
  }
  return Object.entries(by)
    .map(([topic, v]) => ({ topic, avg: v.reduce((a, b) => a + b, 0) / v.length, count: v.length }))
    .sort((a, b) => b.avg - a.avg);
}
