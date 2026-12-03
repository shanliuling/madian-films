"""署名：画面内印章 + 片尾页（+ 可选的右上角标），顺便把成片压到适合上传的体积。渲染完成后对成片跑一遍：
  python -m mapwar.brand 成片.mp4 输出.mp4 [账号名=码点小人] [片尾第二行=原创作品]
  可选：--corner 加右上角「@账号名」角标（默认不加，用户要求时才加）；--logo 图片 在左上角加 logo（商单）。
  印章：右下角一枚较淡的红印，长在画面里不好裁；角标：右上角半透明「@账号名」（底部和右侧会被平台界面挡住）；
  片尾页：最后 tail 秒压暗（dim 越大越暗），浮现 印章 + 账号名 + 第二行。叠在原有最后一个镜头上，不加片长；
  最后一个镜头上有大字或气泡时，时间线结尾多留 tail 秒并把 dim 调到 230 左右，免得和署名叠在一起。
封面：cover(一帧画面, 标题) 出 16:9（1920×1080）和 3:4（1080×1440）两张；字体、颜色、描边都是参数。也可以命令行：
  python -m mapwar.brand cover 画面.png "标题" 输出前缀 [--sub 副标题] [--fill 255,255,255] [--stroke 20,20,20] [--font 字体文件] [--seal 账号名]
"""
import os, sys, subprocess, tempfile
import numpy as np
from PIL import Image, ImageDraw, ImageFilter, ImageFont
from .util import font


