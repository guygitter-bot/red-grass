import { describe, expect, it } from 'vitest';
import { G, K, height, newSea, seaFor, stepSea } from './waves.js';
import { newBoat, newCtl, speedKn, stepBoat } from './yacht.js';
import { PIERS, clearance, collide, makeHarbor, way } from './harbor.js';
import { HOME, PORTS, WORLD, route } from './ports.js';

const D = Math.PI / 180;
const flat = newSea(0);
flat.h = 0;
const run = (b, c, wind, s, o) => {
  for (let i = 0; i < s * 60; i += 1) stepBoat(b, c, wind, flat, 1 / 60, o);
  return b;
};
const none = { from: 0, v: 0 };

describe('מנוע והגה', () => {
  it('מגיע למהירות סבירה, ונעצר עם הילוך אחורי ולא מיד', () => {
    const c = { ...newCtl(), lever: 1 };
    const b = run(newBoat(), c, none, 40);
    expect(speedKn(b)).toBeGreaterThan(6.3);
    expect(speedKn(b)).toBeLessThan(8.6);
    b.u = 1.5;
    c.lever = -0.7;
    let t = 0;
    while (b.u > 0 && t < 60) {
      run(b, c, none, 0.1);
      t += 0.1;
    }
    expect(t).toBeGreaterThan(3);
    expect(t).toBeLessThan(15);
  });
  it('בלי תנועה ובלי מנוע ההגה לא עושה כלום; נגיעת גז עם הגה מסובבת כמעט במקום', () => {
    const c = { ...newCtl(), wheel: 1 };
    const b = run(newBoat(), c, none, 10);
    expect(Math.abs(b.h)).toBeLessThan(0.01);
    c.lever = 0.6;
    run(b, c, none, 4);
    expect(b.h).toBeGreaterThan(10 * D);
    expect(Math.hypot(b.x, b.z)).toBeLessThan(5);
  });
  it('הגה ימינה פונה ימינה, ובנסיעה לאחור הירכתיים הולכות ימינה', () => {
    expect(run(newBoat({ u: 2 }), { ...newCtl(), wheel: 0.5, lever: 0.4 }, none, 3).h).toBeGreaterThan(0.1);
    expect(run(newBoat({ u: -2 }), { ...newCtl(), wheel: 0.8, lever: -0.6 }, none, 4).h).toBeLessThan(-0.05);
  });
  it('המדחף באחורה מושך את הירכתיים שמאלה', () => {
    expect(run(newBoat(), { ...newCtl(), lever: -0.8 }, none, 4).h).toBeGreaterThan(0.02);
  });
  it('רוח מהצד סוחפת, ועם עזרה סוחפת פחות', () => {
    const w = { from: 90 * D, v: 6 };
    const a = run(newBoat(), newCtl(), w, 15);
    const e = run(newBoat(), newCtl(), w, 15, { ease: true });
    expect(a.x).toBeLessThan(-1.5);
    expect(e.x).toBeGreaterThan(a.x * 0.7);
  });
});

describe('מפרשים', () => {
  const sailAt = (deg, v = 7.6, o = {}) => {
    const c = { ...newCtl(), sails: true, keep: deg * D, ...o };
    return run(newBoat({ h: deg * D, hoist: 1 }), c, { from: 0, v }, 70);
  };
  it('מהיר ברוח מהצד, עוצר מול הרוח', () => {
    const kn = [0, 25, 45, 60, 90, 120, 180].map((d) => speedKn(sailAt(d)));
    expect(kn[0]).toBeLessThan(3); // נסחף לאחור
    expect(kn[2]).toBeGreaterThan(4);
    expect(kn[4]).toBeGreaterThan(6);
    expect(kn[4]).toBeLessThan(9.5);
    expect(kn[6]).toBeGreaterThan(3);
    expect(kn[4]).toBeGreaterThan(kn[2]);
  });
  it('נוטה לצד שהרוח לא באה ממנו', () => {
    expect(sailAt(90).heel).toBeGreaterThan(4 * D); // הרוח מצפון, החרטום מזרחה: הרוח משמאל, נטייה לימין
    expect(sailAt(270).heel).toBeLessThan(-4 * D);
  });
  it('מפרש מתוח לא נכון איטי יותר מכיוון אוטומטי', () => {
    expect(speedKn(sailAt(120, 7.6, { auto: false, trim: 0 }))).toBeLessThan(speedKn(sailAt(120)) * 0.9);
  });
  it('בסערה מפרש מלא נקרע, ומצומצם מחזיק', () => {
    expect(sailAt(95, 16).torn).toBe(true);
    const r = sailAt(95, 16, { reef: 2 });
    expect(r.torn).toBe(false);
    expect(speedKn(r)).toBeGreaterThan(5);
    expect(Math.abs(r.heel)).toBeLessThan(40 * D);
    expect(sailAt(45, 8.2).torn).toBe(false);
  });
});

