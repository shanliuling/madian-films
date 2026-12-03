// 岳飞中景（到大腿）：有身体、有手臂、会演的镜头。
// 头部复用特写的画法；身体 = 披风 + 身甲 + 腰带兽面 + 甲裙；两条手臂 + 沥泉枪。
// 画面左手（他的右手）不拿东西，按关节角度插值（FK）；画面右手握枪，给手的位置和肘的方向，反解肘部（IK）。
// 动作时间线：站定 → 下沉蓄力 → 举枪过顶 → 向右前方刺出（带过冲）、左拳上扬、张嘴喊 → 远处军阵举枪响应 → 回头盯镜头
import {C2D, Pt, clamp01, glow, hash, layer, lerp, noise, vGrad, W, H} from './scene';
import {applyRelief, relief} from './relief';
import {C, LIGHTS, NECK, P, PAULDRON, Pose, SCARF, TAU, beard, clipped, dusk, ell, faceBase, faceFeat, fill, goldGrad, hGrad, headParts, helmet, line, mirror, neckGuard, yawFeat, yawSkull} from './yuefei';

export type HeroP = {
  raise?: number; // 举枪（秒）
  point?: number; // 刺出（秒）
  settle?: number; // 回头盯镜头（秒）
  gust?: [number, number];
  blinks?: number[];
};

