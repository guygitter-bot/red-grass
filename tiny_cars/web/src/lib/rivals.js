// המכוניות של האחרים במרוץ. המקומות מגיעים כמה פעמים בשנייה; מציירים קצת באיחור ומחליקים ביניהם.
const DELAY = 180; // אלפיות שנייה
const AHEAD = 350; // כמה זמן מנחשים קדימה כשההודעה מתעכבת

/** p = [s, d, y, v, side, נפל?, השפעות] */
export class Trail {
  constructor(first) {
    this.list = [{ t: -1e9, p: first }];
  }
  add(p, t) {
    this.list.push({ t, p });
    if (this.list.length > 12) this.list.shift();
  }
  at(now) {
    const t = now - DELAY;
    const { list } = this;
    let i = list.length - 1;
    while (i > 0 && list[i].t > t) i -= 1;
    const a = list[i];
    const b = list[i + 1];
    if (!b) {
      // אין הודעה חדשה: ממשיכים קצת באותה מהירות
      const ahead = Math.max(0, Math.min(AHEAD, t - a.t)) / 1000;
      return [a.p[0] + (a.p[5] || a.t < 0 ? 0 : a.p[3] * ahead), ...a.p.slice(1)];
    }
    // קפיצה (חזרה אחרי נפילה) או הזינוק עצמו: בלי החלקה
    const far = Math.abs(b.p[0] - a.p[0]) > 8;
    const k = far || a.t < 0 ? (a.t < 0 ? 1 : 0) : Math.max(0, Math.min(1, (t - a.t) / Math.max(1, b.t - a.t)));
    return a.p.map((v, j) => (j >= 5 ? v : v + (b.p[j] - v) * k));
  }
}

/** באיזה מקום אני: 1 = ראשון. others = כמה רחוק כל אחד */
export const rankOf = (mine, others) => 1 + others.filter((s) => s > mine).length;
