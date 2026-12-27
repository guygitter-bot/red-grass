// פני השטח: קריאת הקבצים מ-public/world ודגימת גובה ומרחק מהחוף בכל נקודה בארץ
import { clamp, lerp, smooth, toXZ } from './geo.js';
import { AIRPORTS } from './places.js';

/** פורס קובץ (אחרי gunzip): גובה ברבעי מטר + מרחק מהחוף ב-8 מטר, שניהם כהפרשים */
export function decode(raw, meta) {
  const { nx, nz } = meta;
  const n = nx * nz;
  const h = new Int16Array(n);
  const d = new Int8Array(n);
  let first = 0;
  for (let j = 0; j < nz; j += 1) {
    let acc = 0;
    let ad = 0;
    for (let i = 0; i < nx; i += 1) {
      const k = j * nx + i;
      const v = ((raw[k] | (raw[n + k] << 8)) << 16) >> 16;
      if (i === 0) {
        first = j === 0 ? v : (first + v) | 0;
        acc = first;
      } else acc += v;
      h[k] = acc;
      ad = (ad + raw[2 * n + k]) & 255;
      d[k] = ad;
    }
  }
  return { ...meta, h, d };
}

const bil = (a, nx, i, j, u, v) => {
  const k = j * nx + i;
  return lerp(lerp(a[k], a[k + 1], u), lerp(a[k + nx], a[k + nx + 1], u), v);
};

const RUNWAYS = AIRPORTS.flatMap((a) => a.runways.map((r) => {
  const [x, z] = toXZ(r.lat, r.lon);
  const t = (r.hdg * Math.PI) / 180;
  return { ...r, air: a, x, z, dx: Math.sin(t), dz: -Math.cos(t) };
}));

export class Terrain {
  constructor(base, patches = []) {
    this.base = base;
    this.patches = [];
    patches.forEach((p) => {
      this.add(p);
    });
    this.level();
  }

  add(p) {
    this.patches.push({ ...p, x1: p.x0 + (p.nx - 1) * p.step, z1: p.z0 + (p.nz - 1) * p.step });
  }

  /** מוסיף יעד מחוץ לארץ (כמה כתמים) ומחשב מחדש את גובה המסלולים שלו */
  addRegion(patches, id) {
    (this.regions ||= new Set()).add(id);
    patches.forEach((p) => {
      this.add(p);
    });
    this.level();
  }

  /** קובע את גובה המסלולים לפי השטח עצמו */
  level() {
    this.air = [];
    const byAir = new Map();
    for (const r of RUNWAYS) {
      if (!byAir.has(r.air.id)) byAir.set(r.air.id, Math.max(this.raw(r.x, r.z)[0], this.raw(r.x, r.z)[1] > -50 && r.air.sea ? 3 : -999));
      this.air.push({ ...r, y: byAir.get(r.air.id) });
    }
  }

  sample(g, x, z) {
    const fx = clamp((x - g.x0) / g.step, 0, g.nx - 1.001);
    const fz = clamp((z - g.z0) / g.step, 0, g.nz - 1.001);
    const i = Math.floor(fx);
    const j = Math.floor(fz);
    return [bil(g.h, g.nx, i, j, fx - i, fz - j) / 4, bil(g.d, g.nx, i, j, fx - i, fz - j) * 8];
  }

  /** [גובה, מרחק מהחוף] בלי תיקון של שדות תעופה */
  raw(x, z) {
    const a = this.sample(this.base, x, z);
    // מערבית לקצה המפה: ים פתוח
    if (x < this.base.x0) a[1] = Math.min(a[1], -1000);
    for (const p of this.patches) {
      const e = Math.min(x - p.x0, p.x1 - x, z - p.z0, p.z1 - z);
      if (e > 0) {
        const t = smooth(0, 1200, e);
        const b = this.sample(p, x, z);
        a[0] = lerp(a[0], b[0], t);
        a[1] = lerp(a[1], b[1], t);
      }
    }
    return a;
  }

  at(x, z) {
    const a = this.raw(x, z);
    if (!this.air) return a;
    for (const r of this.air) {
      const px = x - r.x;
      const pz = z - r.z;
      if (Math.abs(px) > 3500 || Math.abs(pz) > 3500) continue;
      const u = Math.max(0, Math.abs(px * r.dx + pz * r.dz) - r.len / 2 - 120);
      const v = Math.max(0, Math.abs(px * r.dz - pz * r.dx) - (r.air.big ? 350 : 220));
      const e = Math.hypot(u, v);
      if (e < 450) {
        const t = 1 - smooth(20, 450, e);
        a[0] = lerp(a[0], r.y, t);
        if (e < 60) a[1] = Math.max(a[1], 60);
      }
    }
    return a;
  }

  height(x, z) {
    return this.at(x, z)[0];
  }

  shore(x, z) {
    return this.at(x, z)[1];
  }

  /** מרחיק נקודה מהמים עד למרחק הרצוי מהחוף (לכבישים) */
  offWater(x, z, want, both = false) {
    let px = x;
    let pz = z;
    for (let i = 0; i < 40; i += 1) {
      const d = this.shore(px, pz);
      const e = want - d;
      if (Math.abs(e) < 8 || (e < 0 && !both)) break;
      const gx = this.shore(px + 60, pz) - this.shore(px - 60, pz);
      const gz = this.shore(px, pz + 60) - this.shore(px, pz - 60);
      const g = Math.hypot(gx, gz);
      if (g < 1) {
        px += 200;
        continue;
      }
      px += (gx / g) * clamp(e, -200, 200);
      pz += (gz / g) * clamp(e, -200, 200);
    }
    return [px, pz];
  }
}
