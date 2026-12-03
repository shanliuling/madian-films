// 背上刺字、十二道金字牌、标题卡底、黑场：都是纯 canvas，坐标按逻辑 1280×720
import {C2D, H, W, clamp01, glow, hash, lerp, noise, smooth, taper, quad, vGrad} from './scene';

const TAU = Math.PI * 2;
const KAI = '"KaiTi", "STKaiti", "TitleSerif", serif';
const ease = (v: number) => {
  const t = clamp01(v);
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
};

const smoke = (x: C2D, t: number, rgb: string, a: number) => {
  x.save();
  x.filter = 'blur(30px)';
  for (let i = 0; i < 9; i++) {
    const cx = (hash(i + 0.2) * 1600 + t * (10 + hash(i) * 18)) % 1600 - 160;
    const cy = 200 + hash(i + 0.5) * 380 + Math.sin(t * 0.3 + i) * 20;
    glow(x, cx, cy, 220 + hash(i + 0.7) * 200, 90 + hash(i + 0.9) * 60, rgb, a, 0.6);
  }
  x.restore();
};

/* ---------------- 标题卡底：暗底 + 飘动的墨烟 ---------------- */
export const drawTitleBg = (x: C2D, Q: number, lt: number) => {
  x.save();
  x.scale(Q, Q);
  x.fillStyle = vGrad(x, 0, H, [
    [0, '#0a0809'],
    [0.5, '#151012'],
    [1, '#080607'],
  ]);
  x.fillRect(0, 0, W, H);
  smoke(x, lt, '90,70,60', 0.12);
  glow(x, W / 2, 340, 520, 220, '200,140,70', 0.1);
  x.restore();
};

/* ---------------- 黑场 ---------------- */
export const drawBlack = (x: C2D, Q: number, lt: number) => {
  x.save();
  x.scale(Q, Q);
  x.fillStyle = '#050405';
  x.fillRect(0, 0, W, H);
  smoke(x, lt, '70,60,60', 0.06);
  x.restore();
};

/* ---------------- 背上刺字 ---------------- */
// write：[开始, 写完]（镜头内秒），null = 一开始就写好了；lt 推镜
export type TattooP = {write?: [number, number] | null};
const TATTOO = '尽忠报国';

// 屋里：右上烛光（暖），左边窗棂透进来的冷光
const room = (x: C2D, lt: number) => {
  x.fillStyle = vGrad(x, 0, H, [
    [0, '#0d0909'],
    [0.6, '#170f0c'],
    [1, '#0a0706'],
  ]);
  x.fillRect(0, 0, W, H);
  // 窗棂
  x.save();
  x.translate(70, 90);
  x.fillStyle = 'rgba(70,90,130,0.16)';
  x.fillRect(0, 0, 230, 330);
  x.strokeStyle = 'rgba(8,6,6,0.9)';
  x.lineWidth = 6;
  for (let i = 0; i <= 5; i++) {
    x.beginPath();
    x.moveTo(i * 46, 0);
    x.lineTo(i * 46, 330);
    x.stroke();
  }
  for (let j = 0; j <= 6; j++) {
    x.beginPath();
    x.moveTo(0, j * 55);
    x.lineTo(230, j * 55);
    x.stroke();
  }
  x.restore();
  // 窗外冷光斜照下来
  x.save();
  x.globalCompositeOperation = 'lighter';
  const g = x.createLinearGradient(180, 100, 520, 700);
  g.addColorStop(0, 'rgba(90,120,180,0.12)');
  g.addColorStop(1, 'rgba(90,120,180,0)');
  x.fillStyle = g;
  x.beginPath();
  x.moveTo(70, 90);
  x.lineTo(300, 90);
  x.lineTo(640, 720);
  x.lineTo(240, 720);
  x.closePath();
  x.fill();
  x.restore();
  // 烛台
  const fl = 0.85 + 0.15 * noise(lt * 9, 3);
  glow(x, 1110, 250, 560, 460, '255,150,70', 0.3 * fl);
  x.fillStyle = '#2a1a12';
  x.fillRect(1094, 330, 34, 260);
  x.fillStyle = '#e2d2b4';
  x.fillRect(1100, 262, 22, 70);
  glow(x, 1111, 244, 14, 24, '255,226,160', 0.95 * fl, 0.3);
  // 浮尘
  x.save();
  x.globalCompositeOperation = 'lighter';
  for (let i = 0; i < 30; i++) {
    const px = 150 + ((hash(i) * 500 + lt * 6) % 500);
    const py = 150 + ((hash(i + 0.4) * 500 + lt * (4 + hash(i) * 6)) % 520);
    glow(x, px, py, 2, 2, '180,200,240', 0.35);
  }
  x.restore();
};

