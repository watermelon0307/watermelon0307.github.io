# -*- coding: utf-8 -*-
"""迷霧劇場 3D 場景的 Blender 管線（共用函式庫）。

流程：capture.mjs 擷取程式化場景的版面 → 這裡匯入成 Blender 物件（倒角、上材質）→ 各場景腳本加上 Blender 建的細節
     → 自動燈光（燈泡、燭火、窗）＋場景燈 → 展開光照貼圖（依重要性分配解析度）→ Cycles 烘焙（漫射直接＋間接＋自發光）
     → 自己寫 GLB（只有位置、UV、索引；貼圖是 WebP）→ os/mystery/models/*.glb
用 bpy（PyPI：pip install bpy，Python 3.13）無頭執行，不需要開 Blender。所有模型、貼圖都是程式建／畫的。
"""
import bpy, bmesh, json, base64, os, math, struct, io, time, hashlib, random
import numpy as np
from mathutils import Vector, Matrix, Euler

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..'))
CACHE = os.path.join(HERE, '.cache')
TEXDIR = os.path.join(CACHE, 'tex')
OUTDIR = os.path.join(ROOT, 'os', 'mystery', 'models')
os.makedirs(TEXDIR, exist_ok=True)
os.makedirs(OUTDIR, exist_ok=True)

def log(*a):
    print('[mbl %6.1fs]' % (time.time() - T0), *a, flush=True)
T0 = time.time()

# ───────────────────────── 場景 ─────────────────────────
def reset(samples=96):
    bpy.ops.wm.read_factory_settings(use_empty=True)
    _mats.clear(); _imgs.clear()
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    sc.cycles.use_denoising = False
    sc.cycles.max_bounces = 6
    sc.cycles.diffuse_bounces = 4
    sc.cycles.glossy_bounces = 1
    sc.cycles.transmission_bounces = 2
    sc.cycles.transparent_max_bounces = 4
    sc.cycles.sample_clamp_indirect = 6.0
    sc.render.threads_mode = 'AUTO'
    w = bpy.data.worlds.new('world'); sc.world = w
    w.use_nodes = True
    bg = w.node_tree.nodes.get('Background')
    bg.inputs[0].default_value = (0, 0, 0, 1); bg.inputs[1].default_value = 0.0
    return sc

def world(color, strength, ground=None):
    """環境光：天（上半）到地（下半）的漸層（模仿 three 的 HemisphereLight）"""
    w = bpy.context.scene.world; N = w.node_tree.nodes; L = w.node_tree.links
    bg = N.get('Background')
    bg.inputs[1].default_value = strength
    if ground is None:
        bg.inputs[0].default_value = (*srgb(color), 1); return
    tc = N.new('ShaderNodeTexCoord'); sep = N.new('ShaderNodeSeparateXYZ'); L.new(tc.outputs['Generated'], sep.inputs[0])
    mr = N.new('ShaderNodeMapRange'); mr.inputs['From Min'].default_value = -1; mr.inputs['From Max'].default_value = 1
    L.new(sep.outputs[2], mr.inputs['Value'])
    mx = N.new('ShaderNodeMix'); mx.data_type = 'RGBA'; L.new(mr.outputs[0], mx.inputs[0])
    mx.inputs[6].default_value = (*srgb(ground), 1); mx.inputs[7].default_value = (*srgb(color), 1)
    L.new(mx.outputs[2], bg.inputs[0])

def see_through(m):
    """其他表面射出的陰影光線、漫射光線穿過它（天花板、地板）：模仿 three 的半球光（天光從上、地光從下都照得進來）"""
    N = m.node_tree.nodes; L = m.node_tree.links; out = N.get('Material Output')
    src = out.inputs[0].links[0].from_socket if out.inputs[0].links else None
    if src is None: return
    lp = N.new('ShaderNodeLightPath'); mx = N.new('ShaderNodeMath'); mx.operation = 'MAXIMUM'
    L.new(lp.outputs['Is Shadow Ray'], mx.inputs[0]); L.new(lp.outputs['Is Diffuse Ray'], mx.inputs[1])
    tr = N.new('ShaderNodeBsdfTransparent'); ms = N.new('ShaderNodeMixShader')
    L.new(mx.outputs[0], ms.inputs[0]); L.new(src, ms.inputs[1]); L.new(tr.outputs[0], ms.inputs[2])
    L.new(ms.outputs[0], out.inputs[0])

def sun(direction_three, strength, color='#ffffff', angle=0.2):
    """direction_three：光線行進方向（three 座標）"""
    ld = bpy.data.lights.new('sun', 'SUN'); ld.energy = strength; ld.color = srgb(color); ld.angle = angle
    ob = bpy.data.objects.new('sun', ld); link(ob); ob['noexport'] = 1
    d = Vector(t2b(direction_three)).normalized()
    ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    return ob

def srgb(hexs):
    """'#rrggbb' → 線性 RGB"""
    h = hexs.lstrip('#'); c = [int(h[i:i + 2], 16) / 255 for i in (0, 2, 4)]
    return tuple((x / 12.92 if x <= 0.04045 else ((x + 0.055) / 1.055) ** 2.4) for x in c)

def link(ob, coll=None):
    (coll or bpy.context.scene.collection).objects.link(ob); return ob

def coll(name):
    c = bpy.data.collections.get(name)
    if not c:
        c = bpy.data.collections.new(name); bpy.context.scene.collection.children.link(c)
    return c

# ───────────────────────── 擷取的版面 ─────────────────────────
def load_capture(name):
    with open(os.path.join(CACHE, name + '.json'), encoding='utf8') as f:
        return json.load(f)

def dec(b, dt):
    return np.frombuffer(base64.b64decode(b), dtype=dt)

