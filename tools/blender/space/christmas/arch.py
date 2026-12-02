"""聖誕雪屋 Christmas Chalet · 建築（第二輪）：閣樓小屋——山形牆與外露的木桁架、原木板牆、石砌煙囪壁爐、格子窗與窗台蠟燭、
屋簷積雪與冰柱、松枝花環與燈串、木板地板、針織地毯、一整組壁爐旁的小物。
跑法：$BPY tools/blender/space/christmas/arch.py [鍵…] → assets/models/space/christmas/shell_*.glb、floor.glb、rug.glb、deco.glb"""
import sys, os, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from archkit import *

OUT = out_dir('christmas')
WALL, BEAM, PINE, STONE, SNOW, IRON, WARM, GLASS = 'oak_plank', 'walnut_beam', 'oak_pine', 'stone_hearth', 'snow_cap', 'iron', 'emissive_warm', 'clearGlass'
EAVE, PEAK = 2.9, 4.5
WFRAME = [(0.0, -0.05), (0.03, -0.07), (0.06, -0.06), (0.07, -0.02), (0.07, 0.02), (0.06, 0.06), (0.03, 0.07), (0.0, 0.05)]


def gable_h(x, w):
    return EAVE + (PEAK - EAVE) * (1 - abs(x) / (w / 2))


def rect(cx, z0, w, h):
    return [(cx - w / 2, z0), (cx + w / 2, z0), (cx + w / 2, z0 + h), (cx - w / 2, z0 + h)]


def snow_cap(x0, x1, z_of_x, y=0.0, w=0.46, th=0.12, n=14, rnd=None):
    """沿屋簷／山牆斜邊的積雪帽（一串圓潤的雪塊）。"""
    rnd = rnd or random.Random(3)
    ps = []
    for i in range(n):
        t = (i + 0.5) / n
        x = x0 + (x1 - x0) * t
        z = z_of_x(x)
        s = B.uvsphere('sn', 1.0, (0, 0, 0), 10, 6, SNOW)
        B.move(s, scale=((x1 - x0) / n * 0.78 + 0.05, w / 2 * (0.9 + 0.2 * rnd.random()), th * (0.8 + 0.5 * rnd.random())), loc=(x, y, z + th * 0.6))
        ps.append(s)
    return ps


def icicles(x0, x1, z, y, n, rnd, mat=SNOW):
    ps = []
    for i in range(n):
        x = x0 + (x1 - x0) * (i + rnd.random() * 0.8) / n
        L = 0.1 + rnd.random() * 0.22
        c = cyl('ic', 0.022, L, (0, 0, 0), 'ice_clear', 8, r2=0.002, uv=None)
        B.move(c, rot_deg=(180, 0, 0), loc=(x, y, z))
        ps.append(c)
    return ps


def garland(p0, p1, sag, mat='pine_green', n=18, rnd=None, lights=True):
    """松枝花環（沿一條下垂的曲線）：粗枝、針葉團、紅果與暖光小燈（發光）。p＝(x,y,z)。"""
    rnd = rnd or random.Random(5)
    ps = []
    pts = []
    for i in range(n + 1):
        t = i / n
        pts.append((p0[0] + (p1[0] - p0[0]) * t, p0[1] + (p1[1] - p0[1]) * t, p0[2] + (p1[2] - p0[2]) * t - sag * 4 * t * (1 - t)))
    ps.append(tube('gl', pts, 0.03, mat, res=4, bres=2, kind='POLY'))
    for i, p in enumerate(pts):
        for k in range(2):
            s = B.uvsphere('nd', 1.0, (0, 0, 0), 6, 4, mat)
            B.move(s, scale=(0.09 + 0.05 * rnd.random(), 0.1, 0.06 + 0.04 * rnd.random()), loc=(p[0] + (rnd.random() - 0.5) * 0.14, p[1] + (rnd.random() - 0.5) * 0.12, p[2] + (rnd.random() - 0.5) * 0.14))
            ps.append(s)
        if i % 4 == 2:
            ps.append(B.uvsphere('bry', 0.028, (p[0] + 0.03, p[1] - 0.06, p[2] - 0.04), 6, 4, 'felt_red'))
        if lights and i % 3 == 1:
            ps.append(B.uvsphere('lt', 0.022, (p[0], p[1] - 0.09, p[2] - 0.05), 5, 3, WARM))
    return ps


