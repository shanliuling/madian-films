"""mapwar.eggact — 在大地图上让蛋蛋人做小动作：单个蛋蛋兵（和 MapShot 的 army_egg 同一长相）打桩、扛木头、举旗、欢呼，
以及 Q 版角色骑在马上晃、从马上摔下来。都是一帧一帧的画法函数，时间怎么排由片子自己定。

坐标：地图上的东西用 MapShot 的 Sp(lon, lat) -> (x, y, s) 定位，u = 13 * s 时和地图上军队里的蛋蛋兵一样大。
一般在 sc['ground_fx']（画在地面上、按远近自己排序）或 sc['top'] 里调用：

    from mapwar import eggact as EA
    def ground_fx(ms, c, t, Sp, st):
        x, y, s = Sp(107.8, 33.2); u = 13 * s
        EA.stake(c, x - 0.66 * u, y, u, h=EA.stake_h(t, t0=2.0))              # 一根木桩：落下 → 砸两下往下沉
        EA.egg(c, x, y, u, LOOK, face=-1, t=t, act='hammer', k=EA.hammer_k(t, t0=2.0))   # 旁边的兵抡槌
        EA.puff(c, x - 0.66 * u, y, u, (t - 2.2) / 0.3)                      # 砸下去的一小团土烟
"""
import math
import cairo
from .util import ease, eout, cl
from .mapshot import egg_hat
from . import qrig as RG, qhorse
from .qchar import pose

PI = math.pi; TAU = 2 * PI
OL = (0.1, 0.08, 0.08); SKIN = (0.96, 0.84, 0.70)
WOOD, WOOD_D, WOOD_L = (0.62, 0.43, 0.22), (0.36, 0.23, 0.11), (0.80, 0.62, 0.36)


def back(k, o=1.7):
    """带回弹的 0→1（先冲过头再回来），适合东西"弹"出来。"""
    k = cl(k); return 1 + (o + 1) * (k - 1) ** 3 + o * (k - 1) ** 2


def _fs(c, col, lw, a=1.0):
    c.set_source_rgba(*col, a); c.fill_preserve(); c.set_source_rgba(*OL, a); c.set_line_width(lw); c.stroke()


