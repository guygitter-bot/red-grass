import { WORDS } from './words.js';
import { SENTENCES } from './sentences.js';
import { report, flush, kidName, setKidName } from './report.js';
import { saidWord, percent, passed, PASS } from './match.js';
import { build, SECTIONS, MODE_TITLES, LINKS } from './exam.js';
import { buildJ2, J2_WORDS, J2_SECTIONS, J2_TITLES, J2_LINKS, J2_ME, J2_MODES } from './jet2.js';

const $ = (id) => document.getElementById(id);
const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;

// התקדמות נשמרת רק בטלפון הזה
function load(key, fallback) {
  try { return JSON.parse(localStorage.getItem(key)) ?? fallback; } catch { return fallback; }
}
function save(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)); } catch { /* מצב פרטי */ }
}

// כל מבחן – עולם נפרד: מילים, תרגולים, כוכבים ומה שנלמד. סוגי התרגול של מבחן 2 מתחילים ב-"j2-"
const TESTS = [
  {
    id: 't2', name: '📗 מבחן 26.12', sub: 'יחידה 1 (JET 2) – בית ספר, משפחה ופרטים עליי', isNew: true,
    words: J2_WORDS, wordsMode: 'j2-words', wordsTitle: 'פירוש מילים', sentMode: null, sections: J2_SECTIONS, examMode: 'j2-exam', game: 'j2-game',
    links: J2_LINKS, me: true, starsKey: 'ew2-stars', learnedKey: 'ew2-learned', modes: J2_MODES,
  },
  {
    id: 't1', name: '📘 מבחן 2.11', sub: 'אותיות, 35 מילים ומשפטים קצרים',
    words: WORDS, wordsMode: 'words', wordsTitle: 'שלב 1 – מילים', sentMode: 'sentences', sections: SECTIONS, examMode: 'exam',
    links: LINKS, me: false, starsKey: 'ew-stars', learnedKey: 'ew-learned',
    modes: ['words', 'sentences', ...SECTIONS.map((x) => x.mode), 'exam'],
  },
];
const TITLES = { ...MODE_TITLES, ...J2_TITLES };
const buildFor = (m, opts) => (m.startsWith('j2-') ? buildJ2(m, opts) : build(m, opts));
let test = TESTS[0];
let learned = load(test.learnedKey, {});
let stars = load(test.starsKey, 0);
// שלב 2 נפתח אחרי 80% במילים; התוצאה הכי טובה נשמרת לכל סוג תרגול
let best = load('ew-best', {});
let mode = 'words';
let correct = 0;
let wrong = [];
let bySection = {};
let order = [];
let index = 0;
let tries = 0;
let firstGuess = true;
let listening = null;

// סיבוב שלא הסתיים נשמר בטלפון (לכל סוג תרגול בנפרד) – גם אם יוצאים, עוברים לתרגול אחר או סוגרים את האפליקציה
let progress = load('ew-progress', {});
function saveProgress() {
  progress[mode] = { order, index, correct, wrong, bySection, firstGuess };
  save('ew-progress', progress);
}
function clearProgress(m) {
  delete progress[m];
  save('ew-progress', progress);
}
function savedRound(m) {
  const p = progress[m];
  return p && Array.isArray(p.order) && p.order.length && Number.isInteger(p.index) ? p : null;
}
// "12/35" לכפתור "ממשיכים"
function resumeText(m) {
  const p = savedRound(m);
  return p ? `${Math.min(p.index, p.order.length)}/${p.order.length}` : '';
}

// תמונה: אימוג'י, או ציור קטן משלנו (svg קבוע מתוך הקוד)
function setPic(el, pic) {
  if (String(pic || '').startsWith('<svg')) el.innerHTML = pic;
  else el.textContent = pic || '';
}

