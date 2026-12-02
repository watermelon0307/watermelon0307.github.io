"""蒸汽夢境 Vapor Dream · 建築（第二輪）：虹彩玻璃拱廊亭——後牆是玻璃拱廊（鉻色圓柱＋珍珠柱頭、扇形窗櫺），右側一扇圓拱玻璃門；
深靛紫牆面與鏡面嵌板、霓虹簷線與壁燈，左牆兩扇拱窗中間掛霓虹日落招牌，右牆是玻璃鰭片牆；
地板是漂浮的深靛鏡面平台（霓虹底光、鉻色裙邊），後牆中央拱窗前是一座錯層的「懸浮圓台」（玫瑰石檯面、鉻邊、霓虹底光、一階踏階），
圓台兩側立著圓弧的虹彩玻璃隔屏，上方懸著鉻環吊燈；右側是主角的兩層圓台。一整組蒸汽波擺設（大理石胸像、棕櫚、鉻球盤、拱形立燈、玻璃花槽…）。
跑法：$BPY tools/blender/space/vapor/arch.py [鍵…] → assets/models/space/vapor/shell_*.glb、floor.glb、rug.glb、deco.glb"""
import sys, os, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from archkit import *

OUT = out_dir('vapor')
PL, DEEP, CH, GL, PEARL, NEON, NEON2, MIR = 'lacquer_wall', 'lacquer_indigo', 'chrome', 'opticalGlass_irid', 'pearl', 'emissive_pink', 'emissive_cyan', 'marble_pearl'
DECK = 'marble_deck'                      # 懸浮圓台的檯面（玫瑰色拋光石）
DCX, DCZ, DR, DH = 0.0, -1.75, 1.85, 0.2  # 圓台：圓心（世界 x, z）、半徑、高度；網頁端 space-room-vapor.js 的 levelAt 用同一組數字
CPROF = [(0.0, -0.045), (0.022, -0.055), (0.045, -0.035), (0.05, 0.0), (0.045, 0.035), (0.022, 0.055), (0.0, 0.045)]
FP = [(0.0, -0.03), (0.016, -0.04), (0.032, -0.02), (0.032, 0.02), (0.016, 0.04), (0.0, 0.03)]


def neon(x0, x1, y, z, mat=NEON, r=0.011):
    return tube('neon', [(x0, y, z), (x1, y, z)], r, mat, res=6, bres=2, kind='POLY')


def neon_poly(pts, mat=NEON, r=0.011, y=IN - 0.05):
    return tube('neon', [(x, y, z) for x, z in pts], r, mat, res=6, bres=2, kind='POLY')


def chrome_column(x, z1, r=0.15, y=IN - 0.2):
    """鉻色溝槽圓柱：珍珠方基座、鉻柱身、珍珠柱頭（兩層圓盤＋渦形）。"""
    ps = [bx('plinth', r * 2.6, r * 2.6, 0.2, x, y, 0.1, PEARL, bev=0.015, uv=None),
          bx('plinth2', r * 2.2, r * 2.2, 0.06, x, y, 0.23, CH, bev=0.01, uv=None),
          column('shaft', x, y, 0.26, z1 - 0.22, r, CH, flutes=12, ridge=0.05, seg=28)]
    cap = lat('cap', [(0.0, z1 - 0.22), (r * 1.1, z1 - 0.22), (r * 1.35, z1 - 0.16), (r * 1.7, z1 - 0.1), (r * 1.7, z1 - 0.06), (0.0, z1 - 0.06)], PEARL, seg=28, uv=None, sub=0)
    B.move(cap, loc=(x, y, 0))
    ps += [cap, bx('abacus', r * 3.6, r * 3.6, 0.06, x, y, z1 - 0.03, PEARL, bev=0.01, uv=None), bx('ab2', r * 3.0, r * 3.0, 0.03, x, y, z1 - 0.075, CH, bev=0.006, uv=None)]
    for k in range(8):
        a = TAU * k / 8
        ps.append(B.uvsphere('vol', r * 0.2, (x + math.cos(a) * r * 1.45, y + math.sin(a) * r * 1.45, z1 - 0.13), 6, 4, PEARL))
    return ps


def orb_sconce(x, z, y=IN):
    """珍珠光球壁燈：鉻色托架＋發光球。"""
    ps = [bx('plate', 0.08, 0.025, 0.22, x, y - 0.012, z, CH, bev=0.008, uv=None),
          tube('arm', [(x, y - 0.02, z), (x, y - 0.12, z + 0.02), (x, y - 0.2, z + 0.1)], 0.012, CH, res=8),
          B.uvsphere('orb', 0.075, (x, y - 0.22, z + 0.16), 14, 10, NEON),
          lat('cup', [(0.0, 0.0), (0.06, 0.0), (0.09, 0.05), (0.0, 0.05)], CH, seg=14, uv=None, sub=0)]
    B.move(ps[3], loc=(x, y - 0.22, z + 0.07))
    return ps


