// לוח תכנון: חישובים טהורים (בלי מסך) – ימים, מועדים לכל יום, ומה כבר עלה
import { PLATFORMS } from './model';

const pad = (n) => String(n).padStart(2, '0');
export const ymd = (d) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
const parse = (s) => {
  const [y, m, d] = s.split('-').map(Number);
  return new Date(y, m - 1, d, 12);
};
export const addDays = (s, n) => {
  const d = parse(s);
  d.setDate(d.getDate() + n);
  return ymd(d);
};

// תחילת השבוע (יום ראשון) של תאריך
export const weekStart = (s) => addDays(s, -parse(s).getDay());

const DAYS = ['ראשון', 'שני', 'שלישי', 'רביעי', 'חמישי', 'שישי', 'שבת'];
// "שישי 18.12"
export const dayLabel = (s) => `${DAYS[parse(s).getDay()]} ${Number(s.slice(8))}.${Number(s.slice(5, 7))}`;

export const PLATFORM_NAME = Object.fromEntries(PLATFORMS);
export const SHORT = { tiktok: 'טיקטוק', instagram: 'אינסטגרם', youtube: 'יוטיוב', facebook: 'פייסבוק' };

// רשת אחת במועד עלתה? לפי מה שנרשם בסרטון ("עלה" + תאריך, ידנית או מ"צוות").
// אם יש לסרטון כמה מועדים באותה רשת (למשל סדרה בחלקים) – רק כשתאריך ההעלאה הוא תאריך המועד.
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

// העלאות שנרשמו בסרטון ואין להן מועד בלוח – מופיעות בלוח לבד, ביום שבו עלו
export function autoEntries(plan, stats) {
  const byDay = {};
  for (const [p, s] of Object.entries(stats || {})) {
    if (!s?.posted || (plan || []).some((e) => e.platforms.includes(p))) continue;
    const k = `${s.posted} ${s.time || ''}`;
    (byDay[k] ||= { key: `auto${s.posted.replace(/-/g, '')}${(s.time || '').replace(':', '')}`, video: '', platforms: [], date: s.posted, time: s.time || '', done: true, note: '', auto: true }).platforms.push(p);
  }
  // חלק בסדרה שעלה ואין לו מועד באותה רשת
  for (const [i, part] of (Array.isArray(stats?.parts) ? stats.parts : []).entries()) {
    for (const [p] of PLATFORMS) {
      const s = part[p];
      if (!s?.posted || (plan || []).some((e) => e.video === part.label && e.platforms.includes(p))) continue;
      const k = `${part.label} ${s.posted} ${s.time || ''}`;
      (byDay[k] ||= { key: `auto${i}p${s.posted.replace(/-/g, '')}${(s.time || '').replace(':', '')}`, video: part.label, platforms: [], date: s.posted, time: s.time || '', done: true, note: '', auto: true }).platforms.push(p);
    }
  }
  return Object.values(byDay);
}

// כל המועדים בטווח, לפי יום ושעה: [{ date, entries: [{ item, entry, done, doneBy }] }]
export function planDays(items, plans, statsById, from, count) {
  const byDay = {};
  for (const item of items) {
    const plan = plans?.[item.id] || [];
    const stats = statsById?.[item.id];
    for (const entry of [...plan, ...autoEntries(plan, stats)]) {
      const doneBy = Object.fromEntries(entry.platforms.map((p) => [p, entry.done || platformDone(entry, p, stats, plan)]));
      (byDay[entry.date] ||= []).push({ item, entry, done: entry.done || Object.values(doneBy).every(Boolean), doneBy });
    }
  }
  return Array.from({ length: count }, (_, i) => {
    const date = addDays(from, i);
    const entries = (byDay[date] || []).sort((a, b) => (a.entry.time || '99').localeCompare(b.entry.time || '99'));
    return { date, entries };
  });
}

// מזהה קצר למועד חדש
export const newKey = () => Math.random().toString(36).slice(2, 10).padEnd(6, '0');
