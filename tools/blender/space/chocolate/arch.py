"""巧克力信屋 Chocolate Letters · 建築（第二輪）：甜點店兼信件工坊——巧克力磚護牆、奶油粉條紋壁紙、拱形木格窗與粉白條紋遮陽篷、
信件格（分信牆）、糖果罐層架、黑板菜單、黃銅掛鐘、愛心旗串，黑白棋盤地板加可可邊帶，空郵風格地毯，
一整組店裡的擺設（分信推車、蛋糕罩、馬卡龍塔、可可豆袋、包裹、愛心樹、氣球、散落的信封…）。
跑法：$BPY tools/blender/space/chocolate/arch.py [鍵…] → assets/models/space/chocolate/shell_*.glb、floor.glb、rug.glb、deco.glb"""
import sys, os, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from archkit import *

OUT = out_dir('chocolate')
PL, COCOA, MILK, CREAM, ROSEG, GLASS = 'plaster_cream', 'lacquer_cocoa', 'darkWood_milk', 'oak_cream', 'gold_rose', 'clearGlass'
PINK, WHITE, BERRY, MINT, BUTTER = 'ceramic_pink', 'ceramic_cream', 'ceramic_berry', 'ceramic_mint', 'ceramic_butter'
FPROF = [(0.0, -0.04), (0.025, -0.055), (0.05, -0.04), (0.055, 0.0), (0.05, 0.04), (0.025, 0.055), (0.0, 0.04)]


def lattice(cx, bw, b0, sp, rs, nv=2, nh=2, fan=3):
    """木格窗櫺：垂直、水平格條＋拱頂扇形條。"""
    ps = []
    h = bw / 2
    for k in range(1, nv + 1):
        x = cx - h + bw * k / (nv + 1)
        ps.append(bx('lv', 0.03, 0.045, sp - b0 + rs * math.sqrt(max(0.0, 1 - ((x - cx) / h) ** 2)), x, 0, b0 + (sp - b0 + rs * math.sqrt(max(0.0, 1 - ((x - cx) / h) ** 2))) / 2, CREAM, bev=0.004, uv=None))
    for k in range(1, nh + 1):
        z = b0 + (sp - b0) * k / (nh + 1)
        ps.append(bx('lh', bw, 0.045, 0.03, cx, 0, z, CREAM, bev=0.004, uv=None))
    ps.append(bx('tr', bw, 0.05, 0.034, cx, 0, sp, CREAM, bev=0.004, uv=None))
    for k in range(1, fan + 1):
        a = math.pi * k / (fan + 1)
        ps.append(seg_beam('fb', (cx, 0, sp), (cx + h * math.cos(a), 0, sp + rs * math.sin(a)), 0.026, 0.04, CREAM, bev=0.004, uv=None))
    return ps


def flower_box(cx, bw, z):
    """窗台花箱（棕色木箱＋粉白小花）。"""
    ps = [rbox('fb', (bw + 0.1, 0.26, 0.17), (cx, IN - 0.15, z + 0.085), MILK, bev=0.01, uv=0.5, grain='X'),
          rbox('fb2', (bw + 0.14, 0.3, 0.03), (cx, IN - 0.15, z + 0.17), COCOA, bev=0.008, uv=None)]
    rnd = random.Random(int(cx * 100) % 97)
    for i in range(int(bw / 0.12)):
        x = cx - bw / 2 + 0.06 + i * 0.12
        ps.append(B.uvsphere('fl', 0.04 + rnd.random() * 0.012, (x, IN - 0.15 + (rnd.random() - 0.5) * 0.08, z + 0.24 + rnd.random() * 0.04), 8, 6, [PINK, WHITE, BERRY][i % 3]))
        ps.append(B.uvsphere('lf', 0.03, (x + 0.04, IN - 0.15, z + 0.2), 6, 4, 'ceramic_leaf'))
    return ps


