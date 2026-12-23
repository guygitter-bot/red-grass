// משחק העיר: מחבר את העיר, המכונית, המשימות והמסך
import * as THREE from './lib/three.js';
import { buildCity, stopPoints, pickStops, pushOut, streetName, nearestRoad, groundHeight, PITCH, HALF, EDGE, LANES, ROADS } from './city.js';
import { MISSIONS, PAINTS, newMission, current, answer, result, roundOf, safeSave, buyPaint } from './mission.js';
import { createSky } from './sky.js';
import { buildWorld, createMirror } from './world.js';
import { loadAssets, createCar, createTraffic, createPerson, createCrowd, signalFor, HERO } from './cars.js';
import { createBeacons, createSparks, COLORS, LETTERS } from './beacons.js';
import { createInput } from './input.js';
import { createAudio } from './audio.js';
import { report } from '../report.js';

const $ = (id) => document.getElementById(id);
const body = document.body;
const read = (k, d) => { try { return JSON.parse(localStorage.getItem(k)) ?? d; } catch { return d; } };
const write = (k, v) => { try { localStorage.setItem(k, JSON.stringify(v)); } catch { /* מצב פרטי */ } };
const save = safeSave(read('ew-game', null));
const keep = () => write('ew-game', save);
if (read('ew-game-try', false)) { save.quality = 'auto'; keep(); write('ew-game-try', false); }
const touchy = matchMedia('(pointer: coarse)').matches || new URLSearchParams(location.search).has('touch');
body.classList.toggle('touch', touchy);

// ---- איכות ----
const shared = {
  uTime: { value: 0 }, uNight: { value: 0 }, uWet: { value: 0 }, uSunDir: { value: new THREE.Vector3(0, 1, 0) }, uSunCol: { value: new THREE.Color() },
  uMirror: { value: null }, uMirrorOn: { value: 0 }, uMirrorM: { value: new THREE.Matrix4() },
  cull: [], lite: false,
};
const LEVELS = {
  low: { ratio: 1, max: 1600, shadow: 1024, mirror: false, post: false, samples: 0, cars: 10, people: 8 },
  mid: { ratio: 2, max: 2200, shadow: 2048, mirror: false, post: true, samples: 2, cars: 14, people: 12 },
  high: { ratio: 2, max: 3840, shadow: 4096, mirror: true, post: true, samples: 4, cars: 24, people: 24 },
  '4k': { ratio: 0, max: 3840, shadow: 4096, mirror: true, post: true, samples: 4, cars: 28, people: 28 },
};
const level = () => LEVELS[save.quality === 'auto' ? (touchy ? 'mid' : 'high') : save.quality];

let renderer;
try {
  renderer = new THREE.WebGLRenderer({ canvas: $('view'), antialias: !level().post, powerPreference: 'high-performance' });
} catch {
  $('loadText').textContent = 'הדפדפן הזה לא מצליח להציג תלת־ממד. כדאי לנסות דפדפן או מכשיר אחר.';
  throw new Error('no webgl');
}
renderer.shadowMap.enabled = true;
renderer.shadowMap.type = THREE.PCFShadowMap;
renderer.toneMapping = THREE.ACESFilmicToneMapping;
const scene = new THREE.Scene();
const camera = new THREE.PerspectiveCamera(58, 1, 0.25, 4200);
const sky = createSky(renderer, scene, shared);
const mirror = createMirror(renderer, shared);
let composer = null, bloom = null, target = null, scale = 1, eco = 0;

// גימור כמו בקולנוע: ניגודיות עדינה, פינות כהות
const GRADE = {
  uniforms: { tDiffuse: { value: null } },
  vertexShader: 'varying vec2 vUv; void main(){ vUv = uv; gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.); }',
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec3 c = texture2D(tDiffuse, vUv).rgb; float l = dot(c, vec3(.2126,.7152,.0722)); c = mix(vec3(l), c, 1.07); c = mix(c, c * c * (3. - 2. * c), .22); c += vec3(-.012, .0, .022) * (1. - smoothstep(0., .45, l)); vec2 p = vUv - .5; c *= 1. - dot(p, p) * .42; gl_FragColor = vec4(c, 1.); }',
};

// מגביל נקודות מסנוורות (שמש שמשתקפת בזכוכית ובכביש) לפני הזוהר, כדי שהתמונה לא תישטף באור
const SOFT = {
  uniforms: { tDiffuse: { value: null } }, vertexShader: GRADE.vertexShader,
  fragmentShader: 'uniform sampler2D tDiffuse; varying vec2 vUv; void main(){ vec3 c = max(texture2D(tDiffuse, vUv).rgb, 0.); float m = max(c.r, max(c.g, c.b)); gl_FragColor = vec4(m > 1. ? c * (1. + (1. - exp(-(m - 1.) * .45)) * 1.9) / m : c, 1.); }',
};

