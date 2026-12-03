"""月夜狼人 · 3D 哥德劇場（os/werewolf-theater.js）的家具與建築 —— 無頭 Blender（bpy 5.3）建模 → GLB。

跑法（虛擬環境見 tools/blender/w3dbl.py 檔頭；不需要 GUI）：
  <bpy 的 python> tools/blender/werewolf/build.py                 # 全部重建，並量化（quantize.py）
  <bpy 的 python> tools/blender/werewolf/build.py table chair      # 只做幾個
  加 --preview：用 Cycles 算預覽圖到 assets/models/werewolf/_preview/（不要 commit）
產出：assets/models/werewolf/*.glb、report.json

慣例（和其他 App 一樣）：公尺、Blender 的 Z 朝上、正面朝 −Y（匯出後是 three.js 的 +Z）；桌心在原點；
材質只靠名稱（W3D.mat 的鍵或「鍵_變體」，canvas_* 由網頁端自己畫）；重複擺放的東西（椅子、立牌、布幕、燭台）只匯出一份，
網頁端用 InstancedMesh 排。劇場的鏡頭在 −Y 那一側往 +Y 看，所以建築只做 +Y 那半圈（後牆＋兩側），鏡頭那一側是空的。
模型是所有人共用的靜態檔：不放任何遊戲資料。
"""
import sys, os, math, json
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))                     # tools/blender/ → w3dbl.py
import bpy
from mathutils import Vector, Matrix
import w3dbl as B
import quantize

APP = os.path.basename(HERE)
OUT = os.path.abspath(os.path.join(HERE, '..', '..', '..', 'assets', 'models', APP))
TAU = math.tau


def sockets():
    return [o for o in bpy.data.objects if o.name.startswith('SOCKET_')]


def clear_cuts():
    for o in list(bpy.data.objects):
        if o.name.startswith('cut_'):
            B.remove(o)


