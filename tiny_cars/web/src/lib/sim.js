// הפיזיקה של הנסיעה – פונקציות טהורות בלי ציור, כדי שאפשר יהיה לבדוק שכל שלב ניתן לסיום.
import { GIFT_STARS, ITEMS, MAX_GIFTS, pickGift, TIME } from './items.js';
import { ballOffset, GRAVITY, sample } from './track.js';

export const LIVES = 5;
const CAR_HALF = 0.3;
const SIDE_SPEED = 6.5;
const GRIP = 0.8; // עד 80% ממהירות השיוט העיקול לא דוחף החוצה; מעל זה – יותר ויותר
const STEER = 5.8; // כמה מהר ההגה מזיז הצידה

/** race = מרוץ: אין סוף ללבבות, נפילה רק עולה בזמן */
export function newRun(track, { race = false, s = 2, d = 0 } = {}) {
  const p = sample(track, s);
  return {
    s, d, target: d, y: p.y, vy: 0, v: 0, side: 0, air: false, time: 0,
    race, lives: LIVES, coins: new Set(), falls: 0, bumps: 0, phase: 'drive', wait: 0, shield: 0, events: [],
    fx: {}, taken: new Set(), smashed: new Set(), traps: [], meter: 0, gifts: [], dice: (Math.random() * 2 ** 31) | 0,
  };
}

const on = (st, k) => st.fx[k] > 0;
function luck(st) {
  st.dice = (Math.imul(st.dice, 48271) + 11) & 0x7fffffff;
  return (st.dice >> 8) / 2 ** 23;
}

/** משהו טוב או רע קורה למכונית. מחזיר false אם הבועה הגנה */
export function affect(st, kind) {
  const { fx } = st;
  if (['lemon', 'peel', 'ink', 'zap'].includes(kind)) {
    if (on(st, 'bubble') || (on(st, 'giant') && kind !== 'zap')) {
      st.events.push('block');
      return false;
    }
    if (kind === 'ink') fx.ink = TIME.ink;
    else if (kind === 'peel') {
      fx.flip = TIME.flip;
      fx.turbo = 0;
      if (!st.air) st.v *= 0.45; // באוויר לא מאטים, אחרת לא מגיעים לצד השני
    } else {
      fx.tiny = TIME.tiny;
      fx.giant = 0;
      fx.turbo = 0;
    }
  } else if (kind === 'chili') {
    fx.turbo = TIME.turbo;
  } else if (kind === 'donut') {
    fx.giant = TIME.giant;
    fx.tiny = 0;
  } else if (kind === 'bubble') {
    fx.bubble = TIME.bubble;
    fx.tiny = 0;
    fx.ink = 0;
  } else if (kind === 'magnet') fx.magnet = TIME.magnet;
  else if (kind === 'heart') st.lives = Math.min(LIVES, st.lives + 1);
  st.events.push(kind);
  return true;
}

function addGift(st, input) {
  if (st.gifts.length >= MAX_GIFTS) return false;
  st.gifts.push(pickGift(luck(st), { race: st.race, rank: input.rank ?? 0, lives: st.lives, full: LIVES }));
  st.events.push('gift');
  return true;
}

/** לחיצה על כפתור המתנה. מחזיר מה הופעל; מה שמכוון ליריבים (ברק, דיו, קליפה) נשלח דרך השרת */
export function useGift(st) {
  if (st.phase !== 'drive' || !st.gifts.length) return null;
  const kind = st.gifts.shift();
  if (!ITEMS[kind].rude && kind !== 'peel') affect(st, kind);
  return kind;
}

/** כמה גדולה המכונית עכשיו */
export const sizeOf = (giant, tiny) => (giant ? 1.65 : tiny ? 0.55 : 1);

