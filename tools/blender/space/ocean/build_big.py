"""深海夢遊：大型家具（沙發、茶几、書桌＋電腦、椅子、衣櫃、展示櫃、電視櫃、梳妝台、廚房、水族箱）。"""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from kit import *


def scallop(name, R, depth, mat, seg=96, ribs=11, th=0.05, sub=2, uv=0.8):
    """扇貝殼（碗形、放射肋）：開口朝 +Z，半徑 R。肋用 |sin| 做出脊與溝。"""
    outer = [(0.0, 0.0), (0.18 * R, 0.012 * depth, 'c'), (0.55 * R, 0.1 * depth), (0.85 * R, 0.5 * depth), (R, depth)]
    inner = [(R - th, depth), (0.85 * R - th, 0.5 * depth + th), (0.55 * R, 0.1 * depth + th), (0.0, th)]
    prof = outer + inner
    prof = B.smooth_profile([(p[0], p[1]) + ((p[2],) if len(p) > 2 else ()) for p in prof], sub)

    def rb(i, t, r, z):
        k = abs(math.sin(t * ribs / 2.0))
        return r * (1.0 - 0.045 * (r / R) * (1.0 - k ** 0.6)) if r > 0.2 * R else r
    o = B.lathe(name, prof, seg, mat, radial=rb)
    B.uv_lathe(o, uv)
    return o


def upright_half(o, y=0.0, z=0.0, sz=1.0):
    """把朝 +Z 開口的殼立起來（開口朝正面 -Y），只留上半。"""
    B.move(o, rot_deg=(90, 0, 0))
    B.bisect(o, (0, 0, 0), (0, 0, -1))
    B.deform(o, lambda v: (v.x, v.y, v.z * sz))
    B.move(o, loc=(0, y, z))
    return o


def build_sofa():
    tl = 'velvet_teal'
    base = rbox('base', (1.95, 0.84, 0.26), (0, 0, 0.3), tl, bev=0.07, seg=3, uv=0.8)
    seat = rbox('seat', (1.34, 0.72, 0.17), (0, -0.04, 0.505), tl, bev=0.07, seg=3, uv=0.8)
    arms = []
    for sx in (-1, 1):
        arms.append(rbox('arm', (0.3, 0.84, 0.46), (sx * 0.83, 0, 0.5), tl, bev=0.1, seg=3, uv=0.8))
        arms.append(rbox('cap', (0.3, 0.84, 0.045), (sx * 0.83, 0, 0.745), 'pearl', bev=0.02, seg=2, uv=None))
    shell = scallop('shell', 1.0, 0.34, tl, ribs=13, th=0.07)
    upright_half(shell, y=0.3, z=0.34, sz=0.82)
    trim = scallop('trim', 1.03, 0.36, 'pearl', ribs=13, th=0.025)
    upright_half(trim, y=0.31, z=0.34, sz=0.82)
    parts = [base, seat, shell] + arms
    legs = []
    for sx in (-0.85, 0.85):
        for sy in (-0.32, 0.32):
            legs.append(cyl('leg', 0.03, 0.17, (sx, sy, 0.0), 'brass', 12, r2=0.018, uv=None))
    p1 = rbox('pil', (0.4, 0.14, 0.36), (-0.42, -0.2, 0.74), 'velvet_coral', bev=0.06, seg=3, uv=0.5)
    B.move(p1, rot_deg=(-12, 0, 8))
    p2 = rbox('pil2', (0.36, 0.13, 0.34), (0.5, -0.18, 0.72), 'pearl_blue', bev=0.06, seg=3, uv=None)
    B.move(p2, rot_deg=(-10, 0, -10))
    sofa = mk(parts + legs + [p1, p2, trim], 'SM_Sofa', angle=40)
    return [sofa] + sockets(sit=(0, -0.05, 0.6)), dict(max_tris=9000, closed=False, view=(1.0, -1.35, 0.7))


