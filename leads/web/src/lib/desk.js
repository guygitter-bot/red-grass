// החישובים של האפליקציה (פונקציות טהורות + בדיקות): מי הבא בתור, סיכומים, זמנים, קישורים וייצוא ל-Excel
import { waPhone } from './model.js';

const HOUR = 3600 * 1000;
const DAY = 24 * HOUR;

export const stageOf = (settings, id) => settings.stages.find((s) => s.id === id) || { id, name: 'שלב שנמחק', kind: 'open' };
export const isOpen = (settings, lead) => stageOf(settings, lead.status).kind === 'open';

// ---------- התור ----------
// קודם מי שהבטחנו לחזור אליו והזמן עבר (הוותיק ראשון), אחר כך פניות חדשות שאף אחד לא נגע בהן (לפי סדר ההגעה)
export function buildQueue(leads, settings, now = Date.now()) {
  const open = leads.filter((l) => isOpen(settings, l));
  const due = open.filter((l) => l.followUp && l.followUp.at <= now).sort((a, b) => a.followUp.at - b.followUp.at);
  const fresh = open.filter((l) => l.status === 'new' && !l.followUp).sort((a, b) => a.createdAt - b.createdAt);
  const later = open.filter((l) => l.followUp && l.followUp.at > now).sort((a, b) => a.followUp.at - b.followUp.at);
  return { queue: [...due, ...fresh], due: due.length, fresh: fresh.length, later };
}

// "לא ענו": לנסות שוב בעוד 3 שעות, אבל לא בערב ולא בשבת
export function retryTime(now = Date.now()) {
  const d = new Date(now + 3 * HOUR);
  if (d.getHours() >= 19 || d.getDate() !== new Date(now).getDate()) {
    if (d.getDate() === new Date(now).getDate()) d.setDate(d.getDate() + 1);
    d.setHours(10, 0, 0, 0);
  } else if (d.getHours() < 9) d.setHours(9, 0, 0, 0);
  if (d.getDay() === 6) {
    d.setDate(d.getDate() + 1);
    d.setHours(10, 0, 0, 0);
  }
  return d.getTime();
}

// ---------- זמנים ----------
const sameDay = (a, b) => new Date(a).toDateString() === new Date(b).toDateString();
const time = (t) => new Date(t).toLocaleTimeString('he-IL', { hour: '2-digit', minute: '2-digit' });
export const shortDate = (t, now = Date.now()) =>
  new Date(t).toLocaleDateString('he-IL', { day: 'numeric', month: 'numeric', ...(new Date(t).getFullYear() === new Date(now).getFullYear() ? {} : { year: '2-digit' }) });

export function when(t, now = Date.now()) {
  if (sameDay(t, now)) return `היום ${time(t)}`;
  if (sameDay(t, now + DAY)) return `מחר ${time(t)}`;
  if (sameDay(t, now - DAY)) return `אתמול ${time(t)}`;
  return `${shortDate(t, now)} ${time(t)}`;
}

export function ago(t, now = Date.now()) {
  const m = Math.max(0, Math.round((now - t) / 60000));
  if (m < 1) return 'עכשיו';
  if (m < 60) return m === 1 ? 'דקה' : `${m} דקות`;
  const h = Math.round(m / 60);
  if (h < 24) return h === 1 ? 'שעה' : h === 2 ? 'שעתיים' : `${h} שעות`;
  const d = Math.round(h / 24);
  return d === 1 ? 'יום' : d === 2 ? 'יומיים' : `${d} ימים`;
}

export const before = (t, now = Date.now()) => (now - t < 60000 ? 'ממש עכשיו' : `לפני ${ago(t, now)}`);

// לשדה תאריך-שעה של הדפדפן (שעון המכשיר)
export function toLocalInput(t) {
  const d = new Date(t);
  return new Date(t - d.getTimezoneOffset() * 60000).toISOString().slice(0, 16);
}

// ---------- מקורות ----------
export const SOURCES = [
  { id: 'wa', name: 'וואטסאפ' },
  { id: 'fb', name: 'פייסבוק' },
  { id: 'ig', name: 'אינסטגרם' },
  { id: 'web', name: 'אתר' },
  { id: 'qr', name: 'ברקוד מודפס' },
];
export const sourceName = (s) => SOURCES.find((x) => x.id === s)?.name || s || 'קישור ישיר';
export const formLink = (id, src = '', base = window.location.href.split('#')[0]) => `${base}#/f/${id}${src ? `?src=${encodeURIComponent(src)}` : ''}`;