_imgs = {}
def cap_image(scene, key, info):
    """把擷取的貼圖（data URL PNG）存檔並載入成 Blender image"""
    if not info or 'png' not in info:
        return None
    k = scene + ':' + key
    if k in _imgs:
        return _imgs[k]
    data = base64.b64decode(info['png'].split(',', 1)[1])
    fn = os.path.join(TEXDIR, hashlib.md5(data).hexdigest()[:16] + '.png')
    if not os.path.exists(fn):
        open(fn, 'wb').write(data)
    im = bpy.data.images.load(fn, check_existing=True)
    im.colorspace_settings.name = 'sRGB' if info.get('srgb', True) else 'Non-Color'
    _imgs[k] = im
    return im

T_KEYS = {'floor', 'wall', 'ceil', 'rug', 'runner', 'rugP'}
NOBEVEL = {'vc', 'glow', 'paper', 'gold', 'brass', 'fur', 'bulbA', 'bulbB', 'chrome', 'iron', 'velvet', 'velvetB', 'velvetG'}   # 小東西、圓的東西不倒角
DECIM = {'glow': 0.4, 'gold': 0.6, 'fur': 0.5}

# 材質：Principled（金屬度 0；烘焙只要漫射顏色），有貼圖就用擷取的 UV「tile」
_mats = {}
def cap_material(scene, key, mi, emissive_k=2.2):
    k = scene + ':' + key
    if k in _mats:
        return _mats[k]
    m = bpy.data.materials.new('k_' + key); m.use_nodes = True
    nt = m.node_tree; N = nt.nodes; L = nt.links
    bsdf = N.get('Principled BSDF')
    col = srgb(mi.get('color') or '#ffffff') if mi else (1, 1, 1)
    base = None
    if mi and isinstance(mi.get('map'), dict) and 'png' in mi['map']:
        im = cap_image(scene, key, mi['map'])
        uvn = N.new('ShaderNodeUVMap'); uvn.uv_map = 'tile'
        tx = N.new('ShaderNodeTexImage'); tx.image = im; tx.interpolation = 'Linear'
        L.new(uvn.outputs[0], tx.inputs[0])
        mul = N.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1
        L.new(tx.outputs[0], mul.inputs[6]); mul.inputs[7].default_value = (*col, 1)
        base = mul.outputs[2]
    if mi and mi.get('vc'):
        va = N.new('ShaderNodeVertexColor'); va.layer_name = 'col'
        if base is None:
            mul = N.new('ShaderNodeMix'); mul.data_type = 'RGBA'; mul.blend_type = 'MULTIPLY'; mul.inputs[0].default_value = 1
            L.new(va.outputs[0], mul.inputs[6]); mul.inputs[7].default_value = (*col, 1); base = mul.outputs[2]
        else:
            mul2 = N.new('ShaderNodeMix'); mul2.data_type = 'RGBA'; mul2.blend_type = 'MULTIPLY'; mul2.inputs[0].default_value = 1
            L.new(base, mul2.inputs[6]); L.new(va.outputs[0], mul2.inputs[7]); base = mul2.outputs[2]
    if base is not None:
        L.new(base, bsdf.inputs['Base Color'])
    else:
        bsdf.inputs['Base Color'].default_value = (*col, 1)
    rough = mi.get('rough') if mi and mi.get('rough') is not None else 0.7
    bsdf.inputs['Roughness'].default_value = max(0.35, rough)
    bsdf.inputs['Metallic'].default_value = 0.0
    # 金屬：漫射顏色壓暗一點（執行時再加環境反射）
    if mi and (mi.get('metal') or 0) > 0.5 and base is None:
        bsdf.inputs['Base Color'].default_value = tuple(min(1, c * 0.75) for c in col) + (1,)
    if mi and mi.get('basic') and not mi.get('transparent'):   # 自發光（燈泡、燭火）：沒有受光，直接發光
        out = N.get('Material Output'); em = N.new('ShaderNodeEmission')
        if base is not None: L.new(base, em.inputs[0])
        else: em.inputs[0].default_value = (*col, 1)
        em.inputs[1].default_value = emissive_k
        L.new(em.outputs[0], out.inputs[0])
        m['emit'] = 1
    elif mi and mi.get('emissive') and mi['emissive'] != '#000000' and (mi.get('ei') or 0) > 0.05:
        e = srgb(mi['emissive']); s = (mi.get('ei') or 1) * 0.6
        if mi.get('emap') == 'map' and base is not None:
            L.new(base, bsdf.inputs['Emission Color'])
        else:
            bsdf.inputs['Emission Color'].default_value = (*e, 1)
        bsdf.inputs['Emission Strength'].default_value = s
    if key in ('ceil', 'floor'): see_through(m)
    m['key'] = key
    m['metal'] = 1 if mi and (mi.get('metal') or 0) > 0.5 else 0
    _mats[k] = m
    return m

def mesh_from_tris(name, P, UV=None, C=None, ID=None, N=None):
    n = len(P) // 3; nt = n // 3
    Pt = P.reshape(-1, 3); Pb = np.stack([Pt[:, 0], -Pt[:, 2], Pt[:, 1]], 1)   # three（y 上）→ Blender（z 上）
    me = bpy.data.meshes.new(name)
    me.vertices.add(n); me.vertices.foreach_set('co', Pb.astype(np.float32).ravel())
    me.loops.add(n); me.loops.foreach_set('vertex_index', np.arange(n, dtype=np.int32))
    me.polygons.add(nt); me.polygons.foreach_set('loop_start', np.arange(0, n, 3, dtype=np.int32)); me.polygons.foreach_set('loop_total', np.full(nt, 3, dtype=np.int32))
    if UV is not None:
        uv = me.uv_layers.new(name='tile'); uv.data.foreach_set('uv', UV.astype(np.float32))
    if C is not None:
        ca = me.color_attributes.new('col', 'FLOAT_COLOR', 'CORNER')
        rgba = np.ones((n, 4), np.float32); rgba[:, :3] = C.reshape(-1, 3)
        ca.data.foreach_set('color', rgba.ravel())
    if ID is not None:
        at = me.attributes.new('pid', 'INT', 'FACE'); at.data.foreach_set('value', ID[::3].astype(np.int32))
    me.update(); me.validate(clean_customdata=False)
    return me

