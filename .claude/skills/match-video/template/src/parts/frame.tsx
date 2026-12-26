// מה שנשאר על המסך לאורך כל הסרטון: רקע מגרש, פס פרקים, פס תוצאה, כתוביות וחתימה.
import React from 'react';
import {AbsoluteFill, Img, staticFile, useCurrentFrame} from 'remotion';
import {DATA, DIR, V, FONT, INK, MUTED, ACCENT, BG, TEAM_COLOR, LINE, iso, rgba, SKIN} from '../theme';
import {enter, leave, progress} from '../anim';
import {Layer, Scrim, SkinPhoto, wash, panel} from '../skins/skin';
import {Crest} from './basics';

// רקע: קווי מגרש דהויים שזזים לאט + זוהר בצבע הקבוצה
export const Pitch: React.FC = () => {
  const f = useCurrentFrame();
  const drift = Math.sin(f / 240) * 30;
  const pulse = 0.22 + 0.06 * Math.sin(f / 50);
  const s = 'rgba(255,255,255,0.055)';
  if (SKIN) return <AbsoluteFill style={{background: BG}}><Layer at="back" /><Layer at="over" /></AbsoluteFill>;
  return (
    <AbsoluteFill style={{background: BG}}>
      <AbsoluteFill style={{background: `radial-gradient(ellipse 60% 55% at 50% 45%, ${rgba(ACCENT, pulse)}, transparent 70%)`}} />
      <svg
        width={1920}
        height={1080}
        viewBox="0 0 1920 1080"
        style={{
          position: 'absolute',
          // לאורך: אותו מגרש מסובב ב-90 מעלות
          left: (DATA.width - 1920) / 2,
          top: (DATA.height - 1080) / 2,
          transform: V ? `rotate(90deg) translateX(${drift}px) scale(1.08)` : `translateX(${drift}px) scale(1.08)`,
        }}
      >
        <g fill="none" stroke={s} strokeWidth={3}>
          <rect x={160} y={120} width={1600} height={840} rx={4} />
          <line x1={960} y1={120} x2={960} y2={960} />
          <circle cx={960} cy={540} r={150} />
          <circle cx={960} cy={540} r={6} fill={s} />
          <rect x={160} y={330} width={250} height={420} />
          <rect x={1510} y={330} width={250} height={420} />
          <rect x={160} y={440} width={90} height={200} />
          <rect x={1670} y={440} width={90} height={200} />
          <path d="M410 460 A 120 120 0 0 1 410 620" />
          <path d="M1510 460 A 120 120 0 0 0 1510 620" />
        </g>
      </svg>
      <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(0,0,0,.35) 0%, transparent 25%, transparent 70%, rgba(0,0,0,.7) 100%)'}} />
    </AbsoluteFill>
  );
};

