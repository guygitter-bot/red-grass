// אבני בניין ושכבות קבועות: רקע, תמונה עם תנועת מצלמה, גרעין, תגית, חותמת מקום/שעה, פס פרקים, כתוביות, חתימה.
import React from 'react';
import {AbsoluteFill, Img, staticFile, useCurrentFrame} from 'remotion';
import {DATA, DIR, V, FONT, INK, MUTED, ACCENT, BG, LINE, iso, rgba, sz, SKIN} from '../theme';
import {enter, leave, progress} from '../anim';
import {Layer, Scrim, SkinPhoto, wash, ON_ACCENT, panel, skinText, words} from '../skins/skin';
import type {Move, Tone} from '../types';

type TxtProps = {size: number; weight?: number; color?: string; children: string; style?: React.CSSProperties};
// כל טקסט עובר כאן: כיוון לפי השפה, ומספרים שלא מתהפכים
export const Txt: React.FC<TxtProps> = ({size, weight = 700, color = INK, children, style}) => (
  <div
    style={{
      fontFamily: FONT,
      fontSize: size,
      fontWeight: weight,
      color,
      direction: DIR,
      unicodeBidi: 'plaintext',
      lineHeight: 1.15,
      textShadow: '0 4px 22px rgba(0,0,0,.7)',
      ...style,
      ...skinText(size, color),
    }}
  >
    {words(iso(children), size)}
  </div>
);

// רקע כהה עם זוהר עדין בצבע ההדגשה (כשאין תמונה)
export const Backdrop: React.FC = () => {
  const f = useCurrentFrame();
  const pulse = 0.14 + 0.05 * Math.sin(f / 70);
  if (SKIN) return <AbsoluteFill style={{background: BG}}><Layer at="back" /><Layer at="over" /></AbsoluteFill>;
  return (
    <AbsoluteFill style={{background: BG}}>
      <AbsoluteFill style={{background: `radial-gradient(ellipse 70% 60% at 50% 40%, ${rgba(ACCENT, pulse)}, transparent 72%)`}} />
    </AbsoluteFill>
  );
};

// תנועת מצלמה: מחזירה transform לפי התקדמות 0..1
const camera = (move: Move, p: number) => {
  const z = 1.06;
  switch (move) {
    case 'out':
      return `scale(${1.18 - 0.12 * p})`;
    case 'left':
      return `scale(${z + 0.06}) translateX(${3 - 6 * p}%)`;
    case 'right':
      return `scale(${z + 0.06}) translateX(${-3 + 6 * p}%)`;
    case 'up':
      return `scale(${z + 0.06}) translateY(${3 - 6 * p}%)`;
    case 'down':
      return `scale(${z + 0.06}) translateY(${-3 + 6 * p}%)`;
    default:
      return `scale(${z + 0.12 * p})`;
  }
};

const toneFilter = (tone?: Tone) => (tone === 'archive' ? 'sepia(0.45) saturate(0.75) contrast(1.08) brightness(0.95)' : 'saturate(1.05)');

// תמונה במסך מלא עם תנועת מצלמה איטית, נכנסת ויוצאת בעדינות
export const Photo: React.FC<{src: string; f: number; dur: number; move?: Move; tone?: Tone; dim?: number; fadeIn?: number}> = ({
  src,
  f,
  dur,
  move = 'in',
  tone,
  dim: dim0 = 0.35,
  fadeIn = 14,
}) => {
  const dim = wash(dim0);
  // fadeIn = 0 → מלאה כבר בפריים הראשון (הסצנה הראשונה בסרטון)
  const k = Math.min(fadeIn > 0 ? enter(f, 0, fadeIn) : 1, leave(f, dur, 10));
  return (
    <AbsoluteFill style={{opacity: k, overflow: 'hidden'}}>
      {SKIN ? <SkinPhoto src={src} style={{width: '100%', height: '100%', objectFit: 'cover', transform: camera(move, progress(f, dur))}} /> : <Img src={staticFile(src)} style={{width: '100%', height: '100%', objectFit: 'cover', transform: camera(move, progress(f, dur)), filter: toneFilter(tone)}} />}
      <AbsoluteFill
        style={{background: `linear-gradient(180deg, ${rgba(BG, dim + 0.2)} 0%, ${rgba(BG, dim)} 35%, ${rgba(BG, dim)} 60%, ${rgba(BG, Math.min(0.92, dim + 0.45))} 100%)`}}
      />
      <Scrim />
      <Layer at="over" />
    </AbsoluteFill>
  );
};