// ---------- הודעות ----------
export const fillTemplate = (text, lead, me = '') => text.replaceAll('{שם}', (lead.name || '').split(' ')[0]).replaceAll('{אני}', me).replace(/ +([,.!?])/g, '$1').replace(/ {2,}/g, ' ');
export const waLink = (phone, text = '') => `https://wa.me/${waPhone(phone)}${text ? `?text=${encodeURIComponent(text)}` : ''}`;
export const money = (n) => `${Math.round(n).toLocaleString('he-IL')} ₪`;
export const prettyPhone = (p) => (/^05\d{8}$/.test(p) ? `${p.slice(0, 3)}-${p.slice(3)}` : /^0\d{8}$/.test(p) ? `${p.slice(0, 2)}-${p.slice(2)}` : p);

export function answerText(a) {
  if (a.type === 'consent') return a.value ? 'אישר/ה' : '';
  if (a.type === 'date') return a.value.split('-').reverse().join('.');
  if (a.type === 'phone') return prettyPhone(a.value);
  if (a.type === 'rating') return `${a.value} מתוך 5`;
  return Array.isArray(a.value) ? a.value.join(', ') : String(a.value);
}

// ---------- סינון וסיכומים ----------
export function filterLeads(leads, { q = '', status = '', form = '', assignee = '', source = '', tag = '' } = {}) {
  const words = q.trim().toLowerCase();
  const digits = words.replace(/\D/g, '');
  return leads.filter((l) =>
    (!status || l.status === status) && (!form || l.formId === form) && (!tag || l.tags.includes(tag)) &&
    (!assignee || (assignee === 'none' ? !l.assignee : l.assignee === assignee)) && (!source || (l.source || 'direct') === source) &&
    (!words || [l.name, l.email, l.formTitle, String(l.no), ...l.tags].some((x) => x.toLowerCase().includes(words)) || (digits.length >= 3 && l.phone.includes(digits))));
}

export function summary(leads, settings, since) {
  const inRange = leads.filter((l) => l.createdAt >= since);
  const kind = (l) => stageOf(settings, l.status).kind;
  const group = (key) => {
    const map = new Map();
    for (const l of inRange) {
      const k = key(l);
      const row = map.get(k) || { id: k, total: 0, won: 0 };
      row.total++;
      if (kind(l) === 'won') row.won++;
      map.set(k, row);
    }
    return [...map.values()].sort((a, b) => b.total - a.total);
  };
  const won = inRange.filter((l) => kind(l) === 'won');
  const open = leads.filter((l) => kind(l) === 'open');
  return {
    total: inRange.length, won: won.length, lost: inRange.filter((l) => kind(l) === 'lost').length,
    wonValue: won.reduce((s, l) => s + l.value, 0), openValue: open.reduce((s, l) => s + l.value, 0),
    stages: settings.stages.map((s) => ({ ...s, total: inRange.filter((l) => l.status === s.id).length })),
    bySource: group((l) => l.source), byForm: group((l) => l.formTitle || 'נוסף ידנית'), byAgent: group((l) => l.assignee),
  };
}

// ---------- Excel ----------
// תא שמתחיל ב-= + - @ יכול לרוץ כנוסחה ב-Excel, והתוכן מגיע מאנשים זרים – לכן מוסיפים לפניו גרש
const cell = (v) => {
  let s = String(v ?? '');
  if (/^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replaceAll('"', '""')}"`;
};

export function toCsv(leads, settings, members = []) {
  const labels = [...new Set(leads.flatMap((l) => l.answers.filter((a) => !['name', 'phone', 'email'].includes(a.type)).map((a) => a.label)))];
  const who = (id) => members.find((m) => m.id === id)?.name || '';
  const head = ['מספר', 'תאריך', 'שם', 'טלפון', 'מייל', 'טופס', 'מקור', 'שלב', 'מטפל', 'סכום', 'תגיות', ...labels, 'הערות'];
  const rows = leads.map((l) => [
    l.no, new Date(l.createdAt).toLocaleString('he-IL'), l.name, prettyPhone(l.phone), l.email, l.formTitle, sourceName(l.source), stageOf(settings, l.status).name, who(l.assignee), l.value || '', l.tags.join(', '),
    ...labels.map((label) => l.answers.filter((a) => a.label === label).map(answerText).join(', ')),
    l.log.filter((x) => ['note', 'call', 'meeting', 'whatsapp'].includes(x.kind) && x.text).map((x) => `${shortDate(x.at)}: ${x.text}`).join(' | '),
  ]);
  return `\ufeff${[head, ...rows].map((r) => r.map(cell).join(',')).join('\r\n')}`;
}

export function download(name, content, type = 'text/csv;charset=utf-8') {
  const url = URL.createObjectURL(new Blob([content], { type }));
  Object.assign(document.createElement('a'), { href: url, download: name }).click();
  setTimeout(() => URL.revokeObjectURL(url), 5000);
}
