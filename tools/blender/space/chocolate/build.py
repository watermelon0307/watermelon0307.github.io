"""巧克力信屋 Chocolate Letters（對應開場主題「巧克力情書」valentine）：可可棕、奶油粉、復古信件、緞帶、巧克力禮盒。
跑法（專案根目錄）：$BPY tools/blender/space/chocolate/build.py [鍵…] [--preview]
家具底稿見 tools/blender/space/furn.py；這裡放：風格設定、巧克力磚牆面與愛心窗、巧克力噴泉工作台（主角）、巧克力與卡片。"""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
import furn
from furn import *

OUT = out_dir('chocolate')
furn.STYLE.update(dict(
    leg='ball', crest='bow', sofa='quilt', chair='round', petbed='bow', toybox='gift', rug='round', bev=1.35,
    map={
        'plaster_navy': 'plaster_cream', 'ceramic_pearl': 'darkWood_cocoa', 'oak_bleach': 'oak_cream', 'darkWood_teak': 'darkWood_milk',
        'velvet_teal': 'velvet_cocoa', 'velvet_coral': 'velvet_pink', 'brass': 'gold_rose', 'chrome': 'gold_rose', 'silver': 'gold_rose', 'gold': 'gold_rose', 'copper': 'gold_rose',
        'pearl': 'pearl_cream', 'pearl_blue': 'ceramic_pink', 'pearl_inlay': 'gold_rose', 'marble_white': 'marble_cream', 'marble_floor': 'marble_checker',
        'lacquer_navy': 'lacquer_cocoa', 'frostedGlass_teal': 'frostedGlass_pink', 'emissive_aqua': 'emissive_pink', 'blackStone_navy': 'darkWood_cocoa',
        'felt_sand': 'felt_cream', 'felt_coral': 'felt_pink', 'leather_navy': 'leather_cocoa', 'leather_coral': 'leather_pink',
        'plastic_coral': 'plastic_pink', 'plastic_teal': 'plastic_mint', 'plastic_blue': 'plastic_berry', 'ceramic_coral': 'ceramic_pink', 'ceramic_teal': 'ceramic_mint',
        'ceramic_sand': 'ceramic_cream', 'ceramic_sun': 'ceramic_butter', 'ceramic_blue': 'ceramic_berry', 'paper': 'paper_cream',
    }))

HEARTF = [(0.0, -0.1), (0.05, -0.14), (0.11, -0.12), (0.13, -0.06), (0.13, 0.06), (0.11, 0.12), (0.05, 0.14), (0.0, 0.1)]


def wall_kw():
    return dict(body_mat='plaster_navy', wain_mat='ceramic_pearl', trim_mat='darkWood_teak', frame_mat='brass', wain_h=1.0, panels=True, frame_prof=HEARTF, door_mat='darkWood_teak')


def scallop_valance(cx, z, w, n=9, mat='ceramic_pearl'):
    """窗上方的荷葉邊簷篷。"""
    return [B.uvsphere('sc', w / n * 0.62, (cx - w / 2 + (i + 0.5) * w / n, -0.16, z), 12, 8, mat) for i in range(n)]


def build_wall_a():       # 後牆：圓拱大窗（奶油框）＋荷葉邊簷篷
    cx = -0.9
    big = [(x + cx, z) for x, z in arch_round(2.3, 0.98, 1.9, 0.7, 22)]
    bars = [(cx, 1.85, 2.3, 0.04), (cx - 0.38, 1.7, 0.035, 1.4), (cx + 0.38, 1.7, 0.035, 1.4)]
    return make_wall('WallA', 7.6, [big], bars, extra=lambda: scallop_valance(cx, 2.78, 2.3, 8, 'oak_bleach'), **wall_kw())


def build_wall_b():       # 右牆：兩扇愛心窗
    cuts = [heart_outline(-1.35, 1.9, 0.5), heart_outline(1.35, 1.9, 0.5)]
    return make_wall('WallB', 6.24, cuts, [], **wall_kw())


def build_wall_c():       # 左牆：圓拱巧克力門（金色門把）＋愛心小窗
    cx = -0.9
    door = [(x + cx, z) for x, z in arch_round(1.1, -0.05, 1.45, 0.6, 16)]
    cuts = [heart_outline(1.4, 1.9, 0.45)]
    return make_wall('WallC', 6.24, cuts, [], door=(door, cx, cx + 0.55), **wall_kw())