// ---- בחירת מבחן ----
function showTests() {
  stopListening();
  // שם הילד – כדי שבניהול יראו של מי התוצאות
  const name = kidName();
  $('nameCard').classList.toggle('hidden', !!name);
  $('hello').classList.toggle('hidden', !name);
  $('hello').innerHTML = '';
  if (name) {
    $('hello').append(`שלום ${name}! `);
    const change = document.createElement('button');
    change.textContent = 'זה לא אני';
    change.onclick = () => { $('nameInput').value = name; $('nameCard').classList.remove('hidden'); $('hello').classList.add('hidden'); };
    $('hello').append(change);
  }
  $('testList').innerHTML = '';
  for (const t of TESTS) {
    const b = document.createElement('button');
    b.className = `test-card${t.isNew ? ' new' : ''}`;
    const score = best[t.examMode] ? `<em>מבחן לדוגמה: ${best[t.examMode]}%${best[t.examMode] >= PASS ? ' 🎓' : ''}</em>` : '';
    b.innerHTML = `<b>${t.name}</b><small>${t.sub}</small>${score}`;
    b.onclick = () => openTest(t);
    $('testList').appendChild(b);
  }
  show('tests');
}

function openTest(t) {
  test = t;
  learned = load(test.learnedKey, {});
  stars = load(test.starsKey, 0);
  save('ew-test', t.id);
  showHome();
}

// ---- מסך הבית של מבחן ----
function showHome() {
  stopListening();
  const W = test.words;
  const wm = test.wordsMode;
  $('testTitle').textContent = test.name;
  $('testSub').textContent = test.sub;
  $('wordsTitle').textContent = test.wordsTitle;
  const n = W.filter((w) => learned[w.en]).length;
  $('count').textContent = `למדתי ${n} מתוך ${W.length} מילים`;
  $('homeStars').textContent = `⭐ ${stars}`;
  $('homeBar').style.width = `${(n / W.length) * 100}%`;
  $('start').textContent = resumeText(wm) ? `▶ ממשיכים מאיפה שעצרנו (${resumeText(wm)})` : best[wm] >= PASS ? '🎤 עוד סיבוב מילים' : '🎤 מתחילים!';
  $('wordsBest').textContent = best[wm] ? `התוצאה הכי טובה: ${best[wm]}%` : test.sentMode ? `צריך לצדוק ב-${PASS}% מהמילים כדי לעבור לשלב 2` : `קוראים כל מילה בקול ובוחרים את הפירוש. צריך ${PASS}%`;
  $('sentCard').classList.toggle('hidden', !test.sentMode);
  const open = best.words >= PASS;
  $('startSent').disabled = !open;
  $('startSent').className = open ? 'big' : 'big btn-lock';
  $('startSent').textContent = !open ? '🔒 נפתח אחרי שלב 1' : resumeText('sentences') ? `▶ ממשיכים (${resumeText('sentences')})` : '📖 למשפטים';
  $('sentNote').textContent = !open
    ? `קודם עוברים את המילים עם ${PASS}% לפחות`
    : best.sentences ? `התוצאה הכי טובה: ${best.sentences}%${best.sentences >= PASS ? ' 🏆' : ''}` : `${SENTENCES.length} משפטים קצרים – בוחרים את התרגום הנכון`;
  // תרגול לפי סעיפי המבחן
  $('sections').innerHTML = '';
  for (const s of test.sections) {
    const b = document.createElement('button');
    b.className = 'section';
    const score = best[s.mode] ? `<em class="${best[s.mode] >= PASS ? 'ok' : ''}">${best[s.mode]}%${best[s.mode] >= PASS ? ' ✓' : ''}</em>` : '';
    const going = resumeText(s.mode) ? `<em class="going">▶ באמצע: ${resumeText(s.mode)}</em>` : '';
    b.innerHTML = `<span class="icon">${s.icon}</span><b>${s.title}</b><small>${s.note}</small>${going}${score}`;
    b.onclick = () => startPlay(s.mode);
    $('sections').appendChild(b);
  }
  $('startMe').classList.toggle('hidden', !test.me);
  // משחק העיר – רק למבחן 26.12
  $('gameCard').classList.toggle('hidden', !test.game);
  $('gameBest').textContent = best[test.game] === undefined ? '' : `התוצאה הכי טובה: ${best[test.game]}%`;
  const em = test.examMode;
  $('startExam').textContent = resumeText(em) ? `▶ ממשיכים במבחן (${resumeText(em)})` : '🎓 למבחן לדוגמה';
  $('examBest').textContent = best[em] ? `התוצאה הכי טובה: ${best[em]}%${best[em] >= PASS ? ' 🎓' : ''}` : 'שאלות מכל הסעיפים, כמו במבחן האמיתי';
  // קישורים למשחקים מהמורה – באתר אחר, בלשונית חדשה
  $('links').innerHTML = '';
  test.links.forEach((url, i) => {
    const a = document.createElement('a');
    a.href = url;
    a.target = '_blank';
    a.rel = 'noopener';
    a.textContent = `🎮 משחק ${i + 1} – ${new URL(url).hostname.replace('www.', '')}`;
    $('links').appendChild(a);
  });
  $('list').innerHTML = W.map((w) =>
    `<div class="item ${learned[w.en] ? 'done' : ''}"><b class="en">${w.en}</b><span>${learned[w.en] ? '✓ ' + w.he : ''}</span></div>`
  ).join('');
  show('home');
}

