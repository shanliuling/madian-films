// 郾城：黄昏逆光，金军重甲连环马从右往左冲，宋军步卒伏地，砍马腿，连环马一排排倒下
// 剪影做精：每骑姿态不同 → 按纵深分层（越远越淡）→ 朝太阳一侧勾亮边 → 扬尘、浮尘 → 天空、远山、城郭
import {C2D, H, W, clamp01, glow, hash, layer, lerp, noise, quad, taper, vGrad} from './scene';

const TAU = Math.PI * 2;
// charge：从慢步转成冲锋的时刻（镜头内秒）
export type CavalryP = {charge: number};

const SIL = '#140b0a';
const SUN = {x: 820, y: 452};
const HOR = 474;

/* ---------- 剪影图层：雾化 + 逆光亮边 ---------- */
const silLayer = (x: C2D, Q: number, key: string, haze: string, rim: number, rimW: number, fn: (c: C2D) => void) => {
  const cw = x.canvas.width;
  const ch = x.canvas.height;
  const L = layer(key, cw, ch);
  const c = L.getContext('2d')!;
  c.setTransform(1, 0, 0, 1, 0, 0);
  c.globalCompositeOperation = 'source-over';
  c.clearRect(0, 0, cw, ch);
  c.setTransform(Q, 0, 0, Q, 0, 0);
  c.fillStyle = SIL;
  c.strokeStyle = SIL;
  fn(c);
  c.setTransform(1, 0, 0, 1, 0, 0);
  // 空气透视：越远越接近天光色
  c.globalCompositeOperation = 'source-atop';
  c.fillStyle = haze;
  c.fillRect(0, 0, cw, ch);
  if (rim > 0) {
    const R = layer(key + '-rim', cw, ch);
    const r = R.getContext('2d')!;
    r.setTransform(1, 0, 0, 1, 0, 0);
    r.globalCompositeOperation = 'source-over';
    r.clearRect(0, 0, cw, ch);
    r.drawImage(L, 0, 0);
    r.globalCompositeOperation = 'source-in';
    const g = r.createRadialGradient(SUN.x * Q, SUN.y * Q, 0, SUN.x * Q, SUN.y * Q, 900 * Q);
    g.addColorStop(0, `rgba(255,232,170,${rim})`);
    g.addColorStop(0.45, `rgba(255,160,85,${rim * 0.8})`);
    g.addColorStop(1, `rgba(210,90,50,${rim * 0.35})`);
    r.fillStyle = g;
    r.fillRect(0, 0, cw, ch);
    // 亮边 = 剪影 − 往背光方向错开的剪影；太阳左边的东西亮边在右上，右边的在左上
    r.globalCompositeOperation = 'destination-out';
    const d = rimW * Q;
    r.save();
    r.beginPath();
    r.rect(0, 0, SUN.x * Q, ch);
    r.clip();
    r.drawImage(L, -d, d * 1.2);
    r.restore();
    r.save();
    r.beginPath();
    r.rect(SUN.x * Q, 0, cw, ch);
    r.clip();
    r.drawImage(L, d, d * 1.2);
    r.restore();
    c.globalCompositeOperation = 'source-over';
    c.drawImage(R, 0, 0);
  }
  c.globalCompositeOperation = 'source-over';
  x.drawImage(L, 0, 0, W, H);
};

/* ---------- 人马 ---------- */
type V = {flag: boolean; plume: boolean; lance: number; lean: number; size: number; kind: number; seed: number};
const varOf = (s: number): V => ({
  flag: hash(s + 0.11) < 0.4,
  plume: hash(s + 0.23) < 0.6,
  lance: hash(s + 0.37) * 0.35 - 0.08,
  lean: hash(s + 0.41),
  size: 0.9 + hash(s + 0.53) * 0.18,
  kind: hash(s + 0.67) < 0.5 ? 0 : 1,
  seed: s,
});

