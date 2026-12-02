"""薔薇夜宴 Rose Nocturne · 建築（第二輪）：哥德沙龍——酒紅絲絨牆與胡桃木護牆板、黑大理石壁柱與古金柱頭、尖拱窗與尖拱壁龕、
齒飾簷口、黑白菱格大理石地板、金線鑲嵌、壁燈與畫框。
跑法：$BPY tools/blender/space/rose/arch.py [鍵…] → assets/models/space/rose/shell_*.glb、floor.glb、rug.glb、deco.glb"""
import sys, os, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from archkit import *

OUT = out_dir('rose')
PLASTER, WAIN, GOLD, MARB, CREAM, VEL, FLAME, IRON, GLASS = 'plaster_wine', 'walnut_dark', 'gold_antique', 'marble_black', 'plaster_cream', 'velvet_black', 'emissive_amber', 'iron', 'clearGlass'
GPROF = [(0.0, -0.06), (0.03, -0.075), (0.065, -0.05), (0.075, 0.0), (0.065, 0.05), (0.03, 0.075), (0.0, 0.06)]
FPROF = [(0.0, -0.03), (0.02, -0.04), (0.04, -0.02), (0.04, 0.02), (0.02, 0.04), (0.0, 0.03)]


def lancet(cx, base, spring, w):
    return B.arch_outline(w, spring, 12, base, cx)


def pilaster(x, z0=0.0, z1=H - 0.2, r=0.1):
    """壁柱：胡桃基座塊、黑大理石溝槽柱身、古金柱礎與葉飾柱頭。"""
    y = IN - 0.05
    ps = [bx('plinth', 0.3, 0.14, 1.12, x, IN - 0.02, 0.56, WAIN, bev=0.012, uv=0.6),
          bx('cap0', 0.26, 0.12, 0.03, x, y, 1.14, GOLD, bev=0.006, uv=None),
          column('shaft', x, y, 1.15, z1 - 0.16, r, MARB, flutes=8, ridge=0.07, seg=24)]
    cap = B.lathe('capital', [(0.0, z1 - 0.16), (r * 1.05, z1 - 0.16), (r * 1.25, z1 - 0.1), (r * 1.6, z1 - 0.05), (r * 1.75, z1), (0.0, z1)], 28, GOLD, radial=lambda i, t, rr, z: rr * (1 + 0.1 * math.cos(t * 8) * ((z - (z1 - 0.16)) / 0.16)))
    B.move(cap, loc=(x, y, 0))
    ps += [cap, bx('abacus', r * 3.6, 0.2, 0.04, x, IN - 0.04, z1 + 0.02, GOLD, bev=0.006, uv=None),
           bx('shaftring', r * 2.8, 0.18, 0.025, x, y, z1 - 0.2, GOLD, bev=0.004, uv=None)]
    return ps


def sconce(x, z, y=IN):
    """金色雙臂壁燭台：背板、彎臂、燭杯、蠟燭與發光火焰。"""
    ps = [bx('plate', 0.12, 0.03, 0.2, x, y - 0.015, z, GOLD, bev=0.01, uv=None),
          lat('sbell', [(0.0, 0.0), (0.045, 0.0), (0.03, 0.05), (0.02, 0.09), (0.0, 0.1)], GOLD, seg=14, uv=None, sub=0)]
    B.move(ps[1], loc=(x, y - 0.05, z - 0.14))
    arm = tube('arm', [(x - 0.02, y - 0.04, z - 0.04), (x - 0.15, y - 0.12, z - 0.08), (x - 0.19, y - 0.16, z + 0.02)], 0.011, GOLD, res=8)
    arm2 = tube('arm', [(x + 0.02, y - 0.04, z - 0.04), (x + 0.15, y - 0.12, z - 0.08), (x + 0.19, y - 0.16, z + 0.02)], 0.011, GOLD, res=8)
    ps += [arm, arm2]
    for sx in (-0.19, 0.19):
        ps.append(lat('cup', [(0.0, 0.0), (0.028, 0.0), (0.035, 0.03), (0.02, 0.03)], GOLD, seg=12, uv=None, sub=0))
        B.move(ps[-1], loc=(x + sx, y - 0.16, z + 0.02))
        ps.append(cyl('wax', 0.018, 0.13, (x + sx, y - 0.16, z + 0.05), 'wax_cream', 10, uv=None))
        fl = B.uvsphere('flame', 0.017, (x + sx, y - 0.16, z + 0.22), 8, 6, FLAME)
        B.move(fl, scale=(1, 1, 1.9))
        ps.append(fl)
    return ps


