"""深海夢遊 Ocean Dream · 建築（第二輪）：海底艙房——後牆是一整面向外凸出的半圓玻璃觀景艙（黃銅骨架＋半球玻璃穹頂）、
鉚釘鋼板牆與珍珍珠護牆、圓舷窗與艙門、銅管與壓力表、船艙肋骨、扇貝形簷飾、珍珠母貝地板與鸚鵡螺螺旋鑲嵌。
跑法：$BPY tools/blender/space/ocean/arch.py [鍵…] → assets/models/space/ocean/shell_*.glb、floor.glb、rug.glb、deco.glb"""
import sys, os, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from archkit import *

OUT = out_dir('ocean')
PL, WAIN, BRASS, COPPER, TRIM, GLASS, PEARL = 'plaster_navy', 'ceramic_pearl', 'brass', 'copper', 'oak_bleach', 'clearGlass', 'pearl_inlay'
BCX, BR, BH0 = -0.85, 1.5, 1.5          # 後牆觀景艙：圓心 x、半徑、圓柱段高
RIVET = 'brass'


def ring_cut(cx, cz, r, n=40):
    return [(cx + r * math.cos(TAU * i / n), cz + r * math.sin(TAU * i / n)) for i in range(n)]


def porthole(cx, cz, r, parts, bars=True):
    """圓舷窗：黃銅厚框＋螺栓一圈＋十字窗櫺（框的材質是 brass，網頁端會跟著「框色」換色）。"""
    ring = B.lathe('pr', [(r - 0.02, -0.06), (r + 0.11, -0.06), (r + 0.14, -0.03), (r + 0.14, 0.03), (r + 0.11, 0.06), (r - 0.02, 0.06)], 32, BRASS, close=True)
    B.move(ring, loc=(cx, IN - 0.03, cz), rot_deg=(90, 0, 0))
    parts.append(ring)
    nb = max(8, int(r * 22))
    for k in range(nb):
        a = TAU * k / nb
        parts.append(B.uvsphere('bolt', 0.022, (cx + math.cos(a) * (r + 0.075), IN - 0.1, cz + math.sin(a) * (r + 0.075)), 6, 4, BRASS))
    if bars:
        parts.append(bx('b', 2 * r, 0.04, 0.028, cx, 0, cz, BRASS, bev=0.004, uv=None))
        parts.append(bx('b', 0.028, 0.04, 2 * r, cx, 0, cz, BRASS, bev=0.004, uv=None))


def hpipe(x0, x1, y, z, r, mat=COPPER):
    c = cyl('pipe', r, abs(x1 - x0), (0, 0, 0), mat, 14, uv=None)
    B.move(c, rot_deg=(0, 90, 0), loc=(min(x0, x1), y, z))
    return c


def vpipe(x, y, z0, z1, r, mat=COPPER):
    return cyl('vp', r, z1 - z0, (x, y, z0), mat, 14, uv=None)


def flange(x, y, z, r, horizontal=True, mat=BRASS):
    c = cyl('fl', r * 1.5, 0.05, (0, 0, 0), mat, 14, uv=None)
    if horizontal:
        B.move(c, rot_deg=(0, 90, 0), loc=(x, y, z))
    else:
        B.move(c, loc=(x, y, z))
    return c


def gauge(x, z, r=0.17):
    """壓力表：黃銅圈、象牙面、指針、刻度。"""
    ps = []
    ring = B.lathe('gr', [(r - 0.02, -0.02), (r + 0.03, -0.02), (r + 0.045, 0.0), (r + 0.03, 0.03), (r - 0.02, 0.035)], 28, BRASS, close=True)
    B.move(ring, loc=(x, IN - 0.04, z), rot_deg=(90, 0, 0))
    face = cyl('gf', r, 0.01, (0, 0, 0), 'ceramic_pearl', 28, uv=None)
    B.move(face, loc=(x, IN - 0.012, z), rot_deg=(90, 0, 0))
    nd = bx('nd', 0.01, 0.006, r * 0.8, x + 0.03, IN - 0.04, z + r * 0.35, 'lacquer_navy', bev=0.001, uv=None)
    B.move(nd, rot_deg=(0, 30, 0)) if False else None
    ps += [ring, face, nd]
    for k in range(9):
        a = math.radians(-60 + k * 30)
        t = bx('tk', 0.008, 0.004, r * 0.15, x + math.sin(a) * r * 0.82, IN - 0.02, z + math.cos(a) * r * 0.82, 'lacquer_navy', bev=0.0005, uv=None)
        ps.append(t)
    return ps


