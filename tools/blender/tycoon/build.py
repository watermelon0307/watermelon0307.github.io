"""餘溫大富翁 · 三個世界的微縮城市模型（無頭 Blender 5.x，用共用的 tools/blender/w3dbl.py）。

單位：1 = 棋盤上一格的寬度（網頁端把整座城縮放到桌面上）。Blender Z 軸向上、正面朝 -Y；匯出成 glTF 的 Y 向上、正面朝 +Z。
原點都在接地面中心。物件名稱 SM_<模型>；一個 GLB 裡放同一組的好幾個模型（網頁端用名稱取出、做 InstancedMesh 或合併）。
材質用名稱標記（W3D.mat 的鍵或 鍵_變體），網頁端依名稱換成引擎材質；`*_owner` 是「擁有者顏色」（網頁端用每個實例的顏色上色）。

每個世界兩個檔：
  <世界>_kit.glb   房子 B1–B5（新霓市多一個 B0 路邊攤）、棋子 PAWN、交通工具、街景小物（全部 InstancedMesh）
  <世界>_lm.glb    5–6 座地標（網頁端依材質合併成少數幾個 draw call）

用法（在 repo 根目錄）：
  <blender-venv>/bin/python tools/blender/tycoon/build.py [ocean_kit ocean_lm rose_kit …] [--preview]
  python3 tools/blender/tycoon/quantize.py          # 建完一定要量化（int16 位置／int8 法線，檔案約剩 45%）
"""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.abspath(os.path.join(HERE, '..')))
import w3dbl as B  # noqa: E402

TAU = math.tau
OUT = os.path.abspath(os.path.join(HERE, '..', '..', '..', 'assets', 'models', 'tycoon'))


# ───────────────────────── 共用小工具 ─────────────────────────
def lathe(name, prof, seg, mat, radial=None, mats=None, close=True):
    return B.lathe(name, prof, seg=seg, material=mat, radial=radial, mats=mats, close=close)


def torus(name, R, r, z, seg=16, rseg=6, mat='brass'):
    prof = [(R + r * math.cos(TAU * k / rseg + math.pi), z + r * math.sin(TAU * k / rseg + math.pi)) for k in range(rseg + 1)]
    return B.lathe(name, prof, seg=seg, material=mat, close=False)


def prism(name, r, h, tip, sides=6, mat='acrylic_aqua', z=0.0, waist=1.0):
    """水晶：n 角柱＋尖頂（平面著色）。"""
    return B.lathe(name, [(0, z), (r, z), (r * waist, z + h), (0, z + h + tip)], seg=sides, material=mat)


def place(o, loc=(0, 0, 0), rot=(0, 0, 0), scale=None):
    return B.move(o, loc=loc, rot_deg=rot, scale=scale)


def bbox_box(name, w, d, h, z=0.0, mat='pearl', bev=0.0, seg=1, x=0.0, y=0.0):
    o = B.box(name, (w, d, h), (x, y, z + h / 2), mat)
    if bev > 0:
        B.bevel(o, bev, segments=seg, angle=30)
    return o


def ring_band(name, r_out, r_in, z0, z1, seg, mat):
    """扁平的環帶（不是圓管）：做色帶、燈帶。"""
    return B.lathe(name, [(r_in, z0), (r_out, z0), (r_out, z1), (r_in, z1), (r_in, z0)], seg=seg, material=mat, close=False)


def kit(objs, name):
    """把一個模型的零件合成一個物件（材質欄位自動合併）。"""
    o = B.join(objs, 'SM_' + name)
    B.finish(o, 38)
    return o


def stats_tris(o):
    return B.stats(o)['tris']


