// "על הגל" – הכללים המשותפים: ניקוי שדות, תאריכים, סגנונות ורשימת התחנות ההתחלתית.
// הסגנונות, המדיה והסטטוסים כפולים ב-web/src/lib/model.js – לשנות בשניהם (בדיקה מוודאת).

export const GENRES = ['pop', 'mizrahi', 'rock', 'hiphop', 'electronic', 'jazz', 'acoustic', 'religious', 'world', 'kids', 'other'];
// radio = רדיו (עכשיו). tv = ערוצי טלוויזיה שמשדרים קליפים (המבנה מוכן, המסכים בהמשך)
export const MEDIA = ['radio', 'tv'];
export const OUTLET_KINDS = ['national', 'regional', 'online', 'tv', 'other'];
export const ROLES = ['host', 'editor', 'producer', 'station', 'other'];
export const VERDICTS = ['play', 'maybe', 'no'];
// draft = טיוטה, pending = מחכה לאישור, approved = מאושר (יוצא במייל של השבוע), rejected = הוחזר לתיקון, sent = נשלח
export const STATUSES = ['draft', 'pending', 'approved', 'rejected', 'sent'];
export const MIN_BUSINESS_DAYS = 5;

export class HttpError extends Error {
  constructor(status, message) {
    super(message);
    this.status = status;
  }
}
export const fail = (status, message) => new HttpError(status, message);

// טקסט נקי: בלי תווים בלתי נראים / שליטה, באורך מוגבל
export function text(v, max = 200) {
  return String(v ?? '')
    .replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f\u007f​-‏‪-‮⁦-⁩﻿]/g, '')
    .trim()
    .slice(0, max);
}

export function email(v) {
  const e = text(v, 160).toLowerCase();
  return /^[^\s@<>()"',;]+@[^\s@<>()"',;]+\.[a-z]{2,}$/.test(e) ? e : '';
}

export function url(v) {
  const u = text(v, 400);
  try {
    const p = new URL(u);
    return p.protocol === 'https:' || p.protocol === 'http:' ? p.href : '';
  } catch {
    return '';
  }
}

const pick = (v, list, def) => (list.includes(v) ? v : def);
const pickMany = (v, list) => [...new Set((Array.isArray(v) ? v : []).filter((x) => list.includes(x)))];

// ---- תאריכים (שעון ישראל) ----
export const israelDate = (ms) => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date(ms));
export const israelHour = (ms) => Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Asia/Jerusalem', hour: '2-digit', hourCycle: 'h23' }).format(new Date(ms)));
const dayOf = (iso) => new Date(`${iso}T12:00:00Z`).getUTCDay(); // 0 = ראשון ... 5 = שישי, 6 = שבת
export const addDays = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const isWeekend = (iso) => dayOf(iso) === 5 || dayOf(iso) === 6;

// תאריך ההפצה המוקדם ביותר: 5 ימי עבודה (ראשון–חמישי) אחרי היום, ולא שישי / שבת
export function earliestRelease(todayIso) {
  let d = todayIso;
  let n = 0;
  while (n < MIN_BUSINESS_DAYS) {
    d = addDays(d, 1);
    if (!isWeekend(d)) n += 1;
  }
  return d;
}

export function validReleaseDate(iso, todayIso) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso || '') || Number.isNaN(Date.parse(iso))) return 'צריך לבחור תאריך הפצה';
  if (isWeekend(iso)) return 'לא מפיצים בשישי ובשבת. בחרו יום אחר';
  if (iso < earliestRelease(todayIso)) return `תאריך ההפצה צריך להיות לפחות ${MIN_BUSINESS_DAYS} ימי עבודה מהיום`;
  if (iso > addDays(todayIso, 365)) return 'אפשר לתזמן עד שנה קדימה';
  return '';
}

// ---- שיר ----
export function cleanRelease(r = {}) {
  return {
    title: text(r.title, 120),
    artistName: text(r.artistName, 120),
    genre: pick(r.genre, GENRES, 'other'),
    medium: pick(r.medium, MEDIA, 'radio'),
    credits: text(r.credits, 1500),
    lyrics: text(r.lyrics, 6000),
    press: text(r.press, 4000),
    links: (Array.isArray(r.links) ? r.links : []).map(url).filter(Boolean).slice(0, 6),
    durationSec: Math.max(0, Math.min(3600, Math.round(Number(r.durationSec) || 0))),
    releaseDate: text(r.releaseDate, 10),
    audioKey: text(r.audioKey, 120),
    coverKey: text(r.coverKey, 120),
    // לעתיד – קליפ לערוצי טלוויזיה
    videoKey: text(r.videoKey, 120),
    rightsOk: r.rightsOk === true,
  };
}

// שיר ישן / חסר – ברירות מחדל (הנתונים נשמרים לאורך זמן)
export function safeRelease(r = {}) {
  return {
    id: '', artistId: '', status: 'draft', adminNote: '', createdAt: 0, updatedAt: 0, submittedAt: 0, sentAt: 0, digestId: '',
    ...cleanRelease(r),
    ...Object.fromEntries(['id', 'artistId', 'adminNote', 'digestId'].map((k) => [k, text(r[k], 600)])),
    status: pick(r.status, STATUSES, 'draft'),
    createdAt: Number(r.createdAt) || 0,
    updatedAt: Number(r.updatedAt) || 0,
    submittedAt: Number(r.submittedAt) || 0,
    sentAt: Number(r.sentAt) || 0,
  };
}

