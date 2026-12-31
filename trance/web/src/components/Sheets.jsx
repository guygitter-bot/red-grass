import { useEffect, useRef, useState } from 'react';
import Sheet from './Sheet.jsx';
import Fader from './Fader.jsx';
import Character from './Characters.jsx';
import { BPM, JOURNEYS, KEYS, MAX_LEVEL, MIC_PRESET, MOODS, STARTERS, TITLE_MAX, TRACKS, VOICE, encodeSong, randomSteps, safeSong } from '../lib/song.js';
import { renderTrack, toMp3 } from '../lib/export.js';
import { openMic, recordMic } from '../lib/mic.js';
import { stepSeconds } from '../lib/engine.js';
import { isIos } from '../lib/install.js';

const Choice = ({ label, options, value, onPick }) => (
  <fieldset className="choice">
    <legend>{label}</legend>
    <div>{options.map((o, i) => <button type="button" key={o} aria-pressed={i === value} onClick={() => onPick(i)}>{o}</button>)}</div>
  </fieldset>
);

// עורך תווים: אותו דבר כמו הקרניים, רק ברשת (נוח גם למקלדת ולמחשב)
export function NotesSheet({ index, track, onChange, onClose }) {
  const t = TRACKS[index];
  const setStep = (i, v) => onChange({ ...track, steps: track.steps.map((x, n) => (n === i ? v : x)) });
  const grid = useRef(null);
  const paint = useRef(null);
  const cell = (e) => {
    const el = document.elementFromPoint(e.clientX, e.clientY)?.closest?.('[data-cell]');
    return el && grid.current.contains(el) ? el.dataset.cell.split('-').map(Number) : null;
  };
  return (
    <Sheet title={`${t.name} notes`} onClose={onClose}>
      <p className="note">{t.kind === 'note' ? 'Higher square, higher note. Every note fits the mood, so nothing can sound wrong.' : 'Higher square, stronger hit.'}</p>
      <div className="grid" ref={grid} style={{ '--c': t.color }}
        onPointerDown={(e) => {
          const c = cell(e);
          if (!c) return;
          e.currentTarget.releasePointerCapture?.(e.pointerId);
          paint.current = track.steps[c[0]] === c[1] ? 'erase' : 'draw';
          setStep(c[0], paint.current === 'erase' ? 0 : c[1]);
        }}
        onPointerMove={(e) => {
          if (!paint.current) return;
          const c = cell(e);
          if (c) {
            const next = paint.current === 'erase' ? 0 : c[1];
            if (track.steps[c[0]] !== next) setStep(c[0], next);
          }
        }}
        onPointerUp={() => { paint.current = null; }} onPointerLeave={() => { paint.current = null; }} onPointerCancel={() => { paint.current = null; }}>
        {Array.from({ length: MAX_LEVEL }, (_, row) => MAX_LEVEL - row).map((level) => track.steps.map((v, i) => (
          <button type="button" key={`${i}-${level}`} data-cell={`${i}-${level}`} data-col={i} className={`${v === level ? 'on' : ''} ${i % 4 === 0 ? 'beat' : ''}`}
            aria-label={`Step ${i + 1}, level ${level}`} aria-pressed={v === level}
            onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); setStep(i, v === level ? 0 : level); } }} />
        )))}
      </div>
      <Fader label="Volume" value={track.vol} min={0} max={10} show={track.vol} onStart={() => {}} onChange={(vol) => onChange({ ...track, vol })} />
      <div className="row">
        <button type="button" className="key" onClick={() => onChange({ ...track, steps: [...track.steps.slice(1), track.steps[0]] })}>Shift</button>
        <button type="button" className="key" onClick={() => onChange({ ...track, steps: randomSteps(t.id) })}>New idea</button>
        <button type="button" className="key" onClick={() => onChange({ ...track, steps: track.steps.map(() => 0) })}>Clear</button>
      </div>
    </Sheet>
  );
}

const Mini = ({ song }) => (
  <span className="crew">{TRACKS.map((t, i) => song.tracks[i].on && <i key={t.id} style={{ '--c': t.color }}><Character id={t.id} awake /></i>)}</span>
);

