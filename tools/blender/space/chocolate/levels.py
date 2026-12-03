"""巧克力甜心屋 Chocolate · 三個新樓層（第三輪），用 ../lvgen.py 蓋：
  閣樓   信件閣樓：可可色山牆屋頂（白糖霜收邊）、天窗、圓窗；寫信的書桌（抽屜會拉開、羽毛筆）、紀念卡片盒、愛心吊燈、照片牆、書櫃、窗邊臥榻
  地下室 可可酒窖：奶油色牆＋可可護牆板、三個拱龕裡是收藏櫃、黑白格地磚；巧克力噴泉（製作巧克力）、可可桶酒架、可可金幣箱、糖果扭蛋機
  花園   糖果花園露台：薄荷色草地、粉紅木柵欄、馬卡龍踏石、棒棒糖樹、軟糖小樹叢、拐杖糖路燈、月亮鞦韆（月汐）；房子是可可屋頂＋糖霜收邊
跑法：$BPY tools/blender/space/chocolate/levels.py [attic cellar garden link]，再 python3 tools/blender/space/quantize.py chocolate"""
import sys, os, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from lvgen import *

GOLD, COCOA, CREAM = 'gold_rose', 'lacquer_cocoa', 'ceramic_cream'
PAL = {
    '*': '#c8a090', 'oak_cream': '#e8d2b4', 'oak_blush': '#f6e4dc', 'choc_bar': '#5a2e1c', 'lacquer_cocoa': '#5a3222', 'leather_cocoa': '#6a3a28', 'velvet_cocoa': '#5a2e22', 'gold_rose': '#e8b4a0', 'ceramic_cream': '#f6ead8',
    'plaster_cream': '#f4e4d4', 'plaster_pink': '#f4c8cc', 'ceramic_pink': '#f4a8b8', 'ceramic_berry': '#d04a6a', 'ceramic_mint': '#a8e0c8', 'ceramic_butter': '#f6dc9a', 'ceramic_lilac': '#c8b0e8',
    'felt_pink': '#f0b0c0', 'felt_cream': '#f4e6d4', 'velvet_pink': '#e88aa0', 'leather_pink': '#e8a0b0', 'plastic_pink': '#f490b0', 'plastic_mint': '#90e0c0', 'plastic_berry': '#d04070',
    'marble_cream': '#f4ecdf', 'marble_checker': '#e8d8c8', 'paper_cream': '#f8f0e0', 'pearl_cream': '#f8f0e8', 'iron': '#3a3f48', 'felt_mint': '#a8dcc0', 'lacquer_pink': '#f2a6b8',
    'concrete_rock': '#8a7a70', 'concrete_deep': '#5a4038', 'choc_dark': '#4a2414', 'choc_milk': '#8a5030', 'ceramic_paper': '#f4eee0', 'gold': '#f0c560',
    'ceramic_ph0': '#f4a8b8', 'ceramic_ph1': '#a8e0c8', 'ceramic_ph2': '#f6dc9a', 'ceramic_ph3': '#c8b0e8', 'ceramic_ph4': '#d04a6a',
    'emissive_warm': '#ffd9a0', 'emissive_pink': '#ffb0c8', 'emissive_lit': '#ffb070', 'emissive_sky': '#f0c8d8', 'emissive_win': '#f8dce4', 'emissive_heart': '#ff8aa8',
    '_skip': ('clearGlass', 'opticalGlass'),
}


def heart_pts(s=1.0, cx=0.0, cz=0.0, n=28):
    pts = []
    for i in range(n):
        t = TAU * i / n
        x = 16 * math.sin(t) ** 3
        z = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((cx + x / 17 * s, cz + z / 17 * s))
    return pts[::-1] if sum((pts[i][0] - pts[i - 1][0]) * (pts[i][1] + pts[i - 1][1]) for i in range(n)) > 0 else pts


