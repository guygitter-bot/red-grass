// מבנה הנתונים ש-scripts/build.py כותב ל-src/data/video.json (שפה אחת לכל קובץ – הטקסטים כבר בשפה הנכונה).

// תנועת מצלמה על תמונה: זום פנימה / החוצה, או גלישה לצד
export type Move = 'in' | 'out' | 'left' | 'right' | 'up' | 'down';
// גוון: רגיל, או "ארכיון" (ספיה + גרעין) לסיפורים מהעבר
export type Tone = 'normal' | 'archive';

export type Point = {label: string; x: number; y: number}; // x, y בין 0 ל-1 על המסך / על תמונת הרקע
export type Name = {name: string; role?: string};
export type Year = {year: string; text: string};

// אפקט על סצנה (parts/fx.tsx). start / end – פריימים בתוך הסצנה; build.py מחשב אותם מ-at / until (מספר הכתובית)
export type Fx = {
  kind: 'slam' | 'circle' | 'cross' | 'arrow' | 'rewind';
  start: number;
  end?: number | null;
  text?: string; // slam
  x?: number; // 0–1 על המסך
  y?: number;
  r?: number; // circle / cross: חלק מהצלע הקצרה
  fromX?: number; // arrow: מאיפה יוצא החץ
  fromY?: number;
  color?: string;
};

type Base = {fx?: Fx[]; from: number; dur: number; chapter: string; bg: string | null; dim?: number; tone?: Tone; tag?: string; stamp?: string};

export type Scene = Base &
  (
    | {type: 'hook'; kicker?: string; title: string; sub?: string}
    | {type: 'shot'; photos: (string | null)[]; move?: Move; title?: string; text?: string}
    | {type: 'date'; date: string; time?: string; place?: string}
    | {type: 'map'; title?: string; points: Point[]; plane?: boolean}
    | {type: 'count'; value: number; prefix?: string; suffix?: string; label: string; sub?: string}
    | {type: 'names'; title?: string; names: Name[]; note?: string}
    | {type: 'quote'; text: string; who: string; role?: string; photo?: string | null}
    | {type: 'years'; title?: string; items: Year[]}
    | {type: 'question'; title: string; sub?: string}
  );

export type Sub = {from: number; to: number; text: string};
export type Chapter = {label: string; from: number; to: number};

export type VideoData = {
  style?: string | null; // סגנון מראה מ-video-studio/skins/skins.ts
  lang: 'he' | 'en';
  fps: number;
  width: number;
  height: number;
  total: number;
  audio: string | null;
  accent: string; // צבע ההדגשה (תגיות, פס פרקים)
  brand: string; // חתימה קטנה בפינה
  part?: string; // סדרה בהמשכים: "PART 2/5" – תגית קבועה לאורך כל החלק
  scenes: Scene[];
  subs: Sub[];
  chapters: Chapter[];
};