# ═════════════════════════ 1. 古董雕花圓桌 ═════════════════════════
# 半徑 1（網頁端依人數把 X／Z 縮放成 0.95–1.4）。餅皮花邊桌緣、黃銅鑲線、深色皮革桌心（中央一枚八角星鑲嵌，發牌的牌堆放在上面）、
# 桌裙一圈尖拱盲拱廊浮雕、車削柱腳＋四支彎腳、黃銅獸爪腳。
def build_table():
    R, H, T = 1.0, 0.78, 0.058
    LOBES, SEG = 36, 108
    zt, zb = H, H - T
    W, Br, L = 'darkWood', 'brass', 'leather_inlay'
    IN = 0.74                                   # 皮革桌心的半徑
    prof = [
        (0.0, zb), (R - 0.075, zb),
        (R - 0.036, zb + 0.014),
        (R - 0.027, zb + 0.022), (R - 0.017, zb + 0.022),
        (R - 0.004, zb + 0.030), (R, zb + 0.040), (R - 0.004, zb + 0.049),
        (R - 0.015, zt - 0.002), (R - 0.026, zt),
        (IN + 0.02, zt), (IN + 0.018, zt + 0.0014), (IN + 0.002, zt + 0.0014), (IN, zt - 0.0015),
        (0.0, zt - 0.0015),
    ]
    mats = [W] * 10 + [Br] * 3 + [L]
    amp = {4: 0.004, 5: 0.011, 6: 0.024, 7: 0.020, 8: 0.012, 9: 0.004}

    def scallop(i, th, r, z):
        a = amp.get(i)
        return r if not a else r - a * (1.0 - abs(math.cos(LOBES * th / 2.0)) ** 0.7)

    top = B.lathe('top', prof, SEG, radial=scallop, mats=mats)
    B.shade(top, 32)
    B.uv_lathe(top, 1.0)

    # 桌心的鑲嵌：一圈細銅環＋八角星（薄薄浮在皮革上 1.2 mm）
    ring = B.lathe('inlay_ring', [(0.30, zt - 0.0015), (0.30, zt + 0.0012), (0.312, zt + 0.0012), (0.312, zt - 0.0015)], 96, Br, close=False)
    star_pts = []
    for k in range(16):
        a = TAU * k / 16 + TAU / 32
        r = 0.205 if k % 2 == 0 else 0.085
        star_pts.append((r * math.cos(a), r * math.sin(a)))
    star = B.extrude_outline('inlay_star', star_pts, 0.0027, Br, axis='Z')
    B.move(star, (0, 0, zt - 0.0015))
    inner = B.extrude_outline('inlay_star2', [(0.11 * math.cos(TAU * k / 16 + TAU / 32) if k % 2 == 0 else 0.05 * math.cos(TAU * k / 16 + TAU / 32),
                                                0.11 * math.sin(TAU * k / 16 + TAU / 32) if k % 2 == 0 else 0.05 * math.sin(TAU * k / 16 + TAU / 32)) for k in range(16)], 0.0031, L, axis='Z')
    B.move(inner, (0, 0, zt - 0.0015), rot_deg=(0, 0, 11.25))
    B.uv_box(star, 0.5)
    B.uv_box(inner, 0.5)
    B.uv_box(ring, 0.5)

    # 桌裙：一圈帶，外面是 36 個尖拱盲拱廊（布林挖進去 12 mm），上下各一道小圓線腳
    AR = 0.84
    za, zc = zb - 0.135, zb
    apron = B.lathe('apron', [(0.0, za), (AR, za), (AR, zc), (0.0, zc)], 72, W)
    cut = B.extrude_outline('cut_arch', B.arch_outline(0.072, 0.03, 6, base=0.0), 0.024, W)
    B.move(cut, (AR, 0, za + 0.02), rot_deg=(0, 0, 90))
    pivot = B.empty('pivot', rot_deg=(0, 0, 10))
    B.array(cut, 36, offset_object=pivot)
    B.apply(cut)
    B.remove(pivot)
    B.boolean(apron, cut, transfer_materials=False)
    B.apply(apron)
    clear_cuts()
    bead = lambda z0, r0: B.lathe('bead', [(0.0, z0 - 0.009), (r0 - 0.004, z0 - 0.009), (r0 + 0.006, z0 - 0.004), (r0 + 0.008, z0), (r0 + 0.006, z0 + 0.004), (r0 - 0.004, z0 + 0.009), (0.0, z0 + 0.009)], 54, W)
    b1, b2 = bead(za, AR), bead(zc - 0.012, AR)
    apron = B.join([apron, b1, b2], 'apron')
    B.shade(apron, 40)
    B.uv_lathe(apron, 1.0)

    col = B.smooth_profile([
        (0.0, 0.105, 'c'), (0.096, 0.105, 'c'), (0.105, 0.118), (0.105, 0.215, 'c'),
        (0.12, 0.224), (0.122, 0.238), (0.11, 0.25, 'c'),
        (0.086, 0.262), (0.104, 0.30), (0.138, 0.36), (0.142, 0.41), (0.118, 0.47), (0.075, 0.535), (0.058, 0.58, 'c'),
        (0.075, 0.59), (0.077, 0.602), (0.06, 0.612, 'c'),
        (0.053, 0.63), (0.06, 0.655), (0.095, 0.675), (0.17, 0.682, 'c'), (0.18, 0.688), (0.18, za, 'c'), (0.0, za),
    ], 1)
    column = B.profile_obj('column', col, W)
    B.screw(column, 16)
    B.apply(column)
    B.fix_normals(column)
    B.shade(column, 40)
    B.uv_lathe(column, 1.0)

    sec = B.profile_curve('leg_section', B.rounded_rect_outline(0.07, 0.096, 0.022, 1))
    leg = B.curve_obj('leg', [(0.07, 0, 0.17), (0.23, 0, 0.23), (0.43, 0, 0.13), (0.6, 0, 0.055), (0.67, 0, 0.045)],
                      res=3, profile=sec, radii=[1.0, 0.96, 0.76, 0.58, 0.66], material=W)
    leg = B.to_mesh(leg, 'leg')
    B.remove(sec)
    B.uv_box(leg, 1.0, grain='X')
    # 黃銅獸爪腳：一顆球被三根爪抓著（爪用小圓錐）
    ball = B.uvsphere('paw_ball', 0.034, (0.67, 0, 0.034), 10, 6, Br)
    claws = []
    for k in range(3):
        a = TAU * k / 3 + 0.5
        c = B.curve_obj('claw', [(0.67 + 0.018 * math.cos(a), 0.018 * math.sin(a), 0.072), (0.67 + 0.04 * math.cos(a), 0.04 * math.sin(a), 0.04), (0.67 + 0.03 * math.cos(a), 0.03 * math.sin(a), 0.004)],
                        bevel=0.009, bevel_res=0, res=2, radii=[1.0, 0.8, 0.45], material=Br)
        claws.append(B.to_mesh(c, 'claw'))
    foot = B.join([ball] + claws, 'foot')
    B.uv_box(foot, 0.5)
    leg = B.join([leg, foot], 'leg')
    B.shade(leg, 40)
    pivot = B.empty('pivot', rot_deg=(0, 0, 90))
    B.move(leg, rot_deg=(0, 0, 45))
    B.array(leg, 4, offset_object=pivot)
    B.apply(leg)
    B.remove(pivot)

    table = B.join([top, ring, star, inner, apron, column, leg], 'SM_TableTheatre')
    B.finish(table, 32, weighted=False)
    table['w3d'] = {'unit': 'm', 'radius': R, 'height': H, 'inlayRadius': IN}
    B.socket('table_center', (0, 0, H))
    return [table] + sockets(), dict(max_tris=12000, closed=False, view=(1.0, -1.3, 0.62), view2=(-1.0, -1.2, 0.25))