export const drawTattoo = (x: C2D, Q: number, lt: number, dur: number, p: TattooP) => {
  x.save();
  x.scale(Q, Q);
  room(x, lt);
  const z = 1 + 0.12 * ease(lt / dur);
  x.translate(W / 2, 420);
  x.scale(z, z);
  x.translate(-W / 2, -420);
  const breathe = Math.sin(lt * 1.6) * 2;
  x.translate(0, breathe);
  // 背、肩、脖子
  const back = new Path2D('M 300,310 C 320,250 470,232 590,224 L 690,224 C 810,232 960,250 980,310 C 990,380 930,470 880,560 C 860,620 850,690 850,760 L 430,760 C 430,690 420,620 400,560 C 350,470 290,380 300,310 Z');
  const neck = new Path2D('M 594,170 L 686,170 L 696,240 L 584,240 Z');
  const arms = new Path2D('M 300,300 C 250,330 236,480 250,640 L 250,760 L 360,760 L 372,520 C 380,420 380,340 360,300 Z M 980,300 C 1030,330 1044,480 1030,640 L 1030,760 L 920,760 L 908,520 C 900,420 900,340 920,300 Z');
  x.fillStyle = '#8e6048';
  x.fill(arms);
  x.save();
  x.clip(arms);
  glow(x, 1000, 380, 80, 200, '255,190,130', 0.35);
  x.restore();
  x.fillStyle = '#a87458';
  x.fill(neck);
  x.fillStyle = '#b8846a';
  x.fill(back);
  x.save();
  x.clip(back);
  // 主光从右上来，左半边冷暗
  glow(x, 900, 300, 460, 440, '255,196,146', 0.5, 0.5);
  const lg = x.createLinearGradient(300, 0, 780, 0);
  lg.addColorStop(0, 'rgba(34,30,48,0.88)');
  lg.addColorStop(1, 'rgba(34,30,48,0)');
  x.fillStyle = lg;
  x.fillRect(280, 200, 500, 600);
  // 肌肉：斜方肌、肩胛、背阔肌、脊柱沟（亮面配暗面）
  x.filter = 'blur(14px)';
  const dark = 'rgba(66,36,32,';
  const lit = 'rgba(255,206,160,';
  x.strokeStyle = dark + '0.5)';
  x.lineWidth = 18;
  x.beginPath();
  x.moveTo(640, 250);
  x.bezierCurveTo(636, 420, 644, 560, 640, 760);
  x.stroke();
  x.strokeStyle = lit + '0.22)';
  x.lineWidth = 22;
  x.beginPath();
  x.moveTo(664, 260);
  x.bezierCurveTo(662, 420, 668, 560, 664, 760);
  x.stroke();
  // 肩胛骨下缘
  x.strokeStyle = dark + '0.45)';
  x.lineWidth = 14;
  x.beginPath();
  x.moveTo(440, 330);
  x.quadraticCurveTo(480, 470, 580, 440);
  x.stroke();
  x.beginPath();
  x.moveTo(840, 330);
  x.quadraticCurveTo(800, 470, 700, 440);
  x.stroke();
  x.strokeStyle = lit + '0.3)';
  x.lineWidth = 26;
  x.beginPath();
  x.moveTo(720, 300);
  x.quadraticCurveTo(800, 360, 820, 330);
  x.stroke();
  // 背阔肌往腰收
  x.strokeStyle = dark + '0.35)';
  x.lineWidth = 20;
  x.beginPath();
  x.moveTo(400, 470);
  x.quadraticCurveTo(470, 580, 450, 700);
  x.stroke();
  x.beginPath();
  x.moveTo(880, 470);
  x.quadraticCurveTo(810, 580, 830, 700);
  x.stroke();
  x.filter = 'none';
  // 右边缘一道暖色轮廓光，左边缘一道冷光
  x.lineWidth = 10;
  x.strokeStyle = 'rgba(255,200,140,0.55)';
  x.filter = 'blur(4px)';
  x.stroke(new Path2D('M 690,224 C 810,232 960,250 980,310 C 990,380 930,470 880,560 C 860,620 850,690 850,760'));
  x.strokeStyle = 'rgba(120,150,210,0.3)';
  x.stroke(new Path2D('M 590,224 C 470,232 320,250 300,310 C 290,380 350,470 400,560'));
  x.filter = 'none';
  // 皮肤颗粒
  x.fillStyle = 'rgba(60,30,24,0.08)';
  for (let i = 0; i < 400; i++) x.fillRect(300 + hash(i) * 680, 220 + hash(i + 0.5) * 540, 2, 2);
  // 刺字：一字一字从上往下写出来，墨渗进皮肤，刚刺的地方微微发红
  const w = p.write;
  let pen: {x: number; y: number} | null = null;
  for (let i = 0; i < 4; i++) {
    const k = w ? clamp01(((lt - w[0]) / (w[1] - w[0])) * 4 - i) : 1;
    if (k <= 0) continue;
    const cy = 320 + i * 92;
    if (k < 1) pen = {x: 640 + Math.sin(k * 40) * 26, y: cy - 46 + 100 * k};
    glow(x, 640, cy, 70, 50, '200,60,50', 0.18 * (w ? clamp01(1 - (lt - w[1]) / 2) : 0));
    x.save();
    x.beginPath();
    x.rect(560, cy - 50, 160, 100 * k);
    x.clip();
    x.globalCompositeOperation = 'multiply';
    x.filter = 'blur(0.8px)';
    x.fillStyle = 'rgba(30,42,66,0.92)';
    x.font = `82px ${KAI}`;
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.fillText(TATTOO[i], 640, cy);
    x.restore();
  }
  x.restore();
  // 腰间褪下的衣服：有褶、有光
  const cloth = new Path2D('M 380,640 C 520,610 760,610 900,640 L 960,760 L 320,760 Z');
  x.fillStyle = '#4a1c14';
  x.fill(cloth);
  x.save();
  x.clip(cloth);
  glow(x, 860, 650, 200, 60, '255,170,110', 0.35);
  for (let k = 0; k < 8; k++) taper(x, quad({x: 400 + k * 72, y: 630}, {x: 410 + k * 74, y: 700}, {x: 392 + k * 78, y: 760}), 8, 2, 'rgba(10,4,4,0.6)');
  for (let k = 0; k < 7; k++) taper(x, quad({x: 430 + k * 72, y: 636}, {x: 440 + k * 74, y: 700}, {x: 426 + k * 78, y: 760}), 4, 1, 'rgba(255,170,120,0.22)');
  x.restore();
  // 头：从背后看，发髻、发带，有轮廓光
  x.fillStyle = '#120c0a';
  x.beginPath();
  x.ellipse(640, 120, 74, 86, 0, 0, TAU);
  x.fill();
  x.beginPath();
  x.arc(640, 34, 26, 0, TAU);
  x.fill();
  x.strokeStyle = 'rgba(255,170,110,0.5)';
  x.lineWidth = 3;
  x.beginPath();
  x.ellipse(640, 120, 74, 86, 0, -1.3, 0.5);
  x.stroke();
  taper(x, quad({x: 660, y: 40}, {x: 700, y: 60 + Math.sin(lt * 2) * 6}, {x: 720, y: 110}), 6, 1, '#6a1a14');
  // 母亲的手：捏着针，跟着笔画走
  if (pen) {
    const jx = (noise(lt * 30, 7) - 0.5) * 4;
    const hx = pen.x + 60 + jx;
    const hy = pen.y + 20;
    x.save();
    // 袖子：从右下角伸进来，有褶、右侧有烛光轮廓
    const sleeve = new Path2D(`M ${W + 80},${H + 60} C ${hx + 260},${hy + 300} ${hx + 120},${hy + 120} ${hx + 58},${hy + 46} L ${hx + 96},${hy + 18} C ${hx + 190},${hy + 100} ${hx + 330},${hy + 220} ${W + 80},${hy + 260} Z`);
    x.fillStyle = '#2c1a16';
    x.fill(sleeve);
    x.save();
    x.clip(sleeve);
    for (let k = 0; k < 4; k++) taper(x, quad({x: hx + 110 + k * 50, y: hy + 60 + k * 40}, {x: hx + 140 + k * 56, y: hy + 110 + k * 40}, {x: hx + 150 + k * 60, y: hy + 170 + k * 46}), 5, 1, 'rgba(0,0,0,0.5)');
    glow(x, hx + 120, hy + 40, 90, 50, '255,180,120', 0.35);
    x.restore();
    // 手：手腕、手背、捏针的拇指和食指
    x.fillStyle = '#9a6a50';
    x.beginPath();
    x.moveTo(hx + 62, hy + 44);
    x.quadraticCurveTo(hx + 40, hy + 40, hx + 22, hy + 26);
    x.quadraticCurveTo(hx + 4, hy + 10, hx + 6, hy);
    x.quadraticCurveTo(hx + 20, hy - 6, hx + 40, hy + 4);
    x.quadraticCurveTo(hx + 70, hy + 6, hx + 94, hy + 20);
    x.closePath();
    x.fill();
    x.fillStyle = '#b07c60';
    x.beginPath();
    x.ellipse(hx + 6, hy + 2, 10, 5, -0.7, 0, TAU);
    x.fill();
    x.beginPath();
    x.ellipse(hx + 12, hy + 12, 9, 4.5, -0.3, 0, TAU);
    x.fill();
    taper(x, quad({x: hx + 30, y: hy + 6}, {x: hx + 50, y: hy + 4}, {x: hx + 76, y: hy + 14}), 2, 1, 'rgba(255,210,170,0.6)');
    glow(x, hx + 40, hy + 10, 40, 24, '255,190,130', 0.3);
    x.strokeStyle = '#d8d0c0';
    x.lineWidth = 2;
    x.beginPath();
    x.moveTo(hx + 4, hy + 2);
    x.lineTo(pen.x, pen.y);
    x.stroke();
    glow(x, pen.x, pen.y, 6, 6, '255,240,210', 0.8);
    x.restore();
  }
  x.restore();
};

