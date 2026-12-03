"""地图铺满检查：用 MapShot 真实的相机矩阵（含抖动、含防露边夹紧）逐帧把整张地图纹理投到 1920x1080，
数画面里没被纹理盖住的像素（= 会露出底图外米色边的像素），另外单独看四个角各 120x120 的区域。目标：每段都是 0。

  python tools/edgecheck.py 片子.py [--fps 30] [--ms MS] [--range 9.5:19.2 ...] [--off] [--out 结果.txt]

- 片子.py 按模块导入（不会执行 if __name__ == '__main__' 里的东西），在里面找 MapShot 对象：默认取第一个；没有模块级实例时调用 MS() 工厂。--ms 指定变量名，也接受无参工厂函数。
- 检查哪些时间段：默认是 sc['camseg'] 的每一段（从段首到段尾的关键帧）；--range 可以指定多段（地图镜头实际在片子里的起止）。
- --off：把防露边关掉再算一遍（对比用：看原始镜头哪里会露边）。
- 有任何一帧露边时退出码为 1，方便放进出片前的检查。
在代码里用：from tools.edgecheck import check; rows = check(ms, [(t0, t1), ...], fps=30)
"""
import os, sys, argparse, importlib.util
import numpy as np, cv2

HERE = os.path.dirname(os.path.abspath(__file__)); KIT = os.path.dirname(HERE)
if KIT not in sys.path: sys.path.insert(0, KIT)
from mapwar.util import SW, SH
from mapwar.mapshot import MapShot

CORNER = 120


def uncovered(ms, t, ones=None):
    """t 时刻画面里没被地图纹理盖住的像素数，以及四个角 CORNER×CORNER 区域里的数目。"""
    W = ms.w
    if ones is None: ones = np.ones((W.TH, W.TW), np.float32)
    Hm, _ = ms.camera(float(t))
    cov = cv2.warpPerspective(ones, Hm, (SW, SH), flags=cv2.INTER_LINEAR, borderMode=cv2.BORDER_CONSTANT, borderValue=0)
    bad = cov < 0.999; k = CORNER
    corners = int(bad[:k, :k].sum() + bad[:k, -k:].sum() + bad[-k:, :k].sum() + bad[-k:, -k:].sum())
    return int(bad.sum()), corners


def segments(ms):
    """sc['camseg'] 每一段的起止时刻（到下一段开始为止）。"""
    st = [float(ts[0]) for ts, _ in ms.cps]
    return [(st[i], min(float(ts[-1]), st[i + 1]) if i + 1 < len(st) else float(ts[-1])) for i, (ts, _) in enumerate(ms.cps)]


def check(ms, ranges=None, fps=30.0):
    """逐段检查。返回 [dict(t0, t1, frames, bad_frames, max_px, max_corner_px, worst_t)]。"""
    ones = np.ones((ms.w.TH, ms.w.TW), np.float32); out = []
    for t0, t1 in (ranges or segments(ms)):
        r = dict(t0=t0, t1=t1, frames=0, bad_frames=0, max_px=0, max_corner_px=0, worst_t=None)
        for t in np.arange(t0, t1, 1.0 / fps):
            n, nc = uncovered(ms, t, ones); r['frames'] += 1; r['bad_frames'] += n > 0
            if n > r['max_px']: r['max_px'], r['worst_t'] = n, float(t)
            r['max_corner_px'] = max(r['max_corner_px'], nc)
        out.append(r)
    return out


def report(rows, ms=None, fps=30.0, label=''):
    lines = [f"{label}map shot {r['t0']:7.2f}-{r['t1']:7.2f}s: {r['frames']:4d} frames @ {fps:g} fps, frames with uncovered px: {r['bad_frames']}, "
             f"max uncovered px: {r['max_px']}" + (f" (t={r['worst_t']:.2f})" if r['worst_t'] is not None else '') + f", max in 4 corner boxes: {r['max_corner_px']}" for r in rows]
    worst = max([r['max_px'] for r in rows] or [0])
    tail = f"{label}TOTAL {sum(r['frames'] for r in rows)} frames, {sum(r['bad_frames'] for r in rows)} with uncovered px, worst {worst} px (target 0)"
    if ms is not None: tail += f"; texture {ms.w.TW}x{ms.w.TH}, bbox {ms.w.cfg.get('bbox')}, clamp {'on' if ms.clamp_on else 'off'}"
    return lines + [tail], worst


def _load(path):
    path = os.path.abspath(path); d = os.path.dirname(path)
    if d not in sys.path: sys.path.insert(0, d)
    spec = importlib.util.spec_from_file_location('edgecheck_target', path); mod = importlib.util.module_from_spec(spec)
    cwd = os.getcwd()
    try: spec.loader.exec_module(mod)
    finally: os.chdir(cwd)
    return mod


def _as_mapshot(value):
    if callable(value) and not isinstance(value, MapShot): value = value()
    if not isinstance(value, MapShot): raise TypeError('--ms 指向的对象不是 MapShot，也不是返回 MapShot 的无参工厂')
    return value


def main(argv=None):
    ap = argparse.ArgumentParser(description='地图镜头露边检查')
    ap.add_argument('film', help='含 MapShot 对象的 .py（作为模块导入）')
    ap.add_argument('--ms', help='MapShot 变量名或无参工厂函数名（默认取模块里第一个 MapShot，其次调用 MS()）')
    ap.add_argument('--fps', type=float, default=30.0)
    ap.add_argument('--range', action='append', default=[], help='t0:t1，可重复；默认按 camseg 分段')
    ap.add_argument('--off', action='store_true', help='关掉防露边再检查（对比原始镜头）')
    ap.add_argument('--out', help='结果另存为文本')
    A = ap.parse_args(argv)
    mod = _load(A.film)
    if A.ms:
        ms = _as_mapshot(getattr(mod, A.ms))
    else:
        ms = next((v for v in vars(mod).values() if isinstance(v, MapShot)), None)
        if ms is None and callable(vars(mod).get('MS')): ms = _as_mapshot(vars(mod)['MS'])
        if ms is None: sys.exit('没找到 MapShot 对象：用 --ms 指定变量名或无参工厂函数名')
    if A.off: ms = MapShot(ms.w, ms.sc, clamp=False)
    ranges = [tuple(float(x) for x in r.split(':')) for r in A.range] or None
    lines, worst = report(check(ms, ranges, A.fps), ms, A.fps)
    print('\n'.join(lines))
    if A.out: open(A.out, 'w', encoding='utf-8').write('\n'.join(lines) + '\n')
    return 1 if worst > 0 else 0


if __name__ == '__main__':
    sys.exit(main())
