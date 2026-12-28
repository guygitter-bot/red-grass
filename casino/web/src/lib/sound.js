// כל הצלילים מסונתזים כאן (WebAudio) – בלי קבצים ובלי הקלטות של אחרים
let ctx = null;
let on = true;

export function setSound(value) {
  on = value;
}

// חייב להיקרא מתוך לחיצה, אחרת הטלפון חוסם את הקול
export function wakeSound() {
  try {
    ctx ??= new AudioContext();
    if (ctx.state === 'suspended') ctx.resume();
  } catch {
    // אין תמיכה בקול – משחקים בשקט
  }
}

function tone(freq, { at = 0, len = 0.2, type = 'sine', vol = 0.12, to = freq } = {}) {
  if (!on || !ctx) return;
  const t = ctx.currentTime + at;
  const osc = ctx.createOscillator();
  const gain = ctx.createGain();
  osc.type = type;
  osc.frequency.setValueAtTime(freq, t);
  osc.frequency.exponentialRampToValueAtTime(to, t + len);
  gain.gain.setValueAtTime(0.0001, t);
  gain.gain.exponentialRampToValueAtTime(vol, t + 0.012);
  gain.gain.exponentialRampToValueAtTime(0.0001, t + len);
  osc.connect(gain).connect(ctx.destination);
  osc.start(t);
  osc.stop(t + len + 0.03);
}

// סולם מזרחי (חיג'אז) – נותן את האווירה
const SCALE = [293.7, 311.1, 370, 392, 440, 466.2, 523.3, 587.3, 622.3, 740, 784, 880];

export const sounds = {
  click: () => tone(520, { len: 0.06, type: 'triangle', vol: 0.06 }),
  spin: () => tone(140, { len: 0.35, type: 'triangle', to: 320, vol: 0.08 }),
  stop: (reel) => {
    tone(130 - reel * 6, { len: 0.12, type: 'triangle', to: 60, vol: 0.22 });
    tone(900, { len: 0.03, type: 'square', vol: 0.02 });
  },
  moon: (n) => tone(SCALE[Math.min(11, 3 + n * 2)], { len: 0.8, vol: 0.14 }),
  // ככל שהזכייה גדולה יותר – המנגינה ארוכה יותר
  win: (size) => {
    const notes = Math.min(SCALE.length, 3 + Math.floor(size));
    for (let i = 0; i < notes; i += 1) tone(SCALE[i], { at: i * 0.075, len: 0.35, type: 'triangle', vol: 0.11 });
  },
  bonus: () => {
    [0, 2, 4, 7, 6, 7, 9, 11].forEach((n, i) => {
      tone(SCALE[n], { at: i * 0.13, len: 0.6, type: 'triangle', vol: 0.12 });
      tone(SCALE[n] / 2, { at: i * 0.13, len: 0.7, vol: 0.08 });
    });
  },
};
