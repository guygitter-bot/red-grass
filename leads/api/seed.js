// תוכן למערכת לדוגמה: עסק, צוות, טפסים ולקוחות – הכול מומצא. עובר דרך אותן פעולות של השרת, אז הוא תמיד מתאים למבנה.
// משמש את "/demo" (רץ בדפדפן, web/src/demo) ואת השרת המקומי (dev.mjs --demo).
import { safeForm } from './model.js';

const HOUR = 3600e3;
const DAY = 24 * HOUR;
const f = (id, type, label, required = true, more = {}) => ({ id, type, label, required, ...more });
const NAME = f('n', 'name', 'שם מלא');
const PHONE = f('p', 'phone', 'טלפון');
const CONSENT = f('c', 'consent', 'אפשר לחזור אליי בטלפון או בוואטסאפ בנוגע לפנייה הזאת');

// המזהים קבועים, כדי שקישור לטופס לדוגמה ייפתח בכל מכשיר
export const DEMO_FORMS = [
  { id: 'demo-life', title: 'בדיקת ביטוח חיים ומשכנתא', color: 'yellow', button: 'לבדיקה בלי עלות', intro: 'משאירים פרטים, ואנחנו בודקים אם אפשר לשלם פחות. הבדיקה בלי עלות ובלי התחייבות.', fields: [NAME, PHONE,
    f('k', 'checks', 'אילו ביטוחים יש לך היום?', true, { options: ['ביטוח חיים', 'ביטוח משכנתא', 'ביטוח בריאות', 'אין לי או שלא ידוע לי'] }),
    f('b', 'text', 'באיזה בנק המשכנתא?', false, { showIf: { field: 'k', value: 'ביטוח משכנתא' } }), f('w', 'radio', 'מתי נוח שנתקשר?', false, { options: ['בוקר', 'צהריים', 'ערב'] }), CONSENT] },
  { id: 'demo-car', title: 'הצעת מחיר לביטוח רכב', color: 'blue', button: 'לקבל הצעה', intro: 'כמה פרטים על הרכב, ואנחנו משווים בין החברות.', fields: [NAME, PHONE,
    f('m', 'text', 'איזה רכב?', true, { help: 'יצרן ודגם' }), f('y', 'number', 'שנת ייצור'), f('a', 'number', 'גיל הנהג הצעיר ביותר'),
    f('d', 'radio', 'היו תביעות בשלוש השנים האחרונות?', true, { options: ['לא', 'תביעה אחת', 'יותר מאחת'] }), CONSENT] },
  { id: 'demo-pension', title: 'בדיקת פנסיה וחסכונות', color: 'green', button: 'לתאם בדיקה', intro: 'בודקים אם דמי הניהול שלך סבירים ואם החיסכון מתאים לגיל ולתוכניות.', fields: [NAME, PHONE, f('e', 'email', 'מייל', false),
    f('s', 'select', 'מה המצב התעסוקתי?', true, { options: ['שכיר/ה', 'עצמאי/ת', 'גם וגם', 'לא עובד/ת כרגע'] }), f('q', 'textarea', 'מה הכי חשוב לך לבדוק?', false), CONSENT] },
  { id: 'demo-travel', title: 'ביטוח נסיעות לחו״ל', color: 'white', button: 'לשלוח', intro: 'ממלאים לפני הטיסה, ומקבלים הצעה עוד באותו היום.', fields: [NAME, PHONE, f('t', 'text', 'לאן טסים?'), f('g', 'number', 'כמה נוסעים?'), f('x', 'radio', 'ספורט אתגרי או סקי?', true, { options: ['כן', 'לא'] }), CONSENT] },
  { id: 'demo-event', title: 'הרשמה לערב הדרכה: משכנתא חכמה', color: 'pink', button: 'להירשם', intro: 'ערב פתוח וחינמי במשרד שלנו, עם קפה ושאלות.', thanks: 'נרשמת! נשלח תזכורת יום לפני.', fields: [NAME, PHONE, f('g', 'number', 'כמה תגיעו?', false)] },
];

