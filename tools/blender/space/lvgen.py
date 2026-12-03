"""WARMTH 3D SPACE · 三個新樓層的通用產生器（第三輪；聖誕、巧克力、薔薇、蒸汽波共用，深海另有 ocean/levels.py）。
每間房的 <房間>/levels.py 寫一份 TH（材質、屋頂形狀、牆的樣式、色票）＋自己的招牌家具，呼叫 run(TH, hooks)：
  閣樓   山牆屋頂或拱頂（屋頂內面＋外面兩層、椽木、天窗）、兩端山牆（圓窗、往外面樓梯的門）、地板與地毯
         標準家具：photos 照片牆、trunk 回憶箱（*_lid）、books 書櫃、seat 窗邊臥榻、side 邊几燈、door 門片（door）
  地下室 四面牆（護牆板／拱龕／直條木板／霓虹線）＋外側土層、天花橫樑、地板
         標準家具：vit0-2 收藏櫃（*_door）、chest 寶箱（treasure_lid）、gacha 扭蛋機（gacha_knob）、lamp0/1 吊燈、stairs 樓梯
  花園   起伏的地面＋土層、踏石、圍籬、房子的正面與本體（剖面圖裡藏起來）
         標準家具：house、clock 時鐘（clock_hand）、bench 長椅、pethouse 寵物屋、hatch 地窖口（ghatch_lid）
  連接   主屋地基、上閣樓的螺旋梯、下地下室的梯子、門口到花園的踏石
各房間的招牌家具（閣樓的吊燈 lamp、地下室與花園的招牌擺設、花園的植物）由 hooks 提供。
座標同 ocean/levels.py：擺放位置寫 three.js 的區域座標 (x, z)，P(x, z) 換成 Blender 的 (x, -z)。"""
import sys, os, math, random, json
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from levelkit import *

G = {'room': None, 'OUT': None, 'PLACE': {}, 'TH': None}
D_A, X_A, VK, RH = 3.0, 3.82, 0.9, 3.4          # 閣樓：半深、半寬（牆中心）、矮牆高、屋脊高
CW, CD, CH = 3.85, 3.0, 3.0                      # 地下室
GW, GD = 4.1, 3.2                                # 花園
DOOR_U = -1.0                                    # 閣樓右山牆的門（Blender y；three z = 1.0）


def P(x, z, h=0.0):
    return (x, -z, h)


def fpath(name):
    return os.path.join(G['OUT'], name + '.glb')


def furn(level, key, objs, at, ry=0.0, top=None, fp=(0.8, 0.8), y=None):
    """家具：在原點建好 → 匯出 lv_<層>_<鍵>.glb → 搬到擺放的位置（給剖面的簡化模型用）。"""
    objs = [o for o in objs if o is not None]
    info = B.export_glb(fpath('lv_%s_%s' % (level, key)), objs)
    print('  ▶ lv_%s_%s %6d tris %6.1f KB 材質=%s' % (level, key, info['tris'], info['kb'], info['materials']))
    bpy.context.view_layer.update()
    for o in objs:
        B.apply_transform(o)
        B.move(o, rot_deg=(0, 0, math.degrees(ry)), loc=(at[0], -at[1], y or 0.0))
    rec = {'at': [round(at[0], 3), round(at[1], 3)], 'ry': round(ry, 4), 'fp': [round(fp[0], 2), round(fp[1], 2)]}
    if top is not None:
        rec['top'] = round(top, 3)
    if y:
        rec['y'] = round(y, 3)
    G['PLACE'].setdefault(level, {})[key] = rec
    return objs


def th(k, d=None):
    return G['TH'].get(k, d)


# ═════════════════════════ 屋頂剖面 ═════════════════════════
def prof(kind, D=D_A, vk=VK, rh=RH, n=10):
    """屋頂半邊的剖面（從簷口 (D, vk) 到屋脊 (0, rh)），d＝離中線的距離。"""
    if kind == 'vault':
        return [(D * math.cos(a), vk + (rh - vk) * math.sin(a)) for a in [i / n * math.pi / 2 for i in range(n + 1)]]
    if kind == 'mansard':
        return [(D, vk), (D - 0.55, vk + (rh - vk) * 0.66), (0.0, rh)]
    return [(D, vk), (0.0, rh)]


def offset_prof(pr, t):
    out = []
    for i, (d, z) in enumerate(pr):
        nx = nz = 0.0
        for j in (i - 1, i):
            if 0 <= j < len(pr) - 1:
                (d0, z0), (d1, z1) = pr[j], pr[j + 1]
                L = math.hypot(d1 - d0, z1 - z0) or 1.0
                nx += (z1 - z0) / L
                nz += -(d1 - d0) / L
        L = math.hypot(nx, nz) or 1.0
        out.append((d + nx / L * t, z + nz / L * t))
    return out


def prof_h(pr, d):
    """剖面在距離 d 的高度（內面）。"""
    for (d0, z0), (d1, z1) in zip(pr[:-1], pr[1:]):
        if d1 <= d <= d0:
            k = (d0 - d) / ((d0 - d1) or 1)
            return z0 + (z1 - z0) * k
    return pr[-1][1] if d < pr[-1][0] else pr[0][1]


def band(name, pr, s, X, mat, t, uv=0.9):
    """沿著剖面拉出的一片厚板（屋頂半邊的一層）。"""
    verts, faces = [], []
    for (d, z) in pr:
        verts += [(-X, s * d, z), (X, s * d, z)]
    for i in range(len(pr) - 1):
        a, b = 2 * i, 2 * i + 2
        faces.append((a, a + 1, b + 1, b))
    o = B.mesh_obj(name, verts, faces, mat)
    B.solidify(o, t, offset=1.0)
    B.apply(o)
    B.fix_normals(o)
    B.uv_box(o, uv)
    B.shade(o, 40)
    return o


def roof_half(s, kind, X=X_A + 0.12, sky=False):
    """閣樓屋頂的半邊：內面（天花）＋外面（屋瓦）＋椽木；sky＝後半邊開一扇天窗（skylight，網頁端換成星空）。"""
    pr = prof(kind)
    ps = []
    if kind == 'vault' and th('a_glassroof'):
        # 玻璃拱頂：一格一格的玻璃＋拱肋
        ps.append(band('glass', pr, s, X, th('a_glassroof'), 0.02))
    else:
        ps.append(band('ceil', pr, s, X, th('a_ceil'), 0.035))
        ps.append(band('roof', offset_prof(pr, 0.035), s, X + 0.06, th('a_roof'), 0.07))
        # 簷口的收邊
        d0, z0 = offset_prof(pr, 0.1)[0]
        ps.append(bx('eave', 2 * X + 0.16, 0.1, 0.07, 0, s * (d0 + 0.02), z0 - 0.02, th('a_trim'), bev=0.01, uv=None))
    rp = offset_prof(pr, -0.045)
    n = 7 if kind != 'vault' else 9
    for i in range(n):
        x = -X + 0.18 + i * (2 * X - 0.36) / (n - 1)
        ps.append(tube('raf', [(x, s * d, z) for (d, z) in rp], 0.05 if kind != 'vault' else 0.035, th('a_beam'), res=4, bres=1, kind='POLY'))
    if sky:
        # 天窗：剖面上 d∈[0.7, 2.1] 的一塊，框＋玻璃面（skylight）
        da, db = 0.7, 2.15
        za, zb = prof_h(pr, da) - 0.04, prof_h(pr, db) - 0.04
        w = 1.25
        pane = B.mesh_obj('skylight', [(-w, s * db, zb), (w, s * db, zb), (w, s * da, za), (-w, s * da, za)], [(0, 1, 2, 3)], th('a_sky', 'emissive_sky'))
        B.uv_fit(pane)
        sk = mk([pane], 'skylight')
        ps.append(sk)
        for (p, q) in (((-w, db, zb), (w, db, zb)), ((-w, da, za), (w, da, za)), ((-w, db, zb), (-w, da, za)), ((w, db, zb), (w, da, za)), ((0, db, zb), (0, da, za))):
            ps.append(tube('skyf', [(p[0], s * p[1], p[2] - 0.01), (q[0], s * q[1], q[2] - 0.01)], 0.035, th('a_trim'), res=4, bres=1, kind='POLY'))
    return ps