// איכות שנבחרה ביד מסומנת כ"בניסיון" עד שציירה 60 תמונות. אם הדפדפן קרס באמצע – בפתיחה הבאה חוזרים לאוטומטי
let trying = 0;
function tryQuality() { trying = /high|4k/.test(save.quality) ? 60 : 0; write('ew-game-try', trying > 0); }
$('view').addEventListener('webglcontextlost', (e) => { e.preventDefault(); save.quality = /high|4k/.test(save.quality) ? 'auto' : 'low'; keep(); write('ew-game-try', false); setTimeout(() => location.reload(), 300); });

function setupQuality() {
  tryQuality();
  eco = 0;
  renderer.shadowMap.autoUpdate = true;
  const q = level();
  scale = 1;
  if (sky.sun.shadow.mapSize.x !== q.shadow) { sky.sun.shadow.mapSize.setScalar(q.shadow); sky.sun.shadow.map?.dispose(); sky.sun.shadow.map = null; }
  mirror.enabled = q.mirror;
  shared.uMirrorOn.value = 0;
  composer?.dispose(); target?.dispose(); composer = null; target = null;
  if (q.post) {
    target = new THREE.WebGLRenderTarget(4, 4, { type: THREE.HalfFloatType, samples: q.samples });
    composer = new THREE.EffectComposer(renderer, target);
    composer.addPass(new THREE.RenderPass(scene, camera));
    bloom = new THREE.UnrealBloomPass(new THREE.Vector2(4, 4), 0.32, 0.55, 1.05);
    composer.addPass(new THREE.ShaderPass(SOFT)); composer.addPass(bloom); composer.addPass(new THREE.OutputPass()); composer.addPass(new THREE.ShaderPass(GRADE));
  }
  resize();
}
function resize() {
  const w = innerWidth, h = innerHeight, q = level();
  // 4K = תמיד 3840 פיקסלים לרוחב (או לגובה, בטלפון עומד), גם אם המסך קטן יותר
  const long = Math.max(w, h);
  const ratio = (save.quality === '4k' ? 3840 / long : Math.min(q.max / long, Math.min(devicePixelRatio || 1, q.ratio))) * scale;
  camera.aspect = w / h;
  camera.updateProjectionMatrix();
  renderer.setPixelRatio(ratio);
  renderer.setSize(w, h, false);
  composer?.setPixelRatio(ratio);
  composer?.setSize(w, h);
  mirror.resize(w * ratio, h * ratio);
}
addEventListener('resize', resize);

// התאמה אוטומטית: אם התמונה מקרטעת – מורידים קצת רזולוציה; אם חלק – מחזירים
let slowT = 0, fastT = 0, ema = 1 / 60;
function adapt(dt) {
  if (save.quality !== 'auto' || document.hidden || dt > 0.25) return;
  ema += (dt - ema) * 0.05;
  slowT = ema > 1 / 40 ? slowT + dt : 0;
  fastT = ema < 1 / 56 ? fastT + dt : 0;
  if (slowT > 1.6) {
    // לפי הסדר: קצת פחות חד, בלי השתקפות, פחות חד, צללים כל פריים שני, בלי זוהר, ואז הכי מהיר
    const steps = [() => { scale = 0.85; }, () => { mirror.enabled = false; shared.uMirrorOn.value = 0; scale = 0.8; }, () => { scale = 0.65; }, () => { renderer.shadowMap.autoUpdate = false; }, () => { if (bloom) bloom.enabled = false; }, () => { scale = 0.5; }, () => { composer?.dispose(); target?.dispose(); composer = null; bloom = null; target = null; }];
    if (eco < steps.length) { steps[eco](); eco++; resize(); }
    slowT = -1; ema = 1 / 50;
  }
  if (fastT > 12 && scale < 1 && eco < 3) { scale = Math.min(1, scale + 0.08); fastT = 0; resize(); }
}

