// אופה את קווי החוף למפת ההפלגות של היאכטה. הנתונים: Natural Earth (נחלת הכלל) דרך החבילה world-atlas.
// הרצה: node bake_coast.mjs <תיקייה עם node_modules של world-atlas ו-topojson-client> <פלט coast.json>
import { createRequire } from 'node:module';
import { writeFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';

const [dir, out] = process.argv.slice(2);
const req = createRequire(pathToFileURL(`${dir}/x.js`));
const { feature } = req('topojson-client');
const land = (n) => feature(req(`world-atlas/land-${n}.json`), 'land').features.flatMap((f) => (f.geometry.type === 'Polygon' ? [f.geometry.coordinates] : f.geometry.coordinates));
// מרקטור, זהה ל-project ב-web/src/sea/chart.js
const my = (lat) => (Math.log(Math.tan(Math.PI / 4 + (lat * Math.PI) / 360)) * 180) / Math.PI;
function clip(ring, box) {
  // סאתרלנד–הודג'מן: חותכים את המצולע במלבן
  const [x0, y0, x1, y1] = box;
  const cut = (pts, inside, at) => pts.flatMap((p, i) => {
    const q = pts[(i + pts.length - 1) % pts.length];
    const a = inside(p);
    return a === inside(q) ? (a ? [p] : []) : a ? [at(q, p), p] : [at(q, p)];
  });
  const X = (v) => (a, b) => [v, a[1] + ((b[1] - a[1]) * (v - a[0])) / (b[0] - a[0])];
  const Y = (v) => (a, b) => [a[0] + ((b[0] - a[0]) * (v - a[1])) / (b[1] - a[1]), v];
  let r = cut(ring, (p) => p[0] >= x0, X(x0));
  r = cut(r, (p) => p[0] <= x1, X(x1));
  r = cut(r, (p) => p[1] >= y0, Y(y0));
  return cut(r, (p) => p[1] <= y1, Y(y1));
}
function path(res, box, k, min) {
  let d = '';
  for (const poly of land(res)) for (const ring of poly) {
    const r = clip(ring.slice(0, -1), box);
    let last = null;
    const pts = [];
    for (const [x, y] of r) {
      const p = [Math.round((x - box[0]) * k), Math.round((my(box[3]) - my(y)) * k)];
      if (last && Math.hypot(p[0] - last[0], p[1] - last[1]) < min) continue;
      pts.push(p);
      last = p;
    }
    // פיג׳י חוצה את קו התאריך ונמרחת לפס לרוחב כל המפה
    const w = Math.max(...pts.map((p) => p[0])) - Math.min(...pts.map((p) => p[0]));
    const h = Math.max(...pts.map((p) => p[1])) - Math.min(...pts.map((p) => p[1]));
    if (w > 1000 && h < 20) continue;
    if (pts.length > 2) d += `M${pts.map((p) => p.join(' ')).join('L')}Z`;
  }
  return { box, k, w: Math.round((box[2] - box[0]) * k), h: Math.round((my(box[3]) - my(box[1])) * k), d };
}
const maps = { near: path('50m', [-7, 25.5, 42, 47], 24, 2.2), world: path('110m', [-100, -50, 175, 62], 5, 1.6) };
writeFileSync(out, JSON.stringify(maps));
console.log(Object.values(maps).map((m) => [m.w, m.h, m.d.length]));