function show(id) {
  for (const s of ['tests', 'home', 'play', 'result', 'me']) $(s).classList.toggle('hidden', s !== id);
  window.scrollTo(0, 0);
}

// ---- מסך התרגול ----
// אם יש סיבוב שלא הסתיים – ממשיכים ממנו; אחרת סיבוב חדש, תמיד בסדר אחר
function startPlay(m, fresh = false) {
  mode = m;
  const saved = fresh ? null : savedRound(m);
  if (saved) {
    ({ order, index, correct } = saved);
    wrong = saved.wrong || [];
    bySection = saved.bySection || {};
  } else {
    order = buildFor(mode, { learned });
    index = 0;
    correct = 0;
    wrong = [];
    bySection = {};
    saveProgress();
  }
  if (index >= order.length) { showResult(); return; }
  show('play');
  showQuestion(saved ? saved.firstGuess !== false : true);
}

// keepGuess=false: חוזרים לשאלה שכבר טעו בה – היא כבר לא נחשבת "נכון בפעם הראשונה"
function showQuestion(keepGuess = true) {
  const q = order[index];
  tries = 0;
  firstGuess = keepGuess;
  $('pos').textContent = `${index + 1} / ${order.length}`;
  $('section').textContent = q.section ? TITLES[q.section] : '';
  $('stars').textContent = `⭐ ${stars}`;
  $('word').textContent = q.text || '';
  $('word').className = `word en ${q.textClass || ''}`;
  setPic($('pic'), q.pic);
  $('hearSent').classList.toggle('hidden', !q.hear || !!q.mic);
  $('hearSent').textContent = q.speak ? '🔊 לשמוע שוב' : '🔊 להקשיב';
  $('sayMsg').textContent = '';
  $('sayMsg').className = 'msg';
  $('heard').textContent = '';
  $('skipSay').classList.toggle('hidden', !!Recognition);
  $('noMic').classList.toggle('hidden', !!Recognition);
  $('mic').classList.toggle('hidden', !Recognition);
  // רק בקריאת מילים אומרים את המילה בקול; בשאר – ישר לתשובות
  if (q.mic) {
    $('sayStep').classList.remove('hidden');
    $('chooseStep').classList.add('hidden');
  } else {
    showChoices();
  }
  if (q.speak) setTimeout(() => speak(q.speak), 300);
}

function speak(text) {
  if (!window.speechSynthesis) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.lang = 'en-US';
  u.rate = 0.8;
  speechSynthesis.speak(u);
}

function stopListening() {
  if (listening) { try { listening.abort(); } catch { /* כבר נעצר */ } }
  listening = null;
  $('mic').classList.remove('on');
  $('mic').textContent = '🎤 לחץ ותגיד את המילה';
}

function listen() {
  if (listening) { stopListening(); return; }
  const w = order[index].mic;
  const rec = new Recognition();
  rec.lang = 'en-US';
  rec.maxAlternatives = 5;
  rec.interimResults = false;
  rec.continuous = false;
  let got = false;
  listening = rec;
  $('mic').classList.add('on');
  $('mic').textContent = '👂 מקשיב...';
  $('sayMsg').textContent = '';
  $('heard').textContent = '';

  rec.onresult = (e) => {
    got = true;
    const heard = [];
    for (const r of e.results) for (const alt of r) heard.push(alt.transcript);
    $('heard').textContent = heard[0] ? `שמעתי: "${heard[0].trim()}"` : '';
    if (saidWord(heard, w)) {
      sayOk();
    } else {
      sayWrong();
    }
  };
  rec.onerror = (e) => {
    if (e.error === 'not-allowed' || e.error === 'service-not-allowed') {
      $('sayMsg').textContent = 'צריך לאשר גישה למיקרופון 🎤';
      $('sayMsg').className = 'msg bad';
      $('skipSay').classList.remove('hidden');
      got = true;
    }
  };
  rec.onend = () => {
    if (listening === rec) stopListening();
    if (!got) {
      $('sayMsg').textContent = 'לא שמעתי... נסה שוב, חזק יותר 🙂';
      $('sayMsg').className = 'msg';
    }
  };
  try { rec.start(); } catch { stopListening(); }
}

