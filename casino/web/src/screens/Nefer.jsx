import { useEffect, useRef, useState } from 'react';
import { LINE_BETS, MAX_MULT, playRound, gridAt, totalBet } from '../lib/slot';
import { isBroke, money } from '../lib/store';
import { sounds, wakeSound } from '../lib/sound';
import { MoonPhase, NAMES, Sym } from '../components/Symbols';
import Reels from '../components/Reels';
import Sheet from '../components/Sheet';
import Paytable from '../components/Paytable';

const START = gridAt([3, 11, 20, 8, 29]);
const wait = (ms) => new Promise((r) => { setTimeout(r, ms); });

function rng() {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 4294967296;
}

export default function Nefer({ wallet, update, setHeld, refill }) {
  const { balance, nefer } = wallet;
  // מה שמוצג בזמן שהגלגלים עוד מסתובבים (הכסף עצמו כבר עודכן ונשמר)
  const [view, setView] = useState({ free: nefer.free });
  const [phase, setPhase] = useState(nefer.free ? 'intro' : 'idle'); // idle | spin | intro | outro
  const [result, setResult] = useState(null);
  const [help, setHelp] = useState(false);
  const reels = useRef(null);
  const alive = useRef(true);
  const busy = useRef(false);

  useEffect(() => {
    alive.current = true;
    return () => {
      alive.current = false;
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
    setHeld(0);
    setResult(r);
    if (r.total >= r.cost && r.total > 0) sounds.win(r.total / totalBet(r.wasFree ? nefer.free.lineBet : nefer.lineBet));
    if (r.wasFree && !r.ended) setView({ free: state.free });
    if (r.spins && !r.wasFree) {
      sounds.bonus();
      await wait(1500);
      if (!alive.current) return;
      setView({ free: state.free });
      setPhase('intro');
    } else if (r.ended) {
      await wait(1500);
      if (!alive.current) return;
      setPhase('outro');
    } else {
      setPhase('idle');
    }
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
    const timer = setTimeout(() => { spin(); }, result?.total ? 1700 : 650);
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

  return (
    <main className={`slot ${free ? 'bonus' : ''}`}>
      <div className="sky" aria-hidden="true" />
      <header className="slot-head">
        <Sym id="queen" className="portrait" />
        <div>
          <h1 className="font-display">נֶפֶר והירח המתמלא</h1>
          <div className="phases" aria-label={free ? `זכיות פי ${free.mult}` : 'הירח מתמלא בסיבובי החינם'}>
            {Array.from({ length: MAX_MULT }, (_, i) => (
              <span key={i} className={free && free.mult === i + 1 ? 'now' : ''}>
                <MoonPhase phase={i + 1} /><b dir="ltr">×{i + 1}</b>
              </span>
            ))}
          </div>
        </div>
      </header>

      <Reels ref={reels} start={START} result={result} />

      <div className="controls">
        <p className="says" role="status"><Message phase={phase} result={result} free={free} canPay={canPay} broke={isBroke(balance)} /></p>
        <div className="row">
          <div className="bet">
            <span id="bet-label">הימור לסיבוב</span>
            <div role="group" aria-labelledby="bet-label">
              <button type="button" aria-label="להגדיל הימור" disabled={locked || at === LINE_BETS.length - 1} onClick={() => changeBet(1)}>+</button>
              <strong>{money(bet)}</strong>
              <button type="button" aria-label="להקטין הימור" disabled={locked || at === 0} onClick={() => changeBet(-1)}>−</button>
            </div>
          </div>
          {!canPay && phase === 'idle' && isBroke(balance)
            ? <button type="button" className="spin refill" onClick={() => { wakeSound(); refill(); }}>ערימה חדשה</button>
            : (
              <button type="button" className="spin" onClick={press} disabled={phase === 'intro' || phase === 'outro' || (phase === 'idle' && !canPay)}>
                {phase === 'spin' ? 'עצירה' : 'סיבוב'}
              </button>
            )}
          <button type="button" className="info" onClick={() => setHelp(true)}>טבלת תשלומים</button>
        </div>
      </div>

      {help && <Paytable lineBet={lineBet} onClose={() => setHelp(false)} />}
      {phase === 'intro' && (
        <Sheet title={free.left === 1 ? 'סיבוב חינם אחד' : `${free.left} סיבובי חינם`} action="להתחיל" onClose={() => { wakeSound(); setPhase('idle'); }}>
          <MoonPhase phase={free.mult} className="mx-auto w-28" />
          <p className="text-center">כל זכייה ממלאת את הירח ומגדילה את הזכיות הבאות, עד פי {MAX_MULT}.</p>
        </Sheet>
      )}
      {phase === 'outro' && (
        <Sheet
          title="הבונוס נגמר"
          action="חזרה למשחק"
          onClose={() => {
            setView({ free: null });
            setResult(null);
            setPhase('idle');
          }}
        >
          <p className="text-center">ב־{result.ended.total} סיבובי חינם זכית ב־</p>
          <p className="font-display text-center text-5xl">{money(result.ended.won)}</p>
        </Sheet>
      )}
    </main>
  );
}

function Message({ phase, result, free, canPay, broke }) {
  const left = free && (['סיבוב החינם האחרון', 'נשאר סיבוב חינם אחד'][free.left] || `נשארו ${free.left} סיבובי חינם`);
  if (phase === 'spin' && !result) return left || 'בהצלחה!';
  if (result?.spins) return result.wasFree ? `עוד ${result.spins} סיבובי חינם!` : `${result.moons} ירחים! נפתח הבונוס`;
  if (result?.total) {
    // הפסד חלקי לא מוצג כזכייה
    if (result.total < result.cost) return `חזרו ${money(result.total)} מתוך ${money(result.cost)}`;
    const top = result.wins.reduce((a, b) => (b.amount > (a?.amount || 0) ? b : a), null);
    return <><b>זכית ב־{money(result.total)}</b>{top && ` · ${top.count} × ${NAMES[top.symbol]}`}{result.mult > 1 && ` · פי ${result.mult}`}</>;
  }
  if (left) return left;
  if (broke) return 'נגמרו המטבעות. קחו ערימה חדשה, בחינם.';
  if (!canPay) return 'אין מספיק מטבעות להימור הזה. אפשר להקטין אותו.';
  return result ? 'הפעם לא. עוד סיבוב?' : 'לוחצים על סיבוב כדי להתחיל';
}