# ---------------------------------------------------------------- 单个蛋蛋兵
def egg(c, x, y, u, look, face=1, t=0.0, act='stand', k=0.0, walk=0.0, a=1.0, squash=0.0, eye='dot', sweat=False):
    """(x, y) 脚底，u 尺度（地图上 13*s）。look 和 sc['egg'] 同一套键：body 衣服色、hat 帽子（'ancient' 'helmet' 'bajiao' 'junmao' 'strawhat'）、
    hatcol、plume、band、flag（旗色，默认衣服色）。
    act: 'stand' | 'walk'（配 walk=1）| 'hammer' 抡木槌（k: 0 举过头顶 → 1 砸到身前）| 'carry' 扛一根木头 | 'flag' 举旗 | 'spear' 拿枪 | 'cheer' 举手欢呼。
    eye: 'dot' | 'happy' | 'x'；squash 0..1 压扁（砸下去那一下）；sweat 冒汗；a 透明度。"""
    lw = max(1.0, u * 0.11); body = look.get('body', (0.5, 0.5, 0.5)); ph = t * 12; walk = max(walk, 1.0 if act == 'walk' else 0.0)
    hatc = look.get('hatcol', tuple(v * 0.8 for v in body)); flagc = look.get('flag', body)
    bob = abs(math.sin(ph)) * u * 0.22 * walk
    c.save(); c.translate(x, y); c.scale(1 + 0.25 * squash, 1 - 0.25 * squash); c.translate(-x, -y)
    c.set_source_rgba(0, 0, 0, 0.22 * a); c.save(); c.translate(x, y + u * 0.15); c.scale(1, 0.32); c.arc(0, 0, u * 0.75, 0, TAU); c.fill(); c.restore()
    sw = math.sin(ph) * u * 0.28 * walk; fy = y - bob
    c.set_line_cap(cairo.LINE_CAP_ROUND); c.set_source_rgba(*OL, a); c.set_line_width(u * 0.26)
    for q in (-1, 1): c.move_to(x + q * u * 0.16, fy - u * 0.5); c.line_to(x + q * u * 0.16 + q * sw, y); c.stroke()
    hx, hy, R = x + face * u * 0.06, fy - u * 1.72, u * 0.56
    hand = (x + face * u * 0.42, fy - u * 0.85)
    if act == 'flag':                                                          # 身后的东西（旗杆、枪）先画
        px = x - face * u * 0.25; top = fy - u * 3.6
        c.set_source_rgba(*WOOD_D, a); c.set_line_width(u * 0.14); c.move_to(px, fy - u * 0.3); c.line_to(px, top); c.stroke()
        fl = math.sin(t * 8) * u * 0.18
        c.move_to(px, top); c.curve_to(px - face * u * 0.6, top - u * 0.2 + fl, px - face * u * 1.0, top + u * 0.25 - fl, px - face * u * 1.6, top + fl)
        c.line_to(px - face * u * 1.5, top + u * 1.0 + fl); c.curve_to(px - face * u * 1.0, top + u * 1.2 - fl, px - face * u * 0.5, top + u * 0.8 + fl, px, top + u * 0.95); c.close_path(); _fs(c, flagc, lw, a)
    if act == 'spear':
        gx = x + face * u * 0.55; c.set_source_rgba(*look.get('shaft', (0.55, 0.38, 0.2)), a); c.set_line_width(u * 0.16); c.move_to(gx, fy - u * 0.3); c.line_to(gx + face * u * 0.15, fy - u * 3.0); c.stroke()
        tx, ty = gx + face * u * 0.17, fy - u * 3.1; c.move_to(tx, ty - u * 0.45); c.line_to(tx - u * 0.13, ty); c.line_to(tx + u * 0.13, ty); c.close_path(); c.set_source_rgba(0.85, 0.87, 0.9, a); c.fill()
        c.arc(tx, ty + u * 0.12, u * 0.13, 0, TAU); c.set_source_rgba(0.9, 0.12, 0.08, a); c.fill()
    c.rectangle(x - u * 0.38, fy - u * 1.2, u * 0.76, u * 0.8); _fs(c, body, lw, a)
    c.arc(hx, hy, R, 0, TAU); _fs(c, look.get('skin', SKIN), lw, a)
    egg_hat(c, hx, hy, R, face, look.get('hat', 'ancient'), hatc, look, a, OL, lw, u)
    c.set_source_rgba(*OL, a)
    if eye == 'happy':
        c.set_line_width(u * 0.09)
        for q in (-1, 1): c.arc(hx + face * 0.28 * R + q * 0.3 * R, hy + 0.2 * R, 0.13 * R, PI, TAU); c.stroke()
    elif eye == 'x':
        c.set_line_width(u * 0.08)
        for q in (-1, 1):
            ex = hx + face * 0.28 * R + q * 0.3 * R; ey = hy + 0.15 * R; d = 0.12 * R
            c.move_to(ex - d, ey - d); c.line_to(ex + d, ey + d); c.move_to(ex - d, ey + d); c.line_to(ex + d, ey - d); c.stroke()
    else:
        for q in (-1, 1): c.arc(hx + face * 0.28 * R + q * 0.3 * R, hy + 0.15 * R, 0.11 * R, 0, TAU); c.fill()
    if sweat:
        sx_, sy_ = hx - face * 0.9 * R, hy - 0.5 * R; c.move_to(sx_, sy_ - 0.3 * R); c.curve_to(sx_ + 0.2 * R, sy_, sx_ + 0.2 * R, sy_ + 0.25 * R, sx_, sy_ + 0.25 * R)
        c.curve_to(sx_ - 0.2 * R, sy_ + 0.25 * R, sx_ - 0.2 * R, sy_, sx_, sy_ - 0.3 * R); _fs(c, (0.6, 0.85, 1.0), lw * 0.7, a)
    if act == 'hammer':                                                         # 木槌：k=0 举过头顶，k=1 砸到身前
        ang = -2.5 + 2.2 * k; L = u * 1.25
        ex_ = hand[0] + face * math.cos(ang) * L; ey_ = hand[1] + math.sin(ang) * L
        c.set_source_rgba(*WOOD_D, a); c.set_line_width(u * 0.15); c.move_to(*hand); c.line_to(ex_, ey_); c.stroke()
        c.save(); c.translate(ex_, ey_); c.rotate(ang * face if face > 0 else PI - ang); c.rectangle(-u * 0.22, -u * 0.36, u * 0.44, u * 0.72); c.restore(); _fs(c, WOOD_L, lw, a)
        c.arc(*hand, u * 0.17, 0, TAU); _fs(c, SKIN, lw * 0.8, a)
    elif act == 'carry':                                                        # 扛一根木头
        c.save(); c.translate(x, fy - u * 1.25); c.rotate(-0.12 * face); c.rectangle(-u * 1.3, -u * 0.18, u * 2.6, u * 0.36); c.restore(); _fs(c, WOOD, lw, a)
        c.arc(x + face * u * 0.4, fy - u * 1.1, u * 0.16, 0, TAU); _fs(c, SKIN, lw * 0.8, a)
    elif act == 'cheer':
        for q in (-1, 1):
            c.set_source_rgba(*body, a); c.set_line_width(u * 0.2); c.move_to(x + q * u * 0.35, fy - u * 1.05); c.line_to(x + q * u * 0.75, fy - u * 1.75); c.stroke()
            c.arc(x + q * u * 0.78, fy - u * 1.82, u * 0.15, 0, TAU); _fs(c, SKIN, lw * 0.8, a)
    elif act in ('flag', 'spear'):
        c.arc(*hand, u * 0.16, 0, TAU); _fs(c, SKIN, lw * 0.8, a)
    c.restore()


