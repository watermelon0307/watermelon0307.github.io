"""聖誕雪屋 Christmas Chalet（對應開場主題「冬日奇蹟之樹」christmas）：大型聖誕樹、壁爐、玻璃雪球、雪景窗戶、包裝禮物。
跑法（專案根目錄）：$BPY tools/blender/space/christmas/build.py [鍵…] [--preview]
家具底稿見 tools/blender/space/furn.py；這裡放：風格設定、原木牆面與地板、主角（聖誕樹、壁爐電視、禮物堆、雪球）。"""
import sys, os, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
import furn
from furn import *

OUT = out_dir('christmas')
furn.STYLE.update(dict(
    leg='block', crest='gable', sofa='chalet', chair='slats', petbed='roof', toybox='gift', rug='rect', bev=1.0,
    map={
        'plaster_navy': 'oak_plank', 'ceramic_pearl': 'concrete_stone', 'oak_bleach': 'oak_pine', 'darkWood_teak': 'walnut_beam',
        'velvet_teal': 'velvet_red', 'velvet_coral': 'velvet_green', 'brass': 'gold_warm', 'chrome': 'gold_warm', 'silver': 'gold_warm', 'gold': 'gold_warm', 'copper': 'copper',
        'pearl': 'ceramic_snow', 'pearl_blue': 'ceramic_ice', 'pearl_inlay': 'gold_warm', 'marble_floor': 'oak_floor',
        'lacquer_navy': 'lacquer_pine', 'frostedGlass_teal': 'frostedGlass_ice', 'emissive_aqua': 'emissive_warm', 'blackStone_navy': 'walnut_beam',
        'felt_sand': 'felt_cream', 'felt_coral': 'felt_red', 'leather_navy': 'leather_brown', 'leather_coral': 'leather_red',
        'plastic_coral': 'plastic_red', 'plastic_teal': 'plastic_green', 'plastic_blue': 'plastic_gold', 'ceramic_coral': 'ceramic_red', 'ceramic_teal': 'ceramic_green',
        'ceramic_sand': 'ceramic_cream', 'ceramic_sun': 'ceramic_gold', 'ceramic_blue': 'ceramic_ice', 'paper': 'paper_kraft',
    }))

WFRAME = [(0.0, -0.1), (0.06, -0.14), (0.12, -0.12), (0.14, -0.05), (0.14, 0.05), (0.12, 0.12), (0.06, 0.14), (0.0, 0.1)]


def wall_kw(beams):
    return dict(body_mat='plaster_navy', wain_mat='ceramic_pearl', trim_mat='darkWood_teak', frame_mat='oak_bleach', wain_h=0.9, panels=False, beams=beams, frame_prof=WFRAME, door_mat='darkWood_teak', body_uv=1.2)


def pane_bars(cx, z0, w, h, nx, nz):
    bars = []
    for i in range(1, nx):
        bars.append((cx - w / 2 + i * w / nx, z0 + h / 2, 0.04, h))
    for j in range(1, nz):
        bars.append((cx, z0 + j * h / nz, w, 0.04))
    return bars


def wreath(cx):
    """門上的聖誕花圈（深綠、紅果、紅蝴蝶結）。"""
    ring = B.lathe('wr', [(0.2, -0.04), (0.28, -0.05), (0.33, 0.0), (0.28, 0.05), (0.2, 0.04), (0.17, 0.0)], 28, 'felt_green' if False else 'velvet_coral', close=True,
                   radial=lambda i, t, r, z: r * (1 + 0.07 * math.cos(t * 14)))
    B.move(ring, loc=(cx, -0.17, 1.95), rot_deg=(90, 0, 0))
    berries = [B.uvsphere('bb', 0.022, (cx + math.cos(TAU * k / 9) * 0.26, -0.2, 1.95 + math.sin(TAU * k / 9) * 0.26), 8, 6, 'ceramic_coral') for k in range(9)]
    bow = [ell('bw', 0.07, (cx + sx * 0.07, -0.2, 1.64), (1.2, 0.5, 0.8), 'ceramic_coral', 10, 8) for sx in (-1, 1)]
    return [ring] + berries + bow