def gable_wall(sx, kind, door=False, win='round'):
    """山牆（左右兩端）：外形跟著屋頂外緣；圓窗或拱窗（玻璃 a_win 晚上會亮）；右邊有往外面樓梯的門。"""
    outer = offset_prof(prof(kind), 0.11)
    dw = outer[0][0]
    outline = [(-dw, 0.0), (dw, 0.0)] + outer + [(-d, z) for (d, z) in reversed(outer)][1:]
    cuts, deco = [], []
    wu = 0.7 if door else 0.0
    if win == 'round':
        cuts.append(ellipse(0.5, 0.5, 36, wu, 1.85))
        rg = ring3d('wring', [(0.5, -0.1), (0.58, -0.1), (0.58, 0.1), (0.5, 0.1)], 36, th('a_trim'))
        B.move(rg, rot_deg=(90, 0, 0), loc=(wu, 0, 1.85))
        deco.append(rg)
        g = cyl('wglass', 0.5, 0.012, (0, 0, 0), th('a_win', 'emissive_win'), 32, uv=None)
        B.move(g, rot_deg=(90, 0, 0), loc=(wu, 0.02, 1.85))
        deco.append(g)
        for k in range(2):
            m = bx('mull', 1.0, 0.03, 0.03, 0, 0, 0, th('a_trim'), bev=0.004, uv=None)
            B.move(m, rot_deg=(0, 90 * k, 0), loc=(wu, 0.06, 1.85))
            deco.append(m)
    else:
        o = rarch(wu, 0.9, 1.0, 1.85, 0.4)
        cuts.append(o)
        g = B.extrude_outline('wglass', list(o), 0.012, th('a_win', 'emissive_win'))
        B.move(g, loc=(0, 0.02, 0))
        deco.append(g)
        fr = B.molding('wfr', o, [(-0.05, -0.1), (0.05, -0.1), (0.05, 0.1), (-0.05, 0.1)], z=0.0, material=th('a_trim'), closed=True)
        B.move(fr, rot_deg=(90, 0, 0))
        deco.append(fr)
        deco.append(bx('mull', 0.03, 0.04, 1.2, wu, 0.06, 1.65, th('a_trim'), bev=0.004, uv=None))
        deco.append(bx('sill', 1.05, 0.22, 0.05, wu, 0.1, 0.98, th('a_trim'), bev=0.008, uv=None))
    if door:
        dd = rrect(DOOR_U, 0.9, 0.0, 2.0, r=0.4)
        cuts.append(dd)
        fr = B.molding('dfr', dd, [(-0.06, -0.12), (0.06, -0.12), (0.06, 0.12), (-0.06, 0.12)], z=0.0, material=th('a_trim'), closed=True)
        B.move(fr, rot_deg=(90, 0, 0))
        deco.append(fr)
    w = poly_wall(outline, th('a_wall'), cuts=cuts, uv=0.9, t=0.16)
    deco.append(bx('base', 2 * dw, 0.2, 0.1, 0, 0, 0.05, th('a_beam'), bev=0.01, uv=0.8))
    parts = [w] + deco
    o = mk(parts, 'gable')
    B.move(o, rot_deg=(0, 0, 90 if sx > 0 else -90), loc=(sx * X_A, 0, 0))
    return o


def knee_wall(s):
    ps = [bx('knee', 2 * X_A, 0.12, VK, 0, s * D_A, VK / 2, th('a_wall'), bev=0.01, uv=0.9)]
    ps.append(bx('kbase', 2 * X_A - 0.1, 0.05, 0.12, 0, s * (D_A - 0.07), 0.06, th('a_beam'), bev=0.008, uv=0.8))
    return ps


def build_attic(hooks):
    reset()
    kind = th('a_roofkind', 'gable')
    objs = []
    fl = planks('pl', -3.72, 3.72, -3.02, 3.02, th('a_floor')[0], w=0.2, th=0.06, z=0.0, along='X', jitter=True, mats=th('a_floor'))
    fl.append(bx('edge', 7.96, 6.56, 0.24, 0, 0, -0.18, th('a_edge', th('a_beam')), bev=0.02, uv=0.9))
    if th('a_rug'):
        r1, r2 = th('a_rug')
        rug = lat('rug', [(0.0, 0.0), (1.25, 0.0), (1.27, 0.012), (1.25, 0.024), (0.0, 0.024)], r1, 48, sub=0)
        B.move(rug, scale=(1.0, 0.72, 1.0), loc=(0.1, -0.15, 0.0))
        fl.append(rug)
        rg = ring3d('rugb', [(1.0, 0.0), (1.1, 0.0), (1.1, 0.026), (1.0, 0.026)], 48, r2)
        B.move(rg, scale=(1.0, 0.72, 1.0), loc=(0.1, -0.15, 0.0))
        fl.append(rg)
    if hooks.get('attic_floor'):
        fl += hooks['attic_floor']()
    objs.append(mk(fl, 'G_floor'))
    ridge = tube('ridge', [(-X_A - 0.1, 0, RH - 0.06), (X_A + 0.1, 0, RH - 0.06)], 0.07, th('a_beam'), res=4, kind='POLY')
    # 屋頂兩半是自己的節點（W_roofb／W_rooff）：網頁端朝鏡頭的那一半整片藏起來（不壓扁，壓扁會蓋住地板）
    objs.append(wall_node(knee_wall(+1), 'W_back', 0, D_A + 0.12))
    objs.append(wall_node(roof_half(+1, kind, sky=bool(th('a_skylight'))) + [ridge], 'W_roofb', 0, D_A + 0.12))
    objs.append(wall_node(knee_wall(-1), 'W_front', 0, -D_A - 0.12))
    objs.append(wall_node(roof_half(-1, kind), 'W_rooff', 0, -D_A - 0.12))
    objs.append(wall_node([gable_wall(-1, kind, win=th('a_winkind', 'round'))], 'W_left', -X_A, 0))
    objs.append(wall_node([gable_wall(+1, kind, door=True, win=th('a_winkind', 'round'))], 'W_right', X_A, 0))

    fu = []
    W, M, T_ = th('wood'), th('metal'), th('wood2', th('wood'))
    # 照片牆（矮的立式布板＋相框＋拍立得＋燈串）
    ps = []
    Wd, Hh, z0 = 2.2, 0.95, 0.42
    for sx in (-1, 1):
        ps.append(cyl('post', 0.03, z0 + Hh + 0.1, (sx * (Wd / 2 + 0.03), 0, 0), M, 12, uv=None))
        ps.append(bx('foot', 0.08, 0.5, 0.04, sx * (Wd / 2 + 0.03), 0, 0.02, M, bev=0.01, uv=None))
    ps.append(bx('board', Wd, 0.04, Hh, 0, 0, z0 + Hh / 2, th('board', 'felt_sand'), bev=0.01, uv=0.8))
    fr = B.molding('bfr', [(-Wd / 2, z0), (Wd / 2, z0), (Wd / 2, z0 + Hh), (-Wd / 2, z0 + Hh)], [(-0.035, -0.03), (0.035, -0.03), (0.035, 0.03), (-0.035, 0.03)], material=M, closed=True)
    B.move(fr, rot_deg=(90, 0, 0))
    ps.append(fr)
    spots = [(-0.78, 1.12, 0.42, 0.3), (-0.25, 1.17, 0.3, 0.34), (0.3, 1.1, 0.46, 0.3), (0.8, 1.16, 0.3, 0.28), (-0.6, 0.72, 0.36, 0.28), (0.02, 0.7, 0.32, 0.34), (0.58, 0.74, 0.4, 0.28)]
    fms = th('frames', [M, W, 'ceramic_paper'])
    for i, (x, z, w, h) in enumerate(spots):
        ps.append(frame_pic('ph%d' % i, x, -0.035, z, w, h, fms[i % len(fms)], 'ceramic_ph%d' % (i % 5), depth=0.03, border=0.03))
    rnd = random.Random(11)
    for i in range(6):
        x = -0.92 + i * 0.37 + rnd.uniform(-0.04, 0.04)
        o = mk([bx('pol', 0.16, 0.006, 0.19, 0, 0, 0, 'ceramic_paper', bev=0.001, uv=None), bx('polp', 0.13, 0.004, 0.13, 0, -0.005, 0.015, 'ceramic_ph%d' % ((i + 2) % 5), bev=0.001, uv=None),
                B.uvsphere('pin', 0.012, (0, -0.01, 0.085), 6, 4, M)], 'pol')
        B.move(o, rot_deg=(0, rnd.uniform(-9, 9), 0), loc=(x, -0.03, 0.5 + rnd.uniform(-0.02, 0.03)))
        ps.append(o)
    line = sag((-Wd / 2, -0.06, z0 + Hh + 0.06), (Wd / 2, -0.06, z0 + Hh + 0.06), 0.14, 12)
    ps += stringlights('sl', line, 'iron', th('glow'), every=0.22, r=0.02)
    fu += furn('attic', 'photos', [mk(ps, 'photowall')], (-0.35, -2.0), 0.0, fp=(2.4, 0.5))
    # 回憶箱（蓋子 trunk_lid 會開）：信、緞帶；房間可以換成自己的內容
    fill = hooks['trunk_fill']() if hooks.get('trunk_fill') else []
    fill += [bx('lt%d' % i, 0.22, 0.15, 0.012, -0.18 + 0.03 * i, -0.04 + 0.02 * i, 0.395 + 0.012 * i, 'ceramic_paper', bev=0.002, uv=None) for i in range(3)]
    fill.append(bx('ribbon', 0.24, 0.03, 0.04, -0.15, -0.02, 0.43, th('ribbon', 'velvet_coral'), bev=0.004, uv=None))
    body, lid = chest('trunk', th('trunk', th('leather')), M, M, w=0.92, d=0.56, h=0.42, lid_h=0.18, inner=th('trunk_in', th('fabric')[0]), fill=fill)
    fu += furn('attic', 'trunk', [body, lid], (0.9, 1.9), -0.2, fp=(1.0, 0.7))
    # 窗邊臥榻（右山牆的窗下）
    fab = th('fabric')
    ps = [bx('seatbase', 1.1, 2.2, 0.42, 0, 0, 0.21, W, bev=0.02, uv=0.8), bx('seatkick', 1.12, 2.22, 0.08, 0, 0, 0.04, M, bev=0.01, uv=None)]
    ps.append(cushion('mat', 0, 0, 0.42, 1.04, 2.12, 0.16, fab[0]))
    ps.append(cushion('back', 0.42, 0, 0.56, 0.2, 2.0, 0.5, fab[1], puff=0.25))
    for i, (y, r) in enumerate([(-0.62, -14), (0.1, 6), (0.7, 12)]):
        ps.append(cushion('pil%d' % i, 0.22, y, 0.56, 0.16, 0.42, 0.36, fab[(i + 2) % len(fab)], rot=r, puff=0.5))
    fu += furn('attic', 'seat', [mk(ps, 'daybed')], (3.05, -0.75), 0.0, top=0.58, fp=(1.15, 2.25))
    # 書櫃（左山牆邊，矮一點：屋頂斜下來）
    ps = [bx('case', 1.1, 0.36, 1.2, 0, 0, 0.6, W, bev=0.012, uv=0.8)]
    ps.append(bx('back', 1.02, 0.02, 1.12, 0, 0.16, 0.6, th('a_wall'), bev=0.002, uv=0.8))
    for z in (0.06, 0.44, 0.82, 1.18):
        ps.append(bx('sh', 1.04, 0.32, 0.03, 0, -0.01, z, T_, bev=0.004, uv=0.8))
    for i, z in enumerate((0.08, 0.46, 0.84)):
        ps += shelf_books('bk%d' % i, -0.5, 0.5 if i != 1 else 0.12, -0.01, z, th('covers'), seed=i + 3, hmin=0.17, hmax=0.25)
    ps.append(bx('crown', 1.16, 0.4, 0.06, 0, 0, 1.23, M, bev=0.01, uv=None))
    if hooks.get('books_deco'):
        ps += hooks['books_deco']()
    fu += furn('attic', 'books', [mk(ps, 'bookcase')], (-3.42, -1.45), math.pi / 2, fp=(0.45, 1.15))
    # 邊几＋小燈
    ps = [cyl('st', 0.26, 0.03, (0, 0, 0.55), th('side_top', 'ceramic_paper'), 32, uv=None), cyl('stleg', 0.035, 0.53, (0, 0, 0.02), M, 12, uv=None), cyl('stfoot', 0.2, 0.025, (0, 0, 0), M, 24, uv=None)]
    ps.append(lantern('lamp', 0.05, 0.0, 0.58, M, glass=th('glass', 'clearGlass'), glow=th('glow'), s=0.8))
    fu += furn('attic', 'side', [mk(ps, 'sidetable')], (2.1, 0.75), 0.0, top=0.58, fp=(0.55, 0.55))
    # 門片（右山牆的門口；網頁端跟著右牆降低）
    ps = [B.extrude_outline('leaf', rrect(0.0, 0.84, 0.04, 1.97, r=0.37), 0.06, th('door', W))]
    for z in (0.5, 1.15):
        ps.append(bx('pan', 0.56, 0.02, 0.42, 0, -0.035, z, th('door', W), bev=0.01, uv=None))
    knob = B.uvsphere('knob', 0.04, (0.3, -0.06, 1.0), 12, 8, M)
    ps.append(knob)
    leaf = mk(ps, 'door')
    B.move(leaf, rot_deg=(0, 0, 90))
    pivot(leaf, (0, -0.42, 0))
    fu += furn('attic', 'door', [leaf], (X_A, -DOOR_U), 0.0, fp=(0.4, 1.0))
    fu += hooks['attic'](furn) if hooks.get('attic') else []
    objs += dress_level('attic', fu, hooks)
    info = B.export_glb(fpath('lv_attic'), objs)
    print('▶ lv_attic %6d tris %6.1f KB' % (info['tris'], info['kb']))
    proxy(fpath('px_attic'), objs + fu, th('PAL'), offset=LAYOUT['attic'], ratio=0.5, drop=('W_front', 'W_rooff', 'W_front_d', 'W_left_d'), squash=('W_left',), target=8000)


