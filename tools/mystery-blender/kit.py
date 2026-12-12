# -*- coding: utf-8 -*-
"""Blender 端的擺設工具箱：程序材質（木紋、大理石、黃銅、絲絨…）＋常用的造型（線腳、護牆板、畫框、壁燈、水晶吊燈、書架、植物、窗簾…）。
座標一律用 three 的（x 右、y 上、z 朝鏡頭）；牆面的「本地」座標：s＝沿牆、y＝高度、z＝離牆往房間內。"""
import math, random
import bpy, bmesh
from mathutils import Vector, Matrix, Euler
import mbl
from mbl import srgb, t2b, link

TAU = math.tau

# ───────────────────────── 程序材質 ─────────────────────────
def _new(name):
    m = bpy.data.materials.get('x_' + name)
    if m: return m, None
    m = bpy.data.materials.new('x_' + name); m.use_nodes = True
    m['key'] = name; m['metal'] = 0
    return m, m.node_tree

def _coord(nt, scale=1.0, obj=True):
    N = nt.nodes; L = nt.links
    tc = N.new('ShaderNodeTexCoord'); mp = N.new('ShaderNodeMapping'); mp.inputs['Scale'].default_value = (scale, scale, scale)
    L.new(tc.outputs['Object' if obj else 'Generated'], mp.inputs[0]); return mp.outputs[0]

def _ramp(nt, fac, c0, c1, p0=0.0, p1=1.0):
    r = nt.nodes.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].position = p0; r.color_ramp.elements[1].position = p1
    r.color_ramp.elements[0].color = (*srgb(c0), 1); r.color_ramp.elements[1].color = (*srgb(c1), 1)
    nt.links.new(fac, r.inputs[0]); return r.outputs[0]

