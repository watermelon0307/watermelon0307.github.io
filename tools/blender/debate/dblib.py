"""辯論社 3D 議事廳 · Blender 建模共用工具（bpy 5.x，無介面執行；從圓桌會議的 rtlib.py 抄來再加上辯論場要用的工具）

慣例
  單位公尺、Blender 的 Z 朝上（匯出時轉成 glTF 的 Y 朝上：three.x＝b.x、three.y＝b.z、three.z＝−b.y）。
  舞台在 +Y（遠處），評審席與觀眾在 −Y（鏡頭這一側）；正方在左（−X）、反方在右（+X）。
  材質只靠「名稱」：k_*＝共用道具（講台、桌椅），h_*＝場地建築，canvas_*＝網頁端畫的貼圖。
  網頁端 os/debate-3d.js 依場地把名稱換成 W3D.mat 的材質；這裡給的顏色只用來算預覽圖。
  會重複很多次的零件（座椅、窗格、柱子、書架、植物）只匯出一個「單元」放在原點，
  自訂屬性 inst＝'x,y,z,轉角(度)[,縮放];…'（Blender 座標）告訴網頁端要排在哪裡（InstancedMesh，一種材質一次繪製）。
  UV 一律用公尺當單位（1 UV＝1 公尺），引擎的程序貼圖用 repeat 調密度。
"""
import math
import os

import bpy
from mathutils import Vector

TAU = math.pi * 2


# ───────────────────────── 場景與材質 ─────────────────────────
def reset():
    bpy.ops.wm.read_factory_settings(use_empty=True)
    return bpy.context.scene


def _bsdf(m):
    if not m.node_tree:
        m.use_nodes = True
    for n in m.node_tree.nodes:
        if n.type == 'BSDF_PRINCIPLED':
            return n
    return None


def mat(name, color=(0.8, 0.8, 0.8), metallic=0.0, rough=0.5, emission=None, strength=1.0, alpha=1.0, transmission=0.0, ior=1.5, two_sided=False):
    """取得或建立材質。color 是 sRGB 的 0…1 或 '#rrggbb'。"""
    m = bpy.data.materials.get(name)
    if m:
        return m
    m = bpy.data.materials.new(name)
    b = _bsdf(m)
    c = srgb(color)
    b.inputs['Base Color'].default_value = (c[0], c[1], c[2], 1)
    b.inputs['Metallic'].default_value = metallic
    b.inputs['Roughness'].default_value = rough
    b.inputs['IOR'].default_value = ior
    if transmission:
        b.inputs['Transmission Weight'].default_value = transmission
    if alpha < 1:
        b.inputs['Alpha'].default_value = alpha
        try:
            m.surface_render_method = 'BLENDED'
        except Exception:
            pass
    if emission is not None:
        e = srgb(emission)
        b.inputs['Emission Color'].default_value = (e[0], e[1], e[2], 1)
        b.inputs['Emission Strength'].default_value = strength
    m.diffuse_color = (c[0], c[1], c[2], alpha)
    m.use_backface_culling = not two_sided
    return m


def srgb(c):
    """'#rrggbb' 或 (r,g,b) sRGB → 線性（Blender 的顏色欄位是線性的）"""
    if isinstance(c, str):
        c = c.lstrip('#')
        c = tuple(int(c[i:i + 2], 16) / 255 for i in (0, 2, 4))
    return tuple(((v / 12.92) if v <= 0.04045 else ((v + 0.055) / 1.055) ** 2.4) for v in c[:3])


# ───────────────────────── 網格 ─────────────────────────
def obj(name, verts, faces, material=None, smooth=True, sharp=35.0, uv='box', uv_scale=1.0, collection=None):
    """用頂點與面建立物件。uv：'box'（依面的朝向投影）｜'top'（從上往下）｜'ring'（繞 Z 軸：U＝弧長、V＝高度）｜None"""
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], [], [tuple(f) for f in faces])
    me.update()
    ob = bpy.data.objects.new(name, me)
    (collection or bpy.context.scene.collection).objects.link(ob)
    if material is not None:
        me.materials.append(material if not isinstance(material, str) else bpy.data.materials[material])
    finish(ob, smooth=smooth, sharp=sharp, uv=uv, uv_scale=uv_scale)
    return ob


