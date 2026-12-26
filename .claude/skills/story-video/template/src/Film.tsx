// הסרטון: רקע → תמונת רקע לסצנה → הסצנה → תגית וחותמת → שכבות קבועות (גרעין, פרקים, כתוביות, חתימה, קריינות).
import React, {useEffect, useState} from 'react';
import {AbsoluteFill, Audio, Sequence, staticFile, delayRender, continueRender, useCurrentFrame} from 'remotion';
import {DATA} from './theme';
import type {Scene} from './types';
import {Backdrop, Photo, Grain, Tag, Stamp, ChapterRail, Captions, Brand, PartBadge} from './parts/frame';
import {FxLayer} from './parts/fx';
import {Layer, useSkinFont, stepped} from './skins/skin';
import {Hook, Shot, DateCard, MapScene, Count, Names, Quote, Years, Question} from './scenes/story';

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

// סוג סצנה → רכיב. סוג חדש: רכיב ב-scenes/, שורה כאן וטיפוס ב-types.ts
const SCENES: {[K in Scene['type']]: React.FC<{s: Extract<Scene, {type: K}>; f: number; dur: number}>} = {
  hook: Hook,
  shot: Shot,
  date: DateCard,
  map: MapScene,
  count: Count,
  names: Names,
  quote: Quote,
  years: Years,
  question: Question,
};

const SceneHost: React.FC<{s: Scene}> = ({s}) => {
  const f = stepped(useCurrentFrame());
  const Comp = SCENES[s.type] as React.FC<{s: Scene; f: number; dur: number}>;
  return (
    <>
      {/* תמונת רקע לסצנה (ב-shot התמונות הן הסצנה עצמה) – מוחשכת יותר כשיש עליה טקסט */}
      {s.bg && s.type !== 'shot' ? <Photo src={s.bg} f={f} dur={s.dur} tone={s.tone} dim={s.dim ?? (s.type === 'map' ? 0.25 : 0.6)} fadeIn={s.from === 0 ? 0 : undefined} /> : null}
      <Comp s={s} f={f} dur={s.dur} />
      {s.tag ? <Tag text={s.tag} f={f} /> : null}
      {s.stamp ? <Stamp text={s.stamp} f={f} /> : null}
      <FxLayer list={s.fx} f={f} dur={s.dur} />
    </>
  );
};

export const Film: React.FC = () => {
  useFont();
  useSkinFont();
  const archive = DATA.scenes.some((s) => s.tone === 'archive');
  return (
    <AbsoluteFill>
      <Backdrop />
      {DATA.scenes.map((s, i) => (
        <Sequence key={i} from={s.from} durationInFrames={s.dur} layout="none">
          <SceneHost s={s} />
        </Sequence>
      ))}
      <Grain strong={archive} />
      <Layer at="top" />
      <ChapterRail />
      <Captions />
      <Brand />
      <PartBadge />
      {DATA.audio ? <Audio src={staticFile(DATA.audio)} /> : null}
    </AbsoluteFill>
  );
};
