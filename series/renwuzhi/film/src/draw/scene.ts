// 两个引擎共用的纯 canvas 绘制：只依赖 CanvasRenderingContext2D，不碰任何框架 API。
// 主画布上只用相对变换（save/translate/scale），因为 Motion Canvas 会预先设好舞台变换。

export type C2D = CanvasRenderingContext2D;
export type Pt = {x: number; y: number};
export type Cam = {x: number; y: number; z: number};
export type State = {
  t: number; // 秒
  cam: Cam;
  wind: number; // 0..1，阵风强度
  drift: number; // 风速对时间的积分（像素），由调用方累积
  light: number; // 灯笼亮度 0..1
  density: number; // 雪量 0..1
};
export type Options = {post?: boolean; figure?: number}; // figure：亭中人物的不透明度，0 = 空亭

export const W = 1280;
export const H = 720;
const TAU = Math.PI * 2;
const D_SUB = 0.6;

export const hash = (n: number) => {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453;
  return s - Math.floor(s);
};
export const noise = (x: number, seed = 0) => {
  const i = Math.floor(x);
  const f = x - i;
  const u = f * f * (3 - 2 * f);
  return hash(i + seed * 57.31) * (1 - u) + hash(i + 1 + seed * 57.31) * u;
};
export const clamp01 = (v: number) => Math.max(0, Math.min(1, v));
export const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
export const smooth = (a: number, b: number, v: number) => {
  const t = clamp01((v - a) / (b - a));
  return t * t * (3 - 2 * t);
};
const mod = (a: number, m: number) => ((a % m) + m) % m;

// 风速（像素/秒，向左为正）。两边引擎都按它积分出 drift
export const windSpeed = (wind: number) => 16 + wind * 320;
export const integrate = (f: (t: number) => number, t: number, dt = 1 / 60) => {
  let s = 0;
  for (let u = 0; u < t; u += dt) {
    const h = Math.min(dt, t - u);
    s += f(u + h / 2) * h;
  }
  return s;
};

/* ---------- 离屏图层池 ---------- */
const pool = new Map<string, HTMLCanvasElement>();
export const layer = (key: string, w: number, h: number) => {
  let c = pool.get(key);
  if (!c) {
    c = document.createElement('canvas');
    pool.set(key, c);
  }
  if (c.width !== w || c.height !== h) {
    c.width = w;
    c.height = h;
  }
  return c;
};

/* ---------- 视差相机 ---------- */
const applyCam = (x: C2D, c: Cam, d: number) => {
  const s = 1 + (c.z - 1) * d;
  x.translate(W / 2, H / 2);
  x.scale(s, s);
  x.translate(-W / 2 - c.x * d, -H / 2 - c.y * d);
};
const camPoint = (p: Pt, c: Cam, d: number): Pt => {
  const s = 1 + (c.z - 1) * d;
  return {x: (p.x - W / 2 - c.x * d) * s + W / 2, y: (p.y - H / 2 - c.y * d) * s + H / 2};
};
const withCam = (x: C2D, c: Cam, d: number, fn: () => void) => {
  x.save();
  applyCam(x, c, d);
  fn();
  x.restore();
};

/* ---------- 基础图元 ---------- */
export const glow = (x: C2D, cx: number, cy: number, rx: number, ry: number, rgb: string, a: number, falloff = 0.4) => {
  if (a <= 0) return;
  x.save();
  x.translate(cx, cy);
  x.scale(1, ry / rx);
  const g = x.createRadialGradient(0, 0, 0, 0, 0, rx);
  g.addColorStop(0, `rgba(${rgb},${a})`);
  g.addColorStop(falloff, `rgba(${rgb},${a * 0.35})`);
  g.addColorStop(1, `rgba(${rgb},0)`);
  x.fillStyle = g;
  x.fillRect(-rx, -rx, rx * 2, rx * 2);
  x.restore();
};
export const vGrad = (x: C2D, y0: number, y1: number, stops: [number, string][]) => {
  const g = x.createLinearGradient(0, y0, 0, y1);
  stops.forEach(([o, c]) => g.addColorStop(o, c));
  return g;
};
export const quad = (a: Pt, c: Pt, b: Pt, n = 18): Pt[] =>
  Array.from({length: n + 1}, (_, i) => {
    const t = i / n;
    const u = 1 - t;
    return {x: u * u * a.x + 2 * u * t * c.x + t * t * b.x, y: u * u * a.y + 2 * u * t * c.y + t * t * b.y};
  });

