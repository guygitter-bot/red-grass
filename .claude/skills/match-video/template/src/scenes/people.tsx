// סצנות של אנשים ורגעים: שחקן המשחק, רגע מפתח, ציטוט.
import React from 'react';
import {Img, staticFile} from 'remotion';
import {DATA, V, FONT, INK, MUTED, ACCENT, TEAM_COLOR, rgba, SKIN} from '../theme';
import {skinText, words, ON_ACCENT} from '../skins/skin';
import type {Scene} from '../types';
import {enter, stagger, rise, count, progress} from '../anim';
import {Txt, Crest, Muted, PhotoCard} from '../parts/basics';
import {PhotoBg} from '../parts/frame';
import {Stage, type SceneProps} from './stage';

type Of<K extends Scene['type']> = Extract<Scene, {type: K}>;

// ---- שחקן המשחק: תמונה, ציון, נקודות ----
export const Player: React.FC<SceneProps<Of<'player'>>> = ({s, f, dur}) => {
  const color = TEAM_COLOR[s.side ?? DATA.focus];
  const kPic = enter(f, 4, 18);
  const rating = s.rating ? count(f, 18, 30, s.rating, Math.max(0, s.rating - 3)) : 0;
  const t = DATA[s.side ?? DATA.focus];
  return (
    <Stage f={f} dur={dur}>
      <div style={{display: 'flex', flexDirection: V ? 'column' : 'row', alignItems: 'center', gap: V ? 40 : 90}}>
        {s.photo ? (
          <PhotoCard src={s.photo} w={V ? 560 : 460} h={V ? 640 : 560} k={kPic} tilt={-1.5} zoom={1 + 0.05 * progress(f, dur)} />
        ) : (
          <div style={{opacity: kPic}}>
            <Crest src={t.crest} short={t.short} color={color} size={380} />
          </div>
        )}
        <div style={{display: 'flex', flexDirection: 'column', gap: 22, maxWidth: 900, alignItems: V ? 'center' : undefined}}>
          {s.role ? <div style={rise(enter(f, 8), 16)}><Txt size={32} weight={700} color={color}>{s.role}</Txt></div> : null}
          <div style={rise(enter(f, 12), 20)}><Txt size={84} weight={900}>{s.name}</Txt></div>
          {s.rating ? (
            <div style={{display: 'flex', alignItems: 'center', gap: 18, ...rise(enter(f, 18), 16)}}>
              <div style={{padding: '6px 22px', borderRadius: 12, background: color, fontFamily: FONT, fontWeight: 900, fontSize: 56, color: ON_ACCENT, direction: 'ltr'}}>
                {rating.toFixed(1)}
              </div>
              <Muted size={30}>{DATA.ui.rating}</Muted>
            </div>
          ) : null}
          {s.facts.map((x, i) => (
            <div key={i} style={{display: 'flex', alignItems: 'center', gap: 16, ...rise(stagger(f, i, 34, 10), 18)}}>
              <div style={{width: 12, height: 12, borderRadius: 6, background: color, flexShrink: 0}} />
              <Txt size={40} weight={600}>{x}</Txt>
            </div>
          ))}
        </div>
      </div>
    </Stage>
  );
};

// ---- רגע מפתח: תמונה מלאה ברקע, דקה גדולה, כותרת ----
export const Moment: React.FC<SceneProps<Of<'moment'>>> = ({s, f, dur}) => (
  <>
    {s.photo ? <PhotoBg src={s.photo} f={f} dur={dur} dim={s.dim ?? 0.5} /> : null}
    <Stage f={f} dur={dur} gap={24}>
      {s.min ? (
        <div style={{...rise(enter(f, 6), 24)}}>
          <span style={{fontFamily: FONT, fontWeight: 900, fontSize: 170, color: ACCENT, textShadow: `0 0 50px ${rgba(ACCENT, 0.6)}`, direction: 'ltr', display: 'inline-block', ...skinText(170, ACCENT)}}>
            {`${s.min}′`}
          </span>
        </div>
      ) : null}
      <div style={{...rise(enter(f, 14), 20), maxWidth: V ? 940 : 1500}}>
        <Txt size={76} weight={900} style={{textAlign: 'center'}}>{s.title}</Txt>
      </div>
      {s.text ? (
        <div style={{...rise(enter(f, 24), 16), maxWidth: V ? 900 : 1300}}>
          <Txt size={40} weight={500} color={MUTED} style={{textAlign: 'center'}}>{s.text}</Txt>
        </div>
      ) : null}
    </Stage>
  </>
);