def scallops(w, z, y, r=0.2, mat='ceramic_pearl'):
    """扇貝形簷飾：一排半圓垂片（由牆頂垂下）。"""
    n = int(w / (r * 1.6))
    objs = []
    for i in range(n):
        x = -w / 2 + (i + 0.5) * w / n
        oc = [(x + r * 1.0 * math.cos(math.radians(a)), z - r * 1.0 * math.sin(math.radians(a))) for a in range(0, 181, 15)]
        oc = [(x - r, z)] + [(x + r * math.cos(math.radians(a)), z - r * 0.95 * math.sin(math.radians(a))) for a in range(180, -1, -15)] + [(x + r, z)]
        oc = [(x + r, z), (x - r, z)] + [(x - r * math.cos(math.radians(a)), z - r * 0.95 * math.sin(math.radians(a))) for a in range(0, 181, 15)][1:-1]
        o = B.extrude_outline('sc', oc, 0.03, mat)
        B.move(o, loc=(0, y, 0))
        objs.append(o)
    return objs


def hull_rib(x, side=1, z0=H - 1.0):
    """艙壁肋骨：由牆面彎進房內的一根黃銅弧肋＋鉚釘。"""
    pts = [(x, IN - 0.02, z0), (x, IN - 0.07, z0 + 0.5), (x, IN - 0.3, H - 0.15), (x, IN - 0.75, H + 0.05)]
    return [tube('rib', pts, 0.035, BRASS, res=10, radii=[1.2, 1.0, 0.85, 0.7]), B.uvsphere('rv', 0.045, (x, IN - 0.04, z0), 10, 6, BRASS)]


def wall_sub(w, cuts, name, door=None, extra=None, bays=(), top_cut=None):
    allc = list(cuts) + ([door[0]] if door else [])
    body = wall_body(w, allc, PL, uv=0.9)
    parts = [body]
    wh = 0.98
    base = rbox('wain', (w - 0.02, 0.07, wh), (0, IN - 0.035, wh / 2), WAIN, bev=0.012, uv=0.7)
    for i, oc in enumerate(allc):
        c = B.extrude_outline('cut_w%d' % i, oc, 0.8, WAIN)
        B.boolean(base, c, transfer_materials=False)
    B.apply(base)
    B.remove(*[o for o in bpy.data.objects if o.name.startswith('cut_')])
    parts.append(base)
    # 護牆：直條溝線＋鉚釘
    n = int(w / 0.62)
    for k in range(n + 1):
        x = -w / 2 + k * w / n
        if any(oc and min(p[0] for p in oc) - 0.05 < x < max(p[0] for p in oc) + 0.05 for oc in allc if min(p[1] for p in oc) < wh):
            continue
        parts.append(bx('seam', 0.035, 0.03, wh - 0.18, x, IN - 0.085, wh / 2 - 0.0, BRASS, bev=0.004, uv=None))
        for q in range(6):
            parts.append(B.uvsphere('rv', 0.014, (x, IN - 0.105, 0.14 + q * 0.14), 5, 3, BRASS))
    parts.append(bx('rail', w - 0.02, 0.1, 0.05, 0, IN - 0.05, wh + 0.025, TRIM, bev=0.012, uv=0.5, grain='X'))
    parts.append(bx('skirt', w - 0.02, 0.1, 0.12, 0, IN - 0.05, 0.06, TRIM, bev=0.012, uv=0.5, grain='X'))
    parts.append(bx('crown', w, 0.2, 0.1, 0, IN - 0.08, H - 0.07, BRASS, bev=0.02, uv=None))
    parts.append(bx('crown2', w, 0.12, 0.2, 0, IN - 0.05, H - 0.2, WAIN, bev=0.02, uv=None))
    parts += scallops(w - 0.2, H - 0.28, IN - 0.07)
    # 銅管
    parts.append(hpipe(-w / 2 + 0.05, w / 2 - 0.05, IN - 0.1, H - 0.5, 0.035))
    for x in [-w / 2 + 0.6 + k * 1.5 for k in range(int(w / 1.5))]:
        parts.append(flange(x, IN - 0.1, H - 0.5, 0.035))
    for oc in cuts:
        pass
    for e in (extra() if extra else []):
        parts += e if isinstance(e, list) else [e]
    wall = mk(parts, 'SM_' + name, angle=38)
    objs = [wall]
    return objs