def gilt_picture(cx, cz, w, h, art, oval=False):
    """畫框＋畫布（材質 art_*，網頁端畫圖）。"""
    if oval:
        n = 40
        oc = [(cx + w / 2 * math.cos(TAU * i / n), cz + h / 2 * math.sin(TAU * i / n)) for i in range(n)]
    else:
        oc = [(cx - w / 2, cz - h / 2), (cx + w / 2, cz - h / 2), (cx + w / 2, cz + h / 2), (cx - w / 2, cz + h / 2)]
    fr = frame(oc, GPROF, GOLD, y=IN - 0.03)
    cv = B.extrude_outline('canvas', oc, 0.02, art)
    B.move(cv, loc=(0, IN - 0.012, 0))
    B.uv_fit(cv, axis='Y')
    return [fr, cv]


def wall_rose(w, cuts, bars, bays, door=None, windows=(), extra=None, name='Wall', pil=(), art=()):
    body = wall_body(w, cuts + ([door[0]] if door else []), PLASTER, uv=0.9)
    parts = [body]
    # 護牆板：胡桃木基板＋凸起方框＋金色腰線
    wh = 1.05
    base = rbox('wain', (w - 0.02, 0.07, wh), (0, IN - 0.035, wh / 2), WAIN, bev=0.01, uv=0.7, grain='Z')
    if door:
        c = B.extrude_outline('cut_d', door[0], 0.8, WAIN)
        B.boolean(base, c, transfer_materials=False)
        B.apply(base)
        B.remove(*[o for o in bpy.data.objects if o.name.startswith('cut_')])
    parts.append(base)
    n = max(3, int(w / 0.82))
    pw = (w - 0.3) / n
    for k in range(n):
        cx = -w / 2 + 0.15 + (k + 0.5) * pw
        if door and abs(cx - door[1]) < 0.75:
            continue
        if any(abs(cx - p) < 0.2 for p in pil):
            continue
        parts.append(rbox('pn', (pw - 0.14, 0.022, wh - 0.34), (cx, IN - 0.08, wh / 2 + 0.02), WAIN, bev=0.008, uv=0.6, grain='Z'))
        parts.append(frame(B.rect_outline(pw - 0.2, wh - 0.4, 0, 0), FPROF, GOLD, y=IN - 0.085) if False else bx('pf', pw - 0.2, 0.012, 0.014, cx, IN - 0.09, wh / 2 + 0.02 + (wh - 0.4) / 2, GOLD, bev=0.002, uv=None))
        parts.append(bx('pf', pw - 0.2, 0.012, 0.014, cx, IN - 0.09, wh / 2 + 0.02 - (wh - 0.4) / 2, GOLD, bev=0.002, uv=None))
    parts.append(bx('rail', w - 0.02, 0.1, 0.045, 0, IN - 0.05, wh + 0.02, GOLD, bev=0.01, uv=None))
    parts.append(bx('rail2', w - 0.02, 0.08, 0.06, 0, IN - 0.04, wh + 0.07, WAIN, bev=0.012, uv=0.6, grain='X'))
    parts.append(bx('skirt', w - 0.02, 0.1, 0.16, 0, IN - 0.05, 0.08, WAIN, bev=0.015, uv=0.6, grain='X'))
    # 簷口：古金托線、奶油石膏大簷、齒飾
    parts.append(bx('cor1', w, 0.2, 0.07, 0, IN - 0.08, H - 0.17, CREAM, bev=0.012, uv=0.7))
    parts.append(bx('cor2', w, 0.28, 0.07, 0, IN - 0.12, H - 0.1, CREAM, bev=0.015, uv=0.7))
    parts.append(bx('cor3', w, 0.34, 0.05, 0, IN - 0.15, H - 0.035, GOLD, bev=0.01, uv=None))
    parts.append(dentils('dn', -w / 2 + 0.06, w / 2 - 0.06, IN - 0.14, H - 0.2, GOLD, 0.11, 0.05, 0.06, 0.055))
    parts.append(bx('pic', w - 0.04, 0.05, 0.03, 0, IN - 0.03, H - 0.42, GOLD, bev=0.006, uv=None))
    # 壁柱
    for x in pil:
        parts += pilaster(x)
    # 窗：金框、窗櫺
    for oc in cuts:
        parts.append(frame(oc, GPROF, GOLD, y=IN + 0.01))
    for (x, z, sx, sz) in bars:
        parts.append(bx('bar', sx, 0.05, sz, x, 0, z, GOLD, bev=0.006, uv=None))
    # 尖拱壁龕（絲絨底）＋金框
    for (cx, base_z, spring, bw) in bays:
        oc = lancet(cx, base_z, spring, bw)
        parts.append(inset_plate(oc, VEL, y=IN + 0.002, th=0.02, uv=0.5))
        parts.append(frame(oc, GPROF, GOLD, y=IN - 0.005))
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
    cx = -0.9
    cuts = [lancet(cx, 0.95, 0.85, 1.5)]
    bars = [(cx, 1.65, 0.04, 1.6), (cx, 2.0, 1.5, 0.035), (cx, 1.45, 1.5, 0.035), (cx - 0.38, 2.6, 0.03, 0.5), (cx + 0.38, 2.6, 0.03, 0.5)]
    bays = [(1.42, 1.85, 0.3, 0.9)]

    def extra():
        e = []
        e += sconce(0.62, 2.45) + sconce(2.25, 2.45) + sconce(-3.0, 2.85)
        e.append(bx('sill', 1.95, 0.2, 0.05, cx, IN - 0.08, 0.93, MARB, bev=0.01, uv=0.7))
        e.append(bx('sillg', 2.05, 0.22, 0.015, cx, IN - 0.08, 0.96, GOLD, bev=0.004, uv=None))
        # 窗頂的金色山形飾
        for s in (-1, 1):
            e.append(tube('swag', [(cx + s * 0.85, IN - 0.07, 3.0), (cx + s * 0.55, IN - 0.07, 2.88), (cx + s * 0.25, IN - 0.07, 3.0)], 0.012, GOLD, res=8))
        e += gilt_picture(1.42, 2.4, 0.5, 0.7, 'art_moon') if False else []
        return e
    return wall_rose(7.6, cuts, bars, bays, name='WallBack', pil=(-3.55, -2.4, 0.6, 2.25, 3.55), extra=extra), dict(max_tris=40000, closed=False, view=(0.2, -1.8, 0.5))


