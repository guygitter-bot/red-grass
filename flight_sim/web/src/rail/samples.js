// ההקלטות האמיתיות של הרכבת (public/snd/rail, נאפות ב-tools/bake_sounds.py) ומה שומעים בכל רגע. בלי דפדפן, עם בדיקות
import { clamp, smooth } from '../lib/geo.js';

/** אורך הלופ בשניות (מה ש-bake_sounds.py מדפיס). wind ו-rain משותפים עם היאכטה */
export const LOOPS = { 'rail/roll': 7.6, 'rail/cab': 10.1, 'rail/diesel': 3.4, 'rail/chuff': 8.2, 'rail/hiss': 9, 'rail/squeal': 8.1, 'rail/bell': 11.7, wind: 16.5, rain: 4.712 };
export const SHOTS = ['horn', 'whistle', 'air', 'open', 'close', 'pass', 'cow1', 'cow2'].map((n) => `rail/${n}`);
/** כמה שניות מתחילת ההקלטה עד שהרכבת החולפת הכי קרובה */
export const PASS_AT = 4;

/** העוצמה של כל שכבה. inside = המצלמה בתא הנהג */
export function mix(g, inside) {
  const v = Math.abs(g.v);
  const go = clamp(v / 36, 0, 1.15);
  const { kind } = g.T;
  const c = g.marks.find((q) => q.s > g.s - 60 && q.s < g.s + 420);
  const d = c ? Math.abs(c.s - g.s) : 1e4;
  const steam = kind === 'steam';
  const cab = inside && !steam;
  return {
    'rail/roll': smooth(0.3, 4, v) * (0.3 + 0.75 * go) * (cab ? 0.45 : 1),
    'rail/cab': cab ? smooth(0.3, 5, v) * (0.35 + 0.8 * go) : 0,
    'rail/diesel': kind === 'diesel' ? (cab ? 0.45 : 0.75) * (0.55 + 0.6 * g.pull) : 0,
    'rail/chuff': steam ? smooth(0.3, 2.5, v) * (0.35 + 0.75 * g.pull) : 0,
    'rail/hiss': steam ? 0.22 + 0.4 * (1 - smooth(0, 4, v)) : 0,
    'rail/squeal': 0.75 * smooth(0.15, 0.6, g.press) * smooth(0.25, 1.2, v) * (1 - smooth(5, 11, v)) * (cab ? 0.55 : 1),
    'rail/bell': 0.8 * smooth(320, 20, d) * (cab ? 0.5 : 1),
    wind: 0.75 * smooth(12, 44, v) * (cab ? 0.35 : 1),
    rain: (g.m.rain || 0) * 0.8 * (g.line.inTunnel(g.s) ? 0 : 1),
  };
}
/** קצב ההשמעה: גלגלים, מנוע וקיטור מאיצים עם הרכבת */
export function rates(g) {
  const v = Math.abs(g.v);
  return { 'rail/roll': clamp(0.62 + v / 48, 0.62, 1.45), 'rail/cab': clamp(0.8 + v / 110, 0.8, 1.2), 'rail/diesel': 0.85 + 0.55 * g.pull, 'rail/chuff': clamp(0.55 + v / 12, 0.55, 2.1) };
}
