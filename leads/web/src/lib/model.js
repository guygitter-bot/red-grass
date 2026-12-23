// המבנה של טפסים ולידים + בדיקת התשובות. הקובץ זהה ב-api/model.js וב-web/src/lib/model.js (בדיקה מוודאת) –
// כך הדפדפן והשרת בודקים טופס באותם כללים. לשנות בשניהם.

export const FIELD_TYPES = [
  { id: 'name', name: 'שם' },
  { id: 'phone', name: 'טלפון' },
  { id: 'email', name: 'מייל' },
  { id: 'text', name: 'תשובה קצרה' },
  { id: 'textarea', name: 'תשובה ארוכה' },
  { id: 'radio', name: 'בחירה אחת', options: true },
  { id: 'checks', name: 'בחירה מרובה', options: true },
  { id: 'select', name: 'רשימה נפתחת', options: true },
  { id: 'number', name: 'מספר' },
  { id: 'date', name: 'תאריך' },
  { id: 'rating', name: 'דירוג 1 עד 5' },
  { id: 'consent', name: 'אישור (סימון)' },
  { id: 'heading', name: 'כותרת ביניים' },
];
const TYPE_IDS = new Set(FIELD_TYPES.map((t) => t.id));
export const hasOptions = (type) => !!FIELD_TYPES.find((t) => t.id === type)?.options;

// צבע הדף של הטופס – כמו דפי העתק בפנקס
export const COLORS = ['blue', 'pink', 'yellow', 'green', 'white'];
export const ROLES = [
  { id: 'manager', name: 'מנהל', note: 'רואה את כל הלידים, עורך טפסים והגדרות' },
  { id: 'agent', name: 'סוכן', note: 'רואה ומטפל רק בלידים ששויכו אליו' },
];
export const LOG_KINDS = ['note', 'call', 'whatsapp', 'meeting'];
export const STAGE_KINDS = ['open', 'won', 'lost'];
export const DEFAULT_STAGES = [
  { id: 'new', name: 'חדש', kind: 'open' },
  { id: 'contacted', name: 'נוצר קשר', kind: 'open' },
  { id: 'meeting', name: 'נקבעה פגישה', kind: 'open' },
  { id: 'offer', name: 'נשלחה הצעה', kind: 'open' },
  { id: 'won', name: 'נסגר בהצלחה', kind: 'won' },
  { id: 'lost', name: 'לא רלוונטי', kind: 'lost' },
];
export const DEFAULT_TEMPLATES = [
  { id: 't1', name: 'פנייה ראשונה', text: 'היי {שם}, קיבלנו את הפרטים שהשארת. מתי נוח לדבר כמה דקות?' },
  { id: 't2', name: 'לא ענו', text: 'היי {שם}, ניסיתי להתקשר ולא תפסתי אותך. מתי נוח שאחזור אליך?' },
];
export const LIMITS = { fields: 60, options: 40, tags: 12, stages: 12, templates: 20, answer: 3000 };

export const text = (v, max = 200) => String(v ?? '').replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, max);
const line = (v, max = 200) => text(v, max).replace(/\s+/g, ' ');
const list = (v) => (Array.isArray(v) ? v : []);
const idOk = (v) => /^[A-Za-z0-9_-]{1,40}$/.test(String(v ?? ''));

// ---------- טלפון ומייל ----------
// 050-1234567 / +972 50 123 4567 -> 0501234567. מספר מחו"ל נשאר עם +. לא תקין -> ''
export function cleanPhone(v) {
  const s = String(v ?? '').trim();
  const plus = /^(\+|00)/.test(s);
  let d = s.replace(/\D/g, '');
  if (s.startsWith('00')) d = d.slice(2);
  if (d.startsWith('972')) d = `0${d.slice(3).replace(/^0/, '')}`;
  else if (plus) return /^[1-9]\d{7,14}$/.test(d) ? `+${d}` : '';
  if (/^5\d{8}$/.test(d)) d = `0${d}`;
  return /^0(5\d{8}|7\d{8}|[23489]\d{7})$/.test(d) ? d : '';
}
// המספר בפורמט של וואטסאפ (בלי + ובלי 0 מוביל)
export const waPhone = (p) => (String(p).startsWith('+') ? String(p).slice(1) : `972${String(p).replace(/^0/, '')}`);
export function cleanEmail(v) {
  const s = String(v ?? '').trim().toLowerCase();
  return s.length <= 200 && /^[^\s@<>"',;:]+@[^\s@<>"',;:]+\.[^\s@<>"',;:.]{2,}$/.test(s) ? s : '';
}