def hammer_k(t, t0, hits=(0.2, 0.42)):
    """抡槌的 k（0 举起 → 1 砸下）：从 t0 起，在 t0 + hits 的每个时刻各砸一下。"""
    lt = t - t0; k = 0.0
    for th in hits:
        if lt < th - 0.14: break
        k = ease((lt - (th - 0.14)) / 0.12) if lt < th else max(0.0, 1 - (lt - th) / 0.12)
    return k


def puff(c, x, y, u, k, a=1.0):
    """砸下去 / 摔下去时的一小团土烟，k 0→1 散开（范围外不画）。"""
    if not 0 <= k < 1: return
    for q in (-1, 1):
        c.save(); c.translate(x + q * u * (0.25 + 0.6 * k), y - u * 0.15 * k); c.scale(1, 0.6); c.arc(0, 0, u * (0.18 + 0.2 * k), 0, TAU); c.restore()
        c.set_source_rgba(0.85, 0.78, 0.62, 0.8 * (1 - k) * a); c.fill()


# ---------------------------------------------------------------- 打桩
def stake_h(t, t0, H=1.75, hits=(0.2, 0.42), sink=0.25):
    """t0 时刻落下的一根木桩此刻露出地面的高度（u）：落下（带回弹）→ 每砸一下往下沉 sink。还没出现时返回 -1。"""
    if t < t0: return -1.0
    h = H + sink * len(hits)
    for th in hits:
        if t >= t0 + th: h -= sink * eout((t - t0 - th) / 0.08)
    return h * min(1.0, back((t - t0) / 0.16, 1.2))


