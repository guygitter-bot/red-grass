import { describe, expect, it } from 'vitest';
import { newBoat, toWorld } from './yacht.js';
import { clearance } from './harbor.js';
import { WORLD } from './ports.js';
import { LESSONS, compass, newGame, retry, skip, stepGame } from './voyage.js';
import { play } from './pilot.js';

describe('הפלגה שלמה עם טייס אוטומטי', () => {
  it.each(LESSONS.map((l) => l.id))('תרגיל %s ניתן לסיום', (lesson) => {
    for (const from of ['telaviv', 'eilat']) {
      const { g } = play({ mode: 'lesson', lesson, from }, 240);
      expect(g.result, `${from} ${JSON.stringify([g.b.x, g.b.z, g.b.h, g.strikes])}`).toBeTruthy();
    }
  });
  it('סערה: כל השלבים, המפרש נשאר שלם', () => {
    const { g, seen } = play({ from: 'haifa', to: 'limassol', wx: 'storm' });
    expect(seen).toEqual(['cast', 'exit', 'sails', 'leg', 'storm', 'lower', 'enter', 'dock', 'end']);
    expect(g.result.tore).toBe(false);
    expect(g.result.time).toBeLessThan(900);
  });
  it.each(WORLD.map((p) => p.id))('אפשר להגיע ולעגון ב-%s', (to) => {
    const { g } = play({ from: to === 'aqaba' ? 'eilat' : 'herzliya', to, wx: to.length % 2 ? 'calm' : 'good' });
    expect(g.result, `${g.phase} ${[g.b.x, g.b.z, g.b.h, g.strikes]}`).toBeTruthy();
  });
  it('דילוג על שלבים, ניסיון חוזר, ומצפן', () => {
    const g = newGame({ from: 'eilat', to: 'monaco', wx: 'storm' });
    for (let i = 0; i < 9 && g.phase !== 'dock'; i += 1) {
      skip(g);
      stepGame(g, 0.02);
      stepGame(g, 0.02);
    }
    expect(g.phase).toBe('dock');
    expect(clearance(g.H, g.b)).toBeGreaterThan(2);
    g.strikes = 3;
    g.fail = true;
    g.b.x = 0;
    retry(g);
    expect(g.fail).toBe(false);
    expect(g.b.x).not.toBe(0);
    expect(compass(newGame({ from: 'eilat' }), Math.PI)).toBeCloseTo(180);
    expect(toWorld(newBoat(), 5, 0).z).toBe(-5);
  });
});
