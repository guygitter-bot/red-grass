// פריצות בוקר (Opening Range Breakout): פונקציות טהורות, בלי רשת ובלי שעון.
// בהשראת trader-scanner מ-day-trader-skill (MIT), כתוב מחדש. צד לונג בלבד.
// טווח הפתיחה = ה-15 דקות הראשונות של המסחר (3 נרות של 5 דקות). פריצה = נר שהושלם אחרי הטווח וננעל מעל הגבוה של הטווח.
// שעת הפתיחה באה מ-Yahoo (meta.currentTradingPeriod) – לא קבועה בקוד. זה כלי סינון, לא ייעוץ השקעות.

export const BAR_SEC = 300;
export const DEFAULT_MINUTES = 15;
const r2 = (x) => Math.round(x * 100) / 100;

// יום המסחר (YYYY-MM-DD) לפי אזור הזמן של הבורסה
export const sessionDate = (session) => new Date((session.start + (session.gmtoffset || 0)) * 1000).toISOString().slice(0, 10);

// נר "הושלם" אם הסתיים עד עכשיו (Yahoo מחזיר גם את הנר שעדיין רץ)
const done = (t, nowSec) => t + BAR_SEC <= nowSec;

// נרות הטווח: חייבים להיות כולם, בדיוק בשעות הצפויות. אחרת null (מניה שלא נסחרה בכל נר – לא מתאימה)
function rangeOf(bars, session, minutes) {
  const n = Math.round(minutes / (BAR_SEC / 60));
  const range = [];
  for (let k = 0; k < n; k++) {
    const b = bars.find((x) => x.t === session.start + k * BAR_SEC);
    if (!b) return null;
    range.push(b);
  }
  return range;
}

// נרות של היום בלבד (בתוך שעות המסחר הרגילות), לפי הזמן
export function todaysBars(bars, session) {
  return bars
    .filter((b) => b && b.t >= session.start && b.t < session.end && Number.isFinite(b.c))
    .sort((a, b) => a.t - b.t);
}

// שלב 1 – לפי מחירי סגירה בלבד (spark): האם נר שהושלם אחרי הטווח נסגר לפחות בגובה הסגירה הגבוהה של הטווח.
// תנאי הכרחי לפריצה (הגבוה של הטווח ≥ כל סגירה בו), אז אפשר לסנן בזול ולאשר רק את המעטים.
// closes: [{t, c}] -> {score} או null
export function orbCandidate(closes, session, nowSec, minutes = DEFAULT_MINUTES) {
  const bars = todaysBars(closes, session);
  const range = rangeOf(bars, session, minutes);
  if (!range) return null;
  const top = Math.max(...range.map((b) => b.c));
  const after = bars.filter((b) => b.t >= session.start + minutes * 60 && done(b.t, nowSec));
  const hit = after.find((b) => b.c >= top);
  return hit ? { score: hit.c / top } : null;
}

// שלב 2 – נרות מלאים (גבוה / נמוך / נפח): הפריצה האמיתית.
// מחזיר null אם הטווח לא שלם; אחרת {orHigh, orLow, orMid, trigger|null, last, lastPct, volRatio}
export function orbAnalyze(candles, session, nowSec, minutes = DEFAULT_MINUTES) {
  const bars = todaysBars(candles, session);
  const range = rangeOf(bars, session, minutes);
  if (!range) return null;
  const orHigh = Math.max(...range.map((b) => b.h ?? b.c));
  const orLow = Math.min(...range.map((b) => b.l ?? b.c));
  const rangeEnd = session.start + minutes * 60;
  const after = bars.filter((b) => b.t >= rangeEnd);
  const hit = after.find((b) => done(b.t, nowSec) && b.c > orHigh);
  const last = bars.at(-1).c;
  const avgVol = range.reduce((s, b) => s + (b.v || 0), 0) / range.length;
  return {
    orHigh: r2(orHigh),
    orLow: r2(orLow),
    orMid: r2((orHigh + orLow) / 2),
    trigger: hit ? { time: hit.t + BAR_SEC, price: r2(hit.c), pct: r2((hit.c / orHigh - 1) * 100) } : null,
    last: r2(last),
    lastPct: r2((last / orHigh - 1) * 100),
    volRatio: hit && avgVol > 0 ? r2((hit.v || 0) / avgVol) : null,
  };
}

// תשובת spark של Yahoo -> { SYMBOL: [{t, c}] } (נרות בלי סגירה נזרקים)
export function parseSpark(doc) {
  const out = {};
  for (const item of doc?.spark?.result || []) {
    const r = item?.response?.[0];
    if (!item?.symbol || !r) continue;
    const ts = r.timestamp || [];
    const cl = r.indicators?.quote?.[0]?.close || [];
    out[String(item.symbol).toUpperCase()] = ts.map((t, i) => ({ t, c: cl[i] })).filter((b) => Number.isFinite(b.c));
  }
  return out;
}

// סמל אמריקאי רגיל: בלי סיומת בורסה, מדד, מטבע או קריפטו
export const isUsSymbol = (s) => /^[A-Z]{1,5}$/.test(String(s || ''));

// האם הטווח כבר נסגר והנר הראשון אחריו הושלם (מתי כדאי להתחיל לסרוק)
export const orbReady = (session, nowSec, minutes = DEFAULT_MINUTES) =>
  !!session && nowSec >= session.start + minutes * 60 + BAR_SEC && nowSec < session.end;
