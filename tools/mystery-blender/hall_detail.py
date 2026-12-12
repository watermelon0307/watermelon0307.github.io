# -*- coding: utf-8 -*-
"""大廳：Blender 端加的細節（冠頂線腳、護牆板的線腳框與菱形雕飾、有凹槽的大理石柱＋柱頭、水晶吊燈、壁燈、盆栽、地毯流蘇）。
位置都跟 os/mystery-3d.js 的 hall() 對齊（10 個區域、走路的障礙物不變）：只加在牆上、柱子原位、天花板下，不佔走道。"""
import math, random
import bpy
import mbl, kit

HALL = {'x0': -12, 'x1': 12, 'z0': -10, 'z1': 11, 'H': 4.6}
D = {'W': 24.0, 'D': 21.0, 'H': 4.6}
CZ = 0.5   # 大廳中心 z（z0..z1 = -10..11）
COLS = [(-5.4, -5.2), (5.4, -5.2), (-5.4, 1.6), (5.4, 1.6)]
CHANDS = [(0, 3.3, -2.4, 1.2), (0, 3.5, -7.0, 0.8), (-7.5, 3.6, 2.0, 0.7), (7.5, 3.6, 2.0, 0.7)]

def _wall_positions(L):
    """JS 的護牆板暗色鑲板：每 1.6 公尺一片 1.2×0.62，中心 y 0.52"""
    n = int(L // 1.6); return [-L / 2 + 0.8 + i * 1.6 + (L % 1.6) / 2 for i in range(n)]

def enhance(objs):
    H = HALL['H']; rnd = random.Random(7)
    walnut = kit.wood('walnut', '#24110a', '#4e2a17', scale=7)
    brass = kit.metal('brass', '#c39a4c', 0.3)
    gilt = kit.metal('gilt', '#d8b062', 0.35)
    marble = kit.marble('col', '#2a2228', '#9a8a7a', scale=1.4)
    marbleW = kit.marble('colW', '#e8e0d2', '#8a7a6a', scale=2.2)
    crystal = kit.solid('crystal', '#eef4ff', rough=0.15, noise=0.0, metal=True); crystal['metal'] = 1
    glow = kit.emit('candle', '#ffd9a0', 6.0)
    shade = kit.emit('shade', '#ffcf8a', 2.2)
    plaster = kit.solid('cornice', '#3a1418', rough=0.7, noise=0.05)
    pot = kit.metal('pot', '#8a6a3a', 0.4)
    leaf = kit.vcol('leaf', 0.7)
    fringe = kit.stripes('fringe', '#6a4a22', '#d9b26a', scale=120, axis='X')

    # ── 1) 冠頂線腳：JS 的深色飾帶（H-0.22..H、離牆 0.14）下方再接一條有剖面的線腳 ──
    shell = {'W': D['W'], 'D': D['D'], 'H': H}
    for o in kit.trims(shell, plaster, None, H=H - 0.22, inset=0.0, cs=1.1, base=False):
        o.location.y -= CZ   # three z ＋0.5 → Blender y −0.5（大廳中心不在 0）
    # ── 2) 護牆板：每片暗色鑲板外加一圈線腳框、中間一個菱形雕飾 ──
    m = kit.Mesh('wpanel', walnut); cm = kit.Mesh('wcarve', gilt)
    for side, L in (('back', D['W']), ('front', D['W']), ('left', D['D']), ('right', D['D'])):
        for s in _wall_positions(L):
            c, ry = kit.wall(shell, side, s, 0.52, 0.1)
            c = (c[0], c[1], c[2] + CZ)
            kit.frame_rect(m, c, ry, 1.3, 0.72)
            q = 0.09
            cm.prism([(0, -q), (q * 1.6, 0), (0, q), (-q * 1.6, 0)], 0.01, kit.local(c, ry, (0, 0, 0.005)), (0, ry, 0))
            cm.prism([(0, -q * 0.5), (q * 0.8, 0), (0, q * 0.5), (-q * 0.8, 0)], 0.02, kit.local(c, ry, (0, 0, 0.005)), (0, ry, 0))
    m.done(tw=0.9); cm.done(tw=0.9)
    # ── 3) 柱子：拿掉 JS 的圓柱，換成有凹槽的柱身＋線腳柱礎＋柱頭（位置、粗細一樣，碰撞不變） ──
    for (px, pz) in COLS:
        kit.cull(objs, {'marbleB', 'walnut', 'brass'}, (px - 0.5, -0.1, pz - 0.5), (px + 0.5, H + 0.1, pz + 0.5))
    cb = kit.Mesh('col_base', walnut); cs = kit.Mesh('col_shaft', marble); cc = kit.Mesh('col_cap', gilt)
    for (px, pz) in COLS:
        cb.box((0.84, 0.14, 0.84), (px, 0.07, pz))
        cb.lathe([(0.0, 0.0), (0.38, 0.0), (0.38, 0.05), (0.35, 0.08), (0.33, 0.11), (0.33, 0.14), (0.0, 0.14)], (px, 0.14, pz), seg=28)
        cc.lathe([(0.0, 0.0), (0.3, 0.0), (0.32, 0.025), (0.3, 0.05), (0.28, 0.06), (0.0, 0.06)], (px, 0.27, pz), seg=28)
        kit.fluted(cs, 0.26, 0.33, H - 0.66, (px, 0, pz), flutes=20, depth=0.022)
        # 柱頭：頸圈、鐘形、葉飾（一圈小葉片）、方形頂板
        cc.lathe([(0.0, 0.0), (0.27, 0.0), (0.29, 0.03), (0.27, 0.05), (0.0, 0.05)], (px, H - 0.68, pz), seg=28)
        cc.lathe([(0.0, 0.0), (0.27, 0.0), (0.3, 0.1), (0.36, 0.22), (0.4, 0.27), (0.0, 0.27)], (px, H - 0.63, pz), seg=28)
        for i in range(12):
            a = i / 12 * math.tau
            cc.sphere(0.05, (px + math.cos(a) * 0.3, H - 0.52, pz + math.sin(a) * 0.3), scale=(0.7, 1.6, 0.45), seg=6, rings=4, rot=(0, -a + math.pi / 2, 0))
        for k in range(4):   # 四角的渦卷
            a = k / 4 * math.tau + math.pi / 4
            cc.cyl(0.05, 0.05, 0.06, (px + math.cos(a) * 0.36, H - 0.4, pz + math.sin(a) * 0.36), rot=(math.pi / 2, -a, 0), seg=14)
        cb.box((0.92, 0.1, 0.92), (px, H - 0.31, pz))
        cb.box((0.84, 0.2, 0.84), (px, H - 0.16, pz))
    cb.done(bevel=0.01, tw=1.0); cs.done(tw=1.3); cc.done(tw=1.1)
    # ── 4) 水晶吊燈：取代 JS 的黃銅圈（光暈 halo 仍由程式畫在原位） ──
    for (x, y, z, s) in CHANDS:
        R = 0.62 * s
        kit.cull(objs, {'brass', 'glow'}, (x - R - 0.12, y - 0.25, z - R - 0.12), (x + R + 0.12, H, z + R + 0.12))
        kit.crystal_chandelier((x, y, z), R, brass, crystal, glow, tiers=[(R, 0.0, 10 if s > 1 else 8, 0.0), (R * 0.58, 0.28 * s + 0.04, 6, 0.3)], H=H, power=0.0, s=max(0.8, s))
    # ── 5) 壁燈（牆上沒東西的地方）：只烘進光照 ──
    sc = []
    for x in (-5.2, 5.2): sc.append(('back', x))
    for z in (1.6,): sc.append(('left', z - CZ)); sc.append(('right', z - CZ))
    for x in (-2.4, 2.4): sc.append(('front', x))
    for side, s_ in sc:
        c, ry = kit.wall(shell, side, s_, 2.35, 0.0)
        c = (c[0], c[1], c[2] + CZ)
        kit.sconce(c, ry, brass, shade, light=False)   # 燈罩自發光 → auto_lights 放點光
        # 壁燈後面的小鏡框（金色橢圓背板）
        bp = kit.Mesh('sconce_plate', gilt); bp.cyl(0.16, 0.16, 0.015, kit.local(c, ry, (0, 0.08, 0.008)), (math.pi / 2, ry, 0), seg=24)
        bp.done(tw=0.8)
    # ── 6) 大門兩側的盆栽、主地毯兩端的流蘇 ──
    for sx in (-1, 1):
        kit.plant((sx * 1.75, 0, 10.45), pot, leaf, rnd, s=1.25)
    f = kit.Mesh('fringe', fringe)
    for sz in (-1, 1):
        f.box((7.0, 0.006, 0.07), (0, 0.004, -2.2 + sz * 4.535))
    f.done(tw=0.6)

def lights():
    # 吊燈的主光已經由 hall.py 的三盞點光代表；側邊兩盞小吊燈各加一盞
    for (x, y, z, s) in CHANDS[2:]:
        mbl.point_light((x, y + 0.1, z), '#ffd9a0', power=4 * math.pi * 3.0, radius=0.3)
