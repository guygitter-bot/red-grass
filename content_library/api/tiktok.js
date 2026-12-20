// 🎵 מספרים אוטומטיים מטיק-טוק: כל עמוד (יונייטד / חיפה) מתחבר פעם אחת לחשבון הטיק-טוק שלו (OAuth, Login Kit),
// והשרת קורא כל 3 שעות את הסרטונים האחרונים (video.list) – צפיות, לייקים, תגובות ושיתופים בקריאה אחת.
// סרטון חדש מתחבר לבד לסרטון בספרייה לפי הכיתוב (הטקסט לטיקטוק ששמור בפריט); מה שלא זוהה – לחיבור בלחיצה בהגדרות.
//
//   tt:app          -> { key, secret }                      אפליקציית המפתחים (ה-secret רק בשרת, לא חוזר לדפדפן)
//   tt:state:<s>    -> { page, at }                         בקשת חיבור פתוחה (10 דקות)
//   tt:acct:<page>  -> { access, refresh, expires, refreshExpires, openId, name, at }
//   tt:last         -> { at, ok, note } | { at, error }
//   tt:unmatched    -> [{ vid, title, page, published }]
//   tt:drafts       -> [{ id, label, page, publishId, at, status }]   טיוטות שנשלחו לתיבה בטיק-טוק (האחרונות)
//   tt:draftday:<d> -> מספר הטיוטות שנשלחו היום (תקרה יומית)
import { PAGES, safeItem, safeStats } from './model.js';
import { norm } from './youtube.js';

const HOUR = 3600e3;
// המספרים הראשיים = "אחרי שבוע": מתעדכנים רק עד שבוע מהעלייה, ואז נשארים כמו שהם
const MAX_AGE = 7 * 24 * HOUR;
const UNMATCHED_DAYS = 14;
const AUTH = 'https://www.tiktok.com/v2/auth/authorize/';
const OPEN = 'https://open.tiktokapis.com/v2';
export const SCOPES = 'user.info.basic,user.info.stats,video.list,video.upload';
export const CLIENT_KEY = 'aw448kn4b6opu1m9';
export const SECRET_RE = /^[A-Za-z0-9_-]{16,80}$/;
const FIELDS = 'id,title,video_description,create_time,share_url,view_count,like_count,comment_count,share_count';

const num = (v) => (v === undefined || v === null || v === '' || !Number.isFinite(Number(v)) ? null : Number(v));
const clean = (s) => String(s || '').replace(/https?:\/\/\S+/g, '').replace(/\s+/g, ' ').trim().slice(0, 200);
function israel(ms) {
  const s = new Date(ms).toLocaleString('sv-SE', { timeZone: 'Asia/Jerusalem' });
  return { posted: s.slice(0, 10), time: s.slice(11, 16) };
}

