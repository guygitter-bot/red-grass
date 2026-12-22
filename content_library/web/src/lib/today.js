// מסך "היום": מה צריך להעלות עכשיו, מה פוספס ומה הבא בתור – חישובים טהורים (בלי מסך)
import { platformDone } from './model';
import { addDays } from './plan';

// רשתות שהמשתמש מעלה בעצמו. אינסטגרם ופייסבוק עולות לבד מ"צוות" אחרי אישור
export const MANUAL = ['tiktok', 'youtube'];
const LATE_DAYS = 14;

// משימה = סרטון אחד + רשת אחת. { item, entry, p, manual }
// today – של היום (כולל מה שכבר עלה, done), late – ידניות מהשבועיים האחרונים שלא עלו, next – המועד הבא אחרי היום
export function todayTasks(items, plans, statsById, now) {
  const all = [];
  for (const item of items) {
    const plan = plans?.[item.id] || [];
    for (const entry of plan)
      for (const p of entry.platforms) all.push({ item, entry, p, manual: MANUAL.includes(p), done: entry.done || platformDone(entry, p, statsById?.[item.id], plan) });
  }
  const at = (t) => `${t.entry.date} ${t.entry.time || '99'}`;
  all.sort((a, b) => at(a).localeCompare(at(b)));
  const from = addDays(now, -LATE_DAYS);
  return {
    today: all.filter((t) => t.entry.date === now),
    late: all.filter((t) => t.manual && !t.done && t.entry.date < now && t.entry.date >= from),
    next: all.find((t) => !t.done && t.entry.date > now) || null,
  };
}

// סימון רשת אחת במועד: "done" = עלתה, "skip" = לא מעלים. אם יש במועד עוד רשתות – הן נשארות פתוחות
export function resolvePlatform(plan, key, p, how, newKey) {
  return plan.flatMap((e) => {
    if (e.key !== key || !e.platforms.includes(p)) return [e];
    const rest = e.platforms.filter((q) => q !== p);
    const out = rest.length ? [{ ...e, platforms: rest }] : [];
    if (how === 'done') out.push({ ...e, key: rest.length ? newKey : e.key, platforms: [p], done: true });
    return out;
  });
}

// הסרטון של המועד (לפי התווית; בלי תווית – הראשון)
export const videoOf = (item, entry) => item.videos.find((v) => v.label === entry.video) || item.videos[0] || null;

const isComment = (t) => /תגובה|comment/i.test(t.label);
const NETS = [[/טיקטוק|טיק-טוק|tiktok/i, 'טיק-טוק'], [/אינסטגרם|instagram|רילס/i, 'אינסטגרם'], [/שורטס|shorts/i, 'יוטיוב שורטס']];
const PART = /^(?:part|חלק)\s*(\d+)/i;
const TITLE = /^(?:title|כותרת)\s*:\s*/i;
const DESC = /^(?:description|תיאור)\s*:\s*/i;

// טקסט של סדרה (כותרת "Part 2/5" לפני כל חלק) -> רק החלק הזה, בלי שורת הכותרת ובלי ההוראות שלמעלה
const partHeads = (text) => {
  const lines = text.split('\n');
  const heads = lines.map((l, i) => [i, l.trim().match(PART), l.trim().length]).filter(([, m, len]) => m && len < 30);
  return { lines, heads: heads.map(([i, m]) => ({ i, n: Number(m[1]) })) };
};
export function partText(text, n) {
  const { lines, heads } = partHeads(text);
  if (!heads.length) return text;
  const at = heads.findIndex((h) => h.n === n);
  if (at < 0) return '';
  return lines.slice(heads[at].i + 1, heads[at + 1]?.i).join('\n').trim();
}

// "Title: … / Description: …" (או בעברית) -> כותרת ותיאור נפרדים. בלי תיאור מסומן – הכול כותרת
export function splitTitle(text) {
  const lines = text.split('\n');
  const t = lines.findIndex((l) => TITLE.test(l.trim()));
  const d = lines.findIndex((l) => DESC.test(l.trim()));
  if (t < 0) return null;
  const title = lines[t].trim().replace(TITLE, '').trim();
  const desc = d < 0 ? lines.slice(t + 1) : [lines[d].trim().replace(DESC, ''), ...lines.slice(d + 1)];
  return { title, desc: desc.join('\n').trim() };
}

