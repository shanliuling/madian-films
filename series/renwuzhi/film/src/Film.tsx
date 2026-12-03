import React, {useCallback} from 'react';
import {AbsoluteFill, Audio, Easing, HtmlInCanvas, interpolate, OffthreadVideo, Sequence, staticFile, useCurrentFrame, useVideoConfig} from 'remotion';
import {glow} from '@remotion/effects/glow';
import {noise as noiseFx} from '@remotion/effects/noise';
import {vignette} from '@remotion/effects/vignette';
import {brushBand, lerp, noise, W} from './draw/scene';
import {Episode, Slam, Title} from './episode';
import {SHOTS} from './shots';
import {clamp, goldStyle, Paint, redStyle, Subtitle, useFonts} from './ui';

const outQ = Easing.out(Easing.cubic);
const decay = (dt: number, k: number) => (dt < 0 ? 0 : Math.exp(-dt * k));

const Place: React.FC<{t: number; ep: Episode}> = ({t, ep}) => {
  const cur = [...ep.places].reverse().find((p) => t >= p.at);
  if (!cur) return null;
  const next = ep.places.find((p) => p.at > cur.at);
  const a = interpolate(t, [cur.at, cur.at + 0.15, (next?.at ?? 1e9) - 0.1, next?.at ?? 1e9], [0, 0.95, 0.95, 0], clamp);
  // 右上角竖排朱砂印：「年份 · 地名」，地名进印章，年份竖排在印章左边
  const [yr, name] = cur.text.includes(' · ') ? cur.text.split(' · ') : ['', cur.text];
  const k = interpolate(t, [cur.at, cur.at + 0.22], [0, 1], {...clamp, easing: Easing.out(Easing.back(2.2))});
  const vert = {writingMode: 'vertical-rl', textOrientation: 'upright'} as const;
  return (
    <div style={{position: 'absolute', right: 72, top: 64, display: 'flex', alignItems: 'flex-start', gap: 12, opacity: a}}>
      {yr ? (
        <div style={{...vert, marginTop: 10, fontFamily: 'TitleSerif', fontSize: 30, letterSpacing: 0, color: '#f2eadc', textShadow: '0 2px 8px rgba(0,0,0,0.9)', opacity: interpolate(t, [cur.at + 0.12, cur.at + 0.3], [0, 1], clamp)}}>{yr}</div>
      ) : null}
      <div
        style={{
          ...vert,
          fontFamily: 'TitleSerif',
          fontSize: 46,
          letterSpacing: 6,
          color: '#f8eee2',
          background: '#b3261e',
          padding: '16px 9px',
          borderRadius: 5,
          boxShadow: 'inset 0 0 0 3px #b3261e, inset 0 0 0 5px rgba(248,238,226,0.85), 0 6px 16px rgba(0,0,0,0.55)',
          transform: `rotate(-3deg) scale(${1.7 - 0.7 * k})`,
          transformOrigin: '50% 0%',
        }}
      >
        {name}
      </div>
    </div>
  );
};

// 居中砸字：从 1.8 倍砸到 1 倍，数字滚动
const SlamText: React.FC<{t: number; s: Slam}> = ({t, s}) => {
  const lt = t - s.at;
  const k = interpolate(lt, [0, 0.16], [0, 1], {...clamp, easing: outQ});
  const out = interpolate(t, [s.to - 0.1, s.to], [1, 0], clamp);
  let text = s.text;
  if (s.count) {
    const v = Math.round(lerp(s.count[0], s.count[1], interpolate(lt, [0, 0.7], [0, 1], {...clamp, easing: outQ})));
    text = s.text.replace(String(s.count[1]), String(v));
  }
  const size = s.size ?? (text.length <= 4 ? 190 : 120);
  return (
    <AbsoluteFill style={{opacity: out}}>
      <AbsoluteFill style={{background: 'radial-gradient(ellipse 60% 34% at 50% 50%, rgba(0,0,0,0.62), rgba(0,0,0,0) 100%)', opacity: k}} />
      {s.sub ? (
        <div style={{position: 'absolute', left: 0, right: 0, top: 540 - size * 0.75 - 58, textAlign: 'center', fontFamily: 'UISans', fontSize: 38, letterSpacing: 10, color: '#f3ead8', textShadow: '0 2px 10px rgba(0,0,0,0.9)', opacity: k}}>
          {s.sub}
        </div>
      ) : null}
      <div
        style={{
          position: 'absolute',
          left: 0,
          right: 0,
          top: 540 - size * 0.62,
          textAlign: 'center',
          fontFamily: 'TitleSerif',
          fontSize: size,
          letterSpacing: size * 0.06,
          lineHeight: 1.2,
          transform: `scale(${1.8 - 0.8 * k})`,
          filter: `blur(${(1 - k) * 12}px)`,
          opacity: k,
          ...(s.gold ? goldStyle : redStyle(size * 0.07)),
        }}
      >
        {text}
      </div>
    </AbsoluteFill>
  );
};

