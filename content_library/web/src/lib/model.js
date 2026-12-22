// המבנה של פריט ושל המספרים – זהה ב-api/model.js וב-web/src/lib/model.js (בדיקה מוודאת). לשנות בשניהם.
//
// פריט (נכתב על ידי Claude): { id, title, page, category, topic, kind, created, order, thumb, summary,
//   videos: [{ label, key, file }], texts: [{ label, text }], ai }
// מספרים (נכתבים על ידי המשתמש), בנפרד מהפריט – כדי שעדכון של פריט לא ימחק אותם:
//   { tiktok: { posted, time, views, likes, comments, shares, updated, day1: { views, likes, comments, shares } }, instagram: {...}, youtube: {...}, notes }
//   views/likes/... = אחרי שבוע (או המספר האחרון שנרשם); day1 = אחרי 24 שעות. נתונים ישנים בלי day1 – ממשיכים לעבוד.
//   link = הקישור לסרטון ברשת (למשל יוטיוב שורטס) – ממנו השרת מעדכן לבד את המספרים (youtube.js). ישן בלי link = ''.
//   parts: [{ label, tiktok: {...}, ... }] – סדרה בהמשכים: מספרים לכל חלק בנפרד (label = שם הסרטון בפריט). ישן בלי parts = [].

export const PLATFORMS = [
  ['tiktok', 'טיקטוק'],
  ['instagram', 'אינסטגרם'],
  ['youtube', 'יוטיוב שורטס'],
  ['facebook', 'פייסבוק'],
];
// קטגוריה ראשית: מה שרלוונטי עכשיו (משחקים, שחקנים, חדשות) או סיפורים והיסטוריה (תוכן שלא מתיישן)
export const CATEGORIES = [
  ['now', 'עכשיו'],
  ['story', 'סיפורים והיסטוריה'],
];
// פריט ישן בלי קטגוריה: לפי הנושא / הסוג
const category = (r) =>
  CATEGORIES.some(([c]) => c === r.category) ? r.category : /סיפור|היסטור/.test(`${r.topic ?? ''} ${r.kind ?? ''}`) ? 'story' : 'now';

// העמודים: לכל עמוד חברתי ספרייה משלו. פריט ישן בלי עמוד שייך ליונייטד
export const PAGES = [['united', 'מנצ׳סטר יונייטד'], ['haifa', 'מכבי חיפה']];

export const COUNTS = ['views', 'likes', 'comments', 'shares'];

export const ID_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
export const KEY_RE = /^[vtp]\/[0-9a-f]{32}\.(mp4|jpg|png|webp)$/;
const DATE_RE = /^\d{4}-\d{2}-\d{2}$/;

