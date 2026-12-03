// 3D 纸偶：岳飞全身，能转身、半侧面、侧面、背面。
// 每个部件是一个旋转体（给一串横截面：沿轴位置 t、半宽 a、前深 bf、后深 bb），正交投影到屏幕，部件按深度排序（画家算法）。
// 画三遍：平涂（a）、明暗乘（m）、高光和轮廓光加（d），再用 applyRelief 合成，和 2.5D 特写同一种画风。
// 五官、护心镜、兽面等用「切平面贴花」：正交投影下切平面到屏幕是仿射的，转到侧面自然压扁，转到背面自动剔除。
// 世界坐标：x 右、y 下、z 朝镜头，地面 y = 0；7.5 头身（头高约 260，头顶 y ≈ -1940）。
import {C2D, Pt, clamp01, glow, hash, layer, lerp, noise, W, H} from './scene';
import {applyRelief} from './relief';
import {C, Pose, TAU, dusk, line} from './yuefei';

/* ---------------- 向量 ---------------- */
type V = [number, number, number];
const add = (a: V, b: V): V => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
const sub = (a: V, b: V): V => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
const mul = (a: V, k: number): V => [a[0] * k, a[1] * k, a[2] * k];
const dot = (a: V, b: V) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: V, b: V): V => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const len = (a: V) => Math.hypot(a[0], a[1], a[2]);
const nrm = (a: V): V => {
  const l = len(a) || 1;
  return [a[0] / l, a[1] / l, a[2] / l];
};
const vlerp = (a: V, b: V, k: number): V => [lerp(a[0], b[0], k), lerp(a[1], b[1], k), lerp(a[2], b[2], k)];
// 偏航：正值 = 脸转向画面右
const rotY = (p: V, a: number): V => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [p[0] * c + p[2] * s, p[1], -p[0] * s + p[2] * c];
};
const rotX = (p: V, a: number): V => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [p[0], p[1] * c - p[2] * s, p[1] * s + p[2] * c];
};
const rotZ = (p: V, a: number): V => {
  const c = Math.cos(a);
  const s = Math.sin(a);
  return [p[0] * c - p[1] * s, p[0] * s + p[1] * c, p[2]];
};

type Frame = {o: V; ex: V; ey: V; ez: V};
const frameOf = (o: V, R: (p: V) => V): Frame => ({o, ex: R([1, 0, 0]), ey: R([0, 1, 0]), ez: R([0, 0, 1])});
const toW = (f: Frame, p: V): V => add(f.o, add(add(mul(f.ex, p[0]), mul(f.ey, p[1])), mul(f.ez, p[2])));
const dirW = (f: Frame, p: V): V => add(add(mul(f.ex, p[0]), mul(f.ey, p[1])), mul(f.ez, p[2]));

/* ---------------- 相机（正交） ---------------- */
let CAM = {x: 0, y: -1000, s: 0.3};
const proj = (p: V): Pt => ({x: (p[0] - CAM.x) * CAM.s + W / 2, y: (p[1] - CAM.y) * CAM.s + H / 2});

/* ---------------- 光 ---------------- */
const KEY = nrm([0.55, -0.45, 0.7]);
const KXY = nrm([0.55, -0.45, 0]);
const FILL = nrm([-0.7, -0.15, 0.5]);
const HALF = nrm(add(KEY, [0, 0, 1]));
const FC = [0.16, 0.18, 0.3];
// 氛围：明暗层次（0 = 连续，n = n 阶）、反光、轮廓光、勾线、光色、整帧调色
export type Look = {steps: number; spec: number; metalOnly?: boolean; rim: number; line: number; amb: number[]; key: number[]; sat: number; con: number; bri?: number; tint?: string; tintA?: number};
export const LOOKS: Record<string, Look> = {
  now: {steps: 0, spec: 1, rim: 1, line: 0, amb: [0.3, 0.27, 0.36], key: [1, 0.8, 0.62], sat: 1, con: 1},
  battle: {steps: 3, spec: 1, metalOnly: true, rim: 1.4, line: 1.6, amb: [0.32, 0.26, 0.3], key: [1.05, 0.78, 0.55], sat: 1.2, con: 1.08},
  memory: {steps: 0, spec: 0.25, rim: 0.3, line: 1, amb: [0.55, 0.46, 0.42], key: [0.6, 0.5, 0.42], sat: 0.85, con: 0.9, bri: 1.05, tint: '#ffb070', tintA: 0.22},
  cold: {steps: 3, spec: 0.5, metalOnly: true, rim: 0.4, line: 1.4, amb: [0.3, 0.32, 0.4], key: [0.75, 0.75, 0.8], sat: 0.4, con: 1.05, tint: '#2a4070', tintA: 0.35},
  print: {steps: 2, spec: 0, rim: 0, line: 3, amb: [0.25, 0.25, 0.25], key: [1, 1, 1], sat: 0, con: 1.5},
  snow: {steps: 0, spec: 0.2, rim: 0.5, line: 0.8, amb: [0.45, 0.5, 0.62], key: [0.45, 0.5, 0.6], sat: 0.45, con: 0.85, bri: 0.9, tint: '#3a5a9a', tintA: 0.4},
};
let LK: Look = LOOKS.now;
const RC = [1.0, 0.68, 0.4];
type Mat = {col: string; inner?: string; spec?: number; shin?: number; rim?: number};
const shade = (n: V, m: Mat) => {
  let d = (dot(n, KEY) + 0.35) / 1.35;
  d = d <= 0 ? 0 : d >= 1 ? 1 : d * d * (3 - 2 * d);
  if (LK.steps > 1) d = Math.round(d * (LK.steps - 1)) / (LK.steps - 1);
  const f = Math.max(0, dot(n, FILL));
  const rim = Math.pow(1 - Math.max(0, n[2]), 2.2) * Math.max(0, n[0] * KXY[0] + n[1] * KXY[1]) * 1.8 * (m.rim ?? 1) * LK.rim;
  const sp = (m.spec ?? 0.1) * LK.spec * (LK.metalOnly && (m.spec ?? 0) < 0.8 ? 0 : 1) * Math.pow(Math.max(0, dot(n, HALF)), 8 + (m.shin ?? 0.3) * 80);
  const M = [0, 1, 2].map((c) => LK.amb[c] + d * LK.key[c] + f * FC[c]);
  const D = [0, 1, 2].map((c) => Math.max(0, M[c] - 1) * 0.5 + sp * 1.3 * LK.key[c] + rim * RC[c]);
  return {m: M, d: D};
};
const rgb = (c: number[]) => `rgb(${c.map((v) => Math.round(Math.max(0, Math.min(1, v)) * 255)).join(',')})`;

