// ההתקדמות במכשיר: כוכבים לכל שלב, מטבעות, צבע המכונית והגדרות
import { cleanName } from '../../../api/model.js';
import { LEVELS, WORLDS } from './worlds.js';

const KEY = 'tc_progress';

// צבעים למכונית: נפתחים לפי מספר הכוכבים שנאספו
export const COLORS = [
  { id: 'red', name: 'אדום', hex: '#e0281c', need: 0 },
  { id: 'blue', name: 'תכלת', hex: null, need: 3 },
  { id: 'yellow', name: 'צהוב', hex: '#ffb912', need: 8 },
  { id: 'green', name: 'ירוק', hex: '#2fa84a', need: 15 },
  { id: 'pink', name: 'ורוד', hex: '#f2559a', need: 25 },
  { id: 'black', name: 'שחור', hex: '#33363d', need: 40 },
];

export function safeProgress(raw) {
  const p = raw && typeof raw === 'object' ? raw : {};
  const stars = {};
  const best = {}; // הזמן הטוב ביותר לכל שלב (בשניות, 0 = עוד אין)
  for (const w of WORLDS) {
    const row = Array.isArray(p.stars?.[w.id]) ? p.stars[w.id] : [];
    stars[w.id] = Array.from({ length: LEVELS }, (_, i) => Math.max(0, Math.min(3, Number(row[i]) || 0)));
    const times = Array.isArray(p.best?.[w.id]) ? p.best[w.id] : [];
    best[w.id] = Array.from({ length: LEVELS }, (_, i) => Math.max(0, Number(times[i]) || 0));
  }
  return {
    stars,
    best,
    coins: Math.max(0, Math.floor(Number(p.coins) || 0)),
    world: WORLDS.some((w) => w.id === p.world) ? p.world : WORLDS[0].id,
    color: COLORS.some((c) => c.id === p.color) ? p.color : 'red',
    sound: p.sound !== false,
    seenHelp: p.seenHelp === true,
    name: cleanName(p.name), // השם במרוץ עם חברים
    wins: Math.max(0, Math.floor(Number(p.wins) || 0)),
  };
}

export const totalStars = (p) => Object.values(p.stars).flat().reduce((a, b) => a + b, 0);
/** שלב פתוח אם הוא הראשון או שהקודם הושלם. העולמות עצמם פתוחים כולם */
export const isOpen = (p, world, level) => level === 0 || p.stars[world][level - 1] > 0;
export const nextLevel = (p, world) => {
  const i = p.stars[world].findIndex((s) => s === 0);
  return i < 0 ? 0 : i;
};

export function withResult(p, world, level, stars, coins, time = 0) {
  const old = p.best[world][level];
  const best = p.best[world].map((t, i) => (i === level && time > 0 && (!old || time < old) ? time : t));
  const row = p.stars[world].map((s, i) => (i === level ? Math.max(s, stars) : s));
  return { ...p, stars: { ...p.stars, [world]: row }, best: { ...p.best, [world]: best }, coins: p.coins + coins };
}

/** 83.4 -> 1:23.4 */
export const clockText = (t) => `${Math.floor(t / 60)}:${(Math.floor((t % 60) * 10) / 10).toFixed(1).padStart(4, '0')}`;

export function load() {
  try {
    return safeProgress(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return safeProgress(null);
  }
}
export function save(p) {
  try {
    localStorage.setItem(KEY, JSON.stringify(p));
  } catch {
    // בלי מקום / גלישה פרטית – פשוט לא נשמר
  }
}
