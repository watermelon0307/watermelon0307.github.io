"""圓桌會議 · 三個場景的建築 → assets/models/roundtable/hall-ocean.glb、hall-rain.glb、hall-abyss.glb

執行：python tools/blender/roundtable/halls.py [--only=ocean|rain|abyss] [--preview=預覽圖資料夾] [--out=輸出資料夾]

座標：桌心在原點，Z 朝上；主持人那一側是 +Y（遠處、窗戶），使用者與鏡頭在 -Y。
重複的零件只做一個「單元」放在角度 0（+X 方向）的位置，自訂屬性 inst_n／inst_from／inst_to（度，繞 Z 軸）告訴網頁端要排幾個、排在哪一段弧上；
inst_list（'角度:縮放:自轉,…'）則是不等距的擺法（植物、岩石）。
"""
import math
import os
import random
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402,F401
import rtlib as L  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
opt = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--') and '=' in a)
OUT = opt.get('out') or os.path.join(ROOT, 'assets', 'models', 'roundtable')
PV = opt.get('preview')                         # 預覽圖要存到哪個資料夾（不給就不算預覽圖）
ONLY = opt.get('only')                          # 只做哪一個：ocean｜rain｜abyss
D2R = math.pi / 180


def ring_band(name, r0, r1, z0, z1, material, seg=96, bevel=0.004, uv='ring', arc=L.TAU, start=0.0):
    """矩形剖面的環（帶小倒角）"""
    b = min(bevel, (r1 - r0) / 3, (z1 - z0) / 3)
    prof = [(r0, z0 + b), (r0, z1 - b), (r0 + b, z1), (r1 - b, z1), (r1, z1 - b), (r1, z0 + b), (r1 - b, z0), (r0 + b, z0), (r0, z0 + b)]
    return L.lathe(name, prof, seg, material, sharp=30, uv=uv, arc=arc, start=start)