const leg = (c: C2D, hx: number, hy: number, a: number, knee: number) => {
  const kx = hx + Math.sin(a) * 27;
  const ky = hy + Math.cos(a) * 27;
  const fx = kx + Math.sin(a + knee) * 30;
  const fy = ky + Math.cos(a + knee) * 30;
  taper(c, quad({x: hx, y: hy}, {x: kx, y: ky}, {x: fx, y: fy}, 8), 11, 5, SIL);
  c.beginPath();
  c.ellipse(fx, fy, 5, 3.5, a + knee, 0, TAU);
  c.fill();
};

// 随风飘的一缕（盔缨、马鬃、马尾）
const strand = (c: C2D, x0: number, y0: number, len: number, dir: number, w: number, lt: number, seed: number) => {
  const f = noise(lt * 3 + seed, seed) - 0.5;
  taper(c, quad({x: x0, y: y0}, {x: x0 + Math.cos(dir) * len * 0.5, y: y0 + Math.sin(dir) * len * 0.5 + f * 10}, {x: x0 + Math.cos(dir + f * 0.6) * len, y: y0 + Math.sin(dir + f * 0.6) * len}, 8), w, 0.5, SIL);
};

const rider = (c: C2D, v: V, gallop: number, bob: number, lt: number, lance: boolean) => {
  c.save();
  c.translate(2, -98);
  c.rotate(-(0.08 + v.lean * 0.22) * gallop);
  // 甲身、披膊
  c.beginPath();
  c.moveTo(-15, 2);
  c.lineTo(19, 2);
  c.lineTo(14, -44);
  c.lineTo(-11, -44);
  c.closePath();
  c.fill();
  c.beginPath();
  c.ellipse(-12, -38, 9, 7, 0.3, 0, TAU);
  c.ellipse(15, -38, 9, 7, -0.3, 0, TAU);
  c.fill();
  // 头、尖顶盔、帽檐
  c.beginPath();
  c.ellipse(0, -54, 10, 11, 0, 0, TAU);
  c.fill();
  c.beginPath();
  c.moveTo(-13, -56);
  c.lineTo(13, -56);
  c.lineTo(3, -66);
  c.lineTo(0, -84);
  c.lineTo(-3, -66);
  c.closePath();
  c.fill();
  if (v.plume) for (let k = 0; k < 3; k++) strand(c, 0, -82, 22 + k * 4, -0.25 + k * 0.18, 3, lt, v.seed + k);
  // 背旗
  if (v.flag) {
    c.lineWidth = 2;
    c.beginPath();
    c.moveTo(10, -30);
    c.lineTo(20, -128);
    c.stroke();
    c.beginPath();
    c.moveTo(20, -128);
    for (let k = 0; k <= 6; k++) c.lineTo(20 + k * 7, -128 + Math.sin(lt * 7 + k * 0.9 + v.seed) * 3 * (k / 6) + k * 1.2);
    for (let k = 6; k >= 0; k--) c.lineTo(20 + k * 7 - 2, -104 + Math.sin(lt * 7 + k * 0.9 + v.seed) * 3 * (k / 6) - k * 1.6);
    c.closePath();
    c.fill();
  }
  // 长矛 + 矛缨
  if (lance) {
    const ty = -20 + v.lance * 80 + bob;
    c.lineWidth = 3;
    c.beginPath();
    c.moveTo(34, -14);
    c.lineTo(-150, ty);
    c.stroke();
    c.beginPath();
    c.moveTo(-150, ty - 3);
    c.lineTo(-170, ty + 1);
    c.lineTo(-150, ty + 4);
    c.fill();
    for (let k = 0; k < 2; k++) strand(c, -138, ty, 16, 0.3 + k * 0.3, 2.5, lt, v.seed + 5 + k);
  }
  c.restore();
};