def build_coffee_table():
    top = cyl('top', 0.56, 0.035, (0, 0, 0.405), 'frostedGlass_teal', 48, uv=None, bev=0.008)
    rim = B.lathe('rim', [(0.555, 0.405), (0.575, 0.41), (0.58, 0.425), (0.575, 0.44), (0.555, 0.44), (0.55, 0.42)], 56, 'brass', close=True)
    ped = lat('ped', [(0.0, 0.0), (0.34, 0.0, 'c'), (0.34, 0.03), (0.3, 0.06, 'c'), (0.12, 0.11), (0.075, 0.2), (0.09, 0.32), (0.16, 0.395), (0.0, 0.405)], 'ceramic_pearl', seg=48,
              radial=lambda i, t, r, z: r * (1 + 0.05 * abs(math.sin(t * 6))) if z < 0.12 else r)
    ring = B.lathe('ring', [(0.337, 0.03), (0.342, 0.03), (0.342, 0.036), (0.337, 0.036)], 48, 'brass', close=False)
    t = mk([top, rim, ped, ring], 'SM_CoffeeTable', angle=35)
    return [t] + sockets(top=(0, 0, 0.44)), dict(max_tris=5000, closed=False)


def build_desk():
    top = rbox('top', (1.62, 0.78, 0.05), (0, 0, 0.735), 'oak_bleach', bev=0.016, uv=0.9)
    ped = rbox('ped', (0.5, 0.72, 0.7), (-0.54, 0, 0.35), 'oak_bleach', bev=0.012, uv=0.9)
    parts = [top, ped]
    for i, z in enumerate((0.58, 0.38, 0.18)):
        d = rbox('dr', (0.44, 0.02, 0.17), (-0.54, -0.368, z), 'ceramic_pearl', bev=0.01, uv=None)
        kn = B.uvsphere('kn', 0.022, (-0.54, -0.39, z), 10, 8, 'brass')
        parts += [d, kn]
    for sy in (-0.3, 0.3):
        lg = lat('leg', [(0.0, 0.0), (0.02, 0.0), (0.04, 0.5), (0.05, 0.7), (0.0, 0.7)], 'brass', seg=12, uv=None, sub=0)
        B.move(lg, loc=(0.68, sy, 0))
        parts.append(lg)
    # 顯示器（螢幕面獨立成一個 canvas 物件）
    mbase = B.cylinder('mb', 0.1, 0.012, (0.1, 0.1, 0.76), 24, 'ceramic_pearl')
    mneck = B.cylinder('mn', 0.018, 0.2, (0.1, 0.1, 0.76), 12, 'chrome')
    body = rbox('mon', (0.66, 0.04, 0.42), (0.1, 0.1, 1.09), 'ceramic_pearl', bev=0.016, uv=None)
    screen = B.box('SM_DeskPc_screen', (0.6, 0.004, 0.36), (0.1, 0.075, 1.09), 'canvas_screen')
    B.uv_fit(screen, axis='Y')
    kb = rbox('kb', (0.36, 0.12, 0.014), (0.1, -0.12, 0.767), 'ceramic_pearl', bev=0.005, uv=None)
    keys = rbox('keys', (0.33, 0.09, 0.006), (0.1, -0.12, 0.775), 'pearl_blue', bev=0.002, seg=1, uv=None)
    ms = B.uvsphere('ms', 0.032, (0.42, -0.12, 0.77), 12, 8, 'pearl')
    B.move(ms, scale=(0.8, 1.2, 0.5), bake=True)
    lamp_base = cyl('lb', 0.07, 0.02, (-0.6, 0.22, 0.76), 'brass', 20, uv=None)
    lamp_arm = tube('la', [(-0.6, 0.22, 0.78), (-0.6, 0.2, 1.05), (-0.5, 0.12, 1.2)], 0.012, 'brass', res=8)
    lamp_head = lat('lh', [(0.0, 0.0), (0.05, 0.0), (0.08, 0.06), (0.0, 0.07)], 'emissive_warm', seg=20, uv=None, sub=0)
    B.move(lamp_head, loc=(-0.5, 0.12, 1.14), rot_deg=(20, 0, 0))
    # 第四輪：桌上的小東西——馬克杯、一疊紙、筆筒（珠光白＋黃銅，和整組同色系）
    mug = lat('mug', [(0.0, 0.0), (0.04, 0.0), (0.042, 0.01), (0.042, 0.1), (0.036, 0.1), (0.036, 0.012), (0.0, 0.012)], 'ceramic_pearl', seg=16, uv=None, sub=0)
    B.move(mug, loc=(0.58, 0.18, 0.76))
    mh = tube('mh', [(0.62, 0.18, 0.835), (0.66, 0.18, 0.815), (0.66, 0.18, 0.785), (0.62, 0.18, 0.77)], 0.008, 'ceramic_pearl', res=3, bres=1, kind='POLY')
    papers = []
    for k in range(3):
        pp = rbox('pp', (0.22, 0.3, 0.006), (0, 0, 0), 'pearl', bev=0, uv=None)
        B.move(pp, rot_deg=(0, 0, -8 + k * 7), loc=(-0.25, 0.05, 0.763 + k * 0.007))
        papers.append(pp)
    cup = lat('pcup', [(0.0, 0.0), (0.035, 0.0), (0.035, 0.11), (0.03, 0.11), (0.03, 0.01), (0.0, 0.01)], 'brass', seg=12, uv=None, sub=0)
    B.move(cup, loc=(-0.72, -0.2, 0.76))
    pens = [tube('pen', [(-0.72 + dx, -0.2 + dy, 0.78), (-0.72 + dx * 2.2, -0.2 + dy * 2.2, 0.93)], 0.005, m, res=2, bres=1, kind='POLY') for dx, dy, m in ((0.01, 0.0, 'pearl'), (-0.008, 0.01, 'pearl_blue'), (0.0, -0.012, 'brass'))]
    desk = mk(parts + [mbase, mneck, body, kb, keys, ms, lamp_base, lamp_arm, lamp_head, mug, mh, cup] + papers + pens, 'SM_DeskPc', angle=38)
    return [desk, screen] + sockets(seat=(0.1, -0.7, 0), screen=(0.1, 0.05, 1.09)), dict(max_tris=9000, closed=False, view=(1.0, -1.3, 0.7))


