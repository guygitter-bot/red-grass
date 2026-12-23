// מבחן 26.12 – יחידה 1 (JET 2): כל החומר מהמכתב להורים, וכל סוגי השאלות שלו.
// כל סוגי התרגול כאן מתחילים ב-"j2-" – כך ההתקדמות, הציונים והניהול נפרדים מהמבחן הקודם
import { choicesFor, sentenceChoicesFor, nextOrder, shuffle } from './match.js';

// אין אימוג'י טוב ללוח ולקלמר – ציור קטן משלנו
const BOARD = '<svg viewBox="0 0 64 64" width="1em" height="1em"><rect x="4" y="10" width="56" height="38" rx="3" fill="#92400e"/><rect x="8" y="14" width="48" height="30" fill="#166534"/><text x="32" y="35" font-size="14" text-anchor="middle" fill="#fff" font-family="sans-serif">ABC</text><rect x="16" y="48" width="4" height="12" fill="#92400e"/><rect x="44" y="48" width="4" height="12" fill="#92400e"/></svg>';
const PENCIL_CASE = '<svg viewBox="0 0 64 64" width="1em" height="1em"><rect x="6" y="22" width="52" height="24" rx="10" fill="#2563eb"/><path d="M12 30 H52" stroke="#fde047" stroke-width="3" stroke-dasharray="3 2"/><rect x="40" y="27" width="8" height="6" rx="2" fill="#e5e7eb"/><path d="M20 22 L28 6 L32 8 L26 22 Z" fill="#f59e0b"/></svg>';

// סעיף 2: אוצר המילים (הטבלה מהמכתב). alt = מה שהמיקרופון עלול לשמוע במקום
export const J2_WORDS = [
  { en: 'music', he: 'מוזיקה', pic: '🎵' },
  { en: 'favorite', he: 'אהוב', pic: '❤️', alt: ['favourite'] },
  { en: 'school', he: 'בית ספר', pic: '🏫' },
  { en: 'lunch', he: 'ארוחת צהריים', pic: '🍱' },
  { en: 'see', he: 'לראות', pic: '👀', alt: ['sea', 'c'] },
  { en: 'meet', he: 'לפגוש', pic: '🤝', alt: ['meat'] },
  { en: 'learn', he: 'ללמוד', pic: '📚' },
  { en: 'pet', he: 'חיית מחמד', pic: '🐹', alt: ['pat', 'pets'] },
  { en: 'nice', he: 'נחמד', pic: '😊' },
  { en: 'art', he: 'אומנות', pic: '🎨', alt: ['are', 'heart', 'arts'] },
  { en: 'fly', he: 'לעוף', pic: '🕊️', alt: ['flight', 'fry'] },
  { en: 'lesson', he: 'שיעור', pic: '📝', alt: ['lessen', 'lessons'] },
  { en: 'town', he: 'עיירה', pic: '🏘️', alt: ['down', 'tom'] },
  { en: 'board', he: 'לוח', pic: BOARD, alt: ['bored', 'bord'] },
  { en: 'friend', he: 'חבר', pic: '🧑‍🤝‍🧑', alt: ['friends'] },
  { en: 'food', he: 'אוכל', pic: '🍔' },
  { en: 'computer', he: 'מחשב', pic: '💻' },
  { en: 'chair', he: 'כיסא', pic: '🪑', alt: ['share', 'cher'] },
  { en: 'pencil', he: 'עיפרון', pic: '✏️' },
  { en: 'talk', he: 'לדבר', pic: '🗣️', alt: ['tok', 'talks'] },
  { en: 'teacher', he: 'מורה', pic: '🧑‍🏫' },
  { en: 'address', he: 'כתובת', pic: '📬' },
  { en: 'brother', he: 'אח', pic: '👦' },
  { en: 'sister', he: 'אחות', pic: '👧' },
  { en: 'I live in', he: 'אני גר ב...', pic: '🏠', alt: ['i leave in', 'i lived in'] },
  { en: 'street', he: 'רחוב', pic: '🛣️' },
  { en: 'math', he: 'חשבון', pic: '🔢', alt: ['maths', 'mass', 'mat'] },
  { en: 'How old are you?', he: 'בן כמה אתה?', pic: '🎂' },
  { en: 'pencil case', he: 'קלמר', pic: PENCIL_CASE, alt: ['pencilcase', 'pencil cases'] },
  { en: 'sport', he: 'ספורט', pic: '⚽', alt: ['sports'] },
];