// מה להעתיק לרשת הזאת: [{ label, text }] – לפי התוויות של הטקסטים בפריט
export function textsFor(item, entry, p) {
  const video = videoOf(item, entry)?.label || '';
  const n = item.videos.length > 1 ? Number(video.match(/(?:חלק|part)\s*(\d+)/i)?.[1] || 0) : 0;
  const cut = (t) => (n ? partText(t.text, n) : t.text).trim();
  const yt = (t) => /יוטיוב|youtube/i.test(t.label);
  const post = item.texts.filter((t) => !isComment(t));
  const captions = post.filter((t) => !yt(t) && /טיקטוק|טיק-טוק|tiktok|אינסטגרם|כיתוב|רילס|caption/i.test(t.label));
  const out = [];
  if (p === 'youtube') {
    // פריט עם קצר וארוך: לקצר יש לפעמים טקסט "שורטס" משלו, והטקסט של יוטיוב שייך לארוך
    const shorts = /קצר/.test(video) && item.videos.some((v) => /ארוך/.test(v.label)) ? post.filter((t) => !yt(t) && /שורטס|shorts/i.test(t.label)) : [];
    for (const t of shorts.length ? shorts : post.filter(yt)) {
      const text = cut(t);
      const both = splitTitle(text);
      if (both) {
        out.push({ label: 'כותרת', text: both.title });
        if (both.desc) out.push({ label: 'תיאור', text: both.desc });
      } else if (text) out.push({ label: /תיאור|description/i.test(t.label) || shorts.length ? 'תיאור' : 'כותרת', text });
    }
  } else {
    const own = { tiktok: /טיקטוק|טיק-טוק|tiktok/i, instagram: /אינסטגרם|instagram/i }[p];
    const best = (own && captions.find((t) => own.test(t.label))) || captions[0];
    if (best && cut(best)) out.push({ label: 'תיאור', text: cut(best) });
  }
  const comment = item.texts.find(isComment);
  if (comment && (p === 'youtube' || p === 'tiktok')) out.push({ label: 'תגובה ראשונה', text: comment.text.trim() });
  return out;
}

// לדף הסרטון: כל הטקסטים, מחולקים לפי רשת (ובסדרה – לפי חלק), כל דבר בתיבה משלו. [{ name, boxes: [{ label, text }] }]
// כל טקסט מוצג; מה שלמעלה בסדרה (הוראות לכל החלקים) – בקבוצה נפרדת בסוף, כדי שלא יועתק עם התיאור
export function copyGroups(texts) {
  const groups = new Map();
  const add = (name, label, text) => {
    if (!text.trim()) return;
    if (!groups.has(name)) groups.set(name, []);
    groups.get(name).push({ label, text: text.trim() });
  };
  const place = (name, t, text) => {
    const both = splitTitle(text);
    if (both) {
      add(name, 'כותרת', both.title);
      add(name, 'תיאור', both.desc);
    } else add(name, isComment(t) ? 'תגובה ראשונה' : /כותרת|title/i.test(t.label) && !/תיאור|description/i.test(t.label) ? 'כותרת' : 'תיאור', text);
  };
  const notes = [];
  for (const t of texts) {
    const yt = /יוטיוב|youtube/i.test(t.label);
    const name = isComment(t) ? 'תגובה ראשונה' : yt ? 'יוטיוב' : NETS.filter(([re]) => re.test(t.label)).map(([, n]) => n).join(' / ') || t.label;
    const { lines, heads } = partHeads(t.text);
    if (!heads.length) {
      place(name, t, t.text);
      continue;
    }
    for (const { n } of heads) place(`חלק ${n} · ${/^כיתוב/.test(name) ? 'טיק-טוק' : name}`, t, partText(t.text, n));
    const top = lines.slice(0, heads[0].i).join('\n');
    if (top.trim()) notes.push([t.label, top]);
  }
  for (const [label, text] of notes) add('הערות פנימיות – לא להעתיק לפוסט', label, text);
  const list = [...groups].map(([name, boxes]) => ({ name, boxes }));
  const part = (g) => Number(g.name.match(/^חלק (\d+)/)?.[1] || (g.name.startsWith('הערות') ? 999 : 0));
  return list.sort((a, b) => part(a) - part(b));
}