def icing(fy, by0, BD, pr):
    """屋簷下一排白糖霜（半圓水滴）。"""
    ps = []
    for k in range(26):
        x = -3.9 + k * 0.31
        ps.append(B.uvsphere('drip', 0.09 + 0.03 * (k % 3 == 0), (x, fy - 0.02, 3.42 - 0.04 * (k % 2)), 8, 6, CREAM))
    return ps


TH = dict(
    room='chocolate', PAL=PAL,
    a_roofkind='gable', a_skylight=True, a_winkind='round',
    a_floor=['oak_blush', 'oak_blush', 'oak_blush'], a_edge=COCOA, a_wall='plaster_pink', a_ceil='oak_cream', a_roof='choc_bar', a_beam=COCOA, a_trim=GOLD,
    a_sky='emissive_sky', a_win='emissive_win', a_rug=('felt_pink', 'felt_cream'),
    wood=COCOA, wood2='oak_cream', metal=GOLD, fabric=['velvet_pink', 'felt_cream', 'velvet_cocoa', 'leather_pink'], leather='leather_cocoa', glow='emissive_warm', glass='clearGlass',
    covers=['leather_pink', 'velvet_cocoa', 'ceramic_mint', 'ceramic_butter', 'felt_cream', 'ceramic_berry'], board='felt_cream', frames=[GOLD, COCOA, CREAM], ribbon='velvet_pink',
    trunk='lacquer_pink', trunk_in='velvet_cocoa', side_top=CREAM, door=COCOA,
    c_style='panel', c_arches=True, c_wall='plaster_cream', c_wain=COCOA, c_wain2='leather_cocoa', c_trim=GOLD, c_beam=COCOA, c_alcove='velvet_cocoa', c_tiles=('marble_cream', 'choc_dark'), c_rug=('velvet_pink', 'felt_cream'),
    c_layers=[(0.5, 'concrete_rock'), (1.6, 'concrete_deep'), (2.6, 'concrete_rock'), (3.0, 'felt_mint')],
    vit_frame=GOLD, vit_base=COCOA, vit_shelf=CREAM, vit_glow='emissive_pink', chest=COCOA, chest_in='velvet_pink', gems=['ceramic_berry', 'ceramic_mint'],
    gacha_body='lacquer_pink', caps=['plastic_pink', 'plastic_mint', 'ceramic_butter', 'plastic_berry'], stair='oak_cream',
    g_ground='felt_mint', g_layers=[(-0.45, 'concrete_rock'), (-0.25, 'choc_dark'), (-0.02, 'felt_mint')], g_stone=['ceramic_pink', 'ceramic_butter', 'ceramic_mint', 'ceramic_lilac'], g_fence='picket', g_fencemat='lacquer_pink', g_fencemat2=CREAM, g_amp=0.8,
    f_wall='plaster_pink', f_trim=CREAM, f_roof=COCOA, f_roofmat='choc_bar', f_door=COCOA, f_glow='emissive_lit', f_winkind='arch', f_box=CREAM, f_flowers=['ceramic_berry', 'ceramic_pink', 'ceramic_butter'],
    f_extra=icing, f_step=CREAM, f_wain=COCOA,
    clock_post=COCOA, clock_face=CREAM, clock_ink=COCOA, bench_frame=GOLD, bench_wood='oak_cream', pet_wall='plaster_pink', pet_roof='choc_bar', pet_trim=CREAM,
    hatch_frame=COCOA, hatch_leaf='oak_cream', link_pad=CREAM, link_stair=GOLD,
    link_layers=[(-0.7, 'concrete_rock'), (-0.5, 'choc_dark'), (-0.32, 'felt_mint')],
)


