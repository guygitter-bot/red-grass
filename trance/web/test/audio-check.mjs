// בדיקת צליל בדפדפן אמיתי: כל צליל נשמע, שום דבר לא צורם מעל 1, והעוצמות מאוזנות.
// הרצה: npx vite --port 5199 ואז node test/audio-check.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright');
const b = await chromium.launch();
const page = await b.newPage();
page.on('pageerror', (e) => console.log('ERR', e.message));
await page.route('**/@vite/client', (r) => r.abort()); // בלי רענון אוטומטי באמצע המדידה
await page.goto(`${process.env.URL || 'http://localhost:5199'}/test/blank.html`);
const res = await page.evaluate(async () => {
  const S = await import('/src/lib/song.js');
  const E = await import('/src/lib/engine.js');
  const X = await import('/src/lib/export.js');
  const stats = (buf) => {
    let peak = 0, sum = 0, n = 0, bad = 0;
    // עוצמה "כמו באוזן": מסננים בערך מתחת ל-150Hz (רמקול של טלפון)
    let lp = 0, ear = 0;
    for (let c = 0; c < 2; c++) for (const x of buf.getChannelData(c)) {
      if (!Number.isFinite(x)) bad++;
      peak = Math.max(peak, Math.abs(x)); sum += x * x; n++;
      lp += (x - lp) * 0.021; ear += (x - lp) ** 2;
    }
    return { peak: +peak.toFixed(3), db: +(10 * Math.log10(sum / n)).toFixed(1), ear: +(10 * Math.log10(ear / n)).toFixed(1), bad };
  };
  const loop = async (song, bars = 2) => {
    const dur = E.stepSeconds(song.bpm);
    const ctx = new OfflineAudioContext(2, Math.ceil(bars * 16 * dur * 44100), 44100);
    const g = E.buildGraph(ctx);
    E.applySong(g, song, 0, 0);
    for (let i = 0; i < bars * 16; i++) E.playStep(g, song, { step: i % 16, bar: i >> 4, t: 0.01 + i * dur });
    return stats(await ctx.startRendering());
  };
  const out = { solo: {}, starters: {} };
  await Promise.all(S.TRACKS.map(async (t, i) => {
    for (const [p, name] of t.presets.entries()) {
      const song = S.safeSong({});
      song.tracks[i].on = true; song.tracks[i].preset = p;
      out.solo[`${t.id}/${name}`] = await loop(song);
    }
  }));
  for (const s of S.STARTERS) out.starters[s.title] = await loop(s);
  const all = S.safeSong({ heat: 100, squelch: 100 });
  all.tracks.forEach((t) => { t.on = true; t.vol = 10; });
  out.starters.EVERYTHING = await loop(all);
  const t0 = performance.now();
  const full = await X.renderTrack(S.STARTERS[0], null);
  const t1 = performance.now();
  const mp3 = await X.toMp3(full);
  const back = await new OfflineAudioContext(2, 44100, 44100).decodeAudioData(await mp3.arrayBuffer());
  out.export = { ...stats(full), sec: full.duration, render: Math.round(t1 - t0), encode: Math.round(performance.now() - t1), mb: +(mp3.size / 1e6).toFixed(2), decoded: back.duration };
  // עוצמה לכל תיבה בקובץ
  const d = full.getChannelData(0), len = Math.floor(E.stepSeconds(S.STARTERS[0].bpm) * 16 * 44100);
  out.bars = Array.from({ length: 32 }, (_, k) => { let s = 0; for (let j = k * len; j < (k + 1) * len; j++) s += d[j] ** 2; return +(10 * Math.log10(s / len)).toFixed(1); });
  return out;
});
let fail = 0;
const show = (k, v, bad) => { if (bad) fail++; console.log(bad ? 'BAD ' : 'ok  ', k.padEnd(22), JSON.stringify(v)); };
for (const [k, v] of Object.entries(res.solo)) show(k, v, v.bad || v.db < -45 || v.peak >= 1);
for (const [k, v] of Object.entries(res.starters)) show(k, v, v.bad || v.peak >= 1);
show('export', res.export, res.export.bad || res.export.peak >= 1 || Math.abs(res.export.decoded - res.export.sec) > 0.3);
console.log('bars', res.bars.join(' '));
await b.close();
process.exit(fail ? 1 : 0);
