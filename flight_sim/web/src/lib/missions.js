// המשימות: מה עושים, באיזה מטוס, ומה קורה בכל שלב. בלי ציור: stage.js מריץ step בכל תמונה ומצייר לפי השדות.
import { angles, fromAngles } from './flight.js';
import { clamp, lerp, rng, smooth, toXZ } from './geo.js';
import { layout, runwayName, stand, taxiRoute, TAXI_V, toLocal, toWorld } from './airport.js';
import { impact, newArena, stepArena, targetsLeft } from './combat.js';
import { bearing, clock, finish, flat, radio } from './kit.js';
import { deckSpot, newDeck, onDeck, SPOTS } from './deck.js';
import { initSpray, stepSpray } from './spray.js';
import { initFire, splashAt, stepFire } from './fire.js';

export { clock } from './kit.js';

const WAR = ['fighter1', 'fighter2'];
const BIG = ['liner', 'cargo'];
/** kind: strike / air / flight / drop / tour / hunt (טנקים) / naval (ספינות ואז סיפון) / spray / fire. at = המטרה, from = איפה מתחילים (שניהם קו רוחב, קו אורך) */
export const MISSIONS = [
  {
    id: 'radar', kind: 'strike', planes: WAR, name: 'לשתק את המכ״ם', where: 'רכס הררי בדרום לבנון', time: 'morning', weather: 'fair',
    brief: 'תחנת מכ״ם של האויב יושבת על הרכס, ולידה סוללת טילי נ״מ. להגיע נמוך, להשמיד את המכ״ם ואת הסוללה, ולחזור.',
    at: [33.43, 35.788], from: [33.29, 35.68], alt: 2300,
    units: [['radar', 0, 0, 1], ['radar', 95, 70, 1], ['bunker', -90, 60, 1], ['sam', 620, -420, 1], ['truck', -40, 120], ['truck', 40, 135]],
    bandits: [],
  },
  {
    id: 'airfield', kind: 'strike', planes: WAR, name: 'שדה התעופה של האויב', where: 'מישור הבשן, סוריה', time: 'noon', weather: 'clear',
    brief: 'מטוסי האויב ממריאים מהשדה הזה. להשמיד את הסככות ואת מכלי הדלק. שתי סוללות נ״מ מגינות עליו, ומטוס אחד כבר באוויר.',
    at: [32.93, 35.925], from: [32.83, 35.68], alt: 1900,
    units: [['hangar', -260, -120, 1], ['hangar', -260, 0, 1], ['hangar', -260, 120, 1], ['tank', -330, 260, 1], ['tank', -290, 290, 1], ['sam', 900, 500], ['sam', -1100, -700], ['truck', -200, 230]],
    strip: true, bandits: [[5200, 1900, -1600]],
  },
  {
    id: 'dogfight', kind: 'air', planes: WAR, name: 'קרב אוויר', where: 'מעל הים, מול תל אביב', time: 'morning', weather: 'fair',
    brief: 'שלושה מטוסי אויב מתקרבים מהים. להפיל את כולם לפני שהם מגיעים לחוף.',
    at: [32.1, 34.45], from: [32.07, 34.7], alt: 2300,
    units: [], bandits: [[-2200, 300, -700], [-3400, 700, 600], [-9500, 500, 200]],
  },
  { id: 'athens', kind: 'flight', planes: BIG, dest: 'lgav', name: 'טיסה לאתונה', city: 'אתונה', hours: 'שעתיים', where: 'נתב״ג – אתונה', time: 'morning', weather: 'fair', arrive: { storm: 0, time: 'noon', weather: 'fair' } },
  { id: 'rome', kind: 'flight', planes: BIG, dest: 'lirf', name: 'טיסה לרומא', city: 'רומא', hours: 'שלוש שעות', where: 'נתב״ג – רומא', time: 'noon', weather: 'fair', arrive: { storm: 0.42, time: 'noon', weather: 'heavy' } },
  { id: 'barcelona', kind: 'flight', planes: BIG, dest: 'lebl', name: 'טיסה לברצלונה', city: 'ברצלונה', hours: 'ארבע שעות', where: 'נתב״ג – ברצלונה', time: 'noon', weather: 'fair', arrive: { storm: 0, time: 'sunset', weather: 'fair' } },
  {
    id: 'drop', kind: 'drop', planes: ['cargo'], name: 'הצנחת ציוד', where: 'הנגב', time: 'morning', weather: 'clear',
    brief: 'שלושה צוותים מחכים לציוד במדבר. לטוס נמוך מעל כל סימון ולהטיל ארגז עם מצנח, כמה שיותר קרוב למרכז.',
    from: [31.13, 34.72], alt: 850, zones: [[31.04, 34.66], [30.955, 34.71], [30.9, 34.83]],
  },
  {
    id: 'tour', kind: 'tour', planes: ['light'], name: 'טבעות מעל תל אביב', where: 'החוף והמגדלים', time: 'morning', weather: 'fair',
    brief: 'תשע טבעות לאורך החוף ובין המגדלים. לעבור בתוך כולן, כמה שיותר מהר.',
    from: [32.02, 34.728], alt: 260,
    rings: [[32.038, 34.742, 200], [32.055, 34.75, 150], [32.072, 34.758, 130], [32.09, 34.7655, 150], [32.107, 34.773, 230], [32.112, 34.795, 260], [32.098, 34.808, 270], [32.083, 34.797, 280], [32.07, 34.783, 300]],
  },
  {
    id: 'spray', kind: 'spray', planes: ['duster'], name: 'ריסוס שדות', where: 'עמק יזרעאל', time: 'morning', weather: 'clear',
    brief: 'שלושה שדות בעמק מחכים לריסוס. לרדת ממש נמוך, להתיישר עם השדה, ולהחזיק את ״לרסס״ מקצה לקצה. עוברים על שלושתם בשורה, מסתובבים, וחוזרים על הצד השני.',
    from: [32.612, 35.2278], alt: 60, fields: [[32.598, 35.242, 140], [32.5918, 35.2482, 140], [32.5856, 35.2544, 140]],
  },
  {
    id: 'fire', kind: 'fire', planes: ['tanker'], name: 'כיבוי שריפות', where: 'צפון הכינרת', time: 'noon', weather: 'clear',
    brief: 'שלוש שריפות בוערות בשדות ליד הכינרת. להטיל מים כשהסימון על האש, ואז לרדת אל האגם, להחליק על המים כדי לשאוב, ולחזור.',
    from: [32.845, 35.592], alt: 260, lake: [32.862, 35.602], fires: [[32.901, 35.6285], [32.892, 35.651], [32.879, 35.6485]],
  },
  {
    id: 'tanks', kind: 'hunt', planes: ['gunship'], name: 'ציד טנקים', where: 'מישור הבשן, סוריה', time: 'morning', weather: 'fair',
    brief: 'טור טנקים של האויב נוסע במישור. לטוס נמוך, להינעל ולשגר טילים. התותח מסתובב לבד אל המטרה. להיזהר מתותחי הנ״מ ומסוללת הטילים.',
    at: [33.03, 35.915], from: [33.0, 35.868], alt: 70, bandits: [],
    units: [
      ...[0, 1, 2, 3].map((i) => ['armor', 0, 0, 1, { r: 520, a: i * 0.13, w: 0.014 }]),
      ['armor', 900, 500, 1], ['armor', 980, 560, 1], ['armor', 930, 640, 1], ['armor', 1040, 470, 1],
      ['flak', 760, 380, 1], ['flak', -420, -700, 1], ['truck', 880, 430], ['sam', 1500, -500],
    ],
  },
  {
    id: 'ships', kind: 'naval', planes: ['navy'], name: 'מהים אל הסיפון', where: 'הים הפתוח, מול חיפה', time: 'morning', weather: 'fair',
    brief: 'ממריאים מהסיפון של נושאת המסוקים, מטביעים את ספינות האויב שמתקרבות, וחוזרים לנחות על הסיפון. טיסה נמוכה מעל המים מסתירה מהטילים.',
    at: [32.93, 34.55], from: [32.88, 34.58], bandits: [], deck: 350,
    units: [['ship', 0, 0, 1, { r: 900, a: 0, w: 0.008 }], ['boat', 0, 0, 1, { r: 1500, a: 0.5, w: 0.0075 }], ['boat', 0, 0, 1, { r: 1500, a: 2.4, w: 0.0075 }], ['boat', 0, 0, 1, { r: 1500, a: 4.4, w: 0.0075 }]],
  },
];
export const missionById = (id) => MISSIONS.find((m) => m.id === id) || null;
export const missionsFor = (plane) => MISSIONS.filter((m) => m.planes.includes(plane));