// ---- עולם ----
const city = buildCity(), points = stopPoints();
const beacons = createBeacons(scene, shared), sparks = createSparks(scene);
let world, car, traffic, crowd, hero;
// אור אמיתי מהפנסים הכי קרובים (על המכונית והאנשים)
const glow = [0, 1, 2].map(() => { const l = new THREE.PointLight('#ffb066', 0, 26, 1.6); scene.add(l); return l; });
let lampT = 0;
function lampLight(p) {
  if (lampT++ % 12) return;
  const n = shared.uNight.value, near = n > 0.3 ? shared.lamps.map((l) => ({ l, d: Math.hypot(l.x - p.x, l.z - p.z) })).sort((a, b) => a.d - b.d) : [];
  glow.forEach((g, i) => { const q = near[i]; if (!q) { g.intensity = 0; return; } g.position.set(q.l.x, 7.4, q.l.z); g.intensity = 95 * n * Math.max(0, 1 - q.d / 32); });
}
let onFoot = false, state = 'load', mission = null, busy = false, time = 0, camYaw = 0, camPos = new THREE.Vector3(), camInit = true, stepT = 0, turnToken = 0;
const audio = createAudio(save);
const input = createInput($('view'), { stick: $('stick'), knob: $('knob'), gas: $('gas'), brake: $('brake') }, tap);
const me = () => (onFoot ? hero : car);

function setState(s) { state = s; body.dataset.state = s; input.clear(); if (s === 'menu') renderMenu(); }
function setTime(t) { sky.set(t); car?.setNight(shared.uNight.value); if (bloom) bloom.strength = 0.26 + shared.uNight.value * 0.3; }

const frame = () => new Promise((r) => { setTimeout(r, 20); });
async function start() {
  const bar = (v, t) => { $('loadBar').style.width = `${v}%`; if (t) $('loadText').textContent = t; };
  await document.fonts?.load('800 40px Rubik', 'Aא').catch(() => {});
  const assets = await loadAssets((v) => bar(5 + v * 45, 'מביאים את המכונית…'));
  bar(55, 'בונים את העיר…'); await frame();
  shared.lite = level() === LEVELS.low || level() === LEVELS.mid;
  world = buildWorld(scene, shared, city);
  bar(72, 'מזמינים אנשים…'); await frame();
  car = createCar(assets, shared, PAINTS.find((p) => p.id === save.paint).color);
  scene.add(car.group);
  const q = level();
  traffic = createTraffic(assets, scene, q.cars, shared);
  crowd = createCrowd(assets, scene, q.people);
  hero = createPerson(assets, HERO);
  hero.root.visible = false;
  scene.add(hero.root);
  setupQuality();
  setTime(save.time);
  car.update(0.016, { gas: 0, brake: 0, steer: 0 }, city.buildings);
  bar(88, 'מדליקים את האורות…'); await frame();
  try { await renderer.compileAsync(scene, camera); } catch { /* ימשיך בציור הראשון */ }
  bar(100);
  setState('menu');
  last = performance.now();
  requestAnimationFrame(loop);
}