def mirror_panel(cx, w, z0, z1):
    """護牆的鏡面嵌板（深靛底＋鉻細框）。"""
    ps = [rbox('mp', (w, 0.03, z1 - z0), (cx, IN - 0.015, (z0 + z1) / 2), DEEP, bev=0.008, uv=0.6)]
    for (sx, sz, x, z) in ((w + 0.02, 0.014, cx, z0), (w + 0.02, 0.014, cx, z1), (0.014, z1 - z0, cx - w / 2, (z0 + z1) / 2), (0.014, z1 - z0, cx + w / 2, (z0 + z1) / 2)):
        ps.append(bx('mf', sx, 0.022, sz, x, IN - 0.03, z, CH, bev=0.003, uv=None))
    return ps


def fan_bars(cx, w, spring, rise, bars=5, mat=CH):
    """扇形窗櫺：由起拱中心放射到拱緣。"""
    ps = []
    h = w / 2
    for k in range(1, bars + 1):
        a = math.pi * k / (bars + 1)
        ps.append(seg_beam('fb', (cx, 0, spring), (cx + h * math.cos(a), 0, spring + rise * math.sin(a)), 0.026, 0.04, mat, bev=0.004, uv=None))
    ps.append(bx('tr', w, 0.045, 0.034, cx, 0, spring, mat, bev=0.005, uv=None))
    return ps


def arcade(w, name, bays, door=None, extra=None, plinth=True, cols=(), fins=(), cornice=True):
    """玻璃拱廊牆：bays＝[(cx, width, base, spring, rise)]；door＝(外形, 門中心, 鉸鏈 x)。"""
    cuts = [rarch(cx, bw, b0, sp, rs) for (cx, bw, b0, sp, rs) in bays]
    allc = cuts + ([door[0]] if door else [])
    body = wall_body(w, allc, PL, uv=0.9)
    parts = [body]
    for oc, (cx, bw, b0, sp, rs) in zip(cuts, bays):
        parts.append(frame(oc, CPROF, CH, y=IN + 0.012))
        parts += fan_bars(cx, bw, sp, rs, 5 if bw > 1.5 else 3)
        parts.append(bx('mv', 0.034, 0.045, sp - b0, cx, 0, (b0 + sp) / 2, CH, bev=0.005, uv=None))
        parts.append(bx('sill', bw + 0.3, 0.26, 0.05, cx, IN - 0.1, b0 - 0.02, CH, bev=0.01, uv=None))
        parts.append(bx('sill2', bw + 0.2, 0.2, 0.05, cx, IN - 0.09, b0 - 0.065, PEARL, bev=0.01, uv=None))
        if plinth and b0 > 0.4:
            parts += mirror_panel(cx, bw - 0.1, 0.22, b0 - 0.15)
    if door:
        parts.append(frame(door[0], CPROF, CH, y=IN + 0.012))
    # 踢腳與霓虹底線
    parts.append(bx('skirt', w - 0.02, 0.1, 0.18, 0, IN - 0.05, 0.09, CH, bev=0.012, uv=None))
    parts.append(neon(-w / 2 + 0.08, w / 2 - 0.08, IN - 0.1, 0.2, NEON2, 0.008))
    # 簷口：鉻色冠線＋珍珠簷＋霓虹簷線
    if cornice:
        parts.append(bx('cor1', w, 0.24, 0.07, 0, IN - 0.1, H - 0.035, CH, bev=0.014, uv=None))
        parts.append(bx('cor2', w - 0.04, 0.16, 0.12, 0, IN - 0.07, H - 0.13, PEARL, bev=0.015, uv=None))
        parts.append(neon(-w / 2 + 0.1, w / 2 - 0.1, IN - 0.17, H - 0.19, NEON, 0.012))
        parts.append(dentils('dn', -w / 2 + 0.06, w / 2 - 0.06, IN - 0.12, H - 0.23, CH, 0.14, 0.05, 0.05, 0.04))
    for x in cols:
        parts += chrome_column(x, H - 0.28)
    for x in fins:
        parts.append(rbox('fin', (0.03, 0.46, 2.55), (x, IN - 0.23, 0.55 + 1.275), 'frostedGlass_lilac', bev=0.006, uv=None))
        parts.append(bx('fcap', 0.07, 0.5, 0.05, x, IN - 0.23, 3.1, CH, bev=0.008, uv=None))
        parts.append(bx('fbase', 0.07, 0.5, 0.05, x, IN - 0.23, 0.52, CH, bev=0.008, uv=None))
    for e in (extra() if extra else []):
        parts += e if isinstance(e, list) else [e]
    wall = mk(parts, 'SM_' + name, angle=38)
    objs = [wall]
    gl = [B.extrude_outline('g%d' % i, oc, 0.02, GL) for i, oc in enumerate(cuts)]
    if gl:
        g = B.join(gl, 'SM_%s_glass' % name)
        B.shade(g, 180)
        objs.append(g)
    return objs