/* ---------------- 旋转体网格 ---------------- */
type Ring = [number, number, number, number?];
type R4 = [number, number, number, number];
type Quad = {p: Pt[]; z: number; n: V; i: number; j: number};
type Mesh = {quads: Quad[]; open: boolean};
const cr = (a: number, b: number, c: number, d: number, t: number) => 0.5 * (2 * b + (-a + c) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (-a + 3 * b - 3 * c + d) * t * t * t);
// 横截面加密（Catmull-Rom），轮廓更圆
const dense = (rs: Ring[], n: number): R4[] => {
  const r: R4[] = rs.map(([t, a, bf, bb]) => [t, a, bf, bb ?? bf]);
  if (n <= 1) return r;
  const g = (i: number) => r[Math.max(0, Math.min(r.length - 1, i))];
  const out: R4[] = [];
  for (let i = 0; i < r.length - 1; i++) {
    for (let k = 0; k < n; k++) {
      const u = k / n;
      out.push([0, 1, 2, 3].map((c) => {
        const v = cr(g(i - 1)[c], g(i)[c], g(i + 1)[c], g(i + 2)[c], u);
        return c ? Math.max(0, v) : v;
      }) as R4);
    }
  }
  out.push(r[r.length - 1]);
  return out;
};
const ringAt = (rs: R4[], t: number): R4 => {
  if (t <= rs[0][0]) return rs[0];
  for (let i = 0; i < rs.length - 1; i++) {
    if (t <= rs[i + 1][0]) {
      const k = (t - rs[i][0]) / (rs[i + 1][0] - rs[i][0] || 1);
      return [0, 1, 2, 3].map((c) => lerp(rs[i][c], rs[i + 1][c], k)) as R4;
    }
  }
  return rs[rs.length - 1];
};
type LatheO = {sub?: number; phi?: [number, number]; open?: boolean; warp?: (v: V, u: number, ph: number) => V};
// φ = π/2 是正前方（ez），φ = 3π/2 是背后
const lathe = (fr: Frame, rings: Ring[], seg: number, o: LatheO = {}): Mesh => {
  const R = dense(rings, o.sub ?? 1);
  const [p0, p1] = o.phi ?? [0, TAU];
  const Vs = R.map((rg, i) => {
    const row: V[] = [];
    for (let j = 0; j <= seg; j++) {
      const ph = p0 + ((p1 - p0) * j) / seg;
      const sn = Math.sin(ph);
      let v = toW(fr, [rg[1] * Math.cos(ph), rg[0], (sn >= 0 ? rg[2] : rg[3]) * sn]);
      if (o.warp) v = o.warp(v, i / (R.length - 1), ph);
      row.push(v);
    }
    return row;
  });
  const quads: Quad[] = [];
  for (let i = 0; i < R.length - 1; i++) {
    for (let j = 0; j < seg; j++) {
      const a = Vs[i][j];
      const b = Vs[i][j + 1];
      const c = Vs[i + 1][j + 1];
      const d = Vs[i + 1][j];
      let n = cross(sub(c, a), sub(b, d));
      const ctr = mul(add(add(a, b), add(c, d)), 0.25);
      const axis = add(fr.o, mul(fr.ey, (R[i][0] + R[i + 1][0]) / 2));
      if (dot(n, sub(ctr, axis)) < 0) n = mul(n, -1);
      quads.push({p: [a, b, c, d].map(proj), z: ctr[2], n: nrm(n), i, j});
    }
  }
  quads.sort((u, v) => u.z - v.z);
  return {quads, open: !!o.open};
};
// 沿骨骼的胶囊（两头收圆）
const tube = (a: V, b: V, r0: number, r1: number, seg = 14) => {
  const ey = nrm(sub(b, a));
  const ref: V = Math.abs(ey[1]) < 0.9 ? [0, 1, 0] : [1, 0, 0];
  const ex = nrm(cross(ref, ey));
  const L = len(sub(b, a));
  const rs: [number, number][] = [
    [-r0 * 0.95, r0 * 0.3],
    [-r0 * 0.7, r0 * 0.72],
    [-r0 * 0.3, r0 * 0.96],
    [0, r0],
    [L, r1],
    [L + r1 * 0.3, r1 * 0.96],
    [L + r1 * 0.7, r1 * 0.72],
    [L + r1 * 0.95, r1 * 0.3],
  ];
  return lathe({o: a, ex, ey, ez: cross(ex, ey)}, rs.map(([t, r]) => [t, r, r, r] as Ring), seg);
};

type Pass = 'a' | 'm' | 'd';
const quadPath = (x: C2D, p: Pt[]) => {
  x.beginPath();
  x.moveTo(p[0].x, p[0].y);
  for (let k = 1; k < p.length; k++) x.lineTo(p[k].x, p[k].y);
  x.closePath();
};
const drawMesh = (x: C2D, pass: Pass, m: Mesh, mat: Mat, keep?: (q: Quad) => boolean) => {
  x.lineWidth = 0.8;
  x.lineJoin = 'round';
  for (const q of m.quads) {
    if (keep && !keep(q)) continue;
    const back = q.n[2] < 0;
    if (back && !m.open) continue;
    let col: string;
    if (pass === 'a') col = back ? mat.inner ?? '#2a1012' : mat.col;
    else {
      const s = shade(back ? mul(q.n, -1) : q.n, mat);
      col = pass === 'm' ? rgb(back ? s.m.map((v) => v * 0.55) : s.m) : rgb(back ? [0, 0, 0] : s.d);
    }
    x.fillStyle = col;
    x.strokeStyle = col;
    quadPath(x, q.p);
    x.fill();
    x.stroke();
  }
};
// 平面多边形（翅、鼻子的面）：三遍都能画
const drawPoly = (x: C2D, pass: Pass, pts: V[], n: V, mat: Mat, fillA?: string | CanvasGradient) => {
  const back = n[2] < 0;
  const nn = back ? mul(n, -1) : n;
  const s = shade(nn, mat);
  x.fillStyle = pass === 'a' ? fillA ?? mat.col : pass === 'm' ? rgb(back ? s.m.map((v) => v * 0.6) : s.m) : rgb(back ? [0, 0, 0] : s.d);
  x.strokeStyle = typeof x.fillStyle === 'string' ? x.fillStyle : mat.col;
  x.lineWidth = 0.8;
  quadPath(x, pts.map(proj));
  x.fill();
  if (pass !== 'a') x.stroke();
};
// 贴花：在一点的切平面里用 2D 画（u 沿切向水平，v 沿 down 方向）
const decal = (x: C2D, q: number, c: V, n: V, down: V, fn: () => void) => {
  if (n[2] < 0.03) return;
  const t = nrm(cross(down, n));
  const b = cross(n, t);
  const P = proj(c);
  const s = CAM.s;
  x.save();
  x.setTransform(q * t[0] * s, q * t[1] * s, q * b[0] * s, q * b[1] * s, q * P.x, q * P.y);
  fn();
  x.restore();
};

/* ---------------- 部件尺寸 ---------------- */
const COL = {skin: '#e9b38e', iron: '#5f6880', gold: '#dcab5a', goldD: '#6e4c1e', red: '#b8292d', redD: '#5c1016', boot: '#3e2d26', pants: '#82201f', hair: '#17100e'};
const M_IRON: Mat = {col: COL.iron, spec: 0.55, shin: 0.5};
const M_GOLD: Mat = {col: COL.gold, spec: 0.9, shin: 0.7};
const M_RED: Mat = {col: COL.red, inner: COL.redD, spec: 0.06};
const M_SKIN: Mat = {col: COL.skin, spec: 0.12, shin: 0.2};