def build_chair():
    seat = lat('seat', [(0.0, 0.0), (0.25, 0.0, 'c'), (0.27, 0.025), (0.25, 0.07, 'c'), (0.0, 0.075)], 'velvet_coral', seg=36, uv=0.5, sub=2)
    B.move(seat, loc=(0, 0, 0.44))
    post = cyl('post', 0.03, 0.4, (0, 0, 0.06), 'chrome', 14, uv=None)
    star = []
    for k in range(5):
        a = TAU * k / 5
        arm = rbox('sa', (0.3, 0.04, 0.03), (0.15, 0, 0.07), 'brass', bev=0.01, uv=None)
        arm.rotation_euler = (0, 0, a)
        wh = B.uvsphere('wh', 0.032, (math.cos(a) * 0.3, math.sin(a) * 0.3, 0.032), 10, 8, 'chrome')
        star += [arm, wh]
    sh = scallop('sh', 0.3, 0.1, 'velvet_coral', seg=48, ribs=9, th=0.04)
    B.move(sh, rot_deg=(90, 0, 0))
    B.bisect(sh, (0, 0, 0), (0, 0, -1))
    B.move(sh, loc=(0, 0.2, 0.62))
    ch = mk([seat, post, sh] + star, 'SM_Chair', angle=40)
    return [ch] + sockets(seat=(0, 0, 0.52)), dict(max_tris=5000, closed=False)


