// 岳飞半身特写：分层纸偶插画。平涂色块 + 裁剪内的柔和阴影 + 少量墨线，灯笼从画面右侧打暖光
import {C2D, Pt, clamp01, glow, hash, layer, lerp, noise, quad, smooth, taper, vGrad, W, H} from './scene';
import {applyRelief, Light, relief} from './relief';

export type Pose = {
  t: number;
  blink: number; // 0 睁 1 闭
  look: Pt; // 瞳孔偏移
  wind: number; // 0..1
  light: number; // 灯笼亮度
  zoom: number;
  yaw?: number; // -1..1 转头：正=转向画面右
  mouth?: number; // 0 闭 1 张
  brow?: number; // 0..1 皱眉
  cheer?: number; // 0..1 远处军阵举枪响应（落日场景）
  camp?: boolean; // true：营中篝火（火星上飘，无雪）；默认雪夜灯笼
  jail?: boolean; // true：牢房（石墙、高窗月光、木栅栏）
  dusk?: boolean; // true：落日、放射光、旗阵、军阵（亮场）
};

export const TAU = Math.PI * 2;
export const C = {
  skin: '#f1bf98',
  line: '#1b100d',
  hair: '#17100e',
  iron: '#4c5466',
  ironDark: '#1a1d26',
  gold: '#b98b3f',
  goldLight: '#f3d283',
  goldDark: '#5e3f18',
  red: '#8c1a20',
  redLight: '#d4473b',
  redDark: '#4a0c11',
};

export const P = (d: string) => new Path2D(d);
export const fill = (x: C2D, p: Path2D, c: string | CanvasGradient) => {
  x.fillStyle = c;
  x.fill(p);
};
export const clipped = (x: C2D, p: Path2D, fn: () => void) => {
  x.save();
  x.clip(p);
  fn();
  x.restore();
};
export const mirror = (x: C2D, fn: (side: 1 | -1) => void) => {
  fn(1);
  x.save();
  x.scale(-1, 1);
  fn(-1);
  x.restore();
};
export const hGrad = (x: C2D, x0: number, x1: number, stops: [number, string][]) => {
  const g = x.createLinearGradient(x0, 0, x1, 0);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
};
export const goldGrad = (x: C2D, y0: number, y1: number) =>
  vGrad(x, y0, y1, [
    [0, C.goldLight],
    [0.5, C.gold],
    [1, C.goldDark],
  ]);
export const line = (x: C2D, a: Pt, c: Pt, b: Pt, w0: number, w1: number, col = C.line) => taper(x, quad(a, c, b), w0, w1, col);

/* ---------------- 背景 ---------------- */
// 牢房：冷石墙、高窗漏月光、背后一排木栅栏、画面两边失焦的栏柱
const jailBg = (x: C2D, s: Pose) => {
  x.fillStyle = vGrad(x, 0, H, [
    [0, '#0a0d14'],
    [0.6, '#141a26'],
    [1, '#07090e'],
  ]);
  x.fillRect(0, 0, W, H);
  x.strokeStyle = 'rgba(0,0,0,0.4)';
  x.lineWidth = 3;
  for (let r = 0; r < 12; r++) {
    const y = r * 62;
    x.beginPath();
    x.moveTo(0, y);
    x.lineTo(W, y);
    x.stroke();
    for (let c = 0; c < 12; c++) {
      const bx = c * 120 + (r % 2) * 60 + (hash(r * 13 + c) - 0.5) * 20;
      x.beginPath();
      x.moveTo(bx, y);
      x.lineTo(bx, y + 62);
      x.stroke();
      x.fillStyle = `rgba(120,140,170,${0.02 + hash(r + c * 7) * 0.04})`;
      x.fillRect(bx + 4, y + 4, 110, 54);
    }
  }
  // 高窗 + 斜下来的月光
  x.fillStyle = '#26324a';
  x.fillRect(930, 70, 150, 110);
  glow(x, 1005, 125, 120, 90, '170,200,255', 0.35);
  x.fillStyle = '#05070b';
  for (let i = 0; i < 5; i++) x.fillRect(930 + i * 34, 70, 12, 110);
  x.save();
  x.globalCompositeOperation = 'lighter';
  const g = x.createLinearGradient(1000, 120, 640, 720);
  g.addColorStop(0, 'rgba(150,180,240,0.2)');
  g.addColorStop(1, 'rgba(150,180,240,0)');
  x.fillStyle = g;
  x.beginPath();
  x.moveTo(930, 120);
  x.lineTo(1080, 120);
  x.lineTo(760, 720);
  x.lineTo(420, 720);
  x.closePath();
  x.fill();
  for (let i = 0; i < 26; i++) {
    const k = (hash(i) + s.t * 0.03 * (0.5 + hash(i + 0.5))) % 1;
    glow(x, lerp(1000, 600, k) + (hash(i + 0.2) - 0.5) * 200, lerp(130, 700, k), 2, 2, '200,220,255', 0.5);
  }
  x.restore();
  // 背后的木栅栏
  x.save();
  x.filter = 'blur(5px)';
  for (let i = 0; i < 10; i++) {
    const bx = 30 + i * 140;
    x.fillStyle = '#0d0907';
    x.fillRect(bx, -20, 34, H + 40);
    x.fillStyle = 'rgba(150,180,230,0.12)';
    x.fillRect(bx + 26, -20, 6, H + 40);
  }
  x.fillStyle = '#0d0907';
  x.fillRect(-20, 120, W + 40, 26);
  x.fillRect(-20, 600, W + 40, 26);
  x.filter = 'blur(22px)';
  x.fillStyle = '#020203';
  x.fillRect(-10, -20, 90, H + 40);
  x.fillRect(W - 80, -20, 90, H + 40);
  x.restore();
};

