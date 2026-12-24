// צלילים בלי קבצים (Web Audio): מנוע, כוכב, קפיצה, נחיתה, התרסקות, סיום
let ctx = null;
let out = null;
let engine = null;
let on = true;

export function unlock() {
  if (!ctx) {
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    out = ctx.createGain();
    out.gain.value = on ? 0.5 : 0;
    out.connect(ctx.destination);
  }
  if (ctx.state === 'suspended') ctx.resume().catch(() => {});
}
export function setSound(v) {
  on = v;
  if (out) out.gain.setTargetAtTime(v ? 0.5 : 0, ctx.currentTime, 0.02);
}
export function suspend() {
  setEngine(0);
}

function tone(freq, at, len, { type = 'sine', vol = 0.3, to = freq } = {}) {
  if (!ctx) return;
  const t = ctx.currentTime + at;
  const o = ctx.createOscillator();
  const g = ctx.createGain();
  o.type = type;
  o.frequency.setValueAtTime(freq, t);
  o.frequency.exponentialRampToValueAtTime(to, t + len);
  g.gain.setValueAtTime(0, t);
  g.gain.linearRampToValueAtTime(vol, t + 0.01);
  g.gain.exponentialRampToValueAtTime(0.001, t + len);
  o.connect(g).connect(out);
  o.start(t);
  o.stop(t + len + 0.02);
}
function noise(len, freq, vol) {
  if (!ctx) return;
  const n = Math.floor(ctx.sampleRate * len);
  const b = ctx.createBuffer(1, n, ctx.sampleRate);
  const d = b.getChannelData(0);
  for (let i = 0; i < n; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / n) ** 2;
  const s = ctx.createBufferSource();
  s.buffer = b;
  const f = ctx.createBiquadFilter();
  f.type = 'lowpass';
  f.frequency.value = freq;
  const g = ctx.createGain();
  g.gain.value = vol;
  s.connect(f).connect(g).connect(out);
  s.start();
}

let combo = 0;
let lastCoin = 0;
export function play(e) {
  if (!ctx) return;
  if (e === 'coin') {
    combo = ctx.currentTime - lastCoin < 0.7 ? Math.min(combo + 1, 9) : 0;
    lastCoin = ctx.currentTime;
    const f = 880 * 2 ** ([0, 2, 4, 5, 7, 9, 11, 12, 14, 16][combo] / 12);
    tone(f, 0, 0.12, { type: 'triangle', vol: 0.22 });
    tone(f * 1.5, 0.05, 0.2, { type: 'sine', vol: 0.16 });
  } else if (e === 'gift') [784, 988, 1175].forEach((f, i) => tone(f, i * 0.07, 0.22, { type: 'triangle', vol: 0.2 }));
  else if (e === 'chili') {
    noise(0.6, 2600, 0.4);
    tone(180, 0, 0.7, { type: 'sawtooth', vol: 0.12, to: 900 });
  } else if (e === 'donut') tone(150, 0, 0.6, { type: 'square', vol: 0.12, to: 420 });
  else if (e === 'bubble') tone(500, 0, 0.3, { vol: 0.25, to: 1300 });
  else if (e === 'magnet') [330, 440, 330, 440].forEach((f, i) => tone(f, i * 0.08, 0.1, { type: 'triangle', vol: 0.2 }));
  else if (e === 'heart') [660, 880].forEach((f, i) => tone(f, i * 0.12, 0.3, { vol: 0.25 }));
  else if (e === 'lemon' || e === 'zap') tone(1200, 0, 0.5, { type: 'square', vol: 0.12, to: 180 });
  else if (e === 'peel') tone(900, 0, 0.8, { type: 'triangle', vol: 0.24, to: 240 });
  else if (e === 'ink') noise(0.4, 500, 0.7);
  else if (e === 'block') tone(1400, 0, 0.12, { vol: 0.2, to: 1000 });
  else if (e === 'save') tone(400, 0, 0.35, { vol: 0.28, to: 1500 });
  else if (e === 'smash') {
    noise(0.3, 1800, 0.7);
    tone(260, 0.02, 0.25, { type: 'square', vol: 0.1, to: 90 });
  } else if (e === 'jump') tone(260, 0, 0.28, { type: 'triangle', vol: 0.16, to: 620 });
  else if (e === 'land') noise(0.16, 420, 0.55);
  else if (e === 'hit') {
    noise(0.35, 1400, 0.7);
    tone(170, 0, 0.3, { type: 'square', vol: 0.14, to: 60 });
  } else if (e === 'fall') tone(620, 0, 0.75, { type: 'triangle', vol: 0.22, to: 110 });
  else if (e === 'finish') [523, 659, 784, 1047, 1319].forEach((f, i) => tone(f, i * 0.1, 0.4, { type: 'triangle', vol: 0.24 }));
  else if (e === 'count') tone(440, 0, 0.14, { type: 'triangle', vol: 0.25 });
  else if (e === 'go') tone(880, 0, 0.35, { type: 'triangle', vol: 0.28 });
  else if (e === 'tap') tone(660, 0, 0.06, { type: 'triangle', vol: 0.12 });
}

// מנוע צעצוע: זמזום נמוך שעולה עם המהירות
export function setEngine(speed) {
  if (!ctx) return;
  if (!engine) {
    const a = ctx.createOscillator();
    const b = ctx.createOscillator();
    const f = ctx.createBiquadFilter();
    const g = ctx.createGain();
    a.type = 'sawtooth';
    b.type = 'square';
    f.type = 'lowpass';
    f.frequency.value = 520;
    g.gain.value = 0;
    a.connect(f);
    b.connect(f);
    f.connect(g).connect(out);
    a.start();
    b.start();
    engine = { a, b, g };
  }
  const t = ctx.currentTime;
  engine.a.frequency.setTargetAtTime(48 + speed * 9, t, 0.08);
  engine.b.frequency.setTargetAtTime(24 + speed * 4.5, t, 0.08);
  engine.g.gain.setTargetAtTime(speed > 0.3 ? 0.055 : 0, t, 0.08);
}