// מילים שאפשר לצייר בבירור (לסעיף מחסן המילים)
export const J2_PIC_WORDS = J2_WORDS.filter((w) => !['favorite', 'see', 'meet', 'learn', 'nice', 'lesson', 'talk', 'address', 'I live in', 'How old are you?'].includes(w.en));

// סעיף 1: האזנה – באיזה צירוף אותיות המילה? (רק תמונה + קול, בלי לכתוב את המילה)
export const DIGRAPHS = ['sh', 'ph', 'ch', 'th'];
export const DIGRAPH_WORDS = [
  { en: 'shop', pic: '🏪', d: 'sh' }, { en: 'ship', pic: '🚢', d: 'sh' }, { en: 'fish', pic: '🐟', d: 'sh' },
  { en: 'sheep', pic: '🐑', d: 'sh' }, { en: 'shell', pic: '🐚', d: 'sh' }, { en: 'shoe', pic: '👟', d: 'sh' },
  { en: 'phone', pic: '📱', d: 'ph' }, { en: 'photo', pic: '📷', d: 'ph' }, { en: 'elephant', pic: '🐘', d: 'ph' },
  { en: 'dolphin', pic: '🐬', d: 'ph' }, { en: 'alphabet', pic: '🔤', d: 'ph' },
  { en: 'chocolate', pic: '🍫', d: 'ch' }, { en: 'chair', pic: '🪑', d: 'ch' }, { en: 'cheese', pic: '🧀', d: 'ch' },
  { en: 'chicken', pic: '🐔', d: 'ch' }, { en: 'cherry', pic: '🍒', d: 'ch' }, { en: 'lunch', pic: '🍱', d: 'ch' },
  { en: 'birthday', pic: '🎂', d: 'th' }, { en: 'three', pic: '3️⃣', d: 'th' }, { en: 'thumb', pic: '👍', d: 'th' },
  { en: 'mouth', pic: '👄', d: 'th' }, { en: 'tooth', pic: '🦷', d: 'th' }, { en: 'bath', pic: '🛁', d: 'th' },
];

// סעיף 4: קוראים משפט ובוחרים תמונה
export const J2_PIC_SENTENCES = [
  { en: 'I live in Blue Street.', pic: ['🏠', '🟦'] },
  { en: 'I live in Red Street.', pic: ['🏠', '🟥'] },
  { en: 'I live in a small town.', pic: ['🏘️'] },
  { en: 'I have a pet.', pic: ['🐹'] },
  { en: 'I have a brother.', pic: ['👦'] },
  { en: 'I have a sister.', pic: ['👧'] },
  { en: 'I have two brothers.', pic: ['👦', '👦'] },
  { en: 'I have a brother and a sister.', pic: ['👦', '👧'] },
  { en: 'I am 9 years old.', pic: ['🎂', '9️⃣'] },
  { en: 'I am 10 years old.', pic: ['🎂', '🔟'] },
  { en: 'My favorite lesson is Music.', pic: ['❤️', '🎵'] },
  { en: 'My favorite lesson is Art.', pic: ['❤️', '🎨'] },
  { en: 'My favorite lesson is Math.', pic: ['❤️', '🔢'] },
  { en: 'My favorite sport is football.', pic: ['❤️', '⚽'] },
  { en: 'My favorite food is pizza.', pic: ['❤️', '🍕'] },
  { en: 'I eat lunch at school.', pic: ['🍱', '🏫'] },
  { en: 'I have a new computer.', pic: ['💻'] },
  { en: 'I talk to my friend.', pic: ['🗣️', '🧑‍🤝‍🧑'] },
];

// סעיף 5: שאלה ← תשובה
export const J2_QA = [
  { q: 'What is your name?', a: 'My name is Dan.' },
  { q: 'How old are you?', a: 'I am 9 years old.' },
  { q: 'Where do you live?', a: 'I live in Haifa.' },
  { q: 'What is your address?', a: 'My address is 5 Blue Street.' },
  { q: 'What grade are you in?', a: 'I am in grade 4.' },
  { q: 'What school do you go to?', a: 'I go to Rabin School.' },
  { q: 'How many sisters do you have?', a: 'I have two sisters.' },
  { q: 'Do you have a brother?', a: 'Yes, I have one brother.' },
  { q: 'What is your favorite lesson?', a: 'My favorite lesson is Math.' },
  { q: 'What is your favorite food?', a: 'My favorite food is pizza.' },
  { q: 'Do you have a pet?', a: 'Yes, I have a cat.' },
  { q: 'Who is your teacher?', a: 'My teacher is Ms. Cohen.' },
  { q: 'What is your favorite sport?', a: 'My favorite sport is football.' },
  { q: 'Who is your friend?', a: 'My friend is Noa.' },
];

