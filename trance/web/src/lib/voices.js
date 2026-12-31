// הכלים עצמם. הכול סינתזה (בלי דגימות): כל פונקציה מנגנת צליל אחד לתוך out בזמן t.
// g = הגרף (ctx, רעש מוכן), v = עוצמה 0..1

let noiseCache = new WeakMap();
export function noiseBuffer(ctx) {
  let buf = noiseCache.get(ctx);
  if (!buf) {
    buf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = buf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    noiseCache.set(ctx, buf);
  }
  return buf;
}

export function driveCurve(amount) {
  const c = new Float32Array(1025);
  const norm = Math.tanh(amount);
  for (let i = 0; i < c.length; i++) c[i] = Math.tanh(((i / 512) - 1) * amount) / norm;
  return c;
}

const osc = (ctx, type, freq, t, end, detune = 0) => {
  const o = ctx.createOscillator();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.detune.value = detune;
  o.start(t);
  o.stop(end);
  return o;
};
const noise = (ctx, t, end, rate = 1) => {
  const n = ctx.createBufferSource();
  n.buffer = noiseBuffer(ctx);
  n.loop = true;
  n.playbackRate.value = rate;
  n.start(t, Math.random() * 1.5);
  n.stop(end);
  return n;
};
const filt = (ctx, type, freq, q = 0.7) => {
  const f = ctx.createBiquadFilter();
  f.type = type;
  f.frequency.value = freq;
  f.Q.value = q;
  return f;
};
const chain = (...nodes) => {
  for (let i = 0; i < nodes.length - 1; i++) nodes[i].connect(nodes[i + 1]);
  return nodes[nodes.length - 1];
};
// מכה: עלייה מהירה ודעיכה
const hitEnv = (ctx, t, peak, decay, attack = 0.001) => {
  const a = ctx.createGain();
  a.gain.setValueAtTime(0.0001, t);
  a.gain.linearRampToValueAtTime(peak, t + attack);
  a.gain.exponentialRampToValueAtTime(0.0001, t + attack + decay);
  return a;
};
// צליל מוחזק: עלייה, החזקה ושחרור
const holdEnv = (ctx, t, peak, dur, attack, release) => {
  const a = ctx.createGain();
  const hold = Math.max(t + attack, t + dur);
  a.gain.setValueAtTime(0, t);
  a.gain.linearRampToValueAtTime(peak, t + attack);
  a.gain.setValueAtTime(peak, hold);
  a.gain.linearRampToValueAtTime(0, hold + release);
  return a;
};
const shaper = (ctx, amount) => {
  const s = ctx.createWaveShaper();
  s.curve = driveCurve(amount);
  return s;
};

const KICKS = [
  { from: 230, to: 49, bend: 0.045, decay: 0.3, click: 0.35, drive: 2.2 },
  { from: 130, to: 46, bend: 0.06, decay: 0.34, click: 0.06, drive: 1.1 },
  { from: 420, to: 62, bend: 0.03, decay: 0.2, click: 0.6, drive: 3 },
  { from: 260, to: 43, bend: 0.07, decay: 0.42, click: 0.3, drive: 5 },
  { from: 105, to: 52, bend: 0.03, decay: 0.22, click: 0.03, drive: 1.4 },
];
export function kick(g, out, { t, v, preset }) {
  const { ctx } = g;
  const p = KICKS[preset];
  const end = t + p.decay + 0.05;
  const o = osc(ctx, 'sine', p.from, t, end);
  o.frequency.exponentialRampToValueAtTime(p.to, t + p.bend * 2.2);
  chain(o, hitEnv(ctx, t, v, p.decay, 0.0015), shaper(ctx, p.drive), out);
  chain(noise(ctx, t, t + 0.03), filt(ctx, 'highpass', 2500), hitEnv(ctx, t, p.click * v, 0.014), out);
}

