// קולות בלי קבצים: מנוע סילון / בוכנה / טורבו־פרופ, רוח, צפצוף הזדקרות והתרסקות – הכול מסונתז בדפדפן
import { clamp } from './geo.js';

export function makeSound(spec) {
  const Ctx = window.AudioContext || window.webkitAudioContext;
  if (!Ctx) return { update() {}, crash() {}, mute() {}, stop() {} };
  const a = new Ctx();
  // באייפון הקול נפתח רק מתוך נגיעה, והמנוע מוכן רק אחרי הטעינה – לכן פותחים בנגיעה הבאה
  const wake = () => {
    a.resume().catch(() => {});
  };
  ['pointerdown', 'pointerup', 'touchend', 'keydown'].forEach((e) => window.addEventListener(e, wake));
  const out = a.createGain();
  out.gain.value = 0;
  out.connect(a.destination);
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
  const beep = tone('square', 620, 2400);
  let muted = false;
  const to = (p, v, k = 0.08) => p.setTargetAtTime(v, a.currentTime, k);
  return {
    update(s, inside, paused) {
      const on = !muted && !paused;
      to(out.gain, on ? 0.5 : 0, 0.12);
      if (!on) return;
      const th = s.throttle;
      const k = clamp(s.speed / 260, 0, 1);
      const dead = s.crashed ? 0 : 1;
      to(wind.g.gain, (inside ? 0.1 : 0.16) * k ** 1.3 * dead);
      to(wind.b.frequency, 400 + 1500 * k);
      if (prop) {
        const f = spec.id === 'light' ? 42 + 48 * th : 62 + 16 * th;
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
      to(beep.g.gain, warn ? 0.05 : 0, 0.01);
    },
    crash() {
      if (muted) return;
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
      ['pointerdown', 'pointerup', 'touchend', 'keydown'].forEach((e) => window.removeEventListener(e, wake));
      a.close().catch(() => {});
    },
  };
}