// גרעין פילם + וינייטה – מעל הכול, נותן תחושה של סרט תיעודי
export const Grain: React.FC<{strong?: boolean}> = ({strong}) => {
  const f = useCurrentFrame();
  if (SKIN) return null; // לכל סגנון טקסטורה משלו
  const seed = f % 7;
  return (
    <AbsoluteFill style={{pointerEvents: 'none'}}>
      <svg width="100%" height="100%" style={{position: 'absolute', inset: 0, opacity: strong ? 0.16 : 0.08, mixBlendMode: 'overlay'}}>
        <filter id={`g${seed}`}>
          <feTurbulence type="fractalNoise" baseFrequency="0.9" numOctaves={2} seed={seed} />
        </filter>
        <rect width="100%" height="100%" filter={`url(#g${seed})`} />
      </svg>
      <AbsoluteFill style={{background: 'radial-gradient(ellipse 85% 80% at 50% 50%, transparent 55%, rgba(0,0,0,.55) 100%)'}} />
    </AbsoluteFill>
  );
};

// תגית: מילים קצרות באותיות גדולות על פס בצבע ההדגשה ("THIRD ATTEMPT")
export const Tag: React.FC<{text: string; f: number}> = ({text, f}) => {
  const k = enter(f, 8, 10);
  return (
    <div
      style={{
        position: 'absolute',
        top: sz(150, 300),
        ...(V ? {left: 0, right: 0, display: 'flex', justifyContent: 'center'} : {[DIR === 'rtl' ? 'right' : 'left']: 90}),
        opacity: k,
        transform: `translateX(${(1 - k) * (DIR === 'rtl' ? 40 : -40)}px) rotate(-2deg)`,
      }}
    >
      <div
        style={{
          background: ACCENT,
          color: ON_ACCENT,
          fontFamily: FONT,
          fontWeight: 900,
          fontSize: sz(58, 66),
          letterSpacing: RTLsafe(2),
          padding: '8px 26px 10px',
          boxShadow: '8px 8px 0 rgba(0,0,0,.75)',
          textTransform: 'uppercase',
          direction: DIR,
          unicodeBidi: 'plaintext',
        }}
      >
        {iso(text)}
      </div>
    </div>
  );
};
// בעברית אין ריווח בין אותיות (שובר את החיבור)
const RTLsafe = (px: number) => (DIR === 'rtl' ? 0 : px);

// חותמת מקום / שעה בפינה ("MUNICH-RIEM · 15:04"), נכתבת אות אחרי אות
export const Stamp: React.FC<{text: string; f: number}> = ({text, f}) => {
  const n = Math.floor(Math.max(0, f - 12) / 1.6);
  const shown = text.slice(0, n);
  return (
    <div
      style={{
        position: 'absolute',
        ...(V ? {top: 420, left: 0, right: 0, textAlign: 'center' as const} : {top: 158, [DIR === 'rtl' ? 'left' : 'right']: 90}),
        fontFamily: "'Courier New', monospace",
        fontWeight: 700,
        fontSize: sz(34, 40),
        color: INK,
        letterSpacing: 3,
        textShadow: SKIN ? `0 0 6px ${BG}, 0 0 6px ${BG}` : '0 2px 10px rgba(0,0,0,.9)',
        direction: DIR,
        unicodeBidi: 'plaintext',
      }}
    >
      {iso(shown)}
      {n < text.length || Math.floor(f / 15) % 2 === 0 ? <span style={{color: ACCENT}}>▌</span> : null}
    </div>
  );
};