def build_wall_a():       # 後牆：原木牆＋大格子窗（3×2 窗格），窗外是雪夜森林
    cx = -0.9
    win = rect_win(cx, 1.0, 2.6, 1.7)
    return make_wall('WallA', 7.6, [win], pane_bars(cx, 1.0, 2.6, 1.7, 3, 2), **wall_kw(5))


def build_wall_b():       # 右牆：兩扇小格窗
    cuts = [rect_win(-1.35, 1.2, 1.1, 1.3), rect_win(1.35, 1.2, 1.1, 1.3)]
    bars = pane_bars(-1.35, 1.2, 1.1, 1.3, 2, 2) + pane_bars(1.35, 1.2, 1.1, 1.3, 2, 2)
    return make_wall('WallB', 6.24, cuts, bars, **wall_kw(4))


def build_wall_c():       # 左牆：原木門（花圈）＋小窗
    cx = -0.9
    door = [(x + cx, z) for x, z in arch_round(1.1, -0.05, 1.5, 0.35, 12)]
    cuts = [rect_win(1.4, 1.2, 1.0, 1.3)]
    return make_wall('WallC', 6.24, cuts, pane_bars(1.4, 1.2, 1.0, 1.3, 2, 2), door=(door, cx, cx + 0.55), door_extra=wreath, **wall_kw(4))


def build_floor():
    """原木地板（寬板）＋深色木裙邊。"""
    inl = []
    for i in range(-9, 10):
        inl.append(rbox('gap', (0.012, 6.2, 0.006), (i * 0.4, 0, 0.007), 'walnut_beam', bev=0, uv=None))
    return make_floor('marble_floor', 'blackStone_navy', 'darkWood_teak', inl)


def tier(name, z0, R, h, lobes, mat='felt_pine', amp=0.14, seg=72):
    """一層樹枝：下緣垂成裙狀、邊緣是針葉的裂瓣。"""
    prof = [(0.05, z0 + h), (0.4 * R, z0 + h * 0.62), (0.8 * R, z0 + h * 0.22), (R, z0, 'c'), (0.9 * R, z0 + 0.04), (0.45 * R, z0 + h * 0.35), (0.0, z0 + h * 0.5)]
    return lat(name, [(p[0], p[1]) + ((p[2],) if len(p) > 2 else ()) for p in prof], mat, seg=seg, uv=None, sub=1,
               radial=lambda i, t, r, z: r * (1 + amp * (math.cos(lobes * t) * 0.6 + math.cos(lobes * 2.3 * t + 1.1) * 0.4) * (1.0 if r > 0.5 * R else 0.2)))


