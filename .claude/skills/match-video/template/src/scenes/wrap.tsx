// סצנות סיכום: טבלה, נקודות מרכזיות, המשחק הבא.
import React from 'react';
import {Img, staticFile} from 'remotion';
import {DATA, DIR, V, FONT, INK, MUTED, ACCENT, LINE, rgba} from '../theme';
import {panel} from '../skins/skin';
import type {Scene} from '../types';
import {enter, stagger, rise} from '../anim';
import {Txt, Crest, Muted, SceneTitle} from '../parts/basics';
import {Stage, type SceneProps} from './stage';

type Of<K extends Scene['type']> = Extract<Scene, {type: K}>;

// ---- טבלה: השורה של הקבוצה שלנו מודגשת ----
export const Table: React.FC<SceneProps<Of<'table'>>> = ({s, f, dur}) => {
  const W = V ? 940 : 1100;
  const hasPlayed = s.rows.some((r) => r.played !== undefined); // עמודת משחקים רק כשיש נתון
  const hasPhotos = s.rows.some((r) => !!r.photo); // עמודת תמונות רק כשיש תמונה
  const cell = (txt: string, w: number | string, opts: React.CSSProperties = {}) => (
    <div style={{width: w, flex: w === 'auto' ? 1 : undefined, fontFamily: FONT, fontSize: 38, fontWeight: 700, color: INK, direction: DIR, unicodeBidi: 'plaintext', ...opts}}>{txt}</div>
  );
  return (
    <Stage f={f} dur={dur} gap={14}>
      <SceneTitle text={s.title} k={enter(f, 0)} />
      <div style={{display: 'flex', width: W, padding: '0 28px', gap: 20, ...rise(enter(f, 6), 10)}}>
        {cell('#', 70, {color: MUTED, fontSize: 28, textAlign: 'center'})}
        {hasPhotos ? <div style={{width: 64, flexShrink: 0}} /> : null}
        {cell('', 'auto')}
        {hasPlayed ? cell(DATA.ui.played, 110, {color: MUTED, fontSize: 28, textAlign: 'center'}) : null}
        {cell(DATA.ui.points, 110, {color: MUTED, fontSize: 28, textAlign: 'center'})}
      </div>
      {s.rows.map((r, i) => {
        const k = stagger(f, i, 10, 6, 14);
        const hot = !!r.focus;
        return (
          <div
            key={i}
            style={{
              display: 'flex',
              alignItems: 'center',
              width: W,
              padding: '14px 28px',
              gap: 20,
              borderRadius: 14,
              background: hot ? rgba(ACCENT, 0.28) : panel('rgba(12,16,23,0.75)'),
              border: hot ? `2px solid ${ACCENT}` : `1px solid ${LINE}`,
              transform: `translateX(${(1 - k) * (DIR === 'rtl' ? 60 : -60)}px) scale(${hot ? 1 + 0.03 * enter(f, 40, 12) : 1})`,
              opacity: k,
            }}
          >
            {cell(String(r.pos), 70, {textAlign: 'center', color: hot ? INK : MUTED, fontWeight: 900})}
            {r.photo ? (
              <Img src={staticFile(r.photo)} style={{width: 64, height: 64, borderRadius: 32, objectFit: 'cover', flexShrink: 0, border: `2px solid ${hot ? ACCENT : LINE}`}} />
            ) : hasPhotos ? <div style={{width: 64, flexShrink: 0}} /> : null}
            {cell(r.team, 'auto', {fontWeight: hot ? 900 : 600})}
            {hasPlayed ? cell(r.played === undefined ? '' : String(r.played), 110, {textAlign: 'center', color: MUTED}) : null}
            {cell(String(r.pts), 110, {textAlign: 'center', fontWeight: 900})}
          </div>
        );
      })}
    </Stage>
  );
};

// ---- נקודות מרכזיות: כרטיס ממוספר לכל נקודה ----
export const Takeaways: React.FC<SceneProps<Of<'takeaways'>>> = ({s, f, dur}) => (
  <Stage f={f} dur={dur} gap={30}>
    <SceneTitle text={s.title} k={enter(f, 0)} />
    {s.items.map((x, i) => {
      // כל נקודה נכנסת בזמן שווה לאורך הסצנה, כדי ללכת עם הקריינות
      const k = enter(f, 12 + i * Math.max(12, Math.floor((dur - 50) / Math.max(1, s.items.length))), 16);
      return (
        <div key={i} style={{display: 'flex', alignItems: 'center', gap: 30, width: V ? 940 : 1400, padding: '20px 34px', borderRadius: 18, background: panel('rgba(12,16,23,0.8)'), border: `1px solid ${LINE}`, ...rise(k, 26)}}>
          <div style={{width: 76, height: 76, borderRadius: 38, background: ACCENT, display: 'flex', alignItems: 'center', justifyContent: 'center', fontFamily: FONT, fontWeight: 900, fontSize: 42, color: '#fff', flexShrink: 0}}>
            {i + 1}
          </div>
          <Txt size={44} weight={700}>{x}</Txt>
        </div>
      );
    })}
  </Stage>
);

// ---- המשחק הבא ----
export const Next: React.FC<SceneProps<Of<'next'>>> = ({s, f, dur}) => {
  const k = enter(f, 10, 18);
  const us = DATA[DATA.focus];
  return (
    <Stage f={f} dur={dur} gap={40}>
      <SceneTitle text={s.title ?? DATA.ui.next} k={enter(f, 0)} />
      <div style={{display: 'flex', alignItems: 'center', gap: V ? 40 : 70, opacity: k, transform: `scale(${0.85 + 0.15 * k})`}}>
        <Crest src={us.crest} short={us.short} color={ACCENT} size={V ? 240 : 200} />
        <span style={{fontFamily: FONT, fontWeight: 300, fontSize: 90, color: MUTED}}>{DATA.ui.vs}</span>
        <Crest src={s.crest} short={s.short ?? s.opponent.slice(0, 3).toUpperCase()} color="#D9DDE4" size={V ? 240 : 200} />
      </div>
      <div style={{display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 12, ...rise(enter(f, 22), 16)}}>
        <Txt size={64} weight={900}>{s.opponent}</Txt>
        <Muted size={34}>{[s.date, s.competition, s.venue].filter(Boolean).join(' · ')}</Muted>
      </div>
    </Stage>
  );
};
