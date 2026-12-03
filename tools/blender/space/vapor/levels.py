"""蒸汽夢境 Vapor · 三個新樓層（第三輪），用 ../lvgen.py 蓋：
  閣樓   玻璃穹頂閣樓：薰衣草色的牆、珠光地板，屋頂是一整片虹彩玻璃拱頂（鉻色拱肋）、圓窗；
         希臘石膏像（戴墨鏡，會在台座上轉）、電漿球（摸一下閃電、整層換顏色）、盆栽棕櫚（會晃）、照片牆、書櫃、窗邊臥榻
  地下室 懸浮雕塑收藏室：靛藍牆、兩條霓虹燈帶、珠光與丁香色的棋盤地；懸浮的三顆鉻球（繞著台座轉）、
         街機（小遊戲中心）、三座收藏櫃、扭蛋機、兩盞霓虹環燈
  花園   霓虹雲上花園：霓虹格線地面、雲朵柵欄、兩棵棕櫚、粉彩踏石；泳池（月汐，上面漂著游泳圈）、霓虹燈牌（換顏色）；
         房子是粉彩色牆、丁香色拱形屋頂、青色圓窗，屋簷下一條霓虹燈
跑法：$BPY tools/blender/space/vapor/levels.py [attic cellar garden link]，再 python3 tools/blender/space/quantize.py vapor"""
import sys, os, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from lvgen import *

CH_, IND, PRL = 'chrome', 'lacquer_indigo', 'lacquer_pearl'
PAL = {
    '*': '#b8a8e8', 'plaster_lav': '#c8b4f4', 'lacquer_pearl': '#f4f0ff', 'pearl': '#f2ecfa', 'lacquer_lilac': '#b49cf6', 'lacquer_indigo': '#1c1058', 'lacquer_wall': '#3d2c96', 'lacquer_teal': '#16a39e',
    'lacquer_mint': '#8eeeda', 'lacquer_pink': '#ff4f9c', 'lacquer_peach': '#ffb294', 'lacquer_sky': '#86c2ff', 'lacquer_coral': '#ff6a8a', 'lacquer_house': '#ffc4d6', 'chrome': '#e8e4f0',
    'velvet_coral': '#ff5c86', 'velvet_mint': '#58dcbc', 'velvet_lilac': '#9a7cf2', 'velvet_peach': '#ffb0a8', 'felt_lilac': '#d8c8ff', 'leather_peach': '#ffc8b8',
    'ceramic_pink': '#ffc0d8', 'ceramic_mint': '#b8f0dc', 'ceramic_lilac': '#d0c0ff', 'ceramic_peach': '#ffd0b8', 'ceramic_sky': '#b8dcff', 'ceramic_sun': '#ffc24a', 'ceramic_cloud': '#fff0fa',
    'ceramic_bust': '#f4f0ec', 'ceramic_palm': '#3ac8a0', 'ceramic_trunk': '#c89a7a', 'plastic_pink': '#ff9ac8', 'plastic_mint': '#80f0d0', 'plastic_sky': '#8ac8ff', 'marble_white': '#f0ecf4',
    'grid_neon': '#2a1a5a', 'water_pool': '#5ad8e0', 'art_rug_vapor': '#b49cf6', 'paper_pearl': '#f8f4ff', 'ceramic_paper': '#f8f4ff', 'iron': '#3a3a48', 'gold': '#f0c560',
    'ceramic_ph0': '#ff9ac8', 'ceramic_ph1': '#8eeeda', 'ceramic_ph2': '#86c2ff', 'ceramic_ph3': '#ffc24a', 'ceramic_ph4': '#b49cf6',
    'emissive_cyan': '#8af0ff', 'emissive_pink': '#ffb8e0', 'emissive_warm': '#ffe0f0', 'emissive_win': '#ffc8e8', 'emissive_sky': '#ffc8e8', 'emissive_screen': '#7a5aff', 'emissive_neon': '#ff6ad5',
    'acrylic_dome': '#e8dcff',
    '_skip': ('clearGlass', 'opticalGlass', 'acrylic_dome'),
}


