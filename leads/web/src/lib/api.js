// פנייה לשרת. הכניסה נשמרת במכשיר; פרטי לקוחות לא נשמרים במכשיר.
const BASE = import.meta.env.VITE_API_URL || 'https://leads-crm-api.guygitter.workers.dev';
const KEY = 'lf_token';
let memory = '';

export function getToken() {
  try {
    return localStorage.getItem(KEY) || memory;
  } catch {
    return memory;
  }
}

export function setToken(token) {
  memory = token || '';
  try {
    if (token) localStorage.setItem(KEY, token);
    else localStorage.removeItem(KEY);
  } catch {
    // מצב פרטי – רק לשיחה הזאת
  }
}

export async function api(path, body = {}) {
  let res;
  try {
    res = await fetch(BASE + path, {
      method: 'POST',
      headers: { 'content-type': 'application/json', authorization: `Bearer ${getToken()}` },
      body: JSON.stringify(body),
    });
  } catch {
    throw Object.assign(new Error('אין חיבור לאינטרנט. בדקו את החיבור ונסו שוב'), { status: 0 });
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) {
    if (res.status === 401 && getToken() && !['/login', '/recover'].includes(path)) {
      setToken('');
      window.dispatchEvent(new Event('lf-logout'));
    }
    throw Object.assign(new Error(data.error || 'משהו לא עבד. נסו שוב'), { status: res.status, errors: data.errors });
  }
  return data;
}

// כל הלידים, עמוד אחרי עמוד
export async function allLeads(full = false) {
  const out = [];
  let before = '';
  do {
    const page = await api('/leads', { before, full });
    out.push(...page.leads);
    before = page.next;
  } while (before);
  return out;
}