def finish(ob, smooth=True, sharp=35.0, uv='box', uv_scale=1.0):
    me = ob.data
    if smooth:
        me.polygons.foreach_set('use_smooth', [True] * len(me.polygons))
        if sharp is not None:
            me.set_sharp_from_angle(angle=math.radians(sharp))
    else:
        me.polygons.foreach_set('use_smooth', [False] * len(me.polygons))
    me.update()
    if uv:
        make_uv(me, uv, uv_scale)
    return ob


def make_uv(me, mode='box', scale=1.0):
    layer = me.uv_layers.active or me.uv_layers.new(name='UVMap')
    data = layer.data
    vs = me.vertices
    for poly in me.polygons:
        n = poly.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        for li in poly.loop_indices:
            p = vs[me.loops[li].vertex_index].co
            if mode == 'top':
                u, v = p.x, p.y
            elif mode == 'ring':
                r = math.hypot(p.x, p.y)
                u, v = math.atan2(p.y, p.x) * max(r, 1e-4), p.z
                if ax == 2:                                    # 朝上／朝下的面改用平面投影，才不會在圓心擠成一點
                    u, v = p.x, p.y
            else:
                if ax == 0:
                    u, v = p.y, p.z
                elif ax == 1:
                    u, v = p.x, p.z
                else:
                    u, v = p.x, p.y
            data[li].uv = (u * scale, v * scale)


def lathe(name, profile, segments=64, material=None, sharp=35.0, uv='box', uv_scale=1.0, arc=TAU, start=0.0, close_ends=False, smooth=True):
    """車削：profile＝[(半徑, 高度)…] 由下往上（或任意走向），繞 Z 軸一圈。半徑 0 的點會收成一個頂點。
    arc<一圈時只做一段弧（close_ends＝True 會把兩端封起來，剖面需是封閉的環）。"""
    full = abs(arc - TAU) < 1e-6
    cols = segments if full else segments + 1
    verts, faces, rings = [], [], []
    for (r, z) in profile:
        if r <= 1e-7:
            rings.append([len(verts)])
            verts.append((0.0, 0.0, z))
        else:
            ring = []
            for j in range(cols):
                a = start + arc * j / segments
                ring.append(len(verts))
                verts.append((r * math.cos(a), r * math.sin(a), z))
            rings.append(ring)
    for i in range(len(rings) - 1):
        a, b = rings[i], rings[i + 1]
        if len(a) == 1 and len(b) == 1:
            continue
        for j in range(segments):
            j2 = (j + 1) % cols if full else j + 1
            if len(a) == 1:
                faces.append((a[0], b[j2], b[j]))
            elif len(b) == 1:
                faces.append((a[j], a[j2], b[0]))
            else:
                faces.append((a[j], a[j2], b[j2], b[j]))
    if close_ends and not full:
        first = [r[0] for r in rings if len(r) > 1]
        last = [r[-1] for r in rings if len(r) > 1]
        if len(first) >= 3:
            faces.append(tuple(reversed(first)))
            faces.append(tuple(last))
    ob = obj(name, verts, faces, material, smooth=smooth, sharp=sharp, uv=uv, uv_scale=uv_scale)
    fix_normals(ob)
    return ob


