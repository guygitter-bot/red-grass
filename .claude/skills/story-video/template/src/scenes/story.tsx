// סוגי הסצנות של סרטון סיפור. f = פריים מקומי בסצנה, dur = אורך הסצנה בפריימים.
import React from 'react';
import {AbsoluteFill, Img, staticFile} from 'remotion';
import {DIR, V, FONT, INK, MUTED, ACCENT, GOLD, LINE, rgba, sz, iso} from '../theme';
import {skinText, wordBox, panel} from '../skins/skin';
import {enter, leave, rise, stagger, count, progress} from '../anim';
import {Txt, Photo} from '../parts/frame';
import type {Scene, Move} from '../types';

type P<T extends Scene['type']> = {s: Extract<Scene, {type: T}>; f: number; dur: number};

// מרכז המסך עם ריווח מהשוליים
const Center: React.FC<{children: React.ReactNode; k?: number; gap?: number}> = ({children, k = 1, gap = 26}) => (
  <AbsoluteFill
    style={{
      display: 'flex',
      flexDirection: 'column',
      alignItems: 'center',
      justifyContent: 'center',
      gap,
      padding: V ? '360px 70px 600px' : '150px 140px 170px',
      textAlign: 'center',
      opacity: k,
    }}
  >
    {children}
  </AbsoluteFill>
);

// פתיחה: משפט שתופס, מילה אחרי מילה
// הסצנה הראשונה בסרטון (from = 0): הכול מלא כבר בפריים הראשון – זה גם מה שרואים כשהסרטון נעצר בפיד.
// בתחילת פרק באמצע הסרטון – המילים נכנסות אחת אחרי השנייה. *מילה* = מודגשת בצבע ההדגשה.
// *מילה* או *כמה מילים* – בצבע ההדגשה (גם כשהכוכביות עוטפות יותר ממילה אחת)
const marked = (words: string[]) => {
  let on = false;
  return words.map((w) => {
    const open = w.startsWith('*');
    const close = /\*[.,!?:]*$/.test(w);
    const accent = on || open;
    if (open) on = true;
    if (close && (on || open)) on = false;
    return {word: w.replace(/^\*/, '').replace(/\*([.,!?:]*)$/, '$1'), accent};
  });
};

// משבצת למילה בסגנונות שדורשים (עם תנועת הכניסה)
const hookBox = (i: number, move: string): React.CSSProperties => {
  const b = wordBox(sz(110, 104), i);
  return b ? {...b, transform: `${move} ${b.transform ?? ''}`} : {};
};

export const Hook: React.FC<P<'hook'>> = ({s, f, dur}) => {
  const out = leave(f, dur, 10);
  const first = s.from === 0;
  const punch = first ? 1 + 0.06 * (1 - enter(f, 0, 8)) : 1;
  const words = s.title.split(' ');
  return (
    <Center k={out} gap={30}>
      {s.kicker ? (
        <Txt size={sz(34, 40)} weight={700} color={ACCENT} style={{letterSpacing: DIR === 'rtl' ? 0 : 6, textTransform: 'uppercase', ...(first ? {} : rise(enter(f, 2)))}}>
          {s.kicker}
        </Txt>
      ) : null}
      <div style={{display: 'flex', flexWrap: 'wrap', justifyContent: 'center', columnGap: sz(28, 26), direction: DIR, maxWidth: V ? 920 : 1500, transform: `scale(${punch})`}}>
        {marked(words).map(({word, accent}, i) => {
          const k = first ? 1 : stagger(f, i, 8, 5, 10);
          return (
            <span key={i} style={{fontFamily: FONT, fontWeight: 900, fontSize: sz(110, 104), lineHeight: 1.05, color: accent ? ACCENT : INK, opacity: k, transform: `translateY(${(1 - k) * 30}px)`, display: 'inline-block', textShadow: '0 6px 30px rgba(0,0,0,.8)', ...skinText(sz(110, 104), accent ? ACCENT : INK), ...hookBox(i, `translateY(${(1 - k) * 30}px)`)}}>
              {iso(word)}
            </span>
          );
        })}
      </div>
      {s.sub ? (
        <Txt size={sz(38, 44)} weight={500} color={MUTED} style={first ? {} : rise(enter(f, 10 + words.length * 5))}>
          {s.sub}
        </Txt>
      ) : null}
    </Center>
  );
};

