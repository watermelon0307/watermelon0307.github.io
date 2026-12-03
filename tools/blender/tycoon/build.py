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



# ═════════════════════════ 薔薇夜宴 ═════════════════════════
# 維多利亞哥德式小鎮：奶油色灰泥牆、黑石板屋頂、酒紅與黃銅點綴、暖黃燈窗。正面朝 -Y（網頁端朝街道）。
def gable(name, w, d, h, z, mat, ridge='Y'):
    """人字屋頂（三角柱）：ridge='Y'＝屋脊前後走向（三角形山牆朝正面），'X'＝屋脊左右走向。"""
    if ridge == 'Y':
        return B.extrude_outline(name, [(-w / 2, z), (w / 2, z), (0, z + h)], d, mat)
    o = B.extrude_outline(name, [(-d / 2, z), (d / 2, z), (0, z + h)], w, mat)
    return place(o, rot=(0, 0, 90))


def hip(name, w, d, h, z, mat, x=0.0, y=0.0):
    """四坡屋頂：矩形收成一條屋脊。"""
    rl = max(0.002, w - d)
    return B.loft(name, [B.rect_section(x, y, z, w, d), B.rect_section(x, y, z + h, rl, 0.002)], mat)


def mansard(name, w, d, h, z, mat, k=0.72, x=0.0, y=0.0):
    """馬薩式屋頂：陡坡收到較小的平頂。"""
    return B.loft(name, [B.rect_section(x, y, z, w, d), B.rect_section(x, y, z + h, w * k, d * k)], mat)


def spire(name, r, h, z, mat, sides=4, x=0.0, y=0.0):
    """尖塔頂：四角錐（面對齊 X/Y）或 n 角錐。"""
    o = lathe(name, [(0, z), (r * (math.sqrt(2) if sides == 4 else 1), z), (0, z + h)], sides, mat)
    if sides == 4:
        place(o, rot=(0, 0, 45))
    return place(o, (x, y, 0))


def facade_box(name, x, y, z, w, h, mat, t=0.03):
    """貼在正面（-Y）的一片：窗、門、招牌。y＝牆面的 y。"""
    return B.box(name, (w, t, h), (x, y - t / 2 + 0.004, z + h / 2), mat)


def arch_win(name, x, y, z, w, h, mat='emissive_window', t=0.03):
    """哥德尖拱窗（貼在 -Y 牆面）。"""
    o = B.extrude_outline(name, B.arch_outline(w, max(0.0, h - w * 0.866), n=4, base=z, cx=x), t, mat)
    return place(o, (0, y - t / 2 + 0.004, 0))


def pennant(name, x, y, z, s=1.0, mat='lacquer_owner'):
    """燕尾小旗（XZ 平面、朝 -Y）。"""
    pts = [(0, 0), (0.12 * s, 0.015 * s), (0.095 * s, 0.04 * s), (0.12 * s, 0.065 * s), (0, 0.075 * s)]
    return place(B.extrude_outline(name, pts, 0.008, mat), (x, y, z))


def rose_b1():                     # 小屋：黑石基座、奶油色牆、人字黑瓦屋頂、煙囪、暖窗、擁有者顏色的門
    o = [bbox_box('pl', 0.7, 0.64, 0.05, 0, 'blackStone', 0.012),
         bbox_box('w', 0.58, 0.5, 0.34, 0.05, 'plaster_sand'),
         gable('r', 0.7, 0.62, 0.3, 0.38, 'ceramic_black'),
         B.extrude_outline('gw', [(-0.29, 0.39), (0.29, 0.39), (0, 0.66)], 0.48, 'plaster_sand'),
         bbox_box('ch', 0.09, 0.09, 0.3, 0.5, 'blackStone_trim', x=0.17, y=0.08),
         facade_box('dr', 0, -0.25, 0.05, 0.12, 0.2, 'lacquer_owner'),
         facade_box('w1', -0.18, -0.25, 0.17, 0.1, 0.11, 'emissive_window'),
         facade_box('w2', 0.18, -0.25, 0.17, 0.1, 0.11, 'emissive_window'),
         place(B.cylinder('gw2', 0.045, 0.02, (0, 0, 0), seg=10, material='emissive_window'), (0, -0.245, 0.5), (90, 0, 0)),
         bbox_box('st', 0.2, 0.08, 0.025, 0.05, 'blackStone_trim', y=-0.29)]
    for k, sx in enumerate((-1, 1)):
        o.append(B.uvsphere('bu%d' % k, 0.06, (sx * 0.27, -0.3, 0.08), seg=7, rings=4, material='plastic_leaf'))
        o.append(B.uvsphere('ro%d' % k, 0.022, (sx * 0.27, -0.34, 0.13), seg=5, rings=3, material='ceramic_rose'))
    return kit(o, 'B1')


def rose_b2():                     # 洋房：兩層玫瑰灰泥、腰線、凸窗、馬薩式黑屋頂＋老虎窗、黃銅尖飾
    o = [bbox_box('pl', 0.78, 0.7, 0.05, 0, 'blackStone', 0.012),
         bbox_box('w', 0.64, 0.54, 0.6, 0.05, 'plaster_rose'),
         bbox_box('cor', 0.68, 0.58, 0.03, 0.36, 'lacquer_cream'),
         bbox_box('eav', 0.7, 0.6, 0.03, 0.65, 'lacquer_cream'),
         mansard('rf', 0.68, 0.58, 0.22, 0.68, 'ceramic_black', 0.7),
         bbox_box('rt', 0.48, 0.41, 0.02, 0.9, 'blackStone_trim'),
         bbox_box('bay', 0.24, 0.1, 0.5, 0.05, 'lacquer_cream', y=-0.31),
         facade_box('bw1', 0, -0.36, 0.13, 0.16, 0.16, 'emissive_window'),
         facade_box('bw2', 0, -0.36, 0.4, 0.16, 0.16, 'emissive_window'),
         bbox_box('bcap', 0.27, 0.13, 0.03, 0.55, 'lacquer_wine', y=-0.31),
         facade_box('dr', -0.21, -0.27, 0.05, 0.11, 0.2, 'lacquer_owner'),
         facade_box('w1', 0.21, -0.27, 0.12, 0.1, 0.16, 'emissive_window'),
         facade_box('w2', -0.21, -0.27, 0.42, 0.1, 0.16, 'emissive_window'),
         facade_box('w3', 0.21, -0.27, 0.42, 0.1, 0.16, 'emissive_window'),
         bbox_box('ch', 0.08, 0.08, 0.26, 0.76, 'blackStone_trim', x=0.22, y=0.14)]
    for k, sx in enumerate((-1, 1)):
        o.append(bbox_box('dm%d' % k, 0.1, 0.12, 0.1, 0.72, 'lacquer_cream', x=sx * 0.18, y=-0.24))
        o.append(place(gable('dmr%d' % k, 0.13, 0.14, 0.07, 0.82, 'ceramic_black'), (sx * 0.18, -0.24, 0)))
        o.append(facade_box('dmw%d' % k, sx * 0.18, -0.3, 0.73, 0.06, 0.07, 'emissive_window'))
        o.append(B.cylinder('fi%d' % k, 0.012, 0.08, (sx * 0.22, 0, 0.91), seg=6, material='brass', r2=0.002))
    return kit(o, 'B2')