def neon_eave(fy, by0, BD, pr):
    """屋簷下一條粉紅霓虹燈，門兩邊各一條直的。"""
    ps = [tube('neon', [(-3.85, fy - 0.12, 3.32), (3.85, fy - 0.12, 3.32)], 0.025, 'emissive_neon', res=4, bres=1, kind='POLY')]
    for x in (-3.3, -2.2):
        ps.append(tube('neonv', [(x, fy - 0.12, 0.3), (x, fy - 0.12, 2.6)], 0.02, 'emissive_cyan', res=4, bres=1, kind='POLY'))
    return ps


TH = dict(
    room='vapor', PAL=PAL,
    a_roofkind='vault', a_glassroof='acrylic_dome', a_skylight=False, a_winkind='round',
    a_floor=[PRL, PRL, 'lacquer_lilac'], a_edge=IND, a_wall='plaster_lav', a_ceil=PRL, a_roof='lacquer_lilac', a_beam=CH_, a_trim=CH_,
    a_sky='emissive_sky', a_win='emissive_win', a_rug=('art_rug_vapor', 'lacquer_pink'),
    wood=PRL, d_wood='pearl', wood2='lacquer_lilac', metal=CH_, fabric=['velvet_coral', 'velvet_mint', 'velvet_lilac', 'velvet_peach'], leather='leather_peach', glow='emissive_pink', glass='clearGlass',
    covers=['ceramic_pink', 'ceramic_mint', 'ceramic_sky', 'ceramic_sun', 'lacquer_lilac', 'lacquer_coral'], board='felt_lilac', frames=[CH_, 'lacquer_pink', 'lacquer_teal'], ribbon='velvet_coral',
    trunk='lacquer_teal', trunk_in='velvet_lilac', side_top=PRL, door='lacquer_teal',
    c_style='neon', c_neon='emissive_cyan', c_neon2='emissive_pink', c_wall='lacquer_wall', c_wain=IND, c_wain2='lacquer_lilac', c_trim=CH_, c_beam=IND,
    c_tiles=(PRL, 'lacquer_lilac'), c_rug=('art_rug_vapor', 'lacquer_pink'),
    c_layers=[(0.5, 'lacquer_indigo'), (1.6, 'lacquer_wall'), (2.6, 'lacquer_lilac'), (3.0, 'grid_neon')],
    vit_frame=CH_, vit_base=IND, vit_shelf=PRL, vit_glow='emissive_cyan', chest='lacquer_teal', chest_in='velvet_lilac', gems=['ceramic_pink', 'ceramic_mint'],
    gacha_body='lacquer_pink', caps=['plastic_pink', 'plastic_mint', 'plastic_sky', 'ceramic_sun'], stair=PRL,
    g_ground='grid_neon', g_layers=[(-0.45, 'lacquer_indigo'), (-0.25, 'lacquer_wall'), (-0.02, 'grid_neon')], g_stone=['lacquer_pink', 'lacquer_mint', 'lacquer_sky', 'lacquer_peach'], g_fence='cloud', g_fencemat='ceramic_cloud', g_amp=0.25,
    f_wall='lacquer_house', f_trim=PRL, f_roof='lacquer_lilac', f_roofmat='lacquer_lilac', f_door='lacquer_teal', f_glow='emissive_cyan', f_winkind='round', f_box='lacquer_mint', f_flowers=['ceramic_pink', 'ceramic_sky', 'ceramic_sun'],
    f_extra=neon_eave, f_step=PRL, f_wain='lacquer_lilac',
    clock_post=CH_, clock_face=PRL, clock_ink=IND, bench_frame=CH_, bench_wood='lacquer_pink', pet_wall='lacquer_mint', pet_roof='lacquer_pink', pet_trim=PRL,
    hatch_frame=CH_, hatch_leaf='lacquer_lilac', link_pad=PRL, link_stair=CH_,
    link_layers=[(-0.7, 'lacquer_indigo'), (-0.5, 'lacquer_wall'), (-0.32, 'grid_neon')],
)


