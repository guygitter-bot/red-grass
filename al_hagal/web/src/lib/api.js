// הקשר לשרת. כל הקריאות POST עם JSON; מי שמחובר שולח סוד (token) שנשמר במכשיר. השרת הוא זה שבודק הרשאות.
export const API = import.meta.env.VITE_API_URL || 'https://al-hagal-api.guygitter.workers.dev';
const TOKEN_KEY = 'alhagal_token';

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

export const getToken = () => read(TOKEN_KEY) || '';
export const setToken = (t) => write(TOKEN_KEY, t);

export async function call(path, body = {}) {
  const headers = { 'content-type': 'application/json' };
  const token = getToken();
  if (token) headers.authorization = `Bearer ${token}`;
  let res;
  try {
    res = await fetch(`${API}${path}`, { method: 'POST', headers, body: JSON.stringify(body) });
  } catch {
    throw new Error('אין חיבור לשרת. בדקו את האינטרנט ונסו שוב');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    const err = new Error(data.error || 'משהו השתבש. נסו שוב');
    err.status = res.status;
    throw err;
  }
  return data;
}

// התחברות / הרשמה: שומרים את הסוד שחוזר
export async function authCall(path, body) {
  const data = await call(path, body);
  if (data.token) setToken(data.token);
  return data;
}

export async function logout() {
  try {
    await call('/logout');
  } catch {
    // גם אם נכשל – מנתקים במכשיר
  }
  setToken('');
}

// כתובות של קבצים
export const coverUrl = (key) => (key ? `${API}/cover/${key}` : '');
// איש מדיה: לפי הקישור האישי; &dl=1 = הורדה
export const mediaAudioUrl = (id, k, dl = false) => `${API}/audio/${id}?k=${encodeURIComponent(k)}${dl ? '&dl=1' : ''}`;
// אמן / בעלים: לפי הכניסה
export const ownerAudioUrl = (id) => `${API}/audio/${id}?t=${encodeURIComponent(getToken())}`;