// 营地：远处一排营帐（帐里透出火光）、旗杆、右下篝火
const campBg = (x: C2D, s: Pose, L: number) => {
  x.fillStyle = vGrad(x, 0, H, [
    [0, '#05070f'],
    [0.6, '#161624'],
    [0.72, '#2a1c1a'],
    [1, '#0a0606'],
  ]);
  x.fillRect(0, 0, W, H);
  for (let i = 0; i < 90; i++) glow(x, hash(i) * W, hash(i + 0.4) * 380, 1.4, 1.4, '220,230,255', 0.25 + 0.4 * hash(i + 0.8) * (0.6 + 0.4 * Math.sin(s.t * 2 + i)));
  x.save();
  x.filter = 'blur(6px)';
  for (let i = 0; i < 9; i++) {
    const cx = 60 + i * 150 + (hash(i) - 0.5) * 50;
    const h = 90 + hash(i + 0.3) * 50;
    const base = 520 + hash(i + 0.6) * 20;
    x.fillStyle = '#0b0809';
    x.beginPath();
    x.moveTo(cx - h * 0.9, base);
    x.lineTo(cx, base - h);
    x.lineTo(cx + h * 0.9, base);
    x.closePath();
    x.fill();
    x.fillStyle = `rgba(255,150,70,${(0.5 + 0.2 * noise(s.t * 5 + i, 3)) * L})`;
    x.beginPath();
    x.moveTo(cx - 12, base);
    x.lineTo(cx, base - h * 0.4);
    x.lineTo(cx + 12, base);
    x.closePath();
    x.fill();
    x.fillStyle = '#0b0809';
    x.fillRect(cx - 1.5, base - h - 70, 3, 70);
    x.beginPath();
    x.moveTo(cx + 1.5, base - h - 70);
    for (let k = 0; k <= 4; k++) x.lineTo(cx + 1.5 + k * 9, base - h - 70 + Math.sin(s.t * 3 + i + k) * 2);
    for (let k = 4; k >= 0; k--) x.lineTo(cx + 1.5 + k * 9, base - h - 48 + Math.sin(s.t * 3 + i + k) * 2);
    x.fill();
  }
  x.restore();
  x.save();
  x.globalCompositeOperation = 'lighter';
  const f = (0.85 + 0.15 * noise(s.t * 9, 2)) * L;
  glow(x, 1130, 640, 420, 260, '255,130,50', 0.45 * f);
  glow(x, 1130, 660, 120, 90, '255,200,120', 0.6 * f, 0.3);
  glow(x, 160, 560, 260, 140, '255,140,60', 0.18 * f);
  x.restore();
};

const background = (x: C2D, s: Pose, L: number) => {
  if (s.jail) return jailBg(x, s);
  if (s.camp) {
    campBg(x, s, L);
    return embers(x, s, 0);
  }
  x.fillStyle = vGrad(x, 0, H, [
    [0, '#060912'],
    [0.55, '#111829'],
    [1, '#080a12'],
  ]);
  x.fillRect(0, 0, W, H);
  x.save();
  x.filter = 'blur(14px)';
  // 失焦的亭柱和栏杆
  x.fillStyle = '#04050a';
  x.fillRect(120, -20, 90, H + 40);
  x.fillRect(-20, 560, 420, 16);
  x.fillStyle = `rgba(255,140,70,${0.18 * L})`;
  x.fillRect(206, -20, 10, H + 40);
  x.filter = 'blur(26px)';
  x.fillStyle = '#05060b';
  x.fillRect(1010, -20, 70, H + 40);
  x.restore();
  x.save();
  x.globalCompositeOperation = 'lighter';
  glow(x, 1190, 150, 200, 200, '255,150,70', 0.4 * L, 0.3);
  glow(x, 1190, 150, 60, 60, '255,210,140', 0.6 * L, 0.4);
  for (let i = 0; i < 9; i++) {
    const bx = 900 + hash(i + 0.3) * 380;
    const by = 40 + hash(i + 0.6) * 300;
    glow(x, bx, by, 18 + hash(i) * 26, 18 + hash(i) * 26, '255,170,100', 0.12 * L, 0.85);
  }
  x.restore();
  if (s.camp) embers(x, s, 0);
  else snow(x, s, 0);
};

const embers = (x: C2D, s: Pose, layerIdx: number) => {
  const n = layerIdx ? 10 : 70;
  x.save();
  x.globalCompositeOperation = 'lighter';
  if (layerIdx) x.filter = 'blur(4px)';
  for (let i = 0; i < n; i++) {
    const id = 900 + layerIdx * 300 + i;
    const v = 26 + hash(id) * 50;
    const y = H + 40 - ((((hash(id + 0.3) * 800 + s.t * v) % 800) + 800) % 800);
    const px = hash(id + 0.6) * 1400 - 60 + Math.sin(s.t * 1.3 + id) * 26;
    const r = layerIdx ? 5 + hash(id + 0.1) * 6 : 1 + hash(id + 0.1) * 2;
    glow(x, px, y, r * 3, r * 3, '255,150,60', (layerIdx ? 0.25 : 0.7) * (0.5 + 0.5 * Math.sin(s.t * 6 + id)), 0.3);
  }
  x.restore();
};

const snow = (x: C2D, s: Pose, layerIdx: number) => {
  const n = layerIdx ? 14 : 120;
  x.save();
  x.lineCap = 'round';
  if (layerIdx) x.filter = 'blur(5px)';
  for (let i = 0; i < n; i++) {
    const id = layerIdx * 500 + i;
    const r = layerIdx ? 7 + hash(id) * 9 : 0.8 + hash(id) * 1.8;
    const v = layerIdx ? 140 + hash(id + 0.2) * 60 : 30 + hash(id + 0.2) * 40;
    const vx = -(20 + s.wind * 280) * (layerIdx ? 1.6 : 0.7);
    const y = (((hash(id + 0.4) * 800 + s.t * v) % 800) + 800) % 800 - 40;
    const px = (((hash(id + 0.7) * 1500 + s.t * vx) % 1500) + 1500) % 1500 - 110;
    const warm = clamp01(1 - Math.hypot(px - 1190, y - 150) / 420) * s.light;
    x.strokeStyle = `rgba(${Math.round(lerp(210, 255, warm))},${Math.round(lerp(222, 200, warm))},${Math.round(lerp(245, 150, warm))},${layerIdx ? 0.3 : 0.6})`;
    x.lineWidth = r * 2;
    x.beginPath();
    x.moveTo(px, y);
    x.lineTo(px - vx * 0.02, y - v * 0.02);
    x.stroke();
  }
  x.restore();
};

