// מה שהשרת והאפליקציה חייבים להסכים עליו (האפליקציה מייבאת את הקובץ הזה ישירות)
export const VERSION = 2; // להעלות בכל שינוי במסלולים או בפיזיקה: גרסאות שונות לא מתחרות יחד
export const MAX_PLAYERS = 4;
export const WORLD_IDS = ['garden', 'kitchen', 'kids', 'beach', 'snow', 'candy', 'dino', 'space', 'reef', 'fair'];
export const LEVELS = 5;
export const SEEDS = 12; // כמה מסלולי מרוץ שונים יש לכל עולם ושלב (הבדיקות עוברות על כולם)
export const COLOR_IDS = ['red', 'blue', 'yellow', 'green', 'pink', 'black'];
export const CODE_RE = /^[A-HJKMNP-Z2-9]{5}$/;
export const MAX_NAME = 12;

export const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);

// במרוץ מהיר נפגשים אנשים שלא מכירים: במקום השם שהוקלד כל אחד מקבל כינוי מכאן
export const NICKS = ['נמר', 'ינשוף', 'דולפין', 'שועל', 'פנדה', 'צב טורבו', 'קנגורו', 'ארנב', 'קיפוד', 'תוכי', 'סוס ים', 'לטאה'];

// אליפות: כמה מרוצים (כל אחד בעולם אחר), ומי שניצח הכי הרבה פעמים הוא האלוף
export const CUPS = [0, 4, WORLD_IDS.length];
// השובל מאחורי המכונית, נפתח מהמתנות במסך הבית
export const TRAIL_IDS = ['none', 'gold', 'ice', 'lava', 'neon', 'candy', 'rainbow'];
// מתנות שפועלות על היריבים
export const RUDE = ['zap', 'ink', 'peel'];

/** הטבלה של האליפות: ניצחונות, ובשוויון – מי שאסף יותר כוכבים */
export const standings = (players) => [...players].sort((a, b) => b.wins - a.wins || b.stars - a.stars);
