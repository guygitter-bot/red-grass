import { useCallback, useEffect, useRef, useState } from 'react';
import { CODE_RE, RUDE, standings } from '../../api/model.js';
import { Controls } from './Controls.jsx';
import { GiftButton, Ink, Presents } from './Gifts.jsx';
import { ITEMS, packFx, TIME } from './lib/items.js';
import { clockText, COLORS, isOpen, load, nextLevel, save, totalStars, waitingPresents, withResult } from './lib/progress.js';
import { isTouch, lastRun, pickTier, STEPS, TIERS } from './lib/quality.js';
import { LIVES, starsFor } from './lib/sim.js';
import { connect, newRace } from './lib/net.js';
import { rankOf } from './lib/rivals.js';
import { Lobby, Podium, RaceBar, RaceMenu } from './Race.jsx';
import { play, setEngine, setSound, suspend, unlock } from './lib/sound.js';
import { LEVELS, WORLDS, worldById } from './lib/worlds.js';
import { Heart, Icon, Star } from './Icons.jsx';

const base = import.meta.env.BASE_URL;

export default function App() {
  const canvas = useRef(null);
  const stage = useRef(null);
  const bar = useRef(null);
  const speedo = useRef(null);
  const [saved, setSaved] = useState(load);
  const [ready, setReady] = useState(false);
  // null עד שבדקנו אם הפעם הקודמת קרסה
  const [health, setHealth] = useState(null);
  const [stepName, setStepName] = useState('start');
  const making = useRef(null);
  const say = useCallback((text, bad = false) => setShout((s) => ({ text, bad, n: (s?.n || 0) + 1 })), []);
  const [failed, setFailed] = useState('');
  const [screen, setScreen] = useState('home'); // home | play | paused | over | done, ובמרוץ: menu | wait | lobby | race | podium
  const [level, setLevel] = useState(() => nextLevel(saved, saved.world));
  const [busy, setBusy] = useState(true);
  const [count, setCount] = useState(null);
  const [hud, setHud] = useState({ coins: 0, total: 0, lives: LIVES });
  const [result, setResult] = useState(null);
  const [colors, setColors] = useState(false); // false | 'paint' | 'gift'
  // מתנות והשפעות בזמן נסיעה
  const [bag, setBag] = useState({ gifts: [], meter: 0 });
  const [shout, setShout] = useState(null); // מה קרה עכשיו: { text, bad, n }
  const [ink, setInk] = useState(0);
  // מרוץ מול אחרים
  const net = useRef(null);
  const [room, setRoom] = useState(null);
  const [linked, setLinked] = useState(true);
  const [raceError, setRaceError] = useState('');
  const [finished, setFinished] = useState(false);
  const [opening, setOpening] = useState(false);
  const [quitting, setQuitting] = useState(false);
  const dots = useRef({});
  const rank = useRef(null);
  const live = useRef({});
  live.current = { saved, level, screen, count, room };
  const world = worldById(saved.world);
  const raceColor = room?.players.find((p) => p.id === room.you)?.color;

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
      if (ITEMS[e]?.tell) say(e === 'zap' ? 'ברק! התכווצת' : e === 'ink' ? 'דיו!' : ITEMS[e].tell, ['lemon', 'peel', 'zap', 'ink'].includes(e));
      if (e === 'save') say('הבועה הצילה אותך!');
      if (e === 'block') say('נהדף!');
      if (e === 'ink') setInk((n) => n + 1);
      if (e === 'heart') setHud((h) => ({ ...h, lives: st.lives }));
      if (['coin', 'hit', 'fall'].includes(e)) {
        setHud({ coins: st.coins.size, total: track.coins.length, lives: st.lives });
        if (e !== 'coin') navigator.vibrate?.(e === 'hit' ? 90 : 50);
      }
      if (['zap', 'lemon', 'peel', 'smash'].includes(e)) navigator.vibrate?.(60);
      const race = live.current.room;
      if (race) {
        // במרוץ הזמן נמדד לפי השעון המשותף, ברגע שחוצים את הקו
        if (e === 'finish') {
          net.current?.send({ t: 'fin', ms: Math.round(net.current.now() - race.startAt), coins: st.coins.size });
          setFinished(true);
          // הכוכבים מהמרוץ נספרים גם למתנות
          const next = { ...live.current.saved, coins: live.current.saved.coins + st.coins.size };
          save(next);
          setSaved(next);
        }
        return;
      }
      if (e === 'over') {
        suspend();
        setScreen('over');
      }
      if (e === 'done') {
        suspend();
        const stars = starsFor(st, track);
        const { saved: p, level: l } = live.current;
        setResult({ stars, coins: st.coins.size, total: track.coins.length, falls: st.falls, time: st.time, record: st.time < (p.best[p.world][l] || Infinity) && p.best[p.world][l] > 0 });
        const next = withResult(p, p.world, l, stars, st.coins.size, st.time);
        save(next);
        setSaved(next);
        setScreen('done');
      }
    };
    let sent = 0;
    let bagKey = '';
    const onState = (st, track, rivals) => {
      const key = `${st.gifts}|${st.meter}`;
      if (key !== bagKey) {
        bagKey = key;
        setBag({ gifts: [...st.gifts], meter: st.meter });
      }
      const race = live.current.room;
      if (race) {
        const t = performance.now();
        if (t - sent > 120 && st.time > 0 && race.phase === 'race') {
          sent = t;
          net.current?.send({ t: 'p', p: [st.s, st.d, st.y, st.v, st.side, st.phase === 'crash' ? 1 : 0, packFx(st.fx)].map((x) => Math.round(x * 100) / 100) });
        }
        const put = (id, s) => {
          if (dots.current[id]) dots.current[id].style.insetInlineStart = `${Math.min(1, s / track.finish) * 100}%`;
        };
        put(race.you, st.s);
        rivals.forEach((r) => put(r.id, r.now ?? 0));
        const done = race.players.filter((p) => p.ms && p.id !== race.you).length;
        if (rank.current && !race.players.find((p) => p.id === race.you)?.ms) {
          rank.current.textContent = Math.max(done + 1, rankOf(st.s, rivals.map((r) => r.now ?? 0)));
        }
      }
      if (bar.current) bar.current.style.transform = `scaleX(${Math.min(1, st.s / track.finish)})`;
      if (speedo.current) speedo.current.textContent = Math.round(st.v * 12);
      setEngine(['play', 'race'].includes(live.current.screen) && st.phase === 'drive' ? stage.current?.speed() ?? 0 : 0);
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
  }, [tier, say]);
  useEffect(() => {
    if (tier?.demo) makeStage();
  }, [tier, makeStage]);
  useEffect(() => () => {
    making.current = null;
    stage.current?.dispose();
    stage.current = null;
  }, []);

  useEffect(() => {
    // במרוץ השרת נותן לכל אחד צבע אחר
    if (ready) stage.current?.setColor(COLORS.find((c) => c.id === (raceColor || saved.color))?.hex || null);
  }, [ready, saved.color, raceColor]);
  useEffect(() => {
    if (ready) stage.current?.setTrail(saved.trail);
  }, [ready, saved.trail]);
  useEffect(() => {
    if (!shout) return undefined;
    const t = setTimeout(() => setShout(null), 1300);
    return () => {
      clearTimeout(t);
    };
  }, [shout]);
  useEffect(() => {
    if (!ink) return undefined;
    const t = setTimeout(() => setInk(0), TIME.ink * 1000);
    return () => {
      clearTimeout(t);
    };
  }, [ink]);
  // כפתור המתנה
  const useIt = useCallback(() => {
    if (!['play', 'race'].includes(live.current.screen)) return;
    const did = stage.current?.use();
    if (!did || !RUDE.includes(did.k)) return;
    play(did.k === 'peel' ? 'tap' : 'gift');
    say(did.k === 'peel' ? 'השארת קליפה' : ITEMS[did.k].tell);
    net.current?.send({ t: 'use', ...did });
  }, [say]);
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
    setInk(0);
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
    if (count === null || screen !== 'play') return undefined; // במרוץ הספירה מגיעה מהשעון המשותף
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

  // ---- מרוץ מול אחרים ----
  const leaveRace = useCallback((why = '') => {
    net.current?.leave();
    net.current = null;
    window.history.replaceState(null, '', window.location.pathname);
    suspend();
    setRoom(null);
    setCount(null);
    setQuitting(false);
    setRaceError(why);
    setScreen(why ? 'menu' : 'home');
  }, []);
  const enter = useCallback((code) => {
    net.current?.leave();
    setRaceError('');
    setLinked(true);
    setRoom(null);
    setScreen('wait');
    window.history.replaceState(null, '', `#/r/${code}`);
    const { name, color, trail } = live.current.saved;
    net.current = connect(code, { name, color, trail }, {
      room: (r) => setRoom(r),
      pos: (id, p) => stage.current?.rival(id, p),
      use: (m) => {
        const r = live.current.room;
        if (r && m.to.includes(r.you)) stage.current?.suffer(m.k, m.s, m.d);
      },
      link: setLinked,
      wait: () => setScreen('wait'),
      end: (why) => leaveRace(why),
    });
  }, [leaveRace]);
  const open = useCallback(async (kind) => {
    unlock();
    play('tap');
    setRaceError('');
    setOpening(true);
    try {
      enter(await newRace(kind, { world: live.current.saved.world, level: 0 }));
    } catch {
      setRaceError('אין חיבור לשרת המרוצים. בדקו את האינטרנט ונסו שוב');
    } finally {
      setOpening(false);
    }
  }, [enter]);
  // נכנסו מקישור של חבר
  useEffect(() => {
    if (!tier) return undefined;
    const go = () => {
      const code = window.location.hash.match(/^#\/r\/(\w+)$/)?.[1]?.toUpperCase();
      if (code && CODE_RE.test(code) && net.current?.code !== code) enter(code);
    };
    go();
    window.addEventListener('hashchange', go);
    return () => {
      window.removeEventListener('hashchange', go);
    };
  }, [tier, enter]);
  useEffect(() => () => {
    net.current?.leave();
    net.current = null;
  }, []);

  // השרת מוביל: חדר המתנה -> טעינה -> זינוק משותף -> תוצאות
  const phase = room?.phase;
  const raceKey = room && ['loading', 'race'].includes(phase) ? `${room.code}-${room.round}-${room.seed}` : '';
  useEffect(() => {
    if (phase === 'lobby') setScreen('lobby');
    if (phase === 'lobby' || phase === 'result') {
      suspend();
      setCount(null);
      setQuitting(false);
      stage.current?.rest();
    }
    if (phase === 'result') {
      setScreen('podium');
      const r = live.current.room;
      if (r.players[0].id === r.you && r.players[0].ms) keep((p) => ({ ...p, wins: p.wins + 1 }));
      if (r.cup && r.over && standings(r.players)[0].id === r.you) keep((p) => ({ ...p, cups: p.cups + 1 }));
      // באליפות: מורידים מראש את התמונות של העולם הבא
      if (r.cup && !r.over) for (const f of ['bg', 'g', 'sp']) new Image().src = `${base}assets/${f}_${r.order[r.round + 1]}.webp`;
    }
  }, [phase, keep]);
  useEffect(() => {
    if (!raceKey) return undefined;
    let dead = false;
    const timers = [];
    const r = live.current.room;
    setScreen('race');
    setBusy(true);
    setFinished(false);
    setInk(0);
    setCount(null);
    (async () => {
      if (!await makeStage() || dead) return;
      const slot = r.players.findIndex((p) => p.id === r.you);
      const rivals = r.players.map((p, i) => ({ id: p.id, name: p.name, slot: i, trail: p.trail, hex: COLORS.find((c) => c.id === p.color)?.hex || null })).filter((p) => p.id !== r.you);
      const ok = await stage.current.load(r.world, r.level, 'race', { seed: r.seed, slot, rivals });
      if (!ok || dead) return;
      setBusy(false);
      net.current?.send({ t: 'ready', seed: r.seed });
      // מחכים לשעת הזינוק מהשרת
      const wait = setInterval(() => {
        const { startAt } = live.current.room || {};
        if (!startAt || !net.current) return;
        clearInterval(wait);
        const left = startAt - net.current.now();
        for (const n of [3, 2, 1]) {
          if (left > n * 1000 - 200) {
            timers.push(setTimeout(() => {
              setCount(n);
              play('count');
            }, left - n * 1000));
          }
        }
        timers.push(setTimeout(() => {
          setCount(0);
          play('go');
          stage.current?.start(Math.max(0, -left / 1000));
          timers.push(setTimeout(() => setCount(null), 700));
        }, Math.max(0, left)));
      }, 50);
      timers.push(wait);
    })().catch(() => {
      if (!dead) setFailed('המסלול לא נטען. בדקו את החיבור לאינטרנט ונסו שוב');
    });
    return () => {
      dead = true;
      timers.forEach((t) => {
        clearTimeout(t);
        clearInterval(t);
      });
    };
  }, [raceKey, makeStage]);
  useEffect(() => {
    room?.players.forEach((p) => {
      if (p.out && p.id !== room.you) stage.current?.rivalLeft(p.id);
    });
  }, [room]);

  const drive = useCallback((d) => {
    stage.current?.drive(d);
  }, []);
  useEffect(() => {
    const down = (e) => {
      if (e.code !== 'Escape' && e.code !== 'KeyP') return;
      if (live.current.screen === 'paused') resume();
      else pause();
    };
    const hide = () => {
      if (document.hidden) pause();
    };
    window.addEventListener('keydown', down);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('keydown', down);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [pause, resume]);

  const chooseWorld = (id) => {
    unlock();
    play('tap');
    keep((p) => ({ ...p, world: id }));
    setLevel(nextLevel(saved, id));
  };
  const stars = totalStars(saved);
  const inRace = screen === 'race';
  const still = ['menu', 'wait', 'lobby', 'podium'].includes(screen) || (screen === 'home' && !tier?.demo);
  const scene = room && screen !== 'home' ? worldById(room.world) : world;

  return (
    <div className="app" style={{ '--accent': world.accent }} data-screen={screen}>
      <canvas ref={canvas} className="stage" aria-label="המשחק" />
      {(still || busy || !ready) && !failed && (
        <div className="cover" style={{ backgroundImage: `url(${base}assets/still_${scene.id}.webp)` }}>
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
              <button type="button" className="round" aria-label={waitingPresents(saved) ? 'מתנות: יש מתנה שמחכה' : 'מתנות'} aria-expanded={colors === 'gift'} data-new={waitingPresents(saved) > 0 || undefined} onClick={() => setColors((v) => (v === 'gift' ? false : 'gift'))}><Icon name="gift" /></button>
              <button type="button" className="round" aria-label="צבע המכונית" aria-expanded={colors === 'paint'} onClick={() => setColors((v) => (v === 'paint' ? false : 'paint'))}><Icon name="paint" /></button>
              <SoundButton saved={saved} keep={keep} />
            </div>
          </header>
          {colors === 'gift' && <Presents saved={saved} keep={keep} tap={() => { unlock(); play('gift'); }} />}
          {colors === 'paint' && (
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
            <button type="button" className="key versus" onClick={() => { unlock(); play('tap'); setRaceError(''); setScreen('menu'); }}><Icon name="flag" />מרוץ מול אחרים</button>
          </section>
        </main>
      )}

      {screen === 'menu' && !failed && (
        <RaceMenu
          name={saved.name} error={raceError} busy={opening}
          onName={(name) => keep((p) => ({ ...p, name }))} onQuick={() => open('quick')} onFriends={() => open('create')}
          onCode={(c) => { unlock(); enter(c); }} onClose={() => setScreen('home')}
        />
      )}
      {screen === 'wait' && !failed && (
        <Sheet title="רגע, נכנסים" text={room ? 'יש עכשיו מרוץ באמצע. נכנסים לבד כשהוא נגמר' : 'מתחברים למרוץ. אם הוא כבר התחיל, נכנסים כשייגמר'}>
          <button type="button" className="key" onClick={() => leaveRace()}>חזרה</button>
        </Sheet>
      )}
      {screen === 'lobby' && room && !failed && (
        <Lobby
          room={room} linked={linked} now={() => net.current?.now() ?? Date.now()} onLeave={() => leaveRace()}
          onSet={(m) => { play('tap'); net.current?.send({ t: 'set', ...m }); }} onStart={() => { unlock(); net.current?.send({ t: 'start' }); }}
          onName={(name) => { keep((p) => ({ ...p, name })); net.current?.update({ name }); }}
        />
      )}
      {screen === 'podium' && room && <Podium room={room} now={() => net.current?.now() ?? Date.now()} onLeave={() => leaveRace()} onAgain={() => net.current?.send({ t: 'again' })} />}
      {inRace && room && !failed && (
        <>
          <Controls onDrive={drive} onUse={useIt} />
          <GiftButton {...bag} onUse={useIt} />
          {ink > 0 && <Ink />}
          {shout && <div className="shout" key={shout.n} data-bad={shout.bad || undefined} role="status">{shout.text}</div>}
          <div className="speed" dir="ltr"><b ref={speedo}>0</b> קמ״ש</div>
          <RaceBar room={room} dots={dots} rank={rank} onLeave={() => setQuitting(true)} />
          {count !== null && !busy && <div className="count" key={count}>{count || 'סע!'}</div>}
          {!busy && phase === 'loading' && <div className="tell" role="status">מחכים שכולם יהיו מוכנים</div>}
          {finished && <div className="tell" role="status">סיימת! מחכים לאחרים</div>}
          {!linked && <div className="tell" role="status">החיבור נפל, מתחברים שוב</div>}
          {quitting && (
            <Sheet title="לצאת מהמרוץ?" text="המרוץ ממשיך בלעדיך">
              <button type="button" className="key go" onClick={() => setQuitting(false)}>להמשיך לנסוע</button>
              <button type="button" className="key" onClick={() => leaveRace()}>לצאת</button>
            </Sheet>
          )}
        </>
      )}

      {['play', 'paused', 'over', 'done'].includes(screen) && !failed && (
        <>
          <Controls onDrive={drive} onUse={useIt} />
          <GiftButton {...bag} onUse={useIt} />
          {ink > 0 && <Ink />}
          {shout && <div className="shout" key={shout.n} data-bad={shout.bad || undefined} role="status">{shout.text}</div>}
          <div className="speed" dir="ltr"><b ref={speedo}>0</b> קמ״ש</div>
          <div className="hud">
            <button type="button" className="round" aria-label="עצירה" onClick={pause}><Icon name="pause" /></button>
            <div className="mid">
              <div className="bar" role="progressbar" aria-label="התקדמות במסלול"><i ref={bar} /></div>
              <div className="lives" aria-label={`נשארו ${hud.lives} לבבות`}>{Array.from({ length: LIVES }, (_, k) => k).map((k) => <Heart key={k} on={k < hud.lives} />)}</div>
            </div>
            <span className="tally"><Star on /><bdi dir="ltr">{hud.coins}/{hud.total}</bdi></span>
          </div>
          {screen === 'play' && count !== null && !busy && <div className="count" key={count}>{count || 'סע!'}</div>}
          {screen === 'play' && !saved.seenHelp && !busy && count !== null && count > 0 && (
            <div className="help"><Icon name="finger" /><p>גז כדי לנסוע, ההגה כדי להישאר על הקרש<span>לפני עיקול כדאי לבלום{!isTouch() && '. במקלדת: מקשי החצים, ורווח למתנה'}</span></p></div>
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
        <Sheet title="נגמרו הלבבות" text="כשנכנסים מהר לעיקול המכונית נזרקת החוצה. כדאי לבלום קצת לפניו">
          <button type="button" className="key go" onClick={() => startLevel(level)}>לנסות שוב</button>
          <button type="button" className="key" onClick={home}>לבחירת עולם</button>
        </Sheet>
      )}
      {screen === 'done' && result && (
        <Sheet title={['', 'הגעת!', 'נסיעה יפה!', 'נסיעה מושלמת!'][result.stars]}>
          <div className="trio" aria-label={`${result.stars} כוכבים`}>{[0, 1, 2].map((k) => <Star key={k} on={k < result.stars} />)}</div>
          <p className="time"><b dir="ltr">{clockText(result.time)}</b>{result.record ? 'שיא חדש!' : saved.best[world.id][level] > 0 && <>השיא שלך: <bdi dir="ltr">{clockText(saved.best[world.id][level])}</bdi></>}</p>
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