function sayOk() {
  $('sayMsg').textContent = 'יופי! קראת נכון 👏';
  $('sayMsg').className = 'msg good';
  setTimeout(showChoices, 700);
}

function sayWrong() {
  tries += 1;
  $('sayMsg').textContent = tries >= 2 ? 'כמעט! לחץ על 🔊 כדי לשמוע, ונסה שוב' : 'כמעט! נסה שוב';
  $('sayMsg').className = 'msg bad';
  // אחרי כמה ניסיונות – אפשר להמשיך בכל זאת (הזיהוי לא תמיד מושלם)
  if (tries >= 3) $('skipSay').classList.remove('hidden');
}

function showChoices() {
  stopListening();
  const q = order[index];
  $('sayStep').classList.add('hidden');
  $('chooseStep').classList.remove('hidden');
  $('ask').textContent = q.ask;
  $('ask').className = q.askEn ? 'msg en' : 'msg';
  $('chooseMsg').textContent = '';
  $('chooseMsg').className = 'msg';
  $('next').classList.add('hidden');
  const box = $('choices');
  box.innerHTML = '';
  box.className = `choices ${q.style}`;
  for (const option of q.options) {
    const b = document.createElement('button');
    b.className = `choice ${q.style}`;
    b.textContent = option;
    b.onclick = () => choose(b, option);
    box.appendChild(b);
  }
}

function choose(button, option) {
  const q = order[index];
  if (!$('next').classList.contains('hidden')) return;
  const sec = q.section || mode;
  bySection[sec] = bySection[sec] || { correct: 0, total: 0 };
  if (option === q.answer) {
    button.classList.add('good');
    if (q.reward) setPic($('pic'), q.reward);
    if (q.reveal) $('word').textContent = q.reveal;
    $('chooseMsg').textContent = firstGuess ? 'נכון! ⭐ קיבלת כוכב' : 'נכון! 👍';
    $('chooseMsg').className = 'msg good';
    if (firstGuess) {
      correct += 1;
      bySection[sec].correct += 1;
      stars += 1;
      if (q.mic) learned[q.key] = true;
      save(test.starsKey, stars);
      save(test.learnedKey, learned);
      $('stars').textContent = `⭐ ${stars}`;
    }
    bySection[sec].total += 1;
    // התשובה נשמרת מיד – גם אם יוצאים לפני "הבאה", ממשיכים מהשאלה הבאה
    index += 1;
    firstGuess = true;
    saveProgress();
    index -= 1;
    $('next').textContent = index + 1 < order.length ? 'הבאה ←' : 'סיימתי! 🎉';
    $('next').classList.remove('hidden');
  } else {
    if (firstGuess) wrong.push(q.key);
    firstGuess = false;
    button.classList.add('bad');
    button.disabled = true;
    saveProgress();
    $('chooseMsg').textContent = 'לא נכון, נסה שוב';
    $('chooseMsg').className = 'msg bad';
  }
}

function next() {
  index += 1;
  if (index >= order.length) showResult();
  else showQuestion();
}