def awning(cx, w, zt, zb, d, n, y0=IN, flip=False):
    """粉白條紋遮陽篷：斜面條紋（felt_pink／felt_cream 交錯）＋扇貝邊簾＋兩側細架。"""
    ps = []
    sw = w / n
    for i in range(n):
        x0 = cx - w / 2 + i * sw
        x1 = x0 + sw
        mat = 'felt_pink' if i % 2 == 0 else 'felt_cream'
        t = 0.016
        v = [(x0, y0 - 0.02, zt), (x1, y0 - 0.02, zt), (x1, y0 - d, zb), (x0, y0 - d, zb), (x0, y0 - 0.02, zt - t), (x1, y0 - 0.02, zt - t), (x1, y0 - d, zb - t), (x0, y0 - d, zb - t)]
        f = [(0, 1, 2, 3), (7, 6, 5, 4), (0, 4, 5, 1), (1, 5, 6, 2), (2, 6, 7, 3), (3, 7, 4, 0)]
        o = B.mesh_obj('aw', v, f, mat)
        B.fix_normals(o)
        ps.append(o)
        r = sw / 2
        cxx = (x0 + x1) / 2
        oc = [(x0, zb + 0.11), (x0, zb - t)] + [(cxx - r * math.cos(math.radians(a)), zb - t - r * 0.9 * math.sin(math.radians(a))) for a in range(15, 166, 15)] + [(x1, zb - t), (x1, zb + 0.11)]
        val = B.extrude_outline('val', oc, 0.014, mat)
        B.move(val, loc=(0, y0 - d - 0.004, 0))
        ps.append(val)
    for sx in (-1, 1):
        ps.append(tube('rib', [(cx + sx * w / 2, y0 - 0.02, zt), (cx + sx * w / 2, y0 - d * 0.5, (zt + zb) / 2 - 0.03), (cx + sx * w / 2, y0 - d, zb - 0.02)], 0.012, ROSEG, res=6))
    ps.append(bx('top', w + 0.06, 0.05, 0.05, cx, y0 - 0.025, zt + 0.01, ROSEG, bev=0.008, uv=None))
    return ps


def jar(x, y, z, r=0.07, h=0.17, col=PINK, mat_lid=ROSEG, glass=False):
    """糖果罐（有色內容物＋金蓋＋頂上幾顆糖）。"""
    body = lat('jar', [(0.0, 0.0), (r * 0.92, 0.0), (r, h * 0.12), (r, h * 0.8), (r * 0.8, h * 0.92), (0.0, h * 0.92)], col, seg=10, uv=None, sub=0)
    B.move(body, loc=(x, y, z))
    lid = lat('lid', [(0.0, h * 0.9), (r * 0.82, h * 0.9), (r * 0.8, h * 1.0), (r * 0.3, h * 1.04), (0.0, h * 1.07)], mat_lid, seg=10, uv=None, sub=0)
    B.move(lid, loc=(x, y, z))
    return [body, lid]


def shelf_run(x0, x1, z, y=IN, jars=True, rnd=None):
    """牆上的木層板＋一排糖果罐與甜點盤。"""
    rnd = rnd or random.Random(4)
    ps = [rbox('shelf', (x1 - x0, 0.26, 0.04), ((x0 + x1) / 2, y - 0.13, z), MILK, bev=0.008, uv=0.5, grain='X')]
    for x in (x0 + 0.12, x1 - 0.12):
        ps.append(seg_beam('brk', (x, y - 0.02, z - 0.22), (x, y - 0.22, z - 0.03), 0.03, 0.03, ROSEG, bev=0.004, uv=None))
    if jars:
        n = int((x1 - x0) / 0.2)
        cols = [PINK, WHITE, BERRY, MINT, BUTTER, 'felt_pink']
        for i in range(n):
            xx = x0 + 0.12 + i * (x1 - x0 - 0.24) / max(1, n - 1)
            ps += jar(xx, y - 0.13, z + 0.02, 0.06 + 0.012 * (i % 3), 0.14 + 0.03 * (i % 2), cols[(i + int(x0 * 10)) % len(cols)])
    return ps


def pigeonholes(cx, w, z0, z1, cols=8, rows=5):
    """信件格（分信牆）：深木底板與格欄、每格斜插著信（奶油／粉紅信封）、黃銅號碼牌。"""
    rnd = random.Random(13)
    h = z1 - z0
    dep = 0.2
    zc = (z0 + z1) / 2
    ps = [rbox('back', (w, 0.02, h), (cx, IN - 0.012, zc), MILK, bev=0.004, uv=0.5, grain='X'),
          rbox('top', (w + 0.1, dep + 0.04, 0.05), (cx, IN - dep / 2 - 0.02, z1 + 0.025), COCOA, bev=0.01, uv=0.5),
          rbox('bot', (w + 0.1, dep + 0.04, 0.05), (cx, IN - dep / 2 - 0.02, z0 - 0.025), COCOA, bev=0.01, uv=0.5),
          rbox('l', (0.05, dep + 0.04, h + 0.1), (cx - w / 2 - 0.025, IN - dep / 2 - 0.02, zc), COCOA, bev=0.01, uv=0.5),
          rbox('r', (0.05, dep + 0.04, h + 0.1), (cx + w / 2 + 0.025, IN - dep / 2 - 0.02, zc), COCOA, bev=0.01, uv=0.5)]
    cw, chh = w / cols, h / rows
    for k in range(1, cols):
        ps.append(bx('dv', 0.018, dep, h, cx - w / 2 + k * cw, IN - dep / 2, zc, CREAM, bev=0, uv=None))
    for k in range(1, rows):
        ps.append(bx('dh', w, dep, 0.018, cx, IN - dep / 2, z0 + k * chh, CREAM, bev=0, uv=None))
    for i in range(cols):
        for j in range(rows):
            x = cx - w / 2 + (i + 0.5) * cw
            z = z0 + j * chh
            if rnd.random() < 0.72:
                for q in range(1 + int(rnd.random() * 2)):
                    env = rbox('env', (cw * 0.62, 0.012, chh * 0.62), (0, 0, 0), 'paper_cream' if (i + j + q) % 3 else 'felt_pink', bev=0, uv=None)
                    B.move(env, rot_deg=(0, rnd.uniform(-12, 12), 0), loc=(x + (q - 0.3) * 0.03, IN - 0.07 - q * 0.04, z + chh * 0.4))
                    ps.append(env)
            ps.append(bx('lab', cw * 0.34, 0.01, 0.028, x, IN - dep - 0.003, z + 0.03, ROSEG, bev=0, uv=None))
    return ps


