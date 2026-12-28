// המנוע של "הזהב של נפר" – פונקציות טהורות, בלי מסך ובלי אחסון.
// הכסף וירטואלי בלבד, תמיד במספרים שלמים.

export const REELS = 5;
export const ROWS = 3;
export const WILD = 'mask';
export const SCATTER = 'scarab';
export const LINE_BETS = [1, 2, 5, 10, 25, 50];
export const MAX_MULT = 5;
export const MAX_FREE = 60;

// תשלום לכל סמל, כפול ההימור לקו: 3 / 4 / 5 ברצף משמאל
export const PAYS = {
  mask: [100, 500, 5000],
  bird: [50, 200, 1000],
  collar: [35, 150, 750],
  ram: [25, 100, 500],
  crown: [20, 75, 300],
  falcon: [15, 60, 250],
  hippo: [9, 35, 150],
  eye: [9, 30, 135],
  ring: [8, 25, 120],
  chalice: [7, 25, 100],
};
// חרפושיות בכל מקום על הלוח: תשלום כפול ההימור הכולל, וסיבובי חינם
export const SCATTER_PAYS = { 3: 2, 4: 10, 5: 50 };
export const SCATTER_SPINS = { 3: 8, 4: 12, 5: 20 };

// 20 קווים: השורה (0 למעלה) בכל אחד מ-5 הגלגלים
export const LINES = [
  [1, 1, 1, 1, 1], [0, 0, 0, 0, 0], [2, 2, 2, 2, 2], [0, 1, 2, 1, 0], [2, 1, 0, 1, 2],
  [0, 0, 1, 2, 2], [2, 2, 1, 0, 0], [1, 0, 1, 2, 1], [1, 2, 1, 0, 1], [0, 1, 1, 1, 0],
  [2, 1, 1, 1, 2], [1, 0, 0, 0, 1], [1, 2, 2, 2, 1], [0, 1, 0, 1, 0], [2, 1, 2, 1, 2],
  [1, 1, 0, 1, 1], [1, 1, 2, 1, 1], [0, 0, 1, 0, 0], [2, 2, 1, 2, 2], [0, 2, 0, 2, 0],
];

// כמה פעמים כל סמל מופיע על כל גלגל
const COUNTS = {
  mask: [1, 2, 2, 2, 1],
  scarab: [2, 1, 2, 1, 2],
  bird: [2, 2, 2, 2, 3],
  collar: [2, 2, 3, 3, 3],
  ram: [3, 3, 3, 3, 3],
  crown: [3, 4, 3, 4, 4],
  falcon: [4, 3, 4, 4, 4],
  hippo: [4, 5, 5, 4, 5],
  eye: [5, 4, 5, 5, 5],
  ring: [5, 6, 5, 6, 5],
  chalice: [6, 5, 6, 5, 6],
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

// זכייה בקו אחד: הרצף משמאל, כשהמסכה מחליפה כל סמל חוץ מהחרפושית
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

// הרצף שעדיין חי אחרי שגלגל `reel` נעצר: אילו תאים הם אותו סמל (או Wild) משמאל בלי הפסקה, על קו אחד לפחות
export function liveRun(grid, reel) {
  const cells = new Set();
  LINES.forEach((line) => {
    const symbols = line.slice(0, reel + 1).map((row, r) => grid[r][row]);
    const kinds = new Set(symbols.filter((s) => s !== WILD));
    if (kinds.size > 1 || kinds.has(SCATTER)) return;
    line.slice(0, reel + 1).forEach((row, r) => cells.add(`${r}-${row}`));
  });
  return cells;
}

export function evaluate(grid, lineBet, mult = 1) {
  const wins = [];
  LINES.forEach((rows, line) => {
    const hit = linePay(rows.map((row, r) => grid[r][row]));
    if (hit) wins.push({ line, ...hit, amount: hit.pay * lineBet * mult });
  });
  const scatters = grid.flat().filter((s) => s === SCATTER).length;
  const scatterWin = (SCATTER_PAYS[scatters] || 0) * totalBet(lineBet) * mult;
  return {
    wins, scatters, scatterWin,
    spins: SCATTER_SPINS[scatters] || 0,
    total: wins.reduce((sum, w) => sum + w.amount, scatterWin),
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
