// כל הצלילים נוצרים בדפדפן (בלי קבצים): מנוע, צמיגים, צפצוף, מטבעות ומוזיקה שקטה ברקע
export function createAudio(save) {
  let ctx = null, master, fx, musicBus, engine, skid, sea, noiseBuf, timer = 0, step = 0, nextT = 0;
  const f = (n) => 440 * 2 ** ((n - 69) / 12);
  function init() {
    if (ctx) { ctx.resume(); return; }
    const AC = window.AudioContext || window.webkitAudioContext;
    if (!AC) return;
    ctx = new AC();
    master = ctx.createDynamicsCompressor(); master.connect(ctx.destination);
    fx = ctx.createGain(); fx.connect(master);
    musicBus = ctx.createGain(); musicBus.connect(master);
    noiseBuf = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate);
    const d = noiseBuf.getChannelData(0);
    for (let i = 0; i < d.length; i++) d[i] = Math.random() * 2 - 1;
    const loop = (type, freq, q) => { const s = ctx.createBufferSource(); s.buffer = noiseBuf; s.loop = true; const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = freq; b.Q.value = q; const g = ctx.createGain(); g.gain.value = 0; s.connect(b).connect(g).connect(fx); s.start(); return { g, b }; };
    skid = loop('bandpass', 1500, 3); sea = loop('lowpass', 480, 0.4);
    const g = ctx.createGain(), lp = ctx.createBiquadFilter(); lp.type = 'lowpass'; lp.Q.value = 2; g.gain.value = 0;
    const os = [1, 0.5, 1.502].map((m, i) => { const o = ctx.createOscillator(), og = ctx.createGain(); o.type = i === 1 ? 'square' : 'sawtooth'; og.gain.value = [0.5, 0.35, 0.16][i]; o.connect(og).connect(lp); o.start(); return { o, m }; });
    lp.connect(g).connect(fx);
    engine = { g, lp, os };
    apply();
    nextT = ctx.currentTime + 0.1;
    timer = setInterval(music, 60);
  }
  function apply() { if (!ctx) return; fx.gain.setTargetAtTime(save.sound ? 0.9 : 0, ctx.currentTime, 0.05); musicBus.gain.setTargetAtTime(save.music ? 0.34 : 0, ctx.currentTime, 0.1); }
  function tone(freq, t, len, type = 'sine', vol = 0.2, bus = fx, to = 0) {
    const o = ctx.createOscillator(), g = ctx.createGain(); o.type = type; o.frequency.setValueAtTime(freq, t); if (to) o.frequency.exponentialRampToValueAtTime(to, t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol, t + 0.008); g.gain.exponentialRampToValueAtTime(0.0001, t + len); o.connect(g).connect(bus); o.start(t); o.stop(t + len + 0.03);
  }
  function hiss(t, len, freq, vol, bus = fx, type = 'highpass') { const s = ctx.createBufferSource(); s.buffer = noiseBuf; const b = ctx.createBiquadFilter(); b.type = type; b.frequency.value = freq; const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.0001, t + len); s.connect(b).connect(g).connect(bus); s.start(t, Math.random()); s.stop(t + len + 0.02); }
  // לופ רגוע: ארבעה אקורדים, בס, תוף ומנגינה קטנה
  const CH = [[57, 60, 64, 67], [53, 57, 60, 64], [48, 55, 60, 64], [55, 59, 62, 67]], MEL = [76, 0, 0, 74, 0, 72, 0, 0, 69, 0, 72, 0, 74, 0, 0, 0];
  function music() {
    if (!save.music || ctx.state !== 'running') { nextT = ctx.currentTime + 0.1; return; }
    const S = 60 / 96 / 4;
    while (nextT < ctx.currentTime + 0.25) {
      const t = nextT, b = Math.floor(step / 16) % 4, k = step % 16, ch = CH[b], part = Math.floor(step / 64) % 4;
      if (k === 0) for (const n of ch) { const o = ctx.createOscillator(), g = ctx.createGain(), l = ctx.createBiquadFilter(); o.type = 'sawtooth'; o.frequency.value = f(n); o.detune.value = Math.random() * 14 - 7; l.type = 'lowpass'; l.frequency.setValueAtTime(500, t); l.frequency.linearRampToValueAtTime(1300, t + S * 8); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(0.075, t + 0.35); g.gain.linearRampToValueAtTime(0.0001, t + S * 17); o.connect(l).connect(g).connect(musicBus); o.start(t); o.stop(t + S * 17.2); }
      if (k % 4 === 0 || k === 14) tone(f(ch[0] - 24), t, S * 3, 'triangle', 0.42, musicBus);
      if (k === 0 || k === 8 || (k === 10 && part % 2)) tone(130, t, 0.22, 'sine', 0.6, musicBus, 42);
      if (k === 4 || k === 12) hiss(t, 0.16, 1700, 0.2, musicBus, 'bandpass');
      if (k % 2 === 0) hiss(t, 0.04, 8000, k % 4 === 2 ? 0.1 : 0.05, musicBus);
      const m = part > 0 && MEL[(k + b * 3) % 16];
      if (m) tone(f(m - (part === 3 ? 12 : 0)), t, S * 3.5, 'triangle', 0.13, musicBus);
      step++; nextT += S;
    }
  }
  const play = {
    ui: (t) => tone(620, t, 0.07, 'triangle', 0.16),
    good: (t) => { [72, 76, 79, 84].forEach((n, i) => tone(f(n), t + i * 0.07, 0.32, 'triangle', 0.24)); hiss(t + 0.2, 0.3, 7000, 0.05); },
    bad: (t) => { tone(233, t, 0.2, 'triangle', 0.24, fx, 196); tone(185, t + 0.16, 0.32, 'triangle', 0.24, fx, 150); },
    win: (t) => [60, 64, 67, 72, 76, 79, 84].forEach((n, i) => { tone(f(n), t + i * 0.09, 0.6, 'triangle', 0.2); tone(f(n - 12), t + i * 0.09, 0.6, 'sawtooth', 0.05); }),
    bump: (t, v = 1) => { hiss(t, 0.22, 420, 0.5 * v, fx, 'lowpass'); tone(90, t, 0.18, 'sine', 0.4 * v, fx, 40); },
    horn: (t) => { for (const n of [392, 494]) tone(n, t, 0.45, 'sawtooth', 0.12); },
    door: (t) => { hiss(t, 0.09, 700, 0.35, fx, 'lowpass'); tone(120, t, 0.1, 'sine', 0.3, fx, 60); },
    step: (t) => hiss(t, 0.05, 900, 0.07, fx, 'bandpass'),
  };
  return {
    init, apply,
    play(name, v) { if (ctx && save.sound) play[name]?.(ctx.currentTime + 0.01, v); },
    engine(on, speed, gas, slip, shore) {
      if (!ctx) return;
      const t = ctx.currentTime, s = Math.abs(speed), gear = Math.min(4, Math.floor(s / 8.5)), r = (s - gear * 8.5) / 8.5, base = 46 + r * (52 - gear * 4) + gear * 9 + gas * 6;
      for (const { o, m } of engine.os) o.frequency.setTargetAtTime(base * m, t, 0.06);
      engine.lp.frequency.setTargetAtTime(240 + s * 16 + gas * 520, t, 0.08);
      engine.g.gain.setTargetAtTime(on ? 0.055 + gas * 0.06 + s * 0.0008 : 0, t, 0.1);
      skid.g.gain.setTargetAtTime(on && slip > 2.6 ? Math.min(0.16, (slip - 2.6) * 0.035) : 0, t, 0.05);
      sea.g.gain.setTargetAtTime(shore * (0.16 + 0.07 * Math.sin(t * 0.8)), t, 0.3);
    },
    pause(p) { if (ctx) (p ? ctx.suspend() : ctx.resume()); },
    speak(text) {
      if (!('speechSynthesis' in window) || !text) return;
      speechSynthesis.cancel();
      const u = new SpeechSynthesisUtterance(text);
      u.lang = 'en-US'; u.rate = 0.8;
      if (ctx) { musicBus.gain.setTargetAtTime(save.music ? 0.08 : 0, ctx.currentTime, 0.1); u.onend = u.onerror = apply; setTimeout(apply, 6000); }
      speechSynthesis.speak(u);
    },
    stop() { clearInterval(timer); },
  };
}