const D2R = Math.PI / 180;
const KIND = { radar: ['מכ״ם', 24], bunker: ['חדר פיקוד', 26], sam: ['סוללת נ״מ', 26], truck: ['משאית', 12], hangar: ['סככה', 34], tank: ['מכל דלק', 20], armor: ['טנק', 13], flak: ['תותח נ״מ', 13], boat: ['סירת טילים', 24], ship: ['ספינת קרב', 46] };
const BIGGER = { tank: 3, hangar: 2.2, ship: 3.4, boat: 2.2 };

/** env: { plane, ground(x, z) → גובה, air = Terrain.air, seed } */
export function startMission(def, env) {
  const m = {
    def, env, rand: rng(env.seed ?? Math.floor(Math.random() * 1e9)), time: 0, phase: 'go', text: '', radio: null, marks: [], storm: 0, hold: false, result: null, fail: null,
    arena: null, guide: null, bridge: null, jump: null, crates: [], rings: [], deck: null, tug: null, say: [], act: {}, canSkip: false,
  };
  RUN[def.kind].init(m);
  return m;
}
export function stepMission(m, s, ctl, dt) {
  if (m.result || m.fail) {
    if (m.arena && !m.arena.down) stepArena(m.arena, s, {}, dt);
    return;
  }
  m.time += dt;
  RUN[m.def.kind].step(m, s, ctl, dt);
  m.act = { gun: m.act.gun };
}
export function skipMission(m, s) {
  if (m.canSkip) RUN[m.def.kind].skip?.(m, s);
}

