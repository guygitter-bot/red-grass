// נסיעה אחת ברכבת: כוח, בלמים, שיפוע, תחנות, רמזורים ומכשולים. בלי ציור ובלי דפדפן, עם בדיקות (rail.test.js)
import { clamp, lerp, smooth } from '../lib/geo.js';
import { lineOf } from './lines.js';
import { LENGTH, TRAINS, trainLength } from './trains.js';

const G = 9.81;
export const KMH = 3.6;
/** מהירות חיבור מותרת, מ' לשנייה */
export const TOUCH = 1.35;
export const DWELL = 6;

export function newGame(m) {
  const line = lineOf(m.line);
  const T = { ...TRAINS[m.train] };
  if (m.power) Object.assign(T, { kw: T.kw * m.power, kn: T.kn * 1.7, loco: T.loco * 1.7, t: T.t * 1.7, brake: 0.95 });
  const st = line.stations.find((q) => q.id === m.from);
  const s = m.s ?? st.stop;
  return {
    m, line, T, s, v: 0, dir: 1, lever: 0, pull: 0, press: 0, accel: 0, len: trainLength(m.train), ahead: 0, extra: 0, cars: [],
    time: 0, left: 0, wet: m.rain || 0, slip: 0, sand: 0, fire: 0.75, steam: 0.85, horn: 0, honk: 0, power: 1,
    doors: st ? 1 : 0, open: Boolean(st), dwell: st ? 2.5 : 0, at: st || null,
    tasks: m.tasks.map((t) => ({ ...t, ...(t.k === 'stop' ? { st: line.stations.find((q) => q.id === t.at), s: line.stations.find((q) => q.id === t.at).stop } : {}), left: 0, seen: t.k === 'red' || t.k === 'stop' })),
    n: 0, marks: line.crossings.map((c) => ({ s: c, done: s > c - 60, ok: false })), pen: 0, notes: [], over: 0, say: [], text: '', result: null, fail: null, err: null, dist: 0,
  };
}

export const front = (g) => g.s + g.ahead;
export const task = (g) => g.tasks[g.n] || null;
const toast = (g, t, snd) => g.say.push({ toast: t, snd });
const fine = (g, k, why) => {
  if (g.m.free) return;
  g.pen += k;
  if (!g.notes.includes(why)) g.notes.push(why);
};

/** אפשר לפתוח או לסגור דלתות עכשיו */
export function canDoors(g) {
  if (g.result || g.fail) return false;
  if (g.open) return g.dwell <= 0;
  const t = task(g);
  return Math.abs(g.v) < 0.05 && t?.k === 'stop' && Math.abs(front(g) - t.s) <= 12;
}
export function doors(g) {
  if (!canDoors(g)) return;
  if (g.open) {
    g.open = false;
    g.left = 0;
    toast(g, 'הדלתות נסגרו. אפשר לצאת', 'doors');
    if (g.at === 'end') finish(g);
    return;
  }
  const t = task(g);
  const e = front(g) - t.s;
  g.err = e;
  const a = Math.abs(e);
  if (a > 6) fine(g, 1, 'עצירה רחוקה מהשלט');
  else if (a > 2.5) fine(g, 0.5, 'עצירה לא מדויקת');
  const late = t.by ? g.left - t.by : 0;
  if (late > 40) fine(g, 1, 'איחור גדול');
  else if (late > 5) fine(g, 0.5, 'איחור קטן');
  g.open = true;
  g.dwell = DWELL;
  g.at = t.st;
  toast(g, a <= 1 ? 'עצירה מושלמת!' : a <= 2.5 ? 'עצירה מצוינת' : `עצרת ${Math.round(a)} מטר ${e > 0 ? 'אחרי' : 'לפני'} השלט`, 'doors');
  g.n += 1;
  if (!task(g)) g.end = true;
}
function finish(g) {
  if (g.result) return;
  g.result = { stars: g.pen <= 0.5 ? 3 : g.pen <= 1.5 ? 2 : 1, time: g.time, km: g.dist / 1000, notes: g.notes };
}
export function honk(g) {
  g.horn = 1.6;
  g.honk = g.time;
  for (const c of g.marks) if (!c.done && c.s - g.s < 620 && c.s > g.s) c.ok = true;
}
/** חול על הפסים: יותר אחיזה לכמה שניות */
export function sand(g) {
  g.sand = 14;
}
export function coal(g) {
  g.fire = Math.min(1, g.fire + 0.34);
}
/** היפוך כיוון, רק בעמידה */
export function turn(g) {
  if (Math.abs(g.v) > 0.1) return false;
  g.dir *= -1;
  g.lever = 0;
  return true;
}

