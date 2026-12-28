// נוהג באפליקציה דרך חיבור הבדיקה של ה-WebView (גרסת debug בלבד)
const { execSync } = require('node:child_process');
const fs = require('node:fs');
const WS = require('ws');

const adb = (c) => execSync(`adb ${c}`, { maxBuffer: 1e8 });
const wait = (ms) => new Promise((ok) => setTimeout(ok, ms));
const shot = (n) => fs.writeFileSync(`smoke/${n}.png`, adb('exec-out screencap -p'));

(async () => {
  const pid = String(adb(`shell pidof ${process.argv[2]}`)).trim();
  adb(`forward tcp:9333 localabstract:webview_devtools_remote_${pid}`);
  const [page] = await (await fetch('http://127.0.0.1:9333/json')).json();
  const ws = new WS(page.webSocketDebuggerUrl);
  await new Promise((ok) => ws.once('open', ok));
  let id = 0;
  const run = (expression) => new Promise((ok) => {
    const n = (id += 1);
    const on = (d) => {
      const m = JSON.parse(d);
      if (m.id !== n) return;
      ws.off('message', on);
      ok(m.result?.result?.value);
    };
    ws.on('message', on);
    ws.send(JSON.stringify({ id: n, method: 'Runtime.evaluate', params: { expression, returnByValue: true, awaitPromise: true } }));
  });
  const until = async (what, js, sec) => {
    for (let i = 0; i < sec; i += 1) {
      if (await run(`Boolean(${js})`)) return console.log('ok:', what);
      await wait(1000);
    }
    shot('failed');
    console.log('screen:', await run('document.body.innerText.slice(0,400)'));
    console.log('window:', String(adb('shell dumpsys window')).match(/mCurrentFocus[^\n]*/)?.[0]);
    console.log('back from js:', await run('window.appBack&&window.appBack()'));
    throw new Error(`did not happen: ${what}`);
  };
  const back = () => adb('shell input keyevent 4');
  const text = (t) => `[...document.querySelectorAll('button')].some(b=>b.innerText.includes('${t}'))`;

  console.log(await run("JSON.stringify({ua:navigator.userAgent,w:innerWidth,h:innerHeight,dpr:devicePixelRatio,mem:navigator.deviceMemory,gl2:!!document.createElement('canvas').getContext('webgl2'),top:getComputedStyle(document.documentElement).getPropertyValue('--safe-area-inset-top')})"));
  // באמולטור אין כרטיס מסך: רמה קלה
  await run("localStorage.setItem('mh_settings','{\"quality\":0}');location.reload()");
  await wait(4000);
  await until('chooser', "document.querySelectorAll('.sim').length===3", 30);
  await run("document.querySelectorAll('.sim')[2].click()");
  await until('train menu', "document.querySelector('.rail-menu')", 30);
  await wait(1500);
  shot('2-menu');
  await run("document.querySelector('.rail-menu .go').click()");
  await until('driving', "document.querySelector('.rail-lever')", 150);
  await wait(5000);
  shot('3-drive');
  back();
  await until('back pauses', text('להמשיך לנסוע'), 20);
  shot('4-paused');
  back();
  await until('back leaves to the menu', "document.querySelector('.rail-menu')", 20);
  back();
  await until('back to the chooser', "document.querySelectorAll('.sim').length===3", 20);
  back();
  await wait(2500);
  const top = String(adb('shell dumpsys activity activities')).match(/(topResumedActivity|mResumedActivity)[^\n]*/)?.[0] || '';
  if (top.includes(process.argv[2])) throw new Error('back on the first screen did not leave the app');
  console.log('ok: back on the first screen leaves the app');
  process.exit(0);
})().catch((e) => {
  console.log(`::error::${e.message}`);
  process.exit(1);
});
