// כלי תנועה קטנים. f = פריים מקומי בתוך הסצנה.
import {Easing, interpolate} from 'remotion';
import type React from 'react';

const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

// 0→1 החל מפריים start, במשך len פריימים
export const enter = (f: number, start = 0, len = 14) => interpolate(f, [start, start + len], [0, 1], {...clamp, easing: Easing.out(Easing.cubic)});
// 1→0 בסוף הסצנה
export const leave = (f: number, dur: number, len = 10) => interpolate(f, [dur - len, dur], [1, 0], clamp);
// מונה מספרים
export const count = (f: number, start: number, len: number, to: number, from = 0) =>
  interpolate(f, [start, start + len], [from, to], {...clamp, easing: Easing.out(Easing.quad)});
// ערך מהסגנון: כניסה מלמטה + שקיפות
export const rise = (k: number, px = 30): React.CSSProperties => ({opacity: k, transform: `translateY(${(1 - k) * px}px)`});
// מדרגות: כמה פריטים בהשהיה
export const stagger = (f: number, i: number, start = 8, gap = 7, len = 14) => enter(f, start + i * gap, len);
// חלק מהסצנה (0..1) – לתנועות איטיות לאורכה
export const progress = (f: number, dur: number) => interpolate(f, [0, Math.max(1, dur)], [0, 1], clamp);