/** כמה הרכבת יכולה לבלום, כולל השיפוע והרטיבות */
const brakeOf = (g) => g.T.brake * (g.T.t / (g.T.t + g.extra * 0.7)) * (1 - 0.2 * g.wet);
/** המהירות שכדאי לנסוע בה עכשיו כדי להספיק לעצור בזמן. גם "עזרה בבלימה" וגם הנהג האוטומטי */
export function advise(g, k = 0.55) {
  const f = front(g);
  const t = task(g);
  const hill = G * g.line.grade(f - 60) * g.dir * 0.9;
  const soft = Math.max(0.12, brakeOf(g) * k + hill);
  const lag = Math.abs(g.v) * (g.T.lag * 0.8 + 0.5);
  const from = (d, end, b = soft) => Math.sqrt(end * end + 2 * b * Math.max(0, d - lag));
  const top = g.T.max / KMH;
  if (g.dir < 0) return t?.k === 'back' ? Math.min(6, from(g.s - t.s - 3, 0)) : 4;
  let v = Math.min(top, g.line.limit(f) / KMH);
  for (const [s, kmh] of g.line.limits) if (s > f) v = Math.min(v, from(s - f, kmh / KMH));
  if (t && !g.open) {
    if (t.k === 'stop') v = Math.min(v, from(t.s - f - g.extra * 0.014, 0));
    else if (t.k === 'red' && !t.green) v = Math.min(v, from(t.s - 25 - f, 0));
    else if (t.k === 'block' && t.seen && !t.clear) v = Math.min(v, from(t.s - 40 - f, 0, Math.max(0.12, brakeOf(g) * 0.95 + hill)));
    else if (t.k === 'couple') v = Math.min(v, from(t.s - f - 6, 0.8));
  }
  return v;
}

/** מה לעשות עכשיו, במשפט אחד */
function tell(g) {
  const t = task(g);
  const f = front(g);
  if (g.open) return g.dwell > 0 ? 'הנוסעים עולים ויורדים' : g.end ? 'אפשר לסגור דלתות ולסיים' : 'סוגרים דלתות ויוצאים לדרך';
  if (!t) return '';
  if (t.k === 'block' && t.seen && !t.clear) {
    if (Math.abs(g.v) > 0.1) return t.what === 'cows' ? 'פרות על המסילה! לבלום!' : 'עץ על המסילה! לבלום!';
    if (t.s - f > 260) return 'להתקרב לאט, עד 250 מטר מהמכשול';
    return t.what === 'cows' ? 'לצפור, והפרות יזוזו' : 'הצוות מפנה את העץ';
  }
  if (g.slip > 0.25) return 'הגלגלים מחליקים: פחות כוח, או חול';
  if (g.T.kind === 'steam' && g.steam < 0.42) return 'הלחץ בדוד יורד: להוסיף פחם';
  if (t.k === 'red' && !t.green && t.s - f < 900) return t.s - f < 160 && Math.abs(g.v) < 0.1 ? 'ממתינים לירוק' : 'רמזור אדום: לעצור לפניו';
  if (t.k === 'stop') {
    if (f > t.s + 12) return g.dir > 0 ? 'עברנו את הרציף: לעצור ולנסוע לאחור' : `לאט לאחור, עד השלט של ${t.st.name}`;
    if (canDoors(g)) return 'עצרנו. לפתוח דלתות';
    return t.s - f < 1500 ? `מתקרבים ל${t.st.name}: לעצור ליד השלט` : `נוסעים ל${t.st.name}`;
  }
  if (t.k === 'couple') return t.s - f > 60 ? 'להתקרב לאט אל הקרונות' : 'ממש לאט: פחות מ־5 קמ״ש ברגע החיבור';
  if (t.k === 'back') return g.dir > 0 ? 'לעצור, להחליף כיוון, ולמשוך לאחור' : Math.abs(g.s - t.s) < 8 ? 'הגענו: לעצור כאן' : 'למשוך את הקרונות לאחור עד הדגל';
  return 'הדרך פנויה';
}

export function stepGame(g, dt) {
  if (g.fail) {
    // עצירה סופית: הרכבת נבלמת
    g.v = Math.max(0, Math.abs(g.v) - 2.2 * dt) * Math.sign(g.v);
    g.s += g.v * dt;
    return;
  }
  for (let left = dt; left > 1e-6; left -= 0.05) tick(g, Math.min(0.05, left));
  g.text = g.result ? '' : tell(g);
}