// תמונת רקע של סצנה: מוחשכת, זום איטי, נכנסת ויוצאת בעדינות
// instant = מלאה כבר בפריים הראשון (בהוק)
export const PhotoBg: React.FC<{src: string; f: number; dur: number; dim?: number; instant?: boolean}> = ({src, f, dur, dim: dim0 = 0.6, instant}) => {
  const dim = wash(dim0);
  const k = Math.min(instant ? 1 : enter(f, 0, 18), leave(f, dur, 12));
  const z = 1.04 + 0.07 * progress(f, dur);
  return (
    <AbsoluteFill style={{opacity: k, overflow: 'hidden'}}>
      {SKIN ? <SkinPhoto src={src} style={{width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${z})`}} /> : <Img src={staticFile(src)} style={{width: '100%', height: '100%', objectFit: 'cover', transform: `scale(${z})`, filter: 'blur(1px) saturate(1.05)'}} />}
      <AbsoluteFill
        style={{
          background: `linear-gradient(180deg, ${rgba(BG, dim + 0.15)} 0%, ${rgba(BG, dim)} 40%, ${rgba(BG, Math.min(0.95, dim + 0.3))} 100%)`,
        }}
      />
      <Scrim />
      <Layer at="over" />
    </AbsoluteFill>
  );
};

// פס פרקים למעלה: מקטע לכל פרק, המקטע הנוכחי מתמלא, ושם הפרק מתחתיו
export const ChapterRail: React.FC = () => {
  const f = useCurrentFrame();
  const chs = DATA.chapters;
  if (chs.length < 2 || V) return null; // בסרטון קצר לאורך – בלי פס פרקים
  const total = DATA.total;
  const cur = chs.findIndex((c) => f >= c.from && f < c.to);
  const show = enter(f, 10, 20);
  return (
    <div style={{position: 'absolute', top: 34, left: 90, right: 90, opacity: show, direction: DIR}}>
      <div style={{display: 'flex', gap: 8}}>
        {chs.map((c, i) => {
          const fill = f >= c.to ? 1 : f < c.from ? 0 : (f - c.from) / Math.max(1, c.to - c.from);
          return (
            <div key={i} style={{flex: (c.to - c.from) / total, height: 7, borderRadius: 4, background: LINE, overflow: 'hidden'}}>
              <div style={{width: `${fill * 100}%`, height: '100%', background: i === cur ? ACCENT : rgba(INK, 0.55)}} />
            </div>
          );
        })}
      </div>
      {cur >= 0 ? (
        <div style={{marginTop: 14, display: 'flex', alignItems: 'center', gap: 12, fontFamily: FONT, fontSize: 26, fontWeight: 700, color: MUTED, direction: DIR}}>
          <span style={{width: 12, height: 12, borderRadius: 6, background: ACCENT, display: 'inline-block'}} />
          <span style={{color: INK}}>{iso(chs[cur].label)}</span>
          <span>
            {cur + 1}/{chs.length}
          </span>
        </div>
      ) : null}
    </div>
  );
};

// פס תוצאה בסגנון שידור – מופיע אחרי סצנת הפתיחה
export const ScoreBug: React.FC = () => {
  const f = useCurrentFrame();
  const first = DATA.scenes[0];
  const start = first && first.type === 'opener' ? first.from + first.dur - 6 : 0;
  const last = DATA.scenes[DATA.scenes.length - 1];
  const end = last && last.type === 'next' ? last.from : DATA.total;
  const k = Math.min(enter(f, start, 16), f > end ? 0 : 1);
  if (k <= 0 || !DATA.score) return null;
  const side = (s: 'home' | 'away') => {
    const t = DATA[s];
    return (
      <div style={{display: 'flex', alignItems: 'center', gap: 12}}>
        <Crest src={t.crest} short={t.short} color={TEAM_COLOR[s]} size={44} />
        <span style={{fontFamily: FONT, fontWeight: 800, fontSize: 30, color: INK, letterSpacing: 1}}>{t.short}</span>
      </div>
    );
  };
  const num = (n: number, s: 'home' | 'away') => (
    <span style={{fontFamily: FONT, fontWeight: 900, fontSize: 36, color: INK, minWidth: 44, textAlign: 'center', borderBottom: `4px solid ${TEAM_COLOR[s]}`}}>{n}</span>
  );
  return (
    <div
      style={{
        position: 'absolute',
        top: V ? 150 : 112,
        ...(V ? {left: '50%', marginLeft: 0} : {[DIR === 'rtl' ? 'right' : 'left']: 90}),
        opacity: k,
        transform: `${V ? 'translateX(-50%) ' : ''}translateY(${(1 - k) * -16}px)`,
        direction: DIR,
        display: 'flex',
        alignItems: 'center',
        gap: 16,
        padding: '10px 22px',
        borderRadius: 14,
        background: panel('rgba(10,13,19,0.78)'),
        border: `1px solid ${LINE}`,
      }}
    >
      {side('home')}
      {num(DATA.score[0], 'home')}
      <span style={{color: MUTED, fontFamily: FONT, fontSize: 30}}>–</span>
      {num(DATA.score[1], 'away')}
      {side('away')}
    </div>
  );
};

// כתוביות למטה
export const Captions: React.FC = () => {
  const f = useCurrentFrame();
  const s = DATA.subs.find((x) => f >= x.from && f < x.to);
  if (!s) return null;
  const k = Math.min(enter(f, s.from, 5), 1 - enter(f, s.to - 4, 4));
  return (
    <div style={{position: 'absolute', bottom: V ? 430 : 70, left: V ? 50 : 0, right: V ? 50 : 0, display: 'flex', justifyContent: 'center', opacity: k}}>
      <div
        style={{
          maxWidth: V ? 980 : 1560,
          padding: '12px 30px',
          borderRadius: 14,
          background: panel('rgba(5,7,10,0.62)'),
          fontFamily: FONT,
          fontSize: V ? 54 : 50,
          fontWeight: 700,
          color: INK,
          textAlign: 'center',
          direction: DIR,
          unicodeBidi: 'plaintext',
          lineHeight: 1.25,
          textShadow: SKIN ? 'none' : '0 2px 8px rgba(0,0,0,.8)',
        }}
      >
        {iso(s.text)}
      </div>
    </div>
  );
};

// חתימה קטנה בפינה התחתונה. בסרטון לאורך – רק אחרי 2 שניות (השניות הראשונות שייכות להוק)
export const Brand: React.FC = () => {
  const f = useCurrentFrame();
  return (
  <div
    style={{
      position: 'absolute',
      opacity: V ? enter(f, 60, 15) : 1,
      ...(V ? {top: 90, left: 0, right: 0, textAlign: 'center' as const} : {bottom: 22, [DIR === 'rtl' ? 'left' : 'right']: 40}),
      fontFamily: FONT,
      fontSize: 22,
      fontWeight: 600,
      color: rgba(INK, 0.45),
      direction: DIR,
    }}
  >
    {iso(DATA.brand)}
  </div>
  );
};