def wall_clock(cx, cz, r=0.26):
    ring = ring3d('cr', [(r - 0.02, -0.03), (r + 0.045, -0.03), (r + 0.05, 0.0), (r + 0.045, 0.03), (r - 0.02, 0.03)], 32, ROSEG)
    B.move(ring, loc=(cx, IN - 0.04, cz), rot_deg=(90, 0, 0))
    face = cyl('face', r, 0.018, (0, 0, 0), WHITE, 32, uv=None)
    B.move(face, loc=(cx, IN - 0.016, cz), rot_deg=(90, 0, 0))
    ps = [ring, face]
    for k in range(12):
        a = TAU * k / 12
        ps.append(bx('tk', 0.012 if k % 3 else 0.02, 0.01, 0.04 if k % 3 == 0 else 0.026, cx + math.sin(a) * r * 0.82, IN - 0.03, cz + math.cos(a) * r * 0.82, COCOA, bev=0.001, uv=None))
    ps.append(bx('mh', 0.014, 0.012, r * 0.7, cx + 0.02, IN - 0.036, cz + r * 0.32, COCOA, bev=0.001, uv=None))
    h2 = bx('hh', r * 0.55, 0.012, 0.016, cx - r * 0.2, IN - 0.04, cz + 0.02, COCOA, bev=0.001, uv=None)
    ps += [h2, B.uvsphere('pin', 0.02, (cx, IN - 0.045, cz), 8, 6, ROSEG)]
    return ps


def chalkboard(cx, cz, w=1.15, h=0.78):
    fr = rbox('cf', (w + 0.1, 0.05, h + 0.1), (cx, IN - 0.03, cz), MILK, bev=0.012, uv=0.5, grain='X')
    bd = B.box('board', (w, 0.012, h), (cx, IN - 0.058, cz), 'art_menu')
    B.uv_fit(bd, axis='Y')
    ledge = bx('led', w + 0.12, 0.08, 0.025, cx, IN - 0.08, cz - h / 2 - 0.05, MILK, bev=0.006, uv=None)
    return [fr, bd, ledge]


def bunting(x0, x1, y, z0, sag, n=9, flipy=False, rnd=None):
    """愛心旗串：一條下垂的繩＋三角旗（粉／奶油／莓果交替）。"""
    ps = []
    pts = [(x0 + (x1 - x0) * i / 14, y, z0 - sag * 4 * (i / 14) * (1 - i / 14)) for i in range(15)]
    ps.append(tube('str', pts, 0.006, 'felt_cream', res=4, bres=2, kind='POLY'))
    cols = ['felt_pink', 'felt_cream', BERRY]
    for i in range(n):
        t = (i + 0.5) / n
        x = x0 + (x1 - x0) * t
        z = z0 - sag * 4 * t * (1 - t)
        oc = [(x - 0.09, z), (x + 0.09, z), (x, z - 0.2)]
        fl = B.extrude_outline('fl', oc, 0.008, cols[i % 3])
        B.move(fl, loc=(0, y, 0))
        ps.append(fl)
    return ps