# ═════════════════════════ 2. 哥德高背椅 ═════════════════════════
# 椅面 0.52、椅背頂 1.56。立柱頂上是尖頂飾、椅背是尖拱板＋三葉鏤空＋深紅絲絨墊、座框一排銅釘。
# 立牌（角色頭像）放在坐墊上、靠著椅背，所以絲絨墊剛好是頭像後面的紅底。
def build_chair():
    W, V, Br = 'darkWood', 'velvet_red', 'brass'
    YB, LEAN = 0.215, 0.10 / 0.84
    TOPZ = 1.44
    parts = []
    for x in (-0.215, 0.215):
        post = B.loft('post', [B.rect_section(x, YB + 0.04, 0.0, 0.038, 0.038), B.rect_section(x, YB, 0.40, 0.048, 0.048),
                               B.rect_section(x, YB, 0.50, 0.048, 0.048), B.rect_section(x, YB + LEAN * (TOPZ - 0.5), TOPZ, 0.038, 0.038)], W)
        B.bevel(post, 0.004, 2, 30)
        B.apply(post)
        fin = B.lathe('finial', B.smooth_profile([(0, 0, 'c'), (0.019, 0, 'c'), (0.022, 0.006), (0.016, 0.014, 'c'), (0.013, 0.02), (0.025, 0.04), (0.021, 0.06), (0.009, 0.09), (0.0, 0.118)], 1), 10, W)
        fin.matrix_world = Matrix.Translation((x, YB + LEAN * (TOPZ - 0.5), TOPZ - 0.002)) @ Matrix.Rotation(-math.atan(LEAN), 4, 'X')
        B.apply_transform(fin)
        knob = B.uvsphere('knob', 0.011, (0, 0, 0), 10, 6, Br)
        knob.matrix_world = Matrix.Translation((x, YB + LEAN * (TOPZ - 0.5) + 0.118 * math.sin(math.atan(LEAN)), TOPZ + 0.118))
        B.apply_transform(knob)
        parts += [post, fin, knob]
    # 椅背：尖拱木板（比立柱高一點、尖頂伸到兩個尖頂飾之間）→ 挖出軟墊開口與三葉孔 → 倒角
    AW, ASP = 0.39, 0.62
    plate = B.extrude_outline('back', B.arch_outline(AW, ASP, 10), 0.032, W)
    opening = B.extrude_outline('cut_open', B.arch_outline(0.29, 0.47, 10, base=0.075), 0.3, W)
    B.boolean(plate, opening)
    apex = ASP + AW * math.sin(math.radians(60))
    for cx, cz in ((0.0, apex - 0.075), (-0.026, apex - 0.118), (0.026, apex - 0.118)):
        cyl = B.cylinder('cut_tre', 0.029, 0.3, (0, 0, -0.15), 14, W)
        B.move(cyl, (cx, 0, cz), rot_deg=(90, 0, 0))
        B.boolean(plate, cyl)
    B.bevel(plate, 0.005, 2, 40)
    B.apply(plate)
    pad = B.extrude_outline('pad', B.arch_outline(0.282, 0.466, 10, base=0.079), 0.05, V)
    B.bevel(pad, 0.014, 2, 30)
    B.apply(pad)
    B.move(pad, (0, -0.011, 0))
    # 尖拱頂上一圈卷葉飾（小圓錐，沿著兩條弧）
    crockets = []
    for side in (-1, 1):
        for k in range(1, 4):
            t = k / 4.0
            a = math.radians(60) * t
            if side > 0:
                x = -AW / 2 + AW * math.cos(a)
            else:
                x = AW / 2 - AW * math.cos(a)
            z = ASP + AW * math.sin(a)
            c = B.lathe('crocket', [(0, 0), (0.012, 0.0), (0.009, 0.012), (0.0, 0.026)], 8, W)
            nx, nz = (math.cos(a) * side, math.sin(a))
            c.matrix_world = Matrix.Translation((x + 0.004 * side, 0, z)) @ Matrix.Rotation(math.atan2(nx, nz), 4, 'Y')
            B.apply_transform(c)
            crockets.append(c)
    topf = B.lathe('apexfin', B.smooth_profile([(0, 0, 'c'), (0.016, 0, 'c'), (0.02, 0.012), (0.012, 0.03), (0.0, 0.07)], 1), 10, W)
    B.move(topf, (0, 0, apex - 0.006))
    M = Matrix.Translation((0, YB, 0.50)) @ Matrix.Rotation(-math.atan(LEAN), 4, 'X') @ Matrix.Translation((0, 0, 0.02))
    for o in [plate, pad, topf] + crockets:
        o.matrix_world = M @ o.matrix_world
        B.apply_transform(o)
    parts += [plate, pad, topf] + crockets
    clear_cuts()

    taper = lambda v: (v.x * (1.0 - 0.12 * (v.y + 0.23) / 0.44), v.y, v.z)
    frame = B.box('frame', (0.48, 0.45, 0.075), (0, -0.01, 0.415), W)
    B.deform(frame, taper)
    B.bevel(frame, 0.004, 2, 30)
    B.apply(frame)
    cushion = B.box('cushion', (0.51, 0.47, 0.065), (0, -0.015, 0.485), V)
    B.subdivide(cushion, 2)
    B.deform(cushion, lambda v: (v.x, v.y, v.z + (0.022 * (1 - (v.x / 0.255) ** 2) * (1 - ((v.y + 0.015) / 0.235) ** 2) if v.z > 0.485 else 0.0)))
    B.deform(cushion, taper)
    B.bevel(cushion, 0.02, 2, 30)
    B.displace(cushion, 0.004, kind='CLOUDS', scale=0.12)
    B.apply(cushion)
    parts += [frame, cushion]

    leg_prof = B.smooth_profile([(0, 0, 'c'), (0.015, 0, 'c'), (0.02, 0.008), (0.022, 0.022), (0.016, 0.04, 'c'), (0.014, 0.05), (0.017, 0.08),
                                 (0.022, 0.2), (0.024, 0.27), (0.019, 0.312, 'c'), (0.026, 0.32), (0.026, 0.332, 'c'), (0.02, 0.34), (0.022, 0.362, 'c'), (0, 0.362)], 1)
    for x in (-0.218, 0.218):
        turned = B.lathe('leg', leg_prof, 12, W)
        B.move(turned, (x, -0.21, 0))
        block = B.box('block', (0.048, 0.048, 0.09), (x, -0.21, 0.405), W)
        B.bevel(block, 0.004, 2, 30)
        B.apply(block)
        parts += [turned, block]
    for size, loc in (((0.02, 0.45, 0.028), (-0.214, 0.018, 0.16)), ((0.02, 0.45, 0.028), (0.214, 0.018, 0.16)), ((0.43, 0.02, 0.028), (0, 0.018, 0.16))):
        st = B.box('stretcher', size, loc, W)
        B.bevel(st, 0.003, 1, 30)
        B.apply(st)
        parts.append(st)
    stud = B.lathe('stud', [(0.0088, 0.0), (0.008, 0.0036), (0.0052, 0.0068), (0.0, 0.0084)], 6, Br)
    B.move(stud, (-0.205, -0.2385, 0.415), rot_deg=(90, 0, 0))
    B.array(stud, 12, offset=(0.0373, 0, 0))
    B.apply(stud)
    parts.append(stud)

    chair = B.join(parts, 'SM_ChairGothic')
    B.finish(chair, 35)
    B.uv_box(chair, 1.0)
    chair['w3d'] = {'unit': 'm', 'seatHeight': 0.52, 'height': TOPZ + 0.13, 'front': '+Z（three.js）'}
    B.socket('seat', (0, -0.03, 0.535))
    return [chair] + sockets(), dict(max_tris=6500, closed=False, view=(0.9, -1.4, 0.55), view2=(-1.1, 1.2, 0.5))