const BASSES = [
  { wave: 'sawtooth', sub: 0.5, cut: 190, env: 1500, q: 5, decay: 0.09, drive: 1.6, len: 0.85 },
  { wave: 'square', sub: 0.35, cut: 260, env: 2400, q: 12, decay: 0.07, drive: 1.5, len: 0.9 },
  { wave: 'triangle', sub: 0.8, cut: 420, env: 500, q: 1, decay: 0.12, drive: 2.2, len: 1.1 },
  { wave: 'sawtooth', sub: 0.4, cut: 420, env: 2600, q: 7, decay: 0.12, drive: 5, len: 0.95 },
  { wave: 'sawtooth', sub: 0.4, cut: 480, env: 1100, q: 2, decay: 0.2, drive: 1.8, len: 1.5, wide: 14 },
];
export function bass(g, out, { t, v, preset, hz, step }) {
  const { ctx } = g;
  const p = BASSES[preset];
  const dur = step * p.len;
  const end = t + dur + 0.04;
  const f = filt(ctx, 'lowpass', p.cut, p.q);
  f.frequency.setValueAtTime(p.cut + p.env, t);
  f.frequency.exponentialRampToValueAtTime(p.cut, t + p.decay);
  const amp = holdEnv(ctx, t, v * 0.8, dur - 0.02, 0.003, 0.02);
  chain(f, shaper(ctx, p.drive), amp, out);
  osc(ctx, p.wave, hz, t, end, p.wide || 0).connect(f);
  if (p.wide) osc(ctx, p.wave, hz, t, end, -p.wide).connect(f);
  const sub = ctx.createGain();
  sub.gain.value = p.sub;
  chain(osc(ctx, 'sine', hz, t, end), sub, amp);
}

export function hats(g, out, { t, v, preset, level }) {
  const { ctx } = g;
  const open = (level / 8) ** 2; // קרן ארוכה = מצילה פתוחה יותר
  if (preset === 3) {
    // מטבעות: כמה גלים מתכתיים לא הרמוניים
    const amp = hitEnv(ctx, t, v * 0.22, 0.05 + open * 0.3);
    chain(filt(ctx, 'highpass', 5000), amp, out);
    const hp = filt(ctx, 'highpass', 4500);
    chain(hp, amp);
    for (const f of [3170, 4310, 5630, 7919]) osc(ctx, 'square', f, t, t + 0.45).connect(hp);
    return;
  }
  const p = [
    { type: 'highpass', f: 7500, q: 1, a: 0.001, d: 0.03 + open * 0.16 },
    { type: 'bandpass', f: 9500, q: 2, a: 0.001, d: 0.018 + open * 0.05, up: 2.4 },
    { type: 'highpass', f: 5200, q: 0.5, a: 0.004, d: 0.08 + open * 0.34 },
    null,
    { type: 'bandpass', f: 6200, q: 1.4, a: 0.022, d: 0.03 + open * 0.07, up: 1.8 },
  ][preset];
  chain(noise(ctx, t, t + p.a + p.d + 0.02), filt(ctx, p.type, p.f, p.q), hitEnv(ctx, t, v * 0.5 * (p.up || 1), p.d, p.a), out);
}

export function clap(g, out, { t, v, preset }) {
  const { ctx } = g;
  if (preset === 2) {
    chain(noise(ctx, t, t + 0.2), filt(ctx, 'highpass', 1400), hitEnv(ctx, t, v * 0.6, 0.15), out);
    const o = osc(ctx, 'triangle', 260, t, t + 0.14);
    o.frequency.exponentialRampToValueAtTime(170, t + 0.05);
    chain(o, hitEnv(ctx, t, v * 0.7, 0.11), out);
    return;
  }
  if (preset === 4) {
    chain(noise(ctx, t, t + 0.06), filt(ctx, 'bandpass', 2300, 6), hitEnv(ctx, t, v * 3, 0.045), out);
    return;
  }
  const p = [{ f: 1300, d: 0.17, n: 3 }, { f: 1900, d: 0.08, n: 2 }, null, { f: 950, d: 0.42, n: 4 }][preset];
  const f = filt(ctx, 'bandpass', p.f, 1.1);
  f.connect(out);
  // כמה ידיים שלא מוחאות בדיוק יחד
  for (let i = 0; i < p.n; i++) chain(noise(ctx, t + i * 0.011, t + i * 0.011 + 0.03), hitEnv(ctx, t + i * 0.011, v * 1.3, 0.012), f);
  chain(noise(ctx, t + p.n * 0.011, t + p.d + 0.1), hitEnv(ctx, t + p.n * 0.011, v * 1.3, p.d), f);
}

