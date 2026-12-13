// "מכונת הזמן": הדמיה סטטיסטית של עסקה לפי תנועות אמיתיות מהעבר (בסגנון day-trader-skill, MIT).
// 10,000 מסלולים: בכל צעד שולפים נר שלם מהעבר (גבוה, נמוך וסגירה ביחד) ומפעילים אותו על המחיר.
// פונקציות טהורות בלי רשת ובלי Math.random (זרע קבוע, כדי שהתוצאה תהיה אותה תוצאה ואפשר לבדוק).
// זו לא תחזית ולא ייעוץ השקעות: רק "מה היה קורה לפי העבר".

export const RUNS = 10000;
export const SEED = 19;
export const HIST_BINS = 24;
// ההפרש (באחוזי הסתברות) שמתחתיו קוראים לזה "הטלת מטבע", ומעליו "נוטה חזק"
export const COIN_FLIP = 0.07;
export const STRONG = 0.15;
const MIN_HISTORY_HITS = 15;
// בתוך היום: מסלול של נר בודד נשלף מנרות בסלוט הזה או שניים לידו (כמו בכלי המקורי)
const SLOT_WINDOW = 2;

// מחולל מספרים אקראיים עם זרע (mulberry32): אותו זרע = אותה סדרה
export function mulberry32(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) >>> 0;
    let t = a;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const ok = (c) => c && [c.h, c.l, c.c].every((x) => Number.isFinite(x) && x > 0);

// ---------- ימי מסחר ----------

// נרות יומיים -> מאגר תנועות יחסיות [h/סגירה קודמת, l/סגירה קודמת, c/סגירה קודמת]
export function buildDailyPool(candles) {
  const pool = [];
  for (let i = 1; i < (candles?.length || 0); i++) {
    const pc = candles[i - 1]?.c;
    const c = candles[i];
    if (!ok(c) || !(pc > 0)) continue;
    pool.push([c.h / pc, c.l / pc, c.c / pc]);
  }
  return pool;
}

// ---------- בתוך היום ----------

// נרות של 5 דקות -> ימי מסחר [{ date, bars }] לפי תאריך UTC (מספיק לבורסות שלא חוצות חצות UTC)
export function splitSessions(candles) {
  const map = new Map();
  for (const c of candles || []) {
    if (!ok(c) || !Number.isFinite(c.t)) continue;
    const date = new Date(c.t * 1000).toISOString().slice(0, 10);
    if (!map.has(date)) map.set(date, []);
    map.get(date).push(c);
  }
  return [...map.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1)).map(([date, bars]) => ({ date, bars: bars.sort((a, b) => a.t - b.t) }));
}

// אורך יום מלא = האורך הנפוץ ביותר (למשל 78 נרות בוול סטריט)
export function fullSessionLength(sessions) {
  const counts = new Map();
  for (const s of sessions) counts.set(s.bars.length, (counts.get(s.bars.length) || 0) + 1);
  let best = 0;
  let len = 0;
  for (const [l, n] of counts) if (n > best || (n === best && l > len)) {
    best = n;
    len = l;
  }
  return len;
}

// הקשר להדמיה בתוך היום: אילו ימים מלאים בעבר, ומאיזה סלוט מתחילים
// כשהשוק פתוח (היום חלקי וטרי) מתחילים מהנר האחרון; אחרת מפתיחת היום (סלוט 0)
export function intradayContext(candles, nowSec = Math.floor(Date.now() / 1000)) {
  const sessions = splitSessions(candles);
  const full = fullSessionLength(sessions);
  if (sessions.length < 2 || full < 8) return null;
  const last = sessions[sessions.length - 1];
  const live = last.bars.length < full && nowSec - last.bars[last.bars.length - 1].t < 2 * 3600;
  const past = sessions.filter((s, i) => s.bars.length === full && !(live && i === sessions.length - 1));
  if (past.length < 5) return null;
  return { past, full, k: live ? last.bars.length - 1 : 0, live, slotsLeft: full - 1 - (live ? last.bars.length - 1 : 0) };
}

// מאגר לכל סלוט: pools[i] = תנועות הנר ה-i בכל הימים בעבר, יחסית לסגירת הנר שלפניו
export function buildSlotPools(past, full) {
  const pools = Array.from({ length: full }, () => []);
  for (const s of past) {
    for (let i = 1; i < full; i++) {
      const pc = s.bars[i - 1].c;
      const b = s.bars[i];
      pools[i].push([b.h / pc, b.l / pc, b.c / pc]);
    }
  }
  return pools;
}

// ---------- ההדמיה ----------