# ═════════════════════════ 深海夢遊 ═════════════════════════
def ocean_b1():                    # 觀景艙：珍珠底座＋光學玻璃小穹頂，裡面一顆擁有者顏色的燈
    base = lathe('b', [(0, 0), (0.34, 0), (0.36, 0.025), (0.355, 0.055), (0.32, 0.085), (0.27, 0.095), (0, 0.095)], 16, 'pearl')
    dome = lathe('d', [(0.265, 0.09), (0.26, 0.16), (0.225, 0.23), (0.15, 0.285), (0, 0.31)], 16, 'opticalGlass_aqua')
    lamp = B.uvsphere('l', 0.06, (0, 0, 0.16), seg=8, rings=5, material='emissive_owner')
    stem = B.cylinder('s', 0.018, 0.07, (0, 0, 0.09), seg=6, material='brass')
    return kit([base, dome, lamp, stem], 'B1')


def ocean_b2():                    # 水晶艙：六角底座＋主水晶＋兩支小水晶＋黃銅箍
    base = lathe('b', [(0, 0), (0.36, 0), (0.37, 0.04), (0.33, 0.085), (0, 0.085)], 6, 'pearl')
    col = lathe('c', [(0.215, 0.08), (0.235, 0.08), (0.235, 0.125), (0.215, 0.125)], 6, 'brass')
    main = prism('m', 0.2, 0.36, 0.2, 6, 'acrylic_aqua', z=0.12, waist=1.08)
    s1 = place(prism('s1', 0.085, 0.16, 0.1, 6, 'acrylic_lilac'), (0.22, -0.1, 0.06), (0, -18, 20))
    s2 = place(prism('s2', 0.07, 0.12, 0.08, 6, 'acrylic_aqua'), (-0.2, 0.12, 0.06), (14, 16, -30))
    band = ring_band('o', 0.335, 0.30, 0.03, 0.055, 6, 'emissive_owner')
    return kit([base, col, main, s1, s2, band], 'B2')


def ocean_b3():                    # 珍珠館：四根柱子撐起扇貝殼屋頂，頂上一顆珍珠
    base = lathe('b', [(0, 0), (0.4, 0), (0.41, 0.03), (0.38, 0.06), (0, 0.06)], 16, 'pearl')
    cols = []
    for k in range(4):
        a = TAU * (k + 0.5) / 4
        cols.append(B.cylinder('c%d' % k, 0.028, 0.42, (0.27 * math.cos(a), 0.27 * math.sin(a), 0.06), seg=8, material='ceramic'))
    ribs = 9
    shell = lathe('s', [(0.44, 0.47), (0.41, 0.53), (0.31, 0.6), (0.16, 0.65), (0, 0.67)], 18, 'pearl_rose',
                  radial=lambda i, t, r, z: r * (1 + 0.07 * abs(math.cos(t * ribs / 2))))
    under = lathe('u', [(0, 0.47), (0.43, 0.47), (0.43, 0.48), (0, 0.48)], 18, 'ceramic')
    pearl = B.uvsphere('p', 0.075, (0, 0, 0.74), seg=10, rings=6, material='pearl')
    lamp = B.cylinder('l', 0.05, 0.05, (0, 0, 0.06), seg=8, material='emissive_owner')
    return kit([base, *cols, shell, under, pearl, lamp], 'B3')


def ocean_b4():                    # 穹頂館：兩層環形基座＋大玻璃穹頂＋黃銅肋環，中央一座小塔
    base = lathe('b', [(0, 0), (0.44, 0), (0.45, 0.04), (0.42, 0.07), (0.4, 0.1), (0, 0.1)], 20, 'pearl')
    dome = lathe('d', [(0.39, 0.1), (0.385, 0.26), (0.34, 0.42), (0.24, 0.55), (0.12, 0.62), (0, 0.64)], 20, 'opticalGlass')
    r1 = torus('r1', 0.392, 0.014, 0.12, seg=20, rseg=4, mat='brass')
    r2 = torus('r2', 0.3, 0.012, 0.49, seg=16, rseg=4, mat='brass')
    tower = lathe('t', [(0, 0.1), (0.11, 0.1), (0.1, 0.36), (0.07, 0.42), (0, 0.44)], 10, 'ceramic')
    top = B.uvsphere('o', 0.045, (0, 0, 0.47), seg=8, rings=5, material='emissive_owner')
    crown = lathe('c', [(0, 0.63), (0.06, 0.63), (0.05, 0.68), (0, 0.72)], 8, 'brass')
    return kit([base, dome, r1, r2, tower, top, crown], 'B4')


