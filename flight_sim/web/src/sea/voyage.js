// מהלך ההפלגה: שלבים, משימות, פסילות וכוכבים. בלי ציור. הבמה (seastage.js) קוראת ל-stepGame בכל תמונה.
import { clamp, lerp, rng, smooth } from '../lib/geo.js';
import { height, newSea, seaFor, stepSea } from './waves.js';
import { KN, newBoat, newCtl, speedKn, stepBoat, wrap } from './yacht.js';
import { MOUTH, clearance, collide, inBerth, makeHarbor, way } from './harbor.js';
import { howLong, portById, route } from './ports.js';

export const WX = [
  { id: 'calm', name: 'ים רגוע', wind: 5, port: 1.8, note: 'רוח קלה' },
  { id: 'good', name: 'רוח טובה', wind: 7.6, port: 3.2, note: '15 קשר' },
  { id: 'storm', name: 'סערה בדרך', wind: 8.2, port: 4.2, note: 'עד 33 קשר' },
];
export const LESSONS = [
  { id: 'stop', name: 'לעצור בדיוק', text: 'לעצור בתוך העיגול הלבן. אין בלמים: משלבים אחורה', wind: 0.5 },
  { id: 'turn', name: 'להסתובב במקום', text: 'לסובב את היאכטה בתוך העיגול, עם נגיעות קצרות קדימה ואחורה', wind: 1 },
  { id: 'side', name: 'עגינה לאורך הרציף', text: 'להתקרב באלכסון, ליישר ולעצור לאורך הרציף', wind: 2.2 },
  { id: 'slip', name: 'כניסה לתא', text: 'להיכנס לתא צר בין שתי יאכטות, עם רוח', wind: 3.2 },
];
const D = Math.PI / 180;
const STORM = 16;
const dist = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);

/** mode: trip / lesson / free. easy = עזרה בעגינה */
export function newGame({ mode = 'trip', from = 'telaviv', to = 'limassol', wx = 'good', lesson = 'stop', easy = true }) {
  const w = WX.find((q) => q.id === wx) || WX[1];
  const A = portById(from);
  const B = portById(to);
  const g = {
    mode, wx: w, from: A, to: B, lesson, easy, time: 0, phase: null, at: -1, t: 0, H: null, port: null, wind: { from: 250 * D, v: 0 }, windTo: { from: 250 * D, v: 0 }, gust: 1, seaTo: 0.2, storm: 0, stormTo: 0, flash: 0,
    b: newBoat(), c: newCtl(), sea: newSea(70 * D), goal: null, path: [], strikes: 0, total: 0, cool: 0, fast: 0, text: '', canTie: false, canCast: false, near: 99, say: [], bump: null, jump: null, result: null, fail: false, log: 0, nm: 0,
  };
  const rt = mode === 'trip' ? route(from, to) : null;
  g.route = rt;
  if (mode === 'lesson') g.list = ['lesson'];
  else if (mode === 'free') g.list = ['cast', 'exit', 'free'];
  else g.list = ['cast', 'exit', 'sails', 'leg', ...(w.id === 'storm' ? ['storm'] : []), 'lower', 'enter', 'dock'];
  enterPort(g, A);
  berth(g, 'side', Math.PI);
  next(g);
  return g;
}
function enterPort(g, port) {
  g.port = port;
  g.H = port ? makeHarbor(port) : null;
  g.sea.port = port ? 1 : 0;
}
function berth(g, kind, h) {
  const q = g.H[kind];
  Object.assign(g.b, newBoat({ x: q.x, z: q.z, h, tied: true }), { fend: { l: true, r: true, b: true } });
  Object.assign(g.c, newCtl());
}
const setWind = (g, from, v, now) => {
  g.windTo = { from: from * D, v };
  if (now) g.wind = { from: from * D, v };
};
const settle = (g, h) => {
  g.seaTo = h;
  g.sea.h = h;
  stepSea(g.sea, 0);
  g.b.y = height(g.sea, g.b.x, g.b.z);
};
const openSea = (g, title, sub) => {
  enterPort(g, null);
  g.jump = { text: title, sub };
  const { hoist, heel } = g.b;
  Object.assign(g.b, newBoat({ x: 0, z: 0, h: Math.PI / 2, u: 2.4, hoist, heel }));
  Object.assign(g.c, { wheel: 0, lever: 0, bow: 0, keep: null });
};
const sailing = (g) => g.b.hoist > 0.9 && Math.abs(g.b.eng) < 0.08;