def sunset_sign(cx, cz, r=0.46):
    """霓虹日落：半圓太陽由粉到橘的橫條（越往下越細）＋三道水平線。"""
    ps = []
    bands = [(0.0, 0.16), (0.2, 0.34), (0.38, 0.48), (0.52, 0.6), (0.64, 0.7), (0.74, 0.79), (0.83, 0.87), (0.91, 0.94)]
    for (a, b) in bands:
        za, zb = r * a, r * b
        pts = []
        n = 16
        for i in range(n + 1):
            t = i / n
            x = -math.sqrt(max(0.0, r * r - zb * zb)) + 2 * math.sqrt(max(0.0, r * r - zb * zb)) * t
            pts.append((x, zb))
        for i in range(n, -1, -1):
            t = i / n
            x = -math.sqrt(max(0.0, r * r - za * za)) + 2 * math.sqrt(max(0.0, r * r - za * za)) * t
            pts.append((x, za))
        # 上緣在前（逆時針需要：底邊向右、頂邊向左）
        pts = [(x, z) for x, z in pts]
        bot = [(-math.sqrt(max(0.0, r * r - za * za)) + 2 * math.sqrt(max(0.0, r * r - za * za)) * i / n, za) for i in range(n + 1)]
        top = [(-math.sqrt(max(0.0, r * r - zb * zb)) + 2 * math.sqrt(max(0.0, r * r - zb * zb)) * i / n, zb) for i in range(n, -1, -1)]
        o = B.extrude_outline('sun', [(cx + x, cz + z) for x, z in bot + top], 0.025, NEON if a < 0.5 else 'emissive_warm')
        B.move(o, loc=(0, IN - 0.03, 0))
        ps.append(o)
    for k, ww in enumerate((1.5, 1.1, 0.7)):
        ps.append(neon(cx - ww / 2, cx + ww / 2, IN - 0.04, cz - 0.07 - k * 0.07, NEON2, 0.007))
    ps.append(bx('sunback', r * 2.5, 0.02, r * 1.35, cx, IN - 0.012, cz + r * 0.3, DEEP, bev=0.01, uv=None))
    return ps


def neon_sign(cx, cz):
    """霓虹環＋三角（發光）。"""
    ring = ring3d('ring', [(0.27, -0.012), (0.3, -0.012), (0.3, 0.012), (0.27, 0.012)], 36, NEON)
    B.move(ring, loc=(cx, IN - 0.05, cz), rot_deg=(90, 0, 0))
    tri = neon_poly([(cx, cz + 0.2), (cx - 0.18, cz - 0.12), (cx + 0.18, cz - 0.12), (cx, cz + 0.2)], NEON2, 0.012)
    return [ring, tri, bx('back', 0.72, 0.02, 0.72, cx, IN - 0.012, cz, DEEP, bev=0.01, uv=None)]


def door_glass(oc, cx, hx):
    """玻璃門（原點在鉸鏈）：鉻色邊框＋虹彩玻璃＋垂直鉻把手。"""
    leaf = B.extrude_outline('leaf', [(cx + (x - cx) * 0.93, z) for x, z in oc], 0.04, GL)
    B.move(leaf, loc=(0, IN + 0.04, 0.0))
    fr = frame([(cx + (x - cx) * 0.93, z) for x, z in oc], CPROF, CH, y=IN + 0.04)
    parts = [leaf, fr, bx('midbar', 0.03, 0.05, 2.0, cx, IN + 0.04, 1.0, CH, bev=0.004, uv=None), bx('tr', 0.9, 0.05, 0.03, cx, IN + 0.04, 1.55, CH, bev=0.004, uv=None)]
    hdl = cyl('hdl', 0.016, 0.5, (cx - 0.36, IN - 0.02, 0.8), CH, 12, uv=None)
    parts += [hdl, B.uvsphere('knob', 0.03, (cx - 0.36, IN - 0.02, 0.8), 10, 8, CH), B.uvsphere('knob', 0.03, (cx - 0.36, IN - 0.02, 1.3), 10, 8, CH)]
    lf = mk(parts, 'SM_WallC_door', angle=35)
    pivot(lf, (hx, 0, 0))
    return lf


def build_back():          # 中央大拱窗（圓台與沙發在它前面）＋左拱窗；右側是圓拱玻璃門
    dc = 2.6
    door = ([(x + dc, z) for x, z in arch_round(1.1, -0.05, 1.5, 0.62, 18)], dc, dc + 0.55)
    bays = [(-2.55, 1.7, 0.62, 2.0, 0.8), (0.0, 2.3, 0.62, 2.15, 0.95)]

    def extra():
        e = []
        e += orb_sconce(-3.65, 2.3) + orb_sconce(3.62, 2.3)
        e += neon_poly([(dc - 0.72, 0.0), (dc - 0.72, 1.5)] + [(dc + 0.72 * math.cos(math.pi - math.pi * i / 14), 1.5 + 0.8 * math.sin(math.pi * i / 14)) for i in range(15)] + [(dc + 0.72, 1.5), (dc + 0.72, 0.0)], NEON, 0.012, y=IN - 0.03),    # 門框外一圈霓虹
        return e
    objs = arcade(7.6, 'WallBack', bays, door=door, cols=(-1.425, 1.425), extra=extra)
    return objs + [door_glass(door[0], dc, dc + 0.55)], dict(max_tris=60000, closed=False, view=(0.2, -1.8, 0.5))


def build_left():          # local x = -world z；兩扇拱窗（world z = -1.9、+1.9），中間掛霓虹日落（下面是電視）
    bays = [(1.9, 1.5, 0.62, 2.0, 0.7), (-1.9, 1.5, 0.62, 2.0, 0.7)]

    def extra():
        e = []
        e += sunset_sign(0.0, 2.05, 0.46)
        e += orb_sconce(0.95, 2.3) + orb_sconce(-0.95, 2.3)
        return e
    objs = arcade(6.24, 'WallLeft', bays, extra=extra, cols=())
    return objs + sockets(center=(0, 0, 1.6)), dict(max_tris=60000, closed=False, view=(0.2, -1.8, 0.5))