/* ---------------- 身体 ---------------- */
const TORSO = P('M -300,460 L -292,286 C -270,236 -190,212 -112,204 L 112,204 C 190,212 270,236 292,286 L 300,460 Z');
export const PAULDRON = P('M 140,214 C 214,196 292,222 316,290 C 324,322 320,356 306,392 C 262,370 210,360 160,362 C 146,310 138,256 140,214 Z');
export const NECK = P('M -44,116 C -42,158 -46,190 -52,222 L 54,222 C 48,190 44,158 46,116 Z');
export const SCARF = P('M -104,196 C -54,220 54,220 104,196 L 120,240 C 56,268 -56,268 -120,240 Z');

const capePath = (s: Pose) => {
  const w = s.wind;
  const fl = Math.sin(s.t * 3.1) * 0.5 + 0.5;
  const cape = new Path2D();
  cape.moveTo(-160, 210);
  cape.bezierCurveTo(-270 - w * 40, 220, -340 - w * 90, 300 + fl * 10, -380 - w * 150, 470);
  cape.lineTo(330, 470);
  cape.bezierCurveTo(330, 330, 300, 240, 160, 210);
  cape.closePath();
  return cape;
};

const body = (x: C2D, s: Pose) => {
  const w = s.wind;
  const fl = Math.sin(s.t * 3.1) * 0.5 + 0.5;
  // 红披风在身后，被风扯向左边
  const cape = capePath(s);
  fill(x, cape, hGrad(x, -420, 330, [
    [0, C.redDark],
    [0.6, C.red],
    [1, '#a3262a'],
  ]));
  clipped(x, cape, () => {
    for (let k = 0; k < 4; k++) {
      const bx = -200 - k * 40 - w * 60;
      line(x, {x: -170 - k * 10, y: 220}, {x: bx, y: 330}, {x: bx - 40 - w * 80, y: 480}, 14, 4, 'rgba(40,5,10,0.45)');
    }
  });

  // 鱼鳞甲
  fill(x, TORSO, C.iron);
  clipped(x, TORSO, () => {
    for (let row = 0; row < 20; row++) {
      const y = 200 + row * 13;
      for (let col = -19; col <= 19; col++) {
        const sx = col * 17 + (row % 2) * 8.5;
        x.beginPath();
        x.moveTo(sx - 9, y);
        x.quadraticCurveTo(sx - 9, y + 12, sx, y + 14);
        x.quadraticCurveTo(sx + 9, y + 12, sx + 9, y);
        x.fillStyle = (row + col) % 3 ? '#363b4a' : '#303442';
        x.fill();
        x.strokeStyle = C.ironDark;
        x.lineWidth = 1.3;
        x.stroke();
        x.strokeStyle = 'rgba(200,170,130,0.16)';
        x.lineWidth = 1;
        x.beginPath();
        x.moveTo(sx - 7, y + 2);
        x.quadraticCurveTo(sx - 7, y + 10, sx, y + 12);
        x.stroke();
      }
    }
    // 中缝与腰部阴影
    x.fillStyle = vGrad(x, 380, 470, [
      [0, 'rgba(6,7,12,0)'],
      [1, 'rgba(6,7,12,0.75)'],
    ]);
    x.fillRect(-320, 380, 640, 100);
  });

  // 披膊：三层甲片，金边
  mirror(x, () => {
    fill(x, PAULDRON, hGrad(x, 140, 320, [
      [0, '#2a2e3a'],
      [1, '#454b5c'],
    ]));
    clipped(x, PAULDRON, () => {
      for (let k = 0; k < 4; k++) {
        const y = 232 + k * 38;
        x.strokeStyle = C.ironDark;
        x.lineWidth = 3;
        x.beginPath();
        x.moveTo(130, y + 14);
        x.quadraticCurveTo(230, y - 22, 330, y + 18);
        x.stroke();
        x.strokeStyle = 'rgba(243,210,131,0.55)';
        x.lineWidth = 2;
        x.beginPath();
        x.moveTo(130, y + 17);
        x.quadraticCurveTo(230, y - 19, 330, y + 21);
        x.stroke();
      }
    });
    x.strokeStyle = C.gold;
    x.lineWidth = 3;
    x.stroke(PAULDRON);
    for (let k = 0; k < 6; k++) {
      const a = k / 5;
      x.fillStyle = C.goldLight;
      x.beginPath();
      x.arc(lerp(156, 300, a), lerp(214, 262, a * a) + 10 * Math.sin(a * Math.PI) - 8, 2.6, 0, TAU);
      x.fill();
    }
  });

  // 绊甲绦：两条红带斜过胸前汇到护心镜
  mirror(x, () => {
    line(x, {x: 150, y: 214}, {x: 90, y: 260}, {x: 36, y: 300}, 16, 13, C.red);
    line(x, {x: 150, y: 210}, {x: 90, y: 254}, {x: 36, y: 294}, 4, 3, 'rgba(230,90,70,0.6)');
  });

  // 护心镜
  const mx = 0;
  const my = 322;
  const mg = x.createRadialGradient(mx + 16, my - 18, 4, mx, my, 46);
  mg.addColorStop(0, '#f6dca0');
  mg.addColorStop(0.35, '#c09048');
  mg.addColorStop(0.8, '#6a4a22');
  mg.addColorStop(1, '#3a2812');
  x.fillStyle = mg;
  x.beginPath();
  x.arc(mx, my, 46, 0, TAU);
  x.fill();
  x.strokeStyle = C.goldLight;
  x.lineWidth = 5;
  x.stroke();
  x.strokeStyle = 'rgba(40,24,10,0.6)';
  x.lineWidth = 1.5;
  x.beginPath();
  x.arc(mx, my, 34, 0, TAU);
  x.stroke();
  x.fillStyle = C.red;
  x.beginPath();
  x.ellipse(mx, my - 48, 12, 7, 0, 0, TAU);
  x.fill();

  // 脖子与红色领巾
  fill(x, NECK, '#9b6b56');
  clipped(x, NECK, () => {
    x.fillStyle = vGrad(x, 116, 180, [
      [0, 'rgba(40,22,26,0.85)'],
      [1, 'rgba(40,22,26,0.2)'],
    ]);
    x.fillRect(-60, 110, 120, 120);
    x.fillStyle = 'rgba(40,22,30,0.5)';
    x.fillRect(-60, 110, 34, 120);
  });
  fill(x, SCARF, vGrad(x, 196, 266, [
    [0, C.redLight],
    [0.5, C.red],
    [1, C.redDark],
  ]));
  clipped(x, SCARF, () => {
    for (let k = -3; k <= 3; k++) line(x, {x: k * 26, y: 210}, {x: k * 30, y: 236}, {x: k * 34, y: 266}, 3, 1, 'rgba(50,5,10,0.5)');
  });
};

