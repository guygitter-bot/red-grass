// המנוע: בונה את שרשרת הצליל ומתזמן צעדים. אותו קוד מנגן חי וגם מצייר קובץ (OfflineAudioContext).
import { INSTRUMENTS, driveCurve, riser, roll, boom } from './voices.js';
import { MOODS, STEPS, TRACKS, gapAfter, midiHz, noteMidi } from './song.js';
import { PRESET_TRIM } from './trims.js';
import { BUILD_STEPS } from './arrange.js';

const OCTAVE = { bass: 0, perc: 0, acid: 1, lead: 3, pad: 2, zap: 2, voice: 2 };
const SEND = { // [הד, חלל]
  kick: [0, 0], bass: [0, 0], hats: [0.04, 0.05], clap: [0.08, 0.22], perc: [0.22, 0.18],
  acid: [0.2, 0.1], lead: [0.35, 0.3], pad: [0.1, 0.4], zap: [0.45, 0.35], voice: [0.35, 0.35],
};
const PAN = { hats: 0.18, perc: -0.25, zap: 0.3, clap: -0.05 };
const FILTERED = new Set(['acid', 'lead', 'pad', 'zap', 'voice']);

export const stepSeconds = (bpm) => 60 / bpm / 4;
const heatHz = (heat) => 260 * 2 ** ((heat / 100) * 6.2);
const volGain = (vol) => (vol / 7) ** 1.6;

function roomImpulse(ctx) {
  const len = Math.floor(ctx.sampleRate * 1.9);
  const buf = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) {
    const d = buf.getChannelData(c);
    let low = 0;
    for (let i = 0; i < len; i++) {
      low += ((Math.random() * 2 - 1) - low) * 0.5;
      d[i] = low * (1 - i / len) ** 3.2;
    }
  }
  return buf;
}

export function buildGraph(ctx, destination = ctx.destination) {
  const gain = (v = 1) => {
    const n = ctx.createGain();
    n.gain.value = v;
    return n;
  };
  const out = gain();
  const lift = ctx.createBiquadFilter(); // בזמן בנייה מוריד את הבאסים מכל המיקס
  lift.type = 'highpass';
  lift.frequency.value = 18;
  const glue = ctx.createDynamicsCompressor();
  glue.threshold.value = -13;
  glue.ratio.value = 3;
  glue.attack.value = 0.012;
  glue.release.value = 0.16;
  // הגבלה אחרונה: מעל 1 אי אפשר לעבור, גם כשכל הכלים דלוקים
  const ceiling = ctx.createWaveShaper();
  ceiling.curve = driveCurve(1.15);
  const last = gain(0.94);
  lift.connect(glue).connect(ceiling).connect(last).connect(out);
  out.connect(destination);

  const duck = gain();
  duck.connect(lift);
  const sweep = ctx.createBiquadFilter();
  sweep.type = 'lowpass';
  sweep.connect(duck);
  const fx = gain(0.8);
  fx.connect(lift);

  const room = ctx.createConvolver();
  room.buffer = roomImpulse(ctx);
  const roomOut = gain(0.75);
  room.connect(roomOut).connect(duck);
  // הד שקופץ מצד לצד
  const dl = ctx.createDelay(1.5);
  const dr = ctx.createDelay(1.5);
  const feedback = gain(0.42);
  const tone = ctx.createBiquadFilter();
  tone.type = 'highpass';
  tone.frequency.value = 500;
  const merge = ctx.createChannelMerger(2);
  tone.connect(dl);
  dl.connect(dr).connect(feedback).connect(dl);
  dl.connect(merge, 0, 0);
  dr.connect(merge, 0, 1);
  const echoOut = gain(0.6);
  merge.connect(echoOut).connect(duck);

  const tracks = TRACKS.map(({ id }) => {
    const input = gain();
    let node = input;
    if (PAN[id] && ctx.createStereoPanner) {
      const p = ctx.createStereoPanner();
      p.pan.value = PAN[id];
      node = input.connect(p);
    }
    node.connect(id === 'kick' ? lift : FILTERED.has(id) ? sweep : duck);
    const [echo, space] = SEND[id];
    if (echo) node.connect(gain(echo)).connect(tone);
    if (space) node.connect(gain(space)).connect(room);
    return input;
  });
  return { ctx, out, lift, duck, sweep, fx, dl, dr, tracks, mic: null };
}

