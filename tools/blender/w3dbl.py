"""w3dbl —— WARMTH 無頭 Blender 建模小工具（bpy 5.x，不需要 GUI）。

用法：把這個檔案和你的建模腳本放在同一個資料夾，腳本開頭 `import w3dbl as B`。
全部走資料 API／bmesh／修改器，不依賴視窗、選取狀態或編輯模式，所以在 `python script.py` 下穩定。

慣例
- 單位：1 Blender 單位 = 1 公尺。Blender 是 Z 軸向上；匯出時轉成 glTF 的 Y 軸向上（three.js 直接可用）。
- 原點：落地物件放在「接地面中心」(0,0,0)；掛牆物件放在貼牆面中心。
- 物件命名 `SM_<Asset>`；插槽（火焰、座位、燈位…）用空物件 `SOCKET_<name>`。
- 材質用名稱標記：`<W3D.mat 的鍵>` 或 `<鍵>_<變體>`（例：walnut、brass、velvet_red、blackStone_polished、opticalGlass_dispersive）。
  GLB 裡只帶基本色／金屬度／粗糙度當預覽與後備，真正的材質在網頁端依名稱換成引擎材質。
- UV：世界尺度（預設 1 UV = 1 公尺），木紋方向沿 V。貼圖都是可平鋪的，網頁端再用 repeat 調密度。
"""
import bpy, bmesh, math, json, os, struct, sys, time
from mathutils import Vector, Matrix

TAU = math.tau
LOD = 0          # 0＝完整細節；1 以上＝精簡版（set_lod 切換；bevel() 會自動跳過）

def set_lod(n):
    """切換細節等級。腳本裡用 `if B.lod0():` 包住小零件，就能用同一支腳本重建出乾淨的低模（比 Decimate 好）。"""
    global LOD
    LOD = n

def lod0():
    return LOD == 0

# ───────────────────────── 場景 ─────────────────────────
def reset():
    """清空成全新的空場景（公制、1 單位 = 1 m）。每支腳本開頭呼叫一次。"""
    bpy.ops.wm.read_factory_settings(use_empty=True)
    s = bpy.context.scene
    s.unit_settings.system = 'METRIC'
    s.unit_settings.scale_length = 1.0
    return s

def link(obj, collection=None):
    (collection or bpy.context.scene.collection).objects.link(obj)
    return obj

def collection(name):
    c = bpy.data.collections.get(name)
    if not c:
        c = bpy.data.collections.new(name)
        bpy.context.scene.collection.children.link(c)
    return c

def dg():
    d = bpy.context.evaluated_depsgraph_get()
    d.update()
    return d

# ───────────────────────── 材質（名稱標記） ─────────────────────────
# 預覽用的基本色（sRGB hex）、金屬度、粗糙度。鍵 = os/w3d.js 的 W3D.mat.<鍵>
PALETTE = {
    'walnut': ('#5a3a26', 0.0, 0.45), 'darkWood': ('#2a1a14', 0.0, 0.4), 'oak': ('#b08a5a', 0.0, 0.55),
    'brushedMetal': ('#c5c8ce', 1.0, 0.45), 'brass': ('#c8a257', 1.0, 0.35), 'chrome': ('#eef1f5', 1.0, 0.05),
    'gold': ('#e3b65a', 1.0, 0.18), 'silver': ('#dfe3e8', 1.0, 0.2), 'copper': ('#c77b55', 1.0, 0.25),
    'iron': ('#2b2d31', 0.9, 0.6), 'leather': ('#3b2318', 0.0, 0.6), 'velvet': ('#7a0f22', 0.0, 0.95),
    'felt': ('#1e5a3c', 0.0, 1.0), 'blackStone': ('#16161a', 0.0, 0.2), 'marble': ('#e9e6e0', 0.0, 0.3),
    'concrete': ('#8a8a86', 0.0, 0.9), 'paper': ('#efe9dc', 0.0, 0.9), 'plaster': ('#e8e4dc', 0.0, 0.85),
    'ceramic': ('#f0ede6', 0.0, 0.2), 'lacquer': ('#0b0b0e', 0.0, 0.1), 'plastic': ('#d94f4f', 0.0, 0.36),
    'wax': ('#efe4cc', 0.0, 0.55), 'pearl': ('#f3ede6', 0.0, 0.25), 'emissive': ('#ffd9a0', 0.0, 0.5),
    'opticalGlass': ('#e6eeff', 0.0, 0.02), 'frostedGlass': ('#eef3f6', 0.0, 0.5), 'clearGlass': ('#f2f8ff', 0.0, 0.0),
    'acrylic': ('#f4fbff', 0.0, 0.03), 'water': ('#0b3d52', 0.0, 0.07), 'hologram': ('#6fe3ff', 0.0, 0.5),
}
GLASS = {'opticalGlass', 'frostedGlass', 'clearGlass', 'acrylic'}

def srgb_to_linear(hexstr):
    h = hexstr.lstrip('#')
    out = []
    for i in (0, 2, 4):
        c = int(h[i:i + 2], 16) / 255.0
        out.append(c / 12.92 if c <= 0.04045 else ((c + 0.055) / 1.055) ** 2.4)
    return out

def mat(name, color=None, metallic=None, roughness=None, emission=None):
    """取得／建立一個以名稱標記的材質。name＝'<鍵>' 或 '<鍵>_<變體>'。
    color（sRGB hex）只影響 GLB 裡的預覽色；網頁端會依名稱換材質。"""
    m = bpy.data.materials.get(name)
    if m:
        return m
    key = name.split('_')[0]
    base = PALETTE.get(key, ('#3d4f9a', 0.0, 0.25) if key == 'canvas' else ('#b0b0b0', 0.0, 0.6))
    m = bpy.data.materials.new(name)
    if not m.node_tree:                       # 5.x 新材質預設就有節點；保險起見
        m.use_nodes = True
    bsdf = next((n for n in m.node_tree.nodes if n.bl_idname == 'ShaderNodeBsdfPrincipled'), None)
    rgb = srgb_to_linear(color or base[0])
    bsdf.inputs['Base Color'].default_value = (*rgb, 1.0)
    bsdf.inputs['Metallic'].default_value = base[1] if metallic is None else metallic
    bsdf.inputs['Roughness'].default_value = base[2] if roughness is None else roughness
    if key in GLASS:                          # 匯出成 KHR_materials_transmission＋ior（引擎載入器看得懂）
        bsdf.inputs['Transmission Weight'].default_value = 1.0
        bsdf.inputs['IOR'].default_value = 1.62 if key == 'opticalGlass' else 1.5
    if key == 'emissive' or emission:
        bsdf.inputs['Emission Color'].default_value = (*srgb_to_linear(emission or color or base[0]), 1.0)
        bsdf.inputs['Emission Strength'].default_value = 2.0
    m.diffuse_color = (*rgb, 1.0)
    return m

