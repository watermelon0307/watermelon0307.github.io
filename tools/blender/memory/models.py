"""記憶館 · Blender 建模（bpy 5.x，無介面執行）

產出（assets/models/memory/）
  core.glb       記憶核心的銀色渾天儀：三道巢狀的環（ring_outer／ring_mid／ring_inner，各自帶刻度與軸銷），加上核心裡那顆切面的「記憶的核」（seed）
  specimens.glb  六種材質的記憶展品，各一個單元（網頁端用 InstancedMesh 排出幾十到幾百顆）：
                 spec_crystal 光學水晶（雙尖六角柱）｜spec_amber 植物琥珀（水滴形）＋spec_amber_leaf（包在裡面的小葉子）｜
                 spec_iris 虹彩玻璃（三稜鏡）｜spec_fog 霧面玻璃（被海磨圓的小石）｜spec_film 透明膠卷（一格有齒孔的底片）｜
                 spec_obsidian 黑曜石（貝殼狀斷口的薄片）
慣例
  單位是「場景單位」：玻璃核心的半徑是 1.18，三道環的半徑 1.46／1.66／1.86。每個展品的大小約 1（網頁端再依重要程度縮放）。
  環都平躺在 XY 平面（匯出後是 XZ 平面）、圓心在原點；ring_outer 的軸銷沿 X、ring_mid 的軸銷沿 Y（＝匯出後的 Z），網頁端照這個做萬向節的轉動。
  材質只靠名稱：silver／silver_tick／gold_seed 與 spec_*；網頁端用 W3D.assets.applyMaterials 換成引擎材質。

用法
  <bpy 的 python> tools/blender/memory/models.py [--only=core|specimens] [--preview=資料夾] [--out=資料夾]
"""
import math
import os
import random
import sys

import bpy  # 一定要先載入 bpy：bmesh／mathutils 是它帶進來的
import bmesh  # noqa: E402
from mathutils import Vector, noise  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.join(HERE, '..', 'roundtable'))
import rtlib as L  # noqa: E402

TAU = math.pi * 2
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))


def arg(name, default=None):
    for a in sys.argv:
        if a.startswith('--' + name + '='):
            return a.split('=', 1)[1]
    return default


OUT = arg('out', os.path.join(ROOT, 'assets', 'models', 'memory'))
PREVIEW = arg('preview')
ONLY = arg('only')


# ───────────────────────── 小工具 ─────────────────────────
def from_bmesh(name, bm, material=None, smooth=True, sharp=30.0, uv='box'):
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    ob = bpy.data.objects.new(name, me)
    bpy.context.scene.collection.objects.link(ob)
    if material is not None:
        me.materials.append(material)
    L.finish(ob, smooth=smooth, sharp=sharp, uv=uv)
    return ob


def band_profile(R, t, w, b):
    """矩形剖面、四個角倒斜角的環：R 中心半徑、t 徑向厚度、w 軸向寬度、b 倒角"""
    a, c, h = R - t / 2, R + t / 2, w / 2
    p = [(a + b, -h), (c - b, -h), (c, -h + b), (c, h - b), (c - b, h), (a + b, h), (a, h - b), (a, -h + b)]
    return p + [p[0]]


def ticks(R, t, w, every=10, major=30, mat=None, name='ticks'):
    """環的兩個側面上的刻度：每 every 度一道短的、每 major 度一道長的（預設 10°／30°）（微微凸起的小方條，沿半徑方向）"""
    pieces = []
    for side in (-1, 1):
        z0 = side * (w / 2)
        for d in range(0, 360, every):
            big = d % major == 0
            ln = t * (0.78 if big else 0.42)
            wd = 0.0085 if big else 0.005
            hi = 0.0028
            r0 = R + t / 2 - 0.006 - ln
            r1 = R + t / 2 - 0.006
            a = math.radians(d)
            ca, sa = math.cos(a), math.sin(a)
            tx, ty = -sa, ca                                    # 切線方向
            v = []
            for zz in (z0, z0 + side * hi):
                for (rr, s) in ((r0, -1), (r1, -1), (r1, 1), (r0, 1)):
                    v.append((ca * rr + tx * s * wd / 2, sa * rr + ty * s * wd / 2, zz))
            f = [(4, 5, 6, 7), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7)]
            if side < 0:
                f = [tuple(reversed(q)) for q in f]
            pieces.append((v, f))
    return L.soup(name, pieces, mat, smooth=False, uv=None)


