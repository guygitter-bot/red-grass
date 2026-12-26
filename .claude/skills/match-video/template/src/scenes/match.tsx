// סצנות של המשחק עצמו: פתיחה, שערים, ציר זמן, סטטיסטיקות.
import React from 'react';
import {DATA, DIR, V, FONT, INK, MUTED, LINE, TEAM_COLOR, ACCENT, rgba} from '../theme';
import {panel} from '../skins/skin';
import type {Scene, Side} from '../types';
import {enter, stagger, rise, count} from '../anim';
import {Txt, Crest, Muted, SceneTitle} from '../parts/basics';
import {Stage, type SceneProps} from './stage';

type Of<K extends Scene['type']> = Extract<Scene, {type: K}>;

// ---- פתיחה: שתי הקבוצות, התוצאה במרכז ----
export const Opener: React.FC<SceneProps<Of<'opener'>>> = ({s, f, dur}) => {
  const kHead = enter(f, 4);
  const kHome = enter(f, 14, 18), kAway = enter(f, 20, 18);
  const kScore = enter(f, 34, 16);
  const team = (side: Side, k: number) => {
    const t = DATA[side];
    const dx = V ? 0 : (side === 'home') === (DIR === 'rtl') ? 1 : -1; // נכנס מהצד שלו
    return (
      <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: V ? 14 : 22, width: V ? 900 : 460, opacity: k, transform: `translateX(${(1 - k) * 80 * dx}px) scale(${V ? 0.9 + 0.1 * k : 1})`}}>
        <Crest src={t.crest} short={t.short} color={TEAM_COLOR[side]} size={V ? 200 : 230} />
        <Txt size={52} weight={800} style={{textAlign: 'center'}}>{t.name}</Txt>
      </div>
    );
  };
  return (
    <Stage f={f} dur={dur} gap={46}>
      <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 10, ...rise(kHead, 20)}}>
        {s.kicker ? <Txt size={34} weight={700} color={ACCENT}>{s.kicker}</Txt> : null}
        <Muted size={36}>{`${DATA.competition} · ${DATA.date}`}</Muted>
      </div>
      {/* לאורך: הקבוצות אחת מעל השנייה והתוצאה ביניהן */}
      <div style={{display: 'flex', flexDirection: V ? 'column' : 'row', alignItems: 'center', gap: V ? 20 : 60}}>
        {team('home', kHome)}
        <div style={{display: 'flex', alignItems: 'center', gap: 28, opacity: kScore, transform: `scale(${0.7 + 0.3 * kScore})`, direction: DIR}}>
          <span style={{fontFamily: FONT, fontWeight: 900, fontSize: 190, color: INK, textShadow: `0 0 40px ${rgba(TEAM_COLOR.home, 0.6)}`}}>{DATA.score?.[0] ?? ""}</span>
          <span style={{fontFamily: FONT, fontWeight: 300, fontSize: 120, color: MUTED}}>–</span>
          <span style={{fontFamily: FONT, fontWeight: 900, fontSize: 190, color: INK, textShadow: `0 0 40px ${rgba(TEAM_COLOR.away, 0.6)}`}}>{DATA.score?.[1] ?? ""}</span>
        </div>
        {team('away', kAway)}
      </div>
      <div style={rise(enter(f, 46), 16)}>
        <Muted size={32}>{DATA.venue}</Muted>
      </div>
    </Stage>
  );
};

