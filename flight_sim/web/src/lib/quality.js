// כמה כבד לצייר: דרגה לפי המכשיר, ו"פירורים" שמגלים אם הפתיחה הקודמת קרסה (ואז פותחים בדרגה קלה)
// ao = דגימות להצללת מגע · px = תקרת נקודות על המסך · city = עד כמה רחוק העיר מפורטת · cloud = חלק מהרזולוציה, צעדים · refl = גודל תמונת ההשתקפות במים
export const TIERS = [
  { id: 'low', name: 'קל', px: 0.55e6, ratio: 1, msaa: 0, shadow: 0, city: 0.45, trees: 0, ao: 0, cloud: 0.25, steps: 14, refl: 0, blur: 5, cars: 60, view: 45000, res: 24, aniso: 2 },
  { id: 'phone', name: 'רגיל', px: 1.15e6, ratio: 1.6, msaa: 2, shadow: 1024, city: 0.65, trees: 900, ao: 8, cloud: 0.33, steps: 22, refl: 256, blur: 6, cars: 140, view: 60000, res: 32, aniso: 4 },
  { id: 'full', name: 'גבוה', px: 3.2e6, ratio: 2, msaa: 4, shadow: 3072, city: 1, trees: 2600, ao: 14, cloud: 0.5, steps: 44, refl: 640, blur: 12, cars: 320, view: 80000, res: 36, aniso: 8 },
];

export const STEPS = { start: 'פותחים את המשחק', land: 'טוענים את הארץ', sky: 'מציירים את השמיים', city: 'בונים את העיר', plane: 'מכינים את המטוס', first: 'יוצאים לדרך', lost: 'הגרפיקה נעצרה' };

export const isTouch = () => (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

export function pickTier({ touch, crashed, pref }) {
  if (pref === 0 || pref === 1 || pref === 2) return crashed ? 0 : pref;
  if (crashed) return 0;
  return touch ? 1 : 2;
}

/** יחס נקודות שלא עובר את התקרה, גם במסך גדול */
export const pixelRatio = (tier, w, h, dpr, scale = 1) => Math.max(0.4, Math.min(dpr || 1, tier.ratio, Math.sqrt(tier.px / Math.max(1, w * h))) * scale);

/** מודד את קצב התמונות ומחזיר 'down' כשצריך להוריד איכות */
export function makeWatch(steps) {
  let n = 0;
  let sum = 0;
  let left = steps;
  return {
    add(dt) {
      n += 1;
      sum += Math.min(dt, 1);
      if (n < 45 && !(sum > 1.5 && n >= 3)) return null;
      const avg = sum / n;
      n = 0;
      sum = 0;
      if (avg < 1 / 34 || left <= 0) return null;
      left -= 1;
      return 'down';
    },
    reset() {
      n = 0;
      sum = 0;
    },
  };
}

// הפירורים ב-IndexedDB עם כתיבה מיידית לדיסק: localStorage הולך לאיבוד כשהדפדפן כולו נסגר
let db = null;
const open = () => {
  db ||= new Promise((ok, no) => {
    const r = indexedDB.open('mh_health', 1);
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
    return null;
  }
}
export const mark = (step) => kv('readwrite', (s) => s.put(step, 'step'));
export const allGood = () => kv('readwrite', (s) => s.delete('step'));

let first = null;
/** נקרא פעם אחת בפתיחה: האם הפעם הקודמת נתקעה באמצע הטעינה */
export function lastRun() {
  first ||= (async () => {
    const step = await kv('readonly', (s) => s.get('step'));
    if (step) await allGood();
    return { crashed: Boolean(step), step: STEPS[step] ? step : null };
  })();
  return first;
}