# ═════════════════════════ 3. 立牌（角色頭像的尖拱金框） ═════════════════════════
# 原點在底座底部中心、正面朝 −Y。網頁端把 canvas_portrait 那一面換成「頭像圖集」的 shader（每個實例取自己那一格），
# 所以 12 個人的立牌一共只有 3 個 draw call。
def build_standee():
    G, P, K = 'gold_frame', 'canvas_portrait', 'lacquer_base'
    FW, FSP = 0.34, 0.16                       # 外框寬、起拱線高（從畫框底算）
    Z0 = 0.09                                  # 畫框底離地高度（底座）：坐在椅面上時畫面底緣剛好高過桌面
    TH = 0.022
    outer = B.arch_outline(FW, FSP, 10, base=0.0)
    frame = B.extrude_outline('frame', outer, TH, G)
    hole = B.extrude_outline('cut_hole', B.arch_outline(FW - 0.05, FSP - 0.012, 10, base=0.026), 0.2, G)
    B.boolean(frame, hole)
    B.bevel(frame, 0.004, 2, 40)
    B.apply(frame)
    clear_cuts()
    # 框的正面再加一道細線腳（凸起的內框）
    lip_o = B.extrude_outline('lip', B.arch_outline(FW - 0.036, FSP - 0.006, 10, base=0.019), 0.008, G)
    lip_i = B.extrude_outline('cut_lip', B.arch_outline(FW - 0.05, FSP - 0.012, 10, base=0.026), 0.2, G)
    B.boolean(lip_o, lip_i)
    B.apply(lip_o)
    clear_cuts()
    B.move(lip_o, (0, -TH / 2 - 0.003, 0))
    # 畫面：退在框裡 4 mm 的一塊板，UV 攤成 0…1
    panel = B.extrude_outline('panel', B.arch_outline(FW - 0.046, FSP - 0.01, 10, base=0.024), 0.006, P)
    B.move(panel, (0, 0.002, 0))
    B.uv_fit(panel, axis='Y')
    apex = FSP + FW * math.sin(math.radians(60))
    fin = B.lathe('fin', B.smooth_profile([(0, 0, 'c'), (0.013, 0, 'c'), (0.016, 0.01), (0.009, 0.026), (0.0, 0.05)], 1), 10, G)
    B.move(fin, (0, 0, apex - 0.008))
    face = B.join([frame, lip_o, panel, fin], 'face')
    B.move(face, (0, 0, Z0))
    # 底座：一塊小台座＋後面的支腳
    base = B.box('base', (FW * 0.8, 0.09, Z0), (0, 0.01, Z0 / 2), K)
    B.bevel(base, 0.008, 2, 30)
    B.apply(base)
    strut = B.box('strut', (0.03, 0.012, 0.3), (0, 0.075, 0.18), K)
    B.move(strut, rot_deg=(-16, 0, 0))
    B.apply_transform(strut)
    B.uv_box(base, 0.5)
    B.uv_box(strut, 0.5)
    st = B.join([face, base, strut], 'SM_Standee')
    B.finish(st, 35)
    B.uv_box(st, 0.5, faces=[i for i in range(len(st.data.polygons)) if i not in set(B.faces_with(st, P))])
    st['w3d'] = {'unit': 'm', 'height': Z0 + apex + 0.05, 'panel': 'canvas_portrait：UV 0…1 是整塊尖拱畫面（寬 %.3f、高 %.3f）' % (FW - 0.046, apex)}
    return [st], dict(max_tris=1600, closed=False, view=(0.6, -1.5, 0.3), view2=(-0.9, 1.0, 0.4))


# ═════════════════════════ 4. 劇場建築：後半圈的哥德式牆、窗、柱、肋拱、護牆板 ═════════════════════════
# 半徑 4.5 的七邊形後殿，從 12° 排到 168°（Blender 的 +Y 是後方，鏡頭那一側是空的）。
# 只匯出「一間」：SM_BayWindow（窗）與 SM_BayClock（中間掛鐘那間），建在原點、正面朝 −Y；
# 七個 SOCKET_bay_<i> 空物件帶著每一間的位置與朝向，網頁端用 InstancedMesh 把六間窗、一間鐘排上去（檔案小、draw call 一樣少）。
# SM_HallEnds 是兩端的側牆＋第一根柱子（直接建在世界座標）。
# 玻璃面 canvas_glass 每扇 UV 0…1，鉛條、彩繪都由網頁端畫在貼圖裡。
RW, WALL_H, WALL_T = 4.5, 6.7, 0.45
BAYS, A0, A1 = 7, 12.0, 168.0
WIN_W, WIN_SP, WIN_B = 1.06, 2.7, 1.4          # 窗寬、起拱線高（從窗台算）、窗台高
CAP_Z = 5.1                                    # 柱頭（牆肋起拱）高度
CLOCK_Z = 3.2                                  # 鐘心高度