def ocean_b5():                    # 海底地標：三層基座上一支螺旋尖塔，兩道黃銅環，頂端發光珍珠
    base = lathe('b', [(0, 0), (0.46, 0), (0.47, 0.04), (0.4, 0.08), (0.36, 0.14), (0.3, 0.16), (0, 0.16)], 20, 'pearl')
    rows = [(0.27, 0.16), (0.25, 0.35), (0.22, 0.6), (0.185, 0.85), (0.15, 1.1), (0.115, 1.35), (0.08, 1.6), (0.045, 1.8), (0, 1.98)]
    spire = lathe('s', rows, 12, 'pearl_aqua', radial=lambda i, t, r, z: r * (1 + 0.16 * math.cos(3 * t + z * 5.5)))
    r1 = torus('r1', 0.3, 0.018, 0.62, seg=18, rseg=4, mat='brass')
    r2 = torus('r2', 0.22, 0.014, 1.12, seg=16, rseg=4, mat='brass')
    orb = B.uvsphere('o', 0.075, (0, 0, 2.02), seg=10, rings=6, material='emissive_owner')
    return kit([base, spire, r1, r2, orb], 'B5')


def ocean_pawn():                  # 棋子：珍珠身體、擁有者顏色的腰帶、玻璃泡泡頭（裡面有一顆同色小燈）
    prof = [(0, 0), (0.3, 0), (0.315, 0.03), (0.3, 0.07), (0.24, 0.1), (0.2, 0.13), (0.2, 0.17), (0.15, 0.2), (0.105, 0.3), (0.09, 0.46), (0.1, 0.52), (0.14, 0.56), (0.13, 0.6), (0, 0.6)]
    mats = ['pearl', 'pearl', 'pearl', 'pearl', 'lacquer_owner', 'lacquer_owner', 'pearl', 'pearl', 'pearl', 'pearl', 'brass', 'brass', 'brass']
    body = lathe('body', prof, 24, None, mats=mats)
    head = lathe('head', [(0, 0.58), (0.1, 0.6), (0.16, 0.68), (0.165, 0.76), (0.14, 0.84), (0.08, 0.89), (0, 0.9)], 20, 'opticalGlass_aqua')
    core = B.uvsphere('core', 0.06, (0, 0, 0.74), seg=10, rings=6, material='emissive_owner')
    fin = B.extrude_outline('fin', [(-0.02, 0.86), (0.03, 0.86), (0.09, 0.98), (0.0, 0.95)], 0.02, 'pearl')
    return kit([body, head, core, fin], 'PAWN')


def ocean_train():                 # 海底列車的一節車廂：沿 X 軸的膠囊，中間一圈發光車窗
    prof = [(0, -0.5), (0.1, -0.49), (0.15, -0.44), (0.17, -0.34), (0.17, -0.2), (0.17, 0.2), (0.17, 0.34), (0.15, 0.44), (0.1, 0.49), (0, 0.5)]
    mats = ['chrome', 'chrome', 'lacquer_navy', 'lacquer_navy', 'emissive_window', 'lacquer_navy', 'lacquer_navy', 'chrome', 'chrome']
    car = lathe('car', prof, 14, None, mats=mats)
    place(car, (0, 0, 0), (0, 90, 0))
    place(car, (0, 0, 0.17))
    skid = bbox_box('k', 0.8, 0.1, 0.04, 0.0, 'chrome')
    return kit([car, skid], 'TRAIN')