def rose_b3():                     # 宅邸：酒紅主樓＋中央鐘樓（尖頂、擁有者旗）、四坡頂、尖拱窗、台階
    o = [bbox_box('pl', 0.9, 0.78, 0.06, 0, 'blackStone', 0.015),
         bbox_box('wl', 0.84, 0.5, 0.46, 0.06, 'lacquer_wine'),
         bbox_box('cr', 0.88, 0.54, 0.03, 0.52, 'lacquer_cream'),
         hip('rl', 0.88, 0.54, 0.2, 0.55, 'ceramic_black'),
         bbox_box('tw', 0.24, 0.24, 0.86, 0.06, 'lacquer_cream', y=-0.2),
         bbox_box('twc', 0.27, 0.27, 0.03, 0.9, 'blackStone_trim', y=-0.2),
         spire('tsp', 0.135, 0.36, 0.93, 'ceramic_black', y=-0.2),
         B.cylinder('fin', 0.01, 0.16, (0, -0.2, 1.27), seg=6, material='brass', r2=0.003),
         pennant('flag', 0.01, -0.2, 1.33),
         place(B.cylinder('clk', 0.06, 0.012, (0, 0, 0), seg=14, material='pearl_white'), (0, -0.322, 0.74), (90, 0, 0)),
         place(torus('clr', 0.066, 0.008, 0, seg=14, rseg=4, mat='brass'), (0, -0.33, 0.74), (90, 0, 0)),
         arch_win('dr', 0, -0.32, 0.06, 0.12, 0.22, 'emissive_warm'),
         bbox_box('stp', 0.3, 0.1, 0.03, 0.03, 'blackStone_trim', y=-0.36),
         arch_win('tw1', 0, -0.32, 0.42, 0.08, 0.16)]
    for k, sx in enumerate((-1, 1)):
        for j, z in enumerate((0.12, 0.32)):
            o.append(arch_win('w%d%d' % (k, j), sx * 0.24, -0.25, z, 0.08, 0.15))
            o.append(arch_win('v%d%d' % (k, j), sx * 0.37, -0.25, z, 0.06, 0.15))
    return kit(o, 'B3')


def rose_b4():                     # 莊園：石砌台地、奶油色主樓＋馬薩頂、兩座圓塔（酒紅尖頂、擁有者旗）、玻璃溫室、玫瑰樹籬
    o = [bbox_box('pl', 0.94, 1.0, 0.06, 0, 'blackStone', 0.015),
         bbox_box('wl', 0.7, 0.46, 0.56, 0.06, 'plaster_sand', y=0.12),
         bbox_box('cr', 0.74, 0.5, 0.03, 0.6, 'lacquer_wine', y=0.12),
         mansard('rf', 0.72, 0.48, 0.2, 0.63, 'ceramic_black', 0.68, y=0.12),
         bbox_box('rt', 0.49, 0.33, 0.02, 0.83, 'blackStone_trim', y=0.12),
         facade_box('dr', 0, -0.11, 0.06, 0.14, 0.22, 'lacquer_owner'),
         lathe('gh', [(0.0, 0.06), (0.17, 0.06), (0.17, 0.12), (0.15, 0.2), (0.1, 0.26), (0, 0.29)], 12, 'clearGlass'),
         torus('ghr', 0.17, 0.008, 0.12, seg=12, rseg=4, mat='brass'),
         B.uvsphere('ghp', 0.06, (0, 0, 0.1), seg=7, rings=4, material='plastic_leaf')]
    for p in o[-3:]:
        place(p, (0.0, -0.33, 0))
    for k, sx in enumerate((-1, 1)):
        x = sx * 0.36
        o.append(B.cylinder('tw%d' % k, 0.12, 0.78, (x, -0.1, 0.06), seg=12, material='plaster_sand'))
        o.append(B.cylinder('tb%d' % k, 0.135, 0.03, (x, -0.1, 0.84), seg=12, material='lacquer_cream'))
        o.append(place(lathe('ts%d' % k, [(0, 0.87), (0.14, 0.87), (0.06, 1.05), (0, 1.22)], 12, 'lacquer_wine'), (x, -0.1, 0)))
        o.append(B.cylinder('tf%d' % k, 0.008, 0.12, (x, -0.1, 1.2), seg=5, material='brass'))
        o.append(pennant('fl%d' % k, x, -0.1, 1.25, 0.9))
        for j, z in enumerate((0.2, 0.48)):
            o.append(arch_win('tw%d%d' % (k, j), x, -0.215, z, 0.06, 0.13))
        for j, z in enumerate((0.16, 0.4)):
            o.append(facade_box('w%d%d' % (k, j), sx * 0.15, -0.11, z, 0.09, 0.14, 'emissive_window'))
        o.append(bbox_box('hg%d' % k, 0.3, 0.07, 0.07, 0.06, 'plastic_leaf', 0.02, x=sx * 0.27, y=-0.44))
        for j in range(3):
            o.append(B.uvsphere('rs%d%d' % (k, j), 0.022, (sx * (0.16 + j * 0.1), -0.45, 0.14), seg=5, rings=3, material='ceramic_rose'))
    return kit(o, 'B4')


def rose_b5():                     # 藝術地標：黑石哥德教堂——雙塔尖頂、擁有者顏色的玫瑰窗、金色尖飾、飛扶壁
    o = [bbox_box('st1', 0.96, 1.06, 0.05, 0, 'marble', 0.01),
         bbox_box('st2', 0.86, 0.96, 0.05, 0.05, 'marble', 0.01),
         bbox_box('nv', 0.46, 0.78, 0.74, 0.1, 'blackStone_trim', y=0.06),
         gable('nr', 0.5, 0.8, 0.3, 0.84, 'ceramic_black'),
         bbox_box('fc', 0.5, 0.06, 0.9, 0.1, 'blackStone', y=-0.36),
         place(B.extrude_outline('fg', [(-0.25, 1.0), (0.25, 1.0), (0, 1.26)], 0.06, 'blackStone'), (0, -0.36, 0)),
         place(B.cylinder('rw', 0.11, 0.02, (0, 0, 0), seg=16, material='emissive_owner'), (0, -0.39, 0.74), (90, 0, 0)),
         place(torus('rwr', 0.11, 0.012, 0, seg=16, rseg=4, mat='gold'), (0, -0.405, 0.74), (90, 0, 0)),
         arch_win('dr', 0, -0.39, 0.1, 0.16, 0.34, 'emissive_candle'),
         B.cylinder('cf', 0.01, 0.12, (0, -0.36, 1.25), seg=5, material='gold')]
    for k, sx in enumerate((-1, 1)):
        x = sx * 0.3
        o.append(bbox_box('t%d' % k, 0.2, 0.2, 1.18, 0.1, 'blackStone', x=x, y=-0.3))
        o.append(bbox_box('tc%d' % k, 0.23, 0.23, 0.03, 1.28, 'gold', x=x, y=-0.3))
        o.append(spire('sp%d' % k, 0.11, 0.62, 1.31, 'blackStone_trim', x=x, y=-0.3))
        o.append(B.cylinder('sf%d' % k, 0.012, 0.14, (x, -0.3, 1.9), seg=6, material='gold', r2=0.002))
        for j, z in enumerate((0.2, 0.62, 1.0)):
            o.append(arch_win('tw%d%d' % (k, j), x, -0.4, z, 0.07, 0.17, 'emissive_window' if j < 2 else 'emissive_candle'))
        for j in range(3):
            y = -0.1 + j * 0.26
            fb = B.extrude_outline('fb%d%d' % (k, j), [(0, 0), (0.12, 0), (0.12, 0.08), (0, 0.62)], 0.05, 'blackStone')
            if sx < 0:
                place(fb, rot=(0, 0, 180))
            o.append(place(fb, (sx * 0.23, y, 0.1)))
            nw = arch_win('nw%d%d' % (k, j), 0, 0, 0.3, 0.07, 0.22, 'emissive_owner')
            place(nw, rot=(0, 0, 90 * sx))
            o.append(place(nw, (sx * 0.235, y + 0.13, 0)))
    return kit(o, 'B5')


def rose_pawn():                   # 棋子：黑漆皇后棋——黃銅底環、擁有者顏色的絲絨裙帶、珍珠頸、金冠＋發光寶石
    prof = [(0, 0), (0.3, 0), (0.31, 0.035), (0.29, 0.07), (0.22, 0.1), (0.2, 0.13), (0.15, 0.2), (0.12, 0.3), (0.1, 0.44), (0.09, 0.52), (0.13, 0.56), (0.14, 0.6), (0.1, 0.63), (0, 0.63)]
    mats = ['brass', 'brass', 'brass', 'lacquer_black', 'lacquer_owner', 'lacquer_owner', 'lacquer_black', 'lacquer_black', 'lacquer_black', 'pearl_white', 'pearl_white', 'pearl_white', 'pearl_white']
    body = lathe('body', prof, 24, None, mats=mats)
    head = B.uvsphere('head', 0.1, (0, 0, 0.7), seg=14, rings=8, material='lacquer_black')
    crown = lathe('crown', [(0.07, 0.76), (0.11, 0.78), (0.12, 0.86), (0.09, 0.84), (0.07, 0.8)], 15, 'gold',
                  radial=lambda i, t, r, z: r * (1 + (0.3 * max(0.0, math.cos(t * 5)) ** 2 if z > 0.83 else 0)))
    gem = B.uvsphere('gem', 0.045, (0, 0, 0.87), seg=8, rings=5, material='emissive_owner')
    return kit([body, head, crown, gem], 'PAWN')


