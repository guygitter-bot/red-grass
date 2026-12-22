// הקשר לשרת. אחרי כניסה עם הסיסמה מתקבל סוד (token) שנשמר במכשיר ונשלח עם כל בקשה. השרת הוא זה שבודק.
// עותק אחרון של הספרייה נשמר במכשיר, כדי שהמסך ייפתח מיד.
import { safeItem, safePlan, safeStats } from './model';

export const API = import.meta.env.VITE_API_URL || 'https://sifriyat-tochen-api.guygitter.workers.dev';
const CACHE_KEY = 'st_cache';
const TOKEN_KEY = 'st_token';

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

export const hasToken = () => !!read(TOKEN_KEY);
export const fileUrl = (key) => (key ? `${API}/file/${key}` : '');
export const downloadUrl = (key, name) => `${fileUrl(key)}?dl=${encodeURIComponent(name || 'video.mp4')}`;

// ספרייה תקינה (גם מעותק ישן במכשיר)
export function safeLibrary(raw) {
  const items = (Array.isArray(raw?.items) ? raw.items : []).map(safeItem).filter((i) => i.id);
  const stats = {};
  for (const [id, s] of Object.entries(raw?.stats || {})) stats[id] = safeStats(s);
  const plans = {};
  for (const [id, p] of Object.entries(raw?.plans || {})) plans[id] = safePlan(p);
  return { items, stats, plans };
}

export function cached() {
  try {
    return safeLibrary(JSON.parse(read(CACHE_KEY)));
  } catch {
    return safeLibrary(null);
  }
}

export class AuthError extends Error {}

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
  if (res.status === 401 && path !== 'login') {
    write(TOKEN_KEY, '');
    throw new AuthError(data.error || 'צריך להיכנס');
  }
  if (!res.ok) throw new Error(data.error || 'משהו השתבש');
  if (data.token) write(TOKEN_KEY, data.token);
  if (path === 'logout') {
    write(TOKEN_KEY, '');
    write(CACHE_KEY, '');
  }
  if (path === 'get' || path === 'refresh') write(CACHE_KEY, JSON.stringify(data));
  return data;
}

export const forget = () => {
  write(TOKEN_KEY, '');
  write(CACHE_KEY, '');
};

// בנק תמונות: תמונה אחת (Blob של JPEG) + פרטיה. מחזיר את הרשומה שנשמרה
export async function uploadPhoto(blob, { page, name, kind, w, h }) {
  const token = read(TOKEN_KEY);
  const q = new URLSearchParams({ page, name, kind, w: String(w), h: String(h) });
  let res;
  try {
    res = await fetch(`${API}/photo-upload?${q}`, { method: 'PUT', headers: token ? { authorization: `Bearer ${token}` } : {}, body: blob });
  } catch {
    throw new Error('אין חיבור לשרת');
  }
  const data = await res.json().catch(() => ({}));
  if (res.status === 401) {
    write(TOKEN_KEY, '');
    throw new AuthError(data.error || 'צריך להיכנס');
  }
  if (!res.ok) throw new Error(data.error || 'ההעלאה נכשלה');
  return data.photo;
}
