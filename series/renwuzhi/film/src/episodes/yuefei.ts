// 01 岳飞（快剪版）。BGM 134.65 BPM，从第 112.17 秒（小节头）切进去：
//   0–3.6 冷开场，悬念句 + 闪回；3.6 起 BGM 最响段，切点全在小节/拍上；44.6 起音乐收，情绪段；63.3 结束
// 构思和原话出处见 ../../../ep01_yuefei/script.md
import {Episode} from '../episode';

const BEAT = 0.4456;
const BAR = BEAT * 4;
const bar = (k: number) => +(k * BAR).toFixed(3);
const beat = (k: number) => +(k * BEAT).toFixed(3);
const MAP = 'maps/yuefei_map.mp4';

export const yuefei: Episode = {
  id: 'YueFei',
  bgm: 'audio/bgm.mp3',
  bgmFrom: 112.17,
  duration: 63.3,
  scenes: [
    // 冷开场：四个闪回，每个两拍
    {at: 0, dur: beat(2), kind: 'cavalry', charge: 0.5, t0: 2.2},
    {at: beat(2), dur: beat(2), kind: 'jinpai', first: 0, every: 0.12, t0: 1.0},
    {at: beat(4), dur: beat(2), kind: 'tattoo', write: null, t0: 6},
    {at: beat(6), dur: beat(2), kind: 'hero3', t0: 1.95},
    // 落拍：莫须有 → 片名
    {at: bar(2), dur: BAR, kind: 'pavilion', gust: [0, 1.6], zoom: [1.02, 1.22]},
    {at: bar(3), dur: BAR, kind: 'title'},
    {at: bar(4), dur: BAR, kind: 'tattoo', write: [0.1, 1.2]},
    {at: bar(5), dur: bar(2), kind: 'map', src: MAP, from: 0, rate: 3.9},
    {at: bar(7), dur: BAR, kind: 'closeup', camp: true, lookUp: 0.5},
    {at: bar(8), dur: bar(2), kind: 'map', src: MAP, from: 14, rate: 2.8},
    {at: bar(10), dur: bar(2), kind: 'cavalry', charge: 4.6},
    // 「你只下了一道令」：岳飞刺枪，刺出落在第 3 拍（hero3 的刺出在镜头内 2.0 秒）
    {at: bar(12), dur: BAR, kind: 'hero3', t0: 2.0 - beat(2)},
    {at: bar(13), dur: BAR, kind: 'cavalry', charge: 4.6, t0: bar(3)},
    // 撼山易：标题垫在刺枪之后军阵欢呼的画面上
    {at: bar(14), dur: BAR, kind: 'hero3', t0: 2.6},
    {at: bar(15), dur: bar(3), kind: 'map', src: MAP, from: 24, rate: 3},
    {at: bar(18), dur: bar(3), kind: 'jinpai', first: 0.9, every: BEAT / 2, countOut: 0},
    {at: bar(21), dur: BAR, kind: 'pavilion', zoom: [1.0, 1.24]},
    {at: bar(22), dur: BAR, kind: 'tattoo', write: null, t0: 6},
    {at: bar(23), dur: BAR, kind: 'black'},
    {at: bar(24), dur: bar(3), kind: 'closeup', jail: true, frown: [0.4, 2.4], lookDown: 2.6},
    {at: bar(27), dur: bar(2), kind: 'title'},
    {at: bar(29), dur: bar(4), kind: 'pavilion', lanternOut: 3.0, figureOut: [3.6, 6.2], zoom: [1.18, 1.0]},
    {at: bar(33), dur: 63.3 - bar(33), kind: 'title'},
  ],
  slams: [
    {at: 0, to: bar(1), text: '打赢了所有的仗'},
    {at: bar(1), to: bar(2), text: '却输给三个字'},
    {at: bar(2), to: bar(3), text: '莫须有', gold: true, size: 210},
    {at: bar(11), to: bar(12), text: '拐子马', sub: '金军王牌 · 重甲连环'},
    {at: bar(13), to: bar(14), text: '砍马腿！'},
    {at: bar(16), to: bar(18), text: '45 里', count: [500, 45], sub: '离汴京只剩'},
    {at: bar(19), to: bar(20), text: '12 道', count: [1, 12], sub: '一天之内 · 金字牌'},
    {at: bar(24) + beat(2), to: bar(25), text: '莫须有', gold: true, size: 210},
  ],
  places: [
    {at: bar(5), text: '1127 · 汴京'},
    {at: bar(8), text: '1134 · 襄阳'},
    {at: bar(10), text: '1140 · 郾城'},
    {at: bar(15), text: '1140 · 朱仙镇'},
    {at: bar(21), text: '1141 · 临安'},
    {at: bar(29), text: '1142 除夕 · 风波亭'},
  ],
  lines: [
    {at: bar(4), to: bar(5), text: ['你背上刺着：', {text: '尽忠报国', gold: true}]},
    {at: bar(5), to: bar(6), text: ['靖康之变，汴京城破']},
    {at: bar(6), to: bar(7), text: ['两个皇帝，被掳北去']},
    {at: bar(7), to: bar(8), text: ['你发誓：', {text: '打回去', gold: true}]},
    {at: bar(8), to: bar(9), text: ['你挥师北上']},
    {at: bar(9), to: bar(10), text: ['一口气收复', {text: '襄阳六郡', red: true}]},
    {at: bar(10), to: bar(11), text: ['郾城，金军压上——']},
    {at: bar(12), to: bar(13), text: ['你只下了一道令：']},
    {at: bar(15), to: bar(16), text: ['你一路打到朱仙镇']},
    {at: bar(18), to: bar(19), text: ['就在这时——']},
    {at: bar(21), to: bar(22), text: ['你被召回，下了大狱']},
    {at: bar(22), to: bar(23), text: ['审你的人，看见了这四个字']},
    {at: bar(23), to: bar(24), text: ['证据呢？'], center: true},
    {at: bar(24), to: bar(24) + beat(2), text: ['秦桧答：']},
    {at: bar(25), to: bar(27), text: ['供状上，你只写了八个字']},
    {at: bar(29) + 0.2, to: bar(30) + 0.8, text: ['那年除夕，你三十九岁']},
    {at: bar(30) + 1.0, to: bar(32) - 0.2, text: ['你打赢了金人，']},
    {at: bar(32), to: bar(33), text: ['却没打赢，自己人。']},
  ],
  titles: [
    {at: bar(3), to: bar(4), big: '岳飞', small: '打赢了金人，却没打赢自己人', smallAt: 0.5, seal: '岳', band: true},
    {at: bar(14), to: bar(15), big: '撼山易，撼岳家军难', small: '—— 金人语', smallAt: 0.5, band: true},
    {at: bar(20), to: bar(21), big: '十年之力，废于一旦', small: '—— 岳飞，班师之日', smallAt: 0.5},
    {at: bar(27), to: bar(29), big: '天日昭昭', small: '天日昭昭', smallAt: 1.0, smallGold: true, seal: '岳', band: true},
    {at: bar(33), to: 63.3, big: '岳飞', small: '1103 — 1142', smallAt: 0.8},
  ],
  flashes: [bar(4), bar(5), bar(8), bar(10), bar(15), bar(18), bar(21)],
};