def trunk_fill():
    ps = []
    for i in range(5):
        card = bx('card', 0.2, 0.012, 0.14, -0.25 + i * 0.12, 0.02 * (i % 2), 0.46, ['ceramic_pink', 'ceramic_mint', 'ceramic_butter', 'ceramic_lilac', CREAM][i], bev=0.002, uv=None)
        B.move(card, rot_deg=(0, (i - 2) * 8, 0))
        ps.append(card)
    hz = B.extrude_outline('hz', heart_pts(0.09, 0.25, 0.46), 0.02, 'ceramic_berry')
    ps.append(hz)
    return ps


def attic(furn):
    fu = []
    # 愛心吊燈
    ps = [B.extrude_outline('heart', heart_pts(0.28), 0.12, 'emissive_heart'), B.extrude_outline('heartf', heart_pts(0.33), 0.07, GOLD)]
    ps.append(cyl('cord', 0.006, 1.25, (0, 0, 0.35), 'iron', 6, uv=None))
    ps.append(cyl('cap', 0.03, 0.03, (0, 0, 0.33), GOLD, 10, uv=None))
    fu += furn('attic', 'lamp', [mk(ps, 'heartlamp')], (0.0, 0.1), 0.0, fp=(0.5, 0.5), y=1.75)
    # 寫信的書桌：桌面、四隻腳、抽屜 desk_drawer（會拉開）、信紙、墨水瓶、羽毛筆 quill_hand、蠟封章
    ps = [bx('top', 1.15, 0.58, 0.05, 0, 0, 0.75, COCOA, bev=0.012, uv=0.8)]
    for sx in (-1, 1):
        for sy in (-1, 1):
            ps.append(lat('leg', [(0.0, 0.0), (0.03, 0.0), (0.04, 0.3), (0.03, 0.72), (0.0, 0.72)], COCOA, 10, sub=0))
            B.move(ps[-1], loc=(sx * 0.5, sy * 0.24, 0))
    ps.append(bx('apron', 1.05, 0.5, 0.12, 0, 0.02, 0.66, COCOA, bev=0.008, uv=0.8))
    ps.append(bx('paper', 0.3, 0.4, 0.004, -0.12, -0.02, 0.777, 'paper_cream', bev=0.001, uv=None))
    for k in range(5):
        ps.append(bx('ln', 0.2, 0.004, 0.002, -0.12, -0.14 + k * 0.06, 0.78, 'ceramic_lilac', bev=0, uv=None))
    ps.append(lat('ink', [(0.0, 0.0), (0.05, 0.0), (0.05, 0.05), (0.025, 0.07), (0.02, 0.09), (0.0, 0.09)], 'iron', 14, sub=0))
    B.move(ps[-1], loc=(0.33, 0.12, 0.775))
    ps.append(lat('stamp', [(0.0, 0.0), (0.03, 0.0), (0.02, 0.02), (0.015, 0.1), (0.03, 0.13), (0.0, 0.14)], GOLD, 12, sub=0))
    B.move(ps[-1], loc=(0.42, -0.14, 0.775))
    ps.append(cyl('seal', 0.025, 0.006, (0.33, -0.12, 0.775), 'ceramic_berry', 14, uv=None))
    for k in range(3):
        ps.append(bx('env', 0.22, 0.15, 0.01, 0.15, 0.13, 0.78 + k * 0.011, ['ceramic_pink', CREAM, 'ceramic_mint'][k], bev=0.002, uv=None))
    drawer = mk([bx('dfront', 0.42, 0.03, 0.1, 0, -0.27, 0.66, 'oak_cream', bev=0.008, uv=0.8), bx('dbox', 0.4, 0.42, 0.08, 0, -0.05, 0.66, 'oak_cream', bev=0.004, uv=0.8),
                  B.uvsphere('dknob', 0.02, (0, -0.3, 0.66), 10, 6, GOLD), bx('dcards', 0.3, 0.3, 0.02, 0, -0.05, 0.71, 'ceramic_pink', bev=0.003, uv=None)], 'desk_drawer')
    quill = mk([tube('shaft', [(0, 0, 0), (0.02, 0.0, 0.16), (0.05, 0.0, 0.3)], 0.004, 'iron', res=4, bres=1, kind='POLY'),
                B.uvsphere('feather', 0.05, (0.035, 0, 0.2), 10, 6, CREAM)], 'quill_hand')
    for v in quill.data.vertices:
        if v.co.z > 0.12:
            v.co.y *= 0.25
    B.move(quill, rot_deg=(0, 15, 0), loc=(0.33, 0.12, 0.82))
    pivot(quill, (0.33, 0.12, 0.82))
    fu += furn('attic', 'desk', [mk(ps, 'desk'), drawer, quill], (-3.05, 0.85), math.pi / 2, top=0.775, fp=(0.62, 1.2))
    return fu


