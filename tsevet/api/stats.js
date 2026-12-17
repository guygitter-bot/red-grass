// 📊 מספרים אוטומטיים: יום ושבוע אחרי שפוסט מהדלת עלה (meta.js), צוות שואל את Meta כמה צפיות / לייקים / תגובות /
// שיתופים היו, ושולח לספריית התוכן (content_library, POST /team/stats). בלי AI ובלי עלות.
//
// הפוסט מקושר לסרטון בספרייה דרך sp.item (מזהה הפריט, מ-post.py --item). הזיהוי מול הספרייה: x-team-link –
// sha256 של "sifriya-link:" + המפתח של Claude (אותו חישוב ב-workflow של הספרייה), בלי סוד חדש.
//
//   stats:q    -> [{ id, phase: day1|week, at, tries }]
//   sp.stats   -> { day1: { at, ok, note } | { at, error }, week: ... }   (מוצג בכרטיס)
//
// כל תקלה כאן נשארת כאן: היא לא עוצרת פרסום. בלי ההרשאות לקריאת נתונים – נשמרת שגיאה ומנסים שוב עד 3 פעמים.
import { sha } from './auth.js';
import { graph } from './meta.js';

const DAY = 24 * 3600e3;
const PHASES = [['day1', DAY], ['week', 7 * DAY]];
const RETRY_MS = 2 * 3600e3;
const MAX_TRIES = 3;
export const ITEM_RE = /^[a-z0-9][a-z0-9-]{0,63}$/;
const LIB = (env) => String(env.LIBRARY_API || 'https://sifriyat-tochen-api.guygitter.workers.dev').replace(/\/$/, '');
export const linkKey = (env) => (env.ANTHROPIC_API_KEY ? sha(`sifriya-link:${env.ANTHROPIC_API_KEY}`) : null);

// פוסט שעלה (גם אם רק לחלק מהיעדים) ומקושר לסרטון – נכנס לתור של יום ושל שבוע
export async function queueStats(storage, p) {
  if (!p.item || p.statsQueued) return p;
  const published = Object.values(p.results || {}).some((r) => r.done && r.id);
  if (!published) return p;
  const base = p.doneAt || Date.now();
  const q = (await storage.get('stats:q')) || [];
  for (const [phase, ms] of PHASES) q.push({ id: p.id, phase, at: base + ms, tries: 0 });
  await storage.put('stats:q', q);
  return { ...p, statsQueued: true, doneAt: base };
}

// מה-alarm: מה שהגיע זמנו נבדק ונשלח. מחזיר את הזמן הבא (או null)
export async function runStats(t) {
  const { storage, env } = t;
  const q = (await storage.get('stats:q')) || [];
  if (!q.length) return null;
  const now = Date.now();
  const keep = [];
  for (const job of q) {
    if (job.at > now) {
      keep.push(job);
      continue;
    }
    const p = await storage.get(`sp:${job.id}`);
    if (!p?.item) continue;
    let result;
    try {
      result = await collect(t, p, job.phase);
    } catch (e) {
      result = { error: e.meta ? `Meta: ${e.message}` : String(e.message || 'תקלה') };
    }
    const tries = job.tries + 1;
    if (result.error && tries < MAX_TRIES) keep.push({ ...job, at: now + RETRY_MS, tries });
    const fresh = (await storage.get(`sp:${job.id}`)) || p;
    await storage.put(`sp:${job.id}`, { ...fresh, stats: { ...(fresh.stats || {}), [job.phase]: { at: now, ...result } } });
  }
  await storage.put('stats:q', keep);
  return keep.length ? Math.min(...keep.map((j) => j.at)) : null;
}

// שעת הפרסום לפי שעון ישראל
function israel(ms) {
  const s = new Date(ms).toLocaleString('sv-SE', { timeZone: 'Asia/Jerusalem' });
  return { posted: s.slice(0, 10), time: s.slice(11, 16) };
}

