"""薔薇夜宴 Rose Nocturne（對應開場主題「薔薇夜宴」gothic）：酒紅絲絨、黑色大理石、古董金、玻璃薔薇、雕花家具。
跑法（專案根目錄）：$BPY tools/blender/space/rose/build.py [鍵…] [--preview]
家具底稿與節點名稱見 tools/blender/space/furn.py；這裡只放：風格設定、哥德式牆面與地板、主角（薔薇玻璃罩、燭台、留聲機、窗簾）。"""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, os.path.dirname(os.path.dirname(HERE)))
import furn
from furn import *

OUT = out_dir('rose')
furn.STYLE.update(dict(
    leg='claw', crest='arch', sofa='chester', chair='arch', petbed='cloche', toybox='chest', rug='rect', bev=0.8,
    map={
        'plaster_navy': 'plaster_wine', 'ceramic_pearl': 'darkWood_ebony', 'oak_bleach': 'walnut_dark', 'darkWood_teak': 'darkWood_ebony',
        'velvet_teal': 'velvet_wine', 'velvet_coral': 'velvet_rose', 'brass': 'gold_antique', 'chrome': 'gold_antique', 'silver': 'gold_antique', 'gold': 'gold_antique', 'copper': 'gold_antique',
        'pearl': 'pearl_ivory', 'pearl_blue': 'ceramic_bone', 'pearl_inlay': 'gold_antique', 'marble_white': 'marble_black', 'marble_floor': 'marble_floor',
        'lacquer_navy': 'lacquer_black', 'frostedGlass_teal': 'frostedGlass_smoke', 'emissive_aqua': 'emissive_amber', 'blackStone_navy': 'blackStone_floor',
        'felt_sand': 'felt_wine', 'felt_coral': 'felt_rose', 'leather_navy': 'leather_black', 'leather_coral': 'leather_wine',
        'plastic_coral': 'lacquer_wine', 'plastic_teal': 'lacquer_gold', 'plastic_blue': 'lacquer_black', 'ceramic_coral': 'lacquer_wine', 'ceramic_teal': 'velvet_black',
        'ceramic_sand': 'ceramic_bone', 'ceramic_sun': 'lacquer_gold', 'ceramic_blue': 'lacquer_black', 'paper': 'paper_aged',
    }))


# ───────────────────────── 建築 ─────────────────────────
GOLD, WINE = 'gold_antique', 'plaster_wine'
GFRAME = [(0.0, -0.1), (0.05, -0.15), (0.11, -0.12), (0.14, -0.06), (0.14, 0.06), (0.11, 0.12), (0.05, 0.15), (0.0, 0.1)]


def lancet(cx, base, spring, w):
    return B.arch_outline(w, spring, 12, base, cx)


def wall_kw():
    return dict(body_mat='plaster_navy', wain_mat='ceramic_pearl', trim_mat='oak_bleach', frame_mat='brass', wain_h=1.0, panels=True, frame_prof=GFRAME, door_mat='oak_bleach')


def build_wall_a():       # 後牆：高大的哥德尖拱窗（偏左），窗心有四葉飾
    cx = -0.9
    big = lancet(cx, 0.9, 0.78, 1.6)
    bars = [(cx, 1.45, 0.04, 1.2), (cx - 0.4, 1.7, 0.03, 0.8), (cx + 0.4, 1.7, 0.03, 0.8), (cx, 1.7, 1.6, 0.035), (cx, 1.2, 1.6, 0.035)]
    return make_wall('WallA', 7.6, [big], bars, **wall_kw())


def build_wall_b():       # 右牆：兩扇細長尖拱窗
    cuts = [lancet(-1.35, 0.95, 0.55, 0.78), lancet(1.35, 0.95, 0.55, 0.78)]
    bars = [(-1.35, 1.65, 0.035, 1.2), (1.35, 1.65, 0.035, 1.2), (-1.35, 1.5, 0.78, 0.03), (1.35, 1.5, 0.78, 0.03)]
    return make_wall('WallB', 6.24, cuts, bars, **wall_kw())