def stocking(x, y, z, mat, cuff='wax_cream'):
    sh = [(0, 0), (0.07, 0), (0.07, -0.16), (0.16, -0.22), (0.17, -0.3), (0.09, -0.3), (0.0, -0.22), (-0.0, 0)]
    o = B.extrude_outline('stk', [(a, b) for a, b in [(0, 0), (0.09, 0), (0.09, -0.2), (0.19, -0.27), (0.17, -0.35), (0.04, -0.3), (0.0, -0.2)]], 0.03, mat)
    B.move(o, rot_deg=(0, 0, 0), loc=(x - 0.045, y, z))
    c = rbox('cuff', (0.12, 0.04, 0.06), (x, y, z - 0.01), cuff, bev=0.012, uv=None)
    return [o, c]


def lantern(x, y, z, s=1.0):
    ps = [cyl('lb', 0.07 * s, 0.025 * s, (x, y, z), IRON, 12, uv=None), cyl('lt', 0.07 * s, 0.02 * s, (x, y, z + 0.28 * s), IRON, 12, uv=None)]
    for k in range(4):
        a = TAU * k / 4 + math.pi / 4
        ps.append(cyl('lr', 0.006 * s, 0.28 * s, (x + math.cos(a) * 0.065 * s, y + math.sin(a) * 0.065 * s, z), IRON, 6, uv=None))
    ps.append(cyl('wax', 0.032 * s, 0.14 * s, (x, y, z + 0.025 * s), 'wax_cream', 10, uv=None))
    fl = B.uvsphere('fl', 0.02 * s, (x, y, z + 0.19 * s), 8, 6, WARM)
    B.move(fl, scale=(1, 1, 1.7))
    ps.append(fl)
    ps.append(tube('hd', [(x - 0.06 * s, y, z + 0.3 * s), (x, y, z + 0.4 * s), (x + 0.06 * s, y, z + 0.3 * s)], 0.006 * s, IRON, res=6))
    return ps


def wall_chalet(w, outline, cuts, bars, name, door=None, extra=None, beams=(), top_snow=True, chim=None):
    body = poly_wall(outline, WALL, cuts + ([door[0]] if door else []), uv=1.0)
    parts = [body]
    wh = 0.95
    # 護牆：直式松木板＋腰線
    wain = rbox('wain', (w - 0.02, 0.06, wh), (0, IN - 0.03, wh / 2), PINE, bev=0.008, uv=0.6, grain='Z')
    for i, oc in enumerate(cuts + ([door[0]] if door else [])):
        c = B.extrude_outline('cut_w%d' % i, oc, 0.8, PINE)
        B.boolean(wain, c, transfer_materials=False)
    B.apply(wain)
    B.remove(*[o for o in bpy.data.objects if o.name.startswith('cut_')])
    parts.append(wain)
    for k in range(int(w / 0.18)):          # 直式板縫
        x = -w / 2 + 0.09 + k * 0.18
        if any(oc and min(p[0] for p in oc) - 0.02 < x < max(p[0] for p in oc) + 0.02 and min(p[1] for p in oc) < wh for oc in cuts + ([door[0]] if door else [])):
            continue
        parts.append(bx('gv', 0.008, 0.012, wh - 0.1, x, IN - 0.065, wh / 2, BEAM, bev=0.002, uv=None))
    parts.append(bx('rail', w - 0.02, 0.09, 0.07, 0, IN - 0.05, wh + 0.03, BEAM, bev=0.012, uv=0.6, grain='X'))
    parts.append(bx('skirt', w - 0.02, 0.09, 0.14, 0, IN - 0.05, 0.07, BEAM, bev=0.012, uv=0.6, grain='X'))
    # 窗框
    for oc in cuts:
        parts.append(frame(oc, WFRAME, PINE, y=IN + 0.01))
        x0, x1, z0 = min(p[0] for p in oc), max(p[0] for p in oc), min(p[1] for p in oc)
        parts.append(bx('sill', x1 - x0 + 0.24, 0.2, 0.05, (x0 + x1) / 2, IN - 0.1, z0 - 0.02, PINE, bev=0.01, uv=0.6, grain='X'))
    for (x, z, sx, sz) in bars:
        parts.append(bx('bar', sx, 0.05, sz, x, 0, z, PINE, bev=0.006, uv=None))
    for x in beams:                       # 直立木柱
        top = EAVE if abs(x) > w / 2 - 0.5 else gable_h(x, w) - 0.1
        parts.append(bx('post', 0.2, 0.13, top, x, IN - 0.065, top / 2, BEAM, bev=0.02, uv=0.5, grain='Z'))
    for e in (extra() if extra else []):
        parts += e if isinstance(e, list) else [e]
    wall = mk(parts, 'SM_' + name, angle=38)
    objs = [wall]
    gl = [B.extrude_outline('g%d' % i, oc, 0.02, GLASS) for i, oc in enumerate(cuts)]
    if gl:
        g = B.join(gl, 'SM_%s_glass' % name)
        B.shade(g, 180)
        objs.append(g)
    return objs