def import_batch(scene, batch, include_keep=False, include_dyn=(), coll_name=None, bevel=True, keys=None):
    """擷取的一個 batch → 每個材質一個物件。回傳 [(key, 物件, info)]。
       keep（程式保留的：半透明、會動的）與 dyn（桌椅門）預設不匯出，但可以匯進來當遮擋／光源（標 ob['noexport']）"""
    out = []
    c = coll(coll_name or batch['name'])
    for key, ent in batch['keys'].items():
        if keys and key not in keys:
            continue
        for part in ent['parts']:
            noexp = ent['keep'] or part['dyn']
            if ent['keep'] and not include_keep: continue
            if part['dyn'] and part['dyn'] not in (include_dyn or ()): continue
            P = dec(part['pos'], np.float32); UV = dec(part['uv'], np.float32)
            C = dec(part['col'], np.float32) if part['col'] else None; ID = dec(part['id'], np.uint32)
            me = mesh_from_tris(key + ('_dyn' if part['dyn'] else ''), P, UV, C, ID)
            ob = bpy.data.objects.new(me.name, me); link(ob, c)
            mat = cap_material(scene, key, ent['mat']); me.materials.append(mat)
            ob['key'] = key; ob['noexport'] = 1 if noexp else 0
            mi = ent['mat'] or {}
            if not noexp and key in T_KEYS and isinstance(mi.get('map'), dict) and 'png' in mi['map'] and not mi.get('vc'):
                ob['tiled'] = key   # 大面積、會重複的貼圖（地板、牆、地毯）：貼圖照原樣重複＋另外一張只有光照的貼圖
            weld_and_smooth(ob, bevel=bevel and not noexp and not (ent['mat'] or {}).get('basic') and key not in NOBEVEL)
            if key in DECIM and not noexp:   # 小燈泡、小球：烘完只是一顆亮點，面數減一半以上
                md = ob.modifiers.new('dec', 'DECIMATE'); md.ratio = DECIM[key]
            out.append((key, ob, ent))
    return out

def weld_and_smooth(ob, bevel=True, angle=38, width=0.006, min_piece=0.05, bevel_angle=60):
    """擷取的是不共用頂點的三角形：依件號焊回去、平滑（依角度）、方正的邊做倒角（標 bevel weight，之後套修改器）"""
    me = ob.data
    bm = bmesh.new(); bm.from_mesh(me)
    pid = bm.faces.layers.int.get('pid')
    # 依件號分開焊接（不同件不互焊）
    groups = {}
    for f in bm.faces:
        groups.setdefault(f[pid] if pid else 0, set()).update(f.verts)
    for g, vs in groups.items():
        bmesh.ops.remove_doubles(bm, verts=list(vs), dist=1e-4)
    bm.edges.ensure_lookup_table()
    if bevel:
        bw = bm.edges.layers.float.get('bevel_weight_edge') or bm.edges.layers.float.new('bevel_weight_edge')
        # 每一件的大小
        size = {}
        for f in bm.faces:
            g = f[pid] if pid else 0
            lo, hi = size.get(g, (Vector((1e9,) * 3), Vector((-1e9,) * 3)))
            for v in f.verts:
                lo = Vector(map(min, lo, v.co)); hi = Vector(map(max, hi, v.co))
            size[g] = (lo, hi)
        cosa = math.cos(math.radians(bevel_angle))
        for e in bm.edges:
            if len(e.link_faces) != 2: continue
            f1, f2 = e.link_faces
            if f1.normal.dot(f2.normal) > cosa: continue
            g = f1[pid] if pid else 0
            lo, hi = size[g]; d = hi - lo; mn = sorted([d.x, d.y, d.z])
            if mn[1] < min_piece: continue
            e[bw] = 1.0
    bm.to_mesh(me); bm.free()
    me.shade_smooth()
    try:
        me.set_sharp_from_angle(angle=math.radians(angle))
    except Exception:
        pass
    if bevel:
        md = ob.modifiers.new('bevel', 'BEVEL'); md.limit_method = 'WEIGHT'; md.width = width; md.segments = 1; md.use_clamp_overlap = True
        md.harden_normals = False

# ───────────────────────── 建模小工具（Blender 端的細節） ─────────────────────────
def mat(name, color, rough=0.6, emit=0.0, metal_flag=0, tex=None):
    """簡單的單色材質（或 tex(nodes, links, bsdf) 自己接節點）"""
    m = bpy.data.materials.get('b_' + name)
    if m: return m
    m = bpy.data.materials.new('b_' + name); m.use_nodes = True
    N = m.node_tree.nodes; L = m.node_tree.links; b = N.get('Principled BSDF')
    b.inputs['Base Color'].default_value = (*srgb(color), 1) if isinstance(color, str) else (*color, 1)
    b.inputs['Roughness'].default_value = rough; b.inputs['Metallic'].default_value = 0
    if emit:
        b.inputs['Emission Color'].default_value = b.inputs['Base Color'].default_value; b.inputs['Emission Strength'].default_value = emit
        m['emit'] = 1
    if tex: tex(N, L, b)
    m['metal'] = metal_flag; m['key'] = name
    return m

