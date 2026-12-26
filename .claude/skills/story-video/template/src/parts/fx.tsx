// אפקטים על סצנה (שדה `fx`, לא חובה): מילה שנחתכת למסך, עיגול / חץ שמציירים את עצמם, X אדום, וקלטת שרצה אחורה.
// הקובץ זהה ב-match-video וב-story-video – לשנות בשניהם. הכול פונקציה של הפריים, בלי CSS transitions.
import React from 'react';
import {AbsoluteFill, interpolate} from 'remotion';
import {DATA, DIR, V, ACCENT, iso} from '../theme';
import {enter, leave} from '../anim';
import {ON_ACCENT, DISPLAY} from '../skins/skin';
import type {Fx} from '../types';

const W = DATA.width;
const H = DATA.height;
const RED = '#E5232B';
const ease = (f: number, a: number, b: number, from: number, to: number) =>
  interpolate(f, [a, b], [from, to], {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'});

type P = {x: Fx; f: number}; // f = פריים מאז שהאפקט התחיל

// מילה קצרה שנוחתת על המסך בדיוק כשהיא נאמרת
const Slam: React.FC<P> = ({x, f}) => {
  const z = ease(f, 0, 5, 2.1, 1);
  const shake = f >= 5 && f < 13 ? Math.sin(f * 2.4) * (13 - f) * 1.3 : 0;
  const text = x.text ?? '';
  const size = Math.min(V ? 150 : 170, (W * 0.8) / Math.max(1, text.length * 0.62));
  return (
    <div
      style={{
        position: 'absolute',
        left: (x.x ?? 0.5) * W,
        top: (x.y ?? 0.3) * H,
        transform: `translate(-50%, -50%) translate(${shake}px, ${-shake / 2}px) rotate(-3deg) scale(${z})`,
        opacity: ease(f, 0, 3, 0, 1),
        background: x.color ?? ACCENT,
        color: x.color ? '#fff' : ON_ACCENT,
        fontFamily: DISPLAY,
        fontWeight: 900,
        fontSize: size,
        lineHeight: 1.1,
        whiteSpace: 'nowrap',
        padding: '10px 34px 14px',
        boxShadow: '10px 10px 0 rgba(0,0,0,.75)',
        direction: DIR,
        unicodeBidi: 'plaintext',
      }}
    >
      {iso(text)}
    </div>
  );
};

// קו שמצייר את עצמו (pathLength=1), עם מתאר כהה כדי שייראה על כל תמונה
const Line: React.FC<{d: string; k: number; color: string; w: number}> = ({d, k, color, w}) =>
  k <= 0 ? null : (
    <>
      {[
        ['rgba(0,0,0,.55)', w + 8],
        [color, w],
      ].map(([c, sw]) => (
        <path key={String(c)} d={d} pathLength={1} strokeDasharray="1 2" strokeDashoffset={1 - k} fill="none" stroke={String(c)} strokeWidth={Number(sw)} strokeLinecap="round" strokeLinejoin="round" />
      ))}
    </>
  );

const Draw: React.FC<P> = ({x, f}) => {
  const cx = (x.x ?? 0.5) * W;
  const cy = (x.y ?? 0.4) * H;
  const r = (x.r ?? 0.14) * Math.min(W, H);
  const w = V ? 13 : 12;
  let lines: React.ReactNode = null;
  if (x.kind === 'circle') {
    // עיגול של טוש: לא מושלם, והסוף עובר קצת את ההתחלה
    const pts = Array.from({length: 49}, (_, i) => {
      const a = -2.2 + (i / 48) * Math.PI * 2.16;
      const q = r * (1 + 0.05 * Math.sin(a * 2 + 0.6) + 0.07 * (i / 48));
      return `${(cx + Math.cos(a) * q * 1.12).toFixed(1)} ${(cy + Math.sin(a) * q * 0.9).toFixed(1)}`;
    });
    lines = <Line d={`M${pts.join('L')}`} k={enter(f, 0, 16)} color={x.color ?? '#FFD93B'} w={w} />;
  } else if (x.kind === 'cross') {
    const c = x.color ?? RED;
    lines = (
      <>
        <Line d={`M${cx - r} ${cy - r}L${cx + r} ${cy + r}`} k={enter(f, 0, 7)} color={c} w={w * 1.9} />
        <Line d={`M${cx + r} ${cy - r}L${cx - r} ${cy + r}`} k={enter(f, 6, 7)} color={c} w={w * 1.9} />
      </>
    );
  } else {
    // חץ מ-(fromX, fromY) אל (x, y)
    const sx = (x.fromX ?? 0.5) * W;
    const sy = (x.fromY ?? 0.7) * H;
    const a = Math.atan2(cy - sy, cx - sx);
    const bend = 0.18 * Math.hypot(cx - sx, cy - sy);
    const mx = (sx + cx) / 2 + Math.sin(a) * bend;
    const my = (sy + cy) / 2 - Math.cos(a) * bend;
    const end = Math.atan2(cy - my, cx - mx);
    const tip = (t: number) => `${cx - Math.cos(end + t) * 62} ${cy - Math.sin(end + t) * 62}`;
    const c = x.color ?? '#FFD93B';
    lines = (
      <>
        <Line d={`M${sx} ${sy}Q${mx} ${my} ${cx} ${cy}`} k={enter(f, 0, 14)} color={c} w={w} />
        <Line d={`M${tip(0.55)}L${cx} ${cy}L${tip(-0.55)}`} k={enter(f, 12, 6)} color={c} w={w} />
      </>
    );
  }
  return (
    <svg width={W} height={H} viewBox={`0 0 ${W} ${H}`} style={{position: 'absolute', inset: 0}}>
      {lines}
    </svg>
  );
};

// קלטת שרצה אחורה: פסים, רעש וסימן ◀◀, כ-0.8 שנייה בתחילת סצנה ("בואו נחזור רגע אחורה")
const REWIND = 24;
const Rewind: React.FC<P> = ({f}) => {
  if (f >= REWIND) return null;
  const bar = (i: number) => ((((i * 0.37 - f * 0.085) % 1) + 1) % 1) * H; // הפסים עולים = אחורה
  return (
    <AbsoluteFill style={{opacity: Math.min(1, leave(f, REWIND, 7)), overflow: 'hidden'}}>
      <AbsoluteFill style={{background: 'rgba(12,16,30,.55)'}} />
      <AbsoluteFill style={{background: 'repeating-linear-gradient(0deg, rgba(0,0,0,.38) 0 3px, transparent 3px 7px)'}} />
      {[0, 1, 2, 3].map((i) => (
        <div
          key={i}
          style={{
            position: 'absolute',
            left: -40 + 26 * Math.sin(f * 1.7 + i * 2),
            top: bar(i),
            width: W + 80,
            height: 26 + 34 * ((i * 7) % 3),
            background: 'repeating-linear-gradient(90deg, rgba(255,255,255,.8) 0 38px, rgba(255,255,255,.25) 38px 61px, rgba(160,200,255,.6) 61px 140px)',
            opacity: 0.55,
          }}
        />
      ))}
      <svg width={300} height={170} viewBox="0 0 300 170" style={{position: 'absolute', left: W / 2 - 150, top: H * 0.3 - 85, opacity: Math.floor(f / 5) % 2 ? 0.55 : 1}}>
        <path d="M145 10V160L10 85ZM290 10V160L155 85Z" fill="#fff" />
      </svg>
    </AbsoluteFill>
  );
};

export const FxLayer: React.FC<{list?: Fx[]; f: number; dur: number}> = ({list, f, dur}) =>
  list?.length ? (
    <AbsoluteFill style={{opacity: leave(f, dur, 8), pointerEvents: 'none'}}>
      {list.map((x, i) => {
        const t = f - x.start;
        if (t < 0 || (x.end != null && f >= x.end)) return null;
        const Comp = x.kind === 'slam' ? Slam : x.kind === 'rewind' ? Rewind : Draw;
        return <Comp key={i} x={x} f={t} />;
      })}
    </AbsoluteFill>
  ) : null;