// מה שחסר לפני שליחה לאישור (רשימה ריקה = מוכן)
export function missing(r) {
  const out = [];
  if (!r.title) out.push('שם השיר');
  if (!r.artistName) out.push('שם האמן');
  if (!r.audioKey) out.push('קובץ השיר');
  if (!r.coverKey) out.push('תמונת עטיפה');
  if (!r.rightsOk) out.push('אישור זכויות');
  return out;
}

// ---- תחנה / ערוץ ----
export function cleanOutlet(o = {}) {
  return {
    name: text(o.name, 80),
    kind: pick(o.kind, OUTLET_KINDS, 'other'),
    medium: pick(o.medium, MEDIA, 'radio'),
    region: text(o.region, 60),
    site: url(o.site),
    notes: text(o.notes, 400),
    // נבדק מול מקור ציבורי (אתר התחנה / הרשות השנייה)
    verified: o.verified === true,
  };
}

// ---- איש מדיה ----
// source: signup = נרשם בעצמו (הסכים לקבל), public = כתובת הגשה שהתחנה מפרסמת בעצמה (עם קישור למקור)
export function cleanContact(c = {}) {
  return {
    name: text(c.name, 80),
    role: pick(c.role, ROLES, 'other'),
    outletId: text(c.outletId, 40),
    outletName: text(c.outletName, 80),
    show: text(c.show, 80),
    email: email(c.email),
    medium: pick(c.medium, MEDIA, 'radio'),
    genres: pickMany(c.genres, GENRES),
    source: pick(c.source, ['signup', 'public'], 'public'),
    sourceUrl: url(c.sourceUrl),
    notes: text(c.notes, 400),
  };
}

export function safeContact(c = {}) {
  return {
    id: text(c.id, 40), status: pick(c.status, ['pending', 'active', 'paused'], 'pending'), createdAt: Number(c.createdAt) || 0,
    consentAt: Number(c.consentAt) || 0, checkedAt: Number(c.checkedAt) || 0, keyHash: text(c.keyHash, 80),
    ...cleanContact(c),
  };
}

// אותו איש מדיה רוצה את השיר? (סגנונות ריקים = הכול)
export const wants = (contact, release) =>
  contact.medium === release.medium && (!contact.genres.length || contact.genres.includes(release.genre));

// ---- תגובה של איש מדיה ----
export function cleanReaction(x = {}) {
  const rating = Math.round(Number(x.rating) || 0);
  return {
    verdict: pick(x.verdict, VERDICTS, ''),
    rating: rating >= 1 && rating <= 5 ? rating : 0,
    note: text(x.note, 600),
  };
}

// ---- רשימת התחנות ההתחלתית (רק שמות ואתרים – בלי כתובות מייל; המנהל מוסיף ומאמת במסך "תחנות") ----
// verified: false = עוד לא נבדק מול מקור. אפשר לערוך, להוסיף ולהסתיר במסך הניהול.
export const SEED_OUTLETS = [
  ['kan-gimel', 'כאן גימל', 'national', 'radio', 'ארצי'],
  ['kan-bet', 'כאן ב', 'national', 'radio', 'ארצי'],
  ['kan-88', 'כאן 88', 'national', 'radio', 'ארצי'],
  ['kan-reka', 'כאן רקע', 'national', 'radio', 'ארצי'],
  ['galgalatz', 'גלגלצ', 'national', 'radio', 'ארצי'],
  ['galatz', 'גלי צה"ל', 'national', 'radio', 'ארצי'],
  ['r103', 'רדיו ללא הפסקה 103FM', 'regional', 'radio', 'גוש דן'],
  ['r102', 'רדיו תל אביב 102FM', 'regional', 'radio', 'תל אביב'],
  ['eco99', 'אקו 99FM', 'regional', 'radio', 'מרכז'],
  ['radius100', 'רדיוס 100FM', 'regional', 'radio', 'מרכז'],
  ['haifa', 'רדיו חיפה', 'regional', 'radio', 'חיפה'],
  ['tzafon', 'רדיו צפון', 'regional', 'radio', 'צפון'],
  ['kol-rega', 'רדיו קול רגע', 'regional', 'radio', 'צפון'],
  ['jerusalem', 'רדיו ירושלים', 'regional', 'radio', 'ירושלים'],
  ['darom', 'רדיו דרום', 'regional', 'radio', 'דרום'],
  ['galei-israel', 'רדיו גלי ישראל', 'regional', 'radio', 'יהודה ושומרון'],
  ['lev-hamedina', 'רדיו לב המדינה', 'regional', 'radio', 'שרון'],
  ['emtza-haderech', 'רדיו אמצע הדרך', 'regional', 'radio', 'מרכז'],
  ['kol-chai', 'רדיו קול חי', 'regional', 'radio', 'ייעודי – ציבור דתי'],
  ['kol-barama', 'רדיו קול ברמה', 'regional', 'radio', 'ייעודי – ציבור דתי'],
  ['music24', 'ערוץ 24 – מוזיקה ישראלית', 'tv', 'tv', 'ארצי'],
].map(([id, name, kind, medium, region]) => ({ id, name, kind, medium, region, site: '', notes: '', verified: false, hidden: false }));
