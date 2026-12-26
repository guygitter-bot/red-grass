// צבעים, גופן וכיוון כתיבה – נגזרים מהנתונים של הסיפור.
import {getInputProps} from 'remotion';
import raw from './data/video.json';
import {SKINS} from './skins/skins';
import type {Skin} from './skins/skins';
import type {VideoData} from './types';

// getInputProps – כדי לנסות סגנון אחר על אותו סרטון (scripts/style_sheet.mjs)
export const DATA = {...raw, ...getInputProps()} as unknown as VideoData;
// סגנון מראה (video-studio/skins). בלי `style` – המראה הקבוע של העמוד
export const SKIN: Skin | null = DATA.style ? SKINS[DATA.style] : null;
export const RTL = DATA.lang === 'he';
export const DIR: 'rtl' | 'ltr' = RTL ? 'rtl' : 'ltr';
// סרטון לאורך (טיק-טוק / רילס / שורטס): 1080×1920
export const V = DATA.height > DATA.width;
export const FONT = "'Rubik', 'Heebo', 'Arial', sans-serif";

export const INK: string = SKIN?.c[1] ?? '#F5F2EC';
export const MUTED: string = SKIN?.c[2] ?? '#A9A39A';
export const rgba = (hex: string, a: number) => {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
export const BG: string = SKIN?.c[0] ?? '#0A0908';
export const LINE = SKIN ? rgba(INK, 0.22) : 'rgba(255,255,255,0.14)';
export const ACCENT: string = SKIN?.c[3] || DATA.accent || '#DA291C';
export const GOLD = SKIN ? ACCENT : '#F2C14E';


// בעברית: טווחים ושעות ("1958–68", "15:04") נשארים משמאל לימין בתוך משפט מימין לשמאל
export const iso = (s: string) => (RTL ? s.replace(/\d+(?:\s?[–\-+:'′.]\s?\d+)+/g, (m) => `⁦${m}⁩`) : s);
// גודל לפי הכיוון: [רוחב, לאורך]
export const sz = (wide: number, tall: number) => (V ? tall : wide);