def palm(name, h, seed=1, bend=0.25, fronds=8, L=1.0):
    """棕櫚樹：一節一節的樹幹＋往下垂的羽狀葉（每片葉子是一條有中肋的彎曲長條）。"""
    rnd = random.Random(seed)
    ps = []
    n = 7
    for k in range(n):
        z0 = h * k / n
        x = bend * (k / n) ** 2
        ps.append(cyl(name + 't', 0.085 - 0.005 * k, h / n * 0.96, (x, 0, z0), 'ceramic_trunk', 12, r2=0.075 - 0.005 * k, uv=None))
    tx = bend
    for k in range(fronds):
        a = TAU * k / fronds + rnd.uniform(-0.2, 0.2)
        ln = L * rnd.uniform(0.85, 1.1)
        verts, faces = [], []
        m = 10
        for i in range(m + 1):
            u = i / m
            x = ln * u
            w = 0.16 * math.sin(math.pi * u) ** 0.7 * (1 - 0.3 * u)
            z = 0.28 * u - 0.75 * u * u
            verts += [(x, -w, z - 0.02 * math.sin(math.pi * u)), (x, 0.0, z + 0.03), (x, w, z - 0.02 * math.sin(math.pi * u))]
        for i in range(m):
            a0 = 3 * i
            faces += [(a0, a0 + 3, a0 + 4, a0 + 1), (a0 + 1, a0 + 4, a0 + 5, a0 + 2)]
        lf = B.mesh_obj(name + 'f', verts, faces, 'ceramic_palm')
        B.solidify(lf, 0.012, offset=0.0)
        B.apply(lf)
        B.fix_normals(lf)
        B.move(lf, rot_deg=(0, rnd.uniform(-8, 8), math.degrees(a)), loc=(tx, 0, h))
        ps.append(lf)
    for k in range(3):
        ps.append(B.uvsphere(name + 'c', 0.06, (tx + 0.06 * math.cos(k * 2.1), 0.06 * math.sin(k * 2.1), h - 0.06), 8, 6, 'ceramic_trunk'))
    return ps


def bust():
    """戴墨鏡的希臘石膏像（頭與肩 bust_spin 會在台座上轉）。"""
    ped = [lat('bped', [(0.0, 0.0), (0.24, 0.0), (0.24, 0.08), (0.19, 0.1), (0.17, 0.14), (0.17, 0.86), (0.19, 0.9), (0.24, 0.92), (0.24, 1.0), (0.0, 1.0)], 'marble_white', 32, sub=0,
               radial=lambda i, t, r, z: r * (1 - 0.06 * (0.14 < z < 0.86) * (0.5 + 0.5 * math.cos(t * 16))))]
    ps = []
    # 胸像：肩膀寬、前後扁，下緣一圈弧（古典胸像的切法）
    ch = lat('bchest', [(0.0, 1.0), (0.1, 1.0), (0.2, 1.015), (0.255, 1.06), (0.26, 1.11), (0.22, 1.17), (0.13, 1.215), (0.07, 1.235), (0.0, 1.24)], 'ceramic_bust', 32, sub=1)
    B.move(ch, scale=(1.0, 0.56, 1.0))
    ps.append(ch)
    ps.append(cyl('bneck', 0.062, 0.2, (0, 0.005, 1.2), 'ceramic_bust', 16, uv=None))
    hd = B.uvsphere('bhead', 0.15, (0, 0, 0), 24, 16, 'ceramic_bust')
    B.move(hd, scale=(0.8, 0.9, 1.08), loc=(0, 0.0, 1.47))
    ps.append(hd)
    jaw = B.uvsphere('bjaw', 0.1, (0, 0, 0), 16, 10, 'ceramic_bust')
    B.move(jaw, scale=(0.95, 0.9, 0.8), loc=(0, -0.03, 1.39))
    ps.append(jaw)
    hair = B.uvsphere('bhair', 0.155, (0, 0, 0), 18, 12, 'ceramic_bust')
    B.move(hair, scale=(0.86, 0.94, 0.8), loc=(0, 0.035, 1.53))
    ps.append(hair)
    for k in range(11):
        a = math.pi * (-0.05 + 1.1 * k / 10)
        ps.append(B.uvsphere('curl', 0.036, (0.125 * math.cos(a), 0.05 + 0.05 * math.sin(a), 1.55 + 0.07 * math.sin(a)), 8, 6, 'ceramic_bust'))
    ps.append(lat('bnose', [(0.0, 0.0), (0.024, 0.0), (0.0, 0.065)], 'ceramic_bust', 8, sub=0))
    B.move(ps[-1], rot_deg=(100, 0, 0), loc=(0, -0.128, 1.45))
    # 墨鏡（粉紅鏡片＋鉻框）
    for sx in (-1, 1):
        g = cyl('lens', 0.04, 0.012, (0, 0, 0), 'emissive_pink', 16, uv=None)
        B.move(g, rot_deg=(90, 0, 0), loc=(sx * 0.052, -0.138, 1.49))
        ps.append(g)
    ps.append(bx('bridge', 0.03, 0.01, 0.01, 0, -0.142, 1.5, CH_, bev=0, uv=None))
    for sx in (-1, 1):
        ps.append(bx('arm', 0.008, 0.13, 0.009, sx * 0.1, -0.075, 1.5, CH_, bev=0, uv=None))
    head = mk(ps, 'bust_spin')
    return [mk(ped, 'bustped'), head]


