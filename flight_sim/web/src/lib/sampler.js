// נגן הקלטות משותף לכל הסימולטורים: לופים שמשנים להם עוצמה וקצב, וקולות חד־פעמיים.
// הכול נטען ברקע מ-public/snd (נאפה ב-tools/bake_sounds.py)

const BASE = import.meta.env.BASE_URL || './';
/** ההקלטה מתחילה אחרי PAD, כדי שהשקט שה-mp3 מוסיף בהתחלה לא יישמע בחיבור */
const PAD = 0.2;

/** loops = { שם: אורך בשניות }, shots = [שמות], mono = לופים שמתנגנים פעם אחת מהאמצע ולא רחב */
export function sampler(a, out, { loops, shots: names, mono = [] }) {
  const stop = new AbortController();
  const real = {};
  const shots = {};
  const pan = (v) => {
    if (!a.createStereoPanner) return a.createGain();
    const p = a.createStereoPanner();
    p.pan.value = v;
    return p;
  };
  const loop = (name, data) => {
    const g = a.createGain();
    g.gain.value = 0;
    g.connect(out);
    const len = loops[name];
    // אותה הקלטה פעמיים, מוסטת בזמן, מימין ומשמאל: נשמע רחב
    const src = (mono.includes(name) ? [0] : [-0.65, 0.65]).map((side, i) => {
      const s = a.createBufferSource();
      s.buffer = data;
      s.loop = true;
      s.loopStart = PAD;
      s.loopEnd = PAD + len;
      s.connect(pan(side)).connect(g);
      s.start(0, PAD + ((i * 0.43 + Math.random() * 0.1) % 1) * len);
      return s;
    });
    real[name] = { g, src };
  };
  for (const name of [...Object.keys(loops), ...names]) {
    fetch(`${BASE}snd/${name}.mp3`, { signal: stop.signal }).then((r) => (r.ok ? r.arrayBuffer() : Promise.reject(new Error(name))))
      .then((d) => new Promise((ok, no) => {
        a.decodeAudioData(d, ok, no);
      }))
      .then((data) => {
        if (stop.signal.aborted) return;
        if (loops[name]) loop(name, data);
        else shots[name] = data;
      })
      .catch(() => {}); // אין רשת? נשארים עם הקול המסונתז
  }
  return {
    real,
    shots,
    /** הקלטה אחת. far = מרחק 0..1: חלש יותר ועמום יותר. מחזיר false אם היא עוד לא נטענה */
    shot(name, vol, { side = 0, far = 0, rate = 1, wait = 0 } = {}) {
      if (!shots[name]) return false;
      const s = a.createBufferSource();
      s.buffer = shots[name];
      s.playbackRate.value = rate;
      const b = a.createBiquadFilter();
      b.type = 'lowpass';
      b.frequency.value = 14000 * (1 - far) ** 2 + 1400;
      const g = a.createGain();
      g.gain.value = vol * (1 - 0.8 * far);
      s.connect(b).connect(g).connect(pan(side)).connect(out);
      s.start(a.currentTime + wait);
      return true;
    },
    quit() {
      stop.abort();
    },
  };
}
