// קובץ MP3 שלם: מציירים את הסידור האוטומטי מהר מזמן אמת, ואז מקודדים
import { applySong, buildGraph, playDrop, playStep, stepSeconds } from './engine.js';
import { SONG_BARS, arrange } from './arrange.js';
import { STEPS, TRACKS } from './song.js';

const RATE = 44100;
const TAIL = 2.5;

export async function renderTrack(song, mic, onProgress = () => {}, bars = SONG_BARS) {
  const dur = stepSeconds(song.bpm);
  const barTime = dur * STEPS;
  const ctx = new OfflineAudioContext(2, Math.ceil((bars * barTime + TAIL) * RATE), RATE);
  const g = buildGraph(ctx);
  g.mic = mic;
  applySong(g, song, 0, 0);
  const plan = arrange(TRACKS.filter((_, i) => song.tracks[i].on).map((t) => t.id));
  const scheduleBar = (bar) => {
    const p = plan[bar];
    const start = bar * barTime + 0.02;
    const s = { ...song, heat: song.heat * p.heat };
    applySong(g, s, start, 0.2);
    if (p.drop) playDrop(g, start);
    for (let step = 0; step < STEPS; step++) {
      playStep(g, s, { step, bar, t: start + step * dur, only: p.only, build: p.build === null ? null : p.build * STEPS + step });
    }
    onProgress(bar / bars);
  };
  scheduleBar(0);
  for (let bar = 1; bar < bars; bar++) {
    // תיבה בכל פעם, כדי לא להחזיק אלפי צלילים פתוחים בזיכרון של הטלפון
    if (ctx.suspend) {
      ctx.suspend(bar * barTime - barTime / 2).then(() => {
        scheduleBar(bar);
        ctx.resume();
      });
    } else scheduleBar(bar);
  }
  return ctx.startRendering();
}

const toInt16 = (f) => {
  const out = new Int16Array(f.length);
  for (let i = 0; i < f.length; i++) out[i] = Math.max(-1, Math.min(1, f[i])) * 32767;
  return out;
};

export async function toMp3(buffer, onProgress = () => {}) {
  const { Mp3Encoder } = await import('@breezystack/lamejs');
  const left = toInt16(buffer.getChannelData(0));
  const right = buffer.numberOfChannels > 1 ? toInt16(buffer.getChannelData(1)) : left;
  const enc = new Mp3Encoder(2, buffer.sampleRate, 160);
  const parts = [];
  const block = 1152;
  for (let i = 0; i < left.length; i += block) {
    const part = enc.encodeBuffer(left.subarray(i, i + block), right.subarray(i, i + block));
    if (part.length) parts.push(part);
    if ((i / block) % 200 === 199) {
      onProgress(i / left.length);
      await new Promise((r) => { setTimeout(r); }); // נותן למסך לנשום
    }
  }
  const end = enc.flush();
  if (end.length) parts.push(end);
  return new Blob(parts, { type: 'audio/mpeg' });
}