def build_left():          # local x = -world z；門在 x=-0.9（world z=+0.9）
    cuts = [lancet(1.6, 0.95, 0.6, 0.85)]
    bars = [(1.6, 1.7, 0.035, 1.25), (1.6, 1.62, 0.85, 0.03)]
    dc = -0.9
    door = (lancet(dc, -0.05, 1.45, 1.1), dc, dc + 0.55)
    bays = [(-2.55, 1.35, 0.7, 0.7), (0.3, 1.3, 0.6, 0.6)]

    def extra():
        e = []
        e += gilt_picture(0.12, 1.95, 0.46, 0.66, 'art_lady', oval=True)
        e += sconce(-1.9, 2.4) + sconce(2.9, 2.2)
        return e
    objs = wall_rose(6.24, cuts, bars, [], door=door, name='WallLeft', pil=(-3.0, -1.9, 0.6, 2.35, 3.0), extra=extra)
    lf = door_leaf(door[0], dc, dc + 0.55, 'darkWood_ebony', GOLD, GOLD, name='SM_WallC_door')
    return objs + [lf] + sockets(center=(0, 0, 1.6)), dict(max_tris=40000, closed=False, view=(0.2, -1.8, 0.5))


def build_right():
    cuts = [lancet(-1.4, 0.95, 0.55, 0.78), lancet(1.4, 0.95, 0.55, 0.78)]
    bars = [(-1.4, 1.65, 0.035, 1.2), (1.4, 1.65, 0.035, 1.2), (-1.4, 1.5, 0.78, 0.03), (1.4, 1.5, 0.78, 0.03)]
    return wall_rose(6.24, cuts, bars, [], name='WallRight', pil=(-3.0, 0.0, 3.0)), dict(max_tris=40000, closed=False)