// 头（局部：原点在眼睛高度，y 下）
const HEAD: Ring[] = [
  [-150, 8, 8, 10],
  [-138, 52, 52, 60],
  [-115, 78, 78, 92],
  [-85, 90, 90, 102],
  [-50, 94, 94, 106],
  [-22, 95, 99, 105],
  [0, 93, 93, 102],
  [30, 92, 96, 95],
  [60, 86, 97, 84],
  [90, 77, 99, 70],
  [115, 64, 96, 56],
  [135, 48, 93, 42],
  [150, 28, 84, 28],
  [160, 6, 60, 8],
];
const HEAD_D = dense(HEAD, 3);
const BOWL: Ring[] = [
  [-254, 4, 4, 4],
  [-246, 40, 40, 40],
  [-226, 68, 70, 72],
  [-196, 88, 92, 95],
  [-160, 100, 104, 108],
  [-125, 106, 110, 114],
  [-102, 108, 112, 116],
];
const BOWL_D = dense(BOWL, 3);
const BRIM: Ring[] = [
  [-120, 111, 116, 119],
  [-84, 113, 118, 121],
];
const GUARD: Ring[] = [
  [-100, 104, 108, 112],
  [-20, 108, 110, 116],
  [60, 116, 114, 120],
  [140, 132, 126, 134],
  [215, 168, 150, 165],
];
// 躯干（局部：原点在骨盆，y 下）
const TORSO: Ring[] = [
  [-612, 56, 50, 50],
  [-596, 140, 80, 78],
  [-572, 196, 104, 98],
  [-540, 212, 116, 104],
  [-470, 214, 124, 106],
  [-380, 202, 122, 102],
  [-290, 180, 110, 96],
  [-200, 166, 100, 92],
  [-120, 170, 98, 96],
  [-30, 182, 102, 102],
  [30, 186, 102, 104],
];
const TORSO_D = dense(TORSO, 3);
const BELT: Ring[] = [
  [-196, 172, 106, 98],
  [-142, 176, 106, 101],
];
const SKIRT: Ring[] = [
  [-170, 176, 106, 102],
  [-60, 202, 118, 112],
  [100, 224, 130, 122],
  [280, 248, 142, 134],
  [420, 260, 148, 140],
];
const SCARF: Ring[] = [
  [-622, 66, 60, 58],
  [-600, 118, 98, 92],
  [-578, 140, 112, 104],
  [-570, 130, 106, 98],
];
const CAPE: Ring[] = [
  [-578, 150, 0, 100],
  [-540, 206, 0, 114],
  [-300, 252, 0, 152],
  [0, 300, 0, 200],
  [400, 360, 0, 250],
  [930, 430, 0, 300],
];
const L_UP = 340;
const L_FORE = 300;
const L_THIGH = 440;
const L_SHIN = 480;

/* ---------------- 时间线 ---------------- */
const io = (v: number) => {
  const t = clamp01(v);
  return t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2;
};
const outBack = (v: number, c1 = 1.9) => {
  const t = clamp01(v);
  return 1 + (c1 + 1) * Math.pow(t - 1, 3) + c1 * Math.pow(t - 1, 2);
};
const decay = (dt: number, k: number) => (dt < 0 ? 0 : Math.exp(-dt * k));
const kf = (t: number, keys: [number, number][]) => {
  if (t <= keys[0][0]) return keys[0][1];
  for (let i = 0; i < keys.length - 1; i++) {
    const [t0, v0] = keys[i];
    const [t1, v1] = keys[i + 1];
    if (t <= t1) return lerp(v0, v1, io((t - t0) / (t1 - t0)));
  }
  return keys[keys.length - 1][1];
};
const PI = Math.PI;
const T_RAISE = 4.0;
const T_THRUST = 5.0;
// 背对镜头 → 回头一瞥（半侧背）→ 转成正侧面 → 转成半侧面看镜头 → 举枪 → 刺 → 收成特写，正脸盯镜头
const YAW: [number, number][] = [
  [0, PI],
  [1.5, PI],
  [2.4, PI / 2],
  [3.0, PI / 2],
  [3.7, 0.8],
  [4.9, 0.8],
  [5.1, 0.7],
  [6.6, 0.7],
  [7.3, 0.55],
  [9, 0.55],
];
const HEADREL: [number, number][] = [
  [0, 0],
  [0.9, 0],
  [1.35, -0.7],
  [2.4, -0.15],
  [3.0, 0],
  [3.6, -0.55],
  [4.3, -0.4],
  [4.7, 0],
  [6.9, 0],
  [7.5, -0.55],
  [9, -0.55],
];
const CX: [number, number][] = [
  [0, 130],
  [1.5, 130],
  [2.6, 110],
  [3.6, 70],
  [4.35, 90],
  [4.9, 90],
  [5.3, 220],
  [6.4, 200],
  [7.2, 40],
  [9, 40],
];
const CY: [number, number][] = [
  [0, -1060],
  [1.5, -1090],
  [2.6, -1200],
  [3.6, -1380],
  [4.35, -1520],
  [4.9, -1460],
  [5.3, -1420],
  [6.4, -1460],
  [7.2, -1760],
  [9, -1770],
];
const CS: [number, number][] = [
  [0, 0.3],
  [1.5, 0.32],
  [2.6, 0.36],
  [3.6, 0.5],
  [4.35, 0.42],
  [4.9, 0.46],
  [5.3, 0.45],
  [6.4, 0.52],
  [7.2, 1.15],
  [9, 1.24],
];
const BLINKS = [0.6, 3.25, 6.8, 8.1];
export const HERO3_DUR = 9;

type Face = {t: number; blink: number; look: Pt; brow: number; mouth: number; wind: number};