/* ---------------- 十二道金字牌 ---------------- */
// first：第一道落下的时刻；every：间隔（秒）
export type JinpaiP = {first: number; every: number; countOut?: number}; // countOut：计数在这一刻淡出（给标题让位）
const CN = ['一', '二', '三', '四', '五', '六', '七', '八', '九', '十', '十一', '十二'];

// 朱漆金边的牌子：上亮下暗，金边一侧有高光
const plaque = (x: C2D) => {
  const g = x.createLinearGradient(-26, -84, 26, 84);
  g.addColorStop(0, '#b02a1e');
  g.addColorStop(0.5, '#7e1712');
  g.addColorStop(1, '#4a0c0a');
  x.fillStyle = g;
  x.beginPath();
  x.roundRect(-26, -84, 52, 168, 6);
  x.fill();
  const gg = x.createLinearGradient(-26, -84, 26, 84);
  gg.addColorStop(0, '#fff0b0');
  gg.addColorStop(0.4, '#d8ab52');
  gg.addColorStop(1, '#7a5420');
  x.strokeStyle = gg;
  x.lineWidth = 3.5;
  x.stroke();
  x.strokeStyle = 'rgba(216,171,82,0.6)';
  x.lineWidth = 1;
  x.strokeRect(-18, -75, 36, 150);
  x.fillStyle = gg;
  x.font = `23px ${KAI}`;
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  '御前文字'.split('').forEach((c, i) => x.fillText(c, 0, -50 + i * 33));
  // 漆面高光
  x.fillStyle = 'rgba(255,220,180,0.18)';
  x.fillRect(-20, -80, 6, 160);
};