// 一匹披甲马 + 骑士，朝左；ph：步态相位；fall：0..1 倒下
const horse = (c: C2D, ph: number, fall: number, gallop: number, v: V, lt: number) => {
  c.save();
  if (fall > 0) {
    if (v.kind === 0) {
      // 前腿被砍：往前栽
      c.translate(-60, 0);
      c.rotate(-fall * 1.3);
      c.translate(60, fall * 20);
    } else {
      // 后腿被砍：后坐，马头扬起
      c.translate(-40, 0);
      c.rotate(fall * 0.55);
      c.translate(40, fall * 14);
    }
  }
  const bob = -Math.abs(Math.sin(ph)) * 6 * gallop;
  c.translate(0, bob);
  c.translate(0, -74);
  c.rotate(Math.sin(ph) * 0.07 * gallop);
  c.translate(0, 74);
  const amp = lerp(0.35, 0.85, gallop) * (1 - fall * 0.6);
  const fold = fall * 1.3;
  leg(c, -36, -58, Math.sin(ph) * amp - fall * 0.6, 0.4 + 0.5 * Math.max(0, Math.sin(ph + 1)) + (v.kind === 0 ? fold : 0));
  leg(c, -28, -58, Math.sin(ph + 0.6) * amp, 0.4 + (v.kind === 0 ? fold * 0.7 : 0));
  leg(c, 32, -58, Math.sin(ph + Math.PI) * amp, -0.5 - 0.3 * Math.max(0, Math.sin(ph)) - (v.kind === 1 ? fold : 0));
  leg(c, 40, -58, Math.sin(ph + Math.PI + 0.6) * amp, -0.4 - (v.kind === 1 ? fold * 0.7 : 0));
  c.beginPath();
  c.ellipse(0, -76, 52, 25, 0, 0, TAU);
  c.ellipse(-40, -80, 22, 24, 0, 0, TAU);
  c.ellipse(38, -78, 24, 24, 0, 0, TAU);
  c.fill();
  // 马甲下摆：锯齿，一片片
  c.beginPath();
  c.moveTo(-60, -84);
  c.lineTo(62, -84);
  c.lineTo(58, -50);
  for (let k = 0; k <= 10; k++) c.lineTo(58 - k * 12, -50 + (k % 2) * 7 + Math.sin(ph * 2 + k) * 1.5 * gallop);
  c.closePath();
  c.fill();
  // 脖子、马头（带面甲尖刺）、耳朵
  const hb = Math.sin(ph * 2) * 3 * gallop + (v.kind === 1 ? -fall * 14 : 0);
  c.beginPath();
  c.moveTo(-44, -92);
  c.quadraticCurveTo(-58, -110, -62, -128 + hb);
  c.lineTo(-48, -138 + hb);
  c.quadraticCurveTo(-34, -116, -20, -98);
  c.closePath();
  c.fill();
  c.save();
  c.translate(-68, -126 + hb);
  c.rotate(-0.55);
  c.beginPath();
  c.ellipse(-4, 0, 21, 9, 0, 0, TAU);
  c.fill();
  c.beginPath();
  c.moveTo(-6, -8);
  c.lineTo(-2, -20);
  c.lineTo(3, -8);
  c.fill();
  c.restore();
  c.beginPath();
  c.moveTo(-52, -138 + hb);
  c.lineTo(-48, -152 + hb);
  c.lineTo(-44, -138 + hb);
  c.fill();
  // 马鬃、马尾，被风和速度往后扯
  for (let k = 0; k < 4; k++) strand(c, -56 + k * 7, -126 + k * 8 + hb, 16, -0.2 + k * 0.12, 4, lt * (1 + gallop), v.seed + k * 3);
  taper(c, quad({x: 58, y: -88}, {x: 82, y: -86 + Math.sin(ph) * 4}, {x: 100 + gallop * 10, y: -70 + Math.sin(ph + 1) * 8}), 10, 2, SIL);
  // 骑士：倒地时被甩出去
  if (fall <= 0.2) rider(c, v, gallop, bob, lt, true);
  c.restore();
  if (fall > 0.2) {
    const f = clamp01((fall - 0.2) / 0.8);
    c.save();
    c.translate(-f * 120, -Math.sin(f * Math.PI) * 50 + f * 70);
    c.rotate(-f * 1.9);
    rider(c, v, 0.3, 0, lt, false);
    c.restore();
  }
};