def pin(axis, r_out, r_in, mat, name):
    """兩道環之間的軸銷：一根細軸＋兩端各一顆小軸承珠。axis 'x' 或 'y'；從半徑 r_in 伸到 r_out，正負兩側各一根"""
    objs = []
    ln = r_out - r_in
    for sgn in (-1, 1):
        prof = [(0, 0), (0.026, 0), (0.03, 0.006), (0.03, 0.02), (0.017, 0.03), (0.0135, 0.04), (0.0135, ln - 0.04), (0.017, ln - 0.03), (0.03, ln - 0.02), (0.03, ln - 0.006), (0.026, ln), (0, ln)]
        o = L.lathe(name + ('_p' if sgn > 0 else '_n'), prof, segments=14, material=mat, sharp=40, uv=None)
        # 車削的軸是 Z：轉成沿 X（或 Y），再移到 r_in 的位置
        if axis == 'x':
            o.rotation_euler = (0, math.radians(90) * sgn, 0)
            o.location = (sgn * r_in, 0, 0)
        else:
            o.rotation_euler = (-math.radians(90) * sgn, 0, 0)
            o.location = (0, sgn * r_in, 0)
        objs.append(o)
    return objs


def ring(name, R, t, w, mats, tick=True, pins=None, r_next=None):
    silver, tickm = mats
    body = L.lathe(name + '_band', band_profile(R, t, w, min(t, w) * 0.16), segments=144, material=silver, sharp=28, uv='ring')
    L.fix_normals(body)
    parts = [body]
    if tick:
        parts.append(ticks(R, t, w, mat=tickm, name=name + '_ticks'))
    if pins:
        parts += pin(pins, R - t / 2 + 0.004, r_next, silver, name + '_pin')
    ob = L.join(name, parts)
    L.props(ob, pin_axis=pins or '', radius=R)
    return ob


# ───────────────────────── 記憶核心 ─────────────────────────
def build_core():
    L.reset()
    silver = L.mat('silver', '#dfe3e8', metallic=1.0, rough=0.22)
    tickm = L.mat('silver_tick', '#6f7888', metallic=1.0, rough=0.5)
    seedm = L.mat('gold_seed', '#e8c48a', metallic=0.3, rough=0.25, emission='#ffcf8a', strength=1.2)
    R3, R2, R1 = 1.46, 1.66, 1.86
    t3, t2, t1 = 0.04, 0.046, 0.054
    ring('ring_outer', R1, t1, 0.105, (silver, tickm), tick=True, pins='x', r_next=R2 + t2 / 2 - 0.004)
    ring('ring_mid', R2, t2, 0.09, (silver, tickm), tick=True, pins='y', r_next=R3 + t3 / 2 - 0.004)
    ring('ring_inner', R3, t3, 0.075, (silver, tickm), tick=False)
    # 記憶的核：手工切面感的多面體（每個頂點的半徑不太一樣、上下略長）
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=2, radius=0.36)
    rnd = random.Random(11)
    for v in bm.verts:
        k = 1 + (rnd.random() - 0.5) * 0.3
        v.co = Vector((v.co.x * k * 0.92, v.co.y * k * 0.92, v.co.z * k * 1.12))
    from_bmesh('seed', bm, seedm, smooth=False, uv='box')
    if PREVIEW:
        os.makedirs(PREVIEW, exist_ok=True)
        # 預覽：把三道環轉成萬向節的樣子、加一顆玻璃球
        o1, o2, o3 = (bpy.data.objects[n] for n in ('ring_outer', 'ring_mid', 'ring_inner'))
        o1.rotation_euler = (math.radians(68), 0, math.radians(12))
        o2.rotation_euler = (math.radians(28), math.radians(8), 0)
        o3.rotation_euler = (math.radians(96), math.radians(40), 0)
        glass = L.mat('pv_glass', '#eef4ff', rough=0.02, transmission=1.0, ior=1.3)
        bm = bmesh.new()
        bmesh.ops.create_uvsphere(bm, u_segments=48, v_segments=32, radius=1.18)
        g = from_bmesh('pv_glass', bm, glass, smooth=True, sharp=None, uv=None)
        L.preview(os.path.join(PREVIEW, 'core.png'), cam_pos=(0, -7.4, 1.2), look=(0, 0, 0), lens=58, size=(800, 800), samples=64, world=(0.012, 0.018, 0.035),
                  lights=[((-4, -5, 6), 1200, (0.9, 0.95, 1), 2.0), ((5, -3, 2), 500, (1, 0.9, 0.75), 3.0), ((0, 5, 4), 500, (0.75, 0.85, 1), 4.0)])
        bpy.data.objects.remove(g)
        for o in (o1, o2, o3):
            o.rotation_euler = (0, 0, 0)
    L.export_glb(os.path.join(OUT, 'core.glb'))


