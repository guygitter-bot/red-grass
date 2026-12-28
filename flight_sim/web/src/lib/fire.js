// משימת הכיבוי: מטילים מים על האש, ואז מחליקים על האגם כדי למלא שוב את המכל.
import { clamp, toXZ } from './geo.js';
import { bearing, clock, finish, flat, radio } from './kit.js';
import { impact } from './combat.js';

const DROPS = 12; // כמה "גושי מים" יוצאים בהטלה אחת
const EVERY = 0.09;
export const REACH = 85;
export const FILL = 7; // שניות על המים עד מכל מלא

export function initFire(m) {
  const { def, env } = m;
  m.fires = def.fires.map(([la, lo], i) => {
    const [x, z] = toXZ(la, lo);
    return { id: `f${i}`, x, y: env.ground(x, z), z, heat: 1, hit: 0 };
  });
  const [lx, lz] = toXZ(...def.lake);
  m.lake = { x: lx, z: lz, y: env.ground(lx, lz) };
  const [x, z] = toXZ(...def.from);
  m.spawn = { x, y: Math.max(env.ground(x, z) + def.alt, def.alt), z, hdg: bearing({ x, z }, m.fires[0]) };
  m.water = 1;
  m.loads = 0;
  m.blobs = [];
  m.pour = 0;
  m.low = true;
  m.phase = 'fire';
  radio(m, 'כיבוי והצלה', 'המכל מלא. להטיל בגובה נמוך, ולחזור אל הכינרת לעוד מים.');
}
/** איפה אמצע המטח ייפול */
export const splashAt = (m, s) => impact({ ...s, x: s.x + s.vx * DROPS * EVERY * 0.5, z: s.z + s.vz * DROPS * EVERY * 0.5, vx: s.vx * 0.86, vz: s.vz * 0.86 }, m.env.ground);

export function stepFire(m, s, ctl, dt) {
  const g = m.env.ground;
  const open = m.fires.filter((f) => f.heat > 0);
  // --- הטלה ---
  if (m.act.bomb && m.water > 0.25 && !m.pour) {
    m.pour = DROPS;
    m.power = m.water;
    m.water = 0;
    m.loads += 1;
    m.next = 0;
    m.good = 0;
  }
  if (m.pour) {
    m.next -= dt;
    while (m.pour && m.next <= 0) {
      m.next += EVERY;
      m.pour -= 1;
      m.blobs.push({ x: s.x, y: s.y - 1.5, z: s.z, vx: s.vx * 0.86, vy: s.vy, vz: s.vz * 0.86, age: 0, last: m.pour === 0 });
    }
  }
  m.splash = [];
  m.blobs = m.blobs.filter((b) => {
    b.age += dt;
    b.vy -= 9.81 * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    const h = g(b.x, b.z);
    if (b.y > h) return true;
    m.splash.push({ x: b.x, y: h, z: b.z });
    for (const f of open) {
      const d = flat(f, b);
      if (d > REACH || f.heat <= 0) continue;
      const cut = (m.power * 0.17 * clamp((REACH - d) / 45, 0, 1));
      f.heat = Math.max(0, f.heat - cut);
      f.hit += cut;
      m.good += cut;
      if (f.heat < 0.06) {
        f.heat = 0;
        m.say.push({ who: '', text: 'השריפה כבתה!', ring: true, ok: true });
      }
    }
    if (b.last && m.good === 0) radio(m, 'כיבוי והצלה', 'המים נפלו ליד. להטיל כשהסימון ממש על האש.');
    else if (b.last && m.good < 0.8 && open.some((f) => f.heat > 0 && f.hit > 0)) radio(m, 'כיבוי והצלה', 'פגיעה טובה, האש נחלשה. עוד מטח אחד.');
    return false;
  });
  // האש מתגברת לאט אם עוזבים אותה
  for (const f of open) if (f.heat > 0) f.heat = Math.min(1, f.heat + dt * 0.0012);
  // --- שאיבה ---
  const overLake = Math.abs(g(s.x, s.z) - m.lake.y) < 0.6 && flat(s, m.lake) < 14000 && (!m.env.shore || m.env.shore(s.x, s.z) < 0);
  m.scoop = overLake && s.agl < 7 && s.speed > 20 && m.water < 1;
  if (m.scoop) {
    m.water = Math.min(1, m.water + dt / FILL);
    if (m.water >= 1) m.say.push({ who: '', text: 'המכל מלא!', ring: true, ok: true });
  }
  m.left = Math.round(m.water * 100);
  const live = m.fires.filter((f) => f.heat > 0);
  if (!live.length) {
    m.marks = [];
    finish(m, m.loads <= 4 ? 3 : m.loads <= 6 ? 2 : 1, 'כל השריפות כובו', [['שריפות שכובו', String(m.fires.length)], ['מטחי מים', String(m.loads)], ['זמן', clock(m.time)]]);
    return;
  }
  const full = m.water >= 0.98 || (m.water > 0.25 && !overLake);
  m.ready = full; // מוכנים להטיל, או שצריך לשאוב
  if (m.pour || m.blobs.length) m.text = 'מטילים!';
  else if (full) m.text = s.agl > 260 ? 'לרדת נמוך מעל האש' : `להטיל כשהסימון על האש. נשארו ${live.length}`;
  else m.text = m.scoop ? 'שואבים מים, להחזיק נמוך' : overLake ? 'לרדת עד המים ולהחליק עליהם' : 'לחזור אל הכינרת לשאוב מים';
  const next = live.reduce((a, b) => (!a || flat(s, b) < flat(s, a) ? b : a), null);
  m.marks = full
    ? live.map((f) => ({ id: f.id, kind: 'foe', name: f === next ? 'להטיל כאן' : 'שריפה', x: f.x, y: f.y + 20, z: f.z }))
    : [...(overLake ? [] : [{ id: 'lake', kind: 'way', name: 'לשאוב מים', x: m.lake.x, y: m.lake.y + 5, z: m.lake.z }]), ...live.map((f) => ({ id: f.id, kind: 'foe', name: 'שריפה', x: f.x, y: f.y + 20, z: f.z }))];
}