const [L, C, P, T, E] = DEMO_FORMS.map((x) => x.id);
const life = (k, w, b = '') => ({ k, w, b });
const HAVE = ['ביטוח חיים', 'ביטוח משכנתא'];
// שם, טופס, מקור, שלב, לפני כמה ימים, סוכן (0 / 1 / null), שווי, תגיות, תשובות, מה נרשם, תזכורת [בעוד כמה שעות, על מה]
const LEADS = [
  ['אורית שקד', L, 'wa', 'won', 44, 0, 2900, ['לקוח קיים', 'משפחה'], life(HAVE, 'ערב', 'לאומי'), ['שלחה את הפוליסה הקיימת', 'חתמה. חיסכון של 85 ₪ בחודש']],
  ['רועי בן חמו', C, 'fb', 'won', 41, 1, 1650, ['לקוח קיים'], { m: 'מאזדה 3', y: '2019', a: '34', d: 'לא' }, ['קיבל השוואה בין שלוש חברות', 'סגר במקיף']],
  ['דליה וקנין', P, 'web', 'won', 38, 0, 4200, ['לקוח קיים', 'פנסיה'], { s: 'שכיר/ה', q: 'דמי ניהול', e: 'dalia@example.com' }, ['נפגשנו במשרד', 'דמי הניהול ירדו לחצי']],
  ['איתמר זוהר', L, 'wa', 'lost', 36, 1, 0, [], life(['ביטוח חיים'], 'בוקר'), ['יש לו סוכן במשפחה, לא מעוניין']],
  ['מיכל אדלר', E, 'fb', 'won', 34, 0, 1900, ['לקוח קיים', 'ערב הדרכה'], { g: '2' }, ['הגיעה לערב ההדרכה עם בן הזוג', 'עברו לביטוח משכנתא זול יותר']],
  ['גלעד פרץ', C, 'ig', 'lost', 32, 0, 0, [], { m: 'סקודה אוקטביה', y: '2021', a: '22', d: 'יותר מאחת' }, ['קיבל הצעה זולה יותר במקום אחר']],
  ['ענבל רוזן', T, 'wa', 'won', 30, 1, 480, ['לקוח קיים'], { t: 'תאילנד', g: '4', x: 'לא' }, ['נשלחה הצעה, שילמה באותו היום']],
  ['שמעון אוחיון', L, 'qr', 'won', 28, 1, 3300, ['לקוח קיים', 'משפחה'], life(HAVE, 'צהריים', 'מזרחי טפחות'), ['סרק את הברקוד במשרד', 'איחדנו את שתי הפוליסות']],
  ['יעל קורן', P, 'web', 'lost', 26, 0, 0, [], { s: 'לא עובד/ת כרגע', q: '', e: '' }, ['כרגע לא רלוונטי, ביקשה שלא נחזור']],
  ['נדב טל', C, 'wa', 'won', 24, 0, 1820, ['לקוח קיים'], { m: 'יונדאי טוסון', y: '2022', a: '41', d: 'לא' }, ['חידוש ביטוח, הוזלנו ב־12 אחוז']],
  ['הדס מלכה', L, 'fb', 'won', 22, 1, 2450, ['לקוח קיים'], life(HAVE, 'ערב', 'הפועלים'), ['השוואה נשלחה בוואטסאפ', 'חתמה דיגיטלית']],
  ['אסף גרין', E, 'fb', 'lost', 21, null, 0, ['ערב הדרכה'], { g: '1' }, ['לא הגיע, ולא ענה שלוש פעמים']],
  ['קרן ביטון', L, 'wa', 'offer', 16, 0, 2700, ['משפחה'], life(HAVE, 'ערב', 'דיסקונט'), ['נשלחה הצעה לשני בני הזוג'], [-3, 'לשאול אם עברו על ההצעה']],
  ['עידו שגב', P, 'web', 'offer', 14, 1, 5100, ['פנסיה', 'עצמאי'], { s: 'עצמאי/ת', q: 'אין לי קרן השתלמות', e: 'ido@example.com' }, ['פגישה בזום, מתאים לו מסלול מנייתי'], [27, 'לשלוח טפסי הצטרפות']],
  ['סיון אלבז', C, 'ig', 'offer', 12, 0, 1540, [], { m: 'קיה פיקנטו', y: '2018', a: '24', d: 'תביעה אחת' }, ['מחכה לתשובה של ההורים']],
  ['ברק נחמיאס', L, 'wa', 'meeting', 11, 1, 2200, ['משפחה'], life(['ביטוח חיים'], 'בוקר'), ['מעדיף להיפגש פנים אל פנים'], [4, 'פגישה במשרד, להביא השוואה מודפסת']],
  ['תמר לביא', P, 'wa', 'meeting', 10, 0, 3800, ['פנסיה'], { s: 'גם וגם', q: 'לאחד חסכונות ישנים', e: 'tamar@example.com' }, ['שלחה את הדוח השנתי'], [50, 'שיחת זום']],
  ['אבי דהן', L, 'qr', 'offer', 9, 0, 1980, [], life(HAVE, 'צהריים', 'לאומי'), ['ביקש לחשוב על זה עד סוף השבוע'], [-20, 'הבטחנו לחזור עם תשובה על הנחה']],
  ['נטע הראל', T, 'ig', 'won', 8, 1, 620, ['לקוח קיים'], { t: 'איטליה', g: '2', x: 'כן' }, ['נסגר טלפונית, כולל סקי']],
  ['יוסף חדד', C, 'fb', 'contacted', 7, 1, 0, [], { m: 'טויוטה קורולה', y: '2017', a: '29', d: 'לא' }, ['ישלח צילום של הפוליסה הקיימת'], [22, 'לבדוק אם נשלחה הפוליסה']],
  ['רינת אשכנזי', E, 'wa', 'meeting', 6, 0, 0, ['ערב הדרכה'], { g: '3' }, ['אישרה הגעה עם בעלה ואחותה']],
  ['מאור סויסה', L, 'wa', 'contacted', 5, 0, 0, [], life(['אין לי או שלא ידוע לי'], 'ערב'), ['לא זוכר מה יש לו, נבדוק ביחד בהר הביטוח'], [-1, 'ביקש שנחזור אחרי העבודה']],
  ['שני ברקוביץ', P, 'web', 'contacted', 4, 1, 0, [], { s: 'שכיר/ה', q: 'עברתי עבודה ולא יודעת מה לעשות עם הקרן', e: 'shani@example.com' }, ['מעוניינת, ביקשה חומר במייל']],
  // לקוחה קיימת שפנתה שוב, מאותו טלפון
  ['אורית שקד', C, 'wa', 'contacted', 3, 0, 0, ['לקוח קיים'], { m: 'פיג׳ו 208', y: '2023', a: '19', d: 'לא' }, ['רוצה לצרף את הבת לביטוח הרכב'], [6, 'לחזור עם מחיר לנהגת חדשה']],
  ['אלעד מור', T, 'ig', 'offer', 2, 1, 390, [], { t: 'יפן', g: '1', x: 'לא' }, ['נשלחה הצעה, טס בעוד שבועיים'], [30, 'לוודא שסגר לפני הטיסה']],
  ['חן עמר', L, 'wa', 'new', 1.3, null, 0, [], life(HAVE, 'ערב', 'הבינלאומי'), []],
  ['ליאור שרעבי', C, 'fb', 'new', 0.9, null, 0, [], { m: 'סוזוקי סוויפט', y: '2020', a: '27', d: 'לא' }, []],
  ['נועם פלד', P, 'web', 'new', 0.4, null, 0, [], { s: 'עצמאי/ת', q: 'כמה כדאי להפריש כל חודש?', e: 'noam@example.com' }, []],
  ['דנה יפרח', L, 'qr', 'new', 0.12, null, 0, [], life(['ביטוח משכנתא'], 'בוקר', 'מזרחי טפחות'), []],
  ['עומרי כץ', E, 'fb', 'new', 0.01, null, 0, [], { g: '2' }, []],
];
export const DEMO_COUNT = LEADS.length;