# ═════════════════════════ 地下室 ═════════════════════════
def cellar_wall(axis, sign):
    """地下室的牆：內側護牆板＋上半牆面（或直條木板、拱龕），外側土層（剖面圖裡露出來），頂上壓頂。"""
    ps = []
    t = 0.26
    style = th('c_style', 'panel')
    lay = th('c_layers', [(0.5, 'concrete_rock'), (1.6, 'concrete_deep'), (2.6, 'concrete_rock'), (CH, 'concrete_deep')])
    if axis == 'Y':
        y = sign * (CD + t / 2)
        L = 2 * CW + 2 * t
        inner = y - sign * (t / 2 - 0.03)
        a, b = y - sign * (t / 2 - 0.06), y + sign * t / 2
        ps += strata('soil', -L / 2, L / 2, min(a, b), max(a, b), 0.0, CH - 0.1, lay, seed=3 + sign, face='-y' if sign < 0 else '+y')
        ps.append(bx('cap', L + 0.04, t + 0.06, 0.12, 0, y, CH - 0.04, th('c_beam'), bev=0.012, uv=0.9))
        def P_(u, z, su, sz, mat, dz=0.0, bev=0.01, uv=0.9):
            return bx('wp', su, 0.05 + dz, sz, u, inner - sign * dz / 2, z, mat, bev=bev, uv=uv)
        span = L - 0.02
    else:
        x = sign * (CW + t / 2)
        L = 2 * CD
        inner = x - sign * (t / 2 - 0.03)
        a, b = x - sign * (t / 2 - 0.06), x + sign * t / 2
        ps += strata('soil', min(a, b), max(a, b), -L / 2, L / 2, 0.0, CH - 0.1, lay, seed=5 + sign, face='-x' if sign < 0 else '+x')
        ps.append(bx('cap', t + 0.06, L, 0.12, x, 0, CH - 0.04, th('c_beam'), bev=0.012, uv=0.9))
        def P_(u, z, su, sz, mat, dz=0.0, bev=0.01, uv=0.9):
            return bx('wp', 0.05 + dz, su, sz, inner - sign * dz / 2, u, z, mat, bev=bev, uv=uv)
        span = L - 0.02
    if style == 'boards':
        n = int(span / 0.3)
        for i in range(n):
            u = -span / 2 + (i + 0.5) * span / n
            ps.append(P_(u, CH / 2 - 0.05, span / n - 0.012, CH - 0.1, th('c_wall') if i % 4 else th('c_wall2', th('c_wall'))))
        ps.append(P_(0, 0.08, span, 0.16, th('c_beam'), dz=0.03))
        ps.append(P_(0, 1.0, span, 0.06, th('c_trim', th('c_beam')), dz=0.03))
    else:
        ps.append(P_(0, 0.5, span, 1.0, th('c_wain'), bev=0.012))
        ps.append(P_(0, 1.0 + (CH - 1.0) / 2 - 0.05, span, CH - 1.0 - 0.1, th('c_wall')))
        ps.append(P_(0, 1.02, span, 0.07, th('c_trim', th('c_beam')), dz=0.04))
        ps.append(P_(0, CH - 0.2, span, 0.12, th('c_trim', th('c_beam')), dz=0.05))
        n = int(span / 0.9)
        for i in range(n):
            u = -span / 2 + (i + 0.5) * span / n
            ps.append(P_(u, 0.5, span / n - 0.16, 0.7, th('c_wain2', th('c_wain')), dz=0.025, bev=0.012))
        if style == 'neon':
            ps.append(P_(0, CH - 0.32, span, 0.035, th('c_neon', 'emissive_neon'), dz=0.06, bev=0.004, uv=None))
            ps.append(P_(0, 1.12, span, 0.025, th('c_neon2', th('c_neon', 'emissive_neon')), dz=0.06, bev=0.004, uv=None))
    return ps