// ---------- משימות קרב ----------
function initWar(m) {
  const { def, env } = m;
  const [cx, cz] = toXZ(...def.at);
  const [x, z] = toXZ(...def.from);
  const here = { x, z };
  m.home = here;
  m.center = { x: cx, z: cz };
  const units = def.units.map(([kind, dx, dz, goal, loop]) => {
    const X = cx + dx;
    const Z = cz + dz;
    return { kind, name: KIND[kind][0], r: KIND[kind][1], x: X, y: env.ground(X, Z), z: Z, goal: Boolean(goal), big: BIGGER[kind] || 1.6, loop: loop && { ...loop, x: X, z: Z } };
  });
  const { heli } = env.plane;
  const y0 = heli ? env.ground(x, z) + (def.alt || 0) : Math.max(def.alt, env.ground(x, z) + 500);
  const bandits = def.bandits.map(([dx, dy, dz]) => ({ name: 'מטוס אויב', x: cx + dx, y: def.kind === 'air' ? y0 + dy : env.ground(cx + dx, cz + dz) + dy, z: cz + dz, d: [x - cx, 0, z - cz] }));
  m.arena = newArena({ units, bandits, ground: env.ground, rand: m.rand, heli });
  m.spawn = { x, y: y0, z, hdg: bearing(here, m.center) };
  m.phase = 'attack';
  if (def.deck !== undefined) {
    m.deck = newDeck(x, z, def.deck);
    m.spawn = { ...deckSpot(m.deck, SPOTS[0]), y: m.deck.y, hdg: def.deck, ground: true };
    radio(m, 'גשר הפיקוד', 'ספינות אויב מתקרבות אלינו. רשאי להמריא מהסיפון.');
  } else if (def.kind === 'hunt') radio(m, 'חמ״ל', 'טור טנקים לפניך. להישאר נמוך, ולהיזהר מתותחי הנ״מ.');
  else radio(m, 'חמ״ל', def.kind === 'air' ? 'זוהו מטוסי אויב מול החוף. רשאי לפתוח באש.' : 'המטרה מסומנת לפניך. סוללות נ״מ פעילות באזור. נורים מטעים טילים.');
}
function stepWar(m, s, ctl, dt) {
  const a = m.arena;
  stepArena(a, s, m.act, dt);
  if (a.hp <= 0) {
    m.fail = 'shot';
    return;
  }
  const left = targetsLeft(a);
  const { kind } = m.def;
  m.marks = [
    ...a.bandits.filter((b) => !b.dead && !b.down).map((b) => ({ id: b.id, kind: 'foe', name: b.name, x: b.x, y: b.y, z: b.z })),
    ...a.units.filter((u) => !u.dead && (u.goal || u.kind === 'sam')).map((u) => ({ id: u.id, kind: u.kind === 'sam' || u.kind === 'flak' ? 'sam' : 'goal', name: u.name, x: u.x, y: u.y + (u.kind === 'armor' ? 4 : 14), z: u.z })),
  ];
  if (m.phase === 'attack') {
    m.text = m.deck && s.onGround ? 'להמריא: להרים את הידית השמאלית' : { air: `להפיל את מטוסי האויב. נשארו ${left}`, naval: `להטביע את ספינות האויב. נשארו ${left}`, hunt: `לצוד את הטנקים. נשארו ${left}` }[kind] || `להשמיד את המטרות. נשארו ${left}`;
    if (left === 0) {
      m.phase = 'home';
      radio(m, 'חמ״ל', m.deck ? 'כל הספינות טבעו! חוזרים לנחות על הסיפון.' : kind === 'air' ? 'כל המטוסים הופלו. חזור לחוף.' : 'כל המטרות הושמדו. צא מהאזור, חוזרים הביתה.');
    }
  } else if (m.deck) {
    stepDeck(m, s, a);
  } else {
    m.text = 'לחזור הביתה, אל הסימון';
    m.marks.unshift({ id: 'home', kind: 'way', name: 'הביתה', x: m.home.x, y: Math.max(s.y, 300), z: m.home.z });
    if (flat(s, m.home) < (m.env.plane.heli ? 600 : 4500)) {
      const used = a.full.missiles - a.ammo.missiles + a.full.bombs - a.ammo.bombs;
      const { heli } = m.env.plane;
      finish(m, a.hp > 65 ? 3 : a.hp > 30 ? 2 : 1, 'המשימה הושלמה', [[heli ? 'מצב המסוק' : 'מצב המטוס', `${Math.round(a.hp)}%`], [heli ? 'טנקים ותותחים' : 'מטרות קרקע', String(a.kills.ground)], ...(heli ? [] : [['מטוסים שהופלו', String(a.kills.air)]]), [heli ? 'טילים ורקטות' : 'טילים ופצצות', String(used)], ['זמן', clock(m.time)]]);
    }
  }
}
/** אחרי הקרב: לחזור אל האונייה ולהתיישב על הסיפון */
function stepDeck(m, s, a) {
  const d = m.deck;
  const spot = { ...deckSpot(d, SPOTS[0]), y: d.y };
  const far = flat(s, spot);
  m.marks.unshift({ id: 'deck', kind: 'way', name: far > 900 ? 'נושאת המסוקים' : 'כאן נוחתים', x: spot.x, y: d.y + (far > 900 ? 25 : 1), z: spot.z });
  if (!s.onGround) {
    const fast = Math.hypot(s.vx, s.vz) > 14;
    m.text = far > 700 ? 'לחזור אל נושאת המסוקים' : far > 150 && fast ? 'להאט: למשוך את המקל לאחור' : far > 25 ? 'לאט אל עיגול הנחיתה' : 'להוריד את הידית השמאלית ולשבת על הסיפון';
    return;
  }
  const [u, v] = onDeck(d, s.x, s.z);
  if (s.y < d.y || Math.abs(u) > 98 || Math.abs(v) > 16) return;
  m.text = 'נחתנו!';
  if (s.speed > 1) return;
  const off = Math.min(...SPOTS.map((q) => Math.hypot(u - q, v + 3)));
  finish(m, a.hp > 60 && off < 9 ? 3 : a.hp > 30 ? 2 : 1, 'הספינות טבעו, והמסוק על הסיפון', [['מצב המסוק', `${Math.round(a.hp)}%`], ['ספינות שהוטבעו', String(a.kills.ground)], ['מרחק ממרכז העיגול', `${Math.round(off)} מ׳`], ['זמן', clock(m.time)]]);
}

