// פנייה לשרת (meltacha/api). הסוד שמתקבל אחרי הסיסמה נשמר במכשיר.
export const API = (import.meta.env.VITE_API_URL || 'https://meltacha-api.guygitter.workers.dev').replace(/\/$/, '');
const KEY = 'meltacha_token';

export const getToken = () => localStorage.getItem(KEY) || '';
export const setToken = (t) => (t ? localStorage.setItem(KEY, t) : localStorage.removeItem(KEY));

// מי שמאזין כאן מקבל הודעה כשהסוד כבר לא בתוקף (צריך להיכנס מחדש)
let onAuthLost = () => {};
export const setAuthLost = (fn) => { onAuthLost = fn; };

export async function api(path, body = {}) {
  let res;
  try {
    res = await fetch(`${API}/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('אין חיבור לאינטרנט');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401 && data.code === 'auth') onAuthLost();
  if (!res.ok || data.error) {
    // detail = מה שענה השירות החיצוני (באנגלית), מוצג בקטן כדי שאפשר יהיה לאבחן
    const err = new Error(data.error || 'תקלה בשרת');
    err.detail = data.detail || '';
    throw err;
  }
  return data;
}

// תמונות הלוקים: נטענות פעם אחת עם הסוד, ונשמרות בזיכרון ככתובת blob
const cache = new Map();
export function photoUrl(id) {
  if (!cache.has(id)) {
    const p = fetch(`${API}/img/${id}`, { headers: { authorization: `Bearer ${getToken()}` } })
      .then((r) => (r.ok ? r.blob() : Promise.reject(new Error('no image'))))
      .then((b) => URL.createObjectURL(b));
    p.catch(() => cache.delete(id));
    cache.set(id, p);
  }
  return cache.get(id);
}
// תמונה שכבר יש במכשיר (אחרי שמירה) – בלי להוריד שוב
export const rememberPhoto = (id, url) => cache.set(id, Promise.resolve(url));