export function perc(g, out, { t, v, preset, hz }) {
  const { ctx } = g;
  const p = [
    { mult: 4, bend: 1.35, d: 0.26, wave: 'sine', slap: 0.25 },
    { mult: 4, bend: 1.12, d: 0.2, wave: 'sine', slap: 0.12 },
    { mult: 14, bend: 1.05, d: 0.05, wave: 'triangle', slap: 0.1 },
    { mult: 12, bend: 0.94, d: 0.09, wave: 'sine', slap: 0.05 },
    { mult: 8, bend: 1, d: 0.9, wave: 'sine', slap: 0.05, partials: [1, 2.76, 5.4] },
  ][preset];
  const base = hz * p.mult;
  (p.partials || [1, 2.01]).forEach((ratio, i) => {
    const o = osc(ctx, p.wave, base * ratio * p.bend, t, t + p.d + 0.05);
    o.frequency.exponentialRampToValueAtTime(base * ratio, t + 0.04);
    chain(o, hitEnv(ctx, t, (v * 0.8) / (1 + i * 2.4), p.d / (1 + i * 0.7)), out);
  });
  chain(noise(ctx, t, t + 0.03), filt(ctx, 'bandpass', 2600, 1), hitEnv(ctx, t, v * p.slap, 0.015), out);
}

// האסיד: שני פילטרים בטור, "חום" פותח אותם ו"שריקה" מצלצלת בהם
export function acid(g, out, { t, v, preset, hz, fromHz, step, gap, heat, squelch }) {
  const { ctx } = g;
  const p = [
    { wave: 'sawtooth', env: 1, decay: 0.13, drive: 2.6, q: 1 },
    { wave: 'square', env: 0.8, decay: 0.15, drive: 1.8, q: 1 },
    { wave: 'sawtooth', env: 0.9, decay: 0.2, drive: 2.4, q: 1, slide: true },
    { wave: 'sawtooth', env: 1.4, decay: 0.09, drive: 8, q: 1.2 },
    { wave: 'triangle', env: 0.7, decay: 0.1, drive: 1.4, q: 0.7 },
  ][preset];
  const dur = p.slide ? step * Math.min(gap, 2) : step * 0.75;
  const end = t + dur + 0.05;
  const o = osc(ctx, p.wave, p.slide && fromHz ? fromHz : hz, t, end);
  if (p.slide && fromHz) o.frequency.exponentialRampToValueAtTime(hz, t + 0.06);
  const base = 150 * 2 ** (heat * 4);
  const peak = Math.min(12000, base * (1.6 + 5 * p.env * v));
  const q = (2 + squelch * 17) * p.q;
  const f1 = filt(ctx, 'lowpass', base, q);
  const f2 = filt(ctx, 'lowpass', base, 1);
  for (const f of [f1, f2]) {
    f.frequency.setValueAtTime(peak, t);
    f.frequency.exponentialRampToValueAtTime(base, t + p.decay);
  }
  const amp = holdEnv(ctx, t, v * 0.42 * (1 - squelch * 0.35), dur - 0.02, 0.003, 0.03);
  chain(o, f1, f2, amp, shaper(ctx, p.drive), out);
}

export function lead(g, out, { t, v, preset, hz, step, gap }) {
  const { ctx } = g;
  const dur = step * Math.min(gap, 3) * 0.9;
  if (preset === 0 || preset === 4) {
    const laser = preset === 4;
    const amp = holdEnv(ctx, t, v * (laser ? 0.26 : 0.17), dur, 0.006, laser ? 0.06 : 0.16);
    const f = filt(ctx, 'lowpass', 7500, 1);
    chain(f, amp, out);
    for (const d of laser ? [-1200, 0, 5] : [-22, -11, 0, 9, 21]) {
      const o = osc(ctx, laser ? 'square' : 'sawtooth', hz, t, t + dur + 0.2, d);
      if (laser) {
        o.frequency.setValueAtTime(hz * 2, t);
        o.frequency.exponentialRampToValueAtTime(hz, t + 0.05);
      }
      o.connect(f);
    }
    return;
  }
  if (preset === 1) {
    // זכוכית: FM קצר עם זנב ארוך
    const mod = osc(ctx, 'sine', hz * 3.5, t, t + 1);
    const depth = hitEnv(ctx, t, hz * 2.4, 0.25);
    const car = osc(ctx, 'sine', hz, t, t + 1);
    mod.connect(depth);
    depth.connect(car.frequency);
    chain(car, hitEnv(ctx, t, v * 0.6, 0.75), out);
    return;
  }
  if (preset === 2) {
    const end = t + dur + 0.2;
    const o = osc(ctx, 'triangle', hz, t, end);
    const vib = osc(ctx, 'sine', 5.5, t, end);
    const depth = ctx.createGain();
    depth.gain.setValueAtTime(0, t);
    depth.gain.linearRampToValueAtTime(hz * 0.012, t + 0.25);
    chain(vib, depth);
    depth.connect(o.frequency);
    chain(o, holdEnv(ctx, t, v * 0.5, dur, 0.04, 0.14), out);
    chain(noise(ctx, t, end), filt(ctx, 'bandpass', hz * 2, 8), holdEnv(ctx, t, v * 0.12, dur, 0.02, 0.1), out);
    return;
  }
  // סיטאר: מיתר עשיר עם זמזום
  const bp = filt(ctx, 'peaking', hz * 6, 3);
  bp.gain.value = 14;
  bp.frequency.setValueAtTime(hz * 10, t);
  bp.frequency.exponentialRampToValueAtTime(hz * 4, t + 0.4);
  chain(bp, filt(ctx, 'highpass', hz * 0.9), hitEnv(ctx, t, v * 0.2, 0.7, 0.002), out);
  const o = osc(ctx, 'sawtooth', hz * 1.03, t, t + 0.8);
  o.frequency.exponentialRampToValueAtTime(hz, t + 0.05);
  o.connect(bp);
  osc(ctx, 'sawtooth', hz * 2.003, t, t + 0.8).connect(bp);
}