/* ---------------- 头部 ---------------- */
export const FACE = P('M -90,-80 C -96,-6 -90,46 -66,100 C -50,134 -24,156 2,160 C 28,156 52,134 66,100 C 88,46 92,-6 86,-80 Z');
export const GUARD = P('M 74,-84 C 110,-20 124,60 130,124 C 156,158 190,190 220,222 L 54,222 C 60,150 64,60 58,-60 Z');
export const BOWL = P('M -100,-70 C -106,-172 -62,-240 0,-244 C 62,-240 106,-172 100,-70 Z');
export const BRIM = P('M -106,-70 C -60,-78 -18,-72 0,-52 C 18,-72 60,-78 106,-70 L 102,-92 C 60,-100 20,-96 0,-78 C -20,-96 -60,-100 -102,-92 Z');

export const neckGuard = (x: C2D) =>
  mirror(x, () => {
    fill(x, GUARD, hGrad(x, 54, 210, [
      [0, '#20232d'],
      [1, '#3a3f4e'],
    ]));
    clipped(x, GUARD, () => {
      for (let r = 0; r < 12; r++) {
        for (let c = 0; c < 8; c++) {
          x.fillStyle = 'rgba(243,210,131,0.55)';
          x.beginPath();
          x.arc(66 + c * 20 + (r % 2) * 10, -50 + r * 24, 1.8, 0, TAU);
          x.fill();
        }
      }
    });
    x.strokeStyle = C.gold;
    x.lineWidth = 2.5;
    x.stroke(GUARD);
  });

const eye = (x: C2D, s: Pose, side: 1 | -1) => {
  x.save();
  x.translate(39, 0);
  const b = s.blink;
  const sq = (s.brow ?? 0) * (1 - b); // 皱眉时眯眼
  const up: [Pt, Pt, Pt] = [
    {x: -20, y: 2},
    {x: lerp(-2, 0, b), y: lerp(-15, 6, b) + sq * 4},
    {x: 21, y: lerp(-5, 0, b) + sq * 1.5},
  ];
  const white = new Path2D();
  white.moveTo(-20, 2);
  white.quadraticCurveTo(up[1].x, up[1].y, 21, up[2].y);
  white.quadraticCurveTo(6, lerp(9, 6, b) + sq * 1.5, -20, 2);
  white.closePath();
  if (b < 0.95) {
    fill(x, white, '#e4d6c2');
    clipped(x, white, () => {
      // 镜像那只眼的坐标是翻过来的，瞳孔偏移也要翻
      const ix = s.look.x * side - 1;
      const iy = 1 + s.look.y;
      const ig = x.createRadialGradient(ix, iy - 2, 1, ix, iy, 8.5);
      ig.addColorStop(0, '#5a3524');
      ig.addColorStop(0.7, '#2a160f');
      ig.addColorStop(1, '#120906');
      x.fillStyle = ig;
      x.beginPath();
      x.arc(ix, iy, 8.5, 0, TAU);
      x.fill();
      x.fillStyle = '#070403';
      x.beginPath();
      x.arc(ix, iy, 3.8, 0, TAU);
      x.fill();
      // 灯笼在右，高光始终偏右上
      x.fillStyle = `rgba(255,225,180,${0.6 + 0.4 * s.light})`;
      x.beginPath();
      x.arc(ix + 2.6 * side, iy - 2.8, 2, 0, TAU);
      x.fill();
      line(x, {x: -20, y: 4}, {x: 0, y: -10}, {x: 21, y: -1}, 7, 7, 'rgba(60,30,25,0.45)');
    });
  }
  line(x, {x: -21, y: 2}, up[1], {x: 23, y: up[2].y - 2}, 3.6, 2.2);
  line(x, {x: -16, y: 5}, {x: 4, y: lerp(10, 6, b)}, {x: 20, y: 2}, 1.2, 0.6, 'rgba(27,16,13,0.45)');
  line(x, {x: -14, y: -10}, {x: 2, y: lerp(-20, -12, b)}, {x: 20, y: -10}, 1.4, 0.6, 'rgba(27,16,13,0.4)');
  x.restore();
  // 剑眉：眉头压低，眉尾上挑；皱眉时眉头再往下压、往里收
  const brow = 3 * s.wind;
  const br = s.brow ?? 0;
  line(x, {x: 13 - br * 3, y: -24 + brow * 0.5 + br * 7}, {x: 40 - br * 4, y: -39 + br * 3}, {x: 70, y: -34}, 10 + br * 2, 2.4, C.hair);
  for (let k = 0; k < 4; k++) line(x, {x: 16 + k * 10, y: -26 - k * 2.5 + br * 4}, {x: 24 + k * 10, y: -34 - k * 1.5 + br * 2}, {x: 34 + k * 10, y: -36 - k}, 1.2, 0.4, 'rgba(60,40,30,0.6)');
};