def build_wardrobe():
    W, D, H = 1.56, 0.62, 2.26
    car = rbox('car', (W, D, H), (0, 0, H / 2 + 0.1), 'oak_bleach', bev=0, uv=0.9)
    cut = B.box('cut_in', (W - 0.1, D - 0.07, H - 0.12), (0, -0.04, H / 2 + 0.1), 'oak_bleach')
    B.boolean(car, cut, transfer_materials=False)
    B.apply(car)
    B.remove(cut)
    B.uv_box(car, 0.9)
    B.bevel(car, 0.014, 2)
    back = rbox('back', (W - 0.1, 0.012, H - 0.12), (0, D / 2 - 0.045, H / 2 + 0.1), 'velvet_teal', bev=0, uv=0.5)
    rail = B.cylinder('rail', 0.013, W - 0.1, (0, 0, 0), 12, 'brass')
    B.move(rail, loc=(0, 0.0, H - 0.2), rot_deg=(0, 90, 0))
    shelf = rbox('shelf', (W - 0.1, D - 0.12, 0.025), (0, 0.0, H - 0.5), 'oak_bleach', bev=0.006, uv=0.9)
    crest = scallop('crest', 0.55, 0.12, 'pearl', seg=48, ribs=9, th=0.03)
    B.move(crest, rot_deg=(90, 0, 0))
    B.bisect(crest, (0, 0, 0), (0, 0, -1))
    B.move(crest, loc=(0, -D / 2 + 0.03, H + 0.1), scale=(1.0, 1.0, 0.6))
    cornice = rbox('cor', (W + 0.08, D + 0.06, 0.07), (0, 0, H + 0.1 + 0.02), 'oak_bleach', bev=0.016, uv=0.9)
    plinth = rbox('pl', (W + 0.04, D + 0.04, 0.1), (0, 0, 0.05), 'oak_bleach', bev=0.012, uv=0.9)
    body = mk([car, back, rail, shelf, cornice, plinth, crest], 'SM_Wardrobe', angle=38)
    objs = [body]
    dw = W / 2 - 0.03
    for side, nm in ((-1, 'doorL'), (1, 'doorR')):
        fr = rbox('fr', (dw, 0.036, H - 0.1), (side * (dw / 2 + 0.01), -D / 2 - 0.006, H / 2 + 0.1), 'oak_bleach', bev=0.012, uv=0.9)
        pn = rbox('pn', (dw - 0.2, 0.012, H - 0.45), (side * (dw / 2 + 0.01), -D / 2 - 0.028, H / 2 + 0.1), 'ceramic_pearl', bev=0.01, uv=None)
        cr = lat('cr', [(0.0, 0.0), (0.13, 0.0), (0.15, 0.02), (0.0, 0.05)], 'pearl', seg=18, uv=None, sub=0)
        B.move(cr, loc=(side * (dw / 2 + 0.01), -D / 2 - 0.035, H / 2 + 0.55), rot_deg=(90, 0, 0))
        kn = B.uvsphere('kn', 0.026, (side * 0.08, -D / 2 - 0.05, H / 2 + 0.1), 12, 8, 'brass')
        dp = [fr, pn, cr, kn]
        # 第四輪：鉸鏈、鎖孔片、門板的一圈黃銅壓線
        for hz in (0.45, H - 0.25):
            dp.append(cyl('hg', 0.011, 0.1, (side * (W / 2 - 0.045), -D / 2 - 0.026, hz), 'brass', 8, uv=None))
        dp.append(rbox('esc', (0.026, 0.006, 0.06), (side * 0.08, -D / 2 - 0.028, H / 2 + 0.01), 'brass', bev=0.003, uv=None))
        for (sx, sz, px, pz) in ((dw - 0.16, 0.012, 0, (H - 0.45) / 2 + 0.02), (dw - 0.16, 0.012, 0, -(H - 0.45) / 2 - 0.02), (0.012, H - 0.41, (dw - 0.16) / 2, 0), (0.012, H - 0.41, -(dw - 0.16) / 2, 0)):
            dp.append(rbox('mold', (sx, 0.01, sz), (side * (dw / 2 + 0.01) + px, -D / 2 - 0.03, H / 2 + 0.1 + pz), 'brass', bev=0.002, uv=None))
        door = mk(dp, 'SM_Wardrobe_' + nm, angle=40)
        pivot(door, (side * (W / 2 - 0.045), -D / 2 - 0.006, 0))
        objs.append(door)
    hs = {'hanger%d' % i: (-0.6 + i * 0.24, 0.0, H - 0.22) for i in range(6)}
    objs += sockets(**hs)
    return objs, dict(max_tris=12000, closed=False, view=(1.0, -1.35, 0.6))


