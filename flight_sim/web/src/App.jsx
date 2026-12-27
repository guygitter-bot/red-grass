import { Suspense, lazy, useEffect, useState } from 'react';
import Home from './screens/Home.jsx';
import { load, save } from './lib/store.js';
import { isTouch, lastRun, pickTier } from './lib/quality.js';

const Flight = lazy(() => import('./screens/Flight.jsx'));

export default function App() {
  const [set, setSet] = useState(load);
  const [flying, setFlying] = useState(false);
  const [crash, setCrash] = useState(null);
  useEffect(() => {
    save(set);
  }, [set]);
  useEffect(() => {
    lastRun().then(setCrash);
    // המנוע נטען ברקע, כדי שההמראה תהיה מהירה
    const t = setTimeout(() => {
      import('./screens/Flight.jsx').catch(() => {});
    }, 900);
    return () => {
      clearTimeout(t);
    };
  }, []);
  const change = (p) => setSet((s) => ({ ...s, ...p }));
  if (flying) {
    return (
      <Suspense fallback={<div className="flight grid place-items-center">רגע…</div>}>
        <Flight set={set} change={change} tier={pickTier({ touch: isTouch(), crashed: crash?.crashed || flying === 'low', pref: set.quality })} onHome={() => {
          setFlying(false);
          setCrash(null);
        }} />
      </Suspense>
    );
  }
  return <Home set={set} change={change} crashed={crash?.crashed} onFly={() => setFlying(true)} />;
}
