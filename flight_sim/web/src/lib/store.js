// ההגדרות והבחירה האחרונה, נשמרות במכשיר בלבד
import { PLANES } from './planes.js';
import { STARTS } from './places.js';

const KEY = 'mh_settings';
const oneOf = (v, list, d) => (list.includes(v) ? v : d);
const bool = (v, d) => (typeof v === 'boolean' ? v : d);

export function safeSettings(s) {
  const o = s && typeof s === 'object' ? s : {};
  return {
    place: oneOf(o.place, STARTS.map((p) => p.id), 'telaviv'),
    plane: oneOf(o.plane, PLANES.map((p) => p.id), 'fighter1'),
    time: oneOf(o.time, ['morning', 'noon', 'sunset', 'night'], 'morning'),
    weather: oneOf(o.weather, ['clear', 'fair', 'heavy'], 'fair'),
    ground: bool(o.ground, false),
    invert: bool(o.invert, false), // true = כמו במטוס: מושכים למטה והאף עולה
    assist: bool(o.assist, true),
    solid: bool(o.solid, true),
    sound: bool(o.sound, true),
    labels: bool(o.labels, true),
    quality: oneOf(o.quality, [0, 1, 2], null),
  };
}
export function load() {
  try {
    return safeSettings(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return safeSettings(null);
  }
}
export function save(s) {
  try {
    localStorage.setItem(KEY, JSON.stringify(s));
  } catch {
    // אין מקום או מצב פרטי – ממשיכים בלי לשמור
  }
}