def build_back():
    w = 7.6
    cx, R, h0 = BCX, BR, BH0
    op = [(cx - R, -0.1), (cx + R, -0.1), (cx + R, h0)] + [(cx + R * math.cos(math.radians(a)), h0 + R * math.sin(math.radians(a))) for a in range(5, 180, 5)] + [(cx - R, h0)]
    cuts = [op]
    # 後牆上其餘：右側圓舷窗
    cuts.append(ring_cut(2.65, 2.25, 0.4))

    def extra():
        e = []
        porthole(2.65, 2.25, 0.4, e, bars=True)
        e += gauge(2.2, 2.7, 0.16) + gauge(-3.2, 2.7, 0.13)
        # 觀景艙：底座環、肋骨、橫環、玻璃
        ncur = 16
        for i in range(ncur):
            a0, a1 = math.pi * i / ncur, math.pi * (i + 1) / ncur
            am = (a0 + a1) / 2
            ww = 2 * (R + 0.08) * math.sin(math.pi / ncur / 2) * 1.04
            px, py = cx + (R + 0.02) * math.cos(am), 0.12 + (R + 0.02) * math.sin(am)
            seg = bx('curb', ww, 0.16, 0.36, 0, 0, 0, WAIN, bev=0.015, uv=0.5)
            B.move(seg, rot_deg=(0, 0, math.degrees(am) + 90), loc=(px, py, 0.18))
            cap = bx('curbcap', ww, 0.2, 0.04, 0, 0, 0, BRASS, bev=0.01, uv=None)
            B.move(cap, rot_deg=(0, 0, math.degrees(am) + 90), loc=(px, py, 0.38))
            e += [seg, cap]
        nrib = 7
        for i in range(nrib + 1):
            th = math.pi * i / nrib
            pc, ps_ = math.cos(th), math.sin(th)
            pts = [(cx + R * pc, 0.12 + R * ps_, 0.38), (cx + R * pc, 0.12 + R * ps_, h0)]
            for a in range(10, 91, 10):
                ph = math.radians(a)
                pts.append((cx + R * math.cos(ph) * pc, 0.12 + R * math.cos(ph) * ps_, h0 + R * math.sin(ph)))
            e.append(tube('rib', pts, 0.032, BRASS, res=4, bres=2, kind='POLY'))
        for zr in (0.7, h0):
            pts = [(cx + R * math.cos(math.pi * k / 24), 0.12 + R * math.sin(math.pi * k / 24), zr) for k in range(25)]
            e.append(tube('hoop', pts, 0.026, BRASS, res=4, bres=2, kind='POLY'))
        for lat_a in (30, 60):
            ph = math.radians(lat_a)
            pts = [(cx + R * math.cos(ph) * math.cos(math.pi * k / 24), 0.12 + R * math.cos(ph) * math.sin(math.pi * k / 24), h0 + R * math.sin(ph)) for k in range(25)]
            e.append(tube('hoop', pts, 0.022, BRASS, res=4, bres=2, kind='POLY'))
        e.append(B.uvsphere('finial', 0.07, (cx, 0.12, h0 + R + 0.03), 12, 8, BRASS))
        # 穹頂兩側的壁燈
        for x in (cx - R - 0.45, cx + R + 0.45):
            g = B.uvsphere('lamp', 0.11, (x, IN - 0.14, 2.35), 14, 10, 'emissive_aqua')
            e.append(g)
            e.append(bx('arm', 0.05, 0.14, 0.05, x, IN - 0.07, 2.35, BRASS, bev=0.01, uv=None))
            e.append(bx('cage', 0.03, 0.03, 0.27, x - 0.1, IN - 0.14, 2.35, BRASS, bev=0.004, uv=None))
            e.append(bx('cage', 0.03, 0.03, 0.27, x + 0.1, IN - 0.14, 2.35, BRASS, bev=0.004, uv=None))
        for r in (-2.7, 3.55):
            e += hull_rib(r)
        return e
    objs = wall_sub(w, cuts, 'WallBack', extra=extra)
    # 玻璃：圓柱半＋半球穹頂（布林切掉室內那一半）、以及右側舷窗玻璃
    prof = [(R, 0.38), (R, h0)] + [(R * math.cos(math.radians(a)), h0 + R * math.sin(math.radians(a))) for a in range(6, 91, 6)]
    gl = B.lathe('glass', prof, 48, GLASS, close=False)
    B.move(gl, loc=(cx, 0.12, 0))
    cutter = B.box('cutter', (R * 3, R * 1.6, 6), (cx, 0.12 - R * 0.8 - 0.001, 3), None)
    B.boolean(gl, cutter, transfer_materials=False)
    B.apply(gl)
    B.remove(cutter)
    pg = B.extrude_outline('pg', ring_cut(2.65, 2.25, 0.4), 0.02, GLASS)
    g2 = B.join([gl, pg], 'SM_WallBack_glass')
    B.shade(g2, 180)
    objs.append(g2)
    return objs, dict(max_tris=70000, closed=False, view=(0.2, -1.8, 0.5))


