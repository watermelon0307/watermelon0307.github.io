"""辯論社 3D 議事廳 · 共用道具組（六個場地都用同一組，材質由網頁端依場地換）
  舞台平台與台階、正反方弧形辯論席、主持講台、評審席（含高台）、觀眾席階梯、計時看板、兩面隊旗，
  以及會重複擺放的單元：辯手椅、評審椅、觀眾座椅、觀眾、麥克風、水杯、桌牌。

用法：$BPY tools/blender/debate/kit.py [--preview 路徑.png]
輸出：assets/models/debate/debate-kit.glb（之後跑 quantize.py 壓縮）

座位、麥克風、水杯、桌牌的位置依隊伍人數（1～3 人）在網頁端算：常數寫在 kit_static 的自訂屬性 layout（JSON），
網頁端讀同一份，不會兩邊對不上。"""
import json
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import dblib as L  # noqa: E402

OUT = os.path.abspath(os.path.join(os.path.dirname(__file__), '..', '..', '..', 'assets', 'models', 'debate', 'debate-kit.glb'))

# ───────────────────────── 版面（Blender 座標，公尺） ─────────────────────────
Z = 0.30                      # 舞台高度
LAY = {
    'stageZ': Z,
    'stage': {'x': 5.0, 'back': 6.4, 'front': -0.10, 'frontEdge': 0.55},
    'deskC': [0.0, 0.9], 'deskR': [2.58, 3.24], 'deskA': [114.0, 170.0], 'deskH': 0.76,
    'chairR': 3.50,
    'seatA': {'3': [126.0, 143.0, 160.0], '2': [132.0, 154.0], '1': [143.0]},
    'lectern': [0.0, 5.05], 'host': [0.0, 5.55],
    'board': [0.0, 6.17, 3.02, 3.36, 1.26],          # 中心 x, y, z、寬、高（螢幕，比例同畫布 1024×384）
    'banner': [3.45, 6.15, 4.35, 1.0, 2.45],          # |x|, y, 上緣 z、寬、長
    'bench': [0.0, -1.55, 0.12], 'judgeY': -2.32, 'judgeX': [-1.3, 0.0, 1.3],
    'aud': [],                                         # 觀眾座位（下面算）
}

M = {}


def mats():
    M['stage'] = L.mat('k_stage', '#5a3e2a', rough=0.45)
    M['riser'] = L.mat('k_riser', '#2b2019', rough=0.7)
    M['trim'] = L.mat('k_trim', '#c9a764', metallic=1, rough=0.3)
    M['wood'] = L.mat('k_wood', '#4a3020', rough=0.4)
    M['top'] = L.mat('k_desktop', '#2f4a3a', rough=0.6)
    M['aff'] = L.mat('k_aff', '#526F92', rough=0.3)
    M['neg'] = L.mat('k_neg', '#805364', rough=0.3)
    M['affGlow'] = L.mat('k_affGlow', '#A5B9D4', emission='#A5B9D4', strength=3)
    M['negGlow'] = L.mat('k_negGlow', '#D0A6B5', emission='#D0A6B5', strength=3)
    M['dark'] = L.mat('k_dark', '#141110', rough=0.6)
    M['frame'] = L.mat('k_frame', '#1e1a17', metallic=0.6, rough=0.35)
    M['board'] = L.mat('canvas_board', '#10141c', emission='#2a3550', strength=1)
    M['banner'] = L.mat('canvas_banner', '#526F92', rough=0.8, two_sided=True)
    M['metal'] = L.mat('k_metal', '#2a2a2c', metallic=1, rough=0.35)
    M['seat'] = L.mat('k_seat', '#3a2a24', rough=0.7)
    M['aseat'] = L.mat('k_aseat', '#5a1f28', rough=0.8)
    M['crowd'] = L.mat('k_crowd', '#1d2230', rough=0.6)
    M['micRing'] = L.mat('k_micRing', '#ffffff', emission='#ffffff', strength=2)
    M['glass'] = L.mat('k_glass', '#dfe9f0', rough=0.05, alpha=0.3, transmission=1)
    M['water'] = L.mat('k_water', '#cfe3ea', rough=0.05, alpha=0.4, transmission=1)
    M['plate'] = L.mat('canvas_plate', '#efe6d4', rough=0.6)