// מזהה סרטון טיק-טוק מקישור (…/video/<מספר>) – או ''
export function tiktokId(v) {
  const m = String(v ?? '').match(/^https:\/\/(?:www\.|m\.)?tiktok\.com\/@[^/\s]+\/video\/(\d{8,25})(?:[?#/]|$)/);
  return m ? m[1] : '';
}

export const redirectUri = (env) => `${String(env.PUBLIC_API || 'https://sifriyat-tochen-api.guygitter.workers.dev').replace(/\/$/, '')}/tiktok/callback`;

export function authorizeUrl(app, env, state) {
  const q = new URLSearchParams({ client_key: app.key, scope: SCOPES, response_type: 'code', redirect_uri: redirectUri(env), state });
  return `${AUTH}?${q}`;
}

// 15 המילים הראשונות של כיתוב (להשוואה)
const head = (t) => norm(t).split(' ').filter(Boolean).slice(0, 15);

// הכיתובים לטיקטוק שכתבתי בפריט: { words, part }. מטקסטים שהתווית שלהם טיקטוק / כיתוב / רילס (לא "תגובה").
// בסדרה: שורת "Part 2/5" / "חלק 2" – והשורה הבאה היא הכיתוב של אותו חלק
export function itemCaptions(item) {
  const out = [];
  const labels = item.videos.map((v) => v.label);
  const series = labels.length >= 2;
  const partOf = (n) => labels.find((l) => new RegExp(`(^|\\D)${n}(\\D|$)`).test(l) && /חלק|part/i.test(l)) || labels[n - 1] || '';
  for (const t of item.texts) {
    if (!/טיקטוק|tiktok|כיתוב|רילס|caption/i.test(t.label) || /תגובה|comment/i.test(t.label)) continue;
    const lines = t.text.split('\n').map((l) => l.trim()).filter(Boolean);
    const headers = lines.filter((l) => /^(?:part|חלק)\s*\d+/i.test(l) && l.length < 30);
    if (series && headers.length) {
      for (let i = 0; i < lines.length; i++) {
        const h = lines[i].match(/^(?:part|חלק)\s*(\d+)/i);
        if (!h || lines[i].length >= 30) continue;
        const next = lines.slice(i + 1).find((l) => !/^(#|\(|hashtags|add to)/i.test(l));
        if (next) out.push({ words: head(next), part: partOf(Number(h[1])) });
      }
    } else {
      const first = lines.find((l) => !/^(#|\()/.test(l)) || '';
      out.push({ words: head(first), part: '' });
    }
  }
  return out.filter((c) => c.words.length >= 3);
}

// דמיון בין תחילת הכיתוב בטיק-טוק לכיתוב ששמרנו: חלק המילים המשותפות מהקצר מביניהם (ולפחות 4 משותפות)
export function captionScore(a, b) {
  if (!a.length || !b.length) return 0;
  const B = new Set(b);
  const both = new Set(a.filter((w) => B.has(w))).size;
  if (both < Math.min(4, a.length, b.length)) return 0;
  return both / Math.min(new Set(a).size, B.size);
}

// עדכון מקום אחד לפי סרטון מטיק-טוק. מחזיר true אם משהו השתנה
export function applyTiktok(target, v, now) {
  const created = num(v.create_time) * 1000;
  if (!Number.isFinite(created) || !created) return false;
  const age = now - created;
  if (age > MAX_AGE + 4 * HOUR) return false;
  const s = target.tiktok;
  if (!s.link && v.share_url) s.link = String(v.share_url).split('?')[0];
  const when = israel(created);
  if (!s.posted) s.posted = when.posted;
  if (!s.time) s.time = when.time;
  const counts = { views: num(v.view_count), likes: num(v.like_count), comments: num(v.comment_count), shares: num(v.share_count) };
  for (const [k, n] of Object.entries(counts)) {
    if (n === null) continue;
    s[k] = n;
    if (age >= 24 * HOUR && age <= 48 * HOUR && s.day1[k] === null) s.day1[k] = n;
  }
  s.updated = new Date(now + 2 * HOUR).toISOString().slice(0, 10);
  return true;
}

async function form(fetchFn, url, fields) {
  let res;
  try {
    res = await fetchFn(url, { method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' }, body: new URLSearchParams(fields).toString() });
  } catch {
    throw new Error('אין חיבור לטיק-טוק כרגע');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || data.error || !data.access_token) throw new Error(`טיק-טוק: ${clean(data.error_description || data.error) || res.status}`);
  return data;
}

const account = (data, now, old = {}) => ({
  ...old,
  access: data.access_token,
  refresh: data.refresh_token || old.refresh,
  expires: now + (num(data.expires_in) || 86400) * 1000,
  refreshExpires: data.refresh_expires_in ? now + num(data.refresh_expires_in) * 1000 : old.refreshExpires || 0,
  openId: data.open_id || old.openId || '',
  scope: String(data.scope || old.scope || ''),
});

// החשבון אישר שליחת טיוטות? (חשבון שחובר לפני שהוספנו video.upload – צריך לחבר מחדש)
export const canUpload = (acct) => String(acct?.scope || '').split(/[,\s]+/).includes('video.upload');

// החזרה מטיק-טוק אחרי האישור: מחליפים את הקוד בטוקן ושומרים לעמוד
export async function finishConnect(storage, fetchFn, env, { code, state }, now) {
  const req = state && (await storage.get(`tt:state:${state}`));
  if (!req || now - req.at > 10 * 60e3) throw new Error('הבקשה פגה – ללחוץ שוב על "לחבר" בהגדרות');
  await storage.delete(`tt:state:${state}`);
  const app = await storage.get('tt:app');
  if (!app?.secret) throw new Error('חסר ה-Client secret בהגדרות');
  const data = await form(fetchFn, `${OPEN}/oauth/token/`, { client_key: app.key, client_secret: app.secret, code: String(code || ''), grant_type: 'authorization_code', redirect_uri: redirectUri(env) });
  const acct = account(data, now, { at: now });
  try {
    const res = await fetchFn(`${OPEN}/user/info/?fields=open_id,display_name`, { headers: { authorization: `Bearer ${acct.access}` } });
    const info = await res.json().catch(() => ({}));
    acct.name = String(info?.data?.user?.display_name || '').slice(0, 60);
  } catch {
    // השם רק לתצוגה
  }
  await storage.put(`tt:acct:${req.page}`, acct);
  await storage.delete('tt:last');
  return req.page;
}

// טוקן בתוקף (חידוש לפני שפג)
async function token(storage, fetchFn, page, now) {
  const acct = await storage.get(`tt:acct:${page}`);
  if (!acct) return null;
  if (acct.expires - now > 10 * 60e3) return acct.access;
  const app = await storage.get('tt:app');
  if (!app?.secret || !acct.refresh) throw new Error('צריך לחבר מחדש את טיק-טוק');
  const data = await form(fetchFn, `${OPEN}/oauth/token/`, { client_key: app.key, client_secret: app.secret, grant_type: 'refresh_token', refresh_token: acct.refresh });
  const next = account(data, now, acct);
  await storage.put(`tt:acct:${page}`, next);
  return next.access;
}

// הסרטונים האחרונים של חשבון (עד 60)
async function listVideos(fetchFn, access) {
  const out = [];
  let cursor;
  for (let i = 0; i < 3; i++) {
    let res;
    try {
      res = await fetchFn(`${OPEN}/video/list/?fields=${FIELDS}`, { method: 'POST', headers: { authorization: `Bearer ${access}`, 'content-type': 'application/json' }, body: JSON.stringify({ max_count: 20, ...(cursor ? { cursor } : {}) }) });
    } catch {
      throw new Error('אין חיבור לטיק-טוק כרגע');
    }
    const data = await res.json().catch(() => ({}));
    if (!res.ok || (data.error?.code && data.error.code !== 'ok')) throw new Error(`טיק-טוק: ${clean(data.error?.message || data.error?.code) || res.status}`);
    out.push(...(data.data?.videos || []));
    if (!data.data?.has_more || !data.data?.cursor) break;
    cursor = data.data.cursor;
  }
  return out;
}

// כל המקומות עם קישור לטיק-טוק: מזהה סרטון -> { id, part }
function tiktokRefs(stats) {
  const map = new Map();
  for (const [id, s] of Object.entries(stats)) {
    const v = tiktokId(s.tiktok.link);
    if (v) map.set(v, { id, part: '' });
    for (const p of s.parts) {
      const pv = tiktokId(p.tiktok.link);
      if (pv) map.set(pv, { id, part: p.label });
    }
  }
  return map;
}

const placeOf = (s, part) => {
  if (!part) return s;
  let t = s.parts.find((p) => p.label === part);
  if (!t) s.parts.push((t = safeStats({ parts: [{ label: part }] }).parts[0]));
  return t;
};

// בדיקה אחת של כל החשבונות המחוברים. מחזיר { ok, note } או { error }
export async function syncTiktok(storage, fetchFn, now) {
  const items = [...(await storage.list({ prefix: 'item:' })).values()].map(safeItem);
  const stats = {};
  for (const [k, v] of await storage.list({ prefix: 'stats:' })) stats[k.slice(6)] = safeStats(v);
  const refs = tiktokRefs(stats);
  const changed = new Set();
  const unmatched = [];
  let found = 0;
  let linked = 0;
  let pages = 0;
  for (const [page] of PAGES) {
    let access;
    try {
      access = await token(storage, fetchFn, page, now);
    } catch (e) {
      return { error: e.message };
    }
    if (!access) continue;
    pages++;
    let videos;
    try {
      videos = await listVideos(fetchFn, access);
    } catch (e) {
      return { error: e.message };
    }
    found += videos.length;
    const captions = items.filter((it) => it.page === page).flatMap((it) => itemCaptions(it).map((c) => ({ ...c, id: it.id, created: it.created })));
    for (const v of videos) {
      const vid = String(v.id || '');
      if (!vid) continue;
      let ref = refs.get(vid);
      if (!ref) {
        const words = head(v.video_description || v.title);
        const createdDay = new Date(num(v.create_time) * 1000 + 2 * HOUR).toISOString().slice(0, 10);
        const best = captions
          // פריט שנוצר אחרי שהסרטון עלה (עם יומיים מרווח) – לא הוא
          .filter((c) => !c.created || Date.parse(c.created) - Date.parse(createdDay) <= 2 * 24 * HOUR)
          .map((c) => ({ ...c, score: captionScore(words, c.words) }))
          .sort((a, b) => b.score - a.score)[0];
        if (best && best.score >= 0.7) {
          const s = (stats[best.id] ||= safeStats({}));
          const target = placeOf(s, best.part);
          if (!tiktokId(target.tiktok.link)) {
            target.tiktok.link = v.share_url ? String(v.share_url).split('?')[0] : `https://www.tiktok.com/@_/video/${vid}`;
            ref = { id: best.id, part: best.part };
            refs.set(vid, ref);
            linked++;
          }
        }
      }
      if (!ref) {
        const created = num(v.create_time) * 1000;
        if (now - created < UNMATCHED_DAYS * 24 * HOUR) unmatched.push({ vid, title: String(v.video_description || v.title || '').slice(0, 120), page, published: created, url: v.share_url ? String(v.share_url).split('?')[0] : '' });
        continue;
      }
      const s = (stats[ref.id] ||= safeStats({}));
      if (applyTiktok(placeOf(s, ref.part), v, now)) changed.add(ref.id);
    }
  }
  for (const id of changed) if (await storage.get(`item:${id}`)) await storage.put(`stats:${id}`, stats[id]);
  await storage.put('tt:unmatched', unmatched.slice(0, 30));
  if (!pages) return { error: 'אין חשבון טיק-טוק מחובר' };
  return {
    ok: true,
    found,
    note: `נמצאו ${found} סרטונים בטיק-טוק, עודכנו ${changed.size} סרטונים בספרייה${linked ? ` · חוברו לבד ${linked}` : ''}${unmatched.length ? ` · ${unmatched.length} לא זוהו – לחבר למטה` : ''}`,
  };
}

// חיבור ידני של סרטון טיק-טוק שלא זוהה
export async function linkTiktok(storage, { vid, id, part, url }) {
  const stats = safeStats(await storage.get(`stats:${id}`));
  const target = placeOf(stats, part);
  target.tiktok.link = tiktokId(url) === vid ? url : `https://www.tiktok.com/@_/video/${vid}`;
  await storage.put(`stats:${id}`, stats);
  await storage.put('tt:unmatched', ((await storage.get('tt:unmatched')) || []).filter((u) => u.vid !== vid));
}

// 📤 טיוטה לטיק-טוק: הסרטון נשלח לתיבת ההתראות של החשבון (inbox), ומשם מפרסמים בעצמם בטלפון.
// פרסום ישיר (בלי טיוטה) דורש בדיקה של טיק-טוק – לא כאן.
const MB = 1024 * 1024;
export const DAILY_DRAFTS = 10;

// חלוקה לחלקים: עד 20MB – חלק אחד בגודל הקובץ (בחלק אחד טיק-טוק דורש chunk_size = גודל הקובץ);
// אחרת חלקים של 10MB, והשארית מצטרפת לחלק האחרון
export function chunkPlan(size) {
  if (size < 20 * MB) return { chunk: size, count: 1 };
  const chunk = 10 * MB;
  return { chunk, count: Math.floor(size / chunk) };
}

async function openJson(fetchFn, access, path, body) {
  let res;
  try {
    res = await fetchFn(`${OPEN}${path}`, { method: 'POST', headers: { authorization: `Bearer ${access}`, 'content-type': 'application/json; charset=UTF-8' }, body: JSON.stringify(body) });
  } catch {
    throw new Error('אין חיבור לטיק-טוק כרגע');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok || (data.error?.code && data.error.code !== 'ok')) {
    const code = String(data.error?.code || '');
    if (/scope/i.test(code)) throw new Error('צריך לחבר מחדש את טיק-טוק בהגדרות (לאשר גם העלאת סרטונים)');
    if (/spam_risk_too_many_pending/i.test(code)) throw new Error('יש יותר מדי טיוטות שמחכות בטיק-טוק – לפרסם או למחוק אותן קודם');
    throw new Error(`טיק-טוק: ${clean(data.error?.message || code) || res.status}`);
  }
  return data.data || {};
}

// שליחת סרטון מהספרייה (R2) כטיוטה לחשבון של העמוד. מחזיר { publishId }
export async function sendDraft(storage, fetchFn, files, { page, key }, now) {
  const acct = await storage.get(`tt:acct:${page}`);
  if (!acct) throw new Error('החשבון של העמוד הזה לא מחובר לטיק-טוק');
  if (!canUpload(acct)) throw new Error('צריך לחבר מחדש את טיק-טוק בהגדרות (לאשר גם העלאת סרטונים)');
  const day = new Date(now + 2 * HOUR).toISOString().slice(0, 10);
  const used = (await storage.get(`tt:draftday:${day}`)) || 0;
  if (used >= DAILY_DRAFTS) throw new Error(`הגענו ל-${DAILY_DRAFTS} טיוטות היום – אפשר שוב מחר`);
  if (!files) throw new Error('אין גישה לקבצים');
  const head = await files.head(key);
  if (!head?.size) throw new Error('קובץ הסרטון לא נמצא');
  const size = head.size;
  const access = await token(storage, fetchFn, page, now);
  const { chunk, count } = chunkPlan(size);
  const init = await openJson(fetchFn, access, '/post/publish/inbox/video/init/', { source_info: { source: 'FILE_UPLOAD', video_size: size, chunk_size: chunk, total_chunk_count: count } });
  if (!init.publish_id || !/^https:\/\//.test(String(init.upload_url || ''))) throw new Error('טיק-טוק לא החזיר כתובת העלאה');
  for (let i = 0; i < count; i++) {
    const start = i * chunk;
    const end = i === count - 1 ? size - 1 : start + chunk - 1;
    const obj = await files.get(key, { range: { offset: start, length: end - start + 1 } });
    if (!obj) throw new Error('קובץ הסרטון לא נמצא');
    const buf = await obj.arrayBuffer();
    let res;
    try {
      res = await fetchFn(init.upload_url, { method: 'PUT', headers: { 'content-type': 'video/mp4', 'content-length': String(buf.byteLength), 'content-range': `bytes ${start}-${end}/${size}` }, body: buf });
    } catch {
      throw new Error('ההעלאה לטיק-טוק נקטעה – לנסות שוב');
    }
    if (![200, 201, 206].includes(res.status)) throw new Error(`ההעלאה לטיק-טוק נכשלה (${res.status})`);
  }
  await storage.put(`tt:draftday:${day}`, used + 1);
  return { publishId: String(init.publish_id) };
}

// מצב טיוטה בטיק-טוק: SEND_TO_USER_INBOX = מחכה בתיבה; PUBLISH_COMPLETE = פורסם; FAILED
export async function draftStatus(storage, fetchFn, { page, publishId }, now) {
  const access = await token(storage, fetchFn, page, now);
  if (!access) return '';
  const data = await openJson(fetchFn, access, '/post/publish/status/fetch/', { publish_id: publishId });
  return String(data.status || '');
}