def build_back():
    w = 7.6
    outline = [(-w / 2, 0), (w / 2, 0), (w / 2, EAVE), (0, PEAK), (-w / 2, EAVE)]
    cx = -0.9
    win = rect(cx, 1.0, 2.2, 1.7)
    bars = [(cx - 0.733, 1.85, 0.04, 1.7), (cx + 0.733, 1.85, 0.04, 1.7), (cx, 1.85, 2.2, 0.04)]
    rnd = random.Random(11)

    def extra():
        e = []
        # 桁架：繫梁、王柱、斜撐、人字椽（外露的深色木料）
        e.append(bx('tie', w - 0.1, 0.2, 0.26, 0, IN - 0.14, EAVE - 0.13, BEAM, bev=0.02, uv=0.5, grain='X'))
        e.append(bx('king', 0.2, 0.18, PEAK - EAVE - 0.2, 0, IN - 0.14, EAVE + (PEAK - EAVE - 0.2) / 2, BEAM, bev=0.02, uv=0.5, grain='Z'))
        for s in (-1, 1):
            e.append(seg_beam('strut', (s * 0.1, IN - 0.14, EAVE + 0.55), (s * 1.9, IN - 0.14, EAVE - 0.1), 0.15, 0.16, BEAM))
            e.append(seg_beam('rafter', (s * (w / 2 - 0.08), IN - 0.1, EAVE + 0.1), (0.0, IN - 0.1, PEAK - 0.08), 0.22, 0.16, BEAM, bev=0.02))
            e.append(seg_beam('purl', (s * 2.3, IN - 0.1, gable_h(2.3, w) - 0.5), (s * 3.2, IN - 0.1, gable_h(3.2, w) - 0.5), 0.1, 0.12, BEAM))
        # 屋頂積雪（沿山牆兩側斜邊）
        for s in (-1, 1):
            e += snow_cap(0, s * (w / 2 + 0.05), lambda x: gable_h(x, w) + 0.02, y=IN + 0.1, w=0.5, th=0.13, n=12, rnd=rnd)
        # 煙囪壁爐的石砌（電視／壁爐在 x≈1.5）
        cx0, cw = 1.55, 2.7
        e.append(rbox('chim', (cw, 0.46, 4.25), (cx0, IN - 0.23, 2.125), STONE, bev=0.02, uv=0.9))
        e.append(rbox('chimtop', (cw + 0.18, 0.54, 0.16), (cx0, IN - 0.27, 4.28), STONE, bev=0.03, uv=0.9))
        e.append(rbox('chimcap', (cw + 0.3, 0.6, 0.1), (cx0, IN - 0.3, 4.4), SNOW, bev=0.04, uv=None))
        e.append(bx('mantel', cw + 0.5, 0.66, 0.13, cx0, IN - 0.33, 1.52, BEAM, bev=0.025, uv=0.6, grain='X'))
        e.append(bx('mant2', cw + 0.4, 0.58, 0.05, cx0, IN - 0.3, 1.43, BEAM, bev=0.012, uv=0.6, grain='X'))
        for k in range(5):
            e += stocking(cx0 - 1.0 + k * 0.5, IN - 0.64, 1.45, 'felt_red' if k % 2 == 0 else 'pine_green')
        e += garland((cx0 - 1.3, IN - 0.7, 1.62), (cx0 + 1.3, IN - 0.7, 1.62), 0.1, rnd=rnd)
        # 桁架下的燈串花環（左半，窗上）
        e += garland((-3.55, IN - 0.2, EAVE - 0.35), (-0.0, IN - 0.2, EAVE - 0.35), 0.38, rnd=rnd)
        e += garland((0.05, IN - 0.2, EAVE - 0.35), (3.55, IN - 0.2, EAVE - 0.35), 0.38, rnd=rnd) if False else []
        # 窗台蠟燭與小松樹
        for i, x in enumerate((-1.8, -1.45, -0.35)):
            e += lantern(x, IN - 0.13, 1.03, 0.85)
        # 窗上的花環
        wr = B.lathe('wr', [(0.2, -0.04), (0.28, -0.05), (0.33, 0.0), (0.28, 0.05), (0.2, 0.04), (0.17, 0.0)], 28, 'pine_green', close=True, radial=lambda i, t, r, z: r * (1 + 0.07 * math.cos(t * 14)))
        B.move(wr, loc=(cx, IN - 0.07, 2.92), rot_deg=(90, 0, 0), scale=0.8)
        e.append(wr)
        return e
    return wall_chalet(w, outline, [win], bars, 'WallBack', extra=extra, beams=(-3.7, 3.7)), dict(max_tris=60000, closed=False, view=(0.2, -1.8, 0.5))


