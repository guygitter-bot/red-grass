// הפיזיקה של הנסיעה – פונקציות טהורות בלי ציור, כדי שאפשר יהיה לבדוק שכל שלב ניתן לסיום.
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
  };
}

function crash(st, how) {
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
  const gas = Math.max(0, Math.min(1, input.gas || 0));
  const brake = Math.max(0, Math.min(1, input.brake || 0));
  st.v += (gas * 9 * (1 - (st.v / spec.top) ** 2) - brake * 17 - (gas ? 0 : 0.5 + st.v * 0.22)) * dt;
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
      if (st.lives <= 0) {
        st.phase = 'over';
        st.events.push('over');
      } else respawn(st, track);
    }
    return st;
  }
  const { spec } = track;
  const past = st.s > track.finish;
  st.shield = Math.max(0, st.shield - dt);
  const before = sample(track, st.s);
  if (past) st.v -= st.v * Math.min(1, dt * 1.6);
  else throttle(st, before, spec, input, dt);

  // היגוי: האצבע מזיזה את היעד, והעיקול דוחף אותו החוצה
  st.target += (input.move || 0) + (input.dir || 0) * STEER * Math.min(1, st.v / 3) * dt;
  if (input.push) {
    // מכונית אחרת הודפת, אבל אף פעם לא מעבר לשפה
    const half = Math.max(0, before.w / 2 - CAR_HALF);
    const to = st.target + input.push * dt;
    if (Math.abs(to) < half || Math.abs(to) < Math.abs(st.target)) st.target = to;
  }
  if (!st.air) st.target -= before.k * slide(st.v, spec) * dt;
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
    if (st.coins.has(i) || Math.abs(c.s - st.s) > 0.6) return;
    if (Math.abs(c.d - st.d) < 0.62 && Math.abs(p.y + c.up + 0.35 - (st.y + 0.3)) < 0.95) {
      st.coins.add(i);
      st.events.push('coin');
    }
  });
  if (!st.shield && !past) {
    for (const o of track.obstacles) {
      if (Math.abs(o.s - st.s) > o.r + 0.32) continue;
      const od = o.type === 'ball' ? ballOffset(o, st.time) : o.d;
      if (Math.abs(od - st.d) < o.r + CAR_HALF - 0.08 && st.y < p.y + o.r * 1.6) {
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
  if (track.obstacles.some((o) => o.s > st.s - 1 && o.s < st.s + 10)) want = Math.min(want, spec.speed);
  return want;
}

/** נהג אוטומטי – למסך הבית ולבדיקות: שומר על האמצע, אוסף מטבעות ועוקף מכשולים.
    pace: מהירות יחסית לשיוט, או 'fast' = גז מלא ובלימה לפני עיקולים ומכשולים */
export function autopilot(st, track, dt = 1 / 60, pace = 1) {
  let goal = 0;
  const coin = track.coins.find((c, i) => !st.coins.has(i) && c.s > st.s + 0.8 && c.s < st.s + 5);
  if (coin) goal = coin.d;
  for (const o of track.obstacles) {
    const away = o.s - st.s;
    if (away < -0.9 || away > 6) continue;
    const eta = Math.max(0, away) / Math.max(4, st.v);
    const od = o.type === 'ball' ? ballOffset(o, st.time + eta) : o.d;
    if (Math.abs(goal - od) < o.r + 0.75) {
      const half = sample(track, o.s).w / 2 - 0.2;
      goal = od > 0 ? Math.max(-half, od - o.r - 0.78) : Math.min(half, od + o.r + 0.78);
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
