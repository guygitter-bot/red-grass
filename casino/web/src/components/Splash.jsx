import { useEffect, useRef } from 'react';
import { art } from '../lib/art';
import { sounds } from '../lib/sound';
import { GoldNumber, useCount } from './Digits';
import CoinShower from './CoinShower';

// מסך חגיגי מעל המכונה: כותרת זהב, מספר, וכפתור
function Splash({ title, label, onClose, action, children, coins }) {
  const box = useRef(null);
  useEffect(() => {
    const el = box.current;
    el.showModal();
    return () => el.close();
  }, []);
  return (
    <dialog ref={box} className="splash" aria-label={label} onCancel={(e) => { e.preventDefault(); onClose(); }}>
      <div className="burst" aria-hidden="true" />
      {coins > 0 && <CoinShower count={coins} />}
      <div className="splash-body">
        <img className="splash-title" src={art(title)} alt={label} />
        {children}
        <button type="button" className="btn-gold" onClick={onClose}>{action}</button>
      </div>
    </dialog>
  );
}

const TIERS = [['legend', 'Epic win', 60], ['huge', 'Huge win', 25], ['big', 'Big win', 10]];
export const tierOf = (win, bet) => TIERS.find(([, , at]) => win >= bet * at);

export function BigWin({ amount, bet, onClose }) {
  const [title, label] = tierOf(amount, bet);
  const value = useCount(amount, title === 'big' ? 2200 : 3600);
  useEffect(() => sounds.big(), []);
  return (
    <Splash title={title} label={label} action="Collect" onClose={onClose} coins={title === 'big' ? 40 : 70}>
      <GoldNumber value={value} />
    </Splash>
  );
}

export function BonusIntro({ free, onClose }) {
  return (
    <Splash title="free" label="Free spins" action="Start" onClose={onClose} coins={0}>
      <GoldNumber value={free.left} />
      <p>Every winning free spin raises the multiplier, up to ×5.</p>
    </Splash>
  );
}

export function BonusEnd({ ended, bet, onClose }) {
  const value = useCount(ended.won, 2200);
  useEffect(() => (ended.won >= bet * 5 ? sounds.big() : undefined), [ended, bet]);
  return (
    <Splash title="free" label="Bonus complete" action="Collect" onClose={onClose} coins={ended.won >= bet * 5 ? 50 : 0}>
      <p>{ended.total} free spins paid</p>
      <GoldNumber value={value} />
    </Splash>
  );
}
