// קולות הים: הקלטות אמיתיות של גלים, שחפים, חבלים, רוח ומנוע (samples.js).
// המכות והצלצולים מסונתזים, וכך גם כל שכבה שההקלטה שלה עוד לא נטענה
import { clamp } from '../lib/geo.js';
import { GULLS, LOOPS, PAD, SHOTS, engineRate, gullGap, mix } from './samples.js';

const BASE = import.meta.env.BASE_URL || './';

export function seaSound({ night = false } = {}) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return { update() {}, play() {}, mute() {}, stop() {} };
  const a = new Ctx();
  const wake = () => {
    a.resume().catch(() => {});
  };
  const EV = ['pointerdown', 'pointerup', 'touchend', 'keydown'];
  EV.forEach((e) => window.addEventListener(e, wake));
  const out = a.createGain();
  out.gain.value = 0;
  // בסערה הרבה קולות יחד: מונע צרימה
  const lim = a.createDynamicsCompressor();
  lim.threshold.value = -10;
  lim.ratio.value = 6;
  out.connect(lim).connect(a.destination);
  const quit = new AbortController();
  const real = {};
  const shots = {};
  const pan = (v) => {
    if (!a.createStereoPanner) return a.createGain();
    const p = a.createStereoPanner();
    p.pan.value = v;
    return p;
  };
  const loop = (name, data) => {
    const g = a.createGain();
    g.gain.value = 0;
    g.connect(out);
    const len = LOOPS[name];
    // אותה הקלטה פעמיים, מוסטת בזמן, מימין ומשמאל: נשמע רחב. המנוע – פעם אחת, מהאמצע
    const src = (name === 'engine' ? [0] : [-0.65, 0.65]).map((side, i) => {
      const s = a.createBufferSource();
      s.buffer = data;
      s.loop = true;
      s.loopStart = PAD;
      s.loopEnd = PAD + len;
      s.connect(pan(side)).connect(g);
      s.start(0, PAD + ((i * 0.43 + Math.random() * 0.1) % 1) * len);
      return s;
    });
    real[name] = { g, src };
  };
  // נטען ברקע. אם אין רשת, נשארים עם הקולות המסונתזים
  for (const name of [...Object.keys(LOOPS), ...SHOTS]) {
    fetch(`${BASE}snd/${name}.mp3`, { signal: quit.signal }).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(name))))
      .then((d) => new Promise((ok, no) => {
        a.decodeAudioData(d, ok, no);
      }))
      .then((data) => {
        if (quit.signal.aborted) return;
        if (LOOPS[name]) loop(name, data);
        else shots[name] = data;
      })
      .catch(() => {});
  }
  const buf = a.createBuffer(1, a.sampleRate * 3, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
  const noise = (type, f, q) => {
    const s = a.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    const b = a.createBiquadFilter();
    b.type = type;
    b.frequency.value = f;
    b.Q.value = q;
    const g = a.createGain();
    g.gain.value = 0;
    s.connect(b).connect(g).connect(out);
    s.start(0, Math.random() * 2);
    return { b, g };
  };
  const wave = noise('lowpass', 420, 0.3);
  const wash = noise('bandpass', 900, 0.4);
  const wind = noise('bandpass', 480, 1.6);
  const howl = noise('bandpass', 820, 9);
  const flap = noise('lowpass', 700, 0.8);
  const rain = noise('highpass', 2600, 0.4);
  // דיזל: דפיקות נמוכות
  const osc = (type, f, cut) => {
    const o = a.createOscillator();
    o.type = type;
    o.frequency.value = f;
    const b = a.createBiquadFilter();
    b.type = 'lowpass';
    b.frequency.value = cut;
    const g = a.createGain();
    g.gain.value = 0;
    o.connect(b).connect(g).connect(out);
    o.start();
    return { o, g };
  };
  const e1 = osc('sawtooth', 21, 190);
  const e2 = osc('square', 42, 260);
  let muted = false;
  const to = (p, v, k = 0.1) => p.setTargetAtTime(v, a.currentTime, k);
  const burst = (vol, f0, f1, len, wait = 0, type = 'lowpass') => {
    const t = a.currentTime + wait;
    const s = a.createBufferSource();
    s.buffer = buf;
    s.loop = true;
    const b = a.createBiquadFilter();
    b.type = type;
    b.frequency.setValueAtTime(f0, t);
    b.frequency.exponentialRampToValueAtTime(f1, t + len);
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, a.currentTime);
    g.gain.setValueAtTime(0.0001, t);
    g.gain.exponentialRampToValueAtTime(Math.max(0.0002, vol), t + 0.02);
    g.gain.exponentialRampToValueAtTime(0.0002, t + len);
    s.connect(b).connect(g).connect(out);
    s.start(t, Math.random());
    s.stop(t + len + 0.05);
  };
  const ping = (f, len, vol, wait = 0) => {
    const t = a.currentTime + wait;
    const o = a.createOscillator();
    o.type = 'sine';
    o.frequency.value = f;
    const g = a.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0002, t + len);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + len + 0.02);
  };
  /** הקלטה אחת. far = מרחק 0..1: חלש יותר ועמום יותר */
  const shot = (name, vol, { side = 0, far = 0, rate = 1, wait = 0 } = {}) => {
    if (!shots[name]) return false;
    const s = a.createBufferSource();
    s.buffer = shots[name];
    s.playbackRate.value = rate;
    const b = a.createBiquadFilter();
    b.type = 'lowpass';
    b.frequency.value = 14000 * (1 - far) ** 2 + 1400;
    const g = a.createGain();
    g.gain.value = vol * (1 - 0.8 * far);
    s.connect(b).connect(g).connect(pan(side)).connect(out);
    s.start(a.currentTime + wait);
    return true;
  };
  let nextGull = 0;
  let last = '';
  const gulls = (g) => {
    const t = a.currentTime;
    if (a.state !== 'running' || t < nextGull) return;
    const gap = gullGap(g, night);
    nextGull = t + (gap ?? 5);
    if (gap === null) return;
    const list = GULLS.filter((n) => n !== last && shots[n]);
    if (!list.length) return;
    last = list[Math.floor(Math.random() * list.length)];
    shot(last, 0.5, { side: Math.random() * 1.7 - 0.85, far: 0.1 + 0.75 * Math.random(), rate: 0.92 + 0.16 * Math.random() });
  };
  const api = {
    update(g, paused) {
      const on = !muted && !paused;
      to(out.gain, on ? 0.8 : 0);
      if (!on) return;
      const { b } = g;
      const m = mix(g);
      for (const n of Object.keys(real)) to(real[n].g.gain, m[n], n === 'flap' ? 0.08 : 0.3);
      if (real.engine) to(real.engine.src[0].playbackRate, engineRate(b.rpm), 0.25);
      gulls(g);
      // מסונתז רק במקום הקלטה שחסרה
      const no = (n) => (real[n] ? 0 : 1);
      const run = b.hoist < 0.9 || Math.abs(b.eng) > 0.03;
      const f = (b.rpm / 60) * 1.5;
      to(e1.o.frequency, f);
      to(e2.o.frequency, f * 2);
      to(e1.g.gain, run ? no('engine') * (0.12 + 0.16 * Math.abs(b.eng)) : 0, 0.3);
      to(e2.g.gain, run ? no('engine') * (0.03 + 0.05 * Math.abs(b.eng)) : 0, 0.3);
      const swell = 0.6 + 0.4 * Math.sin(g.time * 0.9) * Math.sin(g.time * 0.37);
      const h = clamp(g.sea.h, 0.15, 3.4);
      to(wave.g.gain, no('sea') * (0.05 + 0.13 * h) * swell, 0.3);
      to(wash.g.gain, no('wash') * clamp(Math.abs(b.u) * 0.02, 0, 0.14) * (0.75 + 0.25 * Math.sin(g.time * 1.7)), 0.2);
      const w = clamp((b.aw - 3) / 18, 0, 1);
      to(wind.g.gain, no('wind') * (0.02 + 0.5 * w ** 1.4), 0.4);
      to(wind.b.frequency, 380 + 620 * w, 0.4);
      to(howl.g.gain, no('howl') * 0.85 * w ** 3, 0.5);
      to(howl.b.frequency, 620 + 420 * w, 0.6);
      to(flap.g.gain, no('flap') * b.hoist * b.luff * clamp(b.aw / 10, 0, 1) * (Math.sin(g.time * 38) > 0 ? 0.55 : 0.05), 0.012);
      to(rain.g.gain, no('rain') * 0.11 * g.storm, 0.4);
    },
    play(n, far = 0) {
      if (muted || a.state !== 'running') return;
      if (n === 'thunder' && shot(far < 0.45 ? 'thunder1' : 'thunder2', 1.1, { far: far * 0.6, wait: 0.2 + far * 2, side: Math.random() - 0.5 })) return;
      if (n === 'horn' && shot('horn', 0.4, { far: 0.35, rate: 1.35 })) return;
      if (n === 'splash' && shot('splash', 0.6)) return;
      if (n === 'thunder') {
        burst(1 - 0.6 * far, 900 + 2600 * (1 - far), 50, 3.2, 0.2 + far * 2);
        burst(0.5, 260, 38, 5, 0.6 + far * 2);
      } else if (n === 'crash') {
        shot('splash', 0.4, { wait: 0.1 });
        burst(1, 1900, 80, 0.7);
        burst(0.5, 3200, 500, 0.3, 0.05, 'bandpass');
      } else if (n === 'thud') burst(0.4, 420, 60, 0.35);
      else if (n === 'rip') burst(0.9, 1200, 5200, 0.9, 0, 'bandpass');
      else if (n === 'slam') burst(0.8, 1400, 90, 0.4);
      else if (n === 'splash') burst(0.4, 2400, 500, 0.7, 0, 'bandpass');
      else if (n === 'ding') {
        ping(784, 0.5, 0.16);
        ping(1175, 0.9, 0.14, 0.13);
      } else if (n === 'horn') {
        ping(311, 1.1, 0.3);
        ping(392, 1.1, 0.24);
      }
    },
    mute(v) {
      muted = v;
    },
    stop() {
      quit.abort();
      EV.forEach((e) => window.removeEventListener(e, wake));
      a.close().catch(() => {});
    },
  };
  if (import.meta.env.DEV) Object.assign(api, { real, shots, a, lim });
  return api;
}