def shop_wall(w, name, bays, door=None, extra=None, lattice_kw=None, aw=(), boxes=()):
    """甜點店牆：bays＝[(cx, width, base, spring, rise)] 拱窗；aw＝[(cx, w)] 遮陽篷；boxes＝[(cx, w)] 花箱。"""
    cuts = [rarch(cx, bw, b0, sp, rs) for (cx, bw, b0, sp, rs) in bays]
    allc = cuts + ([door[0]] if door else [])
    body = wall_body(w, allc, PL, uv=0.9)
    parts = [body]
    # 巧克力磚護牆（兩排方塊）
    wh = 1.0
    n = int((w - 0.16) / 0.5)
    pw = (w - 0.16) / n
    for k in range(n):
        cx = -w / 2 + 0.08 + (k + 0.5) * pw
        if door and abs(cx - door[1]) < 0.62:
            continue
        for row, zc in enumerate((0.3, 0.7)):
            parts.append(rbox('bar', (pw - 0.05, 0.034, 0.34), (cx, IN - 0.017, zc + 0.04), COCOA, bev=0.012, seg=1, uv=0.5))
    parts.append(bx('base', w - 0.02, 0.08, 0.1, 0, IN - 0.04, 0.05, MILK, bev=0.01, uv=0.5, grain='X'))
    parts.append(bx('rail', w - 0.02, 0.1, 0.045, 0, IN - 0.05, wh + 0.02, ROSEG, bev=0.012, uv=None))
    parts.append(bx('rail2', w - 0.02, 0.07, 0.05, 0, IN - 0.04, wh - 0.015, COCOA, bev=0.01, uv=0.5))
    # 簷口：奶油大簷＋粉紅圓點飾帶
    parts.append(bx('cor1', w, 0.2, 0.09, 0, IN - 0.08, H - 0.09, CREAM, bev=0.015, uv=0.6))
    parts.append(bx('cor2', w - 0.04, 0.12, 0.06, 0, IN - 0.06, H - 0.2, ROSEG, bev=0.01, uv=None))
    nb = int(w / 0.16)
    for i in range(nb):
        parts.append(B.uvsphere('pd', 0.028, (-w / 2 + 0.1 + i * (w - 0.2) / (nb - 1), IN - 0.12, H - 0.09), 6, 4, PINK if i % 2 else WHITE))
    for oc, (cx, bw, b0, sp, rs) in zip(cuts, bays):
        parts.append(frame(oc, FPROF, CREAM, y=IN + 0.01))
        parts += lattice(cx, bw, b0, sp, rs, **(lattice_kw or {}))
        parts.append(bx('sill', bw + 0.24, 0.22, 0.05, cx, IN - 0.09, b0 - 0.025, MILK, bev=0.01, uv=0.5, grain='X'))
    for (cx, bw) in boxes:
        b0 = [b for b in bays if abs(b[0] - cx) < 0.01][0][2]
        parts += flower_box(cx, bw - 0.1, b0 + 0.0)
    for (cx, aw_w, zt, zb, dd) in aw:
        parts += awning(cx, aw_w, zt, zb, dd, max(4, int(aw_w / 0.2)))
    if door:
        parts.append(frame(door[0], FPROF, CREAM, y=IN + 0.01))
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


def shop_door(oc, cx, hx):
    """巧克力木門（原點在鉸鏈）：深奶茶色門板、六塊巧克力凸塊、圓窗、黃銅把手與踢板。"""
    ocs = [(cx + (x - cx) * 0.93, z) for x, z in oc]
    leaf = B.extrude_outline('leaf', ocs, 0.07, MILK)
    B.move(leaf, loc=(0, IN + 0.04, 0.0))
    B.uv_box(leaf, 0.8)
    B.bevel(leaf, 0.012, 2)
    parts = [leaf]
    for (px, pz, pw, ph) in ((-0.22, 0.5, 0.3, 0.55), (0.22, 0.5, 0.3, 0.55), (-0.22, 1.2, 0.3, 0.55), (0.22, 1.2, 0.3, 0.55)):
        parts.append(rbox('pn', (pw, 0.03, ph), (cx + px, IN - 0.015, pz + 0.1), COCOA, bev=0.012, uv=0.5))
    ring = ring3d('oc', [(0.16, -0.02), (0.21, -0.02), (0.22, 0.0), (0.21, 0.03), (0.16, 0.03)], 28, ROSEG)
    B.move(ring, loc=(cx, IN - 0.03, 1.75), rot_deg=(90, 0, 0))
    gl = cyl('gl', 0.165, 0.014, (0, 0, 0), GLASS, 24, uv=None)
    B.move(gl, loc=(cx, IN + 0.02, 1.75), rot_deg=(90, 0, 0))
    parts += [ring, gl, bx('plate', 0.5, 0.025, 0.16, cx, IN - 0.02, 0.1, ROSEG, bev=0.006, uv=None), B.uvsphere('knob', 0.04, (cx - 0.38, IN - 0.04, 1.0), 12, 8, ROSEG)]
    lf = mk(parts, 'SM_WallC_door', angle=35)
    pivot(lf, (hx, 0, 0))
    return lf


def build_back():
    bays = [(-0.9, 2.3, 0.98, 1.95, 0.85)]

    def extra():
        e = []
        e += pigeonholes(1.5, 1.9, 1.38, 2.78, 8, 5)
        e += chalkboard(-2.85, 2.58)
        e += shelf_run(2.58, 3.62, 2.32) + shelf_run(2.58, 3.62, 2.78)
        e += bunting(-3.5, 0.15, IN - 0.07, 2.95, 0.22, 10)
        return e
    return shop_wall(7.6, 'WallBack', bays, extra=extra, lattice_kw=dict(nv=2, nh=2, fan=3), aw=[(-0.9, 2.6, 2.88, 2.3, 0.62)], boxes=[(-0.9, 2.3)]), dict(max_tris=70000, closed=False, view=(0.2, -1.8, 0.5))


