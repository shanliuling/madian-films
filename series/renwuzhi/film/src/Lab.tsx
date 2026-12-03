// 样张：单独看一个镜头（npx remotion still Lab out/x.png --frame=40 --props='{"dusk":true}'）
import React, {useCallback} from 'react';
import {AbsoluteFill, HtmlInCanvas, useCurrentFrame, useVideoConfig} from 'remotion';
import {glow} from '@remotion/effects/glow';
import {noise} from '@remotion/effects/noise';
import {vignette} from '@remotion/effects/vignette';
import {W} from './draw/scene';
import {SHOTS} from './shots';
import {Paint, useFonts} from './ui';

export const Lab: React.FC<{dusk: boolean; look?: string; shot?: 'closeup' | 'hero' | 'hero3' | 'hero3s'}> = ({dusk, shot, look}) => {
  useFonts();
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const Q = width / W;
  const lt = frame / fps;
  // 一段戏：眨眼 → 转头迎风 → 转回皱眉 → 张嘴喊 → 抬眼
  const draw = useCallback(
    (x: CanvasRenderingContext2D) =>
      shot === 'hero3s'
        ? SHOTS.hero3(x, Q, lt, 6, {kind: 'hero3', noTurn: true, look})
        : shot === 'hero3'
        ? SHOTS.hero3(x, Q, lt, 9, {kind: 'hero3'})
        : shot === 'hero'
        ? SHOTS.hero(x, Q, lt, 6, {kind: 'hero', raise: 1, point: 2.3, settle: 4.4, blinks: [0.5, 4.9], gust: [1.6, 4.5]})
        : SHOTS.closeup(x, Q, lt, 6, {
        kind: 'closeup',
        dusk,
        blinks: [0.9, 4.2],
        gust: [1.4, 3.2],
        turns: [
          {at: 1.2, to: -0.8, dur: 0.7},
          {at: 3.4, to: 0, dur: 0.5},
        ],
        frown: [3.8, 6],
        shout: [4.5, 5.1],
        lookUp: 5.5,
      }),
    [Q, lt, dusk, shot, look],
  );
  return (
    <AbsoluteFill style={{background: '#000'}}>
      <HtmlInCanvas width={width} height={height} effects={[glow({radius: 36 * Q, intensity: 0.32, threshold: 0.75, color: '#ffb070'}), vignette({amount: 0.55, radius: 0.65, feather: 0.55, color: '#01020a'}), noise({amount: 0.06, seed: frame % 24, premultiply: true})]}>
        <AbsoluteFill>
          <Paint draw={draw} width={width} height={height} />
        </AbsoluteFill>
      </HtmlInCanvas>
    </AbsoluteFill>
  );
};
