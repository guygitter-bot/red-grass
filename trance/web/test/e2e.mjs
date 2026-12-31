// בדיקה מקצה לקצה על הגרסה הבנויה: npm run build && npx vite preview --port 5198, ואז node test/e2e.mjs
import { createRequire } from 'node:module';
const { chromium } = createRequire(import.meta.url)(process.env.PLAYWRIGHT || '/opt/node22/lib/node_modules/playwright');
const URL = process.env.URL || 'http://localhost:5198/';
const b = await chromium.launch({ args: ['--autoplay-policy=no-user-gesture-required', '--use-fake-device-for-media-stream', '--use-fake-ui-for-media-stream'] });
let fail = 0;
const ok = (name, good, info = '') => { if (!good) fail++; console.log(good ? 'ok  ' : 'BAD ', name, info); };
const open = async (url = URL) => {
  const c = await b.newContext({ viewport: { width: 412, height: 780 }, hasTouch: true, permissions: ['clipboard-read', 'clipboard-write', 'microphone'] });
  const p = await c.newPage();
  p.on('pageerror', (e) => ok('no page errors', false, e.message));
  await p.goto(url);
  await p.waitForSelector('.face');
  return p;
};
const rays = (p) => p.locator('.ray').evaluateAll((els) => els.map((e) => +e.classList.contains('on')).join(''));
const at = async (p, step, r) => {
  const box = await p.locator('.sun > svg').boundingBox();
  const a = (step / 16) * 2 * Math.PI;
  return [box.x + box.width / 2 + (Math.sin(a) * r * box.width) / 400, box.y + box.height / 2 - (Math.cos(a) * r * box.width) / 400];
};

await Promise.all([
  (async () => { // עריכה, ביטול, קישור
    const p = await open();
    const before = await rays(p);
    await p.mouse.click(...await at(p, 1, 150));
    const added = await rays(p);
    ok('tap adds a ray', added[1] === '1' && before[1] === '0', added);
    await p.mouse.click(...await at(p, 1, 130));
    ok('tap removes it', (await rays(p)) === before);
    await p.mouse.move(...await at(p, 9, 180)); await p.mouse.down();
    for (let s = 9; s <= 13; s += 0.25) await p.mouse.move(...await at(p, s, 170));
    await p.mouse.up();
    ok('drag paints rays', (await rays(p)).slice(9, 14) === '11111', await rays(p));
    await p.click('text=Undo');
    ok('one undo removes the whole drag', (await rays(p)) === before);
    await p.click('.pad:nth-child(7)');
    await p.click('.key[aria-label="Next sound"]');
    ok('sound changes', (await p.locator('.name span').innerText()) === 'Glass');
    await p.click('.bar .hot');
    await p.fill('#track-title', 'Dana שלום <b>');
    await p.click('text=Copy link');
    await p.waitForTimeout(200);
    const link = await p.evaluate(() => navigator.clipboard.readText());
    ok('link is short', link.length < 260, `${link.length}`);
    const q = await open(link);
    ok('friend sees the track', (await q.locator('.now-title').innerText()).includes('Dana שלום <b>') && (await q.locator('.pad.on').count()) === 5);
    ok('address is clean', !q.url().includes('#'));
    const bad = await open(`${URL}#s=broken`);
    ok('broken link explains', (await bad.locator('.toast').innerText()).includes('broken'));
    await p.reload(); await p.waitForSelector('.pad');
    ok('track survives reload', (await p.locator('.pad.on').count()) === 5);
  })(),
  (async () => { // נגינה, דרופ, MP3
    const p = await open();
    await p.click('.face');
    await p.waitForTimeout(500);
    ok('playing', (await p.locator('.ray.now').count()) === 1);
    await p.click('.drop');
    await p.waitForTimeout(1500);
    const n = await p.locator('.drop').innerText();
    ok('drop counts down', Number(n) > 0 && Number(n) <= 8, n);
    await p.screenshot({ path: `${process.env.OUT || '.'}/drop.png` });
    await p.waitForTimeout(3600);
    ok('drop finished', (await p.locator('.drop').innerText()) === 'Drop');
    await p.click('.bar .hot');
    await p.click('text=Make the MP3');
    await p.waitForSelector('audio', { timeout: 60000 });
    await p.waitForTimeout(300);
    ok('mp3 plays a minute', (await p.locator('audio').evaluate((a) => a.duration)) > 50);
    await p.screenshot({ path: `${process.env.OUT || '.'}/share.png` });
  })(),
  (async () => { // הקלטה חיה
    const p = await open();
    await p.click('text=Record');
    await p.waitForTimeout(3000);
    await p.click('.bar .live');
    await p.waitForSelector('audio', { timeout: 30000 });
    await p.waitForTimeout(300);
    const d = await p.locator('audio').evaluate((a) => a.duration);
    ok('live recording', d > 2 && d < 6, `${d}`);
  })(),
  (async () => { // מיקרופון
    const p = await open();
    await p.click('.pad:nth-child(10)');
    await p.click('text=Mic');
    await p.click('text=/Record \\d seconds/');
    await p.waitForSelector('.sheet', { state: 'detached', timeout: 15000 });
    ok('voice recorded', (await p.locator('.name span').innerText()) === 'Yours' && (await p.locator('.sun.playing').count()) === 1);
  })(),
  (async () => { // התקנה ובלי אינטרנט
    const p = await open(`${URL}?install`);
    ok('install link opens the install sheet', (await p.locator('h2').innerText()) === 'Install Sunstomp');
    await p.screenshot({ path: `${process.env.OUT || '.'}/install.png` });
    const cdp = await p.context().newCDPSession(p);
    const { installabilityErrors } = await cdp.send('Page.getInstallabilityErrors');
    ok('installable', installabilityErrors.filter((e) => e.errorId !== 'in-incognito').length === 0, JSON.stringify(installabilityErrors));
    await p.evaluate(() => navigator.serviceWorker.ready);
    await p.waitForTimeout(800);
    await p.context().setOffline(true);
    await p.goto(URL);
    await p.click('.face');
    await p.waitForTimeout(500);
    ok('works offline', (await p.locator('.ray.now').count()) === 1 && (await p.evaluate(() => document.fonts.check('20px Modak'))));
    const files = await p.evaluate(async () => (await (await caches.open('sunstomp-1')).keys()).map((r) => r.url.split('/').pop()));
    ok('mp3 encoder cached', files.some((f) => f.startsWith('lamejs')), files.join(' '));
  })(),
]);
await b.close();
console.log(fail ? `${fail} failed` : 'all good');
process.exit(fail ? 1 : 0);
