// הסרטון: רקע → תמונות רקע של סצנות → סצנות → שכבות קבועות (פרקים, תוצאה, כתוביות).
import React, {useEffect, useState} from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile, delayRender, continueRender} from 'remotion';
import {DATA} from './theme';
import type {Scene} from './types';
import {Pitch, PhotoBg, ChapterRail, ScoreBug, Captions, Brand} from './parts/frame';
import {FxLayer} from './parts/fx';
import {Layer, useSkinFont, stepped} from './skins/skin';
import {Opener, Scoreline, Timeline, Stats} from './scenes/match';
import {Player, Moment, Quote, Hook} from './scenes/people';
import {Table, Takeaways, Next} from './scenes/wrap';
import {useCurrentFrame} from 'remotion';

// טעינת הגופן לפני הפריים הראשון
const useFont = () => {
  const [handle] = useState(() => delayRender('font'));
  useEffect(() => {
    const face = new FontFace('Rubik', `url(${staticFile('fonts/Rubik.ttf')})`, {weight: '300 900'});
    face
      .load()
      .then((ff) => {
        (document.fonts as unknown as {add: (x: FontFace) => void}).add(ff);
        continueRender(handle);
      })
      .catch(() => {
        continueRender(handle);
      });
  }, [handle]);
};

// סוג סצנה → רכיב
const SCENES: {[K in Scene['type']]: React.FC<{s: Extract<Scene, {type: K}>; f: number; dur: number}>} = {
  opener: Opener,
  hook: Hook,
  scoreline: Scoreline,
  timeline: Timeline,
  stats: Stats,
  player: Player,
  moment: Moment,
  quote: Quote,
  table: Table,
  takeaways: Takeaways,
  next: Next,
};

const SceneHost: React.FC<{s: Scene}> = ({s}) => {
  const f = stepped(useCurrentFrame());
  const Comp = SCENES[s.type] as React.FC<{s: Scene; f: number; dur: number}>;
  return (
    <>
      {/* תמונת רקע כללית לסצנה (ברגע מפתח התמונה היא חלק מהסצנה עצמה) */}
      {s.bg && s.type !== 'moment' && s.type !== 'hook' ? <PhotoBg src={s.bg} f={f} dur={s.dur} dim={s.dim ?? 0.62} /> : null}
      <Comp s={s} f={f} dur={s.dur} />
      <FxLayer list={s.fx} f={f} dur={s.dur} />
    </>
  );
};

export const Film: React.FC = () => {
  useFont();
  useSkinFont();
  return (
    <AbsoluteFill>
      <Pitch />
      {DATA.scenes.map((s, i) => (
        <Sequence key={i} from={s.from} durationInFrames={s.dur} layout="none">
          <SceneHost s={s} />
        </Sequence>
      ))}
      <Layer at="top" />
      <ChapterRail />
      <ScoreBug />
      <Captions />
      <Brand />
      {DATA.audio ? <Audio src={staticFile(DATA.audio)} /> : null}
    </AbsoluteFill>
  );
};
