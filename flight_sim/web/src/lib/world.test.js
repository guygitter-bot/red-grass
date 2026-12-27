import { readFileSync } from 'node:fs';
import { gunzipSync } from 'node:zlib';
import { describe, expect, it } from 'vitest';
import { decode, Terrain } from './terrain.js';
import { BU, BV, CI, CJ, Country, fromStreet, hit, metroAt, toStreet, WARP } from './city.js';
import { AIRPORTS, CITIES, STARTS } from './places.js';
import { AZRIELI, MARKS } from './landmarks.js';
import { toXZ } from './geo.js';
import { layout, pavedAt, runwayName, stand, taxiRoute, toLocal } from './airport.js';

const dir = new URL('../../public/world/', import.meta.url);
const meta = JSON.parse(readFileSync(new URL('world.json', dir)));
const load = (m) => decode(new Uint8Array(gunzipSync(readFileSync(new URL(`${m.id}.bin`, dir)))), m);
const T = new Terrain(load(meta.base), meta.patches.map(load));
const regions = JSON.parse(readFileSync(new URL('regions.json', dir)));
for (const id of Object.keys(regions)) T.addRegion(regions[id].map(load));
const C = new Country(T);
const at = (la, lo) => T.at(...toXZ(la, lo));

describe('הארץ', () => {
  it('גבהים אמיתיים', () => {
    expect(at(31.778, 35.23)[0]).toBeGreaterThan(680);       // ירושלים
    expect(at(33.41, 35.85)[0]).toBeGreaterThan(1900);      // החרמון
    expect(at(31.5, 35.48)[0]).toBeCloseTo(-412, 0);        // ים המלח
    expect(at(32.82, 35.59)[0]).toBeCloseTo(-210, 0);       // הכנרת
    expect(at(32.08, 34.7)).toEqual([0, expect.any(Number)]);
    expect(at(32.08, 34.7)[1]).toBeLessThan(-900);
    expect(at(32.5, 35.52)[1]).toBeGreaterThan(300);        // עמק בית שאן מתחת לפני הים – אבל יבשה
    expect(at(31.3156, 35.3535)[0]).toBeGreaterThan(-20);   // ראש מצדה
  });
  it('כל עיר ושדה תעופה על היבשה', () => {
    for (const [n, la, lo] of CITIES) expect(at(la, lo)[1], `${n} ${la},${lo}`).toBeGreaterThan(0);
    for (const a of AIRPORTS) for (const r of a.runways) expect(at(r.lat, r.lon)[1], a.name).toBeGreaterThan(30);
  });
  it('מסלולים שטוחים', () => {
    for (const r of T.air) for (const k of [-0.48, 0, 0.48]) expect(T.height(r.x + r.dx * r.len * k, r.z + r.dz * r.len * k)).toBeCloseTo(r.y, 1);
  });
  it('שום כביש לא חוצה מסלול, מסלול הסעה או מסוף', () => {
    for (const r of T.air) {
      const p = layout(r);
      for (const rd of C.roads) {
        for (const [x, z] of rd.pts) {
          const [u, v] = toLocal(r, x, z);
          const bad = Math.abs(u) < r.len / 2 + 250 && v * p.s > -150 && v * p.s < p.face + 60;
          expect(bad, `כביש ${rd.id} ב${r.air.name} ${r.hdg}: ${Math.round(u)},${Math.round(v)}`).toBe(false);
        }
      }
    }
  });
  it('הסעה מכל שער: רק על אספלט, שטוח, ועד קצה המסלול', () => {
    for (const r of T.air) {
      for (const g of layout(r).gates) {
        for (const dir of [1, -1]) {
          const way = [stand(r, g, { len: 38.6 }), ...taxiRoute(r, g, dir)];
          for (let i = 0; i < way.length - 1; i += 1) {
            for (let t = 0; t <= 1; t += 0.02) {
              const x = way[i].x + (way[i + 1].x - way[i].x) * t;
              const z = way[i].z + (way[i + 1].z - way[i].z) * t;
              expect(pavedAt(T.air, x, z), `${r.air.id} ${g.name} ${i}`).toBeGreaterThanOrEqual(0);
              expect(T.height(x, z)).toBeCloseTo(r.y, 1);
            }
          }
        }
      }
    }
    expect([84, 264, 122, 356, 12].map(runwayName)).toEqual(['08', '26', '12', '36', '01']);
  });
  it('נקודת פתיחה באוויר תמיד מעל הקרקע, גם 15 שניות קדימה', () => {
    for (const s of STARTS) {
      const [x, z] = toXZ(s.lat, s.lon);
      const h = (s.hdg * Math.PI) / 180;
      for (let d = 0; d < 3800; d += 100) expect(s.alt - T.height(x + Math.sin(h) * d, z - Math.cos(h) * d), `${s.name} ${d}`).toBeGreaterThan(70);
    }
  });
  it('כבישים לא עוברים במים', () => {
    for (const r of C.roads) {
      const wet = r.pts.filter(([x, z]) => T.shore(x, z) < 0).length;
      expect(wet / r.pts.length, r.id).toBeLessThan(0.01);
    }
  });
});

describe('העיר', () => {
  it('רשת הרחובות הפיכה', () => {
    const m = metroAt(0, -50000);
    const p = fromStreet(m, 812, -433);
    const q = toStreet(m, ...p);
    expect(q[0]).toBeCloseTo(812, 2);
    expect(q[1]).toBeCloseTo(-433, 2);
  });
  const near = (la, lo) => {
    const [x, z] = toXZ(la, lo);
    const m = metroAt(x, z);
    const [U, V] = toStreet(m, x, z);
    const qi = Math.floor(U / BU / CI);
    const qj = Math.floor(V / BV / CJ);
    const out = [];
    for (let i = -1; i <= 1; i += 1) for (let j = -1; j <= 1; j += 1) out.push(...(C.quarter(m, qi + i, qj + j, false)?.B || []));
    return out;
  };
  it('תל אביב צפופה, אותה עיר בכל פעם, ובלי בניינים בים או על איילון', () => {
    const b = near(32.074, 34.785);
    expect(b.length).toBeGreaterThan(1500);
    expect(near(32.074, 34.785)).toEqual(b);
    for (const q of b) {
      expect(T.shore(q.x, q.z)).toBeGreaterThan(40);
      expect(C.roadDist(q.x, q.z)).toBeGreaterThan(5);
    }
    expect(b.filter((q) => q.h > 70).length).toBeGreaterThan(20);
  });
  it('אפשר לעבור בין מגדלי עזריאלי: אין שום בניין בדרך', () => {
    const [x, z] = toXZ(MARKS[0].lat, MARKS[0].lon);
    const b = near(MARKS[0].lat, MARKS[0].lon);
    const mid = [(AZRIELI[0].dx + AZRIELI[2].dx) / 2, (AZRIELI[0].dz + AZRIELI[2].dz) / 2];
    for (const q of b) expect(hit(q, x + mid[0], 90, z + mid[1], 8)).toBe(false);
    for (let i = 0; i < 3; i += 1) {
      const a = AZRIELI[i];
      const c = AZRIELI[(i + 1) % 3];
      expect(Math.hypot(a.dx - c.dx, a.dz - c.dz) - a.r - c.r).toBeGreaterThan(45);
    }
  });
  it('השיידר משתמש באותם מספרים של רשת הרחובות', () => {
    const g = readFileSync(new URL('../three/glsl.js', import.meta.url), 'utf8');
    expect(g).toContain('WARP');
    expect(WARP.length).toBe(12);
  });
});
