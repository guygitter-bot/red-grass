// צבעים, גופן וכיוון כתיבה – נגזרים מהנתונים של הסיפור.
import raw from './data/video.json';
import type {VideoData} from './types';

export const DATA = raw as unknown as VideoData;
export const RTL = DATA.lang === 'he';
export const DIR: 'rtl' | 'ltr' = RTL ? 'rtl' : 'ltr';
// סרטון לאורך (טיק-טוק / רילס / שורטס): 1080×1920
export const V = DATA.height > DATA.width;
export const FONT = "'Rubik', 'Heebo', 'Arial', sans-serif";

export const INK = '#F5F2EC';
export const MUTED = '#A9A39A';
export const BG = '#0A0908';
export const LINE = 'rgba(255,255,255,0.14)';
export const ACCENT = DATA.accent || '#DA291C';
export const GOLD = '#F2C14E';

export const rgba = (hex: string, a: number) => {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

// בעברית: טווחים ושעות ("1958–68", "15:04") נשארים משמאל לימין בתוך משפט מימין לשמאל
export const iso = (s: string) => (RTL ? s.replace(/\d+(?:\s?[–\-+:'′.]\s?\d+)+/g, (m) => `⁦${m}⁩`) : s);
// גודל לפי הכיוון: [רוחב, לאורך]
export const sz = (wide: number, tall: number) => (V ? tall : wide);
