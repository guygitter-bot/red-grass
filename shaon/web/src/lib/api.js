// הקשר לשרת. בלי סיסמה (המשתמש ביקש, רק הוא משתמש) – הגנה רק לפי כתובת האתר בשרת.
// נתוני העובדים והשעות לא נשמרים במכשיר.
const API = import.meta.env.VITE_API_URL || 'https://shaon-api.guygitter.workers.dev';

export async function call(path, body = {}) {
  let res;
  try {
    res = await fetch(`${API}/${path}`, { method: 'POST', headers: { 'content-type': 'application/json' }, body: JSON.stringify(body) });
  } catch {
    throw new Error('אין חיבור לשרת');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'אין חיבור לשרת');
  return data;
}
