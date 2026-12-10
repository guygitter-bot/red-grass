// החישובים של "שעון נוכחות" – פונקציות טהורות (בלי רשת ובלי מסך), עם בדיקות ב-clock.test.js.
// יום: { t: ''|'work'|'vac'|'sick', s: 'HH:MM', e: 'HH:MM', n: הערה } (יום בלי סוג אבל עם הערה נשמר) במפתח `${עובד}|${YYYY-MM-DD}`.

export const MAX_NOTE = 200;
export const TYPES = ['work', 'vac', 'sick'];
export const TYPE_LABEL = { work: 'עבודה', vac: 'חופש', sick: 'מחלה' };
export const WEEKDAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
export const MONTHS = ['ינואר', 'פברואר', 'מרץ', 'אפריל', 'מאי', 'יוני', 'יולי', 'אוגוסט', 'ספטמבר', 'אוקטובר', 'נובמבר', 'דצמבר'];

const pad = (n) => String(n).padStart(2, '0');

// ברירות מחדל לנתונים ישנים / חסרים
export function safeDay(d) {
  const t = TYPES.includes(d?.t) ? d.t : '';
  const n = typeof d?.n === 'string' ? d.n.slice(0, MAX_NOTE) : '';
  if (!t && !n) return null;
  return { t, s: t === 'work' && validTime(d.s) ? d.s : '', e: t === 'work' && validTime(d.e) ? d.e : '', n };
}

export function safeEmployee(e) {
  const rate = e?.rate === null || e?.rate === undefined || e?.rate === '' ? null : Number(e.rate);
  return {
    id: String(e?.id || ''),
    name: String(e?.name || ''),
    phone: String(e?.phone || ''),
    email: String(e?.email || ''),
    rate: Number.isFinite(rate) && rate >= 0 ? rate : null,
    order: Number(e?.order) || 0,
    active: e?.active !== false,
  };
}

export const validTime = (t) => typeof t === 'string' && /^([01]\d|2[0-3]):[0-5]\d$/.test(t);

// "08:30" -> 510 (או null)
export function toMin(t) {
  if (!validTime(t)) return null;
  const [h, m] = t.split(':').map(Number);
  return h * 60 + m;
}

// דקות עבודה ביום: סיום לפני התחלה = משמרת לילה (מוסיפים 24 שעות); אותה שעה = 0. חסרה שעה = null
export function workMinutes(s, e) {
  const a = toMin(s);
  const b = toMin(e);
  if (a === null || b === null) return null;
  if (b === a) return 0;
  return b > a ? b - a : b + 1440 - a;
}

// 510 -> "8:30"
export function fmtHM(min) {
  const m = Math.max(0, Math.round(min || 0));
  return `${Math.floor(m / 60)}:${pad(m % 60)}`;
}

// 510 -> "8.50"
export const fmtDecimal = (min) => ((min || 0) / 60).toFixed(2);

export const fmtMoney = (n) => `₪${(Math.round((n || 0) * 100) / 100).toLocaleString('he-IL', { minimumFractionDigits: 0, maximumFractionDigits: 2 })}`;

// דקות של יום (0 אם זה לא יום עבודה מלא)
export function dayMinutes(d) {
  return d && d.t === 'work' ? workMinutes(d.s, d.e) ?? 0 : 0;
}

export const dayKey = (emp, date) => `${emp}|${date}`;

// חודשים: '2026-12'
export const monthOf = (date) => date.slice(0, 7);

export function shiftMonth(month, delta) {
  const [y, m] = month.split('-').map(Number);
  const i = y * 12 + (m - 1) + delta;
  return `${Math.floor(i / 12)}-${pad((i % 12) + 1)}`;
}

export const monthLabel = (month) => {
  const [y, m] = month.split('-').map(Number);
  return `${MONTHS[m - 1]} ${y}`;
};