def arches_back():
    """後牆三個拱龕（巧克力酒窖、古董室）：拱形的框，裡面深一點的顏色。"""
    ps = []
    for x in th('c_arch_x', (-1.45, 0.0, 1.45)):
        o = rarch(x, 1.25, 0.0, 1.95, 0.62)
        fr = B.molding('afr', o, [(-0.08, -0.06), (0.08, -0.06), (0.08, 0.06), (-0.08, 0.06)], z=0.0, material=th('c_trim', th('c_beam')), closed=False)
        B.move(fr, rot_deg=(90, 0, 0), loc=(0, CD - 0.02, 0))
        ps.append(fr)
        bk = B.extrude_outline('aback', rarch(x, 1.19, 0.0, 1.95, 0.6), 0.02, th('c_alcove', th('c_wain')))
        B.move(bk, loc=(0, CD - 0.035, 0))
        ps.append(bk)
    return ps


def build_cellar(hooks):
    reset()
    objs = []
    fl = [bx('base', 2 * CW + 0.5, 2 * CD + 0.5, 0.12, 0, 0, -0.06, th('c_floor0', 'concrete_sand'), bev=0.01, uv=1.1)]
    if th('c_tiles'):
        ta, tb = th('c_tiles')
        n, m, s = 14, 11, 0.54
        for i in range(n):
            for j in range(m):
                x, y = -CW + (i + 0.5) * (2 * CW / n), -CD + (j + 0.5) * (2 * CD / m)
                fl.append(bx('tile', 2 * CW / n - 0.02, 2 * CD / m - 0.02, 0.03, x, y, 0.015, ta if (i + j) % 2 else tb, bev=0.004, uv=None))
    else:
        fm = th('c_floor')
        fl += planks('deck', -CW, CW, -CD, CD, fm[0], w=0.24, th=0.04, z=0.04, along='X', jitter=True, mats=fm)
    if th('c_rug'):
        r1, r2 = th('c_rug')
        fl.append(bx('rug', 3.4, 1.9, 0.02, 0.2, -0.3, 0.05, r1, bev=0.004, uv=0.6))
        fl.append(bx('rugb', 3.2, 1.7, 0.022, 0.2, -0.3, 0.052, r2, bev=0.004, uv=0.6))
        fl.append(bx('rugc', 2.9, 1.4, 0.024, 0.2, -0.3, 0.054, r1, bev=0.004, uv=0.6))
    fl += strata('base', -CW - 0.26, CW + 0.26, -CD - 0.26, CD + 0.26, -1.0, -0.12, th('c_base_layers', [(-0.7, 'concrete_rock'), (-0.35, 'concrete_deep'), (-0.12, 'concrete_rock')]), seed=9)
    objs.append(mk(fl, 'G_floor'))
    wb = cellar_wall('Y', +1) + (arches_back() if th('c_arches') else [])
    objs += [wall_node(wb, 'W_back', 0, CD), wall_node(cellar_wall('Y', -1), 'W_front', 0, -CD), wall_node(cellar_wall('X', -1), 'W_left', -CW, 0), wall_node(cellar_wall('X', +1), 'W_right', CW, 0)]
    bm = [bx('beam', 2 * CW + 0.5, 0.18, 0.2, 0, y, CH - 0.1, th('c_beam'), bev=0.015, uv=0.9) for y in (0.4, 2.2)]
    objs.append(mk(bm, 'G_beams'))

    fu = []
    M = th('metal')
    for i, x in enumerate((-1.45, 0.0, 1.45)):
        body, door = vitrine('vit%d' % i, th('vit_frame', M), th('glass', 'clearGlass'), th('vit_base', th('wood')), th('vit_shelf', 'ceramic_paper'), w=0.86, d=0.56, h=1.85, plinth=0.5, light=th('vit_glow', 'emissive_aqua'), top=th('vit_top', 'dome'))
        fu += furn('cellar', 'vit%d' % i, [body, door], (x, -2.35), 0.0, fp=(0.95, 0.65))
    # 寶箱（打開灑金幣）
    coins = []
    rnd = random.Random(5)
    for i in range(22):
        coins.append(cyl('coin', 0.04, 0.008, (rnd.uniform(-0.32, 0.32), rnd.uniform(-0.17, 0.17), 0.41 + rnd.uniform(0, 0.05)), 'gold', 14, uv=None))
    coins.append(rock('pile', 0, 0, 0.3, 0.3, 'gold', seed=2, squash=0.28, lump=0.1))
    for k, c in enumerate(th('gems', ['ceramic_coral', 'ceramic_teal'])):
        coins.append(B.uvsphere('gem', 0.05 - 0.01 * k, (0.12 - 0.27 * k, -0.05 + 0.11 * k, 0.47), 10, 6, c))
    body, lid = chest('treasure', th('chest', th('wood')), M, 'gold', w=0.95, d=0.58, h=0.44, lid_h=0.2, inner=th('chest_in', th('fabric')[0]), fill=coins)
    fu += furn('cellar', 'chest', [body, lid], (-0.55, 0.55), 0.25, fp=(1.05, 0.75))
    # 扭蛋機（轉鈕 gacha_knob）
    gb = th('gacha_body', 'lacquer_navy')
    ps = [lat('gbase', [(0.0, 0), (0.3, 0), (0.32, 0.05), (0.26, 0.1), (0.24, 0.7), (0.28, 0.75), (0.0, 0.76)], gb, 32, sub=1)]
    ps.append(ring3d('gband', [(0.245, 0.3), (0.26, 0.3), (0.26, 0.36), (0.245, 0.36)], 32, M))
    ps.append(bx('chute', 0.16, 0.1, 0.14, 0, -0.24, 0.18, M, bev=0.02, uv=None))
    ps.append(lat('gtop', [(0.0, 1.45), (0.12, 1.45), (0.09, 1.52), (0.0, 1.55)], M, 24, sub=0))
    ps.append(B.uvsphere('gglass', 0.36, (0, 0, 1.1), 32, 18, th('glass', 'clearGlass')))
    rnd = random.Random(8)
    caps = th('caps', ['ceramic_coral', 'ceramic_sun', 'ceramic_teal', 'ceramic_paper'])
    for i in range(22):
        a, r, z = rnd.uniform(0, TAU), rnd.uniform(0, 0.26), rnd.uniform(0.82, 1.05)
        ps.append(B.uvsphere('cap', 0.06, (r * math.cos(a), r * math.sin(a), z), 12, 8, caps[i % len(caps)]))
    knob = mk([cyl('knobd', 0.08, 0.04, (0, 0, 0), M, 20, uv=None), bx('knobh', 0.12, 0.03, 0.03, 0, 0, 0.05, M, bev=0.008, uv=None)], 'gacha_knob')
    B.move(knob, rot_deg=(90, 0, 0), loc=(0, -0.25, 0.5))
    pivot(knob, (0, -0.25, 0.5))
    fu += furn('cellar', 'gacha', [mk(ps, 'gacha'), knob], (2.35, 0.85), -0.45, fp=(0.7, 0.7))
    # 吊燈 ×2（房間可以換造型）
    for i, x in enumerate((-0.4, 1.8)):
        lt = hooks['cellar_lamp'](i) if hooks.get('cellar_lamp') else lantern('lamp%d' % i, 0, 0, 0, M, glass=th('glass', 'clearGlass'), glow=th('glow'), s=1.25, hang=0.9)
        fu += furn('cellar', 'lamp%d' % i, [lt], (x, -0.4), 0.0, fp=(0.3, 0.3), y=2.0)
    # 樓梯：沿左牆往前爬到頂（上面接花園的地窖口）
    st = stair('st', 0.0, 1.22, 0.0, CH - 0.04, 2.45, 0.9, th('stair', th('wood2', th('wood'))), axis='-Y', stringer=th('wood'), rail=M, post='one')
    fu += furn('cellar', 'stairs', [mk(st, 'stairs')], (-3.25, 0.6), 0.0, fp=(1.0, 2.5))
    fu += hooks['cellar'](furn) if hooks.get('cellar') else []
    objs += dress_level('cellar', fu, hooks, [(-CW - 0.1, -2.5, 0.55, 1.6, 0.0, 2.2)])
    info = B.export_glb(fpath('lv_cellar'), objs)
    print('▶ lv_cellar %6d tris %6.1f KB' % (info['tris'], info['kb']))
    proxy(fpath('px_cellar'), objs + fu, th('PAL'), offset=LAYOUT['cellar'], ratio=0.5, drop=('W_front', 'W_front_d', 'W_left_d'), squash=('W_left',), target=8000)