// 伏地步卒，朝右；slash：0..1 挥刀
const footman = (c: C2D, slash: number, rise: number, lt: number, seed: number) => {
  c.save();
  c.translate(0, (1 - rise) * 26);
  c.beginPath();
  c.moveTo(-28, 0);
  c.lineTo(32, 0);
  c.quadraticCurveTo(36, -40, 14, -62);
  c.lineTo(-10, -66);
  c.quadraticCurveTo(-32, -40, -28, 0);
  c.fill();
  c.beginPath();
  c.ellipse(18, -78, 12, 12, 0, 0, TAU);
  c.fill();
  c.beginPath();
  c.ellipse(18, -84, 17, 8, 0, Math.PI, TAU);
  c.fill();
  for (let k = 0; k < 3; k++) strand(c, 16, -92, 18, -2.4 - k * 0.2, 3, lt, seed + k);
  // 麻扎刀：长柄，向前下方砍；双手握
  const a = lerp(-1.2, 0.5, slash);
  c.save();
  c.translate(22, -50);
  c.rotate(a);
  c.fillRect(0, -3, 124, 6);
  c.beginPath();
  c.moveTo(112, -7);
  c.lineTo(168, -2);
  c.lineTo(112, 11);
  c.closePath();
  c.fill();
  c.beginPath();
  c.ellipse(14, 0, 8, 6, 0, 0, TAU);
  c.ellipse(44, 0, 8, 6, 0, 0, TAU);
  c.fill();
  c.restore();
  c.restore();
};

/* ---------- 天、远山、城郭 ---------- */
const ridge = (x: C2D, base: number, amp: number, f: number, seed: number, col: string) => {
  x.fillStyle = col;
  x.beginPath();
  x.moveTo(-20, HOR + 4);
  for (let px = -20; px <= W + 20; px += 8) x.lineTo(px, base - amp * noise(px * f, seed) - amp * 0.45 * noise(px * f * 3.1, seed + 7));
  x.lineTo(W + 20, HOR + 4);
  x.closePath();
  x.fill();
};

