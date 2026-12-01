"""蒸汽夢境 Vapor Dream（對應開場主題「蒸汽夢境」vapor）：虹彩玻璃、透明流體、懸浮雕塑、鏡面金屬與折射光影。
跑法（專案根目錄）：$BPY tools/blender/space/vapor/build.py [鍵…] [--preview]
家具底稿見 tools/blender/space/furn.py；這裡放：風格設定、玻璃亭牆面與鏡面地板、主角（流體雕塑台、懸浮雕塑、稜鏡）。"""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
import furn
from furn import *

OUT = out_dir('vapor')
furn.STYLE.update(dict(
    leg='rod', crest='ring', sofa='cloud', chair='ring', petbed='dome', toybox='cube', rug='oval', bev=1.9,
    map={
        'plaster_navy': 'lacquer_pearl', 'ceramic_pearl': 'lacquer_lilac', 'oak_bleach': 'lacquer_pearl', 'darkWood_teak': 'lacquer_lilac',
        'velvet_teal': 'velvet_lilac', 'velvet_coral': 'velvet_peach', 'brass': 'chrome', 'gold': 'chrome', 'copper': 'chrome', 'silver': 'chrome',
        'pearl': 'pearl', 'pearl_blue': 'pearl_sky', 'pearl_inlay': 'chrome', 'marble_white': 'marble_white', 'marble_floor': 'marble_pearl',
        'lacquer_navy': 'lacquer_lilac', 'frostedGlass_teal': 'frostedGlass_lilac', 'clearGlass': 'opticalGlass_irid', 'emissive_aqua': 'emissive_pink', 'blackStone_navy': 'lacquer_pearl',
        'felt_sand': 'felt_lilac', 'felt_coral': 'felt_peach', 'leather_navy': 'leather_pearl', 'leather_coral': 'leather_peach',
        'plastic_coral': 'plastic_pink', 'plastic_teal': 'plastic_mint', 'plastic_blue': 'plastic_sky', 'ceramic_coral': 'ceramic_pink', 'ceramic_teal': 'ceramic_mint',
        'ceramic_sand': 'ceramic_lilac', 'ceramic_sun': 'ceramic_peach', 'ceramic_blue': 'ceramic_sky', 'paper': 'paper_pearl',
    }))

CFRAME = [(0.0, -0.05), (0.03, -0.07), (0.06, -0.05), (0.06, 0.05), (0.03, 0.07), (0.0, 0.05)]


def glass_kw():
    return dict(solid=False, body_mat='plaster_navy', frame_mat='brass', glass_mat='clearGlass', frame_prof=CFRAME, door_mat='clearGlass', crown=False, wain_h=0)


def mullions(w, n, z0=0.5, z1=3.0):
    return [(-w / 2 + (k + 1) * w / (n + 1), (z0 + z1) / 2, 0.045, z1 - z0) for k in range(n)] + [(0, 1.7, w - 0.2, 0.04)]


def build_wall_a():       # 後牆：整面玻璃（鉻框、六格）
    return make_wall('WallA', 7.6, [], mullions(7.6, 5), **glass_kw())


def build_wall_b():       # 右牆：整面玻璃
    return make_wall('WallB', 6.24, [], mullions(6.24, 4), **glass_kw())


def build_wall_c():       # 左牆：玻璃牆＋圓弧玻璃門
    cx = -0.9
    door = [(x + cx, z) for x, z in arch_round(1.1, -0.05, 1.5, 0.6, 16)]
    bars = mullions(6.24, 4)
    return make_wall('WallC', 6.24, [], bars, door=(door, cx, cx + 0.55), **glass_kw())


def build_floor():
    """珍珠白拋光地板：鏡面質感，中央一圈鉻環。"""
    inl = [B.lathe('inl', [(r0, 0.004), (r1, 0.004), (r1, 0.012), (r0, 0.012)], 96, 'brass', close=True) for r0, r1 in ((2.1, 2.14), (1.2, 1.22))]
    return make_floor('marble_floor', 'blackStone_navy', 'brass', inl)


def torus(name, R, r, mat, seg=48, rseg=14):
    prof = [(R + r * math.cos(TAU * k / rseg), r * math.sin(TAU * k / rseg)) for k in range(rseg + 1)]
    return B.lathe(name, prof, seg, mat, close=False)