// סעיף 6: תרגום משפטים לעברית
export const J2_SENTENCES = [
  { en: 'My favorite lesson is Math.', he: 'השיעור האהוב עליי הוא חשבון' },
  { en: 'My favorite lesson is Art.', he: 'השיעור האהוב עליי הוא אומנות' },
  { en: 'My favorite lesson is Music.', he: 'השיעור האהוב עליי הוא מוזיקה' },
  { en: 'My favorite food is pizza.', he: 'האוכל האהוב עליי הוא פיצה' },
  { en: 'My favorite sport is football.', he: 'הספורט האהוב עליי הוא כדורגל' },
  { en: 'I live in Haifa.', he: 'אני גר בחיפה' },
  { en: 'I live in a nice town.', he: 'אני גר בעיירה נחמדה' },
  { en: 'I have a pet.', he: 'יש לי חיית מחמד' },
  { en: 'I have a pencil case.', he: 'יש לי קלמר' },
  { en: 'I meet my friend.', he: 'אני פוגש את החבר שלי' },
  { en: 'I talk to my friend.', he: 'אני מדבר עם החבר שלי' },
  { en: 'I see the board.', he: 'אני רואה את הלוח' },
  { en: 'I learn at school.', he: 'אני לומד בבית הספר' },
  { en: 'I eat lunch at school.', he: 'אני אוכל ארוחת צהריים בבית הספר' },
  { en: 'My teacher is nice.', he: 'המורה שלי נחמדה' },
  { en: 'My sister is nice.', he: 'האחות שלי נחמדה' },
  { en: 'My brother has a computer.', he: 'לאח שלי יש מחשב' },
  { en: 'The pencil is on the chair.', he: 'העיפרון על הכיסא' },
  { en: 'How old are you?', he: 'בן כמה אתה?' },
  { en: 'Birds fly.', he: 'ציפורים עפות' },
];