def build_left():          # local x = -world z；門在 x=-0.9（world z=+0.9）
    w = 6.24
    cuts = [ring_cut(1.75, 1.95, 0.55), ring_cut(0.42, 2.2, 0.36)]
    dc = -0.9
    door = ([(x + dc, z) for x, z in arch_round(1.1, -0.05, 1.45, 0.62, 16)], dc, dc + 0.55)

    def extra():
        e = []
        porthole(1.75, 1.95, 0.55, e)
        porthole(0.42, 2.2, 0.36, e, bars=False)
        e += gauge(-2.4, 2.65, 0.15) + gauge(2.9, 2.7, 0.14)
        for x in (-2.95, -0.2, 2.6, 3.0):
            e += hull_rib(x)
        # 門上方：艙門名牌（黃銅板）與海浪浮雕
        e.append(bx('plq', 0.9, 0.03, 0.18, dc, IN - 0.03, 2.62, BRASS, bev=0.01, uv=None))
        # 垂直銅管
        e.append(vpipe(2.95, IN - 0.1, 0.0, H - 0.5, 0.04))
        e.append(flange(2.95, IN - 0.1, 1.2, 0.04, horizontal=False))
        # 舵輪（艙壁上的裝飾）
        cxw, czw = -2.4, 1.5
        e.append(B.lathe('wheel', [(0.26, -0.015), (0.3, -0.015), (0.3, 0.015), (0.26, 0.015)], 28, BRASS, close=True))
        B.move(e[-1], loc=(cxw, IN - 0.06, czw), rot_deg=(90, 0, 0))
        for k in range(8):
            a = TAU * k / 8
            sp = bx('sp', 0.02, 0.02, 0.6, 0, 0, 0, BRASS, bev=0.003, uv=None)
            B.move(sp, rot_deg=(0, math.degrees(a), 0), loc=(cxw, IN - 0.06, czw))
            e.append(sp)
            h = B.uvsphere('hd', 0.03, (cxw + math.sin(a) * 0.33, IN - 0.06, czw + math.cos(a) * 0.33), 8, 6, BRASS)
            e.append(h)
        e.append(B.uvsphere('hub', 0.06, (cxw, IN - 0.07, czw), 10, 8, BRASS))
        return e
    objs = wall_sub(w, cuts, 'WallLeft', door=door, extra=extra)
    # 艙門片：珊瑚紅、黃銅圈舷窗、鉚釘與手輪
    oc, cx_, hx = door
    leaf = B.extrude_outline('leaf', [(cx_ + (x - cx_) * 0.93, z) for x, z in oc], 0.07, 'ceramic_coral')
    B.move(leaf, loc=(0, IN + 0.04, 0.0))
    B.uv_box(leaf, 0.8)
    B.bevel(leaf, 0.012, 2)
    ring = B.lathe('ring', [(0.20, -0.02), (0.26, -0.02), (0.27, 0.0), (0.27, 0.03), (0.26, 0.045), (0.20, 0.045), (0.19, 0.02)], 36, BRASS, close=True)
    B.move(ring, loc=(cx_, IN - 0.02, 1.5), rot_deg=(90, 0, 0))
    port = B.cylinder('port', 0.205, 0.02, (0, 0, 0), 28, GLASS)
    B.move(port, loc=(cx_, IN - 0.01, 1.5), rot_deg=(90, 0, 0))
    dparts = [leaf, ring, port, B.uvsphere('knob', 0.045, (cx_ - 0.36, IN - 0.04, 1.0), 12, 8, BRASS)]
    for sx in (-0.3, 0.3):
        for sz in (0.5, 0.75, 1.95, 2.15):
            dparts.append(B.uvsphere('stud', 0.018, (cx_ + sx, IN - 0.02, sz), 8, 6, BRASS))
    wheel = B.lathe('hw', [(0.0, 0.0), (0.05, 0.0), (0.05, 0.03), (0.0, 0.03)], 16, BRASS, close=False)
    lf = mk(dparts, 'SM_WallC_door', angle=35)
    pivot(lf, (hx, 0, 0))
    return objs + [lf] + sockets(center=(0, 0, 1.6)), dict(max_tris=60000, closed=False, view=(0.2, -1.8, 0.5))


