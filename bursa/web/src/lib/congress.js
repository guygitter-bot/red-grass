// עסקאות חברי הקונגרס: תוויות ותצוגה (הנתונים מהשרת: /congress). דיווחים ציבוריים לפי חוק STOCK –
// מגיעים ימים עד שבועות אחרי העסקה, הסכומים הם טווחים. לא מידע פנימי ולא ייעוץ השקעות.

export const CONGRESS_NOTE = 'דיווחים ציבוריים לפי חוק STOCK – מגיעים ימים עד שבועות אחרי העסקה, והסכומים הם טווחים. לא מידע פנימי ולא ייעוץ השקעות.';
export const CONGRESS_EMPTY = 'עוד לא נאספו דיווחים – האיסוף רץ פעמיים ביום';

// סוג העסקה: טקסט, כיוון (לצבע) ושם קצר
export const TYPES = {
  purchase: { label: 'קנייה', side: 'buy' },
  sale: { label: 'מכירה', side: 'sell' },
  'partial sale': { label: 'מכירה חלקית', side: 'sell' },
  exchange: { label: 'חילופין', side: 'other' },
};
export const typeInfo = (t) => TYPES[t] || { label: t || '', side: 'other' };

// של מי העסקה (הקוד מהדיווח)
const OWNERS = { SP: 'בן/בת זוג', JT: 'משותף', DC: 'ילד/ה תלוי/ה' };
export const ownerLabel = (o) => OWNERS[o] || '';

// תאריך בפורמט ישראלי מ-YYYY-MM-DD (בלי הסטת אזור זמן)
export function fmtDay(iso) {
  const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(iso || '');
  return m ? `${Number(m[3])}.${Number(m[2])}.${m[1].slice(2)}` : '';
}

// "דווח אחרי N ימים" (ודגל כשעברו יותר מ-45 – המועד שהחוק קובע)
export function delayText(days) {
  if (!Number.isFinite(days)) return '';
  if (days <= 0) return 'דווח באותו יום';
  if (days === 1) return 'דווח אחרי יום';
  return `דווח אחרי ${days} ימים`;
}
export const isLate = (days) => Number.isFinite(days) && days > 45;

// כפתורי הסינון לפי חבר: פלוסי תמיד ראשונה, אחריה הפעילים ביותר (בלי כפילויות)
export function memberChips(members) {
  const out = [{ name: 'Pelosi', label: 'Pelosi' }];
  for (const m of members || []) {
    if (!m?.name || /pelosi/i.test(m.name)) continue;
    out.push({ name: m.name, label: m.name });
  }
  return out.slice(0, 8);
}
