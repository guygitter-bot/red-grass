// מקלדת והמרת גרירה על המסך לתנועת המקל
import { clamp } from './geo.js';

/** גרירה בפיקסלים ← מקל ‎-1..1, עם אזור מת קטן ותגובה עדינה ליד המרכז */
export function stick(dx, dy, r, invert) {
  const f = (v) => {
    const a = clamp(Math.abs(v) / r, 0, 1);
    return a < 0.06 ? 0 : Math.sign(v) * ((a - 0.06) / 0.94) ** 1.5;
  };
  const p = f(dy);
  return { roll: f(dx), pitch: p === 0 ? 0 : invert ? p : -p };
}

const AXES = {
  ArrowUp: ['y', 1], KeyW: ['y', 1], ArrowDown: ['y', -1], KeyS: ['y', -1],
  ArrowRight: ['roll', 1], KeyD: ['roll', 1], ArrowLeft: ['roll', -1], KeyA: ['roll', -1],
  KeyE: ['yaw', 1], KeyQ: ['yaw', -1], ShiftLeft: ['thr', 1], ShiftRight: ['thr', 1], ControlLeft: ['thr', -1], KeyZ: ['thr', -1],
  KeyF: ['gun', 1],
};
export const ACTIONS = { Space: 'ab', KeyB: 'brake', KeyG: 'gear', KeyC: 'view', KeyV: 'view', Escape: 'pause', KeyP: 'pause', KeyX: 'fx', Digit0: 'before', KeyR: 'again', KeyT: 'missile', KeyH: 'bomb', KeyN: 'flare', KeyL: 'skip', KeyJ: 'spin', KeyK: 'land' };

export function axes(down, invert) {
  const o = { y: 0, roll: 0, yaw: 0, thr: 0, gun: 0 };
  for (const k of down) if (AXES[k]) o[AXES[k][0]] += AXES[k][1];
  const c = (v) => clamp(v, -1, 1);
  return { pitch: c(invert ? -o.y : o.y) || 0, roll: c(o.roll), yaw: c(o.yaw), thr: c(o.thr), gun: o.gun > 0 };
}
export const isAxis = (code) => code in AXES;