// ---- שערים: עמודה לכל קבוצה ----
export const Scoreline: React.FC<SceneProps<Of<'scoreline'>>> = ({s, f, dur}) => {
  const col = (side: Side) => {
    const goals = s.goals.filter((g) => g.side === side);
    const order = s.goals.indexOf.bind(s.goals);
    return (
      <div style={{flex: 1, display: 'flex', flexDirection: 'column', gap: 22, alignItems: 'center'}}>
        <div style={{display: 'flex', alignItems: 'center', gap: 16, ...rise(enter(f, 6), 16)}}>
          <Crest src={DATA[side].crest} short={DATA[side].short} color={TEAM_COLOR[side]} size={70} />
          <Txt size={40} weight={800}>{DATA[side].name}</Txt>
        </div>
        {goals.length === 0 ? <Muted size={34}>—</Muted> : null}
        {goals.map((g, i) => {
          const k = stagger(f, order(g), 22, 16, 16);
          return (
            <div
              key={i}
              style={{
                display: 'flex',
                alignItems: 'center',
                gap: 20,
                padding: '14px 28px',
                borderRadius: 14,
                background: panel('rgba(12,16,23,0.8)'),
                borderInlineStart: `6px solid ${TEAM_COLOR[side]}`,
                minWidth: 520,
                ...rise(k, 24),
              }}
            >
              <span style={{fontFamily: FONT, fontWeight: 900, fontSize: 40, color: TEAM_COLOR[side], minWidth: 90, direction: 'ltr', textAlign: 'center'}}>{`${g.min}′`}</span>
              <Txt size={42} weight={700}>{g.who}</Txt>
              {g.note ? <Muted size={28}>{`(${g.note})`}</Muted> : null}
            </div>
          );
        })}
      </div>
    );
  };
  return (
    <Stage f={f} dur={dur}>
      <SceneTitle text={s.title} k={enter(f, 0)} />
      <div style={{display: 'flex', flexDirection: V ? 'column' : 'row', width: '100%', gap: V ? 40 : 60, alignItems: V ? 'center' : 'flex-start'}}>
        {col('home')}
        <div style={V ? {height: 2, width: '80%', background: LINE} : {width: 2, alignSelf: 'stretch', background: LINE}} />
        {col('away')}
      </div>
    </Stage>
  );
};

// ---- ציר זמן: הפס מתמלא, וכל אירוע קופץ כשהזמן מגיע אליו ----
const Mark: React.FC<{kind: Of<'timeline'>['events'][number]['kind']; color: string}> = ({kind, color}) => {
  if (kind === 'yellow' || kind === 'red')
    return <div style={{width: 24, height: 34, borderRadius: 4, background: kind === 'yellow' ? '#F5C518' : '#E0242B', transform: 'rotate(8deg)'}} />;
  if (kind === 'sub')
    return (
      <svg width={36} height={36} viewBox="0 0 36 36">
        <path d="M10 26 V10 M4 16 L10 10 L16 16" stroke="#3DDC84" strokeWidth={4} fill="none" strokeLinecap="round" />
        <path d="M26 10 V26 M20 20 L26 26 L32 20" stroke="#FF5A5A" strokeWidth={4} fill="none" strokeLinecap="round" />
      </svg>
    );
  if (kind === 'var')
    return <div style={{padding: '2px 8px', borderRadius: 6, border: `2px solid ${INK}`, fontFamily: FONT, fontWeight: 800, fontSize: 18, color: INK}}>VAR</div>;
  return (
    <div style={{width: 40, height: 40, borderRadius: 20, background: color, boxShadow: `0 0 24px ${rgba(color, 0.8)}`, display: 'flex', alignItems: 'center', justifyContent: 'center'}}>
      <div style={{width: 16, height: 16, borderRadius: 8, background: '#fff'}} />
    </div>
  );
};

