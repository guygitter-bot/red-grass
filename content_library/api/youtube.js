// ▶️ מספרים אוטומטיים מיוטיוב: לכל סרטון (או חלק בסדרה) שיש לו קישור ליוטיוב בטופס המספרים, השרת שואל את
// YouTube Data API כמה צפיות / לייקים / תגובות יש, וממלא לבד. בלי AI ובלי עלות (קריאה אחת לכל 50 סרטונים).
//
//   yt:key   -> { key, at }               המפתח של גוגל (רק הבעלים שומר; לא חוזר לדפדפן אף פעם)
//   yt:last  -> { at, ok, note } | { at, error }   התוצאה האחרונה (מוצגת בהגדרות)
//   yt:channels -> { united: '@handle', haifa: '' }   ערוץ לכל עמוד: סרטון חדש בערוץ מתחבר לבד לפי הכותרת
//   yt:uploads:<page> -> { handle, playlist }         רשימת ההעלאות של הערוץ (נשמרת, כדי לא לשאול כל פעם)
//   yt:unmatched -> [{ vid, title, page, published }]  סרטונים חדשים שלא זוהו – הבעלים מחבר בלחיצה בהגדרות
//
// "אחרי יום" נרשם פעם אחת, כשהסרטון בן 24–48 שעות (לא ממלאים אותו במספרים מאוחרים). "אחרי שבוע" = המספר האחרון,
// מתעדכן בכל בדיקה עד 30 יום אחרי העלייה. שיתופים – יוטיוב לא מוסר, לכן לא נרשמים (ולא 0).
import { PAGES, safeItem, safeStats, youtubeId } from './model.js';

export const EVERY_MS = 3 * 3600e3;
const HOUR = 3600e3;
// המספרים הראשיים = "אחרי שבוע": מתעדכנים רק עד שבוע מהעלייה, ואז נשארים כמו שהם
const MAX_AGE = 7 * 24 * HOUR;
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

export const HANDLE_RE = /^@[A-Za-z0-9._-]{3,30}$/;
const API = 'https://www.googleapis.com/youtube/v3';
const UNMATCHED_DAYS = 14;

