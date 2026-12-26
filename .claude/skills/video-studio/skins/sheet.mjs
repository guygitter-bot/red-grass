// דף בדיקה לסגנונות: פריימים מאותו סרטון בכל סגנון (bundle אחד, דפדפן אחד).
//   node sheet.mjs <פרויקט בנוי> <Match|Story> <תיקיית פלט> <פריימים 0,90,200> [סגנון,סגנון|all] [scale]
import {createRequire} from 'node:module';
import {mkdirSync, readFileSync, existsSync, globSync} from 'node:fs';
import {join, resolve} from 'node:path';

const [proj, id, out, frames, which = 'all', scale = '0.3'] = process.argv.slice(2);
const req = createRequire(join(resolve(proj), 'package.json'));
const {bundle} = req('@remotion/bundler');
const {renderStill, selectComposition, openBrowser} = req('@remotion/renderer');
const src = readFileSync(join(proj, 'src/skins/skins.ts'), 'utf8');
const ids = which === 'all' ? [...src.matchAll(/^ {2}(\w+): S\(/gm)].map((m) => m[1]) : which.split(',');
const exe = process.env.REMOTION_BROWSER_EXECUTABLE || globSync('/opt/pw-browsers/chromium-*/chrome-linux64/chrome')[0] || null;
mkdirSync(out, {recursive: true});
const serveUrl = await bundle({entryPoint: resolve(proj, 'src/index.ts'), publicDir: resolve(proj, 'public')});
const jobs = ids.flatMap((s) => frames.split(',').map((f) => [s, Number(f)]));
const bad = [];
await Promise.all(
  [0, 1, 2, 3].map(async () => {
    const browser = await openBrowser('chrome', {browserExecutable: exe});
    for (let j = jobs.shift(); j; j = jobs.shift()) {
      const [s, frame] = j;
      const inputProps = {style: s === 'none' ? null : s};
      const opt = {logLevel: 'error', serveUrl, inputProps, puppeteerInstance: browser, browserExecutable: exe, onBrowserLog: (l) => l.type === 'error' && bad.push(`${s}: ${l.text}`)};
      try {
        const t = Date.now();
        const composition = await selectComposition({...opt, id});
        await renderStill({...opt, composition, frame, output: join(out, `${s}_${frame}.png`), scale: Number(scale)});
        if (process.env.TIME) console.log(s, frame, Date.now() - t);
      } catch (e) {
        bad.push(`${s} ${frame}: ${String(e).slice(0, 200)}`);
      }
    }
    await browser.close({silent: true});
  }),
);
console.log(ids.length, 'סגנונות;', bad.length ? 'תקלות:\n' + [...new Set(bad)].join('\n') : 'בלי תקלות');
process.exit(bad.length || !existsSync(out) ? 1 : 0);
