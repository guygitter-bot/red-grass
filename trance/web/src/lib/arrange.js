// הסידור האוטומטי של קובץ ה-MP3: כלים נכנסים אחד אחד, בנייה, דרופ, וסיום
export const BUILD_STEPS = 32; // שתי תיבות
export const SONG_BARS = 32;
export const DROP_BAR = 16;

const ENTRY = ['kick', 'hats', 'pad', 'bass', 'perc', 'voice', 'clap', 'acid', 'zap', 'lead'];
const EXIT = ['lead', 'acid', 'bass', 'zap', 'voice', 'clap'];

// מה מנגן בכל תיבה: { only: Set, build: מספר תיבת הבנייה או null, drop, heat: מכפיל לפתיחת הצליל }
export function arrange(activeIds) {
  const order = ENTRY.filter((id) => activeIds.includes(id));
  const buildFrom = DROP_BAR - BUILD_STEPS / 16;
  const every = Math.max(1, Math.floor(buildFrom / Math.max(1, order.length)));
  return Array.from({ length: SONG_BARS }, (_, bar) => {
    let only = order;
    if (bar < buildFrom) only = order.slice(0, 1 + Math.floor(bar / every));
    if (bar >= SONG_BARS - 4) {
      const out = EXIT.slice(0, (bar - (SONG_BARS - 4) + 1) * 2);
      const left = order.filter((id) => !out.includes(id));
      only = left.length ? left : order.slice(0, 1);
    }
    const building = bar >= buildFrom && bar < DROP_BAR;
    return {
      only: new Set(only),
      build: building ? bar - buildFrom : null,
      drop: bar === DROP_BAR,
      heat: bar < DROP_BAR ? 0.55 + 0.45 * (bar / DROP_BAR) : 1,
    };
  });
}
