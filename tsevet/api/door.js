// 🚪 הדלת: Claude (המשימה היומית בצ'אט) שולח לכאן סרטון + כיתוב מוכנים, בלי בוט ובלי AI (בלי עלות API).
// נוצר כרטיס פוסט רגיל בשיחה הקבועה "📱 העלאות", והבעלים מקבל התראה. **רק "לאשר" בכרטיס מפרסם** – המפתח של
// הדלת יכול רק להעלות קובץ וליצור כרטיס שמחכה לאישור, לעולם לא לאשר, לבטל או לקרוא משהו אחר.
//
//   door:key  -> { hash, at }          (sha256 של המפתח; המפתח עצמו מוצג לבעלים פעם אחת בלבד)
//   door:conv -> מזהה השיחה "📱 העלאות" (נוצרת מחדש אם נמחקה)
//   door:day  -> { day, n }            (כמה כרטיסים היום – תקרה DAILY_DOOR)
import { fail, randomHex, safeEqual, sha } from './auth.js';
import { APP_PREFIX, newId } from './app.js';
import { proposePost } from './meta.js';
import { pushAll } from './notify.js';

const CONV_TITLE = '📱 העלאות';
const dailyCap = (env) => Number(env.DAILY_DOOR) || 10;
const israelDay = () => new Date(Date.now() + 2 * 3600e3).toISOString().slice(0, 10);

// ---------- הבעלים (מההגדרות, אחרי כניסה) ----------
export async function doorStatus(storage) {
  const k = await storage.get('door:key');
  return { exists: Boolean(k), at: k?.at || 0 };
}

// מפתח חדש (הקודם מפסיק לעבוד). מוחזר פעם אחת בלבד
export async function newDoorKey(storage) {
  const key = `door_${randomHex(24)}`;
  await storage.put('door:key', { hash: await sha(key), at: Date.now() });
  return { key };
}

export async function removeDoorKey(storage) {
  await storage.delete('door:key');
  return { ok: true };
}

// ---------- מבחוץ ----------
export async function checkDoor(storage, key) {
  const k = await storage.get('door:key');
  const given = String(key || '');
  if (!k || !given.startsWith('door_') || !safeEqual(await sha(given), k.hash)) throw fail(401, 'מפתח לא תקין');
  return { ok: true };
}

async function uploadsConv(storage) {
  const convs = (await storage.get('convs')) || [];
  const id = await storage.get('door:conv');
  let conv = convs.find((c) => c.id === id);
  if (!conv) {
    conv = { id: newId(), title: CONV_TITLE, at: Date.now() };
    convs.unshift(conv);
    await storage.put('door:conv', conv.id);
  }
  conv.at = Date.now();
  await storage.put('convs', convs);
  return conv;
}

// כרטיס פוסט שמחכה לאישור: { key, file, text, kind, targets, when }
export async function doorPost(t, body) {
  const { storage, env } = t;
  await checkDoor(storage, body.key);
  const day = israelDay();
  const count = (await storage.get('door:day')) || {};
  const n = count.day === day ? count.n : 0;
  if (n >= dailyCap(env)) throw fail(429, 'הגעת לתקרת הכרטיסים להיום');
  const input = {
    file: body.file,
    text: body.text,
    kind: body.kind,
    targets: Array.isArray(body.targets) && body.targets.length ? body.targets : ['instagram', 'facebook'],
    when: body.when || undefined,
  };
  // הבדיקות של הכרטיס זהות לאלה של סושיאל – קודם בודקים, ורק אז יוצרים שיחה
  const started = [];
  const probe = await proposePost(t, { key: 'door:probe' }, input, started);
  if (started.length !== 1) throw fail(400, probe);
  const conv = await uploadsConv(storage);
  const key = `${APP_PREFIX}${conv.id}`;
  const sp = await storage.get(`sp:${started[0]}`);
  await storage.put(`sp:${sp.id}`, { ...sp, key });
  const at = Date.now();
  await t.pushHistory(key, { who: 'social', text: 'פוסט מוכן מ-Claude – מחכה לאישור שלך 👇', posts: [sp.id], at });
  await storage.put('door:day', { day, n: n + 1 });
  const app = (env.APP_URL || 'https://tsevet-ai.pages.dev/').replace(/\/?$/, '/');
  await pushAll(t, {
    title: '📱 פוסט מוכן לאישור',
    body: String(sp.text || '').split('\n').find(Boolean)?.slice(0, 140) || 'יש כרטיס חדש בשיחת ההעלאות',
    url: `${app}#/c/${conv.id}`,
    tag: `tsevet-door-${sp.id}`,
  }).catch(() => 0);
  return { id: sp.id, conv: conv.id, status: sp.status, when: sp.when };
}