def build_front():
    return wall_rose(7.6, [lancet(-1.8, 0.95, 0.55, 0.78), lancet(1.8, 0.95, 0.55, 0.78)], [(-1.8, 1.65, 0.035, 1.2), (1.8, 1.65, 0.035, 1.2)], [], name='WallFront', pil=(-3.55, 0.0, 3.55)), dict(max_tris=40000, closed=False)


def build_floor():
    W, D, TH = 7.64, 6.24, 0.34
    slab = rbox('slab', (W + 0.3, D + 0.3, TH), (0, 0, -TH / 2), 'blackStone_floor', bev=0.05, seg=2, uv=1.0)
    skirt = rbox('skirt', (W + 0.36, D + 0.36, 0.1), (0, 0, -0.17), GOLD, bev=0.02, uv=None)
    top = rbox('top', (W, D, 0.04), (0, 0, -0.016), 'marble_floor', bev=0.008, uv=1.0)
    parts = [slab, skirt, top]
    z0 = 0.0075
    # 菱格：黑底上的象牙白大理石菱形（斜 45°棋盤）
    s = 0.46
    verts, faces = [], []
    for i in range(-9, 10):
        for j in range(-9, 10):
            if (i + j) % 2:
                continue
            cx, cz = i * s, j * s
            if abs(cx) + s > W / 2 - 0.3 or abs(cz) + s > D / 2 - 0.3:
                continue
            k = len(verts)
            q = s * 0.8
            verts += [(cx - q, cz, z0), (cx, cz - q, z0), (cx + q, cz, z0), (cx, cz + q, z0)]
            faces.append((k, k + 1, k + 2, k + 3))
    dm = B.mesh_obj('diam', verts, faces, 'marble_cream')
    B.uv_box(dm, 0.9)
    parts.append(dm)
    # 邊框：象牙大理石帶＋兩道金線
    for (sx, sy, x, y) in ((W - 0.1, 0.26, 0, D / 2 - 0.13), (W - 0.1, 0.26, 0, -D / 2 + 0.13), (0.26, D - 0.5, W / 2 - 0.13, 0), (0.26, D - 0.5, -W / 2 + 0.13, 0)):
        parts.append(rbox('band', (sx, sy, 0.006), (x, y, 0.0045), 'marble_cream', bev=0.0, uv=0.8))
    for ins in (0.29, 0.34):
        parts.append(rbox('gl', (W - 2 * ins, 0.012, 0.008), (0, D / 2 - ins, z0 + 0.003), GOLD, bev=0.0, uv=None))
        parts.append(rbox('gl', (W - 2 * ins, 0.012, 0.008), (0, -D / 2 + ins, z0 + 0.003), GOLD, bev=0.0, uv=None))
        parts.append(rbox('gl', (0.012, D - 2 * ins, 0.008), (W / 2 - ins, 0, z0 + 0.003), GOLD, bev=0.0, uv=None))
        parts.append(rbox('gl', (0.012, D - 2 * ins, 0.008), (-W / 2 + ins, 0, z0 + 0.003), GOLD, bev=0.0, uv=None))
    f = mk(parts, 'SM_Floor', angle=35)
    return [f], dict(max_tris=6000, closed=False, view=(0.8, -1.4, 0.8))


