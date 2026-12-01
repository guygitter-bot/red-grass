// עיצוב מספרים ותאריכים למסכים
export const pct = (n, total) => (total > 0 ? Math.round((n / total) * 100) : 0);

// "3:07" – אורך שיר
export function fmtDuration(sec) {
  const s = Math.max(0, Math.round(Number(sec) || 0));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

// 12.12.2026 · 14:30 (שעון ישראל)
export function fmtStamp(ms) {
  if (!ms) return '';
  const d = new Intl.DateTimeFormat('he-IL', { timeZone: 'Asia/Jerusalem', day: 'numeric', month: 'numeric', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' }).format(new Date(ms));
  return d;
}

// ארבעת המספרים של כרטיס הסטטיסטיקה לאמן
export function statCards(s) {
  const st = s || {};
  const total = st.recipients || 0;
  // אין מעקב פתיחה (שליחה ידנית) – לא מציגים "0 פתחו" שמטעה
  const noOpenTracking = !st.opened && st.visited > 0;
  return [
    { id: 'recipients', label: 'קיבלו', n: total, p: null },
    ...(noOpenTracking ? [] : [{ id: 'opened', label: 'פתחו את המייל', n: st.opened || 0, p: pct(st.opened || 0, total) }]),
    { id: 'visited', label: 'נכנסו לשיר', n: st.visited || 0, p: pct(st.visited || 0, total) },
    { id: 'played', label: 'האזינו', n: st.played || 0, p: pct(st.played || 0, total) },
    { id: 'downloaded', label: 'הורידו', n: st.downloaded || 0, p: pct(st.downloaded || 0, total) },
  ];
}

// "2 מתוך 14" לספירות בניהול
export const ofTotal = (n, total) => `${n} מתוך ${total}`;

// כוכבים: 4 -> "★★★★☆"
export const starsText = (n) => '★'.repeat(Math.max(0, Math.min(5, n || 0))) + '☆'.repeat(5 - Math.max(0, Math.min(5, n || 0)));
