// העיר כנתונים: כמה בנוי בכל מקום, רשת הרחובות, והבניינים של כל רובע. בלי ציור – הציור ב-three/cityMesh.js
// רשת הרחובות מצוירת גם בשיידר הקרקע (three/glsl.js, פונקציה streets) – שינוי במספרים כאן חייב להיות גם שם (בדיקה מוודאת)
import { clamp, fbm, ihash, lerp, noise2, rng, smooth, toLatLon, toXZ } from './geo.js';
import { CITIES, METROS, PARKS, ROADS, TOWERS } from './places.js';
import { MARKS } from './landmarks.js';

export const BU = 104;          // אורך בלוק
export const BV = 80;           // רוחב בלוק
export const CI = 8;            // בלוקים ברובע
export const CJ = 10;
export const WARP = [38, 0.0043, 1.3, 16, 0.0131, 0, 38, 0.0037, 0.7, 16, 0.0113, 2.1];
export const TYPE = { c: 0, s: 1, h: 2, i: 3, o: 4 };
export const roadU = (i) => (((i % 5) + 5) % 5 === 0 ? 14 : 6.5);
export const roadV = (j) => (((j % 6) + 6) % 6 === 0 ? 12 : 6);

export const metros = METROS.map(([la, lo, a], id) => {
  const [x, z] = toXZ(la, lo);
  const t = (a * Math.PI) / 180;
  return { id, x, z, c: Math.cos(t), s: Math.sin(t) };
});
export function metroAt(x, z) {
  let best = metros[0];
  let bd = Infinity;
  for (const m of metros) {
    const d = (x - m.x) ** 2 + (z - m.z) ** 2;
    if (d < bd) {
      bd = d;
      best = m;
    }
  }
  return best;
}
const fu = (v) => WARP[0] * Math.sin(v * WARP[1] + WARP[2]) + WARP[3] * Math.sin(v * WARP[4] + WARP[5]);
const fv = (u) => WARP[6] * Math.sin(u * WARP[7] + WARP[8]) + WARP[9] * Math.sin(u * WARP[10] + WARP[11]);
export function toStreet(m, x, z) {
  const px = x - m.x;
  const pz = z - m.z;
  const u = m.c * px + m.s * pz;
  const v = -m.s * px + m.c * pz;
  return [u + fu(v), v + fv(u)];
}
export function fromStreet(m, U, V) {
  let u = U;
  let v = V;
  for (let k = 0; k < 12; k += 1) {
    u = U - fu(v);
    v = V - fv(u);
  }
  return [m.x + m.c * u - m.s * v, m.z + m.s * u + m.c * v];
}

/** אינדקס מרחבי פשוט: תא -> רשימה */
class Bins {
  constructor(size) {
    this.size = size;
    this.map = new Map();
  }
  add(x, z, r, item) {
    const s = this.size;
    for (let i = Math.floor((x - r) / s); i <= Math.floor((x + r) / s); i += 1) {
      for (let j = Math.floor((z - r) / s); j <= Math.floor((z + r) / s); j += 1) {
        const k = `${i},${j}`;
        if (!this.map.has(k)) this.map.set(k, []);
        this.map.get(k).push(item);
      }
    }
  }
  at(x, z) {
    return this.map.get(`${Math.floor(x / this.size)},${Math.floor(z / this.size)}`) || [];
  }
}

const segDist = (x, z, a, b) => {
  const dx = b[0] - a[0];
  const dz = b[1] - a[1];
  const t = clamp(((x - a[0]) * dx + (z - a[1]) * dz) / (dx * dx + dz * dz || 1), 0, 1);
  return Math.hypot(x - a[0] - dx * t, z - a[1] - dz * t);
};

/** מעביר קו נקודות לעקומה חלקה עם נקודה כל step מטרים */
export function smoothPath(p, step) {
  const out = [];
  for (let i = 0; i < p.length - 1; i += 1) {
    const a = p[Math.max(0, i - 1)];
    const b = p[i];
    const c = p[i + 1];
    const d = p[Math.min(p.length - 1, i + 2)];
    const n = Math.max(1, Math.round(Math.hypot(c[0] - b[0], c[1] - b[1]) / step));
    for (let k = 0; k < n; k += 1) {
      const t = k / n;
      const f = (q) => 0.5 * (2 * b[q] + (c[q] - a[q]) * t + (2 * a[q] - 5 * b[q] + 4 * c[q] - d[q]) * t * t + (3 * b[q] - a[q] - 3 * c[q] + d[q]) * t * t * t);
      out.push([f(0), f(1)]);
    }
  }
  out.push(p[p.length - 1]);
  return out;
}

