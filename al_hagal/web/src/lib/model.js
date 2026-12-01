// הקבועים של "על הגל" – כפולים ב-api/model.js (בדיקה בשרת מוודאת שזהים). לשנות בשניהם.

export const GENRES = [
  { id: 'pop', label: 'פופ' },
  { id: 'mizrahi', label: 'מזרחית' },
  { id: 'rock', label: 'רוק / אינדי' },
  { id: 'hiphop', label: 'היפ הופ' },
  { id: 'electronic', label: 'אלקטרוני' },
  { id: 'jazz', label: "ג'אז / סול" },
  { id: 'acoustic', label: 'אקוסטי / זמר עברי' },
  { id: 'religious', label: 'יהודי / חסידי' },
  { id: 'world', label: 'מוזיקת עולם' },
  { id: 'kids', label: 'ילדים' },
  { id: 'other', label: 'אחר' },
];
export const genreLabel = (id) => GENRES.find((g) => g.id === id)?.label || 'אחר';

// radio עכשיו; tv – ערוצים שמשדרים קליפים (בהמשך)
export const MEDIA = [
  { id: 'radio', label: 'רדיו' },
  { id: 'tv', label: 'טלוויזיה (קליפים)' },
];

export const ROLES = [
  { id: 'host', label: 'שדרן/ית' },
  { id: 'editor', label: 'עורך/ת מוזיקלי/ת' },
  { id: 'producer', label: 'מפיק/ה' },
  { id: 'station', label: 'כתובת התחנה' },
  { id: 'other', label: 'אחר' },
];
export const roleLabel = (id) => ROLES.find((r) => r.id === id)?.label || '';

export const STATUS_LABEL = {
  draft: 'טיוטה',
  pending: 'מחכה לאישור',
  approved: 'מאושר – יוצא במייל של השבוע',
  rejected: 'הוחזר לתיקון',
  sent: 'נשלח לאנשי המדיה',
};

export const VERDICTS = [
  { id: 'play', label: 'אשמיע', emoji: '📻' },
  { id: 'maybe', label: 'אולי', emoji: '🤔' },
  { id: 'no', label: 'לא מתאים לי', emoji: '🙏' },
];
export const verdictOf = (id) => VERDICTS.find((v) => v.id === id);

export const MIN_BUSINESS_DAYS = 5;
const addDays = (iso, n) => new Date(Date.parse(`${iso}T12:00:00Z`) + n * 86400000).toISOString().slice(0, 10);
export const isWeekend = (iso) => [5, 6].includes(new Date(`${iso}T12:00:00Z`).getUTCDay());
export const israelToday = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Jerusalem' }).format(new Date());

// תאריך ההפצה המוקדם ביותר: 5 ימי עבודה (ראשון–חמישי), לא שישי / שבת
export function earliestRelease(todayIso) {
  let d = todayIso;
  let n = 0;
  while (n < MIN_BUSINESS_DAYS) {
    d = addDays(d, 1);
    if (!isWeekend(d)) n += 1;
  }
  return d;
}

// "יום שני, 14 בדצמבר"
export function niceDate(iso) {
  if (!iso) return '';
  return new Intl.DateTimeFormat('he-IL', { weekday: 'long', day: 'numeric', month: 'long', timeZone: 'UTC' }).format(new Date(`${iso}T12:00:00Z`));
}

// מה חסר לפני שליחה לאישור
export function missing(r) {
  const out = [];
  if (!r.title) out.push('שם השיר');
  if (!r.artistName) out.push('שם האמן');
  if (!r.audioKey) out.push('קובץ השיר');
  if (!r.coverKey) out.push('תמונת עטיפה');
  if (!r.rightsOk) out.push('אישור זכויות');
  return out;
}