def slot(obj, material):
    """確保物件有這個材質欄位，回傳欄位索引。material 可給名稱或材質。"""
    m = mat(material) if isinstance(material, str) else material
    for i, s in enumerate(obj.data.materials):
        if s == m:
            return i
    obj.data.materials.append(m)
    return len(obj.data.materials) - 1

# ───────────────────────── 建立網格 ─────────────────────────
def mesh_obj(name, verts, faces, material=None, edges=()):
    me = bpy.data.meshes.new(name)
    me.from_pydata([tuple(v) for v in verts], list(edges), [tuple(f) for f in faces])
    me.update()
    o = bpy.data.objects.new(name, me)
    link(o)
    if material:
        slot(o, material)
    return o

def bm_obj(name, bm, material=None):
    me = bpy.data.meshes.new(name)
    bm.to_mesh(me)
    bm.free()
    me.update()
    o = bpy.data.objects.new(name, me)
    link(o)
    if material:
        slot(o, material)
    return o

def box(name, size, loc=(0, 0, 0), material=None):
    """方塊：size=(x,y,z)，loc＝中心。"""
    bm = bmesh.new()
    bmesh.ops.create_cube(bm, size=1.0)
    bmesh.ops.scale(bm, vec=Vector(size), verts=bm.verts)
    bmesh.ops.translate(bm, vec=Vector(loc), verts=bm.verts)
    return bm_obj(name, bm, material)

def cylinder(name, r, h, loc=(0, 0, 0), seg=32, material=None, r2=None):
    """圓柱／圓台：底在 loc.z，往 +Z 長 h。"""
    bm = bmesh.new()
    bmesh.ops.create_cone(bm, cap_ends=True, segments=seg, radius1=r, radius2=r if r2 is None else r2, depth=h)
    bmesh.ops.translate(bm, vec=Vector((loc[0], loc[1], loc[2] + h / 2)), verts=bm.verts)
    return bm_obj(name, bm, material)

def uvsphere(name, r, loc=(0, 0, 0), seg=16, rings=8, material=None):
    bm = bmesh.new()
    bmesh.ops.create_uvsphere(bm, u_segments=seg, v_segments=rings, radius=r)
    bmesh.ops.translate(bm, vec=Vector(loc), verts=bm.verts)
    return bm_obj(name, bm, material)

def lathe(name, profile, seg=48, material=None, radial=None, close=True, mats=None):
    """車削（純 Python 版，可做徑向雕花）。profile＝[(半徑, 高度), …] 由下往上（或任意走向的一條剖面線）；
    radial(i, theta, r, z) → 新半徑，用來做瓜稜／凹槽等繞圈起伏。半徑 0 的端點會收成一點。
    mats＝每一段剖面（共 len(profile)-1 段）各用哪個材質名稱，可做鑲嵌環。"""
    verts, faces, fmat, rows = [], [], [], []
    names = []
    if mats:
        for m in mats:
            if m not in names:
                names.append(m)
    for i, (r, z) in enumerate(profile):
        if r <= 1e-9:
            rows.append([len(verts)])
            verts.append((0.0, 0.0, z))
        else:
            row = []
            for k in range(seg):
                t = TAU * k / seg
                rr = radial(i, t, r, z) if radial else r
                row.append(len(verts))
                verts.append((rr * math.cos(t), rr * math.sin(t), z))
            rows.append(row)
    for si, (a, b) in enumerate(zip(rows[:-1], rows[1:])):
        if len(a) == 1 and len(b) == 1:
            continue
        mi = names.index(mats[si]) if mats else 0
        for k in range(seg):
            k2 = (k + 1) % seg
            if len(a) == 1:
                faces.append((a[0], b[k2], b[k]))
            elif len(b) == 1:
                faces.append((a[k], a[k2], b[0]))
            else:
                faces.append((a[k], a[k2], b[k2], b[k]))
            fmat.append(mi)
    if close:                                  # 兩端若不是收尖就補蓋
        if len(rows[0]) > 1:
            faces.append(tuple(reversed(rows[0])))
            fmat.append(names.index(mats[0]) if mats else 0)
        if len(rows[-1]) > 1:
            faces.append(tuple(rows[-1]))
            fmat.append(names.index(mats[-1]) if mats else 0)
    o = mesh_obj(name, verts, faces, None if mats else material)
    for nm in names:
        slot(o, nm)
    if mats:
        o.data.polygons.foreach_set('material_index', fmat)
    fix_normals(o)
    return o

def profile_obj(name, profile, material=None):
    """只有一條剖面線（XZ 平面上的邊鏈）的物件，給 Screw 修改器車削用。profile＝[(半徑, 高度), …]"""
    verts = [(r, 0.0, z) for r, z in profile]
    edges = [(i, i + 1) for i in range(len(verts) - 1)]
    return mesh_obj(name, verts, [], material, edges)

def extrude_outline(name, outline, depth, material=None, axis='Y'):
    """把一個 2D 外形（[(x, z), …] 逆時針）擠出成實心板。axis='Y'：外形在 XZ 平面、沿 Y 置中擠出 depth。"""
    n = len(outline)
    h = depth / 2
    if axis == 'Y':
        verts = [(x, -h, z) for x, z in outline] + [(x, h, z) for x, z in outline]
    else:                                      # 外形在 XY 平面，沿 Z 從 0 擠到 depth
        verts = [(x, y, 0.0) for x, y in outline] + [(x, y, depth) for x, y in outline]
    faces = [tuple(range(n)), tuple(range(2 * n - 1, n - 1, -1))]
    for i in range(n):
        j = (i + 1) % n
        faces.append((i, i + n, j + n, j))
    o = mesh_obj(name, verts, faces, material)
    fix_normals(o)
    return o

