// מפת ההפלגה: מרקטור, זהה ל-tools/bake_coast.mjs
const my = (lat) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;
export const project = (m, [lat, lon]) => [(lon - m.box[0]) * m.k, (my(m.box[3]) - my(lat)) * m.k];
export const inside = (m, [lat, lon]) => lon > m.box[0] && lon < m.box[2] && lat > m.box[1] && lat < m.box[3];

/** איזו מפה, ואיזה חלק שלה מראים כדי שכל הדרך תיכנס */
export function frame(maps, pts) {
  const m = pts.every((p) => inside(maps.near, p)) ? maps.near : maps.world;
  const xy = pts.map((p) => project(m, p));
  const xs = xy.map((p) => p[0]);
  const ys = xy.map((p) => p[1]);
  const [x0, x1, y0, y1] = [Math.min(...xs), Math.max(...xs), Math.min(...ys), Math.max(...ys)];
  const s = Math.max(m === maps.near ? 90 : 120, x1 - x0, y1 - y0);
  const pad = s * 0.16;
  const w = Math.max(x1 - x0, s * 0.6) + pad * 2;
  const h = Math.max(y1 - y0, s * 0.5) + pad * 2;
  return { m, xy, u: s / 100, view: [(x0 + x1) / 2 - w / 2, (y0 + y1) / 2 - h / 2, w, h] };
}
