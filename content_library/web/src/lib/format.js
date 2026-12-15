// עזרים קטנים לתצוגה
export const fmt = (n) => (Number(n) || 0).toLocaleString('he-IL');

export function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

// 2026-12-15 -> 15.12.2026
export const heDate = (s) => (s ? s.split('-').reverse().join('.') : '');
