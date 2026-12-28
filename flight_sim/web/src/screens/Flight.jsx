// מסך הטיסה: מחבר את המנוע (three/stage.js) לכפתורים, למקלדת וללוח הנתונים
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { EFFECTS, Stage, VIEWS } from '../three/stage.js';
import { planeById } from '../lib/planes.js';
import { STARTS } from '../lib/places.js';
import { ACTIONS, axes, isAxis } from '../lib/controls.js';
import { onBack, rideBack } from '../lib/back.js';
import { STEPS, allGood, isTouch, lost, mark } from '../lib/quality.js';
import { clamp } from '../lib/geo.js';
import { makeSound } from '../lib/sound.js';
import { StickPad, ThrottlePad } from '../components/Pads.jsx';
import { Marks, drawMarks } from '../components/Marks.jsx';
import PlaneArt from '../components/PlaneArt.jsx';
import { isWar, missionById } from '../lib/missions.js';
import { MissionHud, WeaponKeys } from '../components/MissionHud.jsx';
import { DoneSheet, EffectsSheet, EndSheet, LostSheet, PauseSheet } from '../components/Sheets.jsx';

const ORDER = ['start', 'land', 'sky', 'plane', 'city', 'first'];
const ALL = Object.fromEntries(EFFECTS.map((e) => [e.id, true]));
const NONE = Object.fromEntries(EFFECTS.map((e) => [e.id, false]));
const VIEW_NAME = { out: 'מבחוץ', in: 'מתא הטייס', side: 'מהצד' };
const SPIN_NO = { ground: 'גלגול עושים באוויר', low: 'נמוך מדי לגלגול: לטפס קצת', slow: 'לאט מדי לגלגול: להוסיף גז', landing: 'אי אפשר גלגול באמצע נחיתה' };
const DIRS = ['צפון', 'צפון־מזרח', 'מזרח', 'דרום־מזרח', 'דרום', 'דרום־מערב', 'מערב', 'צפון־מערב'];
const nf = new Intl.NumberFormat('he-IL');

