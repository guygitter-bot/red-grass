// 70 סגנונות מראה לסרטונים (שדה `style` ב-story.json / match.json). טהור – רק נתונים.
// c: [רקע, טקסט, טקסט משני, הדגשה]; הדגשה 0 = צבע העמוד. photo: עיבוד התמונה (bake.ts). back / over / top: שכבות ציור (Layers.tsx).
// font: גופן לכותרות (הטקסט הקטן והכתוביות תמיד Rubik). title: צורת האותיות. step: תנועה "קופצת" (כל n פריימים).
export type Skin = {
  he: string;
  g: 'draw' | 'print' | 'light' | 'retro' | 'clean' | 'craft' | 'cinema' | 'tech' | 'shape';
  c: [string, string, string, string | 0];
  photo?: [string, number?];
  back?: string[];
  over?: string[];
  top?: string[];
  font?: string;
  fs?: number; // הגדלה לגופנים צרים / קטנים
  title?: 'flat' | 'neon' | 'outline' | 'block' | 'split' | 'metal' | 'puffy' | 'halo';
  word?: 'ransom' | 'flap' | 'sticker' | 'bubble';
  step?: number;
};

const S = (he: string, g: Skin['g'], c: Skin['c'], r: Omit<Skin, 'he' | 'g' | 'c'> = {}): Skin => ({he, g, c, ...r});
const Y = '#FFD54A';

