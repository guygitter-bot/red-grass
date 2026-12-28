// קרב: נשק של השחקן, טילי נ"מ, מטוסי אויב וטילים מונחים. בלי ציור; הציור ב-three/battle.js. מטרים, שניות, רדיאנים.
import { rot } from './flight.js';
import { clamp } from './geo.js';

const G = 9.81;
export const LOADOUT = { missiles: 6, bombs: 6, flares: 8, shells: 480 };
export const HELI_LOADOUT = { missiles: 12, bombs: 14, flares: 8, shells: 800 }; // bombs = רקטות
export const LOCK_R = 9000;
const cosD = (d) => Math.cos((d * Math.PI) / 180);
// למסוק: טווח קצר יותר, אבל הכוונת והתותח מסתובבים
const AIM = { jet: { lock: LOCK_R, cone: cosD(22), gun: 1100, snap: 0.055, near: 150 }, heli: { lock: 4200, cone: cosD(42), gun: 1500, snap: 0.5, near: 60 } };
/** מי יורה עלינו מהקרקע ומהים: טווח, נזק לפגיעה, סיכוי לפגוע כשעומדים במקום */
const FIRE = { armor: { r: 1100, n: 2, hit: 0.1 }, flak: { r: 2300, n: 3, hit: 0.17 }, boat: { r: 1900, n: 2.5, hit: 0.13 }, ship: { r: 2600, n: 3, hit: 0.15 } };
const GUARD = { sam: 110, ship: 60 }; // מתחת לגובה הזה הטילים לא רואים אותנו
export const SAM_R = 9500;