// ---------- טיסת נוסעים / מטען לאירופה ----------
const CALL = { liner: 'כחול־לבן 417', cargo: 'ענק 52' };
function initFlight(m) {
  const { def, env } = m;
  const r = env.air.find((q) => q.air.id === 'llbg' && q.hdg === 84);
  const gate = layout(r).gates[3];
  m.r = r;
  m.gate = gate;
  m.dir = m.rand() < 0.5 ? 1 : -1;
  m.rw = runwayName(r.hdg + (m.dir > 0 ? 0 : 180));
  m.dest = env.air.find((q) => q.air.id === def.dest);
  m.call = CALL[env.plane.id] || 'טיסה 417';
  const p = stand(r, gate, env.plane);
  m.spawn = { x: p.x, y: r.y + 0.3, z: p.z, hdg: p.hdg, ground: true };
  m.phase = 'gate';
  m.hold = true;
  m.bridge = { air: 'llbg', gate: 3, k: 0 };
  m.t = 0;
  m.comfort = 100;
  m.route = taxiRoute(r, gate, m.dir);
  m.canSkip = true;
  radio(m, 'צוות הקרקע', env.plane.id === 'cargo' ? 'המטען נעול. מנתקים את הציוד.' : 'כל הנוסעים עלו. סוגרים דלתות והשרוול מתנתק.');
}
/** מקום המטוס בדחיפה לאחור: ישר לאחור, ואז קשת אל מסלול ההסעה */
export function pushPath(r, gate, plane, dir, t) {
  const p = layout(r);
  const v0 = p.face - plane.len / 2 - 5;
  const v1 = TAXI_V + 46;
  const L1 = v0 - v1;
  const L2 = 74;
  const d = clamp(t, 0, 1) * (L1 + L2);
  let u = gate.u;
  let v = v0 - Math.min(d, L1);
  let a = 0; // 0 = האף אל המסוף, 1 = לאורך מסלול ההסעה
  if (d > L1) {
    const k = (d - L1) / L2;
    u = gate.u + dir * 48 * k * k;
    v = lerp(v1, TAXI_V, 2 * k - k * k);
    a = Math.atan2(2 * k * 48, (2 - 2 * k) * 46) / (Math.PI / 2);
  }
  const [x, z] = toWorld(r, u, v * p.s);
  // האף מסתכל אל קצה המסלול שממנו ממריאים (הפוך מכיוון הדחיפה)
  const h0 = r.hdg + 90 * p.s;
  return { x, z, hdg: h0 + a * 90 * p.s * dir };
}
function put(s, p) {
  s.x = p.x;
  s.z = p.z;
  s.q = fromAngles(p.hdg * D2R);
  s.vx = 0;
  s.vy = 0;
  s.vz = 0;
  s.speed = 0;
}
function lineUp(m, s) {
  const { r, dir } = m;
  const [x, z] = toWorld(r, -dir * (layout(r).end - 60), 0);
  put(s, { x, z, hdg: r.hdg + (dir > 0 ? 0 : 180) });
  s.y = r.y + 0.3 + s.plane.gear;
  s.onGround = true;
}
const PUSH = 19;
function clear(m) {
  m.phase = 'takeoff';
  m.canSkip = false;
  m.guide = null;
  radio(m, 'מגדל נתב״ג', `${m.call}, מסלול ${m.rw}, הרוח חלשה. רשאי להמריא. טיסה נעימה ל${m.def.city}.`);
}
function stepFlight(m, s, ctl, dt) {
  const { r, dir, def } = m;
  m.t += dt;
  const a = angles(s.q);
  if (!m.hold && !s.onGround) {
    // נוחות הנוסעים: עומסים חדים ופניות חדות
    m.comfort -= dt * (Math.max(0, Math.abs(s.g - 1) - 0.32 - m.storm * 0.4) * 9 + Math.max(0, Math.abs(a.bank) - 0.62) * 14);
    m.sink = s.vs;
  }
  m.marks = [];
  if (m.phase === 'gate') {
    m.text = def.planes.length && m.env.plane.id === 'cargo' ? 'מתכוננים ליציאה' : 'השרוול מתנתק מהמטוס';
    m.bridge.k = smooth(3, 8, m.t);
    if (m.t > 9) {
      m.phase = 'push';
      m.t = 0;
      radio(m, 'מגדל נתב״ג', `${m.call}, מאושרת דחיפה לאחור. מסלול ההמראה היום: ${m.rw}.`);
    }
  } else if (m.phase === 'push') {
    m.text = 'דחיפה לאחור מהשער';
    const k = m.t / PUSH;
    const e = k < 0 ? 0 : k > 1 ? 1 : k * k * (3 - 2 * k);
    const p = pushPath(r, m.gate, s.plane, dir, e);
    put(s, p);
    m.tug = { ...p };
    if (k >= 1.06) startTaxi(m);
  } else if (m.phase === 'taxi') {
    const next = m.route[m.leg];
    const d = flat(s, next);
    m.text = m.leg >= 3 ? 'להיכנס למסלול ולהתיישר על הקו' : `להסיע אל מסלול ${m.rw}, לפי הקו הירוק`;
    m.marks = [{ id: 'taxi', kind: 'way', name: m.leg >= 2 ? `מסלול ${m.rw}` : 'מסלול ההסעה', x: next.x, y: r.y + 4, z: next.z }];
    // עברנו את הנקודה, או קרוב אליה
    const prev = m.route[m.leg - 1] || next;
    const along = (s.x - prev.x) * (next.x - prev.x) + (s.z - prev.z) * (next.z - prev.z);
    const L2 = flat(prev, next) ** 2;
    if (d < 22 || (L2 > 1 && along > L2 && d < 70)) {
      m.leg += 1;
      if (m.leg === 2) radio(m, 'מגדל נתב״ג', `${m.call}, רשאי להיכנס למסלול ${m.rw}.`);
      if (m.leg >= m.route.length) clear(m);
      else m.guide = [{ x: s.x, z: s.z }, ...m.route.slice(m.leg)];
    }
    if (s.speed > 24 && !m.fast) {
      m.fast = true;
      radio(m, 'מגדל נתב״ג', `${m.call}, מהר מדי להסעה. להאט, בבקשה.`);
    }
    if (!s.onGround) takeoffDone(m);
  } else if (m.phase === 'takeoff') {
    const v = Math.round((s.plane.vRot * 3.6) / 10) * 10;
    m.text = s.speed > s.plane.vRot ? 'עכשיו: למשוך את המקל' : `גז מלא. ב-${v} קמ״ש למשוך את המקל`;
    if (!s.onGround && s.agl > 60) takeoffDone(m);
  } else if (m.phase === 'climb' || m.phase === 'storm') {
    const w = m.way;
    const d = flat(s, w);
    const low = s.y < w.y - 500;
    if (m.phase === 'climb') m.text = low ? `לטפס ל-${w.y} מטר, ולטוס אל הסימון` : 'לטוס אל הסימון, מעל הים';
    else m.text = m.storm > 0.45 ? 'סערה: לשמור על המטוס ישר ויציב' : 'לטוס אל הסימון';
    m.marks = [{ id: 'way', kind: 'way', name: m.phase === 'climb' ? 'נתיב לאירופה' : 'היציאה מהסערה', x: w.x, y: w.y, z: w.z }];
    if (m.phase === 'climb') {
      m.storm = 0.55 * (1 - smooth(2600, 9000, d));
      if (d < 2600) {
        m.phase = 'storm';
        m.t = 0;
        const t = norm2(w.x - s.x, w.z - s.z);
        m.way = { x: w.x + t[0] * 5000 - 9000, y: 2900, z: w.z + t[1] * 3000 - 3500 };
        radio(m, 'בקרת טיסה', `${m.call}, סופת רעמים לפניך. ייתכנו ברקים וטלטלות. חגורות מהודקות.`);
      }
    } else {
      m.storm = m.t < 45 ? lerp(0.55, 1, smooth(0, 9, m.t)) : lerp(1, 0.25, smooth(45, 62, m.t));
      if (m.t > 21 && !m.struck) {
        m.struck = true;
        m.strike = true; // ברק פוגע במטוס עצמו
        radio(m, 'קברניט', 'ברק פגע במטוס. הכול תקין, המטוס בנוי לזה.');
      }
      if (m.t > 30) m.canSkip = true;
      if (m.t > 66 || (m.t > 45 && d < 2500)) toArrival(m);
    }
  } else if (m.phase === 'approach') {
    const [u, v] = toLocal(m.dest, s.x, s.z);
    const go = -u - m.dest.len / 2; // כמה נשאר עד סף המסלול
    const want = glide(m.dest, Math.max(0, go + 300));
    const off = s.y - want;
    m.storm = def.arrive.storm;
    m.text = go > 0 ? (off > 160 ? 'גבוה מדי: להוריד קצת' : off < -90 ? 'נמוך מדי: לעלות קצת' : Math.abs(v) > 220 ? 'להתיישר מול המסלול' : go < 5000 ? 'גז נמוך, אף ישר, וירידה עדינה' : 'מצוין. להמשיך ישר אל המסלול') : 'לנחות על המסלול';
    const g = [9000, 6000, 3500, 1200].find((q) => q < go - 300);
    const past = go < 250; // מעל המסלול: הסימון עובר לקצה הרחוק, כדי שלא יישאר מאחור
    const [gx, gz] = toWorld(m.dest, past ? m.dest.len / 2 : -m.dest.len / 2 - (g ?? -300), 0);
    m.marks = [{ id: 'ils', kind: 'way', name: g ? 'נתיב הנחיתה' : past ? 'סוף המסלול' : 'נקודת הנגיעה', x: gx, y: g ? glide(m.dest, g + 300) : m.dest.y + 3, z: gz }];
    if (go < 3200 && !m.cleared) {
      m.cleared = true;
      radio(m, `מגדל ${def.city}`, `${m.call}, מסלול ${runwayName(m.dest.hdg)}, רשאי לנחות.`);
    }
    if (go < -m.dest.len - 1500) {
      radio(m, `מגדל ${def.city}`, 'עברת את המסלול. עושים סיבוב נוסף, ננסה שוב.');
      toArrival(m, true);
    }
    if (s.onGround) {
      m.touch = { sink: Math.abs(m.sink || 0), side: Math.abs(v), on: Math.abs(u) < m.dest.len / 2 + 30 && Math.abs(v) < m.dest.w / 2 + 6 };
      m.phase = 'roll';
      radio(m, m.env.plane.id === 'cargo' ? 'קברניט' : 'דיילת', m.touch.sink < 1.6 ? `נחיתה רכה. ברוכים הבאים ל${def.city}!` : `ברוכים הבאים ל${def.city}!`);
    }
  } else if (m.phase === 'roll') {
    m.text = 'לבלום עד עצירה';
    if (s.speed < 4) {
      const { touch } = m;
      m.comfort -= Math.max(0, touch.sink - 1.4) * 9 + (touch.on ? Math.max(0, touch.side - 6) * 0.8 : 35);
      const c = clamp(Math.round(m.comfort), 5, 100);
      finish(m, !touch.on ? 1 : c >= 80 ? 3 : c >= 55 ? 2 : 1, `הגעת ל${def.city}`, [[m.env.plane.id === 'cargo' ? 'שמירה על המטען' : 'הנוסעים מרוצים', `${c}%`], ['נגיעה במסלול', touch.sink < 1.2 ? 'רכה מאוד' : touch.sink < 2.4 ? 'טובה' : 'קשה'], ['מרחק מהקו', `${Math.round(touch.side)} מ׳`], ['זמן', clock(m.time)]]);
    }
  }
}
const norm2 = (x, z) => {
  const l = Math.hypot(x, z) || 1;
  return [x / l, z / l];
};
export const glide = (r, d) => r.y + d * Math.tan(3 * D2R);
function startTaxi(m) {
  m.phase = 'taxi';
  m.hold = false;
  m.tug = null;
  m.leg = 1;
  m.guide = m.route;
  radio(m, 'מגדל נתב״ג', `${m.call}, להסיע למסלול ${m.rw} לפי האורות הירוקים.`);
}
function takeoffDone(m) {
  m.phase = 'climb';
  m.canSkip = false;
  m.guide = null;
  const [x, z] = toXZ(32.04, 34.6);
  m.way = { x, y: 1900, z };
  radio(m, 'בקרת טיסה', `${m.call}, המראה יפה. לטפס ולפנות מערבה, אל הים.`);
}
function toArrival(m, again = false) {
  const { dest, def } = m;
  const d = 13500;
  const [x, z] = toWorld(dest, -dest.len / 2 - d, 0);
  m.phase = 'approach';
  m.canSkip = false;
  m.cleared = false;
  m.storm = def.arrive.storm;
  m.jump = { text: again ? 'סיבוב נוסף' : `כעבור ${def.hours}`, sub: again ? '' : `מתקרבים ל${def.city}`, x, y: glide(dest, d + 300), z, hdg: dest.hdg, v: m.env.plane.vRot * 1.5, thr: 0.35, time: def.arrive.time, weather: def.arrive.weather, land: true };
  if (!again) radio(m, `בקרת ${def.city}`, `${m.call}, ברוכים הבאים. המסלול ישר לפניך, להתחיל לרדת.`);
}
function skipFlight(m, s) {
  if (m.phase === 'gate' || m.phase === 'push') {
    m.bridge.k = 1;
    put(s, pushPath(m.r, m.gate, s.plane, m.dir, 1));
    startTaxi(m);
  } else if (m.phase === 'taxi') {
    lineUp(m, s);
    clear(m);
  } else if (m.phase === 'storm') toArrival(m);
}