def build_cabinet():
    W, D, H = 1.1, 0.44, 2.0
    car = rbox('car', (W, D, H), (0, 0, H / 2 + 0.08), 'oak_bleach', bev=0, uv=0.9)
    cut = B.box('cut_in', (W - 0.08, D - 0.05, H - 0.1), (0, -0.04, H / 2 + 0.08), 'oak_bleach')
    B.boolean(car, cut, transfer_materials=False)
    B.apply(car)
    B.remove(cut)
    B.uv_box(car, 0.9)
    B.bevel(car, 0.012, 2)
    back = rbox('back', (W - 0.08, 0.01, H - 0.1), (0, D / 2 - 0.03, H / 2 + 0.08), 'pearl_blue', bev=0, uv=None)
    parts = [car, back]
    for z in (0.5, 0.95, 1.4, 1.85):
        parts.append(rbox('sh', (W - 0.08, D - 0.09, 0.012), (0, -0.01, z), 'clearGlass', bev=0, uv=None))
    strip = rbox('strip', (W - 0.14, 0.035, 0.014), (0, -D / 2 + 0.07, H + 0.02), 'emissive_aqua', bev=0, uv=None)
    plinth = rbox('pl', (W + 0.04, D + 0.04, 0.08), (0, 0, 0.04), 'oak_bleach', bev=0.01, uv=0.9)
    crest = scallop('crest', 0.4, 0.08, 'pearl', seg=40, ribs=7, th=0.025)
    B.move(crest, rot_deg=(90, 0, 0))
    B.bisect(crest, (0, 0, 0), (0, 0, -1))
    B.move(crest, loc=(0, -D / 2 + 0.03, H + 0.1), scale=(1.0, 1.0, 0.55))
    body = mk(parts + [strip, plinth, crest], 'SM_Cabinet', angle=40)
    fw = W - 0.06
    fr = [rbox('f1', (0.04, 0.03, H - 0.08), (-fw / 2 + 0.02, 0, H / 2 + 0.08), 'oak_bleach', bev=0.006, uv=0.9),
          rbox('f2', (0.04, 0.03, H - 0.08), (fw / 2 - 0.02, 0, H / 2 + 0.08), 'oak_bleach', bev=0.006, uv=0.9),
          rbox('f3', (fw, 0.03, 0.04), (0, 0, 0.12), 'oak_bleach', bev=0.006, uv=0.9),
          rbox('f4', (fw, 0.03, 0.04), (0, 0, H + 0.04), 'oak_bleach', bev=0.006, uv=0.9),
          rbox('gl', (fw - 0.06, 0.008, H - 0.14), (0, 0, H / 2 + 0.08), 'clearGlass', bev=0, uv=None),
          B.uvsphere('kn', 0.022, (fw / 2 - 0.07, -0.035, H / 2 + 0.08), 10, 8, 'brass')]
    for hz in (0.35, H - 0.2):   # 第四輪：鉸鏈
        fr.append(cyl('hg', 0.01, 0.09, (-fw / 2 + 0.004, -0.022, hz), 'brass', 8, uv=None))
    door = mk(fr, 'SM_Cabinet_door', angle=40)
    for v in door.data.vertices:
        v.co.y += -D / 2 - 0.012
    door.data.update()
    pivot(door, (-fw / 2, -D / 2 - 0.012, 0))
    return [body, door] + sockets(inside=(0, 0, 1.0)), dict(max_tris=9000, closed=False, view=(1.0, -1.35, 0.6))