const BigTitle: React.FC<{t: number; ti: Title}> = ({t, ti}) => {
  const lt = t - ti.at;
  const out = interpolate(t, [ti.to - 0.15, ti.to], [1, 0], clamp);
  const size = ti.big.length <= 4 ? 176 : 108;
  const chars = ti.big.split('');
  const sk = interpolate(lt, [ti.smallAt ?? 0.5, (ti.smallAt ?? 0.5) + 0.2], [0, 1], clamp);
  const seal = interpolate(lt, [0.1 + chars.length * 0.06, 0.3 + chars.length * 0.06], [0, 1], {...clamp, easing: Easing.out(Easing.back(2.4))});
  return (
    <AbsoluteFill style={{opacity: out}}>
      <div style={{position: 'absolute', left: 0, right: 0, top: 519 - size * 0.62, display: 'flex', justifyContent: 'center', alignItems: 'flex-end', fontFamily: 'TitleSerif', fontSize: size, letterSpacing: size * 0.16, lineHeight: 1.2}}>
        {chars.map((ch, i) => {
          const k = interpolate(lt, [0.04 + i * 0.06, 0.2 + i * 0.06], [0, 1], {...clamp, easing: outQ});
          return (
            <span key={i} style={{display: 'inline-block', opacity: k, transform: `scale(${1.6 - 0.6 * k})`, ...goldStyle, filter: `${goldStyle.filter} blur(${(1 - k) * 10}px)`}}>
              {ch}
            </span>
          );
        })}
        {ti.seal ? (
          <div style={{marginLeft: -size * 0.1, marginBottom: size * 0.16, width: 62, height: 62, borderRadius: 6, background: '#b3261e', color: '#f6e7d8', fontSize: 44, letterSpacing: 0, lineHeight: '62px', textAlign: 'center', opacity: seal, transform: `scale(${1.8 - 0.8 * seal}) rotate(-5deg)`}}>
            {ti.seal}
          </div>
        ) : null}
      </div>
      {ti.small ? (
        <div
          style={{
            position: 'absolute',
            left: 0,
            right: 0,
            top: ti.smallGold ? 650 : 664,
            textAlign: 'center',
            fontFamily: ti.smallGold ? 'TitleSerif' : 'UISans',
            fontSize: ti.smallGold ? 84 : 34,
            letterSpacing: ti.smallGold ? 18 : 8,
            color: 'rgba(238,232,220,0.9)',
            textShadow: '0 2px 8px rgba(0,0,0,0.9)',
            opacity: sk,
            transform: `scale(${1.2 - 0.2 * sk})`,
            ...(ti.smallGold ? goldStyle : {}),
          }}
        >
          {ti.small}
        </div>
      ) : null}
    </AbsoluteFill>
  );
};