// 案上：木纹桌面、展开的地图（红箭头指向汴京）、笔架砚台、头盔，三支蜡烛
const desk = (x: C2D, lt: number, fl: number) => {
  // 背后：大帐的帘子，挂着「岳」字旗
  x.fillStyle = vGrad(x, 0, 470, [
    [0, '#0e0907'],
    [1, '#1e120c'],
  ]);
  x.fillRect(0, 0, W, 470);
  for (let i = 0; i < 14; i++) {
    const px = i * 96 + Math.sin(lt * 0.6 + i) * 3;
    taper(x, quad({x: px, y: 0}, {x: px + 8, y: 240}, {x: px - 4, y: 470}), 22, 30, 'rgba(0,0,0,0.25)');
  }
  x.save();
  x.translate(40, 40);
  x.fillStyle = '#5a1410';
  x.beginPath();
  x.moveTo(0, 0);
  for (let k = 0; k <= 6; k++) x.lineTo(k * 28, Math.sin(lt * 1.4 + k * 0.8) * 4);
  for (let k = 6; k >= 0; k--) x.lineTo(k * 28, 240 + Math.sin(lt * 1.4 + k * 0.8) * 4);
  x.closePath();
  x.fill();
  x.fillStyle = 'rgba(230,200,150,0.5)';
  x.beginPath();
  x.arc(84, 110, 46, 0, TAU);
  x.fill();
  x.fillStyle = '#3a0c0a';
  x.font = '64px TitleSerif, serif';
  x.textAlign = 'center';
  x.textBaseline = 'middle';
  x.fillText('岳', 84, 112);
  x.restore();
  // 桌面：近大远小的木纹
  x.fillStyle = vGrad(x, 470, H, [
    [0, '#3a2014'],
    [0.4, '#4e2c1a'],
    [1, '#1e0f08'],
  ]);
  x.beginPath();
  x.moveTo(0, 470);
  x.lineTo(W, 470);
  x.lineTo(W, H);
  x.lineTo(0, H);
  x.fill();
  x.strokeStyle = 'rgba(20,8,4,0.35)';
  for (let i = 0; i < 26; i++) {
    const y = 478 + Math.pow(i / 26, 1.6) * 250;
    x.lineWidth = 1 + (i / 26) * 2;
    x.beginPath();
    x.moveTo(0, y);
    for (let px = 0; px <= W; px += 40) x.lineTo(px, y + Math.sin(px * 0.01 + i) * 2 * (i / 26));
    x.stroke();
  }
  x.fillStyle = '#140904';
  x.fillRect(0, 466, W, 8);
  // 摊开的地图：岳家军的箭头一路指向汴京
  x.save();
  x.translate(640, 560);
  x.transform(1, 0, -0.25, 0.42, 0, 0);
  x.fillStyle = '#c8b48a';
  x.fillRect(-360, -170, 720, 340);
  x.fillStyle = 'rgba(90,70,40,0.25)';
  for (let i = 0; i < 8; i++) x.fillRect(-360 + hash(i) * 600, -170 + hash(i + 0.3) * 300, 80 + hash(i + 0.6) * 120, 30);
  x.strokeStyle = 'rgba(60,90,120,0.6)';
  x.lineWidth = 5;
  x.beginPath();
  x.moveTo(-360, -60);
  x.bezierCurveTo(-100, -20, 100, -90, 360, -40);
  x.stroke();
  x.strokeStyle = '#a82418';
  x.lineWidth = 10;
  x.beginPath();
  x.moveTo(-160, 150);
  x.quadraticCurveTo(-60, 40, 60, -40);
  x.stroke();
  x.fillStyle = '#a82418';
  x.beginPath();
  x.moveTo(60, -70);
  x.lineTo(100, -50);
  x.lineTo(50, -20);
  x.fill();
  x.fillStyle = '#2a1a10';
  x.beginPath();
  x.arc(110, -70, 12, 0, TAU);
  x.fill();
  x.restore();
  // 砚台、笔架
  x.fillStyle = '#16100c';
  x.beginPath();
  x.ellipse(300, 600, 70, 22, 0, 0, TAU);
  x.fill();
  x.fillStyle = '#05040a';
  x.beginPath();
  x.ellipse(300, 596, 46, 12, 0, 0, TAU);
  x.fill();
  for (let i = 0; i < 4; i++) {
    x.fillStyle = '#2a1a10';
    x.fillRect(380 + i * 22, 520, 5, 70);
    x.fillStyle = '#0a0606';
    x.fillRect(379 + i * 22, 586, 7, 16);
  }
  // 头盔放在案角
  x.save();
  x.translate(1020, 560);
  x.fillStyle = '#1c1c24';
  x.beginPath();
  x.ellipse(0, 0, 70, 56, 0, Math.PI, TAU);
  x.fill();
  x.fillRect(-80, -4, 160, 14);
  x.fillStyle = '#8a6a30';
  x.beginPath();
  x.moveTo(-6, -56);
  x.lineTo(0, -80);
  x.lineTo(6, -56);
  x.fill();
  taper(x, quad({x: 0, y: -80}, {x: 30, y: -100}, {x: 50, y: -84}), 6, 1, '#8a1a14');
  x.strokeStyle = 'rgba(255,190,120,0.5)';
  x.lineWidth = 3;
  x.beginPath();
  x.ellipse(0, 0, 70, 56, 0, Math.PI * 1.1, Math.PI * 1.6);
  x.stroke();
  x.restore();
  // 三支蜡烛
  [
    [200, 1],
    [250, 0.8],
    [1150, 0.9],
  ].forEach(([cx, s], i) => {
    const f = fl * (0.9 + 0.1 * noise(lt * 11 + i, 5));
    glow(x, cx, 470, 420 * s, 300 * s, '255,150,70', 0.28 * f);
    x.fillStyle = '#e0cfae';
    x.fillRect(cx - 12 * s, 500 - 110 * s, 24 * s, 110 * s);
    glow(x, cx, 500 - 110 * s, 10 * s, 6 * s, '255,240,200', 0.9);
    x.fillStyle = '#fff2c8';
    x.beginPath();
    x.ellipse(cx + Math.sin(lt * 7 + i) * 1.5, 500 - 124 * s, 5 * s, 12 * s, 0, 0, TAU);
    x.fill();
    glow(x, cx, 500 - 126 * s, 20 * s, 34 * s, '255,210,140', 0.9 * f, 0.3);
    glow(x, cx, 504, 70 * s, 14 * s, '255,180,100', 0.4 * f);
  });
};