def obj_from_bm(name, bm, material, c=None, smooth_angle=None):
    me = bpy.data.meshes.new(name); bm.to_mesh(me); bm.free()
    if smooth_angle is not None:
        me.shade_smooth(); me.set_sharp_from_angle(angle=math.radians(smooth_angle))
    me.materials.append(material)
    ob = bpy.data.objects.new(name, me); link(ob, c); ob['noexport'] = 0
    return ob

def box(name, size, loc, material, rot=(0, 0, 0), c=None, bevel=0.0, seg=2):
    """size＝(x 寬, y 高, z 深)，loc＝three 座標（y 向上）"""
    bm = bmesh.new(); bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector((size[0], size[2], size[1])), verts=bm.verts)
    ob = obj_from_bm(name, bm, material, c)
    ob.location = t2b(loc)
    if any(rot): ob.rotation_euler = three_euler(rot)
    if bevel:
        md = ob.modifiers.new('bv', 'BEVEL'); md.width = bevel; md.segments = seg; md.use_clamp_overlap = True; md.limit_method = 'ANGLE'
    return ob

def t2b(p):
    """three（x, y 上, z 朝鏡頭）→ Blender（x, -z, y）"""
    return Vector((p[0], -p[2], p[1]))

def b2t(v):
    return (v[0], v[2], -v[1])

def three_euler(r):
    """three 的 XYZ 歐拉角（以 three 軸）→ Blender 物件的旋轉矩陣"""
    # three 軸到 Blender 軸的換算：R_b = A R_t A^-1，A = [[1,0,0],[0,0,-1],[0,1,0]]
    A = Matrix(((1, 0, 0), (0, 0, -1), (0, 1, 0)))
    Rt = Euler(r, 'XYZ').to_matrix()
    return (A @ Rt @ A.inverted()).to_euler('XYZ')

def place(ob, loc, ry=0.0, scale=None):
    """loc 是 three 座標；ry＝繞 three 的 Y 軸（＝Blender 的 Z 軸）"""
    ob.location = t2b(loc); ob.rotation_euler = Euler((0, 0, ry), 'XYZ')
    if scale is not None:
        ob.scale = (scale, scale, scale) if isinstance(scale, (int, float)) else (scale[0], scale[2], scale[1])
    return ob

def cyl(name, r_top, r_bot, h, loc, material, seg=24, c=None, rot=(0, 0, 0), caps=True):
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=caps, cap_tris=False, segments=seg, radius1=r_bot, radius2=r_top, depth=h)
    ob = obj_from_bm(name, bm, material, c, smooth_angle=40)
    ob.location = t2b(loc)
    if any(rot): ob.rotation_euler = three_euler(rot)
    return ob

def lathe(name, prof, material, seg=32, loc=(0, 0, 0), c=None, smooth=40):
    """prof＝[(半徑, 高度)…]（three 的 y 是高度），繞 Y 軸車削"""
    bm = bmesh.new()
    rings = []
    for (r, y) in prof:
        ring = []
        for i in range(seg):
            a = i / seg * math.tau
            ring.append(bm.verts.new((r * math.cos(a), r * math.sin(a), y)))
        rings.append(ring)
    for j in range(len(rings) - 1):
        for i in range(seg):
            a, b = rings[j][i], rings[j][(i + 1) % seg]; c2, d = rings[j + 1][(i + 1) % seg], rings[j + 1][i]
            try: bm.faces.new((a, b, c2, d))
            except ValueError: pass
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=1e-5)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bm(name, bm, material, c, smooth_angle=smooth)
    ob.location = t2b(loc)
    return ob

def sweep(name, profile, path, material, closed=False, c=None, smooth=50):
    """profile＝[(u, v)…] 剖面（u 朝路徑的左手邊水平向外、v 向上），沿 three 座標的折線 path 掃出（線腳、扶手、壁板邊條）"""
    bm = bmesh.new(); P = [Vector(t2b(p)) for p in path]; n = len(P)
    rings = []
    for i in range(n):
        if closed:
            d0 = (P[i] - P[i - 1]).normalized(); d1 = (P[(i + 1) % n] - P[i]).normalized()
        else:
            d0 = (P[i] - P[i - 1]).normalized() if i > 0 else (P[1] - P[0]).normalized()
            d1 = (P[i + 1] - P[i]).normalized() if i < n - 1 else d0
        t = (d0 + d1).normalized() if (d0 + d1).length > 1e-6 else d1
        up = Vector((0, 0, 1)); side = t.cross(up).normalized()
        # 轉角處延長（斜接）
        k = 1.0 / max(0.3, d1.cross(up).normalized().dot(side)) if (d0 - d1).length > 1e-6 else 1.0
        ring = [bm.verts.new(P[i] + side * (u * k) + up * v) for (u, v) in profile]
        rings.append(ring)
    m = len(profile)
    for i in range(n if closed else n - 1):
        r0, r1 = rings[i], rings[(i + 1) % n]
        for j in range(m - 1):
            try: bm.faces.new((r0[j], r0[j + 1], r1[j + 1], r1[j]))
            except ValueError: pass
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    return obj_from_bm(name, bm, material, c, smooth_angle=smooth)

def extrude_shape(name, pts, depth, material, c=None, bevel=0.0):
    """pts＝2D 多邊形（x, y），沿 Blender -Y（three +Z）擠出 depth；之後再 place"""
    bm = bmesh.new()
    vs = [bm.verts.new((x, 0, y)) for (x, y) in pts]
    f = bm.faces.new(vs)
    r = bmesh.ops.extrude_face_region(bm, geom=[f])
    vv = [e for e in r['geom'] if isinstance(e, bmesh.types.BMVert)]
    bmesh.ops.translate(bm, vec=Vector((0, -depth, 0)), verts=vv)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    ob = obj_from_bm(name, bm, material, c)
    if bevel:
        md = ob.modifiers.new('bv', 'BEVEL'); md.width = bevel; md.segments = 2; md.use_clamp_overlap = True; md.limit_method = 'ANGLE'
    return ob

