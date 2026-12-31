// שמירה במכשיר בלבד. אם האחסון חסום – האפליקציה עובדת בלי לזכור
import { STARTERS, safeSong } from './song.js';

const KEY = 'sunstomp';
export function load() {
  try {
    const raw = JSON.parse(localStorage.getItem(KEY)) || {};
    return {
      song: raw.song ? safeSong(raw.song) : STARTERS[0],
      fresh: !raw.song,
      theme: ['light', 'dark'].includes(raw.theme) ? raw.theme : 'auto',
      saved: (Array.isArray(raw.saved) ? raw.saved : []).filter((s) => s && s.id).map((s) => ({ id: String(s.id), song: safeSong(s.song) })),
    };
  } catch {
    return { song: STARTERS[0], fresh: true, theme: 'auto', saved: [] };
  }
}
export function save(state) {
  try {
    localStorage.setItem(KEY, JSON.stringify(state));
    return true;
  } catch {
    return false;
  }
}
