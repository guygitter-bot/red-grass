// מסך ההפלגה: מחבר את הבמה (seastage.js) להגה, למנוע, למפרשים ולמקלדת
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { SeaStage, VIEWS } from './seastage.js';
import { seaSound } from './sound.js';
import { Lever, Wheel, WindDial } from './Helm.jsx';
import { canSkip, cast, compass, tie } from './voyage.js';
import { portById } from './ports.js';
import { speedKn } from './yacht.js';
import { depthAt } from './harbor.js';
import { onBack, rideBack } from '../lib/back.js';
import { allGood, isTouch, lost, mark } from '../lib/quality.js';
import { clamp } from '../lib/geo.js';
import { Sheet, Switch } from '../components/Sheets.jsx';

const STEP = ['פותחים את המשחק', 'מציירים את השמיים', 'מורידים את היאכטה למים', 'בונים את הנמל', 'יוצאים לדרך'];
const REEFS = ['מפרש מלא', 'צמצום 1', 'צמצום 2'];
const DIRS = ['צפון', 'צפון־מזרח', 'מזרח', 'דרום־מזרח', 'דרום', 'דרום־מערב', 'מערב', 'צפון־מערב'];
const KEYS = [['חצים ימינה ושמאלה', 'הגה'], ['חצים למעלה ולמטה', 'מנוע'], ['S', 'מפרשים'], ['R', 'צמצום מפרש'], ['Q, E', 'מדחף חרטום'], ['A', 'הגה אוטומטי'], ['F', 'פנדרים'], ['Enter', 'לקשור / לשחרר'], ['V', 'מבט']];
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