// 两头收尖的墨线：沿法线扩出变宽多边形
export const taper = (x: C2D, pts: Pt[], w0: number, w1: number, color: string) => {
  const n = pts.length;
  const L: Pt[] = [];
  const R: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)];
    const b = pts[Math.min(n - 1, i + 1)];
    const len = Math.hypot(b.x - a.x, b.y - a.y) || 1;
    const dx = (b.x - a.x) / len;
    const dy = (b.y - a.y) / len;
    const t = i / (n - 1);
    const hw = (lerp(w0, w1, t) * (0.25 + 0.75 * smooth(0, 0.12, t))) / 2;
    L.push({x: pts[i].x - dy * hw, y: pts[i].y + dx * hw});
    R.push({x: pts[i].x + dy * hw, y: pts[i].y - dx * hw});
  }
  x.fillStyle = color;
  x.beginPath();
  [...L, ...R.reverse()].forEach((p, i) => (i ? x.lineTo(p.x, p.y) : x.moveTo(p.x, p.y)));
  x.closePath();
  x.fill();
};

/* ---------- 远景 ---------- */
const sky = (x: C2D) => {
  x.fillStyle = vGrad(x, 0, H, [
    [0, '#03050b'],
    [0.42, '#0c1222'],
    [0.7, '#1a2033'],
    [1, '#10141f'],
  ]);
  x.fillRect(-200, -200, W + 400, H + 400);
  glow(x, 360, 120, 560, 300, '78,94,140', 0.2);
};

const mountains = (x: C2D) => {
  x.fillStyle = '#141a29';
  x.beginPath();
  x.moveTo(-200, H + 100);
  for (let X = -200; X <= W + 200; X += 10) {
    x.lineTo(X, 452 - 46 * noise(X / 190, 1) - 22 * noise(X / 64, 2));
  }
  x.lineTo(W + 200, H + 100);
  x.fill();
  x.fillStyle = vGrad(x, 380, 520, [
    [0, 'rgba(40,48,72,0)'],
    [1, 'rgba(40,48,72,0.55)'],
  ]);
  x.fillRect(-200, 380, W + 400, 200);
};

const city = (x: C2D) => {
  for (let i = 0; i < 36; i++) {
    const bx = -80 + i * 42 + hash(i) * 12;
    const bw = 34 + hash(i + 0.3) * 26;
    const top = 494 - hash(i + 0.7) * 34;
    x.fillStyle = '#1a1f30';
    x.fillRect(bx, top + 10, bw, 80);
    x.beginPath();
    x.moveTo(bx - 7, top + 13);
    x.quadraticCurveTo(bx + bw * 0.12, top + 9, bx + bw * 0.25, top);
    x.lineTo(bx + bw * 0.75, top);
    x.quadraticCurveTo(bx + bw * 0.88, top + 9, bx + bw + 7, top + 13);
    x.closePath();
    x.fill();
    x.strokeStyle = 'rgba(150,165,205,0.22)';
    x.lineWidth = 1.2;
    x.beginPath();
    x.moveTo(bx + bw * 0.25, top);
    x.lineTo(bx + bw * 0.75, top);
    x.stroke();
    if (hash(i + 0.9) > 0.7) {
      const wx = bx + bw * (0.3 + hash(i + 0.2) * 0.4);
      x.fillStyle = 'rgba(255,168,90,0.5)';
      x.fillRect(wx, top + 22, 4, 5);
      glow(x, wx + 2, top + 24, 14, 14, '255,150,80', 0.18);
    }
  }
  x.fillStyle = vGrad(x, 470, 566, [
    [0, 'rgba(30,36,56,0)'],
    [1, 'rgba(30,36,56,0.7)'],
  ]);
  x.fillRect(-200, 470, W + 400, 100);
};

