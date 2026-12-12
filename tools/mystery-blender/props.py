# -*- coding: utf-8 -*-
"""11 種互動道具的精緻版靜態部分 → os/mystery/models/props.glb

每種道具一個節點（computer 另有平面螢幕版 computerF），節點底下每種材質一段幾何，材質名稱＝os/mystery-3d.js 的材質 key：
  '$wood'＝主題的家具木頭（TH.furnKey）、'$arm'＝扶手椅的布（TH.armKey）、'$rec'＝錄音機外殼（TH.recKey），其他照字面（brass、vc…）
  vc 的那段有頂點色。座標＝道具自己的座標（跟程式建的一樣大、一樣的位置），會動的部分（抽屜、封面、照片、門板、螢幕…）仍由程式建，
  所以拉開、翻面、上鎖、已調查變淡、高亮都跟原本一樣。執行時載不到就用程式建的。
不需要烘焙（道具會被移動、重新擺放）；細節靠形狀：線腳、倒角、車削的腳、銅把手、鍵盤的鍵……"""
import math, os
import numpy as np
import bpy, bmesh
from mathutils import Vector
import mbl, kit
from mbl import log

TAU = math.tau
KINDS = {}

def kind(name):
    def deco(fn): KINDS[name] = fn; return fn
    return deco

class Part:
    """一種材質 key 的幾何（three 座標，道具本地）"""
    def __init__(self, P, key, color=None):
        self.key = key; self.m = kit.Mesh(key, kit.vcol('p') if color else kit.solid('p_' + key.strip('$'), '#888888', noise=0), color=color)
        P.append(self)
    def __getattr__(self, a): return getattr(self.m, a)

def rbox(m, size, pos, r=0.01, rot=(0, 0, 0), color=None):
    """圓角盒子（bmesh 倒角）"""
    b = bmesh.new(); bmesh.ops.create_cube(b, size=1.0); bmesh.ops.scale(b, vec=Vector(size), verts=b.verts)
    r = min(r, min(size) * 0.45)
    bmesh.ops.bevel(b, geom=list(b.edges), offset=r, segments=2, affect='EDGES', profile=0.5)
    for f in b.faces: f.smooth = True
    b.verts.index_update(); m.add_bm(b, kit.mat4(pos, rot), color); b.free(); return m

def arc(m, r, y, z, x0, x1, thick=0.006, n=10, plane='xy'):
    """銅把手的半圓弧（在 x0..x1 之間，往前凸 r）"""
    pts = []
    for i in range(n + 1):
        t = i / n; x = x0 + (x1 - x0) * t; pts.append((x, y - math.sin(math.pi * t) * r * 0.5, z + math.sin(math.pi * t) * r))
    m.sweep([(thick * math.cos(a), thick * math.sin(a)) for a in [k / 6 * TAU for k in range(7)]], pts)

@kind('script')
def k_script(P):
    pa = Part(P, 'paper'); le = Part(P, 'leather')
    for k in range(4): rbox(pa.m, (0.196 - k * 0.002, 0.0048, 0.276 - k * 0.002), (0.002 * (k % 2), 0.0055 + k * 0.0049, 0), r=0.0015)
    rbox(le.m, (0.214, 0.004, 0.292), (0, 0.002, 0), r=0.002)
    le.cyl(0.012, 0.012, 0.29, (-0.104, 0.013, 0), rot=(math.pi / 2, 0, 0), seg=10)

@kind('photo')
def k_photo(P):
    b = Part(P, 'brass')
    b.lathe([(0.0, 0.0), (0.042, 0.0), (0.044, 0.004), (0.04, 0.009), (0.03, 0.012), (0.012, 0.016), (0.006, 0.02), (0.0, 0.02)], (0, 0, 0), seg=24)
    b.cyl(0.004, 0.005, 0.04, (0, 0.035, 0), seg=8)
    b.box((0.012, 0.008, 0.012), (0, 0.055, 0))

@kind('phone')
def k_phone(P):
    k = Part(P, 'lacquerK'); c = Part(P, 'chrome')
    rbox(k.m, (0.078, 0.009, 0.158), (0, 0.005, 0), r=0.004)
    c.box((0.08, 0.004, 0.16), (0, 0.004, 0)); c.box((0.002, 0.003, 0.03), (0.0405, 0.006, -0.03)); c.box((0.002, 0.003, 0.018), (-0.0405, 0.006, -0.04))
    k.cyl(0.006, 0.006, 0.003, (0.022, 0.0005, -0.06), seg=12)