def front_y(x):
    S = LAY['stage']
    return S['frontEdge'] - (S['frontEdge'] - S['front']) * (1 - (x / S['x']) ** 2)


# ───────────────────────── 舞台 ─────────────────────────
def build_stage():
    S = LAY['stage']
    xs = [-S['x'] + 2 * S['x'] * i / 32 for i in range(33)]
    front = [(x, front_y(x)) for x in xs]
    outline = front + [(S['x'], S['back']), (-S['x'], S['back'])]
    top = L.prism('stage_top', outline, Z - 0.02, Z, M['stage'], uv='box', sides=False)
    body = L.prism('stage_body', outline, 0.0, Z - 0.02, M['riser'], uv='box', top=False)
    L.fix_normals(top)
    L.fix_normals(body)
    # 前緣台階：一條沿著弧線的帶子（頂面＋立面），往觀眾那側多出 0.42 公尺
    out = [(x, y - 0.42 - 0.04 * (1 - (x / S['x']) ** 2)) for x, y in front]
    sv, sf = [], []
    n = len(front)
    for i in range(n):
        ox, oy = out[i]
        ix, iy = front[i]
        sv += [(ox, oy, 0.0), (ox, oy, Z / 2), (ix, iy, Z / 2)]
    for i in range(n - 1):
        a, b = i * 3, (i + 1) * 3
        sf.append((a, b, b + 1, a + 1))           # 立面
        sf.append((a + 1, b + 1, b + 2, a + 2))   # 頂面
    sf.append((0, 1, 2))
    k = (n - 1) * 3
    sf.append((k + 2, k + 1, k))
    step = L.obj('stage_step', sv, sf, M['riser'], smooth=True, sharp=35, uv='box')
    L.fix_normals(step)
    # 台階頂面另外鋪一層和舞台同材質（立面維持深色）
    tv, tf = [], []
    for i in range(n):
        ox, oy = out[i]
        ix, iy = front[i]
        tv += [(ox, oy, Z / 2 + 0.004), (ix, iy, Z / 2 + 0.004)]
    for i in range(n - 1):
        a, b = i * 2, (i + 1) * 2
        tf.append((a, b, b + 1, a + 1))
    step_top = L.obj('stage_step_top', tv, tf, M['stage'], smooth=True, sharp=35, uv='box')
    L.fix_normals(step_top)
    # 收邊：舞台與台階前緣各一條金屬細條
    nose1 = L.tube('nose1', [(x, y - 0.006, Z - 0.008) for x, y in front], 0.012, sides=5, material=M['trim'], caps=True)
    nose2 = L.tube('nose2', [(x, y - 0.006, Z / 2 - 0.006) for x, y in out], 0.01, sides=5, material=M['trim'], caps=True)
    return [top, body, step, step_top, nose1, nose2]


