// נושאת המסוקים: סיפון ישר מעל המים. פונקציות טהורות, משותפות לפיזיקה, לצל ולבדיקות.
const D2R = Math.PI / 180;
export const DECK = { len: 196, w: 32, y: 17 };
/** מגדל הפיקוד על הסיפון: [לאורך (קדימה חיובי), לרוחב (ימינה חיובי), חצי אורך, חצי רוחב, גובה מעל הסיפון] */
export const ISLAND = [6, 11.5, 24, 4.2, 17];
/** עיגולי הנחיתה, לאורך הסיפון */
export const SPOTS = [-74, -40, 48, 80];

export const newDeck = (x, z, hdg) => ({ x, z, hdg, y: DECK.y, dx: Math.sin(hdg * D2R), dz: -Math.cos(hdg * D2R) });
/** מקום בעולם ← [לאורך, לרוחב] */
export const onDeck = (d, x, z) => [(x - d.x) * d.dx + (z - d.z) * d.dz, -(x - d.x) * d.dz + (z - d.z) * d.dx];
export const deckSpot = (d, u, v = -3) => ({ x: d.x + d.dx * u - d.dz * v, z: d.z + d.dz * u + d.dx * v });
/** הסיפון במקום הים, כשנמצאים מעליו */
export function deckGround(d, x, z) {
  if (!d || Math.abs(x - d.x) > 130 || Math.abs(z - d.z) > 130) return null;
  const [u, v] = onDeck(d, x, z);
  if (Math.abs(u) > DECK.len / 2 || Math.abs(v) > DECK.w / 2) return null;
  return { h: d.y, water: false, runway: true, flat: true, deck: true };
}
export function deckHit(d, x, y, z, pad = 2) {
  if (!d || Math.abs(x - d.x) > 130 || Math.abs(z - d.z) > 130) return null;
  const [u, v] = onDeck(d, x, z);
  const [a, b, l, w, h] = ISLAND;
  return Math.abs(u - a) < l + pad && Math.abs(v - b) < w + pad && y < d.y + h ? 'building' : null;
}
