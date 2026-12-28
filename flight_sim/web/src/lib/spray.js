// משימת הריסוס: כל שדה מחולק לריבועים, וריבוע שהמטוס עבר מעליו נמוך עם הריסוס פתוח – רוסס.
import { angles } from './flight.js';
import { toXZ } from './geo.js';
import { bearing, clock, D2R, finish, radio } from './kit.js';

export const FIELD = { len: 520, lanes: 2, w: 46, cells: 26 }; // w = רוחב של מעבר אחד, וגם רוחב הריסוס
export const LOW = 32; // מעל זה התרסיס מתפזר ברוח
const DONE = 0.85;

export function initSpray(m) {
  const { def, env } = m;
  m.fields = def.fields.map(([la, lo, hdg], i) => {
    const [x, z] = toXZ(la, lo);
    return { id: `f${i}`, x, z, y: env.ground(x, z), hdg, dx: Math.sin(hdg * D2R), dz: -Math.cos(hdg * D2R), wet: new Uint8Array(FIELD.lanes * FIELD.cells), k: 0, done: false, v: 0 };
  });
  const [x, z] = toXZ(...def.from);
  const h = env.ground(x, z);
  const to = laneEnd(m.fields[0], 0, -FIELD.len / 2);
  m.spawn = { x, y: h + def.alt, z, hdg: bearing({ x, z }, to) };
  m.tank = 1;
  m.low = true; // הפיזיקה מאפשרת לטוס ממש נמוך
  m.phase = 'spray';
  radio(m, 'החקלאי', 'בוקר טוב! השדות מסומנים. כמה שיותר נמוך, ולסגור את הריסוס בפנייה.');
}
/** מקום בשדה ← [לאורך, לרוחב] */
export const inField = (f, x, z) => [(x - f.x) * f.dx + (z - f.z) * f.dz, -(x - f.x) * f.dz + (z - f.z) * f.dx];
export function laneEnd(f, lane, u) {
  const v = (lane - (FIELD.lanes - 1) / 2) * FIELD.w;
  return { x: f.x + f.dx * u - f.dz * v, z: f.z + f.dz * u + f.dx * v };
}
const laneLeft = (f, l) => {
  let n = 0;
  for (let i = 0; i < FIELD.cells; i += 1) n += f.wet[l * FIELD.cells + i] ? 0 : 1;
  return n;
};
const RUNUP = 800; // מאיפה מתחילים להתיישר מול השדה
/** לאן עכשיו: בתוך פס – עד הקצה; אחרת בוחרים כניסה נוחה ונשארים איתה: קודם נקודת פנייה, ואז ישר פנימה */
export function guide(m, s) {
  const half = FIELD.len / 2;
  const h = angles(s.q).hdg;
  const nose = [Math.sin(h), -Math.cos(h)];
  const rel = (f, l, dir) => {
    const [u, v] = inField(f, s.x, s.z);
    return { go: u * dir, off: Math.abs(v - (l - (FIELD.lanes - 1) / 2) * FIELD.w), along: (nose[0] * f.dx + nose[1] * f.dz) * dir };
  };
  const lanes = m.fields.filter((f) => !f.done).flatMap((f) => [0, 1].flatMap((l) => (laneLeft(f, l) > (f.k > 0.8 ? 0 : 3) ? [{ f, lane: l, dir: 1 }, { f, lane: l, dir: -1 }] : [])));
  for (const q of lanes) {
    const r = rel(q.f, q.lane, q.dir);
    if (r.off < FIELD.w * 0.8 && r.along > 0.8 && r.go > -half - 30 && r.go < half - 40) {
      m.goal = { ...q, in: true };
      return { ...q, ...r, on: true };
    }
  }
  let g = m.goal;
  if (g) {
    const r = rel(g.f, g.lane, g.dir);
    if (!lanes.some((q) => q.f === g.f && q.lane === g.lane) || (g.in && r.go > -half + 20)) g = null;
  }
  if (!g) {
    let best = 1e9;
    for (const q of lanes) {
      const r = rel(q.f, q.lane, q.dir);
      const straight = r.go < -half && r.off < 60 + (-half - r.go) * 0.2 && r.along > 0.8;
      const e = laneEnd(q.f, q.lane, (straight ? -half : -half - RUNUP) * q.dir);
      const d = Math.hypot(e.x - s.x, e.z - s.z);
      const cost = d + (straight ? 0 : 900) + (1 - ((e.x - s.x) * nose[0] + (e.z - s.z) * nose[1]) / Math.max(1, d)) * 500;
      if (cost < best) {
        best = cost;
        g = { ...q, in: straight };
      }
    }
    if (!g) return null;
  }
  const r = rel(g.f, g.lane, g.dir);
  const p = laneEnd(g.f, g.lane, (-half - RUNUP) * g.dir);
  if (!g.in && (Math.hypot(p.x - s.x, p.z - s.z) < 260 || (r.go < -half - 200 && r.off < 90 && r.along > 0.6))) g.in = true;
  m.goal = g;
  return { ...g, ...r, on: false };
}