def plasma():
    """電漿球：底座＋透明玻璃球，裡面的核心與光絲 plasma_bulb（網頁端閃）。"""
    base = [lat('pbase', [(0.0, 0.0), (0.16, 0.0), (0.16, 0.04), (0.12, 0.12), (0.07, 0.16), (0.0, 0.17)], IND, 24, sub=1),
            cyl('pring', 0.075, 0.02, (0, 0, 0.15), CH_, 20, uv=None)]
    glass = B.uvsphere('pglass', 0.19, (0, 0, 0.35), 28, 18, 'clearGlass')
    bulb = [B.uvsphere('pcore', 0.05, (0, 0, 0.35), 14, 10, 'emissive_pink')]
    rnd = random.Random(7)
    for k in range(7):
        a, b = rnd.uniform(0, TAU), rnd.uniform(-0.9, 0.9)
        end = (0.18 * math.cos(a) * math.cos(b), 0.18 * math.sin(a) * math.cos(b), 0.35 + 0.18 * math.sin(b))
        mid = (end[0] * 0.5 + rnd.uniform(-0.035, 0.035), end[1] * 0.5 + rnd.uniform(-0.035, 0.035), 0.35 + (end[2] - 0.35) * 0.5)
        bulb.append(tube('tend', [(0, 0, 0.35), mid, end], 0.005, 'emissive_neon', res=4, bres=1, kind='POLY'))
    return [mk(base, 'plasmabase'), mk([glass], 'plasma_glass'), mk(bulb, 'plasma_bulb')]


def potted_palm():
    pot = [lat('pot', [(0.0, 0.0), (0.16, 0.0), (0.22, 0.32), (0.24, 0.36), (0.2, 0.36), (0.0, 0.34)], 'lacquer_pink', 24, sub=1),
           cyl('soil', 0.2, 0.02, (0, 0, 0.32), 'lacquer_indigo', 20, uv=None)]
    tree = mk(palm('pp', 1.0, seed=3, bend=0.12, fronds=7, L=0.62), 'tree_sway')
    B.move(tree, loc=(0, 0, 0.33))
    pivot(tree, (0, 0, 0.33))
    return [mk(pot, 'palmpot'), tree]