def build_left():
    w = 6.24
    outline = [(-w / 2, 0), (w / 2, 0), (w / 2, EAVE), (-w / 2, EAVE)]
    cuts = [rect(1.6, 1.15, 1.1, 1.3)]
    bars = [(1.6, 1.8, 0.04, 1.3), (1.6, 1.8, 1.1, 0.04)]
    dc = -0.9
    door = (rect(dc, -0.02, 1.05, 2.25), dc, dc + 0.52)
    rnd = random.Random(21)

    def extra():
        e = []
        e.append(bx('plate', w, 0.34, 0.26, 0, IN - 0.15, EAVE - 0.05, BEAM, bev=0.03, uv=0.5, grain='X'))
        for k in range(14):       # 外露的椽頭
            e.append(bx('rf', 0.16, 0.5, 0.18, -w / 2 + 0.25 + k * (w - 0.5) / 13, IN - 0.05, EAVE + 0.1, BEAM, bev=0.02, uv=0.5))
        e += snow_cap(-w / 2, w / 2, lambda x: EAVE + 0.12, y=IN - 0.05, w=0.6, th=0.14, n=16, rnd=rnd)
        e += icicles(-w / 2 + 0.1, w / 2 - 0.1, EAVE - 0.02, T / 2 + 0.12, 26, rnd)
        e += garland((-3.0, IN - 0.2, EAVE - 0.3), (-0.2, IN - 0.2, EAVE - 0.3), 0.3, rnd=rnd)
        e += garland((0.3, IN - 0.2, EAVE - 0.3), (3.0, IN - 0.2, EAVE - 0.3), 0.3, rnd=rnd)
        # 門上花環
        wr = B.lathe('wr', [(0.2, -0.04), (0.28, -0.05), (0.33, 0.0), (0.28, 0.05), (0.2, 0.04), (0.17, 0.0)], 28, 'pine_green', close=True, radial=lambda i, t, r, z: r * (1 + 0.07 * math.cos(t * 14)))
        B.move(wr, loc=(dc, IN - 0.13, 2.0), rot_deg=(90, 0, 0))
        e.append(wr)
        e += [B.uvsphere('bb', 0.024, (dc + math.cos(TAU * k / 9) * 0.27, IN - 0.17, 2.0 + math.sin(TAU * k / 9) * 0.27), 8, 6, 'felt_red') for k in range(9)]
        for sx in (-1, 1):
            b = B.uvsphere('bw', 1.0, (0, 0, 0), 10, 8, 'felt_red')
            B.move(b, scale=(0.09, 0.03, 0.05), loc=(dc + sx * 0.08, IN - 0.17, 1.66))
            e.append(b)
        # 掛牆：雪鞋、掛鉤與外套帽
        for k, x in enumerate((-2.9, -2.45)):
            e.append(bx('hk', 0.04, 0.1, 0.04, x, IN - 0.06, 1.7, IRON, bev=0.01, uv=None))
        e += lantern(0.55, IN - 0.14, 2.1, 1.0)
        return e
    objs = wall_chalet(w, outline, cuts, bars, 'WallLeft', door=door, extra=extra, beams=(-3.0, 0.4, 3.0))
    # 門片（松木板門＋鐵鉸鏈與門把）
    leaf = rbox('leaf', (0.98, 0.07, 2.2), (dc, IN + 0.04, 1.1), PINE, bev=0.01, uv=0.6, grain='Z')
    parts = [leaf]
    for k in range(5):
        parts.append(bx('gr', 0.008, 0.01, 2.1, dc - 0.4 + k * 0.2, IN - 0.0, 1.1, BEAM, bev=0.002, uv=None))
    for sz in (0.4, 1.0, 1.8):
        parts.append(bx('hg', 0.5, 0.012, 0.045, dc + 0.25 - 0.0, IN - 0.002, sz, IRON, bev=0.004, uv=None))
    parts.append(B.uvsphere('kb', 0.04, (dc - 0.38, IN - 0.04, 1.0), 10, 8, IRON))
    win = B.extrude_outline('dw', rect(dc, 1.45, 0.6, 0.5), 0.02, GLASS)
    B.move(win, loc=(0, IN + 0.04, 0))
    parts.append(frame(rect(dc, 1.45, 0.6, 0.5), WFRAME, BEAM, y=IN - 0.0))
    parts.append(win)
    lf = mk(parts, 'SM_WallC_door', angle=35)
    pivot(lf, (dc + 0.52, 0, 0))
    return objs + [lf] + sockets(center=(0, 0, 1.6)), dict(max_tris=60000, closed=False, view=(0.2, -1.8, 0.5))


