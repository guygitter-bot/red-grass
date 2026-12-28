// כפתור "אחורה" של אנדרואיד באפליקציה (mobile/.../MainActivity.java קורא ל-window.appBack).
// נסיעה פתוחה נרשמת ב-onBack; בלעדיה חוזרים מסך אחד, ובמסך הבחירה האפליקציה יורדת לרקע
const open = [];

/** רושם מה "אחורה" עושה עכשיו. מחזיר פונקציה שמבטלת */
export function onBack(fn) {
  open.push(fn);
  return () => {
    open.splice(open.indexOf(fn), 1);
  };
}

/** true = טופל כאן */
export function appBack(h = globalThis.history) {
  if (open.length) {
    open.at(-1)();
    return true;
  }
  if (!h?.state?.at || h.state.at === 'sims') return false;
  h.back();
  return true;
}

/** באמצע נסיעה: קודם הפסקה, ורק לחיצה נוספת יוצאת לתפריט. go = כבר נוסעים, over = נגמר */
export const rideBack = ({ go, over, paused, pause, leave }) => (go && !over && !paused ? pause() : leave());

if (typeof window !== 'undefined') window.appBack = () => appBack();
