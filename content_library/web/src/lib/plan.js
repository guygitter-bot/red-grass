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

// עלה? מסומן ידנית, או שכל הרשתות שלו רשומות כ"עלה" באותו יום (גם מ"צוות")
export const isDone = (e, stats) => e.done || e.platforms.every((p) => stats?.[p]?.posted === e.date);

// כל המועדים בטווח, לפי יום ושעה: [{ date, entries: [{ item, entry, done }] }]
export function planDays(items, plans, statsById, from, count) {
  const byDay = {};
  for (const item of items) {
    for (const entry of plans?.[item.id] || []) {
      (byDay[entry.date] ||= []).push({ item, entry, done: isDone(entry, statsById?.[item.id]) });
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