def cellar(furn):
    fu = []
    # 巧克力噴泉（三層）：流下來的巧克力 choc_flow、頂上會轉 fountain_spin
    ps = [lat('fbase', [(0.0, 0.0), (0.5, 0.0), (0.52, 0.05), (0.5, 0.18), (0.44, 0.2), (0.0, 0.2)], GOLD, 40, sub=1)]
    ps.append(lat('fpool', [(0.0, 0.17), (0.45, 0.17), (0.0, 0.175)], 'choc_dark', 40, sub=0))
    ps.append(lat('fcol', [(0.0, 0.2), (0.07, 0.2), (0.05, 0.4), (0.04, 1.15), (0.0, 1.15)], GOLD, 16, sub=0))
    for z, r in ((0.55, 0.34), (0.85, 0.24), (1.1, 0.15)):
        ps.append(lat('bowl', [(0.0, z - 0.06), (r * 0.5, z - 0.06), (r, z), (r + 0.02, z + 0.015), (0.0, z + 0.01)], GOLD, 32, sub=1))
        ps.append(lat('flow', [(r + 0.005, z + 0.01), (r * 1.06, z - 0.05), (r * 1.04, z - 0.2), (r * 0.98, z - 0.3), (r * 0.94, z - 0.31)], 'choc_milk', 32, sub=1, close=False))
    ps.append(B.uvsphere('top', 0.06, (0, 0, 1.2), 12, 8, 'choc_dark'))
    rnd = random.Random(3)
    for k in range(10):   # 旁邊的草莓、棉花糖
        a = TAU * k / 10
        ps.append(B.uvsphere('fruit', 0.04, (0.6 * math.cos(a), 0.6 * math.sin(a), 0.05), 8, 6, 'ceramic_berry' if k % 2 else CREAM))
    plate = cyl('plate', 0.68, 0.03, (0, 0, 0.0), CREAM, 40, uv=None)
    spin = mk([B.uvsphere('crown', 0.05, (0, 0, 1.28), 10, 8, GOLD), cyl('cstem', 0.012, 0.06, (0, 0, 1.22), GOLD, 8, uv=None)], 'fountain_spin')
    fu += furn('cellar', 'fountain', [mk(ps + [plate], 'fountain'), spin], (2.75, -0.95), -0.4, fp=(1.3, 1.3))
    # 可可桶酒架（左後角）
    ps = [bx('rack', 1.3, 0.7, 0.06, 0, 0, 0.03, COCOA, bev=0.01, uv=0.8)]
    for sx in (-1, 1):
        ps.append(bx('side', 0.06, 0.7, 1.4, sx * 0.62, 0, 0.7, COCOA, bev=0.01, uv=0.8))
    for z in (0.5, 1.0):
        ps.append(bx('shelf', 1.26, 0.68, 0.04, 0, 0, z, COCOA, bev=0.006, uv=0.8))
    for i, (x, z) in enumerate(((-0.3, 0.06), (0.3, 0.06), (-0.3, 0.54), (0.3, 0.54), (0.0, 1.04))):
        ps.append(barrel('b%d' % i, x, 0.0, z, 0.2, 0.62, 'oak_cream', GOLD, staves=12, lying=True, rot=90))
    ps.append(lantern('rl', 0.0, 0.0, 1.42, GOLD, glass='clearGlass', glow='emissive_warm', s=0.8))
    fu += furn('cellar', 'racks', [mk(ps, 'racks')], (-2.9, -2.35), 0.0, fp=(1.35, 0.75))
    return fu