def build_wall_c():       # 左牆：尖拱橡木大門＋一扇尖拱窗
    cx = -0.9
    door = lancet(cx, -0.05, 1.5, 1.1)
    cuts = [lancet(1.4, 0.95, 0.55, 0.8)]
    bars = [(1.4, 1.65, 0.035, 1.2), (1.4, 1.5, 0.8, 0.03)]
    return make_wall('WallC', 6.24, cuts, bars, door=(door, cx, cx + 0.55), **wall_kw())


def build_floor():
    """黑色大理石地板，中央一圈金色鑲嵌＋棋盤格裝飾（鑲嵌是獨立面，網頁端是金色材質）。"""
    inl = []
    for r0, r1 in ((1.9, 1.96), (1.7, 1.73)):
        inl.append(B.lathe('inl', [(r0, 0.004), (r1, 0.004), (r1, 0.011), (r0, 0.011)], 96, 'brass', close=True))
    for k in range(8):
        a = TAU * k / 8
        d = rbox('dia', (0.05, 0.9, 0.007), (math.cos(a) * 1.3, math.sin(a) * 1.3, 0.008), 'brass', bev=0, uv=None)
        d.rotation_euler = (0, 0, a + math.pi / 2)
        B.apply_transform(d)
        inl.append(d)
    return make_floor('marble_floor', 'blackStone_navy', 'brass', inl)


# ───────────────────────── 主角 ─────────────────────────
def petal_layer(name, R, h, lobes, th, mat, seg=60, lift=0.0):
    """薔薇的一圈花瓣：杯狀、邊緣有圓裂。原點在花心，開口朝 +Z。"""
    outer = [(0.22 * R, 0.0), (0.6 * R, 0.28 * h), (0.92 * R, 0.72 * h), (R, h)]
    inner = [(R - th, h), (0.92 * R - th, 0.72 * h + th * 0.6), (0.6 * R - th, 0.28 * h + th), (0.0, th)]
    prof = B.smooth_profile([(p[0], p[1]) for p in outer + inner], 2)

    def rad(i, t, r, z):
        k = (z / max(h, 1e-6))
        return r * (1.0 + 0.16 * k * math.cos(lobes * t) + 0.05 * k * math.cos(lobes * 2 * t + 1.0))
    o = B.lathe(name, prof, seg, mat, radial=rad)
    return o


