// מתכנן עסקה: סטופ, יעד וכמה מניות לקנות. פונקציות טהורות (בלי רשת), כדי שאפשר לבדוק אותן
// הכול בסיסי: לא ייעוץ השקעות, רק חישוב של כמה מסתכנים לפני שקונים

// סטופ צמוד מדי (פחות מ-0.2% מהמחיר) נפגע מרעש רגיל של השוק – לא מאשרים אותו
export const MIN_STOP_PCT = 0.2;

const num = (x) => (typeof x === 'number' && Number.isFinite(x) ? x : null);

// עיגול מחיר: 2 ספרות, ו-4 כשהמחיר קטן מ-1
export function roundPrice(p) {
  if (num(p) == null) return null;
  const d = Math.abs(p) < 1 ? 4 : 2;
  return Math.round(p * 10 ** d) / 10 ** d;
}

// ATR – הטווח האמיתי הממוצע של n הנרות האחרונים ({h, l, c}). null כשאין מספיק נרות
export function atr(candles, n = 14) {
  if (!Array.isArray(candles) || candles.length < 3) return null;
  const trs = [];
  for (let i = 0; i < candles.length; i++) {
    const c = candles[i];
    if (num(c?.h) == null || num(c?.l) == null) continue;
    const prev = i > 0 ? candles[i - 1]?.c : null;
    trs.push(num(prev) == null ? c.h - c.l : Math.max(c.h - c.l, Math.abs(c.h - prev), Math.abs(c.l - prev)));
  }
  const use = trs.slice(-n);
  return use.length >= 2 ? use.reduce((a, b) => a + b, 0) / use.length : null;
}

// ברירות המחדל של הטופס (נשמרות ב-localStorage; שדה חסר מקבל ברירת מחדל)
export const DEFAULT_PLAN = {
  amount: 10000,
  maxLoss: 200,
  intraday: false,
  stopMode: 'atr', // atr | pct | price
  atrMult: 2,
  stopPct: 3,
  stopPrice: '',
  targetMode: 'r', // r | price
  targetR: 2,
  targetPrice: '',
  horizon: 20,
};

export function safePlan(raw) {
  const p = { ...DEFAULT_PLAN, ...(raw && typeof raw === 'object' ? raw : {}) };
  const clean = {
    amount: num(Number(p.amount)) > 0 ? Number(p.amount) : DEFAULT_PLAN.amount,
    maxLoss: num(Number(p.maxLoss)) > 0 ? Number(p.maxLoss) : DEFAULT_PLAN.maxLoss,
    intraday: p.intraday === true,
    stopMode: ['atr', 'pct', 'price'].includes(p.stopMode) ? p.stopMode : 'atr',
    atrMult: num(Number(p.atrMult)) > 0 ? Number(p.atrMult) : DEFAULT_PLAN.atrMult,
    stopPct: num(Number(p.stopPct)) > 0 ? Number(p.stopPct) : DEFAULT_PLAN.stopPct,
    stopPrice: p.stopPrice === '' || p.stopPrice == null ? '' : p.stopPrice,
    targetMode: p.targetMode === 'price' ? 'price' : 'r',
    targetR: num(Number(p.targetR)) > 0 ? Number(p.targetR) : DEFAULT_PLAN.targetR,
    targetPrice: p.targetPrice === '' || p.targetPrice == null ? '' : p.targetPrice,
    horizon: [5, 20, 60].includes(Number(p.horizon)) ? Number(p.horizon) : DEFAULT_PLAN.horizon,
  };
  return clean;
}

// התכנית: { entry, plan, atr } -> { ok, errors[], stop, target, riskPerShare, rr, shares, cost, lossAtStop, gainAtTarget, limitedBy }
export function planTrade({ entry, plan, atr: atrValue }) {
  const p = safePlan(plan);
  const errors = [];
  const out = { ok: false, errors, stop: null, target: null, riskPerShare: null, rr: null, shares: 0, cost: 0, lossAtStop: 0, gainAtTarget: 0, limitedBy: null, stopPct: null };
  if (!(num(entry) > 0)) {
    errors.push('אין מחיר עדכני למניה.');
    return out;
  }

  // סטופ
  let stop = null;
  if (p.stopMode === 'atr') {
    if (!(num(atrValue) > 0)) errors.push('אין מספיק היסטוריה לחישוב ATR. בחרו סטופ באחוזים או במחיר.');
    else stop = entry - atrValue * p.atrMult;
  } else if (p.stopMode === 'pct') {
    stop = entry * (1 - p.stopPct / 100);
  } else {
    stop = num(Number(p.stopPrice)) > 0 ? Number(p.stopPrice) : null;
    if (stop == null) errors.push('הזינו מחיר סטופ.');
  }
  if (stop != null) {
    stop = roundPrice(stop);
    if (stop <= 0) {
      errors.push('הסטופ יוצא אפס או שלילי – הקטינו את המכפיל או האחוז.');
      stop = null;
    } else if (stop >= entry) {
      errors.push('הסטופ חייב להיות מתחת למחיר הכניסה (זו קנייה).');
      stop = null;
    } else if (((entry - stop) / entry) * 100 < MIN_STOP_PCT) {
      errors.push('הסטופ צמוד מדי (פחות מ-0.2% מהמחיר) – רעש רגיל של השוק יפגע בו. הרחיקו אותו.');
      stop = null;
    }
  }
  if (stop == null) return out;
  const risk = entry - stop;

  // יעד
  let target = null;
  if (p.targetMode === 'r') target = entry + risk * p.targetR;
  else {
    target = num(Number(p.targetPrice)) > 0 ? Number(p.targetPrice) : null;
    if (target == null) errors.push('הזינו מחיר יעד.');
  }
  if (target != null) {
    target = roundPrice(target);
    if (target <= entry) {
      errors.push('היעד חייב להיות מעל מחיר הכניסה.');
      target = null;
    }
  }
  out.stop = stop;
  out.riskPerShare = risk;
  out.stopPct = (risk / entry) * 100;
  if (target == null) return out;
  out.target = target;
  out.rr = (target - entry) / risk;

  // כמות: המינימום בין מה שההפסד המקסימלי מאפשר לבין מה שהסכום מאפשר
  const byLoss = Math.floor(p.maxLoss / risk);
  const byAmount = Math.floor(p.amount / entry);
  const shares = Math.min(byLoss, byAmount);
  if (shares < 1) {
    errors.push(byLoss < 1
      ? 'ההפסד המקסימלי קטן מדי: אפילו מניה אחת תפסיד בסטופ יותר ממה שהגדרתם. הגדילו את ההפסד המקסימלי או קרבו את הסטופ.'
      : 'הסכום לא מספיק אפילו למניה אחת.');
    return out;
  }
  out.shares = shares;
  out.limitedBy = byLoss <= byAmount ? 'loss' : 'amount';
  out.cost = shares * entry;
  out.lossAtStop = shares * risk;
  out.gainAtTarget = shares * (target - entry);
  out.ok = true;
  return out;
}
