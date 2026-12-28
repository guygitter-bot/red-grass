// המנוע של "נפר והירח המתמלא" – פונקציות טהורות, בלי מסך ובלי אחסון.
// הכסף וירטואלי בלבד, תמיד במספרים שלמים.

export const REELS = 5;
export const ROWS = 3;
export const WILD = 'queen';
export const SCATTER = 'moon';
export const LINE_BETS = [1, 2, 5, 10, 25, 50];
export const MAX_MULT = 5;
export const MAX_FREE = 60;

// תשלום לכל סמל, כפול ההימור לקו: 3 / 4 / 5 ברצף משמאל
export const PAYS = {
  queen: [100, 500, 5000],
  cat: [50, 200, 1000],
  ibis: [35, 150, 750],
  boat: [25, 100, 500],
  lotus: [20, 75, 300],
  scarab: [15, 60, 250],
  coral: [9, 35, 150],
  sun: [9, 30, 135],
  leaf: [8, 25, 120],
  drop: [7, 25, 100],
};
// ירחים בכל מקום על הלוח: תשלום כפול ההימור הכולל, וסיבובי חינם
export const MOON_PAYS = { 3: 2, 4: 10, 5: 50 };
export const MOON_SPINS = { 3: 8, 4: 12, 5: 20 };

// 20 קווים: השורה (0 למעלה) בכל אחד מ-5 הגלגלים
export const LINES = [
  [1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 1, 2, 1], [1, 2, 1, 0, 1], [0, 1, 1, 1, 0],
  [2, 1, 1, 1, 2], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [0, 1, 0, 1, 0], [2, 1, 2, 1, 2],
  [1, 1, 0, 1, 1], [1, 1, 2, 1, 1], [0, 0, 1, 0, 0], [2, 2, 1, 2, 2], [0, 2, 0, 2, 0],
];

// כמה פעמים כל סמל מופיע על כל גלגל
const COUNTS = {
  queen: [1, 2, 2, 2, 1],
  moon: [2, 1, 2, 1, 2],
  cat: [2, 2, 2, 2, 3],
  ibis: [2, 2, 3, 3, 3],
  boat: [3, 3, 3, 3, 3],
  lotus: [3, 4, 3, 4, 4],
  scarab: [4, 3, 4, 4, 4],
  coral: [4, 5, 5, 4, 5],
  sun: [5, 4, 5, 5, 5],
  leaf: [5, 6, 5, 6, 5],
  drop: [6, 5, 6, 5, 6],
};

// מפזר את הסמלים על הגלגל כך שאותו סמל לא יישב צמוד לעצמו
function buildStrip(reel) {
  const spots = [];
  Object.entries(COUNTS).forEach(([id, counts], order) => {
    const n = counts[reel];
    for (let i = 0; i < n; i += 1) {
      spots.push({ id, at: (i + ((order * 0.37 + reel * 0.23) % 1)) / n });
    }
  });
  return spots.sort((a, b) => a.at - b.at || a.id.localeCompare(b.id)).map((s) => s.id);
}
export const STRIPS = Array.from({ length: REELS }, (_, r) => buildStrip(r));

export const totalBet = (lineBet) => lineBet * LINES.length;

// הלוח: grid[גלגל][שורה]
export function gridAt(stops) {
  return stops.map((stop, r) => Array.from({ length: ROWS }, (_, row) => STRIPS[r][(stop + row) % STRIPS[r].length]));
}
export const randomStops = (rng) => STRIPS.map((s) => Math.floor(rng() * s.length));

// זכייה בקו אחד: הרצף משמאל, כשהמלכה מחליפה כל סמל חוץ מהירח
export function linePay(symbols) {
  let wilds = 0;
  while (wilds < REELS && symbols[wilds] === WILD) wilds += 1;
  let best = wilds >= 3 ? { symbol: WILD, count: wilds, pay: PAYS[WILD][wilds - 3] } : null;
  const symbol = symbols[wilds];
  if (symbol && symbol !== SCATTER) {
    let count = wilds;
    while (count < REELS && (symbols[count] === symbol || symbols[count] === WILD)) count += 1;
    const pay = count >= 3 ? PAYS[symbol][count - 3] : 0;
    if (pay > (best?.pay || 0)) best = { symbol, count, pay };
  }
  return best;
}

export function evaluate(grid, lineBet, mult = 1) {
  const wins = [];
  LINES.forEach((rows, line) => {
    const hit = linePay(rows.map((row, r) => grid[r][row]));
    if (hit) wins.push({ line, ...hit, amount: hit.pay * lineBet * mult });
  });
  const moons = grid.flat().filter((s) => s === SCATTER).length;
  const moonWin = (MOON_PAYS[moons] || 0) * totalBet(lineBet) * mult;
  return {
    wins, moons, moonWin,
    spins: MOON_SPINS[moons] || 0,
    total: wins.reduce((sum, w) => sum + w.amount, moonWin),
  };
}

// סיבוב שלם: מקבל { balance, lineBet, free } ומחזיר מצב חדש + מה קרה.
// free = { left, total, mult, lineBet, won } בזמן סיבובי חינם, אחרת null.
export function playRound(state, rng, stops = randomStops(rng)) {
  const { free } = state;
  const lineBet = free ? free.lineBet : state.lineBet;
  const cost = free ? 0 : totalBet(lineBet);
  if (cost > state.balance) return null;
  const mult = free ? free.mult : 1;
  const grid = gridAt(stops);
  const result = evaluate(grid, lineBet, mult);

  let next = null;
  let ended = null;
  if (free) {
    const added = Math.min(result.spins, MAX_FREE - free.total);
    next = {
      ...free,
      left: free.left - 1 + added,
      total: free.total + added,
      mult: result.total > 0 ? Math.min(MAX_MULT, mult + 1) : mult,
      won: free.won + result.total,
    };
    result.spins = added;
    if (next.left <= 0) {
      ended = { won: next.won, total: next.total };
      next = null;
    }
  } else if (result.spins) {
    next = { left: result.spins, total: result.spins, mult: 1, lineBet, won: 0 };
  }
  return {
    state: { ...state, balance: state.balance - cost + result.total, free: next },
    result: { ...result, stops, grid, mult, cost, wasFree: !!free, ended },
  };
}