async function collect(t, p, phase) {
  const { storage, env } = t;
  const link = await linkKey(env);
  if (!link) return { error: 'אין חיבור לספריית התוכן' };
  const conn = await storage.get('meta:conn');
  const page = conn?.pages?.find((x) => x.id === p.page);
  if (!page) return { error: 'העמוד כבר לא מחובר' };
  const when = israel(p.doneAt || Date.now());
  const sent = [];
  const missing = [];
  for (const target of p.targets) {
    const r = p.results?.[target];
    if (!r?.done || !r.id) continue;
    const { counts, errors } = target === 'instagram' ? await igCounts(env, page.token, r.id) : await fbCounts(env, page, r.id);
    if (errors.length) missing.push(`${target}: ${errors.join(', ')}`);
    if (!Object.keys(counts).length) continue;
    const res = await (env.FETCH || fetch)(`${LIB(env)}/team/stats`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', 'x-team-link': link },
      body: JSON.stringify({ id: p.item, platform: target, phase, counts, ...when }),
    });
    if (!res.ok) {
      const data = await res.json().catch(() => ({}));
      return { error: `ספריית התוכן: ${data.error || res.status}` };
    }
    sent.push(`${target === 'instagram' ? 'אינסטגרם' : 'פייסבוק'}: ${counts.views ?? '?'} צפיות`);
  }
  if (!sent.length) return { error: missing.join(' · ').slice(0, 300) || 'Meta לא החזירה מספרים' };
  return { ok: true, note: sent.join(' · '), ...(missing.length ? { missing: missing.join(' · ').slice(0, 300) } : {}) };
}

const num = (v) => (Number.isFinite(Number(v)) && v !== null && v !== '' ? Number(v) : null);
const insightValue = (r) => num(r?.data?.[0]?.total_value?.value ?? r?.data?.[0]?.values?.[0]?.value);

// אינסטגרם: לייקים ותגובות מהפוסט עצמו; צפיות ושיתופים מ-insights (צריך instagram_manage_insights). כל מדד לבד –
// מדד שנדחה לא מפיל את השאר, ומספר שלא הגיע לא נרשם כ-0
async function igCounts(env, token, id) {
  const counts = {};
  const errors = [];
  try {
    const m = await graph(env, 'GET', `/${id}`, { fields: 'like_count,comments_count', access_token: token });
    if (num(m.like_count) !== null) counts.likes = num(m.like_count);
    if (num(m.comments_count) !== null) counts.comments = num(m.comments_count);
  } catch (e) {
    errors.push(`likes (${e.message})`);
  }
  for (const metric of ['views', 'shares']) {
    try {
      const v = insightValue(await graph(env, 'GET', `/${id}/insights`, { metric, access_token: token }));
      if (v !== null) counts[metric] = v;
      else errors.push(metric);
    } catch (e) {
      errors.push(`${metric} (${e.message})`);
    }
  }
  return { counts, errors };
}

// פייסבוק: לסרטון – צפיות מ-video_insights (read_insights), לייקים ותגובות מהסרטון, שיתופים מהפוסט שלו
async function fbCounts(env, page, id) {
  const token = page.token;
  const counts = {};
  const errors = [];
  let postId = id.includes('_') ? id : null;
  try {
    const fields = postId ? 'likes.summary(true).limit(0),comments.summary(true).limit(0),shares' : 'likes.summary(true).limit(0),comments.summary(true).limit(0),post_id';
    const v = await graph(env, 'GET', `/${id}`, { fields, access_token: token });
    if (num(v.likes?.summary?.total_count) !== null) counts.likes = num(v.likes.summary.total_count);
    if (num(v.comments?.summary?.total_count) !== null) counts.comments = num(v.comments.summary.total_count);
    if (postId) counts.shares = num(v.shares?.count) ?? 0;
    else if (v.post_id) postId = String(v.post_id).includes('_') ? String(v.post_id) : `${page.id}_${v.post_id}`;
  } catch (e) {
    errors.push(`likes (${e.message})`);
  }
  if (!id.includes('_')) {
    try {
      const v = insightValue(await graph(env, 'GET', `/${id}/video_insights`, { metric: 'total_video_views', access_token: token }));
      if (v !== null) counts.views = v;
      else errors.push('views');
    } catch (e) {
      errors.push(`views (${e.message})`);
    }
    if (postId) {
      try {
        const s = await graph(env, 'GET', `/${postId}`, { fields: 'shares', access_token: token });
        counts.shares = num(s.shares?.count) ?? 0;
      } catch (e) {
        errors.push(`shares (${e.message})`);
      }
    }
  }
  return { counts, errors };
}