# ───────────────────────── 六種展品 ─────────────────────────
def spec_crystal(m):
    """雙尖的六角水晶柱：側面是平的、兩端的錐尖略歪，像真的晶體"""
    r, z0, z1 = 0.24, -0.24, 0.3
    v = []
    for z in (z0, z1):
        for i in range(6):
            a = TAU * i / 6 + 0.12
            k = 1.0 + (0.08 if i % 2 else -0.05)                 # 六個面不等寬
            v.append((math.cos(a) * r * k, math.sin(a) * r * k, z))
    v += [(0.03, -0.02, 0.62), (-0.02, 0.03, -0.5)]
    f = []
    for i in range(6):
        j = (i + 1) % 6
        f += [(i, j, 6 + j, 6 + i), (6 + i, 6 + j, 12), (j, i, 13)]
    return L.obj('spec_crystal', v, f, m, smooth=False, uv='box')


def spec_amber(m, leafm):
    """水滴形的琥珀；裡面包著一片小葉子"""
    prof = [(0, -0.42), (0.1, -0.415), (0.2, -0.38), (0.29, -0.3), (0.345, -0.18), (0.36, -0.04), (0.34, 0.1), (0.29, 0.23), (0.21, 0.35), (0.12, 0.44), (0.05, 0.49), (0, 0.5)]
    drop = L.lathe('spec_amber', prof, segments=22, material=m, sharp=None, uv='box')
    L.fix_normals(drop)
    lv, lf = L.leaf(0.42, 0.17, bend=0.5, fold=0.2, seg=5, droop=0.1)
    lv = L.place(lv, yaw=0.6, tilt=1.1, roll=0.3, scale=1.0, offset=(-0.04, -0.03, -0.2))
    leaf = L.soup('spec_amber_leaf', [(lv, lf)], leafm, smooth=True, uv=None)
    return drop, leaf


def spec_iris(m):
    """三稜鏡：正三角形截面、稜線倒角"""
    s, ln = 0.56, 0.86
    h = s * math.sqrt(3) / 2
    tri = [(-s / 2, -h / 3), (s / 2, -h / 3), (0, 2 * h / 3)]
    v = [(-ln / 2, y, z) for (y, z) in tri] + [(ln / 2, y, z) for (y, z) in tri]
    f = [(0, 2, 1), (3, 4, 5), (0, 1, 4, 3), (1, 2, 5, 4), (2, 0, 3, 5)]
    ob = L.obj('spec_iris', v, f, m, smooth=False, uv=None)
    md = ob.modifiers.new('bevel', 'BEVEL')
    md.width = 0.022
    md.segments = 2
    md.limit_method = 'ANGLE'
    L.bake(ob)
    L.finish(ob, smooth=True, sharp=30, uv='box')
    return ob