# ───────────────────────── 辯論席（正方在左；反方鏡射） ─────────────────────────
def build_desk(side):
    cx, cy = LAY['deskC']
    r0, r1 = LAY['deskR']
    a0, a1 = LAY['deskA']
    H = LAY['deskH']
    mir = (lambda a: a) if side == 'aff' else (lambda a: 180.0 - a)
    A0, A1 = sorted((mir(a0), mir(a1)))
    team, glow = (M['aff'], M['affGlow']) if side == 'aff' else (M['neg'], M['negGlow'])
    parts = []
    top = L.sector('desk_top_' + side, cx, cy, r0, r1, A0, A1, Z + H - 0.045, Z + H, M['wood'], seg=26)
    L.bevel(top, 0.012, 2)
    parts.append(top)
    parts.append(L.sector('desk_inlay_' + side, cx, cy, r0 + 0.08, r1 - 0.08, A0 + 1.4, A1 - 1.4, Z + H, Z + H + 0.003, M['top'], seg=26))
    parts.append(L.sector('desk_front_' + side, cx, cy, r0 + 0.04, r0 + 0.075, A0 + 0.6, A1 - 0.6, Z + 0.07, Z + H - 0.045, M['wood'], seg=26))
    parts.append(L.sector('desk_back_' + side, cx, cy, r1 - 0.09, r1 - 0.06, A0 + 0.6, A1 - 0.6, Z + 0.40, Z + H - 0.045, M['wood'], seg=26))
    parts.append(L.sector('desk_band_' + side, cx, cy, r0 + 0.012, r0 + 0.042, A0 + 1.0, A1 - 1.0, Z + 0.52, Z + 0.645, team, seg=26))
    parts.append(L.sector('desk_glow_' + side, cx, cy, r0 + 0.02, r0 + 0.04, A0 + 1.0, A1 - 1.0, Z + 0.488, Z + 0.5, glow, seg=26))
    parts.append(L.sector('desk_kick_' + side, cx, cy, r0 + 0.10, r0 + 0.13, A0 + 0.8, A1 - 0.8, Z, Z + 0.07, M['dark'], seg=30))
    for a in (A0 + 0.2, A1 - 1.1):
        e = L.sector('desk_end_%s_%d' % (side, int(a)), cx, cy, r0 + 0.02, r1 - 0.03, a, a + 0.9, Z, Z + H - 0.045, M['wood'], seg=1)
        L.bevel(e, 0.006, 1)
        parts.append(e)
    # 座位之間的金屬細條（把一長條桌分成三格）
    seats = LAY['seatA']['3']
    for i in range(len(seats) - 1):
        a = mir((seats[i] + seats[i + 1]) / 2)
        parts.append(L.sector('desk_fillet_%s_%d' % (side, i), cx, cy, r0 + 0.026, r0 + 0.045, a - 0.25, a + 0.25, Z + 0.07, Z + H - 0.05, M['trim'], seg=1))
    # 上緣一條金屬收邊
    parts.append(L.sector('desk_lip_' + side, cx, cy, r0 - 0.004, r0 + 0.012, A0 + 0.3, A1 - 0.3, Z + H - 0.05, Z + H - 0.035, M['trim'], seg=26))
    return parts


