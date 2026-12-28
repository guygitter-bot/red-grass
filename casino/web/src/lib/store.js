// הארנק המשותף לכל המשחקים, נשמר רק במכשיר. כסף וירטואלי בלבד.
import { LINE_BETS, MAX_FREE, MAX_MULT, totalBet } from './slot';

export const START_MONEY = 10000;
const KEY = 'kc_state';

const whole = (v, min, max, fallback) => (Number.isSafeInteger(v) && v >= min && v <= max ? v : fallback);

export function safeFree(f) {
  if (!f || typeof f !== 'object') return null;
  const left = whole(f.left, 1, MAX_FREE, 0);
  if (!left || !LINE_BETS.includes(f.lineBet)) return null;
  return {
    left,
    total: whole(f.total, left, MAX_FREE, left),
    mult: whole(f.mult, 1, MAX_MULT, 1),
    lineBet: f.lineBet,
    won: whole(f.won, 0, Number.MAX_SAFE_INTEGER, 0),
  };
}

// כל שדה חדש צריך כאן ברירת מחדל, כדי שמצב ישן ימשיך לעבוד
export function safeState(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  const n = s.nefer && typeof s.nefer === 'object' ? s.nefer : {};
  return {
    balance: whole(s.balance, 0, Number.MAX_SAFE_INTEGER, START_MONEY),
    sound: s.sound !== false,
    music: s.music !== false,
    nefer: {
      lineBet: LINE_BETS.includes(n.lineBet) ? n.lineBet : 5,
      free: safeFree(n.free),
      best: whole(n.best, 0, Number.MAX_SAFE_INTEGER, 0),
    },
  };
}

export function loadState() {
  try {
    return safeState(JSON.parse(localStorage.getItem(KEY)));
  } catch {
    return safeState(null);
  }
}

export function saveState(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
  } catch {
    // אין אחסון – משחקים בלי שמירה
  }
}

// נגמר הכסף (פחות מההימור הקטן ביותר) – אפשר לקבל ערימה חדשה בחינם
export const isBroke = (balance) => balance < totalBet(LINE_BETS[0]);

export const money = (n) => n.toLocaleString('en-US');