function crash(st, how) {
  // בועה מצילה מנפילה אחת: חוזרים מיד למסלול בלי לאבד לב
  if (on(st, 'bubble')) {
    st.fx.bubble = 0;
    st.phase = 'crash';
    st.how = how;
    st.wait = 0.35;
    st.saved = true;
    st.events.push('save');
    return;
  }
  Object.assign(st.fx, { turbo: 0, giant: 0 });
  st.phase = 'crash';
  st.how = how;
  st.wait = 1.05;
  st.falls += 1;
  if (!st.race) st.lives -= 1;
  st.events.push(how);
}

function respawn(st, track) {
  let s = 2;
  for (const p of track.safe) if (p <= st.s - 0.5) s = Math.max(s, p + 0.5);
  const p = sample(track, s);
  Object.assign(st, { s, d: 0, target: 0, y: p.y, vy: 0, v: 0, side: 0, air: false, phase: 'drive', shield: 1.6, how: null });
  st.events.push('respawn');
}

// גז מאיץ (פחות ופחות ככל שמתקרבים למהירות הגבוהה), בלם עוצר, ובלי שניהם מאטים לאט.
// הצבע על המקפצה נותן דחיפה, כדי שגם מי שהגיע לאט יעבור את הרווח
function slide(v, spec) {
  return Math.max(0, v * v - (spec.speed * GRIP) ** 2) * spec.drift;
}

function throttle(st, p, spec, input, dt) {
  if (st.air) return;
  const top = spec.top * (on(st, 'tiny') ? 0.5 : 1);
  const gas = Math.max(0, Math.min(1, input.gas || 0));
  const brake = Math.max(0, Math.min(1, input.brake || 0));
  st.v += (gas * 9 * (1 - (st.v / top) ** 2) - brake * 17 - (gas ? 0 : 0.5 + st.v * 0.22)) * dt;
  if (on(st, 'turbo') && !brake) st.v += (spec.top * 1.12 - st.v) * Math.min(1, dt * 4);
  if (p.paint && p.slope > 0.1 && st.v < spec.speed) st.v = Math.min(spec.speed, Math.max(2, st.v) + 60 * dt);
  st.v = Math.max(0, st.v);
}

/** צעד אחד. input: { gas, brake: 0..1, dir: הגה -1..1, move: תזוזה ישירה הצידה (הנהג האוטומטי),
    push: דחיפה ממכונית אחרת במרוץ } */
