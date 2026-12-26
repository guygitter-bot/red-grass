// מבנה הנתונים ש-scripts/build.py כותב ל-src/data/video.json (שפה אחת לכל קובץ – הטקסטים כבר מתורגמים).

export type Side = 'home' | 'away';

export type Team = {
  name: string;
  short: string; // קיצור של 3 אותיות לפס התוצאה
  color: string;
  crest: string | null; // נתיב תמונה ב-public, או null → עיגול עם הקיצור
};

export type Goal = {min: string; side: Side; who: string; note?: string};
export type MatchEvent = {min: number; side: Side; kind: 'goal' | 'yellow' | 'red' | 'sub' | 'var'; who: string};
export type StatRow = {label: string; home: number; away: number; unit?: string};
export type TableRow = {pos: number; team: string; played?: number; pts: number; focus?: boolean; photo?: string | null}; // photo: תמונה עגולה קטנה (מאמן / שחקן)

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

type Base = {fx?: Fx[]; from: number; dur: number; chapter: string; bg: string | null; dim?: number};

export type Scene = Base &
  (
    | {type: 'opener'; kicker?: string}
    | {type: 'hook'; photo?: string | null; kicker?: string; title: string; sub?: string}
    | {type: 'scoreline'; title?: string; goals: Goal[]}
    | {type: 'timeline'; title?: string; events: MatchEvent[]; length?: number}
    | {type: 'stats'; title?: string; rows: StatRow[]}
    | {type: 'player'; photo: string | null; side?: Side; name: string; role?: string; rating?: number; facts: string[]}
    | {type: 'moment'; photo: string | null; min?: string; title: string; text?: string}
    | {type: 'quote'; photo: string | null; who: string; role?: string; text: string}
    | {type: 'table'; title?: string; rows: TableRow[]}
    | {type: 'takeaways'; title?: string; items: string[]}
    | {type: 'next'; title?: string; opponent: string; short?: string; crest: string | null; date: string; competition?: string; venue?: string}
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
  focus: Side; // הקבוצה שהסרטון עוקב אחריה – צבע ההדגשה
  home: Team;
  away: Team;
  score: [number, number] | null; // null = סרטון שאינו משחק (השוואה, שחקן) – בלי פס תוצאה
  competition: string;
  date: string;
  venue: string;
  brand: string; // שורת חתימה קטנה בפינה
  ui: Record<string, string>; // מילים קבועות בממשק (מהשפה)
  scenes: Scene[];
  subs: Sub[];
  chapters: Chapter[];
};
