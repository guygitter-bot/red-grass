// ▶️ מספרים אוטומטיים מיוטיוב: לכל סרטון (או חלק בסדרה) שיש לו קישור ליוטיוב בטופס המספרים, השרת שואל את
// YouTube Data API כמה צפיות / לייקים / תגובות יש, וממלא לבד. בלי AI ובלי עלות (קריאה אחת לכל 50 סרטונים).
//
//   yt:key   -> { key, at }               המפתח של גוגל (רק הבעלים שומר; לא חוזר לדפדפן אף פעם)
//   yt:last  -> { at, ok, note } | { at, error }   התוצאה האחרונה (מוצגת בהגדרות)
//
// "אחרי יום" נרשם פעם אחת, כשהסרטון בן 24–48 שעות (לא ממלאים אותו במספרים מאוחרים). "אחרי שבוע" = המספר האחרון,
// מתעדכן בכל בדיקה עד 30 יום אחרי העלייה. שיתופים – יוטיוב לא מוסר, לכן לא נרשמים (ולא 0).
import { safeStats, youtubeId } from './model.js';

export const EVERY_MS = 3 * 3600e3;
const HOUR = 3600e3;
const MAX_AGE = 30 * 24 * HOUR;
export const KEY_RE_YT = /^AIza[0-9A-Za-z_-]{35}$/;

const num = (v) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));

// שעת העלייה לפי שעון ישראל
function israel(iso) {
  const s = new Date(iso).toLocaleString('sv-SE', { timeZone: 'Asia/Jerusalem' });
  return { posted: s.slice(0, 10), time: s.slice(11, 16) };
}

// הודעת שגיאה בלי כתובות (שלא יישמר שום קישור עם פרטים)
const clean = (s) => String(s || '').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 200);

// כל המקומות עם קישור ליוטיוב: { id, part (שם החלק או ''), vid }
export function youtubeRefs(statsById) {
  const out = [];
  for (const [id, raw] of Object.entries(statsById)) {
    const s = safeStats(raw);
    const v = youtubeId(s.youtube.link);
    if (v) out.push({ id, part: '', vid: v });
    for (const p of s.parts) {
      const pv = youtubeId(p.youtube.link);
      if (pv) out.push({ id, part: p.label, vid: pv });
    }
  }
  return out;
}

// עדכון מקום אחד (הסרטון או חלק) לפי מה שיוטיוב החזיר. מחזיר true אם משהו השתנה
export function applyVideo(target, video, now) {
  const published = Date.parse(video?.snippet?.publishedAt || '');
  if (!Number.isFinite(published)) return false;
  const age = now - published;
  if (age > MAX_AGE + EVERY_MS) return false;
  const y = target.youtube;
  const when = israel(published);
  if (!y.posted) y.posted = when.posted;
  if (!y.time) y.time = when.time;
  const st = video.statistics || {};
  const counts = { views: num(st.viewCount), likes: num(st.likeCount), comments: num(st.commentCount) };
  for (const [k, n] of Object.entries(counts)) {
    if (n === null) continue;
    y[k] = n;
    if (age >= 24 * HOUR && age <= 48 * HOUR && y.day1[k] === null) y.day1[k] = n;
  }
  y.updated = new Date(now + 2 * HOUR).toISOString().slice(0, 10);
  return true;
}

// בדיקה אחת של כל הקישורים. fetchFn – fetch (בבדיקות: מדומה). מחזיר { ok, note } או { error }
export async function syncYoutube(storage, fetchFn, now) {
  const saved = await storage.get('yt:key');
  if (!saved?.key) return { error: 'אין מפתח של יוטיוב' };
  const all = {};
  for (const [k, v] of await storage.list({ prefix: 'stats:' })) all[k.slice(6)] = v;
  const refs = youtubeRefs(all);
  if (!refs.length) return { ok: true, found: 0, note: 'אין עדיין קישורים ליוטיוב בסרטונים' };
  const ids = [...new Set(refs.map((r) => r.vid))];
  const videos = {};
  for (let i = 0; i < ids.length; i += 50) {
    const url = `https://www.googleapis.com/youtube/v3/videos?part=statistics,snippet&id=${ids.slice(i, i + 50).join(',')}`;
    let res;
    try {
      res = await fetchFn(url, { headers: { 'x-goog-api-key': saved.key } });
    } catch {
      return { error: 'אין חיבור ליוטיוב כרגע' };
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok) return { error: `יוטיוב: ${clean(data?.error?.message) || res.status}` };
    for (const v of data.items || []) videos[v.id] = v;
  }
  let updated = 0;
  const changed = new Set();
  for (const r of refs) {
    const v = videos[r.vid];
    if (!v) continue;
    const s = safeStats(all[r.id]);
    all[r.id] = s;
    const target = r.part ? s.parts.find((p) => p.label === r.part) : s;
    if (target && applyVideo(target, v, now)) {
      updated++;
      changed.add(r.id);
    }
  }
  for (const id of changed) {
    // רק אם הפריט עדיין קיים (לא נמחק באמצע)
    if (await storage.get(`item:${id}`)) await storage.put(`stats:${id}`, all[id]);
  }
  const missing = refs.filter((r) => !videos[r.vid]).length;
  return {
    ok: true,
    found: Object.keys(videos).length,
    note: `נמצאו ${Object.keys(videos).length} סרטונים ביוטיוב, עודכנו ${updated}${missing ? ` · ${missing} קישורים לא נמצאו (סרטון פרטי או קישור שגוי?)` : ''}`,
  };
}