export function step(st, track, input, dt) {
  st.time += dt;
  if (st.phase === 'over' || st.phase === 'done') return st;
  if (st.phase === 'crash') {
    st.wait -= dt;
    st.vy -= GRAVITY * dt;
    st.y += st.vy * dt;
    st.s += st.v * dt * 0.55;
    st.d += st.side * dt * 0.7;
    if (st.wait <= 0) {
      if (st.saved) {
        // הבועה מחזירה אותנו בלי לעצור לגמרי
        st.saved = false;
        respawn(st, track);
        st.v = track.spec.speed * 0.6;
      } else if (st.lives <= 0) {
        st.phase = 'over';
        st.events.push('over');
      } else respawn(st, track);
    }
    return st;
  }
  const { spec } = track;
  const past = st.s > track.finish;
  st.shield = Math.max(0, st.shield - dt);
  for (const k in st.fx) st.fx[k] = Math.max(0, st.fx[k] - dt);
  const flip = on(st, 'flip');
  const before = sample(track, st.s);
  if (past) st.v -= st.v * Math.min(1, dt * 1.6);
  else throttle(st, before, spec, input, dt);

  // היגוי: האצבע מזיזה את היעד, והעיקול דוחף אותו החוצה
  if (flip) st.target -= st.target * Math.min(1, dt * 1.5); // מחליקים, אבל לא החוצה
  else st.target += (input.move || 0) + (input.dir || 0) * STEER * Math.min(1, st.v / 3) * dt;
  if (input.push) {
    // מכונית אחרת הודפת, אבל אף פעם לא מעבר לשפה
    const half = Math.max(0, before.w / 2 - CAR_HALF);
    const to = st.target + input.push * dt;
    if (Math.abs(to) < half || Math.abs(to) < Math.abs(st.target)) st.target = to;
  }
  // בטורבו הצמיגים נדבקים, אחרת כל עיקול היה סוף
  if (!st.air && !flip) st.target -= before.k * slide(on(st, 'turbo') ? Math.min(st.v, spec.speed) : st.v, spec) * dt;
  const lim = before.w / 2 + 1.1;
  st.target = Math.max(-lim, Math.min(lim, st.target));
  const want = Math.max(-SIDE_SPEED, Math.min(SIDE_SPEED, (st.target - st.d) * 11));
  st.side += (want - st.side) * Math.min(1, dt * 18);
  st.d += st.side * dt;
  st.s += st.v * dt;

  const p = sample(track, st.s);
  const over = Math.abs(st.d) <= p.w / 2 + 0.06 && p.solid;
  // גובה: דבוקים לקרש, עפים ממקפצות, נופלים כשאין קרש
  if (!st.air) {
    const free = st.y + st.vy * dt - 0.5 * GRAVITY * dt * dt;
    if (!over || p.y < free - 0.05) {
      st.air = true;
      st.airTime = 0;
      // עוזבים את המקפצה תמיד במהירות שמספיקה לרווח, גם אם משהו האט אותנו ברגע האחרון
      if (before.paint && before.slope > 0.1 && st.v < spec.speed) {
        st.v = spec.speed;
        st.vy = before.slope * st.v;
      }
      // טורבו מהיר יותר, אבל לא מעיף רחוק יותר מגז מלא
      if (st.v > spec.top) st.vy *= (spec.top / st.v) ** 2;
      if (over || Math.abs(st.d) <= p.w / 2) st.events.push('jump');
    } else {
      st.y = p.y;
      st.vy = Math.max(-3, Math.min(5, p.slope * st.v));
    }
  }
  if (st.air) {
    st.airTime += dt;
    st.vy -= GRAVITY * dt;
    st.y += st.vy * dt;
    if (over && st.y <= p.y && st.y > p.y - 0.55 && st.vy <= p.slope * st.v + 0.01) {
      if (st.airTime > 0.25) st.events.push('land');
      st.air = false;
      st.y = p.y;
      st.vy = Math.max(-3, Math.min(5, p.slope * st.v));
    } else if (st.y < p.y - 0.6) {
      crash(st, 'fall');
      return st;
    }
  }

  track.coins.forEach((c, i) => {
    const far = c.s - st.s;
    if (st.coins.has(i) || Math.abs(far) > 2.4) return;
    const pull = on(st, 'magnet');
    if (pull || (Math.abs(far) <= 0.6 && Math.abs(c.d - st.d) < 0.62 && Math.abs(p.y + c.up + 0.35 - (st.y + 0.3)) < 0.95)) {
      st.coins.add(i);
      st.events.push('coin');
      // כל כמה כוכבים – מתנה. כשהידיים מלאות המד מחכה
      st.meter = Math.min(GIFT_STARS, st.meter + 1);
    }
  });
  if (st.meter >= GIFT_STARS && addGift(st, input)) st.meter = 0;
  // הפתעות על המסלול
  const size = sizeOf(on(st, 'giant'), on(st, 'tiny'));
  if (!past && st.y < p.y + 0.9) {
    track.items.forEach((o, i) => {
      if (st.taken.has(i) || Math.abs(o.s - st.s) > 0.55) return;
      if (Math.abs(o.d - st.d) > (ITEMS[o.kind].good ? 0.68 : 0.42)) return;
      st.taken.add(i);
      if (o.kind === 'box') {
        if (!addGift(st, input)) affect(st, 'chili'); // אין מקום? הקופסה נפתחת מיד
      } else if (!st.shield || ITEMS[o.kind].good) affect(st, o.kind);
    });
    // קליפות שיריבים השאירו
    st.traps = st.traps.filter((o) => {
      if (o.s < st.s - 30) return false;
      if (st.time < (o.from || 0) || Math.abs(o.s - st.s) > 0.45 || Math.abs(o.d - st.d) > 0.42) return true;
      if (!st.shield) affect(st, 'peel');
      return false;
    });
  }
  if (!st.shield && !past) {
    for (const o of track.obstacles) {
      if (st.smashed.has(o) || Math.abs(o.s - st.s) > o.r + 0.32) continue;
      const od = o.type === 'ball' ? ballOffset(o, st.time) : o.d;
      if (Math.abs(od - st.d) < o.r + CAR_HALF * size - 0.08 && st.y < p.y + o.r * 1.6) {
        if (on(st, 'giant') || on(st, 'bubble')) {
          // ענק או מוגן: המכשול עף, ולא אנחנו
          st.smashed.add(o);
          st.events.push('smash');
          continue;
        }
        // התנגשות לא עולה בלב: מאבדים מהירות ונהדפים קצת הצידה
        st.v *= 0.25;
        const half = Math.max(0, p.w / 2 - CAR_HALF);
        st.target = Math.max(-half, Math.min(half, st.d + (st.d >= od ? 0.5 : -0.5)));
        st.shield = 1.3;
        st.bumps += 1;
        st.events.push('hit');
        break;
      }
    }
  }
  if (past && st.v < 1.2) {
    st.phase = 'done';
    st.events.push('done');
  } else if (past && !st.crossed) {
    st.crossed = true;
    st.events.push('finish');
  }
  return st;
}