def build_fluid():
    """流體雕塑台：珍珠白鼓座＋鉻環、淺玻璃盤（SM_Fluid_bowl）、頭頂一圈鉻色圓拱門。流體本體由網頁端用程式生成（會因觸碰起漣漪）。"""
    base = lat('base', [(0.0, 0.0), (0.86, 0.0, 'c'), (0.86, 0.06), (0.8, 0.12, 'c'), (0.62, 0.2), (0.58, 0.5), (0.7, 0.6, 'c'), (0.84, 0.66), (0.84, 0.78, 'c'), (0.7, 0.84), (0.0, 0.86)], 'ceramic_pearl', seg=72, uv=0.9, sub=1)
    r1 = torus('r1', 0.84, 0.025, 'brass', 72, 10)
    B.move(r1, loc=(0, 0, 0.72))
    r2 = torus('r2', 0.6, 0.02, 'brass', 72, 10)
    B.move(r2, loc=(0, 0, 0.3))
    dish = lat('dish', [(0.0, 0.84), (0.6, 0.86), (0.78, 0.9), (0.82, 1.0), (0.78, 1.0), (0.74, 0.92), (0.6, 0.89), (0.0, 0.87)], 'brass', seg=72, uv=None, sub=1)
    arch = torus('arch', 1.0, 0.022, 'brass', 72, 10)
    B.move(arch, rot_deg=(90, 0, 0), loc=(0, 0.32, 1.45))
    orb = B.uvsphere('orb', 0.05, (0, 0.32, 2.45), 14, 10, 'pearl')
    bs = mk([base, r1, r2, dish, arch, orb], 'SM_Fluid', angle=60)
    bowl = lat('bowl', [(0.0, 0.88), (0.64, 0.9), (0.8, 0.98), (0.8, 1.26), (0.78, 1.26), (0.78, 1.0), (0.62, 0.93), (0.0, 0.91)], 'opticalGlass', seg=72, uv=None, sub=1)
    bw = mk([bowl], 'SM_Fluid_bowl', angle=180)
    return [bs, bw] + sockets(fluid=(0, 0, 1.18), top=(0, 0, 2.3)), dict(max_tris=14000, closed=False, view=(1.0, -1.35, 0.5))


def build_sculpt():
    """懸浮雕塑：三個互鎖的鉻環（SM_Sculpt_r0..2）＋虹彩珍珠核心（SM_Sculpt_orb），下方是鉻色圓盤底座，網頁端讓它們各自慢轉。原點在底座中心。"""
    base = lat('base', [(0.0, 0.0), (0.42, 0.0, 'c'), (0.44, 0.03), (0.4, 0.07, 'c'), (0.14, 0.11), (0.05, 0.2), (0.05, 0.46), (0.0, 0.47)], 'brass', seg=48, uv=None, sub=1)
    sb = mk([base], 'SM_Sculpt', angle=50)
    objs = [sb]
    cz = 1.25
    for i, (R, r, rot) in enumerate(((0.52, 0.03, (0, 0, 0)), (0.42, 0.028, (90, 0, 0)), (0.32, 0.026, (0, 90, 0)))):
        t = torus('t', R, r, 'brass', 64, 12)
        B.move(t, rot_deg=rot, loc=(0, 0, cz))
        tm = mk([t], 'SM_Sculpt_r%d' % i, angle=60)
        pivot(tm, (0, 0, cz))
        objs.append(tm)
    orb = B.uvsphere('orb', 0.18, (0, 0, 0), 40, 24, 'pearl')
    B.move(orb, loc=(0, 0, cz))
    om = mk([orb], 'SM_Sculpt_orb', angle=120)
    pivot(om, (0, 0, cz))
    objs.append(om)
    return objs + sockets(core=(0, 0, cz)), dict(max_tris=12000, closed=False, view=(1.0, -1.35, 0.6))


def build_prism():
    """稜鏡（取代水晶球）：三角稜柱玻璃＋鉻色底座；節點名稱沿用 SM_Crystal／SM_Crystal_ball。"""
    base = lat('base', [(0.0, 0.0), (0.14, 0.0, 'c'), (0.15, 0.015), (0.12, 0.04, 'c'), (0.0, 0.045)], 'brass', seg=40, uv=None, sub=1)
    ring = B.lathe('rg', [(0.1, 0.04), (0.125, 0.04), (0.125, 0.06), (0.1, 0.06)], 40, 'brass', close=True)
    pb = mk([base, ring], 'SM_Crystal', angle=40)
    tri = [(math.cos(TAU * k / 3 + math.pi / 2) * 0.13, math.sin(TAU * k / 3 + math.pi / 2) * 0.13) for k in range(3)]
    pr = B.extrude_outline('pr', tri, 0.3, 'opticalGlass', axis='Z')
    B.bevel(pr, 0.008, 2)
    B.move(pr, loc=(0, 0, 0.1))
    bl = mk([pr], 'SM_Crystal_ball', angle=60)
    return [pb, bl] + sockets(core=(0, 0, 0.25)), dict(max_tris=3000, closed=False, view=(0.8, -1.4, 0.4))


ASSETS = dict(furn.ASSETS)
ASSETS.update({
    'wall_a': ('wall_a', build_wall_a), 'wall_b': ('wall_b', build_wall_b), 'wall_c': ('wall_c', build_wall_c), 'floor': ('floor', build_floor),
    'fluid': ('fluid', build_fluid), 'sculpt': ('sculpt', build_sculpt), 'crystal': ('crystal', build_prism),
})

if __name__ == '__main__':
    sys.exit(1 if B.run(ASSETS, OUT, sys.argv[1:]) else 0)