# ═════════════════════════ 花園 ═════════════════════════
def stone(name, x, z, r, mat, sq=0.82, h=0.05, rot=0.0):
    o = cyl(name, r, h, (0, 0, 0), mat, 14, uv=None)
    B.move(o, scale=(1.0, sq, 1.0), rot_deg=(0, 0, rot), loc=P(x, z, -0.01))
    return o


def fence(kind, mat, mat2=None):
    ps = []
    mat2 = mat2 or mat
    rnd = random.Random(3)
    pts = [(-GW + 0.15 + i * (2 * GW - 0.3) / 10, GD - 0.12) for i in range(11)]
    sides = [[(-GW + 0.12, GD - 0.12 - i * 0.95) for i in range(1, 7)], [(GW - 0.12, GD - 0.12 - i * 0.95) for i in range(1, 7)]]
    if kind == 'hedge':
        ps.append(bx('hedge', 2 * GW - 0.1, 0.36, 0.5, 0, -(GD - 0.2), 0.25, mat, bev=0.08, uv=0.7))
        for sx in (-1, 1):
            ps.append(bx('hedge', 0.36, 2 * GD - 1.4, 0.5, sx * (GW - 0.2), 0.5, 0.25, mat, bev=0.08, uv=0.7))
        for i in range(14):
            x = rnd.uniform(-GW + 0.3, GW - 0.3)
            ps.append(B.uvsphere('bud', 0.05, (x, -(GD - 0.03), 0.32 + rnd.uniform(-0.1, 0.12)), 8, 6, mat2))
        return ps
    allp = pts + sides[0] + sides[1]
    for (x, z) in allp:
        if kind == 'picket':
            p = bx('pk', 0.07, 0.035, 0.52, 0, 0, 0.26, mat, bev=0.008, uv=None)
            tip = lat('tip', [(0.0, 0.52), (0.05, 0.52), (0.0, 0.6)], mat, 4, sub=0)
            o = mk([p, tip], 'post')
        elif kind == 'cloud':
            o = mk([B.uvsphere('puff', 0.17 + 0.04 * (int(x * 7) % 3), (0, 0, 0.12), 12, 8, mat)], 'post')
        else:
            o = mk([cyl('post', 0.04, 0.55, (0, 0, 0), mat, 10, uv=None), B.uvsphere('cap', 0.06, (0, 0, 0.58), 10, 6, mat2)], 'post')
        B.move(o, loc=P(x, z))
        ps.append(o)
    if kind != 'cloud':
        rails = [(pts, 0.38), (pts, 0.16)] if kind == 'picket' else [(pts, 0.45)]
        for row, h in rails:
            ps.append(tube('rail', [P(x, z, h) for (x, z) in row], 0.02, mat2, res=4, bres=1, kind='POLY'))
        for side in sides:
            for h in ([0.38, 0.16] if kind == 'picket' else [0.45]):
                ps.append(tube('rail', [P(x, z, h) for (x, z) in [(side[0][0], GD - 0.12)] + side], 0.02, mat2, res=4, bres=1, kind='POLY'))
    return ps


def house_front():
    """房子的正面＋本體（花園後緣；剖面圖裡藏起來；點門回主屋）：牆、兩扇發光的窗、門、簷口、屋頂、山牆。"""
    fy, door_c = GD + 0.2, -2.75
    fw, ftr, frf = th('f_wall'), th('f_trim'), th('f_roof')
    win = th('f_winkind', 'arch')
    cuts = [rrect(door_c, 1.0, 0.0, 2.3, r=0.45)]
    wins = (-0.6, 1.4)
    for cx in wins:
        cuts.append(rarch(cx, 1.0, 1.25, 2.3, 0.5) if win == 'arch' else ellipse(0.5, 0.5, 36, cx, 2.0))
    face = poly_wall([(-3.97, 0.0), (3.97, 0.0), (3.97, 3.5), (-3.97, 3.5)], fw, cuts=cuts, uv=0.9)
    B.move(face, loc=(0, fy + 0.12, 0))
    ps = [face]
    for cx in wins:
        o = rarch(cx, 1.0, 1.25, 2.3, 0.5) if win == 'arch' else ellipse(0.5, 0.5, 36, cx, 2.0)
        g = B.extrude_outline('win', o, 0.012, th('f_glow', 'emissive_win'))
        B.move(g, loc=(0, fy + 0.08, 0))
        ps.append(g)
        fr = B.molding('wfr', o, [(-0.06, -0.06), (0.06, -0.06), (0.06, 0.06), (-0.06, 0.06)], z=0.0, material=ftr, closed=True)
        B.move(fr, rot_deg=(90, 0, 0), loc=(0, fy, 0))
        ps.append(fr)
        if win == 'arch':
            ps.append(bx('mull', 0.035, 0.05, 1.5, cx, fy + 0.02, 1.95, ftr, bev=0.004, uv=None))
            ps.append(bx('sill', 1.2, 0.22, 0.06, cx, fy - 0.05, 1.22, ftr, bev=0.008, uv=None))
            if th('f_box'):
                ps.append(bx('fbox', 1.1, 0.26, 0.2, cx, fy - 0.14, 1.08, th('f_box'), bev=0.01, uv=0.8))
                rnd = random.Random(int(cx * 10) + 3)
                for k in range(7):
                    ps.append(B.uvsphere('fl', 0.06, (cx - 0.45 + k * 0.15, fy - 0.15 + rnd.uniform(-0.05, 0.05), 1.22 + rnd.uniform(0, 0.06)), 8, 6, th('f_flowers', ['ceramic_coral'])[k % len(th('f_flowers', ['ceramic_coral']))]))
    ps.append(bx('wain', 7.94, 0.06, 0.9, 0, fy - 0.02, 0.45, th('f_wain', ftr), bev=0.01, uv=0.8))
    ps.append(bx('cornice', 8.1, 0.36, 0.16, 0, fy + 0.06, 3.52, ftr, bev=0.02, uv=None))
    fr = B.molding('dfr', rrect(door_c, 1.0, 0.0, 2.3, r=0.45), [(-0.07, -0.06), (0.07, -0.06), (0.07, 0.06), (-0.07, 0.06)], z=0.0, material=ftr, closed=True)
    B.move(fr, rot_deg=(90, 0, 0), loc=(0, fy, 0))
    ps.append(fr)
    leaf = B.extrude_outline('dleaf', rrect(door_c, 0.94, 0.02, 2.26, r=0.43), 0.06, th('f_door'))
    B.move(leaf, loc=(0, fy + 0.06, 0))
    ps.append(leaf)
    for z in (0.65, 1.45):
        ps.append(bx('dpan', 0.6, 0.03, 0.5, door_c, fy + 0.02, z, th('f_door'), bev=0.012, uv=None))
    ps.append(B.uvsphere('dknob', 0.045, (door_c + 0.32, fy - 0.01, 1.1), 12, 8, th('metal')))
    if th('f_wreath'):
        ps += th('f_wreath')(door_c, fy - 0.04)
    ps.append(bx('step1', 1.4, 0.5, 0.1, door_c, fy - 0.3, 0.05, th('f_step', 'ceramic_paper'), bev=0.012, uv=None))
    ps.append(bx('step2', 1.2, 0.3, 0.1, door_c, fy - 0.2, 0.15, th('f_step', 'ceramic_paper'), bev=0.012, uv=None))
    ps.append(lantern('dl', door_c + 0.78, fy - 0.12, 2.15, th('metal'), glass=th('glass', 'clearGlass'), glow=th('glow'), s=1.0))
    # 本體：側牆、山牆屋頂（屋脊和正面平行）
    BD, by0 = 3.4, fy + 0.12
    for sx in (-1, 1):
        ps.append(bx('side', 0.14, BD, 3.44, sx * 3.9, by0 + BD / 2, 1.72, fw, bev=0.01, uv=0.9))
    rk = th('a_roofkind', 'gable')
    pr = [(BD / 2 + 0.25, 3.5), (0.0, 3.5 + (1.7 if rk != 'vault' else 1.4))] if rk != 'vault' else [((BD / 2 + 0.25) * math.cos(a), 3.5 + 1.4 * math.sin(a)) for a in [i / 8 * math.pi / 2 for i in range(9)]]
    for s in (-1, 1):
        verts, faces = [], []
        for (d, z) in pr:
            verts += [(-4.05, by0 + BD / 2 + s * d, z), (4.05, by0 + BD / 2 + s * d, z)]
        for i in range(len(pr) - 1):
            faces.append((2 * i, 2 * i + 1, 2 * i + 3, 2 * i + 2))
        rf = B.mesh_obj('hroof', verts, faces, th('f_roofmat', frf))
        B.solidify(rf, 0.1, offset=1.0)
        B.apply(rf)
        B.fix_normals(rf)
        B.uv_box(rf, 0.8)
        ps.append(rf)
    for sx in (-1, 1):
        c = by0 + BD / 2
        gl = [(c - pr[0][0], 3.48), (c + pr[0][0], 3.48)] + [(c + d, z) for (d, z) in pr[1:]] + [(c - d, z) for (d, z) in reversed(pr[1:-1])]
        g = B.extrude_outline('hgable', gl, 0.12, fw)
        B.move(g, rot_deg=(0, 0, 90), loc=(sx * 3.92, 0, 0))
        ps.append(g)
    ps.append(tube('hridge', [(-4.1, by0 + BD / 2, pr[-1][1] + 0.1), (4.1, by0 + BD / 2, pr[-1][1] + 0.1)], 0.06, ftr, res=4, bres=1, kind='POLY'))
    if th('f_chimney'):
        ps.append(bx('chim', 0.5, 0.5, 1.4, 2.4, by0 + BD / 2 + 0.6, pr[-1][1] - 0.1, th('f_chimney'), bev=0.02, uv=0.6))
        ps.append(bx('chimc', 0.62, 0.62, 0.1, 2.4, by0 + BD / 2 + 0.6, pr[-1][1] + 0.62, ftr, bev=0.01, uv=None))
    if th('f_extra'):
        ps += th('f_extra')(fy, by0, BD, pr)
    return mk(ps, 'facade')