describe('גלים', () => {
  it('הגובה סביר, והים שקט במעגן', () => {
    const s = newSea(1);
    s.h = seaFor(16);
    stepSea(s, 1);
    let hi = 0;
    for (let i = 0; i < 400; i += 1) hi = Math.max(hi, Math.abs(height(s, i * 3.1, i * 1.7)));
    expect(hi).toBeGreaterThan(1.4);
    expect(hi).toBeLessThan(5);
    s.port = 1;
    expect(Math.abs(height(s, 20, 80))).toBeLessThan(0.3);
    expect(K.length).toBe(6);
    expect(G).toBeCloseTo(9.81);
  });
  it('היאכטה לא טסה באוויר ולא שוקעת, גם בסערה', () => {
    const s = newSea(1);
    s.h = seaFor(16);
    const b = newBoat({ u: 3 });
    const c = { ...newCtl(), sails: true, reef: 2, keep: 95 * D };
    for (let i = 0; i < 60 * 60; i += 1) {
      stepSea(s, 1 / 60);
      stepBoat(b, c, { from: 5 * D, v: 16 }, s, 1 / 60);
      if (i > 300) {
        expect(Math.abs(b.y - height(s, b.x, b.z))).toBeLessThan(1.7);
        expect(Math.abs(b.pitch)).toBeLessThan(0.45);
        expect(Math.abs(b.roll)).toBeLessThan(0.95);
      }
    }
  });
});

describe('נמלים', () => {
  it('בכל נמל: העגינות פנויות, והנתיב פנוי ביאכטה שלמה', () => {
    for (const p of PORTS) {
      const H = makeHarbor(p);
      expect(collide(H, newBoat({ x: H.side.x, z: H.side.z, h: Math.PI }))).toBeNull();
      expect(collide(H, newBoat({ x: H.slip.x, z: H.slip.z, h: H.slip.h }))).toBeNull();
      for (const k of ['side', 'slip']) {
        const w = way(H, k);
        w.slice(1).forEach((q, i) => {
          for (let t = 0; t <= 1; t += 0.05) {
            const x = w[i].x + (q.x - w[i].x) * t;
            const z = w[i].z + (q.z - w[i].z) * t;
            expect(clearance(H, newBoat({ x, z, h: Math.atan2(q.x - w[i].x, -(q.z - w[i].z)) })), `${p.id} ${k} ${i}`).toBeGreaterThan(3);
          }
        });
      }
      expect(H.boats.length).toBeGreaterThan(120);
    }
    expect(PIERS.length).toBe(5);
  });
  it('התנגשות דוחפת החוצה, ופנדר מרכך', () => {
    const H = makeHarbor(HOME[0]);
    const hit = (fend) => {
      const b = newBoat({ x: H.side.x + 1, z: 62, h: Math.PI, v: 0.9, fend: { l: fend, r: fend, b: fend } });
      let w = null;
      for (let i = 0; i < 240; i += 1) {
        b.x += -b.v * Math.cos(0) * (1 / 60);
        w = collide(H, b) || w;
      }
      return { b, w };
    };
    expect(hit(false).w.hit).toBeGreaterThan(0.5);
    expect(hit(false).b.x).toBeGreaterThan(H.side.x - 0.6);
    expect(hit(true).w.soft).toBe(true);
  });
});

describe('מסלולים בעולם', () => {
  it('מכל נמל בארץ לכל נמל בעולם יש דרך, ומאילת לים התיכון עוברים בסואץ', () => {
    for (const a of HOME) for (const b of WORLD) expect(route(a.id, b.id).nm, `${a.id} ${b.id}`).toBeGreaterThan(2);
    expect(route('haifa', 'limassol').nm).toBeLessThan(260);
    expect(route('telaviv', 'newyork').nm).toBeGreaterThan(4800);
    expect(route('eilat', 'athens').suez).toBe(true);
    expect(route('eilat', 'aqaba').suez).toBe(false);
    expect(route('haifa', 'sharm').suez).toBe(true);
  });
});