const PHASE = {
  cast: {
    text: 'קשורים לרציף. לשחרר את החבלים ולצאת לדרך',
    on(g) {
      const v = g.wx.port;
      setWind(g, 250, v, true);
      settle(g, 0.18);
      g.canCast = true;
    },
    done: (g) => !g.b.tied,
  },
  exit: {
    text: 'לצאת מהמעגן עם מנוע, לאט, בין שני המגדלורים',
    on(g) {
      g.path = way(g.H, 'side').reverse().slice(1);
      g.seaTo = seaFor(g.wx.wind) * 0.7;
    },
    step(g) {
      if (g.b.z > MOUTH + 10) g.windTo.v = g.wx.wind;
    },
    done: (g) => g.b.z > MOUTH + 45,
  },
  sails: {
    text: 'להרים מפרשים, ואז מנוע לסרק. הרוח לוקחת אותנו',
    on(g) {
      g.path = [{ x: g.b.x - 30, z: g.b.z + 520, r: 45 }];
      g.b.fend = { l: false, r: false, b: false };
      setWind(g, 262, g.wx.wind);
      g.seaTo = seaFor(g.wx.wind) * 0.8;
    },
    done: (g) => (sailing(g) && speedKn(g.b) > 2.6 ? (g.hold += g.dt) > 16 : false) || (!g.path.length && sailing(g)),
  },
  leg: {
    text: 'שטים במפרש. לכוון אל המצוף הראשון',
    on(g) {
      const far = g.route.nm * (g.wx.id === 'storm' ? 0.35 : 0.5);
      openSea(g, `כעבור ${howLong(far)}`, `${Math.round(far)} מייל מ${g.from.name}, רק ים מסביב`);
      g.nm = far;
      setWind(g, 28, g.wx.wind, true);
      settle(g, seaFor(g.wx.wind));
      // מצוף ראשון קרוב לרוח, השני עם הרוח מאחור
      g.path = [{ x: 300, z: -40, r: 26, buoy: true }, { x: 160, z: 240, r: 26, buoy: true }];
      g.c.sails = true;
      g.b.hoist = 1;
    },
    step(g) {
      if (g.path.length === 1) g.text = 'יופי! עכשיו לפנות אל המצוף השני, עם הרוח מאחור';
    },
    done: (g) => !g.path.length,
  },
  storm: {
    text: 'סערה מתקרבת! לצמצם מפרשים עכשיו',
    on(g) {
      const far = g.route.nm * 0.7;
      openSea(g, `כעבור ${howLong(g.route.nm * 0.35)}`, 'הברומטר צונח, והשמיים מתקדרים');
      g.nm = far;
      setWind(g, 5, 9.5, true);
      settle(g, seaFor(8));
      g.c.sails = true;
      g.b.hoist = 1;
      g.b.h = 95 * D;
      g.course = 95 * D;
      g.path = [];
      g.hold = 0;
    },
    step(g) {
      const k = smooth(8, 30, g.t);
      g.windTo.v = lerp(9.5, STORM, k);
      g.seaTo = lerp(seaFor(8), seaFor(STORM), k);
      g.stormTo = smooth(3, 22, g.t);
      const off = Math.abs(wrap(g.b.h - g.course));
      if (g.t > 24 && off < 32 * D) g.hold += g.dt;
      const reefed = g.c.reef === 2 || g.b.hoist < 0.1;
      const s = Math.ceil(clamp(55 - g.hold, 0, 55));
      if (g.b.torn) g.text = off > 32 * D ? 'המפרש נקרע. מנוע קדימה ולחזור לכיוון שבחץ' : `המפרש נקרע, ממשיכים עם מנוע. עוד ${s} שניות`;
      else if (!reefed) g.text = g.t < 18 ? 'סערה מתקרבת! לצמצם מפרשים פעמיים' : 'יותר מדי מפרש! לצמצם לפני שייקרע';
      else if (off > 32 * D) g.text = 'לחזור לכיוון שבחץ, שהגלים לא יהפכו אותנו';
      else g.text = `יופי. להחזיק בכיוון, עוד ${s} שניות`;
      if (g.storm > 0.6 && Math.random() < g.dt * 0.13) {
        g.flash = 1;
        g.say.push({ snd: 'thunder', far: Math.random() });
      }
    },
    done: (g) => g.hold > 55,
  },
  lower: {
    text: 'הנמל לפנינו. להוריד מפרשים ולהדליק מנוע',
    on(g) {
      enterPort(g, g.to);
      g.nm = g.route.nm;
      g.jump = { text: g.to.name, sub: `${g.to.country ? `${g.to.country}, ` : ''}אחרי ${g.nm} מייל בים` };
      const up = !g.b.torn;
      Object.assign(g.b, newBoat({ x: 165 * g.H.m, z: 640, h: 0, u: 2.6, hoist: up ? 1 : 0, torn: !up }));
      Object.assign(g.c, newCtl(), { sails: up, reef: 0 });
      g.stormTo = 0;
      g.storm = 0;
      setWind(g, 100, g.wx.wind * 0.8, true);
      settle(g, seaFor(g.wx.wind) * 0.6);
      g.path = [{ x: 160 * g.H.m, z: 330, r: 40 }];
    },
    done: (g) => g.b.hoist < 0.05 && g.b.z < 480,
  },
  enter: {
    text: 'להיכנס לאט בין המגדלורים: אדום משמאל, ירוק מימין',
    on(g) {
      g.path = way(g.H, g.to.berth);
      if (g.H.port.redRight) g.text = 'להיכנס לאט בין המגדלורים. באמריקה זה הפוך: אדום מימין';
    },
    step(g) {
      if (g.b.z < MOUTH + 90) {
        g.windTo.v = g.wx.port;
        g.seaTo = 0.35;
      }
    },
    done: (g) => !g.path.length,
  },
  dock: {
    text: 'לעגון בתוך המסגרת הלבנה, לעצור ולקשור',
    on(g) {
      g.path = [];
      g.spot = g.H[g.to.berth];
      g.text = g.to.berth === 'slip' ? 'להיכנס לתא שבין שתי היאכטות, לעצור ולקשור' : 'להיצמד לרציף בתוך המסגרת הלבנה, לעצור ולקשור';
    },
    done: (g) => g.b.tied,
  },
  lesson: {
    text: '',
    on(g) {
      const L = LESSONS.find((q) => q.id === g.lesson);
      g.text = L.text;
      const { m } = g.H;
      setWind(g, 280, L.wind, true);
      settle(g, 0.12);
      const start = { stop: [168, 196, 0], turn: [172, 112, 0], side: [168, 138, 0], slip: [62, 118, 0] }[L.id];
      g.b.tied = false;
      Object.assign(g.b, { x: start[0] * m, z: start[1], h: start[2], u: L.id === 'stop' ? 1.4 : 0.7 });
      if (L.id === 'stop') g.ring = { x: 172 * m, z: 122, r: 9 };
      if (L.id === 'turn') g.ring = { x: 172 * m, z: 104, r: 17 };
      if (L.id === 'side' || L.id === 'slip') g.spot = g.H[L.id];
      if (L.id === 'stop' || L.id === 'turn') g.b.fend = { l: false, r: false, b: false };
      g.spun = 0;
    },
    step(g) {
      if (g.lesson === 'turn') {
        g.spun += g.b.r * g.dt;
        const left = Math.max(0, 180 - Math.abs(g.spun) / D);
        g.text = left > 4 ? `להסתובב בתוך העיגול. נשארו ${Math.round(left / 5) * 5} מעלות` : 'עכשיו לעצור בתוך העיגול';
      }
    },
    done(g) {
      if (g.spot) return g.b.tied;
      const ok = dist(g.b, g.ring) < g.ring.r - (g.lesson === 'stop' ? 4 : 0) && speedKn(g.b) < 0.35 && (g.lesson !== 'turn' || Math.abs(g.spun) > 176 * D);
      g.hold = ok ? g.hold + g.dt : 0;
      return g.hold > 1.6;
    },
  },
  free: {
    text: 'שייט חופשי',
    on(g) {
      g.path = [];
      g.seaTo = seaFor(g.wx.wind);
      setWind(g, 250, g.wx.wind);
      g.say.push({ toast: 'אין משימות. אפשר להרים מפרשים, או לחזור ולעגון' });
      g.spot = g.H.side;
      g.b.fend = { l: false, r: false, b: false };
    },
    step(g) {
      const wild = g.wx.id === 'storm' ? smooth(700, 1500, Math.hypot(g.b.x, g.b.z)) : 0;
      g.stormTo = wild;
      g.windTo.v = lerp(g.b.z < MOUTH + 20 ? g.wx.port : g.wx.wind, STORM, wild);
      g.seaTo = seaFor(g.windTo.v) * 0.9;
      g.text = wild > 0.3 ? 'סערה. לצמצם מפרשים, או לחזור לכיוון החוף' : '';
    },
    done: () => false,
  },
};