export function todayStr(now = new Date()) {
  return `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
}

// כל ימי החודש: [{ date, n, wd }] (wd: 0=ראשון ... 6=שבת)
export function monthDays(month) {
  const [y, m] = month.split('-').map(Number);
  const count = new Date(Date.UTC(y, m, 0)).getUTCDate();
  return Array.from({ length: count }, (_, i) => ({
    date: `${month}-${pad(i + 1)}`,
    n: i + 1,
    wd: new Date(Date.UTC(y, m - 1, i + 1)).getUTCDay(),
  }));
}

// סיכום חודשי של עובד
export function totals(empId, days, month) {
  const out = { minutes: 0, work: 0, vac: 0, sick: 0 };
  for (const { date } of monthDays(month)) {
    const d = safeDay(days?.[dayKey(empId, date)]);
    if (!d || !d.t) continue;
    out[d.t]++;
    out.minutes += dayMinutes(d);
  }
  return out;
}

// שכר משוער (או null אם אין שכר לשעה)
export const estimatedPay = (minutes, rate) => (rate === null || rate === undefined ? null : (minutes / 60) * rate);

// הימים המסומנים של עובד, בסדר: [{ date, n, wd, day }]
export function markedDays(empId, days, month) {
  return monthDays(month)
    .map((d) => ({ ...d, day: safeDay(days?.[dayKey(empId, d.date)]) }))
    .filter((d) => d.day);
}

const dm = (date) => `${date.slice(8, 10)}/${date.slice(5, 7)}`;

function dayLine({ date, wd, day }) {
  const head = `${dm(date)} (${WEEKDAYS[wd]})`;
  const note = day.n ? ` – ${day.n}` : '';
  if (!day.t) return `${head}: ${day.n}`;
  if (day.t === 'vac') return `${head}: חופש${note}`;
  if (day.t === 'sick') return `${head}: מחלה${note}`;
  const mins = workMinutes(day.s, day.e);
  if (mins === null) return `${head}: עבודה (שעות לא מולאו)${note}`;
  return `${head}: ${day.s}–${day.e} = ${fmtHM(mins)}${note}`;
}

// הסיכום בעברית לשליחה לעובד
export function summaryText(emp, days, month) {
  const t = totals(emp.id, days, month);
  const lines = [`שלום ${emp.name},`, `סיכום השעות שלך ל${monthLabel(month)}:`, ''];
  const marked = markedDays(emp.id, days, month);
  if (!marked.length) lines.push('לא סומנו ימים החודש.');
  for (const d of marked) lines.push(dayLine(d));
  lines.push('', `סה״כ שעות: ${fmtHM(t.minutes)} (${fmtDecimal(t.minutes)})`);
  lines.push(`ימי עבודה: ${t.work} | חופש: ${t.vac} | מחלה: ${t.sick}`);
  const pay = estimatedPay(t.minutes, emp.rate);
  if (pay !== null) lines.push(`שכר משוער (${fmtMoney(emp.rate)} לשעה): ${fmtMoney(pay)}`);
  return lines.join('\n');
}

// קובץ CSV ל-Excel: BOM כדי שהעברית תיפתח נכון, כותרות בעברית
export function csvText(emp, days, month) {
  const q = (v) => `"${String(v).replace(/"/g, '""')}"`;
  const rows = [['תאריך', 'יום', 'סוג', 'התחלה', 'סיום', 'שעות', 'שעות (עשרוני)', 'הערות']];
  for (const d of markedDays(emp.id, days, month)) {
    const mins = dayMinutes(d.day);
    const [y, m, n] = d.date.split('-');
    rows.push([`${n}/${m}/${y}`, WEEKDAYS[d.wd], TYPE_LABEL[d.day.t] || '', d.day.s, d.day.e, d.day.t === 'work' ? fmtHM(mins) : '', d.day.t === 'work' ? fmtDecimal(mins) : '', d.day.n]);
  }
  const t = totals(emp.id, days, month);
  rows.push(['סה״כ', '', '', '', '', fmtHM(t.minutes), fmtDecimal(t.minutes), '']);
  const pay = estimatedPay(t.minutes, emp.rate);
  if (pay !== null) rows.push(['שכר משוער', '', '', '', '', '', (Math.round(pay * 100) / 100).toFixed(2), '']);
  return '﻿' + rows.map((r) => r.map(q).join(',')).join('\r\n');
}

// מספר טלפון ישראלי לוואטסאפ: 050-1234567 -> 972501234567 (או '' אם אין מספר)
export function waNumber(phone) {
  let d = String(phone || '').replace(/\D/g, '');
  if (!d) return '';
  if (d.startsWith('972')) return d;
  if (d.startsWith('00')) return d.slice(2);
  if (d.startsWith('0')) d = d.slice(1);
  return `972${d}`;
}

export function whatsappUrl(phone, text) {
  const n = waNumber(phone);
  return `https://wa.me/${n}?text=${encodeURIComponent(text)}`;
}

export function mailtoUrl(email, subject, text) {
  return `mailto:${String(email || "").trim()}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(text)}`;
}
