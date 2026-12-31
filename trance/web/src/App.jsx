import { useCallback, useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import Sun from './components/Sun.jsx';
import Fader from './components/Fader.jsx';
import Character from './components/Characters.jsx';
import { InstallSheet, LoopsSheet, MicSheet, NotesSheet, SetupSheet, ShareSheet } from './components/Sheets.jsx';
import { Player } from './lib/player.js';
import { BUILD_STEPS } from './lib/arrange.js';
import { MIC_PRESET, TRACKS, VOICE, decodeSong, randomSong, randomSteps } from './lib/song.js';
import { load, save } from './lib/store.js';
import { askInstall, installPrompt, isInstalled, subscribeInstall, wantsInstall } from './lib/install.js';

const fromLink = () => {
  const m = window.location.hash.match(/^#s=(.*)$/);
  return m ? { song: decodeSong(m[1]) } : null;
};
const clearHash = () => window.history.replaceState(null, '', window.location.pathname + window.location.search);
const MAX_RECORD_MS = 5 * 60 * 1000;

export default function App() {
  const first = useMemo(() => {
    const stored = load();
    const link = fromLink();
    return { stored, link };
  }, []);
  const [song, setSong] = useState(first.link?.song || first.stored.song);
  const [saved, setSaved] = useState(first.stored.saved);
  const [theme, setTheme] = useState(first.stored.theme);
  const [selected, setSelected] = useState(5);
  const [playing, setPlaying] = useState(false);
  const [sheet, setSheet] = useState(wantsInstall() && !isInstalled() ? 'install' : null);
  const [mic, setMic] = useState(null);
  const [recording, setRecording] = useState(null); // null | 'live' | AudioBuffer
  const [build, setBuild] = useState(null); // null | 'armed' | כמה פעימות נשארו
  const [toast, setToast] = useState('');
  const [undoCount, setUndoCount] = useState(0);
  const prompt = useSyncExternalStore(subscribeInstall, installPrompt);

  const player = useRef(null);
  if (!player.current) {
    player.current = new Player();
    player.current.setSong(song);
  }
  const history = useRef(first.link?.song && !first.stored.fresh ? [first.stored.song] : []);
  const songRef = useRef(song);
  const root = useRef(null);
  const sun = useRef(null);

  // ---- שינוי הטראק, עם ביטול ----
  const remember = useCallback(() => {
    const h = history.current;
    if (h[h.length - 1] === songRef.current) return;
    h.push(songRef.current);
    if (h.length > 60) h.shift();
    setUndoCount(h.length);
  }, []);
  const apply = useCallback((next) => {
    songRef.current = next;
    player.current.setSong(next);
    setSong(next);
  }, []);
  const change = useCallback((next) => { remember(); apply(next); }, [remember, apply]);
  // גרירה בתוך חלון (מהירות, עוצמה, ציור תווים) = ביטול אחד, לא מאה
  const lastSoft = useRef(0);
  const changeSoft = (next) => {
    if (Date.now() - lastSoft.current > 500) remember();
    lastSoft.current = Date.now();
    apply(next);
  };
  const withTrack = (i, patch) => ({ ...songRef.current, tracks: songRef.current.tracks.map((t, n) => (n === i ? { ...t, ...patch } : t)) });
  const undo = () => {
    let prev = history.current.pop();
    while (prev === songRef.current && history.current.length) prev = history.current.pop();
    setUndoCount(history.current.length);
    if (prev) apply(prev);
  };

  useEffect(() => {
    setUndoCount(history.current.length);
    if (first.link) {
      clearHash();
      if (!first.link.song) setToast('This link is broken, so here is a starter track');
    }
  }, [first]);
  useEffect(() => {
    const open = () => {
      const link = fromLink();
      if (!link) return;
      clearHash();
      if (link.song) change(link.song); else setToast('This link is broken');
    };
    window.addEventListener('hashchange', open);
    return () => window.removeEventListener('hashchange', open);
  }, [change]);
  useEffect(() => {
    const id = setTimeout(() => { save({ song, saved, theme }); }, 300);
    return () => clearTimeout(id);
  }, [song, saved, theme]);
  useEffect(() => {
    if (theme === 'auto') delete document.documentElement.dataset.theme;
    else document.documentElement.dataset.theme = theme;
  }, [theme]);
  useEffect(() => {
    if (!toast) return undefined;
    const id = setTimeout(() => setToast(''), 3500);
    return () => clearTimeout(id);
  }, [toast]);

  // ---- נגינה ----
  const start = () => {
    try {
      player.current.start();
      setPlaying(true);
    } catch {
      setToast('This browser cannot play sound. Try Chrome or Safari');
    }
  };
  const stop = useCallback(() => {
    player.current.stop();
    setPlaying(false);
    setBuild(null);
  }, []);
  const toggle = () => (playing ? stop() : start());

  // הנפשה לפי מה שנשמע באמת: משנים את ה-DOM ישר, בלי לצייר מחדש את כל המסך
  useEffect(() => {
    if (!playing) return undefined;
    let raf;
    const rays = sun.current.querySelectorAll('.ray');
    const pads = root.current.querySelectorAll('.pad');
    const pupils = sun.current.querySelector('.pupils');
    const bounce = (el, name, frames, ms) => {
      el?.getAnimations?.().filter((a) => a.id === name).forEach((a) => a.cancel());
      el?.animate?.(frames, { duration: ms, easing: 'ease-out', id: name });
    };
    const calm = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    const frame = () => {
      for (const e of player.current.due()) {
        rays.forEach((r, i) => r.classList.toggle('now', i === e.step));
        root.current.querySelectorAll('.lamp').forEach((l, i) => l.classList.toggle('now', i === e.bar % 4));
        document.querySelectorAll('.grid button.now').forEach((b) => b.classList.remove('now'));
        document.querySelectorAll(`.grid button[data-col="${e.step}"]`).forEach((b) => b.classList.add('now'));
        const a = (e.step / 16) * 2 * Math.PI;
        if (pupils) pupils.style.transform = `translate(${Math.sin(a) * 8}px, ${-Math.cos(a) * 8}px)`;
        if (!calm) {
          if (e.hits.includes('kick')) bounce(sun.current.querySelector('.face'), 'kick', [{ scale: 1.09 }, { scale: 1 }], 240);
          e.hits.forEach((id) => {
            const el = pads[TRACKS.findIndex((t) => t.id === id)]?.querySelector('.char');
            bounce(el, 'hop', [{ transform: 'translateY(-14%) scale(.94,1.1)' }, { transform: 'translateY(0) scale(1.08,.92)', offset: 0.6 }, { transform: 'none' }], 230);
          });
        }
        root.current.style.setProperty('--build', e.build === null ? 0 : e.build / BUILD_STEPS);
        if (e.build !== null && e.build % 4 === 0) setBuild((BUILD_STEPS - e.build) / 4);
        if (e.dropped) {
          setBuild(null);
          root.current.classList.add('burst');
          setTimeout(() => root.current?.classList.remove('burst'), 900);
        }
      }
      raf = requestAnimationFrame(frame);
    };
    raf = requestAnimationFrame(frame);
    return () => {
      cancelAnimationFrame(raf);
      rays.forEach((r) => r.classList.remove('now'));
      root.current?.style.setProperty('--build', 0);
    };
  }, [playing]);

  // רווח במקלדת = נגן / עצור (במחשב)
  useEffect(() => {
    const onKey = (e) => {
      if (e.code !== 'Space' || e.target.closest?.('button,input,dialog,a,audio')) return;
      e.preventDefault();
      if (player.current.playing) stop(); else start();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [stop]);

  const drop = () => {
    if (!playing) start();
    player.current.drop();
    setBuild((b) => b ?? 'armed');
  };

  // ---- כלים ----
  const tapPad = (i) => {
    const on = song.tracks[i].on;
    if (i === selected) change(withTrack(i, { on: !on }));
    else {
      setSelected(i);
      if (!on) change(withTrack(i, { on: true }));
    }
  };
  const turnSound = (by) => {
    const n = TRACKS[selected].presets.length;
    const preset = (song.tracks[selected].preset + by + n) % n;
    change(withTrack(selected, { preset, on: true }));
    if (selected === VOICE && preset === MIC_PRESET && !mic) setSheet('mic');
  };

  const toggleRecord = async () => {
    if (recording === 'live') {
      try {
        const audio = await player.current.stopRecording();
        stop();
        if (!audio || audio.duration < 0.5) throw new Error('empty');
        setRecording(audio);
        setSheet('share');
      } catch {
        setRecording(null);
        setToast('The recording did not work. Try again');
      }
      return;
    }
    if (!window.MediaRecorder) { setToast('This browser cannot record. Use Share to make an MP3'); return; }
    try {
      player.current.startRecording();
      if (!playing) start();
      setRecording('live');
      setToast('Recording. Play with everything, then tap Stop');
    } catch {
      setToast('The recording did not work. Try again');
    }
  };
  const recordRef = useRef(toggleRecord);
  recordRef.current = toggleRecord;
  useEffect(() => {
    if (recording !== 'live') return undefined;
    const id = setTimeout(() => recordRef.current(), MAX_RECORD_MS);
    return () => clearTimeout(id);
  }, [recording]);

  const t = TRACKS[selected];
  const track = song.tracks[selected];
  const closeSheet = () => {
    setSheet(null);
    if (recording !== 'live') setRecording(null);
  };
  const openSheet = (name) => {
    if (recording !== 'live') setRecording(null);
    setSheet(name);
  };

  return (
    <div className={`app ${build !== null ? 'building' : ''}`} ref={root} style={{ '--c': t.color }}>
      <main className="stage">
        <header className="top">
          <h1>Sunstomp</h1>
          <button type="button" className="tag" onClick={undo} disabled={!undoCount}>Undo</button>
          <button type="button" className="tag" onClick={() => openSheet('setup')}>Tune</button>
          {!isInstalled() && <button type="button" className="tag install-tag" onClick={() => openSheet('install')}>Install</button>}
        </header>
        <div className="sky" aria-hidden="true" />
        <div className="sunbox">
          <Sun sunRef={sun} steps={track.steps} playing={playing} onToggle={toggle} onEditStart={remember}
            onStep={(i, v) => {
              const steps = songRef.current.tracks[selected].steps;
              if (steps[i] !== v) apply(withTrack(selected, { steps: steps.map((x, n) => (n === i ? v : x)), ...(v && { on: true }) }));
            }} />
        </div>
        <div className="caption">
          <span className="now-title">{playing ? song.title || 'Untitled' : `Tap the sun to play ${song.title || 'your track'}`}</span>
          <span className="lamps" aria-hidden="true"><i className="lamp" /><i className="lamp" /><i className="lamp" /><i className="lamp" /></span>
        </div>
      </main>

      <section className="panel">
        <div className="sound">
          <button type="button" className="key arrow" onClick={() => turnSound(-1)} aria-label="Previous sound"><svg viewBox="0 0 24 24"><path d="M15 4 7 12l8 8" /></svg></button>
          <div className="name" aria-live="polite"><b>{t.name}</b><span>{t.presets[track.preset]}</span></div>
          <button type="button" className="key arrow" onClick={() => turnSound(1)} aria-label="Next sound"><svg viewBox="0 0 24 24"><path d="m9 4 8 8-8 8" /></svg></button>
          <button type="button" className="key" onClick={() => openSheet('notes')}>Notes</button>
          <button type="button" className="key" onClick={() => (selected === VOICE ? openSheet('mic') : change(withTrack(selected, { steps: randomSteps(t.id), on: true })))}>{selected === VOICE ? 'Mic' : 'Riff'}</button>
        </div>

        <div className="pads">
          {TRACKS.map((tr, i) => (
            <button type="button" key={tr.id} className={`pad ${song.tracks[i].on ? 'on' : ''} ${i === selected ? 'sel' : ''}`} style={{ '--c': tr.color }}
              aria-pressed={song.tracks[i].on} onClick={() => tapPad(i)}>
              <Character id={tr.id} awake={song.tracks[i].on} /><span>{tr.name}</span>
            </button>
          ))}
        </div>

        <div className="mix">
          <Fader label="Heat" value={song.heat} onStart={remember} onChange={(heat) => apply({ ...songRef.current, heat })} />
          <button type="button" className="drop" onClick={drop} disabled={build !== null} aria-label="Drop">{build === null ? 'Drop' : build === 'armed' ? 'Ready' : build}</button>
          <Fader label="Squelch" value={song.squelch} onStart={remember} onChange={(squelch) => apply({ ...songRef.current, squelch })} />
        </div>

        <nav className="bar">
          <button type="button" onClick={() => openSheet('loops')}><svg viewBox="0 0 24 24"><path d="M4 9a8 8 0 0 1 14-3l2 2M20 3v5h-5M20 15a8 8 0 0 1-14 3l-2-2M4 21v-5h5" /></svg>Loops</button>
          <button type="button" onClick={() => { change({ ...randomSong(), title: '' }); if (!playing) start(); }}><svg viewBox="0 0 24 24"><path d="M12 2v6M12 16v6M2 12h6M16 12h6M5 5l4 4M15 15l4 4M19 5l-4 4M9 15l-4 4" /></svg>Surprise</button>
          <button type="button" className={recording === 'live' ? 'live' : ''} onClick={toggleRecord}><svg viewBox="0 0 24 24">{recording === 'live' ? <rect x="6" y="6" width="12" height="12" rx="2" className="fill" /> : <circle cx="12" cy="12" r="8" className="fill" />}</svg>{recording === 'live' ? 'Stop' : 'Record'}</button>
          <button type="button" className="hot" onClick={() => openSheet('share')} disabled={recording === 'live'}><svg viewBox="0 0 24 24"><path d="M3 11 21 3l-7 18-3-7-8-3Z" /></svg>Share</button>
        </nav>
      </section>

      {toast && <div className="toast" role="status">{toast}</div>}
      {sheet === 'notes' && <NotesSheet index={selected} track={track} onChange={(next) => changeSoft(withTrack(selected, next))} onClose={closeSheet} />}
      {sheet === 'loops' && <LoopsSheet saved={saved} onClose={closeSheet}
        onPick={(s) => { change(s); setSheet(null); if (!playing) start(); }}
        onSave={() => { setSaved([{ id: `${Date.now()}`, song }, ...saved].slice(0, 50)); }}
        onDelete={(id) => setSaved(saved.filter((s) => s.id !== id))} />}
      {sheet === 'setup' && <SetupSheet song={song} onChange={changeSoft} theme={theme} onTheme={setTheme} canInstall={!isInstalled()} onInstall={() => setSheet('install')} onClose={() => setSheet((s) => (s === 'setup' ? null : s))} />}
      {sheet === 'share' && <ShareSheet song={song} mic={mic} recording={recording instanceof AudioBuffer ? recording : null} onBusy={stop}
        onTitle={(title) => apply({ ...songRef.current, title })} onClose={closeSheet} />}
      {sheet === 'mic' && <MicSheet song={song} player={player.current} hasMic={!!mic} onClose={closeSheet}
        onReady={(buffer) => {
          setMic(buffer);
          player.current.setMic(buffer);
          change(withTrack(VOICE, { preset: MIC_PRESET, on: true, steps: [1, ...Array(15).fill(0)] }));
          setSelected(VOICE);
          setSheet(null);
          start();
        }} />}
      {sheet === 'install' && <InstallSheet prompt={prompt} installed={isInstalled()} onClose={closeSheet}
        onInstall={async () => { if (await askInstall()) { setSheet(null); setToast('Installed. Look for the sun on your home screen'); } }} />}
    </div>
  );
}
