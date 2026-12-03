// 2.5D 打光：把每个部件的 2D 形状「充气」成高度图（模糊过的遮罩 = 中间鼓、边缘低），
// 由高度差分出法线，逐像素算 主光（软明暗交界）+ 补光 + 轮廓光 + 高光 + 凹处阴影（AO），
// 得到一张「乘」的明暗图和一张「加」的高光图，再叠回平涂的人物层。
// 用法：
//   const R = relief('cu', w, h)                      // w,h = 工作分辨率（一般是成片的一半）
//   R.begin()
//   R.part(setT, (x) => x.fill(FACE), {r: 34, spec: 0.15})       // 从后往前，一个部件一次
//   R.part(setT, (x) => x.fill(NOSE), {r: 6, add: 0.4})            // add：在下面的高度上再鼓一点（鼻梁、颧骨）
//   const {mul, add} = R.light(LIGHT)
import {C2D, layer} from './scene';

export type PartOpt = {r: number; spec?: number; shin?: number; add?: number; sub?: number};
export type Light = {
  key: [number, number, number]; // 主光方向（屏幕坐标：x 右、y 下、z 朝镜头）
  keyCol: [number, number, number];
  fill: [number, number, number];
  fillCol: [number, number, number];
  amb: [number, number, number];
  rimCol: [number, number, number];
  wrap?: number; // 明暗交界的软硬，0 硬 0.6 很软
  bump?: number; // 法线强度
};

const norm = (v: [number, number, number]) => {
  const l = Math.hypot(v[0], v[1], v[2]) || 1;
  return [v[0] / l, v[1] / l, v[2] / l] as const;
};
const ctx = (c: HTMLCanvasElement) => c.getContext('2d', {willReadFrequently: true})!;