def build_tree():
    """大聖誕樹（約 3.2 公尺）：紅色木桶、五層樹枝、金星；ornament0..n 是可以掛球的插槽。"""
    pot = lat('pot', [(0.0, 0.0), (0.5, 0.0, 'c'), (0.56, 0.05), (0.6, 0.36), (0.55, 0.42, 'c'), (0.0, 0.42)], 'ceramic_coral', seg=40, uv=None, sub=1)
    band = [B.lathe('bd', [(0.575, z), (0.6, z), (0.6, z + 0.035), (0.575, z + 0.035)], 40, 'brass', close=True) for z in (0.1, 0.33)]
    trunk = cyl('trunk', 0.09, 0.6, (0, 0, 0.4), 'darkWood_teak', 14, uv=None)
    tp = [(1.5, 0.6, 0.9, 12), (1.2, 1.1, 0.85, 11), (0.95, 1.6, 0.8, 10), (0.7, 2.05, 0.75, 9), (0.45, 2.5, 0.7, 8)]
    tiers = [tier('t', z, R, h, lb, 'felt_pine') for (R, z, h, lb) in tp]
    for i, t in enumerate(tiers):
        B.move(t, rot_deg=(0, 0, 17 * i))
    snow = []
    star = B.extrude_outline('star', star_outline(0, 0, 0.2, 0.085), 0.06, 'emissive_aqua', axis='Y')
    B.bevel(star, 0.012, 2)
    B.move(star, loc=(0, 0, 3.22))
    skirt = lat('skirt', [(0.0, 0.0), (0.95, 0.0), (0.98, 0.02), (0.9, 0.05), (0.0, 0.06)], 'felt_sand', seg=48, uv=None, sub=0)
    skirt.location = (0, 0, 0.0)
    tree = mk([pot, trunk, skirt] + band + tiers, 'SM_Tree', angle=50)
    st = mk([star], 'SM_Tree_star', angle=50)
    pivot(st, (0, 0, 3.22))
    # 掛球插槽：沿著各層下緣均勻排列
    R = random.Random(7)
    socks = {}
    n = 0
    for (rr, z, h, lb) in tp:
        for k in range(6 + int(rr * 2)):
            a = TAU * k / (6 + int(rr * 2)) + R.random() * 0.4
            r = rr * (0.55 + R.random() * 0.4)
            socks['ornament%d' % n] = (math.cos(a) * r, math.sin(a) * r, z + h * (1.0 - r / rr) * 0.8 + 0.12)
            n += 1
    return [tree, st] + sockets(**socks), dict(max_tris=22000, closed=False, view=(1.0, -1.35, 0.5))


def stone_block(name, size, loc, bev=0.012):
    return rbox(name, size, loc, 'ceramic_pearl', bev=bev, seg=2, uv=0.5)