const rig = (t: number, fixedYaw?: number) => {
  const yawAt = (u: number) => fixedYaw ?? kf(u, YAW);
  const yaw = yawAt(t);
  const rel = kf(t, HEADREL);
  const raiseK = outBack((t - T_RAISE) / 0.4, 1.2);
  const thrK = outBack((t - T_THRUST) / 0.22);
  const pumpK = outBack((t - T_THRUST - 0.08) / 0.3);
  const dip = Math.sin(PI * clamp01((t - (T_RAISE - 0.25)) / 0.45));
  const lunge = kf(t, [
    [4.95, 0],
    [5.15, 1],
    [6.6, 1],
    [7.4, 0.35],
    [9, 0.35],
  ]);
  const twist = kf(t, [
    [4.9, 0],
    [5.1, 0.1],
    [9, 0.1],
  ]);
  const yawC = yaw + twist + rel * 0.25;
  const yawH = yaw + rel;
  const lean = 0.05 * lunge - 0.03 * raiseK * (1 - thrK);
  const breath = Math.sin(t * 1.9);
  const fwd = rotY([0, 0, 1], yaw);
  const pel = add([0, -1000 + 30 * dip + 45 * lunge + breath * 3, 0], mul(fwd, 100 * lunge));
  const Dc = (p: V) => rotY(rotX(p, -lean), yawC);
  const Tc = (p: V) => add(pel, Dc(p));
  const cf = frameOf(pel, Dc);
  const hf = frameOf(Tc([0, -785 + breath * 1.5, 8]), (p) => rotY(rotX(rotZ(p, Math.sin(t * 0.7) * 0.015), 0.04 * raiseK * (1 - thrK) - 0.03 * lunge), yawH));
  const pf = frameOf(pel, (p) => rotY(p, yaw + twist * 0.5));

  // 手臂：握枪的手（局部 x+）给位置和肘方向做 IK；空手同样 IK
  const SB: V = [205, -545, -5];
  const SA: V = [-205, -545, -5];
  const hB = add(vlerp(vlerp([250, -130, 110], [240, -760, 200], raiseK), [260, -470, 560], thrK), [0, 30 * dip, 0]);
  const pB = vlerp(vlerp([380, -300, -250], [480, -600, -200], raiseK), [420, -200, 200], thrK);
  const pumpA = pumpK * (1 - io((t - 6.4) / 0.6));
  const hA = vlerp([-215, -150, 60], [-440, -540, 300], pumpA);
  const pA = vlerp([-450, -350, -150], [-680, -380, -20], pumpA);
  const ik3 = (s: V, tg: V, pole: V, l1: number, l2: number): [V, V] => {
    const dv = sub(tg, s);
    const d = Math.max(20, Math.min(l1 + l2 - 1, len(dv)));
    const u = nrm(dv);
    const a = Math.acos(Math.max(-1, Math.min(1, (l1 * l1 + d * d - l2 * l2) / (2 * l1 * d))));
    let pv = sub(pole, s);
    pv = nrm(sub(pv, mul(u, dot(pv, u))));
    return [add(s, add(mul(u, l1 * Math.cos(a)), mul(pv, l1 * Math.sin(a)))), add(s, mul(u, d))];
  };
  const arms = ([
    [SA, hA, pA, -1],
    [SB, hB, pB, 1],
  ] as const).map(([s, h, p, side]) => {
    const S = Tc(s);
    const [e, w] = ik3(S, Tc(h), Tc(p), L_UP, L_FORE);
    return {s: S, e, w, side};
  });

  // 枪
  const dL = nrm(vlerp(vlerp([0.03, -1, 0.05], [0.3, -0.55, 0.75], raiseK), [0.04, -0.1, 1], thrK));
  const d = Dc(dL);
  const wB = arms[1].w;
  const g = add(wB, mul(nrm(sub(wB, arms[1].e)), 34));
  const reach = lerp(lerp(1330, 1000, raiseK), 1300, thrK);
  const tip = add(g, mul(d, reach));
  const spear = {g, d, tip, butt: sub(g, mul(d, 2500 - reach)), neck: sub(tip, mul(d, 150))};

  // 腿：脚跟着身体转，但晚一点（像挪步）；刺的时候左脚前跨
  const fyA = yawAt(t - 0.1);
  const fyB = yawAt(t - 0.28);
  const liftA = clamp01(Math.abs(yaw - fyA) * 1.4) + Math.sin(PI * clamp01((t - 4.95) / 0.22)) * 0.8;
  const liftB = clamp01(Math.abs(yaw - fyB) * 1.4);
  const legs = ([
    [-1, fyA, liftA, 30 + 280 * lunge],
    [1, fyB, liftB, -20 - 40 * lunge],
  ] as const).map(([side, fy, lift, fz]) => {
    const ankle = add(rotY([115 * side, 0, fz], fy), [0, -80 - lift * 90, 0]);
    const hip = toW(pf, [100 * side, 10, 0]);
    const [k, a] = ik3(hip, ankle, add(ankle, rotY([0, -400, 600], fy)), L_THIGH, L_SHIN);
    return {h: hip, k, a, toe: add(a, rotY([0, 60, 190], fy))};
  });

  const blink = BLINKS.reduce((m, b) => Math.max(m, t < b ? 0 : t < b + 0.07 ? (t - b) / 0.07 : t < b + 0.2 ? 1 - (t - b - 0.07) / 0.13 : 0), 0);
  const face: Face = {
    t,
    blink,
    look: {
      x: kf(t, [
        [4.9, 0],
        [5.1, 3.5],
        [6.9, 3.5],
        [7.4, 0],
      ]),
      y: kf(t, [
        [3.9, 0],
        [4.2, -3],
        [4.9, -3],
        [5.1, 0],
      ]),
    },
    brow: kf(t, [
      [3.6, 0],
      [4.1, 0.6],
      [5.0, 0.7],
      [5.1, 1],
      [6.6, 0.8],
      [7.4, 1],
      [9, 1],
    ]),
    mouth: io((t - T_THRUST - 0.02) / 0.1) * (1 - io((t - 6.1) / 0.3)) * 0.9,
    wind: 0,
  };
  const hit = t > T_THRUST ? decay(t - T_THRUST - 0.05, 9) : 0;
  const wind = kf(t, [
    [0, 0.5],
    [1.5, 0.6],
    [2.4, 0.3],
    [5.0, 0.3],
    [5.2, 0.9],
    [6.5, 0.5],
    [9, 0.45],
  ]);
  face.wind = wind;
  const s = kf(t, CS) * (1 + 0.045 * (t > T_THRUST ? decay(t - T_THRUST - 0.05, 6) : 0));
  const cam = {x: kf(t, CX) + ((noise(t * 40, 1) - 0.5) * 16 * hit) / s, y: kf(t, CY) + ((noise(t * 40, 2) - 0.5) * 16 * hit) / s, s};
  return {t, cam, yaw, pel, cf, hf, pf, arms, legs, spear, face, wind, cheer: clamp01((t - T_THRUST - 0.25) / 0.9)};
};
type Rig = ReturnType<typeof rig>;

/* ---------------- 头 ---------------- */
const headZ = (x: number, y: number) => {
  const r = ringAt(HEAD_D, y);
  const u = x / Math.max(1, r[1]);
  return r[2] * Math.sqrt(Math.max(0, 1 - u * u));
};
const headPt = (hf: Frame, x: number, y: number, dz = 0) => {
  const z = headZ(x, y) + dz;
  const nl = nrm([-(headZ(x + 1, y) - headZ(x - 1, y)) / 2, -(headZ(x, y + 1) - headZ(x, y - 1)) / 2, 1]);
  return {p: toW(hf, [x, y, z]), n: nrm(dirW(hf, nl))};
};
const bowlPt = (hf: Frame, y: number) => {
  const r = ringAt(BOWL_D, y);
  return {p: toW(hf, [0, y, r[2]]), n: nrm(dirW(hf, [0, -0.3, 1]))};
};

const eye = (x: C2D, f: Face, side: 1 | -1) => {
  x.scale(side, 1);
  const b = f.blink;
  const sq = f.brow * (1 - b);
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
    x.fillStyle = '#e8dccb';
    x.fill(white);
    x.save();
    x.clip(white);
    const ix = f.look.x * side - 1;
    const iy = 1 + f.look.y;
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
    x.fillStyle = 'rgba(255,230,190,0.95)';
    x.beginPath();
    x.arc(ix + 2.6 * side, iy - 2.8, 2, 0, TAU);
    x.fill();
    line(x, {x: -20, y: 4}, {x: 0, y: -10}, {x: 21, y: -1}, 7, 7, 'rgba(60,30,25,0.45)');
    x.restore();
  }
  line(x, {x: -21, y: 2}, up[1], {x: 23, y: up[2].y - 2}, 3.6, 2.2, C.line);
  line(x, {x: -16, y: 5}, {x: 4, y: lerp(10, 6, b)}, {x: 20, y: 2}, 1.2, 0.6, 'rgba(27,16,13,0.45)');
  line(x, {x: -14, y: -10}, {x: 2, y: lerp(-20, -12, b)}, {x: 20, y: -10}, 1.4, 0.6, 'rgba(27,16,13,0.4)');
};
const brow = (x: C2D, f: Face, side: 1 | -1) => {
  x.scale(side, 1);
  const br = f.brow;
  line(x, {x: -27 - br * 3, y: 8 + br * 7}, {x: 0 - br * 4, y: -7 + br * 3}, {x: 30, y: -2}, 10 + br * 2, 2.4, C.hair);
};
const mouth = (x: C2D, f: Face) => {
  const mo = f.mouth;
  const open = mo * 17;
  if (mo > 0.03) {
    const m = new Path2D();
    m.moveTo(-24, 0);
    m.quadraticCurveTo(0, -5 - mo * 2, 24, 0);
    m.quadraticCurveTo(10, open + 8, 0, open + 10);
    m.quadraticCurveTo(-10, open + 8, -24, 0);
    m.closePath();
    x.fillStyle = '#3a100e';
    x.fill(m);
    x.save();
    x.clip(m);
    x.fillStyle = 'rgba(228,208,185,0.85)';
    x.fillRect(-22, -4, 44, 3 + mo * 2);
    x.restore();
  }
  x.fillStyle = '#7a4436';
  x.fill(new Path2D('M -22,0 C -10,-6 10,-6 22,-1 C 10,-3 -10,-3 -22,0 Z'));
  x.fillStyle = '#a8665a';
  x.fill(new Path2D(`M -18,${1 + open} C -8,${10 + open} 10,${10 + open} 18,${open} C 8,${4 + open} -8,${4 + open} -18,${1 + open} Z`));
  line(x, {x: -26, y: 2}, {x: 0, y: -5 - mo * 2}, {x: 26, y: 1}, 2.6, 1.6, '#2e1512');
};
const mustache = (x: C2D, f: Face) => {
  for (const side of [1, -1]) {
    x.save();
    x.scale(side, 1);
    const dw = -f.wind * 6 * side;
    line(x, {x: 3, y: 0}, {x: 26, y: 2}, {x: 42 + dw, y: 42}, 6, 1, C.hair);
    x.restore();
  }
};