def rose_decor():
    out = [kit([bbox_box('h', 0.62, 0.22, 0.26, 0, 'plastic_leaf', 0.05, seg=2)], 'HEDGE')]
    bush = [B.uvsphere('b0', 0.17, (0, 0, 0.14), seg=8, rings=5, material='plastic_leaf'),
            B.uvsphere('b1', 0.12, (0.13, 0.05, 0.1), seg=7, rings=4, material='plastic_leaf'),
            B.uvsphere('b2', 0.11, (-0.12, -0.04, 0.09), seg=7, rings=4, material='plastic_leaf')]
    for k, (x, y, z) in enumerate([(0.05, -0.15, 0.22), (-0.09, -0.1, 0.19), (0.16, -0.06, 0.18), (-0.02, 0.06, 0.3), (0.1, 0.1, 0.22), (-0.15, 0.06, 0.16)]):
        bush.append(B.uvsphere('r%d' % k, 0.038, (x, y, z), seg=6, rings=4, material='ceramic_rose'))
    out.append(kit(bush, 'ROSEBUSH'))
    lamp = [B.cylinder('lb', 0.05, 0.05, (0, 0, 0), seg=8, material='iron'),
            B.cylinder('lp', 0.018, 0.72, (0, 0, 0.05), seg=6, material='iron'),
            bbox_box('lg', 0.08, 0.08, 0.11, 0.77, 'emissive_candle'),
            spire('lc', 0.06, 0.07, 0.88, 'iron'),
            B.cylinder('lf', 0.006, 0.05, (0, 0, 0.95), seg=4, material='brass')]
    out.append(kit(lamp, 'LAMP'))
    bench = [bbox_box('s', 0.5, 0.16, 0.025, 0.16, 'walnut'), bbox_box('bk', 0.5, 0.025, 0.14, 0.22, 'walnut', y=0.07)]
    for sx in (-1, 1):
        bench.append(bbox_box('l%d' % (sx + 1), 0.025, 0.16, 0.16, 0, 'iron', x=sx * 0.22))
        bench.append(bbox_box('a%d' % (sx + 1), 0.025, 0.14, 0.03, 0.24, 'iron', x=sx * 0.24))
    out.append(kit(bench, 'BENCH'))
    # 童話馬車（沒有馬）：酒紅車廂、金色腰環、四個鐵輪、車燈；沿 X 軸前進
    body = lathe('cb', [(0, 0.12), (0.13, 0.13), (0.18, 0.2), (0.19, 0.3), (0.16, 0.39), (0.08, 0.44), (0, 0.45)], 12, 'lacquer_wine',
                 radial=lambda i, t, r, z: r * (1 + 0.08 * abs(math.cos(t * 3))))
    band = torus('cr', 0.185, 0.012, 0.3, seg=12, rseg=4, mat='gold')
    for p in (body, band):
        place(p, scale=(1.35, 1, 1))
    car = [body, band, B.cylinder('cw', 0.012, 0.06, (0, 0, 0.45), seg=6, material='gold'),
           bbox_box('cs', 0.5, 0.2, 0.03, 0.1, 'darkWood'),
           facade_box('cwn', 0, -0.17, 0.24, 0.12, 0.1, 'emissive_window'),
           bbox_box('lt', 0.04, 0.04, 0.05, 0.16, 'emissive_candle', x=0.27)]
    for k, (x, y) in enumerate([(-0.18, -0.13), (0.18, -0.13), (-0.18, 0.13), (0.18, 0.13)]):
        w = place(torus('w%d' % k, 0.085, 0.014, 0, seg=12, rseg=4, mat='iron'), rot=(90, 0, 0))
        car.append(place(w, (x, y, 0.095)))
    out.append(kit(car, 'CARRIAGE'))
    return out


def rose_kit():
    objs = [rose_b1(), rose_b2(), rose_b3(), rose_b4(), rose_b5(), rose_pawn()] + rose_decor()
    return objs, {'max_tris': 1500, 'closed': False, 'layout': (6, 1.3, 1.6)}


def rose_theatre():                # 薔薇劇院：哥德式大劇院——三個尖拱入口、大玫瑰窗、雙塔、天鵝絨布幕窗、燈泡遮棚
    o = [bbox_box('st', 3.4, 2.0, 0.1, 0, 'marble', 0.02),
         bbox_box('bd', 3.0, 1.6, 1.3, 0.1, 'plaster_sand', y=0.1),
         bbox_box('cr', 3.08, 1.68, 0.06, 1.4, 'lacquer_wine', y=0.1),
         hip('rf', 3.04, 1.64, 0.5, 1.46, 'ceramic_black', y=0.1),
         bbox_box('fc', 1.3, 0.08, 1.7, 0.1, 'plaster_sand', y=-0.72),
         place(B.extrude_outline('fg', [(-0.65, 1.8), (0.65, 1.8), (0, 2.35)], 0.08, 'lacquer_wine'), (0, -0.72, 0)),
         place(B.cylinder('rw', 0.36, 0.03, (0, 0, 0), seg=24, material='emissive_pink'), (0, -0.765, 1.3), (90, 0, 0)),
         place(torus('rwr', 0.37, 0.035, 0, seg=24, rseg=4, mat='gold'), (0, -0.78, 1.3), (90, 0, 0)),
         bbox_box('mq', 1.9, 0.36, 0.06, 0.78, 'lacquer_black', y=-0.92),
         bbox_box('mqf', 1.94, 0.02, 0.12, 0.74, 'gold', y=-1.1)]
    for k in range(10):
        o.append(B.uvsphere('bl%d' % k, 0.026, (-0.855 + k * 0.19, -1.11, 0.8), seg=4, rings=3, material='emissive_candle'))
    for k, x in enumerate((-0.42, 0, 0.42)):
        o.append(arch_win('dr%d' % k, x, -0.76, 0.1, 0.28 if x == 0 else 0.22, 0.6 if x == 0 else 0.5, 'emissive_warm'))
    for k, sx in enumerate((-1, 1)):
        x = sx * 1.25
        o.append(bbox_box('t%d' % k, 0.5, 0.5, 2.0, 0.1, 'plaster_sand', x=x, y=-0.55))
        o.append(bbox_box('tb%d' % k, 0.56, 0.56, 0.06, 2.1, 'lacquer_wine', x=x, y=-0.55))
        o.append(spire('ts%d' % k, 0.27, 0.9, 2.16, 'ceramic_black', x=x, y=-0.55))
        o.append(B.cylinder('tf%d' % k, 0.02, 0.2, (x, -0.55, 3.04), seg=6, material='gold', r2=0.003))
        for j, z in enumerate((0.3, 0.95, 1.55)):
            o.append(arch_win('tw%d%d' % (k, j), x, -0.8, z, 0.14, 0.34, 'emissive_window'))
        o.append(arch_win('cv%d' % k, sx * 0.82, -0.7, 0.75, 0.2, 0.46, 'velvet_red'))
        o.append(arch_win('cg%d' % k, sx * 0.82, -0.71, 0.75, 0.24, 0.5, 'gold', t=0.02))
    return o