export class Country {
  constructor(terrain) {
    this.t = terrain;
    this.cityBins = new Bins(8000);
    for (const [name, la, lo, r, d, k] of CITIES) {
      const [x, z] = toXZ(la, lo);
      this.cityBins.add(x, z, r * 1.4, { name, x, z, r, d, k: TYPE[k] });
    }
    this.towerBins = new Bins(4000);
    for (const [la, lo, r, h, p] of TOWERS) {
      const [x, z] = toXZ(la, lo);
      this.towerBins.add(x, z, r, { x, z, r, h, p });
    }
    this.parkBins = new Bins(4000);
    for (const [a, b, c, d, r] of PARKS) {
      const p = toXZ(a, b);
      const q = toXZ(c, d);
      this.parkBins.add((p[0] + q[0]) / 2, (p[1] + q[1]) / 2, r + Math.hypot(p[0] - q[0], p[1] - q[1]) / 2 + 50, { p, q, r });
    }
    this.roads = ROADS.map((rd) => {
      // נקודה עם ערך שלישי נשארת במקומה (לא נדחפת לקו החוף)
      let pts = rd.pts.map(([la, lo, free]) => {
        const p = toXZ(la, lo);
        return rd.push && !free ? terrain.offWater(p[0], p[1], rd.push, true) : p;
      });
      pts = smoothPath(pts, 60).map(([x, z]) => (rd.push ? terrain.offWater(x, z, rd.push, terrain.shore(x, z) < rd.push * 3) : terrain.offWater(x, z, 60)));
      // החלקה אחרי הדחיפה מהמים
      for (let k = 0; k < 6; k += 1) {
        pts = pts.map((p, i) => (i === 0 || i === pts.length - 1 ? p : [(pts[i - 1][0] + p[0] * 2 + pts[i + 1][0]) / 4, (pts[i - 1][1] + p[1] * 2 + pts[i + 1][1]) / 4]));
      }
      pts = pts.map(([x, z]) => terrain.offWater(x, z, 35));
      const len = [0];
      for (let i = 1; i < pts.length; i += 1) len.push(len[i - 1] + Math.hypot(pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]));
      return { ...rd, pts, len };
    });
    this.roadBins = new Bins(400);
    for (const r of this.roads) {
      for (let i = 0; i < r.pts.length - 1; i += 1) this.roadBins.add(r.pts[i][0], r.pts[i][1], 170, { a: r.pts[i], b: r.pts[i + 1], half: r.half });
    }
    // ציון דרך של יעד באירופה קיים רק אחרי שהאזור נטען
    this.marks = MARKS.map((m) => {
      const [x, z] = toXZ(m.lat, m.lon);
      return { ...m, x, z };
    });
    this.village = new Map();
  }

  /** כמה מדברי המקום, 0..1 */
  arid(x, z, h = 0) {
    const [la, lo] = toLatLon(x, z);
    const n = (noise2(x / 5000, z / 5000, 5) - 0.5) * 0.25;
    const south = clamp((31.78 - la) / 0.55 + n, 0, 1);
    const rift = clamp((lo - 35.27) / 0.12, 0, 1) * clamp((32.55 - la) / 0.35 + n, 0, 1) * clamp((520 - h) / 300, 0, 1);
    return Math.max(south, rift);
  }

  villageAt(x, z) {
    const S = 4200;
    const i = Math.floor(x / S);
    const j = Math.floor(z / S);
    const k = `${i},${j}`;
    if (!this.village.has(k)) {
      const r = rng(i * 7919 + j * 104729);
      const cx = (i + 0.25 + r() * 0.5) * S;
      const cz = (j + 0.25 + r() * 0.5) * S;
      const h = this.t.height(cx, cz);
      const ok = r() < lerp(0.62, 0.05, this.arid(cx, cz, h)) && this.t.shore(cx, cz) > 700 && ((cx > -60000 && cx < 82000) || cx < -500000);
      this.village.set(k, ok ? { x: cx, z: cz, r: 330 + r() * 330, d: 0.5, k: 2, name: '' } : null);
    }
    return this.village.get(k);
  }

  /** [צפיפות 0..1, סוג] */
  urban(x, z) {
    let u = 0;
    let type = 0;
    const list = this.cityBins.at(x, z);
    const w = 0.78 + noise2(x / 850, z / 850, 9) * 0.5;
    const v = this.villageAt(x, z);
    for (let q = 0; q <= list.length; q += 1) {
      const c = q < list.length ? list[q] : v;
      if (!c) continue;
      const e = Math.hypot(x - c.x, z - c.z) / (c.r * w);
      const val = c.d * (1 - smooth(0.78, 1.04, e));
      if (val > u) {
        u = val;
        type = c.k;
      }
    }
    return [u, type];
  }

  park(x, z) {
    let m = 0;
    for (const p of this.parkBins.at(x, z)) m = Math.max(m, 1 - smooth(p.r - 25, p.r + 25, segDist(x, z, p.p, p.q)));
    return m;
  }

  roadDist(x, z) {
    let m = 999;
    for (const s of this.roadBins.at(x, z)) m = Math.min(m, segDist(x, z, s.a, s.b) - s.half);
    return m;
  }

  runwayDist(x, z) {
    let m = 9999;
    for (const r of this.t.air || []) {
      const px = x - r.x;
      const pz = z - r.z;
      if (Math.abs(px) > 3500 || Math.abs(pz) > 3500) continue;
      m = Math.min(m, Math.hypot(Math.max(0, Math.abs(px * r.dx + pz * r.dz) - r.len / 2), Math.max(0, Math.abs(px * r.dz - pz * r.dx) - r.w / 2)));
    }
    return m;
  }

  /** יער / חורש 0..1 */
  forest(x, z, arid, slope) {
    if (arid > 0.7) return 0;
    const n = fbm(x / 1900, z / 1900, 21);
    return clamp((n - 0.52) * 7, 0, 1) * (1 - arid) * clamp(slope * 7, 0.12, 1);
  }

  towerAt(x, z) {
    for (const t of this.towerBins.at(x, z)) if (Math.hypot(x - t.x, z - t.z) < t.r) return t;
    return null;
  }

  /** הבניינים והעצים של רובע אחד. coarse = גושים גדולים לרובע רחוק */
  quarter(m, qi, qj, coarse) {
    const B = [];
    const trees = [];
    const T = this.t;
    let any = false;
    for (let i = qi * CI; i < (qi + 1) * CI; i += 1) {
      for (let j = qj * CJ; j < (qj + 1) * CJ; j += 1) {
        const u0 = i * BU + roadU(i);
        const u1 = (i + 1) * BU - roadU(i + 1);
        const v0 = j * BV + roadV(j);
        const v1 = (j + 1) * BV - roadV(j + 1);
        const [cx, cz] = fromStreet(m, (u0 + u1) / 2, (v0 + v1) / 2);
        const [urb, type] = this.urban(cx, cz);
        if (urb < 0.22) continue;
        if (metroAt(cx, cz) !== m) continue;
        any = true;
        const parkish = ihash(i, j, 3) < 0.07 || this.park(cx, cz) > 0.5;
        const r = rng(Math.floor(ihash(i, j, 11) * 1e9) + m.id * 31);
        const rot = this.blockAngle(m, cx, cz);
        const dry = this.arid(cx, cz);
        const west = T.shore(cx, cz) < 900;
        // עץ: [x, y, z, גודל, אקראי, דקל]. דקלים ליד הים ובדרום
        const tree = (x, z, s) => {
          if (this.runwayDist(x, z) < 380) return;
          const q = r();
          trees.push([x, T.height(x, z), z, s, q, (q * 31) % 1 < (west ? 0.34 : 0.08 + 0.3 * dry) ? 1 : 0]);
        };
        const put = (U, V, w, d, h, style, shape, margin = 9) => {
          const [x, z] = fromStreet(m, U, V);
          const R = Math.max(w, d) / 2;
          if (T.shore(x, z) < 62 + R) return false;
          if (this.roadDist(x, z) < R + margin || this.runwayDist(x, z) < 330 + h * 2) return false;
          if (this.park(x, z) > 0.4) return false;
          for (const k of this.marks) if (Math.hypot(x - k.x, z - k.z) < k.clear + R) return false;
          const e = R * 0.7;
          const a = T.height(x - e, z - e);
          const b = T.height(x + e, z + e);
          const c = T.height(x + e, z - e);
          const f = T.height(x - e, z + e);
          const lo = Math.min(a, b, c, f);
          B.push({ x, y: lo - 1.5, z, w, d, h: h + 1.5 + (Math.max(a, b, c, f) - lo) * 0.5, rot, style, shape, seed: r() });
          return true;
        };
        if (parkish) {
          if (!coarse) {
            for (let k = 0; k < 34; k += 1) {
              const [x, z] = fromStreet(m, lerp(u0, u1, r()), lerp(v0, v1, r()));
              if (T.shore(x, z) > 45 && this.roadDist(x, z) > 6) tree(x, z, 0.8 + r() * 0.8);
            }
          }
          continue;
        }
        const W = u1 - u0;
        const D = v1 - v0;
        const tw = this.towerAt(cx, cz);
        if (tw && r() < tw.p) {
          // מגדל, עם מסד נמוך סביבו
          const h = tw.h * (0.5 + 0.5 * r() ** 1.3);
          const s = 24 + r() * 12;
          const shape = r() < 0.16 ? 1 : r() < 0.4 ? 3 : 0;
          const ox = (r() - 0.5) * (W - s - 14);
          const oz = (r() - 0.5) * (D - s - 14) * 0.7;
          put((u0 + u1) / 2 + ox, (v0 + v1) / 2 + oz, s, s * (0.8 + r() * 0.5), h, r() < 0.72 ? 1 : 4, shape);
          if (r() < 0.75) put((u0 + u1) / 2, (v0 + v1) / 2, W * 0.86, D * 0.8, 7 + r() * 9, 4, 0);
          for (let k = 0; !coarse && k < 14; k += 1) {
            const v = r();
            const [x, z] = fromStreet(m, k % 4 < 3 ? lerp(u0, u1, v) : v < 0.5 ? u0 + 1.5 : u1 - 1.5, k % 4 < 3 ? (k % 2 ? v0 - 1.2 : v1 + 1.2) : lerp(v0, v1, r()));
            if (T.shore(x, z) > 60 && this.roadDist(x, z) > 5) tree(x, z, 0.6 + r() * 0.6);
          }
          continue;
        }
        if (coarse) {
          // ברקע הרחוק: 2 גושים לבלוק במקום 8
          const hh = type === 2 ? 6 : type === 3 ? 9 : 9 + 17 * r() * urb;
          put(lerp(u0, u1, 0.25), (v0 + v1) / 2, W * 0.4, D * 0.72, hh, type === 1 || type === 4 ? 2 : 0, 0);
          put(lerp(u0, u1, 0.75), (v0 + v1) / 2, W * 0.4, D * 0.72, hh * (0.7 + r() * 0.6), type === 1 || type === 4 ? 2 : 0, 0);
          continue;
        }
        if (type === 3) {
          const n = 1 + Math.floor(r() * 2);
          for (let k = 0; k < n; k += 1) put(lerp(u0, u1, (k + 0.5) / n), (v0 + v1) / 2, (W / n) * 0.82, D * (0.6 + r() * 0.25), 7 + r() * 7, 3, 0);
          continue;
        }
        const house = type === 2 || (urb < 0.55 && type !== 4);
        const nu = type === 4 ? 6 : house ? 4 : 4;
        const nv = type === 4 ? 4 : 2;
        const base = type === 4 ? 6.5 : house ? 5.5 : type === 1 ? 12 : 11 + noise2(cx / 700, cz / 700, 4) * 9;
        for (let a = 0; a < nu; a += 1) {
          for (let b = 0; b < nv; b += 1) {
            if (r() > (house ? 0.86 : 0.97) * smooth(0.12, 0.5, urb)) {
              if (r() < 0.7) {
                const [x, z] = fromStreet(m, lerp(u0, u1, (a + 0.5) / nu), lerp(v0, v1, (b + 0.5) / nv));
                if (T.shore(x, z) > 45 && this.roadDist(x, z) > 6) tree(x, z, 0.7 + r() * 0.6);
              }
              continue;
            }
            const lw = W / nu;
            const ld = D / nv;
            const tall = !house && type === 0 && r() < 0.045;
            const w = lw * (type === 4 ? 0.96 : house ? 0.46 + r() * 0.12 : 0.72 + r() * 0.17);
            const d = ld * (type === 4 ? 0.95 : house ? 0.36 + r() * 0.1 : 0.66 + r() * 0.19);
            const floors = tall ? 11 + Math.floor(r() * 9) : Math.max(1, Math.round((base * (0.72 + r() * 0.62)) / 3.1));
            const U = lerp(u0, u1, (a + 0.5) / nu) + (r() - 0.5) * 2;
            const V = lerp(v0, v1, (b + 0.5) / nv) + (r() - 0.5) * 3;
            const st = type === 1 || type === 4 ? 2 : tall && r() < 0.4 ? 1 : 0;
            const tiled = house && r() < 0.5;
            const ok = put(U, V, w, d, floors * 3.1 + 0.9, st, tiled ? 2 : 0, 5);
            if (ok) this.extras(B, r, { floors, house, tiled, st });
            else if (!coarse) {
              // מקום פנוי ליד ציון דרך או כביש: עצים במקום מגרש ריק
              for (let k = 0; k < 2; k += 1) {
                const [x, z] = fromStreet(m, U + (r() - 0.5) * lw * 0.8, V + (r() - 0.5) * ld * 0.8);
                if (T.shore(x, z) > 60 && this.roadDist(x, z) > 5 && this.runwayDist(x, z) > 330 && !this.marks.some((q) => Math.hypot(x - q.x, z - q.z) < Math.min(q.clear, 100))) tree(x, z, 0.7 + r() * 0.7);
              }
              continue;
            }
            if (!coarse && r() < (house ? 0.9 : 0.6)) {
              // עץ או שיח בחצר, בין הבניינים
              const [x, z] = fromStreet(m, U + (r() < 0.5 ? -1 : 1) * (w / 2 + 1.6), V + (r() - 0.5) * ld);
              if (T.shore(x, z) > 45 && this.roadDist(x, z) > 4) tree(x, z, 0.45 + r() * 0.5);
            }
          }
        }
        // עצי רחוב
        const nt = house ? 9 : type === 1 ? 8 : 15;
        for (let k = 0; k < nt; k += 1) {
          const [x, z] = fromStreet(m, lerp(u0, u1, r()), r() < 0.5 ? v0 - 1.5 : v1 + 1.5);
          if (T.shore(x, z) > 45 && this.roadDist(x, z) > 6 && this.runwayDist(x, z) > 200) tree(x, z, 0.6 + r() * 0.6);
        }
      }
    }
    return any ? { B, trees } : null;
  }

  /** שוברים את הקופסה: דירת גג, גוש מרפסות בולט ואגף נמוך. part = חלק של בניין, בלי מתקני גג משלו */
  extras(B, r, { floors, house, tiled, st }) {
    const b = B[B.length - 1];
    const c = Math.cos(b.rot);
    const s = Math.sin(b.rot);
    const part = (u, v, w, d, h, y = 0) => {
      B.push({ x: b.x + u * c + v * s, y: b.y + y, z: b.z - u * s + v * c, w, d, h, rot: b.rot, style: st, shape: 0, seed: b.seed, part: 1 });
    };
    if (house) {
      if (!tiled && floors > 1 && r() < 0.6) part((r() - 0.5) * b.w * 0.4, (r() - 0.5) * b.d * 0.4, b.w * 0.55, b.d * 0.6, 2.7, b.h);
      else if (r() < 0.45) part((r() < 0.5 ? -1 : 1) * b.w * 0.5, (r() - 0.5) * b.d * 0.4, b.w * 0.42, b.d * 0.55, 4.6);
      return;
    }
    if (floors > 2 && r() < 0.42) {
      b.top = 1;
      part((r() - 0.5) * b.w * 0.3, (r() - 0.5) * b.d * 0.3, b.w * (0.4 + r() * 0.25), b.d * (0.45 + r() * 0.25), 3, b.h);
    }
    if (floors > 2 && st !== 1) {
      const side = r() < 0.5 ? -1 : 1;
      for (const e of r() < 0.6 ? [side, -side] : [side]) part((r() - 0.5) * b.w * 0.4, e * (b.d / 2 + 0.55), b.w * (0.3 + r() * 0.22), 1.5, b.h - 0.9 - (r() < 0.4 ? 3.1 : 0));
    }
  }

  blockAngle(m, x, z) {
    // כיוון ציר ה-u בעולם אחרי העיקול
    const [U, V] = toStreet(m, x, z);
    const a = fromStreet(m, U - 20, V);
    const b = fromStreet(m, U + 20, V);
    return -Math.atan2(b[1] - a[1], b[0] - a[0]);
  }
}

/** האם נקודה (עם שוליים) בתוך בניין */
export function hit(b, x, y, z, pad) {
  if (y > b.y + b.h + pad * 0.3) return false;
  const dx = x - b.x;
  const dz = z - b.z;
  const c = Math.cos(b.rot);
  const s = Math.sin(b.rot);
  const u = dx * c - dz * s;
  const v = dx * s + dz * c;
  if (b.shape === 1) return Math.hypot(u, v) < b.w / 2 + pad;
  return Math.abs(u) < b.w / 2 + pad && Math.abs(v) < b.d / 2 + pad;
}