export function LoopsSheet({ saved, onPick, onSave, onDelete, onClose }) {
  return (
    <Sheet title="Loops" onClose={onClose}>
      <h3>Start from one of these</h3>
      <div className="loops">
        {STARTERS.map((s) => <button type="button" key={s.title} onClick={() => onPick(s)}><b>{s.title}</b><small>{s.bpm} BPM, {MOODS[s.mood].name}</small><Mini song={s} /></button>)}
      </div>
      <h3>My tracks</h3>
      <button type="button" className="key wide" onClick={onSave}>Save the current track</button>
      {!saved.length && <p className="note">Saved tracks stay on this device.</p>}
      <div className="loops">
        {saved.map((s) => (
          <div key={s.id} className="mine">
            <button type="button" onClick={() => onPick(s.song)}><b>{s.song.title || 'Untitled'}</b><small>{s.song.bpm} BPM, {MOODS[s.song.mood].name}</small><Mini song={s.song} /></button>
            <button type="button" className="del" onClick={() => onDelete(s.id)}>Delete</button>
          </div>
        ))}
      </div>
    </Sheet>
  );
}

export function SetupSheet({ song, onChange, theme, onTheme, canInstall, onInstall, onClose }) {
  const set = (patch) => onChange({ ...song, ...patch });
  return (
    <Sheet title="Tune" onClose={onClose}>
      <Fader label="Speed" value={song.bpm} min={BPM.min} max={BPM.max} show={`${song.bpm} BPM`} onStart={() => {}} onChange={(bpm) => set({ bpm })} />
      <Choice label="Mood" options={MOODS.map((m) => m.name)} value={song.mood} onPick={(mood) => set({ mood })} />
      <Choice label="Journey" options={JOURNEYS.map((m) => m.name)} value={song.journey} onPick={(journey) => set({ journey })} />
      <Choice label="Key" options={KEYS} value={song.key} onPick={(key) => set({ key })} />
      <Choice label="Look" options={['Auto', 'Sun', 'Moon']} value={['auto', 'light', 'dark'].indexOf(theme)} onPick={(i) => onTheme(['auto', 'light', 'dark'][i])} />
      {canInstall && <button type="button" className="key wide" onClick={onInstall}>Install Sunstomp on this device</button>}
      <p className="note">Tap a character to wake it up, tap again to send it back to sleep. Tap the rays around the sun to change its tune, or drag them longer for higher notes.</p>
    </Sheet>
  );
}

const linkFor = (song) => `${window.location.origin}${window.location.pathname}#s=${encodeSong(song)}`;
const fileName = (song) => `${(song.title || 'sunstomp').replace(/[^\p{L}\p{N} _-]/gu, '').trim() || 'sunstomp'}.mp3`;

// שתי דרכים לשלוח: קישור שאפשר להמשיך ממנו, או קובץ. recording = הקלטה חיה שמחכה לקידוד
export function ShareSheet({ song, onTitle, mic, recording, onBusy, onClose }) {
  const [state, setState] = useState({ step: 'idle' });
  const [copied, setCopied] = useState('');
  const alive = useRef(true);
  const url = useRef('');
  useEffect(() => {
    alive.current = true;
    return () => { alive.current = false; URL.revokeObjectURL(url.current); };
  }, []);

  const make = async () => {
    try {
      setState({ step: 'busy', p: 0 });
      onBusy();
      const up = (p) => { if (alive.current) setState({ step: 'busy', p }); };
      const audio = recording || await renderTrack(song, mic, (p) => up(p * 0.5));
      const blob = await toMp3(audio, (p) => up(recording ? p : 0.5 + p * 0.5));
      if (!alive.current) return;
      const file = new File([blob], fileName(song), { type: 'audio/mpeg' });
      URL.revokeObjectURL(url.current);
      url.current = URL.createObjectURL(file);
      setState({ step: 'ready', file });
    } catch {
      if (alive.current) setState({ step: 'failed' });
    }
  };
  useEffect(() => {
    if (recording) make();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(linkFor(song));
      setCopied('Link copied');
    } catch {
      setCopied(linkFor(song));
    }
  };
  const sendLink = async () => {
    if (!navigator.share) { copy(); return; }
    try {
      await navigator.share({ title: song.title || 'My trance track', text: `${song.title || 'I made a trance track'} – tap the sun to play it`, url: linkFor(song) });
    } catch (e) {
      if (e.name !== 'AbortError') copy();
    }
  };
  const canSendFile = state.file && navigator.canShare?.({ files: [state.file] });
  const sendFile = async () => {
    try {
      await navigator.share({ files: [state.file] });
    } catch { /* ביטול – הקובץ עדיין כאן */ }
  };
  const usesMic = mic && song.tracks[VOICE].on && song.tracks[VOICE].preset === MIC_PRESET;

  return (
    <Sheet title={recording ? 'Your recording' : 'Share'} onClose={onClose}>
      <label className="field">Track name
        <input id="track-title" value={song.title} maxLength={TITLE_MAX} placeholder="Name your track" onChange={(e) => onTitle(e.target.value)} />
      </label>
      <section className="send">
        <h3>MP3 file</h3>
        <p className="note">{recording ? 'Everything you just played, as a file.' : 'A one-minute track with an intro, a build-up and a drop. Good for WhatsApp.'}</p>
        {state.step === 'idle' && <button type="button" className="key wide hot" onClick={make}>Make the MP3</button>}
        {state.step === 'busy' && <div className="progress" role="status"><i style={{ width: `${Math.round(state.p * 100)}%` }} /><span>Baking your track, {Math.round(state.p * 100)}%</span></div>}
        {state.step === 'failed' && <><p className="note">This device could not make the file. Close other apps and try again.</p><button type="button" className="key wide" onClick={make}>Try again</button></>}
        {state.step === 'ready' && (
          <>
            <audio controls src={url.current} />
            <div className="row">
              {canSendFile && <button type="button" className="key hot" onClick={sendFile}>Send MP3</button>}
              <a className="key" href={url.current} download={fileName(song)}>Save MP3</a>
            </div>
          </>
        )}
      </section>
      {!recording && (
        <section className="send">
          <h3>Playable link</h3>
          <p className="note">Opens your track in Sunstomp, ready to play and remix.{usesMic && ' Your recorded voice is only in the MP3, not in the link.'}</p>
          <div className="row">
            <button type="button" className="key hot" onClick={sendLink}>Send link</button>
            <button type="button" className="key" onClick={copy}>Copy link</button>
          </div>
          {copied && <p className="note copied" role="status">{copied}</p>}
        </section>
      )}
    </Sheet>
  );
}

