// מי עומד על הרציף, מי עולה לרכבת ומי יורד ממנה. פונקציות טהורות: מקום, כיוון ותנועה של כל אדם בכל רגע
import { CLIP, FOLK } from './folk.js';
import { HALF } from './lines.js';

export const PACE = 1.4; // מטר לשנייה, הליכה רגילה
const TEXT = ['f1', 'm2', 'm4']; // אלה עם טלפון ביד בתנועה השנייה
const DOOR = 8.6; // מרחק הדלתות ממרכז הקרון

/** מרחק הדלתות מקדמת הרכבת. cars = consist(...) */
export const doorsOf = (cars) => cars.filter((c) => c.kind === 'coach' || c.kind === 'old').flatMap((c) => [c.at - DOOR, c.at + DOOR]);

/** st = תחנה, doors = מרחקי הדלתות מקדמת הרכבת, R = אקראי, n = כמה אנשים, stay = כמה שניות הדלתות פתוחות */
export function makeCrowd(st, doors, R, n, { double = false, stay = 5, ids = FOLK } = {}) {
  const list = [];
  const free = (s, d) => list.every((e) => Math.hypot(e.s - s, e.d - d) > 0.75);
  const add = (e) => {
    // לא אותו אדם פעמיים זה ליד זה: הדמות שעומדת הכי רחוק מכולן
    const gap = (id) => Math.min(60, ...list.filter((q) => q.id === id).map((q) => Math.hypot(q.s - (e.role ? st.stop - e.door : e.s), q.d - e.d))) + R() * 8;
    const id = ids.map((q) => [gap(q), q]).sort((a, b) => b[0] - a[0])[0][1];
    list.push({ id, n: list.length, size: 0.96 + R() * 0.08, clip: TEXT.includes(id) || R() < 0.4 ? CLIP.other : CLIP.idle, ph: R() * 2, pace: PACE * (0.92 + R() * 0.2), ...e });
  };
  for (let i = 0, tries = 0; i < n && tries < n * 8; tries += 1) {
    const right = double && R() < 0.22;
    const near = !right && doors.length && R() < 0.62;
    // מי שמתכוון לעלות מחכה ליד המקום שבו תהיה דלת
    const s = near ? st.stop - doors[Math.floor(R() * doors.length)] + (R() - 0.5) * 6 : st.s + (R() - 0.35) * HALF * 1.3;
    const d = right ? 7.7 + R() * 3 : -3.1 - R() * (near ? 2.2 : 3.6);
    if (Math.abs(s - st.s) > HALF - 4 || !free(s, d)) continue;
    const face = (right ? -1 : 1) * Math.PI / 2 + (R() - 0.5) * 1.1;
    add({ s, d, face });
    i += 1;
    // לפעמים שניים עומדים ומדברים, פנים אל פנים
    const a = R() * Math.PI * 2;
    const s2 = s + Math.cos(a) * 0.95;
    const d2 = d + Math.sin(a) * 0.95;
    if (i < n && R() < 0.22 && free(s2, d2) && (right ? d2 > 7.5 : d2 < -3 && d2 > -7)) {
      const e = list.at(-1);
      e.face = Math.atan2(d2 - d, s2 - s);
      e.clip = CLIP.idle;
      add({ s: s2, d: d2, face: Math.atan2(d - d2, s - s2), clip: CLIP.idle });
      i += 1;
    }
  }
  // מי עולה: רק מי שיספיק להגיע לדלת הקרובה
  for (const e of list) {
    if (e.d > 0 || !doors.length) continue;
    const door = doors.reduce((a, b) => (Math.abs(st.stop - b - e.s) < Math.abs(st.stop - a - e.s) ? b : a));
    e.wait = 0.4 + R() * 0.9;
    const L = Math.hypot(st.stop - door - e.s, -1.0 - e.d);
    if (e.wait + L / e.pace < stay) Object.assign(e, { role: 'in', door });
  }
  // ומי יורד
  const m = doors.length ? Math.max(2, Math.round(n / 6)) : 0;
  for (let i = 0; i < m; i += 1) add({ role: 'out', door: doors[Math.floor(((i + 0.5) / m) * doors.length)], wait: 0.2 + R() * 1.6, s: 0, d: -4.2 - R() * 2.6, go: (R() < 0.5 ? -1 : 1) * (6 + R() * 16), face: 0 });
  return list;
}

/** המצב של אדם t שניות אחרי פתיחת הדלתות. front = איפה קדמת הרכבת עמדה. null = לא על הרציף. face: 0 = לאורך הקו, חיובי = ימינה */
export function personAt(e, t, front, time, stride = 1.5) {
  const still = { s: e.s, d: e.d, face: e.face, clip: e.clip, ph: e.ph + time / 7, mix: 1 };
  if (!e.role || t <= e.wait || t <= 0) return e.role === 'out' ? null : still;
  const u = (t - e.wait) * e.pace;
  const door = front - e.door;
  const pts = e.role === 'in' ? [[e.s, e.d], [door, -1.0]] : [[door, -1.0], [door + Math.sign(e.go) * 0.8, e.d], [door + e.go, e.d - 0.2]];
  let left = u;
  for (let i = 1; i < pts.length; i += 1) {
    const [a, b] = [pts[i - 1], pts[i]];
    const L = Math.hypot(b[0] - a[0], b[1] - a[1]);
    if (left < L) {
      const k = left / L;
      let face = Math.atan2(b[1] - a[1], b[0] - a[0]);
      const w = Math.min(1, (t - e.wait) / 0.35);
      if (e.role === 'in') face = turn(e.face, face, w);
      else if (i > 1) face = turn(Math.atan2(a[1] - pts[i - 2][1], a[0] - pts[i - 2][0]), face, Math.min(1, left / 0.7));
      return { s: a[0] + (b[0] - a[0]) * k, d: a[1] + (b[1] - a[1]) * k, face, clip: CLIP.walk, ph: e.ph + u / stride, mix: e.role === 'in' ? w : 1, from: { clip: e.clip, ph: still.ph } };
    }
    left -= L;
  }
  if (e.role === 'in') return null;
  // הגיע ועומד
  const [s, d] = pts.at(-1);
  return { s, d, face: Math.sign(e.go) > 0 ? 0 : Math.PI, clip: CLIP.idle, ph: e.ph + time / 7, mix: Math.min(1, left / 0.5), from: { clip: CLIP.walk, ph: e.ph + (u - left) / stride } };
}

export function turn(a, b, k) {
  const d = ((((b - a + Math.PI) % (Math.PI * 2)) + Math.PI * 2) % (Math.PI * 2)) - Math.PI;
  return a + d * k;
}

/** כיוון (לאורך הקו / ימינה) + כיוון הקו -> סיבוב של דגם שפונה אל +z */
export const heading = (face, h) => Math.PI - h - face;

/** פרה שזזה מהפסים. off = 0..1 כמה מהדרך עברה */
export const HERD = [[0, 0.3, 1.4], [2.6, -1.3, 1.9], [-3.4, 1.4, 1.2], [5.6, -3.6, 0.4], [1.4, 3.7, 1.7], [-6.4, -2.6, 2.6], [8.6, 1.0, -0.6]];