def spec_fog(m):
    """被海浪磨圓的玻璃小石：壓扁的球＋低頻起伏"""
    bm = bmesh.new()
    bmesh.ops.create_icosphere(bm, subdivisions=3, radius=0.42)
    for v in bm.verts:
        n = noise.noise(Vector((v.co.x * 2.1 + 3.1, v.co.y * 2.1 - 1.7, v.co.z * 2.1 + 0.4)))
        k = 1 + n * 0.16
        v.co = Vector((v.co.x * k * 1.12, v.co.y * k * 0.86, v.co.z * k * 0.6))
    return from_bmesh('spec_fog', bm, m, smooth=True, sharp=None, uv='box')


def spec_film(m):
    """一格底片：薄片、上下各一排齒孔、微微捲起"""
    W, H, T = 1.0, 0.74, 0.028
    holes_x = [(-0.4 + i * 0.2 - 0.04, -0.4 + i * 0.2 + 0.04) for i in range(5)]
    xs = sorted({-W / 2, W / 2} | {x for h in holes_x for x in h})
    # 中間再切幾刀，捲起來才順
    xs = sorted(set(xs) | {(-0.3 + i * 0.2) for i in range(4)})
    ys = [-H / 2, -0.325, -0.265, -0.12, 0.0, 0.12, 0.265, 0.325, H / 2]

    def is_hole(i, j):
        x0, x1, y0, y1 = xs[i], xs[i + 1], ys[j], ys[j + 1]
        in_x = any(abs(x0 - a) < 1e-6 and abs(x1 - b) < 1e-6 for (a, b) in holes_x)
        in_y = (abs(y0 + 0.325) < 1e-6 and abs(y1 + 0.265) < 1e-6) or (abs(y0 - 0.265) < 1e-6 and abs(y1 - 0.325) < 1e-6)
        return in_x and in_y

    nx, ny = len(xs) - 1, len(ys) - 1
    solid = [[not is_hole(i, j) for j in range(ny)] for i in range(nx)]
    verts, index, faces = [], {}, []

    def vid(i, j, top):
        key = (i, j, top)
        if key not in index:
            index[key] = len(verts)
            verts.append((xs[i], ys[j], T / 2 if top else -T / 2))
        return index[key]

    def ok(i, j):
        return 0 <= i < nx and 0 <= j < ny and solid[i][j]

    for i in range(nx):
        for j in range(ny):
            if not solid[i][j]:
                continue
            faces.append((vid(i, j, 1), vid(i + 1, j, 1), vid(i + 1, j + 1, 1), vid(i, j + 1, 1)))
            faces.append((vid(i, j + 1, 0), vid(i + 1, j + 1, 0), vid(i + 1, j, 0), vid(i, j, 0)))
            if not ok(i, j - 1):
                faces.append((vid(i, j, 0), vid(i + 1, j, 0), vid(i + 1, j, 1), vid(i, j, 1)))
            if not ok(i, j + 1):
                faces.append((vid(i + 1, j + 1, 0), vid(i, j + 1, 0), vid(i, j + 1, 1), vid(i + 1, j + 1, 1)))
            if not ok(i - 1, j):
                faces.append((vid(i, j + 1, 0), vid(i, j, 0), vid(i, j, 1), vid(i, j + 1, 1)))
            if not ok(i + 1, j):
                faces.append((vid(i + 1, j, 0), vid(i + 1, j + 1, 0), vid(i + 1, j + 1, 1), vid(i + 1, j, 1)))
    R = 1.25                                                     # 捲的半徑
    bent = [(R * math.sin(x / R), y, z + R * (1 - math.cos(x / R)) - 0.05) for (x, y, z) in verts]
    return L.obj('spec_film', bent, faces, m, smooth=True, sharp=40, uv='box')