// ---- ציטוט ----
export const Quote: React.FC<SceneProps<Of<'quote'>>> = ({s, f, dur}) => {
  const k = enter(f, 6, 18);
  return (
    <Stage f={f} dur={dur}>
      <div style={{display: 'flex', flexDirection: V ? 'column' : 'row', alignItems: 'center', gap: V ? 30 : 70, maxWidth: V ? 940 : 1600}}>
        {s.photo ? (
          <div style={{width: 300, height: 300, borderRadius: 150, overflow: 'hidden', border: `5px solid ${ACCENT}`, flexShrink: 0, opacity: k, boxShadow: `0 0 50px ${rgba(ACCENT, 0.45)}`}}>
            <Img src={staticFile(s.photo)} style={{width: '100%', height: '100%', objectFit: 'cover'}} />
          </div>
        ) : null}
        <div style={{display: 'flex', flexDirection: 'column', gap: 26}}>
          <span style={{fontFamily: 'Georgia, serif', fontSize: 200, lineHeight: 0.5, color: ACCENT, height: 90, opacity: k}}>“</span>
          <div style={rise(k, 20)}><Txt size={58} weight={700}>{s.text}</Txt></div>
          <div style={{display: 'flex', gap: 16, alignItems: 'baseline', ...rise(enter(f, 22), 14)}}>
            <Txt size={36} weight={800} color={INK}>{`— ${s.who}`}</Txt>
            {s.role ? <Muted size={30}>{s.role}</Muted> : null}
          </div>
        </div>
      </div>
    </Stage>
  );
};

// ---- הוק: הסצנה הראשונה בסרטון קצר. הטקסט כבר מלא בפריים הראשון (בלי כניסה שקופה) –
// הפריים הראשון הוא גם מה שרואים כשהסרטון נעצר בפיד. *מילה* בכותרת = מודגשת בצבע ההדגשה.
export const Hook: React.FC<SceneProps<Of<'hook'>>> = ({s, f, dur}) => {
  const punch = 1 + 0.06 * (1 - enter(f, 0, 8)); // "אגרוף" קטן של זום, בלי שקיפות
  const {textShadow, color, filter} = skinText(V ? 112 : 108, ACCENT);
  const skinAccent = SKIN ? {textShadow, filter, ...(color ? {color} : {})} : {};
  const parts = s.title.split(/(\*[^*]+\*)/).filter(Boolean);
  return (
    <>
      {s.photo ? <PhotoBg src={s.photo} f={f} dur={dur} dim={s.dim ?? 0.55} instant /> : null}
      <Stage f={f} dur={dur} gap={26}>
        {s.kicker ? (
          <Txt size={V ? 40 : 36} weight={800} color={ACCENT} style={{textAlign: 'center', letterSpacing: 2, textTransform: 'uppercase'}}>
            {s.kicker}
          </Txt>
        ) : null}
        <div style={{maxWidth: V ? 900 : 1500, transform: `scale(${punch})`, textAlign: 'center'}}>
          <span style={{fontFamily: FONT, fontWeight: 900, fontSize: V ? 112 : 108, lineHeight: 1.04, color: INK, textShadow: '0 6px 34px rgba(0,0,0,.85)', ...skinText(V ? 112 : 108, INK)}}>
            {parts.map((x, i) =>
              x.startsWith('*') ? (
                <span key={i} style={{color: ACCENT, ...skinAccent}}>{words(x.slice(1, -1), 108, i)}</span>
              ) : (
                <React.Fragment key={i}>{words(x, 108, i)}</React.Fragment>
              ),
            )}
          </span>
        </div>
        {s.sub ? (
          <div style={{...rise(enter(f, 18), 16), maxWidth: V ? 900 : 1300}}>
            <Txt size={44} weight={600} color={MUTED} style={{textAlign: 'center'}}>{s.sub}</Txt>
          </div>
        ) : null}
      </Stage>
    </>
  );
};