def build_rosedome():
    """玻璃薔薇罩：黑大理石底座＋金環＋玻璃罩；罩內的薔薇是 5 圈花瓣（SM_Rose_l0..l4），網頁端縮放／展開就是「綻放」。"""
    base = lat('base', [(0.0, 0.0), (0.82, 0.0, 'c'), (0.82, 0.05), (0.76, 0.1, 'c'), (0.6, 0.16), (0.52, 0.22), (0.5, 0.5), (0.58, 0.56, 'c'), (0.74, 0.6), (0.78, 0.66, 'c'), (0.0, 0.68)], 'marble_black', seg=8 * 6, uv=0.9, sub=1,
               radial=lambda i, t, r, z: r * (1 + 0.035 * abs(math.sin(t * 4))) if 0.2 < z < 0.52 else r)
    ring = B.lathe('rg', [(0.7, 0.6), (0.76, 0.6), (0.76, 0.69), (0.7, 0.69)], 64, 'brass', close=True)
    cap = lat('cap', [(0.0, 2.2), (0.7, 2.2, 'c'), (0.74, 2.26), (0.7, 2.34, 'c'), (0.4, 2.42), (0.18, 2.5), (0.0, 2.58)], 'brass', seg=64, uv=None, sub=1)
    fin = B.uvsphere('fin', 0.07, (0, 0, 2.62), 16, 10, 'brass')
    gl = B.lathe('glass', [(0.0, 2.24), (0.62, 2.24), (0.68, 1.6), (0.68, 0.7), (0.0, 0.7)], 64, 'clearGlass', close=False)
    gl2 = B.lathe('glass', [(0.68, 0.7), (0.68, 2.0), (0.6, 2.22), (0.0, 2.28)], 64, 'clearGlass', close=False)
    stem = tube('stem', [(0, 0, 0.68), (0.02, 0.03, 1.0), (-0.02, 0.0, 1.4), (0.0, 0.0, 1.5)], 0.022, 'ceramic_leaf', res=8)
    leaves = []
    for i, (a, z) in enumerate(((0.8, 0.95), (3.0, 1.15), (5.2, 1.3))):
        lf = B.extrude_outline('lf', [(0, 0), (0.07, 0.05), (0.17, 0.0), (0.07, -0.05)], 0.008, 'ceramic_leaf', axis='Z')
        B.move(lf, rot_deg=(-25, 0, math.degrees(a)), loc=(0.0, 0.0, z))
        leaves.append(lf)
    calyx = lat('cx', [(0.0, 1.42), (0.05, 1.42), (0.07, 1.5), (0.04, 1.56), (0.0, 1.56)], 'ceramic_leaf', seg=16, uv=None, sub=0)
    d = mk([base, ring, cap, fin, stem, calyx] + leaves, 'SM_RoseDome', angle=40)
    g = mk([gl, gl2], 'SM_RoseDome_glass', angle=180)
    objs = [d, g]
    petals = [(0.11, 0.1, 5), (0.15, 0.13, 6), (0.2, 0.15, 7), (0.26, 0.17, 7), (0.33, 0.16, 8)]
    for i, (R, h, lb) in enumerate(petals):
        p = petal_layer('p', R, h, lb, 0.012, 'velvet_rose' if i % 2 else 'velvet_wine')
        B.move(p, rot_deg=(0, 0, 23 * i), loc=(0, 0, 1.54 - 0.01 * i))
        pm = mk([p], 'SM_Rose_l%d' % i, angle=60, smooth=True)
        pivot(pm, (0, 0, 1.54))
        objs.append(pm)
    objs += sockets(petal=(0, 0, 1.7), top=(0, 0, 2.2))
    return objs, dict(max_tris=16000, closed=False, view=(1.0, -1.35, 0.5))


def build_candelabra():
    """五燭金燭台（落地）：車削主柱、曲線燭臂、蠟燭與五個火焰插槽 flame0..4。"""
    foot = lat('foot', [(0.0, 0.0), (0.3, 0.0, 'c'), (0.3, 0.03), (0.22, 0.07, 'c'), (0.1, 0.12), (0.06, 0.2), (0.08, 0.34, 'c'), (0.05, 0.4)], 'brass', seg=40, uv=None, sub=2,
              radial=lambda i, t, r, z: r * (1 + 0.04 * math.cos(t * 6)) if z < 0.12 else r)
    shaft = lat('shaft', [(0.05, 0.4), (0.06, 0.5), (0.04, 0.58), (0.075, 0.7), (0.04, 0.82), (0.06, 0.95), (0.04, 1.05), (0.07, 1.14), (0.0, 1.16)], 'brass', seg=24, uv=None, sub=2)
    parts = [foot, shaft]
    objs = []
    cand = []
    socks = {}
    for k in range(5):
        a = TAU * k / 5 + math.pi / 2
        ex, ey = math.cos(a) * 0.36, math.sin(a) * 0.36
        z = 1.16 if k == 0 else 1.0 + (0.0 if k % 2 else 0.1)
        if k == 0:
            ex, ey, z = 0.0, 0.0, 1.16
            parts.append(lat('cup', [(0.0, 1.16), (0.05, 1.16), (0.07, 1.22), (0.04, 1.22)], 'brass', seg=16, uv=None, sub=0))
            cand.append(cyl('wax', 0.032, 0.34, (0, 0, 1.22), 'wax', 16, uv=None))
            socks['flame0'] = (0, 0, 1.58)
            continue
        arm = tube('arm', [(0, 0, 0.9), (ex * 0.5, ey * 0.5, 0.86), (ex * 0.95, ey * 0.95, 0.94), (ex, ey, 1.08)], 0.016, 'brass', res=8)
        cup = lat('cup', [(0.0, 0.0), (0.04, 0.0), (0.06, 0.06), (0.04, 0.06)], 'brass', seg=16, uv=None, sub=0)
        B.move(cup, loc=(ex, ey, 1.06))
        parts += [arm, cup]
        h = 0.3 + 0.04 * (k % 2)
        cand.append(cyl('wax', 0.03, h, (ex, ey, 1.12), 'wax', 16, uv=None))
        socks['flame%d' % k] = (ex, ey, 1.12 + h + 0.04)
    wicks = [cyl('wick', 0.003, 0.03, (v[0], v[1], v[2] - 0.05), 'lacquer_black', 6, uv=None) for v in socks.values()]
    c = mk(parts, 'SM_Candelabra', angle=40)
    w = mk(cand + wicks, 'SM_Candelabra_wax', angle=40)
    return [c, w] + sockets(**socks), dict(max_tris=9000, closed=False, view=(1.0, -1.3, 0.6))