// ---- שאלות ----
function esc(s) { return String(s).replace(/[&<>"]/g, (c) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c])); }
const pic = (s) => (/^<svg/.test(s) ? s : esc(s)); // הציורים (SVG) באים רק מהמאגר שלנו
const isHe = (s) => /[֐-׿]/.test(s);

async function ask() {
  const q = current(mission), token = ++turnToken;
  if (!q) return;
  busy = true;
  const stops = pickStops(points, me(), onFoot ? hero.h : car.h, q.options.length);
  $('quest').hidden = false;
  $('qPic').innerHTML = q.pic ? pic(q.pic) : '';
  const passage = q.textClass === 'passage';
  $('qText').textContent = q.text || '';
  $('qText').className = q.textClass || '';
  $('qText').hidden = passage && touchy;
  $('qMore').hidden = !(passage && touchy);
  $('qMore').textContent = 'להציג את הטקסט';
  $('hear').hidden = !(q.hear || q.speak);
  $('qAsk').textContent = q.askEn || q.ask;
  $('qAsk').className = q.askEn ? 'en' : '';
  $('qAsk').dir = q.askEn ? 'ltr' : 'rtl';
  $('opts').innerHTML = q.options.map((o, i) => `<div class="opt" style="--c:${COLORS[i]}"><em>${LETTERS[i]}</em><span dir="${isHe(o) ? 'rtl' : 'ltr'}">${pic(o)}</span><div class="dir"><svg viewBox="0 0 20 20"><path d="M10 1 17 18 10 14 3 18z"/></svg><u style="text-decoration:none"></u></div></div>`).join('');
  $('progress').textContent = `${mission.index + 1} מתוך ${mission.questions.length}`;
  try { await beacons.show(q, stops); } catch (e) { console.error(e); } finally { if (token === turnToken) busy = false; }
  if (token !== turnToken) return;
  if (q.speak) setTimeout(() => { if (token === turnToken) audio.speak(q.speak); }, 350);
}

function hit(b) {
  if (busy) return;
  const r = answer(mission, b.option);
  if (!r) return;
  if (!r.ok) {
    beacons.drop(b);
    $('opts').children[b.i]?.classList.add('dead');
    audio.play('bad');
    toast('לא זה, מנסים שוב', '', 'bad', 1500);
    return;
  }
  busy = true;
  const token = turnToken;
  save.money += r.earned; keep();
  $('money').textContent = save.money.toLocaleString('en');
  audio.play('good');
  sparks.burst(b.x, 1.2, b.z, COLORS[b.i], 110, 11); sparks.burst(b.x, 1.2, b.z, '#ffd76a', 70, 14);
  for (const o of beacons.list) beacons.drop(o);
  toast(`+$${r.earned}`, r.q.reveal ? `${r.q.reveal}` : mission.combo > 2 ? `${mission.combo} ברצף!` : '', 'ok', 1600);
  const say = r.q.style?.startsWith('en') ? r.q.answer : r.q.hear || r.q.text;
  if (say && r.q.textClass !== 'passage') setTimeout(() => audio.speak(say), 350);
  setTimeout(() => { if (token !== turnToken || !mission) return; if (r.done) finish(); else ask(); }, 1900);
}

// משימה שעוזבים באמצע נשלחת לניהול. אם חוזרים וממשיכים – השליחה הבאה מחליפה את הקודמת (אותו run)
function saveStopped() {
  const r = mission && roundOf(mission);
  if (!r || mission.sent === r.total) return;
  mission.sent = r.total;
  report(r);
}

function begin(id) {
  saveStopped();
  turnToken++;
  mission = newMission(id, { learned: read('ew2-learned', {}) || {} });
  if (!mission) return;
  audio.init();
  setState('play');
  toast(mission.info.title, mission.info.note, '', 1800);
  ask();
}

function finish() {
  const r = result(mission), title = mission.info.title;
  turnToken++;
  beacons.clear();
  save.money += r.bonus;
  save.best[mission.id] = Math.max(save.best[mission.id] || 0, r.percent);
  keep();
  const best = read('ew-best', {}) || {};
  if (!(best['j2-game'] >= r.percent)) write('ew-best', { ...best, 'j2-game': r.percent });
  report(roundOf(mission));
  $('endTitle').textContent = title;
  $('endPct').textContent = `${r.percent}%`; $('endPct').className = r.passed ? 'ok' : '';
  $('endMsg').textContent = r.passed ? `המשימה עברה! ${r.correct} מתוך ${r.total} בניסיון הראשון` : `${r.correct} מתוך ${r.total} בניסיון הראשון. צריך 80% כדי לעבור`;
  $('endCash').textContent = `+$${(mission.money + r.bonus).toLocaleString('en')}`;
  $('endWrong').innerHTML = [...new Set(r.wrong)].map((w) => `<span>${esc(w)}</span>`).join('');
  $('again').textContent = r.passed ? 'לשחק שוב' : 'לנסות שוב';
  $('again').onclick = () => begin(lastId);
  const lastId = mission.id;
  mission = null;
  $('quest').hidden = true;
  audio.play(r.passed ? 'win' : 'ui');
  setState('end');
}

let toastT = 0;
function toast(big, small, cls, ms) {
  const el = $('toast');
  el.className = `on ${cls || ''}`;
  el.innerHTML = `<bdi>${esc(big)}</bdi>${small ? `<small><bdi>${esc(small)}</bdi></small>` : ''}`;
  clearTimeout(toastT);
  toastT = setTimeout(() => { el.className = cls || ''; }, ms);
}

// ---- תפריט ----
function renderMenu() {
  $('menuMoney').textContent = save.money.toLocaleString('en');
  $('resume').hidden = !(mission || freeOn);
  $('missionList').innerHTML = [...MISSIONS].sort((a, b) => (b.id === 'exam') - (a.id === 'exam')).map((m) => {
    const b = save.best[m.id];
    return `<button class="mission ${m.id === 'exam' ? 'main' : ''}" data-id="${m.id}"><span class="ic">${m.icon}</span><b>${m.title}${b === undefined ? '' : ` <span class="best ${b >= 80 ? 'ok' : ''}">${b}%</span>`}</b><small>${m.note}</small></button>`;
  }).join('');
  $('paints').innerHTML = PAINTS.map((p) => {
    const own = save.owned.includes(p.id);
    return `<button class="paint ${save.paint === p.id ? 'on' : ''} ${!own && save.money < p.price ? 'far' : ''}" data-id="${p.id}"><i style="background:${p.color}"></i>${p.name}<small dir="ltr">${save.paint === p.id ? 'נבחר' : own ? 'שלך' : `$${p.price.toLocaleString('en')}`}</small></button>`;
  }).join('');
  for (const [id, v] of [['quality', save.quality], ['time', save.time]]) for (const b of $(id).children) b.classList.toggle('on', b.dataset.v === v);
  for (const b of $('soundSeg').children) { b.classList.toggle('on', save[b.dataset.k]); b.setAttribute('aria-pressed', save[b.dataset.k]); }
  $('qualityNote').textContent = { auto: 'התמונה מתאימה את עצמה למכשיר, כדי שהנסיעה תהיה חלקה.', low: 'למכשירים ישנים: פחות פרטים, נסיעה חלקה.', high: 'כל הפרטים, השתקפויות בכביש וצללים חדים.', '4k': '3840 פיקסלים אמיתיים. מתאים למחשב חזק; במכשיר רגיל זה יהיה איטי.' }[save.quality];
}
let freeOn = false;
$('missionList').onclick = (e) => { const b = e.target.closest('[data-id]'); if (b) begin(b.dataset.id); };
$('paints').onclick = (e) => { const b = e.target.closest('[data-id]'); if (!b) return; audio.init(); if (buyPaint(save, b.dataset.id)) { car.setPaint(PAINTS.find((p) => p.id === save.paint).color); keep(); audio.play('good'); } else audio.play('bad'); renderMenu(); };
$('quality').onclick = (e) => { const v = e.target.dataset.v; if (!v) return; save.quality = v; keep(); setupQuality(); setTime(save.time); renderMenu(); };
$('time').onclick = (e) => { const v = e.target.dataset.v; if (!v) return; save.time = v; keep(); setTime(v); renderMenu(); };
$('soundSeg').onclick = (e) => { const k = e.target.dataset.k; if (!k) return; save[k] = !save[k]; keep(); audio.init(); audio.apply(); renderMenu(); };
document.querySelector('.tabs').onclick = (e) => { const t = e.target.dataset.tab; if (!t) return; for (const b of document.querySelectorAll('.tabs button')) b.classList.toggle('on', b === e.target); for (const p of document.querySelectorAll('[data-panel]')) p.hidden = p.dataset.panel !== t; };
$('free').onclick = () => { saveStopped(); turnToken++; mission = null; freeOn = true; beacons.clear(); $('quest').hidden = true; $('progress').textContent = ''; audio.init(); setState('play'); };
$('resume').onclick = () => { audio.init(); setState('play'); };
$('toMenu').onclick = () => setState('menu');
$('pause').onclick = () => tap('pause');
$('enter').onclick = () => tap('enter');
$('horn').onclick = () => tap('horn');
$('hear').onclick = () => tap('hear');
$('qMore').onclick = () => { $('qText').hidden = !$('qText').hidden; $('qMore').textContent = $('qText').hidden ? 'להציג את הטקסט' : 'להסתיר את הטקסט'; };
addEventListener('pagehide', () => { saveStopped(); if (trying) write('ew-game-try', false); });
document.addEventListener('visibilitychange', () => { if (document.hidden) saveStopped(); if (document.hidden && state === 'play') setState('menu'); audio.pause(document.hidden); });

function tap(k) {
  if (k === 'pause') { if (state === 'play') { audio.play('ui'); setState('menu'); } else if (state === 'menu' && (mission || freeOn)) setState('play'); return; }
  if (state !== 'play') return;
  if (k === 'horn' && !onFoot) audio.play('horn');
  if (k === 'hear') { const q = current(mission); if (q) audio.speak(q.hear || q.speak); }
  if (k === 'reset') toRoad();
  if (k === 'enter') {
    if (!onFoot) {
      if (Math.abs(car.speed) > 4) { toast('קודם עוצרים', '', '', 900); return; }
      const p = { x: car.x + Math.cos(car.h) * 2, z: car.z - Math.sin(car.h) * 2 };
      pushOut(p, 0.4, city.buildings);
      hero.x = p.x; hero.z = p.z; hero.h = car.h; car.vx = car.vz = 0; onFoot = true;
    } else {
      if (Math.hypot(hero.x - car.x, hero.z - car.z) > 5) { toast('המכונית רחוקה מדי', 'היא מסומנת במפה', '', 1300); return; }
      onFoot = false;
    }
    hero.root.visible = onFoot;
    body.classList.toggle('foot', onFoot);
    camInit = true;
    audio.play('door');
  }
}
// חזרה לכביש כשנתקעים
function toRoad() {
  if (onFoot) return;
  const i = nearestRoad(car.x), j = nearestRoad(car.z);
  if (Math.abs(car.x - i * PITCH) < Math.abs(car.z - j * PITCH)) { const down = Math.cos(car.h) > 0; car.x = i * PITCH + (down ? -LANES[1] : LANES[1]); car.h = down ? 0 : Math.PI; } else { const east = Math.sin(car.h) > 0; car.z = j * PITCH + (east ? LANES[1] : -LANES[1]); car.h = east ? Math.PI / 2 : -Math.PI / 2; }
  car.x = Math.max(-EDGE, Math.min(EDGE, car.x)); car.z = Math.max(-EDGE, Math.min(EDGE, car.z));
  car.vx = car.vz = 0; car.steer = 0; camInit = true;
}

// ---- מצלמה ----
const look = new THREE.Vector3(), want = new THREE.Vector3(), lookNow = new THREE.Vector3();
function moveCamera(dt) {
  const p = me();
  if (state === 'menu' || state === 'end' || state === 'load') {
    camera.clearViewOffset();
    // סיבוב איטי סביב המכונית. במסך רחב המכונית זזה שמאלה, כי התפריט בימין
    const a = time * 0.07 + 2.3, wide = camera.aspect > 1.1 ? 1 : 0, r = 7.6;
    want.set(car.x + Math.sin(a) * r, car.y + 1.25 + Math.sin(time * 0.11) * 0.45, car.z + Math.cos(a) * r);
    pushOut(want, 0.7, city.buildings);
    camera.position.copy(want);
    look.set(car.x, car.y + (wide ? 1 : 0.1), car.z);
    const rx = Math.cos(a), rz = -Math.sin(a);
    if (state === 'menu') { look.x += rx * 2.1 * wide; look.z += rz * 2.1 * wide; }
    camera.lookAt(look);
    camera.fov = 50; camera.updateProjectionMatrix();
    camInit = true;
    return;
  }
  const L = input.look;
  L.idle += dt;
  const speed = onFoot ? 0 : Math.abs(car.speed);
  if (!input.dragging && L.idle > 1.4 && (!onFoot || hero.moving)) { const k = Math.min(1, dt * 2.2); L.yaw -= Math.atan2(Math.sin(L.yaw), Math.cos(L.yaw)) * k; L.pitch -= L.pitch * k; }
  const back = !onFoot && car.speed < -2.5 && L.idle > 1;
  const aim = p.h + (back ? Math.PI : 0);
  if (camInit) camYaw = p.h;
  if (onFoot) { if (hero.moving && L.idle > 1.4) camYaw += Math.atan2(Math.sin(aim - camYaw), Math.cos(aim - camYaw)) * Math.min(1, dt * 1.1); } else camYaw += Math.atan2(Math.sin(aim - camYaw), Math.cos(aim - camYaw)) * Math.min(1, dt * (2.4 + speed * 0.09));
  const yaw = camYaw + L.yaw, tallScreen = camera.aspect < 0.8 ? 1.35 : 1;
  const dist = (onFoot ? 4.1 : 6.3 + speed * 0.045) * tallScreen, height = (onFoot ? 2.05 : 2.15) + L.pitch * dist * 0.8 + (tallScreen > 1 ? 0.8 : 0);
  const gy = onFoot ? groundHeight(p.x, p.z) : car.y;
  look.set(p.x + Math.sin(yaw) * (onFoot ? 1.5 : 3.6), gy + (onFoot ? 1.45 : 1.05), p.z + Math.cos(yaw) * (onFoot ? 1.5 : 3.6));
  // מתקרבים אם יש בניין מאחור
  let d = dist;
  for (let k = 0.3; k <= 1.001; k += 0.1) { const t = { x: p.x - Math.sin(yaw) * dist * k, z: p.z - Math.cos(yaw) * dist * k }; if (pushOut(t, 0.45, city.buildings)) { d = dist * Math.max(0.3, k - 0.1); break; } }
  want.set(p.x - Math.sin(yaw) * d, Math.max(gy + 0.5, gy + height), p.z - Math.cos(yaw) * d);
  if (camInit) { camPos.copy(want); lookNow.copy(look); camInit = false; }
  camPos.copy(want);
  lookNow.lerp(look, Math.min(1, dt * 14));
  camera.position.copy(camPos);
  if (speed > 20) { const s = (speed - 20) * 0.0011; camera.position.x += Math.sin(time * 41) * s; camera.position.y += Math.sin(time * 53) * s; }
  camera.lookAt(lookNow);
  const fov = (onFoot ? 56 : 56 + speed * 0.5) * (tallScreen > 1 ? 1.12 : 1);
  camera.fov += (fov - camera.fov) * Math.min(1, dt * 4);
  // מורידים את האופק מעט, כדי שלוח השאלה לא יסתיר את התשובות שבעיר
  const shift = mission ? (innerHeight < 520 ? 0.13 : camera.aspect < 0.8 ? 0.07 : 0.06) : 0;
  camera.setViewOffset(innerWidth, innerHeight, 0, -shift * innerHeight, innerWidth, innerHeight);
}

// ---- מפה ----
const mapC = $('map').getContext('2d');
function drawMap() {
  const c = mapC, R = 180, p = me(), z = 1.15, yaw = camYaw + input.look.yaw;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.fillStyle = '#1b2230'; c.fillRect(0, 0, 360, 360);
  c.save(); c.translate(R, R * 1.25); c.rotate(Math.PI + yaw); c.scale(z, z); c.translate(-p.x, -p.z);
  c.fillStyle = '#c9ad7c'; c.fillRect(-EDGE - 80, -700, 70, 1400); c.fillStyle = '#17627f'; c.fillRect(-1400, -900, 1400 - EDGE - 62, 1800);
  c.fillStyle = '#2f3a4c'; for (const b of city.buildings) if (Math.abs(b.x - p.x) < 230 && Math.abs(b.z - p.z) < 230) c.fillRect(b.x - b.w / 2, b.z - b.d / 2, b.w, b.d);
  c.fillStyle = '#2f6b3b'; for (const k of city.parks) c.fillRect(k.x - 31, k.z - 31, 62, 62);
  c.fillStyle = '#8b94a5'; for (const i of ROADS) { c.fillRect(i * PITCH - HALF, -EDGE - HALF, HALF * 2, (EDGE + HALF) * 2); c.fillRect(-EDGE - HALF, i * PITCH - HALF, (EDGE + HALF) * 2, HALF * 2); }
  if (onFoot) { c.fillStyle = '#fff'; c.fillRect(car.x - 5, car.z - 5, 10, 10); }
  c.restore();
  c.font = '900 24px Rubik, sans-serif'; c.textAlign = 'center'; c.textBaseline = 'middle';
  for (const b of beacons.list) {
    if (b.dead) continue;
    const dx = (b.x - p.x) * z, dz = (b.z - p.z) * z, a = Math.PI + yaw;
    let x = dx * Math.cos(a) - dz * Math.sin(a), y = dx * Math.sin(a) + dz * Math.cos(a) + R * 0.25;
    const l = Math.hypot(x, y); if (l > 152) { x *= 152 / l; y *= 152 / l; }
    c.fillStyle = COLORS[b.i]; c.beginPath(); c.arc(R + x, R + y, 20, 0, 7); c.fill(); c.lineWidth = 3; c.strokeStyle = '#0c1018'; c.stroke(); c.fillStyle = '#0c1018'; c.fillText(LETTERS[b.i], R + x, R + y + 2);
  }
  c.save(); c.translate(R, R * 1.25); c.rotate(-(p.h - yaw)); c.fillStyle = '#fff'; c.strokeStyle = '#0c1018'; c.lineWidth = 4; c.beginPath(); c.moveTo(0, -17); c.lineTo(13, 14); c.lineTo(0, 7); c.lineTo(-13, 14); c.closePath(); c.stroke(); c.fill(); c.restore();
}
let hudT = 0;
function drawHud(dt) {
  hudT -= dt;
  if (hudT > 0) return;
  hudT = 0.05;
  drawMap();
  $('speed').firstElementChild.textContent = Math.round(Math.abs(car.speed) * 3.6);
  const p = me();
  $('street').textContent = streetName(p.x, p.z);
  $('money').textContent = save.money.toLocaleString('en');
  const yaw = camYaw + input.look.yaw;
  for (const b of beacons.list) {
    const el = $('opts').children[b.i]?.lastElementChild;
    if (!el) continue;
    const dx = b.x - p.x, dz = b.z - p.z;
    el.firstElementChild.style.transform = `rotate(${-(Math.atan2(dx, dz) - yaw)}rad)`;
    el.lastElementChild.textContent = `${Math.round(Math.hypot(dx, dz))}m`;
  }
}

// ---- הליכה ----
function walk(dt) {
  const w = input.walk(), mag = Math.hypot(w.x, w.y);
  hero.moving = mag > 0.12;
  if (hero.moving) {
    const h = camYaw + input.look.yaw - Math.atan2(w.x, w.y), v = w.run ? 5.4 : 1.7 + mag * 0.6;
    hero.h += Math.atan2(Math.sin(h - hero.h), Math.cos(h - hero.h)) * Math.min(1, dt * 11);
    hero.x += Math.sin(hero.h) * v * dt; hero.z += Math.cos(hero.h) * v * dt;
    pushOut(hero, 0.4, city.buildings);
    for (const c of [car, ...traffic.cars]) {
      const fx = Math.sin(c.h), fz = Math.cos(c.h), dx = hero.x - c.x, dz = hero.z - c.z, a = dx * fx + dz * fz, s = dx * -fz + dz * fx;
      if (Math.abs(a) < 2.7 && Math.abs(s) < 1.45) { const k = Math.sign(s || 1) * 1.45 - s; hero.x += -fz * k; hero.z += fx * k; }
    }
    hero.play(w.run ? 'run' : 'walk', w.run ? 1.1 : v / 1.45);
    stepT -= dt * v; if (stepT < 0) { stepT = w.run ? 1.7 : 0.85; audio.play('step'); }
  } else hero.play('idle');
  hero.sync(dt);
}

let last = 0, lamps = 0;
function sim(dt) {
  time += dt;
  shared.uTime.value = time;
  const playing = state === 'play';
  const idle = { gas: 0, brake: playing ? 0 : 1, steer: 0, hand: false };
  const drive = playing && !onFoot ? input.drive() : { ...idle, brake: Math.abs(car.speed) > 0.6 && car.speed > 0 ? 1 : 0 };
  const n = Math.max(1, Math.ceil(dt / 0.017));
  let bump = 0;
  for (let k = 0; k < n; k++) { bump = Math.max(bump, car.update(dt / n, drive, city.buildings)); bump = Math.max(bump, traffic.collide(car)); }
  // ליד אנשים המכונית בולמת לבד – אף אחד לא נפגע במשחק
  for (const p of crowd.people) {
    const dx = p.x - car.x, dz = p.z - car.z, fx = Math.sin(car.h), fz = Math.cos(car.h), a = dx * fx + dz * fz, s = Math.abs(dx * -fz + dz * fx);
    if (s < 1.5 && Math.abs(a) < 3.4 && a * car.speed > 0) { car.vx *= 0.6; car.vz *= 0.6; if (Math.abs(a) < 2.9) { car.vx = car.vz = 0; p.dodge -= 3 * dt; } }
  }
  if (bump > 2.5) { audio.play('bump', Math.min(1, bump / 14)); if (bump > 5) sparks.burst(car.x + Math.sin(car.h) * 2, 0.6, car.z + Math.cos(car.h) * 2, '#ffb55a', 14, 4); if (touchy) navigator.vibrate?.(30); }
  traffic.update(dt, time, onFoot ? hero : car, onFoot ? [car, ...crowd.people] : crowd.people);
  crowd.update(dt, car, me());
  if (onFoot) walk(dt);
  for (const l of shared.trafficLights) l.m.emissiveIntensity = signalFor(time, l.axis) === 2 - l.k ? 7 : 0;
  sparks.update(dt);
  lampLight(me());
  const slow = onFoot || Math.abs(car.speed) < 3.2;
  const b = beacons.update(dt, camera, me(), slow && playing && !busy);
  if (b && playing) hit(b);
  const shore = Math.max(0, 1 - (me().x + EDGE + 30) / 90);
  audio.engine(playing && !onFoot, car.speed, drive.gas, car.slip, Math.min(1, shore));
}
const dirV = new THREE.Vector3();
function draw() {
  camera.getWorldDirection(dirV);
  sky.follow(camera.position, dirV);
  camera.updateMatrixWorld();
  if (!renderer.shadowMap.autoUpdate) renderer.shadowMap.needsUpdate = lamps % 2 === 0;
  for (const q of shared.cull) q.m.visible = Math.hypot(q.c.x - camera.position.x, q.c.z - camera.position.z) < q.d;
  mirror.render(scene, camera, world.road);
  if (composer) composer.render(); else renderer.render(scene, camera);
}
function loop(now) {
  requestAnimationFrame(loop);
  const raw = (now - last) / 1000;
  last = now;
  const dt = Math.min(0.05, Math.max(0.001, raw));
  sim(dt); moveCamera(dt);
  if (state === 'play') { drawHud(dt); adapt(raw); }
  draw();
  lamps++;
  if (trying > 0 && --trying === 0) write('ew-game-try', false);
}

// לבדיקות אוטומטיות בלבד (?debug)
if (new URLSearchParams(location.search).has('debug')) window.game = { scene, get car() { return car; }, get hero() { return hero; }, get mission() { return mission; }, get frames() { return lamps; }, get traffic() { return traffic; }, get crowd() { return crowd; }, renderer, beacons, save, sim, moveCamera, draw, setTime, tap, begin, input, city, camera, setCam: () => { camInit = true; } };
start().catch((e) => { console.error(e); $('loadText').textContent = 'משהו השתבש בטעינה. כדאי לרענן את הדף.'; });