/** כוכבים: 1 על סיום, 1 על בלי נפילות, 1 על 70% מהמטבעות */
export function starsFor(st, track) {
  if (st.phase !== 'done') return 0;
  return 1 + (st.falls === 0 ? 1 : 0) + (st.coins.size >= track.coins.length * 0.7 ? 1 : 0);
}

function fastPace(st, track) {
  const { spec } = track;
  let want = spec.top;
  for (let a = 0; a < 9; a += 1) {
    const k = Math.abs(sample(track, st.s + a).k);
    if (k > 0.01) want = Math.min(want, Math.sqrt(4.2 / (k * spec.drift) + (spec.speed * GRIP) ** 2));
  }
  if (track.avoid.some((o) => o.s > st.s - 1 && o.s < st.s + 10)) want = Math.min(want, spec.speed);
  return want;
}

/** נהג אוטומטי – למסך הבית ולבדיקות: שומר על האמצע, אוסף מטבעות ועוקף מכשולים.
    pace: מהירות יחסית לשיוט, או 'fast' = גז מלא ובלימה לפני עיקולים ומכשולים */
export function autopilot(st, track, dt = 1 / 60, pace = 1) {
  let goal = 0;
  const coin = track.coins.find((c, i) => !st.coins.has(i) && c.s > st.s + 0.8 && c.s < st.s + 5);
  if (coin) goal = coin.d;
  for (const o of track.avoid) {
    const away = o.s - st.s;
    if (away < -0.9 || away > 6) continue;
    const eta = Math.max(0, away) / Math.max(4, st.v);
    const od = o.type === 'ball' ? ballOffset(o, st.time + eta) : o.d;
    const r = o.r ?? 0.12; // הפתעה רעה
    if (Math.abs(goal - od) < r + 0.75) {
      const half = sample(track, o.s).w / 2 - 0.2;
      goal = od > 0 ? Math.max(-half, od - r - 0.78) : Math.min(half, od + r + 0.78);
    }
    break; // קודם עוקפים את הקרוב, אחר כך חושבים על הבא
  }
  const p = sample(track, st.s + 1);
  const half = p.w / 2 - 0.32;
  goal = Math.max(-half, Math.min(half, goal));
  const max = 5.4 * dt;
  const want = pace === 'fast' ? fastPace(st, track) : track.spec.speed * pace;
  const lack = want - st.v;
  return { move: Math.max(-max, Math.min(max, goal - st.target)), dir: 0, gas: Math.max(0, Math.min(1, 0.4 + lack * 2)), brake: lack < -0.5 ? 1 : 0 };
}
