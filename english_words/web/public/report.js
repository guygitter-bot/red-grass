// שליחת תוצאות הסיבובים לשרת. אם אין רשת – נשמר בתור ונשלח בפעם הבאה
import { API_URL } from './config.js';

function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* מצב פרטי */ }
}

// מזהה קבוע לטלפון הזה (בלי פרטים אישיים)
export function kidId() {
  let id = load('ew-kid', '');
  if (!/^[a-z0-9]{8,32}$/.test(id)) {
    const a = new Uint8Array(8);
    crypto.getRandomValues(a);
    id = [...a].map((b) => b.toString(16).padStart(2, '0')).join('');
    save('ew-kid', id);
  }
  return id;
}

export function kidName() {
  return load('ew-name', '');
}

export function setKidName(name) {
  save('ew-name', String(name || '').trim().slice(0, 30));
  flush();
}

export function report(round) {
  // אותו משחק (run) שנשלח שוב מחליף את הקודם
  const outbox = load('ew-outbox', []).filter((r) => !round.run || r.run !== round.run);
  outbox.push(round);
  save('ew-outbox', outbox.slice(-50));
  flush();
}

let sending = false;
export async function flush() {
  if (sending) return;
  const rounds = load('ew-outbox', []);
  if (!kidName() && !rounds.length) return;
  sending = true;
  let more = false;
  try {
    const res = await fetch(`${API_URL}/round`, {
      method: 'POST',
      keepalive: true, // ממשיך גם אם סוגרים את האפליקציה באמצע השליחה
      headers: { 'content-type': 'application/json' },
      body: JSON.stringify({ kid: { id: kidId(), name: kidName() }, rounds }),
    });
    if (res.ok) {
      // מוחקים רק את מה שנשלח (אולי נוסף סיבוב בינתיים)
      const sent = new Set(rounds.map((r) => JSON.stringify(r)));
      const left = load('ew-outbox', []).filter((r) => !sent.has(JSON.stringify(r)));
      save('ew-outbox', left);
      more = left.length > 0;
    }
  } catch { /* אין רשת – ננסה בפעם הבאה */ }
  sending = false;
  if (more) flush();
}