// clock.shift מזיז את השעון של השרת, כדי שהלקוחות ייכנסו "לפני שבוע"
export async function seedDemo(desk, storage, clock) {
  const call = async (path, body, token = '', ip = '') => {
    const r = await desk.fetch(new Request(`https://desk${path}`, { method: 'POST', headers: { authorization: `Bearer ${token}`, 'x-client-ip': ip }, body: JSON.stringify(body) }));
    const d = await r.json();
    if (!r.ok) throw new Error(`${path}: ${d.error}`);
    return d;
  };
  const start = Date.now();
  const at = (days) => { clock.shift = -days * DAY; };
  const { token: owner } = await call('/setup', { name: 'מיה כהן', email: 'demo@example.com', password: 'demo-password', business: 'סוכנות ביטוח לדוגמה' });
  const agents = [];
  for (const [i, name] of ['איתי לוי', 'שירה גל'].entries()) {
    const m = await call('/member/save', { name, email: `agent${i}@example.com`, role: 'agent' }, owner);
    agents.push({ id: m.id, token: (await call('/invite/accept', { code: m.code, password: 'demo-password' })).token });
  }
  await call('/settings', { templates: [
    { id: 't1', name: 'פנייה ראשונה', text: 'היי {שם}, כאן {אני} מהסוכנות. קיבלנו את הפרטים שהשארת. מתי נוח לדבר כמה דקות?' },
    { id: 't2', name: 'לא ענו', text: 'היי {שם}, ניסיתי להתקשר ולא תפסתי אותך. מתי נוח שאחזור אליך?' },
    { id: 't3', name: 'אחרי הצעה', text: 'היי {שם}, יצא לך לעבור על ההצעה? אשמח לענות על כל שאלה.' },
  ] }, owner);
  for (const [i, form] of DEMO_FORMS.entries()) await storage.put(`form:${form.id}`, { ...safeForm({ ...form, active: true, createdAt: start - (60 - i) * DAY, updatedAt: start - (60 - i) * DAY }) });

  const phones = new Map();
  for (const [i, [name, formId, src, status, days, agent, value, tags, answers, notes, follow]] of LEADS.entries()) {
    if (!phones.has(name)) phones.set(name, `050000${1000 + i}`);
    at(days);
    const { no } = await call('/submit', { id: formId, sid: `demo-lead-${i}`, src, answers: { ...answers, n: name, p: phones.get(name), c: true } }, '', String(i));
    const l = [...(await storage.list({ prefix: 'lead:', reverse: true })).values()].find((x) => x.no === no);
    if (status === 'new') continue;
    // השיוך של המנהלת, ואז מה שרשם הסוכן – מפוזר על פני הזמן שעבר
    at(days * 0.97);
    const who = agent === null ? owner : agents[agent].token;
    if (agent !== null) await call('/lead/update', { id: l.id, assignee: agents[agent].id }, owner);
    await call('/lead/update', { id: l.id, status: 'contacted', kind: 'call', note: notes[0] }, who);
    at(days * 0.7);
    if (value || tags.length) await call('/lead/save', { id: l.id, name, phone: l.phone, email: l.email, source: l.source, value, tags }, who);
    if (notes[1]) await call('/lead/update', { id: l.id, kind: 'meeting', note: notes[1] }, who);
    if (status !== 'contacted') await call('/lead/update', { id: l.id, status }, who);
    clock.shift = 0;
    if (follow) await call('/lead/update', { id: l.id, followUp: { at: start + follow[0] * HOUR, text: follow[1] } }, who);
  }
  clock.shift = 0;
  // כמה פתחו כל טופס (לא כולם ממלאים)
  for (const [i, { id }] of DEMO_FORMS.entries()) {
    const s = await storage.get(`fstat:${id}`);
    const up = [3.1, 2.4, 3.6, 1.9, 2.2][i];
    await storage.put(`fstat:${id}`, { ...s, views: Math.round(s.submits * up), src: Object.fromEntries(Object.entries(s.src).map(([k, v]) => [k, { ...v, views: Math.round(v.submits * up) }])) });
  }
  // מכאן והלאה פניות לבדיקת ביטוח מתחלקות לבד בין הסוכנים
  await storage.put(`form:${L}`, { ...(await storage.get(`form:${L}`)), assign: 'round' });
  await desk.pending;
  return { owner, agent: agents[0].token };
}