def spec_obsidian(m):
    """黑曜石薄片：一堆隨機點的凸包，壓扁、一端收尖"""
    rnd = random.Random(29)
    bm = bmesh.new()
    for i in range(22):
        x, y, z = rnd.gauss(0, 0.3), rnd.gauss(0, 0.2), rnd.gauss(0, 0.075)
        x = max(-0.56, min(0.56, x))
        y *= (1.0 - 0.55 * (x + 0.56) / 1.12)                    # +X 那一端收窄
        bm.verts.new((x, max(-0.34, min(0.34, y)), max(-0.12, min(0.12, z))))
    for p in ((-0.56, 0.0, 0.0), (0.6, 0.0, 0.01), (-0.2, 0.33, 0.02), (-0.25, -0.31, -0.02), (0.0, 0.02, 0.13), (-0.1, -0.03, -0.12)):
        bm.verts.new(p)
    ret = bmesh.ops.convex_hull(bm, input=list(bm.verts))
    junk = list({g for g in (list(ret.get('geom_interior', [])) + list(ret.get('geom_unused', []))) if isinstance(g, bmesh.types.BMVert)})
    if junk:
        bmesh.ops.delete(bm, geom=junk, context='VERTS')
    return from_bmesh('spec_obsidian', bm, m, smooth=False, uv='box')


def build_specimens():
    L.reset()
    mc = L.mat('spec_crystal', '#eef6ff', rough=0.03, transmission=1.0, ior=1.5)
    ma = L.mat('spec_amber', '#e9a23b', rough=0.08, transmission=1.0, ior=1.54)
    ml = L.mat('spec_leaf', '#3a2a12', rough=0.7, two_sided=True)
    mi = L.mat('spec_iris', '#dfe8ff', rough=0.02, transmission=1.0, ior=1.6)
    mf = L.mat('spec_fog', '#dfe9f2', rough=0.55, transmission=0.9, ior=1.45)
    mm = L.mat('spec_film', '#8a5a34', rough=0.25, transmission=0.85, ior=1.48)
    mo = L.mat('spec_obsidian', '#0c0d11', rough=0.08, metallic=0.0)
    objs = [spec_crystal(mc)]
    objs += list(spec_amber(ma, ml))
    objs += [spec_iris(mi), spec_fog(mf), spec_film(mm), spec_obsidian(mo)]
    if PREVIEW:
        os.makedirs(PREVIEW, exist_ok=True)
        order = ['spec_crystal', 'spec_amber', 'spec_iris', 'spec_fog', 'spec_film', 'spec_obsidian']
        moved = []
        for k, n in enumerate(order):
            o = bpy.data.objects[n]
            o.location = ((k % 3 - 1) * 1.25, 0, 0.62 - (k // 3) * 1.2)
            o.rotation_euler = (math.radians(14), math.radians(18 if n != 'spec_film' else 70), math.radians(20))
            moved.append(o)
        lf = bpy.data.objects['spec_amber_leaf']
        lf.location, lf.rotation_euler = bpy.data.objects['spec_amber'].location, bpy.data.objects['spec_amber'].rotation_euler
        moved.append(lf)
        L.preview(os.path.join(PREVIEW, 'specimens.png'), cam_pos=(0, -6.2, 0.3), look=(0, 0, 0.02), lens=62, size=(900, 640), samples=64, world=(0.02, 0.028, 0.05),
                  lights=[((-4, -5, 6), 1300, (0.9, 0.95, 1), 2.5), ((5, -3, 2), 700, (1, 0.9, 0.75), 3.0), ((0, 5, 3), 900, (0.8, 0.9, 1), 5.0)])
        for o in moved:
            o.location = (0, 0, 0)
            o.rotation_euler = (0, 0, 0)
    L.export_glb(os.path.join(OUT, 'specimens.glb'))


if __name__ == '__main__':
    if ONLY in (None, 'core'):
        build_core()
    if ONLY in (None, 'specimens'):
        build_specimens()