// steps: כמה צעדים; poolAt(step, rand) -> מאגר לצעד (יומי: אותו מאגר, בתוך היום: הסלוט)
// stop < entry < target (קנייה). נר שנוגע גם בסטופ וגם ביעד נחשב סטופ (שמרני)
export function simulate({ entry, stop, target, steps, poolAt, runs = RUNS, seed = SEED }) {
  const risk = entry - stop;
  const rTarget = (target - entry) / risk;
  const rand = mulberry32(seed);
  let nT = 0;
  let nS = 0;
  let nO = 0;
  let sumR = 0;
  const finals = new Float64Array(runs);
  for (let n = 0; n < runs; n++) {
    let p = entry;
    let outcome = 0; // 0 פתוח, 1 יעד, 2 סטופ
    for (let i = 0; i < steps; i++) {
      const pool = poolAt(i, rand);
      const m = pool[Math.floor(rand() * pool.length)];
      if (outcome === 0) {
        if (p * m[1] <= stop) outcome = 2;
        else if (p * m[0] >= target) outcome = 1;
      }
      p *= m[2];
    }
    finals[n] = p;
    if (outcome === 1) {
      nT++;
      sumR += rTarget;
    } else if (outcome === 2) {
      nS++;
      sumR -= 1;
    } else {
      nO++;
      sumR += (p - entry) / risk;
    }
  }
  const sorted = Float64Array.from(finals).sort();
  const at = (q) => sorted[Math.min(runs - 1, Math.floor(q * runs))];
  return { runs, seed, steps, rTarget, pTarget: nT / runs, pStop: nS / runs, pOpen: nO / runs, avgR: sumR / runs, median: at(0.5), p5: at(0.05), p95: at(0.95), hist: histogram(sorted, runs) };
}

// היסטוגרמה של המחירים בסוף התקופה (מאחוזון 1 עד 99)
export function histogram(sorted, runs = sorted.length) {
  const lo = sorted[Math.floor(0.01 * runs)];
  const hi = sorted[Math.min(runs - 1, Math.floor(0.99 * runs))];
  const bins = new Array(HIST_BINS).fill(0);
  const w = (hi - lo) / HIST_BINS;
  for (const v of sorted) {
    if (v < lo || v > hi) continue;
    const b = w > 0 ? Math.min(HIST_BINS - 1, Math.floor((v - lo) / w)) : 0;
    bins[b]++;
  }
  return { lo, hi, bins };
}

// ---------- ההיסטוריה האמיתית ----------

// עוברים בנר-נר על חלון אמיתי; מחזיר 'target' | 'stop' | 'open' ואת התוצאה ב-R
function walk(bars, from, to, entry, stop, target) {
  const risk = entry - stop;
  for (let i = from; i <= to; i++) {
    const b = bars[i];
    if (b.l <= stop) return { out: 'stop', r: -1 };
    if (b.h >= target) return { out: 'target', r: (target - entry) / risk };
  }
  return { out: 'open', r: (bars[to].c - entry) / risk };
}

function tally(results) {
  const n = results.length;
  const cnt = { target: 0, stop: 0, open: 0 };
  let sumR = 0;
  for (const r of results) {
    cnt[r.out]++;
    sumR += r.r;
  }
  return { n, target: cnt.target, stop: cnt.stop, open: cnt.open, avgR: n ? sumR / n : 0 };
}

// יומי: כל יום בעבר כנקודת כניסה, עם אותם מרחקי סטופ ויעד באחוזים, ל-horizon ימים קדימה
export function historyDaily(candles, { stopPct, targetPct, horizon }) {
  const c = (candles || []).filter(ok);
  const results = [];
  for (let i = 0; i + horizon < c.length; i++) {
    const entry = c[i].c;
    results.push(walk(c, i + 1, i + horizon, entry, entry * (1 - stopPct), entry * (1 + targetPct)));
  }
  return tally(results);
}

// בתוך היום: כל יום מלא בעבר, מאותו סלוט k ועד הסגירה (הכניסה בסגירת הנר k)
export function historyIntraday(past, full, k, { stopPct, targetPct }) {
  const results = [];
  for (const s of past) {
    if (k >= full - 1) continue;
    const entry = s.bars[k].c;
    results.push(walk(s.bars, k + 1, full - 1, entry, entry * (1 - stopPct), entry * (1 + targetPct)));
  }
  return tally(results);
}

// ---------- מסקנה במילים ----------

// ההטיה: חלקו של היעד מתוך המקרים שנגעו באחד הצדדים, פחות נקודת האיזון של היחס סיכוי-סיכון
export function lean(pTarget, pStop, rTarget) {
  if (!(pTarget + pStop > 0)) return null;
  const share = pTarget / (pTarget + pStop);
  const even = 1 / (1 + rTarget);
  return { share, even, gap: share - even };
}

