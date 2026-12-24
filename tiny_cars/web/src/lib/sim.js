// הפיזיקה של הנסיעה – פונקציות טהורות בלי ציור, כדי שאפשר יהיה לבדוק שכל שלב ניתן לסיום.
import { ballOffset, GRAVITY, sample } from './track.js';

export const LIVES = 3;
const CAR_HALF = 0.3;
const SIDE_SPEED = 6.5;

export function newRun(track) {
  const p = sample(track, 2);
  return {
    s: 2, d: 0, target: 0, y: p.y, vy: 0, v: 0, side: 0, air: false, time: 0,
    lives: LIVES, coins: new Set(), falls: 0, phase: 'drive', wait: 0, shield: 0, events: [],
  };
}

function crash(st, how) {
  st.phase = 'crash';
  st.how = how;
  st.wait = how === 'fall' ? 1.05 : 0.95;
  st.falls += 1;
  st.lives -= 1;
  st.events.push(how);
}

function respawn(st, track) {
  let s = 2;
  for (const p of track.safe) if (p <= st.s - 0.5) s = Math.max(s, p + 0.5);
  const p = sample(track, s);
  Object.assign(st, { s, d: 0, target: 0, y: p.y, vy: 0, v: 0, side: 0, air: false, phase: 'drive', shield: 1.6, how: null });
  st.events.push('respawn');
}

/** צעד אחד. input: { move: תזוזה הצידה שהאצבע ביקשה (ביחידות מסלול), dir: -1/0/1 מהמקלדת } */
export function step(st, track, input, dt) {
  st.time += dt;
  if (st.phase === 'over' || st.phase === 'done') return st;
  if (st.phase === 'crash') {
    st.wait -= dt;
    st.vy -= GRAVITY * dt;
    st.y += st.vy * dt;
    st.s += st.v * dt * (st.how === 'fall' ? 0.55 : 0);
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
  st.v += ((past ? 0 : spec.speed) - st.v) * Math.min(1, dt * (past ? 1.6 : 3.2));
  const before = sample(track, st.s);

  // היגוי: האצבע מזיזה את היעד, והעיקול דוחף אותו החוצה
  st.target += (input.move || 0) + (input.dir || 0) * 5.2 * dt;
  if (!st.air) st.target -= before.k * st.v * st.v * spec.drift * 2 * dt;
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
        crash(st, 'hit');
        st.vy = 3.4;
        st.side = (st.d - od) * 3;
        return st;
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

/** נהג אוטומטי – למסך הבית ולבדיקות: שומר על האמצע, אוסף מטבעות ועוקף מכשולים */
export function autopilot(st, track, dt = 1 / 60) {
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
  return { move: Math.max(-max, Math.min(max, goal - st.target)), dir: 0 };
}
