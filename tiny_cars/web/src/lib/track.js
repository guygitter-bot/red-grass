// בניית מסלול: רשימת קטעים (ישר, עיקול, מקפצה, גלילה...) שנדגמת לנקודות כל STEP יחידות.
// לכל נקודה: מקום בעולם (x,y,z), כיוון h, רוחב w, עקמומיות k, האם יש קרש (solid) והאם הוא צבוע (paint).
// הכיוון מוגבל, אז המסלול תמיד מתקדם קדימה ולא חוצה את עצמו.
import { between, makeRng, pick } from './rng.js';

export const STEP = 0.25;
export const GRAVITY = 14;
const MAX_HEADING = 0.85;
const GATE = 7; // מרחק בין מכשולים בסלאלום

export function levelSpec(level) {
  const L = Math.max(0, level);
  return {
    speed: 8.2 + L * 0.35, // מהירות שיוט: לפיה מתוכננות המקפצות
    top: (8.2 + L * 0.35) * 1.5, // הכי מהר שאפשר עם גז
    drift: 0.27, // כמה העיקול דוחף החוצה כשנוסעים מהר
    width: 3 - L * 0.06,
    pieces: 32 + L * 3,
  };
}

/** כמה רחוק עפים ממקפצה בשיפוע slope עד שיורדים drop יחידות מתחת לשפה */
export function jumpLength(speed, slope, drop) {
  const vy = speed * slope;
  return speed * (vy + Math.sqrt(vy * vy + 2 * GRAVITY * drop)) / GRAVITY;
}