export const SKINS: Record<string, Skin> = {
  chalk: S('גיר', 'draw', ['#1f4a3b', '#f6f3e6', '#c5d6c9', Y], {photo: ['lines', 1], over: ['dust'], top: ['wood'], font: 'gveret-levin', fs: 1.25, title: 'halo'}),
  neon: S('ניאון', 'light', ['#0b0912', '#f3fbff', '#9fb6d6', 0], {photo: ['glow'], back: ['bricks'], over: ['bricks', 'tubes'], font: 'varela-round', title: 'neon'}),
  papercut: S('נייר חתוך', 'craft', ['#2a2350', '#fff3dc', '#c9bfe6', '#ffb45e'], {photo: ['poster', 5], over: ['hills', 'paper'], font: 'suez-one', title: 'block'}),
  blueprint: S('שרטוט', 'draw', ['#173a91', '#f2f7ff', '#a9c1f2', '#ffe27a'], {photo: ['lines', 1], back: ['grid'], over: ['grid', 'dims'], font: 'cousine', title: 'flat'}),
  luxury: S('יוקרה', 'clean', ['#120f0c', '#f4e9d2', '#b7a98d', '#d8b264'], {photo: ['duo'], top: ['doubleframe'], font: 'frank-ruhl-libre', title: 'halo'}),
  synthwave: S('סינתווייב', 'retro', ['#1b0b33', '#ffffff', '#c9a7ee', '#ff4fa3'], {photo: ['duo'], back: ['synth'], over: ['synth'], font: 'varela-round', title: 'neon'}),
  kraft: S('קראפט', 'craft', ['#c9a176', '#2f1c10', '#5b3d27', '#a3221c'], {photo: ['ink', 3], over: ['paper'], top: ['stitch'], font: 'rubik-distressed', title: 'halo'}),
  vhs: S('VHS', 'retro', ['#0a0a10', '#ffffff', '#b8bcc8', 0], {photo: ['rgb', 10], top: ['vhs', 'scan'], font: 'rubik-mono-one', fs: 0.86, title: 'split'}),
  lacquer: S('לכה וזהב', 'clean', ['#080707', '#ffe9b0', '#c2a25c', '#e8bd55'], {photo: ['duo'], over: ['medal', 'sparkle'], top: ['doubleframe'], font: 'suez-one', title: 'metal'}),
  terminal: S('טרמינל', 'tech', ['#070603', '#ffc23d', '#b98a2a', '#ffe39b'], {photo: ['ascii'], top: ['scan', 'cursor'], font: 'cousine', title: 'neon'}),
  retro70: S('רטרו', 'retro', ['#f4e3c1', '#4b2413', '#8a5a3c', '#d9541e'], {photo: ['poster', 4], back: ['rays'], over: ['stripes70'], font: 'suez-one', title: 'block'}),
  stencil: S('שבלונה', 'print', ['#3b3f43', '#ffffff', '#c3c8cc', '#ff8a1f'], {photo: ['thresh'], over: ['spray'], top: ['hazard'], font: 'rubik-spray-paint', title: 'flat'}),
  swiss: S('שוויצרי', 'clean', ['#ffffff', '#111111', '#5c5c5c', '#e30613'], {photo: ['gray'], over: ['swiss'], font: 'secular-one', title: 'flat'}),
  pixel: S('פיקסל ארט', 'retro', ['#141b3d', '#ffffff', '#a9b7f0', '#ffd93b'], {photo: ['pixel', 72], over: ['pixelland'], font: 'rubik-mono-one', fs: 0.84, title: 'halo', step: 4}),
  watercolor: S('צבעי מים', 'craft', ['#fdfaf3', '#273043', '#5f6b80', 0], {photo: ['water'], over: ['blots', 'paper'], font: 'gveret-levin', fs: 1.25, title: 'halo'}),
  popart: S('פופ ארט', 'print', ['#ffe033', '#111111', '#3c3c3c', '#e8252b'], {photo: ['half', 13], over: ['burst'], top: ['thick'], font: 'rubik-mono-one', fs: 0.86, title: 'block'}),
  glass: S('זכוכית', 'light', ['#17203f', '#ffffff', '#cfd8f5', '#7fe3ff'], {photo: ['soft'], back: ['aurora'], over: ['aurora', 'glasspane'], font: 'varela-round', title: 'halo'}),
  clay: S('פלסטלינה', 'shape', ['#ffd9bd', '#5a2a1e', '#8d5a47', '#1f9e94'], {photo: ['cut', 6], over: ['clay'], font: 'rubik-bubbles', title: 'puffy', step: 3}),
  doodle: S('שרבוט', 'draw', ['#fbfbf4', '#1f3fae', '#5b6cae', '#d6262e'], {photo: ['lines', 0], back: ['notebook'], over: ['notebook', 'doodles'], font: 'gveret-levin', title: 'halo', step: 4, fs: 1.25}),
  minimal: S('מינימליסטי', 'clean', ['#f5f0e6', '#1a1a1a', '#77716a', '#d8322a'], {photo: ['fade'], over: ['onecircle'], font: 'varela-round', title: 'flat'}),

  isometric: S('איזומטרי', 'shape', ['#22304f', '#ffffff', '#b4c3e6', 0], {photo: ['poster', 5], over: ['cubes'], font: 'secular-one', title: 'block'}),
  infographic: S('אינפוגרפיקה', 'clean', ['#0f1d33', '#ffffff', '#9fb4d4', '#38d0b5'], {photo: ['duo'], over: ['dotring'], font: 'secular-one', title: 'flat'}),
  generative: S('אמנות גנרטיבית', 'tech', ['#08090f', '#f5f7ff', '#97a0c0', 0], {photo: ['stipple'], over: ['field'], font: 'varela-round', title: 'halo'}),
  artdeco: S('ארט דקו', 'clean', ['#0c2b25', '#f7e8bd', '#b9a772', '#dcb65a'], {photo: ['duo'], top: ['deco'], font: 'frank-ruhl-libre', title: 'metal'}),
  bauhaus: S('באוהאוס', 'shape', ['#f2ead8', '#161616', '#5f594e', '#d8281e'], {photo: ['ink', 2], over: ['bauhaus'], font: 'secular-one', title: 'flat'}),
  bento: S('בנטו', 'clean', ['#e9ecf3', '#10131c', '#596074', 0], {photo: ['plain'], over: ['bento'], font: 'secular-one', title: 'halo'}),
  brutalist: S('ברוטליסטי', 'print', ['#d7ff3e', '#000000', '#2d3408', '#ff2e63'], {photo: ['thresh'], top: ['brutal'], font: 'rubik-mono-one', fs: 0.86, title: 'flat', step: 6}),
  glitch: S("גליץ'", 'tech', ['#08080c', '#ffffff', '#a8b0c4', '#00e5ff'], {photo: ['rgb', 18], over: ['glitch'], top: ['scan'], font: 'rubik-mono-one', fs: 0.84, title: 'split'}),
  graffiti: S('גרפיטי', 'print', ['#4a3030', '#ffffff', '#dbc7c0', '#ffe04a'], {photo: ['poster', 4], back: ['bricks'], over: ['bricks', 'spray', 'drips'], font: 'rubik-wet-paint', title: 'outline'}),
  inkbrush: S('דיו ומכחול', 'draw', ['#f6f1e4', '#14110f', '#6c655c', '#b3261e'], {photo: ['ink', 3], over: ['brush', 'paper'], font: 'gveret-levin', fs: 1.25, title: 'halo'}),
  stickman: S('דמויות מקל', 'draw', ['#ffffff', '#181818', '#666666', 0], {photo: ['lines', 0], over: ['stickmen'], font: 'gveret-levin', fs: 1.25, title: 'halo', step: 4}),
  ukiyoe: S('הדפס יפני', 'print', ['#efe2c2', '#16284a', '#55607a', '#c33a2a'], {photo: ['cut', 5], over: ['redsun', 'waves', 'paper'], font: 'suez-one', title: 'halo'}),
  stainedglass: S("ויטראז'", 'craft', ['#0d0b14', '#fff6dc', '#cbbfa6', '#ffcf4d'], {photo: ['glass'], top: ['leadframe'], font: 'frank-ruhl-libre', title: 'outline'}),
  whiteboard: S('וייטבורד', 'draw', ['#fcfdfe', '#1b1f27', '#6b7280', 0], {photo: ['lines', 0], over: ['marker'], top: ['boardframe'], font: 'gveret-levin', fs: 1.25, title: 'halo'}),
  vaporwave: S('וייפורווייב', 'retro', ['#3a1d6e', '#ffffff', '#d9c2ff', '#ff8ad4'], {photo: ['duo'], back: ['aurora'], over: ['windows', 'checker'], font: 'rubik-mono-one', title: 'split', fs: 0.86}),
  aurora: S('זוהר צפוני', 'light', ['#06121f', '#ffffff', '#b5cde0', '#6affc9'], {photo: ['soft'], back: ['aurora'], over: ['aurora', 'stars'], font: 'varela-round', title: 'halo'}),
  woodcut: S('חיתוך עץ', 'print', ['#efe5cf', '#17130f', '#5e564a', '#a82a1c'], {photo: ['engrave', 9], over: ['paper'], top: ['roughframe'], font: 'rubik-distressed', title: 'halo'}),
  kinetic: S('טיפוגרפיה קינטית', 'clean', ['#101010', '#ffffff', '#a5a5a5', 0], {photo: ['dark'], over: ['bigtype'], font: 'karantina', fs: 1.6, title: 'flat'}),
  lowpoly: S('לואו פולי', 'shape', ['#14253a', '#ffffff', '#b3c6dc', 0], {photo: ['tri'], over: ['facets'], font: 'secular-one', title: 'halo'}),
  splitflap: S('לוח המראות', 'tech', ['#121314', '#f5f1e3', '#a39f92', Y], {photo: ['gray'], over: ['flaps'], font: 'cousine', title: 'flat', word: 'flap'}),
  newsflash: S('מבזק חדשות', 'clean', ['#0a1c3f', '#ffffff', '#b8c7e6', '#e02020'], {photo: ['plain'], over: ['newsbars'], font: 'secular-one', title: 'block'}),
  exploded: S('מבט מפורק', 'tech', ['#e7ebee', '#17212b', '#5d6b78', '#ff6a2b'], {photo: ['fade'], over: ['layers', 'dims'], font: 'cousine', title: 'halo'}),
  magazine: S('מגזין', 'clean', ['#f7f4ef', '#141414', '#6a655e', 0], {photo: ['warm'], top: ['magazine'], font: 'frank-ruhl-libre', title: 'halo'}),
  stickers: S('מדבקות', 'craft', ['#7ccbe8', '#1b2340', '#3b4a72', '#ff4d6d'], {photo: ['cut', 6], over: ['stickers'], font: 'rubik-bubbles', title: 'flat', word: 'sticker'}),
  morphing: S('מורפינג', 'shape', ['#fff1e0', '#2a1a4a', '#75648f', '#ff5b4a'], {photo: ['plain'], over: ['morph'], font: 'varela-round', title: 'halo'}),
  miniature: S('מיניאטורה', 'cinema', ['#10170f', '#ffffff', '#cfdccb', Y], {photo: ['tilt'], font: 'secular-one', title: 'halo'}),
  ransom: S('מכתב כופר', 'craft', ['#e8e1d2', '#151515', '#5d574c', '#c4231c'], {photo: ['gray'], over: ['paper', 'tapes'], font: 'suez-one', title: 'flat', word: 'ransom', step: 5}),
  memphis: S('ממפיס', 'shape', ['#ffd1e3', '#161616', '#5d4a55', '#1aa5a0'], {photo: ['half', 11], over: ['memphis'], font: 'rubik-mono-one', fs: 0.86, title: 'block'}),
  route: S('מסלול על מפה', 'draw', ['#e9e2c8', '#2b2a24', '#6d6a58', '#d2372c'], {photo: ['ink', 2], over: ['route'], font: 'david-libre', title: 'halo'}),
  maximal: S('מקסימליסטי', 'shape', ['#5a0f4d', '#fff4d6', '#e6b9d8', '#ffc928'], {photo: ['poster', 4], top: ['patterns'], font: 'rubik-marker-hatch', title: 'outline'}),
  math: S('מתמטי', 'tech', ['#101418', '#f4f7fa', '#93a1b0', '#58c4dd'], {photo: ['lines', 1], over: ['plot'], font: 'david-libre', title: 'halo'}),
  liquid: S('נוזלי', 'shape', ['#0f0a24', '#ffffff', '#bdb2e6', 0], {photo: ['duo'], over: ['liquid'], font: 'rubik-bubbles', title: 'halo'}),
  stopmotion: S('סטופ מושן', 'craft', ['#e3d3b8', '#33251a', '#77614d', 0], {photo: ['cut', 6], over: ['paper', 'scraps'], font: 'karantina', fs: 1.5, title: 'halo', step: 3}),
  cyberpunk: S('סייברפאנק', 'tech', ['#07070d', '#f4f56a', '#8fa3a8', '#00f0ff'], {photo: ['rgb', 8], over: ['hud'], top: ['scan'], font: 'rubik-mono-one', fs: 0.84, title: 'neon'}),
  popup: S('ספר קופץ', 'craft', ['#f8ead2', '#3a2348', '#7d6684', '#e4572e'], {photo: ['cut', 6], over: ['popup'], font: 'suez-one', title: 'halo'}),
  silent: S('סרט אילם', 'cinema', ['#0c0b0a', '#f3ecdc', '#b3aa98', '#f3ecdc'], {photo: ['old'], top: ['silent', 'scratches'], font: 'frank-ruhl-libre', title: 'flat', step: 2}),
  spy: S('סרט ריגול', 'cinema', ['#c9201d', '#ffffff', '#ffd5cf', '#141414'], {photo: ['thresh'], over: ['spy'], font: 'secular-one', title: 'flat'}),
  travel: S('פוסטר תיירות', 'print', ['#f6e7c6', '#143a52', '#557183', '#e76f2e'], {photo: ['poster', 5], over: ['landscape'], top: ['posterframe'], font: 'suez-one', title: 'halo'}),
  noir: S('פילם נואר', 'cinema', ['#070707', '#f4f4f4', '#a0a0a0', '#d0141c'], {photo: ['noir'], over: ['blinds'], font: 'frank-ruhl-libre', title: 'flat'}),
  pictogram: S('פיקטוגרמות', 'clean', ['#0b4ea2', '#ffffff', '#bcd4f2', Y], {photo: ['duo'], over: ['pictos'], font: 'varela-round', title: 'flat'}),
  flat: S('פלאט', 'shape', ['#fef3d8', '#22335b', '#6a7597', '#ef5b5b'], {photo: ['cut', 4], over: ['flatstadium'], font: 'secular-one', title: 'flat'}),
  crayon: S('צבעי שעווה', 'draw', ['#fffdf6', '#2c2c54', '#6f6f92', '#e8472b'], {photo: ['lines', 2], over: ['crayon', 'paper'], font: 'rubik-marker-hatch', title: 'halo', step: 4}),
  oneline: S('ציור בקו אחד', 'draw', ['#faf6ee', '#1e1e1e', '#77726a', 0], {photo: ['fade'], over: ['oneline'], font: 'karantina', fs: 1.5, title: 'halo'}),
  comic: S('קומיקס', 'print', ['#fff7e0', '#0f0f0f', '#4a4a4a', '#e52521'], {photo: ['comic'], over: ['speed'], top: ['panels'], font: 'rubik-bubbles', title: 'flat', word: 'bubble'}),
  risograph: S('ריזוגרף', 'print', ['#f4efe4', '#1d3b8f', '#5e70a8', '#ff5a4f'], {photo: ['riso'], over: ['paper'], font: 'secular-one', title: 'split'}),
  gameshow: S('שעשועון', 'light', ['#1b1464', '#ffffff', '#c5bfff', '#ffcc1f'], {photo: ['duo'], back: ['rays'], over: ['spots'], top: ['bulbs'], font: 'suez-one', title: 'block'}),
  engraving: S('תחריט', 'print', ['#eef0e4', '#1d3b2f', '#5d7468', '#1d3b2f'], {photo: ['engrave', 6], over: ['guilloche'], font: 'david-libre', title: 'halo'}),
  shadowplay: S('תיאטרון צלליות', 'cinema', ['#f0a24a', '#1c0d05', '#5a3115', '#7a1408'], {photo: ['warmduo'], over: ['spot', 'crowd'], font: 'gveret-levin', fs: 1.25, title: 'halo'}),
  casefile: S('תיק חקירה', 'cinema', ['#5b4028', '#fff6e2', '#e0cba8', '#ff4a3d'], {photo: ['sepia'], back: ['cork'], over: ['strings'], top: ['tapes'], font: 'cousine', title: 'block'}),
  y2k: S('Y2K', 'light', ['#b9d3f3', '#17296b', '#4a5fa3', '#ff3fa4'], {photo: ['cool'], over: ['bubbles', 'sparkle'], font: 'rubik-bubbles', title: 'puffy'}),
};

// בסגנונות האלה כמעט לא מזהים את השחקן – לא להוק שנשען על פנים (תמונת אצטדיון / קהל, או סצנות בלי תמונה)
export const NO_FACE = ['terminal', 'popart', 'generative', 'stainedglass', 'woodcut', 'lowpoly', 'memphis', 'risograph', 'engraving'];