def array_place(src, locs, rys=None):
    obs = []
    for i, l in enumerate(locs):
        o = src.copy(); o.data = src.data; bpy.context.scene.collection.objects.link(o) if not o.users_collection else None
        for cc in src.users_collection:
            if o.name not in cc.objects: cc.objects.link(o)
        place(o, l, (rys[i] if rys else 0))
        obs.append(o)
    return obs

def point_light(loc, color='#ffd9a0', power=20.0, radius=0.05, name='lamp'):
    ld = bpy.data.lights.new(name, 'POINT'); ld.energy = power; ld.color = srgb(color); ld.shadow_soft_size = radius
    ob = bpy.data.objects.new(name, ld); link(ob); ob.location = t2b(loc); ob['noexport'] = 1
    return ob

def area_light(loc, size, color='#ffffff', power=50.0, rot=(0, 0, 0), name='area', shape='RECTANGLE'):
    ld = bpy.data.lights.new(name, 'AREA'); ld.energy = power; ld.color = srgb(color); ld.shape = shape
    if isinstance(size, (tuple, list)): ld.size, ld.size_y = size[0], size[1]
    else: ld.size = size
    ob = bpy.data.objects.new(name, ld); link(ob); ob.location = t2b(loc); ob.rotation_euler = Euler(rot, 'XYZ'); ob['noexport'] = 1
    return ob

def spot_light(loc, target, color='#ffffff', power=100.0, angle=0.8, blend=0.5, radius=0.05, name='spot'):
    ld = bpy.data.lights.new(name, 'SPOT'); ld.energy = power; ld.color = srgb(color); ld.spot_size = angle; ld.spot_blend = blend; ld.shadow_soft_size = radius
    ob = bpy.data.objects.new(name, ld); link(ob); ob.location = t2b(loc)
    d = (t2b(target) - t2b(loc)); ob.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler(); ob['noexport'] = 1
    return ob

def auto_lights(objs, scale=1.0, max_lights=48, min_area=0.0004, cluster=0.45):
    """自發光的小東西（燈泡、燭火、燈罩）→ 每一群放一盞點光，顏色取平均，功率依發光面積"""
    pts = []
    for ob in objs:
        if not ob.data.materials or not ob.data.materials[0].get('emit'): continue
        me = ob.data; me.calc_loop_triangles()
        col = me.color_attributes.get('col')
        M = ob.matrix_world
        for t in me.loop_triangles:
            c = M @ t.center; a = t.area
            if col is not None:
                cc = col.data[t.loops[0]].color; rgb = (cc[0], cc[1], cc[2])
            else:
                b = ob.data.materials[0].node_tree.nodes.get('Principled BSDF'); rgb = tuple(b.inputs['Base Color'].default_value[:3]) if b else (1, 0.8, 0.6)
            pts.append((c, a, rgb))
    # 簡單的網格分群
    cl = {}
    for c, a, rgb in pts:
        k = (round(c.x / cluster), round(c.y / cluster), round(c.z / cluster))
        e = cl.setdefault(k, [Vector((0, 0, 0)), 0.0, Vector((0, 0, 0))])
        e[0] += c * a; e[1] += a; e[2] += Vector(rgb) * a
    items = sorted(cl.values(), key=lambda e: -e[1])[:max_lights]
    n = 0
    for p, a, rgb in items:
        if a < min_area: continue
        p = p / a; rgb = rgb / a
        ld = bpy.data.lights.new('auto', 'POINT'); ld.color = tuple(min(1, x / max(rgb) if max(rgb) > 0 else 1) for x in rgb)
        ld.energy = min(30.0, max(1.0, a * 900.0)) * scale; ld.shadow_soft_size = min(0.15, max(0.02, math.sqrt(a) * 0.6))
        ob = bpy.data.objects.new('auto', ld); link(ob); ob.location = p + Vector((0, 0, -0.02)); ob['noexport'] = 1
        n += 1
    log('auto lights', n)

# ───────────────────────── 光照貼圖：合併、展開、烘焙 ─────────────────────────
def apply_all_modifiers(objs):
    dg = bpy.context.evaluated_depsgraph_get()
    for ob in objs:
        if not ob.modifiers: continue
        ev = ob.evaluated_get(dg)
        me = bpy.data.meshes.new_from_object(ev, preserve_all_data_layers=True, depsgraph=dg)
        old = ob.data; ob.modifiers.clear(); ob.data = me
        if old.users == 0: bpy.data.meshes.remove(old)

def join(objs, name):
    """合併成一個物件（世界座標套進頂點）。每個面記下來源的貼圖權重 tw（×100）"""
    objs = [o for o in objs if o.type == 'MESH']
    apply_all_modifiers(objs)
    bpy.ops.object.select_all(action='DESELECT')
    for o in objs:
        # 共用資料的複本先變成獨立資料
        if o.data.users > 1: o.data = o.data.copy()
        w = int(round(o.get('tw', 1.0) * 100))
        at = o.data.attributes.get('tw') or o.data.attributes.new('tw', 'INT', 'FACE')
        at.data.foreach_set('value', np.full(len(o.data.polygons), w, np.int32))
        if not o.data.uv_layers.get('tile'): o.data.uv_layers.new(name='tile')
        o.select_set(True)
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.object.join()
    ob = bpy.context.view_layer.objects.active; ob.name = name
    bpy.ops.object.transform_apply(location=True, rotation=True, scale=True)
    return ob

