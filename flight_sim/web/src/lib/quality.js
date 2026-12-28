// כמה כבד לצייר: דרגה לפי המכשיר, ו"פירורים" שמגלים אם הפתיחה הקודמת קרסה (ואז פותחים בדרגה קלה)
// ao = דגימות להצללת מגע · px = תקרת נקודות על המסך · city = עד כמה רחוק העיר מפורטת · cloud = חלק מהרזולוציה, צעדים · refl = גודל תמונת ההשתקפות במים
// lite = חישוב קל יותר לכל נקודה. id קובע כמה פרטים בונים; plus = כל הפרטים, עם חישוב קל
export const TIERS = [
  { id: 'low', name: 'קל', lite: true, px: 0.7e6, ratio: 1, msaa: 0, shadow: 0, city: 0.45, trees: 0, ao: 0, cloud: 0.25, steps: 14, refl: 0, blur: 5, cars: 60, view: 45000, res: 24, aniso: 2 },
  { id: 'phone', name: 'רגיל', lite: true, px: 1.7e6, ratio: 2, msaa: 4, shadow: 1536, city: 0.65, trees: 700, ao: 7, cloud: 0.33, steps: 22, refl: 256, blur: 6, cars: 140, view: 60000, res: 32, aniso: 8 },
  { id: 'full', name: 'גבוה', px: 3.2e6, ratio: 2, msaa: 4, shadow: 3072, city: 1, trees: 2600, ao: 14, cloud: 0.5, steps: 44, refl: 640, blur: 12, cars: 320, view: 80000, res: 36, aniso: 8 },
  { id: 'full', name: 'טאבלט / טלפון חזק', lite: true, px: 2.6e6, ratio: 2, msaa: 4, shadow: 2048, city: 0.8, trees: 1500, ao: 10, cloud: 0.4, steps: 30, refl: 384, blur: 8, cars: 200, view: 70000, res: 32, aniso: 8 },
];
export const PLUS = 3;

export const STEPS = { start: 'פותחים את המשחק', land: 'טוענים את הארץ', sky: 'מציירים את השמיים', city: 'בונים את העיר', plane: 'מכינים את המטוס', first: 'יוצאים לדרך', lost: 'הגרפיקה נעצרה' };

export const isTouch = () => (typeof matchMedia === 'function' && matchMedia('(pointer: coarse)').matches) || /Android|iPhone|iPad|Mobile/i.test(navigator.userAgent);

/** טלפון חזק, מתקפל או טאבלט: מספיק זיכרון, או (כשהדפדפן לא מגלה, כמו באייפד) מסך גדול ומעבד חזק */
export const isStrong = (n = navigator, scr = globalThis.screen) => (n.deviceMemory ? n.deviceMemory >= 8 : Math.min(scr?.width || 0, scr?.height || 0) >= 600 && (n.hardwareConcurrency || 0) >= 6);

/** crashed = הרמה שבה הפתיחה הקודמת קרסה (או true כשלא ידוע). אחרי קריסה יורדים רמה אחת, לא ישר לתחתית */
export function pickTier({ touch, strong = isStrong(), crashed, pref }) {
  const want = pref === 0 || pref === 1 || pref === 2 ? pref : touch ? (strong ? PLUS : 1) : 2;
  if (crashed === undefined || crashed === null || crashed === false) return want;
  if (crashed === true) return want > 1 ? 1 : 0;
  return crashed > 1 ? Math.min(want, 1) : 0;
}

/** יחס נקודות שלא עובר את התקרה, גם במסך גדול */
export const pixelRatio = (tier, w, h, dpr, scale = 1) => Math.max(0.4, Math.min(dpr || 1, tier.ratio, Math.sqrt(tier.px / Math.max(1, w * h))) * scale);

/**
 * שומר על קצב חלק בלי לוותר על חדות סתם. מחזיר גודל חדש לתמונה (1 = מלא), או null כשאין שינוי.
 * יורד רק כשבאמת איטי; אם הירידה לא עזרה (חיסכון בסוללה מגביל ל-30, או שהמעבד עמוס) חוזר; וכשנהיה חלק עולה בחזרה.
 */
export function makeWatch({ step = 0.85, max = 3 } = {}) {
  let n = 0;
  let sum = 0;
  let down = 0;
  let was = 0; // הקצב לפני הירידה האחרונה
  let good = 0;
  let ups = 0;
  let stuck = false;
  const at = () => step ** down;
  return {
    add(dt) {
      n += 1;
      sum += Math.min(dt, 1);
      if (sum < 1.2 || n < 3) return null;
      const avg = sum / n;
      n = 0;
      sum = 0;
      if (was) {
        const helped = avg < was * 0.92;
        was = 0;
        if (!helped) {
          stuck = true;
          down -= 1;
          return at();
        }
      }
      if (avg > 1 / 27) {
        good = 0;
        if (stuck || down >= max) return null;
        was = avg;
        down += 1;
        return at();
      }
      good = avg < 1 / 48 ? good + 1 : 0;
      if (good < 5 || !down || ups >= 2) return null;
      good = 0;
      ups += 1;
      down -= 1;
      return at();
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
let tierNow = null;
let step = null;
let hidden = -1e9;
const write = () => kv('readwrite', (s) => s.put({ step, tier: tierNow }, 'step'));
/** רושם איפה אנחנו בטעינה. tier = הרמה שנטענת */
export const mark = (name, tier) => {
  step = name;
  if (tier !== undefined) tierNow = tier;
  return document.hidden ? null : write();
};
export const allGood = () => {
  step = null;
  return kv('readwrite', (s) => s.delete('step'));
};
/** הגרפיקה נעצרה. כשהאפליקציה ברקע הטלפון עוצר אותה בכוונה, וזו לא תקלה */
export const lost = () => (document.hidden || performance.now() - hidden < 5000 ? allGood() : mark('lost'));
// מי שעובר לאפליקציה אחרת או סוגר באמצע הטעינה לא קרס
globalThis.document?.addEventListener?.('visibilitychange', () => {
  if (document.hidden) kv('readwrite', (s) => s.delete('step'));
  else {
    hidden = performance.now();
    if (step) write();
  }
});

let first = null;
/** נקרא פעם אחת בפתיחה: האם הפעם הקודמת נתקעה באמצע הטעינה. crashed = הרמה שקרסה, או null */
export function lastRun() {
  first ||= (async () => {
    const old = await kv('readonly', (s) => s.get('step'));
    if (old) await allGood();
    // רישום מהגרסה הקודמת (מילה בלבד) לא אמין: גם יציאה רגילה לתפריט נרשמה כקריסה
    const real = old && typeof old === 'object';
    return { crashed: real ? old.tier ?? true : null, step: real && STEPS[old.step] ? old.step : null };
  })();
  return first;
}
