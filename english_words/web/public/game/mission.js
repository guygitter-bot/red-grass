// המשימות של המשחק – לוגיקה טהורה (בלי מסך ובלי תלת־ממד). השאלות מגיעות מאותו מאגר של התרגול (jet2.js)
import { buildJ2 } from '../jet2.js';
import { passed, percent } from '../match.js';

export const MISSIONS = [
  { id: 'words', mode: 'j2-words', icon: '🚕', title: 'מונית המילים', note: 'קוראים מילה ונוסעים לפירוש שלה', count: 10 },
  { id: 'digraph', mode: 'j2-digraph', icon: '📻', title: 'רדיו Sh Ph Ch Th', note: 'שומעים מילה ומוצאים את צירוף האותיות', count: 10 },
  { id: 'bank', mode: 'j2-bank', icon: '📦', title: 'שליח המילים', note: 'רואים תמונה ומביאים את המילה', count: 10 },
  { id: 'picsent', mode: 'j2-picsent', icon: '📸', title: 'צלם העיר', note: 'קוראים משפט ומוצאים את התמונה', count: 8 },
  { id: 'qa', mode: 'j2-qa', icon: '💬', title: 'אנשים ברחוב', note: 'קוראים שאלה ומוצאים את התשובה', count: 8 },
  { id: 'translate', mode: 'j2-translate', icon: '🕵️', title: 'סוכן התרגום', note: 'מפענחים משפט באנגלית', count: 8 },
  { id: 'reading', mode: 'j2-reading', icon: '📱', title: 'הודעה מחבר', note: 'קוראים הודעה ועונים עליה', count: 6 },
  { id: 'exam', mode: 'j2-game', icon: '🎓', title: 'המשימה הגדולה', note: 'מכל הסעיפים, כמו במבחן', count: 14 },
];

// כל משימה נספרת בניהול בנפרד. סוג חדש חייב להופיע גם ב-MODES בשרת וב-TESTS בניהול (יש בדיקה)
export const statMode = (id) => `j2-game-${id}`;
export const GAME_MODES = MISSIONS.map((m) => statMode(m.id));

// מזהה למשחק אחד: משימה שהופסקה ואז הושלמה נספרת פעם אחת
const runId = () => [...crypto.getRandomValues(new Uint8Array(8))].map((b) => b.toString(16).padStart(2, '0')).join('');

export function newMission(id, { learned = {}, rand = Math.random } = {}) {
  const info = MISSIONS.find((m) => m.id === id);
  if (!info) return null;
  // במילים רגילות הסדר כבר מעדיף מילים שעוד לא נלמדו – לוקחים את הראשונות
  const all = info.mode === 'j2-words' ? buildJ2('j2-words', { learned, rand }) : buildJ2(info.mode, { rand, count: info.count });
  return { id, run: runId(), info, questions: all.slice(0, info.count), index: 0, first: true, correct: 0, wrong: [], combo: 0, bestCombo: 0, money: 0, done: false };
}

export const current = (m) => (m && !m.done ? m.questions[m.index] : null);

// תשובה: נכונה בפעם הראשונה = 100$ + בונוס רצף; אחרי טעות = 20$
export function answer(m, option) {
  const q = current(m);
  if (!q) return null;
  if (option !== q.answer) {
    if (m.first) m.wrong.push(q.key);
    m.first = false;
    m.combo = 0;
    return { ok: false };
  }
  let earned = 20;
  if (m.first) {
    m.correct += 1;
    m.combo += 1;
    m.bestCombo = Math.max(m.bestCombo, m.combo);
    earned = 100 + Math.min(m.combo - 1, 5) * 20;
  }
  const firstTry = m.first;
  m.money += earned;
  m.index += 1;
  m.first = true;
  m.done = m.index >= m.questions.length;
  return { ok: true, firstTry, earned, done: m.done, q };
}

export function result(m) {
  const total = m.questions.length;
  return { total, correct: m.correct, percent: percent(m.correct, total), passed: passed(m.correct, total), wrong: m.wrong, bonus: passed(m.correct, total) ? 500 : 0 };
}

// הסיבוב לניהול. באמצע משימה: רק מה שכבר נענה (גם שאלה שטעו בה ועוד לא תוקנה), מסומן כ"הופסקה"
export function roundOf(m, now = Date.now()) {
  const planned = m.questions.length, total = m.index + (m.first ? 0 : 1);
  if (!total) return null;
  const round = { mode: statMode(m.id), run: m.run, correct: m.correct, total, wrong: [...new Set(m.wrong)], at: now };
  return m.done ? round : { ...round, stopped: true, planned };
}

// ---- מה ששמור בטלפון ----
export const PAINTS = [
  { id: 'red', name: 'אדום', color: '#b00808', price: 0 }, { id: 'white', name: 'לבן פנינה', color: '#e6e8ee', price: 0 },
  { id: 'blue', name: 'כחול לילה', color: '#0a2a8a', price: 500 }, { id: 'orange', name: 'כתום', color: '#f04e00', price: 800 },
  { id: 'green', name: 'ירוק ליים', color: '#5cc800', price: 1200 }, { id: 'purple', name: 'סגול', color: '#5a0fc8', price: 1800 },
  { id: 'cyan', name: 'טורקיז', color: '#00a7b8', price: 2500 }, { id: 'pink', name: 'ורוד', color: '#f0288c', price: 3000 },
  { id: 'black', name: 'שחור', color: '#08080a', price: 4000 }, { id: 'gold', name: 'זהב', color: '#c58a12', price: 8000 },
];
export const QUALITIES = ['auto', 'low', 'high', '4k'];
export const TIMES = ['sunset', 'day', 'night'];

export function safeSave(s) {
  const o = s && typeof s === 'object' && !Array.isArray(s) ? s : {};
  const ids = PAINTS.map((p) => p.id);
  const free = PAINTS.filter((p) => !p.price).map((p) => p.id);
  const owned = [...new Set([...free, ...(Array.isArray(o.owned) ? o.owned.filter((x) => ids.includes(x)) : [])])];
  const best = {};
  for (const m of MISSIONS) if (Number.isFinite(o.best?.[m.id])) best[m.id] = Math.max(0, Math.min(100, Math.round(o.best[m.id])));
  return {
    money: Number.isFinite(o.money) && o.money > 0 ? Math.floor(o.money) : 0,
    owned, best,
    paint: owned.includes(o.paint) ? o.paint : 'red',
    quality: QUALITIES.includes(o.quality) ? o.quality : 'auto',
    time: TIMES.includes(o.time) ? o.time : 'sunset',
    music: o.music !== false,
    sound: o.sound !== false,
  };
}

export function buyPaint(save, id) {
  const p = PAINTS.find((x) => x.id === id);
  if (!p) return false;
  if (!save.owned.includes(id)) {
    if (save.money < p.price) return false;
    save.money -= p.price;
    save.owned.push(id);
  }
  save.paint = id;
  return true;
}