def build_garden(hooks):
    reset()
    objs = []
    g = B.grid('ground', 2 * GW, 2 * GD, 44, 34, th('g_ground'), plane='XY')
    amp = th('g_amp', 1.0)
    for v in g.data.vertices:
        x, y = v.co.x, v.co.y
        v.co.z = amp * (0.02 * math.sin(x * 1.3 + math.sin(y * 0.9) * 1.5) + 0.018 * math.sin(x * 0.7 - y * 1.1)) - 0.012
        if abs(x) > GW - 0.05 or abs(y) > GD - 0.05:
            v.co.z = -0.02
    g.data.update()
    B.uv_box(g, 1.2)
    B.shade(g, 60)
    fl = [g]
    fl += strata('soil', -GW, GW, -GD, GD, -0.62, -0.02, th('g_layers'), seed=12)
    rnd = random.Random(7)
    path = [(-2.7, -2.55), (-2.35, -2.0), (-1.85, -1.55), (-1.25, -1.2), (-0.6, -0.95), (0.05, -0.95), (0.7, -1.2), (1.2, -1.6),
            (-1.65, -0.6), (-2.0, 0.1), (-2.25, 0.8), (-2.45, 1.45)]
    sm = th('g_stone')
    for i, (x, z) in enumerate(path):
        fl.append(stone('step', x, z, 0.24 + rnd.uniform(-0.03, 0.04), sm[i % len(sm)], rot=rnd.uniform(0, 180)))
    fl += fence(th('g_fence', 'rail'), th('g_fencemat'), th('g_fencemat2'))
    objs.append(mk(fl, 'G_ground'))
    deco = hooks['garden_deco']() if hooks.get('garden_deco') else []
    if deco:
        objs.append(mk(deco, 'G_deco'))
    stones = [(x, -z) for (x, z) in path]

    fu = []
    fu += furn('garden', 'house', [house_front()], (0.0, 0.0), 0.0, fp=(8.0, 0.6))
    M, W = th('metal'), th('wood')
    # 時鐘（柱鐘；指針 clock_hand 指著現在幾點）
    ps = [lat('cpost', [(0.0, 0.0), (0.16, 0.0), (0.16, 0.08), (0.06, 0.12), (0.05, 1.5), (0.07, 1.55), (0.0, 1.56)], th('clock_post', M), 16, sub=0)]
    face = cyl('cface', 0.26, 0.05, (0, 0, 0), th('clock_face', 'ceramic_paper'), 36, uv=None)
    B.move(face, rot_deg=(90, 0, 0), loc=(0, 0, 1.82))
    rim = ring3d('crim', [(0.25, -0.05), (0.3, -0.05), (0.3, 0.05), (0.25, 0.05)], 36, th('clock_post', M))
    B.move(rim, rot_deg=(90, 0, 0), loc=(0, 0, 1.82))
    ps += [face, rim]
    for k in range(12):
        a = TAU * k / 12
        ps.append(bx('tick', 0.02, 0.012, 0.05 if k % 3 else 0.08, 0.2 * math.sin(a), -0.03, 1.82 + 0.2 * math.cos(a), th('clock_ink', 'iron'), bev=0.002, uv=None))
        B.move(ps[-1], rot_deg=(0, math.degrees(a), 0))
        B.apply_transform(ps[-1])
    ps.append(B.uvsphere('ctop', 0.07, (0, 0, 2.12), 12, 8, M))
    hand = mk([bx('hh', 0.025, 0.012, 0.15, 0, 0, 0.06, th('clock_ink', 'iron'), bev=0.002, uv=None), bx('mh', 0.018, 0.012, 0.21, 0, -0.008, 0.085, th('clock_ink', 'iron'), bev=0.002, uv=None)], 'clock_hand')
    B.move(hand, loc=(0, -0.04, 1.82))
    pivot(hand, (0, -0.04, 1.82))
    fu += furn('garden', 'clock', [mk(ps, 'clock'), hand], (-0.45, 1.75), 0.15, fp=(0.5, 0.5))
    # 長椅
    ps = []
    for sx in (-1, 1):
        ps.append(bx('leg', 0.08, 0.42, 0.42, sx * 0.62, 0, 0.21, th('bench_frame', M), bev=0.01, uv=None))
        ps.append(bx('arm', 0.08, 0.5, 0.05, sx * 0.66, 0.0, 0.62, th('bench_frame', M), bev=0.01, uv=None))
        ps.append(bx('armp', 0.06, 0.06, 0.2, sx * 0.66, -0.18, 0.52, th('bench_frame', M), bev=0.01, uv=None))
    for k in range(4):
        ps.append(bx('slat', 1.36, 0.1, 0.04, 0, -0.18 + k * 0.12, 0.42, th('bench_wood', W), bev=0.01, uv=0.7))
    for k in range(3):
        ps.append(bx('back', 1.36, 0.04, 0.1, 0, 0.24, 0.6 + k * 0.14, th('bench_wood', W), bev=0.01, uv=0.7))
    ps.append(cushion('bpil', -0.4, 0.05, 0.5, 0.36, 0.14, 0.3, th('fabric')[0], rot=8, puff=0.5))
    fu += furn('garden', 'bench', [mk(ps, 'bench')], (1.5, -2.35), 0.0, top=0.42, fp=(1.45, 0.6))
    # 寵物屋
    pw = th('pet_wall', W)
    ps = [bx('pbase', 0.8, 0.7, 0.08, 0, 0, 0.04, th('pet_trim', M), bev=0.01, uv=None)]
    out = [(-0.36, 0.0), (0.36, 0.0), (0.36, 0.45), (0.0, 0.75), (-0.36, 0.45)]
    body = poly_wall(out, pw, cuts=[rrect(0.0, 0.32, 0.08, 0.42, r=0.15)], uv=0.6, t=0.62)
    B.move(body, loc=(0, 0, 0.06))
    ps.append(body)
    for s in (-1, 1):
        r_ = bx('proof', 0.5, 0.74, 0.04, s * 0.2, 0, 0.66, th('pet_roof', th('f_roofmat', th('f_roof'))), bev=0.008, uv=0.6)
        B.move(r_, rot_deg=(0, s * 39.8, 0))
        B.apply_transform(r_)
        r_.location = (0, 0, 0)
        ps.append(r_)
    ps.append(cushion('pcush', 0, -0.05, 0.1, 0.5, 0.4, 0.07, th('fabric')[1 % len(th('fabric'))]))
    ps.append(bx('plate', 0.2, 0.02, 0.08, 0, -0.32, 0.55, th('pet_trim', M), bev=0.006, uv=None))
    fu += furn('garden', 'pethouse', [mk(ps, 'pethouse')], (-3.1, -0.45), 1.05, fp=(0.9, 0.8))
    # 地窖口（往地下室）
    fr, lid = hatch('ghatch', 0, 0, 0.02, 0.9, 0.8, th('hatch_frame', W), th('hatch_leaf', W), M)
    fu += furn('garden', 'hatch', [fr, lid], (-2.55, 2.05), 0.0, fp=(1.0, 0.9))
    fu += hooks['garden'](furn) if hooks.get('garden') else []
    blocks = [(x - 0.32, x + 0.32, y - 0.32, y + 0.32, -0.1, 0.4) for (x, y) in stones]
    objs += dress_level('garden', fu + ([objs[-1]] if deco else []), hooks, blocks)
    info = B.export_glb(fpath('lv_garden'), objs)
    print('▶ lv_garden %6d tris %6.1f KB' % (info['tris'], info['kb']))
    proxy(fpath('px_garden'), objs + [o for o in fu if o.name != 'facade'], th('PAL'), offset=LAYOUT['garden'], ratio=0.5, target=9000)



