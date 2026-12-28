// הקלטות אמיתיות של מכונות מכניות, מטבעות ופעמונים (CC0). המקורות: casino/tools/bake_sounds.py
const NAMES = ['pull', 'reel', 'stop', 'ding', 'bell', 'score', 'bonus', 'coin', 'coins', 'cash', 'fanfare', 'chimes', 'click'];
const buffers = {};
let ctx = null;
let master = null;
let on = true;
let reel = null;

export function setSound(value) {
  on = value;
  if (master) master.gain.value = on ? 0.8 : 0;
}

async function load(name) {
  try {
    const res = await fetch(`snd/${name}.mp3`);
    buffers[name] = await ctx.decodeAudioData(await res.arrayBuffer());
  } catch {
    // קול שלא נטען פשוט לא יישמע
  }
}

// חייב להיקרא מתוך לחיצה, אחרת הטלפון חוסם את הקול
export function wakeSound() {
  try {
    if (!ctx) {
      ctx = new AudioContext();
      master = ctx.createGain();
      master.gain.value = on ? 0.8 : 0;
      master.connect(ctx.destination);
      NAMES.forEach(load);
    }
    if (ctx.state === 'suspended') ctx.resume();
  } catch {
    // אין תמיכה בקול – משחקים בשקט
  }
}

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

export const sounds = {
  click: () => play('click', { vol: 0.6 }),
  spin: () => {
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
    fade(reel);
    reel = null;
  },
  scatter: (n) => play('ding', { vol: 0.9, rate: 0.9 + n * 0.14 }),
  win: (size) => {
    play('score', { vol: 0.75 });
    if (size >= 3) play('coins', { vol: 0.6, at: 0.25 });
  },
  // זכייה גדולה: פעמון ארוך, כלי נשיפה ומטבעות, עד שעוצרים
  big: () => {
    const all = [play('bell', { vol: 0.8 }), play('fanfare', { vol: 0.7, at: 0.15 }), play('bonus', { vol: 0.6, at: 1.5 }), play('coins', { vol: 0.8, at: 0.7, loop: true })];
    return () => all.forEach((s) => fade(s, 0.4));
  },
  bonus: () => {
    play('bell', { vol: 0.7 });
    play('chimes', { vol: 0.8, at: 0.5 });
    play('bonus', { vol: 0.6, at: 1 });
  },
  cash: () => play('cash', { vol: 0.8 }),
};
