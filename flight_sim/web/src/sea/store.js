// הבחירות וההישגים של היאכטה. נשמרים במכשיר בלבד, בנפרד מהטיסות
import { HOME, PORTS } from './ports.js';
import { LESSONS, WX } from './voyage.js';

const KEY = 'mh_yacht';
const oneOf = (v, list, d) => (list.includes(v) ? v : d);
const stars = (o, ids) => Object.fromEntries(ids.map((id) => [id, o?.[id]]).filter(([, n]) => [1, 2, 3].includes(n)));
const ids = PORTS.map((p) => p.id);

export function safeYacht(s) {
  const o = s && typeof s === 'object' ? s : {};
  const from = oneOf(o.from, HOME.map((p) => p.id), 'herzliya');
  const to = oneOf(o.to, ids, 'limassol');
  return {
    mode: oneOf(o.mode, ['trip', 'lesson', 'free'], 'trip'),
    from, to: to === from ? 'limassol' : to,
    wx: oneOf(o.wx, WX.map((w) => w.id), 'good'),
    time: oneOf(o.time, ['morning', 'noon', 'sunset', 'night'], 'morning'),
    lesson: oneOf(o.lesson, LESSONS.map((l) => l.id), 'stop'),
    easy: typeof o.easy === 'boolean' ? o.easy : true,
    // הכי הרבה כוכבים בכל נמל יעד ובכל שיעור
    ports: stars(o.ports, ids),
    lessons: stars(o.lessons, LESSONS.map((l) => l.id)),
  };
}
export function loadYacht() {
  try {
    return safeYacht(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return safeYacht(null);
  }
}
export function saveYacht(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // אין מקום או מצב פרטי
  }
}
/** מוסיף תוצאה, רק אם היא טובה מהקודמת */
export function addResult(s, mode, r) {
  if (mode === 'free') return s;
  const [key, id] = mode === 'lesson' ? ['lessons', s.lesson] : ['ports', s.to];
  return (s[key][id] || 0) >= r.stars ? s : { ...s, [key]: { ...s[key], [id]: r.stars } };
}