def loft(name, sections, material=None, cap=True):
    """放樣：把一串截面（每個截面是同樣點數的 [(x,y,z), …] 環）依序接成管狀實體。做椅腿、斜柱、屋頂、任何漸變截面。"""
    n = len(sections[0])
    verts = [tuple(p) for sec in sections for p in sec]
    faces = []
    for s in range(len(sections) - 1):
        a, b = s * n, (s + 1) * n
        for i in range(n):
            j = (i + 1) % n
            faces.append((a + i, a + j, b + j, b + i))
    if cap:
        faces.append(tuple(reversed(range(n))))
        faces.append(tuple(range((len(sections) - 1) * n, len(sections) * n)))
    o = mesh_obj(name, verts, faces, material)
    fix_normals(o)
    return o

def rect_section(cx, cy, z, w, d):
    """放樣用的矩形截面（水平、逆時針）。"""
    return [(cx - w / 2, cy - d / 2, z), (cx + w / 2, cy - d / 2, z), (cx + w / 2, cy + d / 2, z), (cx - w / 2, cy + d / 2, z)]

def grid(name, w, h, nx, ny, material=None, plane='XZ'):
    """細分平面（布幕、地毯、旗）。plane='XZ' 直立面朝 -Y；'XY' 水平面朝 +Z。原點在底邊中心／中心。"""
    verts, faces = [], []
    for j in range(ny + 1):
        for i in range(nx + 1):
            u, v = i / nx, j / ny
            verts.append(((u - 0.5) * w, 0.0, v * h) if plane == 'XZ' else ((u - 0.5) * w, (v - 0.5) * h, 0.0))
    for j in range(ny):
        for i in range(nx):
            a = j * (nx + 1) + i
            faces.append((a, a + 1, a + nx + 2, a + nx + 1))
    o = mesh_obj(name, verts, faces, material)
    return o

def subdivide(obj, cuts=2):
    """把所有邊等分（給墊子、布料在倒角／位移前加密）。"""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.subdivide_edges(bm, edges=bm.edges, cuts=cuts, use_grid_fill=True)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return obj

def deform(obj, fn):
    """逐頂點變形：fn(Vector) → 新座標（tuple／Vector）。做鼓起、收腰、傾斜、扭轉都用它。"""
    for v in obj.data.vertices:
        v.co = fn(v.co.copy())
    obj.data.update()
    return obj

def bisect(obj, point, normal, fill=True):
    """用一個平面切掉外側（法線指向的那一半）並補面：切出不規則切面、寶石面。"""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    r = bmesh.ops.bisect_plane(bm, geom=bm.verts[:] + bm.edges[:] + bm.faces[:], plane_co=Vector(point), plane_no=Vector(normal).normalized(), clear_outer=True, clear_inner=False)
    if fill:
        edges = [e for e in r['geom_cut'] if isinstance(e, bmesh.types.BMEdge)]
        if edges:
            bmesh.ops.contextual_create(bm, geom=edges)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return obj

def move(obj, loc=None, rot_deg=None, scale=None, bake=True):
    """設定位置／旋轉（度）／縮放，bake=True 直接烘進頂點。"""
    if loc is not None:
        obj.location = loc
    if rot_deg is not None:
        obj.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    if scale is not None:
        obj.scale = (scale, scale, scale) if isinstance(scale, (int, float)) else scale
    if bake:
        bpy.context.view_layer.update()
        if obj.type == 'MESH':
            apply_transform(obj)
    return obj

def molding(name, outline, profile, z=0.0, material=None, closed=True):
    """線腳沿多邊形外框走一圈（屋簷、腰線、踢腳、畫框、拱窗線腳）：轉角自動斜接，不靠曲線物件，尺寸精確。
    outline＝[(x, y), …] 俯視逆時針；profile＝封閉截面 [(外凸量, 高度), …]。closed=False 時是一條開放的線腳（兩端封口）。
    要立起來（例如沿拱窗）就建好後 move(obj, rot_deg=(90,0,0))：y→z、高度→朝 -Y（正面）。"""
    n, m = len(outline), len(profile)
    rings = []
    for i in range(n):
        p1 = Vector(outline[i])
        p0 = Vector(outline[i - 1]) if (closed or i > 0) else None
        p2 = Vector(outline[(i + 1) % n]) if (closed or i < n - 1) else None
        n1 = n2 = None
        if p0 is not None:
            e = (p1 - p0).normalized(); n1 = Vector((e.y, -e.x))
        if p2 is not None:
            e = (p2 - p1).normalized(); n2 = Vector((e.y, -e.x))
        if n1 is None: n1 = n2
        if n2 is None: n2 = n1
        b = (n1 + n2).normalized()
        k = 1.0 / max(0.25, b.dot(n1))
        rings.append([(p1.x + b.x * k * o, p1.y + b.y * k * o, z + h) for o, h in profile])
    verts = [v for r in rings for v in r]
    faces = []
    for i in range(n if closed else n - 1):
        a, c = i * m, ((i + 1) % n) * m
        for j in range(m):
            j2 = (j + 1) % m
            faces.append((a + j, c + j, c + j2, a + j2))
    if not closed:
        faces.append(tuple(range(m)))
        faces.append(tuple(reversed(range((n - 1) * m, n * m))))
    o = mesh_obj(name, verts, faces, material)
    fix_normals(o)
    return o

def rect_outline(w, d, cx=0.0, cy=0.0):
    return [(cx - w / 2, cy - d / 2), (cx + w / 2, cy - d / 2), (cx + w / 2, cy + d / 2), (cx - w / 2, cy + d / 2)]