/* ---------- 地面 ---------- */
const ground = (x: C2D, lp: Pt, L: number) => {
  x.fillStyle = vGrad(x, 548, H + 60, [
    [0, '#2a3248'],
    [0.35, '#1d2335'],
    [1, '#0e111b'],
  ]);
  x.fillRect(-300, 548, W + 600, 400);
  for (let i = 0; i < 46; i++) {
    const gx = -100 + hash(i + 3.1) * (W + 200);
    const gy = 560 + Math.pow(hash(i + 4.7), 1.6) * 180;
    x.fillStyle = 'rgba(170,185,220,0.05)';
    x.beginPath();
    x.ellipse(gx, gy, 40 + hash(i) * 90, 3 + hash(i + 1) * 4, 0, 0, TAU);
    x.fill();
  }
  x.save();
  x.globalCompositeOperation = 'lighter';
  glow(x, lp.x - 20, 558, 320, 50, '255,138,66', 0.34 * L);
  x.restore();
  // 一行脚印，从画外一直走进亭子
  const path = quad({x: 180, y: 720}, {x: 470, y: 690}, {x: 640, y: 566}, 15);
  path.forEach((p, i) => {
    const s = lerp(1.15, 0.45, i / 15);
    const side = i % 2 ? 1 : -1;
    x.fillStyle = 'rgba(6,8,16,0.55)';
    x.beginPath();
    x.ellipse(p.x + side * 7 * s, p.y, 5.5 * s, 2.3 * s, -0.25, 0, TAU);
    x.fill();
  });
};

/* ---------- 人物剪影 ---------- */
type Person = {helmet?: boolean; spear?: boolean; color: string};

const person = (x: C2D, S: State, o: Person) => {
  const fl = S.wind + Math.sin(S.t * 2.6) * 0.12 + 0.15;
  const paths: Path2D[] = [];
  const head = new Path2D();
  head.ellipse(2, -117, 7.6, 9.2, 0, 0, TAU);
  head.moveTo(8.6, -120);
  head.lineTo(11.6, -114.5);
  head.lineTo(8.4, -112.6);
  head.closePath();
  paths.push(head);
  const top = new Path2D();
  if (o.helmet) {
    top.ellipse(1, -121, 9.5, 8, 0, Math.PI, TAU);
    top.rect(-9, -121, 20, 3);
    top.moveTo(-1, -129);
    top.lineTo(1, -136);
    top.lineTo(3, -129);
  } else top.ellipse(-2.6, -128.5, 4.4, 4.4, 0, 0, TAU);
  paths.push(top);
  const neck = new Path2D();
  neck.rect(-3.5, -109, 7.5, 8);
  paths.push(neck);
  const robe = new Path2D();
  robe.moveTo(-12, -102);
  robe.bezierCurveTo(-15, -85, -13, -70, -12, -62);
  robe.bezierCurveTo(-15, -40, -20 - fl * 6, -15, -22 - fl * 10, -1);
  robe.lineTo(-25 - fl * 15, 1);
  robe.lineTo(17, 0);
  robe.bezierCurveTo(15, -25, 11, -45, 11, -62);
  robe.bezierCurveTo(13, -80, 13, -94, 9, -102);
  robe.closePath();
  paths.push(robe);
  const sleeve = new Path2D();
  sleeve.moveTo(2, -101);
  sleeve.bezierCurveTo(12, -96, 15, -80, 14, -64);
  sleeve.lineTo(17, -60);
  sleeve.lineTo(15, -56);
  sleeve.bezierCurveTo(6, -52, -6 - fl * 8, -50, -10 - fl * 12, -56);
  sleeve.bezierCurveTo(-6, -70, -4, -90, 2, -101);
  sleeve.closePath();
  paths.push(sleeve);
  x.fillStyle = o.color;
  paths.forEach((p) => x.fill(p));
  // 腰带与发带被风扯向身后
  const ribbon = (ox: number, oy: number, len: number, w: number, ph: number) => {
    const pts = Array.from({length: 16}, (_, i) => {
      const s = i / 15;
      return {
        x: ox - s * len * (0.55 + fl * 0.7),
        y: oy + s * len * 0.42 * (1 - fl * 0.5) + Math.sin(S.t * 5.2 + s * 4 + ph) * 3.5 * s * (0.4 + fl),
      };
    });
    taper(x, pts, w, w * 0.25, o.color);
  };
  ribbon(-11, -64, 34, 3.2, 0);
  ribbon(-11, -62, 26, 2.6, 1.7);
  if (!o.helmet) {
    ribbon(-5, -129, 22, 1.8, 0.6);
    ribbon(-5, -127, 17, 1.4, 2.4);
  }
  if (o.spear) {
    x.fillRect(16, -158, 2, 158);
    x.beginPath();
    x.moveTo(17, -172);
    x.lineTo(20.5, -158);
    x.lineTo(13.5, -158);
    x.closePath();
    x.fill();
  }
};

