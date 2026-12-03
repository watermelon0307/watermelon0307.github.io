"""深海夢遊 Ocean Dream · 三個新樓層（第三輪）＋娃娃屋剖面的簡化模型。
  閣樓   海底觀景閣樓：黃銅骨架的玻璃拱頂、兩端圓舷窗、望遠鏡、回憶照片牆、裝著瓶中信的航海箱、窗邊臥榻與書櫃、地板上的羅盤鑲嵌、垂掛的水母燈
  地下室 沉船寶物收藏室：船艙舷板與肋骨、三座發光的玻璃收藏櫃、裝滿金幣的寶箱、珍珠扭蛋機、潛水頭盔、船舵、錨、木桶與吊燈、通往花園的木梯
  花園   珊瑚花園：沙紋地面、珊瑚叢、搖曳的海帶、海葵、巨蚌與珍珠、珊瑚長椅、鸚鵡螺潮汐鐘、海螺寵物屋、海玻璃燈、通往地下室的艙口、房子的正面
跑法：$BPY tools/blender/space/ocean/levels.py [attic cellar garden link]，跑完再 python3 tools/blender/space/quantize.py ocean
家具的位置、朝向、桌面高度寫進 assets/models/space/ocean/levels.json（網頁端 os/space-lv-ocean.js 讀它，位置只在這裡改）。
座標：這支腳本裡「擺放位置」一律寫 three.js 的區域座標 (x, z)（z 朝鏡頭），P(x, z) 換成 Blender 的 (x, -z)。"""
import sys, os, math, random, json
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from levelkit import *
from mathutils import Vector

OUT = out_dir('ocean')
BRASS, BRASSD, COPPER, NAVY, PEARL, OAK, TEAK, GLASS, INLAY = 'brass', 'brass_det', 'copper', 'plaster_navy', 'ceramic_pearl', 'oak_bleach', 'darkWood_teak', 'clearGlass', 'pearl_inlay'
HULL, HULLD, SAND, ROCK, SOIL, PAPER = 'darkWood_hull', 'darkWood_teak', 'concrete_sand', 'concrete_rock', 'concrete_deep', 'ceramic_paper'
# 剖面簡化模型的顏色（和 os/space-lv-ocean.js 的材質表大致一樣）
PAL = {
    '*': '#8a96a8', 'plaster_navy': '#2a5590', 'ceramic_pearl': '#e6eef0', 'oak_bleach': '#e0d4bc', 'oak_honey': '#d6b07a', 'darkWood_teak': '#6a4a32', 'darkWood_hull': '#5a3a26',
    'brass': '#d9b46e', 'brass_det': '#d9b46e', 'copper': '#d08a5c', 'clearGlass': '#8fc7e0', 'opticalGlass': '#cfe6f6', 'pearl_inlay': '#f2f6ff', 'pearl': '#f4efe8', 'pearl_blue': '#cfe3ff', 'gold': '#f0c560', 'iron': '#3a3f48',
    'concrete_sand': '#dcc8a0', 'concrete_rock': '#7d776c', 'concrete_deep': '#55473a', 'ceramic_coral': '#ff7f73', 'ceramic_teal': '#2bb5ad',
    'ceramic_sun': '#ffc948', 'ceramic_lilac': '#b79ce8', 'ceramic_sand': '#e8d6ae', 'ceramic_blue': '#2e6fe4', 'ceramic_paper': '#f4eee0', 'velvet_teal': '#1b8a90', 'velvet_navy': '#24407a',
    'velvet_coral': '#f2766f', 'felt_sand': '#e5d5b0', 'felt_coral': '#ff8e84', 'leather_navy': '#22407a', 'leather_coral': '#ee6d62', 'lacquer_navy': '#0b2250',
    'kelp': '#3f8a52', 'kelp_dark': '#2a6a40', 'plastic_coral': '#ff8478', 'plastic_teal': '#27c2b8', 'frostedGlass_teal': '#4cc9d2', 'frostedGlass_jelly': '#ffc4ec', 'acrylic_jelly': '#ffd6f2',
    'ceramic_ph0': '#f2a07a', 'ceramic_ph1': '#5fb6d8', 'ceramic_ph2': '#f6c8d6', 'ceramic_ph3': '#8fd3b8', 'ceramic_ph4': '#3d6fb4',
    'emissive_warm': '#ffd9a0', 'emissive_aqua': '#8cefff', 'emissive_jelly': '#ff8fd6', 'emissive_anemone': '#ff9be0', 'emissive_sea': '#7fe9ff',
    '_skip': ('clearGlass', 'opticalGlass', 'frostedGlass_jelly', 'acrylic_jelly'),
}
PLACE = {}      # 層 → 家具 → { at:[x,z], ry, y?, top?, fp }
# 第四輪「有人住過」的擺設（../dress.py，經過 ../lvgen.py 的 dress_level）：海洋房的材質
OTH = {'wood': OAK, 'wood2': TEAK, 'metal': BRASS, 'fabric': ['velvet_teal', 'velvet_coral', 'velvet_navy'], 'covers': ['leather_navy', 'leather_coral', 'velvet_teal', 'felt_sand', 'lacquer_navy'],
       'glow': 'emissive_warm', 'frames': [BRASS, TEAK], 'glass': GLASS, 'pages': PAPER, 'd_leaf': ['kelp', 'kelp_dark'], 'd_jars': ['ceramic_coral', 'ceramic_teal', 'ceramic_sun', 'ceramic_blue'],
       'd_garland': ['ceramic_coral', 'ceramic_teal', 'ceramic_sun', 'ceramic_pearl'], 'd_posts': False, 'a_roofkind': 'vault', 'a_rh': 3.2,
       'a_door_y': -1.6, 'a_wins': [(1, 0.9, 0.8), (-1, 0.0, 0.8)]}


def dress(level, fu, blocks=()):
    """借 lvgen 的 dress_level：把它的 TH／PLACE 換成海洋房的。"""
    import lvgen
    lvgen.G['room'], lvgen.G['TH'], lvgen.G['PLACE'] = 'ocean', OTH, PLACE
    return lvgen.dress_level(level, fu, {}, blocks)


def P(x, z, h=0.0):
    """three.js 區域座標 (x, z) → Blender (x, -z, h)。"""
    return (x, -z, h)


def fpath(name):
    return os.path.join(OUT, name + '.glb')


def export_furn(level, key, objs, at, ry=0.0, top=None, fp=(0.8, 0.8), y=None):
    """家具：在原點建好 → 匯出 lv_<層>_<鍵>.glb → 搬到擺放的位置（給簡化模型用）。at＝three.js 區域座標 (x, z)、ry＝繞鉛直軸（兩邊同一個角度）。"""
    objs = [o for o in objs if o is not None]
    info = B.export_glb(fpath('lv_%s_%s' % (level, key)), objs)
    print('  ▶ lv_%s_%s %6d tris %6.1f KB 材質=%s' % (level, key, info['tris'], info['kb'], info['materials']))
    bpy.context.view_layer.update()
    for o in objs:
        B.apply_transform(o)                          # 轉軸（pivot）的位置先烘進頂點，再整件搬過去
        B.move(o, rot_deg=(0, 0, math.degrees(ry)), loc=(at[0], -at[1], y or 0.0))
    rec = {'at': [round(at[0], 3), round(at[1], 3)], 'ry': round(ry, 4), 'fp': [round(fp[0], 2), round(fp[1], 2)]}
    if top is not None:
        rec['top'] = round(top, 3)
    if y:
        rec['y'] = round(y, 3)
    PLACE.setdefault(level, {})[key] = rec
    return objs


def rivets(x0, x1, y, z, step, mat=BRASS, r=0.014, axis='X'):
    ps = []
    n = max(1, int(abs(x1 - x0) / step))
    for i in range(n + 1):
        t = x0 + (x1 - x0) * i / n
        p = (t, y, z) if axis == 'X' else (y, t, z)
        ps.append(B.uvsphere('rv', r, p, 6, 3, mat))
    return ps


def porthole_ring(cx, cz, r, y, mat=BRASS, glass=GLASS, bolts=True):
    """圓舷窗（在 XZ 平面、朝 -Y）：厚黃銅框＋一圈螺栓＋玻璃。"""
    ring = ring3d('pr', [(r - 0.02, -0.06), (r + 0.1, -0.06), (r + 0.13, -0.03), (r + 0.13, 0.03), (r + 0.1, 0.06), (r - 0.02, 0.06)], 40, mat)
    B.move(ring, rot_deg=(90, 0, 0), loc=(cx, y, cz))
    ps = [ring]
    if bolts:
        nb = max(8, int(r * 16))
        for k in range(nb):
            a = TAU * k / nb
            ps.append(B.uvsphere('bolt', 0.022, (cx + math.cos(a) * (r + 0.065), y - 0.065, cz + math.sin(a) * (r + 0.065)), 6, 4, mat))
    if glass:
        g = cyl('pg', r, 0.012, (0, 0, 0), glass, 36, uv=None)
        B.move(g, rot_deg=(90, 0, 0), loc=(cx, y + 0.006, cz))
        ps.append(g)
    return ps