export function pad(g, out, { t, v, preset, chord, step, gap }) {
  const { ctx } = g;
  const chop = preset === 4;
  const dur = step * gap;
  const attack = chop ? 0.01 : Math.min(0.35, dur * 0.4);
  const release = chop ? 0.06 : 0.5;
  const end = t + dur + release + 0.05;
  const amp = holdEnv(ctx, t, v * [0.1, 0.1, 0.16, 0.1, 0.1][preset], chop ? step * 0.8 : dur, attack, release);
  const f = filt(ctx, preset === 1 ? 'bandpass' : 'lowpass', [1500, 900, 1100, 700, 3200][preset], preset === 1 ? 0.8 : 1);
  if (preset === 3) {
    f.frequency.setValueAtTime(400, t);
    f.frequency.linearRampToValueAtTime(3800, t + dur * 0.6);
    f.frequency.linearRampToValueAtTime(700, end);
  }
  chain(f, amp, out);
  for (const hz of chord) {
    const wave = preset === 2 ? 'triangle' : 'sawtooth';
    osc(ctx, wave, hz, t, end, -9).connect(f);
    osc(ctx, wave, hz, t, end, 10).connect(f);
    if (preset === 1) osc(ctx, 'square', hz * 2, t, end, 4).connect(f);
  }
}

export function zap(g, out, { t, v, preset, hz }) {
  const { ctx } = g;
  if (preset === 1) {
    for (let i = 0; i < 4; i++) {
      const at = t + i * 0.055;
      const o = osc(ctx, 'sine', hz * (1 + i * 0.35), at, at + 0.06);
      o.frequency.exponentialRampToValueAtTime(hz * (2.2 + i * 0.5), at + 0.045);
      chain(o, hitEnv(ctx, at, v * 0.4, 0.045), out);
    }
    return;
  }
  if (preset === 2) {
    const o = osc(ctx, 'triangle', hz * 8, t, t + 0.3);
    const m = osc(ctx, 'square', 42, t, t + 0.3);
    const depth = ctx.createGain();
    depth.gain.value = hz * 1.2;
    m.connect(depth);
    depth.connect(o.frequency);
    chain(o, hitEnv(ctx, t, v * 0.3, 0.24), out);
    return;
  }
  if (preset === 3) {
    const o = osc(ctx, 'sawtooth', hz * 0.5, t, t + 0.75);
    o.frequency.exponentialRampToValueAtTime(hz * 5, t + 0.3);
    o.frequency.exponentialRampToValueAtTime(hz * 0.5, t + 0.7);
    chain(o, filt(ctx, 'bandpass', hz * 3, 1.2), hitEnv(ctx, t, v * 0.5, 0.7, 0.05), out);
    return;
  }
  if (preset === 4) {
    const f = filt(ctx, 'bandpass', 500, 9);
    f.frequency.setValueAtTime(400, t);
    f.frequency.exponentialRampToValueAtTime(hz * 8, t + 0.35);
    chain(noise(ctx, t, t + 0.45), f, hitEnv(ctx, t, v * 1.6, 0.4, 0.03), out);
    return;
  }
  const o = osc(ctx, 'sawtooth', hz * 14, t, t + 0.4);
  o.frequency.exponentialRampToValueAtTime(hz * 0.5, t + 0.28);
  chain(o, filt(ctx, 'lowpass', 6500), hitEnv(ctx, t, v * 0.3, 0.32), out);
}

