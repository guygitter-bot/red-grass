import { useCallback, useEffect, useState } from 'react';
import { START_MONEY, loadState, money, saveState } from './lib/store';
import { setMusic, setSound, wakeSound } from './lib/sound';
import { art } from './lib/art';
import Lobby from './screens/Lobby';
import Nefer from './screens/Nefer';

const SCREENS = { nefer: Nefer };
const route = () => window.location.hash.replace(/^#\//, '');

function Toggle({ on, label, onClick, children }) {
  return (
    <button type="button" className="toggle" aria-pressed={on} aria-label={label} title={`${label} ${on ? 'on' : 'off'}`} onClick={onClick}>
      <svg viewBox="0 0 24 24" aria-hidden="true">{children}{!on && <path className="slash" d="M3 3l18 18" />}</svg>
    </button>
  );
}

export default function App() {
  const [wallet, setWallet] = useState(loadState);
  const [held, setHeld] = useState(0); // זכייה שכבר נשמרה אבל הגלגלים עוד לא הראו אותה
  const [path, setPath] = useState(route);

  useEffect(() => {
    const onHash = () => {
      setPath(route());
      window.scrollTo(0, 0);
    };
    window.addEventListener('hashchange', onHash);
    return () => window.removeEventListener('hashchange', onHash);
  }, []);

  useEffect(() => {
    setSound(wallet.sound);
    setMusic(wallet.music);
  }, [wallet.sound, wallet.music]);

  // הדפדפן מרשה קול רק אחרי נגיעה ראשונה, אז המוזיקה מתחילה בה
  useEffect(() => {
    window.addEventListener('pointerup', wakeSound);
    window.addEventListener('keydown', wakeSound);
    return () => {
      window.removeEventListener('pointerup', wakeSound);
      window.removeEventListener('keydown', wakeSound);
    };
  }, []);

  const update = useCallback((patch) => {
    setWallet((w) => ({ ...w, ...patch }));
    // השמירה מיד, לא אחרי הציור – כדי שסגירה באמצע לא תאבד כלום
    saveState({ ...loadState(), ...patch });
  }, []);
  const refill = () => update({ balance: START_MONEY });

  const Screen = SCREENS[path];
  const shown = wallet.balance - held;
  return (
    <div className="app">
      <nav className="topbar">
        {Screen ? <a href="#/">Lobby</a> : <span />}
        <span className="note">Virtual coins only</span>
        <span className="purse"><img src={art('coin')} alt="Balance" /><b>{money(shown)}</b></span>
        <Toggle on={wallet.sound && wallet.music} label="Music" onClick={() => update(wallet.sound ? { music: !wallet.music } : { sound: true, music: true })}>
          <path d="M9 18V6l10-2v12" /><circle cx="6.5" cy="18" r="2.5" /><circle cx="16.5" cy="16" r="2.5" />
        </Toggle>
        <Toggle on={wallet.sound} label="Sound" onClick={() => update({ sound: !wallet.sound })}>
          <path d="M4 9v6h4l5 4V5L8 9z" /><path d="M16 9a4 4 0 0 1 0 6M18.5 6.5a8 8 0 0 1 0 11" />
        </Toggle>
      </nav>
      {Screen
        ? <Screen wallet={wallet} shownBalance={shown} update={update} setHeld={setHeld} refill={refill} />
        : <Lobby wallet={wallet} refill={refill} />}
    </div>
  );
}
