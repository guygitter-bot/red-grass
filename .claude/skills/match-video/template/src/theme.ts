// צבעים, גופן, כיוון כתיבה וכלי עזר לטקסט – הכול נגזר מהנתונים של המשחק.
import raw from './data/video.json';
import type {Side, VideoData} from './types';

export const DATA = raw as unknown as VideoData;
export const RTL = DATA.lang === 'he';
export const DIR: 'rtl' | 'ltr' = RTL ? 'rtl' : 'ltr';
// סרטון לאורך (טיק-טוק / רילס): 1080×1920
export const V = DATA.height > DATA.width;
export const FONT = "'Rubik', 'Heebo', 'Arial', sans-serif";

export const INK = '#F4F5F7';
export const MUTED = '#9AA3B2';
export const BG = '#07090D';
export const PANEL = 'rgba(14,18,26,0.82)';
export const LINE = 'rgba(255,255,255,0.12)';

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
const visible = (hex: string) => (lum(hex) < 0.05 ? '#D9DDE4' : hex);

export const TEAM_COLOR: Record<Side, string> = {home: visible(DATA.home.color), away: visible(DATA.away.color)};
// אם לשתי הקבוצות צבע דומה – הקבוצה היריבה מקבלת אפור בהיר
if (Math.abs(lum(TEAM_COLOR.home) - lum(TEAM_COLOR.away)) < 0.03) {
  TEAM_COLOR[DATA.focus === 'home' ? 'away' : 'home'] = '#D9DDE4';
}
export const ACCENT = TEAM_COLOR[DATA.focus];

export const rgba = (hex: string, a: number) => {
  const h = hex.replace('#', '');
  const n = parseInt(h.length === 3 ? h.split('').map((c) => c + c).join('') : h, 16);
  return `rgba(${(n >> 16) & 255},${(n >> 8) & 255},${n & 255},${a})`;
};

// בעברית: טווחים ותוצאות ("2–1", "1992–93", "90+3") נשארים משמאל לימין בתוך משפט מימין לשמאל
export const iso = (s: string) => (RTL ? s.replace(/\d+(?:\s?[–\-+:'′]\s?\d+)+/g, (m) => `⁦${m}⁩`) : s);
