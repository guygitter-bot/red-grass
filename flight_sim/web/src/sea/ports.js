// הנמלים וקווי ההפלגה. sea = לאן פונה הים מהרציף (מעלות מצפן). town / hill / marks = איך הנמל נראה (three של היאכטה: town.js)
import { rng } from '../lib/geo.js';

const P = (id, name, lat, lon, sea, o) => ({ id, name, lat, lon, sea, seed: [...id].reduce((a, c) => a + c.charCodeAt(0), 0), berth: 'side', hill: null, marks: [], ...o });
export const HOME = [
  P('haifa', 'חיפה', 32.83, 35.0, 20, { town: 'israel', hill: { h: 290, d: 900, green: 1 }, marks: ['terraces', 'cranes'] }),
  P('acre', 'עכו', 32.92, 35.07, 210, { flip: true, town: 'stone', marks: ['wall', 'mosque'] }),
  P('herzliya', 'הרצליה', 32.165, 34.795, 285, { town: 'towers', marks: ['cliff'] }),
  P('telaviv', 'תל אביב', 32.085, 34.77, 290, { flip: true, town: 'city', marks: ['chimney'] }),
  P('ashdod', 'אשדוד', 31.79, 34.63, 290, { town: 'israel', marks: ['cranes'] }),
  P('ashkelon', 'אשקלון', 31.68, 34.555, 290, { flip: true, town: 'israel', marks: ['cliff'] }),
  P('eilat', 'אילת', 29.55, 34.955, 180, { town: 'resort', red: true, hill: { h: 620, d: 1700, desert: 1 }, marks: ['palms'] }),
];
export const WORLD = [
  P('limassol', 'לימסול', 34.67, 33.04, 160, { country: 'קפריסין', town: 'towers', hill: { h: 380, d: 2600, green: 0.5 }, marks: ['palms'] }),
  P('rhodes', 'רודוס', 36.45, 28.23, 60, { country: 'יוון', flip: true, town: 'stone', hill: { h: 120, d: 1200, green: 0.6 }, marks: ['wall', 'mills', 'towers2'] }),
  P('santorini', 'סנטוריני', 36.42, 25.43, 265, { country: 'יוון', town: 'white', hill: { h: 260, d: 330, rock: 1, steep: 1 }, marks: ['domes'] }),
  P('athens', 'אתונה', 37.94, 23.65, 200, { country: 'יוון', flip: true, town: 'white', hill: { h: 300, d: 2300, green: 0.4 }, marks: ['temple'], berth: 'slip' }),
  P('dubrovnik', 'דוברובניק', 42.64, 18.11, 210, { country: 'קרואטיה', town: 'red', hill: { h: 410, d: 700, rock: 0.6, green: 0.4 }, marks: ['wall', 'towers2'] }),
  P('venice', 'ונציה', 45.43, 12.35, 170, { country: 'איטליה', flip: true, town: 'venice', marks: ['campanile'], berth: 'slip' }),
  P('naples', 'נאפולי', 40.83, 14.24, 170, { country: 'איטליה', town: 'red', hill: { h: 170, d: 900, green: 0.6 }, marks: ['volcano', 'fort'] }),
  P('monaco', 'מונקו', 43.735, 7.425, 120, { country: 'מונקו', flip: true, town: 'riviera', hill: { h: 480, d: 760, green: 0.7, rock: 0.3 }, marks: ['palms'], berth: 'slip' }),
  P('barcelona', 'ברצלונה', 41.375, 2.185, 130, { country: 'ספרד', town: 'red', hill: { h: 180, d: 1500, green: 0.8 }, marks: ['twins', 'palms'] }),
  P('aqaba', 'עקבה', 29.515, 34.99, 230, { country: 'ירדן', red: true, flip: true, town: 'resort', hill: { h: 760, d: 1900, desert: 1 }, marks: ['flag', 'palms'] }),
  P('sharm', 'שארם א־שייח׳', 27.855, 34.29, 170, { country: 'מצרים', red: true, town: 'resort', hill: { h: 420, d: 2100, desert: 1 }, marks: ['palms'] }),
  P('hurghada', 'הורגדה', 27.225, 33.845, 80, { country: 'מצרים', red: true, flip: true, town: 'resort', hill: { h: 500, d: 3300, desert: 1 }, marks: ['palms', 'mosque'], berth: 'slip' }),
  P('newyork', 'ניו יורק', 40.68, -74.03, 190, { country: 'ארצות הברית', redRight: true, town: 'skyline', marks: ['statue'], berth: 'slip' }),
  P('rio', 'ריו דה ז׳ניירו', -22.94, -43.16, 110, { country: 'ברזיל', redRight: true, flip: true, town: 'riviera', hill: { h: 330, d: 1300, green: 1 }, marks: ['sugarloaf', 'palms'] }),
  P('sydney', 'סידני', -33.85, 151.23, 60, { country: 'אוסטרליה', town: 'skyline', hill: { h: 45, d: 700, green: 1 }, marks: ['arch', 'shells'] }),
];
export const PORTS = [...HOME, ...WORLD];
export const portById = (id) => PORTS.find((p) => p.id === id);