// 脸底：肤色 + 阴影 + 下颌线，跟骨头走
export const faceBase = (x: C2D, s: Pose) => {
  fill(x, FACE, C.skin);
  clipped(x, FACE, () => {
    x.fillStyle = vGrad(x, -82, -46, [
      [0, 'rgba(60,30,30,0.55)'],
      [1, 'rgba(60,30,30,0)'],
    ]);
    x.fillRect(-100, -90, 200, 60);
    glow(x, -36, -4, 34, 18, '120,60,50', 0.2);
    glow(x, 36, -4, 32, 18, '120,60,50', 0.16);
    glow(x, -44, 48, 22, 14, '200,90,70', 0.16);
    glow(x, 46, 46, 22, 14, '210,100,72', 0.2);
    glow(x, 0, 78, 24, 7, '60,30,30', 0.55);
    glow(x, 0, 122, 22, 8, '60,30,30', 0.42);
    glow(x, 6, 58, 11, 9, '255,215,170', 0.38);
    glow(x, 22, -50, 42, 14, '255,210,160', 0.2);
    x.fillStyle = vGrad(x, 118, 168, [
      [0, 'rgba(56,32,42,0)'],
      [1, 'rgba(56,32,42,0.55)'],
    ]);
    x.fillRect(-100, 118, 200, 60);
    x.save();
    x.filter = 'blur(3px)';
    fill(x, P('M -4,-8 C -8,20 -14,48 -16,64 C -8,70 -2,72 0,72 C -4,50 -2,20 -4,-8 Z'), 'rgba(70,40,40,0.4)');
    x.restore();
  });
  // 背光一侧的下颌线
  line(x, {x: -94, y: 20}, {x: -88, y: 112}, {x: -10, y: 160}, 1.6, 0.6, 'rgba(27,16,13,0.55)');
};

// 五官：转头时整体偏移、压扁，跟肉走
export const faceFeat = (x: C2D, s: Pose) => {
  const br = s.brow ?? 0;
  mirror(x, (side) => eye(x, s, side));
  // 眉间竖纹：皱眉时更深、更多
  const fa = 0.5 + br * 0.5;
  line(x, {x: -5, y: -30 - br * 4}, {x: -6, y: -22 - br * 2}, {x: -4, y: -14}, 1.4 + br, 0.4, `rgba(60,30,25,${fa})`);
  line(x, {x: 5, y: -30 - br * 4}, {x: 6, y: -22 - br * 2}, {x: 4, y: -14}, 1.2 + br * 0.8, 0.4, `rgba(60,30,25,${fa * 0.85})`);
  if (br > 0.3) {
    line(x, {x: -10, y: -28}, {x: -11, y: -20}, {x: -9, y: -13}, 1, 0.4, `rgba(60,30,25,${br * 0.5})`);
    line(x, {x: 10, y: -28}, {x: 11, y: -20}, {x: 9, y: -13}, 1, 0.4, `rgba(60,30,25,${br * 0.5})`);
  }

  // 鼻
  line(x, {x: -14, y: 54}, {x: -18, y: 64}, {x: -8, y: 68}, 2.2, 1, 'rgba(40,20,18,0.7)');
  line(x, {x: 14, y: 54}, {x: 18, y: 63}, {x: 9, y: 68}, 1.6, 0.8, 'rgba(40,20,18,0.45)');
  x.fillStyle = 'rgba(40,18,16,0.8)';
  x.beginPath();
  x.ellipse(-7, 68, 3.6, 1.8, 0.3, 0, TAU);
  x.ellipse(8, 68, 3.2, 1.6, -0.3, 0, TAU);
  x.fill();

  // 嘴：默认抿紧；mouth>0 时下唇坠开，露出深色口腔
  const mo = s.mouth ?? 0;
  const open = mo * 17;
  if (mo > 0.03) {
    const m = new Path2D();
    m.moveTo(-24, 104);
    m.quadraticCurveTo(0, 99 - mo * 2, 24, 104);
    m.quadraticCurveTo(10, 104 + open + 8, 0, 104 + open + 10);
    m.quadraticCurveTo(-10, 104 + open + 8, -24, 104);
    m.closePath();
    fill(x, m, '#3a100e');
    clipped(x, m, () => {
      x.fillStyle = 'rgba(228,208,185,0.85)';
      x.fillRect(-22, 100, 44, 3 + mo * 2);
      x.fillStyle = 'rgba(150,60,50,0.9)';
      x.beginPath();
      x.ellipse(0, 104 + open + 6, 14, 5 + mo * 4, 0, 0, TAU);
      x.fill();
    });
  }
  fill(x, P(`M -22,104 C -10,98 10,98 22,103 C 10,101 -10,101 -22,104 Z`), '#7a4436');
  fill(x, P(`M -18,${105 + open} C -8,${114 + open} 10,${114 + open} 18,${104 + open} C 8,${108 + open} -8,${108 + open} -18,${105 + open} Z`), '#a8665a');
  line(x, {x: -26, y: 106}, {x: 0, y: 99 - mo * 2}, {x: 26, y: 105}, 2.6, 1.6, '#2e1512');
  line(x, {x: -26, y: 106}, {x: -28, y: 108}, {x: -29, y: 111}, 1.6, 0.6, '#2e1512');
};

export const beard = (x: C2D, s: Pose) => {
  const w = s.wind;
  const sw = (k: number) => Math.sin(s.t * 2.4 + k * 1.3) * (2 + w * 6);
  // 八字须
  mirror(x, (side) => {
    const dw = side === 1 ? -w * 6 : w * 6;
    line(x, {x: 3, y: 80}, {x: 26, y: 82}, {x: 42 + dw, y: 122 + w * 2}, 6, 1, C.hair);
    line(x, {x: 6, y: 82}, {x: 24, y: 88}, {x: 34 + dw, y: 116}, 2, 0.6, 'rgba(70,50,40,0.8)');
  });
  // 颔下长须：向左被风吹
  for (let k = 0; k < 13; k++) {
    const bx = -22 + k * 3.7;
    const len = 66 + hash(k + 0.5) * 40 - Math.abs(bx) * 0.8;
    const a = {x: bx, y: 132 + Math.abs(bx) * 0.3};
    line(x, a, {x: bx - w * 18 + sw(k) * 0.5, y: a.y + len * 0.5}, {x: bx - w * 52 - 4 + sw(k), y: a.y + len * (1 - w * 0.12)}, k % 2 ? 5 : 7.5, 0.6, k % 3 ? C.hair : '#2c1f19');
  }
  line(x, {x: 0, y: 112}, {x: -1, y: 122}, {x: -2, y: 132}, 5, 1, C.hair);
};