def ocean_decor():
    out = []
    # 珊瑚枝：幾支錐形圓柱，往外散開
    parts = [B.cylinder('c0', 0.05, 0.42, (0, 0, 0), seg=6, material='ceramic_coral', r2=0.03)]
    for k, (a, tilt, h) in enumerate([(0, 34, 0.3), (120, 40, 0.26), (240, 30, 0.32), (60, 55, 0.18), (190, 58, 0.2)]):
        c = B.cylinder('c%d' % (k + 1), 0.035, h, (0, 0, 0), seg=6, material='ceramic_coral', r2=0.016)
        place(c, (0, 0, 0), (tilt, 0, a))
        place(c, (0.04 * math.cos(math.radians(a + 90)), 0.04 * math.sin(math.radians(a + 90)), 0.16 + 0.05 * (k % 2)))
        parts.append(c)
    for k in range(5):
        a = TAU * k / 5
        parts.append(B.uvsphere('t%d' % k, 0.03, (0.18 * math.cos(a), 0.18 * math.sin(a), 0.36 + 0.03 * (k % 2)), seg=6, rings=4, material='ceramic_coral'))
    out.append(kit(parts, 'CORAL'))
    # 扇珊瑚：一片薄扇
    fan_pts = [(0, 0)] + [(0.34 * math.cos(math.radians(a)), 0.05 + 0.34 * math.sin(math.radians(a))) for a in range(20, 161, 14)]
    fan = B.extrude_outline('f', fan_pts, 0.025, 'ceramic_fan')
    stem = B.cylinder('fs', 0.02, 0.08, (0, 0, 0), seg=6, material='ceramic_fan')
    out.append(kit([fan, stem], 'FAN'))
    # 海草：扭動的長條（雙面）
    g = B.grid('k', 0.1, 0.9, 1, 6, 'plastic_kelp', plane='XZ')
    B.deform(g, lambda v: (v.x + 0.06 * math.sin(v.z * 6.0), v.y + 0.03 * math.cos(v.z * 5.0), v.z))
    B.solidify(g, 0.012)
    out.append(kit([g], 'KELP'))
    # 岩石：壓扁、隨機凹凸的球
    rock = B.uvsphere('r', 0.3, (0, 0, 0.12), seg=9, rings=6, material='blackStone_reef')
    B.deform(rock, lambda v: (v.x * (1 + 0.18 * math.sin(v.y * 9)), v.y * (1 + 0.15 * math.cos(v.x * 7)), max(0.0, v.z * 0.62)))
    out.append(kit([rock], 'ROCK'))
    # 小水晶叢
    cr = [prism('x0', 0.06, 0.18, 0.08, 6, 'acrylic_aqua')]
    for k, (x, y, rx, ry) in enumerate([(0.08, 0.02, 20, 10), (-0.06, 0.06, -18, 14), (0.0, -0.08, 12, -22)]):
        cr.append(place(prism('x%d' % (k + 1), 0.04, 0.11, 0.06, 6, 'acrylic_lilac' if k % 2 else 'acrylic_aqua'), (x, y, 0), (rx, ry, 0)))
    out.append(kit(cr, 'CRYSTALS'))
    # 水母（網頁端成群地慢慢浮動）
    bell = lathe('jb', [(0, 0.3), (0.12, 0.28), (0.19, 0.2), (0.2, 0.12), (0.16, 0.1), (0, 0.16)], 14, 'emissive_jelly')
    tent = []
    for k in range(5):
        a = TAU * k / 5
        t = B.cylinder('jt%d' % k, 0.012, 0.3, (0.1 * math.cos(a), 0.1 * math.sin(a), -0.18), seg=4, material='emissive_jelly', r2=0.003)
        tent.append(t)
    out.append(kit([bell, *tent], 'JELLY'))
    # 魚（小魚群）
    fish = lathe('fb', [(0, -0.12), (0.035, -0.08), (0.045, 0.0), (0.03, 0.08), (0, 0.11)], 8, 'pearl_fish')
    place(fish, rot=(0, 90, 0))
    tail = B.extrude_outline('ft', [(0, 0), (0.07, 0.05), (0.07, -0.05)], 0.01, 'pearl_fish')
    place(tail, (0.1, 0, 0))
    out.append(kit([fish, tail], 'FISH'))
    return out


def ocean_kit():
    objs = [ocean_b1(), ocean_b2(), ocean_b3(), ocean_b4(), ocean_b5(), ocean_pawn(), ocean_train()] + ocean_decor()
    return objs, {'max_tris': 1400, 'closed': False, 'layout': (6, 1.3, 1.3)}


