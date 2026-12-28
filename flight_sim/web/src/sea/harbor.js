// המעגן: רציפים, שוברי גלים, סירות עוגנות והתנגשויות. היבשה ב-z שלילי, הים ב-z חיובי. במטרים.
import { ihash, rng } from '../lib/geo.js';
import { BEAM, HULL, toWorld } from './yacht.js';

export const MOUTH = 210; // קו שובר הגלים
export const PIERS = [-150, -90, -30, 30, 90];
const SLOT = 5.3;
const PIER_L = 108;
const PIER_W = 1.3; // חצי רוחב
const FREE = { pier: 3, k: 9 }; // התא הריק
export const SLIP_Z = 14 + SLOT * FREE.k;

/** port: id, seed, flip (מראה), berth. מחזיר את כל מה שאפשר להתנגש בו + העגינות והנתיב ליציאה */
export function makeHarbor(port) {
  const m = port.flip ? -1 : 1;
  const R = rng(port.seed * 977 + 5);
  const walls = [];
  const wall = (x1, z1, x2, z2, r, kind) => walls.push({ x1: x1 * m, z1, x2: x2 * m, z2, r, kind });
  wall(-3000, 0, 3000, 0, 0.6, 'quay');
  const mole = [[-206, 0], [-206, 120], [-190, 180], [-140, MOUTH], [-20, MOUTH + 6], [98, MOUTH]];
  mole.slice(1).forEach((p, i) => wall(...mole[i], ...p, 6.5, 'rock'));
  const east = [[212, 0], [212, 95], [196, 150]];
  east.slice(1).forEach((p, i) => wall(...east[i], ...p, 6.5, 'rock'));
  PIERS.forEach((x) => wall(x, 0, x, PIER_L, PIER_W, 'pier'));
  wall(142, 0, 142, PIER_L, PIER_W, 'pier'); // רציף האורחים: צד ים פנוי
  const boats = [];
  [...PIERS, 142].forEach((x, p) => {
    for (const side of [-1, 1]) {
      if (p === 5 && side === 1) continue;
      for (let k = 0; k < 18; k += 1) {
        const z = 14 + SLOT * k;
        const r = ihash(p * 40 + k, side + 2, port.seed);
        if (p === FREE.pier && side === 1 && k === FREE.k) continue;
        const next = p === FREE.pier && side === 1 && Math.abs(k - FREE.k) === 1;
        if (r < 0.09 && !next) continue;
        const kind = r < 0.7 ? 'sail' : r < 0.93 ? 'motor' : 'cat';
        const len = kind === 'motor' ? 9 + R() * 4 : 9.5 + R() * 4;
        const out = R() < 0.5; // חרטום החוצה או פנימה
        const cx = (x + side * (PIER_W + 0.7 + len / 2)) * m;
        const beam = Math.min(3.75, len * 0.31);
        boats.push({ x: cx, z: z + (R() - 0.5) * 0.3, h: (side * m > 0) === out ? Math.PI / 2 : -Math.PI / 2, len, beam, kind: kind === 'cat' ? 'sail' : kind, tint: R() });
      }
    }
  });
  const slip = { kind: 'slip', x: (30 + PIER_W + 0.75 + 6.2) * m, z: SLIP_Z, h: (-Math.PI / 2) * m, len: 14, w: 5.4 };
  const side = { kind: 'side', x: (142 + PIER_W + BEAM / 2 + 0.35) * m, z: 62, h: 0, len: 20, w: 5 };
  return {
    m, walls, boats, slip, side, port,
    // רדיוס ירוק / אדום לפי אזור B באמריקה: אדום מימין בכניסה
    lights: [{ x: 98 * m, z: MOUTH, red: (m > 0) !== Boolean(port.redRight) }, { x: 196 * m, z: 150, red: (m > 0) === Boolean(port.redRight) }],
    gate: { x: 152 * m, z: 196 },
    // מהכניסה אל הרציף ובחזרה
    way: { side: [[158, 262], [166, 205], [172, 150], [160, 112]], slip: [[158, 262], [166, 205], [160, 158], [118, 138], [70, 132], [60, 108]] },
  };
}
export const way = (H, kind) => H.way[kind].map(([x, z]) => ({ x: x * H.m, z }));