export const relief = (key: string, w: number, h: number) => {
  const Hc = layer(`${key}-H`, w, h);
  const Mc = layer(`${key}-M`, w, h);
  const T1 = layer(`${key}-t1`, w, h);
  const T2 = layer(`${key}-t2`, w, h);
  const AO = layer(`${key}-ao`, w, h);
  const MUL = layer(`${key}-mul`, w, h);
  const ADD = layer(`${key}-add`, w, h);
  const hx = ctx(Hc);
  const mx = ctx(Mc);
  const t1 = ctx(T1);
  const t2 = ctx(T2);
  const clear = (x: C2D) => {
    x.setTransform(1, 0, 0, 1, 0, 0);
    x.globalCompositeOperation = 'source-over';
    x.globalAlpha = 1;
    x.filter = 'none';
    x.clearRect(0, 0, w, h);
  };
  return {
    begin() {
      clear(hx);
      clear(mx);
    },
    // setT：把部件坐标变换到工作分辨率（和画平涂人物时用同一套变换）；draw：只管 fill 形状，颜色无所谓
    part(setT: (x: C2D) => void, draw: (x: C2D) => void, o: PartOpt) {
      clear(t1);
      setT(t1);
      t1.fillStyle = '#fff';
      t1.strokeStyle = '#fff';
      draw(t1);
      clear(t2);
      t2.filter = `blur(${o.r}px)`;
      t2.drawImage(T1, 0, 0);
      t2.filter = 'none';
      // 主部件裁回自己的形状（边缘干净）；鼓包/凹陷不裁，让它软软地融进去
      if (!o.add && !o.sub) {
        t2.globalCompositeOperation = 'destination-in';
        t2.drawImage(T1, 0, 0);
      }
      hx.setTransform(1, 0, 0, 1, 0, 0);
      if (o.add || o.sub) {
        // add：在已有高度上再鼓一点（lighter 会把 alpha 相加）；sub：往下凹
        hx.globalAlpha = (o.add ?? o.sub)!;
        hx.globalCompositeOperation = o.add ? 'lighter' : 'destination-out';
        hx.drawImage(T2, 0, 0);
        hx.globalAlpha = 1;
        hx.globalCompositeOperation = 'source-over';
        return;
      }
      hx.globalCompositeOperation = 'destination-out';
      hx.drawImage(T1, 0, 0);
      hx.globalCompositeOperation = 'source-over';
      hx.drawImage(T2, 0, 0);
      // 材质：R = 高光强度，G = 高光锐度
      t1.setTransform(1, 0, 0, 1, 0, 0);
      t1.globalCompositeOperation = 'source-in';
      t1.fillStyle = `rgb(${Math.round((o.spec ?? 0.1) * 255)},${Math.round((o.shin ?? 0.3) * 255)},0)`;
      t1.fillRect(0, 0, w, h);
      mx.setTransform(1, 0, 0, 1, 0, 0);
      mx.globalCompositeOperation = 'destination-out';
      mx.drawImage(T1, 0, 0);
      mx.globalCompositeOperation = 'source-over';
      mx.drawImage(T1, 0, 0);
    },
    light(L: Light) {
      const ax = ctx(AO);
      clear(ax);
      ax.filter = 'blur(10px)';
      ax.drawImage(Hc, 0, 0);
      ax.filter = 'none';
      const H = hx.getImageData(0, 0, w, h).data;
      const M = mx.getImageData(0, 0, w, h).data;
      const A = ax.getImageData(0, 0, w, h).data;
      const mul = new ImageData(w, h);
      const add = new ImageData(w, h);
      const mu = mul.data;
      const ad = add.data;
      const [kx, ky, kz] = norm(L.key);
      const [fx, fy, fz] = norm(L.fill);
      const [hx_, hy_, hz_] = norm([kx, ky, kz + 1]);
      const wrap = L.wrap ?? 0.35;
      const bump = L.bump ?? 7;
      for (let y = 1; y < h - 1; y++) {
        for (let x = 1; x < w - 1; x++) {
          const i = y * w + x;
          const h0 = H[i * 4 + 3];
          if (!h0) continue;
          let gx = (H[(i + 1) * 4 + 3] - H[(i - 1) * 4 + 3]) / 255;
          let gy = (H[(i + w) * 4 + 3] - H[(i - w) * 4 + 3]) / 255;
          // 部件交界处高度会跳，限一下，留成一道干净的边
          gx = Math.max(-0.09, Math.min(0.09, gx));
          gy = Math.max(-0.09, Math.min(0.09, gy));
          let nx = -gx * bump;
          let ny = -gy * bump;
          let nz = 1;
          const nl = Math.hypot(nx, ny, nz);
          nx /= nl;
          ny /= nl;
          nz /= nl;
          const nk = nx * kx + ny * ky + nz * kz;
          let d = (nk + wrap) / (1 + wrap);
          d = d <= 0 ? 0 : d >= 1 ? 1 : d * d * (3 - 2 * d);
          const nf = Math.max(0, nx * fx + ny * fy + nz * fz);
          const ao = Math.max(0, Math.min(0.6, ((A[i * 4 + 3] - h0) / 255) * 4.5));
          const rim = Math.pow(1 - nz, 2.2) * Math.max(0, nx * kx + ny * ky) * 2.4;
          const spec = (M[i * 4] / 255) * Math.pow(Math.max(0, nx * hx_ + ny * hy_ + nz * hz_), 8 + (M[i * 4 + 1] / 255) * 80);
          for (let c = 0; c < 3; c++) {
            const lit = L.amb[c] + d * L.keyCol[c] + nf * L.fillCol[c] - ao;
            mu[i * 4 + c] = Math.max(0, Math.min(255, lit * 255));
            ad[i * 4 + c] = Math.max(0, Math.min(255, (Math.max(0, lit - 1) * 0.5 + spec * 1.3 * L.keyCol[c] + rim * L.rimCol[c]) * 255));
          }
          mu[i * 4 + 3] = 255;
          ad[i * 4 + 3] = 255;
        }
      }
      ctx(MUL).putImageData(mul, 0, 0);
      ctx(ADD).putImageData(add, 0, 0);
      return {mul: MUL, add: ADD};
    },
  };
};

// 把明暗图叠回平涂层（target 的透明处不受影响）
export const applyRelief = (target: HTMLCanvasElement, mul: HTMLCanvasElement, add: HTMLCanvasElement, key: string) => {
  const W = target.width;
  const H = target.height;
  const tx = target.getContext('2d')!;
  for (const [src, op] of [
    [mul, 'multiply'],
    [add, 'lighter'],
  ] as const) {
    const tmp = layer(`${key}-ap`, W, H);
    const t = tmp.getContext('2d')!;
    t.setTransform(1, 0, 0, 1, 0, 0);
    t.globalCompositeOperation = 'source-over';
    t.clearRect(0, 0, W, H);
    // 高度图只有 8 位，直接用会有一圈圈等高线；明暗图本来就该是软的，模糊掉
    t.filter = 'blur(2.5px)';
    t.drawImage(src, 0, 0, W, H);
    t.filter = 'none';
    t.globalCompositeOperation = 'destination-in';
    t.drawImage(target, 0, 0);
    tx.setTransform(1, 0, 0, 1, 0, 0);
    tx.globalCompositeOperation = op;
    tx.drawImage(tmp, 0, 0);
    tx.globalCompositeOperation = 'source-over';
  }
};