def build_tv():
    W, D, H = 1.95, 0.5, 0.52
    body = rbox('body', (W, D, H - 0.06), (0, 0, 0.06 + (H - 0.06) / 2), 'oak_bleach', bev=0.02, uv=0.9)
    top = rbox('top', (W + 0.06, D + 0.04, 0.03), (0, 0, H + 0.015), 'ceramic_pearl', bev=0.01, uv=None)
    parts = [body, top]
    for sx in (-0.62, 0, 0.62):
        f = rbox('fr', (0.56, 0.02, 0.36), (sx, -D / 2 - 0.004, 0.3), 'ceramic_pearl', bev=0.012, uv=None)
        kn = B.uvsphere('kn', 0.02, (sx, -D / 2 - 0.02, 0.3), 10, 8, 'brass')
        parts += [f, kn]
    for sx in (-0.85, 0.85):
        parts.append(cyl('ft', 0.045, 0.08, (sx, 0, 0.0), 'brass', 14, r2=0.03, uv=None))
    stand = rbox('stand', (0.5, 0.2, 0.025), (0, 0.05, H + 0.04), 'chrome', bev=0.008, uv=None)
    neck = rbox('neck', (0.08, 0.04, 0.2), (0, 0.1, H + 0.15), 'chrome', bev=0.008, uv=None)
    tvb = rbox('tv', (1.32, 0.05, 0.78), (0, 0.1, H + 0.65), 'lacquer_navy', bev=0.02, uv=None)
    screen = B.box('SM_Tv_screen', (1.24, 0.004, 0.7), (0, 0.073, H + 0.65), 'canvas_screen')
    B.uv_fit(screen, axis='Y')
    tvm = mk(parts + [stand, neck, tvb], 'SM_Tv', angle=38)
    return [tvm, screen] + sockets(top=(0.7, 0, H + 0.03), left=(-0.7, 0, H + 0.03), screen=(0, 0.07, H + 0.65)), dict(max_tris=7000, closed=False, view=(1.0, -1.35, 0.55))


def build_vanity():
    top = rbox('top', (1.12, 0.52, 0.04), (0, 0, 0.74), 'oak_bleach', bev=0.014, uv=0.9)
    parts = [top]
    for sx in (-0.5, 0.5):
        for sy in (-0.2, 0.2):
            lg = lat('lg', [(0.0, 0.0), (0.02, 0.0), (0.035, 0.4), (0.04, 0.72), (0.0, 0.72)], 'oak_bleach', seg=14, uv=None, sub=0)
            B.move(lg, loc=(sx, sy, 0))
            parts.append(lg)
    for sx in (-0.2, 0.2):
        dr = rbox('dr', (0.34, 0.45, 0.14), (sx, 0, 0.6), 'oak_bleach', bev=0.01, uv=0.9)
        fc = rbox('fc', (0.32, 0.02, 0.12), (sx, -0.235, 0.6), 'ceramic_pearl', bev=0.008, uv=None)
        kn = B.uvsphere('kn', 0.02, (sx, -0.255, 0.6), 10, 8, 'brass')
        parts += [dr, fc, kn]
    skirt = scallop('sk', 0.55, 0.1, 'pearl', seg=40, ribs=8, th=0.025)
    # 鏡子：圓框＋鏡面（獨立物件）＋一圈燈泡
    ring = B.lathe('ring', [(0.34, -0.02), (0.4, -0.02), (0.42, 0.0), (0.42, 0.03), (0.4, 0.05), (0.34, 0.05), (0.33, 0.015)], 56, 'brass', close=True)
    B.move(ring, loc=(0, 0.1, 1.28), rot_deg=(90, 0, 0))
    mir = B.cylinder('SM_Vanity_mirror', 0.345, 0.012, (0, 0, 0), 56, 'chrome')
    B.move(mir, loc=(0, 0.1, 1.28), rot_deg=(90, 0, 0))
    bulbs = []
    for k in range(10):
        a = TAU * (k + 0.5) / 10
        bulbs.append(B.uvsphere('bu', 0.024, (math.cos(a) * 0.37, 0.07, 1.28 + math.sin(a) * 0.37), 10, 8, 'emissive_warm'))
    arm = rbox('arm', (0.06, 0.05, 0.16), (0, 0.18, 0.82), 'brass', bev=0.01, uv=None)
    body = mk(parts + [ring, arm] + bulbs, 'SM_Vanity', angle=38)
    mir_o = mk([mir], 'SM_Vanity_mirror', angle=60)
    return [body, mir_o] + sockets(mirror=(0, 0.06, 1.28)), dict(max_tris=9000, closed=False, view=(1.0, -1.35, 0.7))


