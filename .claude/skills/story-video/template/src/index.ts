import React from 'react';
import {Composition, registerRoot} from 'remotion';
import {Film} from './Film';
import {DATA} from './theme';

const Root: React.FC = () =>
  React.createElement(Composition, {
    id: 'Story',
    component: Film,
    durationInFrames: Math.max(1, DATA.total),
    fps: DATA.fps,
    width: DATA.width,
    height: DATA.height,
  });

registerRoot(Root);