const near = (px, pz, w) => {
  const dx = w.x2 - w.x1;
  const dz = w.z2 - w.z1;
  const l = dx * dx + dz * dz;
  const t = l ? Math.max(0, Math.min(1, ((px - w.x1) * dx + (pz - w.z1) * dz) / l)) : 0;
  const nx = px - (w.x1 + dx * t);
  const nz = pz - (w.z1 + dz * t);
  return { nx, nz, d: Math.hypot(nx, nz) };
};
/** הסירות כקווים עבים, פעם אחת לכל מעגן */
function solids(H) {
  H.solids ||= [...H.walls, ...H.boats.map((b) => {
    const k = b.len / 2 - b.beam * 0.42;
    return { x1: b.x + Math.sin(b.h) * k, z1: b.z - Math.cos(b.h) * k, x2: b.x - Math.sin(b.h) * k, z2: b.z + Math.cos(b.h) * k, r: b.beam * 0.46, kind: 'boat' };
  })];
  return H.solids;
}

/** מתנגשים: דוחפים את היאכטה החוצה, ומחזירים את המכה החזקה ביותר { hit, side, kind, soft } או null */
export function collide(H, b) {
  let worst = null;
  const reach = 7.2;
  for (const w of solids(H)) {
    const c = near(b.x, b.z, w);
    if (c.d > reach + w.r) continue;
    for (const [f, s] of HULL) {
      const p = toWorld(b, f, s);
      const side = f < -6 ? 'b' : s > 0 ? 'r' : 'l';
      const soft = b.fend[side];
      const q = near(p.x, p.z, w);
      const gap = q.d - w.r - (soft ? 0.24 : 0);
      if (gap >= 0 || q.d < 1e-6) continue;
      const nx = q.nx / q.d;
      const nz = q.nz / q.d;
      b.x -= nx * gap * 0.8;
      b.z -= nz * gap * 0.8;
      // מהירות הנקודה בעולם
      const sh = Math.sin(b.h);
      const ch = Math.cos(b.h);
      const vx = b.u * sh + b.v * ch - b.r * (p.z - b.z);
      const vz = -b.u * ch + b.v * sh + b.r * (p.x - b.x);
      const vn = vx * nx + vz * nz;
      if (vn < 0) {
        const j = -vn * (soft ? 0.75 : 1.12);
        const lever = (p.x - b.x) * nz - (p.z - b.z) * nx;
        const k = 1 / (1 + (lever * lever) / 11);
        b.u += j * k * (nx * sh - nz * ch);
        b.v += j * k * (nx * ch + nz * sh);
        b.r += (j * k * lever) / 11;
        b.u *= 0.995;
        if (!worst || -vn > worst.hit) worst = { hit: -vn, side, kind: w.kind, soft, x: p.x, z: p.z };
      }
    }
  }
  return worst;
}
/** המרחק הקטן ביותר מהגוף לכל דבר מוצק (לחיישן שעל המסך) */
export function clearance(H, b) {
  let min = 99;
  for (const w of solids(H)) {
    if (near(b.x, b.z, w).d > 22 + w.r) continue;
    for (const [f, s] of HULL) {
      const p = toWorld(b, f, s);
      min = Math.min(min, near(p.x, p.z, w).d - w.r);
    }
  }
  return min;
}
/** איפה היאכטה ביחס לעגינה: כמה בפנים, כמה ישרה */
export function inBerth(q, b) {
  const dx = b.x - q.x;
  const dz = b.z - q.z;
  const al = Math.sin(q.h) * dx - Math.cos(q.h) * dz;
  const ac = Math.cos(q.h) * dx + Math.sin(q.h) * dz;
  const turn = Math.abs(Math.sin(b.h - q.h));
  return { al, ac, ok: Math.abs(al) < (q.kind === 'side' ? 6 : 1.5) && Math.abs(ac) < (q.kind === 'side' ? 1.35 : 1.2) && turn < 0.17, turn };
}
export const depthAt = (H, x, z) => {
  const o = 0.4 * Math.sin(x * 0.03) + 0.3 * Math.sin(z * 0.045 + 1);
  if (!H) return 180 + 40 * o;
  return z < MOUTH ? 4.4 + o + z * 0.006 : Math.min(60, 5.7 + o + (z - MOUTH) * 0.05);
};