@kind('drawer')
def k_drawer(P):
    w = Part(P, '$wood'); b = Part(P, 'brass'); k = Part(P, 'lacquerK'); v = Part(P, 'vc', color='#d9c6a0')
    for sx in (-1, 1):
        for sz in (-1, 1): w.lathe([(0.0, 0.0), (0.03, 0.0), (0.035, 0.02), (0.028, 0.045), (0.032, 0.06), (0.0, 0.06)], (sx * 0.26, 0, sz * 0.18), seg=14)
    rbox(w.m, (0.66, 0.05, 0.5), (0, 0.085, 0), r=0.008)
    rbox(w.m, (0.62, 0.71, 0.46), (0, 0.465, 0), r=0.006)
    rbox(w.m, (0.68, 0.025, 0.52), (0, 0.832, 0), r=0.008); rbox(w.m, (0.64, 0.02, 0.48), (0, 0.81, 0), r=0.004)
    for sx in (-1, 1):   # 側板的線腳框
        kit.frame_rect(w.m, (sx * 0.31, 0.47, 0), sx * math.pi / 2, 0.36, 0.58, prof=[(0.0, 0.0), (0.005, 0.005), (0.012, 0.01), (0.02, 0.008), (0.025, 0.0)])
    for k2, y in enumerate((0.21, 0.42)):   # 下面兩個不動的抽屜面
        rbox(w.m, (0.54, 0.18, 0.026), (0, y, 0.243), r=0.005)
        kit.frame_rect(w.m, (0, y, 0.256), 0.0, 0.48, 0.13, prof=[(0.0, 0.0), (0.004, 0.004), (0.01, 0.006), (0.014, 0.0)])
        b.box((0.06, 0.035, 0.004), (0, y + 0.01, 0.258)); arc(b.m, 0.028, y - 0.005, 0.262, -0.045, 0.045)
        b.cyl(0.004, 0.004, 0.006, (0, y + 0.035, 0.258), rot=(math.pi / 2, 0, 0), seg=8)
    # 桌上：墨水瓶、燭台
    k.lathe([(0.0, 0.0), (0.035, 0.0), (0.04, 0.03), (0.02, 0.045), (0.012, 0.055), (0.014, 0.065), (0.0, 0.065)], (0.18, 0.845, 0.05), seg=16)
    b.lathe([(0.0, 0.0), (0.045, 0.0), (0.04, 0.008), (0.012, 0.014), (0.008, 0.04), (0.02, 0.045), (0.016, 0.05), (0.0, 0.05)], (-0.18, 0.845, 0.0), seg=16)
    v.cyl(0.013, 0.013, 0.09, (-0.18, 0.94, 0.0), seg=12)

def _desk(P, w):
    rbox(w.m, (1.0, 0.04, 0.55), (0, 0.72, 0), r=0.008)
    for sx in (-1, 1): rbox(w.m, (0.04, 0.7, 0.5), (sx * 0.46, 0.35, 0), r=0.006)
    rbox(w.m, (0.88, 0.32, 0.02), (0, 0.5, -0.22), r=0.004)
    rbox(w.m, (0.34, 0.14, 0.48), (0.27, 0.63, 0.0), r=0.005)
    b = Part(P, 'brass'); arc(b.m, 0.02, 0.63, 0.245, 0.24, 0.30, thick=0.005)

def _keyboard(P, key):
    k = Part(P, key); rbox(k.m, (0.42, 0.02, 0.14), (0, 0.75, 0.12), r=0.006)
    v = Part(P, 'vc', color='#d8d2c6')
    for r in range(4):
        for c in range(13):
            v.box((0.024, 0.008, 0.022), (-0.18 + c * 0.03, 0.763, 0.075 + r * 0.03), color='#e8e2d6' if key == 'lacquerW' else '#2a2a30')
    v.box((0.2, 0.008, 0.022), (0, 0.763, 0.195), color='#e8e2d6' if key == 'lacquerW' else '#2a2a30')
    m = Part(P, 'lacquerK'); m.sphere(0.03, (0.3, 0.745, 0.14), scale=(0.8, 0.45, 1.2), seg=12, rings=6)