def fix_normals(ob, inside=False):
    import bmesh
    bm = bmesh.new()
    bm.from_mesh(ob.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    if inside:
        bmesh.ops.reverse_faces(bm, faces=bm.faces)
    bm.to_mesh(ob.data)
    bm.free()
    ob.data.update()
    return ob


def tube(name, points, radius, sides=8, material=None, closed=False, caps=True, sharp=40.0, uv='box', radii=None):
    """沿著折線的圓管（平行輸運框架，不會扭）。radii＝每個點各自的半徑（可省略）。"""
    pts = [Vector(p) for p in points]
    n = len(pts)
    verts, faces = [], []
    tang = []
    for i in range(n):
        a = pts[i - 1] if (i > 0 or closed) else pts[i]
        b = pts[(i + 1) % n] if (i < n - 1 or closed) else pts[i]
        t = (b - a)
        tang.append(t.normalized() if t.length > 1e-9 else Vector((0, 0, 1)))
    up = Vector((0, 0, 1)) if abs(tang[0].z) < 0.9 else Vector((1, 0, 0))
    nrm = (up - tang[0] * up.dot(tang[0])).normalized()
    for i in range(n):
        if i > 0:
            nrm = (nrm - tang[i] * nrm.dot(tang[i]))
            nrm = nrm.normalized() if nrm.length > 1e-9 else Vector((1, 0, 0))
        bi = tang[i].cross(nrm)
        r = radii[i] if radii else radius
        for k in range(sides):
            a = TAU * k / sides
            verts.append(tuple(pts[i] + (nrm * math.cos(a) + bi * math.sin(a)) * r))
    seg = n if closed else n - 1
    for i in range(seg):
        i2 = (i + 1) % n
        for k in range(sides):
            k2 = (k + 1) % sides
            faces.append((i * sides + k, i * sides + k2, i2 * sides + k2, i2 * sides + k))
    if caps and not closed:
        faces.append(tuple(reversed(range(sides))))
        faces.append(tuple((n - 1) * sides + k for k in range(sides)))
    ob = obj(name, verts, faces, material, sharp=sharp, uv=uv)
    fix_normals(ob)
    return ob


def box(name, size, center=(0, 0, 0), material=None, bevel=0.0, segments=2, uv='box'):
    sx, sy, sz = (s / 2 for s in size)
    cx, cy, cz = center
    v = [(cx + x * sx, cy + y * sy, cz + z * sz) for z in (-1, 1) for y in (-1, 1) for x in (-1, 1)]
    f = [(0, 2, 3, 1), (4, 5, 7, 6), (0, 1, 5, 4), (2, 6, 7, 3), (0, 4, 6, 2), (1, 3, 7, 5)]
    ob = obj(name, v, f, material, smooth=False, uv=None)
    if bevel > 0:
        m = ob.modifiers.new('bevel', 'BEVEL')
        m.width = bevel
        m.segments = segments
        m.limit_method = 'ANGLE'
        bake(ob)
        finish(ob, smooth=True, sharp=35.0, uv=uv)
    else:
        finish(ob, smooth=False, uv=uv)
    return ob


def bake(ob):
    """把修改器算進網格（之後就是一般網格，可以再 join／算 UV）。"""
    dg = bpy.context.evaluated_depsgraph_get()
    dg.update()
    me = bpy.data.meshes.new_from_object(ob.evaluated_get(dg), preserve_all_data_layers=True, depsgraph=dg)
    old = ob.data
    ob.modifiers.clear()
    ob.data = me
    me.name = old.name
    bpy.data.meshes.remove(old)
    return ob


def apply_transform(ob):
    """把物件的位置／旋轉／縮放烘進頂點。"""
    me = ob.data
    me.transform(ob.matrix_basis)
    ob.matrix_basis.identity()
    me.update()
    return ob


def join(name, objs, keep_materials=True):
    """合併成一個物件（各自的材質保留成多個 primitive）。"""
    objs = [o for o in objs if o]
    for o in objs:
        apply_transform(o)
    tgt = objs[0]
    with bpy.context.temp_override(active_object=tgt, object=tgt, selected_editable_objects=objs, selected_objects=objs):
        bpy.ops.object.join()
    tgt.name = name
    tgt.data.name = name
    return tgt


def empty(name, location=(0, 0, 0), parent=None, **props):
    e = bpy.data.objects.new(name, None)
    bpy.context.scene.collection.objects.link(e)
    e.location = location
    if parent:
        e.parent = parent
    for k, v in props.items():
        e[k] = v
    return e


def props(ob, **kw):
    for k, v in kw.items():
        ob[k] = v
    return ob


def stats():
    out = []
    for o in bpy.context.scene.objects:
        if o.type == 'MESH':
            me = o.data
            out.append((o.name, len(me.vertices), sum(len(p.vertices) - 2 for p in me.polygons), [s.material.name if s.material else '-' for s in o.material_slots]))
    return out


def sweep_rect(name, path, width, depth, material=None, bevel=0.0, uv='box', closed=False):
    """沿著 XZ 平面上的折線 path＝[(x, z)…] 掃出矩形剖面的梁：width＝沿 Y 的寬度、depth＝在 XZ 平面內垂直於路徑的厚度（往路徑左側與右側各一半）。"""
    n = len(path)
    verts, faces = [], []
    for i in range(n):
        a = path[i - 1] if i > 0 else (path[-1] if closed else path[i])
        b = path[i + 1] if i < n - 1 else (path[0] if closed else path[i])
        tx, tz = b[0] - a[0], b[1] - a[1]
        ln = math.hypot(tx, tz) or 1.0
        nx, nz = -tz / ln, tx / ln
        x, z = path[i]
        for sy, sn in ((-1, -1), (1, -1), (1, 1), (-1, 1)):
            verts.append((x + nx * sn * depth / 2, sy * width / 2, z + nz * sn * depth / 2))
    seg = n if closed else n - 1
    for i in range(seg):
        i2 = (i + 1) % n
        for k in range(4):
            k2 = (k + 1) % 4
            faces.append((i * 4 + k, i * 4 + k2, i2 * 4 + k2, i2 * 4 + k))
    if not closed:
        faces.append((3, 2, 1, 0))
        faces.append(tuple((n - 1) * 4 + k for k in range(4)))
    ob = obj(name, verts, faces, material, smooth=True, sharp=30.0, uv=None)
    fix_normals(ob)
    if bevel > 0:
        m = ob.modifiers.new('bevel', 'BEVEL')
        m.width = bevel
        m.segments = 1
        m.limit_method = 'ANGLE'
        m.angle_limit = math.radians(50)
        bake(ob)
    finish(ob, smooth=True, sharp=30.0, uv=uv)
    return ob


def dome_cap(name, radius, material=None, seg=8, rings=3, squash=0.6, location=(0, 0, 0), normal=(0, 0, 1)):
    """鉚釘頭：一個壓扁的小半球，底面貼在 location、朝 normal 凸出去。"""
    verts, faces = [], []
    nz = Vector(normal).normalized()
    ax = Vector((1, 0, 0)) if abs(nz.x) < 0.9 else Vector((0, 1, 0))
    u = (ax - nz * ax.dot(nz)).normalized()
    v = nz.cross(u)
    base = Vector(location)
    for i in range(rings):
        a = (math.pi / 2) * i / rings
        r, h = radius * math.cos(a), radius * squash * math.sin(a)
        for k in range(seg):
            b = TAU * k / seg
            verts.append(tuple(base + u * (r * math.cos(b)) + v * (r * math.sin(b)) + nz * h))
    verts.append(tuple(base + nz * radius * squash))
    top = len(verts) - 1
    for i in range(rings - 1):
        for k in range(seg):
            k2 = (k + 1) % seg
            faces.append((i * seg + k, i * seg + k2, (i + 1) * seg + k2, (i + 1) * seg + k))
    for k in range(seg):
        faces.append(((rings - 1) * seg + k, (rings - 1) * seg + (k + 1) % seg, top))
    ob = obj(name, verts, faces, material, smooth=True, sharp=None, uv=None)
    return ob


def leaf(length, width, bend=0.5, fold=0.12, seg=6, droop=0.0, tip=0.85):
    """一片葉子的頂點與面（局部座標：葉柄在原點，往 +Z 長、往 +X 彎；中肋微微摺起）。回傳 (verts, faces)"""
    verts, faces = [], []
    for i in range(seg + 1):
        t = i / seg
        x = bend * length * t * t + droop * length * max(0.0, t - 0.5) ** 2
        z = length * (t - 0.32 * bend * t * t) - droop * length * max(0.0, t - 0.45) ** 2 * 1.6
        w = width * (math.sin(math.pi * (t ** tip)) ** 0.85) * 0.5 if 0 < t < 1 else 0.0
        if i == 0:
            w = width * 0.06
        f = fold * w
        verts += [(x + f, -w, z), (x, 0.0, z), (x + f, w, z)]
    for i in range(seg):
        a = i * 3
        faces += [(a, a + 1, a + 4, a + 3), (a + 1, a + 2, a + 5, a + 4)]
    return verts, faces


def place(verts, yaw=0.0, tilt=0.0, roll=0.0, scale=1.0, offset=(0, 0, 0)):
    """把一組頂點先繞自己的 Z 軸轉 roll、往 +X 方向傾 tilt（繞 Y）、再繞世界 Z 轉 yaw，最後平移。"""
    out = []
    cr, sr = math.cos(roll), math.sin(roll)
    ct, st = math.cos(tilt), math.sin(tilt)
    cy, sy = math.cos(yaw), math.sin(yaw)
    for (x, y, z) in verts:
        x, y, z = x * scale, y * scale, z * scale
        x, y = x * cr - y * sr, x * sr + y * cr
        x, z = x * ct + z * st, -x * st + z * ct
        x, y = x * cy - y * sy, x * sy + y * cy
        out.append((x + offset[0], y + offset[1], z + offset[2]))
    return out


def soup(name, pieces, material=None, smooth=True, sharp=None, uv='box', uv_scale=1.0):
    """把很多片 (verts, faces) 併成一個網格。"""
    verts, faces = [], []
    for (v, f) in pieces:
        o = len(verts)
        verts += v
        faces += [tuple(i + o for i in ff) for ff in f]
    return obj(name, verts, faces, material, smooth=smooth, sharp=sharp, uv=uv, uv_scale=uv_scale)


# ───────────────────────── 匯出與預覽 ─────────────────────────
def export_glb(path, objects=None):
    os.makedirs(os.path.dirname(path), exist_ok=True)
    for o in bpy.context.scene.objects:
        o.select_set(bool(objects is None or o in objects))
    kw = dict(filepath=path, export_format='GLB', use_selection=objects is not None, export_apply=True, export_yup=True, export_extras=True,
              export_texcoords=True, export_normals=True, export_tangents=False, export_materials='EXPORT', export_cameras=False, export_lights=False,
              export_animations=False, export_skins=False, export_morph=False)
    try:
        bpy.ops.export_scene.gltf(**kw)
    except TypeError as e:                                      # 版本不同、參數改名時，退回最少的參數
        print('export_glb：改用精簡參數（', e, '）')
        bpy.ops.export_scene.gltf(filepath=path, export_format='GLB', use_selection=objects is not None, export_apply=True, export_yup=True, export_extras=True)
    kb = os.path.getsize(path) / 1024
    print('匯出 %s：%.0f KB' % (os.path.basename(path), kb))
    for name, nv, nt, ms in stats():
        print('  %-22s %6d 頂點 %6d 三角形  %s' % (name, nv, nt, ', '.join(ms)))
    return kb


def preview(path, cam_pos=(0, -6, 3), look=(0, 0, 0.7), lens=40, size=(720, 720), samples=48, world=(0.03, 0.04, 0.06), sun=3.0, lights=None, exposure=0.0):
    """用 Cycles（CPU）算一張預覽圖，確認造型與比例。"""
    sc = bpy.context.scene
    sc.render.engine = 'CYCLES'
    sc.cycles.device = 'CPU'
    sc.cycles.samples = samples
    try:
        sc.cycles.use_denoising = True
    except Exception:
        pass
    sc.render.resolution_x, sc.render.resolution_y = size
    sc.render.resolution_percentage = 100
    sc.view_settings.exposure = exposure
    w = bpy.data.worlds.new('pv')
    sc.world = w
    if not w.node_tree:
        w.use_nodes = True
    bg = [n for n in w.node_tree.nodes if n.type == 'BACKGROUND'][0]
    bg.inputs[0].default_value = (world[0], world[1], world[2], 1)
    bg.inputs[1].default_value = 1.0
    made = []
    cam = bpy.data.cameras.new('pvcam')
    cam.lens = lens
    co = bpy.data.objects.new('pvcam', cam)
    sc.collection.objects.link(co)
    co.location = cam_pos
    d = Vector(look) - Vector(cam_pos)
    co.rotation_euler = d.to_track_quat('-Z', 'Y').to_euler()
    sc.camera = co
    made.append(co)
    for i, (pos, energy, color, sz) in enumerate(lights or [((-4, -5, 6), 900, (1, 0.96, 0.9), 3.0), ((5, -2, 3), 250, (0.7, 0.8, 1), 4.0), ((0, 6, 4), 300, (0.8, 0.9, 1), 4.0)]):
        ld = bpy.data.lights.new('pvl%d' % i, 'AREA')
        ld.energy = energy
        ld.color = color
        ld.size = sz
        lo = bpy.data.objects.new('pvl%d' % i, ld)
        sc.collection.objects.link(lo)
        lo.location = pos
        lo.rotation_euler = (Vector((0, 0, 0.6)) - Vector(pos)).to_track_quat('-Z', 'Y').to_euler()
        made.append(lo)
    sc.render.filepath = path
    bpy.ops.render.render(write_still=True)
    for o in made:
        bpy.data.objects.remove(o)
    print('預覽圖', path)


# ───────────────────────── 辯論場加的工具 ─────────────────────────
def arc_pts(cx, cy, r, a0, a1, n):
    """圓弧上的點（角度用度、從 +X 逆時針），回傳 [(x, y)…] 共 n+1 點"""
    return [(cx + r * math.cos(math.radians(a0 + (a1 - a0) * i / n)), cy + r * math.sin(math.radians(a0 + (a1 - a0) * i / n))) for i in range(n + 1)]


def prism(name, outline, z0, z1, material=None, uv='box', sharp=35.0, top=True, bottom=False, sides=True):
    """把平面輪廓（逆時針的 [(x, y)…]）擠出成柱體。top／bottom／sides 決定要不要做那幾面（看不到的面省掉）。"""
    n = len(outline)
    verts = [(x, y, z0) for x, y in outline] + [(x, y, z1) for x, y in outline]
    faces = []
    if sides:
        for i in range(n):
            j = (i + 1) % n
            faces.append((i, j, n + j, n + i))
    if top:
        faces.append(tuple(n + i for i in range(n)))
    if bottom:
        faces.append(tuple(reversed(range(n))))
    ob = obj(name, verts, faces, material, smooth=True, sharp=sharp, uv=uv)
    return ob


def sector(name, cx, cy, r0, r1, a0, a1, z0, z1, material=None, seg=24, uv='box', bottom=False):
    """圓環的一段做成有厚度的塊（桌子、弧形台階）：內半徑 r0、外半徑 r1、角度 a0→a1（度）、高度 z0→z1"""
    inner = arc_pts(cx, cy, r0, a0, a1, seg)
    outer = arc_pts(cx, cy, r1, a0, a1, seg)
    outline = outer + list(reversed(inner))
    ob = prism(name, outline, z0, z1, material, uv=uv, bottom=bottom)
    fix_normals(ob)
    return ob


def bevel(ob, width, segments=2, angle=40.0):
    m = ob.modifiers.new('bevel', 'BEVEL')
    m.width = width
    m.segments = segments
    m.limit_method = 'ANGLE'
    m.angle_limit = math.radians(angle)
    m.harden_normals = False
    bake(ob)
    finish(ob, smooth=True, sharp=angle - 5, uv='box')
    return ob


def wavy_sheet(name, w, h, nx, nz, amp, waves, material=None, origin=(0, 0, 0), uv_full=True, taper=0.0, tail=0.0):
    """垂掛的布（旗子、窗簾）：寬 w（沿 X）、高 h（往下垂，Z 由 origin 往下）、沿 Y 起伏 amp、波數 waves；
    uv_full＝True 時 UV 是 0…1（整張貼圖），否則用公尺。tail＞0：下緣做成燕尾（中間往上收 tail 公尺）"""
    ox, oy, oz = origin
    verts, faces, uvs = [], [], []
    for j in range(nz + 1):
        v = j / nz
        for i in range(nx + 1):
            u = i / nx
            x = (u - 0.5) * w * (1 - taper * v)
            y = amp * math.sin(u * waves * TAU) * (0.35 + 0.65 * v)
            z = -v * h
            if tail and j == nz:
                z += tail * (1 - abs(u - 0.5) * 2)
            verts.append((ox + x, oy + y, oz + z))
            uvs.append((u, 1 - v) if uv_full else (u * w, -z))
    for j in range(nz):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2, a + nx + 1))
    ob = obj(name, verts, faces, material, smooth=True, sharp=None, uv=None)
    layer = ob.data.uv_layers.new(name='UVMap')
    for poly in ob.data.polygons:
        for li in poly.loop_indices:
            layer.data[li].uv = uvs[ob.data.loops[li].vertex_index]
    return ob