// ---------- טופס ----------
export function safeField(f = {}) {
  const type = TYPE_IDS.has(f.type) ? f.type : 'text';
  const options = hasOptions(type) ? [...new Set(list(f.options).map((o) => line(o, 120)).filter(Boolean))].slice(0, LIMITS.options) : [];
  const showIf = f.showIf && idOk(f.showIf.field) ? { field: String(f.showIf.field), value: line(f.showIf.value, 120) } : null;
  return { id: idOk(f.id) ? String(f.id) : '', type, label: line(f.label, 400), help: line(f.help, 300), required: type !== 'heading' && !!f.required, options, showIf };
}

export function safeForm(f = {}) {
  const seen = new Map();
  const fields = [];
  for (const raw of list(f.fields).slice(0, LIMITS.fields)) {
    const x = safeField(raw);
    if (!x.id || seen.has(x.id)) continue;
    // שאלה מותנית: רק לפי שאלת בחירה שמופיעה לפניה, ורק לפי תשובה שקיימת בה
    const on = x.showIf && seen.get(x.showIf.field);
    if (!on || !hasOptions(on.type) || !on.options.includes(x.showIf.value)) x.showIf = null;
    seen.set(x.id, x);
    fields.push(x);
  }
  return {
    id: idOk(f.id) ? String(f.id) : '',
    title: line(f.title, 120),
    intro: text(f.intro, 1500),
    button: line(f.button, 40) || 'שליחה',
    thanks: text(f.thanks, 600) || 'תודה! קיבלנו את הפרטים ונחזור אליך בהקדם.',
    color: COLORS.includes(f.color) ? f.color : 'blue',
    active: f.active !== false,
    archived: !!f.archived,
    assign: idOk(f.assign) ? String(f.assign) : '', // '' = בלי שיוך, 'round' = לפי תור, או מזהה של איש צוות
    fields,
    createdAt: Number(f.createdAt) || 0,
    updatedAt: Number(f.updatedAt) || 0,
  };
}

// מה חסר כדי שאפשר יהיה לשמור / לפתוח את הטופס
export function formProblem(form) {
  if (!form.title) return 'חסרה כותרת לטופס';
  if (!form.fields.some((f) => f.type !== 'heading')) return 'צריך לפחות שאלה אחת';
  const noLabel = form.fields.findIndex((f) => !f.label);
  if (noLabel >= 0) return `שאלה ${noLabel + 1}: חסר נוסח`;
  const noOptions = form.fields.find((f) => hasOptions(f.type) && f.options.length < 2);
  if (noOptions) return `"${noOptions.label}": צריך לפחות שתי אפשרויות`;
  if (!form.fields.some((f) => f.type === 'phone' || f.type === 'email')) return 'צריך שדה טלפון או מייל, אחרת אי אפשר לחזור ללקוח';
  return '';
}

const isEmpty = (v) => v === undefined || v === null || v === '' || v === false || (Array.isArray(v) && !v.length);

// אילו שאלות מוצגות לפי מה שכבר נענה
export function visibleFields(form, values = {}) {
  const shown = new Set();
  return form.fields.filter((f) => {
    const ok = !f.showIf || (shown.has(f.showIf.field) && [values[f.showIf.field]].flat().includes(f.showIf.value));
    if (ok) shown.add(f.id);
    return ok;
  });
}

