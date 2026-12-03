// 镜头库：kind → canvas 绘制函数。lt = 镜头内时间（秒），dur = 镜头时长。
// 新一集缺镜头就在这里加一种；参数写在各 draw 文件开头。
import {drawFrame, integrate, lerp, State, W, windSpeed} from '../draw/scene';
import {drawCloseup} from '../draw/yuefei';
import {drawBlack, drawJinpai, drawTattoo, drawTitleBg, JinpaiP, TattooP} from '../draw/plates';
import {CavalryP, drawCavalry} from '../draw/cavalry';
import {drawHero, HeroP} from '../draw/hero';
import {drawHero3} from '../draw/fig3d';

type Win = [number, number];
const io = (v: number) => {
  const t = Math.max(0, Math.min(1, v));
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
// 阵风包络：win = [起, 止]，先 0.5 秒吹满，再慢慢停
const gustOf = (lt: number, win?: Win) => {
  if (!win) return 0;
  const [a, b] = win;
  return io((lt - a) / 0.5) * (1 - io((lt - (a + 0.7)) / Math.max(0.3, b - a - 0.7)));
};

export type PavilionP = {gust?: Win; figureOut?: Win; lanternOut?: number; zoom?: [number, number]};
export type CloseupP = {
  gust?: Win;
  blinks?: number[];
  close?: number;
  lookUp?: number;
  lookDown?: number;
  camp?: boolean;
  jail?: boolean;
  dusk?: boolean;
  turns?: {at: number; to: number; dur?: number}[]; // 转头：依次转到 to（-1..1，正=画面右）
  shout?: Win; // 张嘴喊
  frown?: Win; // 皱眉
};
// 依次把 yaw 转到各事件的 to
const yawOf = (lt: number, turns?: CloseupP['turns']) => {
  let v = 0;
  for (const e of turns ?? []) {
    if (lt < e.at) break;
    if (lt < e.at + (e.dur ?? 0.6)) return lerp(v, e.to, io((lt - e.at) / (e.dur ?? 0.6)));
    v = e.to;
  }
  return v;
};
// 快速打开、保持、慢慢收的表演窗口
const actOf = (lt: number, win?: Win, inD = 0.12, outD = 0.4) => (win ? io((lt - win[0]) / inD) * (1 - io((lt - (win[1] - outD)) / outD)) : 0);

export type Scene =
  | ({kind: 'pavilion'} & PavilionP)
  | ({kind: 'closeup'} & CloseupP)
  | ({kind: 'tattoo'} & TattooP)
  | ({kind: 'cavalry'} & CavalryP)
  | ({kind: 'hero'} & HeroP)
  | {kind: 'hero3'; noTurn?: boolean; look?: string}
  | ({kind: 'jinpai'} & JinpaiP)
  | {kind: 'title'}
  | {kind: 'black'}
  | {kind: 'map'; src: string; from: number}; // 预渲染的地图视频，从 from 秒处开始放

type Draw = (x: CanvasRenderingContext2D, Q: number, lt: number, dur: number, s: Scene) => void;

const pavilion: Draw = (x, Q, lt, dur, s) => {
  const p = s as PavilionP;
  const wind = (u: number) => 0.05 + 0.95 * gustOf(u, p.gust);
  const g = gustOf(lt, p.gust);
  const e = io(lt / dur);
  const z = p.zoom ?? [1, 1.14];
  const out = p.lanternOut !== undefined ? io((lt - p.lanternOut) / 0.6) : 0;
  const st: State = {
    t: lt + 3,
    cam: {x: 50 * e, y: -12 * e, z: lerp(z[0], z[1], e)},
    wind: wind(lt),
    drift: integrate((u) => windSpeed(wind(u)), lt),
    light: lerp(1, 0.3, g) * (1 - out * 0.97),
    density: 0.55 + 0.45 * g,
  };
  const fig = p.figureOut ? 1 - io((lt - p.figureOut[0]) / (p.figureOut[1] - p.figureOut[0])) : 1;
  drawFrame(x, Q, st, {figure: fig});
};

const closeup: Draw = (x, Q, lt, dur, s) => {
  const p = s as CloseupP;
  const g = gustOf(lt, p.gust);
  const quick = (p.blinks ?? []).reduce((m, b) => Math.max(m, lt < b ? 0 : lt < b + 0.07 ? (lt - b) / 0.07 : lt < b + 0.2 ? 1 - (lt - b - 0.07) / 0.13 : 0), 0);
  const close = p.close !== undefined ? io((lt - p.close) / 0.7) : 0;
  const up = p.lookUp !== undefined ? io((lt - p.lookUp) / 0.6) : 0;
  const down = p.lookDown !== undefined ? io((lt - p.lookDown) / 0.6) : 0;
  const yaw = yawOf(lt, p.turns);
  drawCloseup(x, Q, {
    t: lt,
    blink: Math.max(quick, close, down * 0.45),
    look: {x: lerp(2.8, 0.4, Math.max(up, down)) + yaw * 3, y: 0.5 - 2.9 * up + 2.2 * down},
    wind: 0.08 + 0.92 * g,
    light: 1 - 0.45 * g,
    zoom: lerp(1, 1.07, io(lt / dur)),
    yaw,
    mouth: actOf(lt, p.shout, 0.1, 0.3) * 0.85,
    brow: actOf(lt, p.frown, 0.5, 0.6),
    camp: p.camp,
    jail: p.jail,
    dusk: p.dusk,
  });
};

export const SHOTS: Record<Exclude<Scene['kind'], 'map'>, Draw> = {
  pavilion,
  closeup,
  tattoo: (x, Q, lt, dur, s) => drawTattoo(x, Q, lt, dur, s as TattooP),
  cavalry: (x, Q, lt, dur, s) => drawCavalry(x, Q, lt, dur, s as CavalryP),
  hero: (x, Q, lt, dur, s) => drawHero(x, Q, lt, dur, s as HeroP),
  hero3: (x, Q, lt, dur, s) => drawHero3(x, Q, lt, {noTurn: true, look: 'battle', ...(s as {noTurn?: boolean; look?: string})}),
  jinpai: (x, Q, lt, dur, s) => drawJinpai(x, Q, lt, dur, s as JinpaiP),
  title: (x, Q, lt) => drawTitleBg(x, Q, lt),
  black: (x, Q, lt) => drawBlack(x, Q, lt),
};

export {W};
