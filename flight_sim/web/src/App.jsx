import { Suspense, lazy, useEffect, useState } from 'react';
import Cockpit from './screens/Cockpit.jsx';
import Home from './screens/Home.jsx';
import { load, save } from './lib/store.js';
import { missionsFor } from './lib/missions.js';
import { isTouch, lastRun, pickTier } from './lib/quality.js';

const Flight = lazy(() => import('./screens/Flight.jsx'));
const Yachting = lazy(() => import('./sea/Yachting.jsx'));

export default function App() {
  const [set, setSet] = useState(load);
  const [menu, setMenu] = useState(false);
  const [flying, setFlying] = useState(false);
  const [sea, setSea] = useState(false); // סימולטור היאכטה הנסתר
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
  // כפתור "אחורה" של הטלפון מחזיר מהתפריט או מהיאכטה לתא הטייס
  useEffect(() => {
    const back = () => {
      setMenu(false);
      setSea(false);
    };
    addEventListener('popstate', back);
    return () => {
      removeEventListener('popstate', back);
    };
  }, []);
  const toMenu = () => {
    if (!history.state?.menu) history.pushState({ menu: true }, '');
    setMenu(true);
  };
  const toCockpit = () => {
    if (history.state?.menu) history.back();
    setMenu(false);
    setSea(false);
  };
  const change = (p) => setSet((s) => ({ ...s, ...p }));
  const land = (then) => {
    setFlying(false);
    setCrash(null);
    then();
  };
  // המסך שנבחר בלוח המכשירים: המראה מיד, משימות או טיסה חופשית
  const open = (id) => {
    if (id === 'go') {
      setFlying(true);
      return;
    }
    if (id === 'sea') {
      if (!history.state?.menu) history.pushState({ menu: true }, '');
      setSea(true);
      return;
    }
    if (id === 'free') change({ mission: null });
    else if (!set.mission) change({ mission: missionsFor(set.plane)[0].id });
    toMenu();
  };
  if (flying) {
    return (
      <Suspense fallback={<div className="flight grid place-items-center">רגע…</div>}>
        <Flight set={set} change={change} tier={pickTier({ touch: isTouch(), crashed: crash?.crashed || flying === 'low', pref: set.quality })} onHome={() => land(toCockpit)} onMenu={() => land(toMenu)} />
      </Suspense>
    );
  }
  if (sea) {
    return (
      <Suspense fallback={<div className="flight grid place-items-center">רגע…</div>}>
        <Yachting sound={set.sound} setSound={(sound) => change({ sound })} quality={set.quality} crashed={crash?.crashed} onBack={toCockpit} />
      </Suspense>
    );
  }
  if (!menu) return <Cockpit set={set} crashed={crash?.crashed} onOpen={open} />;
  return <Home set={set} change={change} onBack={toCockpit} onFly={() => setFlying(true)} />;
}
