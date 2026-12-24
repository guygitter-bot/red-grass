// כמה כבד לצייר: דרגה לפי המכשיר, ו"פירורים" שמגלים אם הפתיחה הקודמת קרסה (ואז פותחים בדרגה הכי קלה)

// px = תקרת נקודות על המסך, dense = צפיפות החפצים בצדדים, env = רוחב תמונת ההשתקפויות (0 = בלי)
export const TIERS = [
  { id: 'safe', px: 0.6e6, ratio: 1, aa: false, shadow: 0, env: 0, dense: 0.38, rows: 1, aniso: 1, motes: 0.3, demo: false },
  { id: 'phone', px: 1.2e6, ratio: 1.5, aa: false, shadow: 1024, env: 512, dense: 0.5, rows: 2, aniso: 2, motes: 0.6, demo: false },
  { id: 'full', px: 4e6, ratio: 2, aa: true, shadow: 1024, env: 1024, dense: 1, rows: 9, aniso: 8, motes: 1, demo: true },
];

export const STEPS = {
  start: 'פותחים את המשחק', car: 'טוענים את המכונית', images: 'טוענים את העולם', light: 'מדליקים את האור',
  build: 'בונים את המסלול', paint: 'צובעים', first: 'יוצאים לדרך', lost: 'הגרפיקה נעצרה', heavy: 'המשחק כבד מדי',
};

export function pickTier({ touch, crashed }) {
  if (crashed) return 0;
  return touch ? 1 : 2;
}

export const isTouch = () => (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches)
  || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

/** יחס נקודות שלא עובר את התקרה, גם במסך גדול כמו טלפון מתקפל */
export function pixelRatio(tier, w, h, dpr, scale = 1) {
  return Math.max(0.5, Math.min(dpr || 1, tier.ratio, Math.sqrt(tier.px / Math.max(1, w * h))) * scale);
}

/** מודד את קצב התמונות. מחזיר 'down' כשצריך להוריד איכות ו-'stop' כשגם זה לא עזר. תמונה איטית מאוד נספרת! */
export function makeWatch(steps) {
  let n = 0;
  let sum = 0;
  let left = steps;
  return {
    add(dt) {
      n += 1;
      sum += Math.min(dt, 1);
      // מגיבים אחרי 30 תמונות, או אחרי שנייה אחת כשממש איטי
      if (n < 30 && !(sum > 1 && n >= 3)) return null;
      const avg = sum / n;
      n = 0;
      sum = 0;
      if (avg < 1 / 40) return null;
      if (left > 0) {
        left -= 1;
        return 'down';
      }
      return avg > 0.3 ? 'stop' : null;
    },
    reset() {
      n = 0;
      sum = 0;
    },
  };
}

// הפירורים ב-IndexedDB עם כתיבה מיידית לדיסק: localStorage נכתב באיחור, והולך לאיבוד כשכל הדפדפן נסגר
let db = null;
const open = () => {
  db ||= new Promise((ok, no) => {
    const r = indexedDB.open('tc_health', 1);
    r.onupgradeneeded = () => {
      r.result.createObjectStore('kv');
    };
    r.onsuccess = () => ok(r.result);
    r.onerror = () => no(r.error);
  });
  return db;
};
async function kv(mode, fn) {
  try {
    const d = await open();
    return await new Promise((ok) => {
      const tx = d.transaction('kv', mode, { durability: 'strict' });
      const rq = fn(tx.objectStore('kv'));
      tx.oncomplete = () => ok(rq.result ?? null);
      tx.onerror = tx.onabort = () => ok(null);
    });
  } catch {
    return null; // גלישה פרטית וכו' – ממשיכים בלי
  }
}
// step = השלב שבו אנחנו עכשיו (נשאר רק אם קרסנו), safe = המכשיר הזה כבר קרס פעם
export const mark = (step) => kv('readwrite', (s) => s.put(step, 'step'));
export const allGood = () => kv('readwrite', (s) => s.delete('step'));
export const stayLight = () => kv('readwrite', (s) => s.put(true, 'safe'));

let first = null;
/** נקרא פעם אחת בפתיחה: האם הפעם הקודמת קרסה, ובאיזה שלב */
export function lastRun() {
  first ||= (async () => {
    const step = await kv('readonly', (s) => s.get('step'));
    if (step) {
      await stayLight();
      await allGood();
    }
    const safe = step ? true : await kv('readonly', (s) => s.get('safe'));
    return { crashed: Boolean(safe), step: STEPS[step] ? step : null };
  })();
  return first;
}