// נקודות בים הפתוח, וקווים ביניהן שלא חוצים יבשה (בערך; לא לניווט)
const SEA = {
  L: [32.7, 34.2], L2: [33.7, 32.6], RH: [35.9, 28.6], RN: [36.6, 28.3], AE: [36.75, 25.9], SA: [36.35, 25.2], SR: [37.3, 24.2], KI: [35.98, 23.05], KW: [36.1, 21.9], CS: [34.4, 25.2], CE: [34.2, 27.2], CB: [35.3, 23.1], IO: [37.2, 19.5], OT: [40.1, 18.9], AD: [42.4, 17.6], AN: [44.4, 13.4],
  SI: [36.3, 15.3], ME: [37.7, 15.6], MN: [38.45, 15.6], TY: [40.2, 13.9], CO: [42.6, 9.85], CC: [43.2, 9.5], SC: [36.9, 11.6], TU: [37.8, 9.5], SD: [38.6, 7.9], BA: [40.9, 4.7], AL: [36.6, -2], GI: [35.95, -5.6], GW: [36.1, -8],
  PS: [31.45, 32.4], SZ: [29.85, 32.55], GS: [28.5, 33.1], RS: [27.55, 34.15], TI: [27.95, 34.47], GA: [28.8, 34.72], RD: [20, 38.6], BM: [12.6, 43.35], AG: [12.4, 47], SO: [13.4, 52.6], LK: [5.4, 80.5], IN: [-9, 98], AW: [-35.2, 113.5], AS: [-39.3, 141.5], BS: [-39.3, 146.5], TA: [-37.7, 150.9],
  AZ: [38, -30], NA: [40, -60], NY: [40.35, -73.8], CN: [28.5, -19.4], CV: [14, -20.5], BR: [-7, -33.5], BF: [-23.6, -40.8],
};
const EDGES = ['haifa L', 'acre L', 'herzliya L', 'telaviv L', 'ashdod L', 'ashkelon L', 'L L2', 'limassol L2', 'L2 RH', 'L CE', 'CE CS', 'CS CB', 'CB KI', 'CS SI', 'RH RN', 'rhodes RN', 'RN AE', 'AE SA', 'santorini SA', 'SA SR', 'SR athens', 'SA KI', 'KI KW', 'KW IO', 'KI SR', 'IO OT', 'OT AD', 'dubrovnik AD', 'AD AN', 'AN venice', 'IO ME', 'KW SI', 'ME MN', 'MN TY', 'TY naples', 'TY CO', 'CO CC', 'CC monaco', 'SI SC', 'SC TU', 'TU SD', 'SD BA', 'BA barcelona', 'CC barcelona', 'monaco BA', 'TU AL', 'barcelona AL', 'AL GI', 'GI GW', 'GW AZ', 'AZ NA', 'NA NY', 'NY newyork', 'GW CN', 'CN CV', 'CV BR', 'BR BF', 'BF rio',
  'L PS', 'PS SZ', 'SZ GS', 'GS RS', 'RS hurghada', 'RS TI', 'RS sharm', 'TI sharm', 'TI GA', 'GA eilat', 'GA aqaba', 'eilat aqaba', 'RS RD', 'RD BM', 'BM AG', 'AG SO', 'SO LK', 'LK IN', 'IN AW', 'AW AS', 'AS BS', 'BS TA', 'TA sydney', 'PS CS'].map((e) => e.split(' '));
const spot = (n) => {
  const p = portById(n);
  return p ? [p.lat, p.lon] : SEA[n];
};
const R = Math.PI / 180;
/** מיילים ימיים בין שתי נקודות */
export function miles([a, b], [c, d]) {
  const h = Math.sin(((c - a) * R) / 2) ** 2 + Math.cos(a * R) * Math.cos(c * R) * Math.sin(((d - b) * R) / 2) ** 2;
  return 2 * 3440 * Math.asin(Math.sqrt(h));
}
/** הדרך הקצרה בים: { pts, nm, suez } */
export function route(from, to) {
  const best = { [from]: 0 };
  const prev = {};
  const open = [from];
  while (open.length) {
    open.sort((a, b) => best[a] - best[b]);
    const n = open.shift();
    if (n === to) break;
    for (const [a, b] of EDGES) {
      const o = a === n ? b : b === n ? a : null;
      if (!o || (o !== to && portById(o))) continue;
      const d = best[n] + miles(spot(n), spot(o));
      if (best[o] === undefined || d < best[o]) {
        best[o] = d;
        prev[o] = n;
        if (!open.includes(o)) open.push(o);
      }
    }
  }
  const names = [to];
  while (names[0] !== from) names.unshift(prev[names[0]]);
  return { names, pts: names.map(spot), nm: Math.round(best[to]), suez: names.includes('SZ') };
}
const DAYS = (n) => (n < 0.6 ? 'כמה שעות' : n < 1.5 ? 'יום' : n < 2.5 ? 'יומיים' : n < 11 ? `${Math.round(n)} ימים` : n < 60 ? `${Math.round(n)} יום` : `${Math.round(n / 30)} חודשים`);
/** כמה זמן לוקח ב-6 קשר, במילים */
export const howLong = (nm) => DAYS(nm / 144);
export const pick = (list, seed) => list[Math.floor(rng(seed)() * list.length)];