def bay_frame(i):
    """第 i 間牆的中心角、寬度與（Blender 座標的）中心點。"""
    step = (A1 - A0) / BAYS
    a0, a1 = math.radians(A0 + step * i), math.radians(A0 + step * (i + 1))
    p0 = Vector((RW * math.cos(a0), RW * math.sin(a0), 0))
    p1 = Vector((RW * math.cos(a1), RW * math.sin(a1), 0))
    c = (p0 + p1) / 2
    return c, (p1 - p0).length, math.atan2(c.y, c.x)


def column(name):
    """束柱：主柱＋兩根細柱，柱礎、柱頭；原點在柱腳中心。"""
    S = 'concrete_stone'
    shaft = B.lathe(name, B.smooth_profile([(0, 0, 'c'), (0.27, 0, 'c'), (0.27, 0.16, 'c'), (0.23, 0.2), (0.215, 0.26, 'c'), (0.2, 0.3, 'c'), (0.18, 0.34, 'c'),
                                           (0.17, 0.36, 'c'), (0.17, CAP_Z - 0.26, 'c'), (0.2, CAP_Z - 0.2), (0.25, CAP_Z - 0.1, 'c'), (0.25, CAP_Z, 'c'), (0, CAP_Z)], 1), 12, S)
    thin = [B.cylinder('thin', 0.07, CAP_Z - 0.56, (0.2 * sg, -0.13, 0.36), 8, S) for sg in (-1, 1)]
    return B.join([shaft] + thin, name)


def bay_common(w, tag):
    """每一間都有的：牆肋（尖拱線腳）、左邊那根束柱、護牆板。回傳 (石材件, 木件)。"""
    S, Wd = 'concrete_stone', 'darkWood_panel'
    h = w / 2
    path = [(-h + w * math.cos(math.radians(60) * k / 10), w * math.sin(math.radians(60) * k / 10)) for k in range(11)]
    path += [(h + w * math.cos(math.radians(120 + 60 * k / 10)), w * math.sin(math.radians(120 + 60 * k / 10))) for k in range(1, 11)]
    rib = B.molding('rib', path, [(0.0, 0.0), (0.14, 0.0), (0.14, 0.05), (0.1, 0.12), (0.04, 0.14), (0.0, 0.1)], z=-0.02, material=S, closed=False)
    B.move(rib, rot_deg=(90, 0, 0))
    B.move(rib, (0, 0, CAP_Z))
    col = column('col_' + tag)
    B.move(col, (-h, -0.07, 0))
    pan = B.box('panel', (w - 0.36, 0.05, 1.1), (0, -0.025, 0.61), Wd)
    rail = B.box('rail', (w - 0.3, 0.09, 0.07), (0, -0.045, 1.19), Wd)
    skirt = B.box('skirt', (w - 0.3, 0.08, 0.12), (0, -0.04, 0.06), Wd)
    for o in (rail, skirt):
        B.bevel(o, 0.012, 1, 30)
        B.apply(o)
    frames = []
    for cx in (-(w - 0.36) / 4, (w - 0.36) / 4):
        fo = B.box('pframe', ((w - 0.36) / 2 - 0.12, 0.03, 0.84), (cx, -0.065, 0.62), Wd)
        fi = B.box('cut_pf', ((w - 0.36) / 2 - 0.2, 0.2, 0.76), (cx, -0.065, 0.62), Wd)
        B.boolean(fo, fi)
        B.apply(fo)
        frames.append(fo)
    clear_cuts()
    wood = B.join([pan, rail, skirt] + frames, 'wood_' + tag)
    B.uv_box(wood, 1.0)
    return [rib, col], wood


