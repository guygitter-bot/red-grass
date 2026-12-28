// ההקלטות האמיתיות של הים (public/snd, נאפות ב-tools/bake_sounds.py) ומה שומעים בכל רגע. בלי דפדפן, עם בדיקות
import { clamp } from '../lib/geo.js';

/** ההקלטה מתחילה אחרי PAD, כדי שהשקט שה-mp3 מוסיף בהתחלה לא יישמע בחיבור */
export const PAD = 0.2;
/** אורך הלופ בשניות (מה ש-bake_sounds.py מדפיס) */
export const LOOPS = { sea: 21.9, surf: 17.8, wash: 6.3, dock: 18, rig: 8.8, wind: 16.5, howl: 9.2, flap: 11, rain: 4.712, engine: 2.9 };
export const GULLS = ['gull1', 'gull2', 'gull3', 'gull4', 'gull5', 'gull6'];
export const SHOTS = [...GULLS, 'thunder1', 'thunder2', 'horn', 'splash'];

/** כמה קרובים לרציפים: 1 בתוך המעגן, 0 בים הפתוח */
export const closeness = (g) => (g.H ? clamp(1 - (g.b.z - 120) / 420, 0, 1) : 0);

/** העוצמה של כל שכבה, לפי מצב המשחק */
export function mix(g) {
  const { b } = g;
  const near = closeness(g);
  const h = clamp(g.sea.h, 0, 3.6);
  const w = clamp((b.aw - 2) / 16, 0, 1);
  const go = clamp(Math.abs(b.u) / 4.5, 0, 1.3);
  const run = b.hoist < 0.9 || Math.abs(b.eng) > 0.03;
  return {
    sea: 0.5 + 0.35 * clamp(h, 0, 1) - 0.25 * near,
    surf: 1.25 * clamp((h - 0.5) / 2.2, 0, 1) * (1 - 0.7 * near),
    wash: 0.95 * go ** 1.3,
    dock: 0.95 * near,
    rig: near * (0.3 + 0.7 * w),
    wind: 0.08 + 0.85 * w ** 1.3,
    howl: 0.9 * clamp((b.aw - 9) / 10, 0, 1) ** 1.5,
    flap: b.hoist * b.luff * clamp(b.aw / 9, 0, 1) * 1.3,
    rain: g.storm,
    engine: run ? 0.3 + 0.4 * Math.abs(b.eng) : 0,
  };
}
/** מהירות ההשמעה של המנוע לפי הסיבובים */
export const engineRate = (rpm) => clamp(0.62 + rpm / 3600, 0.62, 1.4);

/** כמה שניות עד השחף הבא. במעגן הרבה, בים הפתוח מעט, בלילה כמעט לא, ובסערה בכלל לא */
export function gullGap(g, night, r = Math.random()) {
  if (g.storm > 0.35) return null;
  const near = closeness(g);
  return (near > 0.3 ? 2.5 + 7 * r : 14 + 24 * r) * (night ? 4 : 1);
}