def rose_clock():                  # 古董鐘樓：方形鐘樓（四面大鐘、指針）、尖頂、底下一間古董店（櫥窗、酒紅遮棚、招牌）
    o = [bbox_box('st', 2.2, 1.8, 0.08, 0, 'blackStone', 0.02),
         bbox_box('tw', 0.8, 0.8, 2.0, 0.08, 'blackStone_trim', y=0.25),
         bbox_box('tb', 0.9, 0.9, 0.08, 2.0, 'brass', y=0.25),
         bbox_box('tbx', 0.86, 0.86, 0.5, 2.08, 'plaster_sand', y=0.25),
         bbox_box('tc', 0.94, 0.94, 0.06, 2.58, 'lacquer_wine', y=0.25),
         spire('sp', 0.47, 1.1, 2.64, 'ceramic_black', y=0.25),
         B.cylinder('sf', 0.025, 0.28, (0, 0.25, 3.72), seg=6, material='gold', r2=0.004),
         bbox_box('sh', 1.9, 0.8, 0.7, 0.08, 'plaster_sand', y=-0.4),
         gable('shr', 1.98, 0.88, 0.32, 0.78, 'ceramic_black', ridge='X'),
         facade_box('win1', -0.5, -0.8, 0.22, 0.56, 0.36, 'emissive_window'),
         facade_box('win2', 0.5, -0.8, 0.22, 0.56, 0.36, 'emissive_window'),
         facade_box('dr', 0, -0.8, 0.08, 0.24, 0.46, 'lacquer_wine'),
         facade_box('sg', 0, -0.81, 0.62, 1.2, 0.12, 'lacquer_black'),
         facade_box('sgt', 0, -0.835, 0.65, 0.9, 0.06, 'gold')]
    aw = B.extrude_outline('aw', [(-0.95, 0), (0.95, 0), (0.95, 0.03), (-0.95, 0.03)], 0.3, 'lacquer_wine')
    place(aw, rot=(-20, 0, 0)); place(aw, (0, -0.94, 0.56)); o.append(aw)
    for k, rz in enumerate((0, 90, 180, 270)):
        face = place(B.cylinder('cf%d' % k, 0.28, 0.03, (0, 0, 0), seg=20, material='pearl_white'), (0, -0.43, 2.33), (90, 0, 0))
        ring = place(torus('cr%d' % k, 0.29, 0.025, 0, seg=20, rseg=4, mat='gold'), (0, -0.455, 2.33), (90, 0, 0))
        h1 = B.box('h1%d' % k, (0.025, 0.012, 0.2), (0, -0.47, 2.33 + 0.09), 'iron')
        h2 = B.box('h2%d' % k, (0.14, 0.012, 0.022), (0.06, -0.47, 2.33), 'iron')
        for p in (face, ring, h1, h2):
            place(p, rot=(0, 0, rz))
            place(p, (0, 0.25, 0))
        o += [face, ring, h1, h2]
    for k, sx in enumerate((-1, 1)):
        o.append(place(lathe('ur%d' % k, [(0, 0), (0.06, 0), (0.09, 0.08), (0.06, 0.18), (0.08, 0.24), (0, 0.24)], 8, 'pearl_gold'), (sx * 0.9, -0.98, 0.08)))
    return o


def rose_manor():                  # 永夜玫瑰莊園：大宅（中央塔、兩翼）、馬薩屋頂、整排暖窗、前院玫瑰花園、鐵門
    o = [bbox_box('st', 3.4, 2.6, 0.06, 0, 'blackStone', 0.02),
         bbox_box('mb', 1.4, 0.9, 1.2, 0.06, 'plaster_sand', y=0.6),
         mansard('mr', 1.46, 0.96, 0.4, 1.26, 'ceramic_black', 0.66, y=0.6),
         bbox_box('mc', 1.5, 1.0, 0.06, 1.22, 'lacquer_wine', y=0.6),
         bbox_box('ct', 0.5, 0.5, 1.9, 0.06, 'plaster_sand', y=0.1),
         bbox_box('ctc', 0.56, 0.56, 0.06, 1.96, 'lacquer_wine', y=0.1),
         spire('cts', 0.29, 0.8, 2.02, 'ceramic_black', y=0.1),
         B.cylinder('ctf', 0.02, 0.2, (0, 0.1, 2.82), seg=6, material='gold', r2=0.003),
         place(B.cylinder('ctw', 0.14, 0.02, (0, 0, 0), seg=16, material='emissive_pink'), (0, -0.16, 1.5), (90, 0, 0)),
         arch_win('dr', 0, -0.16, 0.06, 0.26, 0.5, 'emissive_warm'),
         bbox_box('pth', 0.4, 1.0, 0.012, 0.06, 'marble', y=-0.62)]
    for k, sx in enumerate((-1, 1)):
        x = sx * 1.05
        o.append(bbox_box('wg%d' % k, 0.9, 0.8, 0.8, 0.06, 'plaster_sand', x=x, y=0.5))
        o.append(hip('wr%d' % k, 0.96, 0.86, 0.36, 0.9, 'ceramic_black', x=x, y=0.5))
        o.append(bbox_box('wc%d' % k, 0.96, 0.86, 0.04, 0.86, 'lacquer_wine', x=x, y=0.5))
        for j in range(3):
            for i, z in enumerate((0.2, 0.52)):
                o.append(arch_win('w%d%d%d' % (k, j, i), x + (j - 1) * 0.27, 0.1, z, 0.1, 0.2))
        for i, z in enumerate((0.3, 0.75)):
            o.append(arch_win('m%d%d' % (k, i), sx * 0.45, 0.15, z, 0.12, 0.26))
        o.append(bbox_box('ch%d' % k, 0.14, 0.14, 0.5, 1.0, 'blackStone_trim', x=sx * 1.3, y=0.7))
        o.append(bbox_box('hd%d' % k, 0.5, 0.14, 0.16, 0.06, 'plastic_leaf', 0.04, x=sx * 0.45, y=-0.55))
        o.append(bbox_box('he%d' % k, 0.8, 0.14, 0.16, 0.06, 'plastic_leaf', 0.04, x=sx * 1.15, y=-0.3))
        for j in range(4):
            o.append(B.uvsphere('rb%d%d' % (k, j), 0.08, (sx * (0.32 + j * 0.3), -0.85, 0.12), seg=5, rings=3, material='plastic_leaf'))
            o.append(B.uvsphere('rr%d%d' % (k, j), 0.032, (sx * (0.32 + j * 0.3), -0.91, 0.19), seg=4, rings=3, material='ceramic_rose'))
        o.append(B.cylinder('gp%d' % k, 0.06, 0.5, (sx * 0.32, -1.15, 0.06), seg=8, material='blackStone_trim'))
        o.append(B.uvsphere('gl%d' % k, 0.05, (sx * 0.32, -1.15, 0.6), seg=6, rings=4, material='emissive_candle'))
    for k in range(9):
        o.append(B.cylinder('gb%d' % k, 0.008, 0.38, (-0.24 + k * 0.06, -1.15, 0.06), seg=4, material='iron'))
    o.append(bbox_box('gt', 0.56, 0.02, 0.02, 0.42, 'iron', y=-1.15))
    return o


def rose_gallery():                # 午夜美術館：深色大理石館身、白大理石六柱門廊與山牆、玻璃圓頂（黃銅環）、台階、門前兩盞燈
    o = [bbox_box('s1', 3.0, 2.4, 0.08, 0, 'marble', 0.02),
         bbox_box('s2', 2.7, 2.1, 0.08, 0.08, 'marble', 0.02),
         bbox_box('bd', 2.4, 1.5, 1.1, 0.16, 'marble_black', y=0.2),
         bbox_box('en', 2.5, 1.6, 0.08, 1.26, 'marble', y=0.2),
         bbox_box('pr', 2.0, 0.5, 0.06, 1.1, 'marble', y=-0.72),
         place(B.extrude_outline('pd', [(-1.05, 1.16), (1.05, 1.16), (0, 1.56)], 0.5, 'marble'), (0, -0.72, 0)),
         lathe('dm', [(0.62, 1.34), (0.62, 1.42), (0.56, 1.66), (0.42, 1.86), (0.22, 1.98), (0, 2.02)], 20, 'clearGlass'),
         torus('dr1', 0.62, 0.025, 1.42, seg=20, rseg=4, mat='brass'),
         B.cylinder('dmb', 0.66, 0.08, (0, 0, 1.26), seg=20, material='marble'),
         lathe('lan', [(0, 1.98), (0.09, 1.98), (0.08, 2.14), (0.0, 2.24)], 8, 'brass'),
         B.uvsphere('inner', 0.3, (0, 0, 1.4), seg=10, rings=6, material='emissive_violet'),
         facade_box('dr', 0, -0.55, 0.16, 0.36, 0.62, 'emissive_warm')]
    for p in o[6:11]:
        place(p, (0, 0.2, 0))
    for k in range(6):
        x = -0.85 + k * 0.34
        o.append(B.cylinder('c%d' % k, 0.07, 0.94, (x, -0.8, 0.16), seg=8, material='marble'))
        o.append(bbox_box('cb%d' % k, 0.17, 0.17, 0.05, 0.16, 'marble', x=x, y=-0.8))
        o.append(bbox_box('cc%d' % k, 0.17, 0.17, 0.05, 1.06, 'marble', x=x, y=-0.8))
    for k, sx in enumerate((-1, 1)):
        for j, x in enumerate((0.55, 0.98)):
            o.append(facade_box('pf%d%d' % (k, j), sx * x, -0.55, 0.42, 0.24, 0.32, 'gold'))
            o.append(facade_box('pi%d%d' % (k, j), sx * x, -0.57, 0.45, 0.18, 0.26, 'emissive_violet' if j == 0 else 'emissive_blue'))
        o.append(B.cylinder('lp%d' % k, 0.02, 0.7, (sx * 1.2, -1.02, 0.16), seg=6, material='iron'))
        o.append(bbox_box('lg%d' % k, 0.1, 0.1, 0.14, 0.86, 'emissive_candle', x=sx * 1.2, y=-1.02))
    return o


