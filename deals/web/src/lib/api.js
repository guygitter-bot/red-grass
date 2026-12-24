// פניות לשרת. בניהול – האסימון נשמר במכשיר (localStorage) ונשלח בכל בקשה.
export const API = (import.meta.env.VITE_API_URL || 'https://ronis-wishlist-api.guygitter.workers.dev').replace(/\/$/, '');
const TOKEN = 'dh_token';

export const getToken = () => localStorage.getItem(TOKEN) || '';
export const setToken = (t) => (t ? localStorage.setItem(TOKEN, t) : localStorage.removeItem(TOKEN));

export async function call(path, body = {}) {
  let res;
  try {
    res = await fetch(`${API}/${path}`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...(getToken() ? { authorization: `Bearer ${getToken()}` } : {}) },
      body: JSON.stringify(body),
    });
  } catch {
    throw new Error('אין חיבור לאינטרנט כרגע. נסו שוב.');
  }
  let data = {};
  try {
    data = await res.json();
  } catch {
    data = {};
  }
  if (!res.ok) throw Object.assign(new Error(data.error || 'משהו השתבש. נסו שוב.'), { status: res.status });
  return data;
}

export const imageUrl = (id) => (id ? `${API}/img/${id}` : '');
// "לקנייה" עובר דרך השרת (נספר, ומפנה לקישור השמור)
export const goUrl = (id) => `${API}/go/${id}`;
// קישור לשיתוף: וואטסאפ / טלגרם מציגים ממנו כותרת ותמונה
export const shareUrl = (id) => `${API}/d/${id}`;
