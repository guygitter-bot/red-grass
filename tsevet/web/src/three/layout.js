// מפת המשרד התלת־ממדי (פונקציות טהורות, בלי three.js – נבדקות ב-layout.test.js).
// "איים" מרחפים: אי עגול במרכז למנהל, ואי מרובע לכל בוט במעגל סביבו, מחובר למרכז בגשר.
// יחידות: מטרים. x ימינה, z לכיוון המצלמה. כל דמות פונה למצלמה (FACE).

export const POD = 3.6; // צלע של אי של בוט
export const HUB = 2.8; // רדיוס האי של המנהל
export const FACE = Math.PI / 4; // הכיוון שהדמויות פונות אליו כשהן יושבות (אל המצלמה)
const DIR = { x: Math.sin(FACE), z: Math.cos(FACE) };

// מיקום האי של כל בוט: { key, x, z, w, d, big, ux, uz } – ux/uz = הכיוון מהמרכז אל האי (האי מסובב כך שצלע פונה למרכז)
export function floorPlan(keys) {
  const manager = keys.includes('manager') ? 'manager' : null;
  const rest = keys.filter((k) => k !== manager);
  const n = rest.length;
  // רדיוס שמספיק כדי שהאיים לא ייגעו זה בזה
  const R = Math.max(HUB + POD / 2 + 2.2, (POD + 1.2) / (2 * Math.sin(Math.PI / Math.max(3, n))));
  const rooms = rest.map((key, i) => {
    // מתחילים מלמעלה-שמאל ומסתובבים, כך שהאיים מתפזרים סביב המרכז
    const a = -Math.PI * 0.75 + (i / Math.max(1, n)) * Math.PI * 2;
    const ux = Math.cos(a);
    const uz = Math.sin(a);
    return { key, big: false, w: POD, d: POD, x: ux * R, z: uz * R, ux, uz };
  });
  if (manager) rooms.push({ key: manager, big: true, w: HUB * 2, d: HUB * 2, x: 0, z: 0, ux: 0, uz: 1 });
  return { rooms, radius: R, size: (R + POD) * 2 };
}

// השער של אי (הקצה שפונה למרכז) והנקודה על שפת האי המרכזי מולו
export function doorway(room) {
  if (room.big) return { x: DIR.x * (HUB - 0.6), z: DIR.z * (HUB - 0.6) };
  return { x: room.x - room.ux * (POD / 2 - 0.3), z: room.z - room.uz * (POD / 2 - 0.3) };
}
export function doorPoint(room) {
  if (room.big) return { x: DIR.x * (HUB - 0.9), z: DIR.z * (HUB - 0.9) };
  return { x: room.ux * (HUB - 0.5), z: room.uz * (HUB - 0.5) };
}

// הכיסא: קצת מאחורי מרכז האי, פונה למצלמה
export function seat(room) {
  const back = room.big ? 0.55 : 0.45;
  return { x: room.x - DIR.x * back, z: room.z - DIR.z * back, face: FACE };
}

// השולחן מול הכיסא
export function desk(room) {
  const f = room.big ? 0.25 : 0.25;
  return { x: room.x + DIR.x * f, z: room.z + DIR.z * f, rot: FACE, w: room.big ? 2 : 1.5, d: 0.75 };
}

// איפה עומד אורח – מול השולחן, קצת בצד
export function visitorSpot(room) {
  const side = { x: DIR.z, z: -DIR.x };
  return { x: room.x + DIR.x * 1.05 + side.x * 0.55, z: room.z + DIR.z * 1.05 + side.z * 0.55 };
}

// קצה האי – לשם בוט פנוי הולך להסתכל החוצה
export function windowSpot(room) {
  if (room.big) return { x: -DIR.z * (HUB - 0.7), z: DIR.x * (HUB - 0.7) };
  return { x: room.x + room.ux * (POD / 2 - 0.45), z: room.z + room.uz * (POD / 2 - 0.45) };
}

// מסלול הליכה: יוצאים מהאי בגשר, חוצים את האי המרכזי, נכנסים בגשר של היעד
export function pathBetween(fromRoom, toRoom, start, end) {
  const pts = [start];
  if (fromRoom !== toRoom) {
    pts.push(doorway(fromRoom), doorPoint(fromRoom), doorPoint(toRoom), doorway(toRoom));
  }
  pts.push(end);
  return pts.filter((p, i) => i === 0 || Math.hypot(p.x - pts[i - 1].x, p.z - pts[i - 1].z) > 0.01);
}

export const pathLength = (pts) => pts.slice(1).reduce((s, p, i) => s + Math.hypot(p.x - pts[i].x, p.z - pts[i].z), 0);

// נקודה על המסלול לפי מרחק שעבר; מחזיר גם כיוון (זווית סביב y) לפנים
export function pointAt(pts, dist) {
  let left = Math.max(0, dist);
  for (let i = 1; i < pts.length; i++) {
    const a = pts[i - 1];
    const b = pts[i];
    const len = Math.hypot(b.x - a.x, b.z - a.z);
    if (left <= len || i === pts.length - 1) {
      const t = len ? Math.min(1, left / len) : 1;
      return { x: a.x + (b.x - a.x) * t, z: a.z + (b.z - a.z) * t, face: Math.atan2(b.x - a.x, b.z - a.z), done: i === pts.length - 1 && left >= len };
    }
    left -= len;
  }
  const p = pts[pts.length - 1];
  return { x: p.x, z: p.z, face: 0, done: true };
}
