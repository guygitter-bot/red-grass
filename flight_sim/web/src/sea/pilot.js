// טייס אוטומטי לבדיקות בלבד: משחק הפלגה שלמה דרך אותם כפתורים של המשתמש
import { clamp } from '../lib/geo.js';
import { KN, wrap } from './yacht.js';
import { inBerth } from './harbor.js';
import { cast, newGame, stepGame, tie } from './voyage.js';

const D = Math.PI / 180;
/** משחק את כל ההפלגה דרך אותם כפתורים */
export function pilot(g) {
  const { b, c } = g;
  c.bow = 0;
  const go = (p, kn, r = 1) => {
    const h = Math.atan2(p.x - b.x, -(p.z - b.z));
    c.wheel = clamp(wrap(h - b.h) * 2 - b.r * 4, -1, 1);
    const turn = Math.abs(wrap(h - b.h)) > 0.7;
    c.lever = clamp((kn * KN - b.u) * 0.9 + kn * 0.05 + (turn ? 0.25 : 0), -0.8, 1) * r;
  };
  if (g.canCast) cast(g);
  if (g.canTie) {
    tie(g);
    return;
  }
  const ph = g.phase;
  if (ph === 'exit' || ph === 'enter') {
    c.sails = false;
    if (g.goal) go(g.goal, g.b.z > 230 ? 5 : 3.4);
    else c.keep = null;
  } else if (['sails', 'leg'].includes(ph)) {
    c.sails = true;
    c.lever = 0;
    if (g.goal) {
      const h = Math.atan2(g.goal.x - b.x, -(g.goal.z - b.z));
      c.keep = h;
    }
  } else if (ph === 'storm') {
    c.reef = 2;
    c.keep = g.course;
    if (b.torn) c.lever = 0.8;
  } else if (ph === 'lower') {
    c.keep = null;
    c.sails = false;
    go({ x: 160 * g.H.m, z: 300 }, 4.5);
  } else if (g.spot || g.ring) {
    c.keep = null;
    const S = g.spot;
    b.fend = { l: true, r: true, b: true };
    if (S) {
      // מתיישרים על קו העגינה ונכנסים; מדחף החרטום מתקן
      const h0 = S.kind === 'side' ? S.h : S.h;
      const f = inBerth(S, b);
      const off = Math.abs(wrap(b.h - h0));
      if (S.kind === 'slip' && off > 0.5) {
        const line = b.z - S.z;
        if (line > 5.5) go({ x: 60.5 * g.H.m, z: S.z - 30 }, 1.3);
        else {
          c.wheel = Math.sign(wrap(h0 - b.h));
          c.bow = c.wheel;
          c.lever = Math.sin(g.time * 1.6) > 0 ? 0.5 : -0.42;
        }
      } else {
        const want = clamp(wrap(h0 - b.h) - clamp(f.ac * 0.16, -0.5, 0.5) * (Math.abs(f.al) > 3 ? 1 : 0.4), -0.7, 0.7);
        c.wheel = clamp(want * 2.4 - b.r * 4, -1, 1) * (b.u < -0.1 ? -1 : 1);
        c.bow = Math.abs(f.ac) > 0.5 && Math.abs(f.al) < 9 ? -Math.sign(f.ac) * 0.6 : Math.abs(want) > 0.12 ? Math.sign(want) * 0.8 : 0;
        const v = clamp(-f.al * 0.11, -0.45, 0.85);
        c.lever = clamp((v - b.u) * 1.4, -0.7, 0.6);
      }
    } else if (g.lesson === 'stop') go(g.ring, clamp((b.z - g.ring.z) * 0.22, -0.8, 2.2));
    else {
      c.wheel = 1;
      c.bow = 1;
      if (Math.abs(g.spun) > 176 * D) {
        c.bow = clamp(-b.r * 30, -1, 1);
        c.wheel = 0;
        c.lever = clamp(-b.u * 2, -0.6, 0.6);
      } else c.lever = b.u > 0.35 ? -0.4 : b.u < -0.35 ? 0.4 : c.lever || 0.4;
    }
  }
}
export function play(o, limit = 1500) {
  const g = newGame(o);
  const seen = [g.phase];
  while (!g.result && !g.fail && g.time < limit) {
    pilot(g);
    stepGame(g, 1 / 30);
    if (seen.at(-1) !== g.phase) seen.push(g.phase);
  }
  return { g, seen };
}