# ───────────────────────── 曲線（掃掠） ─────────────────────────
def curve_obj(name, points, bevel=0.01, bevel_res=3, res=8, kind='BEZIER', cyclic=False, radii=None,
              profile=None, caps=True, material=None, twist='Z_UP'):
    """沿一串 3D 點掃出管狀／異形截面。kind='BEZIER'（自動平滑把手）｜'POLY'（折線）｜'NURBS'。
    bevel＝圓截面半徑；profile＝另一個曲線物件當截面（bevel_object）；radii＝每個點的粗細倍率（做錐度）。"""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '3D'
    cu.resolution_u = res
    cu.twist_mode = twist
    cu.use_fill_caps = caps
    sp = cu.splines.new(kind)
    if kind == 'BEZIER':
        sp.bezier_points.add(len(points) - 1)
        for i, p in enumerate(points):
            bp = sp.bezier_points[i]
            bp.co = p
            bp.handle_left_type = bp.handle_right_type = 'AUTO'
            if radii:
                bp.radius = radii[i]
    else:
        sp.points.add(len(points) - 1)
        for i, p in enumerate(points):
            sp.points[i].co = (*p, 1.0)
            if radii:
                sp.points[i].radius = radii[i]
        if kind == 'NURBS':
            sp.use_endpoint_u = True
            sp.order_u = min(4, len(points))
    sp.use_cyclic_u = cyclic
    if profile is not None:
        cu.bevel_mode = 'OBJECT'
        cu.bevel_object = profile
    else:
        cu.bevel_depth = bevel
        cu.bevel_resolution = bevel_res
    o = bpy.data.objects.new(name, cu)
    link(o)
    if material:
        cu.materials.append(mat(material) if isinstance(material, str) else material)
    return o

def profile_curve(name, pts, cyclic=True):
    """截面用的 2D 曲線（XY 平面折線）。pts＝[(x, y), …]。x 對應掃掠路徑的側向、y 對應路徑的「上」。"""
    cu = bpy.data.curves.new(name, 'CURVE')
    cu.dimensions = '2D'
    cu.fill_mode = 'NONE'
    sp = cu.splines.new('POLY')
    sp.points.add(len(pts) - 1)
    for i, p in enumerate(pts):
        sp.points[i].co = (p[0], p[1], 0.0, 1.0)
    sp.use_cyclic_u = cyclic
    o = bpy.data.objects.new(name, cu)
    link(o)
    return o

def to_mesh(obj, name=None, keep=False):
    """把曲線（或任何帶修改器的物件）算成一個新的網格物件，原物件預設刪除。"""
    d = dg()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(d), preserve_all_data_layers=True, depsgraph=d)
    me.name = name or obj.name
    o = bpy.data.objects.new(name or obj.name, me)
    o.matrix_world = obj.matrix_world.copy()
    link(o)
    if not keep:
        nm = obj.name
        bpy.data.objects.remove(obj, do_unlink=True)
        o.name = name or nm
    return o

# ───────────────────────── 修改器 ─────────────────────────
def bevel(obj, width, segments=2, angle=30.0, profile=0.5, harden=False, limit='ANGLE', clamp=True, keep=False):
    """倒角。limit='ANGLE'：只倒夾角大於 angle 度的邊；'WEIGHT'：只倒有倒角權重的邊。
    LOD ≥ 1 時自動跳過（keep=True 例外：倒角就是造型本身的時候，例如骰子的圓邊）。"""
    if LOD > 0 and not keep:
        return None
    m = obj.modifiers.new('Bevel', 'BEVEL')
    m.width = width
    m.segments = segments
    m.limit_method = limit
    m.angle_limit = math.radians(angle)
    m.profile = profile
    m.harden_normals = harden
    m.use_clamp_overlap = clamp
    m.miter_outer = 'MITER_ARC'
    return m

def subsurf(obj, levels=1, simple=False):
    m = obj.modifiers.new('Subsurf', 'SUBSURF')
    m.levels = m.render_levels = levels
    if simple:
        m.subdivision_type = 'SIMPLE'
    return m

def boolean(obj, cutter, op='DIFFERENCE', solver='EXACT', hide=True, transfer_materials=True):
    """布林。cutter 會被隱藏（不匯出）。transfer_materials：切出來的新面沿用 cutter 的材質。"""
    m = obj.modifiers.new('Boolean', 'BOOLEAN')
    m.operation = op
    m.solver = solver
    m.object = cutter
    if transfer_materials and solver == 'EXACT':
        m.material_mode = 'TRANSFER'
    if hide:
        cutter.hide_render = True
        cutter.display_type = 'WIRE'
    return m

def array(obj, count, offset=None, relative=None, offset_object=None, merge=False):
    """陣列。offset＝固定位移 (x,y,z)；relative＝相對自身大小的位移；offset_object＝用一個空物件的變換當每一步（繞圈陣列）。"""
    m = obj.modifiers.new('Array', 'ARRAY')
    m.count = count
    m.use_relative_offset = relative is not None
    if relative is not None:
        m.relative_offset_displace = relative
    m.use_constant_offset = offset is not None
    if offset is not None:
        m.constant_offset_displace = offset
    if offset_object is not None:
        m.use_object_offset = True
        m.offset_object = offset_object
    m.use_merge_vertices = merge
    return m

def screw(obj, steps=32, angle=TAU, axis='Z', merge=True):
    """車削（Screw 修改器）：把剖面邊鏈繞軸轉一圈。"""
    m = obj.modifiers.new('Screw', 'SCREW')
    m.steps = m.render_steps = steps
    m.angle = angle
    m.axis = axis
    m.use_merge_vertices = merge
    m.merge_threshold = 1e-5
    m.use_normal_calculate = True
    m.use_smooth_shade = True
    return m

def solidify(obj, thickness, offset=-1.0, even=True):
    m = obj.modifiers.new('Solidify', 'SOLIDIFY')
    m.thickness = thickness
    m.offset = offset
    m.use_even_offset = even
    m.use_quality_normals = True
    return m

def displace(obj, strength, texture=None, kind='CLOUDS', scale=0.25, direction='NORMAL', mid=0.5, coords='LOCAL'):
    """位移。沒給 texture 就建一張程序化貼圖（CLOUDS／WOOD／VORONOI…）。"""
    if texture is None:
        texture = bpy.data.textures.new(obj.name + '_disp', kind)
        if hasattr(texture, 'noise_scale'):
            texture.noise_scale = scale
    m = obj.modifiers.new('Displace', 'DISPLACE')
    m.texture = texture
    m.strength = strength
    m.mid_level = mid
    m.direction = direction
    m.texture_coords = coords
    return m

def decimate(obj, ratio=0.5, kind='COLLAPSE', angle=5.0):
    """減面（做 LOD）。kind='COLLAPSE'（依比例）｜'DISSOLVE'（平面合併，硬表面用，angle 度）。"""
    m = obj.modifiers.new('Decimate', 'DECIMATE')
    m.decimate_type = kind
    if kind == 'COLLAPSE':
        m.ratio = ratio
        m.use_collapse_triangulate = True
    else:
        m.angle_limit = math.radians(angle)
    return m