function next(g) {
  g.at += 1;
  const id = g.list[g.at];
  if (!id) {
    const s = g.total;
    g.phase = 'end';
    g.path = [];
    g.result = { stars: clamp(3 - (s > 0 ? 1 : 0) - (s > 1 || g.tore ? 1 : 0), 1, 3), strikes: s, time: g.time, nm: g.nm, tore: Boolean(g.tore) };
    return;
  }
  Object.assign(g, { phase: id, t: 0, hold: 0, spot: null, ring: null, canCast: false, text: PHASE[id].text });
  PHASE[id].on?.(g);
  g.snap = JSON.stringify({ b: g.b, c: g.c, wind: g.wind, windTo: g.windTo, seaTo: g.seaTo, h: g.sea.h, path: g.path, text: g.text, stormTo: g.stormTo, storm: g.storm, total: g.total, tore: g.tore, port: g.port?.id });
}
/** מתחילים מחדש את השלב הנוכחי */
export function retry(g) {
  const q = JSON.parse(g.snap);
  enterPort(g, portById(q.port));
  Object.assign(g, { b: q.b, wind: q.wind, windTo: q.windTo, seaTo: q.seaTo, path: q.path, text: q.text, stormTo: q.stormTo, storm: q.storm, total: q.total, tore: q.tore, strikes: 0, fail: false, t: 0, hold: 0, spun: 0, cool: 1, fast: 0, jump: null });
  Object.assign(g.c, newCtl(), q.c);
  g.sea.h = q.h;
  if (g.phase === 'cast') g.canCast = true;
}
/** דילוג על השלב: ממקם את היאכטה בסוף שלו */
export function skip(g) {
  if (g.phase === 'cast') cast(g);
  else if (g.phase === 'exit') {
    Object.assign(g.b, { x: 158 * g.H.m, z: MOUTH + 60, h: Math.PI, u: 1.6, v: 0, r: 0 });
    next(g);
  } else if (g.phase === 'enter') {
    const p = way(g.H, g.to.berth).at(-1);
    Object.assign(g.b, { x: p.x, z: p.z, h: 0, u: 0.4, v: 0, r: 0 });
    Object.assign(g.c, { lever: 0, wheel: 0, keep: null });
    next(g);
  } else if (g.phase === 'lower') {
    g.c.sails = false;
    g.b.hoist = 0;
    g.b.z = Math.min(g.b.z, 400);
    next(g);
  } else if (['sails', 'leg', 'storm'].includes(g.phase)) next(g);
}
export const canSkip = (g) => ['exit', 'sails', 'leg', 'storm', 'lower', 'enter'].includes(g.phase);
export function cast(g) {
  if (!g.b.tied || g.result) return;
  g.b.tied = false;
  g.canCast = false;
  g.b.v = 0.12 * g.H.m; // דחיפה קטנה מהרציף
  g.say.push({ toast: 'החבלים שוחררו' });
}
export function tie(g) {
  if (!g.canTie) return;
  g.b.tied = true;
  g.canTie = false;
  g.c.lever = 0;
  if (g.mode === 'free') {
    g.canCast = true;
    g.say.push({ toast: 'קשורים. ברוכים השבים' });
  }
}