def build_right():
    w = 6.24
    outline = [(-w / 2, 0), (w / 2, 0), (w / 2, EAVE), (-w / 2, EAVE)]
    cuts = [rect(-1.35, 1.2, 1.1, 1.3), rect(1.35, 1.2, 1.1, 1.3)]
    bars = [(-1.35, 1.85, 0.04, 1.3), (-1.35, 1.85, 1.1, 0.04), (1.35, 1.85, 0.04, 1.3), (1.35, 1.85, 1.1, 0.04)]
    rnd = random.Random(31)

    def extra():
        e = [bx('plate', w, 0.34, 0.26, 0, IN - 0.15, EAVE - 0.05, BEAM, bev=0.03, uv=0.5, grain='X')]
        e += snow_cap(-w / 2, w / 2, lambda x: EAVE + 0.12, y=IN - 0.05, w=0.6, th=0.14, n=16, rnd=rnd)
        e += icicles(-w / 2 + 0.1, w / 2 - 0.1, EAVE - 0.02, T / 2 + 0.12, 26, rnd)
        return e
    return wall_chalet(w, outline, cuts, bars, 'WallRight', extra=extra, beams=(-3.0, 0.0, 3.0)), dict(max_tris=60000, closed=False)


def build_front():
    w = 7.6
    outline = [(-w / 2, 0), (w / 2, 0), (w / 2, EAVE), (0, PEAK), (-w / 2, EAVE)]
    cuts = [rect(-1.8, 1.2, 1.1, 1.3), rect(1.8, 1.2, 1.1, 1.3)]
    bars = [(-1.8, 1.85, 0.04, 1.3), (-1.8, 1.85, 1.1, 0.04), (1.8, 1.85, 0.04, 1.3), (1.8, 1.85, 1.1, 0.04)]
    rnd = random.Random(41)

    def extra():
        e = [bx('tie', w - 0.1, 0.2, 0.26, 0, IN - 0.14, EAVE - 0.13, BEAM, bev=0.02, uv=0.5, grain='X')]
        for s in (-1, 1):
            e.append(seg_beam('rafter', (s * (w / 2 - 0.08), IN - 0.1, EAVE + 0.1), (0.0, IN - 0.1, PEAK - 0.08), 0.22, 0.16, BEAM, bev=0.02))
            e += snow_cap(0, s * (w / 2 + 0.05), lambda x: gable_h(x, w) + 0.02, y=IN + 0.1, w=0.5, th=0.13, n=12, rnd=rnd)
        return e
    return wall_chalet(w, outline, cuts, bars, 'WallFront', extra=extra, beams=(-3.7, 3.7)), dict(max_tris=60000, closed=False)