const len = (v) => Math.hypot(v[0], v[1], v[2]);
const norm = (v) => {
  const l = len(v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
};
const sub = (a, b) => [a.x - b.x, a.y - b.y, a.z - b.z];
const dot = (a, b) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
/** מסובב כיוון לכיוון אחר, עד זווית מרבית */
export function turn(d, want, max) {
  const c = clamp(dot(d, want), -1, 1);
  const a = Math.acos(c);
  if (a <= max || a < 1e-4) return norm(want);
  // הכיוון המאונך (כשבדיוק הפוך – בוחרים צד)
  let p = [want[0] - d[0] * c, want[1] - d[1] * c, want[2] - d[2] * c];
  if (len(p) < 1e-3) p = [d[2], 0, -d[0]];
  p = norm(p);
  return norm([d[0] * Math.cos(max) + p[0] * Math.sin(max), d[1] * Math.cos(max) + p[1] * Math.sin(max), d[2] * Math.cos(max) + p[2] * Math.sin(max)]);
}

/** איפה פצצה תיפול אם משחררים עכשיו */
export function impact(s, ground) {
  let { x, y, z } = s;
  let vy = s.vy;
  for (let i = 0; i < 400; i += 1) {
    vy -= G * 0.1;
    x += s.vx * 0.1;
    y += vy * 0.1;
    z += s.vz * 0.1;
    const h = ground(x, z);
    if (y <= h) return { x, y: h, z, t: i * 0.1 };
  }
  return null;
}

export function newArena({ units = [], bandits = [], ground, rand = Math.random, heli = false }) {
  const full = heli ? HELI_LOADOUT : LOADOUT;
  return {
    ground, rand, heli: Boolean(heli), aim: AIM[heli ? 'heli' : 'jet'], full, time: 0, hp: 100, ammo: { ...full }, lock: null, warn: null, gunHeat: 0, shake: 0,
    units: units.map((u, i) => ({ hp: 1, r: 26, ...u, id: `u${i}`, dead: false, next: 4 + i * 3, burst: 0, rest: 2 + i * 0.7, hdg: 0.3 })),
    bandits: bandits.map((b, i) => ({ hp: 100, speed: 215, bank: 0, ...b, id: `b${i}`, d: norm(b.d || [0, 0, 1]), dead: false, down: false, next: 9 + i * 7, gun: 0, mode: 'hunt', modeT: 0 })),
    shots: [], bombs: [], flares: [], tracers: [], events: [], kills: { ground: 0, air: 0 }, hits: 0,
  };
}

const say = (a, type, o, more) => a.events.push({ type, x: o.x, y: o.y, z: o.z, ...more });

export function targetsLeft(a) {
  return a.units.filter((u) => u.goal && !u.dead).length + a.bandits.filter((b) => !b.dead).length;
}

/** act: { gun, missile, bomb, flare } – gun מוחזק, השאר לחיצה אחת */
export function stepArena(a, s, act, dt) {
  a.time += dt;
  const nose = rot(s.q, 0, 0, -1);
  const me = { x: s.x, y: s.y, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz };
  for (const u of a.units) drive(a, u, dt);
  lockOn(a, me, nose);
  fire(a, me, nose, act, dt);
  a.units.forEach((u) => {
    if (u.dead) return;
    if (GUARD[u.kind]) sam(a, u, me, dt);
    if (FIRE[u.kind]) guns(a, u, me, dt);
  });
  for (const b of a.bandits) bandit(a, b, me, dt);
  bombs(a, dt);
  flares(a, dt);
  missiles(a, me, s, dt);
  a.tracers = a.tracers.filter((t) => (t.life -= dt) > 0);
  for (const t of a.tracers) {
    t.x += t.vx * dt;
    t.y += t.vy * dt;
    t.z += t.vz * dt;
  }
  a.shake = Math.max(0, a.shake - dt * 1.6);
  if (a.hp <= 0 && !a.down) {
    a.down = true;
    say(a, 'boom', me, { size: 2.4 });
  }
}

/** טנקים וספינות נוסעים במעגל גדול; ספינה שנפגעה שוקעת */
function drive(a, u, dt) {
  if (u.dead) {
    u.sunk = Math.min(1, (u.sunk || 0) + dt / 16);
    u.vx = 0;
    u.vz = 0;
    return;
  }
  const l = u.loop;
  if (!l) return;
  l.a += l.w * dt;
  u.x = l.x + Math.cos(l.a) * l.r;
  u.z = l.z + Math.sin(l.a) * l.r;
  u.y = a.ground(u.x, u.z);
  u.vx = -Math.sin(l.a) * l.r * l.w;
  u.vz = Math.cos(l.a) * l.r * l.w;
  u.hdg = Math.atan2(u.vx, -u.vz);
}
/** האם הגבעות מסתירות אותנו */
function sees(a, u, me) {
  for (let t = 0.12; t < 0.95; t += 0.14) if (a.ground(u.x + (me.x - u.x) * t, u.z + (me.z - u.z) * t) > u.y + 4 + (me.y - u.y - 4) * t) return false;
  return true;
}
/** צרורות של תותח מהקרקע. מי שזז מהר קשה לפגוע בו */
function guns(a, u, me, dt) {
  const g = FIRE[u.kind];
  const v = sub(me, u);
  const d = len(v);
  if (d < g.r * 1.5) u.aim = Math.atan2(v[0], v[2]);
  if (u.burst <= 0) {
    u.rest -= dt;
    if (u.rest > 0 || d > g.r) return;
    u.rest = 2.6 + a.rand() * 2.4;
    if (sees(a, u, me)) u.burst = 9;
    return;
  }
  u.gun = (u.gun || 0) - dt;
  if (u.gun > 0) return;
  u.gun = 0.11;
  u.burst -= 1;
  const j = () => (a.rand() - 0.5) * 0.03;
  const to = norm([v[0] + me.vx * (d / 900), v[1] + me.vy * (d / 900), v[2] + me.vz * (d / 900)]);
  a.tracers.push({ x: u.x + to[0] * 5, y: u.y + 4, z: u.z + to[2] * 5, vx: (to[0] + j()) * 900, vy: (to[1] + j()) * 900, vz: (to[2] + j()) * 900, life: Math.min(1.6, d / 800), foe: true });
  const speed = Math.hypot(me.vx, me.vz);
  if (a.rand() < g.hit * (1 - 0.6 * (d / g.r)) * (1 - 0.55 * clamp(speed / 60, 0, 1))) hurt(a, me, g.n);
}

function lockOn(a, me, nose) {
  let best = null;
  let bs = 0;
  for (const t of [...a.bandits, ...a.units]) {
    if (t.dead || t.down) continue;
    const v = sub(t, me);
    const d = len(v);
    if (d > a.aim.lock || d < a.aim.near) continue;
    const c = dot(norm(v), nose);
    if (c < a.aim.cone) continue;
    // קרוב למרכז ולנו = עדיף; מי שכבר נעול מקבל יתרון קטן
    const sc = c * 6 - d / a.aim.lock + (a.lock === t.id ? 0.12 : 0) + (t.kind === 'sam' ? 0.05 : 0);
    if (!best || sc > bs) {
      best = t;
      bs = sc;
    }
  }
  const id = best?.id ?? null;
  if (id !== a.lock) {
    a.lock = id;
    a.lockT = 0;
    if (id) say(a, 'lock', me);
  }
}
export const byId = (a, id) => a.units.find((u) => u.id === id) || a.bandits.find((b) => b.id === id) || null;

function fire(a, me, nose, act, dt) {
  const v = [me.vx, me.vy, me.vz];
  if (act.missile && a.ammo.missiles > 0 && a.lock) {
    a.ammo.missiles -= 1;
    a.shots.push({ x: me.x, y: me.y - 1.5, z: me.z, d: norm(nose), v: a.heli ? 90 + len(v) : Math.max(260, len(v)), vmax: a.heli ? 420 : 760, w: a.heli ? 1.7 : 0.95, life: 16, to: a.lock, mine: true });
    say(a, 'launch', me);
  }
  if (act.bomb && a.heli) {
    if (a.ammo.bombs > 0) rockets(a, me, nose);
  } else if (act.bomb && a.ammo.bombs > 0) {
    a.ammo.bombs -= 1;
    // עזרה קטנה: פצצה שנופלת קרוב למטרה מתיישרת אליה
    const p = impact(me, a.ground);
    let aim = null;
    if (p) for (const u of a.units) if (!u.dead && Math.hypot(u.x - p.x, u.z - p.z) < 190 && (!aim || Math.hypot(u.x - p.x, u.z - p.z) < Math.hypot(aim.x - p.x, aim.z - p.z))) aim = u;
    a.bombs.push({ x: me.x, y: me.y - 1.6, z: me.z, vx: me.vx + (aim ? (aim.x - p.x) / Math.max(1, p.t) : 0), vy: me.vy, vz: me.vz + (aim ? (aim.z - p.z) / Math.max(1, p.t) : 0) });
    say(a, 'drop', me);
  }
  if (act.flare && a.ammo.flares > 0) {
    a.ammo.flares -= 1;
    for (let i = 0; i < 4; i += 1) a.flares.push({ x: me.x, y: me.y - 1, z: me.z, vx: me.vx * 0.72 + (a.rand() - 0.5) * 40, vy: me.vy - 14, vz: me.vz * 0.72 + (a.rand() - 0.5) * 40, life: 4.2, fresh: true });
    say(a, 'flare', me);
  }
  a.gunHeat -= dt;
  if (act.gun && a.ammo.shells > 0 && a.gunHeat <= 0) {
    a.gunHeat = 0.05;
    a.ammo.shells -= 2;
    say(a, 'gun', me);
    // כוונון עדין אל מטרה שכמעט על הכוונת (גם בהובלה)
    let d = nose;
    let hit = null;
    const locked = a.heli && byId(a, a.lock);
    for (const t of locked ? [locked] : [...a.bandits, ...a.units]) {
      if (t.dead || t.down) continue;
      const q = sub(t, me);
      const D = len(q);
      if (D > a.aim.gun) continue;
      const lead = D / 1050;
      const w = norm(t.d ? [q[0] + t.d[0] * t.speed * lead, q[1] + t.d[1] * t.speed * lead, q[2] + t.d[2] * t.speed * lead] : q);
      if (dot(w, nose) > Math.cos(a.aim.snap) || dot(norm(q), nose) > Math.cos(0.03)) {
        d = w;
        hit = t;
        break;
      }
    }
    const j = () => (a.rand() - 0.5) * 0.008;
    d = norm([d[0] + j(), d[1] + j(), d[2] + j()]);
    a.tracers.push({ x: me.x + d[0] * 9, y: me.y + d[1] * 9 - 0.4, z: me.z + d[2] * 9, vx: d[0] * 1050, vy: d[1] * 1050, vz: d[2] * 1050, life: 0.95 });
    if (hit && a.rand() < 0.62) damage(a, hit, hit.d ? 6 : { armor: 4, ship: 1.2, boat: 2.5 }[hit.kind] || 7, 'gun');
  }
}

/** שתי רקטות: ישר קדימה, עם תיקון קטן אל מטרה שקרובה לכוונת */
function rockets(a, me, nose) {
  let d = nose;
  const t = byId(a, a.lock);
  if (t) {
    const q = sub(t, me);
    const T = len(q) / 380;
    const w = norm([q[0] + (t.vx || 0) * T, q[1] + 1, q[2] + (t.vz || 0) * T]);
    if (dot(w, nose) > Math.cos(0.5) && len(q) < 2600) d = w;
  }
  for (const s of [-1, 1]) {
    if (a.ammo.bombs <= 0) break;
    a.ammo.bombs -= 1;
    const j = () => (a.rand() - 0.5) * 0.012;
    const w = norm([d[0] + j(), d[1] + j(), d[2] + j()]);
    a.shots.push({ x: me.x + nose[2] * -2.4 * s, y: me.y - 0.8, z: me.z + nose[0] * 2.4 * s, d: w, v: 160 + Math.hypot(me.vx, me.vz), vmax: 480, w: 0, life: 14, to: null, mine: true, rocket: true });
  }
  say(a, 'launch', me);
}
/** רקטה שנפלה ליד: נזק חלקי */
function blast(a, m) {
  for (const u of a.units) {
    const d = Math.hypot(u.x - m.x, u.z - m.z);
    if (!u.dead && d < u.r + 9) damage(a, u, u.kind === 'ship' ? 14 : u.kind === 'boat' ? 26 : 55, 'rocket');
  }
}
/** הנזק של טיל אחד: ספינה גדולה סופגת כמה */
const BITE = { ship: 27, boat: 51 };

function damage(a, t, n, by) {
  if (t.dead) return;
  t.hp -= t.d ? n : n / 100;
  say(a, 'spark', t);
  if (t.hp > 0) return;
  if (t.d) {
    if (t.down) return;
    t.down = true; // נופל עם שובל עשן
    a.kills.air += 1;
    say(a, 'boom', t, { size: 1, by });
  } else {
    t.dead = true;
    a.kills.ground += 1;
    say(a, 'boom', t, { size: t.big || 1.8, ground: true, kind: t.kind });
  }
}

/** סוללת נ"מ: יורה כשרואה אותנו; טיסה נמוכה מאוד מסתירה */
function sam(a, u, me, dt) {
  const v = sub(me, u);
  const d = len(v);
  u.aim = d < SAM_R * 1.4 ? Math.atan2(v[0], v[2]) : u.aim;
  u.next -= dt;
  const high = me.y - a.ground(me.x, me.z);
  if (u.next > 0 || d > (u.kind === 'ship' ? 6000 : SAM_R) || high < GUARD[u.kind]) return;
  if (a.shots.filter((m) => !m.mine).length >= 2) {
    u.next = 2;
    return;
  }
  u.next = 13 + a.rand() * 5;
  a.shots.push({ x: u.x, y: u.y + 4, z: u.z, d: norm([v[0] * 0.3, Math.abs(v[1]) + d * 0.5, v[2] * 0.3]), v: 90, vmax: 560, w: 0.62, life: 21, to: 'me', mine: false });
  say(a, 'sam', u);
}

/** מטוס אויב: רודף, מתחמק כשאנחנו מאחוריו, ומתרחק אחרי מעבר */
function bandit(a, b, me, dt) {
  if (b.dead) return;
  const h = a.ground(b.x, b.z);
  if (b.down) {
    b.d = turn(b.d, norm([b.d[0], -0.8, b.d[2]]), 0.35 * dt);
    b.bank += dt * 3.2;
    b.smoke = true;
    if (b.y < h + 4) {
      b.dead = true;
      say(a, 'boom', { x: b.x, y: h, z: b.z }, { size: 1.7, ground: true });
    }
  } else {
    const v = sub(me, b);
    const d = len(v);
    const to = norm(v);
    const mv = norm([me.vx, me.vy, me.vz]);
    const ahead = dot(b.d, to);
    b.modeT -= dt;
    const chased = d < 2600 && ahead < -0.2 && dot(mv, to) < -0.75; // אנחנו מאחוריו ומכוונים אליו
    if (b.modeT <= 0) {
      if (chased) {
        b.mode = 'break';
        b.side = a.rand() < 0.5 ? -1 : 1;
        b.modeT = 2.5 + a.rand() * 2;
      } else if (d < 500) {
        b.mode = 'extend';
        b.modeT = 4 + a.rand() * 2;
      } else {
        b.mode = 'hunt';
        b.modeT = 1;
      }
    }
    let want = to;
    let w = 0.2;
    if (b.mode === 'break') {
      want = norm([b.d[2] * b.side + b.d[0] * 0.4, 0.14 * Math.sin(a.time * 1.3), -b.d[0] * b.side + b.d[2] * 0.4]);
      w = 0.27;
    } else if (b.mode === 'extend') {
      want = norm([b.d[0], 0.1, b.d[2]]);
    }
    // לא מתרסק בהר ולא בורח לחלל
    const look = a.ground(b.x + b.d[0] * 900, b.z + b.d[2] * 900);
    if (b.y < Math.max(h, look) + 420) want = norm([want[0], 0.55, want[2]]);
    if (b.y > 5200) want = norm([want[0], -0.3, want[2]]);
    const old = Math.atan2(b.d[0], -b.d[2]);
    b.d = turn(b.d, want, w * dt);
    let dh = Math.atan2(b.d[0], -b.d[2]) - old;
    if (dh > Math.PI) dh -= 2 * Math.PI;
    if (dh < -Math.PI) dh += 2 * Math.PI;
    b.bank += (clamp((dh / Math.max(dt, 1e-4)) * 6, -1.3, 1.3) - b.bank) * Math.min(1, dt * 3);
    // תותח וטיל
    b.gun -= dt;
    if (d < 850 && ahead > 0.992 && b.gun <= 0) {
      b.gun = 0.11;
      a.tracers.push({ x: b.x + b.d[0] * 9, y: b.y, z: b.z + b.d[2] * 9, vx: to[0] * 950, vy: to[1] * 950, vz: to[2] * 950, life: 0.9, foe: true });
      if (a.rand() < 0.16) hurt(a, me, 3);
    }
    b.next -= dt;
    if (b.next <= 0 && d < 5200 && d > 1100 && ahead > 0.93 && a.shots.filter((m) => !m.mine).length < 2) {
      b.next = 17 + a.rand() * 8;
      a.shots.push({ x: b.x, y: b.y - 1.5, z: b.z, d: [...b.d], v: 260, vmax: 600, w: 0.6, life: 13, to: 'me', mine: false });
      say(a, 'sam', b);
    }
  }
  b.x += b.d[0] * b.speed * dt;
  b.y += b.d[1] * b.speed * dt;
  b.z += b.d[2] * b.speed * dt;
}

function hurt(a, me, n) {
  a.hp = Math.max(0, a.hp - n);
  a.hits += 1;
  a.shake = Math.min(1, a.shake + n / 30);
  say(a, 'hurt', me, { n });
}

function bombs(a, dt) {
  a.bombs = a.bombs.filter((b) => {
    b.vy -= G * dt;
    b.x += b.vx * dt;
    b.y += b.vy * dt;
    b.z += b.vz * dt;
    const h = a.ground(b.x, b.z);
    if (b.y > h) return true;
    say(a, 'boom', { x: b.x, y: h, z: b.z }, { size: 1.6, ground: true });
    for (const u of a.units) {
      const d = Math.hypot(u.x - b.x, u.z - b.z);
      if (d < u.r + 32) damage(a, u, 100, 'bomb');
    }
    return false;
  });
}

function flares(a, dt) {
  a.flares = a.flares.filter((f) => {
    f.life -= dt;
    f.vy -= 5 * dt;
    f.vx *= 1 - 0.7 * dt;
    f.vz *= 1 - 0.7 * dt;
    f.x += f.vx * dt;
    f.y += f.vy * dt;
    f.z += f.vz * dt;
    return f.life > 0;
  });
}

function missiles(a, me, s, dt) {
  a.warn = null;
  a.shots = a.shots.filter((m) => {
    m.life -= dt;
    if (m.life <= 0) {
      say(a, 'puff', m);
      return false;
    }
    m.v += clamp(m.vmax - m.v, 0, 260 * dt);
    const t = m.to === 'me' ? me : m.to ? byId(a, m.to) : null;
    const gone = !t || t.dead;
    // נור מטעה את הטיל – סיכוי אחד לכל נור טרי שקרוב לקו הראייה
    if (m.to === 'me') {
      for (const f of a.flares) {
        if (!f.fresh || m.fooled) continue;
        const near = len(sub(f, m)) < 3800;
        if (near && a.rand() < 0.3) {
          m.fooled = f;
          say(a, 'fooled', m);
        }
      }
    }
    if (m.fooled || gone) {
      const f = m.fooled;
      if (f && f.life > 0) m.d = turn(m.d, norm(sub(f, m)), m.w * dt);
      if (!m.rocket) m.life -= dt * 2;
    } else {
      const v = sub(t, m);
      const d = len(v);
      const tv = t.d ? [t.d[0] * t.speed, t.d[1] * t.speed, t.d[2] * t.speed] : [t.vx || 0, t.vy || 0, t.vz || 0];
      const k = Math.min(3, d / m.v) * 0.85;
      m.d = turn(m.d, norm([v[0] + tv[0] * k, v[1] + tv[1] * k, v[2] + tv[2] * k]), m.w * dt);
      const closing = dot(norm(v), m.d);
      if (!m.mine) {
        if (!a.warn || d < a.warn.d) a.warn = { d, x: m.x, y: m.y, z: m.z };
        // חמקנו: הטיל עבר אותנו ולא מצליח לפנות
        if (closing < -0.1 && d > 60) m.life = Math.min(m.life, 1.2);
      }
      const reach = m.mine ? (t.d ? 26 : t.r) : 16;
      if (d < reach + m.v * dt) {
        say(a, 'boom', m, { size: m.mine ? 0.9 : 0.8 });
        if (m.mine) damage(a, t, BITE[t.kind] || 100, 'missile');
        else hurt(a, me, 34);
        return false;
      }
    }
    m.x += m.d[0] * m.v * dt;
    m.y += m.d[1] * m.v * dt;
    m.z += m.d[2] * m.v * dt;
    if (m.rocket) {
      const near = a.units.find((u) => !u.dead && Math.hypot(u.x - m.x, u.z - m.z) < u.r * 0.6 && m.y < u.y + 9);
      if (near || m.y < a.ground(m.x, m.z)) {
        say(a, 'boom', m, { size: 0.7, ground: true });
        blast(a, m);
        return false;
      }
      return true;
    }
    if (m.y < a.ground(m.x, m.z)) {
      say(a, 'boom', m, { size: 0.8, ground: true });
      return false;
    }
    return true;
  });
  a.flares.forEach((f) => {
    f.fresh = false;
  });
}