def build_tv():
    """壁爐電視：石砌壁爐（拱形火口、木橫樑壁爐架）、上方嵌著電視（SM_Tv_screen）；SM_Fire 是會晃的火焰。"""
    W = 2.0
    R = random.Random(3)
    parts = []
    # 兩側石柱與拱頂：一塊塊不規則的石磚
    for sx in (-1, 1):
        z = 0.0
        while z < 1.2:
            h = 0.2 + R.random() * 0.08
            parts.append(stone_block('sb', (0.48 + R.random() * 0.04, 0.5, h - 0.012), (sx * (W / 2 - 0.24), 0, z + h / 2)))
            z += h
    lint = rbox('lint', (W, 0.5, 0.14), (0, 0, 1.25), 'ceramic_pearl', bev=0.02, seg=2, uv=0.5)
    mantel = rbox('mantel', (W + 0.2, 0.62, 0.1), (0, -0.04, 1.37), 'oak_bleach', bev=0.02, seg=2, uv=0.6)
    parts += [lint, mantel]
    breast = rbox('breast', (W - 0.2, 0.34, 1.7), (0, 0.08, 2.27), 'ceramic_pearl', bev=0.015, seg=2, uv=0.5)
    parts.append(breast)
    # 火口內部：黑色爐膛與爐底磚
    inner = rbox('inner', (W - 0.96, 0.44, 1.14), (0, 0.04, 0.58), 'iron', bev=0.01, seg=1, uv=None)
    hearth = rbox('hearth', (W + 0.3, 0.8, 0.07), (0, -0.2, 0.035), 'ceramic_pearl', bev=0.015, seg=2, uv=0.5)
    parts += [inner, hearth]
    for k in range(3):
        lg = cyl('log', 0.07, 0.8, (0, 0, 0), 'walnut_beam', 12, uv=0.3)
        B.move(lg, rot_deg=(90, 0, 14 * (k - 1)), loc=(0.0, -0.1 + k * 0.01, 0.14 + (0.1 if k == 1 else 0.0)))
        parts.append(lg)
    # 電視：木框＋螢幕（掛在壁爐架上方）
    frame = rbox('tvf', (1.34, 0.06, 0.8), (0, -0.1, 2.28), 'oak_bleach', bev=0.02, seg=2, uv=0.5)
    inner_tv = rbox('tvb', (1.22, 0.05, 0.68), (0, -0.115, 2.28), 'lacquer_navy', bev=0.01, seg=1, uv=None)
    parts += [frame, inner_tv]
    screen = B.box('SM_Tv_screen', (1.18, 0.004, 0.64), (0, -0.142, 2.28), 'canvas_screen')
    B.uv_fit(screen, axis='Y')
    # 壁爐架上的小蠟燭與松枝、襪子
    garland = tube('gar', [(-1.0, -0.2, 1.46), (-0.5, -0.24, 1.38), (0.0, -0.22, 1.44), (0.5, -0.24, 1.38), (1.0, -0.2, 1.46)], 0.05, 'velvet_coral', res=10)
    parts.append(garland)
    for i in range(8):
        parts.append(B.uvsphere('bl', 0.022, (-0.9 + i * 0.26, -0.26, 1.42 + 0.02 * math.sin(i)), 8, 6, ['ceramic_coral', 'ceramic_sun', 'emissive_aqua'][i % 3]))
    for sx in (-0.78, 0.0, 0.78):
        st = B.extrude_outline('stk', [(0, 0), (0.15, 0), (0.15, -0.24), (0.32, -0.3), (0.3, -0.44), (0.0, -0.4)], 0.03, 'felt_coral', axis='Y')
        B.move(st, loc=(sx - 0.05, -0.36, 1.32))
        parts.append(st)
    body = mk(parts, 'SM_Tv', angle=45)
    # 火焰
    fl = []
    for k, (x, h, r) in enumerate(((-0.18, 0.46, 0.1), (0.0, 0.62, 0.13), (0.2, 0.42, 0.09))):
        f = lat('fl', [(0.0, 0.0), (r, 0.04), (r * 0.8, h * 0.4), (r * 0.35, h * 0.8), (0.0, h)], 'emissive_aqua', seg=14, uv=None, sub=1)
        B.move(f, loc=(x, -0.06, 0.2))
        fl.append(f)
    fire = mk(fl, 'SM_Fire', angle=60)
    return [body, screen, fire] + sockets(top=(0.7, -0.15, 1.42), left=(-0.7, -0.15, 1.42), screen=(0, -0.14, 2.28), fire=(0, -0.06, 0.4)), dict(max_tris=22000, closed=False, view=(1.0, -1.6, 0.8))


def build_gifts():
    """禮物堆：四個大小不一的禮物（SM_Gift_0..3，蓋子 SM_Gift_i_lid 連蝴蝶結一起掀開）。"""
    objs = []
    spec = [(0.5, 0.5, 0.36, -0.2, 0.15, 'ceramic_coral', 'ceramic_sun'), (0.4, 0.4, 0.3, 0.32, -0.1, 'ceramic_teal', 'ceramic_coral'), (0.36, 0.36, 0.5, -0.1, -0.36, 'ceramic_sun', 'ceramic_teal'), (0.3, 0.3, 0.26, 0.28, 0.34, 'ceramic_blue', 'ceramic_sun')]
    for i, (w, d, h, x, y, m1, m2) in enumerate(spec):
        body = rbox('b', (w, d, h), (x, y, h / 2), m1, bev=0.012, seg=2, uv=None)
        r1 = rbox('r1', (0.07, d + 0.012, h + 0.002), (x, y, h / 2), m2, bev=0.004, seg=1, uv=None)
        r2 = rbox('r2', (w + 0.012, 0.07, h + 0.002), (x, y, h / 2), m2, bev=0.004, seg=1, uv=None)
        objs.append(mk([body, r1, r2], 'SM_Gift_%d' % i, angle=50))
        lid = rbox('l', (w + 0.03, d + 0.03, 0.05), (x, y, h + 0.025), m1, bev=0.008, seg=2, uv=None)
        l1 = rbox('lr1', (0.075, d + 0.04, 0.054), (x, y, h + 0.025), m2, bev=0.004, seg=1, uv=None)
        l2 = rbox('lr2', (w + 0.04, 0.075, 0.054), (x, y, h + 0.025), m2, bev=0.004, seg=1, uv=None)
        loops = []
        for sx in (-1, 1):
            loops.append(ell('lp', 0.1 * (w / 0.4) ** 0.5, (x + sx * 0.085, y, h + 0.1), (1.0, 0.45, 0.8), m2, 14, 10))
        loops.append(B.uvsphere('kn', 0.04, (x, y, h + 0.09), 10, 8, m2))
        lm = mk([lid, l1, l2] + loops, 'SM_Gift_%d_lid' % i, angle=50)
        pivot(lm, (x, y + d / 2, h + 0.03))
        objs.append(lm)
    return objs, dict(max_tris=9000, closed=False, view=(1.0, -1.35, 0.7))