export const wingPath = (k: number) => {
  const bx = 86;
  const by = -128 + k * 16;
  const tx = 240 - k * 20;
  const ty = -204 + k * 34;
  const p = new Path2D();
  p.moveTo(bx, by);
  p.bezierCurveTo(bx + 60, by - 34, tx - 44, ty + 4, tx, ty);
  p.quadraticCurveTo(tx + 10, ty + 12, tx - 4, ty + 16);
  p.bezierCurveTo(tx - 36, ty + 30, bx + 52, by + 22, bx, by + 22);
  p.closePath();
  return {p, bx, by, tx, ty};
};

export const helmet = (x: C2D, s: Pose) => {
  // 凤翅：三片羽向外上方平扫，后片先画，翅尖回卷
  mirror(x, () => {
    for (let k = 2; k >= 0; k--) {
      const {p, bx, by, tx, ty} = wingPath(k);
      fill(x, p, goldGrad(x, ty, by + 22));
      x.strokeStyle = C.goldDark;
      x.lineWidth = 1.6;
      x.stroke(p);
      for (let f = 1; f <= 4; f++) {
        const u = f / 5;
        const fx = lerp(bx, tx, u);
        const fy = lerp(by + 8, ty + 10, u) - Math.sin(u * Math.PI) * 14;
        line(x, {x: fx, y: fy - 6}, {x: fx + 6, y: fy + 4}, {x: fx + 2, y: fy + 14}, 1.4, 0.4, 'rgba(94,63,24,0.75)');
      }
    }
  });
  // 盔钵
  fill(x, BOWL, hGrad(x, -100, 100, [
    [0, '#1c1f28'],
    [0.6, '#3c4252'],
    [1, '#5a6172'],
  ]));
  clipped(x, BOWL, () => {
    for (let k = -4; k <= 4; k++) {
      x.strokeStyle = 'rgba(243,210,131,0.7)';
      x.lineWidth = 2.4;
      x.beginPath();
      x.moveTo(k * 6, -242);
      x.quadraticCurveTo(k * 22, -190, k * 26, -70);
      x.stroke();
    }
    glow(x, 58, -160, 24, 76, '255,200,140', 0.32);
  });
  // 盔顶与红缨
  fill(x, P('M -16,-240 C -16,-256 16,-256 16,-240 Z'), C.gold);
  x.fillStyle = C.gold;
  x.fillRect(-3, -270, 6, 22);
  const w = s.wind;
  const n = 44;
  const tassel = (pass: number) => {
    for (let i = 0; i < n; i++) {
      if ((i % 3 === 0) !== (pass === 1)) continue;
      const u = i / (n - 1);
      const th = lerp(-2.9, -0.25, u) + (hash(i + 0.9) - 0.5) * 0.3;
      const len = 80 + hash(i + 0.2) * 34;
      const sway = Math.sin(s.t * 3.4 + i * 0.7) * (3 + w * 10);
      const a = {x: 0, y: -272};
      const c = {x: Math.cos(th) * len * 0.4, y: -272 + Math.sin(th) * len * 0.3};
      const b = {x: c.x + Math.cos(th) * len * 0.3 - w * len * 0.8 - len * 0.18 + sway, y: c.y + len * (0.6 - w * 0.35)};
      line(x, a, c, b, 8, 1, pass ? C.redLight : i % 2 ? C.red : C.redDark);
    }
  };
  tassel(0);
  tassel(1);
  // 眉庇：金带，中间下探
  fill(x, BRIM, goldGrad(x, -100, -52));
  x.strokeStyle = C.goldDark;
  x.lineWidth = 1.4;
  x.stroke(BRIM);
  for (let k = -3; k <= 3; k++) {
    if (!k) continue;
    x.strokeStyle = 'rgba(94,63,24,0.7)';
    x.lineWidth = 1.2;
    x.beginPath();
    x.arc(k * 24, -82 + Math.abs(k) * 0.5, 5, Math.PI, TAU);
    x.stroke();
  }
  // 额前火焰饰与红宝石
  fill(x, P('M 0,-156 C 12,-134 16,-112 0,-90 C -16,-112 -12,-134 0,-156 Z'), goldGrad(x, -156, -90));
  x.fillStyle = C.red;
  x.beginPath();
  x.ellipse(0, -116, 5, 8, 0, 0, TAU);
  x.fill();
  x.fillStyle = 'rgba(255,200,180,0.8)';
  x.beginPath();
  x.arc(2, -120, 1.6, 0, TAU);
  x.fill();
};

/* ---------------- 落日亮场：放射光、旗阵、军阵 ---------------- */
const banner = (x: C2D, px: number, top: number, w: number, h: number, ch: string, t: number, ph: number) => {
  x.fillStyle = '#2a1410';
  x.fillRect(px - 5, top - 30, 10, 760);
  x.fillStyle = C.gold;
  x.beginPath();
  x.moveTo(px, top - 52);
  x.lineTo(px + 8, top - 30);
  x.lineTo(px - 8, top - 30);
  x.fill();
  // 旗面：竖条，每条按波形上下错开、按斜率明暗，看起来是布
  const N = 26;
  const wave = (u: number) => Math.sin(t * 3.2 + ph + u * 4.2) * 22 * u;
  for (let i = 0; i < N; i++) {
    const u0 = i / N;
    const u1 = (i + 1) / N;
    const y0 = wave(u0);
    const y1 = wave(u1);
    const slope = (y1 - y0) / (w / N);
    const sh = Math.max(0.45, Math.min(1.25, 0.85 + slope * 2.2));
    x.fillStyle = `rgb(${Math.round(190 * sh)},${Math.round(48 * sh)},${Math.round(34 * sh)})`;
    x.beginPath();
    x.moveTo(px + u0 * w, top + y0);
    x.lineTo(px + u1 * w + 0.6, top + y1);
    x.lineTo(px + u1 * w + 0.6, top + h + y1 - (u1 > 0.85 ? (u1 - 0.85) * 300 : 0));
    x.lineTo(px + u0 * w, top + h + y0 - (u0 > 0.85 ? (u0 - 0.85) * 300 : 0));
    x.fill();
  }
  const cy = top + h * 0.45 + wave(0.5);
  x.fillStyle = '#f1e2c4';
  x.beginPath();
  x.arc(px + w * 0.5, cy, w * 0.3, 0, TAU);
  x.fill();
  x.strokeStyle = C.gold;
  x.lineWidth = 4;
  x.stroke();
  x.fillStyle = '#2a1712';
  x.font = `${Math.round(w * 0.36)}px TitleSerif, serif`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText(ch, px + w * 0.5, cy + 2);
};

