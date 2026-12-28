// כלים קטנים שכל המשימות משתמשות בהם
export const D2R = Math.PI / 180;
export const bearing = (a, b) => (Math.atan2(b.x - a.x, -(b.z - a.z)) / D2R + 360) % 360;
export const flat = (a, b) => Math.hypot(a.x - b.x, a.z - b.z);
export const clock = (t) => `${Math.floor(t / 60)}:${String(Math.floor(t % 60)).padStart(2, '0')}`;
/** הודעת קשר: מי מדבר ומה */
export function radio(m, who, text) {
  m.radio = { who, text, at: m.time };
  m.say.push(m.radio);
}
export function finish(m, stars, title, lines) {
  if (m.result || m.fail) return;
  m.phase = 'done';
  m.result = { stars, title, lines };
}