def wood(name, c0='#3a1f12', c1='#6b3d22', scale=6.0, rough=0.45):
    """木紋：拉長的波紋＋雜訊"""
    m, nt = _new('wood_' + name)
    if nt is None: return m
    N = nt.nodes; L = nt.links; b = N.get('Principled BSDF')
    co = _coord(nt, 1.0)
    mp2 = N.new('ShaderNodeMapping'); mp2.inputs['Scale'].default_value = (scale * 0.25, scale * 0.25, scale * 3.0); L.new(co, mp2.inputs[0])
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 3.0; nz.inputs['Detail'].default_value = 6; L.new(mp2.outputs[0], nz.inputs[0])
    wv = N.new('ShaderNodeTexWave'); wv.wave_type = 'RINGS'; wv.inputs['Scale'].default_value = scale; wv.inputs['Distortion'].default_value = 6; wv.inputs['Detail'].default_value = 4
    L.new(mp2.outputs[0], wv.inputs[0])
    mx = N.new('ShaderNodeMath'); mx.operation = 'MULTIPLY_ADD'; mx.inputs[1].default_value = 0.45; L.new(wv.outputs['Fac'], mx.inputs[0]); L.new(nz.outputs['Fac'], mx.inputs[2])
    L.new(_ramp(nt, mx.outputs[0], c0, c1, 0.25, 0.85), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    return m

def solid(name, color, rough=0.6, noise=0.06, scale=40.0, metal=False):
    """單色＋一點點雜訊（漆、布、石膏）"""
    m, nt = _new('solid_' + name)
    if nt is None: return m
    N = nt.nodes; L = nt.links; b = N.get('Principled BSDF')
    if noise > 0:
        nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = scale; nz.inputs['Detail'].default_value = 4; L.new(_coord(nt), nz.inputs[0])
        c = srgb(color); dark = tuple(max(0, x * (1 - noise * 2)) for x in c)
        r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = (*dark, 1); r.color_ramp.elements[1].color = (*[min(1, x * (1 + noise)) for x in c], 1)
        L.new(nz.outputs['Fac'], r.inputs[0]); L.new(r.outputs[0], b.inputs['Base Color'])
    else:
        b.inputs['Base Color'].default_value = (*srgb(color), 1)
    b.inputs['Roughness'].default_value = rough
    m['metal'] = 1 if metal else 0
    return m

def metal(name, color='#c9a24a', rough=0.35):
    """金屬（烘焙時當成漫射，執行時再加反射）：黃銅、金、鉻、鐵"""
    m = solid('metal_' + name, color, rough=rough, noise=0.08, scale=25, metal=True)
    m['metal'] = 1
    return m

def marble(name, base='#e8e0d0', vein='#8a7a6a', scale=2.0):
    m, nt = _new('marble_' + name)
    if nt is None: return m
    N = nt.nodes; L = nt.links; b = N.get('Principled BSDF')
    co = _coord(nt, scale)
    nz = N.new('ShaderNodeTexNoise'); nz.inputs['Scale'].default_value = 2.0; nz.inputs['Detail'].default_value = 10; nz.inputs['Distortion'].default_value = 2.5; L.new(co, nz.inputs[0])
    wv = N.new('ShaderNodeTexWave'); wv.inputs['Scale'].default_value = 1.5; wv.inputs['Distortion'].default_value = 12; wv.inputs['Detail'].default_value = 8; L.new(co, wv.inputs[0])
    mr = N.new('ShaderNodeMath'); mr.operation = 'POWER'; mr.inputs[1].default_value = 6.0; L.new(wv.outputs['Fac'], mr.inputs[0])
    L.new(_ramp(nt, mr.outputs[0], base, vein, 0.55, 1.0), b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = 0.2
    return m

def fabric(name, color, scale=180.0, rough=0.9):
    """布料：細的織紋（兩方向的波紋）"""
    m, nt = _new('fabric_' + name)
    if nt is None: return m
    N = nt.nodes; L = nt.links; b = N.get('Principled BSDF')
    co = _coord(nt)
    w1 = N.new('ShaderNodeTexWave'); w1.inputs['Scale'].default_value = scale; L.new(co, w1.inputs[0])
    w2 = N.new('ShaderNodeTexWave'); w2.bands_direction = 'Y'; w2.inputs['Scale'].default_value = scale; L.new(co, w2.inputs[0])
    mx = N.new('ShaderNodeMath'); mx.operation = 'MULTIPLY'; L.new(w1.outputs['Fac'], mx.inputs[0]); L.new(w2.outputs['Fac'], mx.inputs[1])
    c = srgb(color)
    r = N.new('ShaderNodeValToRGB'); r.color_ramp.elements[0].color = (*[x * 0.72 for x in c], 1); r.color_ramp.elements[1].color = (*c, 1)
    L.new(mx.outputs[0], r.inputs[0]); L.new(r.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    return m

def emit(name, color, strength=3.0):
    m, nt = _new('emit_' + name)
    if nt is None: return m
    N = nt.nodes; L = nt.links; out = N.get('Material Output')
    e = N.new('ShaderNodeEmission'); e.inputs[0].default_value = (*srgb(color), 1); e.inputs[1].default_value = strength
    L.new(e.outputs[0], out.inputs[0]); m['emit'] = 1
    b = N.get('Principled BSDF')
    if b: b.inputs['Base Color'].default_value = (*srgb(color), 1)   # auto_lights 取這個當燈色
    return m

def checker(name, c0, c1, scale=4.0):
    m, nt = _new('checker_' + name)
    if nt is None: return m
    N = nt.nodes; L = nt.links; b = N.get('Principled BSDF')
    ck = N.new('ShaderNodeTexChecker'); ck.inputs['Scale'].default_value = scale
    ck.inputs['Color1'].default_value = (*srgb(c0), 1); ck.inputs['Color2'].default_value = (*srgb(c1), 1)
    L.new(_coord(nt), ck.inputs[0]); L.new(ck.outputs[0], b.inputs['Base Color'])
    return m

def stripes(name, c0, c1, scale=10.0, axis='X'):
    m, nt = _new('stripes_' + name)
    if nt is None: return m
    N = nt.nodes; L = nt.links; b = N.get('Principled BSDF')
    wv = N.new('ShaderNodeTexWave'); wv.bands_direction = axis; wv.wave_profile = 'SAW'; wv.inputs['Scale'].default_value = scale
    L.new(_coord(nt), wv.inputs[0])
    gt = N.new('ShaderNodeMath'); gt.operation = 'GREATER_THAN'; gt.inputs[1].default_value = 0.5; L.new(wv.outputs['Fac'], gt.inputs[0])
    L.new(_ramp(nt, gt.outputs[0], c0, c1, 0.49, 0.51), b.inputs['Base Color'])
    return m

def vcol(name='vcol', rough=0.6):
    """用頂點色的材質（一堆小東西：書背、花、水果）"""
    m, nt = _new('vcol_' + name)
    if nt is None: return m
    N = nt.nodes; L = nt.links; b = N.get('Principled BSDF')
    va = N.new('ShaderNodeVertexColor'); va.layer_name = 'col'; L.new(va.outputs[0], b.inputs['Base Color'])
    b.inputs['Roughness'].default_value = rough
    return m

# ───────────────────────── bmesh 工具（three 座標） ─────────────────────────
class Mesh:
    """在 three 座標裡一直加東西，最後變成一個物件（同一個材質）。可選頂點色。"""
    def __init__(self, name, material, color=None):
        self.bm = bmesh.new(); self.name = name; self.mat = material
        self.col = self.bm.loops.layers.float_color.new('col') if color is not None else None
        self.cur = color

    def _xf(self, M):
        return M

    def add_bm(self, src, M, color=None):
        """src＝另一個 bmesh（three 座標）；M＝4×4（three 座標）"""
        A = Matrix(((1, 0, 0, 0), (0, 0, -1, 0), (0, 1, 0, 0), (0, 0, 0, 1)))
        Mb = A @ M
        vmap = {}
        scol = src.loops.layers.float_color.get('col')
        for v in src.verts:
            vmap[v.index] = self.bm.verts.new(Mb @ v.co)
        c = srgb(color if color is not None else self.cur) if self.col is not None and (color is not None or scol is None) else None
        for f in src.faces:
            try:
                nf = self.bm.faces.new([vmap[v.index] for v in f.verts]); nf.smooth = f.smooth
            except ValueError:
                continue
            if self.col is not None:
                if c is not None:
                    for l in nf.loops: l[self.col] = (*c, 1)
                else:
                    for l, sl in zip(nf.loops, f.loops): l[self.col] = sl[scol]

    def box(self, size, pos, rot=(0, 0, 0), color=None):
        b = bmesh.new(); bmesh.ops.create_cube(b, size=1.0)
        bmesh.ops.scale(b, vec=Vector(size), verts=b.verts); b.verts.index_update()
        self.add_bm(b, mat4(pos, rot), color); b.free(); return self

    def cyl(self, r1, r2, h, pos, rot=(0, 0, 0), seg=16, color=None, caps=True, smooth=True):
        b = bmesh.new(); bmesh.ops.create_cone(b, cap_ends=caps, segments=seg, radius1=r1, radius2=r2, depth=h)
        # create_cone 沿 z；three 的 y 是高度 → 繞 x 轉 -90°
        bmesh.ops.rotate(b, verts=b.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(-math.pi / 2, 3, 'X'))
        for f in b.faces: f.smooth = smooth and len(f.verts) == 4
        b.verts.index_update(); self.add_bm(b, mat4(pos, rot), color); b.free(); return self

    def sphere(self, r, pos, scale=(1, 1, 1), seg=12, rings=8, color=None, rot=(0, 0, 0)):
        b = bmesh.new(); bmesh.ops.create_uvsphere(b, u_segments=seg, v_segments=rings, radius=r)
        bmesh.ops.scale(b, vec=Vector((scale[0], scale[2], scale[1])), verts=b.verts)
        bmesh.ops.rotate(b, verts=b.verts, cent=(0, 0, 0), matrix=Matrix.Rotation(-math.pi / 2, 3, 'X'))
        for f in b.faces: f.smooth = True
        b.verts.index_update(); self.add_bm(b, mat4(pos, rot), color); b.free(); return self

    def lathe(self, prof, pos, seg=24, rot=(0, 0, 0), color=None, scale=1.0):
        b = bmesh.new(); rings = []
        for (r, y) in prof:
            rings.append([b.verts.new((r * scale * math.cos(i / seg * TAU), y * scale, r * scale * math.sin(i / seg * TAU))) for i in range(seg)])
        for j in range(len(rings) - 1):
            for i in range(seg):
                try:
                    f = b.faces.new((rings[j][i], rings[j + 1][i], rings[j + 1][(i + 1) % seg], rings[j][(i + 1) % seg])); f.smooth = True
                except ValueError: pass
        bmesh.ops.remove_doubles(b, verts=b.verts, dist=1e-6)
        b.verts.index_update(); self.add_bm(b, mat4(pos, rot), color); b.free(); return self

    def sweep(self, prof, path, closed=False, color=None, smooth=True):
        """prof＝[(u, v)]：u＝路徑左手邊（從上往下看，沿路徑前進時的左邊）、v＝上；path＝three 座標"""
        b = bmesh.new(); P = [Vector(p) for p in path]; n = len(P); rings = []
        up = Vector((0, 1, 0))
        for i in range(n):
            if closed: d0 = (P[i] - P[i - 1]).normalized(); d1 = (P[(i + 1) % n] - P[i]).normalized()
            else:
                d0 = (P[i] - P[i - 1]).normalized() if i > 0 else (P[1] - P[0]).normalized()
                d1 = (P[i + 1] - P[i]).normalized() if i < n - 1 else d0
            t = d0 + d1; t = t.normalized() if t.length > 1e-6 else d1
            vert = abs(t.dot(up)) > 0.9
            side = (up.cross(t)).normalized() if not vert else Vector((1, 0, 0))   # three：up × t ＝ 左手邊
            vup = up if not vert else t.cross(side).normalized()
            k = 1.0
            if not vert and (d0 - d1).length > 1e-6:
                s1 = up.cross(d1).normalized(); k = 1.0 / max(0.3, s1.dot(side))
            rings.append([b.verts.new(P[i] + side * (u * k) + vup * v) for (u, v) in prof])
        m = len(prof)
        for i in range(n if closed else n - 1):
            r0, r1 = rings[i], rings[(i + 1) % n]
            for j in range(m - 1):
                try:
                    f = b.faces.new((r0[j], r1[j], r1[j + 1], r0[j + 1])); f.smooth = smooth
                except ValueError: pass
        b.verts.index_update(); self.add_bm(b, Matrix.Identity(4), color); b.free(); return self

    def prism(self, pts, depth, pos, rot=(0, 0, 0), color=None):
        """pts＝(x, y) 平面多邊形，往 +z 擠出 depth"""
        b = bmesh.new()
        vs = [b.verts.new((x, y, 0)) for (x, y) in pts]; f = b.faces.new(vs)
        r = bmesh.ops.extrude_face_region(b, geom=[f]); vv = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
        bmesh.ops.translate(b, vec=Vector((0, 0, depth)), verts=vv)
        bmesh.ops.recalc_face_normals(b, faces=b.faces)
        b.verts.index_update(); self.add_bm(b, mat4(pos, rot), color); b.free(); return self

    def quad(self, w, h, pos, rot=(0, 0, 0), color=None):
        b = bmesh.new(); vs = [b.verts.new((x * w / 2, y * h / 2, 0)) for (x, y) in ((-1, -1), (1, -1), (1, 1), (-1, 1))]; b.faces.new(vs)
        b.verts.index_update(); self.add_bm(b, mat4(pos, rot), color); b.free(); return self

    def done(self, bevel=0.0, smooth_angle=35, tw=None, coll=None):
        bmesh.ops.recalc_face_normals(self.bm, faces=self.bm.faces)
        me = bpy.data.meshes.new(self.name); self.bm.to_mesh(me); self.bm.free()
        try: me.set_sharp_from_angle(angle=math.radians(smooth_angle))
        except Exception: pass
        me.materials.append(self.mat)
        ob = bpy.data.objects.new(self.name, me); link(ob, coll); ob['noexport'] = 0; ob['kit'] = 1
        if tw is not None: ob['tw'] = tw
        if bevel:
            md = ob.modifiers.new('bv', 'BEVEL'); md.width = bevel; md.segments = 1; md.limit_method = 'ANGLE'; md.angle_limit = math.radians(50); md.use_clamp_overlap = True
        return ob

def mat4(pos, rot=(0, 0, 0)):
    """three 座標的 4×4：先 XYZ 歐拉旋轉再平移（rot 可以只給 ry 一個數）"""
    if isinstance(rot, (int, float)): rot = (0, rot, 0)
    R = Euler(rot, 'XYZ').to_matrix().to_4x4()
    return Matrix.Translation(Vector(pos)) @ R

def wall(d, side, s, y=0.0, z=0.0):
    """牆面本地座標 → (three 位置, ry)；d＝房間 {W, D}，ox 已經移到 0"""
    W2, D2 = d['W'] / 2, d['D'] / 2
    # 跟 JS 的 onWall 一樣：沿牆位置 s 不轉（左右牆 s＝z、前後牆 s＝x），y、z 是牆面座標
    if side == 'back': return (s, y, -D2 + z), 0.0
    if side == 'front': return (s, y, D2 - z), math.pi
    if side == 'left': return (-W2 + z, y, s), math.pi / 2
    return (W2 - z, y, s), -math.pi / 2

def on_wall(d, side, s, y, z):
    p, ry = wall(d, side, s, y, z); return p, ry

def local(M_parent_pos, ry, p):
    """牆面本地點 → three 世界點"""
    c, s = math.cos(ry), math.sin(ry)
    return (M_parent_pos[0] + p[0] * c + p[2] * s, M_parent_pos[1] + p[1], M_parent_pos[2] - p[0] * s + p[2] * c)

def room_loop(d, y, inset=0.0):
    """沿四面牆內側一圈（逆時針：後牆 → 右牆 → 前牆 → 左牆）"""
    W2, D2 = d['W'] / 2 - inset, d['D'] / 2 - inset
    return [(-W2, y, -D2), (-W2, y, D2), (W2, y, D2), (W2, y, -D2)]   # 這個方向走，掃掠剖面的 u（左手邊）朝房間內

# ───────────────────────── 常用造型 ─────────────────────────
CROWN = [(0.0, -0.24), (0.012, -0.235), (0.02, -0.2), (0.04, -0.17), (0.05, -0.15), (0.07, -0.12), (0.1, -0.07), (0.12, -0.05), (0.13, -0.02), (0.16, -0.01), (0.17, 0.0)]
BASE = [(0.0, 0.16), (0.008, 0.16), (0.012, 0.15), (0.016, 0.13), (0.02, 0.12), (0.02, 0.02), (0.026, 0.01), (0.026, 0.0)]
RAIL = [(0.0, -0.04), (0.012, -0.035), (0.02, -0.02), (0.022, 0.0), (0.02, 0.02), (0.01, 0.035), (0.0, 0.04)]

def trims(d, mat_crown, mat_base=None, H=None, wain=None, mat_rail=None, crown=True, base=True, inset=0.0, cs=1.0, bs=1.0, base_inset=0.0):
    """線腳：天花板的冠頂線（cs 縮放）、踢腳板、護牆板頂的腰線"""
    H = H or d['H']; obs = []
    if crown:
        m = Mesh('crown', mat_crown); m.sweep([(u * cs, v * cs) for (u, v) in CROWN], room_loop(d, H, inset), closed=True); obs.append(m.done(tw=0.6))
    if base and mat_base is not None:
        m = Mesh('base', mat_base); m.sweep([(u * bs, v * bs) for (u, v) in BASE], room_loop(d, 0.0, base_inset), closed=True); obs.append(m.done(tw=0.8))
    if wain:
        m = Mesh('rail', mat_rail or mat_base); m.sweep(RAIL, room_loop(d, wain, inset), closed=True); obs.append(m.done(tw=0.9))
    return obs

PANEL = [(0.0, 0.0), (0.006, 0.006), (0.012, 0.014), (0.02, 0.02), (0.03, 0.018), (0.036, 0.008), (0.04, 0.0)]

def frame_rect(m, center, ry, w, h, prof=PANEL, z=0.0, color=None):
    """牆上的矩形線腳框：center＝框中心（three，牆面上）、ry＝牆的朝向；prof＝[(u 往框內, v 離牆)]，四角斜接"""
    b = bmesh.new(); rings = []
    for (sx, sy) in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
        rings.append([b.verts.new((sx * (w / 2 - u), sy * (h / 2 - u), z + v)) for (u, v) in prof])
    for i in range(4):
        r0, r1 = rings[i], rings[(i + 1) % 4]
        for j in range(len(prof) - 1):
            try: b.faces.new((r0[j], r1[j], r1[j + 1], r0[j + 1]))
            except ValueError: pass
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    b.verts.index_update(); m.add_bm(b, mat4(center, (0, ry, 0)), color); b.free()
    return m

def wain_panels(d, mat, y0, y1, sides=('back', 'left', 'right', 'front'), spacing=0.9, skip=(), z=0.0, carve=None, margin=0.07):
    """護牆板上的凸框（每格一個方框線腳＋中間一個菱形雕飾）；skip＝[(side, s0, s1)] 不要做的地方（門、道具的位置）"""
    m = Mesh('wpanel', mat); cm = Mesh('wcarve', carve) if carve else None
    for side in sides:
        L = d['W'] if side in ('back', 'front') else d['D']
        n = max(1, int(round((L - 0.3) / spacing))); w = (L - 0.3) / n
        for i in range(n):
            s0 = -L / 2 + 0.15 + i * w; s1 = s0 + w
            if any(sd == side and not (s1 < a or s0 > b) for (sd, a, b) in skip): continue
            pw, ph = w - margin * 2, (y1 - y0)
            if pw < 0.2 or ph < 0.15: continue
            c, ry = wall(d, side, (s0 + s1) / 2, (y0 + y1) / 2, z)
            frame_rect(m, c, ry, pw, ph)
            if cm is not None and pw > 0.35 and ph > 0.3:
                q = min(pw, ph) * 0.22
                cm.prism([(0, -q), (q * 1.4, 0), (0, q), (-q * 1.4, 0)], 0.012, c, (0, ry, 0))
                cm.prism([(0, -q * 0.55), (q * 0.8, 0), (0, q * 0.55), (-q * 0.8, 0)], 0.022, c, (0, ry, 0))
    obs = [m.done(tw=0.9)]
    if cm is not None and cm.bm.verts: obs.append(cm.done(tw=0.9))
    elif cm is not None: cm.bm.free()
    return obs

def picture(d, side, s, y, w, h, frame_mat, art_mat, z=0.0, t=0.07):
    """畫框（線腳框＋外框）＋畫面；回傳 [框, 畫]"""
    c, ry = wall(d, side, s, y, z)
    m = Mesh('frame', frame_mat)
    prof = [(0.0, 0.0), (0.0, 0.03), (t * 0.25, 0.045), (t * 0.55, 0.05), (t * 0.8, 0.035), (t, 0.02), (t, 0.012)]
    frame_rect(m, c, ry, w + t * 2, h + t * 2, prof)
    ob = m.done(tw=1.2)
    obs = [ob]
    if art_mat is not None:
        a = Mesh('art', art_mat); a.quad(w + 0.01, h + 0.01, local(c, ry, (0, 0, 0.013)), (0, ry, 0)); obs.append(a.done(tw=1.3))
    return obs

def fluted(m, R, y0, y1, pos, flutes=16, depth=0.02, seg=96, color=None):
    """有凹槽的柱身"""
    b = bmesh.new(); rings = []
    ny = 2
    for j in range(ny):
        y = y0 + (y1 - y0) * j / (ny - 1); row = []
        for i in range(seg):
            a = i / seg * TAU; f = max(0.0, math.cos(a * flutes)) ** 0.6
            r = R - depth * f
            row.append(b.verts.new((r * math.cos(a), y, r * math.sin(a))))
        rings.append(row)
    for i in range(seg):
        f = b.faces.new((rings[0][i], rings[1][i], rings[1][(i + 1) % seg], rings[0][(i + 1) % seg])); f.smooth = True
    bmesh.ops.recalc_face_normals(b, faces=b.faces)
    b.verts.index_update(); m.add_bm(b, mat4(pos), color); b.free()
    return m

def cull(objs, keys, lo, hi):
    """刪掉擷取物件裡、中心點在 three 座標盒子 lo～hi 內的面（換成 Blender 建的東西）；keys＝None 表示全部材質"""
    blo, bhi = Vector((lo[0], -hi[2], lo[1])), Vector((hi[0], -lo[2], hi[1]))
    n = 0
    for it in objs:
        ob = it[1] if isinstance(it, tuple) else it
        if keys is not None and ob.get('key') not in keys: continue
        bm = bmesh.new(); bm.from_mesh(ob.data); M = ob.matrix_world
        dead = [f for f in bm.faces if all(blo[k] <= (M @ f.calc_center_median())[k] <= bhi[k] for k in range(3))]
        if dead:
            n += len(dead); bmesh.ops.delete(bm, geom=dead, context='FACES'); bm.to_mesh(ob.data)
        bm.free()
    return n

def sconce(pos_three, ry, brass, glow, light=True, power=12.0, color='#ffcf8a'):
    """壁燈：底座、彎臂、燈罩（自發光）＋一盞點光"""
    m = Mesh('sconce', brass)
    m.box((0.1, 0.22, 0.02), local(pos_three, ry, (0, 0, 0.01)), (0, ry, 0))
    m.cyl(0.035, 0.035, 0.03, local(pos_three, ry, (0, 0.0, 0.03)), (math.pi / 2, ry, 0), seg=12)
    m.sweep([(0.008 * math.cos(a), 0.008 * math.sin(a)) for a in [i / 6 * TAU for i in range(7)]],
            [local(pos_three, ry, (0, -0.02, 0.03)), local(pos_three, ry, (0, -0.04, 0.1)), local(pos_three, ry, (0, 0.0, 0.17)), local(pos_three, ry, (0, 0.08, 0.2))])
    m.cyl(0.03, 0.025, 0.04, local(pos_three, ry, (0, 0.09, 0.2)), (0, 0, 0), seg=12)
    ob = m.done(tw=1.1)
    g = Mesh('sconce_glow', glow); g.lathe([(0.0, 0.0), (0.045, 0.0), (0.075, 0.06), (0.07, 0.16), (0.0, 0.17)], local(pos_three, ry, (0, 0.1, 0.2)), seg=16); go = g.done(tw=0.8)
    if light: mbl.point_light(local(pos_three, ry, (0, 0.2, 0.22)), color, power=power, radius=0.06)
    return ob, go

def crystal_chandelier(center, r, brass, crystal, glow, tiers=2, arms=8, H=None, power=60.0, color='#ffd9a0', s=1.0):
    """水晶吊燈：中軸、兩層燈臂、蠟燭燈泡、垂下來的水晶串。tiers＝層數，或 [(半徑, 高度差, 燈數, 起始角)]"""
    cx, cy, cz = center
    m = Mesh('chand', brass); cm = Mesh('chand_c', crystal); gm = Mesh('chand_g', glow)
    if H: m.cyl(0.012, 0.012, H - cy, (cx, cy + (H - cy) / 2, cz), seg=8)
    m.lathe([(0.0, -0.25), (0.05, -0.22), (0.07, -0.12), (0.04, 0.0), (0.06, 0.1), (0.03, 0.25), (0.0, 0.28)], (cx, cy, cz), seg=16, scale=s)
    spec = tiers if isinstance(tiers, (list, tuple)) else [(r * (1 - t * 0.42), -0.05 + t * 0.32, arms - t * 2, t * 0.3) for t in range(tiers)]
    for t, (rr, dy, n, a0) in enumerate(spec):
        yy = cy + dy
        m.sweep([(0.012 * math.cos(a), 0.012 * math.sin(a)) for a in [i / 6 * TAU for i in range(7)]],
                [(cx + rr * math.cos(i / 48 * TAU), yy, cz + rr * math.sin(i / 48 * TAU)) for i in range(48)], closed=True)
        for i in range(n):
            a = i / n * TAU + a0; px, pz = cx + rr * math.cos(a), cz + rr * math.sin(a)
            m.sweep([(0.008 * math.cos(b), 0.008 * math.sin(b)) for b in [k / 6 * TAU for k in range(7)]],
                    [(cx + 0.05 * math.cos(a), yy - 0.08, cz + 0.05 * math.sin(a)), (cx + rr * 0.6 * math.cos(a), yy - 0.12, cz + rr * 0.6 * math.sin(a)), (px, yy - 0.02, pz)])
            m.lathe([(0.0, 0.0), (0.035, 0.0), (0.04, 0.02), (0.02, 0.03), (0.016, 0.05), (0.0, 0.05)], (px, yy, pz), seg=10)
            gm.cyl(0.011, 0.011, 0.08, (px, yy + 0.09, pz), seg=8); gm.sphere(0.016, (px, yy + 0.145, pz), scale=(1, 1.6, 1), seg=8, rings=6)
            # 水晶串（幾顆小八面體）
            for k in range(3 if t == 0 else 2):
                cm.sphere(0.012 - k * 0.002, (px, yy - 0.06 - k * 0.04, pz), scale=(1, 1.6, 1), seg=4, rings=2)
        # 層與層之間的水晶垂簾
        for i in range(n * 2):
            a = i / (n * 2) * TAU + 0.1; px, pz = cx + rr * 0.86 * math.cos(a), cz + rr * 0.86 * math.sin(a)
            for k in range(4): cm.sphere(0.009, (px, yy - 0.1 - k * 0.035, pz), scale=(1, 1.5, 1), seg=4, rings=2)
    obs = [m.done(tw=1.0), cm.done(tw=0.7), gm.done(tw=0.5)]
    mbl.point_light((cx, cy + 0.1, cz), color, power=power, radius=r * 0.6)
    return obs

def books_row(m, x0, x1, y, z, depth, rnd, palette, hmin=0.18, hmax=0.3, lean=True):
    """一排書（沿 x），m＝頂點色 Mesh；局部座標由呼叫端換算"""
    x = x0
    while x < x1 - 0.03:
        w = 0.022 + rnd.random() * 0.035; h = hmin + rnd.random() * (hmax - hmin)
        if rnd.random() < 0.06 and x + h < x1:   # 平放的一疊
            for k in range(2 + int(rnd.random() * 3)):
                m.box((h, 0.03, depth * 0.9), (x + h / 2, y + 0.015 + k * 0.032, z), color=rnd.choice(palette))
            x += h + 0.01; continue
        c = rnd.choice(palette)
        rz = (rnd.random() - 0.5) * 0.12 if lean and rnd.random() < 0.15 else 0
        m.box((w, h, depth * (0.8 + rnd.random() * 0.2)), (x + w / 2, y + h / 2, z), rot=(0, 0, rz), color=c)
        if rnd.random() < 0.5: m.box((w * 1.02, 0.012, depth * 0.82), (x + w / 2, y + h * 0.82, z + 0.004), color='#d9b26a')   # 書背的金線
        x += w + 0.002
    return m

BOOKS = ['#5a1222', '#1f2f4a', '#2a4a35', '#6a4a22', '#3a1a3a', '#d8c9a8', '#7a2a1a', '#2a2a30', '#8a6a3a', '#40202a']

def bookcase(pos, ry, w, h, d_, wood_m, rnd, shelves=5, books=BOOKS, crown=True):
    """書櫃：側板、背板、層板、頂冠、底座＋一排排的書（另一個頂點色物件）"""
    m = Mesh('bookcase', wood_m)
    L = lambda p: local(pos, ry, p)
    m.box((w, h, 0.02), L((0, h / 2, 0.01)), (0, ry, 0))
    for sx in (-1, 1): m.box((0.04, h, d_), L((sx * (w / 2 - 0.02), h / 2, d_ / 2)), (0, ry, 0))
    m.box((w, 0.1, d_ + 0.02), L((0, 0.05, d_ / 2 + 0.01)), (0, ry, 0))
    if crown:
        m.box((w + 0.08, 0.05, d_ + 0.06), L((0, h + 0.025, d_ / 2 + 0.02)), (0, ry, 0))
        m.box((w + 0.12, 0.03, d_ + 0.09), L((0, h + 0.065, d_ / 2 + 0.03)), (0, ry, 0))
    bm = Mesh('books', vcol('books', 0.7), color='#5a1222')
    for i in range(shelves):
        y = 0.1 + i * (h - 0.12) / shelves
        m.box((w - 0.08, 0.025, d_ - 0.02), L((0, y + 0.0125, d_ / 2)), (0, ry, 0))
        sub = Mesh('tmp', None, color='#000000')
        books_row(sub, -w / 2 + 0.05, w / 2 - 0.05, y + 0.025, d_ / 2 + 0.01, d_ - 0.06, rnd, books, 0.17, min(0.32, (h - 0.12) / shelves - 0.05))
        sub.bm.verts.ensure_lookup_table()
        # 換到世界：繞 y 轉 ry 再平移
        bm.add_bm(_bm_three(sub), mat4(pos, (0, ry, 0)))
        sub.bm.free()
    return m.done(bevel=0.006, tw=1.0), bm.done(tw=1.1)

def _bm_three(mesh):
    """Mesh 物件內部是 Blender 座標；換回 three 座標的 bmesh（給 add_bm 再套矩陣）"""
    b = mesh.bm.copy()
    A = Matrix(((1, 0, 0, 0), (0, 0, 1, 0), (0, -1, 0, 0), (0, 0, 0, 1)))
    bmesh.ops.transform(b, matrix=A, verts=b.verts)
    b.verts.index_update()
    return b

def plant(pos, pot_m, leaf_m, rnd, s=1.0, kind='palm'):
    """盆栽：車削的花盆＋彎曲的葉片（每片是一條細長的面）"""
    x, y, z = pos
    p = Mesh('pot', pot_m); p.lathe([(0.0, 0.0), (0.12 * s, 0.0), (0.14 * s, 0.03 * s), (0.17 * s, 0.3 * s), (0.19 * s, 0.33 * s), (0.17 * s, 0.34 * s), (0.0, 0.32 * s)], (x, y, z), seg=20)
    po = p.done(tw=1.0)
    l = Mesh('leaves', leaf_m, color='#2d5a32')
    n = 14 if kind == 'palm' else 22
    for i in range(n):
        a = i / n * TAU + rnd.random() * 0.4; L_ = (0.45 + rnd.random() * 0.35) * s; tilt = 0.5 + rnd.random() * 0.7
        pts = []; wid = 0.05 * s if kind == 'palm' else 0.035 * s
        b = bmesh.new(); prev = None
        for k in range(7):
            t = k / 6; r = L_ * t * math.sin(tilt); h = L_ * t * math.cos(tilt) - (L_ * 0.35 * t * t)
            ww = wid * math.sin(math.pi * min(1, t * 1.1 + 0.05))
            cx, cz = math.cos(a) * r, math.sin(a) * r
            px, pz = -math.sin(a) * ww, math.cos(a) * ww
            v1 = b.verts.new((cx + px, 0.32 * s + h, cz + pz)); v2 = b.verts.new((cx - px, 0.32 * s + h + 0.01, cz - pz))
            if prev:
                try: b.faces.new((prev[0], prev[1], v2, v1))
                except ValueError: pass
            prev = (v1, v2)
        b.verts.index_update()
        l.add_bm(b, mat4((x, y, z)), color=rnd.choice(['#2d5a32', '#3d6e3a', '#244a2a', '#4a7a40'])); b.free()
    lo = l.done(tw=0.9)
    return po, lo

def curtain(pos, ry, w, h, mat, folds=7, depth=0.08, tie=True):
    """有皺褶的落地窗簾（一片），中段可以束起來"""
    m = Mesh('curtain', mat)
    b = bmesh.new(); nx, ny = folds * 6, 10; grid = []
    for j in range(ny + 1):
        row = []; t = j / ny; y = h * t
        pinch = 1.0 - (0.45 * math.exp(-((t - 0.35) / 0.08) ** 2) if tie else 0)
        for i in range(nx + 1):
            u = i / nx; x = (u - 0.5) * w * pinch
            zz = math.sin(u * folds * TAU) * depth * (0.6 + 0.4 * t) + depth
            row.append(b.verts.new((x, y, zz)))
        grid.append(row)
    for j in range(ny):
        for i in range(nx):
            f = b.faces.new((grid[j][i], grid[j][i + 1], grid[j + 1][i + 1], grid[j + 1][i])); f.smooth = True
    b.verts.index_update(); m.add_bm(b, mat4(pos, (0, ry, 0))); b.free()
    return m.done(tw=0.8)

def rug(pos, w, d_, mat, ry=0.0, fringe_mat=None):
    """地毯：有厚度、邊緣倒角＋兩端流蘇"""
    m = Mesh('rug', mat); m.box((w, 0.012, d_), (pos[0], pos[1] + 0.006, pos[2]), (0, ry, 0)); o = m.done(bevel=0.004, tw=1.2)
    obs = [o]
    if fringe_mat:
        f = Mesh('fringe', fringe_mat)
        for sz in (-1, 1):
            for i in range(int(w / 0.03)):
                x = -w / 2 + 0.015 + i * 0.03
                p = local(pos, ry, (x, 0.003, sz * (d_ / 2 + 0.03)))
                f.box((0.008, 0.004, 0.06), p, (0, ry, 0))
        obs.append(f.done(tw=0.6))
    return obs

def drape_swag(p0, p1, y, sag, mat, depth=0.1, n=24):
    """兩點之間垂下來的布幔（帷幕上緣）"""
    m = Mesh('swag', mat); P0, P1 = Vector(p0), Vector(p1)
    path = []
    for i in range(n + 1):
        t = i / n; p = P0.lerp(P1, t); path.append((p.x, y - sag * math.sin(math.pi * t), p.z))
    prof = [(0.0, 0.0), (depth * 0.6, -0.08), (depth, -0.2), (depth * 0.7, -0.3), (0.0, -0.34)]
    m.sweep(prof, path)
    return m.done(tw=0.9)
