// הנגן החי: שעון, תור של אירועים למסך, דרופ, הקלטה
import { applySong, buildGraph, playDrop, playStep, stepSeconds } from './engine.js';
import { BUILD_STEPS } from './arrange.js';
import { STEPS } from './song.js';

const TICK = 25;

export class Player {
  constructor() {
    this.song = null;
    this.playing = false;
    this.events = [];
    this.build = null; // null | 'armed' | מספר הצעד בבנייה
    this.mic = null;
  }

  // חייב לקרות בתוך לחיצה, אחרת הטלפון חוסם צליל
  open() {
    if (!this.ctx) {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) throw new Error('no-audio');
      try {
        if (navigator.audioSession) navigator.audioSession.type = 'playback'; // אייפון על שקט
      } catch { /* לא נתמך */ }
      this.ctx = new Ctx({ latencyHint: 'interactive' });
      this.g = buildGraph(this.ctx);
      this.g.mic = this.mic;
      applySong(this.g, this.song, this.ctx.currentTime, 0);
    }
    if (this.ctx.state !== 'running') this.ctx.resume();
    return this.ctx;
  }

  setSong(song) {
    this.song = song;
    if (this.g) applySong(this.g, song, this.ctx.currentTime);
  }

  setMic(buffer) {
    this.mic = buffer;
    if (this.g) this.g.mic = buffer;
  }

  start() {
    this.open();
    if (this.playing) return;
    this.playing = true;
    this.count = 0;
    this.events = [];
    this.build = null;
    const now = this.ctx.currentTime;
    this.g.out.gain.cancelScheduledValues(now);
    this.g.out.gain.setTargetAtTime(1, now, 0.005);
    this.next = now + 0.08;
    this.timer = setInterval(() => this.tick(), TICK);
    this.tick();
  }

  stop() {
    if (!this.playing) return;
    this.playing = false;
    clearInterval(this.timer);
    this.events = [];
    this.build = null;
    const now = this.ctx.currentTime;
    this.g.out.gain.cancelScheduledValues(now);
    this.g.out.gain.setTargetAtTime(0, now, 0.03);
    this.g.lift.frequency.cancelScheduledValues(now);
    this.g.lift.frequency.setValueAtTime(18, now);
  }

  drop() {
    if (this.playing && this.build === null) this.build = 'armed';
  }

  tick() {
    // כשהמסך כבוי הדפדפן מאט את השעון, לכן מתזמנים רחוק יותר קדימה
    const ahead = document.hidden ? 1.6 : 0.12;
    const now = this.ctx.currentTime;
    const dur = stepSeconds(this.song.bpm);
    if (this.next < now - 0.2) this.next = now + 0.05; // חזרה אחרי הפסקה ארוכה – לא מנגנים את מה שהוחמץ
    while (this.next < now + ahead) {
      const step = this.count % STEPS;
      const bar = Math.floor(this.count / STEPS);
      let dropped = false;
      if (this.build === 'armed' && step % 4 === 0) this.build = 0;
      if (this.build === BUILD_STEPS) {
        this.build = null;
        dropped = true;
        playDrop(this.g, this.next);
      }
      const build = typeof this.build === 'number' ? this.build : null;
      const hits = playStep(this.g, this.song, { step, bar, t: this.next, build });
      this.events.push({ t: this.next, step, bar, hits, build, dropped });
      if (build !== null) this.build += 1;
      this.count += 1;
      this.next += dur;
    }
  }

  // האירועים שכבר נשמעים באוזן (לכל פריים של המסך)
  due() {
    if (!this.playing) return [];
    const heard = this.ctx.currentTime - (this.ctx.outputLatency || this.ctx.baseLatency || 0);
    const n = this.events.findIndex((e) => e.t > heard);
    return this.events.splice(0, n === -1 ? this.events.length : n);
  }

  startRecording() {
    this.open();
    this.tap = this.ctx.createMediaStreamDestination();
    this.g.out.connect(this.tap);
    const type = ['audio/webm;codecs=opus', 'audio/mp4', ''].find((m) => !m || MediaRecorder.isTypeSupported(m));
    this.recorder = new MediaRecorder(this.tap.stream, { ...(type && { mimeType: type }), audioBitsPerSecond: 192000 });
    this.chunks = [];
    this.recorder.ondataavailable = (e) => this.chunks.push(e.data);
    this.recorder.start(1000);
  }

  async stopRecording() {
    const { recorder } = this;
    if (!recorder) return null;
    this.recorder = null;
    await new Promise((resolve) => {
      recorder.onstop = resolve;
      recorder.stop();
    });
    this.g.out.disconnect(this.tap);
    const raw = await new Blob(this.chunks, { type: recorder.mimeType }).arrayBuffer();
    this.chunks = [];
    return raw.byteLength ? this.ctx.decodeAudioData(raw) : null;
  }
}