def garden_deco():
    ps = []
    rnd = random.Random(5)
    for i, (x, z) in enumerate(((3.45, 2.6), (-3.55, 2.55), (2.5, -2.75), (-1.0, -2.85), (3.5, -0.2), (0.4, 2.75))):   # 軟糖小樹叢
        for k in range(3):
            c = ['ceramic_pink', 'ceramic_mint', 'ceramic_butter', 'ceramic_lilac', 'ceramic_berry'][(i + k) % 5]
            g = lat('gum', [(0.0, 0.0), (0.16, 0.0), (0.17, 0.05), (0.13, 0.2), (0.0, 0.24)], c, 14, sub=1)
            B.move(g, scale=(1 + 0.2 * k, 1 + 0.2 * k, 1 + 0.15 * k), loc=P(x + (k - 1) * 0.22, z + rnd.uniform(-0.1, 0.1)))
            ps.append(g)
    for i, (x, z) in enumerate(((-1.05, -1.55), (0.95, -0.25))):   # 拐杖糖路燈
        cane = []
        for k in range(10):
            cane.append(cyl('cn', 0.04, 0.11, (0, 0, k * 0.11), 'ceramic_berry' if k % 2 else CREAM, 10, uv=None))
        arc = [(0.12 - 0.12 * math.cos(a), 0, 1.1 + 0.12 * math.sin(a)) for a in [k / 6 * math.pi for k in range(7)]]
        cane.append(tube('hook', arc, 0.04, 'ceramic_berry', res=8, bres=1, kind='POLY'))
        cane.append(lantern('cl', 0.24, 0, 0.82, GOLD, glass='clearGlass', glow='emissive_warm', s=0.8))
        o = mk(cane, 'cane%d' % i)
        B.move(o, loc=P(x, z))
        ps.append(o)
    for i in range(10):   # 糖珠
        x, z = rnd.uniform(-3.6, 3.6), rnd.uniform(-2.6, 2.7)
        ps.append(B.uvsphere('sp', 0.05, P(x, z, 0.03), 8, 6, ['ceramic_pink', 'ceramic_mint', 'ceramic_butter', 'ceramic_lilac'][i % 4]))
    return ps


def lollipop(name, h, r, cols):
    ps = [cyl(name + 's', 0.03, h, (0, 0, 0), CREAM, 10, uv=None)]
    disc = lat(name + 'd', [(0.0, -0.06), (r, -0.06), (r + 0.02, 0.0), (r, 0.06), (0.0, 0.06)], cols[0], 36, sub=1)
    B.move(disc, rot_deg=(90, 0, 0), loc=(0, 0, h + r))
    ps.append(disc)
    for k in range(3):   # 螺旋花紋（三圈）
        pts = [(0.0 + (0.12 + 0.28 * t) * r * math.cos(t * TAU * 2 + k * TAU / 3), -0.065, h + r + (0.12 + 0.28 * t) * r * math.sin(t * TAU * 2 + k * TAU / 3)) for t in [i / 24 for i in range(25)]]
        ps.append(tube(name + 'sw', pts, 0.025, cols[1 + k % 2], res=4, bres=1, kind='POLY'))
    ps.append(bx(name + 'bow', 0.16, 0.05, 0.08, 0, 0, h - 0.02, cols[1], bev=0.02, uv=None))
    return ps


