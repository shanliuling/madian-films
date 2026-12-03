import React, {useEffect, useLayoutEffect, useRef, useState} from 'react';
import {continueRender, delayRender, Easing, interpolate, staticFile} from 'remotion';

export const clamp = {extrapolateLeft: 'clamp', extrapolateRight: 'clamp'} as const;

export const goldStyle: React.CSSProperties = {
  backgroundImage: 'linear-gradient(180deg, #fff0c2 0%, #ffd27a 45%, #e9a23f 100%)',
  WebkitBackgroundClip: 'text',
  backgroundClip: 'text',
  color: 'transparent',
  // 父元素的黑色 textShadow 会透过透明字形把金色弄浑，金字只用 drop-shadow
  textShadow: 'none',
  filter: 'drop-shadow(0 4px 10px rgba(0,0,0,0.85)) drop-shadow(0 0 18px rgba(255,170,70,0.35))',
};

// 朱砂红 + 墨色粗描边：术语、数字、关键词；金色只留给原话
export const redStyle = (stroke: number): React.CSSProperties => ({
  color: '#d92b1d',
  WebkitTextStroke: `${stroke}px #170a07`,
  paintOrder: 'stroke fill',
  textShadow: '0 6px 16px rgba(0,0,0,0.75)',
});

export const useFonts = () => {
  const [handle] = useState(() => delayRender('fonts'));
  useEffect(() => {
    const faces = [
      new FontFace('TitleSerif', `url(${staticFile('fonts/SourceHanSerifSC-Heavy.ttf')})`),
      new FontFace('UISans', `url(${staticFile('fonts/NotoSansSC-Medium.otf')})`),
    ];
    Promise.all(faces.map((f) => f.load())).then((loaded) => {
      loaded.forEach((f) => document.fonts.add(f));
      continueRender(handle);
    });
  }, [handle]);
};

// 每个 canvas 在自己的子组件里绘制：子组件的 layout effect 先于外层 HtmlInCanvas 执行
export const Paint: React.FC<{draw: (x: CanvasRenderingContext2D) => void; width: number; height: number}> = ({draw, width, height}) => {
  const ref = useRef<HTMLCanvasElement>(null);
  useLayoutEffect(() => {
    const x = ref.current!.getContext('2d')!;
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.clearRect(0, 0, width, height);
    draw(x);
  }, [draw, width, height]);
  return <canvas ref={ref} width={width} height={height} style={{position: 'absolute', inset: 0, width: '100%', height: '100%'}} />;
};

export type Sub = {from: number; to: number; parts: {text: string; gold?: boolean; red?: boolean}[]; center?: boolean};

export const Subtitle: React.FC<{t: number; sub: Sub}> = ({t, sub}) => {
  // 快进快出：0.12 秒弹入，0.1 秒消失
  const k = interpolate(t, [sub.from, sub.from + 0.12, sub.to - 0.1, sub.to], [0, 1, 1, 0], clamp);
  if (k <= 0) return null;
  let ci = 0;
  let gi = 0;
  return (
    <div
      style={{
        position: 'absolute',
        ...(sub.center ? {left: 0, right: 0, top: 500, textAlign: 'center' as const} : {left: 0, right: 0, bottom: 104, textAlign: 'center' as const}),
        fontFamily: 'TitleSerif',
        fontSize: sub.center ? 76 : 66,
        letterSpacing: 4,
        color: '#fff',
        WebkitTextStroke: '7px rgba(14,8,6,0.92)',
        paintOrder: 'stroke fill',
        textShadow: '0 4px 12px rgba(0,0,0,0.7)',
        opacity: k,
        transform: `scale(${1 + (1 - k) * 0.12})`,
        transformOrigin: '50% 50%',
        filter: `blur(${(1 - k) * 6}px)`,
        whiteSpace: 'nowrap',
      }}
    >
      {sub.parts.map((p, i) => (
        <span key={i}>
          {p.text.split('').map((ch) => {
            const j = ci++;
            // 金字按自身序号依次弹出，入场时就开始
            const g0 = p.gold || p.red ? sub.from + 0.08 + gi++ * 0.06 : 0;
            const pop = p.gold || p.red ? interpolate(t, [g0, g0 + 0.18], [1.45, 1], {...clamp, easing: Easing.out(Easing.back(2))}) : 1;
            return (
              <span key={j} style={{display: 'inline-block', transform: `scale(${pop})`, ...(p.gold ? {...goldStyle, WebkitTextStroke: '0px'} : p.red ? redStyle(8) : {})}}>
                {ch}
              </span>
            );
          })}
        </span>
      ))}
    </div>
  );
};

export const PlaceChip: React.FC<{t: number; text: string}> = ({t, text}) => (
  <div
    style={{
      position: 'absolute',
      left: 64,
      top: 52,
      fontFamily: 'UISans',
      fontSize: 28,
      letterSpacing: 4,
      color: '#eef1fb',
      textShadow: '0 2px 8px rgba(0,0,0,0.8)',
      opacity: interpolate(t, [0.3, 0.9], [0, 0.92], clamp),
    }}
  >
    {text}
  </div>
);
