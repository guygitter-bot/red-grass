// מבנה הטראק: פונקציות טהורות בלבד (בלי צליל ובלי מסך), כדי שיהיה אפשר לבדוק אותן

// kind: 'hit' = גובה הקרן הוא עוצמה, 'note' = גובה הקרן הוא גובה הצליל
export const TRACKS = [
  { id: 'kick', name: 'Kick', kind: 'hit', color: '#ff5a3c', presets: ['Stomper', 'Velvet', 'Tin Drum', 'Quarry', 'Heartbeat'] },
  { id: 'bass', name: 'Bass', kind: 'note', color: '#ffa630', presets: ['Night Train', 'Rubber', 'Warm Floor', 'Bulldog', 'Wide Load'] },
  { id: 'hats', name: 'Hats', kind: 'hit', color: '#ffe06b', presets: ['Sizzle', 'Pepper', 'Long Grass', 'Coins', 'Shaker'] },
  { id: 'clap', name: 'Clap', kind: 'hit', color: '#ffa3bd', presets: ['Big Hands', 'Snappy', 'Snare', 'Canyon', 'Finger'] },
  { id: 'perc', name: 'Perc', kind: 'note', color: '#d8a06a', presets: ['Tabla', 'Conga', 'Woodblock', 'Bottle', 'Temple Bell'] },
  { id: 'acid', name: 'Acid', kind: 'note', color: '#c3e04a', presets: ['Lemon Juice', 'Hollow', 'Slippery', 'Angry Wasp', 'Whisper'] },
  { id: 'lead', name: 'Lead', kind: 'note', color: '#7ec8ff', presets: ['Skylight', 'Glass', 'Beach Flute', 'Sitar', 'Laser Harp'] },
  { id: 'pad', name: 'Pad', kind: 'note', color: '#cdb6ff', presets: ['Sea Mist', 'Choir Hall', 'Honey', 'Aurora', 'Chopper'] },
  { id: 'zap', name: 'Zap', kind: 'note', color: '#7fe3c4', presets: ['Pew', 'Bubbles', 'Cricket', 'Boomerang', 'Radio'] },
  { id: 'voice', name: 'Voice', kind: 'note', color: '#fff3d6', presets: ['Aah', 'Ooh', 'Robot', 'Monk', 'Yours'] },
];
export const VOICE = 9;
export const MIC_PRESET = 4;
export const STEPS = 16;
export const MAX_LEVEL = 8;

export const MOODS = [
  { name: 'Goa', scale: [0, 1, 4, 5, 7, 8, 10] },
  { name: 'Night', scale: [0, 2, 3, 5, 7, 8, 10] },
  { name: 'Mystic', scale: [0, 2, 3, 5, 7, 8, 11] },
  { name: 'Drifting', scale: [0, 2, 3, 5, 7, 9, 10] },
  { name: 'Happy', scale: [0, 2, 4, 5, 7, 9, 11] },
];
// לאן ההרמוניה זזה בכל אחת מארבע התיבות (בצעדים בתוך הסולם)
export const JOURNEYS = [
  { name: 'Hypnotic', shifts: [0, 0, 0, 0] },
  { name: 'Lift', shifts: [0, 0, -2, -1] },
  { name: 'Epic', shifts: [0, -2, 2, -1] },
  { name: 'Tension', shifts: [0, 0, 0, 1] },
];
export const KEYS = ['G', 'G♯', 'A', 'A♯', 'B', 'C', 'C♯', 'D', 'D♯', 'E', 'F', 'F♯'];
export const BPM = { min: 110, max: 160 };
export const TITLE_MAX = 28;

const int = (v, min, max, fallback) => {
  const n = Math.round(Number(v));
  return v === null || v === undefined || !Number.isFinite(n) ? fallback : Math.min(max, Math.max(min, n));
};

// "8...8..." -> [8,0,0,0,8,...]
export const pat = (text) =>
  Array.from({ length: STEPS }, (_, i) => int(text.replace(/\s/g, '')[i] === '.' ? 0 : text.replace(/\s/g, '')[i], 0, MAX_LEVEL, 0));

const DEFAULT_PATTERNS = {
  kick: '8...8...8...8...', bass: '.111.111.111.111', hats: '..7...7...7...7.', clap: '....7.......7...',
  perc: '...5..3....5.3..', acid: '1.18.1.51.1.8.35', lead: '1..3..5...4..2..', pad: '1...............',
  zap: '..........6.....', voice: '1.......5.......',
};