def ocean_station():               # 海底列車總站：月台＋玻璃拱頂（黃銅拱肋）＋鐘＋站牌
    o = []
    o.append(bbox_box('plat', 3.6, 1.3, 0.14, 0.0, 'pearl', 0.03))
    o.append(bbox_box('edge', 3.6, 0.08, 0.02, 0.14, 'emissive_cyan', 0, x=0, y=-0.6))
    # 拱頂：半圓柱玻璃（沿 X）
    arch = lathe('roof', [(0.62, -1.7), (0.62, 1.7)], 18, 'clearGlass_aqua', close=False)
    place(arch, (0, 0, 0), (0, 90, 0))
    B.bisect(arch, (0, 0, 0), (0, 0, -1), fill=False)
    place(arch, (0, 0, 0.16))
    o.append(arch)
    for k in range(6):
        x = -1.6 + k * 0.64
        rib = torus('rib%d' % k, 0.63, 0.022, 0.0, seg=20, rseg=4, mat='brass')
        place(rib, (0, 0, 0), (90, 0, 90))
        B.bisect(rib, (0, 0, 0), (0, 0, -1), fill=True)
        place(rib, (x, 0, 0.16))
        o.append(rib)
    post = B.cylinder('post', 0.035, 0.7, (1.2, -0.35, 0.14), seg=8, material='brass')
    clock = B.cylinder('clock', 0.13, 0.05, (0, 0, 0), seg=18, material='ceramic')
    place(clock, (1.2, -0.38, 0.95), (90, 0, 0))
    rim = torus('crim', 0.13, 0.015, 0.0, seg=18, rseg=4, mat='brass')
    place(rim, (1.2, -0.405, 0.95), (90, 0, 0))
    sign = bbox_box('sign', 0.9, 0.05, 0.2, 0.62, 'emissive_sign', 0, x=-0.9, y=-0.5)
    sp1 = B.cylinder('sp1', 0.02, 0.62, (-1.3, -0.5, 0.14), seg=6, material='brass')
    sp2 = B.cylinder('sp2', 0.02, 0.62, (-0.5, -0.5, 0.14), seg=6, material='brass')
    for k in range(3):
        o.append(bbox_box('bench%d' % k, 0.42, 0.14, 0.08, 0.14, 'oak', 0.01, x=-0.6 + k * 0.6, y=0.35))
    return o + [post, clock, rim, sign, sp1, sp2]


def ocean_jelly():                 # 水母花園：大玻璃穹頂罩著一座珊瑚花園（水母在網頁端另外放、會浮動）
    o = []
    o.append(lathe('base', [(0, 0), (1.5, 0), (1.53, 0.06), (1.48, 0.14), (1.4, 0.16), (0, 0.16)], 32, 'pearl'))
    o.append(lathe('sand', [(0, 0.16), (1.38, 0.16), (1.2, 0.2), (0.6, 0.24), (0, 0.25)], 24, 'plaster_sand'))
    o.append(lathe('dome', [(1.39, 0.16), (1.37, 0.5), (1.27, 0.88), (1.08, 1.2), (0.8, 1.45), (0.42, 1.6), (0, 1.65)], 32, 'opticalGlass'))
    o.append(torus('r0', 1.4, 0.03, 0.18, seg=32, rseg=4, mat='brass'))
    o.append(torus('r1', 1.1, 0.022, 1.18, seg=28, rseg=4, mat='brass'))
    o.append(lathe('cap', [(0, 1.62), (0.18, 1.62), (0.14, 1.7), (0, 1.78)], 12, 'brass'))
    for k in range(7):
        a = TAU * k / 7
        r = 0.55 + 0.35 * (k % 3) / 2
        c = B.cylinder('cor%d' % k, 0.05, 0.3 + 0.12 * (k % 3), (r * math.cos(a), r * math.sin(a), 0.2), seg=6, material='ceramic_coral' if k % 2 else 'ceramic_fan', r2=0.02)
        o.append(c)
        o.append(B.uvsphere('cb%d' % k, 0.06, (r * math.cos(a), r * math.sin(a), 0.5 + 0.12 * (k % 3)), seg=6, rings=4, material='ceramic_coral' if k % 2 else 'ceramic_fan'))
    o.append(lathe('lamp', [(0, 0.24), (0.1, 0.24), (0.06, 0.5), (0.0, 0.52)], 8, 'emissive_cyan'))
    return o


