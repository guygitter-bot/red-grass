// מבנה הנתונים של אתר הדילים – זהה ב-api/model.js וב-web/src/lib/model.js (בדיקה מוודאת).
// כל רשומה עוברת safe* בשמירה ובקריאה: שדה חסר (רשומה ישנה) מקבל ברירת מחדל, ושום דבר לא נשבר.

export const LIMITS = { title: 120, text: 1500, short: 60, url: 800, deals: 3000, coupons: 300, categories: 60, banners: 12 };

// הקטגוריות שהאתר מתחיל איתן (המנהל משנה, מוסיף, מסדר ומסתיר)
export const DEFAULT_CATEGORIES = [
  { id: 'home', name: 'לבית', emoji: '🏠' },
  { id: 'kitchen', name: 'מטבח וקפה', emoji: '☕' },
  { id: 'tech', name: 'טכנולוגיה', emoji: '📱' },
  { id: 'audio', name: 'אוזניות ורמקולים', emoji: '🎧' },
  { id: 'fashion', name: 'אופנה', emoji: '👕' },
  { id: 'shoes', name: 'נעליים', emoji: '👟' },
  { id: 'beauty', name: 'טיפוח ויופי', emoji: '💄' },
  { id: 'kids', name: 'ילדים', emoji: '🧸' },
  { id: 'pets', name: 'חיות מחמד', emoji: '🐾' },
  { id: 'car', name: 'לרכב', emoji: '🚗' },
  { id: 'tools', name: 'כלי עבודה וגינה', emoji: '🔧' },
  { id: 'sport', name: 'ספורט וטיולים', emoji: '⛺' },
];

export const DEFAULT_SETTINGS = {
  siteName: 'Roni’s Wishlist',
  tagline: 'קישורים לאלי אקספרס – הדברים שאני באמת אוהבת',
  telegram: '',
  whatsapp: '',
  about: '',
  notice: '',
};

const str = (v, max) => (typeof v === 'string' ? v.replace(/\s+/g, ' ').trim().slice(0, max) : '');
const text = (v, max) => (typeof v === 'string' ? v.replace(/\r/g, '').trim().slice(0, max) : '');
const num = (v) => {
  const n = typeof v === 'string' ? Number(v.replace(/[^\d.]/g, '')) : Number(v);
  return Number.isFinite(n) && n > 0 && n < 1e7 ? Math.round(n * 100) / 100 : 0;
};
const time = (v) => (Number.isFinite(v) && v > 0 ? v : 0);

export const isId = (v) => typeof v === 'string' && /^[a-z0-9-]{2,40}$/.test(v);

// רק קישור https תקין (לחנות / לקישור השותפים)
export function safeUrl(v) {
  if (typeof v !== 'string' || v.length > LIMITS.url) return '';
  try {
    const u = new URL(v.trim());
    return u.protocol === 'https:' && u.hostname.includes('.') ? u.href : '';
  } catch {
    return '';
  }
}

// אחוז ההנחה – תמיד מחושב מהמחירים, לא מוקלד
export function discountOf(price, was) {
  return price > 0 && was > price ? Math.round((1 - price / was) * 100) : 0;
}

export function safeDeal(d) {
  const price = num(d?.price);
  const was = num(d?.was);
  return {
    id: isId(d?.id) ? d.id : '',
    title: str(d?.title, LIMITS.title),
    text: text(d?.text, LIMITS.text),
    store: str(d?.store, LIMITS.short) || 'AliExpress',
    url: safeUrl(d?.url),
    affiliate: safeUrl(d?.affiliate),
    price,
    was: was > price ? was : 0,
    category: isId(d?.category) ? d.category : '',
    image: isId(d?.image) ? d.image : '',
    coupon: str(d?.coupon, 40),
    hot: Boolean(d?.hot),
    active: d?.active !== false,
    expires: time(d?.expires),
    createdAt: time(d?.createdAt),
    updatedAt: time(d?.updatedAt),
  };
}

export function safeCoupon(c) {
  return {
    id: isId(c?.id) ? c.id : '',
    store: str(c?.store, LIMITS.short) || 'AliExpress',
    code: str(c?.code, 40).replace(/\s/g, ''),
    title: str(c?.title, LIMITS.title),
    terms: text(c?.terms, 400),
    url: safeUrl(c?.url),
    active: c?.active !== false,
    expires: time(c?.expires),
    createdAt: time(c?.createdAt),
  };
}

export function safeCategory(c) {
  return {
    id: isId(c?.id) ? c.id : '',
    name: str(c?.name, 40),
    emoji: str(c?.emoji, 4),
    hidden: Boolean(c?.hidden),
  };
}

// באנר בדף הבית: כותרת + לאן הוא מוביל (קטגוריה או חיפוש)
export function safeBanner(b) {
  return {
    id: isId(b?.id) ? b.id : '',
    title: str(b?.title, 80),
    sub: str(b?.sub, 120),
    category: isId(b?.category) ? b.category : '',
    search: str(b?.search, 40),
  };
}

export function safeSettings(s) {
  return {
    siteName: str(s?.siteName, 30) || DEFAULT_SETTINGS.siteName,
    tagline: str(s?.tagline, 80) || DEFAULT_SETTINGS.tagline,
    telegram: safeUrl(s?.telegram),
    whatsapp: safeUrl(s?.whatsapp),
    about: text(s?.about, 2000),
    notice: str(s?.notice, 140),
  };
}

// דיל שמוצג לגולשים: פעיל, עם כותרת וקישור, ולא פג תוקף
export const isLive = (d, now) => d.active && d.title && (d.affiliate || d.url) && !(d.expires && d.expires < now);
export const couponLive = (c, now) => c.active && c.code && !(c.expires && c.expires < now);