# ───────────────────────── 主持講台 ─────────────────────────
def build_lectern():
    x0, y0 = LAY['lectern']
    parts = []
    bw, bd, tw, td, h = 0.62, 0.42, 0.74, 0.50, 1.0
    v = [(x0 - bw / 2, y0 - bd / 2, Z + 0.06), (x0 + bw / 2, y0 - bd / 2, Z + 0.06), (x0 + bw / 2, y0 + bd / 2, Z + 0.06), (x0 - bw / 2, y0 + bd / 2, Z + 0.06),
         (x0 - tw / 2, y0 - td / 2, Z + h), (x0 + tw / 2, y0 - td / 2, Z + h), (x0 + tw / 2, y0 + td / 2, Z + h), (x0 - tw / 2, y0 + td / 2, Z + h)]
    f = [(0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]
    body = L.obj('lectern_body', v, f, M['wood'], smooth=False, uv='box')
    L.fix_normals(body)
    L.bevel(body, 0.01, 2)
    parts.append(body)
    parts.append(L.box('lectern_plinth', (0.80, 0.58, 0.06), (x0, y0, Z + 0.03), M['dark'], bevel=0.008, segments=1))
    top = L.box('lectern_top', (0.84, 0.58, 0.04), (0, 0, 0), M['wood'], bevel=0.01, segments=2)
    inl = L.box('lectern_inlay', (0.72, 0.46, 0.006), (0, 0, 0.022), M['top'])
    for o in (top, inl):
        o.rotation_euler = (math.radians(-11), 0, 0)
        o.location = (x0, y0 + 0.02, Z + h + 0.07)
        L.apply_transform(o)
    parts += [top, inl]
    # 正面：一枚黃銅徽章＋兩條直線
    fy = y0 - (bd + (td - bd) * 0.62) / 2 - 0.004
    disc = L.lathe('lectern_medal', [(0, 0), (0.11, 0), (0.115, 0.006), (0.1, 0.016), (0.0, 0.018)], 32, M['trim'])
    disc.rotation_euler = (math.radians(90), 0, 0)
    disc.location = (x0, fy, Z + 0.64)
    L.apply_transform(disc)
    parts.append(disc)
    ring = L.tube('lectern_ring', [(x0 + 0.15 * math.cos(L.TAU * i / 28), fy - 0.004, Z + 0.64 + 0.15 * math.sin(L.TAU * i / 28)) for i in range(28)], 0.006, sides=5, material=M['trim'], closed=True)
    parts.append(ring)
    for sx in (-1, 1):
        x = x0 + sx * 0.25
        parts.append(L.tube('lectern_line%d' % sx, [(x, y0 - (bd + (td - bd) * (zz - 0.06) / (h - 0.06)) / 2 - 0.004, Z + zz) for zz in (0.12, 0.5, 0.92)], 0.006, sides=6, material=M['trim']))
    return parts


# ───────────────────────── 評審席 ─────────────────────────
def build_bench():
    bx, by, bz = LAY['bench']
    parts = []
    dais = L.box('dais', (5.2, 2.1, bz), (0, -2.05, bz / 2), M['riser'], bevel=0.01, segments=1)
    parts.append(dais)
    parts.append(L.tube('dais_nose', [(-2.6, -1.0, bz - 0.006), (2.6, -1.0, bz - 0.006)], 0.01, sides=6, material=M['trim']))
    top = L.box('bench_top', (4.3, 0.68, 0.045), (0, by, bz + 0.7375), M['wood'], bevel=0.012, segments=2)
    parts.append(top)
    parts.append(L.box('bench_inlay', (4.12, 0.5, 0.004), (0, by - 0.02, bz + 0.762), M['top']))
    parts.append(L.box('bench_front', (4.22, 0.04, 0.64), (0, by + 0.27, bz + 0.395), M['wood'], bevel=0.006, segments=1))
    parts.append(L.box('bench_back', (4.22, 0.03, 0.30), (0, by - 0.25, bz + 0.56), M['wood']))
    for i, x in enumerate((-1.38, 0.0, 1.38)):
        parts.append(L.box('bench_panel%d' % i, (1.18, 0.014, 0.40), (x, by + 0.295, bz + 0.40), M['wood'], bevel=0.005, segments=1))
    parts.append(L.box('bench_strip', (4.24, 0.02, 0.025), (0, by + 0.292, bz + 0.655), M['trim']))
    parts.append(L.box('bench_strip2', (4.24, 0.02, 0.012), (0, by + 0.292, bz + 0.135), M['trim']))
    for sx in (-1, 1):
        e = L.box('bench_end%d' % sx, (0.05, 0.62, 0.715), (sx * 2.13, by, bz + 0.3575), M['wood'], bevel=0.006, segments=1)
        parts.append(e)
    medal = L.lathe('bench_medal', [(0, 0), (0.085, 0), (0.09, 0.005), (0.078, 0.013), (0, 0.015)], 28, M['trim'])
    medal.rotation_euler = (math.radians(-90), 0, 0)
    medal.location = (0, by + 0.302, bz + 0.40)
    L.apply_transform(medal)
    parts.append(medal)
    return parts


# ───────────────────────── 觀眾席（評審後方三排階梯＋兩側各兩排） ─────────────────────────
def build_audience():
    parts = []
    t1 = L.box('tier1', (10.4, 3.7, 0.3), (0, -6.05, 0.15), M['riser'], bevel=0.008, segments=1)
    t2 = L.box('tier2', (10.4, 2.75, 0.3), (0, -6.525, 0.45), M['riser'], bevel=0.008, segments=1)
    parts += [t1, t2]
    parts.append(L.tube('tier1_nose', [(-5.2, -4.2, 0.294), (5.2, -4.2, 0.294)], 0.009, sides=6, material=M['trim']))
    parts.append(L.tube('tier2_nose', [(-5.2, -5.15, 0.594), (5.2, -5.15, 0.594)], 0.009, sides=6, material=M['trim']))
    for sx in (-1, 1):
        parts.append(L.box('side_tier%d' % sx, (1.25, 4.9, 0.3), (sx * 6.78, -0.6, 0.15), M['riser'], bevel=0.008, segments=1))
        parts.append(L.tube('side_nose%d' % sx, [(sx * 6.155, -3.05, 0.294), (sx * 6.155, 1.85, 0.294)], 0.009, sides=6, material=M['trim']))
    seats = []
    focus = (0.0, 2.6)

    def yaw_to(x, y):
        return math.degrees(math.atan2(focus[0] - x, -(focus[1] - y)))
    for r, (y, z) in enumerate(((-3.72, 0.0), (-4.67, 0.3), (-5.62, 0.6))):
        R = 3.2 - y
        for sx in (-1, 1):
            k = 0
            while True:
                x = sx * (0.78 + 0.6 * k)
                if abs(x) > 4.75:
                    break
                a = math.asin(max(-1, min(1, x / R)))
                px, py = R * math.sin(a), 3.2 - R * math.cos(a)
                seats.append((round(px, 3), round(py, 3), z, round(yaw_to(px, py), 1)))
                k += 1
    for sx in (-1, 1):
        for c, (x, z) in enumerate(((5.72, 0.0), (6.55, 0.3))):
            for j in range(7):
                y = -2.55 + 0.6 * j
                px = sx * x
                seats.append((px, round(y, 3), z, round(yaw_to(px, y), 1)))
    LAY['aud'] = seats
    return parts


# ───────────────────────── 看板與隊旗 ─────────────────────────
def build_board():
    x0, y0, z0, w, h = LAY['board']
    parts = []
    sv = [(x0 - w / 2, y0, z0 - h / 2), (x0 + w / 2, y0, z0 - h / 2), (x0 + w / 2, y0, z0 + h / 2), (x0 - w / 2, y0, z0 + h / 2)]
    scr = L.obj('board_screen', sv, [(0, 1, 2, 3)], M['board'], smooth=False, uv=None)
    L.uv_fit(scr, axis='y')
    L.fix_normals(scr)
    # 法線要朝 −Y（觀眾那側）
    if scr.data.polygons[0].normal.y > 0:
        L.fix_normals(scr, inside=True)
    parts.append(scr)
    fw, fd = 0.075, 0.09
    for name, size, c in (('t', (w + 2 * fw, fd, fw), (x0, y0 + fd / 2 - 0.02, z0 + h / 2 + fw / 2)),
                          ('b', (w + 2 * fw, fd, fw), (x0, y0 + fd / 2 - 0.02, z0 - h / 2 - fw / 2)),
                          ('l', (fw, fd, h), (x0 - w / 2 - fw / 2, y0 + fd / 2 - 0.02, z0)),
                          ('r', (fw, fd, h), (x0 + w / 2 + fw / 2, y0 + fd / 2 - 0.02, z0))):
        parts.append(L.box('board_frame_' + name, size, c, M['frame'], bevel=0.012, segments=2))
    parts.append(L.box('board_back', (w + 0.1, 0.03, h + 0.1), (x0, y0 + 0.06, z0), M['dark']))
    parts.append(L.box('board_lip', (w * 0.4, 0.05, 0.018), (x0, y0 - 0.018, z0 - h / 2 - fw - 0.006), M['trim']))
    for sx in (-1, 1):
        parts.append(L.tube('board_cable%d' % sx, [(x0 + sx * w * 0.36, y0 + 0.03, z0 + h / 2 + fw), (x0 + sx * w * 0.36, y0 + 0.03, 12.0)], 0.005, sides=5, material=M['metal']))
    return parts


def build_banners():
    bx, by, bz, bw, bl = LAY['banner']
    parts = []
    for side, sx in (('aff', -1), ('neg', 1)):
        x = sx * bx
        rod = L.tube('banner_rod_' + side, [(x - bw / 2 - 0.1, by, bz + 0.03), (x + bw / 2 + 0.1, by, bz + 0.03)], 0.016, sides=8, material=M['trim'])
        parts.append(rod)
        for ex in (-1, 1):
            fin = L.lathe('banner_fin_%s_%d' % (side, ex), [(0, 0), (0.026, 0.01), (0.03, 0.03), (0.018, 0.05), (0, 0.07)], 12, M['trim'])
            fin.rotation_euler = (0, math.radians(90 * ex), 0)
            fin.location = (x + ex * (bw / 2 + 0.1), by, bz + 0.03)
            L.apply_transform(fin)
            parts.append(fin)
            parts.append(L.tube('banner_cable_%s_%d' % (side, ex), [(x + ex * bw * 0.42, by, bz + 0.05), (x + ex * bw * 0.42, by, 12.0)], 0.004, sides=5, material=M['metal']))
        cloth = L.wavy_sheet('banner_' + side, bw, bl, 10, 8, 0.03, 1.5, M['banner'], origin=(x, by, bz), tail=0.3)
        L.fix_normals(cloth)
        # 貼圖：正方用左半張、反方用右半張；正面朝 −Y
        lay = cloth.data.uv_layers.active
        for poly in cloth.data.polygons:
            for li in poly.loop_indices:
                u, v = lay.data[li].uv
                lay.data[li].uv = ((u * 0.5) if side == 'aff' else (0.5 + u * 0.5), v)
        if cloth.data.polygons[len(cloth.data.polygons) // 2].normal.y > 0:
            L.fix_normals(cloth, inside=True)
        parts.append(cloth)
    return parts


# ───────────────────────── 重複擺放的單元（原點在地面、正面朝 −Y） ─────────────────────────
def leg(name, top, bottom, r=0.013):
    return L.tube(name, [top, bottom], r, sides=6, material=M['metal'])


def unit_chair():
    seat = L.box('c_seat', (0.50, 0.48, 0.08), (0, -0.01, 0.46), M['seat'], bevel=0.03, segments=3)
    back = L.sector('c_back', 0, -0.32, 0.50, 0.56, 64, 116, 0.56, 1.0, M['seat'], seg=10)
    L.bevel(back, 0.018, 2)
    conn = L.box('c_conn', (0.08, 0.05, 0.12), (0, 0.205, 0.52), M['metal'])
    legs = [leg('c_leg%d' % i, (sx * 0.19, sy * 0.17, 0.42), (sx * 0.235, sy * 0.215, 0.0)) for i, (sx, sy) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1)))]
    return L.join('u_chair', [seat, back, conn] + legs)