/* ---------- 风波亭 + 灯笼 ---------- */
export const lanternPos = (S: State) => {
  const a = Math.sin(S.t * 1.6) * 0.05 + (noise(S.t * 2.3, 4) - 0.5) * 0.05 * (1 + S.wind * 3) - S.wind * 0.38;
  return {x: 768 + Math.sin(a) * 38, y: 398 + Math.cos(a) * 38, a};
};
const flicker = (S: State) => 0.84 + 0.16 * noise(S.t * 11, 7) - S.wind * 0.12 * noise(S.t * 23, 9);

const pavilion = (x: C2D, S: State, lp: Pt, L: number, fig = 1) => {
  const dark = '#07080e';
  // 台基与台阶
  x.fillStyle = '#0b0d15';
  x.fillRect(548, 548, 304, 18);
  x.fillRect(650, 566, 100, 12);
  x.fillStyle = 'rgba(190,202,232,0.6)';
  x.fillRect(548, 547, 304, 2);
  x.fillRect(650, 565, 100, 1.5);
  // 后柱
  x.fillStyle = '#10131e';
  x.fillRect(600, 392, 9, 156);
  x.fillRect(791, 392, 9, 156);
  // 人物
  if (fig > 0) {
    x.save();
    x.globalAlpha = fig;
    x.translate(668, 548);
    person(x, S, {color: '#050609'});
    x.restore();
  }
  // 栏杆
  x.fillStyle = dark;
  x.fillRect(575, 512, 250, 4);
  x.fillRect(575, 538, 250, 3);
  for (let bx = 590; bx < 820; bx += 17) x.fillRect(bx, 516, 2, 22);
  // 前柱、额枋
  x.fillRect(568, 388, 12, 160);
  x.fillRect(820, 388, 12, 160);
  x.fillRect(556, 384, 288, 14);
  // 屋顶：檐口两端起翘，坡面内凹
  const roof = new Path2D();
  roof.moveTo(490, 336);
  roof.quadraticCurveTo(522, 374, 578, 386);
  roof.lineTo(822, 386);
  roof.quadraticCurveTo(878, 374, 910, 336);
  roof.quadraticCurveTo(812, 320, 744, 262);
  roof.lineTo(656, 262);
  roof.quadraticCurveTo(588, 320, 490, 336);
  roof.closePath();
  x.fill(roof);
  x.fillStyle = '#0c0e17';
  x.fillRect(560, 374, 280, 12);
  x.fillStyle = dark;
  x.beginPath();
  x.ellipse(700, 250, 6, 9, 0, 0, TAU);
  x.fill();
  x.fillRect(697, 255, 6, 8);
  x.strokeStyle = dark;
  x.lineWidth = 3;
  x.beginPath();
  x.moveTo(656, 263);
  x.quadraticCurveTo(648, 258, 646, 248);
  x.moveTo(744, 263);
  x.quadraticCurveTo(752, 258, 754, 248);
  x.stroke();
  // 屋面积雪
  x.strokeStyle = 'rgba(205,215,240,0.78)';
  x.lineWidth = 3.4;
  x.lineCap = 'round';
  x.beginPath();
  x.moveTo(494, 334);
  x.quadraticCurveTo(588, 318, 656, 261);
  x.lineTo(744, 261);
  x.quadraticCurveTo(812, 318, 906, 334);
  x.stroke();
  x.strokeStyle = 'rgba(205,215,240,0.35)';
  x.lineWidth = 1.4;
  x.beginPath();
  x.moveTo(530, 370);
  x.quadraticCurveTo(560, 380, 600, 384);
  x.moveTo(800, 384);
  x.quadraticCurveTo(840, 380, 870, 370);
  x.stroke();
  // 匾额
  x.fillStyle = '#150d0b';
  x.fillRect(674, 400, 52, 17);
  x.strokeStyle = 'rgba(160,118,60,0.6)';
  x.lineWidth = 1;
  x.strokeRect(674.5, 400.5, 51, 16);
  x.fillStyle = 'rgba(196,152,92,0.9)';
  x.font = '11px TitleSerif, serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('风 波 亭', 700, 409);
  // 灯绳
  x.strokeStyle = dark;
  x.lineWidth = 1.2;
  x.beginPath();
  x.moveTo(768, 398);
  x.lineTo(lp.x - Math.sin(lanternPos(S).a) * 13, lp.y - Math.cos(lanternPos(S).a) * 13);
  x.stroke();
  // 灯光只落在亭子和人身上
  x.globalCompositeOperation = 'source-atop';
  const g = x.createRadialGradient(lp.x, lp.y, 0, lp.x, lp.y, 270);
  g.addColorStop(0, `rgba(255,150,72,${0.8 * L})`);
  g.addColorStop(0.4, `rgba(255,118,58,${0.26 * L})`);
  g.addColorStop(1, 'rgba(255,110,50,0)');
  x.fillStyle = g;
  x.fillRect(lp.x - 270, lp.y - 270, 540, 540);
  x.fillStyle = vGrad(x, 250, 560, [
    [0, 'rgba(120,140,195,0.12)'],
    [1, 'rgba(120,140,195,0)'],
  ]);
  x.fillRect(400, 240, 600, 330);
  x.globalCompositeOperation = 'source-over';
};