/** צעד של המשחק */
export function stepGame(g, dt) {
  g.dt = dt;
  g.time += dt;
  g.t += dt;
  g.jump = null;
  // הרוח משתנה לאט, עם משבים
  const k = 1 - Math.exp(-dt * 0.25);
  g.gust = 1 + (0.05 + 0.07 * g.storm) * (Math.sin(g.time * 0.61) + Math.sin(g.time * 0.23 + 2) + 0.6 * Math.sin(g.time * 1.7));
  g.wind.from += wrap(g.windTo.from + 0.05 * Math.sin(g.time * 0.11) - g.wind.from) * k;
  g.wind.v += (g.windTo.v * g.gust - g.wind.v) * (1 - Math.exp(-dt * 0.9));
  g.sea.h += (g.seaTo - g.sea.h) * (1 - Math.exp(-dt * 0.12));
  g.storm += (g.stormTo - g.storm) * (1 - Math.exp(-dt * 0.5));
  g.flash *= Math.exp(-dt * 5);
  stepSea(g.sea, dt);
  if (g.fail || g.result) {
    g.c.lever = 0;
    g.c.bow = 0;
  }
  const n = Math.max(1, Math.ceil(dt / 0.017));
  let worst = null;
  for (let i = 0; i < n; i += 1) {
    stepBoat(g.b, g.c, g.wind, g.sea, dt / n, { ease: g.easy && Boolean(g.H) && g.b.z < MOUTH + 30 });
    if (g.H && !g.b.tied) {
      const w = collide(g.H, g.b);
      if (w && (!worst || w.hit > worst.hit)) worst = w;
    }
  }
  g.log += Math.abs(g.b.u) * dt;
  if (g.b.gybe) g.say.push({ snd: 'slam', toast: 'המנור עבר צד. לשמור על הראש!' });
  if (g.b.tore) {
    g.b.tore = false;
    g.tore = true;
    g.say.push({ snd: 'rip', toast: 'המפרש נקרע מהרוח' });
  }
  g.cool -= dt;
  g.bump = null;
  if (worst && !g.fail && !g.result && worst.hit > 0.1) {
    g.bump = worst;
    const limit = worst.soft ? 0.85 : 0.38;
    if (worst.hit > limit && g.cool <= 0) {
      g.cool = 4;
      g.strikes += 1;
      g.total += 1;
      g.say.push({ snd: 'crash', strike: true, toast: g.strikes >= 3 ? null : `מכה! ${worst.kind === 'boat' ? 'פגענו ביאכטה' : worst.kind === 'rock' ? 'פגענו בשובר הגלים' : 'פגענו ברציף'}` });
      if (g.strikes >= 3 && g.mode !== 'free') g.fail = true;
    } else if (g.cool <= 0) {
      g.cool = 1.5;
      g.say.push({ snd: 'thud' });
    }
  }
  g.near = g.H ? clearance(g.H, g.b) : 99;
  if (g.fail || g.result) return;
  // מהירות במעגן
  const quick = g.H && g.b.z < MOUTH && speedKn(g.b) > 5.4;
  g.fast = quick ? g.fast + dt : 0;
  g.slow = g.fast > 1.2;
  const q = g.path[0];
  if (q && dist(g.b, q) < (q.r || 17)) {
    g.path.shift();
    g.say.push({ snd: 'ding' });
  }
  [g.goal] = g.path;
  const S = g.spot;
  g.fit = S ? inBerth(S, g.b) : null;
  g.canTie = Boolean(S && !g.b.tied && g.fit.ok && speedKn(g.b) < 0.7);
  const p = PHASE[g.phase];
  p.step?.(g);
  if (p.done(g)) next(g);
}
export const compass = (g, h) => {
  const sea = g.port?.sea ?? 180;
  return (((h / D + sea - 180) % 360) + 360) % 360;
};
export { KN };