export const dusk = (x: C2D, s: Pose) => {
  x.fillStyle = vGrad(x, 0, H, [
    [0, '#2c2352'],
    [0.32, '#6d4775'],
    [0.56, '#e2875a'],
    [0.66, '#ffcf8a'],
    [0.72, '#7a3a2a'],
    [1, '#2a120e'],
  ]);
  x.fillRect(0, 0, W, H);
  const sx = 1010;
  const sy = 470;
  x.save();
  x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 22; i++) {
    const a0 = (i / 22) * TAU + s.t * 0.05;
    const g = x.createRadialGradient(sx, sy, 20, sx, sy, 900);
    g.addColorStop(0, 'rgba(255,225,170,0.22)');
    g.addColorStop(1, 'rgba(255,225,170,0)');
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(sx, sy);
    x.arc(sx, sy, 900, a0, a0 + 0.07 + 0.04 * hash(i));
    x.fill();
  }
  glow(x, sx, sy, 160, 160, '255,240,200', 0.95, 0.35);
  glow(x, sx, sy, 640, 300, '255,170,90', 0.4);
  x.restore();
  x.save();
  x.filter = 'blur(8px)';
  for (let i = 0; i < 6; i++) glow(x, ((hash(i) * 1500 + s.t * 12) % 1500) - 100, 120 + hash(i + 0.4) * 200, 260, 18, '255,200,190', 0.35, 0.7);
  x.restore();
  x.fillStyle = '#5a3550';
  x.beginPath();
  x.moveTo(0, 520);
  for (let X = 0; X <= W; X += 20) x.lineTo(X, 500 - 40 * noise(X / 160, 4) - 18 * noise(X / 50, 5));
  x.lineTo(W, 560);
  x.lineTo(0, 560);
  x.fill();
  // 军阵：三排，越近越大越暗；红缨盔、长枪
  const rows = [
    {y: 540, s: 0.35, n: 60, col: '#6a2e2a'},
    {y: 580, s: 0.55, n: 38, col: '#4a1e1a'},
    {y: 640, s: 0.85, n: 24, col: '#2e120e'},
  ];
  const ch = s.cheer ?? 0;
  rows.forEach((r, ri) => {
    for (let i = 0; i < r.n; i++) {
      const px = (i + 0.5) * (W / r.n) + (hash(i + ri * 9) - 0.5) * 10;
      const bob = Math.sin(s.t * 2 + i) * 1.5;
      const c = clamp01(ch * 2.2 - hash(i * 3.1 + ri) * 0.7 - Math.abs(px - 640) / 1600);
      const jump = c * Math.abs(Math.sin(s.t * 6.5 + i * 1.7)) * 9;
      x.save();
      x.translate(px, r.y + bob - jump);
      x.scale(r.s, r.s);
      x.fillStyle = r.col;
      x.fillRect(-14, -60, 28, 70);
      x.beginPath();
      x.arc(0, -72, 12, 0, TAU);
      x.fill();
      x.fillStyle = '#c0302a';
      x.beginPath();
      x.arc(0, -88, 5, 0, TAU);
      x.fill();
      x.translate(17.5, -40 - c * 50);
      x.rotate(c * (0.25 + 0.15 * Math.sin(s.t * 6.5 + i * 1.7)));
      x.fillStyle = r.col;
      x.fillRect(-1.5, -130, 3, 180);
      x.fillStyle = '#d9d2c4';
      x.beginPath();
      x.moveTo(0, -150);
      x.lineTo(4.5, -130);
      x.lineTo(-4.5, -130);
      x.fill();
      x.restore();
    }
  });
  banner(x, 70, 90, 250, 300, '岳', s.t, 0);
  banner(x, 1020, 60, 210, 260, '宋', s.t, 1.7);
};

/* ---------------- 2.5D 打光 ---------------- */
export const LIGHTS: Record<'night' | 'dusk', Light> = {
  night: {key: [0.8, -0.25, 0.5], keyCol: [0.95, 0.68, 0.46], fill: [-0.8, -0.2, 0.45], fillCol: [0.1, 0.14, 0.28], amb: [0.28, 0.26, 0.36], rimCol: [1.0, 0.62, 0.36], wrap: 0.3, bump: 9},
  dusk: {key: [0.75, -0.35, 0.5], keyCol: [0.78, 0.6, 0.46], fill: [-0.75, -0.3, 0.6], fillCol: [0.12, 0.1, 0.22], amb: [0.3, 0.26, 0.36], rimCol: [1.0, 0.72, 0.42], wrap: 0.3, bump: 9},
};

type Rig = {sc: number; breath: number; head: number; wind: number; yaw: number; mouth: number; brow: number};
const ORIGIN = {x: 800, y: 372};
const bodyT = (c: C2D, r: Rig) => {
  c.translate(ORIGIN.x, ORIGIN.y);
  c.scale(r.sc, r.sc);
  c.translate(0, r.breath * 2.4);
};
const headT = (c: C2D, r: Rig) => {
  c.translate(ORIGIN.x, ORIGIN.y);
  c.scale(r.sc, r.sc);
  c.translate(0, r.breath * 1.4);
  c.rotate(r.head);
  // 脸被顿项夹着显长：头部整体压扁一点
  c.scale(1.04, 0.92);
};
// 转头：盔、顿项、脸轮廓动得少（骨）；五官、胡子动得多、被压扁（肉）
export const yawSkull = (c: C2D, y: number) => {
  c.translate(y * 9, 0);
  c.scale(1 - 0.1 * Math.abs(y), 1);
};
export const yawFeat = (c: C2D, y: number) => {
  c.translate(y * 26, 0);
  c.scale(1 - 0.3 * Math.abs(y), 1);
};