export default function Sail({ set, sound: loud, setSound, tier, onEnd, onMenu }) {
  const [phase, setPhase] = useState(0); // 0-4 טעינה, או go / fail / lost
  const [ui, setUi] = useState(null);
  const [view, setView] = useState('helm');
  const [toast, setToast] = useState(null);
  const [jump, setJump] = useState(null);
  const [paused, setPaused] = useState(false);
  const [fenders, setFenders] = useState(false);
  const [touch] = useState(isTouch);
  const canvas = useRef(null);
  const stage = useRef(null);
  const sound = useRef(null);
  const keys = useRef(new Set());
  const hand = useRef(null); // סיבוב ההגה באצבע, או null
  const bow = useRef(0);
  const nums = useRef({});
  const dial = useRef({});
  const wheel = useRef(null);
  const rpm = useRef(null);
  const pin = useRef(null);
  const told = useRef(false);

  const hud = useEffectEvent((s) => {
    const { g } = s;
    const { b, c } = g;
    const k = keys.current;
    const kw = (k.has('ArrowRight') ? 1 : 0) - (k.has('ArrowLeft') ? 1 : 0);
    if (kw || hand.current !== null) c.keep = null;
    if (c.keep === null) {
      const want = hand.current !== null ? hand.current : kw;
      c.wheel += (want - c.wheel) * (hand.current !== null ? 0.5 : kw ? 0.045 : 0.12);
      if (!want && Math.abs(c.wheel) < 0.004) c.wheel = 0;
    }
    c.bow = bow.current || (k.has('KeyE') ? 1 : 0) - (k.has('KeyQ') ? 1 : 0);
    if (wheel.current) wheel.current.style.transform = `rotate(${c.wheel * 109}deg)`;
    // הסימון של היעד: נקודה על המסך, או חץ בשולי המסך
    const el = pin.current;
    const T = g.goal ? { x: g.goal.x, z: g.goal.z, y: 3.4 } : g.spot && !b.tied && g.mode !== 'free' ? { ...g.spot, y: 0.6 } : g.phase === 'storm' ? { x: b.x + Math.sin(g.course) * 400, z: b.z - Math.cos(g.course) * 400, y: 4, dir: true } : null;
    if (el) {
      const d = T ? Math.hypot(T.x - b.x, T.z - b.z) : 0;
      el.style.opacity = T && (T.dir || d > 13) && !g.result ? '1' : '0';
      if (T) {
        const p = s.project(T.x, T.y, T.z);
        const [w, h] = s.wh;
        const cx = w / 2;
        const cy = h * 0.42;
        let dx = p.x - cx;
        let dy = p.y - cy;
        if (p.back) {
          dx = -dx;
          dy = Math.abs(dy);
        }
        const kx = (w / 2 - 34) / Math.max(1, Math.abs(dx));
        const ky = (dy < 0 ? h * 0.17 : h * 0.16) / Math.max(1, Math.abs(dy));
        const q = Math.min(1, kx, ky);
        const out = p.back || q < 1;
        el.style.transform = `translate(${cx + dx * q}px, ${cy + dy * q}px)`;
        el.firstChild.style.transform = out ? `rotate(${Math.atan2(dx, -dy)}rad)` : 'rotate(180deg)';
        const t = T.dir ? 'לשם' : `${Math.round(d / 5) * 5} מ׳`;
        if (el.lastChild.textContent !== t) el.lastChild.textContent = t;
      }
    }
    if (s.frames % 6) return;
    const n = nums.current;
    const kn = speedKn(b);
    const h = compass(g, b.h);
    const put = (id, t) => {
      if (n[id] && n[id].textContent !== t) n[id].textContent = t;
    };
    put('kn', kn.toFixed(1));
    put('hdg', `${DIRS[Math.round(h / 45) % 8]} ${Math.round(h) % 360}°`);
    put('wind', String(Math.round(b.aw / 0.5144)));
    if (g.H && g.near < 30) put('low', `${Math.max(0, g.near).toFixed(1)} מ׳ מהקרוב ביותר`);
    else {
      const dp = depthAt(g.H, b.x, b.z);
      put('low', dp > 99 ? 'מים עמוקים' : `עומק ${Math.round(dp)} מ׳`);
    }
    if (rpm.current) rpm.current.textContent = String(Math.round(b.rpm / 50) * 50);
    const D = dial.current;
    if (D.wind) {
      D.wind.setAttribute('transform', `rotate(${(b.awa * 180) / Math.PI})`);
      D.boom.setAttribute('transform', `translate(0 -8) rotate(${(Math.max(b.boom, 0) * b.side * 180) / Math.PI}) translate(0 8)`);
      D.boom.style.opacity = b.hoist > 0.1 ? 1 : 0;
      for (const [id, q] of [['fl', 'l'], ['fr', 'r'], ['fb', 'b']]) D[id].setAttribute('opacity', b.fend[q] ? 1 : 0);
    }
    sound.current?.update(g, s.paused);
    const near = Boolean(g.H) && b.z < 330;
    const f = {
      text: g.slow && !g.result ? 'לאט יותר! במעגן שטים עד 5 קשר' : g.text, phase: g.phase, strikes: g.strikes, skip: canSkip(g), cast: g.canCast && b.tied, tie: g.canTie, lever: Math.round(c.lever * 50) / 50, sails: c.sails, reef: c.reef, auto: c.auto, trim: Math.round(c.trim * 10), keep: c.keep !== null,
      near, torn: b.torn, l: b.fend.l, r: b.fend.r, b: b.fend.b, fail: g.fail, luff: b.hoist > 0.9 && b.luff > 0.55,
    };
    setUi((o) => (o && Object.keys(f).every((q) => o[q] === f[q]) ? o : f));
    if (g.result && !told.current) {
      told.current = true;
      sound.current?.play('horn');
      onEnd(g.result);
      setTimeout(() => setUi((o) => ({ ...o, result: g.result })), 1400);
    }
  });
  const event = useEffectEvent((e) => {
    if (e.jump) {
      setJump(e.jump);
      stage.current.paused = true;
      setTimeout(() => {
        setJump(null);
        if (stage.current) stage.current.paused = false;
      }, 2300);
      return;
    }
    if (e.snd) sound.current?.play(e.snd, e.far);
    if (e.toast) setToast(e.toast);
    if (e.strike) navigator.vibrate?.(160);
  });

  useEffect(() => {
    let dead = false;
    let s = null;
    (async () => {
      await mark('start', tier);
      try {
        s = new SeaStage(canvas.current, {
          tier, time: set.time, opts: { mode: set.mode, from: set.from, to: set.to, wx: set.wx, lesson: set.lesson, easy: set.easy }, onHud: hud, onEvent: event,
          onStep: (i) => {
            if (!dead) setPhase(i);
          },
          onLost: () => {
            lost();
            setPhase('lost');
          },
        });
        stage.current = s;
        if (import.meta.env.DEV) window.__sea = s;
        await s.load();
        if (dead) return;
        try {
          sound.current = seaSound({ night: set.time === 'night' });
          if (import.meta.env.DEV) window.__snd = sound.current;
          sound.current.mute(!loud);
        } catch {
          sound.current = null;
        }
        setPhase('go');
      } catch (e) {
        console.error(e);
        if (!dead) setPhase('fail');
      }
    })();
    const size = () => s?.post && s.cam && s.resize();
    window.addEventListener('resize', size);
    let lock = null;
    navigator.wakeLock?.request('screen').then((l) => {
      lock = l;
    }).catch(() => {});
    return () => {
      dead = true;
      allGood();
      window.removeEventListener('resize', size);
      lock?.release().catch(() => {});
      sound.current?.stop();
      s?.dispose();
      stage.current = null;
    };
    // הבמה נבנית פעם אחת לכל הפלגה
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    sound.current?.mute(!loud);
  }, [loud]);
  useEffect(() => {
    if (stage.current) {
      stage.current.paused = paused || Boolean(jump);
      if (paused) sound.current?.update(stage.current.g, true);
    }
  }, [paused, jump]);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3600);
    return () => {
      clearTimeout(t);
    };
  }, [toast]);

  const go = phase === 'go';
  const over = ui?.fail || ui?.result;
  const goBack = useEffectEvent(() => {
    if (jump) return;
    rideBack({ go, over, paused, pause: () => setPaused(true), leave: onMenu });
  });
  useEffect(() => {
    return onBack(() => goBack());
  }, []);
  const lever = (v) => {
    if (stage.current) stage.current.g.c.lever = v;
    setUi((o) => o && { ...o, lever: v });
  };
  const again = (all) => {
    told.current = false;
    if (all) stage.current.restart();
    else stage.current.retry();
    setUi(null);
    setPaused(false);
  };
  const act = useEffectEvent((a) => {
    const s = stage.current;
    if (!s || !go || jump) return;
    if (a === 'pause') {
      if (!over) setPaused((p) => !p);
      return;
    }
    if (paused || over) return;
    const { g } = s;
    const { c, b } = g;
    if (a === 'view') {
      const i = (VIEWS.findIndex((v) => v[0] === view) + 1) % VIEWS.length;
      s.setView(VIEWS[i][0]);
      setView(VIEWS[i][0]);
      setToast(VIEWS[i][1]);
    } else if (a === 'sails') {
      if (b.torn) setToast('המפרש קרוע. ממשיכים עם מנוע');
      else if (b.tied) setToast('קודם לשחרר את החבלים');
      else c.sails = !c.sails;
    } else if (a === 'reef') {
      c.reef = (c.reef + 1) % 3;
      setToast(REEFS[c.reef]);
    } else if (a === 'auto') {
      c.auto = !c.auto;
      if (!c.auto) setToast('עכשיו מותחים ומשחררים לבד');
    } else if (a === 'in' || a === 'out') {
      c.auto = false;
      c.trim = clamp(c.trim + (a === 'in' ? -0.1 : 0.1), 0, 1);
    } else if (a === 'keep') {
      if (b.tied) return;
      c.keep = c.keep === null ? b.h : null;
      if (c.keep !== null) setToast('ההגה האוטומטי שומר על הכיוון');
    } else if (a === 'fend') setFenders((v) => !v);
    else if (a === 'tie') {
      if (g.canTie) tie(g);
      else if (b.tied) cast(g);
    } else if (a === 'skip' && canSkip(g)) s.skip();
  });
  const fend = (q) => {
    const f = stage.current.g.b.fend;
    f[q] = !f[q];
  };
  useEffect(() => {
    const MAP = { KeyV: 'view', KeyS: 'sails', KeyR: 'reef', KeyA: 'keep', KeyF: 'fend', Enter: 'tie', Escape: 'pause', KeyP: 'pause', KeyN: 'skip', KeyT: 'auto', BracketLeft: 'in', BracketRight: 'out' };
    const down = (e) => {
      if (e.metaKey || e.ctrlKey || e.target.closest?.('[role="dialog"]')) return;
      if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
        e.preventDefault();
        const v = stage.current?.g.c.lever ?? 0;
        const n = clamp(Math.round((v + (e.code === 'ArrowUp' ? 0.2 : -0.2)) * 5) / 5, -1, 1);
        if (!paused) lever(e.repeat && v !== 0 && n * v <= 0 ? 0 : n);
      } else if (['ArrowLeft', 'ArrowRight', 'KeyQ', 'KeyE'].includes(e.code)) {
        keys.current.add(e.code);
        e.preventDefault();
      } else if (MAP[e.code] && !e.repeat) {
        e.preventDefault();
        act(MAP[e.code]);
      }
    };
    const up = (e) => {
      keys.current.delete(e.code);
    };
    const hide = () => {
      keys.current.clear();
      if (document.hidden) setPaused(true);
    };
    window.addEventListener('keydown', down);
    window.addEventListener('keyup', up);
    window.addEventListener('blur', hide);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('keydown', down);
      window.removeEventListener('keyup', up);
      window.removeEventListener('blur', hide);
      document.removeEventListener('visibilitychange', hide);
    };
  }, [paused]);

  // גרירה = להסתכל מסביב, שתי אצבעות או גלגלת = להתקרב
  const drag = useRef(new Map());
  const look = {
    onPointerDown: (e) => {
      drag.current.set(e.pointerId, [e.clientX, e.clientY]);
      e.currentTarget.setPointerCapture(e.pointerId);
      if (stage.current) stage.current.look.hold = true;
    },
    onPointerMove: (e) => {
      const p = drag.current.get(e.pointerId);
      const s = stage.current;
      if (!p || !s) return;
      const all = [...drag.current.values()];
      if (all.length === 2) {
        const q = all.find((o) => o !== p);
        const was = Math.hypot(p[0] - q[0], p[1] - q[1]);
        s.zoom = clamp((s.zoom * was) / Math.max(20, Math.hypot(e.clientX - q[0], e.clientY - q[1])), 0.55, 2.2);
      } else {
        const deck = ['helm', 'bow', 'aft', 'dock'].includes(view);
        s.look.x += (e.clientX - p[0]) * 0.0055 * (deck ? 1 : -1);
        s.look.y += (e.clientY - p[1]) * 0.0045;
        s.look.t = 0;
      }
      p[0] = e.clientX;
      p[1] = e.clientY;
    },
    onPointerUp: (e) => {
      drag.current.delete(e.pointerId);
      if (stage.current) stage.current.look.hold = drag.current.size > 0;
    },
    onWheel: (e) => {
      if (stage.current) stage.current.zoom = clamp(stage.current.zoom * (1 + e.deltaY * 0.001), 0.55, 2.2);
    },
  };
  look.onPointerCancel = look.onPointerUp;

  const key = (a, children, on) => <button key={a} type="button" className="key" aria-pressed={on} onClick={() => act(a)}>{children}</button>;
  const push = (d, label) => (
    <button
      type="button" className="key" aria-label={label} onPointerDown={(e) => {
        e.currentTarget.setPointerCapture(e.pointerId);
        bow.current = d;
      }} onPointerUp={() => { bow.current = 0; }} onPointerCancel={() => { bow.current = 0; }}
    ><span>חרטום<br />{d > 0 ? '⟶' : '⟵'}</span></button>
  );
  const num = (k) => (e) => {
    nums.current[k] = e;
  };
  const to = portById(set.mode === 'trip' ? set.to : set.from);

  return (
    <div className="flight" onContextMenu={(e) => e.preventDefault()}>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" {...look} />
      {go && ui && (
        <>
          <div ref={pin} aria-hidden="true" className="sea-pin hud"><svg viewBox="-12 -12 24 24"><path d="M0-9 9 7 0 3-9 7Z" fill="#fff" stroke="#0b2f50" strokeWidth="1.5" strokeLinejoin="round" /></svg><span /></div>
          <div dir="ltr" className="sea-top hud">
            <div><b ref={num('kn')} className="text-3xl leading-none lg:text-4xl">0.0</b> <small>קשר</small><div dir="rtl" className="text-[13px]" ref={num('hdg')} /><div dir="rtl" className="text-[13px]" ref={num('low')} /></div>
            <div className="text-center"><WindDial refs={dial} /><div dir="rtl" className="text-[13px]">רוח <b ref={num('wind')} /> קשר</div></div>
          </div>
          <div className="sea-say hud" role="status">
            {ui.text && !over && (
              <div className="sea-task"><span>{ui.text}</span>{ui.skip && <button type="button" onClick={() => act('skip')}>לדלג</button>}</div>
            )}
            {ui.strikes > 0 && set.mode !== 'free' && <span className="rounded-lg bg-[#c4161c] px-3 py-1 text-[15px] font-bold">פגיעות: {ui.strikes} מתוך 3</span>}
            {ui.luff && !over && <span className="rounded-lg bg-glass px-3 py-1 text-[15px] font-semibold">המפרש מתנפנף: לפנות הצידה, לא ישר אל הרוח</span>}
            {toast && <span className="rounded-lg bg-glass px-4 py-1.5 text-[17px] font-semibold">{toast}</span>}
          </div>
          {!over && !paused && (
            <div dir="ltr" className="sea-deck">
              <Wheel refs={wheel} onTurn={(v) => { hand.current = v; }} />
              <div dir="rtl" className="sea-keys">
                {(ui.cast || ui.tie) && <button type="button" className="sea-tie" onClick={() => act('tie')}>{ui.tie ? 'לקשור לרציף' : 'לשחרר חבלים'}</button>}
                {fenders && ui.near && (
                  <div className="sea-row">{[['r', 'ימין'], ['b', 'ירכתיים'], ['l', 'שמאל']].map(([q, n]) => <button key={q} type="button" className="key" aria-pressed={ui[q]} onClick={() => fend(q)}>{n}</button>)}</div>
                )}
                <div className="sea-rows">
                <div className="sea-row">
                  {ui.near && !ui.sails ? <>{push(1, 'חרטום ימינה')}{key('fend', 'פנדרים', fenders)}{push(-1, 'חרטום שמאלה')}</> : (
                    <>{key('reef', <>צמצום<br />{ui.reef || 'אין'}</>, ui.reef > 0)}{key('in', 'למתוח')}{key('out', 'לשחרר')}{key('auto', <>כיוון<br />לבד</>, ui.auto)}</>
                  )}
                </div>
                <div className="sea-row">
                  {key('view', 'מבט')}{key('sails', 'מפרשים', ui.sails)}{key('keep', <>הגה<br />אוטומטי</>, ui.keep)}{key('pause', 'הפסקה')}
                </div>
                </div>
              </div>
              <Lever value={ui.lever} rpm={rpm} onChange={lever} />
            </div>
          )}
        </>
      )}
      {paused && go && !over && (
        <Sheet title="הפסקה">
          <button type="button" className="go min-h-13 w-full text-lg" onClick={() => setPaused(false)}>להמשיך להפליג</button>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" className="pick min-h-12 font-semibold" onClick={() => again(false)}>השלב מחדש</button>
            <button type="button" className="pick min-h-12 font-semibold" onClick={onMenu}>למפה</button>
          </div>
          <div className="mt-3"><Switch on={loud} onChange={setSound} name="צלילים" /></div>
          <p className="mt-3 text-[15px] leading-snug">היאכטה לא נעצרת מיד: מורידים מנוע מוקדם, ונוגעים קצת אחורה. ההגה עובד רק כשהמים זורמים עליו.</p>
          {!touch && <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">{KEYS.map(([k, n]) => <div key={k} className="contents"><dt className="font-semibold">{k}</dt><dd>{n}</dd></div>)}</dl>}
        </Sheet>
      )}
      {go && ui?.fail && (
        <Sheet title="שלוש פגיעות">
          <p className="mb-4">היאכטה צריכה תיקון קטן. אפשר לנסות שוב את השלב הזה, לאט יותר.</p>
          <button type="button" className="go min-h-13 w-full text-lg" onClick={() => again(false)}>לנסות שוב</button>
          <button type="button" className="pick mt-2 min-h-12 w-full font-semibold" onClick={onMenu}>למפה</button>
        </Sheet>
      )}
      {go && ui?.result && (
        <Sheet title={set.mode === 'lesson' ? 'השיעור הושלם' : `עגנתם ב${to.name}`}>
          <p dir="ltr" className="text-center text-5xl text-star" aria-label={`${ui.result.stars} כוכבים מתוך 3`}>{'★'.repeat(ui.result.stars)}{'☆'.repeat(3 - ui.result.stars)}</p>
          <p className="my-3 text-center text-[17px]">
            {ui.result.strikes ? `${ui.result.strikes === 1 ? 'פגיעה אחת' : `${ui.result.strikes} פגיעות`} בדרך` : 'בלי אף פגיעה'}{ui.result.tore ? ', והמפרש נקרע' : ''}. {set.mode === 'trip' ? `${ui.result.nm} מייל ימי, ` : ''}{mmss(ui.result.time)} דקות
          </p>
          <button type="button" className="go min-h-13 w-full text-lg" onClick={onMenu}>{set.mode === 'lesson' ? 'לשיעור הבא' : 'להפלגה הבאה'}</button>
          <button type="button" className="pick mt-2 min-h-12 w-full font-semibold" onClick={() => again(true)}>שוב מההתחלה</button>
        </Sheet>
      )}
      <div className={`pointer-events-none absolute inset-0 z-20 grid place-items-center bg-deep px-6 text-center transition-opacity duration-400 ${jump ? 'opacity-100' : 'opacity-0'}`} role="status">
        {jump && <div><p className="display text-6xl">{jump.text}</p><p className="mt-3 text-lg">{jump.sub}</p></div>}
      </div>
      {!go && (
        <div className="absolute inset-0 grid place-items-center bg-deep p-6 text-center">
          {phase === 'fail' || phase === 'lost' ? (
            <div>
              <p className="mb-1 text-xl font-bold">{phase === 'lost' ? 'הגרפיקה נעצרה' : 'ההפלגה לא נפתחה'}</p>
              <p className="mb-4">{phase === 'lost' ? 'הטלפון עצר את המשחק כדי לפנות זיכרון.' : 'כדאי לבדוק את החיבור לאינטרנט ולנסות שוב.'}</p>
              <button type="button" className="go min-h-12 px-6" onClick={onMenu}>חזרה למפה</button>
            </div>
          ) : (
            <div className="w-full max-w-md" role="status">
              <p className="display text-6xl">{portById(set.from).name}</p>
              <p className="mb-4 mt-2">{STEP[phase]}</p>
              <div className="h-1.5 overflow-hidden rounded bg-white/25"><div className="h-full rounded bg-white transition-[width] duration-300" style={{ width: `${((phase + 1) / STEP.length) * 100}%` }} /></div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