# ══════════════════════════════════════════════════════════════════════════════
#  靜海議事廳 The Still Ocean：環形落地窗、細窗櫺、懸在桌子上方的一圈光
# ══════════════════════════════════════════════════════════════════════════════
def hall_ocean():
    L.reset()
    L.mat('blackStone_floor', '#0d121b', rough=0.08)
    L.mat('blackStone_sill', '#10151f', rough=0.3)
    L.mat('silver_inlay', '#cdd6e2', metallic=1, rough=0.25)
    L.mat('iron_mullion', '#0c1018', metallic=0.6, rough=0.45)
    L.mat('silver_edge', '#aab6c8', metallic=1, rough=0.3)
    L.mat('plaster_ceiling', '#0c1119', rough=0.9)
    L.mat('plaster_wall', '#121824', rough=0.85)
    L.mat('emissive_ring', '#f1f0ed', emission='#f1f0ed', strength=6)
    L.mat('silver_ring', '#c6d0de', metallic=1, rough=0.22)
    L.mat('iron_wire', '#1a2130', metallic=0.8, rough=0.4)
    R, HT = 6.3, 4.3                      # 玻璃牆的半徑、天花高度
    root = L.empty('hall_ocean', radius=R, height=HT, window_from=-50.0, window_to=230.0)

    floor = L.lathe('floor', [(0.0, 0.0), (2.0, 0.0), (4.0, 0.0), (R + 0.2, 0.0)], 96, 'blackStone_floor', uv='top')
    inlay = L.join('floor_inlay', [L.lathe('fi%d' % i, [(r - 0.007, 0.0004), (r - 0.0055, 0.0016), (r + 0.0055, 0.0016), (r + 0.007, 0.0004)], 128, 'silver_inlay', uv='ring')
                                   for i, r in enumerate((2.62, 3.42, 4.5))])
    sill = ring_band('sill', R - 0.26, R + 0.12, 0.0, 0.17, 'blackStone_sill', 96, 0.012)
    head = ring_band('head_beam', R - 0.3, R + 0.12, HT - 0.26, HT, 'plaster_ceiling', 96, 0.01)

    # 窗櫺單元：一片深色的薄立板＋朝室內那一側的一道銀邊
    blade = L.box('mullion_blade', (0.18, 0.036, HT - 0.17 - 0.26), (R - 0.02, 0, (0.17 + HT - 0.26) / 2), 'iron_mullion', bevel=0.004, segments=1)
    edge = L.box('mullion_edge', (0.01, 0.012, HT - 0.17 - 0.26), (R - 0.115, 0, (0.17 + HT - 0.26) / 2), 'silver_edge', bevel=0.002, segments=1)
    mullion = L.join('mullion', [blade, edge])
    L.props(mullion, inst_n=29, inst_from=-50.0, inst_to=230.0)

    # 天花：外圈平頂＋中間略高的圓形凹井（看得到的是邊緣那一圈）
    ceil = L.lathe('ceiling', [(R + 0.12, HT), (3.95, HT), (3.9, HT + 0.05), (3.9, HT + 0.38), (3.84, HT + 0.44), (0.0, HT + 0.44)], 96, 'plaster_ceiling', sharp=30, uv='top')
    L.fix_normals(ceil, inside=True)
    # 背後的實牆（鏡頭後面那 80°）
    wall = L.lathe('back_wall', [(R + 0.02, 0.0), (R + 0.02, HT)], 20, 'plaster_wall', arc=80 * D2R, start=230 * D2R, uv='ring')
    L.fix_normals(wall, inside=True)

    # 懸在桌子上方的光環：發光的細管、上面一圈金屬托架、三條吊線
    RR, RZ = 1.25, 3.55
    tube = L.tube('ring_light', [(RR * math.cos(L.TAU * k / 96), RR * math.sin(L.TAU * k / 96), RZ) for k in range(96)], 0.0135, 8, 'emissive_ring', closed=True, sharp=None)
    carrier = ring_band('ring_carrier', RR - 0.017, RR + 0.017, RZ + 0.012, RZ + 0.026, 'silver_ring', 96, 0.003)
    wires = L.join('ring_wires', [L.tube('w%d' % k, [(RR * math.cos(a), RR * math.sin(a), RZ + 0.024), (RR * math.cos(a), RR * math.sin(a), HT + 0.44)], 0.0032, 5, 'iron_wire', caps=False)
                                  for k, a in enumerate((90 * D2R, 210 * D2R, 330 * D2R))])
    for o in (floor, inlay, sill, head, mullion, ceil, wall, tube, carrier, wires):
        o.parent = root
    L.export_glb(os.path.join(OUT, 'hall-ocean.glb'))
    if PV:
        L.preview(os.path.join(PV, 'hall-ocean.png'), cam_pos=(0, -6.0, 2.4), look=(0, 2, 1.6), lens=22, world=(0.05, 0.08, 0.14),
                  lights=[((0, 0, 3.6), 500, (1, 0.97, 0.92), 2.0), ((0, 9, 3), 900, (0.6, 0.75, 1), 6.0)])
    return root