const sky = (x: C2D, lt: number) => {
  x.fillStyle = vGrad(x, 0, HOR, [
    [0, '#26111f'],
    [0.3, '#5c2030'],
    [0.62, '#b8492c'],
    [0.86, '#f09a50'],
    [1, '#ffd890'],
  ]);
  x.fillRect(0, 0, W, HOR + 2);
  // 放射光
  x.save();
  x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 22; i++) {
    const a = Math.PI + 0.12 + (i / 21) * (Math.PI - 0.24) + Math.sin(lt * 0.2 + i) * 0.01;
    const w = 0.025 + hash(i + 0.3) * 0.05;
    const g = x.createRadialGradient(SUN.x, SUN.y, 0, SUN.x, SUN.y, 900);
    const al = (0.05 + hash(i) * 0.08) * (0.7 + 0.3 * noise(lt * 0.5 + i, 4));
    g.addColorStop(0, `rgba(255,200,140,${al})`);
    g.addColorStop(1, 'rgba(255,200,140,0)');
    x.fillStyle = g;
    x.beginPath();
    x.moveTo(SUN.x, SUN.y);
    x.lineTo(SUN.x + Math.cos(a - w) * 1000, SUN.y + Math.sin(a - w) * 1000);
    x.lineTo(SUN.x + Math.cos(a + w) * 1000, SUN.y + Math.sin(a + w) * 1000);
    x.closePath();
    x.fill();
  }
  x.restore();
  // 横云：几团叠在一起、边缘糊开；暗紫云身，靠太阳的底边被照亮
  x.save();
  x.filter = 'blur(5px)';
  for (let i = 0; i < 14; i++) {
    const cy = 60 + hash(i + 0.7) * 320;
    const len = 180 + hash(i + 0.2) * 360;
    const th = 6 + hash(i + 0.9) * 16 * (1 - cy / 500);
    const cx = ((hash(i) * 1600 + lt * (4 + 6 * (cy / 400))) % 1600) - 160;
    const near = Math.max(0, 1 - Math.hypot(cx - SUN.x, (cy - SUN.y) * 2) / 900);
    for (let k = 0; k < 4; k++) {
      const ox = (hash(i * 3 + k) - 0.5) * len * 0.6;
      const oy = (hash(i * 5 + k) - 0.5) * th * 1.4;
      const l = len * (0.3 + hash(i * 7 + k) * 0.35);
      x.fillStyle = `rgba(66,22,38,${0.3 + 0.25 * (1 - cy / 420)})`;
      x.beginPath();
      x.ellipse(cx + ox, cy + oy, l / 2, th * (0.6 + hash(i + k) * 0.6), 0, 0, TAU);
      x.fill();
      x.fillStyle = `rgba(255,170,100,${0.1 + 0.45 * near})`;
      x.beginPath();
      x.ellipse(cx + ox + 8, cy + oy + th * 0.5, l * 0.4, th * 0.3, 0, 0, TAU);
      x.fill();
    }
  }
  x.restore();
  // 太阳
  glow(x, SUN.x, SUN.y, 560, 260, '255,150,80', 0.4);
  glow(x, SUN.x, SUN.y, 170, 150, '255,225,160', 0.9, 0.3);
  x.fillStyle = '#fff3d2';
  x.beginPath();
  x.arc(SUN.x, SUN.y, 30, 0, TAU);
  x.fill();
  // 远山两层，越远越淡
  ridge(x, 456, 34, 0.004, 1, '#b8664c');
  // 郾城城郭（远处，左边）
  x.fillStyle = '#8a3c2c';
  x.fillRect(110, 448, 330, 22);
  for (let k = 0; k < 28; k++) x.fillRect(110 + k * 12, 443, 7, 6);
  x.fillRect(250, 428, 46, 22);
  x.beginPath();
  x.moveTo(238, 430);
  x.lineTo(273, 414);
  x.lineTo(308, 430);
  x.closePath();
  x.fill();
  ridge(x, 470, 16, 0.007, 5, '#8a3e2e');
};

const ground = (x: C2D, lt: number, run: number) => {
  x.fillStyle = vGrad(x, HOR, H, [
    [0, '#d88a50'],
    [0.25, '#a4542e'],
    [0.6, '#6a3020'],
    [1, '#2a120c'],
  ]);
  x.fillRect(0, HOR, W, H - HOR);
  glow(x, SUN.x, HOR + 14, 520, 26, '255,210,140', 0.55);
  // 地面上的车辙、草，越近越疏越粗
  x.fillStyle = 'rgba(60,24,14,0.35)';
  for (let i = 0; i < 90; i++) {
    const d = hash(i + 0.5);
    const y = HOR + 6 + d * d * (H - HOR);
    const len = 30 + d * 160;
    const px = ((hash(i) * 1500 - run * d * 0.15) % 1500 + 1500) % 1500 - 100;
    x.fillRect(px, y, len, 1 + d * 2.5);
  }
};

