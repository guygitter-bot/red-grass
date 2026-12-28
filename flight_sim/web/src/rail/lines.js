// הקווים של סימולטור הרכבת: המסלול, השיפוע, התחנות והנוף לאורך הדרך. בלי ציור, עם בדיקות.
// הקווים הם מקורבים: שמות אמיתיים, אבל מרחקים מקוצרים. s = מטרים מתחילת הקו, d = מטרים ימינה מהמסילה שלנו
import { clamp, fbm, lerp, smooth } from '../lib/geo.js';

const STEP = 10;
export const HALF = 105; // חצי אורך של רציף

/** curves: [מ-, עד, כמה מעלות פונים] · heights: [s, גובה] · bridges: [מ-, עד, עומק] · tunnels: [מ-, עד, גובה ההר]
 *  zones: [מ-, סוג] · limits: [מ-, קמ"ש] · crossings: מפגשי כביש · sea: [s, מרחק החוף משמאל] */
export const LINES = {
  coast: {
    name: 'קו החוף', len: 15000, seed: 3, wire: true, double: true, amp: 26, arid: 0.3,
    curves: [[1300, 3300, 22], [4900, 7300, -30], [8900, 10700, 24], [11900, 13000, -12]],
    heights: [[0, 14], [3000, 15], [6000, 20], [8300, 24], [10300, 18], [15000, 9]],
    stations: [['telaviv', 'תל אביב', 560], ['herzliya', 'הרצליה', 4260], ['netanya', 'נתניה', 8260], ['haifa', 'חיפה', 13900]],
    bridges: [[9400, 9640, 13]], tunnels: [[11000, 11500, 46]],
    zones: [[0, 'city'], [2300, 'suburb'], [3400, 'city'], [5000, 'field'], [7600, 'city'], [8900, 'field'], [10400, 'forest'], [12200, 'field'], [12900, 'city']],
    limits: [[0, 80], [1400, 140], [3700, 110], [4700, 160], [7800, 110], [8800, 160], [10900, 120], [13000, 80]],
    crossings: [6200, 10100], sea: [[0, 700], [2400, 620], [3300, 330], [4600, 240], [6200, 150], [7800, 210], [9500, 130], [10800, 300], [12200, 170], [13200, 330], [15000, 420]],
  },
  hills: {
    name: 'קו ההרים', len: 12600, seed: 11, wire: true, double: true, amp: 150, arid: 0.3,
    curves: [[1200, 2900, -26], [3300, 4700, 26], [5800, 7600, -33], [8200, 9900, 26]],
    heights: [[0, 62], [1000, 63], [3600, 112], [5200, 118], [8200, 178], [10400, 222], [11200, 226], [12600, 227]],
    stations: [['lod', 'לוד', 560], ['shaar', 'שער הגיא', 4820], ['jerusalem', 'ירושלים', 11400]],
    bridges: [[2300, 2660, 34], [6400, 6860, 48], [9300, 9560, 38]], tunnels: [[3300, 3900, 70], [7200, 8300, 95], [10000, 10700, 70]],
    zones: [[0, 'city'], [1200, 'field'], [2700, 'forest'], [6900, 'forest'], [9000, 'rock'], [10700, 'stone']],
    limits: [[0, 80], [1300, 140], [4400, 100], [5400, 120], [10700, 90]],
    crossings: [], sea: null,
  },
  valley: {
    name: 'רכבת העמק', len: 9400, seed: 7, wire: false, double: false, amp: 95, arid: 0.22,
    curves: [[1200, 3000, 28], [3400, 3900, -8], [5000, 7200, -34]],
    heights: [[0, 60], [2200, 66], [4400, 58], [6400, 44], [9400, 36]],
    stations: [['yehoshua', 'כפר יהושע', 520], ['afula', 'עפולה', 4460], ['beitshean', 'בית שאן', 8260]],
    bridges: [[6000, 6160, 9]], tunnels: [],
    zones: [[0, 'village'], [900, 'field'], [2500, 'grove'], [3700, 'village'], [4900, 'field'], [6300, 'palms'], [7700, 'village']],
    limits: [[0, 60], [900, 90], [4000, 60], [4900, 90], [7900, 60]],
    crossings: [1700, 3300, 5400, 7300], sea: null,
  },
};

const key = (list, s) => {
  if (s <= list[0][0]) return list[0][1];
  for (let i = 1; i < list.length; i += 1) if (s < list[i][0]) return lerp(list[i - 1][1], list[i][1], smooth(list[i - 1][0], list[i][0], s));
  return list[list.length - 1][1];
};
const last = (list, s) => {
  let v = list[0][1];
  for (const [at, x] of list) if (s >= at) v = x;
  return v;
};