export function MicSheet({ song, player, hasMic, onReady, onClose }) {
  const [state, setState] = useState('idle');
  const seconds = stepSeconds(song.bpm) * 32;
  const go = async () => {
    const ctx = player.open();
    if (!navigator.mediaDevices?.getUserMedia) { setState('blocked'); return; }
    setState('asking');
    let stream;
    try {
      stream = await openMic();
    } catch {
      setState('blocked');
      return;
    }
    try {
      setState('live');
      const buffer = await recordMic(ctx, stream, seconds);
      if (buffer) onReady(buffer); else setState('quiet');
    } catch {
      setState('quiet');
    }
  };
  return (
    <Sheet title="Your voice" onClose={onClose}>
      <p className="note">Say something, sing or make a strange noise. It plays back in time with the beat, and the rays chop it up.</p>
      <button type="button" className={`key wide hot ${state === 'live' ? 'live' : ''}`} style={{ '--s': `${seconds}s` }} disabled={state === 'live' || state === 'asking'} onClick={go}>
        {{ live: 'Recording now', asking: 'Allow the microphone' }[state] || (hasMic ? 'Record again' : `Record ${seconds.toFixed(0)} seconds`)}
      </button>
      {state === 'blocked' && <p className="note" role="alert">The microphone is blocked. Allow it for this site in the browser settings, then try again.</p>}
      {state === 'quiet' && <p className="note" role="alert">Nothing was heard. Move closer and try again.</p>}
      <p className="note">Your voice stays on this device and is gone when you close the app.</p>
    </Sheet>
  );
}

export function InstallSheet({ prompt, installed, onInstall, onClose }) {
  return (
    <Sheet title="Install Sunstomp" onClose={onClose}>
      <div className="install"><img src="icon-192.png" alt="" width="96" height="96" />
        <p>Get Sunstomp on your home screen. It opens full screen and works without internet.</p></div>
      {installed ? <p>It is already installed. Look for the sun on your home screen.</p>
        : prompt ? <button type="button" className="key wide hot" onClick={onInstall}>Install</button>
          : isIos() ? (
            <ol><li>Open this page in Safari.</li><li>Tap the Share button (a square with an arrow).</li><li>Choose “Add to Home Screen”, then “Add”.</li></ol>
          ) : (
            <ol><li>Open this page in Chrome. If you came from WhatsApp or Instagram, open the menu there and choose to open in the browser.</li><li>Tap the browser menu (three dots).</li><li>Choose “Install app” or “Add to Home screen”.</li></ol>
          )}
    </Sheet>
  );
}