def build_stool():
    seat = lat('seat', [(0.0, 0.0), (0.2, 0.0, 'c'), (0.22, 0.02), (0.2, 0.065, 'c'), (0.0, 0.07)], 'velvet_teal', seg=36, uv=0.5, sub=2)
    B.move(seat, loc=(0, 0, 0.4))
    lg = []
    for k in range(3):
        a = TAU * k / 3 + 0.4
        t = tube('lg', [(math.cos(a) * 0.13, math.sin(a) * 0.13, 0.4), (math.cos(a) * 0.19, math.sin(a) * 0.19, 0.2), (math.cos(a) * 0.23, math.sin(a) * 0.23, 0.0)], 0.018, 'brass', res=6, radii=[1, 1, 0.8])
        lg.append(t)
    ring = B.lathe('rg', [(0.17, 0.2), (0.185, 0.2), (0.185, 0.212), (0.17, 0.212)], 36, 'brass', close=False)
    s = mk([seat, ring] + lg, 'SM_Stool', angle=40)
    return [s], dict(max_tris=3000, closed=False)


def build_kitchen():
    W, D = 2.3, 0.66
    low = rbox('low', (W, D, 0.84), (0, 0, 0.5), 'oak_bleach', bev=0.012, uv=0.9)
    plin = rbox('plin', (W - 0.1, D - 0.1, 0.08), (0, 0, 0.04), 'darkWood_teak', bev=0.01, uv=0.9)
    cnt = rbox('cnt', (W + 0.04, D + 0.04, 0.05), (0, 0, 0.945), 'marble_white', bev=0.012, uv=0.8)
    sink = B.box('cut_sink', (0.5, 0.36, 0.2), (-0.62, -0.02, 0.97), 'marble_white')
    B.boolean(cnt, sink, transfer_materials=False)
    B.apply(cnt)
    B.remove(sink)
    B.uv_box(cnt, 0.8)
    basin = rbox('basin', (0.52, 0.38, 0.012), (-0.62, -0.02, 0.88), 'chrome', bev=0.004, seg=1, uv=None)
    parts = [low, plin, cnt, basin]
    for i, sx in enumerate((-0.76, -0.25, 0.26, 0.77)):
        f = rbox('dr', (0.46, 0.02, 0.72), (sx, -D / 2 - 0.004, 0.5), 'ceramic_pearl', bev=0.012, uv=None)
        kn = B.uvsphere('kn', 0.02, (sx + (0.18 if i % 2 == 0 else -0.18), -D / 2 - 0.022, 0.62), 10, 8, 'brass')
        parts += [f, kn]
    fau = tube('fau', [(-0.62, 0.2, 0.97), (-0.62, 0.2, 1.22), (-0.62, 0.05, 1.28), (-0.62, -0.05, 1.18)], 0.016, 'chrome', res=8)
    # 爐台與兩個鍋
    for sx in (0.55, 1.0):
        parts.append(lat('bu', [(0.03, 0.0), (0.09, 0.0), (0.1, 0.012), (0.03, 0.015)], 'iron', seg=24, uv=None, sub=0))
        parts[-1].location = (sx - 0.1, -0.02, 0.972)
        B.apply_transform(parts[-1])
    pot = lat('pot', [(0.0, 0.0), (0.12, 0.0), (0.135, 0.02), (0.135, 0.16), (0.14, 0.17), (0.125, 0.17), (0.125, 0.04), (0.0, 0.03)], 'copper', seg=32, uv=None, sub=0)
    B.move(pot, loc=(0.45, -0.02, 0.972))
    lid = lat('lid', [(0.0, 0.17), (0.12, 0.17), (0.14, 0.18), (0.0, 0.22)], 'copper', seg=32, uv=None, sub=0)
    B.move(lid, loc=(0.45, -0.02, 0.972))
    # 島台背面的矮擋水板（整個廚房是面向鏡頭的島台）
    splash = rbox('sp', (W, 0.05, 0.3), (0, D / 2 + 0.02, 1.12), 'ceramic_pearl', bev=0.012, uv=None)
    fau.name = 'fau'
    kit = mk(parts + [fau, pot, splash], 'SM_Kitchen', angle=38)
    lidm = mk([lid], 'SM_Kitchen_lid', angle=40)
    pivot(lidm, (0.45, -0.02, 1.14))
    return [kit, lidm] + sockets(steam=(0.45, -0.02, 1.2), board=(0.0, -0.02, 0.97), sink=(-0.62, 0.0, 0.9)), dict(max_tris=12000, closed=False, view=(1.0, -1.4, 0.7))