const lanternBody = (x: C2D, lp: Pt & {a: number}, L: number) => {
  x.save();
  x.translate(lp.x, lp.y);
  x.rotate(-lp.a);
  const g = x.createRadialGradient(0, 0, 0, 0, 0, 13);
  g.addColorStop(0, `rgba(255,${Math.round(200 + 40 * L)},${Math.round(120 + 60 * L)},1)`);
  g.addColorStop(0.45, `rgba(${Math.round(150 + 90 * L)},${Math.round(50 + 50 * L)},30,1)`);
  g.addColorStop(1, `rgba(${Math.round(70 + 60 * L)},20,16,1)`);
  x.fillStyle = g;
  x.beginPath();
  x.ellipse(0, 0, 10, 13, 0, 0, TAU);
  x.fill();
  x.fillStyle = '#0a0706';
  x.fillRect(-6, -15, 12, 3.5);
  x.fillRect(-6, 11.5, 12, 3.5);
  x.fillRect(-0.6, 15, 1.2, 9);
  x.restore();
  x.save();
  x.globalCompositeOperation = 'lighter';
  glow(x, lp.x, lp.y, 46, 46, '255,196,120', 0.55 * L, 0.25);
  glow(x, lp.x, lp.y, 230, 200, '255,128,60', 0.2 * L);
  x.restore();
};

/* ---------- 前景梅枝 ---------- */
const plum = (x: C2D, S: State) => {
  x.save();
  x.translate(30, 46);
  x.scale(1.25, 1.25);
  x.translate(-40, 30);
  x.rotate(Math.sin(S.t * 1.1) * 0.012 + S.wind * 0.03);
  x.translate(40, -30);
  x.filter = 'blur(2.5px)';
  const c = '#05060a';
  const branches: [Pt, Pt, Pt, number, number][] = [
    [{x: -40, y: 30}, {x: 140, y: 64}, {x: 340, y: 150}, 16, 3],
    [{x: 110, y: 66}, {x: 170, y: 130}, {x: 205, y: 196}, 8, 2],
    [{x: 228, y: 104}, {x: 272, y: 86}, {x: 336, y: 66}, 6, 1.5],
    [{x: 300, y: 134}, {x: 334, y: 172}, {x: 368, y: 178}, 4, 1],
    [{x: 40, y: 44}, {x: 60, y: 0}, {x: 92, y: -24}, 7, 2],
  ];
  branches.forEach(([a, m, b, w0, w1]) => {
    const pts = quad(a, m, b);
    taper(x, pts, w0, w1, c);
    x.strokeStyle = 'rgba(200,212,238,0.4)';
    x.lineWidth = 1.6;
    x.beginPath();
    pts.forEach((p, i) => (i ? x.lineTo(p.x, p.y - w0 * 0.38 * (1 - i / pts.length)) : x.moveTo(p.x, p.y - w0 * 0.4)));
    x.stroke();
  });
  const blossoms: [number, number, number][] = [
    [160, 82, 5.5],
    [196, 186, 4.5],
    [252, 98, 5],
    [318, 140, 4],
    [338, 66, 3.5],
    [70, 18, 4.5],
    [362, 176, 3],
    [128, 106, 3],
  ];
  blossoms.forEach(([bx, by, r], i) => {
    for (let k = 0; k < 5; k++) {
      const a = (k / 5) * TAU + i;
      x.fillStyle = '#9e2234';
      x.beginPath();
      x.arc(bx + Math.cos(a) * r * 0.55, by + Math.sin(a) * r * 0.55, r * 0.55, 0, TAU);
      x.fill();
    }
    x.fillStyle = '#e5ad74';
    x.beginPath();
    x.arc(bx, by, r * 0.22, 0, TAU);
    x.fill();
  });
  x.restore();
};