// פס פרקים למעלה (רק בסרטון הארוך): מקטע לכל פרק, ושם הפרק מתחתיו
export const ChapterRail: React.FC = () => {
  const f = useCurrentFrame();
  const chs = DATA.chapters;
  if (chs.length < 2 || V) return null;
  const total = DATA.total;
  const cur = chs.findIndex((c) => f >= c.from && f < c.to);
  return (
    <div style={{position: 'absolute', top: 34, left: 90, right: 90, opacity: enter(f, 10, 20), direction: DIR}}>
      <div style={{display: 'flex', gap: 8}}>
        {chs.map((c, i) => {
          const fill = f >= c.to ? 1 : f < c.from ? 0 : (f - c.from) / Math.max(1, c.to - c.from);
          return (
            <div key={i} style={{flex: (c.to - c.from) / total, height: 6, borderRadius: 3, background: LINE, overflow: 'hidden'}}>
              <div style={{width: `${fill * 100}%`, height: '100%', background: i === cur ? ACCENT : rgba(INK, 0.5)}} />
            </div>
          );
        })}
      </div>
      {cur >= 0 && chs[cur].label ? (
        <div style={{marginTop: 12, display: 'flex', alignItems: 'center', gap: 12, fontFamily: FONT, fontSize: 24, fontWeight: 700, color: MUTED}}>
          <span style={{color: INK, direction: DIR, unicodeBidi: 'plaintext'}}>{iso(chs[cur].label)}</span>
          <span>
            {cur + 1}/{chs.length}
          </span>
        </div>
      ) : null}
    </div>
  );
};

// כתוביות: למטה בסרטון הארוך, באמצע-למטה בסרטון לאורך (מעל הכפתורים של האפליקציות)
export const Captions: React.FC = () => {
  const f = useCurrentFrame();
  const s = DATA.subs.find((x) => f >= x.from && f < x.to);
  if (!s) return null;
  const k = Math.min(enter(f, s.from, 5), 1 - enter(f, s.to - 4, 4));
  return (
    <div style={{position: 'absolute', bottom: V ? (SKIN ? 420 : 520) : 64, left: V ? 60 : 0, right: V ? 60 : 0, display: 'flex', justifyContent: 'center', opacity: k}}>
      <div
        style={{
          maxWidth: V ? 960 : 1500,
          padding: V ? '10px 22px' : '10px 28px',
          background: V && !SKIN ? 'transparent' : panel('rgba(5,5,5,0.55)'),
          borderRadius: 12,
          fontFamily: FONT,
          fontSize: V ? 64 : 46,
          fontWeight: V ? 900 : 700,
          color: INK,
          textAlign: 'center',
          direction: DIR,
          unicodeBidi: 'plaintext',
          lineHeight: 1.2,
          textShadow: SKIN ? 'none' : V ? '0 0 6px #000, 0 0 6px #000, 0 4px 18px rgba(0,0,0,.9)' : '0 2px 8px rgba(0,0,0,.8)',
          WebkitTextStroke: V && !SKIN ? '2px rgba(0,0,0,.85)' : undefined,
          paintOrder: 'stroke fill',
        }}
      >
        {iso(s.text)}
      </div>
    </div>
  );
};

// חתימה קטנה בפינה. בסרטון לאורך – רק אחרי 2 שניות (השניות הראשונות שייכות להוק)
const BrandInner: React.FC = () => {
  const f = useCurrentFrame();
  return (
    <div
      style={{
        position: 'absolute',
        opacity: V ? enter(f, 60, 15) : 1,
        ...(V ? {top: 110, left: 0, right: 0, textAlign: 'center' as const} : {bottom: 22, [DIR === 'rtl' ? 'left' : 'right']: 40}),
        fontFamily: FONT,
        fontSize: 22,
        fontWeight: 700,
        letterSpacing: 2,
        color: rgba(INK, 0.5),
      }}
    >
      {iso(DATA.brand)}
    </div>
  );
};
export const Brand: React.FC = () => (DATA.brand ? <BrandInner /> : null);

// סדרה בהמשכים: תגית "PART 2/5" קבועה (מתחת לחתימה בלאורך, בפינה העליונה ברוחב)
export const PartBadge: React.FC = () =>
  DATA.part ? (
    <div
      style={{
        position: 'absolute',
        ...(V ? {top: 150, left: 0, right: 0, display: 'flex', justifyContent: 'center'} : {top: 70, [DIR === 'rtl' ? 'left' : 'right']: 90}),
      }}
    >
      <div
        style={{
          background: ACCENT,
          color: ON_ACCENT,
          fontFamily: FONT,
          fontWeight: 900,
          fontSize: sz(30, 40),
          letterSpacing: 3,
          padding: V ? '8px 24px' : '6px 18px',
          boxShadow: '0 6px 20px rgba(0,0,0,0.45)',
        }}
      >
        {iso(DATA.part)}
      </div>
    </div>
  ) : null;