export const drawCavalry = (x: C2D, Q: number, lt: number, dur: number, p: CavalryP) => {
  const C = p.charge;
  const run = lt < C ? 60 * lt : 60 * C + 380 * (lt - C);
  const gallop = lt < C ? 0.2 : 1;
  x.save();
  x.scale(Q, Q);
  sky(x, lt);
  ground(x, lt, run);
  let shake = 0;
  // 远到近四排：最远一排只是大军的背景，不冲到线
  const ROWS = [
    {y: 494, s: 0.34, n: 26, line: -1e4, gap: 46, haze: 'rgba(190,100,70,0.72)', rim: 0.25, rw: 0.8},
    {y: 522, s: 0.52, n: 13, line: 500, gap: 74, haze: 'rgba(170,80,56,0.5)', rim: 0.5, rw: 1.2},
    {y: 574, s: 0.76, n: 8, line: 560, gap: 118, haze: 'rgba(130,56,40,0.25)', rim: 0.8, rw: 1.8},
    {y: 642, s: 1.0, n: 6, line: 640, gap: 158, haze: 'rgba(80,30,24,0.06)', rim: 1.0, rw: 2.4},
  ];
  ROWS.forEach((r, ri) => {
    const pos: number[] = [];
    const ys: number[] = [];
    const fs: number[] = [];
    for (let i = 0; i < r.n; i++) {
      const x0 = 1180 + i * r.gap + ri * 40 + (hash(i * 1.3 + ri * 17) - 0.5) * r.gap * 0.35 - (ri === 0 ? 700 : 0);
      let hx = x0 - run * (0.7 + 0.3 * r.s);
      const tHit = hx < r.line ? 1 : 0;
      const need = (x0 - r.line) / (0.7 + 0.3 * r.s);
      const tl = need <= 60 * C ? need / 60 : C + (need - 60 * C) / 380;
      const fall = tHit ? clamp01((lt - tl) / 0.5) : 0;
      if (tHit) {
        hx = r.line - Math.min(1, (lt - tl) / 0.5) * 50;
        shake = Math.max(shake, (1 - clamp01((lt - tl) / 0.4)) * r.s);
      }
      pos.push(hx);
      ys.push(r.y + (hash(i + ri * 5.1) - 0.5) * 10 * r.s);
      fs.push(fall);
    }
    // 马蹄扬尘：画在这一排后面，挡住更远的排
    if (ri > 0)
      for (let i = 0; i < r.n; i++) {
        if (pos[i] < -200 || pos[i] > W + 200) continue;
        for (let k = 0; k < 5; k++) {
          const a = (0.1 + 0.16 * gallop) * (1 - k / 5) * (fs[i] > 0 ? 1.6 : 1);
          glow(x, pos[i] + (30 + k * 34) * r.s, ys[i] - (8 + k * 6) * r.s, (34 + k * 16) * r.s, (16 + k * 8) * r.s, '236,160,104', a);
        }
      }
    silLayer(x, Q, `cav${ri}`, r.haze, r.rim, r.rw, (c) => {
      // 最远一排身后插满金军旗
      if (ri === 0)
        for (let i = 0; i < 46; i++) {
          const bx = 560 + i * 17 + Math.sin(i) * 5;
          const top = 452 - hash(i) * 22;
          c.fillRect(bx, top, 1.6, HOR + 20 - top);
          c.beginPath();
          c.moveTo(bx + 1.6, top);
          for (let k = 0; k <= 4; k++) c.lineTo(bx + 1.6 + k * 3, top + Math.sin(lt * 5 + i + k) * 1.2);
          for (let k = 4; k >= 0; k--) c.lineTo(bx + 1.6 + k * 3, top + 8 + Math.sin(lt * 5 + i + k) * 1.2);
          c.fill();
        }
      for (let i = 0; i < r.n; i++) {
        if (pos[i] < -200 || pos[i] > W + 200) continue;
        const v = varOf(i * 7.3 + ri * 31);
        c.save();
        c.translate(pos[i], ys[i]);
        c.scale(r.s * v.size, r.s * v.size);
        horse(c, lt * (lt < C ? 6 : 13) + i * 1.7 + ri, fs[i], gallop, v, lt);
        c.restore();
      }
      // 连环马：三骑一组，皮索相连
      c.lineWidth = 2.4 * r.s;
      if (ri > 0)
        for (let i = 0; i + 1 < r.n; i++) {
          if (i % 3 === 2) continue;
          c.beginPath();
          c.moveTo(pos[i] + 40 * r.s, ys[i] - 80 * r.s);
          c.quadraticCurveTo((pos[i] + pos[i + 1]) / 2, ys[i] - 58 * r.s, pos[i + 1] - 40 * r.s, ys[i + 1] - 80 * r.s);
          c.stroke();
        }
    });
    // 排与排之间压一层薄尘
    glow(x, 760, r.y + 6, 900, 26 * (1 + r.s), '240,170,110', 0.18 + 0.1 * noise(lt + ri, 9));
  });
  // 前景步卒：有亮边，姿态错开
  const rise = clamp01((lt - (C - 0.6)) / 0.4);
  silLayer(x, Q, 'cav-fg', 'rgba(0,0,0,0)', 1.0, 2.6, (c) => {
    for (let i = 0; i < 6; i++) {
      const sx = 110 + i * 88 + (hash(i + 0.3) - 0.5) * 20;
      const tSl = C + 0.9 + i * 0.12;
      const sl = Math.sin(clamp01((lt - tSl) / 0.35) * Math.PI) * 0.8 + clamp01((lt - tSl) / 0.35) * 0.2;
      c.save();
      c.translate(sx, 702 - (i % 2) * 12);
      c.scale(1.25 + hash(i) * 0.15, 1.25 + hash(i) * 0.15);
      footman(c, sl, rise, lt, i * 4);
      c.restore();
    }
  });
  // 浮尘：被逆光照亮的小颗粒
  x.save();
  x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 60; i++) {
    const sp = 20 + hash(i + 0.2) * 60 + gallop * 80;
    const px = ((hash(i) * 1400 - lt * sp) % 1400 + 1400) % 1400 - 60;
    const py = 380 + hash(i + 0.6) * 320 + Math.sin(lt * 1.3 + i) * 8;
    const near = Math.max(0, 1 - Math.hypot(px - SUN.x, py - SUN.y) / 700);
    glow(x, px, py, 2 + hash(i + 0.9) * 4, 2 + hash(i + 0.9) * 4, '255,210,150', 0.25 + 0.6 * near);
  }
  x.restore();
  // 近处一大团扬尘 + 失焦的前景草
  for (let i = 0; i < 10; i++) {
    const dx = ((hash(i) * 1500 - run * 0.4) % 1500 + 1500) % 1500 - 100;
    glow(x, dx, 600 + hash(i + 0.4) * 110, 240, 70, '230,150,92', 0.14 + 0.1 * noise(lt + i));
  }
  x.save();
  x.filter = 'blur(5px)';
  for (let i = 0; i < 14; i++) {
    const gx = i < 7 ? i * 26 - 20 : W - (i - 7) * 26 + 10;
    const sw = Math.sin(lt * 2 + i) * 6;
    taper(x, quad({x: gx, y: H + 10}, {x: gx + 6, y: H - 60}, {x: gx + 14 + sw, y: H - 110 - hash(i) * 70}), 9, 1, '#0c0605');
  }
  x.restore();
  // 上下压暗
  x.fillStyle = vGrad(x, 0, H, [
    [0, 'rgba(20,6,12,0.5)'],
    [0.25, 'rgba(20,6,12,0)'],
    [0.8, 'rgba(10,4,4,0)'],
    [1, 'rgba(10,4,4,0.55)'],
  ]);
  x.fillRect(0, 0, W, H);
  x.restore();
  if (shake > 0) {
    // 震屏：整帧轻微错位
    const dx = (noise(lt * 40, 1) - 0.5) * 16 * shake * Q;
    const dy = (noise(lt * 40, 2) - 0.5) * 12 * shake * Q;
    x.save();
    x.globalCompositeOperation = 'copy';
    x.drawImage(x.canvas, dx, dy);
    x.restore();
  }
};