def weighted_normal(obj, keep_sharp=True, weight=50):
    """面積加權法線：大平面保持平、倒角帶走漸層。硬表面必備（要先 shade(obj) 設好平滑／銳邊）。"""
    m = obj.modifiers.new('WeightedNormal', 'WEIGHTED_NORMAL')
    m.keep_sharp = keep_sharp
    m.weight = weight
    m.mode = 'FACE_AREA'
    return m

def apply(obj):
    """把物件上所有修改器算進網格（不靠 bpy.ops，無頭環境穩定）。"""
    if not obj.modifiers:
        return obj
    d = dg()
    me = bpy.data.meshes.new_from_object(obj.evaluated_get(d), preserve_all_data_layers=True, depsgraph=d)
    old = obj.data
    obj.modifiers.clear()
    me.name = old.name
    obj.data = me
    if old.users == 0:
        bpy.data.meshes.remove(old)
    return obj

def apply_transform(obj):
    """把位置／旋轉／縮放烘進頂點（匯出前一定要做，縮放必須是 1）。"""
    mw = obj.matrix_world.copy()
    obj.data.transform(mw)
    obj.matrix_world = Matrix.Identity(4)
    if mw.determinant() < 0:
        obj.data.flip_normals()
    obj.data.update()
    return obj

# ───────────────────────── 清理／著色 ─────────────────────────
def cleanup(obj, merge=1e-5):
    """合併重疊頂點、刪掉退化面與游離點邊。"""
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts, dist=merge)
    bmesh.ops.dissolve_degenerate(bm, edges=bm.edges, dist=merge)
    loose = [v for v in bm.verts if not v.link_faces]
    if loose:
        bmesh.ops.delete(bm, geom=loose, context='VERTS')
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.validate()
    obj.data.update()
    return obj

def fix_normals(obj):
    bm = bmesh.new()
    bm.from_mesh(obj.data)
    bmesh.ops.recalc_face_normals(bm, faces=bm.faces)
    bm.to_mesh(obj.data)
    bm.free()
    obj.data.update()
    return obj

def shade(obj, angle=35.0, flat=False):
    """平滑著色＋依夾角標銳邊（4.1 之後沒有 use_auto_smooth，改用 sharp_edge 屬性）。flat=True＝整個平面著色。"""
    me = obj.data
    if flat:
        me.shade_flat()
    else:
        me.shade_smooth()
        me.set_sharp_from_angle(angle=math.radians(angle))
    me.update()
    return obj

def finish(obj, angle=35.0, weighted=True, merge=1e-5):
    """收尾三件事：清理 → 平滑＋銳邊 → 面積加權法線（寫成自訂法線）。"""
    cleanup(obj, merge)
    shade(obj, angle)
    if weighted:
        weighted_normal(obj)
        apply(obj)
    return obj

# ───────────────────────── UV（世界尺度） ─────────────────────────
def _uv_layer(me):
    return me.uv_layers.active or me.uv_layers.new(name='UVMap')

def uv_box(obj, tile=1.0, grain=None, faces=None):
    """方盒投影：每個面依法線主軸投到對應平面，1 UV = tile 公尺，貼圖密度處處一致、不拉伸。
    grain='X'|'Y'|'Z'：木紋（貼圖的 V 方向）要沿哪個軸；None＝直立面沿 Z、水平面沿 Y。
    faces＝只處理這些面索引（給一個物件混用不同投影時用）。"""
    me = obj.data
    uv = _uv_layer(me).data
    gi = {'X': 0, 'Y': 1, 'Z': 2}.get(grain)
    sel = set(faces) if faces is not None else None
    for p in me.polygons:
        if sel is not None and p.index not in sel:
            continue
        n = p.normal
        ax = max(range(3), key=lambda i: abs(n[i]))
        a, b = [i for i in range(3) if i != ax]       # 兩個切向軸，預設 (u,v)=(a,b)：Z 面→(x,y)，X 面→(y,z)，Y 面→(x,z)
        if gi is not None and gi == a:
            a, b = b, a
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uv[li].uv = (co[a] / tile, co[b] / tile)
    return obj

def uv_lathe(obj, tile=1.0, faces=None, cap=0.7):
    """旋轉體投影（軸＝Z）：朝上／朝下的面用俯視平面投影；側面用圓柱展開，
    繞一圈剛好是整數張貼圖（接縫對得上），V＝高度。適合桌面、柱、燭台、杯盤。"""
    me = obj.data
    uv = _uv_layer(me).data
    sel = set(faces) if faces is not None else None
    rmax = max((math.hypot(v.co.x, v.co.y) for v in me.vertices), default=1.0)
    turns = max(1, round(TAU * rmax / tile))
    for p in me.polygons:
        if sel is not None and p.index not in sel:
            continue
        ls = list(p.loop_indices)
        cos = [me.vertices[me.loops[li].vertex_index].co for li in ls]
        if abs(p.normal.z) > cap:
            for li, co in zip(ls, cos):
                uv[li].uv = (co.x / tile, co.y / tile)
            continue
        th = [math.atan2(co.y, co.x) for co in cos]
        ref = math.atan2(p.center.y, p.center.x)
        for li, co, t in zip(ls, cos, th):
            if math.hypot(co.x, co.y) < 1e-7:
                t = ref
            while t - ref > math.pi:
                t -= TAU
            while t - ref < -math.pi:
                t += TAU
            uv[li].uv = (t / TAU * turns, co.z / tile)
    return obj

def uv_fit(obj, faces=None, axis='Y'):
    """把面沿某個軸正投影並塞滿 0…1（彩繪玻璃、畫、螢幕、卡面這類要貼一張完整圖的面）。axis＝投影方向。"""
    me = obj.data
    uv = _uv_layer(me).data
    a, b = {'X': (1, 2), 'Y': (0, 2), 'Z': (0, 1)}[axis]
    sel = set(faces) if faces is not None else None
    ps = [p for p in me.polygons if sel is None or p.index in sel]
    vs = [me.vertices[v].co for p in ps for v in p.vertices]
    lo = (min(v[a] for v in vs), min(v[b] for v in vs))
    hi = (max(v[a] for v in vs), max(v[b] for v in vs))
    for p in ps:
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            uv[li].uv = ((co[a] - lo[0]) / max(1e-9, hi[0] - lo[0]), (co[b] - lo[1]) / max(1e-9, hi[1] - lo[1]))
    return obj