// כותרת להשוואה: בלי #shorts, אימוג'י וסימנים – רק אותיות ומספרים
export const norm = (t) =>
  String(t || '')
    .toLowerCase()
    .replace(/#shorts/g, ' ')
    .replace(/[^\p{L}\p{N}]+/gu, ' ')
    .trim();

// הכותרות ליוטיוב שכתבתי בפריט: { title (מנורמל), part (שם החלק או '') }. מהטקסטים שהתווית שלהם יוטיוב
// (שורה ראשונה, או שורות "Title:"); "Part 2/5" / "חלק 2" בכותרת או בשורה שלפניה = החלק בסדרה
export function itemTitles(item) {
  const out = [];
  const labels = item.videos.map((v) => v.label);
  const partOf = (n) => (n ? labels.find((l) => new RegExp(`(^|\\D)${n}(\\D|$)`).test(l) && /חלק|part/i.test(l)) || labels[n - 1] || '' : '');
  for (const t of item.texts) {
    // טקסט של תיאור בלבד – לא כותרת ("כותרות ותיאורים" כן נכנס)
    if (!/יוטיוב|youtube/i.test(t.label) || (/תיאור|description/i.test(t.label) && !/כותר|title/i.test(t.label))) continue;
    const lines = t.text.split('\n').map((l) => l.trim()).filter(Boolean);
    const titled = lines.filter((l) => /^(?:title|כותרת)\s*:/i.test(l));
    let current = 0;
    const pick = titled.length ? lines : [lines[0] || ''];
    for (const line of pick) {
      const head = line.match(/^(?:part|חלק)\s*(\d+)/i);
      if (head) current = Number(head[1]);
      if (titled.length && !/^(?:title|כותרת)\s*:/i.test(line)) continue;
      const title = line.replace(/^(?:title|כותרת)\s*:/i, '').trim();
      const inTitle = title.match(/(?:part|חלק)\s*(\d+)/i);
      const n = inTitle ? Number(inTitle[1]) : current;
      const parted = labels.length >= 2 && n ? partOf(n) : '';
      if (norm(title).length >= 8) out.push({ title: norm(title), part: parted });
    }
  }
  return out;
}

// דמיון בין שתי כותרות מנורמלות (0–1): שוות, או רוב המילים משותפות
export function similar(a, b) {
  if (!a || !b) return 0;
  if (a === b) return 1;
  const A = new Set(a.split(' '));
  const B = new Set(b.split(' '));
  const both = [...A].filter((w) => B.has(w)).length;
  // כותרת שקוצרה ביוטיוב (למשל בלי "Part 1/5"): כל המילים שלה בכותרת שלנו, ולפחות 5 מילים
  if (both === Math.min(A.size, B.size) && both >= 5) return 0.9;
  return both / Math.max(A.size, B.size);
}

async function getJson(fetchFn, key, url) {
  let res;
  try {
    res = await fetchFn(url, { headers: { 'x-goog-api-key': key } });
  } catch {
    throw new Error('אין חיבור ליוטיוב כרגע');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new Error(`יוטיוב: ${clean(data?.error?.message) || res.status}`);
  return data;
}

// סרטונים חדשים בערוצים -> קישור לפריט / לחלק לפי הכותרת. מחזיר { linked, unmatched }
export async function discover(storage, fetchFn, key, now) {
  const channels = (await storage.get('yt:channels')) || {};
  const items = [...(await storage.list({ prefix: 'item:' })).values()].map(safeItem);
  const stats = {};
  for (const [k, v] of await storage.list({ prefix: 'stats:' })) stats[k.slice(6)] = safeStats(v);
  const known = new Set(youtubeRefs(stats).map((r) => r.vid));
  const unmatched = [];
  let linked = 0;
  for (const [page] of PAGES) {
    const handle = channels[page];
    if (!handle) continue;
    let up = await storage.get(`yt:uploads:${page}`);
    if (up?.handle !== handle) {
      const ch = await getJson(fetchFn, key, `${API}/channels?part=contentDetails&forHandle=${encodeURIComponent(handle)}`);
      const playlist = ch.items?.[0]?.contentDetails?.relatedPlaylists?.uploads;
      if (!playlist) throw new Error(`הערוץ ${handle} לא נמצא ביוטיוב`);
      up = { handle, playlist };
      await storage.put(`yt:uploads:${page}`, up);
    }
    const list = await getJson(fetchFn, key, `${API}/playlistItems?part=snippet&maxResults=50&playlistId=${encodeURIComponent(up.playlist)}`);
    const titles = items.filter((it) => it.page === page).flatMap((it) => itemTitles(it).map((t) => ({ ...t, id: it.id })));
    for (const v of list.items || []) {
      const vid = v.snippet?.resourceId?.videoId;
      if (!vid || known.has(vid)) continue;
      const t = norm(v.snippet?.title);
      const best = titles.map((c) => ({ ...c, score: similar(t, c.title) })).sort((a, b) => b.score - a.score)[0];
      const s = best && best.score >= 0.75 ? (stats[best.id] ||= safeStats({})) : null;
      let target = null;
      if (s) {
        target = best.part ? s.parts.find((p) => p.label === best.part) : s;
        if (best.part && !target) s.parts.push((target = safeStats({ parts: [{ label: best.part }] }).parts[0]));
      }
      if (target && !target.youtube.link) {
        target.youtube.link = `https://www.youtube.com/shorts/${vid}`;
        await storage.put(`stats:${best.id}`, s);
        known.add(vid);
        linked++;
        continue;
      }
      const published = Date.parse(v.snippet?.publishedAt || '');
      if (Number.isFinite(published) && now - published < UNMATCHED_DAYS * 24 * HOUR) unmatched.push({ vid, title: String(v.snippet?.title || '').slice(0, 120), page, published });
    }
  }
  await storage.put('yt:unmatched', unmatched.slice(0, 30));
  return { linked, unmatched: unmatched.length };
}

// בדיקה אחת של כל הקישורים. fetchFn – fetch (בבדיקות: מדומה). מחזיר { ok, note } או { error }
export async function syncYoutube(storage, fetchFn, now) {
  const saved = await storage.get('yt:key');
  if (!saved?.key) return { error: 'אין מפתח של יוטיוב' };
  let found = { linked: 0, unmatched: 0 };
  try {
    found = await discover(storage, fetchFn, saved.key, now);
  } catch (e) {
    return { error: e.message };
  }
  const extra = `${found.linked ? ` · חוברו לבד ${found.linked} סרטונים חדשים` : ''}${found.unmatched ? ` · ${found.unmatched} סרטונים חדשים לא זוהו – לחבר למטה` : ''}`;
  const all = {};
  for (const [k, v] of await storage.list({ prefix: 'stats:' })) all[k.slice(6)] = v;
  const refs = youtubeRefs(all);
  if (!refs.length) return { ok: true, found: 0, note: `אין עדיין קישורים ליוטיוב בסרטונים${extra}` };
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
    note: `נמצאו ${Object.keys(videos).length} סרטונים ביוטיוב, עודכנו ${updated}${missing ? ` · ${missing} קישורים לא נמצאו (סרטון פרטי או קישור שגוי?)` : ''}${extra}`,
  };
}