def build_gramophone():
    """留聲機（取代收音機）：木箱、轉盤＋唱片（SM_Radio_knob2 會轉）、曲柄（SM_Radio_knob1）、黃銅喇叭。"""
    W, D, H = 0.4, 0.4, 0.2
    box = rbox('box', (W, D, H), (0, 0, H / 2 + 0.03), 'walnut_dark' if False else 'oak_bleach', bev=0.025, seg=3, uv=0.5)
    foot = [cyl('ft', 0.02, 0.03, (sx * 0.17, sy * 0.17, 0.0), 'brass', 12, r2=0.014, uv=None) for sx in (-1, 1) for sy in (-1, 1)]
    top = rbox('top', (W + 0.02, D + 0.02, 0.012), (0, 0, H + 0.036), 'brass', bev=0.004, seg=1, uv=None)
    plat = cyl('plat', 0.165, 0.01, (0.0, 0.0, H + 0.045), 'lacquer_black', 40, uv=None)
    arm = tube('arm', [(0.17, 0.12, H + 0.06), (0.17, 0.0, H + 0.12), (0.0, -0.05, H + 0.1), (-0.06, -0.06, H + 0.07)], 0.007, 'brass', res=8)
    head = rbox('head', (0.04, 0.03, 0.02), (-0.07, -0.065, H + 0.065), 'brass', bev=0.006, seg=2, uv=None)
    # 喇叭：由小到大的喇叭花（車削）＋頸管
    horn = lat('horn', [(0.0, 0.0), (0.02, 0.0), (0.035, 0.12), (0.08, 0.26), (0.17, 0.38), (0.26, 0.46), (0.255, 0.465), (0.165, 0.395), (0.075, 0.275), (0.03, 0.13), (0.0, 0.01)], 'brass', seg=40, uv=None, sub=2,
               radial=lambda i, t, r, z: r * (1 + 0.06 * math.cos(t * 7) * (z / 0.46) ** 2))
    B.move(horn, rot_deg=(-62, 0, 0))
    B.move(horn, loc=(0.0, 0.1, H + 0.34))
    neck = tube('neck', [(0.17, 0.12, H + 0.06), (0.15, 0.16, H + 0.18), (0.0, 0.13, H + 0.27)], 0.016, 'brass', res=8)
    stand = rbox('stand', (0.06, 0.06, 0.22), (0.0, 0.2, 0.3), 'brass', bev=0.01, uv=None)
    g = mk([box, top, arm, head, horn, neck] + foot, 'SM_Radio', angle=40)
    rec = lat('rec', [(0.0, 0.0), (0.15, 0.0), (0.155, 0.003), (0.15, 0.006), (0.0, 0.006)], 'lacquer_black', seg=40, uv=None, sub=0)
    lab = lat('lab', [(0.0, 0.0065), (0.045, 0.0065), (0.045, 0.0075), (0.0, 0.0075)], 'lacquer_wine', seg=24, uv=None, sub=0)
    rm = mk([rec, lab], 'SM_Radio_knob2', angle=40)
    for v in rm.data.vertices:
        v.co.z += H + 0.05
    rm.data.update()
    pivot(rm, (0, 0, H + 0.05))
    crank = tube('cr', [(0.0, 0.0, 0.0), (0.05, 0.0, 0.0), (0.05, 0.0, -0.05)], 0.007, 'brass', res=6)
    kn = B.uvsphere('kn', 0.016, (0.05, 0, -0.05), 10, 8, 'lacquer_wine')
    ck = mk([crank, kn], 'SM_Radio_knob1', angle=40)
    B.move(ck, loc=(W / 2 + 0.01, 0.0, H / 2 + 0.03))
    pivot(ck, (W / 2 + 0.01, 0.0, H / 2 + 0.03))
    return [g, rm, ck] + sockets(speaker=(0.0, 0.18, H + 0.5)), dict(max_tris=9000, closed=False, view=(1.0, -1.3, 0.6))


