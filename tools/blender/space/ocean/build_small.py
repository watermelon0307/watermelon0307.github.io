"""深海夢遊：桌面小物與功能家具（手機、日記本、收音機、水晶球、錢包、相機、遊戲機、畫架、郵筒、玩具箱、寵物窩）。
這些在房間裡會放大 2～3 倍（微縮模型的誇張比例），所以建模時用真實尺寸、細節集中在正面。"""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)
from kit import *
from build_big import scallop, upright_half


def knob(name, r, h, loc, mat='brass', seg=24, ridges=0):
    """朝正面（-Y）的旋鈕，原點在旋鈕中心（可繞 Y 軸轉）。"""
    prof = [(0.0, 0.0), (r, 0.0), (r * 1.03, h * 0.2), (r * 0.92, h * 0.85), (r * 0.8, h), (0.0, h)]
    rad = (lambda i, t, rr, z: rr * (1 + 0.04 * math.cos(t * ridges))) if ridges else None
    o = B.lathe(name, prof, seg, mat, radial=rad)
    B.move(o, loc=loc, rot_deg=(90, 0, 0))
    return o


def build_phone():
    body = rbox('body', (0.078, 0.0095, 0.158), (0, 0, 0.1), 'chrome', bev=0.0075, seg=3, uv=None)
    back = rbox('back', (0.072, 0.002, 0.15), (0, 0.0055, 0.1), 'pearl_blue', bev=0.004, seg=2, uv=None)
    cam = B.cylinder('cam', 0.013, 0.004, (0, 0, 0), 20, 'lacquer_navy')
    B.move(cam, loc=(-0.02, 0.0085, 0.16), rot_deg=(90, 0, 0))
    cam2 = B.cylinder('cam2', 0.013, 0.004, (0, 0, 0), 20, 'lacquer_navy')
    B.move(cam2, loc=(-0.02, 0.0085, 0.13), rot_deg=(90, 0, 0))
    screen = B.box('SM_Phone_screen', (0.068, 0.0016, 0.148), (0, -0.0049, 0.1), 'canvas_screen')
    B.uv_fit(screen, axis='Y')
    # 扇貝座：手機靠在小貝殼裡
    sh = scallop('sh', 0.09, 0.05, 'pearl', seg=48, ribs=9, th=0.01)
    upright_half(sh, y=0.02, z=0.02, sz=1.0)
    B.move(sh, rot_deg=(-12, 0, 0))
    pad = lat('pad', [(0.0, 0.0), (0.095, 0.0, 'c'), (0.1, 0.012), (0.09, 0.02, 'c'), (0.0, 0.022)], 'ceramic_pearl', seg=40, uv=None, sub=2)
    ph = mk([body, back, cam, cam2, sh, pad], 'SM_Phone', angle=40)
    return [ph, screen] + sockets(screen=(0, -0.006, 0.1)), dict(max_tris=5000, closed=False, view=(0.8, -1.4, 0.5))


def build_diary():
    W, D = 0.15, 0.21
    back = rbox('back', (W, D, 0.006), (0, 0, 0.003), 'leather_navy', bev=0.003, seg=2, uv=0.4)
    spine = rbox('spine', (0.012, D, 0.04), (-W / 2 + 0.002, 0, 0.02), 'leather_navy', bev=0.005, seg=2, uv=0.4)
    pages = rbox('pages', (W - 0.014, D - 0.012, 0.028), (0.004, 0, 0.02), 'paper', bev=0.002, seg=1, uv=0.3)
    ribbon = rbox('rib', (0.008, 0.07, 0.002), (0.02, -D / 2 - 0.03, 0.006), 'felt_coral', bev=0, uv=None)
    base = mk([back, spine, pages, ribbon], 'SM_Diary', angle=40)
    cov = rbox('cov', (W - 0.004, D, 0.006), (0.0, 0, 0.0), 'leather_navy', bev=0.003, seg=2, uv=0.4)
    inl = lat('inl', [(0.0, 0.0), (0.03, 0.0), (0.032, 0.002), (0.03, 0.004), (0.0, 0.004)], 'pearl', seg=32, uv=None, sub=0)
    B.move(inl, loc=(0.002, 0.01, 0.003))
    star = B.extrude_outline('star', [(math.cos(TAU * i / 10 + math.pi / 2) * (0.014 if i % 2 == 0 else 0.0065) + 0.002, math.sin(TAU * i / 10 + math.pi / 2) * (0.014 if i % 2 == 0 else 0.0065) + 0.01) for i in range(10)], 0.002, 'gold', axis='Z')
    B.move(star, loc=(0, 0, 0.0055))
    corners = []
    for sx in (-1, 1):
        for sy in (-1, 1):
            corners.append(rbox('cn', (0.018, 0.018, 0.0075), (sx * (W / 2 - 0.007) , sy * (D / 2 - 0.007), 0.0), 'brass', bev=0.002, seg=1, uv=None))
    for o in [cov, inl, star] + corners:
        for v in o.data.vertices:
            v.co.z += 0.036
        o.data.update()
    cover = mk([cov, inl, star] + corners, 'SM_Diary_cover', angle=40)
    pivot(cover, (-W / 2 + 0.002, 0, 0.036))
    return [base, cover], dict(max_tris=4000, closed=False, view=(0.8, -1.4, 0.7))