# ══════════════════════════════════════════════════════════════════════════════
#  雨日溫室 Rain Conservatory：十六邊形的玻璃屋、尖拱窗、穹頂的肋、暖色吊燈、幾盆大葉植物
# ══════════════════════════════════════════════════════════════════════════════
def hall_rain():
    L.reset()
    L.mat('blackStone_floor', '#161d1b', rough=0.3)
    L.mat('plaster_plinth', '#1d2a27', rough=0.85)
    L.mat('plastic_frame', '#8fa39a', rough=0.5)
    L.mat('clearGlass_pane', '#dfe8e4', rough=0.05, transmission=0.95, alpha=0.2)
    L.mat('brass_lamp', '#7a5a2e', metallic=1, rough=0.35)
    L.mat('emissive_bulb', '#ffe2b0', emission='#ffd9a0', strength=12)
    L.mat('emissive_shade', '#f3dcb4', emission='#f1d9aa', strength=2)
    L.mat('iron_cord', '#1a201e', metallic=0.7, rough=0.5)
    L.mat('ceramic_pot', '#26302e', rough=0.25)
    L.mat('leaf_dark', '#16302a', rough=0.5, two_sided=True)
    L.mat('leaf_mid', '#27483a', rough=0.45, two_sided=True)
    L.mat('leaf_stem', '#1d2b22', rough=0.7)
    NB = 16                                    # 幾個面
    R = 5.6                                    # 外接圓半徑（柱子所在）
    half = math.pi / NB
    AP = R * math.cos(half)                    # 邊心距（玻璃面到中心）
    CW = 2 * R * math.sin(half)                # 一面的寬
    PL, EAVE, APEX = 0.46, 2.55, 3.28          # 矮牆高、起拱的高度、拱頂的高度
    TOP = 5.9                                  # 穹頂最高點
    root = L.empty('hall_rain', radius=R, apothem=AP, height=TOP, bays=NB)

    floor = L.lathe('floor', [(0.0, 0.0), (2.2, 0.0), (4.2, 0.0), (R + 0.3, 0.0)], 64, 'blackStone_floor', uv='top')

    # ── 一面牆的單元（放在角度 0：玻璃面在 x＝AP，寬度沿 Y）──
    def arch_z(y):                              # 尖拱：兩段圓弧在中間相交
        t = abs(y) / (CW / 2)
        return EAVE + (APEX - EAVE) * (1 - t ** 1.7) ** 0.62
    pieces = []
    post = L.box('post', (0.075, 0.075, EAVE - PL + 0.05), (R * math.cos(half) / math.cos(half) * 0 + AP, -CW / 2, (PL + EAVE) / 2), 'plastic_frame', bevel=0.008, segments=1)
    pieces.append(post)
    # 拱（沿著窗頂的曲線掃一條細梁）：在局部 XZ 平面畫，再轉到牆面上
    N = 18
    path = [(-CW / 2 + CW * i / N, arch_z(-CW / 2 + CW * i / N)) for i in range(N + 1)]
    arch = L.sweep_rect('arch', path, 0.07, 0.05, 'plastic_frame')
    arch.data.transform(__import__('mathutils').Matrix.Rotation(math.pi / 2, 4, 'Z'))
    arch.location = (AP, 0, 0)
    L.apply_transform(arch)
    L.finish(arch, uv='box')
    pieces.append(arch)
    # 窗格：兩條直的、兩條橫的細條
    for y in (-CW / 6, CW / 6):
        pieces.append(L.box('mv', (0.026, 0.026, arch_z(y) - PL - 0.03), (AP, y, (PL + arch_z(y)) / 2), 'plastic_frame'))
    for z in (PL + 0.72, PL + 1.5):
        pieces.append(L.box('mh', (0.024, CW - 0.07, 0.024), (AP, 0, z), 'plastic_frame'))
    # 矮牆與壓頂
    pieces.append(L.box('plinth', (0.3, CW + 0.02, PL), (AP + 0.06, 0, PL / 2), 'plaster_plinth', bevel=0.012, segments=1))
    pieces.append(L.box('coping', (0.38, CW + 0.03, 0.045), (AP + 0.04, 0, PL + 0.022), 'plastic_frame', bevel=0.01, segments=1))
    bay = L.join('wall_bay', pieces)
    L.props(bay, inst_n=13, inst_from=-45.0, inst_to=225.0)

    # 一面的玻璃（給網頁端換成會流雨滴的材質）：矩形＋尖拱
    gv, gf = [], []
    for i in range(N + 1):
        y = -CW / 2 + CW * i / N
        gv += [(AP - 0.004, y, PL), (AP - 0.004, y, arch_z(y))]
    for i in range(N):
        a = i * 2
        gf.append((a, a + 2, a + 3, a + 1))
    pane = L.obj('wall_glass', gv, gf, 'clearGlass_pane', smooth=False, uv='box')
    L.props(pane, inst_n=13, inst_from=-45.0, inst_to=225.0, cast=0)

    # ── 穹頂：十六條肋從柱頂彎到頂圈，兩圈橫向的環，頂上一個小尖塔 ──
    CR = 0.42                                   # 頂圈半徑
    def dome_z(r):                              # 肋的曲線（略尖的洋蔥頂收斂成拱）
        t = (R - r) / (R - CR)
        return APEX - 0.25 + (TOP - APEX + 0.25) * math.sin(t * math.pi / 2) ** 0.86
    rp = [(R - (R - CR) * i / 22, dome_z(R - (R - CR) * i / 22)) for i in range(23)]
    rp = [(R, EAVE)] + rp
    rib = L.sweep_rect('dome_rib', rp, 0.05, 0.075, 'plastic_frame')
    rib.data.transform(__import__('mathutils').Matrix.Rotation(-half, 4, 'Z'))
    L.finish(rib, uv='box')
    L.props(rib, inst_n=14, inst_from=-45.0, inst_to=247.5)
    rings = []
    for k, t in enumerate((0.36, 0.7)):
        r = R - (R - CR) * t
        rings.append(L.lathe('dr%d' % k, [(r - 0.022, dome_z(r) - 0.03), (r - 0.022, dome_z(r) + 0.02), (r + 0.022, dome_z(r) + 0.02), (r + 0.022, dome_z(r) - 0.03), (r - 0.022, dome_z(r) - 0.03)], 13, 'plastic_frame', smooth=False, uv='ring', arc=13 * 2 * half, start=-45 * D2R - half))
    rings.append(L.lathe('crown', [(CR - 0.03, TOP - 0.1), (CR - 0.03, TOP + 0.03), (CR + 0.05, TOP + 0.03), (CR + 0.05, TOP - 0.1), (CR - 0.03, TOP - 0.1)], NB, 'plastic_frame', smooth=False, uv='ring'))
    rings.append(L.lathe('finial', [(CR + 0.05, TOP + 0.03), (0.3, TOP + 0.2), (0.12, TOP + 0.34), (0.05, TOP + 0.5), (0.085, TOP + 0.58), (0.03, TOP + 0.7), (0.0, TOP + 0.86)], NB, 'plastic_frame', uv='ring'))
    eave = L.lathe('eave', [(R - 0.03, EAVE - 0.035), (R - 0.03, EAVE + 0.03), (R + 0.05, EAVE + 0.03), (R + 0.05, EAVE - 0.035), (R - 0.03, EAVE - 0.035)], 13, 'plastic_frame', smooth=False, uv='ring', arc=13 * 2 * half, start=-45 * D2R - half)
    frame = L.join('dome_frame', rings + [eave])
    dome_glass = L.lathe('dome_glass', [(R - 0.01, EAVE)] + [(r - 0.012, z - 0.012) for (r, z) in rp[1:]], 13, 'clearGlass_pane', smooth=False, uv='ring', arc=13 * 2 * half, start=-45 * D2R - half)
    L.props(dome_glass, cast=0)

    # ── 吊燈：細線、鐘形燈罩（外深內亮）、燈泡 ──
    LZ = 2.02
    shade = L.lathe('lamp_shade', [(0.03, LZ + 0.2), (0.05, LZ + 0.19), (0.1, LZ + 0.15), (0.15, LZ + 0.085), (0.178, LZ + 0.02), (0.186, LZ), (0.18, LZ)], 40, 'brass_lamp', sharp=40, uv='ring')
    inner = L.lathe('lamp_inner', [(0.176, LZ + 0.002), (0.172, LZ + 0.02), (0.145, LZ + 0.082), (0.096, LZ + 0.145), (0.045, LZ + 0.186), (0.0, LZ + 0.192)], 40, 'emissive_shade', sharp=None, uv='ring')
    L.fix_normals(inner, inside=True)
    bulb = L.lathe('lamp_bulb', [(0.0, LZ + 0.03)] + [(0.045 * math.sin(a), LZ + 0.075 - 0.045 * math.cos(a)) for a in [math.pi * k / 8 for k in range(1, 8)]] + [(0.0, LZ + 0.12)], 20, 'emissive_bulb', sharp=None, uv=None)
    cap = L.lathe('lamp_cap', [(0.0, LZ + 0.2), (0.032, LZ + 0.2), (0.032, LZ + 0.245), (0.012, LZ + 0.262), (0.0, LZ + 0.262)], 20, 'brass_lamp', uv='ring')
    cord = L.tube('lamp_cord', [(0, 0, LZ + 0.26), (0, 0, TOP - 0.05)], 0.0045, 6, 'iron_cord', caps=False)
    lamp = L.join('lamp', [shade, inner, bulb, cap, cord])
    L.props(lamp, cast=0, lamp_z=LZ)

    # ── 植物 ──
    rnd = random.Random(31)

    def pot(name, r, h):
        return L.lathe(name, [(0.0, 0.0), (r * 0.72, 0.0), (r * 0.76, 0.012), (r * 0.98, h - 0.035), (r, h - 0.012), (r * 0.985, h), (r * 0.9, h), (r * 0.88, h - 0.03), (0.0, h - 0.035)], 24, 'ceramic_pot', sharp=36, uv='ring')

    def plant_a():                              # 高高的大葉（芭蕉、天堂鳥那一類）
        dark, mid = [], []
        for i in range(8):
            ln = 1.05 + rnd.random() * 0.85
            v, f = L.leaf(ln, 0.26 + rnd.random() * 0.14, bend=0.22 + rnd.random() * 0.32, fold=0.2, seg=7, droop=rnd.random() * 0.28)
            v = L.place(v, yaw=L.TAU * i / 8 + rnd.random() * 0.5, tilt=0.1 + rnd.random() * 0.34, roll=0, offset=(0, 0, 0.36 + rnd.random() * 0.25))
            (dark if i % 3 else mid).append((v, f))
        stems = [L.tube('st%d' % i, [(0, 0, 0.3), (0.03 * math.cos(i * 2.1), 0.03 * math.sin(i * 2.1), 0.62)], 0.012, 5, 'leaf_stem', caps=False) for i in range(3)]
        obs = [pot('pa', 0.26, 0.38), L.soup('la', dark, 'leaf_dark', sharp=None), L.soup('lb', mid, 'leaf_mid', sharp=None)] + stems
        return L.join('plant_a', obs)

    def plant_b():                              # 低矮、往外垂的一叢（蕨、龍舌蘭那一類）
        dark, mid = [], []
        for i in range(16):
            ln = 0.5 + rnd.random() * 0.42
            v, f = L.leaf(ln, 0.085 + rnd.random() * 0.05, bend=0.75 + rnd.random() * 0.5, fold=0.3, seg=6, droop=0.5 + rnd.random() * 0.5, tip=0.7)
            v = L.place(v, yaw=L.TAU * i / 16 + rnd.random() * 0.3, tilt=0.15 + rnd.random() * 0.5, offset=(0, 0, 0.3))
            (dark if i % 2 else mid).append((v, f))
        return L.join('plant_b', [pot('pb', 0.21, 0.3), L.soup('la', dark, 'leaf_dark', sharp=None), L.soup('lb', mid, 'leaf_mid', sharp=None)])

    def plant_c():                              # 細幹的小樹：寬葉一片一片往上
        dark, mid = [], []
        trunk = [(0.0, 0.0, 0.3), (0.02, 0.01, 0.8), (-0.015, 0.02, 1.3), (0.01, -0.01, 1.75), (0.0, 0.0, 2.05)]
        for i in range(17):
            t = 0.28 + 0.72 * i / 16
            z = 0.3 + (2.05 - 0.3) * t
            v, f = L.leaf(0.3 + rnd.random() * 0.14, 0.2 + rnd.random() * 0.07, bend=0.5, fold=0.16, seg=5, droop=0.5, tip=0.95)
            v = L.place(v, yaw=i * 2.4 + rnd.random() * 0.4, tilt=0.75 + rnd.random() * 0.4, offset=(0, 0, z))
            (dark if i % 3 else mid).append((v, f))
        tr = L.tube('tr', trunk, 0.017, 6, 'leaf_stem', caps=False, radii=[0.022, 0.019, 0.016, 0.012, 0.008])
        return L.join('plant_c', [pot('pc', 0.2, 0.34), tr, L.soup('la', dark, 'leaf_dark', sharp=None), L.soup('lb', mid, 'leaf_mid', sharp=None)])

    def vine():                                 # 從簷口垂下來的藤
        dark = []
        z, x, y = 0.0, 0.0, 0.0
        pts = [(0, 0, 0)]
        for i in range(13):
            z -= 0.1 + rnd.random() * 0.03
            x += (rnd.random() - 0.5) * 0.05
            y += (rnd.random() - 0.5) * 0.05
            pts.append((x, y, z))
            v, f = L.leaf(0.09 + rnd.random() * 0.05, 0.07 + rnd.random() * 0.03, bend=0.4, fold=0.2, seg=3, tip=1.0)
            dark.append((L.place(v, yaw=i * 2.2 + rnd.random(), tilt=1.9 + rnd.random() * 0.5, offset=(x, y, z)), f))
        return L.join('vine', [L.tube('vs', pts, 0.004, 4, 'leaf_stem', caps=False), L.soup('vl', dark, 'leaf_mid', sharp=None)])

    pa, pb, pc, vn = plant_a(), plant_b(), plant_c(), vine()
    for o in (pa, pb, pc):
        o.location = (AP - 0.62, 0, 0)
        L.apply_transform(o)
    vn.location = (AP - 0.14, 0, EAVE - 0.06)
    L.apply_transform(vn)
    # 擺在哪：角度（度）:縮放:自轉（度）。遠處（90° 附近）兩側高、中間留給窗景；近處的在鏡頭兩側當前景
    L.props(pa, inst_list='52:1.0:0,128:1.08:140,-28:0.92:60,208:0.96:250')
    L.props(pb, inst_list='74:1.0:0,106:0.9:90,30:1.1:200,150:1.05:300,-6:0.95:40,186:1.0:120,-40:1.1:10,220:1.0:70')
    L.props(pc, inst_list='16:1.0:0,164:1.06:180,-16:0.9:90,196:0.94:270')
    L.props(vn, inst_list='63:1.0:0,84:1.35:80,96:0.9:160,117:1.2:240,39:1.1:30,141:0.85:300,8:1.3:120,172:1.0:200,-28:1.15:60,208:0.95:10', cast=0)

    for o in (floor, bay, pane, rib, frame, dome_glass, lamp, pa, pb, pc, vn):
        o.parent = root
    L.export_glb(os.path.join(OUT, 'hall-rain.glb'))
    if PV:
        L.preview(os.path.join(PV, 'hall-rain.png'), cam_pos=(0, -6.6, 2.3), look=(0, 2, 1.9), lens=20, world=(0.04, 0.06, 0.06),
                  lights=[((0, 0, 1.9), 300, (1, 0.85, 0.6), 0.6), ((0, 9, 6), 2500, (0.75, 0.9, 0.9), 8.0), ((-5, -4, 5), 500, (0.8, 0.9, 1), 5.0)])
        L.preview(os.path.join(PV, 'hall-rain-plants.png'), cam_pos=(2.6, 1.2, 1.6), look=(AP - 0.6, 0, 0.9), lens=35, world=(0.08, 0.1, 0.1),
                  lights=[((2, -2, 3), 600, (1, 0.95, 0.85), 2.0), ((3, 3, 2.5), 300, (0.8, 0.9, 1), 3.0)])
    return root


