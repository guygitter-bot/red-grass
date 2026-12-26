// צבעים, גופן, כיוון כתיבה וכלי עזר לטקסט – הכול נגזר מהנתונים של המשחק.
import {getInputProps} from 'remotion';
import raw from './data/video.json';
import {SKINS} from './skins/skins';
import type {Skin} from './skins/skins';
import type {Side, VideoData} from './types';

// getInputProps – כדי לנסות סגנון אחר על אותו סרטון (scripts/style_sheet.mjs)
export const DATA = {...raw, ...getInputProps()} as unknown as VideoData;
// סגנון מראה (video-studio/skins). בלי `style` – המראה הקבוע של העמוד
export const SKIN: Skin | null = DATA.style ? SKINS[DATA.style] : null;
export const RTL = DATA.lang === 'he';
export const DIR: 'rtl' | 'ltr' = RTL ? 'rtl' : 'ltr';
// סרטון לאורך (טיק-טוק / רילס): 1080×1920
export const V = DATA.height > DATA.width;
export const FONT = "'Rubik', 'Heebo', 'Arial', sans-serif";

export const INK: string = SKIN?.c[1] ?? '#F4F5F7';
export const MUTED: string = SKIN?.c[2] ?? '#9AA3B2';
export const rgba = (hex: string, a: number) => {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};
export const BG: string = SKIN?.c[0] ?? '#07090D';
export const PANEL = SKIN ? rgba(BG, 0.86) : 'rgba(14,18,26,0.82)';
export const LINE = SKIN ? rgba(INK, 0.22) : 'rgba(255,255,255,0.12)';

// צבע קבוצה שלא נבלע ברקע הכהה
const lum = (hex: string) => {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  const c = [(n >> 16) & 255, (n >> 8) & 255, n & 255].map((v) => {
    const s = v / 255;
    return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4;
  });
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
};
// על רקע בהיר – הפוך: קבוצה בצבע בהיר מקבלת אפור כהה
const light = lum(BG) > 0.35;
const far = (hex: string) => {
  const p = (c: string) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
  return Math.hypot(...p(hex).map((v, i) => v - p(BG)[i]));
};
const visible = (hex: string) => (SKIN && hex.length === 7 && far(hex) < 90 ? INK : light ? (lum(hex) > 0.5 ? '#3a4150' : hex) : lum(hex) < 0.05 ? '#D9DDE4' : hex);

export const TEAM_COLOR: Record<Side, string> = {home: visible(DATA.home.color), away: visible(DATA.away.color)};
// אם לשתי הקבוצות צבע דומה – הקבוצה היריבה מקבלת אפור בהיר
if (Math.abs(lum(TEAM_COLOR.home) - lum(TEAM_COLOR.away)) < 0.03) {
  TEAM_COLOR[DATA.focus === 'home' ? 'away' : 'home'] = light ? '#3a4150' : '#D9DDE4';
}
export const ACCENT: string = SKIN?.c[3] || TEAM_COLOR[DATA.focus];


// בעברית: טווחים ותוצאות ("2–1", "1992–93", "90+3") נשארים משמאל לימין בתוך משפט מימין לשמאל
export const iso = (s: string) => (RTL ? s.replace(/\d+(?:\s?[–\-+:'′]\s?\d+)+/g, (m) => `⁦${m}⁩`) : s);