export default function Flight({ set, change, tier, onHome, onMenu }) {
  const [phase, setPhase] = useState('start'); // שלב טעינה או fly / end / lost / fail
  const [left, setLeft] = useState(0);
  const [why, setWhy] = useState(null);
  const [paused, setPaused] = useState(false);
  const [sheet, setSheet] = useState(false);
  const [fx, setFxState] = useState(ALL);
  const [view, setViewState] = useState('out');
  const [thr, setThr] = useState(0.62);
  const [flags, setFlags] = useState({ ab: false, brake: false, gear: false, stall: false, low: false, ground: false, stopped: false, can: !set.mission, auto: false });
  const [toast, setToast] = useState(null);
  const [touch] = useState(isTouch);
  const [game, setGame] = useState(null); // מה שמוצג מהמשימה: הטקסט, התחמושת, מצב המטוס
  const [say, setSay] = useState(null);
  const [landing, setLanding] = useState(null); // הטקסט של הנחיתה, כשיש
  const [jump, setJump] = useState(null);
  const [done, setDone] = useState(null);
  const def = missionById(set.mission);
  const goBack = useEffectEvent(() => {
    if (jump) return;
    if (sheet && !paused) setSheet(false);
    else rideBack({ go: phase === 'fly', over: done, paused, pause: () => setPaused(true), leave: done ? onMenu : onHome });
  });
  useEffect(() => {
    return onBack(() => goBack());
  }, []);
  const war = isWar(def);
  const job = ['drop', 'fire', 'spray'].includes(def?.kind); // כפתור אחד גדול במקום נשק
  const gun = useRef(false);
  const marks = useRef({ pins: [] });
  const canvas = useRef(null);
  const stage = useRef(null);
  const sound = useRef(null);
  const keys = useRef(new Set());
  const climb = useRef(false); // במסוק: מחזיקים מקש כדי לעלות או לרדת
  const pad = useRef({ roll: 0, pitch: 0 });
  const num = useRef({});
  const tags = useRef([]);
  const spec = planeById(set.plane);
  const { heli } = spec;
  const invert = set.invert && !heli; // במסוק למעלה = קדימה, תמיד
  const place = STARTS.find((p) => p.id === set.place);

  // נקרא בכל תמונה: מספרים ותוויות נכתבים ישר למסך, בלי לצייר מחדש את React
  const onHud = useEffectEvent((s) => {
    const k = axes(keys.current, invert);
    s.input.pitch = clamp(pad.current.pitch + k.pitch, -1, 1);
    s.input.roll = clamp(pad.current.roll + k.roll, -1, 1);
    s.input.yaw = k.yaw;
    if (heli) {
      // הידית חוזרת לאמצע כשעוזבים, והמסוק שומר על הגובה
      if (k.thr) s.ctl.throttle = 0.5 + 0.5 * k.thr;
      else if (climb.current) s.ctl.throttle = 0.5;
      climb.current = Boolean(k.thr);
    } else if (k.thr) {
      s.ctl.throttle = clamp(s.ctl.throttle + k.thr * 0.012, 0, 1);
      if (s.frames % 6 === 0) setThr(s.ctl.throttle);
    }
    s.gun = (war || def?.kind === 'spray') && (gun.current || k.gun);
    drawMarks(marks.current, phase === 'fly' ? s : null);
    tags.current.forEach((el, i) => {
      if (!el) return;
      const l = set.labels && phase === 'fly' ? s.labels[i] : null;
      el.style.opacity = l ? '1' : '0';
      if (!l) return;
      el.style.transform = `translate(${l.x}px, ${l.y}px) translate(-50%, -100%)`;
      const t = `${l.name}  ${l.d < 1000 ? `${Math.round(l.d / 50) * 50} מ׳` : `${(l.d / 1000).toFixed(l.d < 10000 ? 1 : 0)} ק״מ`}`;
      if (el.firstChild.textContent !== t) el.firstChild.textContent = t;
    });
    if (s.frames % 5) return;
    const i = s.info();
    const n = num.current;
    if (n.kmh) n.kmh.textContent = Math.round(i.kmh);
    if (n.alt) n.alt.textContent = nf.format(Math.max(0, Math.round(i.agl)));
    if (n.hdg) n.hdg.textContent = `${DIRS[Math.round(i.hdg / 45) % 8]} ${Math.round(i.hdg) % 360}°`;
    if (n.vs) n.vs.textContent = Math.abs(i.vs) < 1.5 ? '' : i.vs > 0 ? '▲' : '▼';
    const m = s.m;
    sound.current?.update(s.s, s.view === 'in', s.paused, m?.storm || 0, m?.arena?.warn && !s.ended ? m.arena.warn.d : null);
    if (m) {
      const a = m.arena;
      const g = { text: m.text, skip: m.canSkip, left: m.left ?? null, hp: a ? Math.ceil(a.hp / 5) * 5 : null, missiles: a?.ammo.missiles, bombs: a?.ammo.bombs, flares: a?.ammo.flares, shells: a ? Math.ceil(a.ammo.shells / 40) * 40 : 0, warn: Boolean(a?.warn), lock: Boolean(a?.lock) };
      setGame((o) => (o && Object.keys(g).every((q) => o[q] === g[q]) ? o : g));
    }
    const c = s.ctl;
    setThr((o) => (Math.abs(o - c.throttle) > 0.01 ? c.throttle : o)); // הטייס האוטומטי והבלימה מזיזים את הגז
    setLanding(s.land && !s.jumping ? s.land.text : null);
    const f = { ab: c.ab, brake: c.brake, gear: c.gear, stall: i.stall, low: !heli && !m?.low && !i.ground && i.vs < -6 && i.agl < -i.vs * 6 && !s.ended, ground: i.ground, stopped: i.ground && i.kmh < 8, can: s.canLand, auto: Boolean(s.land?.auto) && !i.ground };
    setFlags((o) => (Object.keys(f).every((q) => o[q] === f[q]) ? o : f));
    if (s.s.landed) {
      s.s.landed = false;
      if (!def && !s.land) setToast(heli ? 'נחיתה מצוינת. להמראה: להרים את הידית' : 'נחיתה מצוינת');
    }
  });
  const onSay = useEffectEvent((q) => {
    sound.current?.play(q.ring ? 'ring' : 'radio');
    if (q.ring) setToast(q.text);
    else setSay({ ...q });
  });
  const onLand = useEffectEvent((w) => {
    setToast(w === 'manual' ? 'ההגה אצלך. להמשיך אל הסימון ולהוריד גז' : 'נחיתה מצוינת! להמראה: ללחוץ על ״המראה״ ולתת גז');
  });
  const onDone = useEffectEvent((r) => {
    if ((set.stars[set.mission] || 0) < r.stars) change({ stars: { ...set.stars, [set.mission]: r.stars } });
    setSheet(false);
    setTimeout(() => {
      setDone(r);
      if (stage.current) stage.current.paused = true;
      sound.current?.update(stage.current?.s, false, true);
    }, 1500);
  });
  const onJump = useEffectEvent((j) => {
    setJump(j);
    if (!j && stage.current) setThr(stage.current.ctl.throttle);
  });
  const onEnd = useEffectEvent((w) => {
    if (w !== 'missed') sound.current?.crash();
    navigator.vibrate?.(180);
    setWhy(w);
    setSheet(false);
    setTimeout(() => setPhase((p) => (p === 'fly' ? 'end' : p)), 700);
  });

  useEffect(() => {
    let dead = false;
    let s = null;
    (async () => {
      await mark('start', tier);
      try {
        s = new Stage(canvas.current, {
          tier, mission: set.mission, onSay, onDone, onJump, onLand,
          onSound: (n, d) => sound.current?.play(n, d),
          onStep: (p, n) => {
            if (dead) return;
            setPhase(p);
            setLeft(n || 0);
          },
          onHud, onEnd,
          onLost: () => {
            lost();
            setPhase('lost');
          },
        });
        stage.current = s;
        if (import.meta.env.DEV) window.__stage = s;
        if (dead) return;
        await s.load();
        if (dead) return;
        Object.assign(s.ctl, { assist: set.assist, solid: set.solid });
        await s.start({ place: set.place, plane: set.plane, time: set.time, weather: set.weather, ground: set.ground });
        if (dead) return;
        setThr(s.ctl.throttle);
        try {
          sound.current = makeSound(spec);
          if (import.meta.env.DEV) window.__snd = sound.current;
          sound.current.mute(!set.sound);
        } catch {
          sound.current = null;
        }
        setPhase('fly');
        setToast(!def && heli ? (touch ? 'ידית שמאלית: לעלות ולרדת. מקל: קדימה, אחורה ופנייה' : 'Shift ו-Z לעלות ולרדת, חצים קדימה ולפנות, B לריחוף') : !def && set.ground ? (touch ? 'גז עד הסוף, ובמהירות הנכונה למשוך את המקל' : 'Shift לגז, ואז חץ למעלה') : null);
      } catch (e) {
        console.error(e);
        if (!dead) setPhase('fail');
      }
    })();
    const size = () => s?.r && s.cam && s.resize();
    window.addEventListener('resize', size);
    let lock = null;
    navigator.wakeLock?.request('screen').then((l) => {
      lock = l;
    }).catch(() => {});
    return () => {
      dead = true;
      allGood(); // יצאו מרצון – זו לא קריסה
      window.removeEventListener('resize', size);
      lock?.release().catch(() => {});
      sound.current?.stop();
      s?.dispose();
      stage.current = null;
    };
    // המנוע נבנה פעם אחת לכל טיסה; שינוי הגדרות מטופל למטה
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  useEffect(() => {
    if (stage.current) Object.assign(stage.current.ctl, { assist: set.assist, solid: set.solid });
    sound.current?.mute(!set.sound);
  }, [set.assist, set.solid, set.sound]);
  useEffect(() => {
    if (stage.current) stage.current.paused = paused;
    if (paused && stage.current) sound.current?.update(stage.current.s, false, true);
  }, [paused]);
  useEffect(() => {
    if (!toast) return undefined;
    const t = setTimeout(() => setToast(null), 4200);
    return () => {
      clearTimeout(t);
    };
  }, [toast]);

  useEffect(() => {
    if (!say) return undefined;
    const t = setTimeout(() => setSay(null), 7000);
    return () => {
      clearTimeout(t);
    };
  }, [say]);

  const setFx = (f) => {
    setFxState(f);
    stage.current?.setEffects(f);
  };
  const again = () => {
    setDone(null);
    setSay(null);
    if (stage.current) stage.current.paused = false;
    stage.current?.again();
    if (stage.current) setThr(stage.current.ctl.throttle);
    setWhy(null);
    setPaused(false);
    setPhase('fly');
  };
  const act = useEffectEvent((a) => {
    const s = stage.current;
    if (!s) return;
    if (phase === 'end') {
      if (a === 'again') again();
      return;
    }
    if (phase !== 'fly' || jump) return;
    if (done) {
      if (a === 'again') again();
      return;
    }
    if (a === 'pause') setPaused((p) => !p);
    if (paused) return;
    if (a === 'view') {
      const v = VIEWS[(VIEWS.indexOf(view) + 1) % VIEWS.length];
      s.setView(v);
      setViewState(v);
      setToast(VIEW_NAME[v]);
    } else if (a === 'ab') {
      if (!spec.ab) return;
      s.ctl.ab = !s.ctl.ab;
      if (s.ctl.ab) {
        s.ctl.throttle = 1;
        setThr(1);
      }
    } else if (a === 'brake') s.ctl.brake = !s.ctl.brake;
    else if (a === 'gear') {
      if (spec.fixed || s.s.onGround) return;
      s.autoGear = false;
      s.ctl.gear = !s.ctl.gear;
    } else if (a === 'spin') {
      const no = s.spin();
      if (no) setToast(SPIN_NO[no]);
    } else if (a === 'land') {
      const r = s.goLand();
      if (r === 'auto') setToast(touch ? 'רוצים לנחות לבד? פשוט לגעת במקל' : 'רוצים לנחות לבד? פשוט להזיז את ההגה');
      else if (r === 'off') setToast('הנחיתה בוטלה, ממשיכים לטוס');
      else if (r === 'ready') setToast(touch ? 'גז עד הסוף, ובמהירות הנכונה למשוך את המקל' : 'Shift לגז, ואז חץ למעלה');
    } else if (a === 'fx') setSheet((v) => !v);
    else if (a === 'before') setFx(EFFECTS.every((e) => fx[e.id]) ? NONE : ALL);
    else if (a === 'again') again();
    else if (a === 'skip') {
      s.skip();
      setThr(s.ctl.throttle);
    } else if (s.m && (war || (a === 'bomb' && (def.kind === 'drop' || def.kind === 'fire')))) s.m.act[a] = true;
  });
  useEffect(() => {
    const down = (e) => {
      if (e.metaKey || (e.ctrlKey && e.code !== 'ControlLeft')) return;
      if (isAxis(e.code)) {
        keys.current.add(e.code);
        if (e.code.startsWith('Arrow')) e.preventDefault();
      } else if (ACTIONS[e.code] && !e.repeat) {
        if (e.code === 'Space' && e.target.closest?.('[role="dialog"]')) return;
        e.preventDefault();
        act(ACTIONS[e.code]);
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
  }, []);

  // גרירה על השמיים = להסתכל מסביב
  const drag = useRef(null);
  const look = {
    onPointerDown: (e) => {
      drag.current = { id: e.pointerId, x: e.clientX, y: e.clientY };
      e.currentTarget.setPointerCapture(e.pointerId);
      if (stage.current) stage.current.look.hold = true;
    },
    onPointerMove: (e) => {
      const d = drag.current;
      const l = stage.current?.look;
      if (!d || d.id !== e.pointerId || !l) return;
      const sg = view === 'in' ? 1 : -1;
      l.x += (e.clientX - d.x) * 0.0055 * (view === 'side' ? 0.6 : sg);
      l.y += (e.clientY - d.y) * 0.0045 * (view === 'in' ? 1 : view === 'side' ? 0.4 : -1);
      l.t = 0;
      d.x = e.clientX;
      d.y = e.clientY;
    },
    onPointerUp: () => {
      drag.current = null;
      if (stage.current) stage.current.look.hold = false;
    },
  };
  look.onPointerCancel = look.onPointerUp;

  const loading = STEPS[phase] && phase !== 'lost';
  const fly = phase === 'fly';
  const key = (a, children, on) => (
    <button key={a} type="button" className="key" aria-pressed={on} onPointerDown={(e) => e.stopPropagation()} onClick={() => act(a)}>{children}</button>
  );

  return (
    <div className="flight" onContextMenu={(e) => e.preventDefault()}>
      <canvas ref={canvas} className="absolute inset-0 h-full w-full" {...look} />
      <div dir="ltr" aria-hidden="true" className="hud pointer-events-none absolute inset-0">
        {(def || landing) && <Marks refs={marks} />}
        {Array.from({ length: 7 }, (_, i) => (
          <div key={i} ref={(el) => { tags.current[i] = el; }} className="absolute left-0 top-0 flex flex-col items-center opacity-0 transition-opacity duration-300">
            <span dir="rtl" className="whitespace-nowrap text-[13px] font-semibold" />
            <span className="h-4 w-px bg-white/80" />
          </div>
        ))}
      </div>

      {fly && (
        <>
          <div dir="ltr" className="hud pointer-events-none absolute inset-x-0 top-0 flex items-start justify-between px-4 pt-[max(.7rem,env(safe-area-inset-top))]">
            <div><div className="text-3xl font-bold leading-none lg:text-4xl" ref={(e) => { num.current.kmh = e; }}>0</div><div className="text-[13px]">קמ״ש</div></div>
            <div dir="rtl" className="pt-1 text-center text-[15px] font-semibold" ref={(e) => { num.current.hdg = e; }} />
            <div className="text-right"><div className="text-3xl font-bold leading-none lg:text-4xl"><span className="me-1 align-middle text-sm text-lime" ref={(e) => { num.current.vs = e; }} /><span ref={(e) => { num.current.alt = e; }}>0</span></div><div dir="rtl" className="text-[13px]">מטר מעל הקרקע</div></div>
          </div>
          <div className="hud pointer-events-none absolute inset-x-0 top-[max(4.6rem,13%)] flex flex-col items-center gap-2 px-3 landscape:max-lg:top-[3.4rem]" role="status">
            {flags.stall && <span className="rounded-lg bg-[#c4161c] px-4 py-1.5 text-lg font-bold">הזדקרות: להוריד אף ולתת גז</span>}
            {!flags.stall && flags.low && !landing && !(def?.kind === 'flight') && <span className="rounded-lg bg-[#c4161c] px-4 py-1.5 text-lg font-bold">למשוך למעלה</span>}
            {!def && landing && <span className="rounded-lg bg-glass px-3.5 py-1.5 text-center text-[16px] font-semibold leading-snug">{landing}</span>}
            {def && game && <MissionHud heli={heli} game={landing ? { ...game, text: landing } : game} say={say} touch={touch} onSkip={() => act('skip')} />}
            {toast && <span className="rounded-lg bg-glass px-4 py-1.5 text-[17px] font-semibold">{toast}</span>}
          </div>
          {!sheet && (
            <div dir="ltr" className="pointer-events-none absolute inset-x-0 bottom-0 flex items-end justify-between gap-2 px-3 portrait:flex-wrap pb-[max(.9rem,env(safe-area-inset-bottom))] portrait:pb-[max(1.6rem,env(safe-area-inset-bottom))] *:pointer-events-auto">
              <ThrottlePad value={thr} name={heli ? 'גובה' : 'גז'} spring={Boolean(heli)} onChange={(v) => { setThr(v); if (stage.current) { stage.current.ctl.throttle = v; if (v < 0.9) stage.current.ctl.ab = false; } }} />
              {(war || job) && game && <WeaponKeys kind={def.kind} game={game} act={act} onGun={(v) => { gun.current = v; }} />}
              <div dir="rtl" className={`flex flex-wrap justify-center gap-2 portrait:order-first portrait:mb-1 portrait:basis-full portrait:gap-1.5 portrait:*:px-1 ${!flags.ground && !spec.fixed && !war ? 'portrait:px-[max(0px,calc(50%-8.4rem))]' : ''}`}>
                {key('view', 'מבט')}
                {!flags.ground && !heli && !job && key('spin', 'גלגול')}
                {flags.can && (!flags.ground || (flags.stopped && !def)) && key('land', flags.ground ? 'המראה' : 'נחיתה', flags.auto)}
                {spec.ab && key('ab', 'מבער', flags.ab)}
                {key('brake', heli ? 'ריחוף' : 'בלם', flags.brake)}
                {!spec.fixed && !flags.ground && !war && def?.kind !== 'fire' && key('gear', 'גלגלים', flags.gear)}
                {key('fx', <>לפני<br />ואחרי</>)}
                {key('pause', 'הפסקה')}
              </div>
              {touch ? <StickPad invert={invert} onMove={(v) => { pad.current = v; }} /> : <div className="w-[62px]" />}
            </div>
          )}
          {sheet && !paused && <EffectsSheet fx={fx} setFx={setFx} onClose={() => setSheet(false)} />}
          {paused && <PauseSheet heli={heli} set={set} change={change} onResume={() => setPaused(false)} onAgain={again} onHome={onHome} />}
        </>
      )}
      {done && fly && <DoneSheet done={done} onAgain={again} onMenu={onMenu} />}
      <div className={`pointer-events-none absolute inset-0 z-20 grid place-items-center bg-deep px-6 text-center transition-opacity duration-400 ${jump ? 'opacity-100' : 'opacity-0'}`} role="status">
        {jump && <div><p className="text-4xl font-bold">{jump.text}</p><p className="mt-2 text-lg">{jump.sub}</p></div>}
      </div>
      {phase === 'end' && <EndSheet why={why} heli={heli} onAgain={again} onHome={onHome} />}
      {phase === 'lost' && <LostSheet onHome={onHome} />}
      {phase === 'fail' && (
        <div className="absolute inset-0 grid place-items-center bg-deep p-6 text-center">
          <div>
            <p className="mb-1 text-xl font-bold">הטיסה לא נפתחה</p>
            <p className="mb-4">כדאי לבדוק את החיבור לאינטרנט ולנסות שוב.</p>
            <button type="button" className="go min-h-12 px-6" onClick={onHome}>חזרה</button>
          </div>
        </div>
      )}
      {loading && (
        <div className="absolute inset-0 bg-deep">
          <PlaneArt id={set.plane} />
          <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-deep to-transparent px-6 pb-[max(2.4rem,env(safe-area-inset-bottom))] pt-28">
            <div className="mx-auto max-w-md" role="status">
              <p className="display text-5xl">{def ? def.name : place.name}</p>
              <p className="mb-4">{STEPS[phase]}{phase === 'city' && left > 0 ? `, נשארו ${left} אזורים` : ''}</p>
              <div className="h-1.5 overflow-hidden rounded bg-white/25"><div className="h-full rounded bg-white transition-[width] duration-300" style={{ width: `${((ORDER.indexOf(phase) + 1) / ORDER.length) * 100}%` }} /></div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
