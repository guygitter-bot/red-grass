// הקלטות אמיתיות של מכונות, מטבעות ופעמונים (CC0), ומתחתיהן מוזיקה ורעש של אולם. המקורות: casino/tools/bake_sounds.py, bake_ambience.py
const NAMES = ['pull', 'reel', 'stop', 'ding', 'bell', 'score', 'bonus', 'coin', 'coins', 'cash', 'fanfare', 'chimes', 'click', 'chime', 'payout', 'roll'];
// הרקע שקט בהרבה מהאפקטים. PAD: חצי שנייה חוזרת בכל צד של הקובץ, כדי שהלופ לא יישמע
const BEDS = { music: 0.42, floor: 0.5 };
const PAD = 0.5;
// הפעמונית מכוונת לרה, כמו המוזיקה, ומנגנת רק צלילים שמתאימים לה בכל רגע (רה, סול, לה)
const TUNE = 1174.66 / 1053.6;
const SCALE = [-12, -7, -5, 0, 5, 7, 12, 17, 19, 24];
const buffers = {};
const beds = {};
let ctx = null;
let master = null;
let on = true;
let musicOn = true;
let ducks = 0;
let reel = null;
let roll = null;
let counting = [];

export function setSound(value) {
  on = value;
  if (master) master.gain.value = on ? 0.8 : 0;
}

export function setMusic(value) {
  musicOn = value;
  if (ctx) bed('music');
}

async function load(name) {
  try {
    const res = await fetch(`snd/${name}.mp3`);
    buffers[name] = await ctx.decodeAudioData(await res.arrayBuffer());
  } catch {
    // קול שלא נטען פשוט לא יישמע
  }
}

const bedLevel = (name) => (name === 'music' && !musicOn ? 0 : BEDS[name] * (ducks ? 0.3 : 1));

// מוזיקה או רעש רקע: מתחיל פעם אחת, ואז רק העוצמה משתנה
async function bed(name) {
  if (beds[name]) {
    beds[name].gain.setTargetAtTime(bedLevel(name), ctx.currentTime, 0.25);
    return;
  }
  if (!bedLevel(name)) return;
  const gain = ctx.createGain();
  beds[name] = gain;
  gain.gain.value = 0;
  gain.connect(master);
  await load(name);
  if (!buffers[name]) {
    delete beds[name]; // ננסה שוב בלחיצה הבאה
    return;
  }
  const node = ctx.createBufferSource();
  node.buffer = buffers[name];
  node.loop = true;
  node.loopStart = PAD;
  node.loopEnd = node.buffer.duration - PAD;
  node.connect(gain);
  node.start(0, PAD);
  gain.gain.setTargetAtTime(bedLevel(name), ctx.currentTime, 0.8);
}

// מנמיך את הרקע בזמן חגיגה. מחזיר פונקציה שמחזירה אותו.
function duck() {
  if (!ctx) return () => {};
  let done = false;
  const refresh = () => Object.keys(beds).forEach(bed);
  ducks += 1;
  refresh();
  return () => {
    if (done) return;
    done = true;
    ducks -= 1;
    refresh();
  };
}

// חייב להיקרא מתוך לחיצה, אחרת הטלפון חוסם את הקול
export function wakeSound() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = on ? 0.8 : 0;
      // מונע צרימה כשהרבה צלילים נופלים יחד
      const limit = ctx.createDynamicsCompressor();
      limit.threshold.value = -9;
      limit.ratio.value = 8;
      limit.attack.value = 0.003;
      master.connect(limit).connect(ctx.destination);
      NAMES.forEach(load);
    }
    if (ctx.state !== 'running') ctx.resume();
    Object.keys(BEDS).forEach((name) => { if (!beds[name]) bed(name); });
  } catch {
    // אין תמיכה בקול – משחקים בשקט
  }
}

// כשעוברים לאפליקציה אחרת הכול משתתק, וחוזר כשחוזרים
document.addEventListener('visibilitychange', () => {
  if (!ctx) return;
  if (document.hidden) ctx.suspend();
  else ctx.resume();
});