def ocean_palace():                # 水晶宮殿：珍珠基座、拱門，七支水晶塔
    o = []
    o.append(lathe('plinth', [(0, 0), (1.45, 0), (1.47, 0.08), (1.3, 0.14), (1.25, 0.3), (1.1, 0.34), (0, 0.34)], 8, 'pearl'))
    o.append(torus('trim', 1.27, 0.03, 0.31, seg=8, rseg=4, mat='brass'))
    spires = [(0, 0, 0.42, 1.9, 0.7), (0.62, 0.1, 0.24, 1.15, 0.42), (-0.55, 0.35, 0.22, 1.0, 0.4), (0.15, -0.66, 0.2, 0.9, 0.36),
              (-0.35, -0.5, 0.18, 0.78, 0.32), (0.5, 0.62, 0.17, 0.7, 0.3), (-0.75, -0.1, 0.15, 0.6, 0.28)]
    for k, (x, y, r, h, tip) in enumerate(spires):
        p = prism('sp%d' % k, r, h, tip, 6, 'acrylic_aqua' if k % 3 else 'opticalGlass_aqua', z=0.34, waist=0.86)
        place(p, (x, y, 0))
        o.append(p)
        o.append(place(ring_band('col%d' % k, r * 1.08, r * 0.7, 0.34, 0.42, 6, 'brass'), (x, y, 0)))
    # 正面拱門（三座）
    for k in range(3):
        x = -0.6 + k * 0.6
        a = B.extrude_outline('arch%d' % k, B.arch_outline(0.34, 0.3, n=6), 0.08, 'pearl')
        place(a, (x, -1.28, 0.34))
        o.append(a)
    o.append(B.uvsphere('heart', 0.12, (0, 0, 1.4), seg=10, rings=6, material='emissive_cyan'))
    return o


def ocean_coral():                 # 珊瑚商業街：弧形街道、四間泡泡小店、珊瑚拱門
    o = []
    o.append(bbox_box('street', 3.2, 1.2, 0.08, 0.0, 'plaster_sand', 0.02))
    o.append(bbox_box('walk', 3.0, 0.36, 0.02, 0.08, 'pearl', 0, y=-0.1))
    cols = ['lacquer_coral', 'lacquer_lilac', 'lacquer_mint', 'lacquer_gold']
    for k in range(4):
        x = -1.2 + k * 0.8
        o.append(lathe('pod%d' % k, [(0, 0.08), (0.28, 0.08), (0.3, 0.3), (0.24, 0.5), (0.12, 0.6), (0, 0.62)], 14, 'pearl'))
        place(o[-1], (x, 0.28, 0))
        aw = lathe('aw%d' % k, [(0.0, 0.42), (0.32, 0.34), (0.33, 0.32), (0.0, 0.4)], 10, cols[k])
        B.bisect(aw, (0, 0, 0), (0, 1, 0), fill=True)
        place(aw, (x, 0.12, 0))
        o.append(aw)
        o.append(place(bbox_box('win%d' % k, 0.26, 0.02, 0.16, 0.12, 'emissive_window'), (x, 0.0, 0)))
    for k in range(2):
        x = -1.5 + k * 3.0
        arc = torus('arc%d' % k, 0.6, 0.06, 0.0, seg=14, rseg=5, mat='ceramic_coral')
        place(arc, (0, 0, 0), (90, 0, 0))
        B.bisect(arc, (0, 0, 0), (0, 0, -1), fill=True)
        place(arc, (x, -0.2, 0.08), (0, 0, 90))
        o.append(arc)
    return o