def build_aquarium():
    R = 0.72
    base = lat('base', [(0.0, 0.0), (0.8, 0.0, 'c'), (0.8, 0.05), (0.76, 0.1, 'c'), (0.62, 0.18), (0.6, 0.45), (0.76, 0.52, 'c'), (0.76, 0.58), (0.0, 0.58)], 'ceramic_pearl', seg=72, uv=0.9,
               radial=lambda i, t, r, z: r * (1 + 0.04 * abs(math.sin(t * 5))) if 0.1 < z < 0.5 else r)
    ring = B.lathe('rg', [(0.74, 0.55), (0.77, 0.56), (0.77, 0.6), (0.74, 0.61)], 72, 'brass', close=True)
    glass = B.lathe('glass', [(R, 0.6), (R + 0.025, 0.6), (R + 0.025, 2.28), (R, 2.28)], 72, 'clearGlass', close=True)
    sand = lat('sand', [(0.0, 0.58), (R - 0.01, 0.58), (R - 0.01, 0.7), (0.5, 0.74), (0.0, 0.8)], 'felt_sand', seg=48, uv=0.5, sub=0)
    cap = lat('cap', [(0.0, 2.26), (0.78, 2.26, 'c'), (0.8, 2.3), (0.76, 2.4, 'c'), (0.5, 2.46), (0.0, 2.5)], 'lacquer_navy', seg=72, uv=None)
    capr = B.lathe('cr', [(0.76, 2.3), (0.79, 2.3), (0.79, 2.34), (0.76, 2.34)], 72, 'brass', close=True)
    lamp = B.lathe('lamp', [(0.0, 2.25), (0.5, 2.25), (0.5, 2.262), (0.0, 2.262)], 48, 'emissive_aqua', close=False)
    rocks = []
    rr = [(0.3, 0.1, 0.16, 0.12), (-0.25, -0.3, 0.2, 0.14), (-0.1, 0.35, 0.14, 0.1), (0.4, -0.25, 0.1, 0.07)]
    for i, (x, y, rd, h) in enumerate(rr):
        rk = B.uvsphere('rk', rd, (x, y, 0.72), 10, 7, 'ceramic_sand')
        B.deform(rk, lambda v, i=i: (v.x * (1 + 0.15 * math.sin(v.z * 40 + i)), v.y, v.z * 0.7 + 0.01 * math.sin(v.x * 30)))
        rocks.append(rk)
    aq = mk([base, ring, cap, capr, sand] + rocks, 'SM_Aquarium', angle=45)
    gl = mk([glass], 'SM_Aquarium_glass', angle=180)
    lm = mk([lamp], 'SM_Aquarium_lamp', angle=60)
    return [aq, gl, lm] + sockets(feed=(0, 0, 2.28), water=(0, 0, 1.0), center=(0, 0, 1.4)), dict(max_tris=16000, closed=False, view=(1.0, -1.35, 0.5))


ASSETS = {
    'sofa': ('sofa', build_sofa), 'coffee': ('coffee_table', build_coffee_table), 'desk': ('desk', build_desk), 'chair': ('chair', build_chair),
    'wardrobe': ('wardrobe', build_wardrobe), 'cabinet': ('cabinet', build_cabinet), 'tv': ('tv_console', build_tv), 'vanity': ('vanity', build_vanity),
    'stool': ('stool', build_stool), 'kitchen': ('kitchen', build_kitchen), 'aquarium': ('aquarium', build_aquarium),
}