def build_floor():
    W, D, TH = 7.64, 6.24, 0.34
    slab_ = rbox('slab', (W + 0.3, D + 0.3, TH), (0, 0, -TH / 2), 'walnut_beam', bev=0.05, seg=2, uv=1.0)
    skirt = rbox('skirt', (W + 0.36, D + 0.36, 0.1), (0, 0, -0.17), 'snow_cap', bev=0.03, uv=None)
    top = rbox('top', (W, D, 0.04), (0, 0, -0.016), 'oak_floor', bev=0.006, uv=1.0, grain='X')
    # 壁爐前的石砌爐台
    hearth = rbox('hearth', (2.9, 0.9, 0.04), (1.55, -D / 2 + 0.62, 0.02), STONE, bev=0.012, uv=0.9)
    f = mk([slab_, skirt, top, hearth], 'SM_Floor', angle=35)
    return [f], dict(max_tris=3000, closed=False, view=(0.8, -1.4, 0.8))


def build_rug():
    L, Wd = 3.5, 2.4
    r = rbox('rug', (L, Wd, 0.018), (0, 0, 0.009), 'art_rug_knit', bev=0.004, seg=1, uv=None)
    B.uv_fit(r, axis='Z')
    fr = []
    for k in range(36):
        for sx in (-1, 1):
            c = B.uvsphere('pom', 0.022, (0, 0, 0), 8, 6, 'felt_cream')
            B.move(c, loc=(sx * (L / 2 + 0.01), -Wd / 2 + 0.05 + k * (Wd - 0.1) / 35, 0.02))
            fr.append(c)
    return [mk([r], 'SM_Rug', angle=60), mk(fr, 'SM_RugPom', angle=60)], dict(max_tris=9000, closed=False)


def pine_tree(x, z, h, r0, tiers=4, pot=True):
    ps = []
    for k in range(tiers):
        t = k / (tiers - 1)
        c = lat('ti', [(0.0, 0.0), (r0 * (1 - t * 0.55) * 1.0, 0.0), (r0 * (1 - t * 0.55) * 0.85, 0.05), (0.0, h / tiers * 1.8)], 'pine_green', seg=18, uv=None, sub=0, radial=lambda i, th, r, zz: r * (1 + 0.12 * math.cos(th * 9)))
        B.move(c, loc=(x, z, 0.28 + k * h / tiers * 0.7))
        ps.append(c)
        sn = lat('sn', [(0.0, 0.0), (r0 * (1 - t * 0.55) * 0.6, 0.0), (0.0, h / tiers * 1.05)], SNOW, seg=14, uv=None, sub=0)
        B.move(sn, loc=(x, z, 0.28 + k * h / tiers * 0.7 + h / tiers * 0.95))
        ps.append(sn)
    if pot:
        ps.append(lat('pot', [(0.0, 0.0), (0.18, 0.0), (0.22, 0.26), (0.0, 0.26)], 'ceramic_red', seg=18, uv=None, sub=0))
        B.move(ps[-1], loc=(x, z, 0.0))
    return ps


