// אבני בניין: טקסט, סמל קבוצה, כרטיס תמונה, כותרת סצנה.
import React from 'react';
import {Img, staticFile} from 'remotion';
import {DIR, FONT, INK, MUTED, ACCENT, LINE, iso, rgba} from '../theme';
import {rise} from '../anim';
import {skinText, words} from '../skins/skin';

type TxtProps = {size: number; weight?: number; color?: string; children: string; style?: React.CSSProperties; glow?: string};
// כל טקסט עובר כאן: כיוון לפי השפה, ומספרים שלא מתהפכים
export const Txt: React.FC<TxtProps> = ({size, weight = 700, color = INK, children, style, glow}) => (
  <div
    style={{
      fontFamily: FONT,
      fontSize: size,
      fontWeight: weight,
      color,
      direction: DIR,
      unicodeBidi: 'plaintext',
      lineHeight: 1.18,
      textShadow: glow ? `0 0 28px ${glow}, 0 4px 18px rgba(0,0,0,.6)` : '0 4px 18px rgba(0,0,0,.55)',
      ...style,
      ...skinText(size, color),
    }}
  >
    {words(iso(children), size)}
  </div>
);

// סמל קבוצה: תמונה אם יש, אחרת עיגול בצבע הקבוצה עם הקיצור
export const Crest: React.FC<{src: string | null; short: string; color: string; size: number}> = ({src, short, color, size}) =>
  src ? (
    <Img src={staticFile(src)} style={{width: size, height: size, objectFit: 'contain', filter: `drop-shadow(0 0 22px ${rgba(color, 0.55)})`}} />
  ) : (
    <div
      style={{
        width: size,
        height: size,
        borderRadius: '50%',
        border: `${Math.max(3, size / 26)}px solid ${color}`,
        background: `radial-gradient(circle at 50% 35%, ${rgba(color, 0.45)}, ${rgba(color, 0.08)} 70%)`,
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        boxShadow: `0 0 40px ${rgba(color, 0.35)}`,
      }}
    >
      <span style={{fontFamily: FONT, fontWeight: 900, fontSize: size * 0.3, color: INK, letterSpacing: 2}}>{short}</span>
    </div>
  );

// תמונה במסגרת (תמונות קטנות נראות טוב יותר ככרטיס מאשר במסך מלא)
export const PhotoCard: React.FC<{src: string; w: number; h: number; k: number; tilt?: number; zoom?: number}> = ({src, w, h, k, tilt = 0, zoom = 1}) => (
  <div
    style={{
      width: w,
      height: h,
      borderRadius: 18,
      overflow: 'hidden',
      border: `3px solid ${rgba('#ffffff', 0.85)}`,
      boxShadow: `0 0 50px ${rgba(ACCENT, 0.45)}, 0 20px 50px rgba(0,0,0,.6)`,
      opacity: k,
      transform: `translateY(${(1 - k) * 40}px) rotate(${tilt}deg)`,
      flexShrink: 0,
    }}
  >
    <Img src={staticFile(src)} style={{width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${zoom})`}} />
  </div>
);

// כותרת סצנה עם קו הדגשה
export const SceneTitle: React.FC<{text?: string; k: number}> = ({text, k}) =>
  text ? (
    <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14, ...rise(k, 20)}}>
      <Txt size={54} weight={800}>{text}</Txt>
      <div style={{width: 120 * k, height: 5, borderRadius: 3, background: ACCENT}} />
    </div>
  ) : null;

export const Muted: React.FC<{size?: number; children: string; style?: React.CSSProperties}> = ({size = 32, children, style}) => (
  <Txt size={size} weight={500} color={MUTED} style={style}>
    {children}
  </Txt>
);

export const Divider: React.FC<{w: number}> = ({w}) => <div style={{width: w, height: 2, background: LINE}} />;