def faces_with(obj, material):
    """回傳用某個材質的面索引。"""
    names = [m.name if m else None for m in obj.data.materials]
    return [p.index for p in obj.data.polygons if names[p.material_index] == material]

# ───────────────────────── 合併／插槽 ─────────────────────────
def join(objs, name):
    """把多個網格物件合成一個（材質欄位自動合併；一個材質匯出後就是一個 draw call）。"""
    objs = [o for o in objs if o is not None]
    for o in objs:
        if o.modifiers:
            apply(o)
    tgt = objs[0]
    if len(objs) == 1:
        tgt.name = name
        tgt.data.name = name
        return tgt
    with bpy.context.temp_override(active_object=tgt, object=tgt, selected_objects=objs, selected_editable_objects=objs):
        bpy.ops.object.join()
    tgt.name = name
    tgt.data.name = name
    return tgt

def socket(name, loc, parent=None, props=None):
    """插槽（空物件）：匯出後是一個沒有網格的節點，網頁端用 getObjectByName('SOCKET_<name>') 取位置掛燈、火焰、角色。"""
    e = bpy.data.objects.new('SOCKET_' + name, None)
    e.empty_display_size = 0.05
    e.location = loc
    link(e)
    if parent:
        e.parent = parent
    for k, v in (props or {}).items():
        e[k] = v
    return e

# ───────────────────────── 統計／品管 ─────────────────────────
def stats(obj):
    me = obj.data
    bm = bmesh.new()
    bm.from_mesh(me)
    tris = sum(len(f.verts) - 2 for f in bm.faces)
    non_manifold = sum(1 for e in bm.edges if not e.is_manifold)
    boundary = sum(1 for e in bm.edges if e.is_boundary)
    ngons = sum(1 for f in bm.faces if len(f.verts) > 4)
    zero = sum(1 for f in bm.faces if f.calc_area() < 1e-10)
    loose = sum(1 for v in bm.verts if not v.link_faces)
    try:
        vol = bm.calc_volume(signed=True)
    except Exception:
        vol = 0.0
    bm.free()
    xs = [obj.matrix_world @ v.co for v in me.vertices]
    lo = [min(v[i] for v in xs) for i in range(3)] if xs else [0, 0, 0]
    hi = [max(v[i] for v in xs) for i in range(3)] if xs else [0, 0, 0]
    return {
        'name': obj.name, 'tris': tris, 'verts': len(me.vertices), 'faces': len(me.polygons),
        'non_manifold_edges': non_manifold, 'boundary_edges': boundary, 'ngons': ngons, 'zero_area_faces': zero,
        'loose_verts': loose, 'signed_volume': round(vol, 6),
        'size_m': [round(hi[i] - lo[i], 4) for i in range(3)], 'min': [round(v, 4) for v in lo], 'max': [round(v, 4) for v in hi],
        'materials': [m.name if m else None for m in me.materials], 'uv': bool(me.uv_layers),
        'scale_applied': all(abs(s - 1) < 1e-6 for s in obj.scale),
    }

def qa(obj, max_tris=None, closed=True):
    """出貨前自檢（對應 qa-review／asset-optimization 的清單）。回傳 (stats, 問題清單)。"""
    s = stats(obj)
    issues = []
    if not s['scale_applied']:
        issues.append('縮放沒有套用（scale ≠ 1）')
    if s['loose_verts']:
        issues.append('有 %d 個游離頂點' % s['loose_verts'])
    if s['zero_area_faces']:
        issues.append('有 %d 個零面積面' % s['zero_area_faces'])
    if closed and s['non_manifold_edges']:
        issues.append('有 %d 條非流形邊（破面／內面／沒封口）' % s['non_manifold_edges'])
    if closed and s['signed_volume'] < 0:
        issues.append('體積是負的：法線整個朝內')
    if None in s['materials'] or not s['materials']:
        issues.append('有空的材質欄位或沒有材質')
    for m in s['materials']:
        if m and m.split('_')[0] not in PALETTE and not m.startswith('canvas'):
            issues.append('材質名稱 %s 不在對照表（網頁端要自己處理）' % m)
    if max_tris and s['tris'] > max_tris:
        issues.append('三角形 %d 超過預算 %d' % (s['tris'], max_tris))
    used = {p.material_index for p in obj.data.polygons}
    if len(used) < len(obj.data.materials):
        issues.append('有沒用到的材質欄位')
    if not obj.name.startswith('SM_'):
        issues.append('物件名稱沒有 SM_ 前綴')
    return s, issues

# ───────────────────────── 匯出 ─────────────────────────
def export_glb(path, objs, extras=True):
    """匯出 GLB：Y 軸向上、套用修改器、不含相機／燈光／動畫／骨架、不用 Draco、不嵌貼圖。
    objs＝要匯出的物件（網格與 SOCKET_ 空物件）。回傳 glb_info(path)。"""
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for o in objs:
        o.hide_set(False)
        o.select_set(True)
        if o.type == 'MESH':
            o.data.validate()
    bpy.context.view_layer.objects.active = objs[0]
    bpy.ops.export_scene.gltf(
        filepath=path, export_format='GLB', use_selection=True, check_existing=False,
        export_apply=True, export_yup=True,
        export_cameras=False, export_lights=False,
        export_animations=False, export_skins=False, export_morph=False,
        export_draco_mesh_compression_enable=False, export_meshopt_compression_enable=False,
        export_materials='EXPORT', export_image_format='NONE',
        export_texcoords=True, export_normals=True, export_tangents=False,
        export_vertex_color='NONE', export_attributes=False,
        export_extras=bool(extras),
    )
    return glb_info(path)

