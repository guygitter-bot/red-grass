// איזו הקלטה שומעים בטיסה, ובאיזו עוצמה וקצב. בלי דפדפן, עם בדיקות
import { clamp } from './geo.js';

/** אורך הלופ בשניות (מה ש-bake_sounds.py מדפיס) */
export const LOOPS = {
  'air/jet': 12.9, 'air/burner': 4.4, 'air/cabin': 10.7, 'air/piston': 19, 'air/turboprop': 4.4, 'air/rotor': 18.2, 'air/blades': 0.907031, wind: 16.5, rain: 4.712,
};
const BOOMS = ['air/boom1', 'air/boom2', 'air/boom3'];
export const SHOTS = [...BOOMS, 'air/far', 'air/debris', 'air/gun', 'air/launch', 'air/flare', 'air/tires', 'thunder1', 'thunder2'];

/** סוג המנוע: לפיו נבחרות ההקלטות, ורק הן נטענות */
export const engineOf = (spec) => (spec.heli ? 'heli' : !spec.prop ? 'jet' : spec.id === 'light' || spec.id === 'duster' ? 'piston' : 'turboprop');
const MAIN = { heli: ['air/rotor', 'air/blades'], jet: ['air/jet', 'air/cabin'], piston: ['air/piston'], turboprop: ['air/turboprop', 'air/cabin'] };

export function loopsFor(spec) {
  const list = [...MAIN[engineOf(spec)], ...(spec.ab ? ['air/burner'] : []), 'wind', 'rain'];
  return Object.fromEntries(list.map((n) => [n, LOOPS[n]]));
}

/** { שם: [עוצמה, מהירות השמעה] } לכל לופ */
export function airMix(spec, s, inside, storm = 0) {
  const th = clamp(s.throttle, 0, 1);
  const k = clamp(s.speed / 260, 0, 1);
  const on = s.crashed ? 0 : 1;
  const kind = engineOf(spec);
  const m = { wind: [(inside ? 0.3 : 0.55) * k ** 1.2 * on, 0.9 + 0.5 * k], rain: [storm * (inside ? 0.8 : 0.4), 1] };
  if (kind === 'heli') {
    const load = 0.75 + 0.5 * Math.abs(th - 0.5) + 0.25 * clamp(s.speed / 70, 0, 1);
    const big = spec.id === 'navy' ? 0.9 : 1;
    m['air/rotor'] = [(inside ? 0.55 : 0.8) * load * on, big];
    m['air/blades'] = [(inside ? 0.3 : 0.5) * load * on, big * 1.05];
  } else if (kind === 'jet') {
    m['air/jet'] = [(inside ? 0.45 : 0.95) * (0.25 + 0.75 * th) * on, 0.72 + 0.4 * th];
    m['air/cabin'] = [(inside ? 0.6 : 0) * (0.4 + 0.6 * th) * on, 0.8 + 0.3 * th];
    if (spec.ab) m['air/burner'] = [(inside ? 0.7 : 1.1) * clamp(s.ab || 0, 0, 1) * on, 1];
  } else if (kind === 'piston') {
    m['air/piston'] = [(inside ? 0.8 : 1.2) * (0.4 + 0.6 * th) * on, 0.62 + 0.5 * th];
  } else {
    m['air/turboprop'] = [(inside ? 0.6 : 1) * (0.45 + 0.55 * th) * on, 0.86 + 0.16 * th];
    m['air/cabin'] = [(inside ? 0.5 : 0) * on, 0.9 + 0.15 * th];
  }
  return m;
}

/** קול של אירוע במרחק d מטרים: { name, vol, far, wait, rate } או null אם אין לו הקלטה */
export function airShot(name, d = 0, r = Math.random()) {
  const far = clamp(d / 3500, 0, 0.95);
  const wait = Math.min(3, d / 340);
  const rate = 0.93 + 0.14 * r;
  if (name === 'gun') return { name: 'air/gun', vol: 0.3, far: 0, wait: 0, rate: 0.96 + 0.1 * r };
  if (name === 'launch') return { name: 'air/launch', vol: 0.75, far: 0, wait: 0, rate: 1.15 * rate };
  if (name === 'sam') return { name: 'air/launch', vol: 0.8, far, wait: wait * 0.4, rate: 0.85 * rate };
  if (name === 'flare') return { name: 'air/flare', vol: 0.55, far: 0, wait: 0, rate };
  if (name === 'touch') return { name: 'air/tires', vol: 0.5, far: 0.15, wait: 0, rate: 1.1 * rate };
  if (name === 'hurt') return { name: 'air/boom3', vol: 0.9, far: 0, wait: 0, rate: 0.8 };
  if (name === 'crash') return { name: 'air/debris', vol: 1, far: 0, wait: 0, rate: 0.9 };
  if (name === 'boom') return { name: d > 1800 ? 'air/far' : BOOMS[Math.min(2, Math.floor(r * 3))], vol: 1, far, wait, rate: d > 1800 ? rate : 0.75 * rate };
  if (name === 'thunder') return { name: d < 1500 ? 'thunder1' : 'thunder2', vol: 1.1, far: Math.min(0.7, d / 9000), wait: Math.min(9, d / 340), rate };
  return null;
}