def rose_fountain():               # 玫瑰噴泉：兩層大理石水池、玻璃水面、中央玫瑰柱、四張長椅與燈
    o = [lathe('bs', [(0, 0), (1.3, 0), (1.32, 0.04), (1.3, 0.26), (1.18, 0.28), (1.16, 0.12), (0, 0.12)], 24, 'marble'),
         lathe('wt', [(0, 0.2), (1.17, 0.2), (1.17, 0.21), (0, 0.21)], 24, 'clearGlass_aqua'),
         lathe('cl', [(0, 0.12), (0.22, 0.12), (0.16, 0.3), (0.12, 0.8), (0.18, 0.86), (0, 0.86)], 12, 'marble'),
         lathe('b2', [(0.12, 0.8), (0.62, 0.86), (0.66, 0.96), (0.58, 0.98), (0.12, 0.92)], 20, 'marble'),
         lathe('w2', [(0, 0.93), (0.58, 0.93), (0.58, 0.94), (0, 0.94)], 20, 'clearGlass_aqua'),
         lathe('tp', [(0, 0.92), (0.1, 0.92), (0.07, 1.3), (0.12, 1.36), (0, 1.38)], 10, 'marble'),
         B.uvsphere('rose', 0.16, (0, 0, 1.48), seg=10, rings=6, material='ceramic_rose'),
         lathe('sp', [(0.02, 1.36), (0.2, 1.62), (0.35, 1.46), (0.42, 1.1), (0.4, 0.98), (0.38, 1.1), (0.3, 1.4), (0.18, 1.52), (0.0, 1.44)], 12, 'clearGlass_aqua', close=False)]
    for k in range(4):
        a = TAU * k / 4 + TAU / 8
        x, y = 1.75 * math.cos(a), 1.75 * math.sin(a)
        b = [bbox_box('s%d' % k, 0.6, 0.18, 0.03, 0.18, 'walnut'), bbox_box('bk%d' % k, 0.6, 0.03, 0.16, 0.24, 'walnut', y=0.08)]
        for sx in (-1, 1):
            b.append(bbox_box('l%d%d' % (k, sx + 1), 0.03, 0.18, 0.18, 0, 'iron', x=sx * 0.27))
        for p in b:
            place(p, rot=(0, 0, math.degrees(a) + 90))
            place(p, (x, y, 0))
        o += b
        x2, y2 = 1.75 * math.cos(a + TAU / 8), 1.75 * math.sin(a + TAU / 8)
        o.append(B.cylinder('lp%d' % k, 0.02, 0.75, (x2, y2, 0), seg=6, material='iron'))
        o.append(bbox_box('lg%d' % k, 0.09, 0.09, 0.12, 0.75, 'emissive_candle', x=x2, y=y2))
    return o


def rose_lm():
    sets = [('theatre', rose_theatre), ('clock', rose_clock), ('manor', rose_manor), ('gallery', rose_gallery), ('fountain', rose_fountain)]
    objs = []
    for k, fn in sets:
        o = B.join(fn(), 'SM_LM_' + k)
        B.finish(o, 38)
        objs.append(o)
    return objs, {'max_tris': 3200, 'closed': False, 'layout': (3, 4.2, 4.2)}


# ═════════════════════════ 新霓市 ═════════════════════════
# 夜裡的未來城市：深色玻璃與混凝土、鉻金屬收邊、霓虹燈條；擁有者顏色是 LED 燈帶（emissive_owner）或招牌。
def led_band(name, w, d, z, h, mat='emissive_owner', grow=0.012, x=0.0, y=0.0):
    """繞建築一圈的燈帶（比牆面大一點點）。"""
    return bbox_box(name, w + grow, d + grow, h, z, mat, x=x, y=y)


def win_rows(prefix, w, y, z0, z1, rows, cols, mat='emissive_window', ww=None, hh=None, x0=0.0):
    """正面（-Y）一格一格的窗。"""
    out = []
    cw, rh = w / cols, (z1 - z0) / rows
    for r in range(rows):
        for c in range(cols):
            out.append(facade_box('%s%d_%d' % (prefix, r, c), x0 - w / 2 + cw * (c + 0.5), y, z0 + rh * r + rh * 0.18, ww or cw * 0.62, hh or rh * 0.58, mat, t=0.02))
    return out


def neon_b0():                     # 路邊攤位：白色餐車＋擁有者顏色的條紋遮雨棚、霓虹小招牌、兩張高腳凳
    o = [bbox_box('ct', 0.46, 0.3, 0.3, 0.0, 'lacquer_white', 0.02),
         facade_box('ctw', 0, -0.15, 0.12, 0.38, 0.1, 'emissive_warm'),
         bbox_box('top', 0.5, 0.34, 0.025, 0.3, 'chrome'),
         B.cylinder('p1', 0.012, 0.32, (-0.21, 0.13, 0.32), seg=5, material='chrome'),
         B.cylinder('p2', 0.012, 0.32, (0.21, 0.13, 0.32), seg=5, material='chrome'),
         place(B.extrude_outline('aw', [(-0.27, 0), (0.27, 0), (0.27, 0.025), (-0.27, 0.025)], 0.42, 'lacquer_owner'), (0, -0.04, 0.62), (14, 0, 0)),
         facade_box('sg', 0, 0.14, 0.66, 0.34, 0.1, 'emissive_pink', t=0.03)]
    for k, sx in enumerate((-1, 1)):
        o.append(B.cylinder('st%d' % k, 0.008, 0.18, (sx * 0.14, -0.3, 0), seg=4, material='chrome'))
        o.append(B.cylinder('ss%d' % k, 0.045, 0.02, (sx * 0.14, -0.3, 0.18), seg=8, material='lacquer_black'))
    return kit(o, 'B0')


def neon_b1():                     # 獨立店鋪：淺色混凝土小店、整面落地窗、擁有者顏色遮雨棚與燈箱招牌
    o = [bbox_box('pl', 0.74, 0.66, 0.03, 0, 'concrete_dark'),
         bbox_box('w', 0.66, 0.56, 0.5, 0.03, 'concrete_light'),
         bbox_box('rf', 0.7, 0.6, 0.04, 0.53, 'chrome'),
         facade_box('gl', 0, -0.28, 0.05, 0.56, 0.3, 'emissive_window'),
         facade_box('mul', 0, -0.295, 0.05, 0.02, 0.3, 'iron', t=0.012),
         place(B.extrude_outline('aw', [(-0.33, 0), (0.33, 0), (0.33, 0.02), (-0.33, 0.02)], 0.16, 'lacquer_owner'), (0, -0.35, 0.38), (18, 0, 0)),
         facade_box('sg', 0, -0.285, 0.41, 0.46, 0.08, 'emissive_owner'),
         bbox_box('ac', 0.14, 0.12, 0.08, 0.57, 'brushedMetal', x=0.18, y=0.12)]
    return kit(o, 'B1')