// תמונה (או כמה תמונות ברצף) עם תנועת מצלמה, וכותרת תחתונה אופציונלית
const MOVES: Move[] = ['in', 'left', 'out', 'right', 'up'];
export const Shot: React.FC<P<'shot'>> = ({s, f, dur}) => {
  const photos = (s.photos || []).filter((x): x is string => !!x);
  const n = Math.max(1, photos.length);
  const seg = dur / n;
  const lowK = Math.min(enter(f, 14), leave(f, dur, 10));
  return (
    <AbsoluteFill>
      {photos.map((src, i) => {
        // כל תמונה מקבלת חלק מהסצנה, עם חפיפה קטנה למעבר רך
        const a = Math.round(i * seg);
        const len = Math.round(seg + (i < n - 1 ? 12 : 0));
        if (f < a || f > a + len) return null;
        return <Photo key={i} src={src} f={f - a} dur={len} move={i === 0 ? s.move || 'in' : MOVES[(MOVES.indexOf(s.move || 'in') + i) % MOVES.length]} tone={s.tone} dim={s.dim ?? 0.3} fadeIn={i === 0 ? 14 : 12} />;
      })}
      {s.title || s.text ? (
        <div
          style={{
            position: 'absolute',
            ...(V ? {top: 1180, left: 70, right: 70, alignItems: 'center', textAlign: 'center' as const} : {bottom: 170, [DIR === 'rtl' ? 'right' : 'left']: 90, maxWidth: 1100}),
            display: 'flex',
            flexDirection: 'column',
            gap: 10,
            ...rise(lowK, 20),
          }}
        >
          {s.title ? <Txt size={sz(64, 70)} weight={900}>{s.title}</Txt> : null}
          {s.text ? <Txt size={sz(34, 40)} weight={500} color={rgba(INK, 0.85)}>{s.text}</Txt> : null}
          <div style={{width: 110 * lowK, height: 5, background: ACCENT, alignSelf: V ? 'center' : 'flex-start'}} />
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

// תאריך גדול, כמו כותרת בעיתון ישן
export const DateCard: React.FC<P<'date'>> = ({s, f, dur}) => {
  const out = leave(f, dur, 10);
  const k1 = enter(f, 4, 16);
  const k2 = enter(f, 18, 14);
  const k3 = enter(f, 28, 14);
  return (
    <Center k={out} gap={22}>
      <div style={{width: 160 * k1, height: 4, background: ACCENT}} />
      <Txt size={sz(120, 110)} weight={900} style={{letterSpacing: DIR === 'rtl' ? 0 : 4, ...rise(k1, 40)}}>
        {s.date}
      </Txt>
      {s.time ? (
        <Txt size={sz(84, 90)} weight={800} color={ACCENT} style={{fontFamily: "'Courier New', monospace", ...rise(k2, 20)}}>
          {s.time}
        </Txt>
      ) : null}
      {s.place ? (
        <Txt size={sz(40, 46)} weight={600} color={MUTED} style={{letterSpacing: DIR === 'rtl' ? 0 : 5, textTransform: 'uppercase', ...rise(k3, 20)}}>
          {s.place}
        </Txt>
      ) : null}
    </Center>
  );
};

// מפה: נקודות על המסך (או על תמונת רקע של מפה) ומסלול שמצטייר ביניהן, עם מטוס שנע עליו
export const MapScene: React.FC<P<'map'>> = ({s, f, dur}) => {
  const W = V ? 1080 : 1920;
  const H = V ? 1920 : 1080;
  const pts = s.points.map((p) => ({...p, X: p.x * W, Y: p.y * H}));
  const out = leave(f, dur, 10);
  const draw = progress(f - 15, Math.max(30, dur * 0.7 - 15));
  // אורך כל קטע במסלול
  const segs = pts.slice(1).map((p, i) => Math.hypot(p.X - pts[i].X, p.Y - pts[i].Y));
  const total = segs.reduce((a, b) => a + b, 0) || 1;
  let left = draw * total;
  let plane = pts[0] ? {x: pts[0].X, y: pts[0].Y, a: 0} : null;
  const lines = segs.map((len, i) => {
    const a = pts[i];
    const b = pts[i + 1];
    const t = Math.max(0, Math.min(1, left / len));
    left -= len;
    if (t > 0) plane = {x: a.X + (b.X - a.X) * t, y: a.Y + (b.Y - a.Y) * t, a: (Math.atan2(b.Y - a.Y, b.X - a.X) * 180) / Math.PI};
    return <line key={i} x1={a.X} y1={a.Y} x2={a.X + (b.X - a.X) * t} y2={a.Y + (b.Y - a.Y) * t} stroke={ACCENT} strokeWidth={6} strokeDasharray="18 12" strokeLinecap="round" />;
  });
  return (
    <AbsoluteFill style={{opacity: out}}>
      {!s.bg ? (
        // בלי תמונת מפה: רשת קווים עדינה
        <svg width={W} height={H} style={{position: 'absolute'}}>
          {Array.from({length: 14}).map((_, i) => (
            <line key={'v' + i} x1={(i * W) / 13} y1={0} x2={(i * W) / 13} y2={H} stroke={LINE} strokeWidth={1} />
          ))}
          {Array.from({length: 10}).map((_, i) => (
            <line key={'h' + i} x1={0} y1={(i * H) / 9} x2={W} y2={(i * H) / 9} stroke={LINE} strokeWidth={1} />
          ))}
        </svg>
      ) : null}
      <svg width={W} height={H} style={{position: 'absolute'}}>
        {lines}
        {pts.map((p, i) => {
          const k = stagger(f, i, 6, 10, 12);
          return (
            <g key={i} opacity={k}>
              <circle cx={p.X} cy={p.Y} r={26 * k} fill={rgba(ACCENT, 0.25)} />
              <circle cx={p.X} cy={p.Y} r={11} fill={i === pts.length - 1 ? ACCENT : INK} />
            </g>
          );
        })}
        {s.plane !== false && plane && draw > 0 && draw < 1 ? (
          <g transform={`translate(${plane.x},${plane.y}) rotate(${plane.a})`}>
            <path d="M28 0 L-14 -9 L-8 0 L-14 9 Z M2 0 L-6 -26 L-12 -26 L-6 0 L-12 26 L-6 26 Z" fill="#fff" stroke="#000" strokeWidth={1.5} />
          </g>
        ) : null}
      </svg>
      {pts.map((p, i) => {
        const k = stagger(f, i, 10, 10, 12);
        return (
          <div key={i} style={{position: 'absolute', left: p.X + 24, top: p.Y - 60, opacity: k, transform: `translateY(${(1 - k) * 10}px)`}}>
            <Txt size={sz(40, 44)} weight={800} style={{whiteSpace: 'nowrap', background: panel('rgba(0,0,0,.55)'), padding: '4px 14px', borderRadius: 8}}>
              {p.label}
            </Txt>
          </div>
        );
      })}
      {s.title ? (
        <div style={{position: 'absolute', top: sz(140, 300), left: 0, right: 0, display: 'flex', justifyContent: 'center', ...rise(enter(f, 2))}}>
          <Txt size={sz(56, 64)} weight={900}>{s.title}</Txt>
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

// מספר גדול שעולה ("23")
export const Count: React.FC<P<'count'>> = ({s, f, dur}) => {
  const out = leave(f, dur, 10);
  const n = Math.round(count(f, 6, 36, s.value));
  return (
    <Center k={out} gap={14}>
      <Txt size={sz(240, 260)} weight={900} color={INK} style={{lineHeight: 1, textShadow: `0 0 60px ${rgba(ACCENT, 0.6)}, 0 6px 30px rgba(0,0,0,.8)`}}>
        {`${s.prefix || ''}${n.toLocaleString('en-US')}${s.suffix || ''}`}
      </Txt>
      <Txt size={sz(56, 62)} weight={800} style={rise(enter(f, 20))}>
        {s.label}
      </Txt>
      {s.sub ? (
        <Txt size={sz(34, 40)} weight={500} color={MUTED} style={rise(enter(f, 30))}>
          {s.sub}
        </Txt>
      ) : null}
    </Center>
  );
};

// רשימת שמות – לזכרם. שקט, בלי צבעים חזקים
export const Names: React.FC<P<'names'>> = ({s, f, dur}) => {
  const out = leave(f, dur, 14);
  const cols = V ? 1 : s.names.length > 6 ? 2 : 1;
  const gap = Math.max(4, Math.min(14, Math.floor((dur * 0.55) / Math.max(1, s.names.length))));
  return (
    <Center k={out} gap={30}>
      {s.title ? (
        <Txt size={sz(52, 58)} weight={800} color={GOLD} style={rise(enter(f, 2))}>
          {s.title}
        </Txt>
      ) : null}
      <div style={{display: 'grid', gridTemplateColumns: `repeat(${cols}, auto)`, gap: V ? '14px 0' : '18px 90px', direction: DIR}}>
        {s.names.map((n, i) => {
          const k = stagger(f, i, 14, gap, 16);
          return (
            <div key={i} style={{display: 'flex', alignItems: 'baseline', gap: 16, opacity: k, transform: `translateY(${(1 - k) * 12}px)`}}>
              <span style={{width: 10, height: 10, borderRadius: 5, background: GOLD, boxShadow: `0 0 16px ${GOLD}`, display: 'inline-block', flexShrink: 0}} />
              <Txt size={sz(42, 46)} weight={700}>{n.name}</Txt>
              {n.role ? <Txt size={sz(28, 30)} weight={500} color={MUTED}>{n.role}</Txt> : null}
            </div>
          );
        })}
      </div>
      {s.note ? (
        <Txt size={sz(30, 36)} weight={500} color={MUTED} style={rise(enter(f, 14 + s.names.length * gap))}>
          {s.note}
        </Txt>
      ) : null}
    </Center>
  );
};

// ציטוט (רק מילה במילה ממקור מדווח)
export const Quote: React.FC<P<'quote'>> = ({s, f, dur}) => {
  const out = leave(f, dur, 10);
  return (
    <Center k={out} gap={24}>
      {s.photo ? (
        <div style={{width: sz(170, 220), height: sz(170, 220), borderRadius: '50%', overflow: 'hidden', border: `4px solid ${ACCENT}`, ...rise(enter(f, 2))}}>
          <Img src={staticFile(s.photo)} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
        </div>
      ) : null}
      <Txt size={sz(160, 170)} weight={900} color={ACCENT} style={{lineHeight: 0.6, height: sz(70, 80), ...rise(enter(f, 4))}}>
        {DIR === 'rtl' ? '”' : '“'}
      </Txt>
      <Txt size={sz(58, 60)} weight={700} style={{maxWidth: V ? 940 : 1400, fontStyle: 'italic', ...rise(enter(f, 8), 24)}}>
        {s.text}
      </Txt>
      <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 6, ...rise(enter(f, 20))}}>
        <Txt size={sz(38, 42)} weight={800}>{s.who}</Txt>
        {s.role ? <Txt size={sz(28, 32)} weight={500} color={MUTED}>{s.role}</Txt> : null}
      </div>
    </Center>
  );
};

// ציר שנים: נקודה לכל שנה, נדלקת אחרי השנייה
export const Years: React.FC<P<'years'>> = ({s, f, dur}) => {
  const out = leave(f, dur, 10);
  const n = s.items.length;
  const gap = Math.max(8, Math.floor((dur * 0.6) / Math.max(1, n)));
  return (
    <Center k={out} gap={50}>
      {s.title ? (
        <Txt size={sz(54, 60)} weight={900} style={rise(enter(f, 2))}>
          {s.title}
        </Txt>
      ) : null}
      <div style={{display: 'flex', flexDirection: V ? 'column' : DIR === 'rtl' ? 'row-reverse' : 'row', gap: V ? 34 : 0, width: V ? 'auto' : 1600, position: 'relative'}}>
        {!V ? <div style={{position: 'absolute', top: 31, left: 40, right: 40, height: 3, background: LINE}} /> : null}
        {s.items.map((it, i) => {
          const k = stagger(f, i, 10, gap, 14);
          return (
            <div key={i} style={{flex: 1, display: 'flex', flexDirection: V ? 'row' : 'column', alignItems: 'center', gap: V ? 24 : 16, opacity: 0.25 + 0.75 * k}}>
              <div style={{width: 64, height: 64, borderRadius: 32, background: k > 0.5 ? ACCENT : panel('#222'), border: `3px solid ${INK}`, flexShrink: 0, transform: `scale(${0.7 + 0.3 * k})`}} />
              <div style={{display: 'flex', flexDirection: 'column', alignItems: V ? 'flex-start' : 'center', gap: 6}}>
                <Txt size={sz(48, 52)} weight={900}>{it.year}</Txt>
                <Txt size={sz(28, 34)} weight={500} color={MUTED} style={{maxWidth: V ? 700 : 300}}>
                  {it.text}
                </Txt>
              </div>
            </div>
          );
        })}
      </div>
    </Center>
  );
};

// סיום: שאלה שמזמינה תגובות
export const Question: React.FC<P<'question'>> = ({s, f}) => (
  <Center gap={30}>
    <div style={{width: 140 * enter(f, 2), height: 5, background: ACCENT}} />
    <Txt size={sz(84, 88)} weight={900} style={{maxWidth: V ? 940 : 1500, ...rise(enter(f, 6), 30)}}>
      {s.title}
    </Txt>
    {s.sub ? (
      <Txt size={sz(38, 44)} weight={600} color={MUTED} style={rise(enter(f, 20))}>
        {s.sub}
      </Txt>
    ) : null}
  </Center>
);