function tick(g, dt) {
  const { T, line } = g;
  g.time += dt;
  if (!g.open) g.left += dt;
  g.horn = Math.max(0, g.horn - dt);
  g.sand = Math.max(0, g.sand - dt);
  g.doors = clamp(g.doors + (g.open ? dt : -dt) / 1.6, 0, 1);
  if (g.open) {
    g.dwell -= dt;
    if (g.end && g.dwell <= 0) finish(g);
  }

  // הידית: למעלה כוח, למטה בלם. הבלם תופס בהדרגה, וברכבת משא לאט
  const want = g.open || g.result ? -0.6 : g.lever;
  const mass = T.t + g.extra;
  g.pull += (Math.max(0, want) - g.pull) * (1 - Math.exp(-dt / 0.7));
  const emergency = want < -0.95;
  g.press += (Math.max(0, -want) - g.press) * (1 - Math.exp(-dt / (T.lag * (emergency ? 0.5 : 1))));

  // קיטור: האש מחממת, הנסיעה צורכת
  if (T.kind === 'steam') {
    g.fire = Math.max(0.05, g.fire - dt / 75);
    g.steam = clamp(g.steam + dt * (0.034 * g.fire - 0.004 - 0.0215 * g.pull), 0.05, 1);
    g.power = smooth(0.08, 0.5, g.steam);
  }

  // כוח המשיכה, ומה שהגלגלים מצליחים להעביר לפסים
  const v = Math.abs(g.v);
  let F = g.pull * Math.min(T.kn, T.kw / Math.max(v, 2)) * g.power;
  const grip = (lerp(0.34, 0.2, g.wet) + (g.sand > 0 ? 0.12 : 0)) * T.loco * G;
  g.slip = lerp(g.slip, F > grip ? clamp((F / grip - 1) * 4, 0.3, 1) : 0, 1 - Math.exp(-dt * 5));
  if (F > grip) F = grip * 0.72;
  const drive = (F / mass) * g.dir;
  const slope = -G * line.grade(g.s - g.len / 2);
  const drag = 0.011 + 0.0009 * v + 0.0000145 * v * v * (330 / Math.max(200, mass)) * 3;
  const brake = g.press * brakeOf(g) * (emergency ? 1.18 : 1);
  const push = drive + slope;
  let a;
  if (v < 0.03 && (g.lever <= 0.01 || g.open || Math.abs(push) < drag + brake)) {
    // עומדים: בלם החניה מחזיק
    g.v = 0;
    a = 0;
  } else {
    const sign = v < 0.03 ? Math.sign(push) : Math.sign(g.v);
    a = push - sign * (drag + brake);
    const n = g.v + a * dt;
    if (v > 0.03 && Math.sign(n) !== Math.sign(g.v)) {
      g.v = 0;
      a = 0;
    } else g.v = n;
  }
  g.accel += (a - g.accel) * (1 - Math.exp(-dt * 6));
  const was = front(g);
  g.s = clamp(g.s + g.v * dt, 60, line.len - 60 - g.ahead);
  g.dist += Math.abs(g.v) * dt;
  const f = front(g);

  // מהירות מותרת
  const lim = line.limit(f) / KMH;
  if (g.v > lim + 6 / KMH) {
    g.over += dt;
    if (g.over > 5) {
      g.over = -9;
      fine(g, 0.5, 'מהירות גבוהה מהמותר');
      toast(g, 'מהר מדי! לבדוק את המהירות המותרת', 'warn');
    }
  } else if (g.over > 0) g.over = 0;

  // צפירה לפני מפגש עם כביש
  for (const c of g.marks) {
    if (c.done) continue;
    if (!c.told && c.s - f < 640) {
      c.told = true;
      if (!c.ok) toast(g, 'מפגש עם כביש: לצפור!');
    }
    if (f > c.s) {
      c.done = true;
      if (!c.ok) {
        fine(g, 0.5, 'בלי צפירה לפני כביש');
        toast(g, 'שכחנו לצפור לפני הכביש', 'warn');
      }
    }
  }
  jobs(g, was, f, dt);
}

