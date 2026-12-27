// נחיתה: בחירת מסלול, טייס אוטומטי עד עצירה, ועזרה למי שנוחת לבד. בלי ציור.
import { angles } from './flight.js';
import { clamp } from './geo.js';
import { toLocal, toWorld } from './airport.js';

const D2R = Math.PI / 180;
export const FULL = 0.9; // מעל זה השחקן לא בא לנחות
export const SLOPE = 3 * D2R; // שיפוע הגישה
const ways = (r) => [r, { ...r, dx: -r.dx, dz: -r.dz, hdg: (r.hdg + 180) % 360, plan: undefined }];
/** נקודת הנגיעה: קצת אחרי תחילת המסלול */
const aim = (r) => Math.min(300, r.len * 0.1);
/** כמה נשאר עד תחילת המסלול (שלילי = כבר מעליו), וכמה רחוק הצידה */
export function toGo(r, s) {
  const [u, v] = toLocal(r, s.x, s.z);
  return { go: -u - r.len / 2, side: v };
}
export const pathY = (r, go) => r.y + Math.max(0, go + aim(r)) * Math.tan(SLOPE);
const turnTo = (s, hdg) => {
  const e = hdg - angles(s.q).hdg;
  return Math.atan2(Math.sin(e), Math.cos(e));
};

/** כמה אוויר יש בין קו הגישה לקרקע במקום הכי צפוף */
export function clearance(r, height, far) {
  let min = 1e9;
  for (let d = 400; d <= far; d += 150) {
    const [x, z] = toWorld(r, -r.len / 2 - d, 0);
    for (const o of [-120, 0, 120]) min = Math.min(min, pathY(r, d) - height(x - r.dz * o, z + r.dx * o) - d * 0.015);
  }
  return min;
}
/** מרחק תחילת הגישה: בערך 40 שניות טיסה */
export const finalFrom = (p) => p.vRot * 1.35 * 40;

/** המסלול הקרוב שמתאים למטוס, מהצד שבו הדרך פנויה מהרים */
export function pickRunway(air, s, height) {
  const p = s.plane;
  const fit = air.filter((r) => !r.air.region && (r.len >= (p.short ? p.vRot * 20 : 2500)));
  const list = fit.flatMap(ways).map((r) => ({ r, d: Math.hypot(r.x - s.x, r.z - s.z), free: clearance(r, height, finalFrom(p) + 500) }));
  const ok = list.filter((q) => q.free > 12);
  // באותו מסלול מעדיפים את הכיוון שאליו כבר טסים
  const cost = (q) => q.d + Math.abs(turnTo(s, q.r.hdg * D2R)) * 900;
  return (ok.length ? ok : list).sort((a, b) => cost(a) - cost(b))[0].r;
}

/** האם מכאן אפשר להמשיך ישר לנחיתה, או שצריך לעבור לתחילת הגישה */
export function canLandFromHere(r, s) {
  const { go, side } = toGo(r, s);
  const off = s.y - pathY(r, go);
  const turn = turnTo(s, r.hdg * D2R);
  const drift = side - Math.sin(turn) * s.speed * 5; // איפה נהיה עד שנספיק להתיישר
  return go > finalFrom(s.plane) * 0.55 && go < 9000 && Math.abs(side) < go * 0.08 && Math.abs(drift) < go * 0.08 && Math.abs(turn) < 0.4 && off < 10 + go * 0.01 && off > -go * 0.02 && s.speed < s.plane.vRot * 1.6;
}
/** תחילת הגישה: מול המסלול, במהירות ובגובה הנכונים */
export function finalSpot(r, plane) {
  const d = finalFrom(plane);
  const [x, z] = toWorld(r, -r.len / 2 - d, 0);
  return { x, y: pathY(r, d) + plane.gear, z, hdg: r.hdg, v: plane.vRot * 1.4, thr: 0.35 };
}

export const newLanding = (r) => ({ r, auto: true, phase: 'air', text: '', marks: [] });