// תנועות הפה: שלושה פורמנטים לכל הברה
const VOWELS = { ah: [730, 1090, 2440], oh: [450, 800, 2600], ee: [290, 2200, 2950] };
export function voice(g, out, { t, v, preset, hz, step, gap, mic, micOffset, rate }) {
  const { ctx } = g;
  if (preset === 4 && mic) {
    const from = micOffset % mic.duration;
    const dur = Math.min(step * gap, (mic.duration - from) / rate);
    const s = ctx.createBufferSource();
    s.buffer = mic;
    s.playbackRate.value = rate;
    chain(s, holdEnv(ctx, t, v * 1.1, Math.max(0.03, dur - 0.02), 0.004, 0.02), out);
    s.start(t, from);
    s.stop(t + dur + 0.03);
    return;
  }
  const p = [
    { from: 'oh', to: 'ah', wave: 'sawtooth', oct: 1 },
    { from: 'ee', to: 'oh', wave: 'sawtooth', oct: 1 },
    { from: 'ee', to: 'ah', wave: 'square', oct: 1, robot: true },
    { from: 'oh', to: 'ah', wave: 'sawtooth', oct: 0.5, monk: true },
    { from: 'oh', to: 'ah', wave: 'sawtooth', oct: 1 },
  ][preset];
  const dur = Math.min(step * gap * 0.92, p.monk ? 1.8 : 0.75);
  const end = t + dur + 0.25;
  const src = ctx.createGain();
  src.gain.value = 1;
  const base = hz * p.oct;
  const voices = p.robot ? [0] : [-8, 7];
  for (const d of voices) {
    const o = osc(ctx, p.wave, base, t, end, d);
    if (!p.robot) {
      o.frequency.setValueAtTime(base * 0.94, t);
      o.frequency.exponentialRampToValueAtTime(base, t + 0.07);
      const vib = osc(ctx, 'sine', 5.2, t, end);
      const depth = ctx.createGain();
      depth.gain.value = base * 0.008;
      chain(vib, depth);
      depth.connect(o.frequency);
    }
    o.connect(src);
  }
  const amp = holdEnv(ctx, t, v * (p.monk ? 0.8 : 0.65), dur, 0.03, 0.18);
  amp.connect(out);
  VOWELS[p.from].forEach((f0, i) => {
    const f = filt(ctx, 'bandpass', f0, 7 + i * 2);
    f.frequency.setValueAtTime(f0, t);
    f.frequency.linearRampToValueAtTime(VOWELS[p.to][i], t + Math.min(0.22, dur * 0.6));
    const a = ctx.createGain();
    a.gain.value = [1, 0.7, 0.35][i];
    chain(src, f, a, amp);
  });
}

// ---- מעברים: בנייה ופיצוץ ----
export function riser(g, out, t, dur) {
  const { ctx } = g;
  const f = filt(ctx, 'bandpass', 400, 1.6);
  f.frequency.setValueAtTime(350, t);
  f.frequency.exponentialRampToValueAtTime(9000, t + dur);
  const a = ctx.createGain();
  a.gain.setValueAtTime(0.0001, t);
  a.gain.exponentialRampToValueAtTime(0.42, t + dur);
  a.gain.linearRampToValueAtTime(0, t + dur + 0.01);
  chain(noise(ctx, t, t + dur + 0.02), f, a, out);
  const o = osc(ctx, 'sawtooth', 110, t, t + dur + 0.02);
  o.frequency.exponentialRampToValueAtTime(1760, t + dur);
  const b = ctx.createGain();
  b.gain.setValueAtTime(0.0001, t);
  b.gain.exponentialRampToValueAtTime(0.07, t + dur);
  b.gain.linearRampToValueAtTime(0, t + dur + 0.01);
  chain(o, b, out);
}
export function roll(g, out, t, v) {
  const { ctx } = g;
  chain(noise(ctx, t, t + 0.09), filt(ctx, 'bandpass', 1700 + v * 1800, 0.8), hitEnv(ctx, t, v * 0.55, 0.07), out);
  chain(osc(ctx, 'triangle', 190 + v * 90, t, t + 0.08), hitEnv(ctx, t, v * 0.35, 0.06), out);
}
export function boom(g, out, t) {
  const { ctx } = g;
  chain(noise(ctx, t, t + 2.3), filt(ctx, 'highpass', 3500), hitEnv(ctx, t, 0.38, 2.2), out);
  const o = osc(ctx, 'sine', 120, t, t + 1.1);
  o.frequency.exponentialRampToValueAtTime(32, t + 0.7);
  chain(o, hitEnv(ctx, t, 0.45, 1), out);
}

export const INSTRUMENTS = [kick, bass, hats, clap, perc, acid, lead, pad, zap, voice];