export const Timeline: React.FC<SceneProps<Of<'timeline'>>> = ({s, f, dur}) => {
  const len = s.length ?? 90;
  const W = V ? 900 : 1500;
  const t = count(f, 14, Math.max(30, dur - 40), len);
  const x = (min: number) => (Math.min(min, len) / len) * W;
  const side = DIR === 'rtl' ? 'right' : 'left';
  return (
    <Stage f={f} dur={dur} gap={30}>
      <SceneTitle text={s.title} k={enter(f, 0)} />
      <div style={{position: 'relative', width: W, height: 380}}>
        {/* הפס */}
        <div style={{position: 'absolute', top: 186, [side]: 0, width: W, height: 8, borderRadius: 4, background: LINE}} />
        <div style={{position: 'absolute', top: 186, [side]: 0, width: x(t), height: 8, borderRadius: 4, background: ACCENT}} />
        {[0, 45, len].map((m) => (
          <div key={m} style={{position: 'absolute', top: 206, [side]: x(m) - 40, width: 80, textAlign: 'center', fontFamily: FONT, fontSize: 26, fontWeight: 700, color: MUTED}}>
            {`${m}′`}
          </div>
        ))}
        {s.events.map((e, i) => {
          const k = enter(f, 14 + (Math.min(e.min, len) / len) * Math.max(30, dur - 40), 10);
          const up = e.side === 'home';
          return (
            <div
              key={i}
              style={{
                position: 'absolute',
                [side]: x(e.min) - 110,
                width: 220,
                top: up ? 0 : 230,
                height: 160,
                display: 'flex',
                flexDirection: up ? 'column' : 'column-reverse',
                alignItems: 'center',
                justifyContent: 'flex-end',
                gap: 8,
                opacity: k,
                transform: `scale(${0.6 + 0.4 * k})`,
              }}
            >
              <Txt size={26} weight={700} style={{textAlign: 'center'}}>{e.who}</Txt>
              <span style={{fontFamily: FONT, fontSize: 24, fontWeight: 800, color: TEAM_COLOR[e.side]}}>{`${e.min}′`}</span>
              <Mark kind={e.kind} color={TEAM_COLOR[e.side]} />
            </div>
          );
        })}
      </div>
    </Stage>
  );
};

// ---- סטטיסטיקות: פסים שגדלים מהמרכז לשני הצדדים ----
export const Stats: React.FC<SceneProps<Of<'stats'>>> = ({s, f, dur}) => {
  const HALF = V ? 420 : 560;
  return (
    <Stage f={f} dur={dur} gap={26}>
      <SceneTitle text={s.title} k={enter(f, 0)} />
      <div style={{display: 'flex', width: HALF * 2 + 40, justifyContent: 'space-between', ...rise(enter(f, 6), 12)}}>
        <Txt size={34} weight={800} color={TEAM_COLOR.home}>{DATA.home.name}</Txt>
        <Txt size={34} weight={800} color={TEAM_COLOR.away}>{DATA.away.name}</Txt>
      </div>
      {s.rows.map((r, i) => {
        const k = stagger(f, i, 14, 9, 22);
        const sum = Math.max(r.home + r.away, 0.0001);
        // אותו מספר ספרות אחרי הנקודה כמו בנתון (1.83 נשאר 1.83)
        const dec = (v: number) => (String(v).split('.')[1] ?? '').length;
        const fmt = (v: number) => `${(v * k).toFixed(dec(v))}${r.unit ?? ''}`;
        const bar = (v: number, sd: Side) => (
          <div style={{width: HALF, display: 'flex', justifyContent: sd === 'home' ? 'flex-end' : 'flex-start'}}>
            <div style={{width: (v / sum) * HALF * k, height: 22, borderRadius: 11, background: TEAM_COLOR[sd], opacity: v >= sum - v ? 1 : 0.55}} />
          </div>
        );
        return (
          <div key={i} style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 8, opacity: Math.min(1, k * 2)}}>
            <div style={{display: 'flex', width: HALF * 2 + 40, justifyContent: 'space-between', alignItems: 'baseline'}}>
              <span style={{fontFamily: FONT, fontWeight: 900, fontSize: 40, color: INK, direction: 'ltr'}}>{fmt(r.home)}</span>
              <Txt size={32} weight={600} color={MUTED}>{r.label}</Txt>
              <span style={{fontFamily: FONT, fontWeight: 900, fontSize: 40, color: INK, direction: 'ltr'}}>{fmt(r.away)}</span>
            </div>
            <div style={{display: 'flex', gap: 40, direction: DIR}}>
              {bar(r.home, 'home')}
              {bar(r.away, 'away')}
            </div>
          </div>
        );
      })}
    </Stage>
  );
};