/* ---------- 雪 ---------- */
const SNOW = [
  {n: 260, r: [0.7, 1.5], v: [22, 38], a: 0.5, d: 0.3, k: 0.5, blur: 0},
  {n: 150, r: [1.4, 2.6], v: [46, 76], a: 0.78, d: 0.7, k: 1, blur: 0},
  {n: 24, r: [6, 12], v: [110, 170], a: 0.26, d: 1.5, k: 1.8, blur: 4},
];
const snow = (x: C2D, S: State, li: number, lpS: Pt, L: number) => {
  const sp = SNOW[li];
  x.save();
  applyCam(x, S.cam, sp.d);
  if (sp.blur) x.filter = `blur(${sp.blur}px)`;
  x.lineCap = 'round';
  const vx = -windSpeed(S.wind) * sp.k;
  for (let i = 0; i < sp.n; i++) {
    const id = li * 1000 + i;
    const vis = clamp01((S.density - hash(id + 0.11)) * 8);
    if (vis <= 0) continue;
    const r = lerp(sp.r[0], sp.r[1], hash(id + 0.23));
    const v = lerp(sp.v[0], sp.v[1], hash(id + 0.37));
    const y = mod(hash(id + 0.51) * 800 + S.t * v, 800) - 40;
    const px = mod(hash(id + 0.67) * 1500 - S.drift * sp.k + Math.sin(S.t * (0.8 + hash(id) * 1.4) + id) * 14, 1500) - 110;
    const sc = camPoint({x: px, y}, S.cam, sp.d);
    const dist = Math.hypot(sc.x - lpS.x, sc.y - lpS.y);
    const warm = Math.pow(clamp01(1 - dist / 190), 2) * L;
    const R = Math.round(lerp(215, 255, warm));
    const G = Math.round(lerp(224, 196, warm));
    const B = Math.round(lerp(245, 140, warm));
    x.strokeStyle = `rgba(${R},${G},${B},${sp.a * vis * (1 + warm * 0.6)})`;
    x.lineWidth = r * 2;
    x.beginPath();
    x.moveTo(px, y);
    x.lineTo(px - vx * 0.025, y - v * 0.025);
    x.stroke();
  }
  x.restore();
};

/* ---------- 手写后期（Motion Canvas 用；Remotion 改用 @remotion/effects） ---------- */
const grainTiles: HTMLCanvasElement[] = [];
const grainTile = (i: number) => {
  if (!grainTiles[i]) {
    const c = document.createElement('canvas');
    c.width = c.height = 256;
    const g = c.getContext('2d')!;
    const img = g.createImageData(256, 256);
    for (let p = 0; p < 256 * 256; p++) {
      const v = 128 + (hash(p * 1.37 + i * 7.1) - 0.5) * 255;
      img.data[p * 4] = img.data[p * 4 + 1] = img.data[p * 4 + 2] = v;
      img.data[p * 4 + 3] = 255;
    }
    g.putImageData(img, 0, 0);
    grainTiles[i] = c;
  }
  return grainTiles[i];
};
const post = (x: C2D, t: number) => {
  const vg = x.createRadialGradient(W / 2, 380, 240, W / 2, 380, 820);
  vg.addColorStop(0, 'rgba(1,2,8,0)');
  vg.addColorStop(0.6, 'rgba(1,2,8,0.32)');
  vg.addColorStop(1, 'rgba(1,2,8,0.82)');
  x.fillStyle = vg;
  x.fillRect(0, 0, W, H);
  const f = Math.floor(t * 30);
  x.save();
  x.globalCompositeOperation = 'overlay';
  x.globalAlpha = 0.07;
  x.translate(-(hash(f) * 256), -(hash(f + 0.5) * 256));
  x.fillStyle = x.createPattern(grainTile(f % 4), 'repeat')!;
  x.fillRect(0, 0, W + 256, H + 256);
  x.restore();
};