def neon_b2():                     # 旗艦店：三層玻璃帷幕、每層一圈擁有者燈帶、屋頂大型燈箱
    o = [bbox_box('pl', 0.84, 0.76, 0.03, 0, 'concrete_dark'),
         bbox_box('core', 0.74, 0.64, 0.96, 0.03, 'lacquer_glass'),
         facade_box('lob', 0, -0.32, 0.03, 0.6, 0.26, 'emissive_white'),
         bbox_box('cap', 0.78, 0.68, 0.04, 0.99, 'chrome')]
    for k, z in enumerate((0.31, 0.63)):
        o.append(led_band('led%d' % k, 0.74, 0.64, z, 0.025))
    o += win_rows('w', 0.62, -0.32, 0.34, 0.95, 2, 4, 'emissive_window')
    o.append(bbox_box('bb', 0.5, 0.06, 0.24, 1.03, 'lacquer_black', y=0.1))
    o.append(facade_box('bbf', 0, 0.07, 1.06, 0.44, 0.18, 'emissive_pink'))
    for sx in (-1, 1):
        o.append(B.cylinder('bp%d' % (sx + 1), 0.012, 0.06, (sx * 0.2, 0.1, 0.99), seg=4, material='brushedMetal'))
    return kit(o, 'B2')


def neon_b3():                     # 生產工廠：鋸齒屋頂廠房、高煙囪（發光環）、捲門、擁有者顏色的安全色帶
    o = [bbox_box('pl', 0.9, 0.86, 0.03, 0, 'concrete_dark'),
         bbox_box('w', 0.82, 0.62, 0.36, 0.03, 'concrete', y=0.06),
         led_band('st', 0.82, 0.62, 0.09, 0.03, 'lacquer_owner', 0.008, y=0.06),
         facade_box('dr', -0.16, -0.25, 0.03, 0.26, 0.22, 'brushedMetal'),
         facade_box('drl', -0.16, -0.26, 0.26, 0.26, 0.02, 'emissive_warm', t=0.015),
         facade_box('of', 0.2, -0.25, 0.14, 0.26, 0.14, 'emissive_window'),
         B.cylinder('ch', 0.07, 1.1, (0.3, 0.24, 0.03), seg=10, material='concrete_light', r2=0.055),
         torus('chr', 0.062, 0.012, 0.95, seg=10, rseg=4, mat='emissive_owner'),
         torus('chr2', 0.066, 0.01, 0.6, seg=10, rseg=4, mat='emissive_red')]
    place(o[-2], (0.3, 0.24, 0)); place(o[-1], (0.3, 0.24, 0))
    for k in range(3):
        y = -0.25 + k * 0.2
        tooth = B.extrude_outline('t%d' % k, [(0, 0), (0.2, 0), (0, 0.16)], 0.8, 'concrete_light')
        place(tooth, rot=(0, 0, 90))
        place(tooth, (0, y, 0.39))
        o.append(tooth)
        o.append(B.box('tg%d' % k, (0.78, 0.012, 0.13), (0, y - 0.004, 0.465), 'emissive_cyan'))
    for k in range(3):
        o.append(B.cylinder('tk%d' % k, 0.06, 0.24, (-0.32 + k * 0.14, 0.38, 0.03), seg=10, material='brushedMetal'))
    return kit(o, 'B3')


def neon_b4():                     # 品牌總部：深色玻璃塔、四角擁有者燈條、樓層燈窗、屋頂皇冠與航空燈
    H = 1.9
    o = [bbox_box('pl', 0.86, 0.86, 0.04, 0, 'concrete_dark'),
         bbox_box('pod', 0.82, 0.82, 0.22, 0.04, 'concrete_light'),
         facade_box('lob', 0, -0.41, 0.04, 0.6, 0.18, 'emissive_white'),
         bbox_box('tw', 0.62, 0.62, H, 0.26, 'lacquer_glass'),
         bbox_box('cr', 0.66, 0.66, 0.05, 0.26 + H, 'chrome'),
         lathe('crown', [(0.0, 2.21), (0.26, 2.21), (0.2, 2.36), (0.0, 2.4)], 4, 'chrome'),
         B.cylinder('ant', 0.012, 0.3, (0, 0, 2.38), seg=5, material='brushedMetal'),
         B.uvsphere('beacon', 0.03, (0, 0, 2.7), seg=6, rings=4, material='emissive_red')]
    place(o[5], rot=(0, 0, 45))
    for sx in (-1, 1):
        for sy in (-1, 1):
            o.append(bbox_box('fin%d%d' % (sx + 1, sy + 1), 0.03, 0.03, H, 0.26, 'emissive_owner', x=sx * 0.31, y=sy * 0.31))
    o += win_rows('w', 0.5, -0.31, 0.34, 2.1, 7, 3, 'emissive_window', hh=0.08)
    return kit(o, 'B4')


def neon_b5():                     # 商業集團：三段退縮的摩天樓、擁有者燈帶、側面直立霓虹招牌、尖塔與發光頂、停機坪
    o = [bbox_box('pl', 0.94, 0.94, 0.04, 0, 'concrete_dark'),
         bbox_box('s1', 0.86, 0.86, 1.1, 0.04, 'lacquer_slate'),
         bbox_box('s2', 0.68, 0.68, 1.0, 1.14, 'lacquer_glass'),
         bbox_box('s3', 0.48, 0.48, 0.8, 2.14, 'lacquer_slate'),
         led_band('l1', 0.86, 0.86, 1.1, 0.04),
         led_band('l2', 0.68, 0.68, 2.1, 0.04),
         led_band('l3', 0.48, 0.48, 2.9, 0.04),
         B.cylinder('hp', 0.15, 0.06, (0, 0, 2.94), seg=12, material='chrome', r2=0.11),
         torus('hpr', 0.152, 0.012, 2.965, seg=12, rseg=4, mat='emissive_owner'),
         lathe('sp', [(0, 2.95), (0.05, 2.95), (0.012, 3.55), (0, 3.6)], 6, 'chrome'),
         B.uvsphere('top', 0.035, (0, 0, 3.6), seg=6, rings=4, material='emissive_owner'),
         facade_box('lob', 0, -0.43, 0.04, 0.6, 0.22, 'emissive_white'),
         bbox_box('vs', 0.05, 0.16, 0.9, 1.2, 'emissive_pink', x=0.37, y=-0.18)]
    o += win_rows('a', 0.74, -0.43, 0.3, 1.08, 3, 4, 'emissive_window', hh=0.1)
    o += win_rows('b', 0.58, -0.34, 1.18, 2.1, 4, 4, 'emissive_blue', hh=0.09)
    o += win_rows('c', 0.4, -0.24, 2.18, 2.9, 3, 3, 'emissive_window', hh=0.09)
    return kit(o, 'B5')


def neon_pawn():                   # 棋子：白色膠囊小機器人、擁有者顏色的發光面罩、鉻底座、天線燈
    prof = [(0, 0), (0.3, 0), (0.31, 0.03), (0.28, 0.07), (0.2, 0.09), (0.17, 0.14), (0.16, 0.36), (0.18, 0.46), (0.19, 0.56), (0.18, 0.66), (0.14, 0.74), (0.08, 0.79), (0, 0.8)]
    mats = ['chrome', 'chrome', 'chrome', 'lacquer_white', 'lacquer_white', 'lacquer_white', 'lacquer_white', 'lacquer_white', 'lacquer_white', 'lacquer_white', 'lacquer_white', 'lacquer_white']
    body = lathe('body', prof, 24, None, mats=mats)
    visor = lathe('visor', [(0.186, 0.5), (0.196, 0.54), (0.196, 0.6), (0.186, 0.64)], 24, 'emissive_owner', close=False,
                  radial=lambda i, t, r, z: r if math.sin(t) < -0.2 else r * 0.9)
    ring = torus('belt', 0.172, 0.02, 0.3, seg=20, rseg=4, mat='lacquer_owner')
    ant = B.cylinder('ant', 0.01, 0.14, (0.06, 0, 0.76), seg=5, material='chrome')
    tip = B.uvsphere('tip', 0.025, (0.06, 0, 0.91), seg=6, rings=4, material='emissive_owner')
    return kit([body, visor, ring, ant, tip], 'PAWN')