const io = (v: number) => {
  const t = clamp01(v);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
// 带过冲：冲过头再弹回
const outBack = (v: number, c1 = 1.9) => {
  const t = clamp01(v);
  return 1 + (c1 + 1) * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const decay = (dt: number, k: number) => (dt < 0 ? 0 : Math.exp(-dt * k));
const mix = (a: Pt, b: Pt, k: number): Pt => ({x: lerp(a.x, b.x, k), y: lerp(a.y, b.y, k)});
const deg = Math.PI / 180;

/* ---------------- 构图 ---------------- */
const OX = 560;
const OY = 250;
const S = 0.48;
const HEAD = 1.28;
const L1 = 250; // 上臂
const L2 = 225; // 前臂
const SH_A: Pt = {x: -235, y: 285};
const SH_B: Pt = {x: 235, y: 285};
// 枪手三个姿势：手的位置、肘的方向（pole）、枪的角度
const B_REST = {h: {x: 330, y: 560}, pole: {x: 430, y: 480}, ang: -1.5};
const B_RAISE = {h: {x: 280, y: 100}, pole: {x: 480, y: 200}, ang: -50 * deg};
const B_POINT = {h: {x: 650, y: 200}, pole: {x: 450, y: 420}, ang: -14 * deg};
// 空手：叉腰 → 握拳上扬（上臂角、前臂角）
const A_REST = {u: 138 * deg, f: 40 * deg};
const A_PUMP = {u: 191 * deg, f: -77 * deg};

type Rig = {
  t: number;
  z: number;
  shx: number;
  shy: number;
  dx: number;
  dy: number;
  lean: number;
  breath: number;
  head: number;
  yaw: number;
  wind: number;
  ea: Pt;
  wa: Pt;
  eb: Pt;
  wb: Pt;
  ang: number;
  lag: number;
  reach: number; // 握点到枪尖的距离：刺出时手往枪尾滑
};

const ik = (s: Pt, t: Pt, pole: Pt): [Pt, Pt] => {
  const dx = t.x - s.x;
  const dy = t.y - s.y;
  const d = Math.max(30, Math.min(L1 + L2 - 1, Math.hypot(dx, dy)));
  const th = Math.atan2(dy, dx);
  const a = Math.acos(Math.max(-1, Math.min(1, (L1 * L1 + d * d - L2 * L2) / (2 * L1 * d))));
  const [e0, e1] = [th + a, th - a].map((q) => ({x: s.x + Math.cos(q) * L1, y: s.y + Math.sin(q) * L1}));
  const e = Math.hypot(e0.x - pole.x, e0.y - pole.y) < Math.hypot(e1.x - pole.x, e1.y - pole.y) ? e0 : e1;
  return [e, {x: s.x + Math.cos(th) * d, y: s.y + Math.sin(th) * d}];
};

const beats = (t: number, p: HeroP) => {
  const R0 = p.raise ?? 1;
  const P0 = p.point ?? 2.3;
  const S0 = p.settle ?? 4.4;
  return {
    R0,
    P0,
    dip: Math.sin(Math.PI * clamp01((t - (R0 - 0.3)) / 0.45)),
    raise: outBack((t - R0) / 0.4, 1.2),
    pt: outBack((t - P0) / 0.25),
    pump: outBack((t - P0 - 0.08) / 0.3),
    settle: io((t - S0) / 0.8),
  };
};

const spearAng = (t: number, p: HeroP) => {
  const b = beats(t, p);
  return lerp(lerp(B_REST.ang, B_RAISE.ang, b.raise), B_POINT.ang, b.pt) + b.dip * 0.12;
};

const rigOf = (t: number, dur: number, p: HeroP): Rig & {b: ReturnType<typeof beats>} => {
  const b = beats(t, p);
  const hb = mix(mix(B_REST.h, B_RAISE.h, b.raise), B_POINT.h, b.pt);
  const pole = mix(mix(B_REST.pole, B_RAISE.pole, b.raise), B_POINT.pole, b.pt);
  const [eb, wb] = ik(SH_B, hb, pole);
  const u = lerp(A_REST.u, A_PUMP.u, b.pump);
  const f = lerp(A_REST.f, A_PUMP.f, b.pump);
  const ea = {x: SH_A.x + Math.cos(u) * L1, y: SH_A.y + Math.sin(u) * L1};
  const wa = {x: ea.x + Math.cos(f) * L2, y: ea.y + Math.sin(f) * L2};
  const g = p.gust ? io((t - p.gust[0]) / 0.5) * (1 - io((t - (p.gust[1] - 0.6)) / 0.6)) : 0;
  const hit = decay(t - b.P0 - 0.05, 10) * (t > b.P0 ? 1 : 0);
  const ang = spearAng(t, p);
  return {
    b,
    t,
    z: lerp(1, 1.07, io(t / dur)) + 0.035 * decay(t - b.P0 - 0.12, 6) * (t > b.P0 ? 1 : 0),
    shx: (noise(t * 40, 1) - 0.5) * 12 * hit,
    shy: (noise(t * 40, 2) - 0.5) * 12 * hit,
    dx: 14 * b.pt,
    dy: 16 * b.dip - 6 * b.raise * (1 - b.pt),
    lean: -0.03 * b.raise * (1 - b.pt) + 0.05 * b.pt - 0.02 * b.settle,
    breath: Math.sin(t * 1.9),
    head: -0.03 * b.raise * (1 - b.pt) + 0.03 * b.pt,
    yaw: lerp(0.35 * b.pt, -0.05, b.settle),
    wind: 0.25 + 0.75 * g + 0.3 * decay(t - b.P0, 3) * b.pt,
    ea,
    wa,
    eb,
    wb,
    ang,
    lag: ang - spearAng(t - 0.08, p),
    reach: lerp(560, 700, clamp01(b.pt)),
  };
};

/* ---------------- 变换（都是相对变换，调用前先 setTransform 到画布比例） ---------------- */
const camT = (c: C2D, r: Rig, par = 1) => {
  const z = 1 + (r.z - 1) * par;
  c.translate(W / 2, H / 2);
  c.scale(z, z);
  c.translate(-W / 2 + r.shx * par, -H / 2 + r.shy * par);
};
const torsoT = (c: C2D, r: Rig) => {
  camT(c, r);
  c.translate(OX, OY);
  c.scale(S, S);
  c.translate(r.dx, r.dy + r.breath * 2.4);
  c.translate(0, 560);
  c.rotate(r.lean);
  c.translate(0, -560);
};
const headT = (c: C2D, r: Rig) => {
  torsoT(c, r);
  c.translate(0, r.breath * 1.2);
  c.rotate(r.head);
  // 纸偶比例：头放大，不然身子像个柜子
  c.scale(1.04 * HEAD, 0.92 * HEAD);
};
const at = (c: C2D, q: number, f: (c: C2D, r: Rig) => void, r: Rig) => {
  c.setTransform(q, 0, 0, q, 0, 0);
  f(c, r);
};

/* ---------------- 部件形状 ---------------- */
const TORSO = P('M -292,286 C -270,236 -190,212 -112,204 L 112,204 C 190,212 270,236 292,286 C 296,360 282,440 252,560 L -252,560 C -282,440 -296,360 -292,286 Z');
const BELT = P('M -262,546 C -100,566 100,566 262,546 L 266,602 C 100,620 -100,620 -266,602 Z');
const ROBE = P('M -70,596 L 70,596 L 100,1000 L -100,1000 Z');

const capeP = (r: Rig) => {
  const w = r.wind;
  const t = r.t;
  const p = new Path2D();
  const lx = -560 - w * 240;
  p.moveTo(-230, 230);
  p.bezierCurveTo(-380 - w * 80, 260 + Math.sin(t * 3.3) * 14, -470 - w * 160, 600 + Math.sin(t * 2.7 + 1) * 30, lx, 1010 + Math.sin(t * 3) * 20);
  for (let i = 1; i <= 10; i++) {
    const u = i / 10;
    p.lineTo(lerp(lx, 380, u), 1010 + Math.sin(t * 4.2 + u * 7) * 22 * (1 - u));
  }
  p.bezierCurveTo(340, 700, 320, 400, 230, 230);
  p.closePath();
  return p;
};

const skirtP = (r: Rig, side: 1 | -1) => {
  const sw = Math.sin(r.t * 2.2 + side) * 6 - r.wind * 14;
  const p = new Path2D();
  p.moveTo(-266 * side, 598);
  p.bezierCurveTo(-200 * side, 612, -60 * side, 618, -8 * side, 612);
  p.lineTo(-20 * side + sw, 990);
  p.bezierCurveTo(-120 * side + sw, 1000, -230 * side + sw, 995, -340 * side + sw * 1.4, 965);
  p.closePath();
  return p;
};

// 一段手臂：四边形 + 两头的圆（分开填，避免 nonzero 填色时互相挖洞）
const limb = (x: C2D, a: Pt, b: Pt, w0: number, w1: number) => {
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  const nx = -(b.y - a.y) / l;
  const ny = (b.x - a.x) / l;
  x.beginPath();
  x.moveTo(a.x + (nx * w0) / 2, a.y + (ny * w0) / 2);
  x.lineTo(b.x + (nx * w1) / 2, b.y + (ny * w1) / 2);
  x.lineTo(b.x - (nx * w1) / 2, b.y - (ny * w1) / 2);
  x.lineTo(a.x - (nx * w0) / 2, a.y - (ny * w0) / 2);
  x.closePath();
  x.fill();
  x.beginPath();
  x.arc(a.x, a.y, w0 / 2, 0, TAU);
  x.fill();
  x.beginPath();
  x.arc(b.x, b.y, w1 / 2, 0, TAU);
  x.fill();
};
const dirOf = (a: Pt, b: Pt) => {
  const l = Math.hypot(b.x - a.x, b.y - a.y) || 1;
  return {x: (b.x - a.x) / l, y: (b.y - a.y) / l};
};
const fistC = (e: Pt, w: Pt) => {
  const d = dirOf(e, w);
  return {x: w.x + d.x * 24, y: w.y + d.y * 24};
};
const spearEnds = (r: Rig) => {
  const g = fistC(r.eb, r.wb);
  const d = {x: Math.cos(r.ang), y: Math.sin(r.ang)};
  const back = 1160 - r.reach;
  return {g, d, tip: {x: g.x + d.x * r.reach, y: g.y + d.y * r.reach}, butt: {x: g.x - d.x * back, y: g.y - d.y * back}};
};

/* ---------------- 平涂 ---------------- */
const cape = (x: C2D, r: Rig) => {
  const p = capeP(r);
  fill(x, p, hGrad(x, -700, 380, [
    [0, C.redDark],
    [0.55, C.red],
    [1, '#a3262a'],
  ]));
  clipped(x, p, () => {
    for (let k = 0; k < 6; k++) {
      const bx = -180 - k * 60 - r.wind * 90;
      line(x, {x: -200 - k * 6, y: 250}, {x: bx, y: 560 + Math.sin(r.t * 3 + k) * 20}, {x: bx - 80 - r.wind * 140, y: 1020}, 22, 6, 'rgba(40,5,10,0.4)');
    }
  });
};

const torso = (x: C2D, r: Rig) => {
  // 甲裙下露出的战袍
  fill(x, ROBE, vGrad(x, 596, 1000, [
    [0, C.redDark],
    [1, C.red],
  ]));
  for (const side of [1, -1] as const) {
    const p = skirtP(r, side);
    fill(x, p, C.iron);
    clipped(x, p, () => {
      for (let row = 0; row < 18; row++) {
        const y = 600 + row * 22;
        for (let col = -15; col <= 15; col++) {
          const sx = col * 24 + (row % 2) * 12;
          x.fillStyle = (row + col) % 3 ? '#3a3f4e' : '#323644';
          x.fillRect(sx - 11, y, 22, 20);
          x.strokeStyle = C.ironDark;
          x.lineWidth = 1.4;
          x.strokeRect(sx - 11, y, 22, 20);
          x.fillStyle = 'rgba(243,210,131,0.5)';
          x.beginPath();
          x.arc(sx, y + 4, 1.6, 0, TAU);
          x.fill();
        }
        if (row % 4 === 3) {
          x.strokeStyle = C.red;
          x.lineWidth = 4;
          x.beginPath();
          x.moveTo(-360, y + 21);
          x.lineTo(360, y + 21);
          x.stroke();
        }
      }
    });
    x.strokeStyle = C.gold;
    x.lineWidth = 3;
    x.stroke(p);
  }
  // 身甲：鱼鳞
  fill(x, TORSO, C.iron);
  clipped(x, TORSO, () => {
    for (let row = 0; row < 28; row++) {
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
      }
    }
  });
  // 绊甲绦 + 护心镜
  mirror(x, () => {
    line(x, {x: 150, y: 214}, {x: 90, y: 260}, {x: 36, y: 300}, 16, 13, C.red);
  });
  const mg = x.createRadialGradient(16, 304, 4, 0, 322, 46);
  mg.addColorStop(0, '#f6dca0');
  mg.addColorStop(0.35, '#c09048');
  mg.addColorStop(0.8, '#6a4a22');
  mg.addColorStop(1, '#3a2812');
  x.fillStyle = mg;
  x.beginPath();
  x.arc(0, 322, 46, 0, TAU);
  x.fill();
  x.strokeStyle = C.goldLight;
  x.lineWidth = 5;
  x.stroke();
  // 腰带 + 兽面
  fill(x, BELT, goldGrad(x, 546, 620));
  x.strokeStyle = C.goldDark;
  x.lineWidth = 2;
  x.stroke(BELT);
  x.fillStyle = goldGrad(x, 540, 630);
  x.beginPath();
  x.ellipse(0, 585, 54, 46, 0, 0, TAU);
  x.fill();
  x.strokeStyle = C.goldDark;
  x.lineWidth = 3;
  x.stroke();
  x.fillStyle = C.goldDark;
  for (const s of [-1, 1]) {
    x.beginPath();
    x.ellipse(s * 20, 574, 9, 6, s * 0.4, 0, TAU);
    x.fill();
  }
  x.strokeStyle = C.goldDark;
  x.lineWidth = 4;
  x.beginPath();
  x.arc(0, 606, 14, 0, TAU);
  x.stroke();
  // 脖子、领巾
  fill(x, NECK, '#9b6b56');
  clipped(x, NECK, () => {
    x.fillStyle = 'rgba(40,22,26,0.6)';
    x.fillRect(-60, 110, 120, 70);
  });
  fill(x, SCARF, vGrad(x, 196, 266, [
    [0, C.redLight],
    [0.5, C.red],
    [1, C.redDark],
  ]));
};

const pauldron = (x: C2D, ua: number, rest: number) => {
  x.save();
  x.translate(200, 240);
  x.rotate((ua - rest) * 0.6);
  x.translate(-200, -240);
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
  x.restore();
};
// 肩甲跟着上臂转一点；镜像那边在镜像坐标里算角度
const paulAngle = (s: Pt, e: Pt, side: 1 | -1) => Math.atan2(e.y - s.y, (e.x - s.x) * side);
const PAUL_REST = 0.39;

const upperArm = (x: C2D, s: Pt, e: Pt) => {
  x.fillStyle = C.red;
  limb(x, s, e, 92, 74);
  const d = dirOf(s, e);
  for (const u of [0.55, 0.8]) {
    const m = mix(s, e, u);
    line(x, {x: m.x - d.y * 36, y: m.y + d.x * 36}, {x: m.x + d.x * 10, y: m.y + d.y * 10}, {x: m.x + d.y * 34, y: m.y - d.x * 34}, 4, 1.5, 'rgba(50,5,10,0.55)');
  }
};
const forearm = (x: C2D, e: Pt, w: Pt) => {
  x.fillStyle = '#3c4252';
  limb(x, e, w, 70, 56);
  const d = dirOf(e, w);
  for (const [u, wd] of [
    [0.12, 66],
    [0.9, 56],
  ] as const) {
    const m = mix(e, w, u);
    x.strokeStyle = C.gold;
    x.lineWidth = 7;
    x.beginPath();
    x.moveTo(m.x - (d.y * wd) / 2, m.y + (d.x * wd) / 2);
    x.lineTo(m.x + (d.y * wd) / 2, m.y - (d.x * wd) / 2);
    x.stroke();
  }
  line(x, mix(e, w, 0.2), mix(e, w, 0.5), mix(e, w, 0.82), 3, 3, 'rgba(243,210,131,0.6)');
};
const fist = (x: C2D, e: Pt, w: Pt, flip: 1 | -1) => {
  const d = dirOf(e, w);
  x.save();
  x.translate(w.x, w.y);
  x.rotate(Math.atan2(d.y, d.x));
  x.scale(1, flip);
  fill(x, P('M 0,-24 C 20,-32 50,-28 56,-8 C 60,8 52,26 30,28 C 12,30 0,22 -4,10 Z'), C.skin);
  line(x, {x: 44, y: -24}, {x: 58, y: 0}, {x: 44, y: 24}, 2.4, 1.6, 'rgba(90,45,35,0.75)');
  for (let k = -1; k <= 1; k++) line(x, {x: 32, y: k * 11}, {x: 46, y: k * 11 + 1}, {x: 55, y: k * 11}, 1.4, 0.6, 'rgba(90,45,35,0.55)');
  line(x, {x: 6, y: -22}, {x: 26, y: -30}, {x: 40, y: -16}, 13, 8, '#dca07c');
  x.restore();
};

const spear = (x: C2D, r: Rig) => {
  const {d, tip, butt} = spearEnds(r);
  const neck = {x: tip.x - d.x * 130, y: tip.y - d.y * 130};
  x.lineCap = 'round';
  x.strokeStyle = '#3a1a12';
  x.lineWidth = 14;
  x.beginPath();
  x.moveTo(butt.x, butt.y);
  x.lineTo(neck.x, neck.y);
  x.stroke();
  x.strokeStyle = 'rgba(200,120,90,0.5)';
  x.lineWidth = 3;
  x.beginPath();
  x.moveTo(butt.x - d.y * 3, butt.y + d.x * 3);
  x.lineTo(neck.x - d.y * 3, neck.y + d.x * 3);
  x.stroke();
  // 枪缨：往枪尾方向甩，受风和挥动的滞后影响
  const sw = -r.lag * 900;
  const fall = {x: -d.x * 0.5 - r.wind * 0.6 + -d.y * sw * 0.01, y: -d.y * 0.5 + 0.6 + d.x * sw * 0.01};
  const fl = Math.hypot(fall.x, fall.y) || 1;
  for (let i = 0; i < 16; i++) {
    const len = 110 + hash(i + 0.3) * 50;
    const wob = Math.sin(r.t * 7 + i) * 8;
    const a = {x: neck.x + d.x * 6, y: neck.y + d.y * 6};
    const c = {x: a.x + (fall.x / fl) * len * 0.5 - d.y * (i - 8) * 3, y: a.y + (fall.y / fl) * len * 0.4 + d.x * (i - 8) * 3};
    const b = {x: a.x + (fall.x / fl) * len + wob, y: a.y + (fall.y / fl) * len + wob * 0.5};
    line(x, a, c, b, 7, 1, i % 3 ? C.red : C.redLight);
  }
  // 金箍 + 枪头
  x.save();
  x.translate(neck.x, neck.y);
  x.rotate(r.ang);
  x.fillStyle = goldGrad(x, -14, 14);
  x.fillRect(-10, -12, 26, 24);
  x.fillStyle = vGrad(x, -16, 16, [
    [0, '#f4f6fb'],
    [0.5, '#a6adbd'],
    [1, '#4c5466'],
  ]);
  x.beginPath();
  x.moveTo(16, -9);
  x.bezierCurveTo(50, -20, 100, -10, 132, 0);
  x.bezierCurveTo(100, 10, 50, 20, 16, 9);
  x.closePath();
  x.fill();
  x.strokeStyle = 'rgba(30,34,44,0.7)';
  x.lineWidth = 1.6;
  x.stroke();
  x.strokeStyle = 'rgba(255,255,255,0.7)';
  x.beginPath();
  x.moveTo(20, 0);
  x.lineTo(126, 0);
  x.stroke();
  x.restore();
};

/* ---------------- 2.5D ---------------- */
const shade = (cv: HTMLCanvasElement, Q: number, r: Rig) => {
  const k = 0.5;
  const q = Q * k;
  const R = relief('hero', Math.ceil(W * q), Math.ceil(H * q));
  const m = (S * r.z) / 1.08;
  const T = (x: C2D) => at(x, q, torsoT, r);
  const HdS = (x: C2D) => {
    at(x, q, headT, r);
    yawSkull(x, r.yaw);
  };
  const HdF = (x: C2D) => {
    at(x, q, headT, r);
    yawFeat(x, r.yaw);
  };
  R.begin();
  R.part(T, (x) => x.fill(capeP(r)), {r: 40 * m, spec: 0.08});
  R.part(T, (x) => x.fill(ROBE), {r: 24 * m, spec: 0.05});
  R.part(T, (x) => {
    x.fill(skirtP(r, 1));
    x.fill(skirtP(r, -1));
  }, {r: 30 * m, spec: 0.45, shin: 0.5});
  R.part(T, (x) => x.fill(TORSO), {r: 60 * m, spec: 0.45, shin: 0.5});
  R.part(T, ell(0, 322, 46, 46), {r: 16 * m, spec: 1, shin: 1});
  R.part(T, (x) => x.fill(BELT), {r: 10 * m, spec: 0.9, shin: 0.7});
  R.part(T, ell(0, 585, 54, 46), {r: 18 * m, spec: 1, shin: 0.8});
  R.part(T, (x) => x.fill(NECK), {r: 14 * m, spec: 0.1});
  R.part(T, (x) => x.fill(SCARF), {r: 10 * m, spec: 0.08});
  headParts(R, HdS, HdF, m);
  const arm = (s: Pt, e: Pt, w: Pt, side: 1 | -1) => {
    R.part(T, (x) => limb(x, s, e, 92, 74), {r: 26 * m, spec: 0.1});
    R.part(T, (x) => {
      if (side < 0) x.scale(-1, 1);
      const sp = side < 0 ? {x: -s.x, y: s.y} : s;
      const ep = side < 0 ? {x: -e.x, y: e.y} : e;
      x.translate(200, 240);
      x.rotate((paulAngle(sp, ep, 1) - PAUL_REST) * 0.6);
      x.translate(-200, -240);
      x.fill(PAULDRON);
    }, {r: 20 * m, spec: 0.6, shin: 0.5});
    R.part(T, (x) => limb(x, e, w, 70, 56), {r: 22 * m, spec: 0.7, shin: 0.6});
    R.part(T, (x) => {
      const c = fistC(e, w);
      x.beginPath();
      x.arc(c.x, c.y, 28, 0, TAU);
      x.fill();
    }, {r: 18 * m, spec: 0.12});
  };
  arm(SH_A, r.ea, r.wa, -1);
  arm(SH_B, r.eb, r.wb, 1);
  const {mul, add} = R.light(LIGHTS.dusk);
  applyRelief(cv, mul, add, 'hero');
};

/* ---------------- 整帧 ---------------- */
export const drawHero = (x: C2D, Q: number, lt: number, dur: number, p: HeroP) => {
  const r = rigOf(lt, dur, p);
  const {b} = r;
  const quick = (p.blinks ?? []).reduce((mm, t0) => Math.max(mm, lt < t0 ? 0 : lt < t0 + 0.07 ? (lt - t0) / 0.07 : lt < t0 + 0.2 ? 1 - (lt - t0 - 0.07) / 0.13 : 0), 0);
  const pose: Pose = {
    t: lt,
    blink: quick,
    look: {x: lerp(3.5 * b.pt, 0, b.settle), y: 0.5 - 1.5 * b.raise * (1 - b.pt)},
    wind: r.wind,
    light: 1,
    zoom: 1,
    yaw: r.yaw,
    mouth: io((lt - b.P0 - 0.02) / 0.1) * (1 - io((lt - b.P0 - 1.2) / 0.3)) * 0.9,
    brow: clamp01(0.6 * b.raise + 0.4 * b.pt),
    cheer: clamp01((lt - b.P0 - 0.25) / 0.9),
    dusk: true,
  };

  x.save();
  x.scale(Q, Q);
  x.save();
  camT(x, r, 0.5);
  dusk(x, pose);
  x.restore();

  const CW = Math.ceil(W * Q);
  const CH = Math.ceil(H * Q);
  const cv = layer('hero-char', CW, CH);
  const c = cv.getContext('2d')!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.clearRect(0, 0, CW, CH);
  at(c, Q, torsoT, r);
  cape(c, r);
  torso(c, r);
  at(c, Q, headT, r);
  yawSkull(c, r.yaw);
  neckGuard(c);
  faceBase(c, pose);
  helmet(c, pose);
  at(c, Q, headT, r);
  yawFeat(c, r.yaw);
  faceFeat(c, pose);
  beard(c, pose);
  // 空手（画面左）
  at(c, Q, torsoT, r);
  upperArm(c, SH_A, r.ea);
  c.save();
  c.scale(-1, 1);
  pauldron(c, paulAngle(SH_A, r.ea, -1), PAUL_REST);
  c.restore();
  forearm(c, r.ea, r.wa);
  fist(c, r.ea, r.wa, -1);
  // 枪手（画面右）
  upperArm(c, SH_B, r.eb);
  pauldron(c, paulAngle(SH_B, r.eb, 1), PAUL_REST);
  spear(c, r);
  forearm(c, r.eb, r.wb);
  fist(c, r.eb, r.wb, 1);
  shade(cv, Q, r);
  c.setTransform(Q, 0, 0, Q, 0, 0);
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = vGrad(c, 520, H, [
    [0, 'rgba(20,6,10,0)'],
    [1, 'rgba(20,6,10,0.4)'],
  ]);
  c.fillRect(0, 0, W, H);
  c.globalCompositeOperation = 'source-over';
  x.drawImage(cv, 0, 0, W, H);

  x.save();
  x.globalCompositeOperation = 'lighter';
  glow(x, 1010, 470, 380, 260, '255,190,120', 0.16);
  // 枪尖闪光：刺到头的一瞬
  const gk = decay(lt - b.P0 - 0.22, 3.5) * (lt > b.P0 + 0.22 ? 1 : 0);
  if (gk > 0.01) {
    x.save();
    torsoT(x, r);
    const {tip, d} = spearEnds(r);
    const gx = tip.x - d.x * 20;
    const gy = tip.y - d.y * 20;
    glow(x, gx, gy, 140 * gk, 140 * gk, '255,240,210', 0.9 * gk, 0.3);
    x.strokeStyle = `rgba(255,250,235,${gk})`;
    x.lineCap = 'round';
    x.lineWidth = 5;
    x.beginPath();
    x.moveTo(gx - 220 * gk, gy);
    x.lineTo(gx + 220 * gk, gy);
    x.moveTo(gx, gy - 120 * gk);
    x.lineTo(gx, gy + 120 * gk);
    x.stroke();
    x.restore();
  }
  // 前景浮尘
  x.filter = 'blur(2px)';
  for (let i = 0; i < 40; i++) {
    const px = ((hash(i + 0.2) * 1400 + lt * (20 + hash(i) * 30) - r.wind * lt * 60) % 1400 + 1400) % 1400 - 60;
    const py = (hash(i + 0.7) * 800 + Math.sin(lt * 0.8 + i) * 20) % 760;
    glow(x, px, py, 6, 6, '255,210,160', 0.35 * (0.5 + 0.5 * Math.sin(lt * 2 + i)), 0.3);
  }
  x.restore();
  x.restore();
};