/* ---------- 整帧 ---------- */
// x：主画布上下文；Q：逻辑 1280×720 到实际像素的倍率
export const drawFrame = (x: C2D, Q: number, S: State, opt: Options = {}) => {
  const L = clamp01(S.light * flicker(S));
  const lp = lanternPos(S);
  const lpS = camPoint(lp, S.cam, D_SUB);
  x.save();
  x.scale(Q, Q);
  withCam(x, S.cam, 0.05, () => sky(x));
  withCam(x, S.cam, 0.12, () => mountains(x));
  withCam(x, S.cam, 0.25, () => city(x));
  snow(x, S, 0, lpS, L);
  withCam(x, S.cam, D_SUB, () => {
    ground(x, lp, L);
    x.save();
    x.translate(430, 556);
    x.scale(0.52, 0.52);
    person(x, S, {helmet: true, spear: true, color: '#0a0c14'});
    x.restore();
  });
  // 亭子在独立离屏层里画，便于 source-atop 只给它打灯
  const CW = Math.ceil(W * Q);
  const CH = Math.ceil(H * Q);
  const sub = layer('sub', CW, CH);
  const sx = sub.getContext('2d')!;
  sx.setTransform(1, 0, 0, 1, 0, 0);
  sx.clearRect(0, 0, CW, CH);
  sx.setTransform(Q, 0, 0, Q, 0, 0);
  applyCam(sx, S.cam, D_SUB);
  pavilion(sx, S, lp, L, opt.figure ?? 1);
  x.drawImage(sub, 0, 0, W, H);
  withCam(x, S.cam, D_SUB, () => lanternBody(x, lp, L));
  snow(x, S, 1, lpS, L);
  withCam(x, S.cam, 1.5, () => plum(x, S));
  snow(x, S, 2, lpS, L);
  if (opt.post) post(x, S.t);
  x.restore();
};

/* ---------- 标题墨带 ---------- */
// 一笔横扫的干墨带，p：0..1 从左往右刷出
export const brushBand = (x: C2D, cx: number, cy: number, w: number, h: number, p: number, seed = 3) => {
  if (p <= 0) return;
  const x0 = cx - w / 2;
  const xe = x0 + w * p;
  const prof = (X: number) => {
    const u = (X - x0) / w;
    return (0.35 + 0.65 * smooth(0, 0.05, u)) * (1 - 0.3 * smooth(0.82, 1, u));
  };
  const edge = (X: number, s: number) => (noise(X / 26, seed + s) - 0.5) * h * 0.22 + (noise(X / 7, seed + s + 3) - 0.5) * h * 0.08;
  x.save();
  x.fillStyle = 'rgba(9,7,9,0.9)';
  x.beginPath();
  for (let X = x0; X <= xe; X += 4) x.lineTo(X, cy - (h / 2) * prof(X) + edge(X, 0));
  for (let X = xe; X >= x0; X -= 4) x.lineTo(X, cy + (h / 2) * prof(X) + edge(X, 1));
  x.closePath();
  x.fill();
  // 飞白：只在笔尾，断续的细丝拖出墨带
  x.lineCap = 'round';
  for (let k = 0; k < 22; k++) {
    const yy = cy + (hash(seed + k) - 0.5) * h * 0.86 * prof(xe);
    const start = xe - (40 + hash(seed + k + 0.4) * 110);
    const end = xe + hash(seed + k + 0.7) * 70 * p;
    x.strokeStyle = `rgba(9,7,9,${0.3 + hash(k + 0.8) * 0.45})`;
    x.lineWidth = 1 + hash(k + 0.2) * 3;
    x.beginPath();
    for (let X = start; X < end; X += 14 + hash(k + X) * 18) {
      const seg = 6 + hash(k * 3.1 + X) * 22;
      x.moveTo(X, yy + (X - start) * 0.01);
      x.lineTo(Math.min(end, X + seg), yy + (Math.min(end, X + seg) - start) * 0.01);
    }
    x.stroke();
  }
  x.restore();
};
