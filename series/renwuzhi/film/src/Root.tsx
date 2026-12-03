import React from 'react';
import {Composition} from 'remotion';
import {durationOf, Film} from './Film';
import {yuefei} from './episodes/yuefei';
import {Lab} from './Lab';
import {Cover, YUEFEI_COVER} from './Cover';

const EPISODES = [yuefei];

export const Root: React.FC = () => (
  <>
    {EPISODES.map((ep) => (
      <Composition key={ep.id} id={ep.id} component={Film} defaultProps={{ep}} width={1920} height={1080} fps={30} durationInFrames={durationOf(ep)} />
    ))}
    {(['3x4', '4x3'] as const).map((ratio) => (
      <Composition key={ratio} id={`CoverYueFei${ratio.replace('x', '')}`} component={Cover} defaultProps={{spec: YUEFEI_COVER, ratio}} width={ratio === '3x4' ? 1080 : 1440} height={ratio === '3x4' ? 1440 : 1080} fps={30} durationInFrames={1} />
    ))}
    <Composition id="Lab" component={Lab} defaultProps={{dusk: true}} width={1920} height={1080} fps={30} durationInFrames={270} />
  </>
);
