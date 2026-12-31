// מכייל את העוצמה של כל צליל ליעד קבוע ומדפיס את הטבלה ל-src/lib/trims.js (אחרי שינוי ב-voices.js)
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright');
const b = await chromium.launch();
const page = await b.newPage();
await page.route('**/@vite/client', (r) => r.abort()); // בלי רענון אוטומטי באמצע המדידה
await page.goto(`${process.env.URL || 'http://localhost:5199'}/test/blank.html`);
const table = await page.evaluate(async () => {
  const S = await import('/src/lib/song.js');
  const E = await import('/src/lib/engine.js');
  const { PRESET_TRIM } = await import('/src/lib/trims.js');
  // יעד בדציבלים; אצל התופים זה שיא, ואצל השאר עוצמה ממוצעת
  const PEAK = { kick: -3.2, hats: -13.5, clap: -9.5, perc: -10, zap: -11 };
  const RMS = { bass: -15.5, acid: -20, lead: -21, pad: -24, voice: -21 };
  const db = (x) => 20 * Math.log10(x);
  const measure = async (i, p) => {
    const song = S.safeSong({});
    song.tracks[i].on = true; song.tracks[i].preset = p;
    const dur = E.stepSeconds(song.bpm);
    const ctx = new OfflineAudioContext(2, Math.ceil(32 * dur * 44100), 44100);
    const g = E.buildGraph(ctx);
    E.applySong(g, song, 0, 0);
    for (let n = 0; n < 32; n++) E.playStep(g, song, { step: n % 16, bar: n >> 4, t: 0.01 + n * dur });
    const buf = await ctx.startRendering();
    let peak = 0, sum = 0;
    for (let c = 0; c < 2; c++) for (const x of buf.getChannelData(c)) { peak = Math.max(peak, Math.abs(x)); sum += x * x; }
    const id = S.TRACKS[i].id;
    return PEAK[id] !== undefined ? PEAK[id] - db(peak) : RMS[id] - db(Math.sqrt(sum / buf.length / 2));
  };
  for (let round = 0; round < 4; round++) {
    await Promise.all(S.TRACKS.map(async (t, i) => {
      for (let p = 0; p < t.presets.length; p++) PRESET_TRIM[i][p] = +(PRESET_TRIM[i][p] * 10 ** ((await measure(i, p)) / 20)).toFixed(3);
    }));
  }
  return S.TRACKS.map((t, i) => `  [${PRESET_TRIM[i].join(', ')}], // ${t.id}`).join('\n');
});
console.log(`// נוצר ב-test/calibrate.mjs – לא לערוך ביד. שורה לכל כלי, מספר לכל צליל שלו\nexport const PRESET_TRIM = [\n${table}\n];`);
await b.close();
