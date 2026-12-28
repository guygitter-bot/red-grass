// הרכבות: כוח, משקל, בלמים ואורך. שמות וצבעים שלנו, לא של חברת רכבות.
// t = טון, kw = הספק, kn = כוח משיכה מרבי, brake = האטה מרבית (מ' לשנייה בריבוע), lag = כמה שניות עד שהבלם תופס
export const TRAINS = {
  express: { name: 'רכבת נוסעים', kind: 'electric', t: 330, loco: 86, kw: 5200, kn: 290, brake: 1.05, lag: 0.9, max: 160, cars: ['coach', 'coach', 'coach', 'coach'] },
  diesel: { name: 'רכבת דיזל', kind: 'diesel', t: 260, loco: 90, kw: 2400, kn: 230, brake: 0.95, lag: 1.1, max: 120, cars: ['coach', 'coach', 'coach'] },
  freight: { name: 'רכבת משא', kind: 'diesel', t: 1150, loco: 130, kw: 3600, kn: 430, brake: 0.42, lag: 3, max: 90, cars: ['box', 'box', 'tank', 'box', 'flat', 'box', 'tank', 'tank', 'box', 'flat', 'box', 'box'] },
  steam: { name: 'רכבת קיטור', kind: 'steam', t: 190, loco: 74, kw: 900, kn: 120, brake: 0.6, lag: 1.6, max: 75, cars: ['old', 'old', 'old', 'old'] },
  shunter: { name: 'קטר תמרון', kind: 'diesel', t: 90, loco: 90, kw: 900, kn: 200, brake: 0.8, lag: 0.8, max: 60, cars: [] },
};
/** אורך כל כלי, כולל החיבור */
export const LENGTH = { electric: 20, diesel: 20, steam: 17.5, coach: 25.6, old: 16.5, box: 14.5, tank: 14.5, flat: 14.5 };
/** הכלים של הרכבת מהקטר לאחור, עם המרחק של האמצע שלהם מהחזית */
export function consist(train) {
  const T = TRAINS[train];
  let at = 0;
  return [T.kind, ...T.cars].map((kind) => {
    const q = { kind, at: at + LENGTH[kind] / 2, len: LENGTH[kind] };
    at += LENGTH[kind];
    return q;
  });
}
export const trainLength = (train) => consist(train).reduce((s, c) => s + c.len, 0);