export function stepSpray(m, s, ctl, dt) {
  const half = FIELD.len / 2;
  const step = FIELD.len / FIELD.cells;
  m.spraying = Boolean(m.act.gun && m.tank > 0 && !s.onGround);
  if (m.spraying) {
    m.tank = Math.max(0, m.tank - dt / 95);
    for (const f of m.fields) {
      const [u, v] = inField(f, s.x, s.z);
      if (s.agl > LOW || Math.abs(u) > half) continue;
      const i = Math.min(FIELD.cells - 1, Math.floor((u + half) / step));
      for (let l = 0; l < FIELD.lanes; l += 1) {
        if (Math.abs(v - (l - (FIELD.lanes - 1) / 2) * FIELD.w) > FIELD.w * 0.62 || f.wet[l * FIELD.cells + i]) continue;
        f.wet[l * FIELD.cells + i] = 1;
        f.v += 1; // לציור: משהו השתנה
      }
      f.k = f.wet.reduce((a, b) => a + b, 0) / f.wet.length;
      if (!f.done && f.k >= DONE && Math.abs(u) > half - step * 1.5) {
        f.done = true;
        m.say.push({ who: '', text: 'שדה מוכן!', ring: true, ok: true });
      }
    }
  }
  for (const f of m.fields) {
    if (!f.done && f.k >= DONE && Math.abs(inField(f, s.x, s.z)[0]) > half) {
      f.done = true;
      m.say.push({ who: '', text: 'שדה מוכן!', ring: true, ok: true });
    }
  }
  m.left = Math.round(m.tank * 100);
  const ready = m.fields.filter((f) => f.done).length;
  if (ready === m.fields.length || m.tank <= 0) {
    const k = m.fields.reduce((a, f) => a + f.k, 0) / m.fields.length;
    if (k < 0.3) m.fail = 'missed';
    else finish(m, ready < m.fields.length ? 1 : k > 0.93 && m.tank > 0.2 ? 3 : 2, ready === m.fields.length ? 'כל השדות רוססו' : 'נגמר חומר הריסוס', [['כיסוי השדות', `${Math.round(k * 100)}%`], ['חומר שנשאר', `${m.left}%`], ['זמן', clock(m.time)]]);
    m.marks = [];
    return;
  }
  const n = guide(m, s);
  if (!n) return;
  const mark = (id, kind, name, u) => {
    const p = laneEnd(n.f, n.lane, u * n.dir);
    return { id, kind, name, x: p.x, y: m.env.ground(p.x, p.z) + 10, z: p.z };
  };
  // שני סימונים, תחילת השדה וסופו: כשהם זה מעל זה – מיושרים
  if (n.on) m.marks = [mark('end', 'goal', 'סוף השדה', half)];
  else if (n.in) m.marks = [mark('start', 'goal', 'להתחיל כאן', -half), mark('end', 'way', '', half)];
  else m.marks = [mark('turn', 'way', 'לפנות כאן', -half - RUNUP)];
  m.text = n.on ? (s.agl > LOW ? 'נמוך יותר!' : m.spraying ? 'מצוין, ישר עד סוף השדה' : 'להחזיק את ״לרסס״') : `${n.in ? 'להתיישר מול השדה ולרדת' : 'לטוס אל הסימון ולהסתובב'}. מוכנים ${ready} מתוך ${m.fields.length}`;
}