const headItem = (r: Rig, x: C2D, pass: Pass, q: number) => {
  const hf = r.hf;
  const f = r.face;
  const hz = hf.o[2];
  const guard = lathe(hf, GUARD, 40, {sub: 3, phi: [PI / 2 + 1.0, PI / 2 - 1.0 + TAU], open: true});
  const M_GUARD: Mat = {col: '#454c60', inner: '#1c1f28', spec: 0.35};
  // 凤翅：三片，远侧在头后面、近侧在最前面
  const wings = [1, -1].map((side) => {
    const ps = [0, 1, 2].map((k) => {
      const bx = 86;
      const by = -128 + k * 16;
      const tx = 240 - k * 20;
      const ty = -204 + k * 34;
      const pts: Pt[] = [{x: bx, y: by}, ...bez({x: bx, y: by}, {x: bx + 60, y: by - 34}, {x: tx - 44, y: ty + 4}, {x: tx, y: ty}, 8), ...qbez({x: tx, y: ty}, {x: tx + 10, y: ty + 12}, {x: tx - 4, y: ty + 16}, 3), ...bez({x: tx - 4, y: ty + 16}, {x: tx - 36, y: ty + 30}, {x: bx + 52, y: by + 22}, {x: bx, y: by + 22}, 8)];
      return pts.map((p) => toW(hf, [side * p.x, p.y, -8 - (p.x - 86) * 0.3]));
    });
    const n = nrm(dirW(hf, [0.3 * side, 0, 1]));
    const z = ps[0].reduce((m, p) => m + p[2], 0) / ps[0].length;
    return {ps, n, z};
  });
  const drawWing = (w: (typeof wings)[0]) => {
    for (let k = 2; k >= 0; k--) {
      const g = x.createLinearGradient(0, proj(w.ps[k][9]).y, 0, proj(w.ps[k][0]).y + 20 * CAM.s);
      g.addColorStop(0, C.goldLight);
      g.addColorStop(0.5, C.gold);
      g.addColorStop(1, C.goldDark);
      drawPoly(x, pass, w.ps[k], w.n, M_GOLD, g);
      if (pass === 'a') {
        x.strokeStyle = C.goldDark;
        x.lineWidth = 1.2 * CAM.s * 2;
        quadPath(x, w.ps[k].map(proj));
        x.stroke();
      }
    }
  };
  wings.filter((w) => w.z < hz).forEach(drawWing);
  drawMesh(x, pass, guard, M_GUARD, (qq) => qq.z < hz);
  drawMesh(x, pass, tube(toW(r.cf, [0, -600, 0]), toW(hf, [0, 120, -10]), 54, 50), {col: '#d9a383', spec: 0.08});
  drawMesh(x, pass, lathe(hf, HEAD, 48, {sub: 3}), M_SKIN);

  if (pass === 'a') {
    // 眼窝、腮红、胡茬
    const soft = (px: number, py: number, rx: number, ry: number, col: string, a: number) => {
      const P = headPt(hf, px, py);
      decal(x, q, P.p, P.n, hf.ey, () => glow(x, 0, 0, rx, ry, col, a));
    };
    for (const sd of [1, -1] as const) {
      soft(sd * 38, -2, 30, 16, '110,55,45', 0.3);
      soft(sd * 48, 46, 24, 14, '210,100,72', 0.2);
    }
    soft(0, 128, 34, 18, '90,60,60', 0.25);
    for (const sd of [1, -1] as const) {
      const P = headPt(hf, sd * 37, 2, -2);
      decal(x, q, P.p, P.n, hf.ey, () => eye(x, f, sd));
      const B = headPt(hf, sd * 40, -32, 1);
      decal(x, q, B.p, B.n, hf.ey, () => brow(x, f, sd));
    }
  }
  // 鼻子：三个面（左、右、底）
  const nz = (px: number, py: number, dz: number): V => [px, py, headZ(px, py) + dz];
  const root = nz(0, -6, -2);
  const ridge = nz(0, 26, 8);
  const tip = nz(0, 56, 30);
  const under = nz(0, 66, 12);
  const alae = [1, -1].map((s) => nz(17 * s, 60, 4));
  const cheek = [1, -1].map((s) => nz(19 * s, 44, 0));
  const rootS = [1, -1].map((s) => nz(10 * s, -4, -1));
  const faces: V[][] = [0, 1].map((k) => [root, ridge, tip, alae[k], cheek[k], rootS[k]]);
  faces.push([tip, alae[0], under, alae[1]]);
  const nf = faces
    .map((fc) => {
      let n = cross(sub(fc[2], fc[0]), sub(fc[fc.length - 2], fc[0]));
      const c = mul(fc.reduce((m, p) => add(m, p), [0, 0, 0] as V), 1 / fc.length);
      if (dot(n, [c[0], 0, c[2]]) < 0) n = mul(n, -1);
      const wp = fc.map((p) => toW(hf, p));
      return {wp, n: nrm(dirW(hf, nrm(n))), z: toW(hf, c)[2]};
    })
    .sort((a, b) => a.z - b.z);
  for (const fc of nf) if (fc.n[2] > -0.05) drawPoly(x, pass, fc.wp, fc.n, M_SKIN);

  if (pass === 'a') {
    for (const s of [1, -1]) {
      const P = headPt(hf, 8 * s, 63, 8);
      decal(x, q, P.p, nrm(dirW(hf, [0.2 * s, 0.6, 1])), hf.ey, () => {
        x.fillStyle = 'rgba(40,18,16,0.85)';
        x.beginPath();
        x.ellipse(0, 0, 4, 2, 0, 0, TAU);
        x.fill();
      });
    }
    const Mo = headPt(hf, 0, 98, 1);
    decal(x, q, Mo.p, Mo.n, hf.ey, () => mouth(x, f));
    const Mu = headPt(hf, 0, 76, 2);
    decal(x, q, Mu.p, Mu.n, hf.ey, () => mustache(x, f));
    // 长须：3D 挂点，往下垂、被风吹
    for (let k = 0; k < 13; k++) {
      const bx = -22 + k * 3.7;
      const A = headPt(hf, bx, 136 + Math.abs(bx) * 0.3, 2);
      if (A.n[2] < -0.1) continue;
      const L = 70 + hash(k + 0.5) * 42 - Math.abs(bx) * 0.8;
      const sw = Math.sin(f.t * 2.4 + k * 1.3) * (2 + f.wind * 6);
      const Cc = add(A.p, add(mul(hf.ey, L * 0.5), mul(hf.ez, L * 0.15)));
      const B = add(A.p, add(add(mul(hf.ey, L), mul(hf.ez, L * 0.12)), [-f.wind * L * 0.5 + sw, 0, 0]));
      line(x, proj(A.p), proj(Cc), proj(B), (k % 2 ? 5 : 7.5) * CAM.s, 0.6 * CAM.s, k % 3 ? C.hair : '#2c1f19');
    }
  }

  // 盔
  const bowl = lathe(hf, BOWL, 48, {sub: 3});
  drawMesh(x, pass, bowl, {col: '#56607a', spec: 0.45, shin: 0.5});
  if (pass === 'a') {
    x.strokeStyle = 'rgba(243,210,131,0.85)';
    x.lineWidth = 2.2 * CAM.s * 1.6;
    for (const qq of bowl.quads) {
      if (qq.j % 3 || qq.n[2] < 0.05) continue;
      x.beginPath();
      x.moveTo(qq.p[0].x, qq.p[0].y);
      x.lineTo(qq.p[3].x, qq.p[3].y);
      x.stroke();
    }
    // 盔缨
    const top = toW(hf, [0, -262, 0]);
    const strands = Array.from({length: 40}, (_, i) => {
      const al = (i / 40) * TAU + hash(i) * 0.3;
      const L = 90 + hash(i + 0.2) * 40;
      const dl = nrm(dirW(hf, [Math.cos(al) * 0.6, -0.55, Math.sin(al) * 0.6]));
      const sway = Math.sin(f.t * 3.4 + i * 0.7) * (3 + f.wind * 10);
      const Cc = add(top, mul(dl, L * 0.4));
      const B = add(Cc, mul(add(mul(dl, 0.3), [-f.wind * 0.9 - 0.15, 0.55 - f.wind * 0.3, 0]), L * 0.8));
      return {A: top, Cc, B: add(B, [sway, 0, 0]), z: Cc[2], i};
    }).sort((a, b) => a.z - b.z);
    for (const s of strands) line(x, proj(s.A), proj(s.Cc), proj(s.B), 9 * CAM.s, 1 * CAM.s, s.i % 3 === 0 ? C.redLight : s.i % 2 ? C.red : C.redDark);
  }
  drawMesh(x, pass, lathe(hf, BRIM, 48, {sub: 1}), M_GOLD);
  if (pass === 'a') {
    const O = bowlPt(hf, -140);
    decal(x, q, O.p, O.n, hf.ey, () => {
      x.fillStyle = C.gold;
      x.fill(new Path2D('M 0,-32 C 12,-10 16,12 0,34 C -16,12 -12,-10 0,-32 Z'));
      x.fillStyle = C.red;
      x.beginPath();
      x.ellipse(0, 2, 5, 8, 0, 0, TAU);
      x.fill();
    });
  }
  drawMesh(x, pass, guard, M_GUARD, (qq) => qq.z >= hz);
  if (pass === 'a') {
    x.fillStyle = 'rgba(243,210,131,0.75)';
    for (const qq of guard.quads) {
      if (qq.z < hz || qq.n[2] < 0.1 || (qq.i + qq.j) % 2) continue;
      const c = {x: (qq.p[0].x + qq.p[2].x) / 2, y: (qq.p[0].y + qq.p[2].y) / 2};
      x.beginPath();
      x.arc(c.x, c.y, 1.8 * CAM.s * 1.6, 0, TAU);
      x.fill();
    }
  }
  wings.filter((w) => w.z >= hz).forEach(drawWing);
};