def build_right():
    bays = [(-1.9, 1.5, 0.62, 2.1, 0.7), (0.0, 1.5, 0.62, 2.1, 0.7), (1.9, 1.5, 0.62, 2.1, 0.7)]
    return arcade(6.24, 'WallRight', bays, fins=(-0.95, 0.95, -2.85, 2.85), cols=()), dict(max_tris=60000, closed=False)


def build_front():
    bays = [(-2.55, 1.7, 0.62, 2.0, 0.8), (0.0, 2.3, 0.62, 2.15, 0.95), (2.55, 1.7, 0.62, 2.0, 0.8)]
    return arcade(7.6, 'WallFront', bays, cols=(-1.425, 1.425)), dict(max_tris=60000, closed=False)


def disc_outline(r, n=72, ymax=2.985):
    """圓台外形（Blender XY，逆時針）：圓心在 (DCX, -DCZ)、半徑 r，後面被牆切掉（y ≤ ymax）。"""
    cx, cy = DCX, -DCZ
    a0 = math.asin(min(1.0, (ymax - cy) / r))
    pts = []
    for i in range(n + 1):
        a = (math.pi - a0) + (2 * a0 + math.pi) * i / n
        pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts


def arc_pts(r, z, a0, a1, n=24, cx=DCX, cy=-DCZ):
    """圓台圓心為中心的一段弧（Blender 座標；角度從 +x 往 -y＝世界 +z 量，度）。"""
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy - r * math.sin(math.radians(a0 + (a1 - a0) * i / n)), z) for i in range(n + 1)]


def build_floor():
    """漂浮的鏡面平台：深靛厚板＋鉻裙邊＋霓虹底光；地板面是深靛鏡面磚（貼圖）。後牆中央是錯層的懸浮圓台（一階踏階＋玫瑰石檯面＋鉻邊＋霓虹底光），右側是主角的兩層圓台。"""
    W, D, TH = 7.64, 6.24, 0.42
    slab = rbox('slab', (W + 0.3, D + 0.3, TH), (0, 0, -TH / 2 - 0.05), DEEP, bev=0.05, seg=2, uv=None)
    skirt = rbox('skirt', (W + 0.38, D + 0.38, 0.08), (0, 0, -0.04), CH, bev=0.02, uv=None)
    under = rbox('under', (W - 0.5, D - 0.5, 0.22), (0, 0, -TH - 0.11), CH, bev=0.04, uv=None)
    top = rbox('top', (W, D, 0.04), (0, 0, -0.016), MIR, bev=0.008, uv=1.0)
    parts = [slab, skirt, under, top]
    nz = -0.26
    for (sx, sy, x, y) in ((W + 0.34, 0.018, 0, (D + 0.3) / 2 + 0.008), (W + 0.34, 0.018, 0, -(D + 0.3) / 2 - 0.008), (0.018, D + 0.34, (W + 0.3) / 2 + 0.008, 0), (0.018, D + 0.34, -(W + 0.3) / 2 - 0.008, 0)):
        parts.append(rbox('nb', (sx, sy, 0.02), (x, y, nz), NEON, bev=0.0, uv=None))
        parts.append(rbox('nb2', (sx, sy, 0.02), (x, y, nz - 0.1), NEON2, bev=0.0, uv=None))
    z0 = 0.0075
    for ins, mat, th in ((0.2, CH, 0.014), (0.34, NEON, 0.012), (0.46, CH, 0.008)):     # 周邊鉻線＋霓虹線
        for (sx, sy, x, y) in ((W - 2 * ins, th, 0, D / 2 - ins), (W - 2 * ins, th, 0, -D / 2 + ins), (th, D - 2 * ins, W / 2 - ins, 0), (th, D - 2 * ins, -W / 2 + ins, 0)):
            if y > 2.0 and abs(x) < 2.2 and sx > 1:        # 後牆那一道在圓台底下，分成左右兩段
                for sg in (-1, 1):
                    seg_l = (W / 2 - ins) - 2.12
                    parts.append(rbox('ln', (seg_l, sy, 0.008), (sg * (2.12 + seg_l / 2), y, z0 + 0.002), mat, bev=0.0, uv=None))
            else:
                parts.append(rbox('ln', (sx, sy, 0.008), (x, y, z0 + 0.002), mat, bev=0.0, uv=None))
    # —— 懸浮圓台（錯層）：踏階 → 檯身 → 檯面 —— //
    step = B.extrude_outline('step', disc_outline(DR + 0.22), DH / 2, DEEP, axis='Z')
    B.bevel(step, 0.012, 2)
    body = B.extrude_outline('deck', disc_outline(DR), DH - 0.006, PEARL, axis='Z')
    B.bevel(body, 0.012, 2)
    cap = B.extrude_outline('cap', disc_outline(DR - 0.035), 0.008, DECK, axis='Z')
    B.move(cap, loc=(0, 0, DH - 0.006))
    B.uv_box(cap, 1.2)
    parts += [step, body, cap]
    a_end = math.degrees(math.asin((2.985 + DCZ) / (DR + 0.0)))            # 弧線在牆邊結束的角度
    for (r, z, mat, rad) in ((DR + 0.005, DH - 0.004, CH, 0.014), (DR + 0.012, DH * 0.62, NEON, 0.012), (DR + 0.225, DH / 2 - 0.004, CH, 0.01), (DR + 0.232, 0.03, NEON2, 0.01), (DR - 0.16, DH + 0.004, CH, 0.006)):
        ae = math.degrees(math.asin(min(1.0, (2.985 + DCZ) / r)))
        parts.append(tube('ring', arc_pts(r, z, -ae, 180 + ae, 72), rad, mat, res=4, bres=2, kind='POLY'))
    # —— 主角圓台（右）：兩層，鉻邊＋發光環 —— //
    hx, hy = 2.8, -0.2
    for (r, h, mat) in ((1.28, 0.05, PEARL), (1.12, 0.075, DEEP)):
        d = lat('dais', [(0.0, 0.0), (r, 0.0), (r, h * 0.7), (r - 0.03, h), (0.0, h)], mat, seg=72, uv=None, sub=0)
        B.move(d, loc=(hx, hy, 0))
        parts.append(d)
    for (r0, r1, mat, zz) in ((1.27, 1.31, CH, 0.025), (1.0, 1.03, NEON, 0.0765), (0.6, 0.62, CH, 0.0765)):
        rg = ring3d('rg', [(r0, zz - 0.012), (r1, zz - 0.012), (r1, zz + 0.012), (r0, zz + 0.012)], 72, mat)
        B.move(rg, loc=(hx, hy, 0))
        parts.append(rg)
    f = mk(parts, 'SM_Floor', angle=35)
    return [f], dict(max_tris=24000, closed=False, view=(0.8, -1.4, 0.8))