function play(name, { vol = 1, rate = 1, at = 0, loop = false } = {}) {
  if (!ctx || !buffers[name]) return null;
  const node = ctx.createBufferSource();
  const gain = ctx.createGain();
  node.buffer = buffers[name];
  node.playbackRate.value = rate;
  gain.gain.value = vol;
  if (loop) {
    node.loop = true;
    node.loopStart = 0.1;
    node.loopEnd = buffers[name].duration - 0.2;
  }
  node.connect(gain).connect(master);
  node.start(ctx.currentTime + at, loop ? 0.1 : 0);
  return { node, gain };
}

function fade(sound, len = 0.12) {
  if (!sound) return;
  sound.gain.gain.setTargetAtTime(0, ctx.currentTime, len / 3);
  sound.node.stop(ctx.currentTime + len);
}

const note = (step, opts) => play('chime', { ...opts, rate: TUNE * 2 ** (SCALE[Math.max(0, Math.min(SCALE.length - 1, step))] / 12) });

function stopCount() {
  counting.forEach((s) => fade(s, 0.06));
  counting = [];
}

export const sounds = {
  click: () => play('click', { vol: 0.6 }),
  spin: () => {
    stopCount();
    play('pull', { vol: 0.8 });
    fade(reel);
    reel = play('reel', { vol: 0.45, rate: 1.9, loop: true });
  },
  // הגלגלים נעצרים אחד אחד, והנקישות נחלשות
  stop: (r, last) => {
    play('stop', { vol: 0.9, rate: 1 - r * 0.03 });
    if (last) {
      fade(reel);
      reel = null;
    } else if (reel) reel.gain.gain.value = 0.45 - r * 0.07;
  },
  quiet: () => {
    stopCount();
    fade(reel);
    fade(roll);
    reel = null;
    roll = null;
  },
  // רצף חי: כל גלגל שממשיך אותו מנגן צליל גבוה וחזק יותר
  run: (length, at = 0) => {
    note(length + 1, { vol: 0.3 + length * 0.13, at });
    if (length >= 3) play('ding', { vol: 0.12 * length, rate: 0.9 + length * 0.12, at });
  },
  // גלגול מתח בזמן שמחכים לחרפושית הבאה
  tense: (going) => {
    fade(roll, 0.25);
    roll = going ? play('roll', { vol: 0.55 }) : null;
  },
  scatter: (n) => play('ding', { vol: 0.9, rate: 0.9 + n * 0.14 }),
  // זכייה: פעמוני ניקוד, ומעליהם ספירה שמטפסת כל עוד המספר רץ. רצף זכיות מתחיל גבוה יותר.
  win: (size, ms, streak = 1) => {
    stopCount();
    const lift = Math.min(3, streak - 1);
    const ticks = Math.max(3, Math.round(ms / 85));
    counting = [play('score', { vol: 0.55, rate: 1 + lift * 0.06 })];
    for (let i = 0; i < ticks; i += 1) counting.push(note(lift + 1 + Math.floor((i / ticks) * 5) + (i % 2), { vol: 0.34, at: (i * ms) / ticks / 1000 }));
    [4, 6].forEach((step) => counting.push(note(step + lift, { vol: 0.6, at: ms / 1000 })));
    if (size >= 3 || streak >= 3) counting.push(play('payout', { vol: 0.5, at: 0.15 }));
    else counting.push(play('coin', { vol: 0.6, at: ms / 1000 }));
    counting = counting.filter(Boolean);
  },
  // זכייה גדולה: פעמון ארוך, כלי נשיפה ומטבעות, עד שעוצרים
  big: () => {
    stopCount();
    const unduck = duck();
    const all = [play('payout', { vol: 0.7 }), play('bell', { vol: 0.8 }), play('fanfare', { vol: 0.7, at: 0.15 }), play('bonus', { vol: 0.6, at: 1.5 }), play('coins', { vol: 0.8, at: 0.7, loop: true })];
    return () => {
      unduck();
      all.forEach((s) => fade(s, 0.4));
    };
  },
  bonus: () => {
    setTimeout(duck(), 5000);
    play('bell', { vol: 0.7 });
    play('chimes', { vol: 0.8, at: 0.5 });
    play('bonus', { vol: 0.6, at: 1 });
  },
  cash: () => play('cash', { vol: 0.8 }),
};
