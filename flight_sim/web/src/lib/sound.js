// קולות הטיסה: הקלטות אמיתיות של מנועים, להבים, יריות ופיצוצים (airsamples.js).
// הצפצופים מסונתזים, וכך גם כל קול שההקלטה שלו עוד לא נטענה
import { clamp } from './geo.js';
import { SHOTS, airMix, airShot, loopsFor } from './airsamples.js';
import { sampler } from './sampler.js';

export function makeSound(spec) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return { update() {}, crash() {}, mute() {}, stop() {}, play() {} };
  const a = new Ctx();
  // באייפון הקול נפתח רק מתוך נגיעה, והמנוע מוכן רק אחרי הטעינה – לכן פותחים בנגיעה הבאה
  const wake = () => {
    a.resume().catch(() => {});
  };
  ['pointerdown', 'pointerup', 'touchend', 'keydown'].forEach((e) => window.addEventListener(e, wake));
  const out = a.createGain();
  out.gain.value = 0;
  // הרבה פיצוצים יחד: מונע צרימה
  const lim = a.createDynamicsCompressor();
  lim.threshold.value = -10;
  lim.ratio.value = 6;
  out.connect(lim).connect(a.destination);
  const { real, shots, shot, quit } = sampler(a, out, { loops: loopsFor(spec), shots: SHOTS, mono: ['air/blades'] });
  /** מסונתז רק במקום הקלטה שחסרה */
  const no = (n) => (real[n] ? 0 : 1);
  const main = Object.keys(loopsFor(spec))[0];
  const buf = a.createBuffer(1, a.sampleRate * 2, a.sampleRate);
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
    s.start();
    return { b, g };
  };
  const tone = (type, f, cut) => {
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
    return { o, g, b };
  };
  const wind = noise('bandpass', 700, 0.5);
  const roar = noise('lowpass', 300, 0.6);
  const prop = Boolean(spec.prop);
  const t1 = tone('sawtooth', 60, 420);
  const t2 = tone(prop ? 'square' : 'sine', 120, prop ? 300 : 6000);
  // מסוק: רעש נמוך שנחתך בקצב הלהבים
  let chop = null;
  if (spec.heli) {
    const cut = a.createGain();
    cut.gain.value = 0.5;
    const beat = a.createOscillator();
    beat.type = 'sawtooth';
    beat.frequency.value = 17;
    const deep = a.createGain();
    deep.gain.value = 0.5;
    beat.connect(deep).connect(cut.gain);
    beat.start();
    chop = noise('lowpass', 190, 1.4);
    chop.g.disconnect();
    chop.g.connect(cut).connect(out);
  }
  const beep = tone('square', 620, 2400);
  const rain = noise('highpass', 2600, 0.4);
  const alarm = tone('square', 1150, 3200);
  let muted = false;
  /** רעש קצר שיורד בתדר: פיצוץ, תותח, שיגור, רעם */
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
    o.type = 'square';
    o.frequency.value = f;
    const g = a.createGain();
    g.gain.setValueAtTime(vol, t);
    g.gain.exponentialRampToValueAtTime(0.0002, t + len);
    o.connect(g).connect(out);
    o.start(t);
    o.stop(t + len + 0.02);
  };
  const to = (p, v, k = 0.08) => p.setTargetAtTime(v, a.currentTime, k);
  const api = {
    /** storm = כמה גשם, warn = מרחק הטיל שמתקרב (או null) */
    update(s, inside, paused, storm = 0, warnAt = null) {
      const on = !muted && !paused;
      to(out.gain, on ? 0.75 : 0, 0.12);
      if (!on) return;
      const th = s.throttle;
      const k = clamp(s.speed / 260, 0, 1);
      for (const [n, [vol, rate]] of Object.entries(airMix(spec, s, inside, storm))) {
        if (!real[n]) continue;
        to(real[n].g.gain, vol, 0.12);
        real[n].src.forEach((q) => to(q.playbackRate, rate, 0.2));
      }
      const dead = s.crashed ? 0 : no(main);
      to(wind.g.gain, (inside ? 0.1 : 0.16) * k ** 1.3 * (s.crashed ? 0 : no('wind')));
      to(wind.b.frequency, 400 + 1500 * k);
      if (chop) {
        const load = 0.75 + 0.5 * Math.abs(th - 0.5) + 0.25 * clamp(s.speed / 70, 0, 1);
        to(chop.g.gain, 1.15 * load * (inside ? 0.7 : 1) * dead);
        to(chop.b.frequency, inside ? 150 : 210);
        to(t1.o.frequency, 86);
        to(t1.g.gain, 0.05 * dead);
        to(t2.o.frequency, 1450);
        to(t2.g.gain, 0.012 * dead);
        to(roar.g.gain, 0.08 * dead);
      } else if (prop) {
        const f = spec.id === 'light' || spec.id === 'duster' ? 42 + 48 * th : 62 + 16 * th;
        to(t1.o.frequency, f);
        to(t2.o.frequency, f * 2.01);
        to(t1.g.gain, (0.1 + 0.16 * th) * dead);
        to(t2.g.gain, 0.05 * dead);
        to(roar.g.gain, 0.12 * th * dead);
        to(t1.b.frequency, inside ? 340 : 700);
      } else {
        to(roar.g.gain, (0.16 + 0.42 * th + 0.5 * s.ab) * (inside ? 0.6 : 1) * dead);
        to(roar.b.frequency, 160 + 520 * th + 900 * s.ab);
        to(t1.g.gain, 0.03 * th * dead);
        to(t2.o.frequency, 900 + 2100 * th);
        to(t2.g.gain, 0.012 * (0.4 + th) * dead);
      }
      const warn = s.stall && !s.crashed && Math.floor(a.currentTime * 5) % 2 === 0;
      to(rain.g.gain, no('rain') * storm * (inside ? 0.12 : 0.05), 0.3);
      const fast = warnAt === null ? 0 : warnAt < 2200 ? 11 : 5;
      to(alarm.g.gain, fast && !s.crashed && Math.floor(a.currentTime * fast) % 2 === 0 ? 0.045 : 0, 0.008);
      to(beep.g.gain, warn ? 0.05 : 0, 0.01);
    },
    /** קול של אירוע: d = מרחק במטרים. רעם ופיצוץ רחוק מגיעים מאוחר וחלשים */
    play(name, d = 0) {
      if (muted || a.state !== 'running') return;
      const q = airShot(name, d);
      if (q && shot(q.name, q.vol, { ...q, side: d > 60 ? Math.random() * 1.2 - 0.6 : 0 })) return;
      const k = 1 / (1 + d / 900);
      const wait = Math.min(9, d / 340);
      if (name === 'gun') burst(0.32, 2400, 500, 0.07);
      else if (name === 'launch') burst(0.55, 3200, 260, 1.1);
      else if (name === 'sam') burst(0.6 * k, 1500, 200, 1.6, wait * 0.4);
      else if (name === 'drop') burst(0.2, 500, 120, 0.25);
      else if (name === 'flare') burst(0.25, 5200, 900, 0.4, 0, 'bandpass');
      else if (name === 'boom') burst(1.1 * k + 0.05, 900, 45, 2.2, Math.min(3, wait));
      else if (name === 'hurt') burst(0.8, 1600, 90, 0.7);
      else if (name === 'thunder') {
        burst(1 * k + 0.16, d < 1500 ? 4200 : 700, 50, 3.2, wait);
        burst(0.55 * k + 0.1, 260, 38, 5, wait + 0.35);
      } else if (name === 'lock') {
        ping(1500, 0.06, 0.05);
        ping(1900, 0.08, 0.05, 0.08);
      } else if (name === 'ring') {
        ping(880, 0.12, 0.06);
        ping(1320, 0.22, 0.06, 0.1);
      } else if (name === 'radio') burst(0.12, 2600, 1500, 0.09, 0, 'bandpass');
      else if (name === 'touch') burst(0.5, 3000, 700, 0.35, 0, 'bandpass');
    },
    crash() {
      if (muted) return;
      const q = airShot('crash');
      if (shot(q.name, q.vol, q)) {
        shot('air/boom2', 0.9, { rate: 0.7 });
        return;
      }
      const s = a.createBufferSource();
      s.buffer = buf;
      const b = a.createBiquadFilter();
      b.type = 'lowpass';
      b.frequency.setValueAtTime(1800, a.currentTime);
      b.frequency.exponentialRampToValueAtTime(60, a.currentTime + 1.4);
      const g = a.createGain();
      g.gain.setValueAtTime(0.9, a.currentTime);
      g.gain.exponentialRampToValueAtTime(0.001, a.currentTime + 1.6);
      s.connect(b).connect(g).connect(out);
      s.start();
      s.stop(a.currentTime + 1.7);
    },
    mute(v) {
      muted = v;
    },
    stop() {
      quit();
      ['pointerdown', 'pointerup', 'touchend', 'keydown'].forEach((e) => window.removeEventListener(e, wake));
      a.close().catch(() => {});
    },
  };
  if (import.meta.env.DEV) Object.assign(api, { real, shots, a, lim });
  return api;
}
