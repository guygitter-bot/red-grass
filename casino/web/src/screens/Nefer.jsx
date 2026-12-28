import { useEffect, useRef, useState } from 'react';
import { LINE_BETS, MAX_MULT, gridAt, playRound, totalBet } from '../lib/slot';
import { isBroke, money } from '../lib/store';
import { NAMES, art, preload } from '../lib/art';
import { sounds, wakeSound } from '../lib/sound';
import Reels from '../components/Reels';
import { useCount } from '../components/Digits';
import Paytable from '../components/Paytable';
import { BigWin, BonusEnd, BonusIntro, tierOf } from '../components/Splash';

const START = gridAt([3, 11, 20, 8, 29]);
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

function rng() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
}

// כמה זמן המספר רץ: זכייה גדולה יותר נספרת יותר זמן
const countTime = (win, bet) => Math.round(500 + Math.min(1300, (win / bet) * 260));

export default function Nefer({ wallet, shownBalance, update, setHeld, refill }) {
  const { balance, nefer } = wallet;
  // מה שמוצג בזמן שהגלגלים עוד מסתובבים (הכסף עצמו כבר עודכן ונשמר)
  const [view, setView] = useState({ free: nefer.free });
  const [phase, setPhase] = useState(nefer.free ? 'intro' : 'idle'); // idle | spin | wait | bigwin | intro | outro
  const [result, setResult] = useState(null);
  const [help, setHelp] = useState(false);
  const reels = useRef(null);
  const alive = useRef(true);
  const busy = useRef(false);
  const afterWin = useRef(null);
  const [streak, setStreak] = useState(0); // כמה סיבובים ברצף זכו

  useEffect(() => {
    alive.current = true;
    const images = preload();
    return () => {
      alive.current = false;
      images.length = 0;
      sounds.quiet();
      setHeld(0);
    };
  }, [setHeld]);

  const { free } = view;
  const lineBet = free ? free.lineBet : nefer.lineBet;
  const bet = totalBet(lineBet);
  const canPay = !!free || balance >= bet;

  async function spin() {
    if (busy.current) return;
    const played = playRound({ balance, lineBet: nefer.lineBet, free: nefer.free }, rng);
    if (!played) return;
    busy.current = true;
    const { state, result: r } = played;
    // קודם שומרים את התוצאה ורק אז מסובבים – סגירה באמצע לא מאבדת זכייה
    setHeld(r.total);
    update({ balance: state.balance, nefer: { ...nefer, free: state.free, best: Math.max(nefer.best, r.total) } });
    setResult(null);
    setPhase('spin');
    if (nefer.free) setView({ free: { ...nefer.free, left: nefer.free.left - 1 } });
    sounds.spin();
    await reels.current.spin(r.grid);
    if (!alive.current) return;
    setPhase('wait');
    setHeld(0);
    setResult(r);
    if (r.wasFree && !r.ended) setView({ free: state.free });
    const paid = r.total > 0 && r.total >= r.cost;
    const row = paid ? streak + 1 : 0;
    setStreak(row);
    if (tierOf(r.total, bet)) {
      // זכייה גדולה: רגע לראות את הלוח, ואז החגיגה עד שלוחצים
      sounds.win(5, 1000, row);
      await wait(1100);
      if (!alive.current) return;
      setPhase('bigwin');
      await new Promise((go) => { afterWin.current = go; });
      setPhase('wait');
    } else if (paid) sounds.win(r.total / bet, countTime(r.total, bet), row);
    if (!alive.current) return;
    if (r.spins && !r.wasFree) {
      sounds.bonus();
      await wait(1900);
      if (!alive.current) return;
      setView({ free: state.free });
      setPhase('intro');
    } else if (r.ended) {
      await wait(1300);
      if (!alive.current) return;
      setPhase('outro');
    } else setPhase('idle');
    busy.current = false;
  }

  function press() {
    wakeSound();
    if (phase === 'spin') reels.current.hurry();
    else if (phase === 'idle' && canPay) spin();
  }

  // סיבובי חינם ממשיכים לבד. עוצרים כשטבלת התשלומים פתוחה.
  useEffect(() => {
    if (phase !== 'idle' || !free || help) return undefined;
    const timer = setTimeout(() => { spin(); }, result?.total ? 1900 : 700);
    return () => clearTimeout(timer);
  });

  // רווח במקלדת = סיבוב
  useEffect(() => {
    const onKey = (e) => {
      if (e.code !== 'Space' || e.repeat || help || e.target.closest?.('button, a, dialog')) return;
      e.preventDefault();
      press();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  });

  function changeBet(step) {
    wakeSound();
    sounds.click();
    const next = LINE_BETS[LINE_BETS.indexOf(nefer.lineBet) + step];
    if (next) update({ nefer: { ...nefer, lineBet: next } });
  }

  const locked = phase !== 'idle' || !!free;
  const at = LINE_BETS.indexOf(lineBet);
  const broke = phase === 'idle' && !free && isBroke(balance);
  const won = free || result?.ended ? (free?.won ?? result.ended.won) : result?.total || 0;

  const paid = result?.total > 0 && result.total >= result.cost;
  const meter = useCount(won, paid ? countTime(result.total, bet) : 1);

  return (
    <main className={`slot ${free ? 'bonus' : ''}`}>
      <div className="wall" aria-hidden="true" />
      <img className="statue left" src={art('statue')} alt="" />
      <img className="statue right" src={art('statue')} alt="" />
      <div className="cabinet">
        <header>
          <img className="queen" src={art('queen')} alt="" />
          <h1><img src={art('logo')} alt="Nefer's Gold" /></h1>
        </header>
        <div className={`mults ${free ? 'on' : ''}`} aria-label={free ? `Multiplier ${free.mult}` : 'Multipliers in the free spins bonus'}>
          {Array.from({ length: MAX_MULT }, (_, i) => <span key={i} className={free && free.mult === i + 1 ? 'now' : ''}>×{i + 1}</span>)}
        </div>
        <Reels ref={reels} start={START} result={result} />
        <p className="says" role="status"><Message phase={phase} result={result} free={free} canPay={canPay} broke={broke} streak={streak} /></p>
        <div className="panel">
          <dl>
            <div><dt>Balance</dt><dd>{money(shownBalance)}</dd></div>
            <div className={won ? 'hit' : ''}><dt>{free ? 'Bonus win' : 'Win'}</dt><dd>{money(won ? meter : 0)}</dd></div>
            <div><dt>Total bet</dt><dd>{money(bet)}</dd></div>
          </dl>
          <div className="keys">
            <button type="button" className="key" onClick={() => { wakeSound(); sounds.click(); setHelp(true); }}>Pays</button>
            {broke
              ? <button type="button" className="spin" onClick={() => { wakeSound(); sounds.cash(); refill(); }}><span>Refill</span></button>
              : (
                <button type="button" className={`spin ${phase === 'spin' ? 'stop' : ''}`} onClick={press} disabled={!(phase === 'spin' || (phase === 'idle' && canPay))}>
                  <span>{phase === 'spin' ? 'Stop' : 'Spin'}</span>
                </button>
              )}
            <div className="bet" role="group" aria-label="Bet">
              <button type="button" className="key" aria-label="Lower bet" disabled={locked || at === 0} onClick={() => changeBet(-1)}>−</button>
              <button type="button" className="key" aria-label="Raise bet" disabled={locked || at === LINE_BETS.length - 1} onClick={() => changeBet(1)}>+</button>
            </div>
          </div>
        </div>
      </div>

      {help && <Paytable lineBet={lineBet} onClose={() => setHelp(false)} />}
      {phase === 'bigwin' && <BigWin amount={result.total} bet={bet} onClose={() => afterWin.current?.()} />}
      {phase === 'intro' && <BonusIntro free={free} onClose={() => { wakeSound(); setPhase('idle'); }} />}
      {phase === 'outro' && (
        <BonusEnd
          ended={result.ended}
          bet={bet}
          onClose={() => {
            setView({ free: null });
            setResult(null);
            setPhase('idle');
          }}
        />
      )}
    </main>
  );
}

function Message({ phase, result, free, canPay, broke, streak }) {
  const left = free && (['Last free spin', '1 free spin left'][free.left] || `${free.left} free spins left`);
  if (phase === 'spin') return left || 'Good luck!';
  if (result?.spins) return result.wasFree ? `${result.spins} more free spins!` : `${result.scatters} scarabs! Bonus unlocked`;
  if (result?.total) {
    // הפסד חלקי לא מוצג כזכייה
    if (result.total < result.cost) return `${money(result.total)} back of ${money(result.cost)} bet`;
    const top = result.wins.reduce((a, b) => (b.amount > (a?.amount || 0) ? b : a), null);
    return <><b>Win {money(result.total)}</b>{top && streak < 2 && ` · ${top.count} × ${NAMES[top.symbol]}`}{result.mult > 1 && ` · ×${result.mult}`}{streak > 1 && <b className="streak"> · {streak} wins in a row!</b>}</>;
  }
  if (left) return left;
  if (broke) return 'Out of coins. Take a new stack, free.';
  if (!canPay) return 'Not enough coins for this bet. Try a lower one.';
  return result ? 'No win this time' : '20 lines · 3 scarabs start the bonus';
}