# ═════════════════════════ 第四輪：生活感（dress.py） ═════════════════════════
def _zroof(kind, back=None):
    """閣樓：物件頂端不能超過屋頂內面（離中線越遠越低）。"""
    pr = prof(kind, rh=th('a_rh', RH))
    def f(u, bb):
        d = max(abs(bb[2]), abs(bb[3])) if back is None else max(abs(bb[2]), abs(bb[3]))
        return prof_h(pr, min(D_A, d)) - 0.14
    return f


def _zgable(kind):
    pr = prof(kind, rh=th('a_rh', RH))
    def f(u, bb):
        d = max(abs(bb[2]), abs(bb[3]))
        return prof_h(pr, min(D_A, d)) - 0.1
    return f


def dress_level(level, fu, hooks, extra_blocks=()):
    from dress import Dresser
    seed = {'attic': 11, 'cellar': 23, 'garden': 37}[level] + sum(ord(c) for c in G['room'])
    if level == 'cellar':
        walls = {'back': (0.0, CD - 0.045, 0.0, CW, None), 'front': (0.0, -CD + 0.045, 180.0, CW, None),
                 'left': (-CW + 0.045, 0.0, 90.0, CD, None), 'right': (CW - 0.045, 0.0, -90.0, CD, None)}
    elif level == 'attic':
        kind = th('a_roofkind', 'gable')
        walls = {'back': (0.0, D_A - 0.1, 0.0, X_A - 0.12, _zroof(kind)), 'front': (0.0, -D_A + 0.1, 180.0, X_A - 0.12, _zroof(kind)),
                 'left': (-X_A + 0.1, 0.0, 90.0, D_A - 0.15, _zgable(kind)), 'right': (X_A - 0.1, 0.0, -90.0, D_A - 0.15, _zgable(kind))}
    else:
        walls = {'house': (0.0, GD - 0.47, 0.0, GW - 0.3, None), 'left': (-GW + 0.42, 0.2, 90.0, GD - 0.7, None), 'right': (GW - 0.42, 0.2, -90.0, GD - 0.7, None),
                 'front': (0.0, -GD + 0.64, 180.0, GW - 0.6, None)}
    d = Dresser(th, level, fu, walls, seed=seed)
    for b in extra_blocks:
        d.block(b)
    if level == 'attic':
        dy = th('a_door_y', DOOR_U)
        d.block((X_A - 0.9, X_A + 0.2, dy - 0.6, dy + 0.6, 0.0, 2.3))      # 門口
        for (sx, wy, wr) in th('a_wins', [(1, 0.7, 0.7), (-1, 0.0, 0.7)]):    # 山牆的圓窗（Blender x 的正負、y、半徑）
            d.block((sx * X_A - 0.5, sx * X_A + 0.5, wy - wr, wy + wr, 1.95 - wr - 0.1, 1.95 + wr + 0.1) if th('a_wins') else (X_A - 0.5, X_A + 0.2, wy - wr, wy + wr, 1.15, 2.6) if sx > 0 else (-X_A - 0.2, -X_A + 0.5, -wr, wr, 1.15, 2.6))
    for f in fu:
        if f.name.startswith('stairs') or f.name.startswith('st'):
            pass
    if hooks.get('dress'):
        hooks['dress'](d, level)
    R = d.rnd
    if level in ('cellar', 'attic'):
        H = CH if level == 'cellar' else 3.4
        # 樑柱：牆角與長牆中間
        if level == 'cellar' and th('d_posts', True):
            for k in ('back', 'front'):
                for u in (-CW + 0.09, CW - 0.09):
                    d.put(k, d.post(H - 0.12), u, 0.0, 0.0)
        big = [('bookcase', lambda: d.bookcase(R.choice((1.0, 1.1, 1.2)), R.choice((1.95, 2.15)), top=R.choice((None, 'plant'))), 1.2, 0.0, 0.0, 1.1),
               ('crates', lambda: d.crates(w=0.7, lantern_on=True), 0.72, 0.0, 0.0, 1.0),
               ('plant', lambda: d.tall_plant(R.choice((1.1, 1.3))), 0.62, 0.0, 0.0, 0.8),
               ('lamp', lambda: d.floor_lamp(), 0.42, 0.0, 0.0, 0.6),
               ('trunks', lambda: d.trunks(), 0.84, 0.0, 0.0, 0.8)]
        small = [('stack', lambda: d.bookstack(), 0.34, 0.0, 0.0, 0.25),
                 ('barrel', lambda: d.barrel(), 0.6, 0.0, 0.0, 0.25),
                 ('basket', lambda: d.basket(), 0.5, 0.0, 0.0, 0.25),
                 ('hat', lambda: d.hatboxes(), 0.48, 0.0, 0.0, 0.25),
                 ('candles', lambda: d.candles(), 0.38, 0.0, 0.0, 0.3),
                 ('plant2', lambda: d.plant(r=0.18, tall=0.3), 0.5, 0.0, 0.0, 0.3)]
        if level == 'attic':
            low = [x for x in small if x[0] != 'barrel'] + [('crates', lambda: d.crates(w=0.66), 0.66, 0.0, 0.0, 0.3), ('lowcase', lambda: d.bookcase(1.0, 0.78), 1.0, 0.0, 0.0, 0.3)]
            for k in ('back', 'front'):
                l2 = low[:]
                R.shuffle(l2)
                d.run(k, l2, cycle=True, jitter=0.35)
            for k in ('left', 'right'):
                b2 = big[:]
                R.shuffle(b2)
                d.run(k, b2, jitter=0.6)
                s2 = small[:]
                R.shuffle(s2)
                d.run(k, s2, cycle=True, jitter=0.4)
        else:
            for k in ('back', 'right', 'left', 'front'):
                b2 = big[:]
                R.shuffle(b2)
                nb = d.run(k, b2, jitter=0.8, start=-CW + 0.25 + R.uniform(0, 0.6) if k in ('back', 'front') else -CD + 0.25 + R.uniform(0, 0.5))
                s2 = small[:]
                R.shuffle(s2)
                ns = d.run(k, s2, cycle=True, jitter=0.45)
                print('  dress', level, k, 'big', nb, 'small', ns)
        hang = [('sconce', lambda: d.sconce(R.choice((0, 0, 1))), 0.3, 1.62, 0.0, 0.55),
                ('frames', lambda: d.frames(), 0.95, 1.95, 0.0, 0.45),
                ('shelf', lambda: d.shelf(R.choice((0.8, 1.0))), 1.0, 1.32, 0.0, 0.45)]
        for k in (('back', 'right', 'left', 'front') if level == 'cellar' else ('left', 'right')):
            h2 = hang[:]
            R.shuffle(h2)
            d.run(k, h2, cycle=True, jitter=0.5)
        # 房間中間：幾組落地的小東西（書堆＋蠟燭、燭台托盤、提籃、帽盒、小凳燈）
        mid = [('stack', lambda: d.bookstack()), ('lamp', lambda: d.floor_lamp()), ('candles', lambda: d.candles()), ('trunks', lambda: d.trunks()), ('basket', lambda: d.basket()), ('stool', lambda: d.stool_lamp()), ('hat', lambda: d.hatboxes())]
        if level == 'cellar':
            ns = d.scatter(mid, th('d_mid', 5), (-CW + 0.7, CW - 0.7, -CD + 0.6, CD - 0.7))
        else:
            ns = d.scatter(mid, th('d_mid', 3), (-X_A + 0.8, X_A - 0.8, -D_A + 0.9, D_A - 0.9))
        print('  dress', level, 'mid', ns)
        if level == 'cellar':   # 上面一排：小畫框、乾燥花串、（有的房間）管線
            if th('d_pipes'):
                d.put('back', d.pipes(L=2.4, z0=0.0), -1.9, 2.42, 0.0)
                d.put('right', d.pipes(L=2.0, z0=0.0), 0.6, 2.42, 0.0)
            for k in ('back', 'right', 'left'):
                d.run(k, [('garland', lambda: d.garland(1.3, th('d_garland')), 1.3, 2.78, 0.0, 1.2), ('frames', lambda: d.frames(1), 0.6, 2.4, 0.0, 0.9)], cycle=True, jitter=0.6)
        else:
            for k in ('left', 'right'):
                d.run(k, [('garland', lambda: d.garland(1.1, th('d_garland')), 1.1, 2.55, 0.0, 0.5)], cycle=False)
    else:   # 花園：房子前面一排盆栽、花箱、澆水壺；兩側的盆栽與草叢；幾盞地燈
        gl = [('pots', lambda: d.pots(), 0.5, 0.0, 0.0, 0.5), ('planter', lambda: d.planter(R.choice((0.8, 1.1))), 1.1, 0.0, 0.0, 0.6),
              ('can', lambda: d.can(), 0.4, 0.0, 0.0, 0.6), ('lantern', lambda: d.ground_lantern(), 0.3, 0.0, 0.0, 0.8), ('tuft', lambda: d.tuft(), 0.4, 0.0, 0.0, 0.4)]
        for k in ('house', 'front', 'left', 'right'):
            g2 = gl[:]
            R.shuffle(g2)
            print('  dress garden', k, d.run(k, g2, cycle=True, jitter=0.6))
        for i in range(th('d_tufts', 64)):   # 草叢、小花：隨機撒在空地上（碰到家具、踏石就不放）
            x, y = R.uniform(-GW + 0.4, GW - 0.4), R.uniform(-GD + 0.5, GD - 0.4)
            d.put('G', d.tuft(R.uniform(0.16, 0.26)) if i % 3 else (d.flowers_parts(0, 0, 0, r=0.18, n=7), []), (x, y), 0.0, spin=R.uniform(0, 360))
    print('  dress', level, 'why', d.why, 'parts', {k: len(v) for k, v in d.parts.items()})
    G['PLACE'].setdefault(level, {})['_glow'] = d.glow_list()
    G['PLACE'][level]['_block'] = d.block_list()
    return d.nodes()