export class Line {
  constructor(id) {
    Object.assign(this, LINES[id]);
    this.id = id;
    this.stations = LINES[id].stations.map(([sid, name, s]) => ({ id: sid, name, s, stop: s + HALF - 8 }));
    const n = Math.ceil(this.len / STEP) + 1;
    this.t = { x: new Float32Array(n), z: new Float32Array(n), h: new Float32Array(n) };
    let x = 0;
    let z = 0;
    let h = 0;
    for (let i = 0; i < n; i += 1) {
      this.t.x[i] = x;
      this.t.z[i] = z;
      this.t.h[i] = h;
      const k = this.bend(i * STEP + STEP / 2) * STEP;
      x += Math.sin(h + k / 2) * STEP;
      z -= Math.cos(h + k / 2) * STEP;
      h += k;
    }
  }

  /** עקמומיות (רדיאנים למטר), נכנסת ויוצאת בהדרגה */
  bend(s) {
    let k = 0;
    for (const [a, b, deg] of this.curves) if (s > a && s < b) k += ((deg * Math.PI) / 180 / (b - a)) * (1 - Math.cos(((s - a) / (b - a)) * 2 * Math.PI));
    return k;
  }

  height(s) {
    return key(this.heights, s);
  }

  /** שיפוע: 0.02 = עלייה של שני מטרים בכל מאה */
  grade(s) {
    return (this.height(s + 20) - this.height(s - 20)) / 40;
  }

  /** נקודה על הקו: s לאורך, d לצד ימין, up מעל המסילה */
  at(s, d = 0, up = 0) {
    const n = this.t.x.length;
    const q = clamp(s / STEP, 0, n - 1.001);
    const i = Math.floor(q);
    const f = q - i;
    const h = lerp(this.t.h[i], this.t.h[i + 1], f);
    // לפני ההתחלה ואחרי הסוף ממשיכים ישר
    const e = s - clamp(s, 0, (n - 1) * STEP);
    return { x: lerp(this.t.x[i], this.t.x[i + 1], f) + Math.cos(h) * d + Math.sin(h) * e, y: this.height(s) + up, z: lerp(this.t.z[i], this.t.z[i + 1], f) + Math.sin(h) * d - Math.cos(h) * e, h };
  }

  limit(s) {
    return last(this.limits, s);
  }

  zone(s) {
    return last(this.zones, s);
  }

  inTunnel(s) {
    return this.tunnels.some(([a, b]) => s > a && s < b);
  }

  onBridge(s) {
    return this.bridges.some(([a, b]) => s > a && s < b);
  }

  coast(s) {
    return this.sea ? key(this.sea, s) : 1e5;
  }

  /** הקצוות של הסוללה (d) */
  get bed() {
    return this.double ? [-4.4, 9] : [-4.4, 4.4];
  }

  /** גובה הקרקע */
  land(s, d) {
    const [l, r] = this.bed;
    const a = Math.max(l - d, d - r, 0);
    const y0 = this.height(s) - 0.62;
    let y = y0;
    if (a > 0) {
      const p = this.at(s, d);
      const n = fbm(p.x / 640 + this.seed, p.z / 640, this.seed);
      const n2 = fbm(p.x / 150 + this.seed, p.z / 150, this.seed + 5);
      const flat = this.stations.some((q) => Math.abs(q.s - s) < 700) ? 0.35 : 1;
      y += (n2 - 0.5) * 7 * smooth(4, 70, a) * flat - 0.5 * smooth(0, 4, a);
      y += this.amp * smooth(90, 1300, a) * (0.1 + 1.5 * Math.max(0, n - 0.22)) * lerp(flat, 1, smooth(200, 800, a));
      // תעלות קטנות כדי שהסוללה תבלוט מעל השדות
      y -= 1.5 * smooth(1, 9, a) * (this.stations.some((q) => Math.abs(q.s - s) < 260) ? 0 : 1);
    }
    // כביש שחוצה את המסילה צריך קרקע ישרה
    for (const c of this.crossings) y = lerp(y, y0 - 0.1, smooth(48, 22, Math.abs(s - c)) * smooth(190, 120, Math.abs(d)));
    for (const [b, e, deep] of this.bridges) {
      const t = (s - b) / (e - b);
      if (t > 0 && t < 1) y -= deep * Math.sin(Math.PI * t) ** 0.6;
    }
    for (const [b, e, high] of this.tunnels) {
      const t = (s - b) / (e - b);
      if (t > 0 && t < 1) y += 13 + high * Math.sin(Math.PI * t) ** 0.8;
      else {
        const far = Math.max(b - s, s - e);
        y += (13 + high * 0.35) * smooth(210, 0, far) * smooth(3, 60, a);
      }
    }
    if (this.sea) {
      const c = this.coast(s);
      const o = -d;
      if (o > c) return -Math.min(7, (o - c) * 0.05) - 0.1;
      // מישור החוף, ואז ירידה לחול
      y = lerp(y, Math.min(y, 3.2), smooth(c * 0.35, c * 0.75, o));
      y = lerp(y, 0.05, smooth(c - 60, c, o));
    }
    return y;
  }
}
const cache = {};
export const lineOf = (id) => {
  cache[id] ||= new Line(id);
  return cache[id];
};