const bez = (p0: Pt, p1: Pt, p2: Pt, p3: Pt, n: number): Pt[] =>
  Array.from({length: n}, (_, i) => {
    const t = (i + 1) / n;
    const m = 1 - t;
    return {x: m * m * m * p0.x + 3 * m * m * t * p1.x + 3 * m * t * t * p2.x + t * t * t * p3.x, y: m * m * m * p0.y + 3 * m * m * t * p1.y + 3 * m * t * t * p2.y + t * t * t * p3.y};
  });
const qbez = (p0: Pt, p1: Pt, p2: Pt, n: number): Pt[] =>
  Array.from({length: n}, (_, i) => {
    const t = (i + 1) / n;
    const m = 1 - t;
    return {x: m * m * p0.x + 2 * m * t * p1.x + t * t * p2.x, y: m * m * p0.y + 2 * m * t * p1.y + t * t * p2.y};
  });

/* ---------------- 身体 ---------------- */
const torsoItem = (r: Rig, x: C2D, pass: Pass, q: number) => {
  const cf = r.cf;
  const torso = lathe(cf, TORSO, 56, {sub: 3});
  drawMesh(x, pass, torso, M_IRON);
  if (pass === 'a') {
    // 鱼鳞：每个朝前的小面画一片
    for (const qq of torso.quads) {
      if (qq.n[2] < 0.08 || qq.i < 5 || qq.i > 27) continue;
      const [a, b, c, d] = qq.p;
      x.beginPath();
      x.moveTo(a.x, a.y);
      x.bezierCurveTo(d.x + (d.x - a.x) * 0.3, d.y + (d.y - a.y) * 0.3, c.x + (c.x - b.x) * 0.3, c.y + (c.y - b.y) * 0.3, b.x, b.y);
      x.strokeStyle = 'rgba(22,24,32,0.85)';
      x.lineWidth = 1.1 * CAM.s * 2;
      x.stroke();
    }
    const T = ringAt(TORSO_D, -470);
    decal(x, q, toW(cf, [0, -470, T[2] + 2]), cf.ez, cf.ey, () => {
      const g = x.createRadialGradient(18, -18, 4, 0, 0, 52);
      g.addColorStop(0, '#fbe6b0');
      g.addColorStop(0.35, '#d0a050');
      g.addColorStop(0.8, '#7a5628');
      g.addColorStop(1, '#3a2812');
      x.fillStyle = g;
      x.beginPath();
      x.arc(0, 0, 52, 0, TAU);
      x.fill();
      x.strokeStyle = C.goldLight;
      x.lineWidth = 6;
      x.stroke();
    });
  }
  drawMesh(x, pass, lathe(cf, BELT, 56, {sub: 1}), M_GOLD);
  if (pass === 'a') {
    decal(x, q, toW(cf, [0, -168, 110]), cf.ez, cf.ey, () => {
      x.fillStyle = C.gold;
      x.beginPath();
      x.ellipse(0, 6, 56, 48, 0, 0, TAU);
      x.fill();
      x.strokeStyle = C.goldDark;
      x.lineWidth = 3;
      x.stroke();
      x.fillStyle = C.goldDark;
      for (const s of [-1, 1]) {
        x.beginPath();
        x.ellipse(s * 20, -6, 9, 6, s * 0.4, 0, TAU);
        x.fill();
      }
      x.lineWidth = 4;
      x.beginPath();
      x.arc(0, 26, 14, 0, TAU);
      x.stroke();
    });
  }
  drawMesh(x, pass, lathe(cf, SCARF, 40, {sub: 2}), M_RED);
};

