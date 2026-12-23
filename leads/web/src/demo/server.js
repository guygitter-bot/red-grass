// "השרת" של המערכת לדוגמה: אותו קוד של השרת האמיתי, רץ בתוך הדפדפן ושומר רק ב-localStorage של המכשיר הזה.
// שום דבר לא עולה לרשת, ואין שום קשר ללידים האמיתיים.
import { Desk } from '../../../api/desk.js';
import { fakeStorage } from '../../../api/fake.js';
import { seedDemo } from '../../../api/seed.js';

const KEY = 'lf_demo';
const VERSION = 1; // להעלות כשהתוכן לדוגמה או מבנה הנתונים משתנים – מי שכבר ביקר יקבל תוכן חדש
const MAX_AGE = 25 * 24 * 3600e3; // הכניסות תקפות 30 יום; לפני כן מתחילים מחדש
const clock = { shift: 0 };
const storage = fakeStorage();
const desk = new Desk({ storage, waitUntil() {} }, { NOW: () => Date.now() + clock.shift, FETCH: async () => new Response(null, { status: 410 }) });
let saved = '';
let meta = null;

const read = () => {
  try {
    return localStorage.getItem(KEY) || saved;
  } catch {
    return saved; // מצב פרטי – הדוגמה חיה עד שסוגרים
  }
};

function save() {
  const next = JSON.stringify({ ...meta, data: [...storage.map] });
  if (next === saved) return;
  saved = next;
  try {
    localStorage.setItem(KEY, next);
  } catch {
    // אין מקום או מצב פרטי
  }
}

// טופס שמולא בלשונית אחרת נשמר שם – קוראים מחדש אם משהו השתנה
function load() {
  const raw = read();
  if (raw === saved && meta) return true;
  try {
    const d = JSON.parse(raw);
    if (d.version !== VERSION || Date.now() - d.at > MAX_AGE) return false;
    storage.map.clear();
    for (const [k, v] of d.data) storage.map.set(k, v);
    meta = { version: d.version, at: d.at, tokens: d.tokens };
    saved = raw;
    return true;
  } catch {
    return false;
  }
}

export async function restart() {
  storage.map.clear();
  const tokens = await seedDemo(desk, storage, clock);
  meta = { version: VERSION, at: Date.now(), tokens };
  save();
  return tokens;
}

export const open = async () => (load() ? meta.tokens : restart());

// פעולה אחרי פעולה, כדי ששתי שמירות לא ידרסו זו את זו
let line = Promise.resolve();
export function send(path, body, token) {
  const run = async () => {
    load();
    const res = await desk.fetch(new Request(`https://desk${path}`, {
      method: 'POST', headers: { authorization: `Bearer ${token}`, 'x-client-ip': crypto.randomUUID() }, body: JSON.stringify(body),
    }));
    await desk.pending;
    save();
    return res;
  };
  line = line.then(run, run);
  return line;
}
