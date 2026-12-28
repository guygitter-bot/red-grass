// הבחירות והכוכבים של הרכבת. נשמרים במכשיר בלבד, בנפרד מהטיסות ומהיאכטה
import { LINES } from './lines.js';
import { MISSIONS } from './missions.js';
import { TRAINS } from './trains.js';

const KEY = 'mh_train';
const oneOf = (v, list, d) => (list.includes(v) ? v : d);
/** הרכבות שאפשר לבחור בנסיעה חופשית */
export const RIDES = ['express', 'diesel', 'steam', 'freight'];

export function safeRail(s) {
  const o = s && typeof s === 'object' ? s : {};
  return {
    mode: oneOf(o.mode, ['mission', 'free'], 'mission'),
    mission: oneOf(o.mission, MISSIONS.map((m) => m.id), 'first'),
    line: oneOf(o.line, Object.keys(LINES), 'coast'),
    train: oneOf(o.train, RIDES.filter((t) => TRAINS[t]), 'express'),
    time: oneOf(o.time, ['morning', 'noon', 'sunset', 'night'], 'morning'),
    stars: Object.fromEntries(MISSIONS.map((m) => [m.id, o.stars?.[m.id]]).filter(([, n]) => [1, 2, 3].includes(n))),
  };
}
export function loadRail() {
  try {
    return safeRail(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return safeRail(null);
  }
}
export function saveRail(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // אין מקום או מצב פרטי
  }
}
/** מוסיף תוצאה, רק אם היא טובה מהקודמת */
export const addStars = (s, id, n) => (!id || (s.stars[id] || 0) >= n ? s : { ...s, stars: { ...s.stars, [id]: n } });
/** המשימה הבאה שעוד לא הושלמה, אחרי id */
export function nextMission(s, id) {
  const i = MISSIONS.findIndex((m) => m.id === id);
  return [...MISSIONS.slice(i + 1), ...MISSIONS.slice(0, i)].find((m) => !s.stars[m.id])?.id ?? id;
}
