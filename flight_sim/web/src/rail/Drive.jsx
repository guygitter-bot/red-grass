// מסך הנסיעה: מחבר את הבמה (railstage.js) לידית, לכפתורים ולמקלדת
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { RailStage, VIEWS } from './railstage.js';
import { railSound } from './sound.js';
import { KMH, advise, canDoors, coal, doors, front, honk, sand, task, turn } from './game.js';
import { LINES } from './lines.js';
import { onBack, rideBack } from '../lib/back.js';
import { allGood, isTouch, lost, mark } from '../lib/quality.js';
import { clamp } from '../lib/geo.js';
import { Sheet, Switch } from '../components/Sheets.jsx';

const STEP = ['פותחים את המשחק', 'מציירים את השמיים', 'מכינים את הרכבת', 'מניחים את המסילה', 'יוצאים לדרך'];
const KEYS = [['חצים למעלה ולמטה', 'ידית: כוח ובלם'], ['רווח', 'בלם חירום'], ['H', 'צופר'], ['D', 'דלתות'], ['R', 'החלפת כיוון'], ['S', 'חול על הפסים'], ['C', 'פחם'], ['V', 'מבט'], ['P', 'הפסקה']];
const mmss = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
const metres = (d) => (Math.abs(d) >= 1000 ? `${(d / 1000).toFixed(1)} ק״מ` : `${Math.round(d / (Math.abs(d) > 100 ? 10 : 1)) * (Math.abs(d) > 100 ? 10 : 1)} מ׳`);

/** ידית אחת: למעלה כוח, באמצע גלגול חופשי, למטה בלם */
function Handle({ value, onChange }) {
  const box = useRef(null);
  const at = (e) => {
    const b = box.current.getBoundingClientRect();
    const v = clamp(((b.top + b.bottom) / 2 - e.clientY) / (b.height / 2 - 26), -1, 1);
    onChange(Math.abs(v) < 0.1 ? 0 : v);
  };
  const t = value > 0 ? `${Math.round(value * 100)}%` : value < -0.95 ? 'חירום' : value < 0 ? `${Math.round(-value * 100)}%` : 'חופשי';
  return (
    <div
      ref={box} role="slider" tabIndex={-1} aria-label="ידית כוח ובלם" aria-valuenow={Math.round(value * 100)} aria-valuemin={-100} aria-valuemax={100} aria-valuetext={value > 0 ? `כוח ${t}` : value < 0 ? `בלם ${t}` : t} className="sea-lever rail-lever"
      onPointerDown={(e) => {
        e.stopPropagation();
        e.currentTarget.setPointerCapture(e.pointerId);
        at(e);
      }}
      onPointerMove={(e) => {
        if (e.currentTarget.hasPointerCapture(e.pointerId)) at(e);
      }}
    >
      <span className="top-2">כוח</span><span className="bottom-2">בלם</span>
      <i style={{ top: '50%', height: 2 }} />
      <b style={{ top: `calc(50% - ${value} * (50% - 26px))` }}>{t}</b>
    </div>
  );
}

