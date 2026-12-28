import { Suspense, lazy, useEffect, useState } from 'react';
import Cockpit from './screens/Cockpit.jsx';
import Home from './screens/Home.jsx';
import Sims from './screens/Sims.jsx';
import { load, save } from './lib/store.js';
import { PARENT, pathTo } from './lib/sims.js';
import { missionsFor } from './lib/missions.js';
import './lib/back.js';
import { isTouch, lastRun, pickTier } from './lib/quality.js';

const Flight = lazy(() => import('./screens/Flight.jsx'));
const Yachting = lazy(() => import('./sea/Yachting.jsx'));
const Railway = lazy(() => import('./rail/Railway.jsx'));

/** המסך שרשום בהיסטוריה של הדפדפן */
const here = () => (PARENT[history.state?.at] ? history.state.at : 'sims');

export default function App() {
  const [set, setSet] = useState(load);
  const [at, setAt] = useState(here); // sims = בחירת סימולטור, cockpit, menu, sea, train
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
  // כפתור "אחורה" של הטלפון חוזר מסך אחד
  useEffect(() => {
    const back = () => {
      setAt(here());
    };
    addEventListener('popstate', back);
    return () => {
      removeEventListener('popstate', back);
    };
  }, []);
  const go = (to) => {
    for (const p of pathTo(to, at)) history.pushState({ at: p }, '');
    setAt(to);
  };
  const back = () => history.back();
  const toCockpit = () => {
    if (at === 'menu') {
      history.back();
      setAt('cockpit');
    } else go('cockpit');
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
      history.pushState({ at: 'sea' }, '');
      setAt('sea');
      return;
    }
    if (id === 'free') change({ mission: null });
    else if (!set.mission) change({ mission: missionsFor(set.plane)[0].id });
    go('menu');
  };
  if (flying) {
    return (
      <Suspense fallback={<div className="flight grid place-items-center">רגע…</div>}>
        <Flight set={set} change={change} tier={pickTier({ touch: isTouch(), crashed: flying === 'low' || crash?.crashed, pref: set.quality })} onHome={() => land(toCockpit)} onMenu={() => land(() => go('menu'))} />
      </Suspense>
    );
  }
  if (at === 'sims') return <Sims onOpen={go} />;
  if (at === 'sea') {
    return (
      <Suspense fallback={<div className="flight grid place-items-center">רגע…</div>}>
        <Yachting sound={set.sound} setSound={(sound) => change({ sound })} quality={set.quality} crashed={crash?.crashed} onBack={back} />
      </Suspense>
    );
  }
  if (at === 'train') {
    return (
      <Suspense fallback={<div className="flight grid place-items-center">רגע…</div>}>
        <Railway sound={set.sound} setSound={(sound) => change({ sound })} quality={set.quality} crashed={crash?.crashed} onBack={back} />
      </Suspense>
    );
  }
  if (at === 'cockpit') return <Cockpit set={set} crashed={(crash?.crashed ?? null) !== null} onOpen={open} onBack={back} />;
  return <Home set={set} change={change} onBack={back} onFly={() => setFlying(true)} />;
}