// ---------- הצנחת ציוד ----------
function initDrop(m) {
  const { def, env } = m;
  const [x, z] = toXZ(...def.from);
  m.zones = def.zones.map((q, i) => {
    const [zx, zz] = toXZ(...q);
    return { id: `z${i}`, x: zx, z: zz, y: env.ground(zx, zz), best: null };
  });
  m.spawn = { x, y: Math.max(def.alt, env.ground(x, z) + 450), z, hdg: bearing({ x, z }, m.zones[0]) };
  m.phase = 'drop';
  m.left = 5;
  radio(m, 'צוות בשטח', 'רואים אתכם. מחכים לציוד ליד העשן האדום.');
}
/** ארגז עם מצנח: המהירות קדימה נבלמת מהר, והירידה איטית */
export function crateStep(c, dt) {
  const k = Math.exp(-dt / 1.1);
  c.vx *= k;
  c.vz *= k;
  c.vy += (-11 - c.vy) * (1 - Math.exp(-dt / 0.9));
  c.x += c.vx * dt;
  c.y += c.vy * dt;
  c.z += c.vz * dt;
}
export const crateSpot = (s) => ({ x: s.x + s.vx * 1.1, z: s.z + s.vz * 1.1 });
function stepDrop(m, s, ctl, dt) {
  const g = m.env.ground;
  const open = m.zones.filter((q) => q.best === null);
  const next = open.filter((q) => !m.crates.some((c) => c.to === q && !c.down))[0] || open[0];
  m.marks = open.map((q) => ({ id: q.id, kind: 'goal', name: q === next ? 'להטיל כאן' : 'הנקודה הבאה', x: q.x, y: q.y + 25, z: q.z }));
  m.text = s.agl > 420 ? 'לרדת נמוך יותר, מתחת ל-400 מטר' : `להטיל כשהסימון על העשן. נשארו ${m.left} ארגזים`;
  if (m.act.bomb && m.left > 0) {
    m.left -= 1;
    const p = crateSpot(s);
    const to = open.reduce((b, q) => (!b || Math.hypot(q.x - p.x, q.z - p.z) < Math.hypot(b.x - p.x, b.z - p.z) ? q : b), null);
    m.crates.push({ x: s.x, y: s.y - 3, z: s.z, vx: s.vx, vy: s.vy, vz: s.vz, to, down: false });
  }
  for (const c of m.crates) {
    if (c.down) continue;
    crateStep(c, dt);
    if (c.y > g(c.x, c.z) + 1) continue;
    c.down = true;
    c.y = g(c.x, c.z) + 1;
    const d = c.to ? flat(c, c.to) : 9999;
    if (c.to && c.to.best === null && d < 320) {
      c.to.best = d;
      radio(m, 'צוות בשטח', d < 60 ? 'בול על הסימון! תודה.' : `קיבלנו, ${Math.round(d)} מטר מאיתנו.`);
    } else radio(m, 'צוות בשטח', 'הארגז נחת רחוק מדי. לעשות סיבוב ולנסות שוב.');
  }
  const got = m.zones.filter((q) => q.best !== null);
  if (got.length === m.zones.length || (m.left === 0 && m.crates.every((c) => c.down))) {
    const avg = got.reduce((t, q) => t + q.best, 0) / Math.max(1, got.length);
    if (!got.length) m.fail = 'missed';
    else finish(m, got.length < 3 ? 1 : avg < 75 ? 3 : avg < 170 ? 2 : 1, 'הציוד הגיע', [['ארגזים שהגיעו', `${got.length} מתוך 3`], ['מרחק ממוצע', `${Math.round(avg)} מ׳`], ['זמן', clock(m.time)]]);
  }
}