def unwrap_atlas(ob, margin=0.0025, angle=62):
    me = ob.data
    uv = me.uv_layers.get('atlas') or me.uv_layers.new(name='atlas')
    me.uv_layers.active = uv
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    t = time.time()
    bpy.ops.uv.smart_project(angle_limit=math.radians(angle), island_margin=0.0, area_weight=0.0, correct_aspect=True, scale_to_bounds=False)
    bpy.ops.uv.average_islands_scale()
    bpy.ops.object.mode_set(mode='OBJECT')
    log('smart_project', round(time.time() - t, 1), 's', len(me.polygons), 'faces')
    weight_islands(ob)
    bpy.ops.object.mode_set(mode='EDIT'); bpy.ops.mesh.select_all(action='SELECT')
    t = time.time()
    bpy.ops.uv.pack_islands(rotate=True, scale=True, margin_method='FRACTION', margin=margin, shape_method='CONVEX')
    bpy.ops.object.mode_set(mode='OBJECT')
    log('pack', round(time.time() - t, 1), 's')

def weight_islands(ob):
    """每個 UV 島依面的 tw（重要性）縮放：靠近鏡頭、常看到的地方解析度高，天花板、牆背面低"""
    me = ob.data
    bm = bmesh.new(); bm.from_mesh(me)
    uvl = bm.loops.layers.uv['atlas']; tw = bm.faces.layers.int.get('tw')
    bm.faces.ensure_lookup_table()
    nf = len(bm.faces); par = list(range(nf))
    def find(i):
        while par[i] != i:
            par[i] = par[par[i]]; i = par[i]
        return i
    for e in bm.edges:
        lf = e.link_faces
        if len(lf) != 2: continue
        f1, f2 = lf
        ok = True
        for v in e.verts:
            u1 = next(l[uvl].uv for l in f1.loops if l.vert == v); u2 = next(l[uvl].uv for l in f2.loops if l.vert == v)
            if (u1 - u2).length > 1e-6: ok = False; break
        if ok:
            a, b = find(f1.index), find(f2.index)
            if a != b: par[a] = b
    isl = {}
    for f in bm.faces:
        isl.setdefault(find(f.index), []).append(f)
    for faces in isl.values():
        w = max(f[tw] for f in faces) / 100.0 if tw else 1.0
        if abs(w - 1) < 1e-3: continue
        s = math.sqrt(w)
        cx = cy = 0; n = 0
        for f in faces:
            for l in f.loops: cx += l[uvl].uv.x; cy += l[uvl].uv.y; n += 1
        cx /= n; cy /= n
        for f in faces:
            for l in f.loops:
                u = l[uvl].uv; l[uvl].uv = ((u.x - cx) * s + cx, (u.y - cy) * s + cy)
    bm.to_mesh(me); bm.free()
    log('islands', len(isl))

def bake(ob, size, samples=None, margin=6, light_only=False):
    sc = bpy.context.scene
    if samples: sc.cycles.samples = samples
    im = bpy.data.images.new(ob.name + '_lm', size, size, alpha=False, float_buffer=True)
    im.colorspace_settings.name = 'Linear Rec.709'
    for m in ob.data.materials:
        N = m.node_tree.nodes
        n = N.new('ShaderNodeTexImage'); n.image = im; n.name = 'bake_target'
        uvn = N.new('ShaderNodeUVMap'); uvn.uv_map = 'atlas'; m.node_tree.links.new(uvn.outputs[0], n.inputs[0])
        N.active = n
        for x in N: x.select = False
        n.select = True
    ob.data.uv_layers.active = ob.data.uv_layers['atlas']
    for uvx in ob.data.uv_layers: uvx.active_render = (uvx.name == 'tile')
    bpy.ops.object.select_all(action='DESELECT'); ob.select_set(True); bpy.context.view_layer.objects.active = ob
    b = sc.render.bake
    b.use_pass_direct = True; b.use_pass_indirect = True; b.use_pass_diffuse = True; b.use_pass_glossy = False; b.use_pass_transmission = False; b.use_pass_emit = True
    b.margin = margin; b.margin_type = 'EXTEND'; b.use_clear = True; b.target = 'IMAGE_TEXTURES'
    t = time.time()
    if light_only:   # 只有光照（不乘顏色）：給會重複的貼圖用
        b.use_pass_color = False
        bpy.ops.object.bake(type='DIFFUSE', pass_filter={'DIRECT', 'INDIRECT'}, margin=margin, use_clear=True)
    else:
        bpy.ops.object.bake(type='COMBINED', pass_filter={'DIRECT', 'INDIRECT', 'DIFFUSE', 'EMIT'}, margin=margin, use_clear=True)
    log('bake', ob.name, size, round(time.time() - t, 1), 's')
    for m in ob.data.materials:
        N = m.node_tree.nodes
        for n in [x for x in N if x.name.startswith('bake_target') or (x.type == 'UVMAP' and x.uv_map == 'atlas')]: N.remove(n)
    return im

def lm_to_png_bytes(im, k, fmt='WEBP', quality=82, denoise=True):
    """線性的烘焙結果 ×k → sRGB 8 位元（WebP）。回傳 bytes"""
    from PIL import Image, ImageFilter
    w, h = im.size
    px = np.empty(w * h * 4, np.float32); im.pixels.foreach_get(px)
    px = px.reshape(h, w, 4)[::-1, :, :3] * k
    if denoise:
        px = denoise_img(px)
    px = np.clip(px, 0, 1)
    s = np.where(px <= 0.0031308, px * 12.92, 1.055 * np.power(px, 1 / 2.4) - 0.055)
    img = Image.fromarray((np.clip(s, 0, 1) * 255 + 0.5).astype(np.uint8), 'RGB')
    bio = io.BytesIO()
    if fmt == 'WEBP': img.save(bio, 'WEBP', quality=quality, method=6)
    else: img.save(bio, 'JPEG', quality=quality, optimize=True, progressive=True)
    return bio.getvalue(), img