@kind('computer')
def k_computer(P):
    w = Part(P, '$wood'); _desk(P, w)
    c = Part(P, 'lacquerW')
    rbox(c.m, (0.44, 0.36, 0.06), (0, 0.94, 0.06), r=0.02)
    b = bmesh.new(); bmesh.ops.create_cone(b, cap_ends=True, segments=4, radius1=0.25, radius2=0.17, depth=0.3)
    bmesh.ops.rotate(b, verts=b.verts, cent=(0, 0, 0), matrix=__import__('mathutils').Matrix.Rotation(math.pi / 4, 3, 'Z'))
    bmesh.ops.scale(b, vec=Vector((1.2, 1.0, 1)), verts=b.verts); b.verts.index_update()
    c.m.add_bm(b, kit.mat4((0, 0.94, -0.12)), None); b.free()
    rbox(c.m, (0.2, 0.06, 0.24), (0, 0.78, -0.08), r=0.01)
    k = Part(P, 'lacquerK'); k.box((0.38, 0.29, 0.01), (0, 0.95, 0.088))
    _keyboard(P, 'lacquerW')

@kind('computerF')
def k_computerF(P):
    w = Part(P, '$wood'); _desk(P, w)
    k = Part(P, 'lacquerK')
    rbox(k.m, (0.5, 0.32, 0.03), (0, 1.02, -0.12), r=0.008)
    k.cyl(0.02, 0.025, 0.2, (0, 0.84, -0.145), seg=12)
    rbox(k.m, (0.22, 0.012, 0.14), (0, 0.746, -0.12), r=0.006)
    _keyboard(P, 'lacquerK')

@kind('recorder')
def k_recorder(P):
    r = Part(P, '$rec'); bl = Part(P, 'black'); v = Part(P, 'vc', color='#d8d2c6'); c = Part(P, 'chrome')
    rbox(r.m, (0.26, 0.07, 0.16), (0, 0.035, 0), r=0.012)
    bl.box((0.16, 0.002, 0.05), (-0.02, 0.0705, 0))
    for i in range(6):
        for j in range(3): bl.cyl(0.004, 0.004, 0.002, (-0.1 + i * 0.012, 0.071, 0.045 + j * 0.012), seg=6)
    for k2 in range(4): rbox(v.m, (0.022, 0.012, 0.03), (0.095, 0.075, -0.05 + k2 * 0.032), r=0.003, color='#c0282a' if k2 == 0 else '#d8d2c6')
    v.cyl(0.03, 0.03, 0.006, (0.03, 0.072, 0.055), seg=20, color='#5a5a60'); v.cyl(0.012, 0.012, 0.01, (0.03, 0.078, 0.055), seg=12, color='#2a2a30')
    arc(c.m, 0.04, 0.07, -0.075, -0.09, 0.09, thick=0.006)
    c.box((0.24, 0.004, 0.004), (0, 0.068, 0.081))

@kind('door')
def k_door(P):
    t = Part(P, 'trim2'); b = Part(P, 'brass')
    for sx in (-1, 1):   # 門框：三層退縮的線腳＋底座
        x = sx * 0.51
        t.box((0.1, 2.26, 0.06), (x, 1.13, 0.03)); t.box((0.07, 2.24, 0.09), (x - sx * 0.005, 1.12, 0.045)); t.box((0.035, 2.22, 0.11), (x - sx * 0.02, 1.11, 0.055))
        rbox(t.m, (0.14, 0.2, 0.12), (x, 0.1, 0.06), r=0.006)
    t.box((1.14, 0.1, 0.06), (0, 2.23, 0.03)); t.box((1.12, 0.07, 0.09), (0, 2.215, 0.045))
    rbox(t.m, (1.3, 0.1, 0.13), (0, 2.33, 0.065), r=0.008); rbox(t.m, (1.38, 0.04, 0.17), (0, 2.4, 0.085), r=0.006)
    b.box((0.4, 0.01, 0.01), (0, 2.33, 0.132))