def ocean_lab():                   # 深海觀察站：三腳架上的球艙、一圈舷窗燈、天線
    o = []
    o.append(lathe('pad', [(0, 0), (0.9, 0), (0.92, 0.05), (0.85, 0.09), (0, 0.09)], 16, 'concrete_sea'))
    for k in range(3):
        a = TAU * k / 3
        leg = B.cylinder('leg%d' % k, 0.04, 0.85, (0, 0, 0), seg=6, material='iron')
        place(leg, (0, 0, 0), (-18, 0, math.degrees(a) + 90))
        place(leg, (0.55 * math.cos(a), 0.55 * math.sin(a), 0.07))
        o.append(leg)
    o.append(B.uvsphere('pod', 0.55, (0, 0, 1.15), seg=20, rings=12, material='chrome_sub'))
    o.append(place(ring_band('belt', 0.565, 0.53, 1.08, 1.2, 20, 'emissive_cyan'), (0, 0, 0)))
    o.append(B.cylinder('mast', 0.025, 0.55, (0, 0, 1.68), seg=6, material='brass'))
    o.append(B.uvsphere('tip', 0.05, (0, 0, 2.25), seg=8, rings=5, material='emissive_warm'))
    hatch = B.cylinder('hatch', 0.16, 0.05, (0, 0, 0), seg=14, material='brass')
    place(hatch, (0, -0.55, 1.2), (90, 0, 0))
    o.append(hatch)
    return o


def scallop(name, r, ribs, mat, flat=0.32):
    """扇貝殼的一半：壓扁的球、放射狀的稜，只留 y<0 的那半（扇形，鉸鍊在 x 軸上）。"""
    sh = B.uvsphere(name, r, (0, 0, 0), seg=28, rings=10, material=mat)

    def f(v):
        t = math.atan2(v.y, v.x)
        k = 1 + 0.07 * abs(math.cos(t * ribs / 2))
        return (v.x * k, v.y * k, v.z * flat)
    B.deform(sh, f)
    B.bisect(sh, (0, 0, 0), (0, 1, 0), fill=True)
    B.bisect(sh, (0, 0, 0), (0, 0, -1), fill=True)
    return sh


def ocean_resort():                # 珍珠度假村：打開的大扇貝，裡面一顆大珍珠，前面木棧道
    o = []
    low = scallop('low', 1.25, 13, 'pearl_rose')
    o.append(low)
    top = scallop('top', 1.25, 13, 'pearl_rose')
    place(top, (0, 0, 0), (180, 0, 0))        # 翻過來：殼口朝下、扇面朝 +y
    place(top, (0, 0, 0), (180 - 58, 0, 0))   # 繞鉸鍊（x 軸）掀開
    place(top, (0, 0.02, 0.06))
    o.append(top)
    o.append(lathe('hinge', [(0, -0.12), (0.12, -0.12), (0.12, 0.12), (0, 0.12)], 10, 'pearl'))
    place(o[-1], (0, 0, 0), (0, 90, 0))
    place(o[-1], (0, 0.0, 0.06))
    o.append(B.uvsphere('pearl', 0.36, (0, -0.55, 0.34), seg=20, rings=12, material='pearl'))
    o.append(bbox_box('deck', 2.6, 0.46, 0.06, 0.0, 'oak', 0.01, y=-1.42))
    for k in range(6):
        o.append(B.cylinder('pile%d' % k, 0.03, 0.12, (-1.15 + k * 0.46, -1.62, -0.06), seg=6, material='oak'))
    return o


def ocean_lm():
    sets = [('station', ocean_station), ('jelly', ocean_jelly), ('palace', ocean_palace), ('coral', ocean_coral), ('lab', ocean_lab), ('resort', ocean_resort)]
    objs = []
    for k, fn in sets:
        parts = fn()
        o = B.join(parts, 'SM_LM_' + k)
        B.finish(o, 38)
        objs.append(o)
    return objs, {'max_tris': 2600, 'closed': False, 'layout': (3, 3.8, 3.8)}


ASSETS = {
    'ocean_kit': ('ocean_kit', ocean_kit),
    'ocean_lm': ('ocean_lm', ocean_lm),
}

if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    bad = B.run(ASSETS, OUT, argv)
    sys.exit(1 if bad else 0)
