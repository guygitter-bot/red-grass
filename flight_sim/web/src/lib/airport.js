// תוכנית של שדה תעופה: מסלול, מסלול הסעה, רחבה, מסוף, שערים ודרך ההסעה. הכול כאן פעם אחת –
// הציור (three/airfield.js), הפיזיקה (ground) והמשימות משתמשים באותן מידות.
// u = לאורך המסלול (קדימה בכיוון hdg), v = ימינה ממנו, במטרים ממרכז המסלול
export const PAVE = 0.3; // גובה האספלט מעל הקרקע
export const TAXI_V = 135;
const CONN = 13; // חצי רוחב של חיבור בין מסלול ההסעה למסלול

export const toWorld = (r, u, v) => [r.x + r.dx * u - r.dz * v, r.z + r.dz * u + r.dx * v];
export const toLocal = (r, x, z) => {
  const px = x - r.x;
  const pz = z - r.z;
  return [px * r.dx + pz * r.dz, -px * r.dz + pz * r.dx];
};

/** r = רשומה מ-Terrain.air */
export function layout(r) {
  if (r.plan) return r.plan;
  const s = r.air.id === 'llbg' && r.hdg === 84 ? -1 : 1;
  const L = Math.min(700, r.len * 0.4);
  const end = r.len / 2 - 40;
  const tw = r.air.big ? 12 : 8;
  const rects = [
    { kind: 0, u: 0, v: 0, hu: r.len / 2, hv: r.w / 2 },
    { kind: 1, u: 0, v: s * TAXI_V, hu: end + CONN, hv: tw },
    { kind: 2, u: 0, v: s * (TAXI_V + tw + 66), hu: L / 2, hv: 66 },
  ];
  // חיבורים: בשני הקצוות, באמצע, ויציאות מהירות
  const mid = (r.w / 2 + TAXI_V - tw) / 2;
  const hv = (TAXI_V - tw - r.w / 2) / 2;
  const conns = r.air.big ? [-end, -r.len * 0.22, r.len * 0.22, end] : [-end, 0, end];
  for (const u of conns) rects.push({ kind: 1, u, v: s * mid, hu: CONN, hv, across: true });
  // פני המסוף, והשערים לאורכו
  const face = TAXI_V + tw + 132;
  const gates = [];
  if (r.air.big) for (let i = 0; i < 6; i += 1) gates.push({ u: (i - 2.5) * 56, v: s * face, name: `${'BC'[i < 3 ? 0 : 1]}${(i % 3) + 1}` });
  r.plan = { s, L, end, rects, conns, face, gates };
  return r.plan;
}

export const inRect = (q, u, v, pad = 0) => Math.abs(u - q.u) <= q.hu + pad && Math.abs(v - q.v) <= q.hv + pad;

/** האם הנקודה על אספלט, ואיזה: 0 מסלול, 1 הסעה, 2 רחבה, -1 לא */
export function pavedAt(air, x, z) {
  for (const r of air) {
    const px = x - r.x;
    const pz = z - r.z;
    if (px * px + pz * pz > 6.25e6) continue;
    const [u, v] = toLocal(r, x, z);
    for (const q of layout(r).rects) if (inRect(q, u, v)) return q.kind;
  }
  return -1;
}

/** מיספור המסלול לפי הכיוון: 84 → 08 */
export const runwayName = (hdg) => String(Math.round((((hdg % 360) + 360) % 360) / 10) || 36).padStart(2, '0');

/** מקום העמידה בשער: המטוס עם האף אל המסוף */
export function stand(r, gate, plane) {
  const p = layout(r);
  const [x, z] = toWorld(r, gate.u, gate.v - p.s * (plane.len / 2 + 5));
  return { x, z, hdg: (r.hdg + 90 * p.s + 360) % 360 };
}

/** דרך ההסעה מהשער לקצה המסלול. dir = 1: ממריאים בכיוון hdg, ‎-1: בכיוון ההפוך */
export function taxiRoute(r, gate, dir) {
  const p = layout(r);
  const pts = [[gate.u, p.s * TAXI_V], [-dir * p.end, p.s * TAXI_V], [-dir * p.end, p.s * (r.w / 2 + 24)], [-dir * p.end, 0], [-dir * (p.end - 90), 0]];
  return pts.map(([u, v]) => {
    const [x, z] = toWorld(r, u, v);
    return { x, z };
  });
}