// כל טראק עובר כאן: גם קישור מאדם זר וגם שמירה ישנה
export function safeSong(raw) {
  const s = raw && typeof raw === 'object' ? raw : {};
  return {
    title: String(typeof s.title === 'string' ? s.title : '').replace(/[\u0000-\u001f\u202a-\u202e\u2066-\u2069]/g, '').slice(0, TITLE_MAX),
    bpm: int(s.bpm, BPM.min, BPM.max, 138),
    key: int(s.key, 0, KEYS.length - 1, 2),
    mood: int(s.mood, 0, MOODS.length - 1, 0),
    journey: int(s.journey, 0, JOURNEYS.length - 1, 0),
    heat: int(s.heat, 0, 100, 70),
    squelch: int(s.squelch, 0, 100, 35),
    tracks: TRACKS.map((t, i) => {
      const r = (Array.isArray(s.tracks) && s.tracks[i]) || {};
      const steps = Array.isArray(r.steps) ? r.steps : pat(DEFAULT_PATTERNS[t.id]);
      return {
        on: r.on === true,
        preset: int(r.preset, 0, t.presets.length - 1, 0),
        vol: int(r.vol, 0, 10, 7),
        steps: Array.from({ length: STEPS }, (_, n) => int(steps[n], 0, MAX_LEVEL, 0)),
      };
    }),
  };
}

// ---- קידוד לקישור: כל הטראק בכ-130 תווים, בלי שרת ----
const FORMAT = 1;
const toB64 = (bytes) => btoa(String.fromCharCode(...bytes)).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
const fromB64 = (text) => Uint8Array.from(atob(text.replace(/-/g, '+').replace(/_/g, '/')), (c) => c.charCodeAt(0));

export function encodeSong(song) {
  const s = safeSong(song);
  const out = [FORMAT, s.bpm, s.key | (s.mood << 4), s.journey, s.heat, s.squelch];
  for (const t of s.tracks) {
    out.push((t.on ? 128 : 0) | (t.preset << 4) | t.vol);
    for (let i = 0; i < STEPS; i += 2) out.push(t.steps[i] | (t.steps[i + 1] << 4));
  }
  out.push(...new TextEncoder().encode(s.title));
  return toB64(out);
}

// מחזיר null כשהקישור שבור, כדי שהמסך יוכל להגיד את זה
export function decodeSong(text) {
  try {
    const b = fromB64(String(text));
    const head = 6;
    const size = 1 + STEPS / 2;
    if (b[0] !== FORMAT || b.length < head + size * TRACKS.length) return null;
    const tracks = TRACKS.map((_, i) => {
      const at = head + i * size;
      const steps = [];
      for (let n = 1; n < size; n++) steps.push(b[at + n] & 15, b[at + n] >> 4);
      return { on: b[at] >= 128, preset: (b[at] >> 4) & 7, vol: b[at] & 15, steps };
    });
    const title = new TextDecoder().decode(b.slice(head + size * TRACKS.length));
    return safeSong({ bpm: b[1], key: b[2] & 15, mood: b[2] >> 4, journey: b[3], heat: b[4], squelch: b[5], tracks, title });
  } catch {
    return null;
  }
}

// ---- גובה צליל: תמיד בתוך הסולם, לכן אי אפשר לזייף ----
export function noteMidi(song, level, bar, octave = 0) {
  const scale = MOODS[song.mood].scale;
  const degree = level - 1 + JOURNEYS[song.journey].shifts[bar % 4];
  const oct = Math.floor(degree / 7);
  return 31 + song.key + octave * 12 + oct * 12 + scale[degree - oct * 7];
}
export const midiHz = (m) => 440 * 2 ** ((m - 69) / 12);

// כמה צעדים הצליל נמשך: עד הצעד הדלוק הבא או סוף התיבה
export function gapAfter(steps, i) {
  for (let n = i + 1; n < STEPS; n++) if (steps[n]) return n - i;
  return STEPS - i;
}

// ---- הפתעה ----
const pick = (rnd, list) => list[Math.floor(rnd() * list.length)];

export function randomSteps(id, rnd = Math.random) {
  const fromPool = {
    kick: ['8...8...8...8...', '8...8...8...8..5', '8...8...8..58...', '8..8..8.8..8..8.'],
    bass: ['.111.111.111.111', '..1...1...1...1.', '.111.115.111.118', '..11..11..11..18', '.1.1.1.1.1.3.1.5', '1.11.11.1.11.118'],
    hats: ['..7...7...7...7.', '3373337333733373', '..7...7...7..373', '3.7.3.7.3.7.3.7.', '.373.373.373.373'],
    clap: ['....7.......7...', '....7.......7..4', '....7..4....7...', '....7.......7.57'],
    pad: ['1...............', '1.......5.......', '1.......3.......', '1.1.1.1.1.1.1.1.'],
  }[id];
  if (fromPool) return pat(pick(rnd, fromPool));
  // מנגינות: מוטיב של 8 צעדים שחוזר עם שינוי קטן, כדי שיישמע כמו רעיון ולא כמו רעש
  const density = { perc: 0.4, acid: 0.72, lead: 0.42, zap: 0.12, voice: 0.2 }[id];
  const strong = [1, 1, 3, 5, 5, 8];
  let last = pick(rnd, strong);
  const motif = Array.from({ length: 8 }, (_, i) => {
    if (rnd() > density + (i % 4 === 0 ? 0.25 : 0)) return 0;
    last = i % 4 === 0 ? pick(rnd, strong) : Math.min(8, Math.max(1, last + pick(rnd, [-2, -1, -1, 0, 1, 1, 2])));
    return last;
  });
  const steps = [...motif, ...motif];
  steps[13] = rnd() < 0.5 ? pick(rnd, strong) : steps[13];
  steps[15] = rnd() < 0.4 ? pick(rnd, [2, 4, 6, 7]) : steps[15];
  if (!steps.some(Boolean)) steps[pick(rnd, [0, 4, 8, 10])] = pick(rnd, strong);
  return steps;
}

