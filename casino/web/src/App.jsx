import { useCallback, useEffect, useState } from 'react';
import { START_MONEY, loadState, money, saveState } from './lib/store';
import { setSound, wakeSound } from './lib/sound';
import { isDark, toggleTheme } from './lib/theme';
import { SymbolDefs } from './components/Symbols';
import Lobby from './screens/Lobby';
import Nefer from './screens/Nefer';

const SCREENS = { nefer: Nefer };
const route = () => window.location.hash.replace(/^#\//, '');

export default function App() {
  const [wallet, setWallet] = useState(loadState);
  const [held, setHeld] = useState(0); // זכייה שכבר נשמרה אבל הגלגלים עוד לא הראו אותה
  const [path, setPath] = useState(route);
  const [dark, setDark] = useState(isDark);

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
  return (
    <div className="flex min-h-dvh flex-col bg-page text-ink">
      <SymbolDefs />
      <nav className="topbar">
        {Screen
          ? <a href="#/" className="top-btn">לכל המשחקים</a>
          : <span className="font-display text-xl">קזינו כאילו</span>}
        <span className="purse" aria-label={`יתרה ${wallet.balance - held} מטבעות וירטואליים`}>
          <i aria-hidden="true" />{money(wallet.balance - held)}
        </span>
        <span className="flex gap-1">
          <button type="button" className="top-btn" aria-pressed={wallet.sound} onClick={() => { wakeSound(); update({ sound: !wallet.sound }); }}>
            {wallet.sound ? 'להשתיק' : 'עם קול'}
          </button>
          <button type="button" className="top-btn" onClick={() => setDark(toggleTheme())}>{dark ? 'יום' : 'לילה'}</button>
        </span>
      </nav>
      {Screen
        ? <Screen wallet={wallet} update={update} setHeld={setHeld} refill={refill} />
        : <Lobby wallet={wallet} refill={refill} />}
      {Screen && <p className="note">כסף וירטואלי בלבד. אין כאן כסף אמיתי ואין מה למשוך.</p>}
    </div>
  );
}