def seal(text='码点小人', sz=150, col=(190, 30, 25), seed=3):
    """红底镂空字的方印，边缘做旧。4 个字排成 2×2（右起竖读），其他字数排成一列。"""
    im = Image.new('RGBA', (sz, sz), (0, 0, 0, 0)); d = ImageDraw.Draw(im)
    d.rounded_rectangle((4, 4, sz - 4, sz - 4), sz // 15, fill=col + (235,))
    if len(text) == 4: f = font(int(sz * 0.36)); pos = [(.70, .30), (.70, .70), (.30, .30), (.30, .70)]
    else: n = len(text); f = font(int(sz * 0.8 / max(n, 2))); pos = [(.5, (i + .5) / n * .84 + .08) for i in range(n)]
    for ch, (x, y) in zip(text, pos): d.text((x * sz, y * sz), ch, font=f, anchor='mm', fill=(0, 0, 0, 0))
    d.rounded_rectangle((sz * .08, sz * .08, sz * .92, sz * .92), sz // 25, outline=(0, 0, 0, 0), width=max(2, sz // 50))
    a = np.array(im); m = np.random.default_rng(seed).random(a.shape[:2]) < 0.06; a[m, 3] = (a[m, 3] * 0.3).astype(np.uint8)
    return Image.fromarray(a).filter(ImageFilter.GaussianBlur(0.6))


def _stamp(img, x, y, text, sz, a=1.0):
    s = seal(text, sz); s.putalpha(s.getchannel('A').point(lambda v: int(v * a))); img.alpha_composite(s, (int(x), int(y)))


def _corner(d, W, name):
    d.text((W - 48, 40), '@' + name, font=font(40), anchor='ra', fill=(255, 255, 255, 150), stroke_width=3, stroke_fill=(0, 0, 0, 90))


def logo_rgba(path):
    """读入 logo；白底图会按「白底反混合」抠成透明底（保留渐变和软边）。"""
    im = Image.open(path).convert('RGBA'); a = np.asarray(im).astype(np.float32)
    if a[..., 3].min() < 250: return im
    rgb = a[..., :3]; al = (255 - rgb.min(-1)) / 255; al = np.where(al < 0.04, 0, al)
    col = (rgb - 255 * (1 - al[..., None])) / np.maximum(al[..., None], 1e-3)
    return Image.fromarray(np.dstack([col.clip(0, 255), al * 255]).astype(np.uint8))


def watermark(name='码点小人', size=(1920, 1080), seal_a=0.6, corner=False, logo=None, logo_h=96, logo_a=0.95):
    """全片叠加层（透明底）：右下淡印章；corner=True 时加右上角标；logo=图片路径时左上角加 logo（商单用）。"""
    W, H = size; a = Image.new('RGBA', size, (0, 0, 0, 0))
    if corner: _corner(ImageDraw.Draw(a), W, name)
    _stamp(a, W - 165, H - 165, name, 110, seal_a)
    if logo:
        L = logo_rgba(logo); L = L.resize((int(L.width * logo_h / L.height), logo_h), Image.LANCZOS); L.putalpha(L.getchannel('A').point(lambda v: int(v * logo_a)))
        a.alpha_composite(L, (36, 30))
    return a


def endcard(name='码点小人', line2='原创作品', size=(1920, 1080), dim=170, corner=False):
    """片尾页叠加层：压暗 + 印章 + 账号名 + 第二行。"""
    W, H = size; e = Image.new('RGBA', size, (0, 0, 0, dim)); d = ImageDraw.Draw(e)
    _stamp(e, W // 2 - 120, 290, name, 240)
    d.text((W // 2, 650), name, font=font(120), anchor='mm', fill=(255, 240, 215), stroke_width=7, stroke_fill=(40, 20, 10))
    if line2: d.text((W // 2, 770), line2, font=font(52), anchor='mm', fill=(235, 220, 195), stroke_width=4, stroke_fill=(40, 20, 10))
    if corner: _corner(d, W, name)
    return e


def apply(src, dst, name='码点小人', line2='原创作品', tail=1.7, crf=24, corner=False, logo=None, dim=170):
    """给成片加印章、片尾页（corner=True 时再加右上角标）并重新编码（crf 24 时 1080p 约 6 Mbps；平台上传后还会再压一遍）。"""
    pr = subprocess.run(['ffprobe', '-v', 'error', '-select_streams', 'v:0', '-show_entries', 'stream=width,height:format=duration', '-of', 'csv=p=0', src], capture_output=True, text=True).stdout.split()
    W, H = map(int, pr[0].split(',')[:2]); dur = float(pr[1]); t0 = dur - tail
    with tempfile.TemporaryDirectory() as tmp:
        wm, ec = os.path.join(tmp, 'wm.png'), os.path.join(tmp, 'end.png')
        base = (1920, 1080)
        watermark(name, base, corner=corner, logo=logo).resize((W, H), Image.LANCZOS).save(wm); endcard(name, line2, base, dim=dim, corner=corner).resize((W, H), Image.LANCZOS).save(ec)
        fc = (f"[0:v][1:v]overlay=0:0:enable='lt(t,{t0 + 0.05:.3f})'[a];[2:v]format=rgba,fade=in:st=0:d=0.35:alpha=1,setpts=PTS+{t0:.3f}/TB[e];"
              f"[a][e]overlay=0:0:eof_action=repeat[v]")
        subprocess.run(['ffmpeg', '-y', '-loglevel', 'error', '-i', src, '-i', wm, '-loop', '1', '-t', f'{tail:.3f}', '-i', ec, '-filter_complex', fc, '-map', '[v]', '-map', '0:a?',
                        '-c:v', 'libx264', '-preset', 'slow', '-crf', str(crf), '-pix_fmt', 'yuv420p', '-c:a', 'aac', '-b:a', '192k', '-movflags', '+faststart', dst], check=True)
    return dst


# ---------------------------------------------------------------- 封面
_CF = {}


def _cfont(path, size):
    key = (path, int(size))
    if key not in _CF:
        if path is None: _CF[key] = font(size)
        else:
            try: _CF[key] = ImageFont.truetype(path, int(size), index=2 if path.endswith('NotoSerifCJK-Bold.ttc') or path.endswith('NotoSansCJK-Black.ttc') else 0)
            except Exception: _CF[key] = ImageFont.truetype(path, int(size))
    return _CF[key]


def _as_image(fr):
    if isinstance(fr, Image.Image): return fr.convert('RGB')
    if isinstance(fr, str): return Image.open(fr).convert('RGB')
    a = np.asarray(fr)
    if a.dtype != np.uint8: a = (np.clip(a, 0, 1) * 255).astype(np.uint8)
    return Image.fromarray(a[..., :3])


def _fit(img, W, H, focus=(0.5, 0.5)):
    """等比缩放铺满 W×H，多出来的部分按 focus（0..1，画面里要保住的位置）裁掉。"""
    s = max(W / img.width, H / img.height); im = img.resize((max(W, round(img.width * s)), max(H, round(img.height * s))), Image.LANCZOS)
    x0 = int(np.clip(focus[0] * im.width - W / 2, 0, im.width - W)); y0 = int(np.clip(focus[1] * im.height - H / 2, 0, im.height - H))
    return im.crop((x0, y0, x0 + W, y0 + H))


def _lines(title, fill):
    """标题 -> [[(字, 颜色), ...], ...]。title 可以是带换行的字符串，或每行一个元素的列表；一行也可以是 [(字, 颜色), ...] 分段上色。"""
    rows = title.split('\n') if isinstance(title, str) else list(title)
    return [[(r, fill)] if isinstance(r, str) else [(seg, col or fill) for seg, col in r] for r in rows]


def _block(d, rows, size, font_path, gap):
    ws = [sum(d.textlength(seg, font=_cfont(font_path, size)) for seg, _ in r) for r in rows]
    return ws, size * (1 + gap) * len(rows) - size * gap


def _stroke_width(size, stroke_w):
    return int(round(size * 0.07)) if stroke_w is None else stroke_w


def _draw_title(img, rows, x, y, size, anchor_x, font_path, stroke, stroke_w, outer, shadow, gap):
    d = ImageDraw.Draw(img); ws, _ = _block(d, rows, size, font_path, gap); f = _cfont(font_path, size)
    sw = _stroke_width(size, stroke_w)
    for i, r in enumerate(rows):
        yy = y + i * size * (1 + gap) + size / 2; xx = x - ws[i] / 2 if anchor_x == 'm' else x
        for seg, col in r:
            if shadow:
                sh = Image.new('RGBA', img.size, (0, 0, 0, 0)); ImageDraw.Draw(sh).text((xx + size * 0.05, yy + size * 0.07), seg, font=f, anchor='lm', fill=(0, 0, 0, 190), stroke_width=sw + 4, stroke_fill=(0, 0, 0, 190))
                img.alpha_composite(sh.filter(ImageFilter.GaussianBlur(max(1, size * 0.04))))
            dd = ImageDraw.Draw(img)
            if outer: dd.text((xx, yy), seg, font=f, anchor='lm', fill=tuple(outer), stroke_width=sw + max(4, sw // 2), stroke_fill=tuple(outer))
            dd.text((xx, yy), seg, font=f, anchor='lm', fill=tuple(col), stroke_width=sw, stroke_fill=tuple(stroke))
            xx += dd.textlength(seg, font=f)


def cover(frame, title, out=None, sub=None, frame34=None, focus=(0.5, 0.45), font_path=None, fill=(255, 255, 255), stroke=(20, 20, 20), stroke_w=None,
          outer=None, shadow=True, shade=0.55, shade_col=(0, 0, 0), size=None, sub_size=None, sub_fill=None, gap=0.12, seal_text=None, seal_size=None):
    """封面：传一帧画面（PIL 图 / numpy 数组 / 图片路径）和标题，出 16:9（1920×1080）和 3:4（1080×1440）。
    title：'第一行\n第二行'，或 ['第一行', [('分段', (r,g,b)), ('上色', None)]]（None = 用 fill）。sub：标题下面一行小字。
    16:9 的字放左边、3:4 的字放上面，字底下按 shade（0..1）压暗一片；frame34 可以另给一张竖图，否则从 frame 按 focus 裁。
    字体 font_path（默认同片中字体）、颜色 fill、描边 stroke / stroke_w（默认字号的 7%）、外圈描边 outer、投影 shadow 都是参数。
    seal_text 给了就在角上盖一枚印章。返回 {'16x9': 图, '3x4': 图}；给 out（路径前缀）时另存 out_16x9.png、out_3x4.png。"""
    rows = _lines(title, fill); res = {}
    for key, (W, H) in (('16x9', (1920, 1080)), ('3x4', (1080, 1440))):
        src = _as_image(frame34 if (key == '3x4' and frame34 is not None) else frame)
        base = np.asarray(_fit(src, W, H, focus)).astype(np.float32) / 255
        yy, xx = np.mgrid[0:H, 0:W].astype(np.float32)
        m = np.clip(1 - (xx - 0.06 * W) / (0.5 * W), 0, 1) ** 1.3 if key == '16x9' else np.clip(1 - (yy - 0.2 * H) / (0.2 * H), 0, 1) ** 1.1
        base = base * (1 - shade * m[..., None]) + np.float32(shade_col) / 255 * shade * m[..., None]
        img = Image.fromarray((np.clip(base, 0, 1) * 255).astype(np.uint8)).convert('RGBA'); d = ImageDraw.Draw(img)
        maxw, maxh = (0.52 * W, 0.62 * H) if key == '16x9' else (0.88 * W, 0.3 * H)
        def fits(sz):
            ws, bh = _block(d, rows, sz, font_path, gap)
            sw = _stroke_width(sz, stroke_w); pad = sw + (max(4, sw // 2) if outer else 0)
            ssz = sub_size or max(8, int(sz * 0.36)); sub_ws, _ = _block(d, [[(sub, sub_fill or fill)]], ssz, font_path, gap) if sub else ([], 0)
            ssw = _stroke_width(ssz, None); spad = ssw
            return (max(ws) + 2 * pad <= maxw and (not sub or max(sub_ws) + 2 * spad <= maxw)
                    and bh + 2 * pad + (ssz * 1.6 + 2 * spad if sub else 0) <= maxh)
        sz = size or (220 if key == '16x9' else 180)
        while sz > 8 and not fits(sz): sz = int(sz * 0.94)
        if not fits(sz): raise ValueError('封面标题或副标题过长，无法放入画面')
        ws, bh = _block(d, rows, sz, font_path, gap); ssz = sub_size or max(8, int(sz * 0.36)); sub_h = (ssz * 1.6) if sub else 0
        if key == '16x9': x, y, ax = int(0.05 * W), int((H - bh - sub_h) / 2), 'l'
        else: x, y, ax = W / 2, int(0.06 * H), 'm'
        _draw_title(img, rows, x, y, sz, ax, font_path, stroke, stroke_w, outer, shadow, gap)
        if sub:
            _draw_title(img, [[(sub, sub_fill or fill)]], x if ax == 'l' else W / 2, y + bh + ssz * 0.6, ssz, ax, font_path, stroke, None, None, shadow, gap)
        if seal_text:
            ss = seal_size or (110 if key == '16x9' else 96); st = seal(seal_text, ss)
            img.alpha_composite(st, (44, H - ss - 44) if key == '16x9' else (W - ss - 30, H - ss - 40))
        res[key] = img.convert('RGB')
        if out: res[key].save(f'{out}_{key}.png')
    return res


if __name__ == '__main__':
    import argparse
    if len(sys.argv) > 1 and sys.argv[1] == 'cover':                         # 封面
        ap = argparse.ArgumentParser(prog='python -m mapwar.brand cover'); ap.add_argument('frame'); ap.add_argument('title', help='用 \\n 换行'); ap.add_argument('out', help='输出前缀')
        ap.add_argument('--sub'); ap.add_argument('--font'); ap.add_argument('--fill', default='255,255,255'); ap.add_argument('--stroke', default='20,20,20'); ap.add_argument('--seal')
        ap.add_argument('--shade', type=float, default=0.55); ap.add_argument('--focus', default='0.5,0.45')
        A = ap.parse_args(sys.argv[2:]); rgb = lambda v: tuple(int(x) for x in v.split(','))
        r = cover(A.frame, A.title.replace('\\n', '\n'), A.out, sub=A.sub, font_path=A.font, fill=rgb(A.fill), stroke=rgb(A.stroke), seal_text=A.seal, shade=A.shade, focus=tuple(float(x) for x in A.focus.split(',')))
        print(A.out + '_16x9.png', A.out + '_3x4.png'); sys.exit(0)
    ap = argparse.ArgumentParser(); ap.add_argument('src'); ap.add_argument('dst'); ap.add_argument('name', nargs='?', default='码点小人'); ap.add_argument('line2', nargs='?', default='原创作品')
    ap.add_argument('--corner', action='store_true', help='加右上角 @账号名（默认不加）'); ap.add_argument('--no-corner', action='store_true', help='旧参数，现在默认就不加'); ap.add_argument('--dim', type=int, default=170, help='片尾页压暗程度 0–255'); ap.add_argument('--logo', help='左上角 logo 图片（白底会自动抠图）')
    A = ap.parse_args(); apply(A.src, A.dst, A.name, A.line2, corner=A.corner and not A.no_corner, logo=A.logo, dim=A.dim)