@kind('whiteboard')
def k_whiteboard(P):
    ch = Part(P, 'chrome'); k = Part(P, 'lacquerK'); v = Part(P, 'vc', color='#1a1a1a')
    ch.box((1.5, 0.94, 0.02), (0, 1.45, 0.055))
    for (w, h, x, y) in ((1.58, 0.04, 0, 1.45 + 0.49), (1.58, 0.04, 0, 1.45 - 0.49), (0.04, 0.98, -0.77, 1.45), (0.04, 0.98, 0.77, 1.45)):
        rbox(ch.m, (w, h, 0.035), (x, y, 0.07), r=0.012)
    for sx in (-1, 1):
        for sy in (-1, 1): rbox(k.m, (0.06, 0.06, 0.045), (sx * 0.77, 1.45 + sy * 0.49, 0.072), r=0.012)
    rbox(ch.m, (1.4, 0.02, 0.09), (0, 0.95, 0.1), r=0.006); ch.box((1.4, 0.03, 0.01), (0, 0.965, 0.142))
    for sx in (-1, 1): ch.box((0.02, 0.06, 0.08), (sx * 0.6, 0.985, 0.07))
    for k2, c in enumerate(('#d0202a', '#2050c0', '#1a1a1a')):
        v.cyl(0.008, 0.008, 0.11, (-0.3 + k2 * 0.08, 0.975, 0.11), rot=(0, 0, math.pi / 2), seg=8, color='#f2f2f2')
        v.cyl(0.009, 0.009, 0.03, (-0.3 + k2 * 0.08 + 0.055, 0.975, 0.11), rot=(0, 0, math.pi / 2), seg=8, color=c)
    rbox(v.m, (0.12, 0.03, 0.05), (0.25, 0.977, 0.11), r=0.008, color='#2a3a5a'); v.box((0.11, 0.01, 0.045), (0.25, 0.962, 0.11), color='#d8d2c6')

@kind('ballot')
def k_ballot(P):
    w = Part(P, '$wood'); b = Part(P, 'brass'); bl = Part(P, 'black'); pa = Part(P, 'paper')
    rbox(w.m, (0.34, 0.03, 0.34), (0, 0.015, 0), r=0.006)
    rbox(w.m, (0.3, 0.22, 0.3), (0, 0.14, 0), r=0.006)
    rbox(w.m, (0.32, 0.02, 0.32), (0, 0.255, 0), r=0.005)
    rbox(b.m, (0.31, 0.02, 0.31), (0, 0.272, 0), r=0.006)
    bl.box((0.16, 0.006, 0.025), (0, 0.284, 0)); b.box((0.2, 0.004, 0.05), (0, 0.283, 0))
    for sx in (-1, 1):
        for sz in (-1, 1): b.box((0.035, 0.2, 0.035), (sx * 0.145, 0.14, sz * 0.145))
    b.cyl(0.012, 0.012, 0.006, (0, 0.24, 0.151), rot=(math.pi / 2, 0, 0), seg=12)
    for k2 in range(3): pa.box((0.06, 0.004, 0.09), (0.21 + k2 * 0.012, 0.003 + k2 * 0.004, 0.05 - k2 * 0.03), rot=(0, 0.3 * k2, 0))

@kind('chair')
def k_chair(P):
    a = Part(P, '$arm'); w = Part(P, '$wood'); b = Part(P, 'brass')
    rbox(a.m, (0.6, 0.15, 0.62), (0, 0.42, 0.02), r=0.05)
    rbox(a.m, (0.62, 0.1, 0.62), (0, 0.34, 0), r=0.02)
    rbox(a.m, (0.66, 0.7, 0.14), (0, 0.82, -0.28), r=0.05, rot=(-0.1, 0, 0))
    for i in range(3):
        for j in range(3): b.sphere(0.012, (-0.2 + i * 0.2, 0.67 + j * 0.16, -0.205 + j * 0.016), seg=6, rings=4)
    for s in (-1, 1):
        rbox(a.m, (0.12, 0.26, 0.6), (s * 0.33, 0.55, 0), r=0.03)
        a.cyl(0.075, 0.075, 0.62, (s * 0.34, 0.7, 0), rot=(math.pi / 2, 0, 0), seg=16)
        for k2 in range(7): b.sphere(0.009, (s * 0.395, 0.46, -0.27 + k2 * 0.09), seg=6, rings=4)
        for zz in (-0.25, 0.25): w.lathe([(0.0, 0.0), (0.02, 0.0), (0.024, 0.04), (0.018, 0.1), (0.026, 0.16), (0.022, 0.22), (0.028, 0.27), (0.0, 0.27)], (s * 0.29, 0, zz), seg=12)