function jobs(g, was, f, dt) {
  const t = task(g);
  if (!t || g.open) return;
  const still = Math.abs(g.v) < 0.05;
  const d = t.s - f;
  if (t.k === 'stop') {
    if (d < -12 && !t.missed) {
      t.missed = true;
      fine(g, 0.5, 'עברנו את הרציף');
    }
    if (d < -700) g.fail = { title: 'התחנה מאחור', text: 'עברנו את התחנה בלי לעצור. כדאי להתחיל לבלום מוקדם יותר.' };
  } else if (t.k === 'red') {
    if (!t.green) {
      if (d < 0) g.fail = { title: 'עברנו באדום', text: 'רמזור אדום אומר לעצור לפניו. הרמזור הצהוב שלפניו מזהיר מראש.' };
      else if (still && d < 160) {
        t.left += dt;
        if (t.left > t.hold) {
          t.green = true;
          toast(g, 'ירוק! אפשר להמשיך', 'ding');
        }
      }
    } else if (d < 0) g.n += 1;
  } else if (t.k === 'block') {
    if (!t.seen && d < t.see) {
      t.seen = true;
      g.say.push({ toast: t.what === 'cows' ? 'פרות על המסילה!' : 'עץ על המסילה!', snd: 'warn' });
    }
    if (!t.clear) {
      if (d < 6) g.fail = { title: 'קרוב מדי', text: 'לא הספקנו לעצור לפני המכשול. ברגע שרואים אותו, מורידים את הידית עד הסוף.' };
      else if (still && d < 260 && t.seen) {
        if (t.what === 'tree' || g.time - g.honk < 4 || t.left > 0) t.left += dt;
        if (t.left > (t.what === 'tree' ? 9 : 7)) {
          t.clear = true;
          toast(g, t.what === 'cows' ? 'הפרות זזו. אפשר להמשיך' : 'העץ פונה. אפשר להמשיך', 'ding');
        }
      }
    } else if (d < 0) g.n += 1;
  } else if (t.k === 'couple') {
    if (d <= 0) {
      const v = g.v;
      g.s = t.s;
      if (v > 3.4) {
        g.fail = { title: 'חיבור חזק מדי', text: 'מתחברים לקרונות במהירות של הליכה, פחות מ־5 קמ״ש.' };
        g.v = 0;
        g.say.push({ snd: 'crash' });
        return;
      }
      if (v > TOUCH) fine(g, v > 2.2 ? 1 : 0.5, 'חיבור לא עדין');
      g.v = 0.2;
      g.lever = Math.min(g.lever, 0);
      g.cars = t.cars;
      g.extra = t.t;
      g.ahead = t.cars.reduce((s, c) => s + LENGTH[c], 0);
      g.n += 1;
      g.left = 0;
      toast(g, v > TOUCH ? 'התחברנו, אבל קצת חזק' : 'התחברנו בעדינות!', 'couple');
    }
  } else if (t.k === 'back') {
    if (still && Math.abs(g.s - t.s) < 8) {
      if (Math.abs(g.s - t.s) > 4) fine(g, 0.5, 'עצירה לא מדויקת');
      g.n += 1;
      finish(g);
    } else if (g.s < t.s - 60) g.fail = { title: 'רחוק מדי לאחור', text: 'הדגל נשאר מאחור. כשמושכים קרונות, מאטים מוקדם.' };
  }
  if (was > f && t.k === 'stop' && d > 40 && g.dir < 0) g.dir = 1;
}

/** הצבע של רמזור שעומד ב-s */
export function lamp(g, s) {
  const t = task(g);
  const reds = g.tasks.filter((q, i) => q.k === 'red' && i >= g.n && !q.green);
  for (const q of reds) {
    if (Math.abs(q.s - s) < 5) return 'red';
    if (s < q.s && q.s - s < 1100) return 'yellow';
  }
  if (t?.k === 'stop' && g.open && Math.abs(s - t.s) < 5) return 'red';
  return 'green';
}

/** נהג אוטומטי: לבדיקות, וגם כדי לדעת כמה זמן באמת צריך */
export function pilot(g) {
  if (canDoors(g) && !g.result) doors(g);
  const t = task(g);
  if (t?.k === 'back' && g.dir > 0) {
    g.lever = -0.5;
    turn(g);
    return;
  }
  for (const c of g.marks) if (!c.done && !c.ok && c.s - front(g) < 500) honk(g);
  if (t?.k === 'block' && t.what === 'cows' && t.seen && !t.clear && g.v === 0) honk(g);
  if (g.T.kind === 'steam' && g.fire < 0.6) coal(g);
  if (g.slip > 0.2) sand(g);
  const want = advise(g) - 0.4;
  const v = g.v * g.dir;
  const up = Math.max(0, (G * g.line.grade(g.s - 60) * g.dir * (g.T.t + g.extra)) / Math.min(g.T.kn, g.T.kw / Math.max(v, 2)));
  const left = t && t.k !== 'back' ? t.s - front(g) : 0;
  if (t?.k === 'stop' && left < 1.2 && left > -12) g.lever = -0.5;
  else if (v < 1.1 && left > 1.2 && (t.k === 'stop' || t.k === 'couple')) g.lever = Math.min(1, 0.2 + up);
  else g.lever = clamp((want - v) * (want > v ? 0.5 : 0.42) + (want > v ? up : 0), want < v - 4 ? -1 : -0.9, g.slip > 0.1 ? 0.45 : 1);
  if (t?.k === 'back' && Math.abs(g.s - t.s) < 3) g.lever = -0.6;
}
export function play(m, limit = 1500) {
  const g = newGame(m);
  let top = 0;
  while (!g.result && !g.fail && g.time < limit) {
    pilot(g);
    stepGame(g, 0.1);
    top = Math.max(top, g.v * KMH);
  }
  return Object.assign(g, { top });
}