export default function Drive({ m, sound: loud, setSound, tier, onEnd, onMenu }) {
  const [phase, setPhase] = useState(0); // 0-4 טעינה, או go / fail / lost
  const [ui, setUi] = useState(null);
  const [view, setView] = useState('cab');
  const [toast, setToast] = useState(null);
  const [paused, setPaused] = useState(false);
  const [touch] = useState(isTouch);
  const canvas = useRef(null);
  const stage = useRef(null);
  const sound = useRef(null);
  const nums = useRef({});
  const told = useRef(false);

  const hud = useEffectEvent((s) => {
    const { g } = s;
    if (s.frames % 5) return;
    const put = (id, t) => {
      const e = nums.current[id];
      if (e && e.textContent !== t) e.textContent = t;
    };
    const v = Math.round(Math.abs(g.v) * KMH);
    const lim = g.dir > 0 ? g.line.limit(front(g)) : 25;
    const want = Math.max(0, Math.round((advise(g) * KMH) / 5) * 5);
    const t = task(g);
    const st = g.tasks.slice(g.n).find((q) => q.k === 'stop');
    const aim = st || t;
    put('v', String(v));
    put('lim', String(lim));
    put('want', String(Math.min(want, lim)));
    put('next', st ? st.st.name : aim?.k === 'couple' ? 'הקרונות' : aim?.k === 'back' ? 'הדגל' : '');
    if (aim) {
      const d = aim.k === 'back' ? (g.dir < 0 ? g.s - aim.s : g.s - aim.s) : aim.s - front(g);
      put('left', aim.k === 'stop' && Math.abs(d) < 60 ? `${d.toFixed(d > 10 ? 0 : 1)} מ׳` : metres(d));
    } else put('left', '');
    const late = st?.by ? st.by - g.left : null;
    put('time', late === null ? '' : late >= 0 ? `נשארו ${mmss(late)}` : `איחור ${mmss(-late)}`);
    if (nums.current.fire) nums.current.fire.style.width = `${Math.round(g.fire * 100)}%`;
    if (nums.current.steam) nums.current.steam.style.width = `${Math.round(g.steam * 100)}%`;
    sound.current?.update(g, s.paused, s.was === 'cab' || s.was === 'nose');
    const f = {
      text: g.text, lever: Math.round(g.lever * 50) / 50, doors: canDoors(g), open: g.open, back: g.dir < 0, fast: g.v * KMH > lim + 5, brake: v > want + 9 && g.lever > -0.3 && !g.open, late: late !== null && late < 0, by: late !== null,
      rev: Math.abs(g.v) < 0.1 && !g.open && (g.dir < 0 || t?.k === 'back' || (t?.k === 'stop' && front(g) > t.s + 12)),
      sand: g.wet > 0 || g.slip > 0.2, sanding: g.sand > 0, coal: g.T.kind === 'steam', fail: g.fail,
    };
    setUi((o) => (o && Object.keys(f).every((q) => o[q] === f[q]) ? o : { ...o, ...f }));
    if (g.result && !told.current) {
      told.current = true;
      sound.current?.play('ding', g);
      onEnd(g.result);
      setTimeout(() => setUi((o) => ({ ...o, result: g.result })), 1500);
    }
  });
  const event = useEffectEvent((e) => {
    if (e.snd) sound.current?.play(e.snd, stage.current.g);
    if (e.toast) setToast(e.toast);
    if (e.snd === 'couple' || e.snd === 'crash') navigator.vibrate?.(e.snd === 'crash' ? 260 : 60);
  });

  useEffect(() => {
    let dead = false;
    let s = null;
    (async () => {
      await mark('start', tier);
      try {
        s = new RailStage(canvas.current, {
          tier, mission: m, onHud: hud, onEvent: event,
          onStep: (i) => {
            if (!dead) setPhase(i);
          },
          onLost: () => {
            lost();
            setPhase('lost');
          },
        });
        stage.current = s;
        if (import.meta.env.DEV) window.__rail = s;
        await s.load();
        if (dead) return;
        try {
          sound.current = railSound();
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
    // הבמה נבנית פעם אחת לכל נסיעה
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => {
    sound.current?.mute(!loud);
  }, [loud]);
  useEffect(() => {
    if (stage.current) {
      stage.current.paused = paused;
      if (paused) sound.current?.update(stage.current.g, true, true);
    }
  }, [paused]);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 3400);
    return () => {
      clearTimeout(t);
    };
  }, [toast]);

  const go = phase === 'go';
  const over = ui?.fail || ui?.result;
  const goBack = useEffectEvent(() => {
    rideBack({ go, over, paused, pause: () => setPaused(true), leave: onMenu });
  });
  useEffect(() => {
    return onBack(() => goBack());
  }, []);
  const lever = (v) => {
    const g = stage.current?.g;
    if (!g) return;
    if (g.open && v > 0) setToast('קודם לסגור דלתות');
    g.lever = v;
    setUi((o) => o && { ...o, lever: v });
  };
  const again = () => {
    told.current = false;
    stage.current.retry();
    setUi(null);
    setPaused(false);
  };
  const act = useEffectEvent((a) => {
    const s = stage.current;
    if (!s || !go) return;
    if (a === 'pause') {
      if (!over) setPaused((p) => !p);
      return;
    }
    if (paused || over) return;
    const { g } = s;
    if (a === 'view') {
      const i = (VIEWS.findIndex((v) => v[0] === view) + 1) % VIEWS.length;
      s.setView(VIEWS[i][0]);
      setView(VIEWS[i][0]);
      setToast(VIEWS[i][1]);
    } else if (a === 'horn') {
      honk(g);
      sound.current?.play('horn', g);
    } else if (a === 'doors') doors(g);
    else if (a === 'stop') lever(-1);
    else if (a === 'turn') {
      if (turn(g)) setToast(g.dir < 0 ? 'נוסעים לאחור' : 'נוסעים קדימה');
      else setToast('מחליפים כיוון רק בעמידה');
    } else if (a === 'sand') {
      sand(g);
      setToast('חול על הפסים: אחיזה טובה יותר');
    } else if (a === 'coal' && g.T.kind === 'steam') {
      coal(g);
      setToast('הוספנו פחם לאש');
    }
  });
  useEffect(() => {
    const MAP = { KeyV: 'view', KeyH: 'horn', KeyD: 'doors', Enter: 'doors', KeyR: 'turn', KeyS: 'sand', KeyC: 'coal', Space: 'stop', Escape: 'pause', KeyP: 'pause' };
    const down = (e) => {
      if (e.metaKey || e.ctrlKey || e.target.closest?.('[role="dialog"]')) return;
      if (e.code === 'ArrowUp' || e.code === 'ArrowDown') {
        e.preventDefault();
        const v = stage.current?.g.lever ?? 0;
        const n = clamp(Math.round((v + (e.code === 'ArrowUp' ? 0.2 : -0.2)) * 5) / 5, -1, 1);
        // בלחיצה ארוכה עוצרים באמצע
        if (!paused) lever(e.repeat && v !== 0 && n * v <= 0 ? 0 : e.repeat && n < -0.9 ? -0.8 : n);
      } else if (MAP[e.code] && !e.repeat) {
        e.preventDefault();
        act(MAP[e.code]);
      }
    };
    const hide = () => {
      if (document.hidden) setPaused(true);
    };
    window.addEventListener('keydown', down);
    document.addEventListener('visibilitychange', hide);
    return () => {
      window.removeEventListener('keydown', down);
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
        s.zoom = clamp((s.zoom * was) / Math.max(20, Math.hypot(e.clientX - q[0], e.clientY - q[1])), 0.5, 2.2);
      } else {
        const deck = view === 'cab' || view === 'trackside';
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
      if (stage.current) stage.current.zoom = clamp(stage.current.zoom * (1 + e.deltaY * 0.001), 0.5, 2.2);
    },
  };
  look.onPointerCancel = look.onPointerUp;
  const key = (a, children, on) => <button key={a} type="button" className="key" aria-pressed={on} onClick={() => act(a)}>{children}</button>;
  const num = (k) => (e) => {
    nums.current[k] = e;
  };

  return (
    <div className="flight" onContextMenu={(e) => e.preventDefault()}>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" {...look} />
      {go && ui && (
        <>
          <div dir="ltr" className="sea-top hud">
            <div className="rail-speed" data-fast={ui.fast || undefined}>
              <b ref={num('v')} className="text-4xl leading-none lg:text-5xl">0</b> <small dir="rtl">קמ״ש</small>
              <div dir="rtl" className="text-[13px]">מותר <b ref={num('lim')} /></div>
              <div dir="rtl" className="text-[13px]" data-brake={ui.brake || undefined}>מומלץ <b ref={num('want')} /></div>
            </div>
            <div dir="rtl" className="rail-next">
              <b ref={num('next')} className="text-lg leading-tight" /><div ref={num('left')} className="text-2xl font-bold leading-tight" />
              <div ref={num('time')} className="text-[13px]" data-late={ui.late || undefined} />
              {ui.coal && <div className="rail-steam"><span>אש<i><u ref={num('fire')} /></i></span><span>לחץ<i><u ref={num('steam')} /></i></span></div>}
            </div>
          </div>
          <div className="sea-say hud" role="status">
            {ui.text && !over && <div className="sea-task"><span>{ui.text}</span></div>}
            {ui.brake && !over && <span className="rounded-lg bg-[#c4161c] px-3 py-1 text-[15px] font-bold">לבלום עכשיו</span>}
            {toast && <span className="rounded-lg bg-glass px-4 py-1.5 text-[17px] font-semibold">{toast}</span>}
          </div>
          {!over && !paused && (
            <div dir="ltr" className="sea-deck">
              <button type="button" className="rail-horn" aria-label="צופר" onPointerDown={(e) => { e.preventDefault(); act('horn'); }} onClick={(e) => { if (!e.detail) act('horn'); }}>
                <svg viewBox="0 0 48 48" aria-hidden="true"><path d="M6 20v8h7l16 9V11L13 20Z" fill="#fff" /><path d="M34 17c3 4 3 10 0 14m5-19c6 7 6 17 0 24" fill="none" stroke="#fff" strokeWidth="3.4" strokeLinecap="round" /></svg>צופר
              </button>
              <div dir="rtl" className="sea-keys">
                {ui.doors && <button type="button" className="sea-tie" onClick={() => act('doors')}>{ui.open ? 'לסגור דלתות' : 'לפתוח דלתות'}</button>}
                {ui.rev && <button type="button" className="sea-tie" onClick={() => act('turn')}>{ui.back ? 'לנסוע קדימה' : 'לנסוע לאחור'}</button>}
                <div className="sea-row">
                  {ui.coal && key('coal', 'פחם')}{ui.sand && key('sand', 'חול', ui.sanding)}{key('view', 'מבט')}{key('pause', 'הפסקה')}
                </div>
              </div>
              <Handle value={ui.lever} onChange={lever} />
            </div>
          )}
        </>
      )}
      {paused && go && !over && (
        <Sheet title="הפסקה">
          <button type="button" className="go min-h-13 w-full text-lg" onClick={() => setPaused(false)}>להמשיך לנסוע</button>
          <div className="mt-2 grid grid-cols-2 gap-2">
            <button type="button" className="pick min-h-12 font-semibold" onClick={again}>מההתחלה</button>
            <button type="button" className="pick min-h-12 font-semibold" onClick={onMenu}>לתפריט</button>
          </div>
          <div className="mt-3"><Switch on={loud} onChange={setSound} name="צלילים" /></div>
          <p className="mt-3 text-[15px] leading-snug">הידית למעלה נותנת כוח, ולמטה בולמת. רכבת צריכה מאות מטרים כדי לעצור, לכן כדאי לעקוב אחרי המהירות המומלצת.</p>
          {!touch && <dl className="mt-3 grid grid-cols-[auto_1fr] gap-x-4 gap-y-1 text-[15px]">{KEYS.map(([k, n]) => <div key={k} className="contents"><dt className="font-semibold">{k}</dt><dd>{n}</dd></div>)}</dl>}
        </Sheet>
      )}
      {go && ui?.fail && (
        <Sheet title={ui.fail.title}>
          <p className="mb-4">{ui.fail.text}</p>
          <button type="button" className="go min-h-13 w-full text-lg" onClick={again}>לנסות שוב</button>
          <button type="button" className="pick mt-2 min-h-12 w-full font-semibold" onClick={onMenu}>לתפריט</button>
        </Sheet>
      )}
      {go && ui?.result && (
        <Sheet title={m.free ? 'הגענו לתחנה האחרונה' : 'המשימה הושלמה'}>
          {!m.free && <p dir="ltr" className="text-center text-5xl text-star" aria-label={`${ui.result.stars} כוכבים מתוך 3`}>{'★'.repeat(ui.result.stars)}{'☆'.repeat(3 - ui.result.stars)}</p>}
          <p className="my-3 text-center text-[17px]">{ui.result.km >= 1 ? `${ui.result.km.toFixed(1)} ק״מ ב־` : 'בזמן של '}{mmss(ui.result.time)} דקות</p>
          {!m.free && <p className="mb-4 text-center text-[15px]">{ui.result.notes.length ? `מה לשפר: ${ui.result.notes.join(', ')}` : 'נסיעה נקייה, בלי אף טעות'}</p>}
          <button type="button" className="go min-h-13 w-full text-lg" onClick={onMenu}>{m.free ? 'לתפריט' : 'למשימה הבאה'}</button>
          <button type="button" className="pick mt-2 min-h-12 w-full font-semibold" onClick={again}>שוב מההתחלה</button>
        </Sheet>
      )}
      {!go && (
        <div className="absolute inset-0 grid place-items-center bg-deep p-6 text-center">
          {phase === 'fail' || phase === 'lost' ? (
            <div>
              <p className="mb-1 text-xl font-bold">{phase === 'lost' ? 'הגרפיקה נעצרה' : 'הנסיעה לא נפתחה'}</p>
              <p className="mb-4">{phase === 'lost' ? 'הטלפון עצר את המשחק כדי לפנות זיכרון.' : 'כדאי לבדוק את החיבור לאינטרנט ולנסות שוב.'}</p>
              <button type="button" className="go min-h-12 px-6" onClick={onMenu}>חזרה לתפריט</button>
            </div>
          ) : (
            <div className="w-full max-w-md" role="status">
              <p className="display text-6xl">{m.free ? LINES[m.line].name : m.name}</p>
              <p className="mb-4 mt-2">{STEP[phase]}</p>
              <div className="h-1.5 overflow-hidden rounded bg-white/25"><div className="h-full rounded bg-white transition-[width] duration-300" style={{ width: `${((phase + 1) / STEP.length) * 100}%` }} /></div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
