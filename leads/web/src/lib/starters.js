// טפסים מוכנים להתחלה. המזהים (id) קבועים בתוך הטופס – התשובות נשמרות לפיהם
const CONSENT = { type: 'consent', label: 'אפשר לחזור אליי בטלפון או בוואטסאפ בנוגע לפנייה הזאת', required: true };
const NAME = { type: 'name', label: 'שם מלא', required: true };
const PHONE = { type: 'phone', label: 'טלפון', required: true };

export const STARTERS = [
  { id: 'insurance', name: 'בדיקת ביטוח', note: 'ביטוח חיים, משכנתא ופנסיה', form: {
    title: 'בדיקת ביטוח חיים ומשכנתא', color: 'yellow', button: 'לבדיקה בלי עלות',
    intro: 'בודקים אם אפשר להוזיל את הביטוח הקיים, או למצוא ביטוח חדש בתנאים טובים יותר. בלי עלות ובלי התחייבות.',
    fields: [NAME, PHONE,
      { type: 'checks', label: 'אילו ביטוחים יש לך היום?', required: true, options: ['ביטוח חיים', 'ביטוח משכנתא', 'ביטוח בריאות', 'אין לי או שלא ידוע לי'] },
      { type: 'text', label: 'באיזה בנק המשכנתא?', required: false, on: [2, 'ביטוח משכנתא'] },
      { type: 'radio', label: 'לבדוק גם עבור בן או בת הזוג?', required: false, options: ['כן', 'לא'] },
      { type: 'radio', label: 'מתי נוח שנתקשר?', required: false, options: ['בוקר', 'צהריים', 'ערב'] }, CONSENT] } },
  { id: 'contact', name: 'השארת פרטים', note: 'שם, טלפון ומה מעניין', form: {
    title: 'השארת פרטים', color: 'blue', button: 'לשלוח', intro: 'כמה פרטים, ואנחנו חוזרים אליך.',
    fields: [NAME, PHONE, { type: 'textarea', label: 'במה אפשר לעזור?', required: false }, CONSENT] } },
  { id: 'event', name: 'הרשמה לאירוע', note: 'מי מגיע וכמה', form: {
    title: 'הרשמה לאירוע', color: 'pink', button: 'להירשם', intro: 'נשמח לראות אותך. ההרשמה לוקחת חצי דקה.', thanks: 'נרשמת! נשלח תזכורת לפני האירוע.',
    fields: [NAME, PHONE, { type: 'number', label: 'כמה אנשים מגיעים?', required: true }, { type: 'textarea', label: 'משהו שחשוב שנדע?', required: false }, CONSENT] } },
  { id: 'feedback', name: 'משוב מלקוחות', note: 'דירוג והערות', form: {
    title: 'איך היה?', color: 'green', button: 'לשלוח משוב', intro: 'שלוש שאלות קצרות שעוזרות לנו להשתפר.', thanks: 'תודה! קראנו ולקחנו לתשומת לבנו.',
    fields: [{ type: 'rating', label: 'עד כמה היית מרוצה מהשירות?', required: true }, { type: 'textarea', label: 'מה כדאי לשפר?', required: false }, { ...NAME, required: false }, { ...PHONE, required: false }] } },
  { id: 'blank', name: 'טופס ריק', note: 'שם וטלפון, והשאר ביד שלך', form: { title: '', color: 'white', button: 'לשלוח', intro: '', fields: [NAME, PHONE] } },
];

export const newFieldId = () => `q${crypto.randomUUID().replaceAll('-', '').slice(0, 10)}`;

export function startForm(id) {
  const { form } = STARTERS.find((s) => s.id === id) || STARTERS.at(-1);
  const ids = form.fields.map(() => newFieldId());
  return { ...form, active: true, assign: '', fields: form.fields.map(({ on, ...f }, i) => ({ help: '', options: [], ...f, id: ids[i], showIf: on ? { field: ids[on[0]], value: on[1] } : null })) };
}