def attic(furn):
    fu = []
    # 吊燈：一圈霓虹環（粉紅）＋鉻色吊桿
    ps = [ring3d('nring', [(0.24, -0.025), (0.29, -0.025), (0.29, 0.025), (0.24, 0.025)], 40, 'emissive_pink'),
          ring3d('nring2', [(0.16, -0.02), (0.19, -0.02), (0.19, 0.02), (0.16, 0.02)], 32, 'emissive_cyan')]
    B.move(ps[1], loc=(0, 0, -0.1))
    for k in range(3):
        a = TAU * k / 3
        ps.append(tube('nrod', [(0.265 * math.cos(a), 0.265 * math.sin(a), 0.0), (0, 0, 0.3)], 0.006, CH_, res=4, bres=1, kind='POLY'))
    ps.append(cyl('cord', 0.006, 1.3, (0, 0, 0.3), CH_, 6, uv=None))
    fu += furn('attic', 'lamp', [mk(ps, 'neonlamp')], (0.0, 0.1), 0.0, fp=(0.6, 0.6), y=1.75)
    fu += furn('attic', 'bust', bust(), (-2.5, 1.05), 0.6, fp=(0.6, 0.6))
    pl = plasma()
    for o in pl:
        B.move(o, loc=(0, 0, 0.68))
    tab = mk([lat('ptab', [(0.0, 0.0), (0.2, 0.0), (0.18, 0.03), (0.04, 0.06), (0.035, 0.62), (0.26, 0.64), (0.27, 0.68), (0.0, 0.68)], CH_, 24, sub=0)], 'plasmatable')
    fu += furn('attic', 'plasma', [tab] + pl, (-1.45, 1.6), 0.0, fp=(0.6, 0.6))
    fu += furn('attic', 'palm', potted_palm(), (2.55, -1.7), 0.0, fp=(0.6, 0.6))
    return fu


def trunk_fill():
    """玻璃方塊箱裡：卡帶、彩色方塊、一顆鉻球。"""
    ps = []
    for i, (x, y, c) in enumerate(((-0.22, 0.0, 'lacquer_pink'), (-0.02, 0.05, 'lacquer_mint'), (0.2, -0.03, 'lacquer_sky'))):
        ps.append(bx('tape', 0.17, 0.11, 0.03, x, y, 0.4 + 0.012 * i, c, bev=0.006, uv=None))
        ps.append(bx('tlab', 0.12, 0.05, 0.004, x, y - 0.01, 0.418 + 0.012 * i, PRL, bev=0, uv=None))
    ps.append(B.uvsphere('cball', 0.06, (0.05, 0.1, 0.47), 14, 10, CH_))
    return ps


def books_deco():
    return [B.uvsphere('dball', 0.07, (0.33, -0.02, 0.53), 16, 10, CH_), cyl('dbase', 0.05, 0.03, (0.33, -0.02, 0.45), 'lacquer_pink', 14, uv=None)]


def arcade():
    """街機：機身、斜面螢幕 arcade_screen、跑馬燈招牌、搖桿與按鈕。"""
    ps = [bx('acab', 0.72, 0.62, 1.1, 0, 0.0, 0.55, IND, bev=0.02, uv=None),
          bx('aside', 0.04, 0.66, 1.8, -0.38, 0.0, 0.9, 'lacquer_pink', bev=0.012, uv=None), bx('aside', 0.04, 0.66, 1.8, 0.38, 0.0, 0.9, 'lacquer_pink', bev=0.012, uv=None),
          bx('atop', 0.72, 0.5, 0.36, 0, 0.06, 1.62, IND, bev=0.02, uv=None), bx('amarq', 0.66, 0.02, 0.22, 0, -0.2, 1.66, 'emissive_neon', bev=0.004, uv=None),
          bx('apanel', 0.72, 0.36, 0.06, 0, -0.38, 1.02, 'lacquer_wall', bev=0.012, uv=None), bx('akick', 0.66, 0.02, 0.5, 0, -0.32, 0.35, 'lacquer_wall', bev=0.008, uv=None)]
    B.move(ps[-2], rot_deg=(-12, 0, 0))
    scr = bx('arcade_screen', 0.56, 0.02, 0.44, 0, 0, 0, 'emissive_screen', bev=0.004, uv=None)
    B.uv_fit(scr, axis='Y')
    B.move(scr, rot_deg=(-18, 0, 0), loc=(0, -0.22, 1.32))
    bez = bx('abez', 0.64, 0.03, 0.52, 0, 0, 0, 'lacquer_indigo', bev=0.008, uv=None)
    B.move(bez, rot_deg=(-18, 0, 0), loc=(0, -0.205, 1.32))
    ps.append(bez)
    ps.append(cyl('astick', 0.012, 0.09, (-0.16, -0.42, 1.05), CH_, 8, uv=None))
    ps.append(B.uvsphere('aball', 0.032, (-0.16, -0.42, 1.15), 12, 8, 'lacquer_pink'))
    for k, c in enumerate(('lacquer_mint', 'lacquer_sky', 'ceramic_sun', 'lacquer_coral')):
        ps.append(cyl('abtn', 0.025, 0.02, (0.04 + 0.08 * k, -0.4 - 0.02 * (k % 2), 1.05), c, 14, uv=None))
    return [mk(ps, 'arcade'), mk([scr], 'arcade_screen')]


