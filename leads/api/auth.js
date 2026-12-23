// סיסמאות, סודות וכניסות. הסיסמה עצמה לא נשמרת (רק PBKDF2 עם מלח), וכניסה נשמרת כטביעת אצבע (SHA-256).
const PBKDF2_ITER = 100000;

export class HttpError extends Error {
  constructor(status, message, extra) {
    super(message);
    this.status = status;
    this.extra = extra;
  }
}
export const fail = (status, message, extra) => new HttpError(status, message, extra);

const hex = (buf) => [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');

export async function sha256(s) {
  return hex(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s)));
}

export function newSecret(bytes = 24) {
  return btoa(String.fromCharCode(...crypto.getRandomValues(new Uint8Array(bytes)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

// קוד שחזור שקל להעתיק מדף: XXXX-XXXX-XXXX-XXXX (בלי אותיות שמתבלבלות)
export function recoveryCode() {
  const abc = 'ABCDEFGHJKLMNPQRSTUVWXYZ23456789';
  const s = [...crypto.getRandomValues(new Uint8Array(16))].map((b) => abc[b % 32]).join('');
  return s.match(/.{4}/g).join('-');
}
export const plainCode = (v) => String(v || '').toUpperCase().replace(/[^A-Z0-9]/g, '');

async function pbkdf2(password, salt) {
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(password), 'PBKDF2', false, ['deriveBits']);
  return hex(await crypto.subtle.deriveBits({ name: 'PBKDF2', hash: 'SHA-256', salt: new TextEncoder().encode(salt), iterations: PBKDF2_ITER }, key, 256));
}

export function safeEqual(a, b) {
  a = String(a);
  b = String(b);
  let diff = a.length ^ b.length;
  for (let i = 0; i < Math.max(a.length, b.length); i++) diff |= (a.charCodeAt(i) || 0) ^ (b.charCodeAt(i) || 0);
  return diff === 0;
}

export async function hashPassword(pw) {
  const p = String(pw || '');
  if (p.length < 8) throw fail(400, 'הסיסמה צריכה להיות לפחות 8 תווים');
  if (p.length > 200) throw fail(400, 'הסיסמה ארוכה מדי');
  const salt = newSecret(16);
  return { salt, hash: await pbkdf2(p, salt) };
}

// גם כשהמשתמש לא קיים מחשבים – כדי שאי אפשר יהיה לגלות לפי הזמן אילו מיילים רשומים
export async function verifyPassword(user, pw) {
  const hash = await pbkdf2(String(pw || '').slice(0, 200), user?.salt || 'none');
  return !!user?.hash && safeEqual(hash, user.hash);
}