def build_rug():
    """圓形全像地毯（原點在圓心，放在圓台上）：虹彩漸層圈＋鉻色滾邊；花紋是 art_rug_vapor 貼圖（網頁端畫）。"""
    R = 1.12
    r = lat('rug', [(0.0, 0.0), (R, 0.0), (R, 0.012), (0.0, 0.012)], 'art_rug_vapor', seg=72, uv=None, sub=0)
    B.uv_fit(r, axis='Z')
    ed = ring3d('edge', [(R - 0.015, 0.0), (R + 0.02, 0.0), (R + 0.022, 0.008), (R + 0.012, 0.018), (R - 0.015, 0.018)], 72, CH)
    m = mk([r], 'SM_Rug', angle=60)
    e = mk([ed], 'SM_RugEdge', angle=60)
    return [m, e], dict(max_tris=9000, closed=False)


def build_deco():
    """靜態擺設（座標寫成世界 x, z；最後整批翻成 Blender 的 y）：圓台兩側的圓弧虹彩玻璃隔屏、鉻環吊燈、拱形立燈與圓凳（圓台上），
    大理石胸像、棕櫚、鉻球盤、方塊堆、斷柱、蒲葦花瓶、光球立燈、玻璃花槽、書堆、靠墊與散落的玻璃珠。"""
    ps = []
    rnd = random.Random(11)

    def up(objs, dz):
        for o in objs:
            B.move(o, loc=(0, 0, dz))
        return objs

    def bust(x, z):
        ped = lat('ped', [(0.0, 0.0), (0.2, 0.0), (0.2, 0.05), (0.15, 0.08), (0.13, 0.12), (0.13, 0.82), (0.17, 0.86), (0.2, 0.9), (0.2, 0.95), (0.0, 0.95)], 'marble_white', seg=24, uv=0.7, sub=1)
        B.move(ped, loc=(x, z, 0))
        ring = ring3d('pr', [(0.15, 0.32), (0.172, 0.32), (0.172, 0.34), (0.15, 0.34)], 24, CH)
        B.move(ring, loc=(x, z, 0))
        sh = lat('sh', [(0.0, 0.0), (0.19, 0.02), (0.2, 0.1), (0.12, 0.2), (0.07, 0.27), (0.0, 0.28)], 'marble_white', seg=24, uv=0.5, sub=1)
        B.move(sh, loc=(x, z, 0.95))
        head = B.uvsphere('head', 1.0, (0, 0, 0), 20, 14, 'marble_white')
        B.move(head, scale=(0.09, 0.105, 0.125), loc=(x, z, 1.34))
        nose = rbox('nose', (0.026, 0.06, 0.05), (x, z + 0.1, 1.33), 'marble_white', bev=0.01, uv=None)
        brow = rbox('brow', (0.12, 0.03, 0.02), (x, z + 0.085, 1.385), 'marble_white', bev=0.006, uv=None)
        out = [ped, ring, sh, head, nose, brow]
        for k in range(11):
            a = math.pi * (0.1 + 0.8 * k / 10)
            c = B.uvsphere('curl', 0.04, (x + math.cos(a) * 0.1, z - math.sin(a) * 0.09 - 0.02, 1.43 + (k % 2) * 0.02), 8, 6, 'marble_white')
            out.append(c)
        return out

    def palm(x, z, h=1.15, n=9, pot='ceramic_pink'):
        o = []
        pt = lat('pot', [(0.0, 0.0), (0.16, 0.0), (0.21, 0.28), (0.23, 0.32), (0.2, 0.34), (0.0, 0.34)], pot, seg=24, uv=None, sub=1)
        B.move(pt, loc=(x, z, 0))
        rim = ring3d('rim', [(0.2, 0.3), (0.235, 0.3), (0.235, 0.33), (0.2, 0.33)], 24, CH)
        B.move(rim, loc=(x, z, 0))
        o += [pt, rim]
        o.append(tube('trunk', [(x, z, 0.3), (x + 0.05, z + 0.03, h * 0.5), (x - 0.02, z + 0.05, h)], 0.03, 'ceramic_peach', res=8, radii=[1.4, 1.0, 0.7]))
        for k in range(n):
            a = TAU * k / n + rnd.random() * 0.3
            o.append(blade('lf', (x - 0.02, z + 0.05, h), (math.cos(a), math.sin(a)), 0.62 + rnd.random() * 0.12, 0.14, 0.34 + rnd.random() * 0.14, 'plastic_mint' if k % 3 else 'plastic_teal', n=7))
        return o

    def pouf(x, z, r=0.27, h=0.3, col='velvet_peach'):
        p = lat('pouf', [(0.0, 0.0), (r * 0.85, 0.0), (r, h * 0.3), (r * 0.96, h * 0.75), (r * 0.7, h), (0.0, h * 1.02)], col, seg=28, uv=0.4, sub=1, radial=lambda i, t, rr, zz: rr * (1 + 0.04 * math.cos(t * 8)))
        B.move(p, loc=(x, z, 0.0))
        bt = B.uvsphere('btn', 0.022, (x, z, h * 1.0), 8, 6, CH)
        return [p, bt]

    def orb_tray(x, z):
        tr = lat('tray', [(0.0, 0.0), (0.4, 0.0), (0.44, 0.03), (0.44, 0.055), (0.0, 0.055)], 'lacquer_indigo', seg=40, uv=None, sub=0)
        B.move(tr, loc=(x, z, 0))
        rm = ring3d('rm', [(0.42, 0.04), (0.45, 0.04), (0.45, 0.06), (0.42, 0.06)], 40, CH)
        B.move(rm, loc=(x, z, 0))
        out = [tr, rm]
        for (dx, dz, r, m) in ((0.0, 0.0, 0.17, CH), (0.27, 0.08, 0.1, 'pearl'), (-0.2, -0.17, 0.12, 'ceramic_pink'), (-0.12, 0.25, 0.07, CH), (0.15, -0.26, 0.08, 'plastic_mint'), (0.32, -0.12, 0.05, 'ceramic_sun')):
            out.append(B.uvsphere('orb', r, (x + dx, z + dz, 0.055 + r), 24, 16, m))
        return out

    def arc_lamp(x, z, tx, tz, h=1.7, shade_r=0.17):
        base = lat('b', [(0.0, 0.0), (0.17, 0.0), (0.17, 0.025), (0.06, 0.05), (0.0, 0.05)], CH, seg=28, uv=None, sub=0)
        B.move(base, loc=(x, z, 0))
        pts = [(x, z, 0.04), (x, z, h * 0.65), ((x + tx) / 2, (z + tz) / 2, h * 1.03), (tx, tz, h * 0.9)]
        st = tube('stem', pts, 0.014, CH, res=14)
        sh = B.uvsphere('shade', shade_r, (tx, tz, h * 0.82), 20, 14, NEON)
        cap = lat('cap', [(0.0, 0.0), (0.04, 0.0), (0.06, 0.04), (0.0, 0.04)], CH, seg=12, uv=None, sub=0)
        B.move(cap, loc=(tx, tz, h * 0.82 + shade_r * 0.95))
        return [base, st, sh, cap]

    def floor_orb_lamp(x, z):
        base = lat('b', [(0.0, 0.0), (0.14, 0.0), (0.14, 0.03), (0.04, 0.06), (0.0, 0.06)], CH, seg=24, uv=None, sub=0)
        B.move(base, loc=(x, z, 0))
        st = cyl('st', 0.014, 1.15, (x, z, 0.05), CH, 12, uv=None)
        orb = B.uvsphere('orb', 0.19, (x, z, 1.36), 24, 16, NEON2)
        ring = ring3d('rg', [(0.2, -0.008), (0.23, -0.008), (0.23, 0.008), (0.2, 0.008)], 28, CH)
        B.move(ring, loc=(x, z, 1.36))
        return [base, st, orb, ring]

    def planter(x0, x1, z):
        w = x1 - x0
        cx = (x0 + x1) / 2
        o = [rbox('tr', (w, 0.3, 0.36), (cx, z, 0.19), 'frostedGlass_lilac', bev=0.012, uv=None),
             rbox('soil', (w - 0.06, 0.24, 0.02), (cx, z, 0.36), 'lacquer_indigo', bev=0.004, uv=None),
             rbox('fr', (w + 0.04, 0.34, 0.03), (cx, z, 0.375), CH, bev=0.008, uv=None),
             rbox('base', (w + 0.04, 0.34, 0.03), (cx, z, 0.015), CH, bev=0.008, uv=None)]
        n = int(w / 0.22)
        for i in range(n):
            x = x0 + 0.14 + i * (w - 0.28) / max(1, n - 1)
            for q in range(3):
                a = TAU * q / 3 + i
                o.append(blade('lf', (x, z + (rnd.random() - 0.5) * 0.1, 0.37), (math.cos(a), math.sin(a)), 0.2 + 0.08 * rnd.random(), 0.06, 0.1, 'plastic_mint' if i % 2 else 'plastic_teal', n=4))
            if i % 3 == 1:
                o.append(B.uvsphere('bud', 0.045, (x + 0.02, z, 0.5), 10, 8, 'ceramic_pink'))
        return o

    def cubes(x, z):
        o = []
        for (dx, dz, s, zz, col, rz) in ((0, 0, 0.42, 0.0, 'ceramic_teal', 8), (0.04, -0.02, 0.32, 0.42, 'ceramic_pink', -14), (-0.01, 0.0, 0.22, 0.74, 'ceramic_sun', 20)):
            c = rbox('cube', (s, s, s), (0, 0, 0), col, bev=0.02, uv=None)
            B.move(c, rot_deg=(0, 0, rz), loc=(x + dx, z + dz, zz + s / 2))
            o.append(c)
        o.append(B.uvsphere('top', 0.07, (x - 0.01, z, 1.0 + 0.07), 16, 12, CH))
        return o

    def broken_column(x, z):
        base = lat('bc', [(0.0, 0.0), (0.22, 0.0), (0.22, 0.05), (0.16, 0.08), (0.0, 0.08)], 'marble_white', seg=24, uv=0.6, sub=0)
        B.move(base, loc=(x, z, 0))
        sh = column('shaft', x, z, 0.08, 0.62, 0.14, 'marble_white', flutes=12, ridge=0.06, seg=28)
        chips = []
        for q in range(5):    # 斷口碎角
            a = TAU * q / 5
            c = rbox('ch', (0.07, 0.06, 0.07), (x + math.cos(a) * 0.1, z + math.sin(a) * 0.1, 0.65 + (q % 2) * 0.04), 'marble_white', bev=0.01, uv=None)
            chips.append(c)
        orb = B.uvsphere('orb', 0.1, (x + 0.02, z, 0.74), 18, 12, CH)
        return [base, sh, orb] + chips

    def vase_pampas(x, z):
        v = lat('vase', [(0.0, 0.0), (0.1, 0.0), (0.16, 0.14), (0.15, 0.3), (0.08, 0.42), (0.1, 0.5), (0.0, 0.48)], 'ceramic_teal', seg=28, uv=None, sub=1)
        B.move(v, loc=(x, z, 0))
        o = [v]
        for k in range(12):
            a = TAU * k / 12
            top = (x + math.cos(a) * 0.12, z + math.sin(a) * 0.12, 0.95 + rnd.random() * 0.2)
            o.append(tube('stalk', [(x, z, 0.35), (x + math.cos(a) * 0.05, z + math.sin(a) * 0.05, 0.7), top], 0.004, 'ceramic_peach', res=5, bres=2))
            pl = B.uvsphere('plume', 1.0, (0, 0, 0), 8, 6, 'ceramic_pink' if k % 2 else 'ceramic_peach')
            B.move(pl, scale=(0.03, 0.03, 0.12), loc=(top[0], top[1], top[2] + 0.04))
            o.append(pl)
        return o

    def cushion(x, z, col, ang=0.0, s=0.3):
        c = rbox('cu', (s, s, 0.09), (0, 0, 0), col, bev=0.04, seg=3, uv=0.4)
        B.move(c, rot_deg=(rnd.uniform(-6, 6), rnd.uniform(-6, 6), ang), loc=(x, z, 0.05))
        return [c]

    def books(x, z):
        o = []
        zz = 0.0
        for i, (w2, d2, h2, c) in enumerate(((0.3, 0.22, 0.035, 'ceramic_teal'), (0.27, 0.2, 0.03, 'ceramic_pink'), (0.24, 0.18, 0.03, 'ceramic_sun'))):
            b = rbox('bk', (w2, d2, h2), (0, 0, 0), c, bev=0.004, uv=None)
            B.move(b, rot_deg=(0, 0, 11 * i - 8), loc=(x + 0.01 * i, z, zz + h2 / 2))
            zz += h2
            o.append(b)
        o.append(B.uvsphere('gem', 0.045, (x, z, zz + 0.045), 12, 8, CH))
        return o

    def screen(a0, a1, panels=4, h=1.32, r=None):
        """圓弧虹彩玻璃隔屏（立在圓台邊緣）：panels 片弧形玻璃、鉻柱與上下鉻軌、柱頂小鉻球。角度從 +x 往 +z 量。"""
        r = r or DR - 0.1
        o = []
        zb, zt = DH + 0.03, DH + 0.03 + h
        span = (a1 - a0) / panels
        for k in range(panels):
            b0, b1 = a0 + k * span + 1.2, a0 + (k + 1) * span - 1.2
            n = 8
            verts, faces = [], []
            for i in range(n + 1):
                a = math.radians(b0 + (b1 - b0) * i / n)
                for rr in (r - 0.012, r + 0.012):
                    verts.append((DCX + rr * math.cos(a), DCZ + rr * math.sin(a), zb + 0.03))
                    verts.append((DCX + rr * math.cos(a), DCZ + rr * math.sin(a), zt - 0.03))
            for i in range(n):
                q = i * 4
                faces += [(q, q + 4, q + 5, q + 1), (q + 2, q + 3, q + 7, q + 6), (q + 1, q + 5, q + 7, q + 3), (q, q + 2, q + 6, q + 4)]
            faces += [(0, 1, 3, 2), (n * 4, n * 4 + 2, n * 4 + 3, n * 4 + 1)]
            g = B.mesh_obj('pane', verts, faces, 'acrylic_screen')
            B.fix_normals(g)
            o.append(g)
        for k in range(panels + 1):
            a = math.radians(a0 + k * span)
            px, pz = DCX + r * math.cos(a), DCZ + r * math.sin(a)
            o.append(cyl('post', 0.02, h + 0.06, (px, pz, DH), CH, 12, uv=None))
            o.append(B.uvsphere('fin', 0.036, (px, pz, zt + 0.05), 12, 8, CH))
        for zz in (zb, zt):
            o.append(tube('rail', [(DCX + r * math.cos(math.radians(a0 + (a1 - a0) * i / 24)), DCZ + r * math.sin(math.radians(a0 + (a1 - a0) * i / 24)), zz) for i in range(25)], 0.014, CH, res=4, bres=2, kind='POLY'))
        return o

    def halo(cx, cz, r=1.22, z=2.74):
        """懸在圓台上方的鉻環吊燈：鉻環＋內圈霓虹＋垂掛的珍珠球；兩支鉻臂接到後牆圓柱的柱頭。"""
        o = [tube('halo', [(cx + r * math.cos(TAU * i / 64), cz + r * math.sin(TAU * i / 64), z) for i in range(65)], 0.028, CH, res=4, bres=3, kind='POLY'),
             tube('haloN', [(cx + (r - 0.07) * math.cos(TAU * i / 64), cz + (r - 0.07) * math.sin(TAU * i / 64), z - 0.01) for i in range(65)], 0.012, NEON, res=4, bres=2, kind='POLY')]
        for k in range(9):
            a = TAU * k / 9 + 0.2
            ln = 0.22 + 0.16 * ((k * 5) % 4)
            px, pz = cx + r * math.cos(a), cz + r * math.sin(a)
            o.append(cyl('wire', 0.004, ln, (px, pz, z - ln), CH, 6, uv=None))
            o.append(B.uvsphere('drop', 0.05 + 0.012 * (k % 3), (px, pz, z - ln - 0.05), 14, 10, 'pearl' if k % 2 else CH))
        for sx in (-1, 1):
            o.append(tube('arm', [(sx * 1.425, -2.86, 2.86), (sx * 1.38, -2.5, 2.9), (sx * 1.16, cz - 0.38, z)], 0.014, CH, res=10))
        return o

    # —— 圓台上（抬高 DH）：隔屏、拱形立燈、圓凳、靠墊、書堆 —— //
    ps += screen(16, 66) + screen(114, 164)
    ps += up(arc_lamp(1.28, -2.62, 0.5, -2.2, 1.78), DH)
    ps += up(pouf(-1.2, -1.2) + pouf(1.22, -1.0, 0.22, 0.26, 'velvet_mint'), DH)
    ps += up(cushion(-0.9, -0.55, 'velvet_mint', 20, 0.28) + books(0.95, -0.42), DH)
    ps += halo(DCX, DCZ + 0.1)
    # —— 地面 —— //
    ps += bust(3.38, -1.72)
    ps += palm(3.42, -1.05)
    ps += orb_tray(2.5, -1.55)
    ps += cubes(-2.5, -0.85)
    ps += floor_orb_lamp(-3.35, 2.78)
    ps += planter(-2.95, -1.75, 2.84)
    ps += broken_column(-0.62, 2.78)
    ps += vase_pampas(-2.32, 1.18)
    ps += palm(3.45, 2.85, 0.95, 8, 'ceramic_teal')
    ps += pouf(-1.55, -0.55, 0.24, 0.28, 'velvet_peach')
    for k in range(12):       # 散落的玻璃珠（前半間）
        x, z = rnd.uniform(-2.6, 2.6), rnd.uniform(0.3, 2.7)
        ps.append(B.uvsphere('bead', 0.03, (x, z, 0.03), 8, 6, ['pearl', 'ceramic_pink', 'plastic_mint', CH][k % 4]))
    ps = [p for p in ps if p is not None]
    ps = [flip_y(p) for p in ps]
    d = mk(ps, 'SM_VaporDeco', angle=40)
    return [d], dict(max_tris=70000, closed=False, view=(1.0, -1.35, 0.7))


ASSETS = {
    'back': ('shell_back', build_back), 'left': ('shell_left', build_left), 'right': ('shell_right', build_right), 'front': ('shell_front', build_front),
    'floor': ('floor', build_floor), 'rug': ('rug', build_rug), 'deco': ('deco', build_deco),
}
if __name__ == '__main__':
    rc = 1 if B.run(ASSETS, OUT, sys.argv[1:]) else 0
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
    import quantize                      # 建完直接量化（檔案約剩一半），並把 report.json 的大小改成量化後的
    quantize.after_build(OUT)
    sys.exit(rc)