// ערכים שמשתנים בזמן נגינה: כפתורים, עוצמות, השתקות
export function applySong(g, song, t, smooth = 0.03) {
  const set = (param, v) => (smooth ? param.setTargetAtTime(v, t, smooth) : param.setValueAtTime(v, t));
  set(g.sweep.frequency, heatHz(song.heat));
  set(g.sweep.Q, 0.5 + (song.squelch / 100) * 11);
  const echo = stepSeconds(song.bpm) * 3;
  set(g.dl.delayTime, echo);
  set(g.dr.delayTime, echo);
  song.tracks.forEach((tr, i) => set(g.tracks[i].gain, tr.on ? volGain(tr.vol) * PRESET_TRIM[i][tr.preset] : 0));
}

// מנגן צעד אחד. build = מספר הצעד בתוך הבנייה (0..31) או null. מחזיר אילו כלים ניגנו, בשביל המסך.
export function playStep(g, song, { step, bar, t, build = null, only = null }) {
  const dur = stepSeconds(song.bpm);
  const hits = [];
  const heat = song.heat / 100;
  const squelch = song.squelch / 100;
  song.tracks.forEach((tr, i) => {
    const { id } = TRACKS[i];
    const level = tr.steps[step];
    if (!tr.on || !level || (only && !only.has(id))) return;
    if (build !== null && (id === 'kick' || id === 'bass' || id === 'clap' || build >= BUILD_STEPS - 2)) return;
    const hz = midiHz(noteMidi(song, level, bar, OCTAVE[id] || 0));
    const gap = gapAfter(tr.steps, step);
    const accent = step % 4 === 0 ? 1 : 0.86;
    const o = {
      t, preset: tr.preset, level, hz, step: dur, gap, heat, squelch,
      v: TRACKS[i].kind === 'hit' ? 0.25 + (level / 8) * 0.75 : accent,
    };
    if (id === 'perc') o.hz = midiHz(noteMidi({ ...song, journey: 0 }, level, 0, 0));
    if (id === 'acid') {
      const before = tr.steps[(step + STEPS - 1) % STEPS];
      o.fromHz = before ? midiHz(noteMidi(song, before, bar, OCTAVE.acid)) : 0;
    }
    if (id === 'pad') o.chord = [0, 2, 4].map((up) => midiHz(noteMidi(song, level + up, bar, OCTAVE.pad)));
    if (id === 'voice') {
      o.mic = g.mic;
      o.micOffset = ((bar % 2) * STEPS + step) * dur;
      o.rate = 2 ** (MOODS[song.mood].scale[(level - 1) % 7] / 12) * (level === 8 ? 2 : 1);
    }
    INSTRUMENTS[i](g, g.tracks[i], o);
    hits.push(id);
    if (id === 'kick') {
      // הנשימה של הטראנס: הכול נסוג לרגע כשהקיק נכנס
      g.duck.gain.setTargetAtTime(0.3, t, 0.004);
      g.duck.gain.setTargetAtTime(1, t + 0.05, 0.06);
    }
  });
  if (build !== null) {
    if (build === 0) {
      riser(g, g.fx, t, dur * BUILD_STEPS);
      g.lift.frequency.cancelScheduledValues(t);
      g.lift.frequency.setValueAtTime(18, t);
      g.lift.frequency.exponentialRampToValueAtTime(420, t + dur * BUILD_STEPS);
    }
    const v = 0.25 + (build / BUILD_STEPS) * 0.75;
    if (build < BUILD_STEPS - 2 && (build >= 16 || build % 2 === 0)) roll(g, g.fx, t, v);
    if (build >= 24 && build < BUILD_STEPS - 2) roll(g, g.fx, t + dur / 2, v);
  }
  return hits;
}

export function playDrop(g, t) {
  g.lift.frequency.cancelScheduledValues(t);
  g.lift.frequency.setValueAtTime(18, t);
  boom(g, g.fx, t);
}
