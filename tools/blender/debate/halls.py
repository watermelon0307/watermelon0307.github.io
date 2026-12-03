"""辯論社 3D 議事廳 · 六個場地的建築（每個場地一個 GLB，用到才載）

  oak     橡木議事廳：胡桃木牆板與壁柱、格子天花板、黃銅吊燈、綠色地毯、背牆一座大鐘
  crimson 緋紅書院：整面藏書牆（書背是網頁端畫的貼圖）、二樓迴廊與黃銅欄杆、酒紅絲絨帷幕、古銅吊燈、書梯
  moon    月光講堂：石牆、尖拱高窗（中間那扇有月亮）、束柱與尖拱肋、鐵燭台
  neon    霓虹議事廳：藍黑牆面與直立燈條、背牆的液態玻璃鰭片、舞台上方的光環、天花板燈槽
  marble  大理石圓廳：圓形牆、象牙石柱一圈、穹頂與天窗（晨光從這裡進來）、地面嵌線
  glass   玻璃溫室：鑄鐵窗格、拱形玻璃屋頂、背牆半圓扇窗、棕櫚與蕨類盆栽

共同的範圍：x ∈ [−7.4, 7.4]、y ∈ [−8.4, 6.9]（舞台在 +Y），鏡頭在室內。舞台、桌椅、評審席、觀眾席在 kit.py。
用法：$BPY tools/blender/debate/halls.py [oak crimson …] [--preview 資料夾]
輸出：assets/models/debate/hall-<場地>.glb（之後跑 quantize.py）"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dblib as L  # noqa: E402

OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', 'assets', 'models', 'debate'))
XW, YB, YF = 7.4, 6.9, -8.4
TAU = math.tau


def M(name, color, **kw):
    return L.mat(name, color, **kw)


def quad(name, p0, p1, p2, p3, mat, uv='box'):
    ob = L.obj(name, [p0, p1, p2, p3], [(0, 1, 2, 3)], mat, smooth=False, uv=uv)
    return ob


def back_wall(name, z0, z1, mat, y=YB, x0=-XW, x1=XW):
    """背牆（朝 −Y）"""
    return quad(name, (x0, y, z0), (x1, y, z0), (x1, y, z1), (x0, y, z1), mat)


def front_wall(name, z0, z1, mat, y=YF, x0=-XW, x1=XW):
    """前牆（鏡頭後面，朝 +Y）"""
    return quad(name, (x1, y, z0), (x0, y, z0), (x0, y, z1), (x1, y, z1), mat)


def side_wall(name, sx, z0, z1, mat, y0=YF, y1=YB, x=None):
    """側牆：sx＝−1 左牆（朝 +X）、+1 右牆（朝 −X）"""
    x = sx * XW if x is None else x
    if sx < 0:
        return quad(name, (x, y0, z0), (x, y1, z0), (x, y1, z1), (x, y0, z1), mat)
    return quad(name, (x, y1, z0), (x, y0, z0), (x, y0, z1), (x, y1, z1), mat)


def floor(name, mat, z=0.0, x0=-XW, x1=XW, y0=YF, y1=YB):
    return quad(name, (x0, y0, z), (x1, y0, z), (x1, y1, z), (x0, y1, z), mat, uv='top')


def ceiling(name, z, mat, x0=-XW, x1=XW, y0=YF, y1=YB):
    return quad(name, (x0, y1, z), (x1, y1, z), (x1, y0, z), (x0, y0, z), mat, uv='top')


def wall_run(z, mat, size, name='run', back=True, sides=True, front=True, inset=0.0):
    """沿著牆繞一圈的橫條（踢腳板、腰線、簷口）：size＝(厚, 高)"""
    d, h = size
    out = []
    if back:
        out.append(L.box(name + '_b', (2 * XW, d, h), (0, YB - d / 2 - inset, z + h / 2), mat))
    if front:
        out.append(L.box(name + '_f', (2 * XW, d, h), (0, YF + d / 2 + inset, z + h / 2), mat))
    if sides:
        for sx in (-1, 1):
            out.append(L.box(name + '_s%d' % sx, (d, YB - YF, h), (sx * (XW - d / 2 - inset), (YB + YF) / 2, z + h / 2), mat))
    return out


def ring_positions(xs_back, ys_side, xs_front=None, z=0.0, inset=0.0):
    """沿著背牆／兩側／前牆的擺放點（單元正面朝室內）"""
    out = [(x, YB - inset, z, 0.0) for x in xs_back]
    for y in ys_side:
        out.append((-XW + inset, y, z, 90.0))
        out.append((XW - inset, y, z, -90.0))
    for x in (xs_front or []):
        out.append((x, YF + inset, z, 180.0))
    return out


def pointed(w, spring, apex, n=10, cx=0.0, tm=62.0):
    """尖拱的輪廓（XZ 平面，左下→沿拱→右下），回傳 [(x, z)…]。兩邊各是一段橢圓弧，在拱頂以一個角度相交（任何高寬比都是尖的）"""
    t = math.radians(tm)
    c0, s0 = math.cos(t), math.sin(t)
    h = apex - spring
    left = []
    for i in range(n + 1):
        a = t * i / n
        x = -w / 2 * (math.cos(a) - c0) / (1 - c0)
        left.append((cx + x, spring + h * math.sin(a) / s0))
    right = [(2 * cx - x, z) for x, z in reversed(left[:-1])]
    return left + right


def orient(ob, want):
    """讓面的法線朝 want(面中心) 給的方向（多數決，整個物件一起翻）"""
    me = ob.data
    good = 0
    for p in me.polygons:
        d = want(p.center)
        good += 1 if p.normal.dot(L.Vector(d)) > 0 else -1
    if good < 0:
        L.fix_normals(ob)
        me = ob.data
        good = sum(1 if p.normal.dot(L.Vector(want(p.center))) > 0 else -1 for p in me.polygons)
        if good < 0:
            L.fix_normals(ob, inside=True)
    return ob


def round_arch(w, spring, n=12, cx=0.0, rise=None):
    """半圓（或壓扁的）拱輪廓 [(x, z)…]"""
    rise = w / 2 if rise is None else rise
    return [(cx - w / 2 * math.cos(math.pi * i / n), spring + rise * math.sin(math.pi * i / n)) for i in range(n + 1)]


def window_outline(w, sill, spring, apex, kind='pointed', n=10, cx=0.0):
    if kind == 'pointed':
        top = pointed(w, spring, apex, n, cx)
    else:
        top = round_arch(w, spring, n * 2, cx, rise=apex - spring)
    return [(cx - w / 2, sill)] + top + [(cx + w / 2, sill)]


def slab_from_outline(name, pts, y0, y1, mat):
    """XZ 平面上的輪廓沿 Y 擠出（窗洞切刀、拱形板）"""
    n = len(pts)
    verts = [(x, y0, z) for x, z in pts] + [(x, y1, z) for x, z in pts]
    faces = [tuple(reversed(range(n))), tuple(n + i for i in range(n))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, j, n + j, n + i))
    ob = L.obj(name, verts, faces, mat, smooth=False, uv='box')
    L.fix_normals(ob)
    return ob


def cut(target, cutters):
    for c in cutters:
        m = target.modifiers.new('cut', 'BOOLEAN')
        m.operation = 'DIFFERENCE'
        m.solver = 'EXACT'
        m.object = c
        L.bake(target)
        L.bpy.data.objects.remove(c)
    L.finish(target, smooth=False, uv='box')
    return target


def frame_tube(name, pts2d, y, r, mat, closed=False, sides=6):
    return L.tube(name, [(x, y, z) for x, z in pts2d], r, sides=sides, material=mat, closed=closed)


def unit(name, objs):
    """把幾個零件合成一個單元（原點不動）"""
    return L.join(name, objs) if len(objs) > 1 else objs[0]


def lamp_bulbs(name, pts, r, mat, seg=6):
    """一群小燈泡（自發光的小球）"""
    pieces = []
    for (x, y, z) in pts:
        prof = [(r * math.sin(math.pi * i / 4), -r * math.cos(math.pi * i / 4)) for i in range(5)]
        o = L.lathe(name + '_t', prof, seg, mat)
        o.location = (x, y, z)
        L.apply_transform(o)
        pieces.append(o)
    return L.join(name, pieces)


# ───────────────────────── 橡木議事廳 ─────────────────────────
def oak():
    H = 6.6
    fl = M('h_floor', '#6b4a2e', rough=0.45)
    wall = M('h_wall', '#3a2618', rough=0.5)
    fr = M('h_wall2', '#4a4630', rough=0.85)
    wood = M('h_wood', '#5a3b24', rough=0.4)
    brass = M('h_trim', '#c9a764', metallic=1, rough=0.3)
    ceil = M('h_ceil', '#2a1d14', rough=0.7)
    rug = M('h_rug', '#24412f', rough=0.95)
    emit = M('h_emit', '#ffd9a0', emission='#ffd9a0', strength=6)
    static = [floor('floor', fl), back_wall('wall_b', 0, 4.25, wall), front_wall('wall_f', 0, 4.25, wall),
              side_wall('wall_l', -1, 0, 4.25, wall), side_wall('wall_r', 1, 0, 4.25, wall),
              back_wall('frieze_b', 4.25, H, fr), front_wall('frieze_f', 4.25, H, fr), side_wall('frieze_l', -1, 4.25, H, fr), side_wall('frieze_r', 1, 4.25, H, fr),
              ceiling('ceil', H, ceil)]
    static += wall_run(0.0, wood, (0.05, 0.2), 'base')
    static += wall_run(1.18, wood, (0.06, 0.07), 'rail')
    static += wall_run(4.1, wood, (0.16, 0.22), 'cornice')
    static += wall_run(4.32, brass, (0.03, 0.025), 'cornice_line', inset=0.12)
    static += wall_run(H - 0.3, wood, (0.22, 0.3), 'crown')
    # 地毯：舞台前到評審席一大片綠，四邊一圈黃銅細線
    static.append(quad('rug', (-5.6, -3.4, 0.004), (5.6, -3.4, 0.004), (5.6, 0.3, 0.004), (-5.6, 0.3, 0.004), rug, uv='top'))
    static.append(L.tube('rug_line', [(-5.45, -3.25, 0.006), (5.45, -3.25, 0.006), (5.45, 0.15, 0.006), (-5.45, 0.15, 0.006)], 0.008, sides=4, material=brass, closed=True))
    # 格子天花板：縱橫的木樑
    for i in range(9):
        y = YF + (YB - YF) * (i + 0.5) / 9
        static.append(L.box('beam_y%d' % i, (2 * XW, 0.24, 0.3), (0, y, H - 0.15), wood))
    for i in range(7):
        x = -XW + 2 * XW * (i + 0.5) / 7
        static.append(L.box('beam_x%d' % i, (0.24, YB - YF, 0.3), (x, (YB + YF) / 2, H - 0.15), wood))
    # 背牆的大鐘（看板上方）
    cz = 5.25
    face = L.lathe('clock_face', [(0, 0), (0.62, 0), (0.62, 0.02), (0, 0.02)], 40, fr)
    rim = L.lathe('clock_rim', [(0.6, 0), (0.72, 0), (0.75, 0.05), (0.7, 0.09), (0.62, 0.07), (0.6, 0.03)], 40, brass)
    hands = [L.box('clock_h', (0.04, 0.012, 0.36), (0, 0.03, 0.13), brass), L.box('clock_m', (0.03, 0.012, 0.52), (0, 0.035, 0.22), brass)]
    hands[0].rotation_euler = (0, math.radians(-58), 0)
    hands[1].rotation_euler = (0, math.radians(62), 0)
    for h in hands:
        L.apply_transform(h)
    ticks = []
    for i in range(12):
        a = TAU * i / 12
        t = L.box('tick%d' % i, (0.03, 0.01, 0.09 if i % 3 == 0 else 0.05), (0, 0.025, 0.5), brass)
        t.rotation_euler = (0, a, 0)
        L.apply_transform(t)
        ticks.append(t)
    clock = []
    for o in [face, rim]:
        o.rotation_euler = (math.radians(90), 0, 0)
        L.apply_transform(o)
        clock.append(o)
    clock += hands + ticks
    for o in clock:
        o.location = (0, YB - 0.1, cz)
        if o in (face, rim):
            o.location = (0, YB - 0.01, cz)
        L.apply_transform(o)
    static += clock
    # 背牆中段的深色鑲板（看板後面）
    static.append(L.box('back_panel', (4.3, 0.05, 2.9), (0, YB - 0.03, 2.95), wood, bevel=0.02, segments=1))
    static.append(L.box('back_panel_in', (4.0, 0.02, 2.6), (0, YB - 0.065, 2.95), wall))
    # 單元：一格牆板（壁柱＋上下兩片凸板）、壁燈、吊燈
    pil = [L.box('pil', (0.26, 0.1, 3.9), (0, -0.05, 2.15), wood, bevel=0.01, segments=1),
           L.box('pil_cap', (0.36, 0.16, 0.14), (0, -0.08, 4.0), wood, bevel=0.015, segments=1),
           L.box('pil_base', (0.34, 0.14, 0.32), (0, -0.07, 0.16), wood, bevel=0.01, segments=1),
           L.box('pnl_up', (1.2, 0.035, 2.3), (0.9, -0.02, 2.6), wood, bevel=0.03, segments=2),
           L.box('pnl_lo', (1.2, 0.035, 0.78), (0.9, -0.02, 0.66), wood, bevel=0.025, segments=2)]
    bay = unit('oak_bay', pil)
    # 一格的壁柱在 x＝0、兩片凸板往 +X 長 1.5 公尺；背牆中間（看板後面）留給深色鑲板
    pos = [(x, YB, 0, 0.0) for x in (-7.2, -5.4, -3.6, 2.1, 3.9, 5.7)]
    pos += [(x, YF, 0, 180.0) for x in (7.2, 5.4, 3.6, 1.8, 0.0, -1.8, -3.6, -5.4)]
    for i in range(8):
        pos.append((-XW, YF + 0.2 + 1.8 * i, 0, 90.0))
        pos.append((XW, YB - 0.2 - 1.8 * i, 0, -90.0))
    L.inst(bay, pos)
    # 背牆兩根獨立壁柱夾住中間的鑲板
    static.append(L.box('pil_c1', (0.3, 0.12, 3.9), (-1.95, YB - 0.06, 2.15), wood, bevel=0.01, segments=1))
    # 壁燈（黃銅托架＋乳白燈罩）
    arm = L.tube('sc_arm', [(0, 0, 0), (0, -0.12, 0.02), (0, -0.2, 0.12)], 0.012, sides=6, material=brass)
    plate = L.box('sc_plate', (0.1, 0.02, 0.2), (0, -0.01, 0.02), brass, bevel=0.005, segments=1)
    shade = L.lathe('sc_shade', [(0.0, 0.1), (0.045, 0.11), (0.07, 0.19), (0.06, 0.28), (0, 0.28)], 14, emit)
    shade.location = (0, -0.2, 0.02)
    L.apply_transform(shade)
    sconce = unit('oak_sconce', [arm, plate, shade])
    spos = [(x, YB - 0.1, 2.75, 0.0) for x in (-5.4, -3.6, 3.6, 5.4)]
    for y in (-5.4, -1.8, 1.8, 5.0):
        spos.append((-XW + 0.1, y, 2.75, 90.0))
        spos.append((XW - 0.1, y, 2.75, -90.0))
    L.inst(sconce, spos, cast=0)
    # 黃銅吊燈：一圈燈臂＋燭形燈泡
    ring = L.tube('ch_ring', [(0.85 * math.cos(TAU * i / 32), 0.85 * math.sin(TAU * i / 32), 0) for i in range(32)], 0.025, sides=8, material=brass, closed=True)
    ring2 = L.tube('ch_ring2', [(0.45 * math.cos(TAU * i / 24), 0.45 * math.sin(TAU * i / 24), 0.32) for i in range(24)], 0.018, sides=6, material=brass, closed=True)
    hub = L.lathe('ch_hub', [(0, -0.35), (0.07, -0.3), (0.11, -0.1), (0.08, 0.2), (0.05, 0.5), (0.03, 0.6), (0, 0.62)], 12, brass)
    chain = L.tube('ch_chain', [(0, 0, 0.6), (0, 0, 3.0)], 0.012, sides=5, material=brass)
    arms, cups, bulbs = [], [], []
    for i in range(12):
        a = TAU * i / 12
        c, s = math.cos(a), math.sin(a)
        arms.append(L.tube('ch_arm%d' % i, [(0.08 * c, 0.08 * s, -0.1), (0.55 * c, 0.55 * s, -0.12), (0.85 * c, 0.85 * s, 0.0), (0.85 * c, 0.85 * s, 0.06)], 0.012, sides=5, material=brass))
        cup = L.lathe('ch_cup%d' % i, [(0, 0), (0.04, 0.0), (0.05, 0.04), (0.02, 0.05), (0, 0.05)], 10, brass)
        cup.location = (0.85 * c, 0.85 * s, 0.04)
        L.apply_transform(cup)
        cups.append(cup)
        bulbs.append((0.85 * c, 0.85 * s, 0.13))
    bl = lamp_bulbs('ch_bulbs', bulbs, 0.035, emit)
    chand = unit('oak_chandelier', [ring, ring2, hub, chain] + arms + cups + [bl])
    L.inst(chand, [(0, 2.6, 4.75, 0.0), (0, -4.6, 4.75, 15.0)], cast=0, lamp_z=0.13)
    st = L.join('hall_static', static)
    return st


# ───────────────────────── 緋紅書院 ─────────────────────────
def crimson():
    H = 7.2
    fl = M('h_floor', '#3a2418', rough=0.5)
    dark = M('h_wall', '#24140f', rough=0.7)
    wood = M('h_wood', '#4a2419', rough=0.45)
    books = M('h_books', '#6a2a2a', rough=0.8)
    drape = M('h_drape', '#5a1424', rough=0.9)
    bronze = M('h_trim', '#9a6a3a', metallic=1, rough=0.35)
    rug = M('h_rug', '#4a1420', rough=0.95)
    ceil = M('h_ceil', '#2a140f', rough=0.7)
    emit = M('h_emit', '#ffcf98', emission='#ffcf98', strength=6)
    static = [floor('floor', fl), back_wall('wall_b', 0, H, dark), front_wall('wall_f', 0, H, dark), side_wall('wall_l', -1, 0, H, dark), side_wall('wall_r', 1, 0, H, dark), ceiling('ceil', H, ceil)]
    static.append(quad('rug', (-5.8, -3.6, 0.004), (5.8, -3.6, 0.004), (5.8, 0.4, 0.004), (-5.8, 0.4, 0.004), rug, uv='top'))
    static.append(L.tube('rug_line', [(-5.6, -3.4, 0.006), (5.6, -3.4, 0.006), (5.6, 0.2, 0.006), (-5.6, 0.2, 0.006)], 0.01, sides=4, material=bronze, closed=True))
    D = 0.34                                    # 書架深度
    GZ = 4.62                                   # 二樓迴廊高度（在隊旗上緣之上）
    GAP = 3.05                                  # 背牆中間不放書的半寬
    levels = [0.35 + 0.42 * i for i in range(10)] + [GZ + 0.2 + 0.42 * i for i in range(6)]
    levels = [z for z in levels if z < H - 0.5]
    # 書：每一層一長條（正面貼書背貼圖，網頁端 alphaTest 做出高低不一的書頂）
    rnd = random.Random(7)

    def book_row(name, pl, pr, z, h):
        """pl／pr＝從室內看過去的左端、右端 (x, y)；正面朝室內"""
        u0 = rnd.random() * 8
        L_ = math.hypot(pr[0] - pl[0], pr[1] - pl[1])
        v = [(pl[0], pl[1], z), (pr[0], pr[1], z), (pr[0], pr[1], z + h), (pl[0], pl[1], z + h)]
        ob = L.obj(name, v, [(0, 1, 2, 3)], books, smooth=False, uv=None)
        lay = ob.data.uv_layers.new(name='UVMap')
        uvs = [(u0, 0), (u0 + L_ / 2.0, 0), (u0 + L_ / 2.0, 1), (u0, 1)]
        for li in ob.data.polygons[0].loop_indices:
            lay.data[li].uv = uvs[ob.data.loops[li].vertex_index]
        return ob
    rows = []
    for i, z in enumerate(levels):
        hh = 0.38
        # 背牆：中間 |x|<GAP 是帷幕、計時看板與徽章，不放書
        yb, yf, xl, xr = YB - D + 0.06, YF + D - 0.06, -XW + D - 0.06, XW - D + 0.06
        for (a, b) in ((-XW + 0.05, -GAP), (GAP, XW - 0.05)):
            rows.append(book_row('bk_b%d_%d' % (i, a > 0), (a, yb), (b, yb), z + 0.02, hh))
        rows.append(book_row('bk_f%d' % i, (XW - 0.05, yf), (-XW + 0.05, yf), z + 0.02, hh))
        rows.append(book_row('bk_l%d' % i, (xl, YF + 0.05), (xl, YB - 0.05), z + 0.02, hh))
        rows.append(book_row('bk_r%d' % i, (xr, YB - 0.05), (xr, YF + 0.05), z + 0.02, hh))
    static.append(L.join('books', rows))
    # 層板（一長條）
    for i, z in enumerate(levels + [levels[-1] + 0.42]):
        for (a, b) in ((-XW, -GAP), (GAP, XW)):
            static.append(L.box('sh_b%d_%d' % (i, a > 0), (b - a, D, 0.03), ((a + b) / 2, YB - D / 2, z), wood))
        static.append(L.box('sh_f%d' % i, (2 * XW, D, 0.03), (0, YF + D / 2, z), wood))
        for sx in (-1, 1):
            static.append(L.box('sh_s%d_%d' % (i, sx), (D, YB - YF, 0.03), (sx * (XW - D / 2), (YB + YF) / 2, z), wood))
    # 直立的隔板：單元（每 1.05 公尺一片）
    stile = L.box('stile', (0.05, D + 0.03, H), (0, -(D + 0.03) / 2, H / 2), wood)
    sp = []
    x = -XW + 0.6
    while x < XW - 0.3:
        if abs(x) > GAP:
            sp.append((x, YB, 0, 0.0))
        sp.append((x, YF, 0, 180.0))
        x += 1.05
    y = YF + 0.6
    while y < YB - 0.3:
        sp.append((-XW, y, 0, 90.0))
        sp.append((XW, y, 0, -90.0))
        y += 1.05
    L.inst(stile, sp)
    # 背牆中間：深色鑲板＋古銅徽章，兩側酒紅絲絨帷幕
    static.append(L.box('bk_panel', (2 * GAP, 0.06, H), (0, YB - 0.03, H / 2), wood))
    medal = L.lathe('crest', [(0, 0), (0.5, 0), (0.55, 0.03), (0.5, 0.07), (0.36, 0.09), (0, 0.1)], 36, bronze)
    medal.rotation_euler = (math.radians(90), 0, 0)
    medal.location = (0, YB - 0.06, 5.5)
    L.apply_transform(medal)
    static.append(medal)
    for sx in (-1, 1):
        d = L.wavy_sheet('drape%d' % sx, 1.5, GZ - 0.05, 22, 6, 0.07, 6.5, drape, origin=(sx * 2.15, YB - 0.22, GZ - 0.02), uv_full=False, taper=-0.18)
        L.fix_normals(d)
        if d.data.polygons[len(d.data.polygons) // 2].normal.y > 0:
            L.fix_normals(d, inside=True)
        static.append(d)
    static.append(L.box('valance', (5.4, 0.18, 0.42), (0, YB - 0.2, GZ + 0.12), drape, bevel=0.03, segments=2))
    static.append(L.box('valance_line', (5.42, 0.02, 0.03), (0, YB - 0.3, GZ - 0.06), bronze))
    # 二樓迴廊：樓板＋黃銅欄杆（扶手一長條、欄杆柱是單元）
    GD = 0.62
    static.append(L.box('gal_b1', (XW - 2.2, GD, 0.16), (-(XW + 2.2) / 2, YB - D - GD / 2, GZ - 0.08), wood))
    static.append(L.box('gal_b2', (XW - 2.2, GD, 0.16), ((XW + 2.2) / 2, YB - D - GD / 2, GZ - 0.08), wood))
    for sx in (-1, 1):
        static.append(L.box('gal_s%d' % sx, (GD, YB - YF - 0.4, 0.16), (sx * (XW - D - GD / 2), (YB + YF) / 2 - 0.2, GZ - 0.08), wood))
    rail_pts = [(-2.2, YB - D - GD, GZ + 0.9), (-XW + D + GD, YB - D - GD, GZ + 0.9), (-XW + D + GD, YF + 0.4, GZ + 0.9)]
    static.append(L.tube('rail_l', rail_pts, 0.022, sides=8, material=bronze))
    static.append(L.tube('rail_r', [(-x, y, z) for x, y, z in rail_pts], 0.022, sides=8, material=bronze))
    bal = L.tube('baluster', [(0, 0, 0), (0, 0, 0.9)], 0.0, sides=6, material=bronze, radii=[0.012, 0.012])
    bp = []
    x = -2.3
    while x > -XW + D + GD:
        bp.append((x, YB - D - GD, GZ, 0.0))
        bp.append((-x, YB - D - GD, GZ, 0.0))
        x -= 0.24
    y = YB - D - GD - 0.1
    while y > YF + 0.4:
        bp.append((-XW + D + GD, y, GZ, 0.0))
        bp.append((XW - D - GD, y, GZ, 0.0))
        y -= 0.24
    L.inst(bal, bp, cast=0)
    # 古銅吊燈：中間一座大的（多層燈罩），評審席上方兩盞小的
    ring = L.tube('cl_ring', [(1.0 * math.cos(TAU * i / 32), 1.0 * math.sin(TAU * i / 32), 0) for i in range(32)], 0.03, sides=8, material=bronze, closed=True)
    hub = L.lathe('cl_hub', [(0, -0.5), (0.09, -0.42), (0.14, -0.15), (0.1, 0.25), (0.05, 0.6), (0, 0.65)], 12, bronze)
    chain = L.tube('cl_chain', [(0, 0, 0.6), (0, 0, 3.0)], 0.014, sides=5, material=bronze)
    parts = [ring, hub, chain]
    bulbs = []
    for i in range(8):
        a = TAU * (i + 0.5) / 8
        c, s = math.cos(a), math.sin(a)
        parts.append(L.tube('cl_arm%d' % i, [(0.1 * c, 0.1 * s, -0.2), (0.7 * c, 0.7 * s, -0.22), (1.0 * c, 1.0 * s, -0.05), (1.0 * c, 1.0 * s, 0.0)], 0.014, sides=5, material=bronze))
        sh = L.lathe('cl_shade%d' % i, [(0.0, 0.0), (0.06, 0.0), (0.1, 0.12), (0.12, 0.2), (0.0, 0.2)], 12, emit)
        sh.location = (1.0 * c, 1.0 * s, 0.0)
        L.apply_transform(sh)
        parts.append(sh)
    chand = unit('cr_chandelier', parts)
    L.inst(chand, [(0, 2.4, 5.35, 0.0), (0, -4.8, 5.35, 22.0)], cast=0, lamp_z=0.1)
    # 書梯：兩側書牆各靠一座
    lad = []
    for sx in (-0.24, 0.24):
        lad.append(L.box('ld_rail%d' % (sx > 0), (0.05, 0.05, 4.4), (sx, 0, 2.2), wood))
    for i in range(12):
        lad.append(L.box('ld_rung%d' % i, (0.48, 0.035, 0.035), (0, 0, 0.3 + 0.35 * i), bronze))
    lad.append(L.tube('ld_top', [(-0.3, 0.05, 4.4), (0.3, 0.05, 4.4)], 0.018, sides=6, material=bronze))
    ladder = unit('cr_ladder', lad)
    ladder.rotation_euler = (math.radians(-12), 0, 0)
    L.apply_transform(ladder)
    L.inst(ladder, [(-XW + D + 0.92, 3.2, 0, 90.0), (XW - D - 0.92, -5.6, 0, -90.0)])
    st = L.join('hall_static', static)
    return st


# ───────────────────────── 月光講堂 ─────────────────────────
def moon():
    H = 9.4
    fl = M('h_floor', '#2a2f38', rough=0.5)
    stone = M('h_stone', '#6d7482', rough=0.85)
    stone2 = M('h_wall2', '#4a5060', rough=0.9)
    win = M('h_glass', '#5a78b0', emission='#5a78b0', strength=1)
    mwin = M('h_moonwin', '#7a98d0', emission='#7a98d0', strength=1.5)
    iron = M('h_metal', '#1a1a1c', metallic=1, rough=0.5)
    emit = M('h_emit', '#ffc890', emission='#ffc890', strength=6)
    rug = M('h_rug', '#1e2a40', rough=0.95)
    static = [floor('floor', fl)]
    T = 0.4
    # 牆：一塊有厚度的石板，窗洞用布林運算切出來（窗台、側面的深度自然就有了）
    WB = [(0.0, 2.3, 1.3, 6.0, 8.3), (-4.5, 1.7, 1.6, 5.4, 7.3), (4.5, 1.7, 1.6, 5.4, 7.3)]       # 背牆：cx, 寬, 窗台, 起拱, 拱頂
    WS = [-5.6, -2.3, 1.0, 4.3]                                                                       # 側牆窗的 y
    bw = L.box('wall_b', (2 * XW + 2 * T, T, H), (0, YB + T / 2, H / 2), stone)
    cuts = [slab_from_outline('cutb%d' % i, window_outline(w, sill, sp, ap, 'pointed', 10, cx), YB - 0.1, YB + T + 0.1, stone) for i, (cx, w, sill, sp, ap) in enumerate(WB)]
    cut(bw, cuts)
    static.append(bw)
    for sx in (-1, 1):
        sw = L.box('wall_s%d' % sx, (T, YB - YF + 2 * T, H), (sx * (XW + T / 2), (YB + YF) / 2, H / 2), stone)
        cs = []
        for i, y in enumerate(WS):
            c = slab_from_outline('cuts%d_%d' % (sx, i), window_outline(1.5, 1.8, 5.2, 7.0, 'pointed', 10, 0.0), -T / 2 - 0.1, T / 2 + 0.1, stone)
            c.rotation_euler = (0, 0, math.radians(90))
            c.location = (sx * (XW + T / 2), y, 0)
            L.apply_transform(c)
            cs.append(c)
        cut(sw, cs)
        static.append(sw)
    static.append(L.box('wall_f', (2 * XW + 2 * T, T, H), (0, YF - T / 2, H / 2), stone))
    # 窗玻璃（網頁端換成月夜的天色；中間那扇畫了月亮）與窗格
    for i, (cx, w, sill, sp, ap) in enumerate(WB):
        o = window_outline(w, sill, sp, ap, 'pointed', 10, cx)
        g = slab_from_outline('glass_b%d' % i, o, YB + T * 0.55, YB + T * 0.56, mwin if i == 0 else win)
        L.uv_fit(g, axis='y')
        static.append(g)
        static.append(frame_tube('mul_b%d' % i, [(cx, sill), (cx, sp + (ap - sp) * 0.45)], YB + T * 0.5, 0.035, stone, sides=6))
        static.append(frame_tube('tr_b%d' % i, [(cx - w / 2, sp), (cx + w / 2, sp)], YB + T * 0.5, 0.03, stone, sides=6))
        for k in range(1, 4):
            zz = sill + (sp - sill) * k / 4
            static.append(frame_tube('lead_b%d_%d' % (i, k), [(cx - w / 2, zz), (cx + w / 2, zz)], YB + T * 0.5, 0.012, iron, sides=4))
        rr = w * 0.2
        static.append(frame_tube('rose_b%d' % i, [(cx + rr * math.cos(TAU * j / 20), sp + (ap - sp) * 0.48 + rr * math.sin(TAU * j / 20)) for j in range(20)], YB + T * 0.5, 0.028, stone, closed=True))
    for sx in (-1, 1):
        for i, y in enumerate(WS):
            o = window_outline(1.5, 1.8, 5.2, 7.0, 'pointed', 10, 0.0)
            g = slab_from_outline('glass_s%d_%d' % (sx, i), o, -0.005, 0.005, win)
            L.uv_fit(g, axis='y')
            mu = frame_tube('mul_s%d_%d' % (sx, i), [(0, 1.8), (0, 6.0)], 0, 0.03, stone)
            tr = frame_tube('tr_s%d_%d' % (sx, i), [(-0.75, 5.2), (0.75, 5.2)], 0, 0.028, stone)
            le = [frame_tube('le_s%d_%d_%d' % (sx, i, k), [(-0.75, 1.8 + 0.85 * k), (0.75, 1.8 + 0.85 * k)], 0, 0.01, iron, sides=4) for k in range(1, 4)]
            for ob in [g, mu, tr] + le:
                ob.rotation_euler = (0, 0, math.radians(90 if sx < 0 else -90))
                ob.location = (sx * (XW + T * 0.5), y, 0)
                L.apply_transform(ob)
                static.append(ob)
    # 尖拱頂：沿 Y 掃出的拱面（從側牆頂 6.2 起拱，拱頂 9.4）
    prof = pointed(2 * XW, 6.2, H, 14)
    vv, ff = [], []
    ny = 12
    for j in range(ny + 1):
        y = YF + (YB - YF) * j / ny
        for (x, z) in prof:
            vv.append((x, y, z))
    n = len(prof)
    for j in range(ny):
        for i in range(n - 1):
            a = j * n + i
            ff.append((a, a + n, a + n + 1, a + 1))
    vault = orient(L.obj('vault', vv, ff, stone2, smooth=True, sharp=50, uv='box'), lambda c: (-c.x, 0, -1.0))
    static.append(vault)
    static.append(L.box('vault_fill_b', (2 * XW, 0.2, H - 6.2), (0, YB + 0.1, (H + 6.2) / 2), stone2))
    # 地上：中間一條深藍的長毯
    static.append(quad('runner', (-0.75, YF, 0.004), (0.75, YF, 0.004), (0.75, 0.2, 0.004), (-0.75, 0.2, 0.004), rug, uv='top'))
    # 束柱（窗與窗之間）與尖拱肋：單元
    shafts = []
    for (dx, dy, r) in ((0, -0.12, 0.17), (-0.2, -0.05, 0.1), (0.2, -0.05, 0.1)):
        s = L.lathe('pier_s', [(r, 0), (r, 6.2), (0, 6.2)], 12, stone)
        s.location = (dx, dy, 0)
        L.apply_transform(s)
        shafts.append(s)
    shafts.append(L.box('pier_base', (0.66, 0.42, 0.5), (0, -0.12, 0.25), stone, bevel=0.03, segments=1))
    cap = L.lathe('pier_cap', [(0.18, 0), (0.3, 0.18), (0.34, 0.3), (0, 0.3)], 12, stone)
    cap.location = (0, -0.12, 6.0)
    L.apply_transform(cap)
    shafts.append(cap)
    pier = unit('mo_pier', shafts)
    pp = []
    for y in [YF + 0.55] + [(WS[i] + WS[i + 1]) / 2 for i in range(len(WS) - 1)] + [WS[0] - 1.65, WS[-1] + 1.65]:
        pp.append((-XW, y, 0, 90.0))
        pp.append((XW, y, 0, -90.0))
    for x in (-6.8, -2.25, 2.25, 6.8):
        pp.append((x, YB, 0, 0.0))
    L.inst(pier, pp)
    rib = frame_tube('mo_rib', prof, 0, 0.13, stone2, sides=6)
    L.inst(rib, [(0, y, 0, 0.0) for _, y, _, a in pp if a == 90.0])
    # 鐵燭台：舞台兩側後方各一座
    cand = [L.lathe('cd_foot', [(0, 0), (0.32, 0), (0.3, 0.05), (0.06, 0.2), (0, 0.2)], 10, iron),
            L.tube('cd_stem', [(0, 0, 0.2), (0, 0, 2.2)], 0.03, sides=6, material=iron),
            L.tube('cd_bar', [(-0.42, 0, 2.2), (0.42, 0, 2.2)], 0.02, sides=6, material=iron)]
    flames = []
    for k, x in enumerate((-0.42, -0.21, 0.0, 0.21, 0.42)):
        zt = 2.2 + (0.18 if k % 2 == 0 else 0.1)
        cand.append(L.tube('cd_c%d' % k, [(x, 0, 2.2), (x, 0, zt)], 0.022, sides=8, material=M('h_wax', '#efe6d4', rough=0.5)))
        flames.append((x, 0, zt + 0.05))
    cand.append(lamp_bulbs('cd_flame', flames, 0.025, emit))
    cdl = unit('mo_candelabra', cand)
    L.inst(cdl, [(-4.55, 5.75, 0.3, 0.0), (4.55, 5.75, 0.3, 0.0)], cast=0, lamp_z=2.42)
    st = L.join('hall_static', static)
    return st


# ───────────────────────── 霓虹議事廳 ─────────────────────────
def neon():
    H = 6.2
    fl = M('h_floor', '#0a0f1e', rough=0.15)
    wall = M('h_wall', '#0d1428', rough=0.4)
    glow = M('h_glow', '#1a2a6a', emission='#1a2a6a', strength=1)
    fin = M('h_fin', '#9fd8ff', rough=0.05, alpha=0.3, transmission=1)
    emit = M('h_emit', '#6fe3ff', emission='#6fe3ff', strength=5)
    emit2 = M('h_emit2', '#d9f6ff', emission='#d9f6ff', strength=6)
    metal = M('h_metal', '#1a1f2a', metallic=1, rough=0.3)
    ceil = M('h_ceil', '#060912', rough=0.6)
    static = [floor('floor', fl), front_wall('wall_f', 0, H, wall), side_wall('wall_l', -1, 0, H, wall), side_wall('wall_r', 1, 0, H, wall), ceiling('ceil', H, ceil)]
    # 背牆：一整片背光（網頁端畫成藍→紫的漸層），前面一排液態玻璃鰭片
    bg = back_wall('wall_glow', 0, H, glow)
    L.uv_fit(bg, axis='y')
    static.append(bg)
    static += wall_run(0.0, metal, (0.06, 0.12), 'base', back=False)
    static += wall_run(0.12, emit, (0.02, 0.02), 'base_line', back=False, inset=0.06)
    static += wall_run(4.9, emit, (0.02, 0.025), 'top_line', back=False, inset=0.02)
    # 鰭片：扭轉的弧面玻璃（有厚度），單元
    vv, ff = [], []
    nz, nx = 10, 5
    for j in range(nz + 1):
        z = 0.3 + 4.7 * j / nz
        tw = math.radians(-25 + 50 * j / nz)
        for side in (-1, 1):
            for i in range(nx + 1):
                u = -0.28 + 0.56 * i / nx
                yy = 0.08 * math.cos(u / 0.28 * math.pi / 2) * 1.0 + side * 0.012
                x, y = u * math.cos(tw) - yy * math.sin(tw), u * math.sin(tw) + yy * math.cos(tw)
                vv.append((x, y, z))
    row = 2 * (nx + 1)
    for j in range(nz):
        for i in range(nx):
            a = j * row + i
            ff.append((a, a + 1, a + row + 1, a + row))
            b = a + nx + 1
            ff.append((b, b + row, b + row + 1, b + 1))
        a0, a1 = j * row, j * row + nx
        b0, b1 = a0 + nx + 1, a1 + nx + 1
        ff.append((a0, a0 + row, b0 + row, b0))
        ff.append((a1, b1, b1 + row, a1 + row))
    f = L.obj('ne_fin', vv, ff, fin, smooth=True, sharp=60, uv=None)
    L.fix_normals(f)
    fp = []
    for k in range(13):
        x = -6.6 + 1.1 * k
        fp.append((x, YB - 0.36, 0.0, (k % 2) * 180.0 + (k - 6) * 3.0))
    L.inst(f, fp, cast=0)
    # 側牆：直立燈條（單元）與牆板分隔
    strip = L.box('ne_strip', (0.035, 0.03, 4.6), (0, -0.02, 2.55), emit)
    spos = []
    y = YF + 0.9
    while y < YB - 0.4:
        spos.append((-XW, y, 0, 90.0))
        spos.append((XW, y, 0, -90.0))
        y += 1.3
    for x in (-5.0, -2.5, 0.0, 2.5, 5.0):
        spos.append((x, YF, 0, 180.0))
    L.inst(strip, spos, cast=0)
    # 天花板：舞台上方的光環＋一道道燈槽
    halo = L.tube('halo', [(2.7 * math.cos(TAU * i / 64), 2.4 + 2.7 * math.sin(TAU * i / 64), 5.1) for i in range(64)], 0.045, sides=8, material=emit2, closed=True)
    halo2 = L.tube('halo2', [(2.85 * math.cos(TAU * i / 64), 2.4 + 2.85 * math.sin(TAU * i / 64), 5.12) for i in range(64)], 0.02, sides=6, material=metal, closed=True)
    static += [halo, halo2]
    for k in range(4):
        a = TAU * (k + 0.5) / 4
        static.append(L.tube('halo_cable%d' % k, [(2.75 * math.cos(a), 2.4 + 2.75 * math.sin(a), 5.12), (2.75 * math.cos(a), 2.4 + 2.75 * math.sin(a), H)], 0.006, sides=4, material=metal))
    for k in range(6):
        y = YF + 1.2 + 2.3 * k
        if 0.0 < y < 5.4:
            continue
        static.append(L.box('slot%d' % k, (9.0, 0.08, 0.03), (0, y, H - 0.02), emit2))
    # 地面：舞台前緣與走道的嵌線
    static.append(quad('inlay_f', (-5.2, -0.72, 0.003), (5.2, -0.72, 0.003), (5.2, -0.69, 0.003), (-5.2, -0.69, 0.003), emit, uv=None))
    for sx in (-1, 1):
        static.append(quad('inlay_a%d' % sx, (sx * 0.62 - 0.015, YF, 0.003), (sx * 0.62 + 0.015, YF, 0.003), (sx * 0.62 + 0.015, -3.25, 0.003), (sx * 0.62 - 0.015, -3.25, 0.003), emit, uv=None))
    # 舞台上：一圈發光的細環（辯論席弧心）
    ring = []
    rv, rf = [], []
    for i in range(65):
        a = math.radians(32 + 116 * i / 64)
        for r in (1.62, 1.65):
            rv.append((r * math.cos(a), 0.9 + r * math.sin(a), 0.303))
    for i in range(64):
        a = i * 2
        rf.append((a, a + 1, a + 3, a + 2))
    static.append(L.obj('stage_ring', rv, rf, emit, smooth=False, uv=None))
    st = L.join('hall_static', static)
    return st


# ───────────────────────── 大理石圓廳 ─────────────────────────
def marble():
    CY, RW = -0.6, 8.6
    fl = M('h_floor', '#e8dfcf', rough=0.25)
    inlay = M('h_inlay', '#2a2622', rough=0.2)
    wall = M('h_wall', '#e2d8c6', rough=0.4)
    niche = M('h_wall2', '#cbbfa8', rough=0.5)
    col = M('h_stone', '#efe7d8', rough=0.35)
    dome = M('h_dome', '#d8ccb6', rough=0.7)
    sky = M('h_sky', '#fff1d8', emission='#fff1d8', strength=3)
    gold = M('h_trim', '#c9a764', metallic=1, rough=0.3)
    static = []
    # 圓形地板（多邊形）＋嵌線
    seg = 64
    fv = [(0, CY, 0)] + [(RW * math.cos(TAU * i / seg), CY + RW * math.sin(TAU * i / seg), 0) for i in range(seg)]
    ff = [(0, 1 + i, 1 + (i + 1) % seg) for i in range(seg)]
    static.append(L.obj('floor', fv, ff, fl, smooth=False, uv='top'))

    def ring_band(name, r0, r1, z, mat, a0=0, a1=360, n=64):
        v, f = [], []
        for i in range(n + 1):
            a = math.radians(a0 + (a1 - a0) * i / n)
            v += [(r0 * math.cos(a), CY + r0 * math.sin(a), z), (r1 * math.cos(a), CY + r1 * math.sin(a), z)]
        for i in range(n):
            f.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))
        return L.obj(name, v, f, mat, smooth=False, uv='top')
    static.append(ring_band('inlay1', 6.05, 6.2, 0.003, inlay))
    static.append(ring_band('inlay2', 6.32, 6.38, 0.003, gold))
    static.append(ring_band('inlay3', 7.55, 7.7, 0.003, inlay))
    # 圓牆（內側）＋上方的簷口
    WH = 6.6
    wv, wf = [], []
    for i in range(seg + 1):
        a = TAU * i / seg
        wv += [(RW * math.cos(a), CY + RW * math.sin(a), 0), (RW * math.cos(a), CY + RW * math.sin(a), WH)]
    for i in range(seg):
        wf.append((i * 2, i * 2 + 1, i * 2 + 3, i * 2 + 2))
    w = L.obj('wall', wv, wf, wall, smooth=True, sharp=30, uv='ring')
    inward = lambda c: (-c.x, CY - c.y, 0)
    orient(w, inward)
    static.append(w)
    ent = L.lathe('entab', [(RW, 6.0), (RW - 0.55, 6.0), (RW - 0.6, 6.08), (RW - 0.5, 6.3), (RW - 0.75, 6.45), (RW - 0.8, 6.6), (RW, 6.6)], seg, col)
    orient(ent, lambda c: (-c.x, -c.y, 0))
    ent.location = (0, CY, 0)
    L.apply_transform(ent)
    static.append(ent)
    static.append(orient(L.lathe('dado', [(RW, 0.0), (RW - 0.1, 0.0), (RW - 0.1, 0.9), (RW - 0.06, 0.95), (RW, 0.95)], seg, niche), lambda c: (-c.x, -c.y, 0)))
    static[-1].location = (0, CY, 0)
    L.apply_transform(static[-1])
    # 穹頂：壓扁的半球（網頁端貼格子藻井的貼圖）＋天窗
    DH = 4.4
    prof = []
    for i in range(13):
        t = i / 12
        a = t * math.pi / 2
        r = RW * math.cos(a)
        if r < 1.25:
            prof.append((1.25, 6.6 + DH * math.sqrt(max(0, 1 - (1.25 / RW) ** 2))))
            break
        prof.append((r, 6.6 + DH * math.sin(a)))
    d = L.lathe('dome', prof, 48, dome)
    orient(d, lambda c: (-c.x, -c.y, -1.0))
    # 貼圖座標：U＝角度（0…1）、V＝高度比例（0…1）
    lay = d.data.uv_layers.active
    for poly in d.data.polygons:
        cxp = sum(d.data.vertices[d.data.loops[li].vertex_index].co.x for li in poly.loop_indices) / len(poly.loop_indices)
        cyp = sum(d.data.vertices[d.data.loops[li].vertex_index].co.y for li in poly.loop_indices) / len(poly.loop_indices)
        ac = math.atan2(cyp, cxp)
        for li in poly.loop_indices:
            p = d.data.vertices[d.data.loops[li].vertex_index].co
            a = math.atan2(p.y, p.x)
            if a - ac > math.pi:
                a -= TAU
            elif ac - a > math.pi:
                a += TAU
            lay.data[li].uv = ((a / TAU) * 16, (p.z - 6.6) / DH * 4)
    d.location = (0, CY, 0)
    L.apply_transform(d)
    static.append(d)
    top = prof[-1][1]
    ocu = orient(L.lathe('oculus_sky', [(0, top + 0.6), (1.3, top + 0.6), (1.3, top + 0.58)], 32, sky), lambda c: (0, 0, -1))
    ocu.location = (0, CY, 0)
    L.apply_transform(ocu)
    static.append(ocu)
    static.append(orient(L.lathe('oculus_rim', [(1.25, top - 0.02), (1.45, top - 0.02), (1.45, top + 0.12), (1.25, top + 0.6)], 32, col), lambda c: (-c.x, -c.y, -1.0)))
    static[-1].location = (0, CY, 0)
    L.apply_transform(static[-1])
    # 石柱：基座＋有凹槽的柱身＋柱頭，單元；一圈 16 根（正前方鏡頭那幾根拿掉）
    fl_n, R0 = 20, 0.3
    sv, sf = [], []
    rings = 6
    for j in range(rings + 1):
        z = 0.55 + 5.15 * j / rings
        rk = R0 * (1 - 0.1 * j / rings)
        for i in range(fl_n * 2):
            a = TAU * i / (fl_n * 2)
            r = rk * (0.93 if i % 2 else 1.0)
            sv.append((r * math.cos(a), r * math.sin(a), z))
    k = fl_n * 2
    for j in range(rings):
        for i in range(k):
            a, b = j * k + i, j * k + (i + 1) % k
            sf.append((a, b, b + k, a + k))
    shaft = L.obj('col_shaft', sv, sf, col, smooth=True, sharp=50, uv='ring')
    L.fix_normals(shaft)
    base = L.lathe('col_base', [(0.42, 0), (0.42, 0.2), (0.38, 0.24), (0.37, 0.34), (0.33, 0.42), (0.31, 0.55), (0, 0.55)], 24, col)
    capt = L.lathe('col_cap', [(0.27, 5.7), (0.3, 5.74), (0.4, 5.82), (0.42, 5.88), (0, 5.88)], 24, col)
    abac = L.box('col_abacus', (0.88, 0.88, 0.12), (0, 0, 5.94), col, bevel=0.015, segments=1)
    column = unit('ma_column', [shaft, base, capt, abac])
    cp = []
    for i in range(18):
        a = TAU * (i + 0.5) / 18 + math.pi / 2
        x, y = 7.55 * math.cos(a), CY + 7.55 * math.sin(a)
        if y < -6.2 and abs(x) < 3.2:
            continue
        cp.append((x, y, 0, 0.0))
    L.inst(column, cp)
    # 柱間的壁龕（拱形淺凹板）：單元
    nic = slab_from_outline('niche', [(-0.85, 1.1)] + round_arch(1.7, 3.6, 12) + [(0.85, 1.1)], -0.04, 0.0, niche)
    shell = L.box('niche_sill', (1.9, 0.12, 0.08), (0, -0.06, 1.06), col, bevel=0.01, segments=1)
    nich = unit('ma_niche', [nic, shell])
    npos = []
    for i in range(18):
        a = TAU * i / 18 + math.pi / 2
        x, y = (RW - 0.02) * math.cos(a), CY + (RW - 0.02) * math.sin(a)
        if y < -6.6 and abs(x) < 3.6:
            continue
        yaw = math.degrees(math.atan2(-x, y - CY))
        npos.append((x, y, 0, yaw))
    L.inst(nich, npos)
    st = L.join('hall_static', static)
    return st


# ───────────────────────── 玻璃溫室 ─────────────────────────
def glass():
    HW, HR = 4.6, 8.4                  # 牆高、屋頂拱頂高
    fl = M('h_floor', '#9a5a3c', rough=0.7)
    path = M('h_stone', '#b8ad98', rough=0.75)
    iron = M('h_metal', '#22282a', metallic=0.8, rough=0.45)
    pane = M('h_glass', '#cfe6dc', rough=0.05, alpha=0.18)
    sky = M('h_sky', '#bcd8c0', emission='#bcd8c0', strength=1)
    leaf = M('h_leaf', '#3e6a3a', rough=0.6, two_sided=True)
    trunk = M('h_wood', '#6a5440', rough=0.8)
    pot = M('h_pot', '#a45a3a', rough=0.7)
    static = [floor('floor', fl)]
    # 中間一條石板走道
    static.append(quad('path', (-1.0, YF, 0.004), (1.0, YF, 0.004), (1.0, 0.0, 0.004), (-1.0, 0.0, 0.004), path, uv='top'))
    # 矮牆（玻璃牆下面的磚石台基）
    sill = 0.6
    static.append(L.box('plinth_b', (2 * XW + 0.4, 0.3, sill), (0, YB + 0.15, sill / 2), path))
    static.append(L.box('plinth_f', (2 * XW + 0.4, 0.3, sill), (0, YF - 0.15, sill / 2), path))
    for sx in (-1, 1):
        static.append(L.box('plinth_s%d' % sx, (0.3, YB - YF, sill), (sx * (XW + 0.15), (YB + YF) / 2, sill / 2), path))
    # 玻璃面（四面牆＋屋頂各一大片）
    static.append(back_wall('pane_b', sill, HW, pane))
    static.append(front_wall('pane_f', sill, HW, pane))
    static.append(side_wall('pane_l', -1, sill, HW, pane))
    static.append(side_wall('pane_r', 1, sill, HW, pane))
    # 屋頂：半橢圓拱沿 Y 掃出（玻璃）
    arch = [(XW * math.cos(math.pi * i / 16), HW + (HR - HW) * math.sin(math.pi * i / 16)) for i in range(17)]
    rv, rf = [], []
    ny = 10
    for j in range(ny + 1):
        y = YF + (YB - YF) * j / ny
        for (x, z) in arch:
            rv.append((x, y, z))
    n = len(arch)
    for j in range(ny):
        for i in range(n - 1):
            a = j * n + i
            rf.append((a, a + n, a + n + 1, a + 1))
    static.append(L.obj('roof', rv, rf, pane, smooth=True, sharp=60, uv='box'))
    # 背牆上方的半圓扇窗：放射狀鐵條
    lun = [(XW * math.cos(math.pi * i / 24), HW + (HR - HW) * math.sin(math.pi * i / 24)) for i in range(25)]
    lv = [(0, YB, HW)] + [(x, YB, z) for x, z in lun]
    static.append(L.obj('lunette', lv, [(0, i + 1, i + 2) for i in range(24)], pane, smooth=False, uv='box'))
    static.append(L.obj('lunette_f', [(0, YF, HW)] + [(x, YF, z) for x, z in lun], [(0, i + 2, i + 1) for i in range(24)], pane, smooth=False, uv='box'))
    for k in range(1, 12):
        a = math.pi * k / 12
        static.append(L.tube('fan%d' % k, [(0, YB - 0.02, HW), (XW * math.cos(a) * 0.98, YB - 0.02, HW + (HR - HW) * math.sin(a) * 0.98)], 0.022, sides=5, material=iron))
    static.append(L.tube('fan_ring', [(1.2 * math.cos(math.pi * i / 12), YB - 0.02, HW + 1.2 * 0.5 * math.sin(math.pi * i / 12)) for i in range(13)], 0.03, sides=5, material=iron))
    # 窗外：一圈花園（網頁端畫的柔焦綠意與天空）
    bv, bf = [], []
    R, cy = 15.0, -0.7
    for i in range(41):
        a = math.radians(-10 + 200 * i / 40)
        for z in (-0.5, 14.0):
            bv.append((R * math.cos(a), cy + R * math.sin(a), z))
    for i in range(40):
        a = i * 2
        bf.append((a, a + 1, a + 3, a + 2))
    bd = L.obj('garden', bv, bf, sky, smooth=True, sharp=None, uv=None)
    L.fix_normals(bd, inside=True)
    L.uv_fit(bd, axis='z')
    lay = bd.data.uv_layers.active
    for poly in bd.data.polygons:
        for li in poly.loop_indices:
            p = bd.data.vertices[bd.data.loops[li].vertex_index].co
            a = math.atan2(p.y - cy, p.x)
            lay.data[li].uv = ((a - math.radians(-10)) / math.radians(200), (p.z + 0.5) / 14.5)
    static.append(bd)
    static.append(L.obj('garden_floor', [(-16, -16, -0.02), (16, -16, -0.02), (16, 16, -0.02), (-16, 16, -0.02)], [(0, 1, 2, 3)], leaf, smooth=False, uv='top'))
    # 鑄鐵：牆面直條、橫條（單元）與屋頂拱肋
    mull = L.box('gl_mullion', (0.05, 0.06, HW - sill), (0, -0.03, (HW + sill) / 2), iron)
    mp = []
    x = -XW + 0.9
    while x < XW - 0.3:
        mp.append((x, YB, 0, 0.0))
        mp.append((x, YF, 0, 180.0))
        x += 0.92
    y = YF + 0.92
    while y < YB - 0.3:
        mp.append((-XW, y, 0, 90.0))
        mp.append((XW, y, 0, -90.0))
        y += 0.92
    L.inst(mull, mp)
    for zz in (sill, 2.0, 3.3, HW):
        static += wall_run(zz - 0.03, iron, (0.07, 0.06), 'tr%d' % int(zz * 10))
    rib = frame_tube('gl_rib', arch, 0, 0.06, iron, sides=6)
    L.inst(rib, [(0, YF + (YB - YF) * j / 9, 0, 0.0) for j in range(10)])
    for k in (3, 6, 8, 10, 13):
        x, z = arch[k]
        static.append(L.tube('purlin%d' % k, [(x, YF, z - 0.02), (x, YB, z - 0.02)], 0.025, sides=5, material=iron))
    # 盆栽：陶盆、棕櫚、蕨類（單元，網頁端排）
    potp = L.lathe('gl_pot', [(0, 0.0), (0.26, 0.0), (0.3, 0.05), (0.36, 0.5), (0.4, 0.52), (0.4, 0.58), (0.34, 0.58), (0.33, 0.5), (0, 0.5)], 18, pot)
    rnd = random.Random(11)
    fr = []
    tv = L.tube('palm_trunk', [(0, 0, 0.45), (0.05, 0.02, 1.4), (0.12, 0.0, 2.3), (0.15, -0.02, 2.75)], 0.0, sides=8, material=trunk, radii=[0.09, 0.075, 0.06, 0.05])
    for i in range(9):
        yaw = TAU * i / 9 + rnd.random() * 0.3
        v, f = L.leaf(1.5, 0.42, bend=0.9, fold=0.25, seg=7, droop=0.8)
        v = L.place(v, yaw=yaw, tilt=math.radians(35 + rnd.random() * 20), roll=0, scale=1.0, offset=(0.15, -0.02, 2.75))
        fr.append((v, f))
    fronds = L.soup('palm_fronds', fr, leaf, smooth=True, uv='box')
    palm = unit('gl_palm', [tv, fronds])
    L.inst(palm, [(-5.7, 5.4, 0.0, 10.0), (5.7, 5.3, 0.0, 140.0), (-6.6, -3.7, 0.0, 80.0), (6.5, -6.2, 0.0, 200.0), (-6.5, -7.0, 0.0, 300.0)])
    fe = []
    for i in range(16):
        yaw = TAU * i / 16 + rnd.random() * 0.4
        v, f = L.leaf(0.75, 0.2, bend=1.2, fold=0.3, seg=6, droop=1.0)
        v = L.place(v, yaw=yaw, tilt=math.radians(20 + rnd.random() * 40), scale=0.8 + rnd.random() * 0.4, offset=(0, 0, 0.5))
        fe.append((v, f))
    fern = L.soup('gl_fern', fe, leaf, smooth=True, uv='box')
    ferns = [(-6.6, 3.7, 0.0, 0.0, 0.9), (6.6, 3.1, 0.0, 70.0, 1.0), (-6.6, 2.4, 0.0, 30.0, 0.85), (6.7, 2.3, 0.0, 120.0, 0.95),
             (-6.9, -4.7, 0.0, 200.0, 0.9), (6.9, -4.3, 0.0, 160.0, 1.0), (-4.4, 6.0, 0.3, 10.0, 0.9), (4.4, 6.0, 0.3, 90.0, 0.9),
             (-1.7, -7.95, 0.6, 0.0, 0.8), (1.7, -7.95, 0.6, 50.0, 0.8)]
    L.inst(fern, [(x, y, z, a, s) for x, y, z, a, s in ferns])
    pots = [(x, y, z, a, 1.0) for x, y, z, a in [(-5.7, 5.4, 0, 0), (5.7, 5.3, 0, 0), (-6.6, -3.7, 0, 0), (6.5, -6.2, 0, 0), (-6.5, -7.0, 0, 0)]]
    pots += [(x, y, z, a, s * 0.8) for x, y, z, a, s in ferns]
    L.inst(potp, pots)
    # 吊掛的花籃（鐵鍊＋一團蕨葉）用蕨類單元另一組
    st = L.join('hall_static', static)
    return st


HALLS = {'oak': oak, 'crimson': crimson, 'moon': moon, 'neon': neon, 'marble': marble, 'glass': glass}


def main():
    args = [a for a in sys.argv[1:] if not a.startswith('--')]
    pv = sys.argv[sys.argv.index('--preview') + 1] if '--preview' in sys.argv else None
    if pv in args:
        args.remove(pv)
    for name in (args or list(HALLS)):
        L.reset()
        HALLS[name]()
        L.export_glb(os.path.join(OUT, 'hall-%s.glb' % name))
        if pv:
            # 預覽：把共用道具也擺進來（不匯出）
            import kit
            kit.mats()
            for f in (kit.build_stage, lambda: kit.build_desk('aff'), lambda: kit.build_desk('neg'), kit.build_lectern, kit.build_bench, kit.build_audience, kit.build_board, kit.build_banners):
                f()
            L.preview(os.path.join(pv, 'pv-hall-%s.png' % name), cam_pos=(0, -6.0, 3.3), look=(0, 2.6, 1.1), lens=24, size=(624, 480), samples=10,
                      world=(0.02, 0.02, 0.03), lights=[((0, 1, 6.0), 1500, (1, 0.92, 0.8), 4.0), ((0, -5, 4), 600, (0.8, 0.85, 1), 6.0)])


if __name__ == '__main__':
    main()