export function randomSong(rnd = Math.random) {
  const chance = { kick: 1, bass: 1, hats: 0.95, clap: 0.7, perc: 0.5, acid: 0.65, lead: 0.55, pad: 0.6, zap: 0.4, voice: 0.3 };
  return safeSong({
    bpm: 134 + Math.floor(rnd() * 13),
    key: Math.floor(rnd() * KEYS.length),
    mood: Math.floor(rnd() * MOODS.length),
    journey: Math.floor(rnd() * JOURNEYS.length),
    heat: 45 + Math.floor(rnd() * 50),
    squelch: 10 + Math.floor(rnd() * 60),
    tracks: TRACKS.map((t) => ({
      on: rnd() < chance[t.id],
      // "Yours" תלוי בהקלטה, ולכן לא נבחר לבד
      preset: Math.floor(rnd() * (t.id === 'voice' ? MIC_PRESET : t.presets.length)),
      vol: 7,
      steps: randomSteps(t.id, rnd),
    })),
  });
}

// ---- טראקים מוכנים להתחלה ----
const make = (title, bpm, key, mood, journey, heat, squelch, tracks) =>
  safeSong({
    title, bpm, key, mood, journey, heat, squelch,
    tracks: TRACKS.map((t) => {
      const [preset, steps, on = true] = tracks[t.id] || [0, DEFAULT_PATTERNS[t.id], false];
      return { on, preset, vol: 7, steps: pat(steps) };
    }),
  });

export const STARTERS = [
  make('First Light', 138, 2, 0, 0, 72, 38, {
    kick: [0, '8...8...8...8...'], bass: [0, '.111.111.111.111'], hats: [0, '..7...7...7...7.'],
    acid: [0, '1.18.1.51.1.8.35'], clap: [0, '....7.......7...', false], pad: [0, '1...............', false],
    lead: [0, '1..3..5...4..2..', false], perc: [0, '...5..3....5.3..', false], zap: [0, '..........6.....', false],
  }),
  make('Palm Shade', 126, 5, 3, 1, 62, 20, {
    kick: [1, '8...8...8...8...'], bass: [2, '..1...1...1..1.1'], hats: [4, '3373337333733373'], clap: [4, '....7.......7...'],
    perc: [1, '..5..3.5..5..3.7'], pad: [2, '1...............'], lead: [2, '5..6..8...5.....'],
  }),
  make('Full Moon Bus', 145, 9, 0, 3, 80, 55, {
    kick: [0, '8...8...8...8...'], bass: [0, '.111.111.111.112'], hats: [1, '..7.3.7...7.3.7.'], clap: [1, '....7.......7...'],
    acid: [3, '1181215118121518'], zap: [0, '......8.......5.'], perc: [0, '5..53..5..5.3..1'],
  }),
  make('Hands Up', 138, 2, 1, 2, 92, 12, {
    kick: [0, '8...8...8...8...'], bass: [4, '..1...1...1...1.'], hats: [2, '..7...7...7...7.'], clap: [0, '....7.......7...'],
    lead: [0, '1.3.5.8.7.5.3.5.'], pad: [0, '1...............'],
  }),
  make('Incense', 132, 0, 2, 1, 58, 30, {
    kick: [4, '8...8...8...8...'], bass: [1, '.1.1.1.1.1.3.1.1'], hats: [3, '..5...5...5..355'], perc: [0, '5.35..5.35.5.3.8'],
    lead: [3, '1...5.4.3...2.1.'], voice: [3, '1...............'],
  }),
  make('Slime Pit', 142, 7, 1, 0, 66, 78, {
    kick: [3, '8...8...8...8...'], bass: [3, '..11..11..11..18'], hats: [0, '..7...7...7..373'],
    acid: [2, '1.8.1.1531.8.136'], zap: [1, '....3.....6...8.'], clap: [3, '............7...'],
  }),
  make('Good News', 140, 5, 4, 1, 88, 10, {
    kick: [0, '8...8...8...8...'], bass: [1, '..1...1...1...15'], hats: [0, '..7...7...7...7.'], clap: [1, '....7.......7.4.'],
    lead: [1, '5.5.8.5.6.5.3.2.'], pad: [3, '1...............'], voice: [0, '........5...3...'],
  }),
  make('Night Swim', 128, 9, 3, 2, 40, 45, {
    kick: [1, '8...8...8...8...'], bass: [0, '.111.111.111.111'], hats: [4, '3.5.3.5.3.5.3.5.'], pad: [4, '1.1.1.1.1.1.1.1.'],
    acid: [4, '1..5..8..5..3..2'], voice: [1, '1.......3.......'],
  }),
];