def orbs():
    """懸浮雕塑：大理石台座＋三顆會繞圈的鉻球 orb0-2（網頁端讓它們飄）。"""
    ped = [lat('oped', [(0.0, 0.0), (0.3, 0.0), (0.3, 0.06), (0.22, 0.1), (0.2, 0.7), (0.26, 0.74), (0.3, 0.78), (0.0, 0.8)], 'marble_white', 32, sub=0),
           ring3d('oring', [(0.3, -0.01), (0.33, -0.01), (0.33, 0.01), (0.3, 0.01)], 36, 'emissive_cyan')]
    B.move(ped[1], loc=(0, 0, 0.8))
    out = [mk(ped, 'orbped')]
    for k, (r, z, m) in enumerate(((0.14, 1.25, CH_), (0.09, 1.05, 'lacquer_pink'), (0.07, 1.45, 'lacquer_mint'))):
        a = TAU * k / 3
        out.append(mk([B.uvsphere('orb', r, (0.32 * math.cos(a), 0.32 * math.sin(a), z), 24, 16, m)], 'orb%d' % k))
    return out


def cellar(furn):
    fu = []
    fu += furn('cellar', 'orbs', orbs(), (2.75, -0.95), 0.0, fp=(0.9, 0.9))
    fu += furn('cellar', 'arcade', arcade(), (-2.9, -2.35), 0.25, fp=(0.8, 0.7))
    return fu


def cellar_lamp(i):
    ps = [ring3d('lring', [(0.22, -0.02), (0.26, -0.02), (0.26, 0.02), (0.22, 0.02)], 36, 'emissive_cyan' if i == 0 else 'emissive_pink')]
    B.move(ps[0], loc=(0, 0, -0.78))
    for k in range(3):
        a = TAU * k / 3
        ps.append(tube('lrod', [(0.24 * math.cos(a), 0.24 * math.sin(a), -0.78), (0, 0, -0.05)], 0.005, CH_, res=4, bres=1, kind='POLY'))
    ps.append(cyl('lcap', 0.05, 0.04, (0, 0, -0.06), CH_, 12, uv=None))
    o = mk(ps, 'lamp%d' % i)
    B.move(o, loc=(0, 0, 0.9))
    return o


def garden_deco():
    ps = []
    for i, (x, z) in enumerate(((-1.05, -1.55), (0.95, -0.25))):   # 霓虹路燈（鉻桿＋發光球）
        o = mk([lat('lp', [(0.0, 0), (0.08, 0), (0.07, 0.05), (0.025, 0.09), (0.025, 1.2), (0.0, 1.2)], CH_, 12, sub=0),
                B.uvsphere('lglobe', 0.12, (0, 0, 1.3), 16, 10, 'emissive_cyan' if i else 'emissive_pink'),
                ring3d('lrim', [(0.1, -0.01), (0.12, -0.01), (0.12, 0.01), (0.1, 0.01)], 20, CH_)], 'lp%d' % i)
        B.move(o, loc=P(x, z))
        ps.append(o)
    rnd = random.Random(8)
    for i, (x, z) in enumerate(((3.45, 2.6), (-3.55, 2.55), (2.6, -2.8), (-1.0, -2.85), (0.4, 2.75))):   # 雲朵小丘
        for k in range(3):
            s = B.uvsphere('cl', 0.22 + 0.06 * k, (0, 0, 0), 14, 8, 'ceramic_cloud')
            B.move(s, scale=(1.2, 1.0, 0.7), loc=P(x + (k - 1) * 0.25, z + rnd.uniform(-0.1, 0.1), 0.06))
            ps.append(s)
    return ps