export const drawJinpai = (x: C2D, Q: number, lt: number, dur: number, p: JinpaiP) => {
  x.save();
  x.scale(Q, Q);
  const flick = 0.85 + 0.15 * noise(lt * 9, 3);
  const z = 1 + 0.06 * ease(lt / dur);
  x.translate(W / 2, 520);
  x.scale(z, z);
  x.translate(-W / 2, -520);
  desk(x, lt, flick);
  // 牌子一道道砸在地图上，越堆越乱
  let landed = 0;
  for (let i = 0; i < 12; i++) {
    const t0 = p.first + i * p.every;
    const k = (lt - t0) / 0.32;
    if (k <= 0) continue;
    if (k >= 1) landed = i + 1;
    const fx = 380 + (i % 6) * 104 + (hash(i + 0.2) - 0.5) * 50 + Math.floor(i / 6) * 50;
    const fy = 560 + Math.floor(i / 6) * 40 + (hash(i + 0.6) - 0.5) * 30;
    const rot = 1.25 + (hash(i) - 0.5) * 0.9;
    const y = k < 1 ? lerp(-160, fy, k * k) : fy - Math.max(0, Math.sin((k - 1) * 9) * 10 * Math.exp(-(k - 1) * 4));
    x.save();
    x.translate(fx, y);
    x.scale(1, k < 1 ? 1 : 0.62);
    x.rotate(k < 1 ? (1 - k) * 0.9 + rot * k : rot);
    x.shadowColor = 'rgba(0,0,0,0.65)';
    x.shadowBlur = 20;
    x.shadowOffsetY = 12;
    plaque(x);
    x.restore();
    if (k > 1 && k < 1.8) glow(x, fx, fy + 10, 90, 20, '255,200,120', 0.5 * (1.8 - k));
  }
  x.restore();
  // 计数：第 N 道（朱砂墨边）
  if (landed > 0) {
    const a = smooth(0, 0.2, lt - (p.first + (landed - 1) * p.every + 0.32));
    x.save();
    x.scale(Q, Q);
    x.globalAlpha = (0.4 + 0.6 * a) * (p.countOut !== undefined ? 1 - smooth(p.countOut, p.countOut + 0.4, lt) : 1);
    x.font = '96px TitleSerif, serif';
    x.textAlign = 'center';
    x.textBaseline = 'middle';
    x.lineJoin = 'round';
    x.lineWidth = 12;
    x.strokeStyle = '#170a07';
    x.shadowColor = 'rgba(0,0,0,0.8)';
    x.shadowBlur = 16;
    x.strokeText(`第${CN[landed - 1]}道`, W / 2, 170);
    x.shadowBlur = 0;
    x.fillStyle = '#d92b1d';
    x.fillText(`第${CN[landed - 1]}道`, W / 2, 170);
    x.restore();
  }
};