export const both = (x: C2D, p: Path2D) => {
  x.fill(p);
  x.save();
  x.scale(-1, 1);
  x.fill(p);
  x.restore();
};
export const ell = (cx: number, cy: number, rx: number, ry: number) => (x: C2D) => {
  x.beginPath();
  x.ellipse(cx, cy, rx, ry, 0, 0, TAU);
  x.fill();
};
// 头部的高度图部件；HdS = 骨头变换，HdF = 五官变换，m = 鼓包半径的缩放（人在画面里越小 m 越小）
export const headParts = (R: ReturnType<typeof relief>, HdS: (x: C2D) => void, HdF: (x: C2D) => void, m = 1) => {
  R.part(HdS, (x) => both(x, GUARD), {r: 16 * m, spec: 0.35});
  R.part(HdS, (x) => x.fill(FACE), {r: 64 * m, spec: 0.14, shin: 0.2});
  R.part(HdF, ell(2, 40, 8, 30), {r: 7 * m, add: 0.3});
  R.part(HdS, ell(-48, 30, 22, 14), {r: 20 * m, add: 0.12});
  R.part(HdS, ell(50, 28, 22, 14), {r: 20 * m, add: 0.12});
  R.part(HdF, ell(0, 138, 28, 18), {r: 10 * m, add: 0.22});
  R.part(HdF, ell(-39, -2, 24, 12), {r: 8 * m, sub: 0.28});
  R.part(HdF, ell(39, -2, 24, 12), {r: 8 * m, sub: 0.28});
  R.part(HdS, (x) => {
    for (let k2 = 2; k2 >= 0; k2--) both(x, wingPath(k2).p);
  }, {r: 6 * m, spec: 0.9, shin: 0.7});
  R.part(HdS, (x) => x.fill(BOWL), {r: 34 * m, spec: 0.8, shin: 0.6});
  R.part(HdS, (x) => x.fill(BRIM), {r: Math.max(2, 5 * m), spec: 1, shin: 0.8});
};

const shade25 = (cv: HTMLCanvasElement, Q: number, s: Pose, r: Rig) => {
  const k = 0.5;
  const w = Math.ceil(W * Q * k);
  const h = Math.ceil(H * Q * k);
  const R = relief('cu', w, h);
  const B = (x: C2D) => {
    x.setTransform(Q * k, 0, 0, Q * k, 0, 0);
    bodyT(x, r);
  };
  const Hd = (x: C2D) => {
    x.setTransform(Q * k, 0, 0, Q * k, 0, 0);
    headT(x, r);
  };
  const HdS = (x: C2D) => {
    Hd(x);
    yawSkull(x, r.yaw);
  };
  const HdF = (x: C2D) => {
    Hd(x);
    yawFeat(x, r.yaw);
  };
  R.begin();
  R.part(B, (x) => x.fill(capePath(s)), {r: 22, spec: 0.08});
  R.part(B, (x) => x.fill(TORSO), {r: 46, spec: 0.45, shin: 0.5});
  R.part(B, (x) => both(x, PAULDRON), {r: 20, spec: 0.6, shin: 0.5});
  R.part(B, (x) => x.fill(NECK), {r: 14, spec: 0.1});
  R.part(B, (x) => x.fill(SCARF), {r: 10, spec: 0.08});
  R.part(B, ell(0, 322, 46, 46), {r: 16, spec: 1, shin: 1});
  headParts(R, HdS, HdF);
  const {mul, add} = R.light(LIGHTS[s.dusk ? 'dusk' : 'night']);
  applyRelief(cv, mul, add, 'cu');
};

/* ---------------- 整帧 ---------------- */
export const drawCloseup = (x: C2D, Q: number, s: Pose) => {
  const L = clamp01(s.light * (0.86 + 0.14 * noise(s.t * 11, 7) - s.wind * 0.1 * noise(s.t * 23, 9)));
  const sp = {...s, light: L};
  x.save();
  x.scale(Q, Q);
  if (s.dusk) dusk(x, sp);
  else background(x, sp, L);

  // 人物先平涂画进离屏层，再整体打 2.5D 光
  const CW = Math.ceil(W * Q);
  const CH = Math.ceil(H * Q);
  const cv = layer('cu-char', CW, CH);
  const c = cv.getContext('2d')!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, CW, CH);
  const yaw = s.yaw ?? 0;
  const r: Rig = {sc: 1.08 * s.zoom, breath: Math.sin(s.t * 1.7), head: Math.sin(s.t * 0.7) * 0.006 - s.wind * 0.01 + yaw * 0.02, wind: s.wind, yaw, mouth: s.mouth ?? 0, brow: s.brow ?? 0};
  c.setTransform(Q, 0, 0, Q, 0, 0);
  bodyT(c, r);
  body(c, sp);
  // 骨头：顿项、脸底、盔
  c.setTransform(Q, 0, 0, Q, 0, 0);
  headT(c, r);
  yawSkull(c, yaw);
  neckGuard(c);
  faceBase(c, sp);
  helmet(c, sp);
  // 肉：五官、胡子，转头时偏移更多
  c.setTransform(Q, 0, 0, Q, 0, 0);
  headT(c, r);
  yawFeat(c, yaw);
  faceFeat(c, sp);
  beard(c, sp);
  shade25(cv, Q, sp, r);
  // 夜里灯笼只照右边：再压一层左暗；下方压暗
  c.setTransform(Q, 0, 0, Q, 0, 0);
  c.globalCompositeOperation = 'source-atop';
  if (!s.dusk) {
    c.fillStyle = hGrad(c, 520, 860, [
      [0, `rgba(10,12,30,${0.4})`],
      [1, 'rgba(10,12,30,0)'],
    ]);
    c.fillRect(0, 0, W, H);
  }
  c.fillStyle = vGrad(c, 580, H, [
    [0, 'rgba(4,5,10,0)'],
    [1, `rgba(4,5,10,${s.dusk ? 0.35 : 0.65})`],
  ]);
  c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'source-over';
  x.drawImage(cv, 0, 0, W, H);

  if (s.dusk) {
    // 逆光的光晕压在人物边缘
    x.save();
    x.globalCompositeOperation = 'lighter';
    glow(x, 1010, 470, 380, 260, '255,190,120', 0.18);
    x.restore();
  } else if (s.camp) embers(x, sp, 1);
  else if (!s.jail) snow(x, sp, 1);
  x.restore();
};
