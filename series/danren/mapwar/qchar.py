"""用 rig.py 画精致 Q 版人物的简便接口：脚底坐标 + 总高 + 常用姿势；bust() 画正面半身 + 手势。"""
import math
from . import qrig as RG, qhorse
PI = math.pi; TAU = 2 * PI
STAND = dict(lean=0.05, hd=0.0, sf=0.5, ef=1.9, sb=-0.25, eb=0.15, hf=0.15, kf=0.02, hb=-0.15, kb=-0.05, w=PI - 0.12, sq=0.0, rot=0.0)
POSES = {
    'stand': {},
    'idle': dict(sf=0.25, ef=0.5, sb=-0.15, eb=0.1, w=1.0),
    'fold': dict(sf=0.25, ef=1.25, sb=-0.1, eb=0.7, w=1.3),
    'cheer': dict(sf=1.7, ef=2.2, sb=-1.7, eb=-2.2, w=2.4, lean=-0.05, hd=-0.12),
    'point': dict(sf=1.6, ef=1.6, sb=-0.2, eb=0.2, w=1.6),
    'kneel': dict(hf=1.45, kf=0.0, hb=0.25, kb=-1.45, lean=0.35, hd=0.25, sf=0.5, ef=0.6, sb=0.3, eb=0.5, w=0.7),
}


def pose(name, t=0.0, **kw):
    P = dict(STAND); P.update(POSES.get(name, {}))
    if name in ('run', 'walk'):
        a, sp = (0.75, 11) if name == 'run' else (0.35, 6); s = math.sin(t * sp)
        P.update(hf=a * s + 0.1, kf=a * s - 0.5 * max(0, -s) * (2 if name == 'run' else 1) + 0.05, hb=-a * s + 0.1, kb=-a * s - 0.5 * max(0, s) * (2 if name == 'run' else 1) + 0.05,
                 sf=-0.8 * a * s + 0.4, ef=-0.8 * a * s + 1.4, sb=0.8 * a * s - 0.2, eb=0.8 * a * s + 0.6, lean=0.25 if name == 'run' else 0.08, bob=abs(s))
    P.update(kw); return P


def Q(c, x, feet, h, spec, face=1, name='stand', t=0.0, **kw):
    """(x, feet) 脚底；h ≈ 总高（不含帽饰）。"""
    S = h / 1.05; P = pose(name, t, **kw); P['x'] = x; P['f'] = face
    drop = 0.15 * S if name == 'kneel' else 0.3 * S
    P['y'] = feet - drop - (0.04 * S * P.pop('bob', 0) if name == 'run' else 0) + kw.get('dy', 0)
    P.pop('dy', None)
    return RG.draw(c, P, S, spec, t), P, S


def rider(c, x, ground, h, spec, face=1, t=0.0, gait='stand', rear=0.0, hcol=(0.16, 0.17, 0.22), sheen=(0.45, 0.5, 0.62), hk=1.3, **kw):
    S = h / 1.05; sx, sy = qhorse.horse(c, x, ground, hk * S, hcol, face, t, gait, rear, sheen=sheen)
    P = pose('stand', t, ride=True, hf=1.35, kf=0.25, flags=False, rot=-rear * 0.2 * face); P.update(kw); P['x'] = sx; P['y'] = sy; P['f'] = face
    RG.draw(c, P, S, spec, t)


# ================================================================ 正面半身 + 手势
# 手的位置以头半径 R 为单位、相对头中心；下标 0 = 画面左手，1 = 画面右手（side=-1 时左右镜像）。
GESTURES = {
    'rest': dict(hands=((-0.95, 2.35), (0.95, 2.35))),                                                             # 手放身前
    'fold': dict(hands=((-0.28, 2.25), (0.28, 2.25))),                                                             # 两手拢在身前
    'chin': dict(hands=((-0.15, 2.35), (0.42, 1.32)), over=(False, True)),                                         # 托腮
    'finger_up': dict(hands=((-0.15, 2.35), (1.05, 0.25)), shapes=('fist', ('point', -PI / 2 - 0.25)), over=(False, True)),   # 竖起一根手指
    'point': dict(hands=((-0.95, 2.35), (2.0, 1.25)), shapes=('fist', ('point', -0.15)), over=(False, True)),       # 指向一边（aim 改方向）
    'thumb_back': dict(hands=((-1.25, 2.7), (1.85, 0.55)), shapes=('fist', ('thumb', -0.9)), over=(False, True)),  # 拇指往肩后一指
    'look_hands': dict(hands=((-0.62, 1.62), (0.62, 1.62)), shapes=('open', 'open')),                             # 两手摊在面前（配 eye='look_down' 就是低头看手）
}


def _mirror_shape(s):
    return s if isinstance(s, str) else (s[0], PI - s[1])


def bust(c, x, y, R, spec, t=0.0, gesture='rest', side=1, k=1.0, aim=None, hands=None, shapes=None, over=None, bottom=None, **expr):
    """正面半身：(x, y) 头中心，R 头半径。gesture 见 GESTURES；side=1 用画面右手做手势，-1 用左手；
    k 0..1 从 'rest' 过渡到这个手势（做动画）；aim 只对 'point' 有效：手指方向（0 = 水平朝外，负 = 往上，弧度）。
    hands / shapes / over 直接覆盖预设；表情照常给 eye / brow / mouth / fx / tilt，以及 look / lid / eye_k。返回两只手的屏幕坐标。"""
    g = GESTURES[gesture]; r0 = GESTURES['rest']['hands']
    hs = list(g['hands']); sh = list(g.get('shapes', ('fist', 'fist'))); ov = list(g.get('over', (False, False)))
    if gesture == 'point' and aim is not None:
        hs[1] = (1.08 + 0.98 * math.cos(aim), 1.02 + 0.98 * math.sin(aim)); sh[1] = ('point', aim)
    hs = [(r0[i][0] + (hs[i][0] - r0[i][0]) * k, r0[i][1] + (hs[i][1] - r0[i][1]) * k) for i in (0, 1)]
    if k < 0.5: sh, ov = ['fist', 'fist'], [False, False]
    if side < 0: hs = [(-hs[1][0], hs[1][1]), (-hs[0][0], hs[0][1])]; sh = [_mirror_shape(sh[1]), _mirror_shape(sh[0])]; ov = [ov[1], ov[0]]
    return RG.front_body(c, x, y, R, spec, expr, t, hands=hands or hs, shapes=shapes or sh, over=over or ov, bottom=bottom)