// סעיף 7: טקסט קצר ושאלות עליו (התשובה הנכונה תמיד ראשונה ברשימה)
export const J2_READINGS = [
  {
    text: 'Hi, my name is Ofek.\nI am 10 years old.\nI live in Akko.\nI am in grade 4.\nI go to Rabin School.\nI have four sisters.\nMy favorite lesson is Sports.',
    questions: [
      { q: "What is the boy's name?", options: ['Ofek', 'Rabin', 'Akko'] },
      { q: 'How old is Ofek?', options: ['10', '4', '9'] },
      { q: 'Ofek lives in ____.', options: ['Akko', 'Haifa', 'Rabin'] },
      { q: 'Ofek is in grade ____.', options: ['4', '10', '3'] },
      { q: 'What school does Ofek go to?', options: ['Rabin School', 'Akko School', 'Herzl School'] },
      { q: 'Ofek has ____ sisters.', options: ['four', 'two', 'ten'] },
      { q: "What is Ofek's favorite lesson?", options: ['Sports', 'Math', 'Art'] },
    ],
  },
  {
    text: 'Hello! My name is Noa.\nI am 9 years old.\nI live in Haifa.\nI am in grade 4.\nI go to Herzl School.\nI have two brothers and one sister.\nMy favorite lesson is Art.',
    questions: [
      { q: "What is the girl's name?", options: ['Noa', 'Herzl', 'Haifa'] },
      { q: 'How old is Noa?', options: ['9', '4', '2'] },
      { q: 'Noa lives in ____.', options: ['Haifa', 'Akko', 'Herzl'] },
      { q: 'What school does Noa go to?', options: ['Herzl School', 'Haifa School', 'Rabin School'] },
      { q: 'Noa has ____ brothers.', options: ['two', 'one', 'four'] },
      { q: 'Noa has ____ sister.', options: ['one', 'two', 'four'] },
      { q: "What is Noa's favorite lesson?", options: ['Art', 'Music', 'Math'] },
    ],
  },
  {
    text: 'Hi, I am Tom.\nI am 10 years old.\nI live in Blue Street in Tel Aviv.\nI am in grade 5.\nI go to Ben Gurion School.\nI have one brother.\nI have a pet. It is a dog.\nMy favorite lesson is Music.',
    questions: [
      { q: "What is the boy's name?", options: ['Tom', 'Ben', 'Blue'] },
      { q: 'Tom lives in ____ Street.', options: ['Blue', 'Red', 'Tel Aviv'] },
      { q: 'Tom is in grade ____.', options: ['5', '10', '4'] },
      { q: 'What school does Tom go to?', options: ['Ben Gurion School', 'Blue School', 'Rabin School'] },
      { q: 'Tom has ____ brother.', options: ['one', 'two', 'ten'] },
      { q: "What is Tom's pet?", options: ['a dog', 'a cat', 'a fish'] },
      { q: "What is Tom's favorite lesson?", options: ['Music', 'Art', 'Sports'] },
    ],
  },
  {
    text: 'My name is Maya.\nI am 9 years old.\nI live in Kiryat Motzkin.\nI am in grade 4.\nI go to Nehama Rivlin School.\nI have three sisters and no brothers.\nMy favorite lesson is Math.',
    questions: [
      { q: "What is the girl's name?", options: ['Maya', 'Nehama', 'Rivlin'] },
      { q: 'How old is Maya?', options: ['9', '4', '3'] },
      { q: 'Maya lives in ____.', options: ['Kiryat Motzkin', 'Haifa', 'Akko'] },
      { q: 'Maya is in grade ____.', options: ['4', '9', '3'] },
      { q: 'Maya has ____ sisters.', options: ['three', 'four', 'no'] },
      { q: "What is Maya's favorite lesson?", options: ['Math', 'Art', 'Music'] },
    ],
  },
];

// סעיף 8: להשלים על עצמי – תרגול בלי ציון, נשמר רק בטלפון
export const J2_ME = [
  { id: 'name', before: 'My name is', after: '.' },
  { id: 'live', before: 'I live in', after: '.' },
  { id: 'school', before: 'I go to', after: 'School.' },
  { id: 'grade', before: 'I am in grade', after: '.' },
  { id: 'brothers', before: 'I have', after: 'brother(s)' },
  { id: 'sisters', before: 'and', after: 'sister(s).' },
];

export const J2_SECTIONS = [
  { mode: 'j2-digraph', icon: '🎧', title: 'Sh / Ph / Ch / Th', note: 'שומעים מילה ובוחרים את צירוף האותיות' },
  { mode: 'j2-bank', icon: '📦', title: 'מחסן מילים', note: 'מתאימים מילה מהמחסן לכל תמונה' },
  { mode: 'j2-picsent', icon: '🧩', title: 'משפט ותמונה', note: 'קוראים משפט ובוחרים תמונה' },
  { mode: 'j2-qa', icon: '❓', title: 'שאלה ותשובה', note: 'מתאימים תשובה לשאלה' },
  { mode: 'j2-translate', icon: '📖', title: 'תרגום משפטים', note: 'בוחרים את התרגום לעברית' },
  { mode: 'j2-reading', icon: '📄', title: 'טקסט קצר', note: 'קוראים ועונים על שאלות' },
];

// כל סוגי התרגול של המבחן הזה (גם השרת וגם הניהול צריכים להכיר אותם – יש בדיקה)
export const J2_MODES = ['j2-words', ...J2_SECTIONS.map((s) => s.mode), 'j2-exam', 'j2-game'];

export const J2_TITLES = {
  'j2-words': 'פירוש מילים', 'j2-exam': 'מבחן לדוגמה', 'j2-game': 'משחק העיר',
  ...Object.fromEntries(J2_SECTIONS.map((s) => [s.mode, s.title])),
};

export const J2_LINKS = [
  'https://wordwall.net/he/resource/9705002/jet-2-unit-1',
  'https://wordwall.net/he/resource/37690984/english/jet-2-unit-1',
  'https://wordwall.net/he/resource/27255426/jet-2-unit-1',
  'https://wordwall.net/he/resource/32384533/unit-1-jet-2',
];

const pick = (list, n, rand) => shuffle(list, rand).slice(0, n);