def build_crystal():
    """玻璃雪球：木底座、金牌、玻璃球；球裡是迷你小木屋與雪松（SM_Globe_scene）。節點名稱沿用 SM_Crystal／SM_Crystal_ball。"""
    base = lat('base', [(0.0, 0.0), (0.16, 0.0, 'c'), (0.17, 0.02), (0.15, 0.05, 'c'), (0.13, 0.07), (0.11, 0.12, 'c'), (0.0, 0.125)], 'oak_bleach', seg=40, uv=0.5, sub=2)
    ring = B.lathe('rg', [(0.1, 0.11), (0.13, 0.11), (0.13, 0.135), (0.1, 0.135)], 40, 'brass', close=True)
    pb = mk([base, ring], 'SM_Crystal', angle=40)
    ball = B.uvsphere('ball', 0.13, (0, 0, 0.26), 40, 24, 'opticalGlass')
    bl = mk([ball], 'SM_Crystal_ball', angle=180)
    hill = ell('hill', 0.1, (0, 0, 0.14), (1.0, 1.0, 0.45), 'ceramic_pearl', 20, 10)
    house = rbox('h', (0.07, 0.06, 0.05), (-0.015, 0, 0.19), 'oak_bleach', bev=0.003, seg=1, uv=None)
    roof = B.extrude_outline('r', [(-0.045, 0.0), (0.045, 0.0), (0.0, 0.035)], 0.07, 'ceramic_coral', axis='Y')
    B.move(roof, loc=(-0.015, 0, 0.215))
    trees = []
    for (x, y, s) in ((0.05, 0.02, 1.0), (0.075, -0.03, 0.7), (0.03, -0.06, 0.55)):
        t = lat('t', [(0.0, 0.0), (0.028 * s, 0.0), (0.012 * s, 0.05 * s), (0.02 * s, 0.05 * s), (0.0, 0.1 * s)], 'plastic_teal', seg=10, uv=None, sub=0)
        B.move(t, loc=(x, y, 0.165))
        trees.append(t)
    sc = mk([hill, house, roof] + trees, 'SM_Globe_scene', angle=50)
    return [pb, bl, sc] + sockets(core=(0, 0, 0.26)), dict(max_tris=7000, closed=False, view=(0.8, -1.4, 0.4))


ASSETS = dict(furn.ASSETS)
for _k in ('floor', 'rug'):      # 建築、地板、地毯改由 arch.py 產生（第二輪）
    ASSETS.pop(_k, None)
ASSETS.update({
    'tv': ('tv_console', build_tv), 'crystal': ('crystal', build_crystal), 'tree': ('tree', build_tree), 'gifts': ('gifts', build_gifts),
})

if __name__ == '__main__':
    rc = 1 if B.run(ASSETS, OUT, sys.argv[1:]) else 0
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
    import quantize                      # 建完直接量化（檔案約剩一半），並把 report.json 的大小改成量化後的
    quantize.after_build(OUT)
    sys.exit(rc)