// סוף סיבוב: 80% ומעלה – עוברים; פחות – עוד פעם מההתחלה בסדר חדש
function showResult() {
  const total = order.length;
  const p = percent(correct, total);
  const ok = passed(correct, total);
  best[mode] = Math.max(best[mode] || 0, p);
  save('ew-best', best);
  clearProgress(mode);
  report({ mode, correct, total, wrong, at: Date.now() });
  $('resScore').textContent = `צדקת ב-${correct} מתוך ${total} (${p}%)`;
  // במבחן לדוגמה: איך הלך בכל סעיף
  $('resList').innerHTML = mode !== test.examMode ? '' : Object.entries(bySection).map(([m, s]) =>
    `<div class="item ${passed(s.correct, s.total) ? 'done' : 'weak'}"><span>${TITLES[m]}</span><b>${s.correct}/${s.total}</b></div>`
  ).join('');
  $('resGo').onclick = () => startPlay(mode, true);
  if (ok && mode === 'words') {
    $('resPic').textContent = '🎉';
    $('resMsg').textContent = 'כל הכבוד! עברת לשלב 2 – משפטים';
    $('resGo').textContent = '📖 לשלב המשפטים';
    $('resGo').onclick = () => startPlay('sentences', true);
  } else if (ok && mode === test.examMode) {
    $('resPic').textContent = '🎓';
    $('resMsg').textContent = 'מעולה! אתה מוכן למבחן';
    $('resGo').textContent = '🔁 עוד מבחן לדוגמה';
  } else if (ok) {
    $('resPic').textContent = '🏆';
    $('resMsg').textContent = `כל הכבוד! עברת את "${TITLES[mode]}"`;
    $('resGo').textContent = '🔁 עוד סיבוב';
  } else {
    $('resPic').textContent = '💪';
    $('resMsg').textContent = `צריך ${PASS}% כדי לעבור. עוד פעם מההתחלה – אתה יכול!`;
    $('resGo').textContent = '🔁 עוד פעם';
  }
  $('resMsg').className = ok ? 'msg good' : 'msg';
  show('result');
}

$('nameSave').onclick = () => {
  const name = $('nameInput').value.trim();
  if (!name) { $('nameInput').focus(); return; }
  setKidName(name);
  showTests();
};
$('nameInput').onkeydown = (e) => { if (e.key === 'Enter') $('nameSave').click(); };
$('start').onclick = () => startPlay(test.wordsMode);
$('startSent').onclick = () => startPlay('sentences');
$('startExam').onclick = () => startPlay(test.examMode);
$('toTests').onclick = showTests;
$('startMe').onclick = showMe;
$('meBack').onclick = showHome;
$('meCheck').onclick = checkMe;
$('meHear').onclick = () => speak($('meDone').textContent);
$('resHome').onclick = showHome;
$('hearSent').onclick = () => speak(order[index].hear);
$('back').onclick = showHome;
$('mic').onclick = listen;
$('hear').onclick = () => speak(order[index].text);
$('skipSay').onclick = showChoices;
$('next').onclick = next;
// מאפס רק את המבחן הזה
$('reset').onclick = () => {
  if (!confirm('למחוק את ההתקדמות במבחן הזה ולהתחיל מההתחלה?')) return;
  learned = {};
  stars = 0;
  for (const m of test.modes) { delete best[m]; delete progress[m]; }
  save('ew-progress', progress);
  save('ew-best', best);
  save(test.learnedKey, learned);
  save(test.starsKey, stars);
  showHome();
};

// ---- להשלים על עצמי (סעיף 8): נשמר רק בטלפון ולא נשלח לשרת, בלי ציון ----
function showMe() {
  const saved = load('ew2-me', {});
  $('meForm').innerHTML = '';
  for (const f of J2_ME) {
    const label = document.createElement('label');
    const input = document.createElement('input');
    input.id = `me-${f.id}`;
    input.value = saved[f.id] || '';
    input.autocomplete = 'off';
    input.spellcheck = false;
    if (f.id === 'grade' || f.id === 'brothers' || f.id === 'sisters') input.className = 'num';
    label.append(f.before, input, f.after);
    $('meForm').appendChild(label);
  }
  $('meMsg').textContent = '';
  $('meDone').classList.add('hidden');
  $('meHear').classList.add('hidden');
  show('me');
}

function checkMe() {
  const values = {};
  let missing = 0;
  for (const f of J2_ME) {
    const input = $(`me-${f.id}`);
    values[f.id] = input.value.trim();
    input.classList.toggle('missing', !values[f.id]);
    if (!values[f.id]) missing += 1;
  }
  save('ew2-me', values);
  if (missing) {
    $('meMsg').textContent = 'חסר עוד מקום להשלים 🙂';
    $('meMsg').className = 'msg bad';
    return;
  }
  const v = values;
  $('meDone').textContent = `My name is ${v.name}.\nI live in ${v.live}.\nI go to ${v.school} School.\nI am in grade ${v.grade}.\nI have ${v.brothers} brother(s) and ${v.sisters} sister(s).`;
  $('meDone').classList.remove('hidden');
  $('meHear').classList.remove('hidden');
  $('meMsg').textContent = 'כל הכבוד! ⭐ עכשיו תקרא את זה בקול';
  $('meMsg').className = 'msg good';
}

showTests();
flush();
