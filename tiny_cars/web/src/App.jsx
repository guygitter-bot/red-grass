import { useCallback, useEffect, useRef, useState } from 'react';
import { COLORS, isOpen, load, nextLevel, save, totalStars, withResult } from './lib/progress.js';
import { isTouch, lastRun, pickTier, STEPS, TIERS } from './lib/quality.js';
import { LIVES, starsFor } from './lib/sim.js';
import { play, setEngine, setSound, suspend, unlock } from './lib/sound.js';
import { LEVELS, WORLDS, worldById } from './lib/worlds.js';
import { Heart, Icon, Star } from './Icons.jsx';

const base = import.meta.env.BASE_URL;

export default function App() {
  const canvas = useRef(null);
  const stage = useRef(null);
  const bar = useRef(null);
  const [saved, setSaved] = useState(load);
  const [ready, setReady] = useState(false);
  // null עד שבדקנו אם הפעם הקודמת קרסה
  const [health, setHealth] = useState(null);
  const [stepName, setStepName] = useState('start');
  const making = useRef(null);
  const [failed, setFailed] = useState('');
  const [screen, setScreen] = useState('home'); // home | play | paused | over | done
  const [level, setLevel] = useState(() => nextLevel(saved, saved.world));
  const [busy, setBusy] = useState(true);
  const [count, setCount] = useState(null);
  const [hud, setHud] = useState({ coins: 0, total: 0, lives: LIVES });
  const [result, setResult] = useState(null);
  const [colors, setColors] = useState(false);
  const live = useRef({});
  live.current = { saved, level, screen, count };
  const world = worldById(saved.world);

  const keep = useCallback((fn) => {
    setSaved((p) => {
      const n = fn(p);
      save(n);
      return n;
    });
  }, []);

  useEffect(() => {
    lastRun().then(setHealth);
  }, []);
  const tier = health && TIERS[pickTier({ touch: isTouch(), crashed: health.crashed })];

  // הבמה (Three.js כבד) נטענת פעם אחת: במחשב מיד, ובטלפון רק כשלוחצים "יוצאים לדרך"
  const makeStage = useCallback(() => {
    making.current ||= (async () => {
    const onEvent = (e, st, track) => {
      play(e);
      if (['coin', 'hit', 'fall'].includes(e)) {
        setHud({ coins: st.coins.size, total: track.coins.length, lives: st.lives });
        if (e !== 'coin') navigator.vibrate?.(e === 'hit' ? 90 : 50);
      }
      if (e === 'over') {
        suspend();
        setScreen('over');
      }
      if (e === 'done') {
        suspend();
        const stars = starsFor(st, track);
        const { saved: p, level: l } = live.current;
        setResult({ stars, coins: st.coins.size, total: track.coins.length, falls: st.falls });
        const next = withResult(p, p.world, l, stars, st.coins.size);
        save(next);
        setSaved(next);
        setScreen('done');
      }
    };
    const onState = (st, track) => {
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, st.s / track.finish)})`;
      setEngine(live.current.screen === 'play' && st.phase === 'drive' ? stage.current?.speed() ?? 0 : 0);
    };
      const onFail = (why) => {
        suspend();
        setFailed(`המשחק היה כבד מדי למכשיר (${STEPS[why]}). בפעם הבאה הוא ייפתח במצב קל יותר`);
      };
      try {
        const { createStage } = await import('./three/stage.js');
        await document.fonts?.load?.('900 40px Rubik', 'סיום').catch(() => {});
        const made = await createStage(canvas.current, { tier, onEvent, onState, onFail, onStep: setStepName });
        stage.current = made;
        window.__stage = made;
        setReady(true);
        return true;
      } catch (err) {
        console.error(err);
        setFailed(/webgl/i.test(String(err)) ? 'הדפדפן הזה לא מצליח להציג גרפיקה תלת־ממדית' : 'המשחק לא נטען. בדקו את החיבור לאינטרנט ונסו שוב');
        return false;
      }
    })();
    return making.current;
  }, [tier]);
  useEffect(() => {
    if (tier?.demo) makeStage();
  }, [tier, makeStage]);
  useEffect(() => () => {
    making.current = null;
    stage.current?.dispose();
    stage.current = null;
  }, []);

  useEffect(() => {
    if (ready) stage.current?.setColor(COLORS.find((c) => c.id === saved.color)?.hex || null);
  }, [ready, saved.color]);
  useEffect(() => {
    setSound(saved.sound);
  }, [saved.sound]);

  // במסך הבית במחשב: המכונית נוסעת לבד בעולם שנבחר. בטלפון – תמונה, בלי לצייר כלום
  useEffect(() => {
    if (!ready || screen !== 'home') return undefined;
    if (!tier.demo) {
      stage.current.rest();
      return undefined;
    }
    let dead = false;
    setBusy(true);
    stage.current.load(saved.world, 1, 'demo')
      .then((ok) => {
        if (ok && !dead) setBusy(false);
      })
      .catch(() => {
        if (!dead) setFailed('העולם לא נטען. בדקו את החיבור לאינטרנט ונסו שוב');
      });
    return () => {
      dead = true;
    };
  }, [ready, screen === 'home', saved.world]); // eslint-disable-line

  const startLevel = useCallback(async (l) => {
    unlock();
    const p = live.current.saved;
    setLevel(l);
    setResult(null);
    setColors(false);
    setBusy(true);
    setScreen('play');
    setCount(null);
    if (!await makeStage()) return;
    try {
      const ok = await stage.current.load(p.world, l, 'play');
      if (!ok) return;
      setHud({ coins: 0, total: stage.current._debug.track.coins.length, lives: LIVES });
      setBusy(false);
      setCount(3);
    } catch {
      setFailed('השלב לא נטען. בדקו את החיבור לאינטרנט ונסו שוב');
    }
  }, [makeStage]);

  useEffect(() => {
    if (count === null || screen !== 'play') return undefined;
    if (count === 0) {
      play('go');
      stage.current?.start();
      keep((p) => ({ ...p, seenHelp: true }));
      const t = setTimeout(() => setCount(null), 700);
      return () => clearTimeout(t);
    }
    play('count');
    const t = setTimeout(() => setCount((c) => c - 1), 650);
    return () => clearTimeout(t);
  }, [count, screen, keep]);

  const pause = useCallback(() => {
    if (live.current.screen !== 'play') return;
    stage.current?.pause(true);
    suspend();
    setScreen('paused');
  }, []);
  const resume = useCallback(() => {
    unlock();
    setCount((c) => (c === null || c === 0 ? 1 : c));
    setScreen('play');
  }, []);
  const home = useCallback(() => {
    suspend();
    setCount(null);
    setResult(null);
    setScreen('home');
    const p = live.current.saved;
    setLevel(nextLevel(p, p.world));
  }, []);

  // היגוי: גרירה בכל מקום על המסך, או חצים / A-D
  useEffect(() => {
    const keys = new Set();
    const apply = () => {
      const r = keys.has('ArrowRight') || keys.has('KeyD');
      const l = keys.has('ArrowLeft') || keys.has('KeyA');
      stage.current?.dir((r ? 1 : 0) - (l ? 1 : 0));
    };
    const down = (e) => {
      if (e.code === 'Escape' || e.code === 'KeyP') {
        if (live.current.screen === 'paused') resume();
        else pause();
        return;
      }
      if (live.current.screen === 'play' && e.code.startsWith('Arrow')) e.preventDefault();
      keys.add(e.code);
      apply();
    };
    const up = (e) => {
      keys.delete(e.code);
      apply();
    };
    const clear = () => {
      keys.clear();
      apply();
    };
    const hide = () => {
      if (document.hidden) {
        clear();
        pause();
      }
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', clear);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', clear);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [pause, resume]);

  const finger = useRef(null);
  const drag = {
    onPointerDown: (e) => {
      finger.current = { id: e.pointerId, x: e.clientX };
      e.currentTarget.setPointerCapture?.(e.pointerId);
    },
    onPointerMove: (e) => {
      if (finger.current?.id !== e.pointerId) return;
      stage.current?.drag(e.clientX - finger.current.x);
      finger.current.x = e.clientX;
    },
    onPointerUp: () => {
      finger.current = null;
    },
    onPointerCancel: () => {
      finger.current = null;
    },
  };

  const chooseWorld = (id) => {
    unlock();
    play('tap');
    keep((p) => ({ ...p, world: id }));
    setLevel(nextLevel(saved, id));
  };
  const stars = totalStars(saved);
  const still = screen === 'home' && !tier?.demo;

  return (
    <div className="app" style={{ '--accent': world.accent }} data-screen={screen}>
      <canvas ref={canvas} className="stage" aria-label="המשחק" />
      {(still || busy || !ready) && !failed && (
        <div className="cover" style={{ backgroundImage: `url(${base}assets/still_${world.id}.webp)` }}>
          {!still && <div className="loading" role="status"><i />{STEPS[stepName]}</div>}
        </div>
      )}
      {failed && (
        <div className="cover"><div className="panel small" role="alert">
          <h2>אופס</h2><p>{failed}</p>
          <button type="button" className="key go" onClick={() => window.location.reload()}>לנסות שוב</button>
        </div></div>
      )}

      {screen === 'home' && !failed && (
        <main className="home">
          <header>
            <h1>מכונית קטנה</h1>
            <div className="tools">
              <span className="tally" aria-label={`${stars} כוכבים`}><Star on />{stars}</span>
              <button type="button" className="round" aria-label="צבע המכונית" aria-expanded={colors} onClick={() => setColors((v) => !v)}><Icon name="paint" /></button>
              <SoundButton saved={saved} keep={keep} />
            </div>
          </header>
          {colors && (
            <div className="panel colors">
              <h2>צבע המכונית</h2>
              <div>
                {COLORS.map((c) => {
                  const open = stars >= c.need;
                  return (
                    <button type="button" key={c.id} disabled={!open} aria-pressed={saved.color === c.id} onClick={() => { play('tap'); keep((p) => ({ ...p, color: c.id })); }}>
                      <i style={{ background: c.hex || '#1b93b4' }} />
                      {open ? c.name : <span className="need"><Star on />{c.need}</span>}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <section className="dock">
            {health?.crashed && <p className="note">מצב קל{health.step && `: בפעם הקודמת המשחק נעצר בשלב „${STEPS[health.step]}”`}</p>}
            <div className="worlds" role="radiogroup" aria-label="בחירת עולם">
              {WORLDS.map((w) => {
                const got = saved.stars[w.id].reduce((a, b) => a + b, 0);
                const on = w.id === world.id;
                return (
                  <button
                    type="button" key={w.id} role="radio" aria-checked={on} className="world"
                    ref={on ? (el) => { el?.scrollIntoView({ block: 'nearest', inline: 'center', behavior: 'smooth' }); } : undefined}
                    onClick={() => chooseWorld(w.id)}
                  >
                    <img src={`${base}assets/th_${w.id}.webp`} alt="" draggable="false" />
                    <b>{w.name}</b>
                    <span><Star on />{got}/{LEVELS * 3}</span>
                  </button>
                );
              })}
            </div>
            <div className="levels" role="group" aria-label={`שלבים: ${world.name}`}>
              {saved.stars[world.id].map((s, i) => {
                const open = isOpen(saved, world.id, i);
                return (
                  <button type="button" key={i} disabled={!open} aria-pressed={level === i} aria-label={`שלב ${i + 1}, ${open ? `${s} כוכבים` : 'נעול'}`} onClick={() => { play('tap'); setLevel(i); }}>
                    {open ? i + 1 : <Icon name="lock" />}
                    <small>{[0, 1, 2].map((k) => <Star key={k} on={k < s} />)}</small>
                  </button>
                );
              })}
            </div>
            <button type="button" className="key go big" disabled={!tier || (tier.demo && !ready)} onClick={() => startLevel(level)}>יוצאים לדרך</button>
          </section>
        </main>
      )}

      {screen !== 'home' && !failed && (
        <>
          <div className="touch" {...drag} />
          <div className="hud">
            <button type="button" className="round" aria-label="עצירה" onClick={pause}><Icon name="pause" /></button>
            <div className="mid">
              <div className="bar" role="progressbar" aria-label="התקדמות במסלול"><i ref={bar} /></div>
              <div className="lives" aria-label={`נשארו ${hud.lives} לבבות`}>{[0, 1, 2].map((k) => <Heart key={k} on={k < hud.lives} />)}</div>
            </div>
            <span className="tally"><Star on /><bdi dir="ltr">{hud.coins}/{hud.total}</bdi></span>
          </div>
          {screen === 'play' && count !== null && !busy && <div className="count" key={count}>{count || 'סע!'}</div>}
          {screen === 'play' && !saved.seenHelp && !busy && count !== null && count > 0 && (
            <div className="help"><Icon name="finger" /><p>גררו את האצבע ימינה ושמאלה כדי להישאר על הקרש<span>במחשב: מקשי החצים</span></p></div>
          )}
        </>
      )}

      {screen === 'paused' && (
        <Sheet title="עצרנו רגע">
          <button type="button" className="key go" onClick={resume}>להמשיך</button>
          <button type="button" className="key" onClick={() => startLevel(level)}>מההתחלה</button>
          <button type="button" className="key" onClick={home}>לבחירת עולם</button>
        </Sheet>
      )}
      {screen === 'over' && (
        <Sheet title="נגמרו הלבבות" text="בעיקולים המכונית נדחפת החוצה, אז כדאי לגרור קצת פנימה">
          <button type="button" className="key go" onClick={() => startLevel(level)}>לנסות שוב</button>
          <button type="button" className="key" onClick={home}>לבחירת עולם</button>
        </Sheet>
      )}
      {screen === 'done' && result && (
        <Sheet title={['', 'הגעת!', 'נסיעה יפה!', 'נסיעה מושלמת!'][result.stars]}>
          <div className="trio" aria-label={`${result.stars} כוכבים`}>{[0, 1, 2].map((k) => <Star key={k} on={k < result.stars} />)}</div>
          <ul className="goals">
            <li data-on>הגעת לסיום</li>
            <li data-on={result.falls === 0 || undefined}>בלי ליפול{result.falls > 0 && <em>{result.falls === 1 ? 'נפילה אחת' : `${result.falls} נפילות`}</em>}</li>
            <li data-on={result.coins >= result.total * 0.7 || undefined}>לאסוף {Math.ceil(result.total * 0.7)} כוכבי זהב<em>{result.coins}</em></li>
          </ul>
          {level + 1 < LEVELS && <button type="button" className="key go" onClick={() => startLevel(level + 1)}>לשלב {level + 2}</button>}
          <button type="button" className={level + 1 < LEVELS ? 'key' : 'key go'} onClick={home}>לבחירת עולם</button>
          <button type="button" className="key" onClick={() => startLevel(level)}>שוב את השלב הזה</button>
        </Sheet>
      )}
    </div>
  );
}

function SoundButton({ saved, keep }) {
  return (
    <button type="button" className="round" aria-label={saved.sound ? 'להשתיק' : 'להפעיל צלילים'} onClick={() => { unlock(); keep((p) => ({ ...p, sound: !p.sound })); }}>
      <Icon name={saved.sound ? 'sound' : 'mute'} />
    </button>
  );
}

function Sheet({ title, text, children }) {
  return (
    <div className="shade" role="dialog" aria-modal="true" aria-label={title}>
      <div className="panel"><h2>{title}</h2>{text && <p>{text}</p>}{children}</div>
    </div>
  );
}
