import { describe, expect, it } from 'vitest';
import {
  LINES, LINE_BETS, MAX_FREE, PAYS, SCATTER, STRIPS, evaluate, gridAt, linePay, liveRun, playRound, totalBet,
} from './slot';
import { START_MONEY, isBroke, safeState } from './store';

// מחולל אקראי עם זרע קבוע – אותה תוצאה בכל הרצה
function seeded(a) {
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
// עצירות שמראות בדיוק את מספר החרפושיות המבוקש
function stopsWithScatters(count) {
  return STRIPS.map((strip, r) => strip.findIndex((_, i) => {
    const has = [0, 1, 2].some((k) => strip[(i + k) % strip.length] === SCATTER);
    return has === r < count;
  }));
}

describe('קווים ותשלומים', () => {
  it('20 קווים שונים, כולם בתוך הלוח', () => {
    expect(new Set(LINES.map(String)).size).toBe(20);
    expect(LINES.flat().every((r) => r >= 0 && r < 3)).toBe(true);
  });
  it('רצף נספר רק משמאל, ומשלושה ומעלה', () => {
    expect(linePay(['bird', 'bird', 'bird', 'eye', 'bird'])).toEqual({ symbol: 'bird', count: 3, pay: PAYS.bird[0] });
    expect(linePay(['eye', 'bird', 'bird', 'bird', 'bird'])).toBe(null);
    expect(linePay(['bird', 'bird', 'eye', 'bird', 'bird'])).toBe(null);
  });
  it('המסכה מחליפה סמלים אבל לא חרפושית', () => {
    expect(linePay(['mask', 'chalice', 'mask', 'chalice', 'eye'])).toMatchObject({ symbol: 'chalice', count: 4 });
    expect(linePay(['mask', 'scarab', 'bird', 'bird', 'bird'])).toBe(null);
    expect(linePay(['scarab', 'scarab', 'scarab', 'scarab', 'scarab'])).toBe(null);
  });
  it('משולם הטוב מבין רצף מסכות ורצף הסמל', () => {
    expect(linePay(['mask', 'mask', 'mask', 'chalice', 'eye'])).toMatchObject({ symbol: 'mask', count: 3 });
    expect(linePay(['mask', 'mask', 'mask', 'bird', 'bird'])).toMatchObject({ symbol: 'bird', count: 5 });
    expect(linePay(Array(5).fill('mask'))).toMatchObject({ symbol: 'mask', count: 5 });
  });
  it('חרפושיות משלמים בכל מקום על הלוח', () => {
    const g = [['scarab', 'chalice', 'eye'], ['ring', 'hippo', 'scarab'], ['bird', 'scarab', 'ram'], ['eye', 'ring', 'chalice'], ['eye', 'ring', 'chalice']];
    expect(evaluate(g, 5, 2)).toMatchObject({ scatters: 3, scatterWin: 2 * 100 * 2, spins: 8 });
  });
});

describe('סיבוב', () => {
  it('מוריד את ההימור ומוסיף את הזכייה', () => {
    const rng = seeded(7);
    for (let i = 0; i < 2000; i += 1) {
      const { state, result } = playRound({ balance: 1000, lineBet: 5, free: null }, rng);
      expect(state.balance).toBe(1000 - 100 + result.total);
    }
  });
  it('אי אפשר להמר יותר ממה שיש', () => {
    expect(playRound({ balance: 99, lineBet: 5, free: null }, seeded(1))).toBe(null);
  });
  it('3 חרפושיות פותחים 8 סיבובי חינם שלא עולים כסף', () => {
    const a = playRound({ balance: 100, lineBet: 5, free: null }, seeded(1), stopsWithScatters(3));
    expect(a.state.free).toMatchObject({ left: 8, total: 8, mult: 1, lineBet: 5, won: 0 });
    const b = playRound({ ...a.state, balance: 0 }, seeded(1));
    expect(b.result.cost).toBe(0);
    expect(b.state.balance).toBe(b.result.total);
  });
  it('זכייה בסיבוב חינם מעלה את המכפיל, עד פי 5', () => {
    const free = { left: 8, total: 8, mult: 4, lineBet: 1, won: 0 };
    const stops = stopsWithScatters(3);
    const a = playRound({ balance: 0, lineBet: 50, free }, seeded(1), stops);
    expect(a.result.total).toBe(evaluate(gridAt(stops), 1, 4).total);
    expect(a.state.free).toMatchObject({ mult: 5, left: 15, total: 16, won: a.result.total });
    expect(playRound(a.state, seeded(1), stops).state.free.mult).toBe(5);
  });
  it('הבונוס נגמר עם סיכום, ולא עובר את התקרה', () => {
    const last = { left: 1, total: MAX_FREE, mult: 2, lineBet: 1, won: 30 };
    const { state, result } = playRound({ balance: 0, lineBet: 1, free: last }, seeded(1), stopsWithScatters(3));
    expect(state.free).toBe(null);
    expect(result.ended).toEqual({ won: 30 + result.total, total: MAX_FREE });
  });
});

it('האיזון: בממוצע חוזרים 92%–98% מההימורים (סימולציה)', () => {
  const rng = seeded(2026);
  const rounds = 1_000_000;
  let back = 0;
  let hits = 0;
  for (let i = 0; i < rounds; i += 1) {
    let { state, result } = playRound({ balance: 20, lineBet: 1, free: null }, rng);
    back += result.total;
    if (result.total) hits += 1;
    while (state.free) {
      ({ state, result } = playRound(state, rng));
      back += result.total;
    }
  }
  const rtp = back / (rounds * totalBet(1));
  expect(rtp).toBeGreaterThan(0.92);
  expect(rtp).toBeLessThan(0.98);
  expect(hits / rounds).toBeGreaterThan(0.3);
}, 60_000);

describe('שמירה במכשיר', () => {
  it('מצב ריק או פגום מקבל ברירות מחדל', () => {
    expect(safeState(null)).toMatchObject({ balance: START_MONEY, sound: true, music: true, nefer: { lineBet: 5, free: null } });
    expect(safeState({ balance: -5, nefer: { lineBet: 3, free: { left: 'x' } } })).toMatchObject({ balance: START_MONEY, nefer: { lineBet: 5, free: null } });
    expect(safeState({ balance: 1.5 }).balance).toBe(START_MONEY);
    expect(safeState({ balance: 0 }).balance).toBe(0);
  });
  it('סיבובי חינם נשמרים', () => {
    const free = { left: 3, total: 8, mult: 2, lineBet: 10, won: 400 };
    expect(safeState({ nefer: { free } }).nefer.free).toEqual(free);
  });
  it('ערימה חדשה רק כשאין להימור הקטן ביותר', () => {
    expect(isBroke(totalBet(LINE_BETS[0]) - 1)).toBe(true);
    expect(isBroke(totalBet(LINE_BETS[0]))).toBe(false);
  });
});

describe('הרצף החי שמשמיע צליל בעצירת הגלגלים', () => {
  const col = (mid) => ['ring', mid, 'hippo'];
  it('ממשיך עם אותו סמל ועם Wild, ונשבר בסמל אחר', () => {
    const grid = [['bird', 'eye', 'crown'], ['ram', 'mask', 'ram'], ['hippo', 'eye', 'hippo'], col('falcon'), col('eye')];
    expect(liveRun(grid, 1).has('0-1')).toBe(true);
    expect([...liveRun(grid, 2)].sort()).toEqual(['0-1', '1-1', '2-1']);
    expect(liveRun(grid, 3).size).toBe(0);
  });
  it('חרפושיות הן לא רצף', () => {
    expect(liveRun([[SCATTER, SCATTER, SCATTER], [SCATTER, SCATTER, SCATTER]], 1).size).toBe(0);
  });
  it('רצף של שלושה ומעלה קיים בדיוק כשיש קו זוכה', () => {
    const rng = seeded(5);
    for (let i = 0; i < 3000; i += 1) {
      const grid = gridAt(STRIPS.map((s) => Math.floor(rng() * s.length)));
      expect(liveRun(grid, 2).size > 0).toBe(evaluate(grid, 1).wins.some((w) => w.line !== undefined && w.count >= 3));
    }
  });
});
