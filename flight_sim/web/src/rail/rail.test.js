import { describe, expect, it } from 'vitest';
import { LINES, lineOf } from './lines.js';
import { MISSIONS, freeRide } from './missions.js';
import { TRAINS } from './trains.js';
import { KMH, canDoors, coal, doors, front, honk, lamp, newGame, play, stepGame, task, turn } from './game.js';

const run = (g, sec) => {
  for (let i = 0; i < sec * 10; i += 1) stepGame(g, 0.1);
  return g;
};
const by = (id) => MISSIONS.find((m) => m.id === id);
const away = (m) => {
  const g = run(newGame(m), 3);
  if (g.open) doors(g);
  return run(g, 2);
};

describe('הקווים', () => {
  it.each(Object.keys(LINES))('%s: עקומות רחבות, שיפוע הגיוני, ותחנות ישרות', (id) => {
    const l = lineOf(id);
    for (let s = 0; s < l.len; s += 20) {
      expect(Math.abs(l.bend(s)) * 1520, `עקומה ב-${s}`).toBeLessThan(1);
      expect(Math.abs(l.grade(s)), `שיפוע ב-${s}`).toBeLessThan(0.035);
    }
    for (const q of l.stations) {
      expect(l.inTunnel(q.s) || l.onBridge(q.s)).toBe(false);
      for (let s = q.s - 115; s < q.s + 116; s += 5) expect(l.bend(s)).toBe(0);
      expect(Math.abs(l.grade(q.s))).toBeLessThan(0.008);
    }
    // רשת הקרקע בצעדים של 20 מטר, ולכן מנהרות וגשרים מתחילים עליה
    for (const [a, b] of [...l.tunnels, ...l.bridges]) expect([a % 20, b % 20]).toEqual([0, 0]);
  });
  it('הקרקע: הסוללה מתחת למסילה, הר מעל המנהרה, ים משמאל', () => {
    const c = lineOf('coast');
    expect(c.land(2000, 0)).toBeCloseTo(c.height(2000) - 0.62, 3);
    expect(c.land(11250, 0)).toBeGreaterThan(c.height(11250) + 12);
    expect(c.land(9520, 0)).toBeLessThan(c.height(9520) - 10);
    expect(c.land(6000, -c.coast(6000) - 100)).toBeLessThan(0);
  });
});

describe('הנהיגה', () => {
  it('רכבת נוסעים מ-100 קמ"ש נעצרת בתוך כמה מאות מטרים, ומשא צריכה הרבה יותר', () => {
    const stop = (train, wet = 0) => {
      const g = newGame({ ...freeRide({ line: 'coast', train, time: 'noon', stations: lineOf('coast').stations }), rain: wet, s: 5000, from: null, tasks: [] });
      g.v = 100 / KMH;
      g.lever = -1;
      const at = g.s;
      while (g.v > 0) stepGame(g, 0.05);
      return g.s - at;
    };
    expect(stop('express')).toBeGreaterThan(300);
    expect(stop('express')).toBeLessThan(520);
    expect(stop('freight')).toBeGreaterThan(stop('express') * 1.8);
    expect(stop('express', 1)).toBeGreaterThan(stop('express') * 1.1);
  });
  it('עם דלתות פתוחות לא זזים, ובעמידה לא מתגלגלים', () => {
    const g = newGame(by('first'));
    g.lever = 1;
    run(g, 2);
    expect(g.v).toBe(0);
    expect(canDoors(g)).toBe(false);
    run(g, 2);
    doors(g);
    run(g, 5);
    expect(g.v).toBeGreaterThan(1);
    const h = newGame({ ...by('rescue'), tasks: [] });
    run(h, 20);
    expect(h.v).toBe(0);
  });
  it('בלי פחם הלחץ יורד, ועם פחם הוא עולה', () => {
    const go = (add) => {
      const g = away(by('steam'));
      g.lever = 0.8;
      for (let i = 0; i < 9; i += 1) {
        if (add) coal(g);
        run(g, 10);
      }
      return g;
    };
    expect(go(false).steam).toBeLessThan(0.4);
    expect(go(true).steam).toBeGreaterThan(0.6);
    expect(go(true).s).toBeGreaterThan(go(false).s);
  });
  it('כוח מלא על פסים רטובים מחליק', () => {
    const g = away(by('freight'));
    g.lever = 1;
    run(g, 6);
    expect(g.slip).toBeGreaterThan(0.25);
  });
  it('מחליפים כיוון רק בעמידה', () => {
    const g = away(by('shunt'));
    g.lever = 0.6;
    run(g, 6);
    expect(turn(g)).toBe(false);
    g.lever = -0.8;
    run(g, 20);
    expect(turn(g)).toBe(true);
    g.lever = 0.5;
    run(g, 4);
    expect(g.v).toBeLessThan(0);
  });
});

describe('המשימות', () => {
  it.each(MISSIONS.map((m) => [m.name, m]))('%s: נהג טוב מסיים עם 3 כוכבים', (_, m) => {
    const g = play(m);
    expect([g.fail, g.notes]).toEqual([null, []]);
    expect(g.result.stars).toBe(3);
    expect(g.time).toBeGreaterThan(50);
    expect(g.time).toBeLessThan(620);
  });
  it('בכל קו ובכל רכבת אפשר לנסוע עד התחנה האחרונה', () => {
    for (const [line, train] of [['coast', 'freight'], ['hills', 'express'], ['valley', 'steam'], ['hills', 'diesel']]) {
      const g = play(freeRide({ line, train, time: 'noon', stations: lineOf(line).stations }), 2400);
      expect([line, g.fail, Boolean(g.result)]).toEqual([line, null, true]);
      expect(g.top).toBeLessThan(TRAINS[train].max + 2);
    }
  });
  it('מי שלא בולם נכשל: מכשול, אדום, תחנה וחיבור חזק', () => {
    for (const id of ['cows', 'fog', 'first', 'shunt', 'storm']) {
      const g = away(by(id));
      g.lever = 1;
      for (let i = 0; i < 3000 && !g.fail; i += 1) stepGame(g, 0.1);
      expect([id, Boolean(g.fail)]).toEqual([id, true]);
    }
  });
  it('אחרי שרואים את המכשול, בלימת חירום מספיקה', () => {
    for (const id of ['cows', 'storm']) {
      const g = away(by(id));
      const t = task(g);
      while (!t.seen) {
        const lim = Math.min(g.T.max, g.line.limit(front(g))) / KMH;
        g.lever = g.v < lim ? 1 : 0;
        stepGame(g, 0.1);
      }
      run(g, 1.5); // זמן תגובה
      g.lever = -1;
      run(g, 45);
      expect([id, g.fail]).toEqual([id, null]);
    }
  });
  it('הפרות זזות רק אחרי צפירה, והרמזור הצהוב מזהיר לפני אדום', () => {
    const g = away(by('cows'));
    const t = task(g);
    g.s = t.s - 200;
    run(g, 12);
    expect(t.clear).toBeFalsy();
    honk(g);
    run(g, 9);
    expect(t.clear).toBe(true);
    const f = away(by('fog'));
    expect([lamp(f, 10300), lamp(f, 9500), lamp(f, 8400)]).toEqual(['red', 'yellow', 'green']);
  });
});