const skirtItem = (r: Rig, x: C2D, pass: Pass, q: number) => {
  const pf = r.pf;
  const sk = lathe(pf, SKIRT, 56, {
    sub: 4,
    phi: [PI / 2 + 0.22, PI / 2 - 0.22 + TAU],
    open: true,
    warp: (v, u, ph) => [v[0] + Math.sin(r.t * 2.2 + ph) * 6 * u - r.wind * 30 * u * u, v[1], v[2]],
  });
  // 腿总在甲裙里面：先画腿（远的先画），再画甲裙
  [...r.legs].sort((a, b) => zOf(a.h, a.k, a.a) - zOf(b.h, b.k, b.a)).forEach((l) => legItem(l, x, pass));
  // 甲裙里的战袍
  drawMesh(x, pass, lathe(pf, [[-170, 150, 96, 92], [430, 210, 120, 110]], 32), {col: COL.pants, spec: 0.04});
  drawMesh(x, pass, sk, {col: '#5a6378', inner: '#2a1416', spec: 0.5, shin: 0.5});
  if (pass === 'a') {
    for (const qq of sk.quads) {
      if (qq.n[2] < 0.05) continue;
      const [a, b, , d] = qq.p;
      x.strokeStyle = 'rgba(22,24,32,0.8)';
      x.lineWidth = 1.2 * CAM.s * 2;
      x.beginPath();
      x.moveTo(a.x, a.y);
      x.lineTo(b.x, b.y);
      if (qq.j % 2 === 0) {
        x.moveTo(a.x, a.y);
        x.lineTo(d.x, d.y);
      }
      x.stroke();
      if (qq.i % 4 === 3) {
        x.strokeStyle = COL.red;
        x.lineWidth = 3.5 * CAM.s * 2;
        x.beginPath();
        x.moveTo(d.x, d.y);
        x.lineTo(qq.p[2].x, qq.p[2].y);
        x.stroke();
      } else if (qq.j % 2 === 0) {
        x.fillStyle = 'rgba(243,210,131,0.6)';
        x.beginPath();
        x.arc((a.x + b.x) / 2, (a.y + b.y) / 2 + 3 * CAM.s, 1.6 * CAM.s * 2, 0, TAU);
        x.fill();
      }
    }
    // 蔽膝
    decal(x, q, toW(pf, [0, -150, 112]), pf.ez, pf.ey, () => {
      x.fillStyle = COL.red;
      x.fill(new Path2D('M -62,0 L 62,0 L 76,500 C 30,520 -30,520 -76,500 Z'));
      x.strokeStyle = C.gold;
      x.lineWidth = 6;
      x.stroke(new Path2D('M -62,0 L 62,0 L 76,500 C 30,520 -30,520 -76,500 Z'));
    });
  }
};

const capeItem = (r: Rig, x: C2D, pass: Pass) => {
  const w = r.wind;
  const t = r.t;
  const cape = lathe(r.cf, CAPE, 26, {
    sub: 4,
    phi: [PI + 0.2, TAU - 0.2],
    open: true,
    warp: (v, u, ph) => {
      const f = Math.pow(u, 1.3);
      return [v[0] - w * 300 * f + Math.sin(t * 3.1 + u * 5 + ph * 2) * 28 * f, v[1] - w * 60 * f, v[2] - w * 80 * f + Math.sin(t * 2.6 + u * 4 + ph) * 26 * f];
    },
  });
  drawMesh(x, pass, cape, {col: '#ae2429', inner: '#5c1016', spec: 0.05});
};

const legItem = (l: Rig['legs'][0], x: C2D, pass: Pass) => {
  drawMesh(x, pass, tube(l.h, l.k, 74, 58), {col: COL.pants, spec: 0.05});
  drawMesh(x, pass, tube(l.k, l.a, 58, 46), {col: COL.boot, spec: 0.25});
  drawMesh(x, pass, tube(l.a, l.toe, 46, 34), {col: COL.boot, spec: 0.25});
};

const PAUL: Ring[] = [
  [-62, 20, 20, 20],
  [-40, 72, 72, 72],
  [-10, 100, 100, 100],
  [40, 114, 114, 114],
  [110, 120, 120, 120],
  [140, 118, 118, 118],
];
const armItem = (r: Rig, a: Rig['arms'][0], x: C2D, pass: Pass) => {
  const down = r.cf.ey;
  const ud = nrm(sub(a.e, a.s));
  drawMesh(x, pass, tube(a.s, a.e, 52, 44), M_RED);
  const ey = nrm(vlerp(down, ud, 0.3));
  const ex = nrm(cross(ey, r.cf.ez));
  const pa = lathe({o: add(a.s, mul(ey, -6)), ex, ey, ez: cross(ex, ey)}, PAUL, 26, {sub: 2, open: true});
  drawMesh(x, pass, pa, {col: '#4f586e', inner: '#1a1d26', spec: 0.6, shin: 0.5});
  if (pass === 'a') {
    x.strokeStyle = 'rgba(243,210,131,0.8)';
    x.lineWidth = 2 * CAM.s * 2;
    for (const qq of pa.quads) {
      if (qq.i % 3 !== 2 || qq.n[2] < 0.05) continue;
      x.beginPath();
      x.moveTo(qq.p[3].x, qq.p[3].y);
      x.lineTo(qq.p[2].x, qq.p[2].y);
      x.stroke();
    }
  }
  const fa = tube(a.e, a.w, 44, 36);
  drawMesh(x, pass, fa, {col: '#5d667e', spec: 0.7, shin: 0.6});
  if (pass === 'a') {
    for (const u of [0.12, 0.88]) {
      const c = vlerp(a.e, a.w, u);
      const P = proj(c);
      const dd = proj(add(c, mul(nrm(sub(a.w, a.e)), 10)));
      const ang = Math.atan2(dd.y - P.y, dd.x - P.x) + PI / 2;
      x.strokeStyle = C.gold;
      x.lineWidth = 9 * CAM.s;
      x.beginPath();
      x.moveTo(P.x - Math.cos(ang) * 44 * CAM.s, P.y - Math.sin(ang) * 44 * CAM.s);
      x.lineTo(P.x + Math.cos(ang) * 44 * CAM.s, P.y + Math.sin(ang) * 44 * CAM.s);
      x.stroke();
    }
  }
  const fd = nrm(sub(a.w, a.e));
  drawMesh(x, pass, tube(a.w, add(a.w, mul(fd, 62)), 40, 36, 12), M_SKIN);
};

const spearItem = (r: Rig, rp: Rig, x: C2D, pass: Pass) => {
  const s = r.spear;
  drawMesh(x, pass, tube(s.butt, s.neck, 13, 12, 10), {col: '#5a2a1a', spec: 0.3});
  const N = proj(s.neck);
  const T = proj(s.tip);
  const ang = Math.atan2(T.y - N.y, T.x - N.x);
  const L = Math.hypot(T.x - N.x, T.y - N.y);
  const wd = 26 * CAM.s;
  x.save();
  x.translate(N.x, N.y);
  x.rotate(ang);
  const blade = new Path2D();
  blade.moveTo(L * 0.12, -wd * 0.5);
  blade.bezierCurveTo(L * 0.4, -wd * 1.1, L * 0.75, -wd * 0.6, L, 0);
  blade.bezierCurveTo(L * 0.75, wd * 0.6, L * 0.4, wd * 1.1, L * 0.12, wd * 0.5);
  blade.closePath();
  if (pass === 'a') {
    x.fillStyle = C.gold;
    x.fillRect(-8 * CAM.s, -wd * 0.7, L * 0.14, wd * 1.4);
    const g = x.createLinearGradient(0, -wd, 0, wd);
    g.addColorStop(0, '#f4f6fb');
    g.addColorStop(0.5, '#b8bfcd');
    g.addColorStop(1, '#5a6276');
    x.fillStyle = g;
    x.fill(blade);
  } else {
    x.fillStyle = pass === 'm' ? 'rgb(255,255,255)' : 'rgb(90,90,90)';
    x.fill(blade);
  }
  x.restore();
  if (pass !== 'a') return;
  // 枪缨：往反方向甩（挥动的滞后）+ 风 + 重力
  const lag = mul(sub(r.spear.tip, rp.spear.tip), -0.004);
  const fall = nrm(add(add(mul(s.d, -0.45), [-r.wind * 0.6, 0.65, 0]), lag));
  const side = nrm(cross(s.d, [0, 0, 1]));
  for (let i = 0; i < 16; i++) {
    const L2 = 120 + hash(i + 0.3) * 60;
    const wob = Math.sin(r.t * 7 + i) * 8;
    const A = add(s.neck, mul(s.d, -10));
    const Cc = add(A, add(mul(fall, L2 * 0.5), mul(side, (i - 8) * 3.2)));
    const B = add(A, add(mul(fall, L2), [wob, wob * 0.5, 0]));
    line(x, proj(A), proj(Cc), proj(B), 8 * CAM.s, 1 * CAM.s, i % 3 ? C.red : C.redLight);
  }
};

