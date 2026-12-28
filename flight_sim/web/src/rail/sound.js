// קולות הרכבת: הקלטות אמיתיות (samples.js). מכת החיבור והצלצול של האפליקציה מסונתזים
import { sampler } from '../lib/sampler.js';
import { LOOPS, SHOTS, mix, rates } from './samples.js';

export function railSound() {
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
  const lim = a.createDynamicsCompressor();
  lim.threshold.value = -10;
  lim.ratio.value = 6;
  out.connect(lim).connect(a.destination);
  const { real, shots, shot, quit } = sampler(a, out, { loops: LOOPS, shots: SHOTS, mono: ['rail/diesel', 'rail/chuff', 'rail/bell', 'rail/squeal'] });
  const buf = a.createBuffer(1, a.sampleRate, a.sampleRate);
  const d = buf.getChannelData(0);
  for (let i = 0; i < d.length; i += 1) d[i] = Math.random() * 2 - 1;
  const to = (p, v, k = 0.12) => p.setTargetAtTime(v, a.currentTime, k);
  const thud = (vol, cut, len, wait = 0) => {
    const t = a.currentTime + wait;
    const s = a.createBufferSource();
    s.buffer = buf;
    const b = a.createBiquadFilter();
    b.type = 'lowpass';
    b.frequency.setValueAtTime(cut, t);
    b.frequency.exponentialRampToValueAtTime(60, t + len);
    const g = a.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0003, t + len);
    s.connect(b).connect(g).connect(out);
    s.start(t);
    s.stop(t + len);
  };
  const ping = (f, len, vol, wait = 0) => {
    const t = a.currentTime + wait;
    const o = a.createOscillator();
    o.frequency.value = f;
    const g = a.createGain();
    g.gain.setValueAtTime(0.0001, a.currentTime);
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0002, t + len);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + len + 0.02);
  };
  let muted = false;
  let hard = false;
  let moo = 0;
  const api = {
    update(g, paused, inside) {
      const on = !muted && !paused;
      to(out.gain, on ? 0.85 : 0);
      if (!on) return;
      const m = mix(g, inside);
      const r = rates(g);
      for (const n of Object.keys(real)) {
        to(real[n].g.gain, m[n], n === 'rail/squeal' ? 0.25 : 0.15);
        if (r[n]) for (const s of real[n].src) to(s.playbackRate, r[n], 0.2);
      }
      const e = g.press > 0.35;
      if (e !== hard) {
        hard = e;
        if (a.state === 'running') shot('rail/air', e ? 0.35 : 0.25, { rate: e ? 1 : 1.15 });
      }
      // הפרות עונות כשמתקרבים
      const c = g.tasks.find((t) => t.k === 'block' && t.what === 'cows');
      if (c && a.state === 'running' && Math.abs(c.s - g.s) < 420 && g.time > moo) {
        moo = g.time + 3 + Math.random() * 4;
        shot(Math.random() < 0.5 ? 'rail/cow1' : 'rail/cow2', 0.6, { far: Math.min(0.75, Math.abs(c.s - g.s) / 420), side: Math.random() - 0.5, rate: 0.92 + Math.random() * 0.14 });
      }
    },
    play(n, g) {
      if (muted || a.state !== 'running') return;
      if (n === 'horn') {
        if (!shot(g.T.kind === 'steam' ? 'rail/whistle' : 'rail/horn', 0.75)) {
          ping(311, 1.1, 0.25);
          ping(370, 1.1, 0.25);
        }
      } else if (n === 'doors') shot(g.open ? 'rail/open' : 'rail/close', 0.6);
      else if (n === 'pass') shot('rail/pass', 0.7, { side: 0.5 });
      else if (n === 'couple') {
        thud(0.9, 1500, 0.35);
        thud(0.45, 900, 0.3, 0.14);
        thud(0.3, 700, 0.3, 0.26);
      } else if (n === 'crash') thud(1.2, 2400, 0.7);
      else if (n === 'warn') {
        ping(880, 0.18, 0.16);
        ping(880, 0.18, 0.16, 0.24);
      } else if (n === 'ding') {
        ping(784, 0.5, 0.14);
        ping(1175, 0.9, 0.12, 0.13);
      }
    },
    mute(v) {
      muted = v;
    },
    stop() {
      quit();
      EV.forEach((e) => window.removeEventListener(e, wake));
      a.close().catch(() => {});
    },
  };
  if (import.meta.env.DEV) Object.assign(api, { real, shots, a, lim });
  return api;
}
