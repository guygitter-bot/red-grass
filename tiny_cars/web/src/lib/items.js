// ההפתעות שעל המסלול והמתנות שמקבלים על כוכבים. כאן רק הכללים; הציור ב-three/items.js.
//
// על המסלול: good = כדאי לאכול, bad = כדאי לעקוף, gift = קופסה שנכנסת לכפתור המתנה.
// מתנות (GIFTS): מה שיכול להיות בקופסה או להגיע אחרי GIFT_STARS כוכבים. rude = פועל על היריבים.
export const GIFT_STARS = 12;
export const MAX_GIFTS = 2;

export const ITEMS = {
  chili: { name: 'פלפל חריף', tell: 'טורבו!', good: true },
  donut: { name: 'סופגנייה', tell: 'ענק!', good: true },
  bubble: { name: 'בועה', tell: 'מוגנים!', good: true },
  magnet: { name: 'מגנט', tell: 'מגנט כוכבים!', good: true },
  lemon: { name: 'לימון', tell: 'חמוץ! התכווצת', good: false },
  peel: { name: 'קליפת בננה', tell: 'החלקה!', good: false },
  box: { name: 'קופסת הפתעה', good: true },
  heart: { name: 'לב', tell: 'עוד לב!', good: true },
  zap: { name: 'ברק', tell: 'ברק על מי שלפניך!', rude: true },
  ink: { name: 'דיו', tell: 'דיו על מי שלפניך!', rude: true },
};

// כמה שניות נמשכת כל השפעה
export const TIME = { turbo: 2.4, giant: 6, bubble: 8, magnet: 8, tiny: 4, flip: 1.1, ink: 4 };
export const EFFECTS = Object.keys(TIME);

/** ההשפעות הפעילות כמספר אחד (לשליחה ליריבים) ובחזרה */
export const packFx = (fx) => EFFECTS.reduce((n, k, i) => n + (fx[k] > 0 ? 2 ** i : 0), 0);
export const hasFx = (bits, k) => Boolean(Math.floor(bits / 2 ** EFFECTS.indexOf(k)) % 2);

// לבד: רק דברים טובים. במרוץ: מי שמאחור מקבל דברים חזקים יותר, מי שמוביל – הגנה
const SOLO = ['chili', 'chili', 'donut', 'bubble', 'magnet', 'heart'];
const FIRST = ['bubble', 'bubble', 'peel', 'peel', 'magnet', 'chili'];
const MIDDLE = ['chili', 'chili', 'donut', 'peel', 'ink', 'zap', 'bubble'];
const LAST = ['chili', 'chili', 'chili', 'donut', 'zap', 'ink', 'zap'];

/** rank: 0 = ראשון, 1 = אחרון */
export function pickGift(random, { race = false, rank = 0, lives = 5, full = 5 } = {}) {
  let bag = SOLO;
  if (race) bag = rank <= 0.01 ? FIRST : rank < 0.99 ? MIDDLE : LAST;
  if (!race && lives >= full) bag = bag.filter((k) => k !== 'heart');
  return bag[Math.floor(random * bag.length) % bag.length];
}