def garden(furn):
    fu = []
    # 泳池（月汐）：粉紅池緣、水面 pool_water、一個游泳圈 float_ring 漂著
    ps = []
    rim = []
    W, D = 1.7, 1.15
    for (sx, sy, x, y) in ((W + 0.24, 0.12, 0, -D / 2 - 0.06), (W + 0.24, 0.12, 0, D / 2 + 0.06), (0.12, D, -W / 2 - 0.06, 0), (0.12, D, W / 2 + 0.06, 0)):
        rim.append(bx('prim', sx, sy, 0.16, x, y, 0.08, 'lacquer_pink', bev=0.03, uv=None))
    ps += rim
    ps.append(bx('pbed', W, D, 0.04, 0, 0, 0.02, 'lacquer_sky', bev=0.0, uv=None))
    for x in (W / 2 - 0.25, W / 2 - 0.45):   # 扶手（兩根往池子裡彎的鉻管）
        ps.append(tube('pladder', [(x, D / 2 + 0.2, 0.15), (x, D / 2 + 0.2, 0.5), (x, D / 2 + 0.05, 0.55), (x, D / 2 - 0.05, 0.3)], 0.015, CH_, res=6, bres=1))
    water = bx('pool_water', W, D, 0.02, 0, 0, 0.12, 'water_pool', bev=0.0, uv=0.8)
    ring = ring3d('fring', [(0.1, -0.04), (0.18, -0.04), (0.2, 0.0), (0.18, 0.04), (0.1, 0.04), (0.08, 0.0)], 28, 'lacquer_coral')
    B.move(ring, loc=(-0.3, 0.1, 0.15))
    stripes = []
    for k in range(4):
        a = TAU * k / 4
        st = bx('fstripe', 0.07, 0.03, 0.09, -0.3 + 0.15 * math.cos(a), 0.1 + 0.15 * math.sin(a), 0.15, PRL, bev=0.01, uv=None)
        B.move(st, rot_deg=(0, 0, math.degrees(a)))
        stripes.append(st)
    fu += furn('garden', 'pool', [mk(ps, 'pool'), mk([water], 'pool_water'), mk([ring] + stripes, 'float_ring')], (2.4, 0.5), 0.0, fp=(2.0, 1.4))
    # 兩棵棕櫚（會晃）
    for i, (x, z, h) in enumerate(((-3.4, -2.3, 2.3), (3.45, -1.35, 1.9))):
        fu += furn('garden', 'palm%d' % i, [mk(palm('pm%d' % i, h, seed=10 + i, bend=0.35 - 0.6 * i), 'tree_sway')], (x, z), 0.0, fp=(1.0, 1.0))
    # 霓虹燈牌：鉻架＋一顆霓虹愛心和一道閃電（網頁端換顏色）
    ps = [tube('nfr', [(-0.45, 0, 0.0), (-0.45, 0, 1.55)], 0.02, CH_, res=4, bres=1, kind='POLY'), tube('nfr', [(0.45, 0, 0.0), (0.45, 0, 1.55)], 0.02, CH_, res=4, bres=1, kind='POLY'),
          bx('nboard', 0.86, 0.04, 0.7, 0, 0.02, 1.2, IND, bev=0.02, uv=None)]
    heart = []
    for k in range(33):
        t = TAU * k / 32
        heart.append((-0.15 + 0.14 * (16 * math.sin(t) ** 3) / 16, -0.02, 1.2 + 0.14 * (13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)) / 16))
    neon = [tube('nheart', heart, 0.014, 'emissive_neon', res=2, bres=1, kind='POLY')]
    bolt = [(0.2, -0.02, 1.42), (0.12, -0.02, 1.22), (0.22, -0.02, 1.22), (0.13, -0.02, 0.98)]
    neon.append(tube('nbolt', bolt, 0.014, 'emissive_cyan', res=2, bres=1, kind='POLY'))
    fu += furn('garden', 'sign', [mk(ps, 'signframe'), mk(neon, 'neon_sign')], (1.35, 1.95), -0.35, fp=(1.0, 0.4))
    return fu


HOOKS = dict(trunk_fill=trunk_fill, books_deco=books_deco, attic=attic, cellar=cellar, cellar_lamp=cellar_lamp, garden_deco=garden_deco, garden=garden)

if __name__ == '__main__':
    run(TH, HOOKS, sys.argv[1:])