def garden(furn):
    fu = []
    # 月亮鞦韆（月汐）：兩根糖柱＋橫桿，鞦韆 moon_swing 會盪
    ps = []
    for sx in (-1, 1):
        for k in range(8):
            ps.append(cyl('pp', 0.05, 0.25, (sx * 0.65, 0, k * 0.25), 'ceramic_pink' if k % 2 else CREAM, 12, uv=None))
    ps.append(tube('bar', [(-0.7, 0, 2.0), (0.7, 0, 2.0)], 0.045, GOLD, res=8, bres=1, kind='POLY'))
    sw = []
    moon = []
    for k in range(13):
        a = -math.pi / 2 + math.pi * k / 12
        moon.append((0.42 * math.cos(a), 0.42 * math.sin(a)))
    for k in range(12, -1, -1):
        a = -math.pi / 2 + math.pi * k / 12
        moon.append((0.1 + 0.3 * math.cos(a), 0.36 * math.sin(a)))
    m = B.extrude_outline('moon', moon, 0.12, 'ceramic_butter')
    B.move(m, rot_deg=(0, 0, 0), loc=(0, 0, 0.75))
    sw.append(m)
    for sx in (-1, 1):
        sw.append(tube('rope', [(sx * 0.3, 0, 0.9), (sx * 0.5, 0, 2.0)], 0.012, CREAM, res=4, bres=1, kind='POLY'))
    sw.append(cushion('mc', 0.05, 0, 0.42, 0.42, 0.14, 0.08, 'velvet_pink'))
    swing = mk(sw, 'moon_swing')
    pivot(swing, (0, 0, 2.0))
    fu += furn('garden', 'moon', [mk(ps, 'swingframe'), swing], (2.55, 0.45), -0.25, fp=(1.6, 0.8))
    # 兩棵棒棒糖樹（會晃）
    for i, (x, z, h, cols) in enumerate(((-3.4, -2.3, 1.3, ['ceramic_pink', CREAM, 'ceramic_berry']), (3.45, -1.35, 1.1, ['ceramic_mint', CREAM, 'ceramic_lilac']))):
        fu += furn('garden', 'lolli%d' % i, [mk(lollipop('lp%d' % i, h, 0.36, cols), 'tree_sway')], (x, z), 0.3 * i, fp=(0.8, 0.8))
    # 甜點小桌（陽傘＋一盤馬卡龍）
    ps = [cyl('tt', 0.42, 0.04, (0, 0, 0.7), CREAM, 32, uv=None), cyl('tl', 0.04, 0.68, (0, 0, 0.02), GOLD, 12, uv=None), cyl('tf', 0.25, 0.03, (0, 0, 0), GOLD, 24, uv=None)]
    ps.append(cyl('pole', 0.02, 1.3, (0, 0, 0.74), GOLD, 8, uv=None))
    um = lat('umb', [(0.0, 2.04), (0.75, 1.72), (0.8, 1.68), (0.0, 2.0)], 'ceramic_pink', 16, sub=0)
    ps.append(um)
    for k in range(6):
        a = TAU * k / 6
        mac = [cyl('m1', 0.045, 0.02, (0, 0, 0), ['ceramic_pink', 'ceramic_mint', 'ceramic_butter', 'ceramic_lilac', 'ceramic_berry', CREAM][k], 14, uv=None), cyl('m2', 0.04, 0.012, (0, 0, 0.02), CREAM, 14, uv=None), cyl('m3', 0.045, 0.02, (0, 0, 0.032), ['ceramic_pink', 'ceramic_mint', 'ceramic_butter', 'ceramic_lilac', 'ceramic_berry', CREAM][k], 14, uv=None)]
        o = mk(mac, 'mac')
        B.move(o, loc=(0.18 * math.cos(a), 0.18 * math.sin(a), 0.745))
        ps.append(o)
    fu += furn('garden', 'table', [mk(ps, 'sweettable')], (1.3, 1.9), 0.0, top=0.74, fp=(0.9, 0.9))
    return fu


HOOKS = dict(trunk_fill=trunk_fill, attic=attic, cellar=cellar, garden_deco=garden_deco, garden=garden)

if __name__ == '__main__':
    run(TH, HOOKS, sys.argv[1:])