def build_radio():
    W, D, H = 0.46, 0.2, 0.28
    body = rbox('body', (W, D, H), (0, 0, H / 2 + 0.02), 'oak_bleach', bev=0.034, seg=3, uv=0.5)
    face = rbox('face', (W - 0.04, 0.01, H - 0.04), (0, -D / 2 - 0.0, H / 2 + 0.02), 'ceramic_pearl', bev=0.02, seg=2, uv=None)
    parts = [body, face]
    for k, r in enumerate((0.1, 0.082, 0.064, 0.046, 0.028)):
        ring = B.lathe('gr', [(r - 0.006, 0.0), (r, 0.0), (r, 0.006), (r - 0.006, 0.006)], 36, 'brass' if k % 2 == 0 else 'pearl_blue', close=True)
        B.move(ring, loc=(-0.12, -D / 2 - 0.004, H / 2 + 0.02), rot_deg=(90, 0, 0))
        parts.append(ring)
    dial = B.box('SM_Radio_dial', (0.15, 0.003, 0.06), (0.1, -D / 2 - 0.0065, H / 2 + 0.1), 'canvas_dial')
    B.uv_fit(dial, axis='Y')
    frame = rbox('fr', (0.17, 0.008, 0.08), (0.1, -D / 2 - 0.003, H / 2 + 0.1), 'brass', bev=0.004, seg=1, uv=None)
    handle = tube('hd', [(-0.16, 0, H + 0.03), (-0.16, 0, H + 0.1), (0.16, 0, H + 0.1), (0.16, 0, H + 0.03)], 0.007, 'brass', res=8)
    ant = tube('ant', [(0.2, 0.07, H + 0.02), (0.26, 0.1, H + 0.3)], 0.004, 'chrome', kind='POLY')
    ant_t = B.uvsphere('at', 0.01, (0.26, 0.1, H + 0.3), 10, 8, 'brass')
    feet = [cyl('ft', 0.016, 0.02, (sx * 0.19, sy * 0.07, 0.0), 'brass', 12, r2=0.01, uv=None) for sx in (-1, 1) for sy in (-1, 1)]
    r = mk(parts + [frame, handle, ant, ant_t] + feet, 'SM_Radio', angle=40)
    k1 = knob('SM_Radio_knob1', 0.026, 0.02, (0.06, -D / 2 - 0.012, H / 2 - 0.04), ridges=14)
    k2 = knob('SM_Radio_knob2', 0.026, 0.02, (0.14, -D / 2 - 0.012, H / 2 - 0.04), ridges=14)
    k1m = mk([k1], 'SM_Radio_knob1', angle=40)
    k2m = mk([k2], 'SM_Radio_knob2', angle=40)
    pivot(k1m, (0.06, -D / 2 - 0.012, H / 2 - 0.04))
    pivot(k2m, (0.14, -D / 2 - 0.012, H / 2 - 0.04))
    return [r, dial, k1m, k2m] + sockets(speaker=(-0.12, -D / 2 - 0.01, H / 2 + 0.02)), dict(max_tris=6000, closed=False, view=(0.8, -1.4, 0.5))


