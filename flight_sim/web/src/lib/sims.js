// הסימולטורים שבמסך הבחירה. סימולטור חדש: שורה כאן, תמונה ב-public/img, ומסך משלו ב-App.jsx.
// focus = מה חייב להישאר בתוך התמונה כשהיא נחתכת
export const SIMS = [
  { id: 'cockpit', name: 'טיסה', note: 'מטוסים ומסוקים מעל הארץ, וגם משימות', img: 'fighter1-tall', focus: '50% 26%' },
  { id: 'sea', name: 'הפלגה', note: 'יאכטת מפרש, מהארץ ועד קצה העולם', img: 'sim-sea', focus: '50% 78%' },
  { id: 'train', name: 'רכבת', note: 'נהג הקטר: תחנות, הרים, קיטור ומשימות', img: 'sim-train', focus: '50% 60%' },
];

/** לאן "אחורה" מוביל מכל מסך */
export const PARENT = { cockpit: 'sims', sea: 'sims', train: 'sims', menu: 'cockpit' };
/** המסכים שבדרך מ-from אל to, לפי הסדר. ריק = כבר שם */
export function pathTo(to, from) {
  const path = [];
  for (let at = to; at && at !== from && at !== 'sims'; at = PARENT[at]) path.unshift(at);
  return path;
}
