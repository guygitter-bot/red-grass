import { useCallback, useEffect, useState } from 'react';
import { START_MONEY, loadState, money, saveState } from './lib/store';
import { setSound, wakeSound } from './lib/sound';
import { art } from './lib/art';
import Lobby from './screens/Lobby';
import Nefer from './screens/Nefer';

const SCREENS = { nefer: Nefer };
const route = () => window.location.hash.replace(/^#\//, '');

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
  }, [wallet.sound]);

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
        <button type="button" onClick={() => { wakeSound(); update({ sound: !wallet.sound }); }}>{wallet.sound ? 'Sound on' : 'Sound off'}</button>
      </nav>
      {Screen
        ? <Screen wallet={wallet} shownBalance={shown} update={update} setHeld={setHeld} refill={refill} />
        : <Lobby wallet={wallet} refill={refill} />}
    </div>
  );
}