// ---------- טבעות ----------
function initTour(m) {
  const { def, env } = m;
  m.rings = def.rings.map(([la, lo, h], i, all) => {
    const [x, z] = toXZ(la, lo);
    const n = all[Math.min(all.length - 1, i + 1)];
    const p = all[Math.max(0, i - 1)];
    const [ax, az] = toXZ(p[0], p[1]);
    const [bx, bz] = toXZ(n[0], n[1]);
    return { x, z, y: Math.max(0, env.ground(x, z)) + h, hdg: Math.atan2(bx - ax, -(bz - az)), r: 42, got: false };
  });
  const [x, z] = toXZ(...def.from);
  m.spawn = { x, y: def.alt, z, hdg: bearing({ x, z }, m.rings[0]) };
  m.i = 0;
  m.phase = 'tour';
  radio(m, 'מגדל שדה דב הישן', 'השמיים פנויים. בהצלחה!');
}
function stepTour(m, s) {
  const q = m.rings[m.i];
  const n = [Math.sin(q.hdg), -Math.cos(q.hdg)];
  const side = (s.x - q.x) * n[0] + (s.z - q.z) * n[1];
  const was = m.side ?? side;
  m.side = side;
  const off = Math.hypot((s.x - q.x) * n[1] - (s.z - q.z) * n[0], s.y - q.y);
  if ((was < 0 && side >= 0) || (was > 0 && side <= 0)) {
    if (off < q.r) q.got = true;
    if (off < q.r || off < 500) {
      m.i += 1;
      m.side = undefined;
      m.say.push({ who: '', text: q.got ? 'טבעת!' : 'פספסת, ממשיכים לבאה', ring: true, ok: q.got });
    }
  }
  const got = m.rings.filter((r) => r.got).length;
  if (m.i >= m.rings.length) {
    if (!got) m.fail = 'missed';
    else finish(m, got === m.rings.length ? 3 : got >= 6 ? 2 : 1, 'הסיבוב הושלם', [['טבעות', `${got} מתוך ${m.rings.length}`], ['זמן', clock(m.time)]]);
    m.marks = [];
    return;
  }
  const r = m.rings[m.i];
  m.text = `טבעת ${m.i + 1} מתוך ${m.rings.length}`;
  m.marks = [{ id: 'ring', kind: 'way', name: 'הטבעת הבאה', x: r.x, y: r.y, z: r.z }];
}

const RUN = {
  strike: { init: initWar, step: stepWar },
  air: { init: initWar, step: stepWar },
  flight: { init: initFlight, step: stepFlight, skip: skipFlight },
  drop: { init: initDrop, step: stepDrop },
  tour: { init: initTour, step: stepTour },
  hunt: { init: initWar, step: stepWar },
  naval: { init: initWar, step: stepWar },
  spray: { init: initSpray, step: stepSpray },
  fire: { init: initFire, step: stepFire },
};
/** משימות עם נשק ומצב מטוס */
export const isWar = (def) => ['strike', 'air', 'hunt', 'naval'].includes(def?.kind);

/** איפה הסימון "כאן ייפול" */
export function pip(m, s) {
  if (s.onGround) return null;
  if (m.def.kind === 'strike' && m.arena.ammo.bombs > 0 && s.agl < 4000) return impact(s, m.env.ground);
  if (m.def.kind === 'fire' && m.water > 0.05) return splashAt(m, s);
  if (m.def.kind === 'drop' && m.left > 0) {
    const p = crateSpot(s);
    return { ...p, y: m.env.ground(p.x, p.z) };
  }
  return null;
}