def unit_jchair():
    seat = L.box('j_seat', (0.56, 0.52, 0.09), (0, -0.01, 0.47), M['seat'], bevel=0.035, segments=3)
    back = L.sector('j_back', 0, -0.34, 0.52, 0.59, 61, 119, 0.58, 1.24, M['seat'], seg=12)
    L.bevel(back, 0.02, 2)
    parts = [seat, back]
    for sx in (-1, 1):
        parts.append(L.box('j_arm%d' % sx, (0.06, 0.44, 0.04), (sx * 0.31, -0.02, 0.69), M['wood'], bevel=0.012, segments=2))
        parts.append(leg('j_armpost%d' % sx, (sx * 0.31, -0.16, 0.68), (sx * 0.30, -0.12, 0.47), 0.012))
    parts += [leg('j_leg%d' % i, (sx * 0.21, sy * 0.19, 0.43), (sx * 0.26, sy * 0.24, 0.0), 0.015) for i, (sx, sy) in enumerate(((-1, -1), (1, -1), (1, 1), (-1, 1)))]
    return L.join('u_jchair', parts)


def unit_aseat():
    seat = L.box('a_seat', (0.46, 0.44, 0.08), (0, -0.04, 0.44), M['aseat'], bevel=0.025, segments=2)
    back = L.box('a_back', (0.48, 0.07, 0.5), (0, 0.2, 0.74), M['aseat'], bevel=0.025, segments=2)
    back.rotation_euler = (math.radians(-8), 0, 0)
    L.apply_transform(back)
    parts = [seat, back]
    for sx in (-1, 1):
        parts.append(L.box('a_side%d' % sx, (0.045, 0.5, 0.6), (sx * 0.27, 0.0, 0.3), M['dark'], bevel=0.01, segments=1))
    return L.join('u_aseat', parts)