def build_deco():
    rnd = random.Random(12)
    ps = []
    # 劈好的木柴堆（右牆邊）：疊三層
    lx, lz = 1.3, 2.68     # 第二階段：木柴堆搬到前面中間（右牆邊改放廚房）
    for row in range(3):
        for k in range(4 - row):
            c = cyl('lg', 0.1, 0.9, (0, 0, 0), 'walnut_beam', 12, uv=0.4)
            B.move(c, rot_deg=(0, 90, 0), loc=(lx - 0.45, lz - 0.2 + (k - (3 - row) / 2.0 + 0.5) * 0.205, 0.11 + row * 0.18))
            ps.append(c)
    ps = [p for p in ps]
    # 小聖誕樹（盆栽）兩棵
    ps += pine_tree(2.38, -1.72, 1.05, 0.34)
    ps += pine_tree(-2.48, 2.86, 0.8, 0.26)
    # 雪橇靠在左牆旁（地面小物）
    # 紅色格紋毯子堆在地板上，旁邊的馬克杯
    for i, (x, z, c) in enumerate(((-1.7, 0.4, 'felt_red'), )):
        pass
    # 地板燈籠 x3、禮物小盒 x3
    for (x, z) in ((-0.3, -1.65), (0.5, -1.95), (-3.3, -0.55)):
        ps += lantern(x, z, 0.0, 1.4)
    for (x, z, s, c) in ((0.2, 2.35, 0.2, 'ceramic_red'), (0.5, 2.5, 0.16, 'ceramic_green'), (-0.1, 2.65, 0.14, 'ceramic_gold')):
        b = rbox('gb', (s, s, s * 0.9), (x, z, s * 0.45), c, bev=0.008, uv=0.3)
        ps.append(b)
        ps.append(rbox('rb', (s + 0.01, 0.025, s * 0.92), (x, z, s * 0.46), 'ribbon_gold', bev=0.004, uv=None))
        ps.append(rbox('rb2', (0.025, s + 0.01, s * 0.92), (x, z, s * 0.46), 'ribbon_gold', bev=0.004, uv=None))
    # 小雪人（右前角落）
    sx, sz = 3.36, 0.56
    for (r, h) in ((0.2, 0.2), (0.15, 0.5), (0.11, 0.76)):
        ps.append(B.uvsphere('sm', r, (sx, sz, h), 16, 10, 'snow_cap'))
    ps.append(B.uvsphere('eye', 0.012, (sx - 0.04, sz + 0.1, 0.8), 6, 4, 'lacquer_pine'))
    ps.append(B.uvsphere('eye', 0.012, (sx + 0.04, sz + 0.1, 0.8), 6, 4, 'lacquer_pine'))
    cn = cyl('nose', 0.018, 0.12, (0, 0, 0), 'ceramic_orange', 8, r2=0.002, uv=None)
    B.move(cn, rot_deg=(-90, 0, 0), loc=(sx, sz + 0.1, 0.76))
    ps.append(cn)
    hat = lat('hat', [(0.0, 0.0), (0.12, 0.0), (0.1, 0.01), (0.07, 0.01), (0.07, 0.15), (0.0, 0.15)], 'lacquer_pine', seg=14, uv=None, sub=0)
    B.move(hat, loc=(sx, sz, 0.85))
    ps.append(hat)
    ps.append(lat('scarf', [(0.1, 0.0), (0.13, 0.0), (0.13, 0.05), (0.1, 0.05)], 'felt_red', seg=14, uv=None, sub=0, close=False))
    B.move(ps[-1], loc=(sx, sz, 0.6))
    # 一圈圈散落的松果（小球）
    for k in range(10):
        ps.append(B.uvsphere('pc', 0.03, (rnd.uniform(-2.4, 2.4), rnd.uniform(-1.8, 2.5), 0.03), 8, 6, 'walnut_beam'))
    ps = [p for p in ps if p is not None]
    ps = [flip_y(p) for p in ps]   # 擺設用「房間座標」(x, z) 寫在 Blender 的 (x, y)；匯出前把 y 翻過來
    d = mk(ps, 'SM_XmasDeco', angle=40)
    return [d], dict(max_tris=40000, closed=False, view=(1.0, -1.35, 0.7))


ASSETS = {'back': ('shell_back', build_back), 'left': ('shell_left', build_left), 'right': ('shell_right', build_right), 'front': ('shell_front', build_front),
          'floor': ('floor', build_floor), 'rug': ('rug', build_rug), 'deco': ('deco', build_deco)}
if __name__ == '__main__':
    rc = 1 if B.run(ASSETS, OUT, sys.argv[1:]) else 0
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
    import quantize                      # 建完直接量化（檔案約剩一半），並把 report.json 的大小改成量化後的
    quantize.after_build(OUT)
    sys.exit(rc)