// תמונות שגויות שדומות למשפט (אותו חלק בתמונה)
function picOptions(item, rand) {
  const others = shuffle(J2_PIC_SENTENCES.filter((s) => s.pic.join('') !== item.pic.join('')), rand)
    .sort((a, b) => b.pic.filter((p) => item.pic.includes(p)).length - a.pic.filter((p) => item.pic.includes(p)).length);
  return shuffle([item, ...others.slice(0, 3)], rand).map((s) => s.pic.join(''));
}

export function buildJ2(mode, { learned = {}, rand = Math.random, count } = {}) {
  switch (mode) {
    case 'j2-words':
      return (count ? pick(J2_WORDS, count, rand) : nextOrder(J2_WORDS, learned, rand)).map((w) => ({
        key: w.en, text: w.en, mic: w, ask: 'מה פירוש המילה?', options: choicesFor(w, J2_WORDS, rand), answer: w.he, style: 'he', reward: w.pic,
      }));
    case 'j2-digraph':
      return pick(DIGRAPH_WORDS, count || 20, rand).map((w) => ({
        key: w.en, pic: w.pic, speak: w.en, hear: w.en, ask: 'איזה צירוף אותיות שמעת במילה?',
        options: DIGRAPHS, answer: w.d, style: 'letter', reveal: w.en,
      }));
    case 'j2-bank': {
      // מחסן של 5 מילים, וכל תמונה מקבלת מילה ממנו (המחסן נשאר באותו סדר)
      const words = pick(J2_PIC_WORDS, count ? Math.ceil(count / 5) * 5 : 20, rand);
      const out = [];
      for (let i = 0; i < words.length; i += 5) {
        const group = words.slice(i, i + 5);
        const bank = shuffle(group.map((w) => w.en), rand);
        for (const w of shuffle(group, rand)) out.push({ key: w.en, pic: w.pic, ask: 'איזו מילה מהמחסן מתאימה לתמונה?', options: bank, answer: w.en, style: 'en', reveal: w.he });
      }
      return count ? out.slice(0, count) : out;
    }
    case 'j2-picsent':
      return pick(J2_PIC_SENTENCES, count || J2_PIC_SENTENCES.length, rand).map((s) => ({
        key: s.en, text: s.en, textClass: 'sentence', hear: s.en, ask: 'איזו תמונה מתאימה למשפט?',
        options: picOptions(s, rand), answer: s.pic.join(''), style: 'pic',
      }));
    case 'j2-qa':
      return pick(J2_QA, count || J2_QA.length, rand).map((x) => ({
        key: x.q, text: x.q, textClass: 'sentence', hear: x.q, ask: 'מה התשובה המתאימה?',
        options: shuffle([x.a, ...pick(J2_QA.filter((o) => o.a !== x.a), 3, rand).map((o) => o.a)], rand), answer: x.a, style: 'en small',
      }));
    case 'j2-translate':
      return pick(J2_SENTENCES, count || J2_SENTENCES.length, rand).map((s) => ({
        key: s.en, text: s.en, textClass: 'sentence', hear: s.en, ask: 'מה פירוש המשפט?',
        options: sentenceChoicesFor(s, J2_SENTENCES, rand), answer: s.he, style: 'he',
      }));
    case 'j2-reading': {
      // בסיבוב רגיל: כל הטקסטים; במבחן לדוגמה: טקסט אחד
      const texts = count ? pick(J2_READINGS, 1, rand) : shuffle(J2_READINGS, rand);
      const out = texts.flatMap((t) => t.questions.map((x) => ({
        key: x.q, text: t.text, textClass: 'passage', askEn: x.q, ask: x.q,
        options: shuffle(x.options, rand), answer: x.options[0], style: 'en small',
      })));
      return count ? out.slice(0, count) : out;
    }
    case 'j2-exam':
    case 'j2-game':
      // מבחן לדוגמה: מכל סעיף 4 שאלות (במשחק העיר 2), לפי הסדר של המבחן האמיתי
      return ['j2-digraph', 'j2-words', 'j2-bank', 'j2-picsent', 'j2-qa', 'j2-translate', 'j2-reading']
        .flatMap((m) => buildJ2(m, { rand, count: mode === 'j2-game' ? 2 : 4 }).map((q) => ({ ...q, section: m })));
    default:
      return [];
  }
}