def unit_person():
    torso = L.lathe('p_torso', [(0.0, 0.55), (0.13, 0.55), (0.18, 0.64), (0.205, 0.80), (0.198, 0.92), (0.15, 0.99), (0.075, 1.03), (0.052, 1.06), (0.05, 1.09), (0, 1.09)], 16, M['crowd'])
    torso.scale = (1.0, 0.58, 1.0)
    L.apply_transform(torso)
    prof = [(0.105 * math.sin(math.pi * i / 8), 1.19 - 0.12 * math.cos(math.pi * i / 8)) for i in range(9)]
    head = L.lathe('p_head', prof, 14, M['crowd'])
    head.scale = (0.92, 1.0, 1.0)
    L.apply_transform(head)
    return L.join('u_person', [torso, head])


def unit_mic():
    base = L.lathe('m_base', [(0, 0), (0.046, 0), (0.049, 0.006), (0.04, 0.016), (0.012, 0.022), (0, 0.022)], 20, M['metal'])
    pts = [(0, 0, 0.02), (0, 0.0, 0.14), (0, 0.012, 0.24), (0, 0.05, 0.31), (0, 0.1, 0.345), (0, 0.135, 0.355)]
    neck = L.tube('m_neck', pts, 0.0055, sides=7, material=M['metal'])
    head = L.tube('m_head', [(0, 0.15, 0.359), (0, 0.17, 0.364), (0, 0.205, 0.372)], 0.0, sides=10, material=M['metal'], radii=[0.0105, 0.012, 0.0105])
    ring = L.tube('m_ring', [(0, 0.135, 0.355), (0, 0.15, 0.359)], 0.0125, sides=10, material=M['micRing'])
    return L.join('u_mic', [base, neck, head, ring])


