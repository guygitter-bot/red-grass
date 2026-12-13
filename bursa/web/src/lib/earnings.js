// דוחות רבעוניים (מ-SEC EDGAR דרך /earnings): תצוגת מספרים. רק מספרים – לא המלצה ולא ייעוץ השקעות.

export const EARNINGS_SOURCE = 'מקור: SEC EDGAR (הדוחות הרשמיים)';
export const EARNINGS_NOT_US = 'דוחות רבעוניים מה-SEC קיימים רק לחברות אמריקאיות (לא למניות בתל אביב, מדדים או מטבעות).';

// האם הסמל יכול להיות חברה אמריקאית (בדיקה גסה בדפדפן; השרת בודק שוב)
export const maybeUsFiler = (symbol) => /^[A-Z]{1,5}(-[A-Z])?$/.test(String(symbol || '').toUpperCase());

// סכום בדולרים: $114.5B / $850M / $12.0K
export function fmtBig(n) {
  if (n == null || !Number.isFinite(n)) return '–';
  const a = Math.abs(n);
  const sign = n < 0 ? '-' : '';
  if (a >= 1e9) return `${sign}$${(a / 1e9).toFixed(a >= 1e10 ? 1 : 2)}B`;
  if (a >= 1e6) return `${sign}$${(a / 1e6).toFixed(a >= 1e8 ? 0 : 1)}M`;
  return `${sign}$${Math.round(a).toLocaleString('en-US')}`;
}

export const fmtMargin = (v) => (v == null || !Number.isFinite(v) ? '–' : `${v.toFixed(1)}%`);
export const fmtEps = (v) => (v == null || !Number.isFinite(v) ? '–' : `${v < 0 ? '-' : ''}$${Math.abs(v).toFixed(2)}`);
export const fmtYoy = (v) => (v == null || !Number.isFinite(v) ? '–' : `${v > 0 ? '+' : ''}${v.toFixed(1)}%`);

// "ספט׳ 26" מתוך YYYY-MM-DD של סוף הרבעון
export function periodLabel(end) {
  const d = new Date(`${end}T00:00:00Z`);
  if (Number.isNaN(d.getTime())) return end || '';
  return d.toLocaleDateString('he-IL', { month: 'short', year: '2-digit', timeZone: 'UTC' });
}