def denoise_img(px, sigma=0.85):
    """很輕的降噪：小半徑的高斯（烘焙時島的邊緣已經往外延伸 margin 像素，模糊不會把別的島的顏色帶進來）"""
    r = 2; x = np.arange(-r, r + 1); k = np.exp(-x * x / (2 * sigma * sigma)); k /= k.sum()
    out = px.copy()
    for ax in (0, 1):
        acc = np.zeros_like(out)
        for i, w in zip(x, k): acc += w * np.roll(out, i, axis=ax)
        out = acc
    return out

# ───────────────────────── GLB 輸出 ─────────────────────────
class GLB:
    def __init__(self):
        self.j = {'asset': {'version': '2.0', 'generator': 'mystery-blender (bpy %s)' % bpy.app.version_string}, 'scene': 0, 'scenes': [{'name': 'mystery', 'nodes': []}],
                  'nodes': [], 'meshes': [], 'accessors': [], 'bufferViews': [], 'buffers': [], 'materials': [], 'textures': [], 'images': [], 'samplers': [{'magFilter': 9729, 'minFilter': 9987, 'wrapS': 33071, 'wrapT': 33071}]}
        self.bin = bytearray()

    def view(self, data, target=None):
        while len(self.bin) % 4: self.bin.append(0)
        v = {'buffer': 0, 'byteOffset': len(self.bin), 'byteLength': len(data)}
        if target: v['target'] = target
        self.bin += data; self.j['bufferViews'].append(v); return len(self.j['bufferViews']) - 1

    def acc(self, arr, typ, ctype, normalized=False, target=34962, minmax=False):
        bv = self.view(arr.tobytes(), target)
        n = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4}[typ]
        a = {'bufferView': bv, 'componentType': ctype, 'count': int(arr.size // n), 'type': typ}
        if normalized: a['normalized'] = True
        if minmax:
            r = arr.reshape(-1, n); a['min'] = [float(x) for x in r.min(0)]; a['max'] = [float(x) for x in r.max(0)]
        self.j['accessors'].append(a); return len(self.j['accessors']) - 1

    def image(self, data, mime='image/webp', repeat=False):
        bv = self.view(data)
        if repeat and len(self.j['samplers']) < 2: self.j['samplers'].append({'magFilter': 9729, 'minFilter': 9987, 'wrapS': 10497, 'wrapT': 10497})
        self.j['images'].append({'bufferView': bv, 'mimeType': mime}); self.j['textures'].append({'source': len(self.j['images']) - 1, 'sampler': 1 if repeat else 0})
        return len(self.j['textures']) - 1

    def material(self, name, tex=None, color=(1, 1, 1, 1), extras=None, occlusion=None):
        m = {'name': name, 'pbrMetallicRoughness': {'baseColorFactor': list(color), 'metallicFactor': 0, 'roughnessFactor': 1}}
        if tex is not None: m['pbrMetallicRoughness']['baseColorTexture'] = {'index': tex}
        if occlusion is not None: m['occlusionTexture'] = {'index': occlusion, 'texCoord': 1}
        if extras: m['extras'] = extras
        self.j['materials'].append(m); return len(self.j['materials']) - 1

    def mesh(self, name, prims, quant=True):
        """prims＝[(pos float32 (n,3), uv float32 (n,2)|None, nrm|None, col|None, idx uint32, material)]
           quant：位置存成 int16（緊密排列），回傳 (mesh, translation, scale) 要放在節點上"""
        ps = []; tr = sc = None
        if quant:
            allP = np.concatenate([p[0] for p in prims]); lo = allP.min(0); hi = allP.max(0)
            sc = np.maximum((hi - lo) / 65534.0, 1e-7); tr = lo + 32767 * sc
        for pr in prims:
            (P, UV, NRM, COL, IDX, mi) = pr[:6]; UV2 = pr[6] if len(pr) > 6 else None
            if quant:
                q = np.clip(np.round((P - tr) / sc), -32767, 32767).astype(np.int16)
                at = {'POSITION': self.acc(q.ravel(), 'VEC3', 5122, minmax=True)}
            else:
                at = {'POSITION': self.acc(P.astype(np.float32).ravel(), 'VEC3', 5126, minmax=True)}
            if UV is not None and UV2 is not None:   # 會重複的貼圖：UV0 不在 0…1 之間（float），UV1 是光照貼圖
                at['TEXCOORD_0'] = self.acc(UV.astype(np.float32).ravel(), 'VEC2', 5126)
                q = np.clip(np.round(UV2 * 65535), 0, 65535).astype(np.uint16)
                at['TEXCOORD_1'] = self.acc(q.ravel(), 'VEC2', 5123, normalized=True)
            elif UV is not None:
                q = np.clip(np.round(UV * 65535), 0, 65535).astype(np.uint16)
                at['TEXCOORD_0'] = self.acc(q.ravel(), 'VEC2', 5123, normalized=True)
            if NRM is not None:
                q = np.clip(np.round(NRM * 127), -127, 127).astype(np.int8); q4 = np.zeros((len(q), 4), np.int8); q4[:, :3] = q
                bv = self.view(q4.tobytes(), 34962); self.j['bufferViews'][bv]['byteStride'] = 4
                self.j['accessors'].append({'bufferView': bv, 'componentType': 5120, 'normalized': True, 'count': int(len(q)), 'type': 'VEC3'}); at['NORMAL'] = len(self.j['accessors']) - 1
            if COL is not None:
                q = np.clip(np.round(COL * 255), 0, 255).astype(np.uint8); q4 = np.full((len(q), 4), 255, np.uint8); q4[:, :3] = q[:, :3]
                at['COLOR_0'] = self.acc(q4.ravel(), 'VEC4', 5121, normalized=True)
            it = IDX.astype(np.uint16) if IDX.max() < 65535 else IDX.astype(np.uint32)
            ia = self.acc(it, 'SCALAR', 5123 if it.dtype == np.uint16 else 5125, target=34963)
            ps.append({'attributes': at, 'indices': ia, 'material': mi, 'mode': 4})
        self.j['meshes'].append({'name': name, 'primitives': ps}); mi = len(self.j['meshes']) - 1
        if quant: return mi, [float(x) for x in tr], [float(x) for x in sc]
        return mi

    def node(self, name, mesh=None, children=None, extras=None, root=True, translation=None, scale=None):
        n = {'name': name}
        if scale is not None: n['scale'] = list(scale)
        if mesh is not None: n['mesh'] = mesh
        if children: n['children'] = children
        if extras: n['extras'] = extras
        if translation: n['translation'] = list(translation)
        self.j['nodes'].append(n); i = len(self.j['nodes']) - 1
        if root: self.j['scenes'][0]['nodes'].append(i)
        return i

    def write(self, path):
        while len(self.bin) % 4: self.bin.append(0)
        self.j['buffers'] = [{'byteLength': len(self.bin)}]
        for k in ['textures', 'images', 'samplers']:
            if not self.j[k]: del self.j[k]
        js = json.dumps(self.j, separators=(',', ':')).encode('utf8')
        while len(js) % 4: js += b' '
        out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(js) + 8 + len(self.bin)) + struct.pack('<II', len(js), 0x4E4F534A) + js + struct.pack('<II', len(self.bin), 0x004E4942) + bytes(self.bin)
        open(path, 'wb').write(out)
        return len(out)

def mesh_arrays(ob, uv_name='atlas', want_normals=False, by_material=True, flip_v=True, uv2_name=None):
    """物件 → 各材質群組的 (pos three 座標, uv, nrm, idx)。頂點依（位置、UV）去重"""
    me = ob.data; me.calc_loop_triangles()
    nl = len(me.loops)
    co = np.empty(len(me.vertices) * 3, np.float32); me.vertices.foreach_get('co', co); co = co.reshape(-1, 3)
    lv = np.empty(nl, np.int32); me.loops.foreach_get('vertex_index', lv)
    uv = np.zeros(nl * 2, np.float32)
    if uv_name and me.uv_layers.get(uv_name): me.uv_layers[uv_name].data.foreach_get('uv', uv)
    uv = uv.reshape(-1, 2)
    uv2 = None
    if uv2_name and me.uv_layers.get(uv2_name):
        uv2 = np.zeros(nl * 2, np.float32); me.uv_layers[uv2_name].data.foreach_get('uv', uv2); uv2 = uv2.reshape(-1, 2)
    nrm = None
    if want_normals:
        nrm = np.empty(nl * 3, np.float32); me.corner_normals.foreach_get('vector', nrm) if hasattr(me, 'corner_normals') else me.loops.foreach_get('normal', nrm); nrm = nrm.reshape(-1, 3)
    nt = len(me.loop_triangles)
    tl = np.empty(nt * 3, np.int32); me.loop_triangles.foreach_get('loops', tl); tl = tl.reshape(-1, 3)
    tm = np.empty(nt, np.int32); me.loop_triangles.foreach_get('material_index', tm)
    groups = {}
    for mi in (np.unique(tm) if by_material else [None]):
        sel = tl[tm == mi] if mi is not None else tl
        loops = sel.ravel()
        P = co[lv[loops]]; U = uv[loops]
        parts_ = [np.round(P * 2000), np.round(U * 65535)]
        if nrm is not None: parts_.append(np.round(nrm[loops] * 50))
        if uv2 is not None: parts_.append(np.round(uv2[loops] * 4096))
        keyarr = np.concatenate(parts_, 1)
        _, first, inv = np.unique(keyarr, axis=0, return_index=True, return_inverse=True)
        Pu = P[first]; Uu = U[first].copy()
        if flip_v: Uu[:, 1] = 1 - Uu[:, 1]
        Nu = None
        if nrm is not None:
            Nn = nrm[loops][first]; Nu = np.stack([Nn[:, 0], Nn[:, 2], -Nn[:, 1]], 1)
        Pt = np.stack([Pu[:, 0], Pu[:, 2], -Pu[:, 1]], 1)   # Blender → three
        if uv2 is not None:
            U2 = uv2[loops][first].copy(); U2[:, 1] = 1 - U2[:, 1]
            groups[mi] = (Pt, Uu, Nu, inv.astype(np.uint32).ravel(), U2)
        else:
            groups[mi] = (Pt, Uu, Nu, inv.astype(np.uint32).ravel())
    return groups


def chunk(P, I, extra=(), limit=65000):
    """頂點超過 65000 的拆成好幾段（索引用 uint16 比較小）。extra＝跟頂點對應的其他陣列（UV、法線…）"""
    if len(P) <= limit: return [(P, I) + tuple(extra)]
    out = []; tri = I.reshape(-1, 3); start = 0; n = len(tri)
    while start < n:
        # 二分找出這一段最多放幾個三角形
        lo, hi = start + 1, n
        while lo < hi:
            mid = (lo + hi + 1) // 2
            if len(np.unique(tri[start:mid])) <= limit: lo = mid
            else: hi = mid - 1
        sel = tri[start:lo]; u, inv = np.unique(sel, return_inverse=True)
        out.append((P[u], inv.astype(np.uint32).ravel()) + tuple(None if e is None else e[u] for e in extra))
        start = lo
    return out
