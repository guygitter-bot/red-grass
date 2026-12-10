// הקשר לשרת. הכול מאחורי סיסמה: הסוד (token) שמתקבל בכניסה נשמר במכשיר ונשלח עם כל בקשה.
// נתוני העובדים והשעות לא נשמרים במכשיר – רק הסוד.
const API = import.meta.env.VITE_API_URL || 'https://shaon-api.guygitter.workers.dev';
const TOKEN_KEY = 'shaon_token';

const read = (k) => {
  try {
    return localStorage.getItem(k);
  } catch {
    return null;
  }
};
const write = (k, v) => {
  try {
    if (v) localStorage.setItem(k, v);
    else localStorage.removeItem(k);
  } catch {
    // מצב פרטי – רק לשיחה הזאת
  }
};

export async function call(path, body = {}) {
  const headers = { 'content-type': 'application/json' };
  const token = read(TOKEN_KEY);
  if (token) headers.authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(`${API}/${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  } catch {
    throw new Error('אין חיבור לשרת');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(data.error || 'אין חיבור לשרת');
  if (data.token) write(TOKEN_KEY, data.token);
  // יציאה, או סוד שפג (למשל אחרי החלפת מכשיר) – לא שומרים אותו סתם
  if (path === 'logout' || (path === 'get' && token && !data.auth)) write(TOKEN_KEY, '');
  return data;
}