/* ---------------- 整帧 ---------------- */
type Item = {z: number; draw: (x: C2D, pass: Pass, q: number) => void};
const zOf = (...ps: V[]) => ps.reduce((m, p) => m + p[2], 0) / ps.length;

// noTurn：不转身，身体固定半侧面，从第 3 秒的时间线开始演（共 6 秒）
export const drawHero3 = (x: C2D, Q: number, t0: number, opt: {noTurn?: boolean; look?: string} = {}) => {
  LK = LOOKS[opt.look ?? 'now'] ?? LOOKS.now;
  const lt = opt.noTurn ? t0 + 3 : t0;
  const fy = opt.noTurn ? 0.75 : undefined;
  const r = rig(lt, fy);
  const rp = rig(lt - 0.06, fy);
  CAM = r.cam;
  const bg: Pose = {t: lt, blink: 0, look: {x: 0, y: 0}, wind: r.wind, light: 1, zoom: 1, cheer: r.cheer, dusk: true};

  x.save();
  x.scale(Q, Q);
  x.save();
  const bz = 1 + (CAM.s / 0.3 - 1) * 0.08;
  x.translate(W / 2, H / 2);
  x.scale(bz, bz);
  x.translate(-W / 2 - (CAM.x - 130) * 0.04, -H / 2);
  dusk(x, bg);
  x.restore();
  // 脚下的影子
  const G = proj([r.pel[0], 0, r.pel[2]]);
  x.save();
  x.filter = `blur(${8 * CAM.s * 2}px)`;
  x.fillStyle = 'rgba(25,8,8,0.5)';
  x.beginPath();
  x.ellipse(G.x - 60 * CAM.s, G.y, 330 * CAM.s, 60 * CAM.s, 0, 0, TAU);
  x.fill();
  x.restore();

  const items: Item[] = [
    {z: zOf(toW(r.cf, [0, -200, -150])) - 40, draw: (c, p) => capeItem(r, c, p)},
    {z: r.pel[2] - 10, draw: (c, p, q) => skirtItem(r, c, p, q)},
    {z: r.pel[2], draw: (c, p, q) => torsoItem(r, c, p, q)},
    {z: r.hf.o[2] + 20, draw: (c, p, q) => headItem(r, c, p, q)},
    ...r.arms.map((a) => ({z: zOf(a.s, a.e, a.w) + 30, draw: (c: C2D, p: Pass) => armItem(r, a, c, p)})),
    {z: zOf(r.arms[1].s, r.arms[1].e, r.arms[1].w) + 29, draw: (c, p) => spearItem(r, rp, c, p)},
  ];
  items.sort((a, b) => a.z - b.z);

  const CW = Math.ceil(W * Q);
  const CH = Math.ceil(H * Q);
  const A = layer('f3-a', CW, CH);
  const Mc = layer('f3-m', Math.ceil(CW / 2), Math.ceil(CH / 2));
  const Dc = layer('f3-d', Math.ceil(CW / 2), Math.ceil(CH / 2));
  for (const [cv, pass, q] of [
    [A, 'a', Q],
    [Mc, 'm', Q / 2],
    [Dc, 'd', Q / 2],
  ] as const) {
    const c = cv.getContext('2d', {willReadFrequently: false})!;
    c.setTransform(1, 0, 0, 1, 0, 0);
    c.globalCompositeOperation = 'source-over';
    c.clearRect(0, 0, cv.width, cv.height);
    for (const it of items) {
      c.save();
      c.setTransform(q, 0, 0, q, 0, 0);
      it.draw(c, pass, q);
      c.restore();
    }
  }
  applyRelief(A, Mc, Dc, 'f3');
  // 外轮廓墨线：把人物剪影染黑，往八个方向错开垫在底下
  if (LK.line > 0) {
    const ink = layer('f3-ink', CW, CH);
    const ic = ink.getContext('2d')!;
    ic.setTransform(1, 0, 0, 1, 0, 0);
    ic.globalCompositeOperation = 'source-over';
    ic.clearRect(0, 0, CW, CH);
    ic.drawImage(A, 0, 0);
    ic.globalCompositeOperation = 'source-in';
    ic.fillStyle = '#1a0f0c';
    ic.fillRect(0, 0, CW, CH);
    ic.globalCompositeOperation = 'source-over';
    const lw = LK.line * (0.6 + CAM.s);
    for (let k = 0; k < 8; k++) x.drawImage(ink, Math.cos((k / 8) * TAU) * lw, Math.sin((k / 8) * TAU) * lw, W, H);
  }
  x.drawImage(A, 0, 0, W, H);

  x.save();
  x.globalCompositeOperation = 'lighter';
  glow(x, 1010, 470, 380, 260, '255,190,120', 0.14);
  const gk = lt > T_THRUST + 0.2 ? decay(lt - T_THRUST - 0.2, 3.5) : 0;
  if (gk > 0.01) {
    const P = proj(sub(r.spear.tip, mul(r.spear.d, 30)));
    glow(x, P.x, P.y, 90 * gk, 90 * gk, '255,240,210', 0.9 * gk, 0.3);
    x.strokeStyle = `rgba(255,250,235,${gk})`;
    x.lineCap = 'round';
    x.lineWidth = 3.5;
    x.beginPath();
    x.moveTo(P.x - 150 * gk, P.y);
    x.lineTo(P.x + 150 * gk, P.y);
    x.moveTo(P.x, P.y - 80 * gk);
    x.lineTo(P.x, P.y + 80 * gk);
    x.stroke();
  }
  x.filter = 'blur(2px)';
  for (let i = 0; i < 40; i++) {
    const px = ((((hash(i + 0.2) * 1400 + lt * (20 + hash(i) * 30) - r.wind * lt * 60) % 1400) + 1400) % 1400) - 60;
    const py = (hash(i + 0.7) * 800 + Math.sin(lt * 0.8 + i) * 20) % 760;
    glow(x, px, py, 6, 6, '255,210,160', 0.35 * (0.5 + 0.5 * Math.sin(lt * 2 + i)), 0.3);
  }
  x.restore();
  x.restore();
  if (LK.sat !== 1 || LK.con !== 1 || LK.bri || LK.tint) {
    x.save();
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.filter = `saturate(${LK.sat}) contrast(${LK.con}) brightness(${LK.bri ?? 1})`;
    x.drawImage(x.canvas, 0, 0);
    x.filter = 'none';
    if (LK.tint) {
      x.globalCompositeOperation = 'soft-light';
      x.globalAlpha = LK.tintA ?? 0.3;
      x.fillStyle = LK.tint;
      x.fillRect(0, 0, x.canvas.width, x.canvas.height);
    }
    x.restore();
  }
};