def glb_info(path):
    """直接讀 GLB 檔頭（不靠 Blender）回報：位元組、三角形、頂點、材質名稱、節點名稱、用到的擴充。"""
    with open(path, 'rb') as f:
        data = f.read()
    magic, ver, length = struct.unpack_from('<III', data, 0)
    assert magic == 0x46546C67, '不是 GLB'
    clen, ctype = struct.unpack_from('<II', data, 12)
    js = json.loads(data[20:20 + clen].decode('utf8'))
    acc = js.get('accessors', [])
    tris = verts = 0
    for m in js.get('meshes', []):
        for pr in m.get('primitives', []):
            verts += acc[pr['attributes']['POSITION']]['count']
            tris += (acc[pr['indices']]['count'] if 'indices' in pr else acc[pr['attributes']['POSITION']]['count']) // 3
    lo = [1e9] * 3
    hi = [-1e9] * 3
    for m in js.get('meshes', []):
        for pr in m.get('primitives', []):
            a = acc[pr['attributes']['POSITION']]
            for i in range(3):
                lo[i] = min(lo[i], a['min'][i])
                hi[i] = max(hi[i], a['max'][i])
    return {
        'file': os.path.basename(path), 'bytes': len(data), 'kb': round(len(data) / 1024, 1),
        'tris': tris, 'verts': verts,
        'meshes': len(js.get('meshes', [])), 'primitives': sum(len(m['primitives']) for m in js.get('meshes', [])),
        'materials': [m.get('name') for m in js.get('materials', [])],
        'nodes': [n.get('name') for n in js.get('nodes', [])],
        'extensions': js.get('extensionsUsed', []), 'images': len(js.get('images', [])),
        'attributes': sorted({k for m in js.get('meshes', []) for pr in m['primitives'] for k in pr['attributes']}),
        'bbox_yup_min': [round(v, 4) for v in lo], 'bbox_yup_max': [round(v, 4) for v in hi],
        'generator': js.get('asset', {}).get('generator'),
    }

# ───────────────────────── 剖面／外形小工具 ─────────────────────────
def smooth_profile(pts, sub=3):
    """把車削剖面補成平滑曲線（Catmull-Rom）。pts＝[(r, z) 或 (r, z, 'c')]，帶 'c' 的點是轉角（保持銳利）。"""
    runs, cur = [], []
    for p in pts:
        cur.append((p[0], p[1]))
        if len(p) > 2 and len(cur) > 1:
            runs.append(cur)
            cur = [(p[0], p[1])]
    if len(cur) > 1:
        runs.append(cur)
    out = []
    for run in runs:
        if len(run) < 3:
            seg = run
        else:
            seg = []
            P = [run[0]] + run + [run[-1]]
            for i in range(1, len(P) - 2):
                p0, p1, p2, p3 = P[i - 1], P[i], P[i + 1], P[i + 2]
                for k in range(sub):
                    t = k / sub
                    t2, t3 = t * t, t * t * t
                    seg.append(tuple(0.5 * ((2 * p1[j]) + (-p0[j] + p2[j]) * t + (2 * p0[j] - 5 * p1[j] + 4 * p2[j] - p3[j]) * t2
                                            + (-p0[j] + 3 * p1[j] - 3 * p2[j] + p3[j]) * t3) for j in range(2)))
            seg.append(run[-1])
        if out and seg and abs(out[-1][0] - seg[0][0]) < 1e-9 and abs(out[-1][1] - seg[0][1]) < 1e-9:
            seg = seg[1:]
        out.extend(seg)
    return [(max(0.0, r), z) for r, z in out]

def arch_outline(w, spring, n=12, base=0.0, cx=0.0):
    """尖拱（等邊尖拱）外形，逆時針 [(x, z), …]：寬 w、起拱線高 spring（從 base 算起）、每側圓弧 n 段。頂點高 = spring + w·sin60°。"""
    h = w / 2
    pts = [(cx - h, base), (cx + h, base)]
    for i in range(n + 1):                      # 右弧：圓心在左起拱點，0° → 60°
        a = math.radians(60) * i / n
        pts.append((cx - h + w * math.cos(a), base + spring + w * math.sin(a)))
    for i in range(1, n + 1):                   # 左弧：圓心在右起拱點，120° → 180°
        a = math.radians(120 + 60 * i / n)
        pts.append((cx + h + w * math.cos(a), base + spring + w * math.sin(a)))
    return pts

def circle_outline(r, n=24, cx=0.0, cz=0.0):
    return [(cx + r * math.cos(TAU * i / n), cz + r * math.sin(TAU * i / n)) for i in range(n)]