def neon_decor():
    out = []
    t = [bbox_box('tw', 0.6, 0.6, 2.2, 0, 'lacquer_glass'), bbox_box('cp', 0.64, 0.64, 0.04, 2.2, 'chrome'),
         bbox_box('led', 0.62, 0.62, 0.03, 1.4, 'emissive_blue')]
    t += win_rows('w', 0.5, -0.3, 0.1, 2.1, 8, 3, 'emissive_window', hh=0.07)
    out.append(kit(t, 'TOWER_S'))
    tree = [B.cylinder('tr', 0.035, 0.3, (0, 0, 0), seg=6, material='walnut', r2=0.025),
            B.uvsphere('c0', 0.2, (0, 0, 0.42), seg=8, rings=5, material='plastic_leaf'),
            B.uvsphere('c1', 0.14, (0.1, 0.05, 0.55), seg=7, rings=4, material='plastic_leaf'),
            B.cylinder('pot', 0.12, 0.08, (0, 0, 0), seg=8, material='concrete_light')]
    out.append(kit(tree, 'TREE'))
    sg = [B.cylinder('p1', 0.02, 0.7, (-0.25, 0, 0), seg=6, material='iron'), B.cylinder('p2', 0.02, 0.7, (0.25, 0, 0), seg=6, material='iron'),
          bbox_box('fr', 0.66, 0.06, 0.36, 0.62, 'iron'),
          facade_box('f1', 0, -0.03, 0.65, 0.6, 0.3, 'emissive_pink'),
          place(facade_box('f2', 0, -0.03, 0.65, 0.6, 0.3, 'emissive_blue'), rot=(0, 0, 180))]
    out.append(kit(sg, 'SIGN'))
    body = B.loft('cb', [B.rect_section(0, 0, 0.06, 0.5, 0.24), B.rect_section(0, 0, 0.16, 0.52, 0.25), B.rect_section(0.02, 0, 0.2, 0.46, 0.24)], 'lacquer_owner')
    cab = B.loft('cc', [B.rect_section(0.01, 0, 0.2, 0.3, 0.22), B.rect_section(0.03, 0, 0.3, 0.2, 0.18)], 'lacquer_glass')
    car = [body, cab]
    for k, (x, y) in enumerate([(-0.16, -0.12), (0.16, -0.12), (-0.16, 0.12), (0.16, 0.12)]):
        car.append(place(B.cylinder('wh%d' % k, 0.055, 0.04, (0, 0, -0.02), seg=10, material='plastic_black'), (x, y, 0.055), (90, 0, 0)))
    for sy in (-1, 1):
        car.append(bbox_box('hl%d' % (sy + 1), 0.015, 0.05, 0.03, 0.11, 'emissive_white', x=0.258, y=sy * 0.08))
        car.append(bbox_box('tl%d' % (sy + 1), 0.015, 0.05, 0.03, 0.11, 'emissive_red', x=-0.252, y=sy * 0.08))
    out.append(kit(car, 'CAR'))
    return out


def neon_kit():
    objs = [neon_b0(), neon_b1(), neon_b2(), neon_b3(), neon_b4(), neon_b5(), neon_pawn()] + neon_decor()
    return objs, {'max_tris': 1500, 'closed': False, 'layout': (6, 1.3, 1.6)}


def neon_tower():                  # 霓虹金融中心：最高的雙塔、空橋、皇冠燈環、尖塔
    o = [bbox_box('pl', 3.0, 2.4, 0.08, 0, 'concrete_dark'),
         bbox_box('pod', 2.6, 1.8, 0.5, 0.08, 'concrete_light'),
         facade_box('lob', 0, -0.9, 0.08, 1.6, 0.36, 'emissive_white'),
         bbox_box('br', 0.7, 0.4, 0.2, 2.6, 'chrome'),
         facade_box('brl', 0, -0.2, 2.62, 0.66, 0.06, 'emissive_cyan')]
    for k, sx in enumerate((-1, 1)):
        x, H = sx * 0.7, 3.3 if sx < 0 else 2.8
        o.append(bbox_box('t%d' % k, 0.9, 0.9, H, 0.58, 'lacquer_glass', x=x))
        o.append(bbox_box('tc%d' % k, 0.94, 0.94, 0.06, 0.58 + H, 'chrome', x=x))
        o.append(led_band('tl%d' % k, 0.9, 0.9, 0.58 + H - 0.3, 0.05, 'emissive_blue', x=x))
        o.append(place(lathe('sp%d' % k, [(0, 0.64 + H), (0.3, 0.64 + H), (0.06, 1.4 + H), (0, 1.5 + H)], 4, 'chrome'), (x, 0, 0), (0, 0, 45)))
        o.append(B.uvsphere('bc%d' % k, 0.05, (x, 0, 1.52 + H), seg=6, rings=4, material='emissive_red'))
        for sy in (-1, 1):
            o.append(bbox_box('f%d%d' % (k, sy + 1), 0.04, 0.04, H, 0.58, 'emissive_violet', x=x + 0.45 * sx, y=sy * 0.45))
        o += win_rows('w%d' % k, 0.76, -0.45, 0.7, 0.4 + H, 10, 3, 'emissive_window', hh=0.13, x0=x)
    return o


def neon_alley():                  # 舊巷市集：一排老公寓、紅燈籠串、直立招牌、攤販棚
    o = [bbox_box('pl', 3.2, 1.8, 0.06, 0, 'concrete_dark')]
    cols = ['plaster_sand', 'plaster_rose', 'concrete_light', 'plaster']
    for k in range(4):
        x, H = -1.2 + k * 0.8, [1.3, 1.6, 1.15, 1.45][k]
        o.append(bbox_box('b%d' % k, 0.76, 0.9, H, 0.06, cols[k], x=x, y=0.3))
        o.append(bbox_box('rf%d' % k, 0.8, 0.94, 0.04, 0.06 + H, 'concrete_dark', x=x, y=0.3))
        o += win_rows('w%d' % k, 0.6, -0.15, 0.5, H - 0.05, 3 if H > 1.3 else 2, 2, 'emissive_warm', hh=0.16, x0=x)
        o.append(facade_box('sh%d' % k, x, -0.15, 0.06, 0.6, 0.3, 'emissive_window'))
        o.append(bbox_box('vs%d' % k, 0.05, 0.12, 0.6, 0.55, ['emissive_red', 'emissive_lime', 'emissive_sign', 'emissive_cyan'][k], x=x + 0.34, y=-0.25))
        o.append(place(B.extrude_outline('aw%d' % k, [(-0.36, 0), (0.36, 0), (0.36, 0.02), (-0.36, 0.02)], 0.3, ['lacquer_red', 'lacquer_teal', 'lacquer_gold', 'lacquer_blue'][k]), (x, -0.3, 0.42), (16, 0, 0)))
        o.append(bbox_box('ac%d' % k, 0.16, 0.1, 0.1, 0.8, 'brushedMetal', x=x - 0.2, y=-0.2))
    for k in range(13):
        x = -1.5 + k * 0.25
        o.append(B.uvsphere('ln%d' % k, 0.05, (x, -0.65, 1.0 + 0.06 * math.cos(k * 0.9)), seg=6, rings=4, material='emissive_red'))
    o.append(place(B.cylinder('wire', 0.006, 3.1, (0, 0, 0), seg=4, material='iron'), (-1.55, -0.65, 1.06), (0, 90, 0)))
    for k in range(3):
        x = -0.9 + k * 0.9
        o.append(bbox_box('st%d' % k, 0.4, 0.24, 0.22, 0.06, 'lacquer_white', x=x, y=-0.75))
        o.append(place(B.extrude_outline('sa%d' % k, [(-0.24, 0), (0.24, 0), (0.24, 0.02), (-0.24, 0.02)], 0.3, 'lacquer_red' if k % 2 else 'lacquer_teal'), (x, -0.78, 0.5), (12, 0, 0)))
        for sx in (-1, 1):
            o.append(B.cylinder('sp%d%d' % (k, sx + 1), 0.01, 0.48, (x + sx * 0.18, -0.9, 0.06), seg=4, material='chrome'))
    return o


