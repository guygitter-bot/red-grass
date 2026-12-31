import { describe, expect, it } from 'vitest';
import { MOODS, STARTERS, TRACKS, MIC_PRESET, VOICE, decodeSong, encodeSong, gapAfter, noteMidi, pat, randomSong, safeSong } from '../src/lib/song.js';
import { DROP_BAR, SONG_BARS, arrange } from '../src/lib/arrange.js';

describe('קישור', () => {
  it('הלוך וחזור בלי לאבד כלום, ובאורך שווואטסאפ מקבל', () => {
    for (let i = 0; i < 200; i++) {
      const song = { ...randomSong(), title: 'שקיעה 🌅 at 5am' };
      const code = encodeSong(song);
      expect(decodeSong(code)).toEqual(song);
      expect(code).toMatch(/^[\w-]+$/);
    }
    expect(encodeSong({ title: '🌅'.repeat(14) }).length).toBeLessThan(300);
  });
  it('קישור שבור או זדוני לא מפיל', () => {
    for (const bad of ['', '%%%', 'AAAA', null, undefined, 'x'.repeat(9000), encodeSong({}).slice(0, 40)]) expect(decodeSong(bad)).toBeNull();
    const wild = btoa(String.fromCharCode(1, ...Array(95).fill(255)));
    const s = decodeSong(wild);
    expect(s).toEqual(safeSong(s));
    expect(MOODS[s.mood]).toBeTruthy();
  });
});

describe('טראק', () => {
  it('safeSong מתקן כל קלט', () => {
    for (const bad of [null, 5, 'x', {}, { tracks: 'no' }, { tracks: [{ steps: [99, -4, 'a', null] }], bpm: 1e9 }]) {
      const s = safeSong(bad);
      expect(s.tracks).toHaveLength(TRACKS.length);
      s.tracks.forEach((t) => {
        expect(t.steps).toHaveLength(16);
        t.steps.forEach((v) => expect(v >= 0 && v <= 8 && Number.isInteger(v)).toBe(true));
      });
      expect(s.bpm).toBeGreaterThanOrEqual(110);
      expect(s.bpm).toBeLessThanOrEqual(160);
    }
  });
  it('כל צליל אפשרי נמצא בסולם', () => {
    const song = safeSong({ key: 4 });
    MOODS.forEach((m, mood) => [0, 1, 2, 3].forEach((journey) => {
      for (let bar = 0; bar < 4; bar++) for (let level = 1; level <= 12; level++) {
        const midi = noteMidi({ ...song, mood, journey }, level, bar, 2);
        expect(m.scale).toContain((((midi - 31 - 4) % 12) + 12) % 12);
      }
    }));
  });
  it('הפתעה תמיד נותנת קיק ובאס, ולא בוחרת את ההקלטה', () => {
    for (let i = 0; i < 200; i++) {
      const s = randomSong();
      expect(s.tracks[0].on && s.tracks[1].on).toBe(true);
      expect(s.tracks[VOICE].preset).not.toBe(MIC_PRESET);
      s.tracks.forEach((t) => expect(t.steps.some(Boolean)).toBe(true));
    }
  });
  it('הטראקים המוכנים תקינים', () => {
    STARTERS.forEach((s) => {
      expect(s.title).toBeTruthy();
      expect(s.tracks.filter((t) => t.on).length).toBeGreaterThanOrEqual(4);
    });
    expect(pat('8...')).toHaveLength(16);
    expect(gapAfter(pat('1...5...........'), 0)).toBe(4);
    expect(gapAfter(pat('1...5...........'), 4)).toBe(12);
  });
});

describe('סידור הקובץ', () => {
  it('כל הכלים נמצאים בדרופ, ותמיד משהו מנגן', () => {
    for (const ids of [['kick'], ['voice'], ['lead', 'acid'], TRACKS.map((t) => t.id)]) {
      const plan = arrange(ids);
      expect(plan).toHaveLength(SONG_BARS);
      expect([...plan[DROP_BAR].only].sort()).toEqual([...ids].sort());
      expect(plan[DROP_BAR].drop).toBe(true);
      plan.forEach((p) => expect(p.only.size).toBeGreaterThan(0));
    }
  });
});