def build_right():
    w = 6.24
    cuts = [ring_cut(-1.5, 1.9, 0.55), ring_cut(1.5, 1.9, 0.55)]

    def extra():
        e = []
        porthole(-1.5, 1.9, 0.55, e)
        porthole(1.5, 1.9, 0.55, e)
        for x in (-2.95, 0.0, 2.95):
            e += hull_rib(x)
        return e
    return wall_sub(w, cuts, 'WallRight', extra=extra), dict(max_tris=60000, closed=False)


def build_front():
    w = 7.6
    cuts = [ring_cut(-1.8, 1.9, 0.5), ring_cut(0.0, 1.9, 0.5), ring_cut(1.8, 1.9, 0.5)]

    def extra():
        e = []
        for x in (-1.8, 0.0, 1.8):
            porthole(x, 1.9, 0.5, e)
        return e
    return wall_sub(w, cuts, 'WallFront', extra=extra), dict(max_tris=60000, closed=False)


def build_floor():
    W, D, TH = 7.64, 6.24, 0.34
    slab = rbox('slab', (W + 0.3, D + 0.3, TH), (0, 0, -TH / 2), 'blackStone_navy', bev=0.05, seg=2, uv=1.0)
    skirt = rbox('skirt', (W + 0.36, D + 0.36, 0.1), (0, 0, -0.17), BRASS, bev=0.02, uv=None)
    top = rbox('top', (W, D, 0.04), (0, 0, -0.016), 'marble_floor', bev=0.008, uv=1.0)
    parts = [slab, skirt, top]
    # 觀景艙地板（半圓）：與主地板同材質
    cx, R = BCX, BR
    arc = [(cx + (R + 0.1) * math.cos(math.radians(a)), -D / 2 - (R + 0.1) * math.sin(math.radians(a)) + 0.0) for a in range(0, 181, 6)]
    # Blender 地板座標：y 向 +y 是房間後方（three 的 -z）。後牆在 y=+D/2。
    arc = [(cx + (R + 0.1) * math.cos(math.radians(a)), D / 2 + (R + 0.1) * math.sin(math.radians(a))) for a in range(0, 181, 6)]
    sl = B.extrude_outline('bslab', arc, TH, 'blackStone_navy', axis='Z')
    B.move(sl, loc=(0, 0, -TH))
    tp = B.extrude_outline('btop', arc, 0.04, 'marble_floor', axis='Z')
    B.move(tp, loc=(0, 0, -0.016))
    B.uv_box(tp, 1.0)
    B.uv_box(sl, 1.0)
    parts += [sl, tp]
    z0 = 0.0075
    # 鸚鵡螺螺旋鑲嵌（黃銅帶）：r = a·e^(bθ)
    pts_o, pts_i = [], []
    a, b = 0.22, 0.2
    th = 0.0
    sx, sy = 0.4, -0.2
    while th < 4.6 * math.pi:
        r = a * math.exp(b * th)
        wd = 0.012 + 0.012 * r / 2
        pts_o.append((sx + (r + wd) * math.cos(th), sy + (r + wd) * math.sin(th)))
        pts_i.append((sx + (r - wd) * math.cos(th), sy + (r - wd) * math.sin(th)))
        th += 0.07
        if r > 2.85:
            break
    verts, faces = [], []
    for i in range(len(pts_o)):
        verts += [(pts_o[i][0], pts_o[i][1], z0), (pts_i[i][0], pts_i[i][1], z0)]
    for i in range(len(pts_o) - 1):
        k = 2 * i
        faces.append((k, k + 1, k + 3, k + 2))
    sp = B.mesh_obj('spiral', verts, faces, BRASS)
    B.uv_box(sp, 1.0)
    parts.append(sp)
    # 房間邊框：珍珠帶＋黃銅線
    for (sx_, sy_, x, y) in ((W - 0.1, 0.22, 0, D / 2 - 0.11), (W - 0.1, 0.22, 0, -D / 2 + 0.11), (0.22, D - 0.44, W / 2 - 0.11, 0), (0.22, D - 0.44, -W / 2 + 0.11, 0)):
        parts.append(rbox('band', (sx_, sy_, 0.006), (x, y, 0.0045), PEARL, bev=0.0, uv=0.8))
    for ins in (0.26,):
        parts.append(rbox('gl', (W - 2 * ins, 0.012, 0.008), (0, D / 2 - ins, z0 + 0.003), BRASS, bev=0.0, uv=None))
        parts.append(rbox('gl', (W - 2 * ins, 0.012, 0.008), (0, -D / 2 + ins, z0 + 0.003), BRASS, bev=0.0, uv=None))
        parts.append(rbox('gl', (0.012, D - 2 * ins, 0.008), (W / 2 - ins, 0, z0 + 0.003), BRASS, bev=0.0, uv=None))
        parts.append(rbox('gl', (0.012, D - 2 * ins, 0.008), (-W / 2 + ins, 0, z0 + 0.003), BRASS, bev=0.0, uv=None))
    # 散落的珍珠鑲嵌小圓（泡泡）
    rnd = random.Random(4)
    for k in range(70):
        x, y = rnd.uniform(-3.2, 3.2), rnd.uniform(-2.5, 2.5)
        r = rnd.choice((0.03, 0.045, 0.07, 0.1))
        c = cyl('bub', r, 0.004, (x, y, 0.006), PEARL, 12, uv=None)
        parts.append(c)
    f = mk(parts, 'SM_Floor', angle=35)
    return [f], dict(max_tris=9000, closed=False, view=(0.8, -1.4, 0.8))