const str = (v, max) => String(v ?? '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '').trim().slice(0, max);
const date = (v) => (DATE_RE.test(String(v ?? '')) ? String(v) : '');
// שעת עלייה (שעון ישראל), למשל 20:30 – או ריק
const hhmm = (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v ?? '')) ? String(v) : '');
// קישור לסרטון: רק https, בלי רווחים
const link = (v) => {
  const t = String(v ?? '').trim().slice(0, 300);
  return /^https:\/\/[^\s]+$/.test(t) ? t : '';
};
// מזהה סרטון יוטיוב מקישור (shorts / watch / youtu.be) – או ''
export function youtubeId(v) {
  const m = String(v ?? '').match(/^https:\/\/(?:(?:www\.|m\.)?youtube\.com\/(?:shorts\/|watch\?(?:.*&)?v=|live\/)|youtu\.be\/)([A-Za-z0-9_-]{11})(?:[?&#/]|$)/);
  return m ? m[1] : '';
}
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
    page: PAGES.some(([p]) => p === r.page) ? r.page : 'united',
    category: category(r),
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

// מספרים של רשת אחת
function safePlatform(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const d = s.day1 && typeof s.day1 === 'object' ? s.day1 : {};
  const out = { posted: date(s.posted), time: hhmm(s.time), updated: date(s.updated), link: link(s.link), day1: {} };
  for (const c of COUNTS) {
    out[c] = count(s[c]);
    out.day1[c] = count(d[c]);
  }
  return out;
}
const safePlatforms = (r, out) => {
  for (const [p] of PLATFORMS) out[p] = safePlatform(r[p]);
  return out;
};

// מספרים תקינים לפריט אחד
export function safeStats(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  const out = safePlatforms(r, { notes: String(r.notes ?? '').slice(0, 2000) });
  const seen = new Set();
  out.parts = (Array.isArray(r.parts) ? r.parts : [])
    .map((x) => (x && typeof x === 'object' ? safePlatforms(x, { label: str(x.label, 80) }) : null))
    .filter((x) => x && x.label && !seen.has(x.label) && seen.add(x.label))
    .slice(0, 12);
  return out;
}

// המספרים של הסרטון כולו + של כל חלק (לסיכומים)
const allStats = (stats) => [stats, ...(Array.isArray(stats?.parts) ? stats.parts : [])];
const sum = (stats, pick) => allStats(stats).reduce((a, s) => a + PLATFORMS.reduce((b, [p]) => b + (pick(s?.[p]) || 0), 0), 0);

// סך הצפיות בכל הרשתות – אחרי שבוע, ואם עוד לא נרשם – אחרי יום
export const totalViews = (stats) => sum(stats, (s) => s?.views ?? s?.day1?.views);
// סך הצפיות ב-24 השעות הראשונות
export const dayViews = (stats) => sum(stats, (s) => s?.day1?.views);
// עלה לפחות לרשת אחת?
export const isPosted = (stats) => allStats(stats).some((s) => PLATFORMS.some(([p]) => s?.[p]?.posted));

// שמירה מהטופס: שדה ריק לא מוחק מספר שכבר נשמר (למשל מספר שצוות מילא לבד בזמן שהטופס היה פתוח)
const fill = (a, b) => {
  for (const [p] of PLATFORMS) {
    for (const k of ['posted', 'time', 'updated', 'link']) if (!a[p][k] && b[p][k]) a[p][k] = b[p][k];
    for (const c of COUNTS) {
      if (a[p][c] === null && b[p][c] !== null) a[p][c] = b[p][c];
      if (a[p].day1[c] === null && b[p].day1[c] !== null) a[p].day1[c] = b[p].day1[c];
    }
  }
};
export function keepFilled(incoming, existing) {
  const a = safeStats(incoming);
  const b = safeStats(existing);
  fill(a, b);
  // חלקים: לפי השם; חלק שנשמר ולא נשלח בטופס – נשאר
  for (const old of b.parts) {
    const part = a.parts.find((x) => x.label === old.label);
    if (part) fill(part, old);
    else a.parts.push(old);
  }
  if (!a.notes && b.notes) a.notes = b.notes;
  return a;
}

// עדכון אוטומטי מ"צוות" לרשת אחת: phase = day1 (אחרי יום) או week (אחרי שבוע). רק המספרים שהגיעו משתנים
export function patchStats(existing, { platform, phase, counts, posted, time }) {
  const out = safeStats(existing);
  if (!PLATFORMS.some(([p]) => p === platform)) return null;
  const s = out[platform];
  if (!s.posted && date(posted)) s.posted = date(posted);
  if (!s.time && hhmm(time)) s.time = hhmm(time);
  const c = counts && typeof counts === 'object' ? counts : {};
  for (const k of COUNTS) {
    const n = count(c[k]);
    if (n === null) continue;
    if (phase === 'day1') s.day1[k] = n;
    else s[k] = n;
  }
  if (phase !== 'day1') s.updated = new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);
  return out;
}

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

// "מה עובד" לפי קטגוריה: ממוצע צפיות לסרטון שעלה
export function categoryAverages(items, statsById) {
  return CATEGORIES.map(([c, label]) => {
    const v = items.filter((it) => it.category === c && isPosted(statsById[it.id])).map((it) => totalViews(statsById[it.id]));
    return { category: c, label, count: v.length, avg: v.length ? v.reduce((a, b) => a + b, 0) / v.length : 0 };
  }).filter((b) => b.count);
}

// לוח תכנון: מתי מעלים כל סרטון. לכל פריט רשימת מועדים, כל מועד – סרטון אחד מהפריט (לפי התווית) לרשת אחת או יותר.
//   [{ key, video, platforms: ['tiktok', ...], date, time, done, note }]
// נשמר בנפרד (plan:<id>) – עדכון של פריט או של המספרים לא נוגע בו.
export function safePlan(raw) {
  return (Array.isArray(raw) ? raw : [])
    .map((e) => (e && typeof e === 'object' ? e : {}))
    .map((r) => ({
      key: /^[a-z0-9]{4,24}$/.test(String(r.key ?? '')) ? String(r.key) : '',
      video: str(r.video, 80),
      platforms: [...new Set((Array.isArray(r.platforms) ? r.platforms : []).filter((p) => PLATFORMS.some(([q]) => q === p)))],
      date: date(r.date),
      time: hhmm(r.time),
      done: r.done === true,
      note: str(r.note, 200),
    }))
    .filter((e) => e.date && e.platforms.length)
    .map((e, i) => ({ ...e, key: e.key || `e${i}${e.date.replace(/-/g, '')}` }))
    .slice(0, 40);
}

// רשת אחת במועד עלתה? לפי מה שנרשם בסרטון ("עלה" + תאריך, ידנית / מ"צוות" / מהבדיקה האוטומטית).
// אם יש לסרטון כמה מועדים באותה רשת (למשל קצר וארוך) – רק כשתאריך ההעלאה הוא תאריך המועד.
// סדרה בהמשכים: מועד של חלק מסוים – לפי מה שנרשם לאותו חלק.
const partOf = (stats, label) => (label && Array.isArray(stats?.parts) ? stats.parts.find((x) => x.label === label) : null);
export function platformDone(entry, p, stats, plan) {
  const part = partOf(stats, entry.video);
  if (part?.[p]?.posted) return true;
  const posted = stats?.[p]?.posted;
  if (!posted) return false;
  const same = (plan || []).filter((e) => e.platforms.includes(p)).length;
  return same <= 1 || posted === entry.date;
}

// עלה? מסומן ידנית, או שכל הרשתות שלו רשומות כ"עלה"
export const isDone = (e, stats, plan = [e]) => e.done || e.platforms.every((p) => platformDone(e, p, stats, plan));

// סימון אוטומטי: כל מועד שכל הרשתות שלו כבר עלו הופך ל"עלה". מחזיר null אם אין מה לשנות
export function tickPlan(plan, stats) {
  const next = plan.map((e) => (!e.done && isDone(e, stats, plan) ? { ...e, done: true } : e));
  return next.some((e, i) => e !== plan[i]) ? next : null;
}

// ---- בנק תמונות: צילומים אמיתיים (שחקנים, מאמן, אצטדיון...) שהמשתמש מעלה, ו-Claude מוריד לפי שם לסרטונים ----
// { id, page, name, kind, key (p/<אקראי>.jpg|png|webp), w, h, created }
export const PHOTO_KINDS = [
  ['player', 'שחקן'],
  ['coach', 'מאמן'],
  ['stadium', 'אצטדיון'],
  ['crest', 'סמל'],
  ['fans', 'אוהדים'],
  ['moment', 'רגע ממשחק'],
  ['other', 'אחר'],
];
export const MAX_PHOTO_BYTES = 8 * 1024 * 1024;
const dim = (v) => {
  const n = Math.round(Number(v));
  return Number.isFinite(n) && n > 0 && n <= 20000 ? n : 0;
};

// תמונה תקינה (גם רשומה ישנה / חסרת שדות)
export function safePhoto(raw) {
  const r = raw && typeof raw === 'object' ? raw : {};
  return {
    id: /^[0-9a-f]{8,32}$/.test(String(r.id ?? '')) ? String(r.id) : '',
    page: PAGES.some(([p]) => p === r.page) ? r.page : 'united',
    name: str(r.name, 80),
    kind: PHOTO_KINDS.some(([k]) => k === r.kind) ? r.kind : 'other',
    key: key(r.key),
    w: dim(r.w),
    h: dim(r.h),
    created: Number.isFinite(Number(r.created)) ? Number(r.created) : 0,
  };
}