# ══════════════════════════════════════════════════════════════════════════════
#  深海觀測室 Abyss Observatory：海底的玻璃穹頂、鉚接的粗肋、一圈矮艙壁、地上兩圈冷光
# ══════════════════════════════════════════════════════════════════════════════
def hall_abyss():
    import bmesh
    from mathutils import Matrix, noise
    L.reset()
    L.mat('concrete_floor', '#0e1822', rough=0.7)
    L.mat('emissive_floor', '#bfeaff', emission='#9fdcff', strength=5)
    L.mat('iron_rib', '#172330', metallic=0.85, rough=0.5)
    L.mat('iron_hull', '#101a25', metallic=0.8, rough=0.55)
    L.mat('copper_trim', '#8a5d44', metallic=1, rough=0.35)
    L.mat('emissive_dot', '#aee6ff', emission='#8fd8ff', strength=8)
    L.mat('clearGlass_dome', '#cfe8f5', rough=0.03, transmission=0.96, alpha=0.15)
    L.mat('rock_dark', '#0d1a24', rough=0.9)
    L.mat('leaf_kelp', '#123b3a', rough=0.6, two_sided=True)
    L.mat('fish_body', '#7fa9bf', metallic=0.3, rough=0.4, two_sided=True)
    R, BH = 5.8, 0.95                           # 穹頂半徑、艙壁高度（穹頂從這裡起拱）
    A0, A1 = -50.0, 230.0                       # 蓋到哪一段弧（鏡頭那一側留空）
    ARC, ST = (A1 - A0) * D2R, A0 * D2R
    root = L.empty('hall_abyss', radius=R, bulkhead=BH)

    floor = L.lathe('floor', [(0.0, 0.0), (2.2, 0.0), (4.2, 0.0), (R + 0.4, 0.0)], 64, 'concrete_floor', uv='top')
    glow = L.join('floor_glow', [L.lathe('fg%d' % i, [(r - 0.012, 0.0012), (r - 0.012, 0.003), (r + 0.012, 0.003), (r + 0.012, 0.0012)], 96, 'emissive_floor', uv='ring') for i, r in enumerate((2.72, 3.55))])
    L.props(glow, cast=0)

    # 艙壁：一圈矮牆（內側有一道凹槽）、銅色的壓頂
    hull = L.lathe('bulkhead', [(R - 0.02, 0.0), (R - 0.02, 0.2), (R + 0.04, 0.26), (R + 0.04, 0.62), (R - 0.02, 0.68), (R - 0.02, BH - 0.05), (R + 0.36, BH - 0.05), (R + 0.36, 0.0)], 72, 'iron_hull', sharp=30, uv='ring', arc=ARC, start=ST)
    L.fix_normals(hull)
    cope = L.lathe('coping', [(R - 0.07, BH - 0.05), (R - 0.07, BH - 0.01), (R - 0.05, BH + 0.012), (R + 0.3, BH + 0.012), (R + 0.36, BH - 0.01), (R + 0.36, BH - 0.05), (R - 0.07, BH - 0.05)], 72, 'copper_trim', sharp=30, uv='ring', arc=ARC, start=ST)
    wall = L.join('bulkhead', [hull, cope])
    # 凹槽裡一排儀表小燈（單元：一顆）
    dot = L.dome_cap('hull_light', 0.022, 'emissive_dot', seg=8, rings=2, squash=0.5, location=(R + 0.038, 0.0, 0.44), normal=(-1, 0, 0))
    L.props(dot, inst_n=29, inst_from=A0 + 5, inst_to=A1 - 5, cast=0)

    # 肋：沿著圓弧掃一條粗梁，內側兩排鉚釘
    CR = 0.92                                   # 頂圈半徑
    amax = math.acos(CR / R)
    N = 26
    path = [(R * math.cos(amax * i / N), BH + R * math.sin(amax * i / N)) for i in range(N + 1)]
    W, D = 0.17, 0.24
    beam = L.sweep_rect('rib_beam', [(x - 0.0, z) for (x, z) in path], W, D, 'iron_rib', bevel=0.012)
    beam.data.transform(Matrix.Translation((0, 0, 0)))
    rv = []
    steps = int(amax * R / 0.4)
    for k in range(1, steps):
        a = amax * k / steps
        nx, nz = -math.cos(a), -math.sin(a)                 # 朝室內
        cx, cz = (R - D / 2 - 0.001) * math.cos(a), BH + (R - D / 2 - 0.001) * math.sin(a)
        for sy in (-1, 1):
            rv.append(L.dome_cap('rv', 0.017, 'iron_rib', seg=6, rings=2, squash=0.55, location=(cx, sy * (W / 2 - 0.03), cz), normal=(nx, 0, nz)))
    # 肋腳：落在艙壁上的一塊底座
    foot = L.box('rib_foot', (0.34, 0.3, 0.16), (R - 0.05, 0, BH + 0.07), 'iron_rib', bevel=0.02, segments=1)
    rib = L.join('rib', [beam, foot] + rv)
    L.props(rib, inst_n=6, inst_from=-22.5, inst_to=202.5)

    # 兩圈橫向的環梁、頂上的艙口
    rings = []
    for k, el in enumerate((27.0, 56.0)):
        a = el * D2R
        r, z = R * math.cos(a), BH + R * math.sin(a)
        dr, dz = 0.09 * math.cos(a), 0.09 * math.sin(a)       # 梁的厚度方向沿著半徑
        tr, tz = 0.06 * math.sin(a), -0.06 * math.cos(a)      # 梁的寬度方向沿著切線
        prof = [(r - dr * 2 - tr, z - dz * 2 - tz), (r - dr * 2 + tr, z - dz * 2 + tz), (r + tr, z + tz), (r - tr, z - tz), (r - dr * 2 - tr, z - dz * 2 - tz)]
        rings.append(L.lathe('lr%d' % k, prof, 72, 'iron_rib', sharp=30, uv='ring', arc=ARC, start=ST))
    hz = BH + R * math.sin(amax)
    rings.append(L.lathe('hatch', [(CR + 0.1, hz - 0.2), (CR - 0.1, hz - 0.2), (CR - 0.1, hz - 0.02), (0.42, hz + 0.05), (0.42, hz - 0.03), (0.3, hz - 0.03), (0.3, hz + 0.09), (0.0, hz + 0.09)], 40, 'iron_rib', sharp=32, uv='ring'))
    rings.append(L.lathe('hatch_ring', [(0.3, hz - 0.045), (0.44, hz - 0.045), (0.44, hz - 0.03), (0.3, hz - 0.03)], 40, 'copper_trim', uv='ring'))
    frame = L.join('dome_frame', rings)
    # 玻璃：一片球面（只蓋 A0…A1）
    gp = [(R * math.cos(amax * i / 14) - 0.03, BH + R * math.sin(amax * i / 14)) for i in range(15)]
    glass = L.lathe('dome_glass', gp, 56, 'clearGlass_dome', sharp=None, uv='ring', arc=ARC, start=ST)
    L.props(glass, cast=0)

    # ── 窗外：岩石、海帶、魚（都是單元，位置由網頁端決定） ──
    rnd = random.Random(97)

    def rock(name, seed, sx, sy, sz):
        bm = bmesh.new()
        bmesh.ops.create_icosphere(bm, subdivisions=3, radius=1.0)
        for v in bm.verts:
            n = noise.noise(v.co * 1.1 + __import__('mathutils').Vector((seed, seed * 0.7, 3.1))) * 0.34 + noise.noise(v.co * 2.6 + __import__('mathutils').Vector((seed * 2.0, 1.0, 0.0))) * 0.13
            v.co *= 1.0 + n
            v.co.x *= sx
            v.co.y *= sy
            v.co.z = max(-0.25, v.co.z * sz)
        me = bpy.data.meshes.new(name)
        bm.to_mesh(me)
        bm.free()
        ob = bpy.data.objects.new(name, me)
        bpy.context.scene.collection.objects.link(ob)
        me.materials.append(bpy.data.materials['rock_dark'])
        L.finish(ob, smooth=True, sharp=60, uv='box')
        return ob
    ra, rb = rock('rock_a', 1.0, 1.5, 1.1, 0.75), rock('rock_b', 5.0, 0.9, 1.2, 1.25)
    L.props(ra, unit='rock')
    L.props(rb, unit='rock')
    # 海帶：一條細長、微微扭的帶子（長在原點、往上）
    kv, kf = [], []
    KS = 16
    for i in range(KS + 1):
        t = i / KS
        z = 3.6 * t
        w = 0.15 * (math.sin(math.pi * min(1.0, 0.06 + t * 0.9)) ** 0.5) + 0.02
        tw = t * 2.6
        ox = 0.3 * math.sin(t * 4.2) * t
        kv += [(ox - w * math.cos(tw), -w * math.sin(tw), z), (ox + w * math.cos(tw), w * math.sin(tw), z)]
        if i < KS:
            a = i * 2
            kf.append((a, a + 1, a + 3, a + 2))
    kelp = L.obj('kelp', kv, kf, 'leaf_kelp', smooth=True, sharp=None, uv='box')
    L.props(kelp, unit='kelp', height=3.6)
    # 魚：一個壓扁的紡錘＋尾巴（朝 +X 游）
    fv, ff = [], []
    FS, FR = 7, 6
    for i in range(FS + 1):
        t = i / FS
        x = 0.16 - 0.3 * t
        rr = 0.042 * math.sin(math.pi * (0.08 + 0.86 * t) ** 0.8) ** 0.9
        for k in range(FR):
            a = L.TAU * k / FR
            fv.append((x, rr * 0.42 * math.cos(a), rr * math.sin(a)))
    for i in range(FS):
        for k in range(FR):
            k2 = (k + 1) % FR
            ff.append((i * FR + k, i * FR + k2, (i + 1) * FR + k2, (i + 1) * FR + k))
    o = len(fv)
    fv += [(-0.13, 0, 0), (-0.2, 0, 0.055), (-0.2, 0, -0.055)]
    ff += [(o, o + 1, o + 2)]
    fish = L.obj('fish', fv, ff, 'fish_body', smooth=True, sharp=50, uv=None)
    L.props(fish, unit='fish')

    for o2 in (floor, glow, wall, dot, rib, frame, glass, ra, rb, kelp, fish):
        o2.parent = root
    L.export_glb(os.path.join(OUT, 'hall-abyss.glb'))
    if PV:
        L.preview(os.path.join(PV, 'hall-abyss.png'), cam_pos=(0.5, -6.6, 2.3), look=(4.2, 0.5, 2.6), lens=24, world=(0.02, 0.07, 0.12),
                  lights=[((0, 0, 4), 900, (0.7, 0.9, 1), 3.0), ((3, -3, 2), 300, (0.8, 0.95, 1), 3.0)])
    return root


BUILD = {'ocean': hall_ocean, 'rain': hall_rain, 'abyss': hall_abyss}


def main():
    random.seed(7)
    for k, fn in BUILD.items():
        if ONLY and ONLY != k:
            continue
        fn()


main()
