// 一集 = 几张表：镜头、台词、砸字、地点标、标题卡，全部按片内秒写（对着 BGM 的拍子定）
import {Scene} from './shots';

export type Part = string | {text: string; gold?: boolean; red?: boolean}; // gold：原话；red：关键词
export type Line = {at: number; to: number; text: Part[]; center?: boolean};
// 居中砸字：砸进画面时震屏 + 闪白；count 让数字滚动到终值（如 [500, 45] → 45），sub 是上方一行小字
export type Slam = {at: number; to: number; text: string; gold?: boolean; count?: [number, number]; sub?: string; size?: number};
export type Title = {at: number; to: number; big: string; small?: string; smallAt?: number; smallGold?: boolean; seal?: string; band?: boolean};
// t0：镜头从自己的第几秒开始放（快剪时直接切进动作中段）；rate：地图视频倍速
export type SceneAt = {at: number; dur: number; t0?: number; rate?: number} & Scene;
export type Episode = {
  id: string;
  bgm: string;
  bgmFrom: number; // 从 BGM 的第几秒开始放
  duration: number;
  scenes: SceneAt[];
  lines: Line[];
  slams: Slam[];
  places: {at: number; text: string}[];
  titles: Title[];
  flashes?: number[]; // 额外的闪白时刻
};