def build_rug():
    """波斯風長地毯：深酒紅底、象牙／金繡邊、中央菱形徽章；絲絨面是 art_rug 貼圖（網頁端畫花紋），流蘇是另一個材質。"""
    L, Wd = 3.7, 2.6
    r = rbox('rug', (L, Wd, 0.016), (0, 0, 0.008), 'art_rug_rose', bev=0.004, seg=1, uv=None)
    B.uv_fit(r, axis='Z')
    fr = []
    for k in range(34):
        for sx in (-1, 1):
            fr.append(cyl('fr', 0.007, 0.07, (0, 0, 0.0), 'felt_gold', 6, uv=None))
            B.move(fr[-1], rot_deg=(0, 90, 0), loc=(sx * (L / 2 + 0.03), -Wd / 2 + 0.04 + k * (Wd - 0.08) / 33, 0.012))
    m = mk([r], 'SM_Rug', angle=60)
    fm = mk(fr, 'SM_RugFringe', angle=60)
    return [m, fm], dict(max_tris=9000, closed=False)


def build_deco():
    """靜態擺設（一個物件、每材質一個 draw call）：落地花瓶＋玫瑰、書堆、花盆、金色立燈、邊桌、地球儀、胸像與壁龕小物…"""
    ps = []
    rnd = random.Random(7)

    def vase(x, z, h=0.55, mat='ceramic_bone'):
        v = lat('vase', [(0.0, 0.0), (0.11, 0.0), (0.16, 0.12), (0.19, 0.28), (0.12, 0.42), (0.09, h - 0.06), (0.14, h), (0.12, h + 0.01), (0.0, h - 0.02)], mat, seg=28, uv=0.6, sub=1)
        B.move(v, loc=(x, z, 0))
        return v

    def roses(x, z, y0, n=7, spread=0.22):
        o = []
        for i in range(n):
            a = TAU * i / n + rnd.random()
            r = spread * (0.3 + 0.7 * rnd.random())
            px, py, pz = x + math.cos(a) * r * 0.6, z + math.sin(a) * r * 0.6, y0 + 0.28 + rnd.random() * 0.2
            o.append(tube('st', [(x, z, y0), (x + (px - x) * 0.5, z + (py - z) * 0.5, y0 + 0.2), (px, py, pz)], 0.007, 'ceramic_leaf', res=6))
            hd = lat('rose', [(0.0, 0.0), (0.035, 0.0), (0.05, 0.03), (0.04, 0.06), (0.02, 0.07), (0.0, 0.05)], 'velvet_rose' if i % 2 else 'velvet_wine', seg=14, uv=None, sub=0,
                     radial=lambda ii, t, rr, zz: rr * (1 + 0.15 * math.cos(t * 5)))
            B.move(hd, loc=(px, py, pz))
            o.append(hd)
            lf = B.extrude_outline('lf', [(0, 0), (0.05, 0.03), (0.11, 0.0), (0.05, -0.03)], 0.006, 'ceramic_leaf', axis='Z')
            B.move(lf, rot_deg=(0, 0, math.degrees(a)), loc=(px * 0.5 + x * 0.5, py * 0.5 + z * 0.5, y0 + 0.2))
            o.append(lf)
        return o

    # 兩只大花瓶（右前與左前角落，靠近中央走道）
    for (x, z) in ((2.1, 2.8), (-3.2, 2.95)):
        ps.append(vase(x, z, 0.62))
        ps += roses(x, z, 0.5, 8, 0.28)
    # 書堆＋地球儀邊桌（左後，窗旁）
    # 金色大立燭台 ×2 放在地毯兩端不干涉家具
    # 邊桌＋書堆＋花束
    sx, sz = 2.3, -1.85
    top = cyl('sbt', 0.28, 0.03, (sx, sz, 0.64), 'marble_black', 28, uv=0.6)
    leg = lat('sbl', [(0.0, 0.0), (0.2, 0.0), (0.1, 0.05), (0.05, 0.12), (0.045, 0.6), (0.0, 0.62)], 'gold_antique', seg=20, uv=None, sub=1)
    B.move(leg, loc=(sx, sz, 0))
    ps += [top, leg]
    for i, (c, w2, h2) in enumerate((('leather_wine', 0.26, 0.04), ('leather_black', 0.23, 0.035), ('paper_aged', 0.2, 0.03), ('leather_wine', 0.17, 0.03))):
        b = rbox('bk', (w2, 0.18, h2), (sx + 0.03 * (i % 2), sz + 0.02, 0.655 + sum(x[2] for x in (('', 0, 0.04), ('', 0, 0.035), ('', 0, 0.03), ('', 0, 0.03))[:i]) + h2 / 2), c, bev=0.004, uv=0.3)
        B.move(b, rot_deg=(0, 0, 8 * i))
        ps.append(b)
    ps.append(vase(sx - 0.0, sz + 0.0, 0.0) if False else None)
    # 落地金燭台（細長）＋ 左前
    for (x, z) in ((-3.3, -2.15), ):
        pass
    # 靠右牆的大盆蕨類＋圓凳
    pot = lat('pot', [(0.0, 0.0), (0.2, 0.0), (0.27, 0.3), (0.29, 0.34), (0.0, 0.34)], 'ceramic_bone', seg=24, uv=0.6, sub=1)
    fx, fz = 3.32, -1.78
    B.move(pot, loc=(fx, fz, 0))
    ps.append(pot)
    for k in range(18):
        a = TAU * k / 18
        pts = [(fx, fz, 0.33), (fx + math.cos(a) * 0.25, fz + math.sin(a) * 0.25, 0.7 + 0.1 * rnd.random()), (fx + math.cos(a) * 0.5, fz + math.sin(a) * 0.5, 0.55 + 0.15 * rnd.random())]
        ps.append(tube('fern', pts, 0.008, 'ceramic_leaf', res=6))
        lf = B.extrude_outline('fl', [(0, 0), (0.1, 0.03), (0.28, 0.0), (0.1, -0.03)], 0.008, 'ceramic_leaf', axis='Z')
        B.move(lf, rot_deg=(-35, 0, math.degrees(a)), loc=(fx + math.cos(a) * 0.12, fz + math.sin(a) * 0.12, 0.45 + 0.1 * rnd.random()))
        ps.append(lf)
    # —— 第二階段加的擺設：地球儀、絲絨腳凳、落地燭台一對、茶車、鳥籠架、地上的靠墊與書 —— //
    def globe(x, z):
        base = lat('gb', [(0.0, 0.0), (0.17, 0.0), (0.17, 0.03), (0.05, 0.07), (0.03, 0.5), (0.05, 0.56), (0.0, 0.56)], 'gold_antique', seg=20, uv=None, sub=1)
        B.move(base, loc=(x, z, 0))
        ball = B.uvsphere('globe', 0.19, (x, z, 0.82), 24, 16, 'marble_black')
        B.uv_lathe(ball, 0.5)
        ring = ring3d('mer', [(0.2, -0.012), (0.225, -0.012), (0.225, 0.012), (0.2, 0.012)], 32, 'gold_antique')
        B.move(ring, rot_deg=(90, 0, 25), loc=(x, z, 0.82))
        eq = ring3d('eq', [(0.192, -0.006), (0.2, -0.006), (0.2, 0.006), (0.192, 0.006)], 32, 'gold_antique')
        B.move(eq, rot_deg=(20, 0, 0), loc=(x, z, 0.82))
        return [base, ball, ring, eq]

    def ottoman(x, z, ang=0.0):
        seat = rbox('ot', (0.72, 0.46, 0.2), (0, 0, 0.3), 'velvet_wine', bev=0.06, seg=3, uv=0.4)
        skirt = rbox('ot2', (0.7, 0.44, 0.1), (0, 0, 0.16), 'velvet_rose', bev=0.02, uv=0.4)
        o = [seat, skirt]
        for (dx, dy) in ((-0.28, -0.16), (0.28, -0.16), (-0.28, 0.16), (0.28, 0.16)):
            o.append(lat('ol', [(0.0, 0.0), (0.02, 0.0), (0.035, 0.05), (0.03, 0.11), (0.0, 0.11)], 'gold_antique', seg=10, uv=None, sub=0))
            B.move(o[-1], loc=(dx, dy, 0))
        for q in o:
            B.move(q, rot_deg=(0, 0, ang), loc=(x, z, 0))
        return o

    def torchere(x, z, h=1.45):
        st = lat('tc', [(0.0, 0.0), (0.14, 0.0), (0.14, 0.03), (0.05, 0.08), (0.03, 0.3), (0.045, 0.36), (0.025, 0.42), (0.022, h - 0.12), (0.06, h - 0.06), (0.09, h - 0.03), (0.09, h), (0.0, h)], 'gold_antique', seg=18, uv=None, sub=1)
        B.move(st, loc=(x, z, 0))
        wax = cyl('wx', 0.035, 0.22, (x, z, h), 'wax_cream', 12, uv=None)
        fl = B.uvsphere('fl', 1.0, (0, 0, 0), 8, 6, 'emissive_amber')
        B.move(fl, scale=(0.022, 0.022, 0.05), loc=(x, z, h + 0.27))
        return [st, wax, fl]

    def tea_cart(x, z, ang=0.0):
        o = []
        for zz in (0.3, 0.68):
            o.append(rbox('tray', (0.78, 0.44, 0.03), (0, 0, zz), 'marble_black', bev=0.008, uv=0.5))
            o.append(rbox('rim', (0.8, 0.46, 0.02), (0, 0, zz + 0.03), 'gold_antique', bev=0.006, uv=None))
        for (dx, dy) in ((-0.36, -0.2), (0.36, -0.2), (-0.36, 0.2), (0.36, 0.2)):
            o.append(cyl('post', 0.014, 0.74, (dx, dy, 0.06), 'gold_antique', 10, uv=None))
            o.append(B.uvsphere('wh', 0.045, (dx, dy, 0.045), 10, 8, 'gold_antique'))
        pot = lat('tp', [(0.0, 0.0), (0.06, 0.0), (0.09, 0.05), (0.085, 0.11), (0.05, 0.14), (0.02, 0.15), (0.02, 0.17), (0.0, 0.17)], 'ceramic_bone', seg=18, uv=None, sub=1)
        B.move(pot, loc=(-0.15, 0.02, 0.73))
        o.append(pot)
        o.append(tube('spout', [(-0.07, 0.02, 0.78), (-0.01, 0.02, 0.8), (0.02, 0.02, 0.85)], 0.012, 'ceramic_bone', res=5, bres=2))
        for (dx, dy) in ((0.12, -0.08), (0.24, 0.08)):
            cup = lat('cup', [(0.0, 0.0), (0.025, 0.0), (0.04, 0.045), (0.035, 0.045), (0.0, 0.01)], 'ceramic_bone', seg=12, uv=None, sub=0)
            B.move(cup, loc=(dx, dy, 0.735))
            sau = lat('sau', [(0.0, 0.0), (0.06, 0.0), (0.065, 0.008), (0.0, 0.008)], 'gold_antique', seg=12, uv=None, sub=0)
            B.move(sau, loc=(dx, dy, 0.727))
            o += [cup, sau]
        for i, (c, w2) in enumerate((('leather_wine', 0.3), ('leather_black', 0.26), ('paper_aged', 0.22))):
            b = rbox('bk', (w2, 0.2, 0.04), (0.05 + 0.02 * i, 0.0, 0.34 + 0.04 * i + 0.02), c, bev=0.004, uv=0.3)
            o.append(b)
        for q in o:
            B.move(q, rot_deg=(0, 0, ang), loc=(x, z, 0))
        return o

    def birdcage(x, z):
        st = lat('bs', [(0.0, 0.0), (0.16, 0.0), (0.16, 0.03), (0.04, 0.08), (0.02, 1.0), (0.0, 1.0)], 'gold_antique', seg=16, uv=None, sub=1)
        B.move(st, loc=(x, z, 0))
        o = [st, cyl('cb', 0.17, 0.03, (x, z, 1.0), 'gold_antique', 20, uv=None)]
        for k in range(12):
            a = TAU * k / 12
            o.append(tube('bar', [(x + math.cos(a) * 0.16, z + math.sin(a) * 0.16, 1.02), (x + math.cos(a) * 0.16, z + math.sin(a) * 0.16, 1.32), (x + math.cos(a) * 0.09, z + math.sin(a) * 0.09, 1.45), (x, z, 1.5)], 0.005, 'gold_antique', res=6, bres=2))
        o.append(ring3d('cr', [(0.155, 1.17), (0.168, 1.17), (0.168, 1.185), (0.155, 1.185)], 20, 'gold_antique'))
        B.move(o[-1], loc=(x, z, 0))
        o.append(B.uvsphere('top', 0.025, (x, z, 1.52), 8, 6, 'gold_antique'))
        rose = lat('rose', [(0.0, 0.0), (0.05, 0.0), (0.07, 0.04), (0.055, 0.085), (0.03, 0.1), (0.0, 0.075)], 'velvet_rose', seg=14, uv=None, sub=0, radial=lambda ii, t, rr, zz: rr * (1 + 0.15 * math.cos(t * 5)))
        B.move(rose, loc=(x, z, 1.05))
        o.append(rose)
        return o

    def cushion(x, z, col, ang, s=0.34):
        c = rbox('cu', (s, s, 0.1), (0, 0, 0), col, bev=0.045, seg=3, uv=0.4)
        B.move(c, rot_deg=(rnd.uniform(-5, 5), rnd.uniform(-5, 5), ang), loc=(x, z, 0.055))
        return [c]

    ps += globe(-2.55, -0.28)
    ps += ottoman(-1.05, -1.52, 6)
    ps += torchere(0.31, -2.72) + torchere(-2.02, -2.05, 1.3)
    ps += tea_cart(-0.35, 1.5, -12)
    ps += birdcage(-0.25, 2.82)
    ps += cushion(-0.75, 2.45, 'velvet_rose', 25) + cushion(-0.55, 2.62, 'velvet_wine', -15, 0.3)
    # 散落的玫瑰花瓣（扁平小片，12 片）
    for k in range(16):
        x, z = rnd.uniform(-2.4, 2.4), rnd.uniform(-1.8, 2.4)
        lf = B.extrude_outline('pet', [(0, 0), (0.04, 0.03), (0.08, 0.0), (0.04, -0.03)], 0.004, 'velvet_wine' if k % 3 else 'velvet_rose', axis='Z')
        B.move(lf, rot_deg=(0, 0, rnd.uniform(0, 360)), loc=(x, z, 0.012))
        ps.append(lf)
    ps = [p for p in ps if p is not None]
    ps = [flip_y(p) for p in ps]   # 擺設用「房間座標」(x, z) 寫在 Blender 的 (x, y)；匯出前把 y 翻過來
    d = mk(ps, 'SM_RoseDeco', angle=40)
    return [d], dict(max_tris=30000, closed=False, view=(1.0, -1.35, 0.7))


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