def build_left():          # local x = -world z；門在 x=-0.9（world z=+0.9）
    dc = -0.9
    door = ([(x + dc, z) for x, z in arch_round(1.1, -0.05, 1.5, 0.6, 18)], dc, dc + 0.55)
    bays = [(1.8, 1.9, 0.98, 2.0, 0.75)]

    def extra():
        e = []
        e += wall_clock(dc, 2.75, 0.24)
        e += shelf_run(-0.3, 0.82, 1.92) + shelf_run(-0.3, 0.82, 2.36)
        e += bunting(-3.0, -1.5, IN - 0.07, 2.95, 0.18, 6)
        e += bunting(1.0, 3.0, IN - 0.07, 2.95, 0.2, 7)
        return e
    objs = shop_wall(6.24, 'WallLeft', bays, door=door, extra=extra, aw=[(dc, 1.7, 2.62, 2.15, 0.5), (1.8, 2.3, 2.85, 2.3, 0.6)], boxes=[(1.8, 1.9)])
    return objs + [shop_door(door[0], dc, dc + 0.55)] + sockets(center=(0, 0, 1.6)), dict(max_tris=70000, closed=False, view=(0.2, -1.8, 0.5))


def build_right():
    bays = [(-1.55, 1.5, 0.98, 1.95, 0.7), (1.55, 1.5, 0.98, 1.95, 0.7)]
    return shop_wall(6.24, 'WallRight', bays, aw=[(-1.55, 1.9, 2.8, 2.3, 0.5), (1.55, 1.9, 2.8, 2.3, 0.5)], boxes=[(-1.55, 1.5), (1.55, 1.5)]), dict(max_tris=70000, closed=False)


def build_front():
    bays = [(-2.35, 1.5, 0.98, 1.95, 0.7), (0.0, 1.8, 0.98, 1.95, 0.8), (2.35, 1.5, 0.98, 1.95, 0.7)]
    return shop_wall(7.6, 'WallFront', bays, aw=[(-2.35, 1.9, 2.8, 2.3, 0.5), (0.0, 2.2, 2.85, 2.3, 0.55), (2.35, 1.9, 2.8, 2.3, 0.5)], boxes=[(-2.35, 1.5), (0.0, 1.8), (2.35, 1.5)]), dict(max_tris=70000, closed=False)


def heart_pts(cx, cy, s, n=36):
    pts = []
    for i in range(n):
        t = TAU * i / n
        x = 16 * math.sin(t) ** 3
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((cx + x / 16.0 * s, cy + y / 16.0 * s))
    return pts


def build_floor():
    """黑白（奶油／可可）棋盤地板：可可深木厚板、玫瑰金裙邊；周圍一圈可可邊帶＋兩道玫瑰金線，四角各一顆奶油愛心鑲嵌。"""
    W, D, TH = 7.64, 6.24, 0.34
    slab = rbox('slab', (W + 0.3, D + 0.3, TH), (0, 0, -TH / 2), COCOA, bev=0.05, seg=2, uv=1.0)
    skirt = rbox('skirt', (W + 0.36, D + 0.36, 0.1), (0, 0, -0.17), ROSEG, bev=0.02, uv=None)
    top = rbox('top', (W, D, 0.04), (0, 0, -0.016), 'marble_checker', bev=0.008, uv=1.0)
    parts = [slab, skirt, top]
    z0 = 0.0075
    for (sx, sy, x, y) in ((W - 0.1, 0.3, 0, D / 2 - 0.15), (W - 0.1, 0.3, 0, -D / 2 + 0.15), (0.3, D - 0.6, W / 2 - 0.15, 0), (0.3, D - 0.6, -W / 2 + 0.15, 0)):
        parts.append(rbox('band', (sx, sy, 0.008), (x, y, 0.004), 'darkWood_cocoa', bev=0.0, uv=0.8))
    for ins, th in ((0.32, 0.014), (0.37, 0.008)):
        for (sx, sy, x, y) in ((W - 2 * ins, th, 0, D / 2 - ins), (W - 2 * ins, th, 0, -D / 2 + ins), (th, D - 2 * ins, W / 2 - ins, 0), (th, D - 2 * ins, -W / 2 + ins, 0)):
            parts.append(rbox('ln', (sx, sy, 0.008), (x, y, z0 + 0.003), ROSEG, bev=0.0, uv=None))
    for (sx, sy) in ((-1, -1), (1, -1), (-1, 1), (1, 1)):
        h = B.extrude_outline('ht', heart_pts(sx * (W / 2 - 0.15), sy * (D / 2 - 0.15), 0.1), 0.006, 'ceramic_cream', axis='Z')
        B.move(h, loc=(0, 0, z0 + 0.0))
        parts.append(h)
    f = mk(parts, 'SM_Floor', angle=35)
    return [f], dict(max_tris=8000, closed=False, view=(0.8, -1.4, 0.8))