def build_crystal():
    base = lat('base', [(0.0, 0.0), (0.13, 0.0, 'c'), (0.14, 0.012), (0.12, 0.03, 'c'), (0.07, 0.05), (0.05, 0.08), (0.075, 0.11, 'c'), (0.1, 0.125), (0.0, 0.125)], 'brass', seg=40, uv=None, sub=2)
    claws = []
    for k in range(3):
        a = TAU * k / 3
        claws.append(tube('cl', [(math.cos(a) * 0.1, math.sin(a) * 0.1, 0.12), (math.cos(a) * 0.125, math.sin(a) * 0.125, 0.16), (math.cos(a) * 0.115, math.sin(a) * 0.115, 0.22)], 0.007, 'brass', res=8, radii=[1, 0.9, 0.5]))
    pb = mk([base] + claws, 'SM_Crystal', angle=40)
    ball = B.uvsphere('ball', 0.12, (0, 0, 0.23), 40, 24, 'opticalGlass')
    bl = mk([ball], 'SM_Crystal_ball', angle=180)
    return [pb, bl] + sockets(core=(0, 0, 0.23)), dict(max_tris=6000, closed=False, view=(0.8, -1.4, 0.4))


def build_wallet():
    W, D = 0.2, 0.11
    body = rbox('body', (W, D, 0.03), (0, 0, 0.015), 'leather_coral', bev=0.008, seg=3, uv=0.3)
    stitch = rbox('st', (W - 0.02, D - 0.02, 0.0015), (0, 0, 0.0305), 'ceramic_sand', bev=0, uv=None)
    coins = [cyl('co', 0.016, 0.003, (-0.045 + (k % 3) * 0.01, -0.01 + (k // 3) * 0.015, 0.03 + 0.003 * (k % 3)), 'gold', 20, uv=None) for k in range(5)]
    base = mk([body, stitch] + coins, 'SM_Wallet', angle=40)
    flap = rbox('flap', (W, D * 0.7, 0.012), (0, -D * 0.35 + 0.0, 0.0), 'leather_coral', bev=0.005, seg=2, uv=0.3)
    clasp = cyl('clasp', 0.012, 0.006, (0, -D * 0.63, 0.005), 'brass', 20, uv=None)
    pr = B.uvsphere('pr', 0.009, (0, -D * 0.63, 0.012), 12, 8, 'pearl')
    for o in (flap, clasp, pr):
        for v in o.data.vertices:
            v.co.z += 0.036
            v.co.y += D / 2
        o.data.update()
    fl = mk([flap, clasp, pr], 'SM_Wallet_flap', angle=40)
    pivot(fl, (0, D / 2, 0.036))
    return [base, fl], dict(max_tris=3500, closed=False, view=(0.8, -1.4, 0.7))


def build_camera():
    body = rbox('body', (0.11, 0.034, 0.066), (0, 0, 0.044), 'silver', bev=0.006, seg=3, uv=None)
    top = rbox('top', (0.11, 0.034, 0.018), (0, 0, 0.083), 'ceramic_pearl', bev=0.005, seg=2, uv=None)
    flash = rbox('fl', (0.026, 0.004, 0.014), (0.036, -0.0175, 0.07), 'pearl', bev=0.002, seg=1, uv=None)
    shut = cyl('sh', 0.009, 0.007, (0.03, 0.0, 0.092), 'brass', 14, uv=None)
    grip = rbox('gr', (0.022, 0.006, 0.05), (-0.044, -0.018, 0.044), 'lacquer_navy', bev=0.002, seg=1, uv=None)
    scr = rbox('scr', (0.056, 0.002, 0.038), (0.0, 0.017, 0.044), 'lacquer_navy', bev=0.002, seg=1, uv=None)
    strap = tube('strap', [(-0.05, 0.0, 0.07), (-0.08, -0.01, 0.0), (-0.03, -0.03, 0.0)], 0.003, 'felt_coral', res=8)
    stand = rbox('stand', (0.12, 0.04, 0.004), (0, 0, 0.002), 'silver', bev=0.001, seg=1, uv=None)
    cm = mk([body, top, flash, shut, grip, scr, strap, stand], 'SM_Camera', angle=40)
    lens = lat('lens', [(0.0, 0.0), (0.027, 0.0, 'c'), (0.027, 0.01), (0.023, 0.012, 'c'), (0.023, 0.026), (0.019, 0.028, 'c'), (0.019, 0.03), (0.0, 0.03)], 'chrome', seg=36, uv=None, sub=0)
    glass = B.lathe('lg', [(0.0, 0.031), (0.0165, 0.031), (0.0165, 0.0285), (0.0, 0.024)], 28, 'opticalGlass', close=False)
    ring = B.lathe('lr', [(0.021, 0.0), (0.0275, 0.0), (0.0275, 0.004), (0.021, 0.004)], 36, 'brass', close=True)
    ring.location.z = 0.012
    B.apply_transform(ring)
    for o in (lens, glass, ring):
        B.move(o, loc=(-0.0, -0.017, 0.044), rot_deg=(90, 0, 0))
    lm = mk([lens, glass, ring], 'SM_Camera_lens', angle=40)
    pivot(lm, (0, -0.017, 0.044))
    return [cm, lm] + sockets(lens=(0, -0.05, 0.044)), dict(max_tris=5000, closed=False, view=(0.8, -1.4, 0.5))


def build_console():
    body = rbox('body', (0.17, 0.028, 0.1), (0, 0, 0.07), 'plastic_coral', bev=0.012, seg=3, uv=None)
    bezel = rbox('bz', (0.1, 0.004, 0.076), (0.0, -0.0145, 0.075), 'lacquer_navy', bev=0.003, seg=1, uv=None)
    screen = B.box('SM_Console_screen', (0.088, 0.002, 0.064), (0.0, -0.0168, 0.075), 'canvas_screen')
    B.uv_fit(screen, axis='Y')
    pad = rbox('pad', (0.02, 0.004, 0.006), (-0.065, -0.015, 0.075), 'ceramic_pearl', bev=0.001, seg=1, uv=None)
    pad2 = rbox('pad2', (0.006, 0.004, 0.02), (-0.065, -0.015, 0.075), 'ceramic_pearl', bev=0.001, seg=1, uv=None)
    btns = [cyl('b', 0.007, 0.004, (0, 0, 0), 'plastic_teal', 16, uv=None) for _ in range(2)]
    for b, (x, z) in zip(btns, ((0.067, 0.082), (0.077, 0.066))):
        B.move(b, loc=(x, -0.016, z), rot_deg=(90, 0, 0))
    slot = rbox('slot', (0.056, 0.014, 0.006), (0.0, 0.0, 0.122), 'lacquer_navy', bev=0.001, seg=1, uv=None)
    foot = rbox('ft', (0.1, 0.04, 0.012), (0, 0.0, 0.006), 'pearl', bev=0.004, seg=2, uv=None)
    con = mk([body, bezel, pad, pad2, slot, foot] + btns, 'SM_Console', angle=40)
    cart = rbox('cart', (0.05, 0.01, 0.056), (0, 0, 0.0), 'plastic_teal', bev=0.003, seg=2, uv=None)
    lab = B.box('lab', (0.034, 0.0016, 0.028), (0, -0.0056, 0.006), 'ceramic_sand')
    pin = rbox('pin', (0.036, 0.006, 0.004), (0, 0, -0.026), 'gold', bev=0, uv=None)
    ct = mk([cart, lab, pin], 'SM_Console_cart', angle=40)
    pivot(ct, (0, 0, 0.0))
    ct.location = (0, 0, 0.125)                      # 卡匣放在機身上方，網頁端把它推進卡槽
    return [con, screen, ct] + sockets(slot=(0, 0, 0.124)), dict(max_tris=3500, closed=False, view=(0.8, -1.4, 0.6))


def build_easel():
    legs = []
    for sx in (-0.34, 0.34):
        legs.append(tube('lg', [(sx, -0.12, 0.0), (sx * 0.8, -0.02, 0.9), (sx * 0.6, 0.05, 1.7)], 0.02, 'oak_bleach', res=6, kind='POLY'))
    legs.append(tube('lb', [(0, 0.34, 0.0), (0, 0.18, 0.9), (0, 0.06, 1.72)], 0.02, 'oak_bleach', res=6, kind='POLY'))
    ledge = rbox('led', (0.74, 0.1, 0.03), (0, -0.075, 0.5), 'oak_bleach', bev=0.008, uv=0.5)
    top = rbox('top', (0.36, 0.05, 0.035), (0, 0.05, 1.7), 'oak_bleach', bev=0.008, uv=0.5)
    cross = rbox('cr', (0.7, 0.04, 0.03), (0, -0.03, 1.15), 'oak_bleach', bev=0.008, uv=0.5)
    pal = B.lathe('pal', [(0.0, 0.0), (0.09, 0.0), (0.09, 0.006), (0.0, 0.006)], 28, 'oak_bleach', close=True)
    B.move(pal, loc=(0.2, -0.08, 0.53), scale=(1.2, 0.8, 1))
    dots = [B.uvsphere('dt', 0.011, (0.2 + dx, -0.08 + dy, 0.545), 8, 6, m) for dx, dy, m in ((-0.06, 0.0, 'plastic_coral'), (-0.02, -0.03, 'plastic_teal'), (0.03, -0.02, 'gold'), (0.06, 0.02, 'pearl_blue'))]
    ea = mk(legs + [ledge, top, cross, pal] + dots, 'SM_Easel', angle=40)
    cv = rbox('cv', (0.58, 0.022, 0.72), (0, 0, 0.0), 'ceramic_pearl', bev=0.004, seg=1, uv=None)
    face = B.box('SM_Easel_canvas', (0.54, 0.002, 0.68), (0, -0.0125, 0.0), 'canvas_art')
    B.uv_fit(face, axis='Y')
    cvm = mk([cv], 'SM_Easel_board', angle=40)
    for o in (cvm, face):
        for v in o.data.vertices:
            v.co.z += 0.5 + 0.015 + 0.36
            v.co.y += -0.02
        o.data.update()
    for o in (cvm, face):
        B.move(o, rot_deg=(-6, 0, 0))
        pivot(o, (0, -0.02, 0.515))
    return [ea, cvm, face] + sockets(canvas=(0, -0.04, 0.9)), dict(max_tris=6000, closed=False, view=(0.8, -1.4, 0.5))


def build_mailbox():
    post = cyl('post', 0.03, 1.0, (0, 0, 0.0), 'brass', 16, r2=0.022, uv=None)
    foot = lat('ft', [(0.0, 0.0), (0.16, 0.0, 'c'), (0.16, 0.03), (0.07, 0.07, 'c'), (0.0, 0.07)], 'brass', seg=32, uv=None, sub=1)
    body = lat('body', [(0.0, -0.22), (0.15, -0.22, 'c'), (0.17, -0.2), (0.17, 0.2), (0.15, 0.22, 'c'), (0.0, 0.22)], 'ceramic_teal', seg=36, uv=None, sub=1)
    B.move(body, loc=(0, 0, 1.18), rot_deg=(90, 0, 0))
    B.bisect(body, (0, 0, 1.18), (0, 0, -1))
    belly = rbox('belly', (0.34, 0.44, 0.1), (0, 0, 1.13), 'ceramic_teal', bev=0.03, seg=3, uv=None)
    slot = rbox('slot', (0.22, 0.01, 0.02), (0, -0.222, 1.3), 'lacquer_navy', bev=0.002, seg=1, uv=None)
    ring = B.lathe('rg', [(0.15, -0.205), (0.178, -0.205), (0.178, -0.19), (0.15, -0.19)], 36, 'brass', close=True)
    B.move(ring, loc=(0, 0, 1.18), rot_deg=(90, 0, 0))
    B.bisect(ring, (0, 0, 1.18), (0, 0, -1))
    mb = mk([post, foot, body, belly, slot, ring], 'SM_Mailbox', angle=40)
    fpole = rbox('fp', (0.012, 0.012, 0.16), (0, 0, 0.08), 'brass', bev=0.002, seg=1, uv=None)
    flag = rbox('flag', (0.12, 0.012, 0.075), (0.066, 0, 0.14), 'plastic_coral', bev=0.004, seg=2, uv=None)
    fg = mk([fpole, flag], 'SM_Mailbox_flag', angle=40)
    pivot(fg, (0.185, 0.0, 1.22))
    return [mb, fg] + sockets(slot=(0, -0.24, 1.3)), dict(max_tris=5000, closed=False, view=(0.8, -1.4, 0.6))


def build_toybox():
    W, D, H = 0.84, 0.52, 0.42
    body = rbox('body', (W, D, H), (0, 0, H / 2 + 0.04), 'ceramic_coral', bev=0.03, seg=3, uv=None)
    bands = [rbox('bd', (0.06, D + 0.02, H + 0.01), (sx, 0, H / 2 + 0.04), 'brass', bev=0.006, seg=1, uv=None) for sx in (-0.3, 0.3)]
    ft = [cyl('ft', 0.035, 0.05, (sx * 0.36, sy * 0.2, 0.0), 'brass', 12, r2=0.025, uv=None) for sx in (-1, 1) for sy in (-1, 1)]
    inside = rbox('in', (W - 0.1, D - 0.1, 0.01), (0, 0, H + 0.04), 'felt_sand', bev=0, uv=None)
    toy = mk([body, inside] + bands + ft, 'SM_Toybox', angle=40)
    lid = rbox('lid', (W + 0.02, D + 0.02, 0.07), (0, 0, 0.0), 'pearl', bev=0.025, seg=3, uv=None)
    hd = tube('hd', [(-0.1, -D / 2 - 0.02, 0.0), (-0.1, -D / 2 - 0.05, 0.0), (0.1, -D / 2 - 0.05, 0.0), (0.1, -D / 2 - 0.02, 0.0)], 0.01, 'brass', res=6)
    for o in (lid, hd):
        for v in o.data.vertices:
            v.co.z += H + 0.04 + 0.035
            v.co.y += D / 2
        o.data.update()
    lm = mk([lid, hd], 'SM_Toybox_lid', angle=40)
    pivot(lm, (0, D / 2 + 0.0, H + 0.04))
    return [toy, lm] + sockets(inside=(0, 0, H + 0.1)), dict(max_tris=3500, closed=False, view=(0.8, -1.4, 0.7))


def build_toys():
    # 鯨魚玩偶
    wh = B.uvsphere('wh', 0.1, (0, 0, 0.1), 24, 14, 'plastic_blue')
    B.deform(wh, lambda v: (v.x * 1.5, v.y * 1.0, v.z * 0.95 + 0.02 * math.sin(v.x * 20)))
    tail = rbox('tl', (0.02, 0.1, 0.05), (-0.17, 0, 0.14), 'plastic_blue', bev=0.01, seg=2, uv=None)
    belly = B.uvsphere('bl', 0.085, (0.02, -0.005, 0.07), 20, 12, 'ceramic_pearl')
    B.deform(belly, lambda v: (v.x * 1.5, v.y * 0.95, v.z * 0.8))
    eyes = [B.uvsphere('ey', 0.012, (0.11, sy * 0.07, 0.14), 8, 6, 'lacquer_navy') for sy in (-1, 1)]
    whale = mk([wh, belly, tail] + eyes, 'SM_Toy_whale', angle=60)
    # 海星
    pts = [(math.cos(TAU * i / 10 + math.pi / 2) * (0.1 if i % 2 == 0 else 0.045), math.sin(TAU * i / 10 + math.pi / 2) * (0.1 if i % 2 == 0 else 0.045)) for i in range(10)]
    st = B.extrude_outline('st', pts, 0.035, 'plastic_coral', axis='Z')
    B.bevel(st, 0.012, 3)
    star = mk([st], 'SM_Toy_star', angle=60)
    # 小貝殼（可愛的玩具貝殼）
    sh = scallop('sh', 0.09, 0.045, 'pearl', seg=36, ribs=9, th=0.012)
    shell = mk([sh], 'SM_Toy_shell', angle=60)
    return [whale, star, shell], dict(max_tris=3000, closed=False, layout=(3, 0.3, 0.3), view=(0.8, -1.4, 0.7))


def build_petbed():
    bowl = scallop('bowl', 0.56, 0.24, 'pearl', seg=64, ribs=11, th=0.03)
    cush = lat('cu', [(0.0, 0.05), (0.42, 0.06), (0.46, 0.1), (0.42, 0.16), (0.3, 0.19), (0.0, 0.2)], 'velvet_coral', seg=40, uv=0.5, sub=2)
    pearl = B.uvsphere('pr', 0.05, (0.0, 0.22, 0.2), 18, 12, 'pearl')
    pb = mk([bowl, cush, pearl], 'SM_Petbed', angle=40)
    lid = scallop('lid', 0.56, 0.24, 'pearl', seg=64, ribs=11, th=0.03)
    B.move(lid, rot_deg=(180, 0, 0))                 # 開口朝下
    for v in lid.data.vertices:
        v.co.z += 0.48
    lid.data.update()
    lm = mk([lid], 'SM_Petbed_lid', angle=40)
    pivot(lm, (0, 0.52, 0.24))
    return [pb, lm] + sockets(sleep=(0, 0, 0.2)), dict(max_tris=9000, closed=False, view=(0.8, -1.4, 0.8))


ASSETS = {
    'phone': ('phone', build_phone), 'diary': ('diary', build_diary), 'radio': ('radio', build_radio), 'crystal': ('crystal', build_crystal),
    'wallet': ('wallet', build_wallet), 'camera': ('camera', build_camera), 'console': ('console', build_console), 'easel': ('easel', build_easel),
    'mailbox': ('mailbox', build_mailbox), 'toybox': ('toybox', build_toybox), 'toys': ('toys', build_toys), 'petbed': ('petbed', build_petbed),
}
