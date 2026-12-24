// לבדיקות בלבד: מריץ את הנהג האוטומטי על כל מסלולי המרוץ של העולמות שקיבל
import { expect, it } from 'vitest';
import { SEEDS } from '../../../api/model.js';
import { autopilot, newRun, step } from './sim.js';
import { buildTrack } from './track.js';

export function allRaces(worlds) {
  it.each(worlds.map((w) => [w.id, w]))('כל מסלולי המרוץ ב-%s ניתנים לסיום בלי ליפול', (_, w) => {
    for (const l of [0, 2, 4]) {
      for (let seed = 1; seed <= SEEDS; seed++) {
        const t = buildTrack(w, l, seed);
        for (const pace of [0.5, 'fast']) {
          const st = newRun(t);
          const falls = [];
          for (let i = 0; i < 60 * 500 && st.phase !== 'done'; i++) {
            step(st, t, autopilot(st, t, 1 / 60, pace), 1 / 60);
            if (st.events.includes('fall')) falls.push(st.s);
            st.events.length = 0;
          }
          expect([seed, l, pace, falls, st.phase]).toEqual([seed, l, pace, [], 'done']);
        }
      }
    }
  });
}