def build_hall():
    S, Gl = 'concrete_stone', 'canvas_glass'
    _, w, _ = bay_frame(0)
    out = []
    # ── 窗的那一間 ──
    wall = B.box('wall', (w + 0.02, WALL_T, WALL_H), (0, WALL_T / 2, WALL_H / 2), S)
    hole = B.extrude_outline('cut_win', B.arch_outline(WIN_W, WIN_SP, 12, base=WIN_B), 2.0, S)
    B.boolean(wall, hole)
    B.bevel(wall, 0.05, 1, 40)
    B.apply(wall)
    clear_cuts()
    # 窗洞裡的石造窗櫺：中間一根直櫺＋兩個小尖拱＋上面一個四葉圓
    tr = B.extrude_outline('tracery', B.arch_outline(WIN_W, WIN_SP, 12, base=WIN_B), 0.16, S)
    for cx in (-0.25, 0.25):
        cl = B.extrude_outline('cut_light', B.arch_outline(0.38, WIN_SP - 0.62, 10, base=WIN_B - 0.01, cx=cx), 1.0, S)
        B.boolean(tr, cl)
    oc = WIN_B + WIN_SP + 0.36
    for dx, dz, r in ((0, 0, 0.1), (0, 0.11, 0.12), (0, -0.11, 0.12), (0.11, 0, 0.12), (-0.11, 0, 0.12)):
        cy = B.cylinder('cut_foil', r, 1.0, (0, 0, -0.5), 14, S)
        B.move(cy, (dx, 0, oc + dz), rot_deg=(90, 0, 0))
        B.boolean(tr, cy)
    B.apply(tr)
    clear_cuts()
    B.move(tr, (0, WALL_T * 0.55, 0))
    pane = B.extrude_outline('pane', B.arch_outline(WIN_W + 0.04, WIN_SP, 12, base=WIN_B - 0.02), 0.01, Gl)
    B.move(pane, (0, WALL_T * 0.74, 0))
    B.uv_fit(pane, axis='Y')
    stone, wood = bay_common(w, 'win')
    stone = B.join([wall, tr] + stone, 'stone_win')
    B.uv_box(stone, 1.0)
    bay = B.join([stone, wood, pane], 'SM_BayWindow')
    B.finish(bay, 35)
    out.append(bay)
    # ── 中間掛鐘的那一間：玫瑰窗的圓形石框（鐘本身是另一個模型）＋下方三個盲拱 ──
    wall = B.box('wall', (w + 0.02, WALL_T, WALL_H), (0, WALL_T / 2, WALL_H / 2), S)
    B.bevel(wall, 0.03, 1, 40)
    B.apply(wall)
    # 剖面自己繞回起點（環狀），不加蓋：加蓋會變成一整片石盤，把鐘擋住
    rose = B.lathe('rose', [(0.84, 0.0), (1.06, 0.0), (1.06, 0.06), (0.98, 0.1), (0.96, 0.16), (0.9, 0.18), (0.84, 0.16), (0.84, 0.0)], 48, S, close=False)
    B.move(rose, (0, 0.02, CLOCK_Z), rot_deg=(90, 0, 0))
    arc = []
    for cx in (-0.42, 0.0, 0.42):
        a_ = B.extrude_outline('blind', B.arch_outline(0.34, 0.42, 8, base=1.32, cx=cx), 0.06, S)
        h_ = B.extrude_outline('cut_blind', B.arch_outline(0.26, 0.4, 8, base=1.36, cx=cx), 0.2, S)
        B.move(h_, (0, -0.06, 0))
        B.boolean(a_, h_)
        B.apply(a_)
        arc.append(a_)
    clear_cuts()
    blind = B.join(arc, 'blind')
    B.move(blind, (0, -0.03, 0))
    stone, wood = bay_common(w, 'clk')
    stone = B.join([wall, rose, blind] + stone, 'stone_clk')
    B.uv_box(stone, 1.0)
    bayc = B.join([stone, wood], 'SM_BayClock')
    B.finish(bayc, 35)
    out.append(bayc)
    # ── 兩端：側牆往鏡頭方向延伸 3.2 公尺（寬螢幕才看得到，掛布幕的地方）＋最右邊那根柱子 ──
    ends = []
    for sgn in (1, -1):
        a = math.radians(A0 if sgn > 0 else A1)
        p = Vector((RW * math.cos(a), RW * math.sin(a), 0))
        sw = B.box('side', (WALL_T, 3.2, WALL_H), (p.x + sgn * WALL_T / 2, p.y - 1.6, WALL_H / 2), S)
        B.bevel(sw, 0.03, 1, 40)
        B.apply(sw)
        ends.append(sw)
    a = math.radians(A0)
    c0 = column('col_end')
    c0.matrix_world = Matrix.Translation(Vector((RW * math.cos(a), RW * math.sin(a), 0)) * 0.985) @ Matrix.Rotation(a - math.pi / 2, 4, 'Z')
    B.apply_transform(c0)
    ends.append(c0)
    endm = B.join(ends, 'SM_HallEnds')
    B.uv_box(endm, 1.0)
    B.finish(endm, 35)
    out.append(endm)
    # 每一間的位置與朝向（正面 −Y 轉成朝向桌心：繞 Z 轉 ang − 90°）
    for i in range(BAYS):
        c, _, ang = bay_frame(i)
        B.empty('SOCKET_bay_%d' % i, tuple(c), (0, 0, math.degrees(ang) - 90))
        bpy.data.objects['SOCKET_bay_%d' % i]['kind'] = 'clock' if i == BAYS // 2 else 'window'
    c, _, ang = bay_frame(BAYS // 2)
    clock_at = c - c.normalized() * 0.04
    B.socket('clock', (clock_at.x, clock_at.y, CLOCK_Z))
    for o in out:
        o['w3d'] = {'unit': 'm', 'radius': RW, 'bays': BAYS, 'clockZ': CLOCK_Z, 'windowSill': WIN_B, 'windowTop': round(WIN_B + WIN_SP + WIN_W * math.sin(math.radians(60)), 3)}
    return out + sockets(), dict(max_tris=9000, closed=False, view=(0.2, -1.6, 0.42), view2=(-0.9, -1.2, 0.5), layout=(3, 2.4, 0))


# ═════════════════════════ 5. 機械鐘（黃銅鐘框＋鐘面＋時針／分針／計時指針） ═════════════════════════
# 鐘心在原點、正面朝 −Y。指針是獨立的物件（原點＝轉軸），網頁端直接轉它們的 rotation。鐘面 canvas_clockFace 由網頁端畫（羅馬數字、月相）。
def build_clock():
    Br, F, Gd = 'brass_clock', 'canvas_clockFace', 'gold_hand'
    R = 0.8
    ring = B.lathe('ring', B.smooth_profile([(R - 0.1, 0.0, 'c'), (R + 0.02, 0.0, 'c'), (R + 0.05, 0.02), (R + 0.055, 0.05), (R + 0.03, 0.075), (R - 0.01, 0.08, 'c'),
                                             (R - 0.04, 0.085), (R - 0.07, 0.07), (R - 0.1, 0.05, 'c'), (R - 0.1, 0.0, 'c')], 2), 72, Br, close=False)
    B.move(ring, rot_deg=(90, 0, 0))
    # 外圈 12 個鉚釘狀的時標（小球）＋ 24 個小刻點
    bosses = []
    for k in range(12):
        a = TAU * k / 12
        s = B.uvsphere('boss', 0.032 if k % 3 == 0 else 0.022, (math.sin(a) * (R - 0.0), -0.06, math.cos(a) * (R - 0.0)), 10, 6, Br)
        bosses.append(s)
    # 鐘面：微微內凹的圓盤
    face = B.lathe('face', [(0.0, 0.006), (R * 0.45, 0.004), (R - 0.098, 0.0)], 72, F, close=False)
    B.move(face, rot_deg=(90, 0, 0))
    B.uv_fit(face, axis='Y')
    # 鐘心的軸帽
    hub = B.lathe('hub', [(0, 0), (0.05, 0.0), (0.05, 0.02), (0.03, 0.04), (0, 0.05)], 20, Br)
    B.move(hub, (0, 0, 0), rot_deg=(90, 0, 0))
    B.move(hub, (0, -0.045, 0))
    body = B.join([ring] + bosses + [face, hub], 'SM_ClockBody')
    B.finish(body, 35, weighted=False)
    B.uv_box(body, 0.5, faces=[i for i in range(len(body.data.polygons)) if i not in set(B.faces_with(body, F))])

    def hand(name, length, width, tail, z):
        # 鏤空的哥德式指針：細桿＋末端一個尖拱葉片；原點在轉軸，指向 +Z（12 點）
        pts = [(-width * 0.35, -tail), (width * 0.35, -tail), (width * 0.3, length * 0.62), (width, length * 0.7), (width * 0.75, length * 0.82), (0, length), (-width * 0.75, length * 0.82), (-width, length * 0.7), (-width * 0.3, length * 0.62)]
        h = B.extrude_outline(name, pts, 0.008, Gd)
        B.move(h, (0, z, 0))
        B.finish(h, 35, weighted=False)
        return h
    hh = hand('SM_ClockHour', 0.42, 0.04, 0.08, -0.03)
    mh = hand('SM_ClockMinute', 0.64, 0.03, 0.1, -0.04)
    th = hand('SM_ClockTimer', 0.7, 0.016, 0.12, -0.05)
    for o in (hh, mh, th):
        B.uv_box(o, 0.5)
    body['w3d'] = {'unit': 'm', 'radius': R + 0.055, 'hands': 'SM_ClockHour／SM_ClockMinute／SM_ClockTimer 原點在轉軸、指向 12 點、繞 three.js 的 Z 軸轉'}
    return [body, hh, mh, th], dict(max_tris=7000, closed=False, view=(0.2, -1.6, 0.2), view2=(-0.9, -1.2, 0.3), layout=(4, 1.9, 0))


# ═════════════════════════ 6. 落地燭台（三腳獸爪底座、細長主幹、五支蠟燭） ═════════════════════════
def build_candelabra():
    Ir, Br, Wx = 'iron_candelabra', 'brass', 'wax'
    H = 1.62
    stem_prof = B.smooth_profile([
        (0, 0.12, 'c'), (0.09, 0.12, 'c'), (0.1, 0.13), (0.07, 0.16), (0.045, 0.19, 'c'), (0.06, 0.2), (0.06, 0.215, 'c'), (0.03, 0.23), (0.022, 0.3),
        (0.019, 0.6), (0.034, 0.64), (0.04, 0.67), (0.03, 0.7, 'c'), (0.019, 0.73), (0.017, 1.05), (0.032, 1.09), (0.038, 1.12), (0.028, 1.15, 'c'),
        (0.018, 1.18), (0.016, 1.38), (0.03, 1.4), (0.034, 1.43, 'c'), (0.0, 1.43)], 2)
    stem = B.profile_obj('stem', stem_prof, Ir)
    B.screw(stem, 16)
    B.apply(stem)
    B.fix_normals(stem)
    B.uv_lathe(stem, 0.5)
    legs = []
    for k in range(3):
        a = TAU * k / 3 + math.pi / 2
        lg = B.curve_obj('leg', [(0.03 * math.cos(a), 0.03 * math.sin(a), 0.17), (0.16 * math.cos(a), 0.16 * math.sin(a), 0.13), (0.27 * math.cos(a), 0.27 * math.sin(a), 0.03), (0.3 * math.cos(a), 0.3 * math.sin(a), 0.012)],
                         bevel=0.016, bevel_res=1, res=4, radii=[1.2, 0.9, 0.7, 0.9], material=Ir)
        lg = B.to_mesh(lg, 'leg')
        ball = B.uvsphere('ball', 0.024, (0.3 * math.cos(a), 0.3 * math.sin(a), 0.022), 10, 6, Br)
        legs += [lg, ball]
    arms = []
    tips = [(0.0, 0.0, 1.43)]
    for k in range(4):
        a = TAU * k / 4 + math.pi / 4
        ca, sa = math.cos(a), math.sin(a)
        arm = B.curve_obj('arm', [(0.015 * ca, 0.015 * sa, 1.16), (0.12 * ca, 0.12 * sa, 1.12), (0.22 * ca, 0.22 * sa, 1.17), (0.25 * ca, 0.25 * sa, 1.25), (0.245 * ca, 0.245 * sa, 1.3)],
                          bevel=0.011, bevel_res=1, res=4, radii=[1.0, 0.8, 0.75, 0.8, 1.0], material=Ir)
        arms.append(B.to_mesh(arm, 'arm'))
        tips.append((0.245 * ca, 0.245 * sa, 1.3))
    cup_prof = [(0, 0), (0.01, 0), (0.026, 0.005), (0.046, 0.01), (0.05, 0.015), (0.047, 0.018), (0.02, 0.015), (0.018, 0.02), (0.021, 0.024), (0.0215, 0.05), (0.017, 0.05), (0.017, 0.036), (0, 0.036)]
    parts = [stem] + legs + arms
    for i, t in enumerate(tips):
        cup = B.lathe('cup', cup_prof, 14, Br)
        B.move(cup, t)
        h = 0.2 if i == 0 else 0.16
        candle = B.lathe('candle', [(0, 0.034), (0.015, 0.034), (0.015, 0.034 + h), (0.0135, 0.04 + h), (0.009, 0.038 + h), (0.003, 0.036 + h), (0, 0.036 + h)], 12, Wx)
        B.move(candle, t)
        parts += [cup, candle]
        B.socket('flame_%d' % i, (t[0], t[1], t[2] + 0.04 + h + 0.006), props={'kind': 'flame'})
    c = B.join(parts, 'SM_CandelabraFloor')
    B.finish(c, 38, weighted=False)
    B.uv_box(c, 0.5)
    c['w3d'] = {'unit': 'm', 'height': H, 'flames': len(tips)}
    return [c] + sockets(), dict(max_tris=7000, closed=False, view=(0.9, -1.5, 0.35), view2=(-1.0, -1.2, 0.6))


# ═════════════════════════ 7. 深紅絲絨布幕（掛在柱子前、下半段用金色繩子束起） ═════════════════════════
def build_curtain():
    V, Gd = 'velvet_curtain', 'gold_tassel'
    Wd, Ht, NX, NY = 1.3, 5.4, 72, 22
    c = B.grid('curtain', Wd, Ht, NX, NY, V)
    B.uv_fit(c, axis='Y')
    uv = c.data.uv_layers.active.data
    for l in uv:
        l.uv = (l.uv[0] * Wd * 1.6, l.uv[1] * Ht)
    TIE = 1.55                                   # 束起的高度

    def drape(v):
        t = min(1.0, max(0.0, v.z / Ht))
        u = v.x / Wd + 0.5                       # 0＝靠柱子那邊、1＝外側
        k = 9.0
        u2 = u + 0.03 * math.sin(u * TAU * 2.3 + 1.0)
        f = math.sin(u2 * k * TAU)
        f = math.copysign(abs(f) ** 0.8, f)
        # 越接近束起的高度，整幅布越往內側（x 小）收攏；束帶以下再散開成裙襬
        zt = v.z
        if zt >= TIE:
            g = min(1.0, (zt - TIE) / (Ht - TIE))
            pinch = 1.0 - 0.78 * (1 - g) ** 1.6
        else:
            g = min(1.0, max(0.0, (TIE - zt) / TIE))
            pinch = 0.22 + 0.5 * g ** 1.3
        x = -Wd / 2 + (v.x + Wd / 2) * pinch
        depth = (0.035 + 0.06 * (1 - t)) * (0.6 + 0.4 * pinch)
        bulge = 0.12 * math.exp(-((zt - TIE) / 0.5) ** 2)
        return (x, f * depth - bulge * (0.4 + 0.6 * u), zt)

    B.deform(c, drape)
    B.displace(c, 0.015, kind='CLOUDS', scale=0.5)
    B.apply(c)
    B.shade(c, 180)
    # 束帶：一圈金色繩子＋垂下的流蘇
    rope = B.curve_obj('rope', [(-Wd / 2 - 0.02, -0.2, TIE + 0.02), (-Wd / 2 + 0.16, -0.24, TIE - 0.01), (-Wd / 2 + 0.32, -0.12, TIE + 0.02), (-Wd / 2 + 0.16, 0.05, TIE + 0.03), (-Wd / 2 - 0.03, 0.02, TIE + 0.02)],
                       bevel=0.016, bevel_res=2, res=6, material=Gd)
    rope = B.to_mesh(rope, 'rope')
    tassel = B.lathe('tassel', B.smooth_profile([(0, 0, 'c'), (0.035, 0.02), (0.042, 0.12), (0.028, 0.17), (0.018, 0.2), (0.024, 0.23), (0.0, 0.26)], 2), 14, Gd)
    B.move(tassel, (-Wd / 2 + 0.3, -0.22, TIE - 0.28))
    B.uv_box(rope, 0.5)
    B.uv_box(tassel, 0.5)
    # 掛桿上的金色帷幔頂飾（一段短的波浪布頭用金色收邊）
    cur = B.join([c, rope, tassel], 'SM_CurtainTied')
    cur['w3d'] = {'unit': 'm', 'width': Wd, 'height': Ht, 'doubleSided': True, 'front': '+Z（three.js）', 'pivot': '左上＝靠柱子那一側（x＝−寬/2）'}
    return [cur], dict(max_tris=7000, closed=False, view=(0.5, -1.6, 0.2), view2=(-0.8, -1.4, 0.3))


ASSETS = {
    'table': ('ww_table', build_table),
    'chair': ('ww_chair', build_chair),
    'standee': ('ww_standee', build_standee),
    'hall': ('ww_hall', build_hall),
    'clock': ('ww_clock', build_clock),
    'candelabra': ('ww_candelabra', build_candelabra),
    'curtain': ('ww_curtain', build_curtain),
}

if __name__ == '__main__':
    bad = B.run(ASSETS, OUT, sys.argv[1:])
    if '--no-quantize' not in sys.argv:
        quantize.after_build(OUT)
        # 原始檔超過 300 KB 的警告在量化後會被拿掉：結束碼以量化後的報告為準
        rep = json.load(open(os.path.join(OUT, 'report.json'), encoding='utf-8'))
        bad = sum(len(e.get('issues') or []) for e in rep.values() if isinstance(e, dict))
        if bad:
            print('仍有問題：', [(k, e['issues']) for k, e in rep.items() if isinstance(e, dict) and e.get('issues')])
    sys.exit(1 if bad else 0)