function checkValue(f, v) {
  switch (f.type) {
    case 'phone': return cleanPhone(v) ? { value: cleanPhone(v) } : { error: 'מספר הטלפון לא תקין' };
    case 'email': return cleanEmail(v) ? { value: cleanEmail(v) } : { error: 'כתובת המייל לא תקינה' };
    case 'radio':
    case 'select': return f.options.includes(v) ? { value: v } : { error: 'צריך לבחור מהרשימה' };
    case 'checks': {
      const picked = f.options.filter((o) => list(v).includes(o));
      return picked.length ? { value: picked } : { error: 'צריך לבחור מהרשימה' };
    }
    case 'number': return String(v).length <= 20 && Number.isFinite(Number(v)) ? { value: Number(v) } : { error: 'צריך מספר' };
    case 'rating': return [1, 2, 3, 4, 5].includes(Number(v)) ? { value: Number(v) } : { error: 'צריך לבחור 1 עד 5' };
    case 'date': return /^\d{4}-\d{2}-\d{2}$/.test(v) && !Number.isNaN(Date.parse(v)) ? { value: v } : { error: 'התאריך לא תקין' };
    case 'consent': return v === true ? { value: true } : { error: 'צריך לסמן כדי להמשיך' };
    case 'textarea': return { value: text(v, LIMITS.answer) };
    default: return { value: line(v, 300) };
  }
}

// בדיקת התשובות מול הטופס השמור. השאלה נשמרת עם התשובה – גם אם הטופס ישתנה אחר כך
export function checkAnswers(form, values = {}) {
  const errors = {};
  const answers = [];
  for (const f of visibleFields(form, values)) {
    if (f.type === 'heading') continue;
    const raw = typeof values[f.id] === 'string' ? values[f.id].trim() : values[f.id];
    if (isEmpty(raw)) {
      if (f.required) errors[f.id] = f.type === 'consent' ? 'צריך לסמן כדי להמשיך' : 'שדה חובה';
      continue;
    }
    const { value, error } = checkValue(f, raw);
    if (error) errors[f.id] = error;
    else if (!isEmpty(value)) answers.push({ id: f.id, type: f.type, label: f.label, value });
  }
  return { errors, answers };
}

// ---------- ליד ----------
export const cleanTags = (v) => [...new Set(list(v).map((t) => line(t, 30)).filter(Boolean))].slice(0, LIMITS.tags);

export function safeLead(l = {}) {
  return {
    id: String(l.id || ''),
    no: Number(l.no) || 0, // המספר בתור
    formId: String(l.formId || ''),
    formTitle: line(l.formTitle, 120),
    name: line(l.name, 120),
    phone: String(l.phone || ''),
    email: String(l.email || ''),
    source: line(l.source, 40),
    status: String(l.status || 'new'),
    assignee: String(l.assignee || ''),
    value: Math.max(0, Math.min(1e9, Number(l.value) || 0)),
    tags: cleanTags(l.tags),
    followUp: l.followUp?.at ? { at: Number(l.followUp.at), text: line(l.followUp.text, 200) } : null,
    answers: list(l.answers),
    log: list(l.log),
    earlier: Number(l.earlier) || 0, // כמה פניות קודמות היו מאותו טלפון
    createdAt: Number(l.createdAt) || 0,
    updatedAt: Number(l.updatedAt) || 0,
    closedAt: Number(l.closedAt) || 0,
  };
}

// לרשימה: בלי התשובות והיומן (הם נטענים כשפותחים ליד)
export function leadRow(l) {
  const { answers, log, ...row } = safeLead(l);
  return row;
}

export const cleanSource = (v) => line(v, 40).replace(/[^\p{L}\p{N} _.-]/gu, '');

export function safeSettings(s = {}) {
  const stages = list(s.stages)
    .filter((x) => x && idOk(x.id))
    .map((x) => ({ id: String(x.id), name: line(x.name, 30), kind: STAGE_KINDS.includes(x.kind) ? x.kind : 'open' }))
    .filter((x, i, all) => x.name && all.findIndex((y) => y.id === x.id) === i)
    .slice(0, LIMITS.stages);
  const templates = list(s.templates ?? DEFAULT_TEMPLATES)
    .map((t, i) => ({ id: idOk(t?.id) ? String(t.id) : `t${i}`, name: line(t?.name, 40), text: text(t?.text, 1000) }))
    .filter((t) => t.name && t.text)
    .slice(0, LIMITS.templates);
  return {
    appName: line(s.appName, 40) || 'לידים וטפסים',
    business: line(s.business, 80), // השם שהלקוחות רואים בראש הטופס
    stages: stages[0]?.id === 'new' && stages.length > 1 ? stages : DEFAULT_STAGES.map((x) => ({ ...x })),
    templates,
  };
}