def build_floor():
    """棋盤格地板（貼圖在網頁端畫）＋可可棕底座、玫瑰金裙邊。"""
    inl = [B.lathe('inl', [(1.9, 0.004), (1.96, 0.004), (1.96, 0.01), (1.9, 0.01)], 96, 'brass', close=True)]
    return make_floor('marble_floor', 'blackStone_navy', 'brass', inl)


def heart_solid(name, s, th, mat, bev=0.012):
    o = B.extrude_outline(name, heart_outline(0, 0, s), th, mat, axis='Z')
    B.bevel(o, th * 0.35, 3)
    B.shade(o, 60)
    return o


def build_choco():
    """巧克力噴泉工作台：可可木圓桌＋奶油大理石桌面、三層巧克力噴泉（SM_Choco_flow 是淋下來的巧克力）、托盤上六顆愛心巧克力 SM_Choc_0..5。"""
    base = lat('base', [(0.0, 0.0), (0.85, 0.0, 'c'), (0.85, 0.05), (0.78, 0.1, 'c'), (0.46, 0.16), (0.36, 0.25), (0.36, 0.7), (0.5, 0.82, 'c'), (0.8, 0.9), (0.85, 0.94, 'c'), (0.0, 0.96)], 'ceramic_pearl', seg=64, uv=0.9, sub=1,
               radial=lambda i, t, r, z: r * (1 + 0.03 * math.cos(t * 12)) if 0.25 < z < 0.7 else r)
    top = lat('top', [(0.0, 0.96), (0.82, 0.96), (0.84, 0.975), (0.82, 0.99), (0.0, 0.99)], 'marble_white', seg=64, uv=0.8, sub=0)
    rim = B.lathe('rim', [(0.82, 0.96), (0.86, 0.96), (0.86, 1.0), (0.82, 1.0)], 64, 'brass', close=True)
    # 噴泉三層碟（車削）：每層邊緣有荷葉裂
    def tier(r, z, h, lobes):
        return lat('tier', [(0.0, z), (r, z, 'c'), (r + 0.02, z + h * 0.5), (r, z + h), (r - 0.04, z + h), (0.0, z + h * 0.7)], 'lacquer_navy', seg=64, uv=None, sub=1,
                   radial=lambda i, t, rr, zz: rr * (1 + 0.035 * math.cos(t * lobes)) if rr > 0.1 else rr)
    t1 = tier(0.52, 1.0, 0.1, 14)
    t2 = tier(0.36, 1.42, 0.09, 11)
    t3 = tier(0.22, 1.78, 0.08, 8)
    col = [cyl('col', 0.05, 0.42, (0, 0, 1.0), 'brass', 14, uv=None), cyl('col2', 0.04, 0.36, (0, 0, 1.42), 'brass', 14, uv=None), cyl('col3', 0.03, 0.2, (0, 0, 1.78), 'brass', 14, uv=None)]
    spire = lat('sp', [(0.0, 1.86), (0.035, 1.86), (0.02, 2.0), (0.0, 2.1)], 'brass', seg=16, uv=None, sub=0)
    hrt = heart_solid('hrt', 0.11, 0.05, 'ceramic_coral')
    B.move(hrt, rot_deg=(90, 0, 0), loc=(0, 0, 2.2))
    # 托盤：六個凹槽的圓角托盤，朝鏡頭那一側
    tray = rbox('tray', (0.62, 0.34, 0.03), (0, -0.52, 1.0), 'oak_bleach', bev=0.012, seg=2, uv=0.5)
    holes = []
    for i in range(6):
        cx = (i % 3 - 1) * 0.185
        cy = -0.52 + (i // 3 - 0.5) * 0.15
        h = heart_solid('dent', 0.064, 0.012, 'darkWood_teak')
        B.move(h, rot_deg=(0, 0, 0), loc=(cx, cy, 1.0152))
        holes.append(h)
    cups = [lat('cup', [(0.0, 0.0), (0.06, 0.0), (0.075, 0.1), (0.0, 0.1)], 'ceramic_pearl', seg=24, uv=None, sub=0) for _ in range(2)]
    for k, c in enumerate(cups):
        B.move(c, loc=(0.52 - k * 1.04, 0.18 - k * 0.0, 1.0))
    bs = mk([base, top, rim, t1, t2, t3, spire, hrt, tray] + col + cups + holes, 'SM_Choco', angle=40)
    objs = [bs]
    # 淋下來的巧克力（貼著三層碟的邊緣往下垂）
    drips = []
    for (r, z, hh, n) in ((0.52, 1.0, 0.36, 11), (0.36, 1.42, 0.3, 9), (0.22, 1.78, 0.22, 7)):
        for k in range(n):
            a = TAU * (k + 0.5) / n
            ln = hh * (0.7 + 0.3 * math.sin(k * 2.3 + z))
            d = lat('dr', [(0.0, 0.0), (0.03, 0.0), (0.032, -ln * 0.8), (0.026, -ln), (0.0, -ln - 0.015)], 'lacquer_navy', seg=7, uv=None, sub=0)
            B.move(d, loc=(math.cos(a) * (r - 0.005), math.sin(a) * (r - 0.005), z + 0.04))
            drips.append(d)
    drips.append(lat('pool', [(0.0, 0.0), (0.52, 0.0), (0.5, 0.004), (0.0, 0.004)], 'lacquer_navy', seg=48, uv=None, sub=0))
    drips[-1].location = (0, 0, 1.105)
    B.apply_transform(drips[-1])
    objs.append(mk(drips, 'SM_Choco_flow', angle=60))
    for i in range(6):
        cx = (i % 3 - 1) * 0.185
        cy = -0.52 + (i // 3 - 0.5) * 0.15
        c = heart_solid('c', 0.055, 0.035, ['lacquer_navy', 'ceramic_coral', 'ceramic_pearl'][i % 3] if False else ['lacquer_navy', 'ceramic_coral', 'pearl'][i % 3])
        B.move(c, loc=(cx, cy, 1.015))
        cm = mk([c], 'SM_Choc_%d' % i, angle=60)
        pivot(cm, (cx, cy, 1.015))
        objs.append(cm)
    objs += sockets(pour=(0, 0, 2.0), tray=(0, -0.52, 1.03))
    return objs, dict(max_tris=18000, closed=False, view=(1.0, -1.35, 0.5))


def build_cards():
    """三張紀念卡片＋一枚蠟封信（SM_Card_0..2、SM_Letter）：展示櫃裡會飛出來。"""
    objs = []
    for i, m in enumerate(('ceramic_pearl', 'ceramic_coral', 'ceramic_butter')):
        c = rbox('c', (0.2, 0.012, 0.3), (0, 0, 0.15), m, bev=0.004, seg=2, uv=None)
        f = rbox('f', (0.17, 0.014, 0.27), (0, 0, 0.15), 'paper', bev=0.002, seg=1, uv=None)
        objs.append(mk([c, f], 'SM_Card_%d' % i, angle=50))
    env = rbox('env', (0.26, 0.02, 0.17), (0, 0, 0.0), 'paper', bev=0.004, seg=2, uv=None)
    flap = B.extrude_outline('flap', [(-0.13, 0.085), (0.13, 0.085), (0.0, -0.02)], 0.004, 'paper', axis='Y')
    B.move(flap, loc=(0, -0.012, 0.0))
    seal = lat('seal', [(0.0, 0.0), (0.03, 0.0), (0.032, 0.006), (0.0, 0.008)], 'ceramic_coral', seg=20, uv=None, sub=0)
    B.move(seal, rot_deg=(90, 0, 0), loc=(0, -0.02, 0.0))
    objs.append(mk([env, flap, seal], 'SM_Letter', angle=50))
    return objs, dict(max_tris=3000, closed=False, layout=(4, 0.3, 0.3))


ASSETS = dict(furn.ASSETS)
ASSETS.update({
    'wall_a': ('wall_a', build_wall_a), 'wall_b': ('wall_b', build_wall_b), 'wall_c': ('wall_c', build_wall_c), 'floor': ('floor', build_floor),
    'choco': ('choco', build_choco), 'cards': ('cards', build_cards),
})

if __name__ == '__main__':
    sys.exit(1 if B.run(ASSETS, OUT, sys.argv[1:]) else 0)