/** seed = מסלול מרוץ (1 והלאה); 0 = השלב הרגיל */
export function buildTrack(world, level, seed = 0) {
  const rng = makeRng(world.seed * 1000 + level * 77 + 5 + seed * 7919);
  const spec = levelSpec(level);
  const pts = [];
  const coins = [];
  const obstacles = [];
  const safe = [0]; // נקודות חזרה אחרי נפילה: תחילת כל קטע
  const cur = { x: 0, z: 0, y: 0.7, h: 0 };

  const push = (o = {}) => {
    pts.push({ x: cur.x, y: cur.y, z: cur.z, h: cur.h, w: spec.width, k: 0, solid: true, paint: false, ...o });
  };
  const here = () => pts.length * STEP;

  // קטע כללי: len, שינוי כיוון, פונקציית גובה (0..1 -> תוספת), ורוחב
  function run(len, { turn = 0, dy = null, w = spec.width, solid = true, paint = null } = {}) {
    const n = Math.max(1, Math.round(len / STEP));
    const y0 = cur.y;
    const k = turn / (n * STEP);
    const w0 = pts.length ? pts[pts.length - 1].w : w;
    for (let i = 1; i <= n; i++) {
      const t = i / n;
      // העיקול נכנס ויוצא ברכות (הממוצע נשאר 1)
      const ease = 1 - Math.cos(2 * Math.PI * (t - 0.5 / n));
      cur.h += k * STEP * ease;
      cur.x += Math.sin(cur.h) * STEP;
      cur.z -= Math.cos(cur.h) * STEP;
      if (dy) cur.y = y0 + dy(t);
      const near = Math.min(1, (i * STEP) / 1.2);
      push({ k: k * ease, w: solid ? w0 + (w - w0) * near : w, solid, paint: paint ? paint(t) : false });
    }
  }
  const coinLine = (from, len, d0, d1 = d0, up = 0) => {
    const n = Math.max(2, Math.round(len / 1.5));
    for (let i = 0; i < n; i++) {
      const t = i / (n - 1);
      coins.push({ s: from + t * len, d: d0 + (d1 - d0) * t, up: typeof up === 'function' ? up(t) : up });
    }
  };
  // גובה נוח ליד הקרקע: מטפסים או יורדים לפי איפה שאנחנו
  const drift = () => between(rng, 0.45, 1.5) - cur.y;
  const turnDir = () => {
    if (cur.h > 0.35) return -1;
    if (cur.h < -0.35) return 1;
    return rng() < 0.5 ? -1 : 1;
  };
  const smooth = (t) => t * t * (3 - 2 * t);
  const lane = (w = spec.width) => (w / 2 - 0.55);

  const kinds = {
    straight() {
      const s = here();
      const d = drift();
      const len = between(rng, 7, 10);
      run(len, { dy: (t) => d * smooth(t) });
      coinLine(s + 1, len - 2, pick(rng, [-1, 0, 1]) * lane(), pick(rng, [-1, 0, 1]) * lane());
    },
    curve() {
      const s = here();
      const dir = turnDir();
      const a = Math.min(between(rng, 0.7, 1), MAX_HEADING - dir * cur.h);
      const len = a * between(rng, 10, 13) + 2;
      run(len, { turn: dir * a });
      coinLine(s + 1.5, len - 3, dir * lane() * 0.5);
      run(3);
    },
    snake() {
      const s = here();
      const dir = turnDir();
      const a = Math.min(0.6, MAX_HEADING - dir * cur.h);
      run(6.5, { turn: dir * a });
      run(6.5, { turn: -dir * a });
      coinLine(s + 1, 5, dir * lane() * 0.4);
      coinLine(s + 7.5, 5, -dir * lane() * 0.4);
      run(2.5);
    },
    jump() {
      run(4, {});
      const slope = 0.24 + level * 0.012;
      const s = here();
      // המקפצה: עלייה בשיפוע קבוע, צבועה בסוף
      run(4, { dy: (t) => slope * 4 * (t < 0.3 ? (t * t) / 0.6 : t - 0.15), paint: (t) => t > 0.62 });
      const top = cur.y;
      const drop = Math.min(0.75, top - 0.45);
      const far = jumpLength(spec.speed, slope, drop);
      const gap = far * between(rng, 0.62, 0.74);
      cur.y = top - drop;
      run(gap, { solid: false, w: spec.width });
      coinLine(s + 4 + far * 0.15, far * 0.55, 0, 0, (t) => drop + 0.35 + Math.sin(Math.PI * (0.25 + t * 0.6)) * 0.4);
      run(8, { w: spec.width + 0.5, paint: (t) => t < 0.12 });
    },
    bumps() {
      const s = here();
      const n = 2;
      const len = n * 5.5;
      run(len, { dy: (t) => 0.42 * (1 - Math.cos(2 * Math.PI * n * t)) });
      coinLine(s + 1, len - 2, pick(rng, [-1, 1]) * lane() * 0.6, pick(rng, [-1, 1]) * lane() * 0.6);
      run(2);
    },
    step() {
      // קרש שנגמר, ונופלים לקרש נמוך יותר
      const up = Math.max(0, 1.15 - cur.y);
      run(6, { dy: (t) => up * smooth(t) });
      cur.y -= 0.6;
      run(6, { w: spec.width + 0.3 });
    },
    narrow() {
      const w = 2.15 - level * 0.07;
      const s = here();
      run(1.5, { w });
      run(8, { w });
      coinLine(s + 2, 6.5, 0);
      run(2.5);
    },
    slalom() {
      const s = here();
      const n = level >= 4 ? 3 : 2;
      let side = pick(rng, [-1, 1]);
      run(4 + n * GATE, { w: spec.width + 0.3 });
      for (let i = 0; i < n; i++) {
        const at = s + 4 + i * GATE;
        obstacles.push({ type: 'block', s: at, d: side * 0.75, r: 0.42 });
        coinLine(at - 0.8, 1.6, -side * 0.75);
        side = -side;
      }
    },
    roller() {
      const s = here();
      run(level >= 2 ? 17 : 13, { w: spec.width + 0.4 });
      obstacles.push({
        type: 'ball', s: s + 7, d: 0, r: 0.5, amp: spec.width / 2 - 0.1, speed: 1.25 + level * 0.16, phase: rng() * 6.28,
      });
      if (level >= 2) {
        obstacles.push({
          type: 'ball', s: s + 14, d: 0, r: 0.42, amp: spec.width / 2 - 0.1, speed: 1.4 + level * 0.16, phase: rng() * 6.28,
        });
      }
    },
  };

  push();
  run(9, { w: spec.width });
  coinLine(5, 3, 0);
  const bag = ['curve', 'jump', 'snake', 'slalom', 'straight', 'bumps', 'curve', 'jump', 'narrow', 'roller', 'step'];
  const late = { narrow: 1, roller: 0, step: 0 };
  let queue = [];
  let last = '';
  for (let i = 0; i < spec.pieces; i++) {
    if (!queue.length) {
      queue = bag.filter((k) => level >= (late[k] || 0)).map((k) => [rng(), k]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
    }
    let j = queue.findIndex((k) => k !== last);
    if (j < 0) j = 0;
    const kind = i === 0 ? 'curve' : i === 1 ? 'jump' : queue.splice(j, 1)[0];
    safe.push(here());
    kinds[kind]();
    last = kind;
  }
  safe.push(here());
  const flat = cur.y;
  run(7, { w: 3.4, dy: () => cur.y - flat });
  const finish = here();
  run(12, { w: 3.4 });
  smoothWidths(pts);
  const track = { pts, coins, obstacles, safe, finish, length: here(), spec, world: world.id, level, seed };
  track.items = placeItems(track, makeRng(world.seed * 977 + level * 131 + 17 + seed * 6151));
  // מה שהנהג האוטומטי עוקף, לפי הסדר
  track.avoid = [...obstacles, ...track.items.filter((o) => ['lemon', 'peel'].includes(o.kind))].sort((a, b) => a.s - b.s);
  return track;
}

/** ההפתעות על המסלול: רק במקום ישר, רחב ורגוע, ותמיד נשאר לאן לעקוף. זהה אצל כולם במרוץ */
function placeItems(track, rng) {
  const items = [];
  const calm = (s) => {
    for (let a = -3.5; a <= 3; a += 0.5) {
      const p = sample(track, s + a);
      if (!p.solid || p.paint || Math.abs(p.slope) > 0.22 || Math.abs(p.k) > 0.07 || p.w < 2.5) return false;
    }
    return !track.obstacles.some((o) => Math.abs(o.s - s) < 7);
  };
  const GOOD = ['chili', 'donut', 'bubble', 'magnet', 'chili'];
  const plan = ['box', 'good', 'mix', 'bad', 'box', 'mix', 'good', 'bad'];
  let n = Math.floor(rng() * 3);
  let bag = [];
  const good = () => {
    if (!bag.length) bag = GOOD.map((k) => [rng(), k]).sort((a, b) => a[0] - b[0]).map((p) => p[1]);
    return bag.pop();
  };
  const bad = () => (rng() < 0.5 ? 'lemon' : 'peel');
  for (let s = 16; s < track.finish - 10; s += 0.5) {
    if (!calm(s)) continue;
    const lane = sample(track, s).w / 2 - 0.55;
    const side = rng() < 0.5 ? -1 : 1;
    const put = (kind, d) => items.push({ s, d, kind });
    const what = plan[n % plan.length];
    if (what === 'box') [-1, 1].forEach((k) => put('box', k * lane * 0.8));
    else if (what === 'good') put(good(), pick(rng, [-1, 0, 1]) * lane * 0.8);
    else if (what === 'bad') put(bad(), side * lane * 0.7);
    else {
      put(good(), side * lane);
      put(bad(), -side * lane);
    }
    n += 1;
    s += between(rng, 13, 21);
  }
  return items;
}

/** מעברי רוחב רכים (בתוך אותו קרש), כדי ששפת המסלול לא תהיה משוננת */
function smoothWidths(pts) {
  const R = 7;
  for (let pass = 0; pass < 2; pass++) {
    const w = pts.map((p) => p.w);
    pts.forEach((p, i) => {
      let sum = 0;
      let n = 0;
      for (let k = -R; k <= R; k++) {
        const q = pts[i + k];
        if (q && q.solid === p.solid) {
          sum += w[i + k];
          n += 1;
        }
      }
      p.w = sum / n;
    });
  }
}

/** נקודה על המסלול במרחק s (עם מעבר חלק בין הדגימות) */
export function sample(track, s) {
  const f = Math.max(0, Math.min(track.pts.length - 1.001, s / STEP));
  const i = Math.floor(f);
  const a = track.pts[i];
  const b = track.pts[i + 1];
  const t = f - i;
  const near = t < 0.5 ? a : b;
  const same = a.solid === b.solid && Math.abs(a.y - b.y) < 0.3;
  // על שפת הקרש השיפוע נלקח מהצד שעליו עומדים (אחרת המקפצה "נשטחת" ברגע האחרון)
  const other = t < 0.5 ? track.pts[i - 1] : track.pts[i + 2];
  const edge = !same && near.solid && other?.solid && Math.abs(near.y - other.y) < 0.3
    ? ((near.y - other.y) / STEP) * (t < 0.5 ? 1 : -1) : 0;
  const y = same ? a.y + (b.y - a.y) * t : near.y;
  return {
    x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, y, h: a.h + (b.h - a.h) * t,
    w: a.w + (b.w - a.w) * t, k: near.k, solid: near.solid, paint: near.paint, slope: same ? (b.y - a.y) / STEP : edge,
  };
}

/** מרחק לאורך + היסט הצידה -> מקום בעולם */
export function place(p, d) {
  return { x: p.x + Math.cos(p.h) * d, z: p.z + Math.sin(p.h) * d };
}

export const ballOffset = (o, time) => Math.sin(time * o.speed + o.phase) * o.amp;
