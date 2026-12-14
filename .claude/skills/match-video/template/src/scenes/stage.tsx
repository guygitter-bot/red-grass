// מסגרת לכל סצנה: אזור התוכן בין הפס העליון לכתוביות, ויציאה בדעיכה בסוף.
import React from 'react';
import {AbsoluteFill} from 'remotion';
import {DIR} from '../theme';
import {leave} from '../anim';

export const Stage: React.FC<{f: number; dur: number; children: React.ReactNode; gap?: number}> = ({f, dur, children, gap = 40}) => (
  <AbsoluteFill
    style={{
      padding: '190px 120px 200px',
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap,
      direction: DIR,
      opacity: leave(f, dur, 10),
    }}
  >
    {children}
  </AbsoluteFill>
);

export type SceneProps<T> = {s: T; f: number; dur: number};
