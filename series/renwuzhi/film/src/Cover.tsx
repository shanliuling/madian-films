// 封面（系列通用模板，用户选定 D 款）：主角特写在右，字在左下 / 左侧
// 网格：印章、字、系列名都对齐同一条左边线；印章不转、不压人物；字左对齐，旁边一道朱砂竖线
// 3x4 = 1080×1440（小红书），4x3 = 1440×1080（抖音）
import React, {useCallback} from 'react';
import {AbsoluteFill} from 'remotion';
import {H, W} from './draw/scene';
import {Scene, SHOTS} from './shots';
import {goldStyle, Paint, redStyle, useFonts} from './ui';

export type Ratio = '3x4' | '4x3';
type Line = {text: string; tone: 'red' | 'gold' | 'white'; size: number};
export type CoverSpec = {
  scene: Exclude<Scene, {kind: 'map'}>; // 用片子里的镜头画背景
  lt: number; // 取镜头里的第几秒
  dur: number;
  focus: [number, number]; // 主角脸在镜头里的位置（逻辑 1280×720）
  zoom?: {[r in Ratio]: number};
  at: {[r in Ratio]: [number, number]}; // 脸放到封面的哪里（0..1）
  lines: Line[]; // 钩子，从上到下，第一行最大
  name: string; // 印章里的人名
  years: string; // 生卒
};

const M = 84; // 左边线

const tone = (l: Line, s: number): React.CSSProperties =>
  l.tone === 'gold' ? goldStyle : l.tone === 'red' ? redStyle(s * 0.08) : {color: '#fff', WebkitTextStroke: `${s * 0.08}px #120806`, paintOrder: 'stroke fill', textShadow: '0 6px 18px rgba(0,0,0,0.7)'};

export const Cover: React.FC<{spec: CoverSpec; ratio: Ratio}> = ({spec, ratio}) => {
  useFonts();
  const tall = ratio === '3x4';
  const cw = tall ? 1080 : 1440;
  const ch = tall ? 1440 : 1080;
  const draw = useCallback(
    (x: CanvasRenderingContext2D) => {
      const Q = Math.max(cw / W, ch / H) * (spec.zoom?.[ratio] ?? 1);
      const off = document.createElement('canvas');
      off.width = Math.ceil(W * Q);
      off.height = Math.ceil(H * Q);
      SHOTS[spec.scene.kind](off.getContext('2d')!, Q, spec.lt, spec.dur, spec.scene);
      const [ax, ay] = spec.at[ratio];
      const dx = Math.min(0, Math.max(cw - off.width, ax * cw - spec.focus[0] * Q));
      // 竖版允许往上推，底下空出来的地方由压暗渐变接住（字就放在那里）
      const dy = Math.min(0, Math.max(ch - off.height - (tall ? ch * 0.22 : 0), ay * ch - spec.focus[1] * Q));
      x.fillStyle = '#06040a';
      x.fillRect(0, 0, cw, ch);
      x.drawImage(off, dx, dy);
      // 画面下沿渐隐，接住空出来的底
      const by = dy + off.height;
      if (by < ch) {
        const g = x.createLinearGradient(0, by - 260, 0, by);
        g.addColorStop(0, 'rgba(6,4,10,0)');
        g.addColorStop(1, 'rgba(6,4,10,1)');
        x.fillStyle = g;
        x.fillRect(0, by - 260, cw, 262);
      }
    },
    [spec, ratio, cw, ch, tall],
  );
  const k = tall ? 1 : 0.86;
  return (
    <AbsoluteFill style={{background: '#000'}}>
      <Paint draw={draw} width={cw} height={ch} />
      {/* 字那一侧压暗：竖版从下往上，横版从左往右 */}
      <AbsoluteFill style={{background: `linear-gradient(${tall ? '0deg' : '90deg'}, rgba(6,4,4,0.9) 0%, rgba(6,4,4,0.6) 28%, rgba(6,4,4,0) 55%)`}} />
      <AbsoluteFill style={{boxShadow: 'inset 0 0 200px 30px rgba(0,0,0,0.6)'}} />
      {/* 左上：朱砂印 + 生卒 */}
      <div style={{position: 'absolute', left: M, top: M, display: 'flex', gap: 14, alignItems: 'flex-start'}}>
        <div
          style={{
            writingMode: 'vertical-rl',
            fontFamily: 'TitleSerif',
            fontSize: 70 * k,
            letterSpacing: 8,
            color: '#f8eee2',
            background: '#b3261e',
            padding: `${20 * k}px ${13 * k}px`,
            borderRadius: 6,
            boxShadow: 'inset 0 0 0 4px #b3261e, inset 0 0 0 7px rgba(248,238,226,0.85), 0 8px 20px rgba(0,0,0,0.5)',
          }}
        >
          {spec.name}
        </div>
        <div style={{writingMode: 'vertical-rl', textOrientation: 'upright', marginTop: 10, fontFamily: 'TitleSerif', fontSize: 26 * k, letterSpacing: 2, color: 'rgba(242,234,220,0.9)', textShadow: '0 2px 8px rgba(0,0,0,0.9)'}}>{spec.years}</div>
      </div>
      {/* 钩子：左对齐，左边一道朱砂竖线 */}
      <div
        style={{
          position: 'absolute',
          left: M,
          ...(tall ? {bottom: 170} : {top: 0, bottom: 0, justifyContent: 'center'}),
          display: 'flex',
          flexDirection: 'column',
        }}
      >
        <div style={{display: 'flex', gap: 30 * k, alignItems: 'stretch'}}>
          <div style={{width: 10 * k, background: '#b3261e', borderRadius: 2, boxShadow: '0 4px 12px rgba(0,0,0,0.5)'}} />
          <div style={{display: 'flex', flexDirection: 'column', alignItems: 'flex-start', gap: 10 * k, fontFamily: 'TitleSerif', lineHeight: 1.08}}>
            {spec.lines.map((l, i) => {
              const s = l.size * k;
              return (
                <div key={i} style={{fontSize: s, letterSpacing: s * 0.04, marginRight: -s * 0.04, whiteSpace: 'nowrap', ...tone(l, s)}}>
                  {l.text}
                </div>
              );
            })}
          </div>
        </div>
      </div>
      {/* 系列名：同一条左边线 */}
      <div style={{position: 'absolute', left: M, bottom: tall ? 96 : 70, fontFamily: 'UISans', fontSize: 26 * k, letterSpacing: 10, color: 'rgba(242,234,220,0.8)', textShadow: '0 2px 8px rgba(0,0,0,0.9)'}}>
        码点小人 · 历史人物志
      </div>
    </AbsoluteFill>
  );
};

// 01 岳飞：牢房特写，正脸皱眉
export const YUEFEI_COVER: CoverSpec = {
  scene: {kind: 'closeup', jail: true, frown: [0, 9]},
  lt: 2,
  dur: 5,
  focus: [800, 330],
  zoom: {'3x4': 1, '4x3': 1.15},
  at: {'3x4': [0.56, 0.24], '4x3': [0.7, 0.46]},
  lines: [
    {text: '证据呢？', tone: 'white', size: 170},
    {text: '莫须有', tone: 'gold', size: 130},
  ],
  name: '岳飞',
  years: '1103—1142',
};