@kind('item')
def k_item(P):
    g = Part(P, 'glass'); v = Part(P, 'vc', color='#c02020')
    rbox(g.m, (0.17, 0.035, 0.13), (0, 0.018, 0), r=0.012)
    v.box((0.172, 0.006, 0.01), (0, 0.033, -0.058), color='#c02020')
    v.box((0.07, 0.002, 0.04), (-0.035, 0.0365, 0.03), color='#f4f2ec'); v.box((0.05, 0.0025, 0.006), (-0.035, 0.0368, 0.02), color='#c02020')

# ───────────────────────── 匯出 ─────────────────────────
def arrays(ob, color):
    dg = bpy.context.evaluated_depsgraph_get(); e = ob.evaluated_get(dg); me = e.to_mesh(); me.calc_loop_triangles()
    nl = len(me.loops)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    lv = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', lv)
    nrm = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', nrm); nrm = nrm.reshape(-1, 3)
    col = None
    if color and me.color_attributes.get('col'):
        ca = me.color_attributes['col']; col = np.empty(nl * 4, np.float32); ca.data.foreach_get('color', col); col = col.reshape(-1, 4)[:, :3]
        col = np.where(col <= 0.0031308, col * 12.92, 1.055 * np.power(np.clip(col, 0, 1), 1 / 2.4) - 0.055)   # 存 sRGB（three 的頂點色預設是線性 → 下面再轉回）
    nt = len(me.loop_triangles); tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl)
    P = co[lv[tl]]; N = nrm[tl]; C = col[tl] if col is not None else None
    key = [np.round(P * 4000), np.round(N * 60)] + ([np.round(C * 255)] if C is not None else [])
    _, first, inv = np.unique(np.concatenate(key, 1), axis=0, return_index=True, return_inverse=True)
    Pt = P[first]; Nt = N[first]
    Pt = np.stack([Pt[:, 0], Pt[:, 2], -Pt[:, 1]], 1); Nt = np.stack([Nt[:, 0], Nt[:, 2], -Nt[:, 1]], 1)
    Ct = None
    if C is not None:
        Cs = C[first]; Ct = np.where(Cs <= 0.04045, Cs / 12.92, ((Cs + 0.055) / 1.055) ** 2.4)   # three 的 color 屬性是線性值
    e.to_mesh_clear()
    return Pt.astype(np.float32), Nt.astype(np.float32), Ct, inv.astype(np.uint32).ravel()

def build():
    mbl.reset(8)
    glb = mbl.GLB(); mats = {}; total = 0
    for name, fn in KINDS.items():
        P = []; fn(P)
        prims = []
        for part in P:
            ob = part.m.done(tw=1.0)
            if not ob.data.polygons: continue
            Pt, Nt, Ct, I = arrays(ob, part.key == 'vc')
            if part.key not in mats: mats[part.key] = glb.material(part.key)
            prims.append((Pt, None, None, Ct, I, mats[part.key], Nt))
            total += len(I) // 3
        # 法線用 float（道具很小，量化的 int8 法線在圓角上會看得出階梯）
        ps = []
        for (Pt, _, _, Ct, I, mi, Nt) in prims:
            at = {'POSITION': glb.acc(Pt.ravel(), 'VEC3', 5126, minmax=True), 'NORMAL': glb.acc(Nt.ravel(), 'VEC3', 5126)}
            if Ct is not None: at['COLOR_0'] = glb.acc(Ct.astype(np.float32).ravel(), 'VEC3', 5126)
            it = I.astype(np.uint16)
            ps.append({'attributes': at, 'indices': glb.acc(it, 'SCALAR', 5123, target=34963), 'material': mi, 'mode': 4})
        glb.j['meshes'].append({'name': name, 'primitives': ps})
        glb.node(name, mesh=len(glb.j['meshes']) - 1)
        log('prop', name, sum(len(p[4]) // 3 for p in prims), 'tris')
    f = os.path.join(mbl.OUTDIR, 'props.glb'); n = glb.write(f)
    log('wrote', f, n // 1024, 'KB', total, 'tris')