def inst(ob, items, **extra):
    """標成「單元」：items＝[(x, y, z, 轉角度數[, 縮放])…]，網頁端排成 InstancedMesh"""
    parts = []
    for it in items:
        x, y, z, yaw = it[:4]
        s = it[4] if len(it) > 4 else 1.0
        parts.append('%.3f,%.3f,%.3f,%.1f' % (x, y, z, yaw) + ('' if abs(s - 1) < 1e-4 else ',%.3f' % s))
    ob['inst'] = ';'.join(parts)
    for k, v in extra.items():
        ob[k] = v
    return ob


def uv_fit(ob, u0=0.0, v0=0.0, u1=1.0, v1=1.0, axis='y'):
    """把物件的 UV 依頂點在某個平面上的範圍重新攤成 [u0,u1]×[v0,v1]（看板、名牌、旗子用整張貼圖）。axis＝法線方向（'y'：XZ 平面）"""
    me = ob.data
    xs = [v.co for v in me.vertices]
    if axis == 'y':
        P = [(p.x, p.z) for p in xs]
    elif axis == 'x':
        P = [(-p.y, p.z) for p in xs]
    else:
        P = [(p.x, p.y) for p in xs]
    mnx, mxx = min(p[0] for p in P), max(p[0] for p in P)
    mny, mxy = min(p[1] for p in P), max(p[1] for p in P)
    layer = me.uv_layers.active or me.uv_layers.new(name='UVMap')
    for poly in me.polygons:
        for li in poly.loop_indices:
            p = P[me.loops[li].vertex_index]
            layer.data[li].uv = (u0 + (u1 - u0) * (p[0] - mnx) / max(mxx - mnx, 1e-9), v0 + (v1 - v0) * (p[1] - mny) / max(mxy - mny, 1e-9))
    return ob


def merge_by_material(name, objs):
    """一堆物件合成一個（同材質的面會在同一個 primitive，一種材質一次繪製）"""
    return join(name, objs)