function head(gap, rTarget) {
  const abs = Math.abs(gap);
  if (abs < COIN_FLIP) return Math.abs(rTarget - 1) < 0.005 ? 'קרוב להטלת מטבע' : 'קרוב לאיזון';
  if (abs < STRONG) return gap > 0 ? 'נוטה לכיוון היעד' : 'נוטה לכיוון הסטופ';
  return gap > 0 ? 'נוטה חזק לכיוון היעד' : 'נוטה חזק לכיוון הסטופ';
}

// שורה אחת על ההדמיה
export function verdictSim(mc) {
  const l = lean(mc.pTarget, mc.pStop, mc.rTarget);
  if (!l) return 'כמעט אף מסלול לא הגיע לסטופ או ליעד: המחיר בסוף התקופה הוא שמחליט.';
  const base = `${head(l.gap, mc.rTarget)}: לפי תנועות העבר, היעד קודם ב-${Math.round(mc.pTarget * 100)}% מהמסלולים והסטופ קודם ב-${Math.round(mc.pStop * 100)}%.`;
  return mc.pOpen > 0.5 ? `${base} רוב המסלולים לא הגיעו לאף אחד מהם עד הסוף.` : base;
}

// שורה אחת על ההיסטוריה האמיתית
export function verdictHistory(h, rTarget) {
  if (!h || h.n === 0) return 'אין מספיק היסטוריה לבדיקה.';
  const hits = h.target + h.stop;
  if (hits < MIN_HISTORY_HITS) return 'מעט מדי מקרים בהיסטוריה הגיעו לסטופ או ליעד, אז אי אפשר ללמוד מהם הרבה.';
  const l = lean(h.target / h.n, h.stop / h.n, rTarget);
  if (Math.abs(l.gap) < COIN_FLIP) return 'בהיסטוריה האמיתית הכללים האלה היו בערך באיזון.';
  return l.gap > 0 ? 'בהיסטוריה האמיתית הכללים האלה עבדו לטובתך.' : 'בהיסטוריה האמיתית הכללים האלה עבדו נגדך.';
}

// ---------- הכול ביחד ----------

// הפעלה מלאה. mode: 'daily' (candles יומיים, horizon ימים) או 'intraday' (candles של 5 דקות).
// מחזיר { ok, error?, sim, history, verdict: { sim, history }, steps, ... }
export function runTimeMachine({ mode, candles, entry, stop, target, horizon = 20, runs = RUNS, seed = SEED, nowSec }) {
  if (!(stop < entry && entry < target)) return { ok: false, error: 'צריך סטופ מתחת למחיר ויעד מעליו.' };
  const stopPct = (entry - stop) / entry;
  const targetPct = (target - entry) / entry;
  let sim;
  let history;
  let steps;
  let info = {};
  if (mode === 'intraday') {
    const ctx = intradayContext(candles, nowSec);
    if (!ctx) return { ok: false, error: 'אין מספיק נתוני 5 דקות לימים קודמים (צריך לפחות 5 ימי מסחר מלאים).' };
    if (ctx.slotsLeft < 1) return { ok: false, error: 'נשארו פחות מדי נרות עד הסגירה.' };
    const pools = buildSlotPools(ctx.past, ctx.full);
    steps = ctx.slotsLeft;
    const poolAt = (i, rand) => {
      const slot = ctx.k + 1 + i;
      const j = Math.min(ctx.full - 1, Math.max(1, slot + Math.floor(rand() * (2 * SLOT_WINDOW + 1)) - SLOT_WINDOW));
      return pools[j];
    };
    sim = simulate({ entry, stop, target, steps, poolAt, runs, seed });
    history = historyIntraday(ctx.past, ctx.full, ctx.k, { stopPct, targetPct });
    info = { live: ctx.live, sessions: ctx.past.length, slotsLeft: ctx.slotsLeft };
  } else {
    const pool = buildDailyPool(candles);
    if (pool.length < 60) return { ok: false, error: 'אין מספיק היסטוריה יומית (צריך לפחות כ-60 ימי מסחר).' };
    steps = horizon;
    sim = simulate({ entry, stop, target, steps, poolAt: () => pool, runs, seed });
    history = historyDaily(candles, { stopPct, targetPct, horizon });
    info = { days: pool.length };
  }
  return { ok: true, mode, steps, info, sim, history, verdict: { sim: verdictSim(sim), history: verdictHistory(history, sim.rTarget) } };
}