def stake(c, x, y, u, h, a=1.0, col=WOOD, light=WOOD_L):
    """一根削尖的木桩，(x, y) 是桩脚，h 露出地面的高度（u）。h<=0 不画。连成栅栏时在两根桩之间画横木即可。"""
    if h <= 0: return
    w = u * 0.26
    c.move_to(x - w / 2, y); c.line_to(x - w / 2, y - h * u); c.line_to(x, y - h * u - w * 0.9); c.line_to(x + w / 2, y - h * u); c.line_to(x + w / 2, y); c.close_path()
    g = cairo.LinearGradient(x - w / 2, 0, x + w / 2, 0); g.add_color_stop_rgba(0, *light, a); g.add_color_stop_rgba(1, *col, a); c.set_source(g); c.fill_preserve()
    c.set_source_rgba(*OL, a); c.set_line_width(max(1, u * 0.08)); c.stroke()


def rail(c, p0, p1, u, heights=(0.55, 1.15), a=1.0):
    """两根桩之间钉横木：p0、p1 是两根桩脚。"""
    for hh in heights:
        for w_, col in ((u * 0.2, OL), (u * 0.11, WOOD_D)):
            c.move_to(p0[0], p0[1] - hh * u); c.line_to(p1[0], p1[1] - hh * u); c.set_source_rgba(*col, a); c.set_line_width(w_); c.stroke()


# ---------------------------------------------------------------- 骑马晃 / 摔下来（Q 版角色，叠在地图上）
def ride(c, x, ground, h, spec, t, face=1, wobble=1.0, fall=0.0, since_land=-1.0, hk=1.08, gait='walk',
         hcol=(0.55, 0.36, 0.20), sheen=(0.78, 0.6, 0.42), cloth=None, mane=(0.18, 0.1, 0.05), expr=None):
    """不会骑马的人骑在马上：wobble 0..1 晃的幅度（会抱着马鬃左摇右晃）；fall 0→1 从马屁股后面滑下去，=1 坐在地上冒金星。
    (x, ground) 马蹄底；h 人的身高（同 qchar.Q）；since_land：落地后的秒数（≥0 时在落点冒一团土烟）。
    expr 覆盖骑在马上时的表情（默认：睁大眼、皱眉、冒汗）。返回鞍点。"""
    S = h / 1.05
    sx, sy = qhorse.horse(c, x, ground, hk * S, hcol, face, t, gait, 0.0, cloth=cloth or (0.6, 0.15, 0.1), sheen=sheen, mane=mane)
    if fall <= 0:
        wob = 0.22 * wobble * math.sin(t * 9.0)
        E = dict(eye='dot2', brow='worried', mouth='wavy' if int(t * 8) % 2 else 'o', fx=('sweat',)); E.update(expr or {})
        P = pose('stand', t, ride=True, hf=1.35, kf=0.25, flags=False, lean=0.15 + 0.3 * wobble, hd=0.1, sf=1.55, ef=0.55, sb=1.35, eb=0.5, rot=wob, **E)
        P['x'] = sx; P['y'] = sy; P['f'] = face; RG.draw(c, P, S, spec, t)
        return sx, sy
    k = min(1.0, fall)
    px = sx - face * S * 1.1 * k - face * S * 0.25 * math.sin(PI * k); py = sy + (ground - 0.3 * S - sy) * k * k - S * 0.35 * math.sin(PI * k)
    if k < 1:
        P = pose('stand', t, ride=True, hf=1.35 + 0.3 * k, kf=0.25, flags=False, lean=0.45 - 0.9 * k, sf=2.4 * k + 1.55 * (1 - k), ef=0.6, sb=2.6 * k, eb=0.4,
                 rot=-1.1 * k, eye='shock', brow='worried', mouth='o', fx=('sweat',))
    else:
        P = pose('stand', t, ride=True, hf=1.45, kf=0.15, flags=False, lean=-0.15, sf=0.9, ef=1.0, sb=-0.4, eb=0.3, rot=0.0, eye='dizzy', brow='worried', mouth='wavy', fx=('stars',))
    P['x'] = px; P['y'] = py; P['f'] = face; RG.draw(c, P, S, spec, t)
    if k >= 1 and since_land >= 0: puff(c, px, ground - 0.02 * S, S * 0.32, since_land / 0.4)
    return sx, sy