def neon_stage():                  # 星港娛樂：圓形演唱會場館（燈環）、大螢幕、探照燈塔
    o = [lathe('bowl', [(0, 0), (1.5, 0), (1.55, 0.1), (1.5, 0.7), (1.35, 0.8), (1.2, 0.78), (0, 0.78)], 28, 'lacquer_slate'),
         torus('r1', 1.52, 0.04, 0.45, seg=28, rseg=4, mat='emissive_pink'),
         torus('r2', 1.4, 0.03, 0.8, seg=28, rseg=4, mat='emissive_violet'),
         lathe('roof', [(1.36, 0.8), (1.2, 1.0), (0.8, 1.15), (0.3, 1.2), (0, 1.2)], 28, 'clearGlass_blue'),
         B.uvsphere('core', 0.36, (0, 0, 0.76), seg=12, rings=6, material='emissive_sign'),
         bbox_box('scr', 1.4, 0.08, 0.8, 0.9, 'lacquer_black', y=-1.66),
         facade_box('scrf', 0, -1.7, 0.95, 1.3, 0.7, 'emissive_blue')]
    for sx in (-1, 1):
        o.append(B.cylinder('lg%d' % (sx + 1), 0.04, 0.9, (sx * 0.55, -1.66, 0), seg=6, material='brushedMetal'))
        o.append(B.cylinder('sl%d' % (sx + 1), 0.05, 1.8, (sx * 1.45, -1.25, 0), seg=6, material='brushedMetal'))
        o.append(place(B.cylinder('sb%d' % (sx + 1), 0.12, 0.12, (0, 0, 0), seg=10, material='emissive_white'), (sx * 1.45, -1.25, 1.8), (30, 0, 0)))
    return o


def neon_lab():                    # 瀾核科技：白色研究所、發光圓頂、兩道旋轉環（靜態）、天線陣列
    o = [bbox_box('pl', 2.8, 2.4, 0.06, 0, 'concrete_dark'),
         bbox_box('bd', 2.2, 1.4, 0.7, 0.06, 'lacquer_white', 0.05, y=0.2),
         led_band('bl', 2.2, 1.4, 0.4, 0.04, 'emissive_cyan', y=0.2),
         facade_box('gl', 0, -0.5, 0.1, 1.8, 0.24, 'emissive_window'),
         lathe('dome', [(0.75, 0.76), (0.72, 1.0), (0.6, 1.25), (0.38, 1.42), (0, 1.5)], 24, 'clearGlass_blue'),
         B.uvsphere('core', 0.36, (0, 0, 1.08), seg=12, rings=8, material='emissive_cyan')]
    for p in o[4:6]:
        place(p, (0, 0.2, 0))
    r1 = place(torus('ring1', 0.95, 0.03, 0, seg=24, rseg=4, mat='chrome'), rot=(16, 0, 0))
    r2 = place(torus('ring2', 1.02, 0.025, 0, seg=24, rseg=4, mat='emissive_blue'), rot=(-10, 12, 0))
    o += [place(r1, (0, 0.2, 1.12)), place(r2, (0, 0.2, 1.06))]
    for k in range(3):
        x = 0.9 - k * 0.22
        o.append(B.cylinder('an%d' % k, 0.015, 0.5 + k * 0.15, (x, 0.65, 0.76), seg=5, material='brushedMetal'))
        o.append(B.uvsphere('at%d' % k, 0.03, (x, 0.65, 1.28 + k * 0.15), seg=6, rings=4, material='emissive_red'))
    return o


def neon_under():                  # 地下灰線：地鐵入口（玻璃頂、樓梯口發光）、巨大直立霓虹招牌、通風塔
    o = [bbox_box('pl', 2.6, 2.2, 0.06, 0, 'concrete_dark'),
         bbox_box('pit', 1.0, 1.2, 0.02, 0.06, 'emissive_violet', y=-0.2),
         bbox_box('wl', 1.1, 0.06, 0.4, 0.06, 'concrete', y=0.42),
         bbox_box('wr', 0.06, 1.3, 0.4, 0.06, 'concrete', x=-0.55, y=-0.2),
         bbox_box('wr2', 0.06, 1.3, 0.4, 0.06, 'concrete', x=0.55, y=-0.2),
         place(B.extrude_outline('cn', [(-0.62, 0.46), (0.62, 0.46), (0.62, 0.5), (0.0, 0.66), (-0.62, 0.5)], 1.4, 'clearGlass'), (0, -0.2, 0)),
         bbox_box('sgp', 0.12, 0.12, 2.4, 0.06, 'iron', x=0.95, y=0.6),
         bbox_box('sg', 0.1, 0.5, 1.6, 0.8, 'lacquer_black', x=0.95, y=0.6),
         bbox_box('sgf', 0.12, 0.44, 1.5, 0.85, 'emissive_violet', x=0.95, y=0.6),
         bbox_box('vt', 0.5, 0.5, 0.9, 0.06, 'concrete_light', x=-0.85, y=0.6),
         facade_box('vg', -0.85, 0.35, 0.3, 0.4, 0.5, 'iron_dark'),
         led_band('vl', 0.5, 0.5, 0.9, 0.04, 'emissive_lime', x=-0.85, y=0.6)]
    for k in range(5):
        o.append(bbox_box('stp%d' % k, 0.9, 0.16, 0.02, 0.07, 'concrete_light', y=-0.7 + k * 0.2))
    return o


def neon_wheel():                  # 海堤濱海：摩天輪（16 個車廂）、支架、碼頭木棧道、燈柱
    o = [bbox_box('pier', 3.0, 1.2, 0.08, 0, 'darkWood', y=-0.6),
         bbox_box('base', 1.4, 0.7, 0.1, 0.08, 'concrete_light', y=0.3)]
    R, cz = 1.4, 1.86
    rim = torus('rim', R, 0.035, 0, seg=32, rseg=4, mat='emissive_cyan')
    rim2 = torus('rim2', R * 0.96, 0.02, 0, seg=32, rseg=4, mat='chrome')
    hub = B.cylinder('hub', 0.16, 0.26, (0, 0, -0.13), seg=12, material='chrome')
    parts = [rim, rim2, hub]
    for k in range(8):
        parts.append(place(B.box('sp%d' % k, (R * 1.94, 0.02, 0.02), (0, 0, 0), 'chrome'), rot=(0, 0, 180 * k / 8)))
    for p in parts:
        place(p, rot=(90, 0, 0))
        place(p, (0, 0.3, cz))
    o += parts
    for k in range(16):
        a = TAU * k / 16
        x, z = R * math.cos(a), cz + R * math.sin(a)
        o.append(place(lathe('cab%d' % k, [(0, -0.12), (0.09, -0.1), (0.1, 0.0), (0.06, 0.08), (0, 0.1)], 8, 'emissive_pink' if k % 2 else 'emissive_window'), (x, 0.3, z - 0.1)))
    for sx in (-1, 1):
        for sy in (-1, 1):
            o.append(B.loft('lg%d%d' % (sx + 1, sy + 1), [B.rect_section(sx * 0.6, 0.3 + sy * 0.28, 0.18, 0.09, 0.09), B.rect_section(sx * 0.04, 0.3 + sy * 0.15, cz, 0.06, 0.06)], 'chrome'))
    for k in range(6):
        x = -1.25 + k * 0.5
        o.append(B.cylinder('lp%d' % k, 0.015, 0.5, (x, -1.12, 0.08), seg=5, material='iron'))
        o.append(B.uvsphere('lb%d' % k, 0.035, (x, -1.12, 0.6), seg=6, rings=4, material='emissive_warm'))
    return o


def neon_lm():
    sets = [('tower', neon_tower), ('alley', neon_alley), ('stage', neon_stage), ('lab', neon_lab), ('under', neon_under), ('wheel', neon_wheel)]
    objs = []
    for k, fn in sets:
        o = B.join(fn(), 'SM_LM_' + k)
        B.finish(o, 38)
        objs.append(o)
    return objs, {'max_tris': 3600, 'closed': False, 'layout': (3, 4.2, 4.2)}


ASSETS = {
    'ocean_kit': ('ocean_kit', ocean_kit),
    'ocean_lm': ('ocean_lm', ocean_lm),
    'rose_kit': ('rose_kit', rose_kit),
    'rose_lm': ('rose_lm', rose_lm),
    'neon_kit': ('neon_kit', neon_kit),
    'neon_lm': ('neon_lm', neon_lm),
}

if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    bad = B.run(ASSETS, OUT, argv)
    sys.exit(1 if bad else 0)
