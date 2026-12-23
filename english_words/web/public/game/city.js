// מבנה העיר: רחובות, בתים, גובה הקרקע והתנגשויות. פונקציות טהורות בלי תלת־ממד (נבדקות ב-node)
// x מזרח, z דרום. הים במערב (x שלילי). המידות במטרים
export const PITCH = 90; // מרחק בין אמצעי רחובות
export const HALF = 9; // חצי רוחב כביש (2 נתיבים לכל כיוון)
export const LANES = [2.25, 6.75]; // מרחק נתיב מאמצע הכביש; התנועה בפנימי, המשימות ליד המדרכה
export const ROADS = [-3, -2, -1, 0, 1, 2, 3];
export const EDGE = 3 * PITCH;
export const LIMIT = { minX: -331, maxX: EDGE + HALF + 2, minZ: -EDGE - HALF - 2, maxZ: EDGE + HALF + 2 };
export const CURB = 0.16;

// שמות הרחובות – מילים מהמבחן
export const STREETS_Z = ['Beach Street', 'Blue Street', 'School Street', 'Friend Street', 'Music Street', 'Red Street', 'Pencil Street'];
export const STREETS_X = ['Sport Street', 'Lunch Street', 'Teacher Street', 'Town Street', 'Art Street', 'Computer Street', 'Sister Street'];

// מחולל מספרים קבוע – העיר זהה בכל כניסה
export function seeded(seed) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PARKS = new Set(['-1,0', '1,-2', '-3,1', '2,1']);

// רשימת הבניינים: מרכז, רוחב, עומק, גובה וסוג. ring = שורת הבתים שמחוץ לכביש החיצוני
export function buildCity(seed = 26) {
  const rand = seeded(seed);
  const buildings = [];
  const parks = [];
  for (let i = -3; i <= 4; i++) {
    for (let j = -4; j <= 4; j++) {
      const inside = i <= 2 && j >= -3 && j <= 2;
      if (i === 4 && (j < -3 || j > 2)) continue;
      const cx = (i + 0.5) * PITCH, cz = (j + 0.5) * PITCH;
      if (inside && PARKS.has(`${i},${j}`)) { parks.push({ x: cx, z: cz, size: 62 }); continue; }
      // ככל שקרובים למרכז – הבניינים גבוהים יותר; ליד הים נמוכים
      const centre = Math.max(0, 1 - Math.hypot(i - 0.2, j + 0.5) / 4.6);
      const beach = i === -3;
      const split = beach ? 2 : rand() < 0.3 ? 1 : 2;
      const lot = 62, gap = 5;
      const w = (lot - gap * (split - 1)) / split;
      for (let a = 0; a < split; a++) {
        for (let b = 0; b < split; b++) {
          const x = cx - lot / 2 + w / 2 + a * (w + gap);
          const z = cz - lot / 2 + w / 2 + b * (w + gap);
          const tall = beach ? 14 + rand() * 16 : 16 + rand() * 26 + centre * centre * (30 + rand() * 95);
          buildings.push({
            x, z, w: w - rand() * 3, d: w - rand() * 3, h: Math.round(split === 1 ? tall * 1.25 : tall),
            type: beach ? 0 : Math.floor(rand() * 3), seed: rand(), hue: rand(), inside, beach,
          });
        }
      }
    }
  }
  return { buildings, parks };
}

export const nearestRoad = (v) => Math.max(-3, Math.min(3, Math.round(v / PITCH)));

export function onRoad(x, z) {
  const inX = Math.abs(x) <= EDGE + HALF, inZ = Math.abs(z) <= EDGE + HALF;
  return (inZ && Math.abs(x - nearestRoad(x) * PITCH) < HALF && inX) || (inX && Math.abs(z - nearestRoad(z) * PITCH) < HALF && inZ);
}

// גובה הקרקע: כביש 0, מדרכה מעט גבוהה, חוף שיורד לים
export function groundHeight(x, z) {
  if (x < -EDGE - HALF - 18) return CURB - Math.min(1.75, Math.max(0, (-EDGE - HALF - 18 - x) * 0.055));
  return onRoad(x, z) ? 0 : CURB;
}

export function streetName(x, z) {
  if (x < -EDGE - HALF) return 'The Beach';
  const i = nearestRoad(x), j = nearestRoad(z);
  return Math.abs(x - i * PITCH) <= Math.abs(z - j * PITCH) ? STREETS_Z[i + 3] : STREETS_X[j + 3];
}

// דחיפת עיגול אל מחוץ לבניינים. מחזיר את כיוון הדחיפה (או null)
export function pushOut(p, r, buildings) {
  let hit = null;
  for (const b of buildings) {
    const dx = p.x - b.x, dz = p.z - b.z, ox = b.w / 2 + r - Math.abs(dx), oz = b.d / 2 + r - Math.abs(dz);
    if (ox <= 0 || oz <= 0) continue;
    if (ox < oz) { const s = Math.sign(dx) || 1; p.x += s * ox; hit = { x: s, z: 0 }; } else { const s = Math.sign(dz) || 1; p.z += s * oz; hit = { x: 0, z: s }; }
  }
  if (p.x < LIMIT.minX) { p.x = LIMIT.minX; hit = { x: 1, z: 0 }; }
  if (p.x > LIMIT.maxX - r) { p.x = LIMIT.maxX - r; hit = { x: -1, z: 0 }; }
  if (p.z < LIMIT.minZ + r) { p.z = LIMIT.minZ + r; hit = { x: 0, z: 1 }; }
  if (p.z > LIMIT.maxZ - r) { p.z = LIMIT.maxZ - r; hit = { x: 0, z: -1 }; }
  return hit;
}

// נקודות עצירה אפשריות לתשובות: ליד המדרכה, באמצע קטע רחוב
export function stopPoints() {
  const out = [];
  for (const i of ROADS) {
    for (let j = -3; j < 3; j++) {
      const mid = (j + 0.5) * PITCH;
      for (const side of [-1, 1]) for (const along of [-20, 20]) {
        out.push({ x: i * PITCH + side * LANES[1], z: mid + along });
        out.push({ x: mid + along, z: i * PITCH + side * LANES[1] });
      }
    }
  }
  return out;
}

// בוחר n נקודות: לא קרוב מדי לשחקן, לא צפוף, ועדיף קדימה בכיוון הנסיעה
export function pickStops(points, me, heading, n, rand = Math.random) {
  const fx = Math.sin(heading), fz = Math.cos(heading);
  const ranked = points.map((p) => {
    const dx = p.x - me.x, dz = p.z - me.z, dist = Math.hypot(dx, dz);
    const ahead = dist ? (dx * fx + dz * fz) / dist : 0;
    return { p, dist, score: Math.abs(dist - 75) - ahead * 45 + rand() * 45 };
  }).filter((r) => r.dist > 34).sort((a, b) => a.score - b.score);
  const out = [];
  for (const min of [42, 26, 12]) {
    for (const r of ranked) {
      if (out.length >= n) return out;
      if (out.every((q) => Math.hypot(q.x - r.p.x, q.z - r.p.z) >= min)) out.push(r.p);
    }
  }
  return out;
}