def build_rug():
    """空郵風格長地毯（原點在中心）：粉紅底、奶油／莓果與薄荷的斜紋邊、中央一只信封＋愛心蠟封；花紋是 art_rug_letters 貼圖（網頁端畫）。"""
    L, Wd = 3.5, 2.4
    r = B.extrude_outline('rug', B.rounded_rect_outline(L, Wd, 0.2, 5), 0.016, 'art_rug_letters', axis='Z')
    B.uv_fit(r, axis='Z')
    bd = B.extrude_outline('rugb', B.rounded_rect_outline(L + 0.07, Wd + 0.07, 0.23, 5), 0.01, 'felt_cream', axis='Z')
    m = mk([r], 'SM_Rug', angle=60)
    e = mk([bd], 'SM_RugEdge', angle=60)
    return [m, e], dict(max_tris=9000, closed=False)


def build_deco():
    """靜態擺設：分信推車、蛋糕罩、馬卡龍塔、可可豆袋、包裹、愛心樹、氣球、散落的信封與糖果。"""
    ps = []
    rnd = random.Random(21)

    def cart(x, z, ry=0.0):
        o = []
        for lvl, zz in enumerate((0.26, 0.62)):
            o.append(rbox('tray', (0.9, 0.5, 0.035), (0, 0, zz), MILK, bev=0.008, uv=0.5, grain='X'))
            for sx in (-0.44, 0.44):
                o.append(bx('rim', 0.025, 0.5, 0.07, sx, 0, zz + 0.04, COCOA, bev=0.004, uv=None))
            for sy in (-0.245, 0.245):
                o.append(bx('rim', 0.9, 0.025, 0.07, 0, sy, zz + 0.04, COCOA, bev=0.004, uv=None))
        for sx in (-0.42, 0.42):
            for sy in (-0.22, 0.22):
                o.append(cyl('post', 0.015, 0.7, (sx, sy, 0.1), ROSEG, 10, uv=None))
        for sx in (-0.4, 0.4):
            for sy in (-0.2, 0.2):
                w = cyl('wheel', 0.045, 0.03, (0, 0, 0), 'darkWood_cocoa', 14, uv=None)
                B.move(w, rot_deg=(90, 0, 0), loc=(sx, sy + (0.03 if sy > 0 else -0.03), 0.05))
                o.append(w)
        hd = tube('hd', [(-0.42, 0.22, 0.7), (-0.5, 0.22, 0.95), (-0.55, 0.0, 1.0), (-0.5, -0.22, 0.95), (-0.42, -0.22, 0.7)], 0.012, ROSEG, res=8)
        o.append(hd)
        for i in range(5):    # 上層信件／包裹
            e = rbox('env', (0.2, 0.14, 0.015), (0, 0, 0), 'paper_cream' if i % 2 else 'felt_pink', bev=0.003, uv=0.3)
            B.move(e, rot_deg=(0, 0, rnd.uniform(-25, 25)), loc=(-0.3 + i * 0.12, rnd.uniform(-0.1, 0.1), 0.66 + 0.012 * i))
            o.append(e)
        for i, (c, s) in enumerate(((MILK, (0.22, 0.18, 0.12)), (BERRY, (0.16, 0.16, 0.1)), (WHITE, (0.14, 0.14, 0.14)))):
            bxo = rbox('pk', s, (0, 0, 0), c, bev=0.012, uv=0.4)
            B.move(bxo, rot_deg=(0, 0, 10 * i), loc=(-0.25 + i * 0.28, 0.08 - i * 0.06, 0.3 + s[2] / 2 + 0.02))
            o.append(bxo)
            o.append(bx('rb', s[0] + 0.01, 0.025, s[2] + 0.01, -0.25 + i * 0.28, 0.08 - i * 0.06, 0.3 + s[2] / 2 + 0.02, ROSEG, bev=0.003, uv=None))
        for q in range(3):
            o.append(B.uvsphere('mug', 0.035, (0.25 + q * 0.09, -0.1, 0.66), 10, 8, [PINK, WHITE, MINT][q]))
        g = B.join(o, 'cart')
        B.move(g, rot_deg=(0, 0, math.degrees(ry)), loc=(x, z, 0))
        return [g]

    def cake_table(x, z):
        o = []
        tp = lat('tt', [(0.0, 0.0), (0.26, 0.0), (0.3, 0.03), (0.3, 0.06), (0.0, 0.06)], WHITE, seg=28, uv=0.6, sub=0)
        B.move(tp, loc=(x, z, 0.64))
        st = lat('stem', [(0.0, 0.0), (0.2, 0.0), (0.2, 0.03), (0.07, 0.07), (0.04, 0.2), (0.045, 0.6), (0.0, 0.64)], ROSEG, seg=20, uv=None, sub=1)
        B.move(st, loc=(x, z, 0))
        o += [tp, st]
        # 三層蛋糕
        zz = 0.7
        for (r, h, c) in ((0.2, 0.09, PINK), (0.15, 0.08, WHITE), (0.1, 0.07, BERRY)):
            cake = lat('cake', [(0.0, 0.0), (r, 0.0), (r, h * 0.82), (r * 0.94, h), (0.0, h)], c, seg=24, uv=None, sub=0)
            B.move(cake, loc=(x, z, zz))
            o.append(cake)
            fr = ring3d('frost', [(r * 0.98, h * 0.7), (r * 1.06, h * 0.78), (r * 1.06, h * 0.98), (r * 0.98, h * 0.98)], 24, 'felt_cream')
            B.move(fr, loc=(x, z, zz))
            o.append(fr)
            zz += h
        o.append(B.uvsphere('cherry', 0.032, (x, z, zz + 0.03), 10, 8, 'plastic_berry'))
        dome = lat('dome', [(0.26, 0.0), (0.27, 0.04), (0.26, 0.2), (0.2, 0.3), (0.1, 0.35), (0.0, 0.36)], 'opticalGlass', seg=24, uv=None, sub=1, close=False)
        B.move(dome, loc=(x, z, 0.7))
        o.append(dome)
        o.append(B.uvsphere('kn', 0.026, (x, z, 1.07), 10, 8, ROSEG))
        return o

    def macaron_tower(x, z):
        o = []
        b = lat('base', [(0.0, 0.0), (0.2, 0.0), (0.22, 0.03), (0.2, 0.05), (0.0, 0.05)], WHITE, seg=24, uv=None, sub=0)
        B.move(b, loc=(x, z, 0.0))
        cols = [PINK, WHITE, MINT, BUTTER, BERRY, 'ceramic_lilac']
        zz = 0.07
        k = 0
        for layer, (r, n) in enumerate(((0.14, 7), (0.1, 5), (0.055, 3), (0.0, 1))):
            for i in range(n):
                a = TAU * i / max(1, n) + layer
                px, pz = x + math.cos(a) * r, z + math.sin(a) * r
                m1 = B.uvsphere('mac', 0.045, (0, 0, 0), 12, 8, cols[k % 6])
                B.move(m1, scale=(1, 1, 0.55), loc=(px, pz, zz + 0.025))
                m2 = cyl('cr', 0.04, 0.012, (px, pz, zz + 0.022), 'felt_cream', 10, uv=None)
                o += [m1, m2]
                k += 1
            zz += 0.045
        o.append(b)
        return o

    def sack(x, z, ry=0.0, col='felt_cream'):
        s = B.uvsphere('sack', 1.0, (0, 0, 0), 14, 10, col)
        B.move(s, scale=(0.2, 0.17, 0.26), loc=(x, z, 0.24))
        neck = lat('neck', [(0.0, 0.0), (0.1, 0.0), (0.09, 0.07), (0.13, 0.12), (0.12, 0.14), (0.0, 0.12)], col, seg=14, uv=None, sub=0)
        B.move(neck, loc=(x, z, 0.44))
        tie = ring3d('tie', [(0.085, 0.05), (0.098, 0.05), (0.098, 0.065), (0.085, 0.065)], 14, 'darkWood_cocoa')
        B.move(tie, loc=(x, z, 0.44))
        o = [s, neck, tie]
        for i in range(4):
            o.append(B.uvsphere('bean', 0.018, (x + rnd.uniform(-0.1, 0.1), z + rnd.uniform(-0.1, 0.1) + 0.12, 0.45 + rnd.random() * 0.02), 6, 4, 'darkWood_cocoa'))
        return o

    def parcels(x, z):
        o = []
        zz = 0.0
        for (w, d, h, ang, c) in ((0.42, 0.3, 0.16, 6, MILK), (0.34, 0.25, 0.13, -9, WHITE), (0.24, 0.2, 0.12, 14, PINK)):
            b = rbox('pk', (w, d, h), (0, 0, 0), c, bev=0.012, uv=0.4)
            B.move(b, rot_deg=(0, 0, ang), loc=(x, z, zz + h / 2))
            o.append(b)
            for ax in (0, 1):
                if ax == 0:
                    tw = rbox('tw', (0.022, d + 0.012, h + 0.012), (0, 0, 0), 'felt_cream' if c != WHITE else BERRY, bev=0.003, uv=None)
                else:
                    tw = rbox('tw', (w + 0.012, 0.022, h + 0.012), (0, 0, 0), 'felt_cream' if c != WHITE else BERRY, bev=0.003, uv=None)
                B.move(tw, rot_deg=(0, 0, ang), loc=(x, z, zz + h / 2))
                o.append(tw)
            bow = B.uvsphere('bow', 0.035, (x, z, zz + h + 0.02), 10, 8, BERRY if c != PINK else 'felt_cream')
            o.append(bow)
            zz += h
        return o

    def topiary(x, z, col='ceramic_leaf'):
        pot = lat('pot', [(0.0, 0.0), (0.12, 0.0), (0.16, 0.2), (0.17, 0.24), (0.0, 0.24)], PINK, seg=20, uv=0.5, sub=1)
        B.move(pot, loc=(x, z, 0))
        rim = ring3d('rim', [(0.14, 0.2), (0.18, 0.2), (0.18, 0.25), (0.14, 0.25)], 20, ROSEG)
        B.move(rim, loc=(x, z, 0))
        tr = cyl('tr', 0.014, 0.36, (x, z, 0.24), 'darkWood_cocoa', 8, uv=None)
        ht = B.extrude_outline('heart', heart_pts(0, 0, 0.2), 0.12, col, axis='Y')
        # heart 外形在 XZ 平面（y→z），擠出沿 Y；移到 (x, z, 0.82)
        B.move(ht, loc=(x, z, 0.82))
        B.bevel(ht, 0.03, 3)
        return [pot, rim, tr, ht]

    def balloons(x, z):
        o = []
        wt = lat('wt', [(0.0, 0.0), (0.09, 0.0), (0.08, 0.06), (0.0, 0.07)], ROSEG, seg=14, uv=None, sub=0)
        B.move(wt, loc=(x, z, 0))
        o.append(wt)
        for i, (dx, dz, hh, c) in enumerate(((0.0, 0.0, 1.9, BERRY), (0.2, 0.1, 1.7, PINK), (-0.18, 0.08, 1.6, WHITE), (0.1, -0.2, 2.1, 'ceramic_pink'), (-0.1, -0.15, 1.75, MINT))):
            top = (x + dx, z + dz, hh)
            o.append(tube('str', [(x, z, 0.06), (x + dx * 0.4, z + dz * 0.4, hh * 0.5), (top[0], top[1], hh - 0.14)], 0.004, 'felt_cream', res=5, bres=2))
            hr = B.extrude_outline('bh', heart_pts(0, 0, 0.17), 0.15, c, axis='Y')
            B.move(hr, loc=(top[0], top[1], top[2]))
            B.bevel(hr, 0.04, 3)
            o.append(hr)
        return o

    def envelope(x, z, ang, col='paper_cream'):
        e = rbox('env', (0.2, 0.14, 0.008), (0, 0, 0), col, bev=0.002, uv=0.3)
        B.move(e, rot_deg=(0, 0, ang), loc=(x, z, 0.03))
        h = B.extrude_outline('seal', heart_pts(0, 0, 0.022), 0.006, BERRY, axis='Z')
        B.move(h, rot_deg=(0, 0, ang), loc=(x, z, 0.036))
        return [e, h]

    def cane_pole(x, z, h=0.9):
        c = cyl('pole', 0.025, h, (x, z, 0.0), WHITE, 10, uv=None)
        o = [c]
        for k in range(8):
            band = ring3d('bd', [(0.025, k * h / 8 + 0.02), (0.03, k * h / 8 + 0.02), (0.03, k * h / 8 + 0.07), (0.025, k * h / 8 + 0.07)], 10, BERRY)
            B.move(band, loc=(x, z, 0))
            o.append(band)
        o.append(tube('hook', [(x, z, h), (x, z, h + 0.08), (x + 0.07, z, h + 0.12), (x + 0.13, z, h + 0.05)], 0.025, BERRY, res=8))
        return o

    ps += cart(-1.75, 0.3, 0.2)
    ps += cake_table(0.05, 0.75)
    ps += macaron_tower(1.55, 1.0)
    ps += sack(3.45, -1.65) + sack(3.25, -1.3, 0.0, 'felt_pink')
    ps += parcels(-1.0, 1.0)
    ps += topiary(-2.2, 2.82) + topiary(0.35, 2.82)
    ps += balloons(3.45, 2.75)
    for k in range(10):
        ps += envelope(rnd.uniform(-1.8, 2.0), rnd.uniform(-1.4, 1.3), rnd.uniform(0, 360), 'paper_cream' if k % 3 else 'felt_pink')
    for k in range(10):
        x, z = rnd.uniform(-2.0, 2.2), rnd.uniform(-1.4, 1.4)
        ps.append(B.uvsphere('cd', 0.022, (x, z, 0.025), 8, 6, [PINK, WHITE, BERRY, MINT, BUTTER][k % 5]))
    ps = [p for p in ps if p is not None]
    ps = [flip_y(p) for p in ps]
    d = mk(ps, 'SM_ChocoDeco', angle=40)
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
