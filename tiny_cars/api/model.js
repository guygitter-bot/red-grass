// מה שהשרת והאפליקציה חייבים להסכים עליו (האפליקציה מייבאת את הקובץ הזה ישירות)
export const VERSION = 1; // להעלות בכל שינוי במסלולים או בפיזיקה: גרסאות שונות לא מתחרות יחד
export const MAX_PLAYERS = 4;
export const WORLD_IDS = ['garden', 'kitchen', 'kids', 'beach', 'snow'];
export const LEVELS = 5;
export const SEEDS = 12; // כמה מסלולי מרוץ שונים יש לכל עולם ושלב (הבדיקות עוברות על כולם)
export const COLOR_IDS = ['red', 'blue', 'yellow', 'green', 'pink', 'black'];
export const CODE_RE = /^[A-HJKMNP-Z2-9]{5}$/;
export const MAX_NAME = 12;

export const cleanName = (s) => String(s ?? '').replace(/[\u0000-\u001f\u200e\u200f\u202a-\u202e\u2066-\u2069]/g, '').replace(/\s+/g, ' ').trim().slice(0, MAX_NAME);

// במרוץ מהיר נפגשים אנשים שלא מכירים: במקום השם שהוקלד כל אחד מקבל כינוי מכאן
export const NICKS = ['נמר', 'ינשוף', 'דולפין', 'שועל', 'פנדה', 'צב טורבו', 'קנגורו', 'ארנב', 'קיפוד', 'תוכי', 'סוס ים', 'לטאה'];