def build_rug():
    """橢圓波浪地毯：沙色底、層層水波紋與扇貝邊（貼圖 art_rug_wave 由網頁端畫）。"""
    n = 72
    oc = [(1.85 * math.cos(TAU * i / n), 1.25 * math.sin(TAU * i / n)) for i in range(n)]
    r = B.extrude_outline('rug', oc, 0.016, 'art_rug_wave', axis='Z')
    B.uv_fit(r, axis='Z')
    return [mk([r], 'SM_Rug', angle=60)], dict(max_tris=2000, closed=False)


def build_deco():
    rnd = random.Random(9)
    ps = []

    def starfish(x, y, s, mat='ceramic_coral'):
        pts = []
        for i in range(10):
            a = TAU * i / 10 + math.pi / 2
            r = s if i % 2 == 0 else s * 0.42
            pts.append((r * math.cos(a), r * math.sin(a)))
        o = B.extrude_outline('sf', pts, 0.025, mat, axis='Z')
        B.move(o, rot_deg=(0, 0, rnd.uniform(0, 360)), loc=(x, y, 0.006))
        B.bevel(o, 0.008, 1)
        return o

    for (x, y, s, m) in ((-1.6, 0.9, 0.16, 'ceramic_coral'), (1.15, -0.9, 0.12, 'ceramic_sun'), (0.4, 2.3, 0.14, 'ceramic_coral'), (3.2, -0.9, 0.11, 'ceramic_sun'), (-0.5, 2.7, 0.1, 'ceramic_coral')):
        ps.append(starfish(x, y, s, m))
    # 貝殼散落
    for k in range(14):
        x, y = rnd.uniform(-3.3, 3.3), rnd.uniform(-2.6, 2.6)
        sh = lat('shell', [(0.0, 0.0), (0.05, 0.0), (0.07, 0.025), (0.04, 0.05), (0.0, 0.055)], 'ceramic_pearl' if k % 2 else 'ceramic_sand', seg=12, uv=None, sub=0, radial=lambda i, t, r, z: r * (1 + 0.18 * math.cos(t * 6)))
        B.move(sh, loc=(x, y, 0.006), rot_deg=(0, 0, rnd.uniform(0, 360)))
        ps.append(sh)
    # 潛水頭盔（黃銅）立在小木架上
    hx, hy = 1.75, -1.45
    stand = lat('stand', [(0.0, 0.0), (0.22, 0.0), (0.2, 0.04), (0.06, 0.07), (0.05, 0.5), (0.2, 0.55), (0.0, 0.57)], 'oak_bleach', seg=20, uv=None, sub=0)
    B.move(stand, loc=(hx, hy, 0))
    helm = B.uvsphere('helm', 0.23, (hx, hy, 0.82), 20, 14, 'copper')
    collar = lat('col', [(0.0, 0.0), (0.26, 0.0), (0.28, 0.03), (0.26, 0.07), (0.0, 0.07)], BRASS, seg=24, uv=None, sub=0)
    B.move(collar, loc=(hx, hy, 0.6))
    ps += [stand, helm, collar]
    for (dx, dy, r) in ((0.0, 0.2, 0.08), (-0.2, 0.0, 0.065), (0.2, 0.0, 0.065)):
        ring = B.lathe('pt', [(r, -0.02), (r + 0.025, -0.02), (r + 0.025, 0.03), (r, 0.03)], 18, BRASS, close=True)
        port = B.cylinder('pg', r, 0.02, (0, 0, 0), 18, GLASS)
        if dy > 0.1:
            B.move(ring, rot_deg=(-90, 0, 0), loc=(hx + dx, hy + dy, 0.84))
            B.move(port, rot_deg=(-90, 0, 0), loc=(hx + dx, hy + dy, 0.84))
        else:
            B.move(ring, rot_deg=(0, 90, 0), loc=(hx + dx, hy + dy, 0.84))
            B.move(port, rot_deg=(0, 90, 0), loc=(hx + dx, hy + dy, 0.84))
        ps += [ring, port]
    # 寶箱（開蓋、金幣與珍珠）
    cxh, cyh = 3.15, 1.75
    body = rbox('chest', (0.62, 0.38, 0.28), (cxh, cyh, 0.14), 'darkWood_teak', bev=0.02, uv=0.5)
    band = [rbox('bd', (0.64, 0.05, 0.3), (cxh, cyh + sy, 0.14), BRASS, bev=0.008, uv=None) for sy in (-0.12, 0.12)]
    lid = rbox('lid', (0.62, 0.38, 0.05), (0, 0, 0), 'darkWood_teak', bev=0.015, uv=0.5)
    B.move(lid, rot_deg=(-62, 0, 0), loc=(cxh, cyh + 0.18, 0.4))
    ps += [body] + band + [lid]
    for k in range(18):
        c = cyl('coin', 0.03, 0.006, (cxh + rnd.uniform(-0.22, 0.22), cyh + rnd.uniform(-0.12, 0.12), 0.29 + rnd.random() * 0.03), 'gold', 10, uv=None)
        ps.append(c)
    for k in range(6):
        ps.append(B.uvsphere('pl', 0.026, (cxh + rnd.uniform(-0.2, 0.2), cyh + rnd.uniform(-0.1, 0.1), 0.31), 8, 6, 'pearl'))
    # 珊瑚盆栽（兩盆）＋氣泡柱
    for (px, py, mat) in ((3.35, -1.2, 'ceramic_coral'), (-3.3, 2.95, 'ceramic_teal')):
        pot = lat('pot', [(0.0, 0.0), (0.16, 0.0), (0.2, 0.22), (0.0, 0.22)], 'ceramic_pearl', seg=16, uv=None, sub=0)
        B.move(pot, loc=(px, py, 0))
        ps.append(pot)
        for k in range(9):
            a = TAU * k / 9 + rnd.random()
            r1 = 0.05 + rnd.random() * 0.07
            h = 0.25 + rnd.random() * 0.3
            pts = [(px + math.cos(a) * r1, py + math.sin(a) * r1, 0.2), (px + math.cos(a) * (r1 + 0.05), py + math.sin(a) * (r1 + 0.05), 0.2 + h * 0.5), (px + math.cos(a) * (r1 + 0.12), py + math.sin(a) * (r1 + 0.12), 0.2 + h)]
            ps.append(tube('cr', pts, 0.018, mat, res=6, radii=[1.2, 1.0, 0.6]))
            ps.append(B.uvsphere('tip', 0.026, pts[-1], 8, 6, mat))
    # 錨（靠在艙壁旁：小尺寸立式）
    ax, ay = -3.35, -2.5
    # 繩圈
    rope = lat('rope', [(0.18, 0.0), (0.26, 0.0), (0.27, 0.04), (0.26, 0.08), (0.18, 0.08), (0.17, 0.04)], 'felt_sand', seg=24, uv=None, sub=0, radial=lambda i, t, r, z: r * (1 + 0.05 * math.cos(t * 30)), close=False)
    B.move(rope, loc=(1.0, 2.75, 0.0))
    ps.append(rope)
    # 地板燈：水母燈罩落地燈（發光球＋黃銅桿）
    lx, ly = 0.55, -1.5
    ps.append(lat('lp', [(0.0, 0.0), (0.12, 0.0), (0.04, 0.04), (0.02, 1.0), (0.0, 1.0)], BRASS, seg=16, uv=None, sub=0))
    B.move(ps[-1], loc=(lx, ly, 0))
    ps.append(B.uvsphere('shade', 0.16, (lx, ly, 1.12), 18, 12, 'emissive_aqua'))
    ps = [p for p in ps if p is not None]
    ps = [flip_y(p) for p in ps]   # 擺設用「房間座標」(x, z) 寫在 Blender 的 (x, y)；匯出前把 y 翻過來
    d = mk(ps, 'SM_OceanDeco', angle=40)
    return [d], dict(max_tris=40000, closed=False, view=(1.0, -1.35, 0.7))


ASSETS = {'back': ('shell_back', build_back), 'left': ('shell_left', build_left), 'right': ('shell_right', build_right), 'front': ('shell_front', build_front),
          'floor': ('floor', build_floor), 'rug': ('rug', build_rug), 'deco': ('deco', build_deco)}
if __name__ == '__main__':
    rc = 1 if B.run(ASSETS, OUT, sys.argv[1:]) else 0
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
    import quantize                      # 建完直接量化（檔案約剩一半），並把 report.json 的大小改成量化後的
    quantize.after_build(OUT)
    sys.exit(rc)