/** בכל תמונה: הטקסט והסימון, ואם הטייס האוטומטי מחזיק – גם ההגאים. phase: air ← roll ← stop */
export function stepLanding(L, s, c) {
  const { r } = L;
  const { go, side } = toGo(r, s);
  if (s.onGround) {
    L.marks = [];
    if (L.phase === 'air') {
      L.phase = 'roll';
      L.touch = { side: Math.abs(side), on: go < 5 && go > -r.len - 5 && Math.abs(side) < r.w / 2 + 6 };
    }
    L.text = 'בולמים עד עצירה';
    if (L.auto) {
      Object.assign(c, { throttle: 0, ab: false, brake: true, pitch: 0, yaw: 0, roll: clamp(turnTo(s, r.hdg * D2R - clamp(side / 60, -0.2, 0.2)) * 3, -1, 1) });
    }
    if (s.speed < 1.5) L.phase = 'stop';
    return;
  }
  if (L.phase === 'roll') L.phase = 'air'; // קפצנו חזרה לאוויר
  const past = go < 200;
  const gate = [6000, 3500, 1800, 800].find((q) => q < go - 250);
  const [x, z] = toWorld(r, past ? r.len / 2 : -r.len / 2 - (gate ?? -aim(r)), 0);
  L.marks = [{ id: 'ils', kind: 'way', name: gate ? 'נתיב הנחיתה' : past ? 'סוף המסלול' : 'כאן נוגעים', x, y: gate ? pathY(r, gate) : r.y + 3, z }];
  const off = s.y - s.plane.gear - pathY(r, go);
  const fast = s.speed > s.plane.vRot * 1.75;
  if (L.auto) L.text = `טייס אוטומטי נוחת ב${r.air.name}`;
  else if (go < -r.len) L.text = 'עברנו את המסלול. לחיצה על ״נחיתה״ לניסיון נוסף';
  else if (go < 400) L.text = 'להוריד גז עד הסוף, והמטוס יתיישב לבד';
  else if (fast) L.text = 'מהר מדי: להוריד גז';
  else L.text = off > 90 ? 'גבוה מדי: להוריד קצת' : off < -50 ? 'נמוך מדי: לעלות קצת' : Math.abs(side) > 40 + go * 0.05 ? 'להתיישר מול המסלול' : 'מצוין. להמשיך ישר אל המסלול';
  if (!L.auto) return;
  // --- הטייס האוטומטי ---
  const jet = s.plane.nmax > 5;
  const above = s.y - s.plane.gear - r.y;
  const flare = above < (jet ? 14 : 10) && go < 400;
  // מתיישר עם המסלול תוך 6 שניות בערך, ועם הכיוון תוך 2
  const bank = clamp(turnTo(s, r.hdg * D2R - clamp(side / (s.speed * 6), -0.55, 0.55)) * s.speed * 0.05, -0.55, 0.55);
  c.roll = clamp(bank / (s.plane.bank * D2R), -1, 1);
  c.yaw = 0;
  const vs = flare ? -0.9 - above * 0.14 : clamp(-s.speed * Math.tan(SLOPE) - off * 0.14, -11, 3);
  c.pitch = clamp((vs - s.vs) * (jet ? 0.022 : flare ? 0.12 : 0.06), -0.4, 0.6);
  const want = s.plane.vRot * 1.3;
  c.throttle = flare ? 0.03 : clamp(0.3 + (want - s.speed) * (s.plane.prop ? 0.06 : 0.035), 0.04, 1);
  c.ab = false;
  c.brake = !flare && s.speed > want * 1.12;
  c.gear = true;
}

/** שחקן שלקח את ההגה ועזב את הגישה: מטפס, פנה הצידה או עבר את המסלול */
export function leftLanding(L, s) {
  if (L.auto || s.onGround) return false;
  return toGo(L.r, s).go < -L.r.len - 800 || (s.vs > 4 && s.agl > 140) || Math.abs(turnTo(s, L.r.hdg * D2R)) > 1.4;
}

/** מי שמתקרב למסלול לבד: האם הוא באמת בא לנחות (נמוך, יורד, בערך מול המסלול). גז מלא = רק עובר */
export function comingIn(air, s, throttle) {
  if (s.onGround || throttle > FULL || s.vs > 0.5 || s.agl > 700) return null;
  for (const r of air) {
    if (Math.abs(r.x - s.x) > 9000 || Math.abs(r.z - s.z) > 9000) continue;
    for (const w of ways(r)) {
      const { go, side } = toGo(w, s);
      if (go < 6000 && go > 300 - r.len && Math.abs(side) < 60 + Math.max(0, go) * 0.14 && Math.abs(turnTo(s, w.hdg * D2R)) < 0.65 && s.agl < 90 + Math.max(0, go) * 0.12) return w;
    }
  }
  return null;
}
/** העזרה עצמה: גלגלים ומעצורי אוויר בזמן */
export function helpLanding(air, s, c, autoGear, field = false) {
  const r = c.assist && !s.spin ? comingIn(air, s, c.throttle) : null;
  c.slow = Boolean(r) && s.speed > s.plane.vRot * 1.45;
  // גם בשדה ישר בלי מסלול: אם עוד רגע נוגעים, הגלגלים יוצאים
  const soon = c.assist && !s.spin && field && !s.onGround && c.throttle < FULL && s.vs < -1 && s.agl < -s.vs * 6 && s.speed < s.plane.vRot * 2.6;
  if ((r || soon) && autoGear) c.gear = true;
  return r;
}

/** אחרי נחיתה: תחילת המסלול שעומדים עליו (או הקרוב), בכיוון שאליו פונים, כדי להמריא שוב */
export function lineUp(air, s) {
  const near = [...air].sort((a, b) => Math.hypot(a.x - s.x, a.z - s.z) - Math.hypot(b.x - s.x, b.z - s.z))[0];
  const r = ways(near).sort((a, b) => Math.abs(turnTo(s, a.hdg * D2R)) - Math.abs(turnTo(s, b.hdg * D2R)))[0];
  const [x, z] = toWorld(r, -r.len / 2 + 60, 0);
  return { x, y: r.y + 0.3, z, hdg: r.hdg, ground: true, far: Math.hypot(x - s.x, z - s.z) };
}