# ═════════════════════════ 幾件各房間都可能用到的招牌家具 ═════════════════════════
def telescope(M, W, lens='opticalGlass', band=None):
    """三腳架望遠鏡（鏡筒 scope 繞腳架頂轉）。回傳 [腳架, 鏡筒]。"""
    ps = []
    for k in range(3):
        a = TAU * k / 3 + 0.4
        ps.append(tube('leg', [(math.cos(a) * 0.42, math.sin(a) * 0.42, 0.0), (0, 0, 1.08)], 0.022, W, res=2, kind='POLY'))
        ps.append(cyl('foot', 0.032, 0.03, (math.cos(a) * 0.42, math.sin(a) * 0.42, 0), M, 10, uv=None))
    ps.append(cyl('head', 0.07, 0.12, (0, 0, 1.04), M, 18, uv=None))
    base = mk(ps, 'tripod')
    tp = [lat('tube', [(0.0, -0.45), (0.06, -0.45), (0.065, -0.4), (0.06, -0.38), (0.075, 0.1), (0.085, 0.42), (0.1, 0.47), (0.1, 0.62), (0.0, 0.62)], M, 28, sub=0)]
    tp.append(ring3d('band', [(0.078, 0.18), (0.09, 0.18), (0.09, 0.24), (0.078, 0.24)], 28, band or W))
    tp.append(cyl('lens', 0.092, 0.01, (0, 0, 0.62), lens, 28, uv=None))
    tp.append(cyl('eye', 0.03, 0.1, (0, 0, -0.55), M, 12, uv=None))
    tb = mk(tp, 'scope')
    B.move(tb, rot_deg=(-58, 0, 25), loc=(0, 0, 1.16))
    pivot(tb, (0, 0, 1.16))
    return [base, tb]


def star_pts(r1, r2, n=5, cx=0.0, cz=0.0, a0=math.pi / 2):
    return [(cx + (r1 if i % 2 == 0 else r2) * math.cos(a0 + i * math.pi / n), cz + (r1 if i % 2 == 0 else r2) * math.sin(a0 + i * math.pi / n)) for i in range(2 * n)]


def pine(name, h, r, mat, snow=None, lights=None, trunk='walnut_beam', seed=1):
    """一棵松樹：三層圓錐＋雪蓋＋小燈泡。原點在地面。"""
    ps = [cyl(name + 't', 0.07 * h, 0.25 * h, (0, 0, 0), trunk, 10, uv=None)]
    rnd = random.Random(seed)
    for k in range(3):
        z0 = 0.18 * h + k * 0.24 * h
        rr = r * (1.0 - 0.27 * k)
        ps.append(lat(name + 'c', [(0.0, z0), (rr, z0), (rr * 0.92, z0 + 0.04 * h), (0.0, z0 + 0.42 * h)], mat, 14, sub=0))
        if snow:
            ps.append(lat(name + 's', [(0.0, z0 + 0.3 * h), (rr * 0.32, z0 + 0.3 * h), (rr * 0.3, z0 + 0.315 * h), (0.0, z0 + 0.43 * h)], snow, 12, sub=0))
        if lights:
            for j in range(5):
                a = rnd.uniform(0, TAU)
                zz = z0 + rnd.uniform(0.05, 0.25) * h
                rad = rr * (1 - (zz - z0) / (0.42 * h)) + 0.015
                ps.append(B.uvsphere(name + 'b', 0.035, (rad * math.cos(a), rad * math.sin(a), zz), 6, 4, lights[j % len(lights)]))
    return ps


# ═════════════════════════ 剖面圖的連接 ═════════════════════════
def build_link(hooks):
    reset()
    ps = []
    ps += strata('plinth', -5.3, 5.5, -3.6, 3.75, -0.92, -0.32, th('link_layers', [(-0.7, 'concrete_rock'), (-0.5, 'concrete_deep'), (-0.32, th('g_ground'))]), seed=40)
    ps.append(bx('pad', 8.2, 6.9, 0.29, 0, 0, -0.175, th('link_pad', 'ceramic_paper'), bev=0.02, uv=None))
    M = th('metal')
    sx, sy = 4.75, -2.3
    ps += spiral('sp', sx, sy, -0.32, 5.8, 0.62, th('link_stair', M), M, M, turns=2.4, a0=math.pi * 0.5)
    ps.append(bx('land', 1.3, 1.5, 0.08, 4.65, -1.5, 5.76, th('wood'), bev=0.01, uv=0.8))
    ps.append(tube('lrail', [(5.28, -0.8, 6.6), (5.28, -2.2, 6.6)], 0.02, M, res=2, kind='POLY'))
    ps.append(cyl('lpost', 0.02, 0.86, (5.28, -0.8, 5.76), M, 8, uv=None))
    gx, gy = -2.55, -(6.95 + 2.05)
    ps += ladder('ld', gx, gy, -3.15, -0.6, M, w=0.5)
    sm = th('g_stone')
    for i, (x, z) in enumerate(((-4.35, 0.9), (-4.6, 1.55), (-4.5, 2.25), (-4.1, 2.9), (-3.5, 3.45))):
        ps.append(cyl('st', 0.24, 0.05, (x, -z, -0.33), sm[i % len(sm)], 16, uv=None))
    ps.append(lantern('ll', -4.95, -0.3, -0.32, M, glass=th('glass', 'clearGlass'), glow=th('glow'), s=1.4))
    link = mk(ps, 'link')
    proxy(fpath('px_link'), [link], th('PAL'), offset=(0, 0, 0), ratio=0.7, target=5000)


def run(TH, hooks, argv):
    G['TH'] = TH
    G['room'] = TH['room']
    G['OUT'] = out_dir(TH['room'])
    G['PLACE'] = {}
    want = [a for a in argv if not a.startswith('--')] or ['attic', 'cellar', 'garden', 'link']
    man_path = os.path.join(G['OUT'], 'levels.json')
    man = json.load(open(man_path, encoding='utf8')) if os.path.exists(man_path) else {}
    for k in want:
        {'attic': build_attic, 'cellar': build_cellar, 'garden': build_garden, 'link': build_link}[k](hooks)
        if k in G['PLACE']:
            man[k] = G['PLACE'][k]
    json.dump(man, open(man_path, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    print('levels.json 已更新：', ', '.join(sorted(man)))