def on_sphere(name, r, p, mat, squash=0.35, seg=10):
    """球面上的一小塊（地球儀的陸地、沙上的貝殼）：先在原點壓扁，再轉到 p 的法線方向、搬到 p。"""
    s = B.uvsphere(name, r, (0, 0, 0), seg, max(5, seg // 2), mat)
    s.scale = (1.0, 1.0, squash)
    B.apply_transform(s)
    q = Vector((0, 0, 1)).rotation_difference(Vector(p).normalized())
    s.rotation_mode = 'QUATERNION'
    s.rotation_quaternion = q
    s.location = p
    bpy.context.view_layer.update()
    B.apply_transform(s)
    return s


# ═════════════════════════ 閣樓：海底觀景閣樓 ═════════════════════════
VR, VK, VH = 3.0, 0.9, 2.3          # 拱頂：半寬（Blender y）、膝牆高、拱高（拱頂在 z = VK + VH）


def arc_pts(side, x, n=14, inset=0.0):
    """拱頂的剖面線（side=+1 後半、-1 前半）：從膝牆頂 (y=±VR) 到拱頂 (y=0)。"""
    return [(x, side * (VR - inset) * math.cos(math.pi / 2 * i / n), VK + (VH - inset) * math.sin(math.pi / 2 * i / n)) for i in range(n + 1)]


def vault_half(side):
    """半邊拱頂：黃銅肋（九道）＋三道檁條＋整片弧形玻璃（材質 brass_det：牆降下時整片藏起來）。"""
    ps = []
    xs = [-3.7 + i * (7.4 / 8) for i in range(9)]
    for x in xs:
        ps.append(tube('rib', arc_pts(side, x, 14), 0.034, BRASSD, res=4, bres=2, kind='POLY'))
        for p in arc_pts(side, x, 4)[1:-1]:
            ps.append(B.uvsphere('rv', 0.028, p, 8, 4, BRASSD))
    for k in (0.3, 0.6, 0.86):
        a = math.pi / 2 * k
        y, z = side * VR * math.cos(a), VK + VH * math.sin(a)
        ps.append(tube('purlin', [(-3.7, y, z), (3.7, y, z)], 0.02, BRASSD, res=2, bres=1, kind='POLY'))
    n, verts, faces = 18, [], []
    for i in range(n + 1):
        a = math.pi / 2 * i / n
        y, z = side * (VR - 0.012) * math.cos(a), VK + (VH - 0.012) * math.sin(a)
        verts += [(-3.7, y, z), (3.7, y, z)]
    for i in range(n):
        a = 2 * i
        faces.append((a, a + 1, a + 3, a + 2) if side > 0 else (a, a + 2, a + 3, a + 1))
    g = B.mesh_obj('vglass', verts, faces, GLASS)
    B.solidify(g, 0.012)
    B.apply(g)
    ps.append(g)
    return ps


def knee_wall(side):
    """膝牆（Blender y=±3.12）：深藍牆＋珍珠白壓頂＋柚木踢腳＋黃銅腰線與兩排鉚釘。"""
    y, s = side * 3.12, side
    ps = [bx('knee', 7.88, 0.24, VK, 0, y, VK / 2, NAVY, bev=0.01, uv=0.9)]
    ps.append(bx('cap', 7.94, 0.34, 0.07, 0, y - s * 0.02, VK + 0.035, PEARL, bev=0.012, uv=None))
    ps.append(bx('base', 7.88, 0.05, 0.12, 0, y - s * 0.14, 0.06, TEAK, bev=0.008, uv=0.9))
    ps.append(bx('strip', 7.86, 0.02, 0.05, 0, y - s * 0.125, 0.55, BRASS, bev=0.004, uv=None))
    ps += rivets(-3.7, 3.7, y - s * 0.13, 0.75, 0.462, r=0.016)
    ps += rivets(-3.7, 3.7, y - s * 0.13, 0.32, 0.462, r=0.016)
    return ps


def gable(side, door=False):
    """兩端的山牆（x=±3.82）：半橢圓的牆＋大圓舷窗（右側另有通往外面螺旋梯的艙門開口）。
    在牆面座標建（x 沿牆、從屋裡看往右；-Y 是屋裡那一面），最後轉到 YZ 平面：右牆的 x＝three.js 的 z，左牆的 x＝-z。"""
    out = [(-3.27, 0.0), (3.27, 0.0), (3.27, VK)]
    for i in range(1, 24):
        a = math.pi * i / 24
        out.append((3.27 * math.cos(a), VK + (VH + 0.08) * math.sin(a)))
    out.append((-3.27, VK))
    pc = -0.9 if door else 0.0
    cuts = [ellipse(0.78, 0.78, 40, pc, 1.95)]
    if door:
        cuts.append(rrect(1.6, 0.92, 0.02, 2.05, r=0.4))
    body = poly_wall(out, NAVY, cuts=cuts, uv=0.9)
    ps = [body]
    ps += porthole_ring(pc, 1.95, 0.78, -0.13)
    ps.append(bx('gcap', 6.6, 0.3, 0.06, 0, -0.03, VK + 0.03, PEARL, bev=0.01, uv=None))
    ps.append(bx('gbase', 6.5, 0.05, 0.12, 0, -0.14, 0.06, TEAK, bev=0.008, uv=0.9))
    if door:
        fr = B.molding('dfr', rrect(1.6, 0.92, 0.02, 2.05, r=0.4), [(-0.06, -0.05), (0.06, -0.05), (0.06, 0.05), (-0.06, 0.05)], z=0.0, material=BRASS, closed=True)
        B.move(fr, rot_deg=(90, 0, 0), loc=(0, -0.12, 0))
        ps.append(fr)
    o = mk(ps, 'gable')
    B.move(o, rot_deg=(0, 0, -90 * side), loc=(side * 3.82, 0, 0))
    return o


def compass_inlay():
    ps = [ring3d('cr', [(1.05, 0.0), (1.12, 0.0), (1.12, 0.006), (1.05, 0.006)], 64, BRASS), ring3d('cr2', [(0.9, 0.0), (1.05, 0.0), (1.05, 0.004), (0.9, 0.004)], 64, INLAY)]
    for k in range(8):
        a = TAU * k / 8
        L = 0.98 if k % 2 == 0 else 0.6
        w = 0.13 if k % 2 == 0 else 0.09
        verts = [(0, 0, 0.007), (math.cos(a) * L, math.sin(a) * L, 0.007), (math.cos(a + 0.5) * w, math.sin(a + 0.5) * w, 0.007), (math.cos(a - 0.5) * w, math.sin(a - 0.5) * w, 0.007)]
        ps.append(B.mesh_obj('pt', verts, [(0, 3, 1), (0, 1, 2)], INLAY if k % 2 == 0 else BRASS))
    ps.append(cyl('hub', 0.08, 0.01, (0, 0, 0), BRASS, 24, uv=None))
    return ps


def build_attic():
    reset()
    objs = []
    fl = planks('pl', -3.7, 3.7, -3.0, 3.0, OAK, w=0.2, th=0.06, z=0.0, along='X', jitter=True, mats=[OAK, OAK, 'oak_honey'])
    fl += compass_inlay()
    fl.append(bx('edge', 7.94, 6.54, 0.24, 0, 0, -0.18, TEAK, bev=0.02, uv=0.9))
    objs.append(mk(fl, 'G_floor'))
    ridge = tube('ridge', [(-3.82, 0, VK + VH + 0.02), (3.82, 0, VK + VH + 0.02)], 0.05, BRASSD, res=2, kind='POLY')
    objs.append(wall_node(knee_wall(+1) + vault_half(+1) + [ridge], 'W_back', 0, 3.12))
    objs.append(wall_node(knee_wall(-1) + vault_half(-1), 'W_front', 0, -3.12))
    objs.append(wall_node([gable(-1)], 'W_left', -3.82, 0))
    objs.append(wall_node([gable(+1, door=True)], 'W_right', 3.82, 0))
    info = B.export_glb(fpath('lv_attic'), objs)
    print('▶ lv_attic %6d tris %6.1f KB' % (info['tris'], info['kb']))

    furn = []
    # 1. 望遠鏡（三腳架＋黃銅鏡筒；鏡筒 scope 繞腳架頂轉）
    ps = []
    for k in range(3):
        a = TAU * k / 3 + 0.4
        ps.append(tube('leg', [(math.cos(a) * 0.42, math.sin(a) * 0.42, 0.0), (0, 0, 1.08)], 0.022, TEAK, res=2, kind='POLY'))
        ps.append(cyl('foot', 0.032, 0.03, (math.cos(a) * 0.42, math.sin(a) * 0.42, 0), BRASS, 10, uv=None))
    ps.append(cyl('head', 0.07, 0.12, (0, 0, 1.04), BRASS, 18, uv=None))
    base = mk(ps, 'tripod')
    tubep = [lat('tube', [(0.0, -0.45), (0.06, -0.45), (0.065, -0.4), (0.06, -0.38), (0.075, 0.1), (0.085, 0.42), (0.1, 0.47), (0.1, 0.62), (0.0, 0.62)], BRASS, 28, sub=0)]
    tubep.append(ring3d('band', [(0.078, 0.18), (0.09, 0.18), (0.09, 0.24), (0.078, 0.24)], 28, COPPER))
    tubep.append(ring3d('band2', [(0.07, -0.2), (0.08, -0.2), (0.08, -0.16), (0.07, -0.16)], 28, COPPER))
    tubep.append(cyl('lens', 0.092, 0.01, (0, 0, 0.62), 'opticalGlass', 28, uv=None))
    tubep.append(cyl('eye', 0.03, 0.1, (0, 0, -0.55), BRASS, 12, uv=None))
    tb = mk(tubep, 'scope')
    B.move(tb, rot_deg=(-58, 0, 25), loc=(0, 0, 1.16))
    pivot(tb, (0, 0, 1.16))
    furn += export_furn('attic', 'scope', [base, tb], (-2.6, -0.15), 0.6, fp=(0.9, 0.9))
    # 2. 回憶照片牆（黃銅框的布面板＋相框＋拍立得＋一串小燈）
    ps = []
    W, Hh, z0 = 2.2, 1.2, 0.5
    for sx in (-1, 1):
        ps.append(cyl('post', 0.03, z0 + Hh + 0.12, (sx * (W / 2 + 0.03), 0, 0), BRASS, 12, uv=None))
        ps.append(bx('foot', 0.08, 0.5, 0.04, sx * (W / 2 + 0.03), 0, 0.02, BRASS, bev=0.01, uv=None))
    ps.append(bx('board', W, 0.04, Hh, 0, 0, z0 + Hh / 2, 'felt_sand', bev=0.01, uv=0.8))
    fr = B.molding('bfr', [(-W / 2, z0), (W / 2, z0), (W / 2, z0 + Hh), (-W / 2, z0 + Hh)], [(-0.035, -0.03), (0.035, -0.03), (0.035, 0.03), (-0.035, 0.03)], material=BRASS, closed=True)
    B.move(fr, rot_deg=(90, 0, 0))
    ps.append(fr)
    spots = [(-0.78, 1.38, 0.42, 0.32), (-0.25, 1.44, 0.3, 0.38), (0.3, 1.36, 0.46, 0.34), (0.8, 1.44, 0.3, 0.3), (-0.6, 0.9, 0.36, 0.3), (0.02, 0.86, 0.32, 0.4), (0.58, 0.92, 0.4, 0.3)]
    for i, (x, z, w, h) in enumerate(spots):
        fm = [BRASS, TEAK, PEARL, 'lacquer_navy'][i % 4]
        ps.append(frame_pic('ph%d' % i, x, -0.035, z, w, h, fm, 'ceramic_ph%d' % (i % 5), depth=0.03, border=0.03))
    rnd = random.Random(11)
    for i in range(6):   # 拍立得：白邊照片，用銅釘釘著
        x = -0.92 + i * 0.37 + rnd.uniform(-0.04, 0.04)
        z = 0.62 + rnd.uniform(-0.02, 0.04)
        o = mk([bx('pol', 0.16, 0.006, 0.19, 0, 0, 0, PAPER, bev=0.001, uv=None), bx('polp', 0.13, 0.004, 0.13, 0, -0.005, 0.015, 'ceramic_ph%d' % ((i + 2) % 5), bev=0.001, uv=None),
                B.uvsphere('pin', 0.012, (0, -0.01, 0.085), 6, 4, COPPER)], 'pol')
        B.move(o, rot_deg=(0, rnd.uniform(-9, 9), 0), loc=(x, -0.03, z))
        ps.append(o)
    line = sag((-W / 2, -0.06, z0 + Hh + 0.06), (W / 2, -0.06, z0 + Hh + 0.06), 0.16, 12)
    ps += stringlights('sl', line, 'iron', 'emissive_warm', every=0.22, r=0.02)
    furn += export_furn('attic', 'photos', [mk(ps, 'photowall')], (-0.55, -2.45), 0.0, fp=(2.4, 0.5))
    # 3. 航海箱：瓶中信與信件（蓋子會打開）
    fill = [bottle('b%d' % i, -0.25 + i * 0.16, 0.02 * (i % 2), 0.38, 0.26, 'frostedGlass_teal', inner=PAPER, lie=True, rot=10 * i) for i in range(3)]
    fill += [bx('lt%d' % i, 0.22, 0.15, 0.012, 0.22 + 0.02 * i, -0.04 + 0.02 * i, 0.395 + 0.012 * i, PAPER, bev=0.002, uv=None) for i in range(3)]
    fill.append(bx('ribbon', 0.24, 0.03, 0.04, 0.24, -0.02, 0.43, 'velvet_coral', bev=0.004, uv=None))
    body, lid = chest('trunk', 'leather_navy', BRASS, BRASS, w=0.92, d=0.56, h=0.42, lid_h=0.18, inner='velvet_teal', fill=fill)
    furn += export_furn('attic', 'trunk', [body, lid], (0.95, 1.95), -0.2, fp=(1.0, 0.7))
    # 4. 窗邊臥榻（右側山牆的圓窗下）＋抱枕
    ps = [bx('seatbase', 1.2, 2.3, 0.42, 0, 0, 0.21, TEAK, bev=0.02, uv=0.8), bx('seatkick', 1.22, 2.32, 0.08, 0, 0, 0.04, BRASS, bev=0.01, uv=None)]
    ps.append(cushion('mat', 0, 0, 0.42, 1.14, 2.22, 0.16, 'velvet_navy'))
    ps.append(cushion('back', 0.46, 0, 0.56, 0.22, 2.1, 0.5, 'velvet_teal', puff=0.25))
    for i, (y, c, r) in enumerate([(-0.65, 'velvet_coral', -14), (0.1, 'felt_sand', 6), (0.72, 'velvet_coral', 12)]):
        ps.append(cushion('pil%d' % i, 0.25, y, 0.56, 0.16, 0.42, 0.36, c, rot=r, puff=0.5))
    furn += export_furn('attic', 'seat', [mk(ps, 'daybed')], (3.0, -0.6), 0.0, top=0.58, fp=(1.25, 2.35))
    # 5. 書櫃（一起看書）
    ps = [bx('case', 1.1, 0.36, 1.5, 0, 0, 0.75, TEAK, bev=0.012, uv=0.8)]
    ps.append(bx('back', 1.02, 0.02, 1.42, 0, 0.16, 0.75, NAVY, bev=0.002, uv=0.8))
    for z in (0.06, 0.52, 0.98, 1.44):
        ps.append(bx('sh', 1.04, 0.32, 0.03, 0, -0.01, z, OAK, bev=0.004, uv=0.8))
    covers = ['leather_navy', 'leather_coral', 'velvet_teal', 'ceramic_sun', PAPER, 'ceramic_blue']
    for i, z in enumerate((0.08, 0.54, 1.0)):
        ps += shelf_books('bk%d' % i, -0.5, 0.5 if i != 1 else 0.15, -0.01, z, covers, seed=i + 3)
    ps.append(B.uvsphere('shell', 0.07, (0.32, -0.02, 0.6), 12, 8, 'ceramic_coral'))
    ps.append(bottle('ship', 0.3, -0.02, 1.0, 0.24, 'frostedGlass_teal', inner=None, lie=True))
    ps.append(bx('crown', 1.16, 0.4, 0.06, 0, 0, 1.53, BRASS, bev=0.01, uv=None))
    furn += export_furn('attic', 'books', [mk(ps, 'bookcase')], (2.7, -2.55), 0.0, fp=(1.15, 0.45))
    # 6. 海圖地球儀（球 globe_ball 會轉）
    ps = [lat('gfoot', [(0.0, 0), (0.22, 0), (0.24, 0.03), (0.1, 0.08), (0.05, 0.5), (0.08, 0.55), (0.0, 0.56)], TEAK, 24, sub=1)]
    mer = ring3d('mer', [(0.33, -0.012), (0.35, -0.012), (0.35, 0.012), (0.33, 0.012)], 40, BRASS)
    B.move(mer, rot_deg=(90, 0, 0), loc=(0, 0, 0.9))
    ps.append(mer)
    stand = mk(ps, 'globe_stand')
    gl = [B.uvsphere('globe_sea', 0.31, (0, 0, 0), 32, 18, 'ceramic_blue')]
    rnd = random.Random(4)
    for i in range(10):
        th, ph = rnd.uniform(0, TAU), rnd.uniform(0.6, 2.5)
        p = (0.3 * math.sin(ph) * math.cos(th), 0.3 * math.sin(ph) * math.sin(th), 0.3 * math.cos(ph))
        gl.append(on_sphere('land', 0.07 + rnd.random() * 0.06, p, 'ceramic_sand'))
    globe = mk(gl, 'globe_ball')
    B.move(globe, rot_deg=(23, 0, 0), loc=(0, 0, 0.9))
    pivot(globe, (0, 0, 0.9))
    furn += export_furn('attic', 'globe', [stand, globe], (-1.55, 1.5), 0.0, fp=(0.6, 0.6))
    # 7. 水母燈（從拱頂垂下來，發光）
    ps = [lat('bell', [(0.0, 0.0), (0.2, 0.0), (0.24, 0.06), (0.2, 0.16), (0.1, 0.22), (0.0, 0.23)], 'frostedGlass_jelly', 28, sub=2)]
    ps.append(B.uvsphere('core', 0.07, (0, 0, 0.08), 12, 8, 'emissive_jelly'))
    for k in range(7):
        a = TAU * k / 7
        pts = [(0.14 * math.cos(a), 0.14 * math.sin(a), 0.0)] + [(0.14 * math.cos(a) + 0.04 * math.sin(i + a), 0.14 * math.sin(a) + 0.03 * math.cos(i * 1.3), -0.12 * i) for i in range(1, 6)]
        ps.append(tube('tent', pts, 0.008, 'acrylic_jelly', res=4, bres=1))
    ps.append(cyl('cord', 0.005, 1.0, (0, 0, 0.23), 'iron', 6, uv=None))
    furn += export_furn('attic', 'jelly', [mk(ps, 'jellylamp')], (0.0, 0.0), 0.0, fp=(0.5, 0.5), y=1.95)
    # 8. 小邊几（臥榻前面，可以放東西）＋提燈
    ps = [cyl('st', 0.26, 0.03, (0, 0, 0.55), PEARL, 32, uv=None), cyl('stleg', 0.035, 0.53, (0, 0, 0.02), BRASS, 12, uv=None), cyl('stfoot', 0.2, 0.025, (0, 0, 0), BRASS, 24, uv=None)]
    ps.append(lantern('lamp', 0.05, 0.0, 0.58, BRASS, glass=GLASS, glow='emissive_warm', s=0.8))
    furn += export_furn('attic', 'side', [mk(ps, 'sidetable')], (2.05, 0.95), 0.0, top=0.58, fp=(0.55, 0.55))
    # 9. 艙門（右側山牆的開口；網頁端跟著右牆一起降低）：門框是牆的一部分，這裡是門片
    ps = [B.extrude_outline('leaf', rrect(0.0, 0.86, 0.04, 2.0, r=0.37), 0.06, NAVY)]
    ps += porthole_ring(0.0, 1.45, 0.16, -0.04, bolts=False)
    ps += rivets(-0.33, 0.33, -0.035, 0.3, 0.13)
    knob = cyl('knob', 0.035, 0.05, (0, 0, 0), BRASS, 14, uv=None)
    B.move(knob, rot_deg=(90, 0, 0), loc=(0.3, -0.03, 1.05))
    ps.append(knob)
    leaf = mk(ps, 'door')
    B.move(leaf, rot_deg=(0, 0, 90))          # 門面朝 -X（屋裡），門的寬度沿 Blender y
    pivot(leaf, (0, -0.43, 0))                # 鉸鏈在門的一側
    furn += export_furn('attic', 'door', [leaf], (3.82, 1.6), 0.0, fp=(0.4, 1.0))
    objs += dress('attic', furn)
    info = B.export_glb(fpath('lv_attic'), objs)
    print('▶ lv_attic（含擺設） %6d tris %6.1f KB' % (info['tris'], info['kb']))
    proxy(fpath('px_attic'), objs + furn, PAL, offset=LAYOUT['attic'], ratio=0.5, drop=('W_front', 'W_front_d', 'W_left_d'), squash=('W_left',), target=8000)


# ═════════════════════════ 地下室：沉船寶物收藏室 ═════════════════════════
CW, CD, CH = 3.85, 3.0, 3.0   # 半寬（x）、半深（Blender y）、高


def hull_wall(axis, sign):
    """船艙的牆：內側是一片片舷板、外側是土層（剖面圖裡露出來）、頂上一根壓頂樑。"""
    ps = []
    th = 0.26
    lay = [(0.5, ROCK), (1.6, SOIL), (2.6, ROCK), (CH, SAND)]
    if axis == 'Y':
        y = sign * (CD + th / 2)
        L = 2 * CW + 2 * th
        for i in range(int(CH / 0.24)):
            ps.append(bx('plank', L - 0.02, 0.05, 0.22, 0, y - sign * (th / 2 - 0.03), 0.12 + i * 0.24, HULL if i % 3 else HULLD, bev=0.008, uv=0.9))
        a, b = y - sign * (th / 2 - 0.06), y + sign * th / 2
        ps += strata('soil', -L / 2, L / 2, min(a, b), max(a, b), 0.0, CH - 0.1, lay, seed=3 + sign, face='-y' if sign < 0 else '+y')
        ps.append(bx('cap', L + 0.04, th + 0.06, 0.12, 0, y, CH - 0.04, HULLD, bev=0.012, uv=0.9))
    else:
        x = sign * (CW + th / 2)
        L = 2 * CD
        for i in range(int(CH / 0.24)):
            ps.append(bx('plank', 0.05, L - 0.02, 0.22, x - sign * (th / 2 - 0.03), 0, 0.12 + i * 0.24, HULL if i % 3 else HULLD, bev=0.008, uv=0.9))
        a, b = x - sign * (th / 2 - 0.06), x + sign * th / 2
        ps += strata('soil', min(a, b), max(a, b), -L / 2, L / 2, 0.0, CH - 0.1, lay, seed=5 + sign, face='-x' if sign < 0 else '+x')
        ps.append(bx('cap', th + 0.06, L, 0.12, x, 0, CH - 0.04, HULLD, bev=0.012, uv=0.9))
    return ps


def rib_y(x, y0, side):
    """一道彎曲的船肋（沿後牆從地板往上、頂端往屋裡彎）。"""
    return tube('rib', [(x, y0, 0.0), (x, y0 - side * 0.02, 1.2), (x, y0 - side * 0.12, 2.2), (x, y0 - side * 0.42, 2.85)], 0.07, HULLD, res=4, bres=2)


def build_cellar():
    reset()
    objs = []
    fl = [bx('sand', 2 * CW + 0.5, 2 * CD + 0.5, 0.12, 0, 0, -0.06, SAND, bev=0.01, uv=1.1)]
    fl += planks('deck', -2.4, 2.6, -1.4, 1.1, OAK, w=0.22, th=0.04, z=0.035, along='X', jitter=True, mats=[OAK, TEAK])
    fl += strata('base', -CW - 0.26, CW + 0.26, -CD - 0.26, CD + 0.26, -1.0, -0.12, [(-0.7, ROCK), (-0.35, SOIL), (-0.12, SAND)], seed=9)
    rnd = random.Random(21)
    for i in range(18):
        x, y = rnd.uniform(-3.4, 3.4), rnd.uniform(-2.6, 2.6)
        if -2.5 < x < 2.7 and -1.5 < y < 1.2:
            continue
        fl.append(rock('rk', x, y, 0.0, rnd.uniform(0.05, 0.12), ROCK, seed=i, seg=9))
    objs.append(mk(fl, 'G_floor'))
    wb = hull_wall('Y', +1) + [rib_y(x, CD - 0.03, +1) for x in (-3.2, -2.2, -1.2, -0.2, 0.8, 1.8, 2.8)]
    wr = hull_wall('X', +1)
    for y in (-2.2, -1.1, 0.0, 1.1, 2.2):
        wr.append(tube('rib', [(CW - 0.03, y, 0.0), (CW - 0.05, y, 1.2), (CW - 0.15, y, 2.2), (CW - 0.45, y, 2.85)], 0.07, HULLD, res=4, bres=2))
    objs += [wall_node(wb, 'W_back', 0, CD), wall_node(hull_wall('Y', -1), 'W_front', 0, -CD), wall_node(hull_wall('X', -1), 'W_left', -CW, 0), wall_node(wr, 'W_right', CW, 0)]
    bm = [bx('beam', 2 * CW + 0.5, 0.18, 0.2, 0, y, CH - 0.1, HULLD, bev=0.015, uv=0.9) for y in (0.4, 2.2)]
    for y in (0.4, 2.2):
        bm += [bx('bolt', 0.06, 0.2, 0.06, x, y, CH - 0.1, 'iron', bev=0.01, uv=None) for x in (-2.8, -0.9, 0.9, 2.8)]
    objs.append(mk(bm, 'G_beams'))
    info = B.export_glb(fpath('lv_cellar'), objs)
    print('▶ lv_cellar %6d tris %6.1f KB' % (info['tris'], info['kb']))

    furn = []
    # 1–3. 發光的玻璃收藏櫃（網頁端把解鎖的收藏品擺進去）
    for i, x in enumerate((-1.45, 0.0, 1.45)):
        body, door = vitrine('vit%d' % i, BRASS, GLASS, HULLD, PEARL, w=0.86, d=0.56, h=1.85, plinth=0.5, light='emissive_aqua')
        furn += export_furn('cellar', 'vit%d' % i, [body, door], (x, -2.35), 0.0, fp=(0.95, 0.65))
    # 4. 寶箱（金幣、寶石；蓋子會開）
    coins = []
    rnd = random.Random(5)
    for i in range(22):
        coins.append(cyl('coin', 0.04, 0.008, (rnd.uniform(-0.32, 0.32), rnd.uniform(-0.17, 0.17), 0.41 + rnd.uniform(0, 0.05)), 'gold', 14, uv=None))
    coins.append(rock('pile', 0, 0, 0.3, 0.3, 'gold', seed=2, squash=0.28, lump=0.1))
    coins.append(B.uvsphere('gem', 0.05, (0.12, -0.05, 0.47), 10, 6, 'ceramic_coral'))
    coins.append(B.uvsphere('gem2', 0.04, (-0.15, 0.06, 0.46), 10, 6, 'ceramic_teal'))
    body, lid = chest('treasure', HULLD, BRASS, 'gold', w=0.95, d=0.58, h=0.44, lid_h=0.2, inner='velvet_coral', fill=coins)
    furn += export_furn('cellar', 'chest', [body, lid], (-0.55, 0.55), 0.25, fp=(1.05, 0.75))
    # 5. 珍珠扭蛋機（深藍底座＋玻璃球＋珍珠膠囊＋轉鈕 gacha_knob）
    ps = [lat('gbase', [(0.0, 0), (0.3, 0), (0.32, 0.05), (0.26, 0.1), (0.24, 0.7), (0.28, 0.75), (0.0, 0.76)], 'lacquer_navy', 32, sub=1)]
    ps.append(ring3d('gband', [(0.245, 0.3), (0.26, 0.3), (0.26, 0.36), (0.245, 0.36)], 32, BRASS))
    ps.append(bx('chute', 0.16, 0.1, 0.14, 0, -0.24, 0.18, BRASS, bev=0.02, uv=None))
    ps.append(lat('gtop', [(0.0, 1.45), (0.12, 1.45), (0.09, 1.52), (0.0, 1.55)], BRASS, 24, sub=0))
    ps.append(B.uvsphere('gglass', 0.36, (0, 0, 1.1), 32, 18, GLASS))
    rnd = random.Random(8)
    for i in range(22):
        a, r, z = rnd.uniform(0, TAU), rnd.uniform(0, 0.26), rnd.uniform(0.82, 1.05)
        ps.append(B.uvsphere('cap', 0.06, (r * math.cos(a), r * math.sin(a), z), 12, 8, ['pearl', 'pearl_blue', 'ceramic_coral', 'ceramic_sun'][i % 4]))
    knob = mk([cyl('knobd', 0.08, 0.04, (0, 0, 0), BRASS, 20, uv=None), bx('knobh', 0.12, 0.03, 0.03, 0, 0, 0.05, BRASS, bev=0.008, uv=None)], 'gacha_knob')
    B.move(knob, rot_deg=(90, 0, 0), loc=(0, -0.25, 0.5))
    pivot(knob, (0, -0.25, 0.5))
    furn += export_furn('cellar', 'gacha', [mk(ps, 'gacha'), knob], (2.35, 0.85), -0.45, fp=(0.7, 0.7))
    # 6. 潛水頭盔（放在木箱上）
    ps = [crate('cr', 0, 0, 0, 0.62, 0.62, 0.55, OAK, edge=HULLD)]
    ps.append(lat('helm', [(0.0, 0.55), (0.3, 0.55), (0.33, 0.6), (0.3, 0.64), (0.27, 0.66), (0.26, 0.8), (0.27, 0.95), (0.2, 1.1), (0.08, 1.16), (0.0, 1.17)], COPPER, 32, sub=2))
    for a, rr in ((0.0, 0.11), (math.pi / 2, 0.07), (-math.pi / 2, 0.07)):
        for o in porthole_ring(0, 0, rr, 0, bolts=False):
            B.move(o, rot_deg=(0, 0, math.degrees(a)), loc=(math.sin(a) * 0.27, -math.cos(a) * 0.27, 0.88))
            ps.append(o)
    furn += export_furn('cellar', 'helmet', [mk(ps, 'helmet')], (2.85, -0.75), -0.4, fp=(0.7, 0.7))
    # 7. 船舵（掛在右牆，ship_wheel 會轉）
    ps = [ring3d('wr', [(0.42, -0.03), (0.48, -0.03), (0.48, 0.03), (0.42, 0.03)], 40, TEAK), cyl('hub', 0.09, 0.1, (0, 0, -0.05), BRASS, 20, uv=None)]
    for k in range(8):
        a = TAU * k / 8
        ps.append(tube('sp', [(0.08 * math.cos(a), 0.08 * math.sin(a), 0), (0.66 * math.cos(a), 0.66 * math.sin(a), 0)], 0.02, TEAK, res=2, kind='POLY'))
        h = lat('hdl', [(0.0, 0), (0.028, 0), (0.035, 0.06), (0.024, 0.13), (0.0, 0.14)], TEAK, 12, sub=1)
        B.move(h, rot_deg=(0, 90, math.degrees(a)), loc=(0.52 * math.cos(a), 0.52 * math.sin(a), 0))
        ps.append(h)
    wh = mk(ps, 'ship_wheel')
    B.move(wh, rot_deg=(0, 90, 0), loc=(0, 0, 1.6))
    pivot(wh, (0, 0, 1.6))
    axle = cyl('axle', 0.03, 0.2, (0, 0, 0), 'iron', 10, uv=None)
    B.move(axle, rot_deg=(0, 90, 0), loc=(0.0, 0, 1.6))
    mount = mk([bx('mnt', 0.16, 0.2, 0.3, 0.12, 0, 1.6, HULLD, bev=0.01, uv=0.8), axle], 'wheel_mount')
    furn += export_furn('cellar', 'wheel', [mount, wh], (3.6, 0.35), 0.0, fp=(0.3, 1.4))
    # 8. 錨（靠在右後角）
    ps = [cyl('shank', 0.05, 1.5, (0, 0, 0.2), 'iron', 14, uv=None)]
    ps.append(tube('arm', [(-0.55 * math.sin(a), 0, 0.55 - 0.5 * math.cos(a)) for a in [(-1 + i / 10 * 2) * 1.1 for i in range(11)]], 0.05, 'iron', res=4))
    for sx in (-1, 1):
        ps.append(B.uvsphere('fluke', 0.1, (sx * 0.49, 0, 0.32), 10, 6, 'iron'))
    ring = ring3d('aring', [(0.1, -0.025), (0.13, -0.025), (0.13, 0.025), (0.1, 0.025)], 20, 'iron')
    B.move(ring, rot_deg=(90, 0, 0), loc=(0, 0, 1.8))
    ps.append(ring)
    ps.append(bx('stock', 0.8, 0.06, 0.06, 0, 0, 1.55, TEAK, bev=0.01, uv=None))
    anc = mk(ps, 'anchor')
    B.move(anc, rot_deg=(0, -12, 0))
    furn += export_furn('cellar', 'anchor', [anc], (3.15, -2.45), -0.6, fp=(0.9, 0.5))
    # 9. 木桶與木箱堆（左後）
    ps = [barrel('b1', 0, 0, 0, 0.3, 0.8, OAK, 'iron'), barrel('b2', 0.65, 0.1, 0, 0.3, 0.8, OAK, 'iron', rot=30), barrel('b3', 0.32, 0.05, 0.82, 0.28, 0.72, OAK, 'iron', rot=10)]
    ps.append(crate('c1', -0.75, 0.1, 0, 0.6, 0.6, 0.6, OAK, edge=HULLD, rot=8))
    ps.append(lantern('lb', -0.75, 0.1, 0.6, BRASS, glass=GLASS, glow='emissive_warm', s=1.0))
    furn += export_furn('cellar', 'barrels', [mk(ps, 'barrels')], (-2.35, -2.3), 0.15, fp=(1.8, 0.8))
    # 10–11. 吊燈（從中間的橫樑垂下來，lamp 會晃）
    for i, x in enumerate((-0.4, 1.8)):
        lt = lantern('lamp%d' % i, 0, 0, 0, BRASS, glass=GLASS, glow='emissive_warm', s=1.25, hang=0.9)
        furn += export_furn('cellar', 'lamp%d' % i, [lt], (x, -0.4), 0.0, fp=(0.3, 0.3), y=2.0)
    # 12. 木梯：沿左牆往前爬到頂（上面接花園的艙口）
    st = stair('st', 0.0, 1.22, 0.0, CH - 0.04, 2.45, 0.9, OAK, axis='-Y', stringer=HULLD, rail=BRASS, post='one')
    furn += export_furn('cellar', 'stairs', [mk(st, 'stairs')], (-3.25, 0.6), 0.0, fp=(1.0, 2.5))
    rib = [(CW - 0.5, CW, y - 0.12, y + 0.12, 0.0, CH) for y in (-2.2, -1.1, 0.0, 1.1, 2.2)] + [(x - 0.1, x + 0.1, CD - 0.2, CD, 0.0, CH) for x in (-3.2, -2.2, -1.2, -0.2, 0.8, 1.8, 2.8)]
    objs += dress('cellar', furn, rib + [(-CW - 0.1, -2.5, 0.55, 1.7, 0.0, 2.2)])
    info = B.export_glb(fpath('lv_cellar'), objs)
    print('▶ lv_cellar（含擺設） %6d tris %6.1f KB' % (info['tris'], info['kb']))
    proxy(fpath('px_cellar'), objs + furn, PAL, offset=LAYOUT['cellar'], ratio=0.5, drop=('W_front', 'W_front_d', 'W_left_d'), squash=('W_left',), target=8000)


# ═════════════════════════ 花園：珊瑚花園 ═════════════════════════
GW, GD = 4.1, 3.2


def coral_branch(name, x, y, s, mat, seed=1):
    rnd = random.Random(seed)
    ps = []

    def grow(p, d, L, r, depth):
        q = (p[0] + d[0] * L, p[1] + d[1] * L, p[2] + d[2] * L)
        mid = ((p[0] + q[0]) / 2 + rnd.uniform(-0.03, 0.03) * s, (p[1] + q[1]) / 2 + rnd.uniform(-0.03, 0.03) * s, (p[2] + q[2]) / 2)
        ps.append(tube(name, [p, mid, q], r, mat, res=2, bres=1))
        ps.append(B.uvsphere(name + 't', r * 1.15, q, 6, 4, mat))
        if depth <= 0:
            return
        for k in range(2):
            a = rnd.uniform(0, TAU)
            nd = (d[0] * 0.5 + math.cos(a) * 0.5, d[1] * 0.5 + math.sin(a) * 0.5, d[2] * 0.9 + 0.3)
            l = math.sqrt(sum(c * c for c in nd))
            grow(q, (nd[0] / l, nd[1] / l, nd[2] / l), L * 0.72, r * 0.72, depth - 1)
    for k in range(3):
        a = TAU * k / 3 + rnd.uniform(0, 1)
        grow((0, 0, 0), (math.cos(a) * 0.35, math.sin(a) * 0.35, 0.94), 0.28 * s, 0.035 * s, 2)
    o = mk(ps, name, angle=60)
    B.move(o, loc=(x, y, 0))
    return o


def brain_coral(name, x, y, r, mat):
    o = B.uvsphere(name, r, (0, 0, 0), 22, 12, mat)
    for v in o.data.vertices:
        d = v.co.normalized()
        v.co *= 1 + 0.06 * math.sin(d.x * 18 + d.y * 7) * math.sin(d.y * 16 + d.z * 9)
        v.co.z = max(v.co.z * 0.7, -0.02)
    o.data.update()
    B.move(o, loc=(x, y, r * 0.15))
    B.shade(o, 60)
    return o


def tube_coral(name, x, y, mat, seed=2, n=6):
    rnd = random.Random(seed)
    ps = []
    for i in range(n):
        a, r = rnd.uniform(0, TAU), rnd.uniform(0, 0.12)
        h = rnd.uniform(0.18, 0.42)
        t = lat(name, [(0.0, 0.0), (0.04, 0.0), (0.035, h * 0.6), (0.045, h), (0.03, h), (0.025, h * 0.85), (0.0, h * 0.85)], mat, 12, sub=0)
        B.move(t, rot_deg=(rnd.uniform(-12, 12), rnd.uniform(-12, 12), 0), loc=(r * math.cos(a), r * math.sin(a), 0))
        ps.append(t)
    o = mk(ps, name)
    B.move(o, loc=(x, y, 0))
    return o


def anemone(name, x, y, s, col, glow, seed=4):
    rnd = random.Random(seed)
    ps = [lat(name + 'b', [(0.0, 0), (0.09 * s, 0), (0.08 * s, 0.08 * s), (0.1 * s, 0.12 * s), (0.0, 0.12 * s)], col, 16, sub=0)]
    for k in range(12):
        a = TAU * k / 12 + rnd.uniform(-0.12, 0.12)
        L = rnd.uniform(0.16, 0.26) * s
        p0 = (0.07 * s * math.cos(a), 0.07 * s * math.sin(a), 0.12 * s)
        p1 = (p0[0] + math.cos(a) * L * 0.4, p0[1] + math.sin(a) * L * 0.4, p0[2] + L * 0.7)
        p2 = (p0[0] + math.cos(a) * L * 0.9, p0[1] + math.sin(a) * L * 0.9, p0[2] + L * 0.85)
        ps.append(tube(name + 't', [p0, p1, p2], 0.013 * s, col, res=2, bres=0, kind='POLY'))
        ps.append(B.uvsphere(name + 'g', 0.02 * s, p2, 5, 3, glow))
    o = mk(ps, name, angle=60)
    B.move(o, loc=(x, y, 0))
    return o


def kelp_strand(name, x, y, h, seed=1, mat='kelp'):
    rnd = random.Random(seed)
    pts = [(0, 0, 0)] + [(math.sin(i * 0.9 + seed) * 0.08, math.cos(i * 0.7 + seed) * 0.05, h * i / 7) for i in range(1, 8)]
    ps = [tube(name, pts, 0.014, mat, res=3, bres=1)]
    for i in range(2, 11):
        t = i / 11
        p = (math.sin(t * 7 * 0.9 + seed) * 0.08, math.cos(t * 7 * 0.7 + seed) * 0.05, h * t)
        a = rnd.uniform(0, TAU)
        ps.append(blade(name + 'l', p, (math.cos(a), math.sin(a)), 0.34 * (1 - t * 0.4), 0.1, -0.1, mat, n=4, curl=0.2))
    o = mk(ps, name, angle=70)
    B.move(o, loc=(x, y, 0))
    return o


def stone(name, x, z, r, mat, sq=0.82, h=0.05, rot=0.0):
    st = cyl(name, r, h, (0, 0, -0.005), mat, 18, uv=None)
    st.scale = (1.0, sq, 1.0)
    B.apply_transform(st)
    B.bevel(st, 0.015, 2)
    B.apply(st)
    B.move(st, rot_deg=(0, 0, rot), loc=P(x, z))
    return st


def build_garden():
    reset()
    objs = []
    # 地面：沙紋（起伏的格網）＋剖面的土層
    g = B.grid('sand', 2 * GW, 2 * GD, 44, 34, SAND, plane='XY')
    for v in g.data.vertices:
        x, y = v.co.x, v.co.y
        v.co.z = 0.018 * math.sin(x * 5.2 + math.sin(y * 1.3) * 2.0) + 0.025 * math.sin(x * 0.9 + y * 0.7) - 0.012
        if abs(x) > GW - 0.05 or abs(y) > GD - 0.05:
            v.co.z = -0.02
    g.data.update()
    B.uv_box(g, 1.2)
    B.shade(g, 60)
    fl = [g]
    fl += strata('soil', -GW, GW, -GD, GD, -0.62, -0.02, [(-0.45, ROCK), (-0.25, SOIL), (-0.02, SAND)], seed=12)
    # 踏石小徑：房子的門（後左）→ 中間 → 分岔到地窖艙口（前左）與長椅（後右）
    rnd = random.Random(7)
    path = [(-2.7, -2.55), (-2.35, -2.0), (-1.85, -1.55), (-1.25, -1.2), (-0.6, -0.95), (0.05, -0.95), (0.7, -1.2), (1.2, -1.6),
            (-1.65, -0.6), (-2.0, 0.1), (-2.25, 0.8), (-2.45, 1.45)]
    for i, (x, z) in enumerate(path):
        fl.append(stone('step', x, z, 0.24 + rnd.uniform(-0.03, 0.04), PEARL if i % 2 else 'ceramic_sand', rot=rnd.uniform(0, 180)))
    # 漂流木柵欄＋繩子（前、左、右）
    posts = [(-GW + 0.15 + i * (2 * GW - 0.3) / 8, GD - 0.12) for i in range(9)]
    for i in range(1, 6):
        posts += [(-GW + 0.12, GD - 0.12 - i * 1.05), (GW - 0.12, GD - 0.12 - i * 1.05)]
    for (x, z) in posts:
        p = lat('post', [(0.0, 0), (0.05, 0), (0.045, 0.5), (0.03, 0.56), (0.0, 0.57)], TEAK, 10, sub=0)
        B.move(p, rot_deg=(rnd.uniform(-4, 4), rnd.uniform(-4, 4), 0), loc=P(x, z))
        fl.append(p)
    front = sorted([p for p in posts if abs(p[1] - (GD - 0.12)) < 1e-3])
    for a, b in zip(front[:-1], front[1:]):
        fl.append(tube('rope', sag(P(a[0], a[1], 0.42), P(b[0], b[1], 0.42), 0.08, 6), 0.012, 'felt_sand', res=2, bres=1, kind='POLY'))
    for sgn in (-1, 1):
        side = sorted([p for p in posts if abs(p[0] - sgn * (GW - 0.12)) < 1e-3] + [front[0] if sgn < 0 else front[-1]], key=lambda p: -p[1])
        for a, b in zip(side[:-1], side[1:]):
            fl.append(tube('rope', sag(P(a[0], a[1], 0.42), P(b[0], b[1], 0.42), 0.08, 6), 0.012, 'felt_sand', res=2, bres=1, kind='POLY'))
    objs.append(mk(fl, 'G_ground'))
    # 珊瑚叢、岩石、海葵、貝殼、海玻璃燈（固定擺設）
    deco = []
    clusters = [(-3.35, 2.75), (3.3, 1.65), (3.3, -1.15), (-1.05, 2.75), (1.35, 2.7), (-3.4, -1.65), (2.45, -0.95)]
    for i, (x, z) in enumerate(clusters):
        bx_, by_ = x, -z
        deco.append(rock('rk', bx_, by_, -0.02, 0.3 + 0.08 * (i % 3), ROCK, seed=i + 2, squash=0.55, seg=12))
        c = ['ceramic_coral', 'ceramic_teal', 'ceramic_sun', 'ceramic_lilac'][i % 4]
        if i % 3 == 0:
            deco.append(coral_branch('cb%d' % i, bx_ + 0.25, by_ - 0.15, 1.2 + 0.2 * (i % 2), c, seed=i))
        elif i % 3 == 1:
            deco.append(brain_coral('br%d' % i, bx_ - 0.2, by_ + 0.1, 0.22, c))
        else:
            deco.append(tube_coral('tc%d' % i, bx_ + 0.2, by_ + 0.18, c, seed=i))
        deco.append(anemone('an%d' % i, bx_ - 0.32, by_ - 0.3, 1.0 + 0.3 * (i % 2), 'ceramic_lilac' if i % 2 else 'ceramic_coral', 'emissive_anemone', seed=i))
    for i in range(12):
        x, z = rnd.uniform(-3.6, 3.6), rnd.uniform(-2.6, 2.6)
        sh = on_sphere('shell', 0.05, (0, 0, 1), ['ceramic_pearl', 'ceramic_coral', 'ceramic_sand'][i % 3], squash=0.45, seg=8)
        B.move(sh, loc=P(x, z, -0.99))
        deco.append(sh)
    for i, (x, z) in enumerate(((-3.1, -1.55), (-0.95, -1.55), (0.95, -0.25), (-2.85, 1.25))):
        o = mk([lat('lp', [(0.0, 0), (0.06, 0), (0.05, 0.05), (0.025, 0.08), (0.025, 0.7), (0.0, 0.7)], BRASS, 12, sub=0),
                lantern('sl', 0, 0, 0.7, BRASS, glass='frostedGlass_teal', glow='emissive_sea', s=0.9)], 'lp%d' % i)
        B.move(o, loc=P(x, z))
        deco.append(o)
    objs.append(mk(deco, 'G_deco'))
    info = B.export_glb(fpath('lv_garden'), objs)
    print('▶ lv_garden %6d tris %6.1f KB' % (info['tris'], info['kb']))

    furn = []
    # 0. 房子的正面（花園後緣；剖面圖裡藏起來；點門回主屋）：深藍鉚釘牆、兩個發光的圓窗、門、黃銅簷口
    fy = GD + 0.2
    door_c = -2.75
    face = poly_wall([(-3.97, 0.0), (3.97, 0.0), (3.97, 3.5), (-3.97, 3.5)], NAVY, cuts=[ellipse(0.5, 0.5, 36, -0.6, 2.0), ellipse(0.5, 0.5, 36, 1.3, 2.0), rrect(door_c, 1.0, 0.0, 2.3, r=0.45)], uv=0.9)
    B.move(face, loc=(0, fy + 0.12, 0))
    ps = [face]
    for cx in (-0.6, 1.3):
        ps += porthole_ring(cx, 2.0, 0.5, fy, glass=None)
        gw = cyl('win', 0.49, 0.01, (0, 0, 0), 'emissive_warm', 32, uv=None)
        B.move(gw, rot_deg=(90, 0, 0), loc=(cx, fy + 0.06, 2.0))
        ps.append(gw)
    ps.append(bx('wain', 7.94, 0.06, 0.9, 0, fy - 0.02, 0.45, PEARL, bev=0.01, uv=None))
    ps.append(bx('cornice', 8.1, 0.36, 0.16, 0, fy + 0.06, 3.52, BRASS, bev=0.02, uv=None))
    ps.append(bx('eave', 8.2, 0.5, 0.06, 0, fy + 0.1, 3.62, PEARL, bev=0.01, uv=None))
    ps += rivets(-3.8, 3.8, fy - 0.01, 3.2, 0.32)
    ps += rivets(-3.8, 3.8, fy - 0.06, 1.0, 0.32)
    fr = B.molding('dfr', rrect(door_c, 1.0, 0.0, 2.3, r=0.45), [(-0.07, -0.06), (0.07, -0.06), (0.07, 0.06), (-0.07, 0.06)], z=0.0, material=BRASS, closed=True)
    B.move(fr, rot_deg=(90, 0, 0), loc=(0, fy, 0))
    ps.append(fr)
    leaf = B.extrude_outline('dleaf', rrect(door_c, 0.94, 0.02, 2.26, r=0.43), 0.06, 'lacquer_navy')
    B.move(leaf, loc=(0, fy + 0.06, 0))
    ps.append(leaf)
    ps += porthole_ring(door_c, 1.55, 0.17, fy + 0.02, bolts=False)
    ps.append(bx('step1', 1.4, 0.5, 0.1, door_c, fy - 0.3, 0.05, PEARL, bev=0.012, uv=None))
    ps.append(bx('step2', 1.2, 0.3, 0.1, door_c, fy - 0.2, 0.15, PEARL, bev=0.012, uv=None))
    ps.append(lantern('dl', door_c + 0.75, fy - 0.12, 2.15, BRASS, glass=GLASS, glow='emissive_warm', s=1.0))
    # 房子本體：立面後面往回延伸的屋頂與側牆，屋頂上是閣樓的玻璃拱頂（從花園抬頭看得到，整棟才不像一片布景）
    BD, by0 = 3.4, fy + 0.12
    ps.append(bx('roof', 7.96, BD, 0.12, 0, by0 + BD / 2, 3.44, PEARL, bev=0.012, uv=None))
    for sx in (-1, 1):
        ps.append(bx('side', 0.14, BD, 3.44, sx * 3.9, by0 + BD / 2, 1.72, NAVY, bev=0.01, uv=0.9))
        ps.append(bx('sidec', 0.36, BD, 0.16, sx * 3.96, by0 + BD / 2, 3.52, BRASS, bev=0.02, uv=None))
    vr, vy, vz, vl = 1.2, by0 + BD * 0.5, 3.5, 5.2
    v = cyl('vault', vr, vl, (0, 0, 0), 'emissive_vault', 28, uv=None)
    B.move(v, rot_deg=(0, 90, 0), loc=(0, vy, vz))
    ps.append(v)
    for i in range(7):
        x = -vl / 2 + i * vl / 6
        arc = [(x, vy + (vr + 0.02) * math.cos(a), vz + (vr + 0.02) * math.sin(a)) for a in [k * math.pi / 12 for k in range(13)]]
        ps.append(tube('vrib', arc, 0.035 if i in (0, 6) else 0.022, BRASS, res=4, bres=1, kind='POLY'))
    ps.append(tube('vridge', [(-vl / 2, vy, vz + vr + 0.03), (vl / 2, vy, vz + vr + 0.03)], 0.03, BRASS, res=4, bres=1, kind='POLY'))
    ps.append(cyl('finial', 0.07, 0.3, (0, vy, vz + vr), BRASS, 10, uv=None))
    furn += export_furn('garden', 'house', [mk(ps, 'facade')], (0.0, 0.0), 0.0, fp=(8.0, 0.6))
    # 1. 巨蚌＋珍珠（上殼 clam_lid 會打開；鉸鏈在後、開口朝前）

    def shell_half(top):
        n, m = 18, 10
        verts, faces = [], []
        for i in range(n + 1):
            a = math.pi * i / n
            for j in range(m + 1):
                r = 0.55 * j / m
                k = 1 + 0.06 * math.cos(a * 18) * (j / m)
                x, y = r * math.cos(a) * k, -r * math.sin(a) * 0.85 * k
                z = (0.22 * math.sqrt(max(0, 1 - (r / 0.56) ** 2)) + 0.03 * math.cos(a * 18) * (j / m)) * (1 if top else -0.6)
                verts.append((x, y, z))
        for i in range(n):
            for j in range(m):
                a, b = i * (m + 1) + j, (i + 1) * (m + 1) + j
                faces.append((a, a + 1, b + 1, b) if top else (a, b, b + 1, a + 1))
        o = B.mesh_obj('clam', verts, faces, 'ceramic_lilac' if top else 'ceramic_pearl')
        B.solidify(o, 0.02)
        B.apply(o)
        B.fix_normals(o)
        B.shade(o, 50)
        return o
    lower = shell_half(False)
    B.move(lower, loc=(0, 0.25, 0.14))
    inner = B.uvsphere('nacre', 0.4, (0, 0, 0), 24, 10, 'pearl')
    inner.scale = (1.0, 0.75, 0.12)
    B.apply_transform(inner)
    B.move(inner, loc=(0, 0.02, 0.13))
    pearl = B.uvsphere('pearl_orb', 0.11, (0, -0.05, 0.25), 24, 14, 'pearl')
    clamb = mk([lower, inner, pearl], 'clam_base')
    upper = shell_half(True)
    B.move(upper, loc=(0, 0.25, 0.14))
    up = mk([upper], 'clam_lid')
    pivot(up, (0, 0.25, 0.15))
    furn += export_furn('garden', 'clam', [clamb, up], (2.8, 0.4), -0.7, fp=(1.2, 1.0))
    # 2. 珊瑚長椅（弧形、白色珊瑚石；靠背是一排圓石；兩個抱枕）
    R0, a0 = 2.2, 0.55
    outline = []
    for i in range(13):
        a = -a0 + 2 * a0 * i / 12
        outline.append((math.sin(a) * (R0 + 0.25), math.cos(a) * (R0 + 0.25) - R0))
    for i in range(13):
        a = a0 - 2 * a0 * i / 12
        outline.append((math.sin(a) * (R0 - 0.25), math.cos(a) * (R0 - 0.25) - R0))
    seat = B.extrude_outline('seat', list(reversed(outline)), 0.4, 'ceramic_pearl', axis='Z')
    B.fix_normals(seat)
    B.bevel(seat, 0.05, 3)
    ps = [seat]
    for i in range(9):
        a = -0.5 + 1.0 * i / 8
        ps.append(rock('bk', math.sin(a) * (R0 + 0.22), math.cos(a) * (R0 + 0.22) - R0, 0.3, 0.17, 'ceramic_pearl', seed=i, squash=1.25, lump=0.15))
    ps.append(cushion('cu1', -0.42, -0.05, 0.4, 0.55, 0.4, 0.1, 'velvet_teal', rot=-8))
    ps.append(cushion('cu2', 0.38, -0.05, 0.4, 0.5, 0.4, 0.1, 'velvet_coral', rot=8))
    furn += export_furn('garden', 'bench', [mk(ps, 'bench')], (1.5, -2.35), 0.0, top=0.42, fp=(2.0, 0.8))
    # 3. 鸚鵡螺潮汐鐘（石柱上的鸚鵡螺；柱子正面的小鐘面，指針 clock_hand 會轉）
    ps = [lat('ped', [(0.0, 0), (0.24, 0), (0.24, 0.08), (0.16, 0.12), (0.13, 0.75), (0.2, 0.8), (0.2, 0.86), (0.0, 0.86)], PEARL, 24, sub=1)]
    sp = [(0.03 * math.exp(0.19 * t) * math.cos(t), 0, 0.03 * math.exp(0.19 * t) * math.sin(t)) for t in [i * 0.25 for i in range(42)]]
    naut = tube('naut', sp, 0.05, 'ceramic_coral', res=4, radii=[0.25 + 1.6 * i / 41 for i in range(42)])
    B.move(naut, loc=(0, 0, 1.12))
    ps.append(naut)
    dial = cyl('dial', 0.13, 0.02, (0, 0, 0), 'ceramic_pearl', 32, uv=None)
    B.move(dial, rot_deg=(90, 0, 0), loc=(0, -0.16, 0.48))
    ps.append(dial)
    dr = ring3d('dring', [(0.125, -0.012), (0.15, -0.012), (0.15, 0.012), (0.125, 0.012)], 32, BRASS)
    B.move(dr, rot_deg=(90, 0, 0), loc=(0, -0.17, 0.48))
    ps.append(dr)
    for k in range(12):
        a = TAU * k / 12
        ps.append(B.uvsphere('tick', 0.008, (0.1 * math.cos(a), -0.18, 0.48 + 0.1 * math.sin(a)), 6, 4, BRASS))
    hand = mk([bx('hand', 0.012, 0.008, 0.1, 0, 0, 0.045, 'lacquer_navy', bev=0.002, uv=None)], 'clock_hand')
    B.move(hand, loc=(0, -0.185, 0.48))
    pivot(hand, (0, -0.185, 0.48))
    furn += export_furn('garden', 'clock', [mk(ps, 'tideclock'), hand], (-0.45, 1.75), 0.15, fp=(0.6, 0.6))
    # 4. 海螺寵物屋（門口朝前，門前一塊小墊子）
    prof = [(0.0, 0.0), (0.42, 0.0), (0.5, 0.2), (0.46, 0.45), (0.34, 0.7), (0.2, 0.92), (0.08, 1.08), (0.0, 1.12)]
    conch = lat('conch', prof, 'ceramic_sand', 36, sub=2, radial=lambda i, t, r, z: r * (1 + 0.08 * math.sin(t * 3 + z * 9)))
    cut = B.extrude_outline('door', rarch(0, 0.36, -0.05, 0.25, 0.18), 0.6, 'ceramic_coral')
    B.move(cut, loc=(0, -0.42, 0))
    B.boolean(conch, cut)
    B.apply(conch)
    B.remove(cut)
    ps = [conch, bx('inside', 0.34, 0.02, 0.42, 0, -0.14, 0.21, 'lacquer_navy', bev=0.004, uv=None)]
    arch = B.molding('darch', rarch(0, 0.4, 0.0, 0.25, 0.2), [(-0.03, -0.03), (0.03, -0.03), (0.03, 0.03), (-0.03, 0.03)], material='ceramic_coral', closed=False)
    B.move(arch, rot_deg=(90, 0, 0), loc=(0, -0.47, 0))
    ps.append(arch)
    ps.append(cushion('pad', 0, -0.68, 0.0, 0.42, 0.3, 0.05, 'felt_coral'))
    for k in range(5):
        a = TAU * k / 5 + 0.6
        ps.append(B.uvsphere('knob', 0.045, (0.37 * math.cos(a), 0.37 * math.sin(a), 0.52), 8, 6, 'ceramic_coral'))
    furn += export_furn('garden', 'pethouse', [mk(ps, 'pethouse')], (-3.1, -0.45), 1.05, fp=(1.0, 1.0))
    # 5. 地窖艙口（前左；蓋子 ghatch_lid 打開就下到地下收藏室）
    hf, hl = hatch('ghatch', 0, 0, 0.02, 0.95, 0.8, BRASS, TEAK, BRASS)
    hole = bx('hole', 0.95, 0.8, 0.01, 0, 0, 0.018, 'lacquer_navy', bev=0.0, uv=None)
    furn += export_furn('garden', 'hatch', [mk([hf, hole], 'hatch_frame'), hl], (-2.55, 2.05), 0.0, fp=(1.1, 1.0))
    # 6. 海帶（四叢，名稱帶 kelp：網頁端整叢擺動）
    for i, (x, z, h) in enumerate(((-3.6, -2.65, 2.3), (3.6, -2.55, 2.0), (3.6, 2.45, 1.7), (-3.55, 0.95, 1.6))):
        ps = [kelp_strand('kelp%d_%d' % (i, k), (k - 1) * 0.16, (k % 2) * 0.12, h * (0.8 + 0.2 * k / 2), seed=i * 3 + k, mat='kelp' if k % 2 else 'kelp_dark') for k in range(3)]
        furn += export_furn('garden', 'kelp%d' % i, [mk(ps, 'kelp%d' % i)], (x, z), 0.0, fp=(0.5, 0.5))
    # 7. 氣泡岩（冒泡泡的噴口）
    furn += export_furn('garden', 'vent', [mk([rock('vent', 0, 0, 0, 0.3, ROCK, seed=31, squash=0.7), cyl('mouth', 0.06, 0.06, (0, 0, 0.17), 'concrete_deep', 12, uv=None)], 'bubblevent')], (0.35, -0.2), 0.0, fp=(0.6, 0.6))
    proxy(fpath('px_garden'), objs + [o for o in furn if o.name != 'facade'], PAL, offset=LAYOUT['garden'], ratio=0.5, target=8000)


# ═════════════════════════ 剖面圖的連接：主屋地基、上閣樓的螺旋梯、下地下室的梯子、門口到花園的踏石 ═════════════════════════
def build_link():
    reset()
    ps = []
    ps += strata('plinth', -5.3, 5.5, -3.6, 3.75, -0.92, -0.32, [(-0.7, ROCK), (-0.5, SOIL), (-0.32, SAND)], seed=40)
    ps.append(bx('pad', 8.2, 6.9, 0.29, 0, 0, -0.175, PEARL, bev=0.02, uv=None))          # 主屋底下的白色基座（頂面 -0.03）
    ps += rivets(-4.0, 4.0, -3.47, -0.17, 0.4)
    # 往閣樓的黃銅螺旋梯（右前角外面）＋頂端平台（接閣樓右側山牆的艙門）
    sx, sy = 4.75, -2.3
    ps += spiral('sp', sx, sy, -0.32, 5.8, 0.62, BRASS, BRASS, BRASS, turns=2.4, a0=math.pi * 0.5)
    ps.append(bx('land', 1.3, 1.5, 0.08, 4.65, -2.0, 5.76, TEAK, bev=0.01, uv=0.8))
    ps.append(tube('lrail', [(5.28, -1.3, 6.6), (5.28, -2.7, 6.6)], 0.02, BRASS, res=2, kind='POLY'))
    ps.append(cyl('lpost', 0.02, 0.86, (5.28, -1.3, 5.76), BRASS, 8, uv=None))
    # 地窖的梯子（花園艙口 → 地下室頂）
    gx, gy = -2.55, -(6.95 + 2.05)
    ps += ladder('ld', gx, gy, -3.15, -0.6, BRASS, w=0.5)
    # 門口（主屋左牆的門）到花園的踏石＋一盞路燈
    for i, (x, z) in enumerate(((-4.35, 0.9), (-4.6, 1.55), (-4.5, 2.25), (-4.1, 2.9), (-3.5, 3.45))):
        ps.append(cyl('st', 0.24, 0.05, (x, -z, -0.33), PEARL, 16, uv=None))
    ps.append(lantern('ll', -4.95, -0.3, -0.32, BRASS, glass=GLASS, glow='emissive_warm', s=1.4))
    link = mk(ps, 'link')
    proxy(fpath('px_link'), [link], PAL, offset=(0, 0, 0), ratio=0.7, target=5000)


if __name__ == '__main__':
    want = [a for a in sys.argv[1:] if not a.startswith('--')] or ['attic', 'cellar', 'garden', 'link']
    man_path = os.path.join(OUT, 'levels.json')
    man = json.load(open(man_path, encoding='utf8')) if os.path.exists(man_path) else {}
    for k in want:
        {'attic': build_attic, 'cellar': build_cellar, 'garden': build_garden, 'link': build_link}[k]()
        if k in PLACE:
            man[k] = PLACE[k]
    json.dump(man, open(man_path, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    print('levels.json 已更新：', ', '.join(sorted(man)))