export const Film: React.FC<{ep: Episode}> = ({ep}) => {
  useFonts();
  const frame = useCurrentFrame();
  const {fps, width, height} = useVideoConfig();
  const t = frame / fps;
  const Q = width / W;
  const si = Math.max(0, ep.scenes.findIndex((s, i) => t >= s.at && (i === ep.scenes.length - 1 || t < ep.scenes[i + 1].at)));
  const sc = ep.scenes[si];
  const cut = t - sc.at;
  const lt = cut + (sc.t0 ?? 0);
  const band = ep.titles.find((ti) => ti.band && t >= ti.at && t < ti.to);
  const slam = ep.slams.find((s) => !s.gold && t >= s.at && t < s.to);

  const drawScene = useCallback(
    (x: CanvasRenderingContext2D) => {
      if (sc.kind !== 'map') SHOTS[sc.kind](x, Q, lt, sc.dur + (sc.t0 ?? 0), sc);
    },
    [sc, Q, lt],
  );
  const drawBand = useCallback(
    (x: CanvasRenderingContext2D) => {
      x.scale(Q, Q);
      // 朱砂砸字底下垫一笔墨刷
      if (slam) {
        const size = slam.size ?? (slam.text.length <= 4 ? 190 : 120);
        x.save();
        x.globalAlpha = interpolate(t, [slam.to - 0.1, slam.to], [0.92, 0], clamp);
        brushBand(x, W / 2, 360, (slam.text.length * size * 1.06) / 1.5 + 120, (size * 0.95) / 1.5, interpolate(t - slam.at, [0, 0.14], [0, 1], {...clamp, easing: Easing.out(Easing.quad)}), 7);
        x.restore();
      }
      if (!band) return;
      x.globalAlpha = interpolate(t, [band.to - 0.15, band.to], [1, 0], clamp);
      brushBand(x, W / 2, 346, 820, 150, interpolate(t - band.at, [0, 0.22], [0, 1], {...clamp, easing: Easing.out(Easing.quad)}));
    },
    [band, slam, Q, t],
  );

  // 每个切点：镜头冲一下（放大后回弹）；砸字和标题落下：震屏 + 闪白
  const hits = [...ep.slams.map((s) => s.at), ...ep.titles.map((ti) => ti.at)];
  const flashes = [...hits, ...(ep.flashes ?? [])];
  const punch = 1 + 0.08 * decay(cut, 9);
  const shake = Math.max(0, ...hits.map((h) => decay(t - h, 9))) * 22;
  const sx = (noise(t * 31, 1) - 0.5) * shake + (noise(t * 0.8, 3) - 0.5) * 8;
  const sy = (noise(t * 31, 2) - 0.5) * shake + (noise(t * 0.6, 4) - 0.5) * 6;
  const rot = (noise(t * 0.45, 5) - 0.5) * 0.2;
  const flash = Math.max(0, ...flashes.map((h) => 0.75 * decay(t - h, 14)));
  const fade = Math.max(interpolate(t, [0, 0.15], [1, 0], clamp), interpolate(t, [ep.duration - 1.2, ep.duration - 0.05], [0, 1], clamp));

  return (
    <AbsoluteFill style={{background: '#000'}}>
      <Audio src={staticFile(ep.bgm)} startFrom={Math.round(ep.bgmFrom * fps)} volume={(f) => interpolate(f / fps, [ep.duration - 1.5, ep.duration], [1, 0], clamp)} />
      <AbsoluteFill style={{transform: `translate(${sx}px, ${sy}px) scale(${punch}) rotate(${rot}deg)`}}>
        {ep.scenes.map((s, i) =>
          s.kind === 'map' ? (
            <Sequence key={i} from={Math.round(s.at * fps)} durationInFrames={Math.round(s.dur * fps)}>
              <AbsoluteFill>
                <OffthreadVideo src={staticFile(s.src)} startFrom={Math.round(s.from * fps)} playbackRate={s.rate ?? 1} muted />
                <AbsoluteFill style={{background: 'linear-gradient(180deg, rgba(0,0,0,0.35) 0%, rgba(0,0,0,0) 18%, rgba(0,0,0,0) 62%, rgba(0,0,0,0.55) 100%)'}} />
              </AbsoluteFill>
            </Sequence>
          ) : null,
        )}
        <HtmlInCanvas
          width={width}
          height={height}
          effects={[
            glow({radius: 36 * Q, intensity: 0.36, threshold: 0.72, color: '#ffb070'}),
            vignette({amount: 0.7, radius: 0.62, feather: 0.55, color: '#01020a'}),
            noiseFx({amount: 0.07, seed: frame % 24, premultiply: true}),
          ]}
        >
          <AbsoluteFill>
            <Paint draw={drawScene} width={width} height={height} />
            <Paint draw={drawBand} width={width} height={height} />
          </AbsoluteFill>
        </HtmlInCanvas>
        {ep.titles.map((ti, i) => (t >= ti.at && t < ti.to ? <BigTitle key={i} t={t} ti={ti} /> : null))}
        {ep.slams.map((s, i) => (t >= s.at && t < s.to ? <SlamText key={i} t={t} s={s} /> : null))}
      </AbsoluteFill>
      <Place t={t} ep={ep} />
      {ep.lines.map((l, i) => (
        <Subtitle key={i} t={t} sub={{from: l.at, to: l.to, parts: l.text.map((p) => (typeof p === 'string' ? {text: p} : p)), center: l.center}} />
      ))}
      <AbsoluteFill style={{background: '#fff', opacity: flash, mixBlendMode: 'screen'}} />
      <AbsoluteFill style={{background: '#000', opacity: fade}} />
    </AbsoluteFill>
  );
};

export const durationOf = (ep: Episode, fps = 30) => Math.round(ep.duration * fps);