def unit_cup():
    cup = L.lathe('cup_glass', [(0, 0.0), (0.03, 0.0), (0.034, 0.004), (0.037, 0.11), (0.034, 0.11), (0.031, 0.009), (0, 0.009)], 20, M['glass'])
    water = L.lathe('cup_water', [(0, 0.009), (0.0312, 0.009), (0.0328, 0.072), (0, 0.072)], 16, M['water'])
    return L.join('u_cup', [cup, water])


def unit_plate():
    w, h, d = 0.30, 0.092, 0.075
    v = [(-w / 2, -d / 2, 0), (w / 2, -d / 2, 0), (w / 2, 0, h), (-w / 2, 0, h),
         (w / 2, d / 2, 0), (-w / 2, d / 2, 0), (-w / 2, 0, h), (w / 2, 0, h)]
    f = [(0, 1, 2, 3), (4, 5, 6, 7), (0, 3, 5), (1, 4, 2)]
    ob = L.obj('u_plate', v, f, M['plate'], smooth=False, uv=None)
    lay = ob.data.uv_layers.new(name='UVMap')
    uvs = {0: (0, 0), 1: (1, 0), 2: (1, 1), 3: (0, 1)}
    for pi, poly in enumerate(ob.data.polygons):
        for li in poly.loop_indices:
            vi = ob.data.loops[li].vertex_index
            if pi == 0:
                lay.data[li].uv = uvs[vi]
            elif pi == 1:       # 背面：左右對調，從後面看也是正的字
                lay.data[li].uv = {4: (0, 0), 5: (1, 0), 6: (1, 1), 7: (0, 1)}[vi]
            else:
                lay.data[li].uv = (0.01, 0.5)
    L.fix_normals(ob)
    return ob


def main():
    L.reset()
    mats()
    static = []
    static += build_stage()
    static += build_desk('aff')
    static += build_desk('neg')
    static += build_lectern()
    static += build_bench()
    static += build_audience()
    static += build_board()
    static += build_banners()
    ks = L.join('kit_static', static)
    ks['layout'] = json.dumps(LAY, separators=(',', ':'))
    units = [unit_chair(), unit_jchair(), unit_aseat(), unit_person(), unit_mic(), unit_cup(), unit_plate()]
    for u in units:
        u.location = (0, 0, 0)
    L.export_glb(OUT)
    if '--preview' in sys.argv:
        p = sys.argv[sys.argv.index('--preview') + 1]
        for i, u in enumerate(units):
            u.location = (-3 + i * 0.9, -4.5, 0)
        L.preview(p, cam_pos=(0, -11.5, 4.2), look=(0, 2.0, 0.9), lens=30, size=(960, 640), samples=24)


if __name__ == '__main__':
    main()