def rounded_rect_outline(w, d, r, n=4):
    """圓角矩形外形（XY 平面，逆時針）。"""
    pts = []
    for cx, cy, a0 in ((w / 2 - r, d / 2 - r, 0), (-w / 2 + r, d / 2 - r, 90), (-w / 2 + r, -d / 2 + r, 180), (w / 2 - r, -d / 2 + r, 270)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((cx + r * math.cos(a), cy + r * math.sin(a)))
    return pts

def duplicate(obj, name=None, linked=False):
    o = obj.copy()
    if not linked:
        o.data = obj.data.copy()
    if name:
        o.name = name
    link(o)
    return o

def rotate_z(obj, deg):
    obj.rotation_euler = (obj.rotation_euler[0], obj.rotation_euler[1], obj.rotation_euler[2] + math.radians(deg))
    return obj

def empty(name, loc=(0, 0, 0), rot_deg=(0, 0, 0)):
    e = bpy.data.objects.new(name, None)
    e.location = loc
    e.rotation_euler = tuple(math.radians(a) for a in rot_deg)
    link(e)
    return e

def remove(*objs):
    for o in objs:
        if o is not None:
            bpy.data.objects.remove(o, do_unlink=True)

# ───────────────────────── Blender 端預覽算圖（品管截圖用，不是成品） ─────────────────────────
def preview(path, objs=None, size=640, samples=32, view=(1.0, -1.35, 0.75), clay=False, bg=0.18):
    """用 Cycles（CPU）算一張預覽圖。objs＝要框進畫面的物件（預設全部網格）。clay=True＝灰模，專看形體與法線。
    無頭機器沒有 GPU：640px／32 samples 約 5–15 秒。"""
    s = bpy.context.scene
    s.render.engine = 'CYCLES'
    s.cycles.device = 'CPU'
    s.cycles.samples = samples
    s.cycles.use_denoising = False
    s.render.resolution_x = s.render.resolution_y = size
    s.render.resolution_percentage = 100
    s.view_settings.view_transform = 'AgX' if 'AgX' in [i.identifier for i in s.view_settings.bl_rna.properties['view_transform'].enum_items] else s.view_settings.view_transform
    objs = objs or [o for o in s.objects if o.type == 'MESH' and not o.hide_render]
    pts = [o.matrix_world @ Vector(c) for o in objs for c in o.bound_box]
    lo = Vector([min(p[i] for p in pts) for i in range(3)])
    hi = Vector([max(p[i] for p in pts) for i in range(3)])
    c = (lo + hi) / 2
    rad = (hi - lo).length / 2
    made = []
    cam = bpy.data.objects.new('CAM_Preview', bpy.data.cameras.new('CAM_Preview'))
    link(cam); made.append(cam)
    cam.data.lens = 70
    d = Vector(view).normalized()
    fov = 2 * math.atan(18.0 / cam.data.lens)
    cam.location = c + d * (rad / math.sin(fov / 2) * 0.92)
    cam.rotation_euler = (c - cam.location).to_track_quat('-Z', 'Y').to_euler()
    cam.data.clip_start = 0.001
    cam.data.clip_end = 1000
    s.camera = cam
    for nm, dirv, energy, sz, col in (('LGT_Key', (0.6, -0.9, 1.1), 3.2, 0.25, (1.0, 0.96, 0.9)), ('LGT_Fill', (-1.0, -0.4, 0.5), 1.0, 0.6, (0.85, 0.9, 1.0)), ('LGT_Rim', (-0.3, 1.0, 0.8), 2.6, 0.2, (1, 1, 1))):
        L = bpy.data.objects.new(nm, bpy.data.lights.new(nm, 'SUN'))
        L.data.energy = energy
        L.data.angle = sz
        L.data.color = col
        L.rotation_euler = Vector(dirv).normalized().to_track_quat('Z', 'Y').to_euler()
        link(L); made.append(L)
    w = bpy.data.worlds.new('W_Preview')
    w.color = (bg, bg, bg)
    try:
        w.use_nodes = True
        w.node_tree.nodes['Background'].inputs[0].default_value = (bg, bg, bg, 1)
        w.node_tree.nodes['Background'].inputs[1].default_value = 1.0
    except Exception:
        pass
    s.world = w
    floor = None
    if True:
        bm = bmesh.new()
        bmesh.ops.create_grid(bm, x_segments=1, y_segments=1, size=rad * 12)
        floor = bm_obj('PreviewFloor', bm, mat('plaster_previewfloor', color='#4a4a4e'))
        floor.location = (c.x, c.y, lo.z - 1e-4)
        made.append(floor)
    saved = None
    if clay:
        cm = mat('plaster_clay', color='#b9b6b0')
        saved = [(o, [m for m in o.data.materials]) for o in objs]
        for o in objs:
            for i in range(len(o.data.materials)):
                o.data.materials[i] = cm
    s.render.filepath = path
    bpy.ops.render.render(write_still=True)
    if saved:
        for o, ms in saved:
            for i, m in enumerate(ms):
                o.data.materials[i] = m
    for o in made:
        bpy.data.objects.remove(o, do_unlink=True)
    return path


# ───────────────────────── 批次建模主程式 ─────────────────────────
def run(builders, out_dir, argv=None, preview_size=512, preview_samples=24):
    """每支建模腳本的 main：builders＝{'鍵': ('檔名（不含 .glb）', 建模函式)}。
    建模函式不收參數，回傳 (要匯出的物件清單, 選項 dict)；選項：max_tris（預算）、closed（要不要檢查封閉，預設 True）、
    view／view2（預覽圖的視角）、layout=(欄數, x 間距, z 間距)（多個物件疊在原點時，預覽圖排成格子）。
    命令列：不給參數＝全部重建；給鍵名＝只做那幾個；--preview＝另外用 Cycles 算兩張預覽圖（彩色＋灰模）到 <out_dir>/_preview/。
    每個資產：reset() → 建模 → qa() → export_glb() → 寫進 <out_dir>/report.json。有問題清單就以結束碼 1 結束。"""
    argv = sys.argv[1:] if argv is None else argv
    want = [a for a in argv if not a.startswith('--')] or list(builders)
    do_preview = '--preview' in argv
    os.makedirs(out_dir, exist_ok=True)
    report_path = os.path.join(out_dir, 'report.json')
    report = json.load(open(report_path, encoding='utf8')) if os.path.exists(report_path) else {}
    bad = 0
    for key in want:
        fname, fn = builders[key]
        t0 = time.time()
        reset()
        res = fn()
        objs, opt = res if isinstance(res, tuple) else (res, {})
        meshes = [o for o in objs if o.type == 'MESH']
        entry = {'objects': [], 'issues': []}
        for o in meshes:
            s, issues = qa(o, max_tris=opt.get('max_tris'), closed=opt.get('closed', True))
            entry['objects'].append(s)
            entry['issues'] += ['%s：%s' % (o.name, i) for i in issues]
        info = export_glb(os.path.join(out_dir, fname + '.glb'), objs)
        if info['kb'] > 300:
            entry['issues'].append('檔案 %.0f KB 超過 300 KB' % info['kb'])
        entry['glb'] = info
        entry['seconds'] = round(time.time() - t0, 2)
        report[fname] = entry
        bad += 1 if entry['issues'] else 0
        print('▶ %-28s %6d tris %7.1f KB  %d 個 draw call  材質=%s  問題=%s' % (fname, info['tris'], info['kb'], info['primitives'], info['materials'], entry['issues'] or '無'))
        if do_preview:
            pdir = os.path.join(out_dir, '_preview')
            os.makedirs(pdir, exist_ok=True)
            if opt.get('layout'):
                cols, dx, dz = opt['layout']
                for i, o in enumerate(meshes):
                    o.location = ((i % cols - (cols - 1) / 2) * dx, 0, -(i // cols) * dz)
                bpy.context.view_layer.update()
            preview(os.path.join(pdir, fname + '.png'), meshes, size=preview_size, samples=preview_samples, view=opt.get('view', (1.0, -1.35, 0.75)))
            preview(os.path.join(pdir, fname + '_clay.png'), meshes, size=preview_size, samples=preview_samples, clay=True, view=opt.get('view2', (-1.2, -1.0, 0.45)))
    json.dump(report, open(report_path, 'w', encoding='utf8'), ensure_ascii=False, indent=1)
    return bad