def build_curtain():
    """一對絲絨窗簾（左右各一片，原點在上緣外角；SM_Curtain_L／R）＋金色簾桿、流蘇束帶。"""
    objs = []
    for side, nm in ((-1, 'L'), (1, 'R')):
        W, H, N, M = 0.95, 2.35, 28, 22
        g = B.grid('cu', W, H, N, M, 'velvet_wine', plane='XZ')
        B.move(g, loc=(side * W / 2 * 1.0, 0, -H))
        folds = 5
        B.deform(g, lambda v: (v.x, 0.05 * math.sin((v.x - side * W / 2) / W * folds * TAU) * (1.0 - 0.5 * (v.z + H) / H) * (1.0 if v.z < -0.05 else 0.2) + 0.015 * (v.z + H) / H, v.z + 0.02 * math.sin(v.x * 9) * (v.z + H) / H))
        sol = B.solidify(g, 0.012)
        B.apply(g)
        B.uv_box(g, 0.6)
        pm = mk([g], 'SM_Curtain_' + nm, angle=70)
        # 原點移到上緣、遠離窗中心那一側（開窗簾時往外收）
        pivot(pm, (side * W, 0, 0))
        objs.append(pm)
    rod = cyl('rod', 0.018, 2.1, (0, 0, 0), 'brass', 12, uv=None)
    B.move(rod, rot_deg=(0, 90, 0), loc=(0, 0, 0.05))
    fin = [B.uvsphere('fn', 0.04, (sx * 1.07, 0, 0.05), 12, 8, 'brass') for sx in (-1, 1)]
    ring = [B.lathe('rg', [(0.025, -0.012), (0.032, -0.012), (0.032, 0.012), (0.025, 0.012)], 16, 'brass', close=True) for _ in range(8)]
    for i, r in enumerate(ring):
        B.move(r, loc=(-0.9 + i * 0.257, 0, 0.05), rot_deg=(0, 90, 0))
    r = mk([rod] + fin + ring, 'SM_CurtainRod', angle=45)
    return objs + [r], dict(max_tris=12000, closed=False, view=(0.2, -2.8, 0.1))


ASSETS = dict(furn.ASSETS)
for _k in ('floor', 'rug'):      # 建築、地板、地毯改由 arch.py 產生（第二輪）
    ASSETS.pop(_k, None)
ASSETS.update({
    'radio': ('radio', build_gramophone), 'rosedome': ('rosedome', build_rosedome), 'candelabra': ('candelabra', build_candelabra), 'curtain': ('curtain', build_curtain),
})

if __name__ == '__main__':
    rc = 1 if B.run(ASSETS, OUT, sys.argv[1:]) else 0
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
    import quantize                      # 建完直接量化（檔案約剩一半），並把 report.json 的大小改成量化後的
    quantize.after_build(OUT)
    sys.exit(rc)
