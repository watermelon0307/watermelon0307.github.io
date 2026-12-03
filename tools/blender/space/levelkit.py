"""WARMTH 3D SPACE · 樓層共用零件（第三輪：閣樓、花園、地下收藏室、娃娃屋剖面）。
每間房的 <房間>/levels.py 用它蓋三個新樓層：
  lv_<層>.glb        建築：節點 W_<牆>（back/front/left/right，原點在地板高度，網頁端朝鏡頭降低）＋其餘（地板、固定擺設，網頁端依材質合併）
  lv_<層>_<家具>.glb 家具：原點在接地面中心；會動的零件原點在轉軸（名稱帶 lid／door／drawer／page／wheel…，網頁端不合併）
  px_<層>.glb        剖面圖用的簡化模型：頂點色（材質換成這間房的色票）、減面、只有兩個材質（px＝一般、pxglow＝發光），已經擺在世界座標
  px_link.glb        剖面圖裡把四層連起來的東西：主屋地基、上閣樓的樓梯、下地下室的梯子、門口到花園的踏石
座標：Blender Z 向上、正面朝 -Y（匯出後 three.js 的 +Z）；樓層內容用「這一層的區域座標」（地板中心＝原點），網頁端搬到 space-levels.js 的 LAYOUT 位置。"""
import sys, os, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from archkit import *

# 世界座標（three.js）→ 每層的原點，和 os/space-levels.js 的 LAYOUT 一致
reset = B.reset
LAYOUT = {'attic': (0.0, 5.8, 0.0), 'main': (0.0, 0.0, 0.0), 'garden': (0.0, -0.32, 6.95), 'cellar': (0.0, -6.1, 6.95)}


def to_bl(c):
    """three.js 的 (x, y, z) → Blender 的 (x, -z, y)。"""
    return (c[0], -c[2], c[1])


# ───────────────────────── 牆：原點放在地板高度（網頁端 scale.y 往下壓） ─────────────────────────
def wall_node(parts, name, x=0.0, y=0.0, angle=35):
    o = mk([p for p in parts if p is not None], name, angle=angle)
    pivot(o, (x, y, 0.0))
    return o


# ───────────────────────── 簡化模型（剖面圖） ─────────────────────────
def _pal(name, pal):
    if name in pal:
        return pal[name]
    k = name.split('_')[0]
    return pal.get(k, pal.get('*', '#9a9aa0'))


def _glow(name, pal):
    return name.startswith('emissive') or name in pal.get('_glow', ())


def proxy(path, objs, pal, offset=(0, 0, 0), ratio=0.3, drop=(), squash=(), squash_to=0.12, min_dim=0.0, target=6000):
    """把 objs 複製一份 → 依材質名稱上頂點色 → 發光面分開 → 減面 → 搬到世界座標 → 匯出 px_*.glb。原物件不動。
    drop＝不收的物件名稱（剖面時朝鏡頭的牆）；squash＝壓低成矮牆的物件名稱（只留 squash_to 的高度）；pal['_skip']＝不收的材質（玻璃）。"""
    base, glow = [], []
    bpy.context.view_layer.update()
    skipm = set(pal.get('_skip', ()))
    for o in objs:
        if o.type != 'MESH' or o.name in drop:
            continue
        c = o.copy()
        c.data = o.data.copy()
        B.link(c)
        if c.modifiers:
            B.apply(c)
        c.data.transform(o.matrix_world)
        c.matrix_world = Matrix.Identity(4)
        if min_dim:
            d = c.dimensions
            if max(d) < min_dim:
                B.remove(c)
                continue
        if skipm:
            mats0 = [m.name if m else '' for m in c.data.materials]
            bad = [p.index for p in c.data.polygons if mats0 and mats0[p.material_index] in skipm]
            if bad:
                bm = bmesh.new(); bm.from_mesh(c.data); bm.faces.ensure_lookup_table()
                bs = set(bad)
                bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index in bs], context='FACES')
                bm.to_mesh(c.data); bm.free()
            if not len(c.data.polygons):
                B.remove(c)
                continue
        if o.name in squash:
            zs = [v.co.z for v in c.data.vertices]
            z0 = min(zs)
            for v in c.data.vertices:
                v.co.z = z0 + (v.co.z - z0) * squash_to
        me = c.data
        ca = me.color_attributes.new('Col', 'FLOAT_COLOR', 'CORNER')
        mats = [m.name if m else '' for m in me.materials]
        gl_faces = []
        for p in me.polygons:
            mn = mats[p.material_index] if mats else ''
            rgb = B.srgb_to_linear(_pal(mn, pal))
            for li in p.loop_indices:
                ca.data[li].color = (rgb[0], rgb[1], rgb[2], 1.0)
            if _glow(mn, pal):
                gl_faces.append(p.index)
        me.color_attributes.active_color = ca
        if gl_faces:
            g = c.copy(); g.data = c.data.copy(); B.link(g)
            bm = bmesh.new(); bm.from_mesh(g.data); bm.faces.ensure_lookup_table()
            gs = set(gl_faces)
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index not in gs], context='FACES')
            bm.to_mesh(g.data); bm.free()
            glow.append(g)
            bm = bmesh.new(); bm.from_mesh(c.data); bm.faces.ensure_lookup_table()
            bmesh.ops.delete(bm, geom=[f for f in bm.faces if f.index in gs], context='FACES')
            bm.to_mesh(c.data); bm.free()
        base.append(c)
    out = []
    for lst, nm, mname in ((base, 'PX', 'px'), (glow, 'PXGLOW', 'pxglow')):
        lst = [o for o in lst if len(o.data.polygons)]
        if not lst:
            continue
        j = B.join(lst, nm)
        j.data.materials.clear()
        j.data.materials.append(B.mat(mname, '#ffffff', emission='#ffffff' if mname == 'pxglow' else None))
        for p in j.data.polygons:
            p.material_index = 0
        if mname == 'px':
            bm = bmesh.new(); bm.from_mesh(j.data)
            bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=2e-3)
            bmesh.ops.triangulate(bm, faces=bm.faces[:])
            n = len(bm.faces)
            bm.to_mesh(j.data); bm.free()
            r = min(ratio, target / max(1, n)) if target else ratio
            if r < 1:
                B.decimate(j, r)
                B.apply(j)
        ox, oy, oz = to_bl(offset)
        for v in j.data.vertices:
            v.co.x += ox; v.co.y += oy; v.co.z += oz
        j.data.update()
        out.append(j)
    export_colored(path, out)
    return out


def export_colored(path, objs):
    """匯出帶頂點色（COLOR_0）的 GLB（B.export_glb 不匯頂點色）。"""
    os.makedirs(os.path.dirname(os.path.abspath(path)), exist_ok=True)
    for o in bpy.context.scene.objects:
        o.select_set(False)
    for o in objs:
        o.hide_set(False); o.select_set(True)
        if o.type == 'MESH':
            o.data.validate()
    bpy.context.view_layer.objects.active = objs[0]
    kw = dict(filepath=path, export_format='GLB', use_selection=True, check_existing=False, export_apply=True, export_yup=True,
              export_cameras=False, export_lights=False, export_animations=False, export_skins=False, export_morph=False,
              export_draco_mesh_compression_enable=False, export_materials='EXPORT', export_image_format='NONE',
              export_texcoords=False, export_normals=False, export_tangents=False, export_extras=False)   # 不帶法線：網頁端 flatShading 用螢幕空間算面法線（檔案小一半，頂點也能共用）
    try:
        bpy.ops.export_scene.gltf(**kw, export_vertex_color='ACTIVE', export_all_vertex_colors=False)
    except TypeError:
        try:
            bpy.ops.export_scene.gltf(**kw, export_vertex_color='ACTIVE')
        except TypeError:
            bpy.ops.export_scene.gltf(**kw, export_colors=True)
    return B.glb_info(path)


try:
    from mathutils import Matrix
except Exception:  # pragma: no cover
    Matrix = None


# ───────────────────────── 常用的建築零件 ─────────────────────────
def planks(name, x0, x1, y0, y1, mat, w=0.18, th=0.05, z=0.0, gap=0.006, along='X', bev=0.004, jitter=0.0, seed=3, mats=None):
    """木地板／牆板：一條一條的板（along＝板的長邊方向），頂面在 z。mats＝輪流使用的材質（深淺交錯）。"""
    rnd = random.Random(seed)
    ps = []
    if along == 'X':
        n = max(1, int((y1 - y0) / w))
        ww = (y1 - y0) / n
        for i in range(n):
            m = mats[i % len(mats)] if mats else mat
            yc = y0 + (i + 0.5) * ww
            seg = [x0, x1]
            if jitter:   # 板的接縫錯開
                cut = x0 + (x1 - x0) * (0.3 + rnd.random() * 0.4)
                seg = [x0, cut, x1]
            for a, b in zip(seg[:-1], seg[1:]):
                ps.append(bx(name, b - a - gap, ww - gap, th, (a + b) / 2, yc, z - th / 2, m, bev=bev, uv=0.9))
    else:
        n = max(1, int((x1 - x0) / w))
        ww = (x1 - x0) / n
        for i in range(n):
            m = mats[i % len(mats)] if mats else mat
            xc = x0 + (i + 0.5) * ww
            ps.append(bx(name, ww - gap, y1 - y0 - gap, th, xc, (y0 + y1) / 2, z - th / 2, m, bev=bev, uv=0.9))
    return ps


def strata(name, x0, x1, y0, y1, z0, z1, layers, wob=0.05, seed=5, open_top=False, face='-y'):
    """土層塊：layers＝[(到哪個高度, 材質)…] 由下往上；每一層是一塊方塊。face＝小石頭露在哪一面（剖面圖朝鏡頭的那一面：'-y' 正面、'-x' 左側）。"""
    rnd = random.Random(seed)
    ps = []
    zb = z0
    for zt, m in layers:
        zt = min(zt, z1)
        if zt <= zb:
            continue
        o = bx(name, x1 - x0, y1 - y0, zt - zb, (x0 + x1) / 2, (y0 + y1) / 2, (zb + zt) / 2, m, bev=0.02, uv=0.8)
        ps.append(o)
        zb = zt
    span = (x1 - x0) if face in ('-y', '+y') else (y1 - y0)
    for i in range(int(span * 2.2)):   # 埋在土裡的小石頭（從切面露出來）
        t = rnd.random()
        z = z0 + 0.06 + rnd.random() * max(0.05, z1 - z0 - 0.2)
        r = 0.04 + rnd.random() * 0.07
        if face in ('-y', '+y'):
            p, sc = (x0 + t * (x1 - x0), (y0 - r * 0.25) if face == '-y' else (y1 + r * 0.25), z), (1.3, 0.6, 0.8)
        else:
            p, sc = ((x0 - r * 0.25) if face == '-x' else (x1 + r * 0.25), y0 + t * (y1 - y0), z), (0.6, 1.3, 0.8)
        s = B.uvsphere('pebble', r, (0, 0, 0), 7, 5, layers[0][1] if rnd.random() < 0.5 else layers[min(1, len(layers) - 1)][1])
        s.scale = sc
        B.apply_transform(s)
        B.move(s, loc=p)
        ps.append(s)
    return ps


def stair(name, x, y, z0, z1, run, width, mat, axis='+Y', steps=None, stringer=None, rail=None, post=None):
    """直跑樓梯：從 (x, y, z0) 往 axis 方向走 run 公尺、爬到 z1。stringer＝側板材質，rail＝扶手材質。"""
    n = steps or max(3, int(abs(z1 - z0) / 0.19))
    rise, step = (z1 - z0) / n, run / n
    sgn = 1 if axis[0] == '+' else -1
    ax = axis[1]
    ps = []
    for i in range(n):
        d = sgn * (i + 0.5) * step
        cx, cy = (x + d, y) if ax == 'X' else (x, y + d)
        sx, sy = (step + 0.02, width) if ax == 'X' else (width, step + 0.02)
        ps.append(bx(name, sx, sy, 0.05, cx, cy, z0 + (i + 1) * rise - 0.025, mat, bev=0.008, uv=0.9))
    if stringer:
        L = math.hypot(run, z1 - z0)
        ang = math.degrees(math.atan2(z1 - z0, run))
        for side in (-1, 1):
            if ax == 'X':
                o = slab(name + 's', (L + 0.1, 0.05, 0.22), (x + sgn * run / 2, y + side * (width / 2 + 0.03), (z0 + z1) / 2 - 0.05), stringer, -ang * sgn, 'Y')
            else:
                o = slab(name + 's', (0.05, L + 0.1, 0.22), (x + side * (width / 2 + 0.03), y + sgn * run / 2, (z0 + z1) / 2 - 0.05), stringer, ang * sgn, 'X')
            ps.append(o)
    if rail:
        for side in (-1,) if post == 'one' else (-1, 1):
            pts = []
            for i in range(0, n + 1, max(1, n // 4)):
                d = sgn * i * step
                px, py = (x + d, y + side * (width / 2 + 0.03)) if ax == 'X' else (x + side * (width / 2 + 0.03), y + d)
                pz = z0 + i * rise
                ps.append(cyl(name + 'p', 0.018, 0.86, (px, py, pz), rail, 10, uv=None))
                pts.append((px, py, pz + 0.86))
            if len(pts) > 1:
                ps.append(tube(name + 'r', pts, 0.022, rail, res=4, kind='POLY'))
    return ps


def spiral(name, x, y, z0, z1, r, mat, core_mat, rail_mat, turns=1.25, a0=0.0, n=None):
    """螺旋梯：中柱＋扇形踏板＋外圈扶手。"""
    n = n or max(8, int(abs(z1 - z0) / 0.2))
    ps = [cyl(name + 'c', 0.07, z1 - z0 + 0.9, (x, y, z0), core_mat, 16, uv=None)]
    rail = []
    for i in range(n):
        a = a0 + TAU * turns * i / n
        z = z0 + (z1 - z0) * (i + 1) / n
        w = TAU * turns / n * 1.15
        verts = [(x, y, z), (x + r * math.cos(a - w / 2), y + r * math.sin(a - w / 2), z), (x + r * math.cos(a + w / 2), y + r * math.sin(a + w / 2), z)]
        o = B.mesh_obj(name + 't', verts + [(vx, vy, vz - 0.045) for vx, vy, vz in verts], [(0, 1, 2), (3, 5, 4), (0, 3, 4, 1), (1, 4, 5, 2), (2, 5, 3, 0)], mat)
        B.fix_normals(o)
        ps.append(o)
        rx, ry = x + (r - 0.04) * math.cos(a), y + (r - 0.04) * math.sin(a)
        if i % 2 == 0:
            ps.append(cyl(name + 'b', 0.012, 0.85, (rx, ry, z), rail_mat, 8, uv=None))
        rail.append((rx, ry, z + 0.85))
    ps.append(tube(name + 'h', rail, 0.02, rail_mat, res=3))
    return ps


def ladder(name, x, y, z0, z1, mat, w=0.46, rung=0.28, r=0.025, lean=0.0, rails=None):
    ps = []
    for s in (-1, 1):
        ps.append(tube(name + 'r', [(x + s * w / 2, y, z0), (x + s * w / 2, y + lean, z1)], r * 1.3, rails or mat, res=2, kind='POLY'))
    n = int((z1 - z0) / rung)
    for i in range(1, n + 1):
        z = z0 + i * rung
        yy = y + lean * (z - z0) / (z1 - z0)
        c = cyl(name + 'g', r, w, (0, 0, 0), mat, 10, uv=None)
        B.move(c, rot_deg=(0, 90, 0), loc=(x - w / 2, yy, z))
        ps.append(c)
    return ps


def hatch(name, x, y, z, w, d, frame_mat, leaf_mat, ring_mat):
    """地上的掀蓋門（地窖口）：框＋門板（原點在鉸鏈，名稱帶 lid）＋拉環。"""
    fr = [bx(name + 'f', w + 0.12, 0.06, 0.06, x, y - d / 2 - 0.03, z, frame_mat, uv=0.8), bx(name + 'f', w + 0.12, 0.06, 0.06, x, y + d / 2 + 0.03, z, frame_mat, uv=0.8),
          bx(name + 'f', 0.06, d, 0.06, x - w / 2 - 0.03, y, z, frame_mat, uv=0.8), bx(name + 'f', 0.06, d, 0.06, x + w / 2 + 0.03, y, z, frame_mat, uv=0.8)]
    leaf = [bx('lid', w, d, 0.045, x, y, z + 0.01, leaf_mat, bev=0.006, uv=0.8)]
    for k in (-1, 1):
        leaf.append(bx('lidband', w + 0.01, 0.05, 0.012, x, y + k * d * 0.3, z + 0.038, ring_mat, bev=0.003, uv=None))
    ring = ring3d('lidring', [(0.05, -0.008), (0.065, -0.008), (0.065, 0.008), (0.05, 0.008)], 18, ring_mat)
    B.move(ring, loc=(x, y - d * 0.32, z + 0.045))
    leaf.append(ring)
    lid = mk(leaf, name + '_lid')
    pivot(lid, (x, y + d / 2, z + 0.03))
    return mk(fr, name + '_frame'), lid


# ───────────────────────── 常用的擺設 ─────────────────────────
def lantern(name, x, y, z, mat, glass='clearGlass', glow='emissive_warm', s=1.0, hang=None, chain=None):
    """提燈：底座＋四根柱＋玻璃罩＋燈芯（發光）＋頂蓋與提環。hang＝(頂點高度) 會加一條鍊子掛上去。"""
    ps = [lat(name + 'b', [(0.0, 0), (0.09 * s, 0), (0.1 * s, 0.03 * s), (0.08 * s, 0.05 * s), (0.0, 0.05 * s)], mat, 20, sub=0)]
    for k in range(4):
        a = TAU * (k + 0.5) / 4
        ps.append(cyl(name + 'p', 0.008 * s, 0.22 * s, (0.072 * s * math.cos(a), 0.072 * s * math.sin(a), 0.05 * s), mat, 6, uv=None))
    ps.append(cyl(name + 'g', 0.068 * s, 0.2 * s, (0, 0, 0.06 * s), glass, 16, uv=None))
    ps.append(B.uvsphere(name + 'f', 0.03 * s, (0, 0, 0.15 * s), 10, 6, glow))
    ps.append(lat(name + 't', [(0.0, 0.27 * s), (0.1 * s, 0.27 * s), (0.06 * s, 0.33 * s), (0.02 * s, 0.36 * s), (0.0, 0.37 * s)], mat, 20, sub=0))
    ring = ring3d(name + 'r', [(0.035 * s, -0.006 * s), (0.045 * s, -0.006 * s), (0.045 * s, 0.006 * s), (0.035 * s, 0.006 * s)], 14, mat)
    B.move(ring, loc=(0, 0, 0.41 * s), rot_deg=(90, 0, 0))
    ps.append(ring)
    if hang:
        ps.append(cyl(name + 'ch', 0.006, hang - (z + 0.45 * s), (0, 0, 0.45 * s), chain or mat, 6, uv=None))
    o = mk(ps, name)
    B.move(o, loc=(x, y, z))
    return o


def barrel(name, x, y, z, r=0.3, h=0.8, wood='oak', hoop='iron', staves=16, lying=False, rot=0.0):
    prof = [(0.0, 0), (r * 0.86, 0), (r, h * 0.5), (r * 0.86, h), (0.0, h)]
    o = lat(name, prof, wood, staves * 2, radial=lambda i, t, rr, zz: rr * (1 - 0.012 * (1 + math.cos(t * staves)) * 0.5), sub=3)
    ps = [o]
    for zz in (0.1, 0.28, 0.72, 0.9):
        rr = r * (0.86 + 0.14 * math.sin(math.pi * zz)) + 0.006
        ps.append(ring3d(name + 'h', [(rr - 0.004, zz * h - 0.018), (rr + 0.006, zz * h - 0.018), (rr + 0.006, zz * h + 0.018), (rr - 0.004, zz * h + 0.018)], staves * 2, hoop))
    b = mk(ps, name)
    if lying:
        B.move(b, rot_deg=(90, 0, rot), loc=(x, y, z + r * 0.9))
    else:
        B.move(b, rot_deg=(0, 0, rot), loc=(x, y, z))
    return b


def crate(name, x, y, z, sx, sy, sz, wood, edge=None, rot=0.0):
    ps = [bx(name, sx, sy, sz, 0, 0, sz / 2, wood, bev=0.012, uv=0.7)]
    e = edge or wood
    t = 0.035
    for zz in (t / 2, sz - t / 2):
        ps.append(bx(name + 'e', sx + 0.012, sy + 0.012, t, 0, 0, zz, e, bev=0.004, uv=0.7))
    for sxn in (-1, 1):
        for syn in (-1, 1):
            ps.append(bx(name + 'c', t, t, sz, sxn * (sx / 2 - t / 2 + 0.006), syn * (sy / 2 - t / 2 + 0.006), sz / 2, e, bev=0.004, uv=0.7))
    o = mk(ps, name)
    B.move(o, rot_deg=(0, 0, rot), loc=(x, y, z))
    return o


def frame_pic(name, x, y, z, w, h, frame_mat, pic_mat, depth=0.035, rot=0.0, border=0.035):
    """畫框（貼在 -Y 朝外的牆面上）：框條＋畫面（pic_mat 給 canvas_* 或 paper_*）。"""
    ps = [bx(name + 'p', w - border, 0.01, h - border, 0, -depth / 2 - 0.002, 0, pic_mat, bev=0.001, uv=None)]
    for sx, sz, px, pz in ((w, border, 0, h / 2 - border / 2), (w, border, 0, -h / 2 + border / 2), (border, h, w / 2 - border / 2, 0), (border, h, -w / 2 + border / 2, 0)):
        ps.append(bx(name + 'f', sx, depth, sz, px, 0, pz, frame_mat, bev=0.005, uv=None))
    o = mk(ps, name)
    B.move(o, rot_deg=(0, 0, rot), loc=(x, y, z))
    return o


def rock(name, x, y, z, r, mat, seed=1, squash=0.6, lump=0.25, seg=14):
    rnd = random.Random(seed)
    ph = [rnd.random() * 6 for _ in range(6)]
    o = B.uvsphere(name, r, (0, 0, 0), seg, max(6, seg // 2), mat)
    for v in o.data.vertices:
        d = v.co.normalized() if v.co.length else v.co
        k = 1 + lump * (math.sin(d.x * 3.1 + ph[0]) * math.sin(d.y * 2.7 + ph[1]) + 0.5 * math.sin(d.z * 4.3 + ph[2]))
        v.co *= k
        v.co.z *= squash
    o.data.update()
    B.move(o, loc=(x, y, z + r * squash * 0.55))
    B.shade(o, 50)
    return o


def cushion(name, x, y, z, sx, sy, sz, mat, rot=0.0, puff=0.35):
    o = rbox(name, (sx, sy, sz), (0, 0, 0), mat, bev=min(sx, sy, sz) * 0.42, seg=3, uv=0.6)
    B.apply(o)
    for v in o.data.vertices:
        k = 1 - (abs(v.co.x) / (sx / 2)) ** 2 * puff * 0.5 - (abs(v.co.y) / (sy / 2)) ** 2 * puff * 0.5
        v.co.z *= max(0.45, k)
    o.data.update()
    B.move(o, rot_deg=(0, 0, rot), loc=(x, y, z + sz / 2))
    B.shade(o, 60)
    return o


def book(name, x, y, z, w, d, h, cover, pages='ceramic_paper', rot=0.0, lie=False):
    ps = [bx(name + 'c', w, d, h, 0, 0, h / 2, cover, bev=0.004, uv=None), bx(name + 'p', w - 0.012, d + 0.004, h - 0.012, 0.004, 0, h / 2, pages, bev=0, uv=None)]
    o = mk(ps, name)
    if lie:
        B.move(o, rot_deg=(0, 90, rot), loc=(x, y, z + w / 2))
    else:
        B.move(o, rot_deg=(0, 0, rot), loc=(x, y, z))
    return o


def shelf_books(name, x0, x1, y, z, covers, seed=7, hmin=0.18, hmax=0.27, depth=0.17, pages='ceramic_paper'):
    rnd = random.Random(seed)
    ps, x = [], x0
    while x < x1 - 0.03:
        w = 0.025 + rnd.random() * 0.03
        h = hmin + rnd.random() * (hmax - hmin)
        if rnd.random() < 0.12 and x < x1 - 0.2:   # 偶爾斜靠或空一格
            x += 0.05
            continue
        ps.append(book(name, x + w / 2, y, z, w, depth, h, covers[int(rnd.random() * len(covers))], pages=pages))
        x += w + 0.004
    return ps


def bottle(name, x, y, z, h, glass, cork='oak_bleach', inner=None, rot=0.0, lie=False):
    prof = [(0.0, 0), (0.05 * h / 0.28, 0), (0.055 * h / 0.28, 0.02 * h / 0.28), (0.055 * h / 0.28, 0.17 * h / 0.28), (0.022 * h / 0.28, 0.22 * h / 0.28), (0.018 * h / 0.28, h), (0.0, h)]
    ps = [lat(name + 'g', prof, glass, 18, sub=2)]
    ps.append(cyl(name + 'k', 0.016 * h / 0.28, 0.035 * h / 0.28, (0, 0, h - 0.005), cork, 10, uv=None))
    if inner:   # 瓶中信：捲起來的紙
        c = cyl(name + 'i', 0.016 * h / 0.28, 0.12 * h / 0.28, (0, 0, 0), inner, 10, uv=None)
        B.move(c, rot_deg=(0, 70, 0), loc=(0.02, 0, 0.06 * h / 0.28))
        ps.append(c)
    o = mk(ps, name)
    if lie:
        B.move(o, rot_deg=(0, 90, rot), loc=(x, y, z + 0.05 * h / 0.28))
    else:
        B.move(o, rot_deg=(0, 0, rot), loc=(x, y, z))
    return o


def chest(name, mat, band, lock, w=0.9, d=0.55, h=0.42, lid_h=0.2, inner='velvet', fill=None):
    """寶箱／行李箱：箱身＋弧形箱蓋（原點在後緣鉸鏈，名稱 *_lid）＋金屬包角與鎖。回傳 (箱身, 箱蓋)。"""
    ps = [bx('body', w, d, h, 0, 0, h / 2, mat, bev=0.012, uv=0.7)]
    ps.append(bx('in', w - 0.07, d - 0.07, 0.02, 0, 0, h - 0.03, inner, bev=0.004, uv=0.5))
    for sx in (-1, 1):
        ps.append(bx('band', 0.05, d + 0.014, h + 0.004, sx * (w / 2 - 0.12), 0, h / 2, band, bev=0.004, uv=None))
        for sy in (-1, 1):
            ps.append(bx('corner', 0.07, 0.07, 0.06, sx * (w / 2 - 0.03), sy * (d / 2 - 0.03), 0.03, band, bev=0.006, uv=None))
    ps.append(bx('lock', 0.1, 0.03, 0.12, 0, -d / 2 - 0.012, h - 0.07, lock, bev=0.008, uv=None))
    if fill:
        ps += fill
    body = mk(ps, name)
    # 弧形箱蓋：半圓柱（沿 X）
    n = 14
    verts, faces = [], []
    for i in range(n + 1):
        a = math.pi * i / n
        yy, zz = -math.cos(a) * d / 2, math.sin(a) * lid_h
        verts += [(-w / 2, yy, h + zz), (w / 2, yy, h + zz)]
    for i in range(n):
        a = 2 * i
        faces.append((a, a + 2, a + 3, a + 1))
    lid = B.mesh_obj('lidshell', verts, faces, mat)
    B.solidify(lid, 0.03)
    B.apply(lid)
    B.uv_box(lid, 0.7)
    lps = [lid]
    for sx in (-1, 1):
        ring = ring3d('lidband', [(lid_h * 1.0 - 0.005, -0.025), (lid_h * 1.0 + 0.02, -0.025), (lid_h * 1.0 + 0.02, 0.025), (lid_h * 1.0 - 0.005, 0.025)], 24, band)
        for v in ring.data.vertices:   # 壓成箱蓋的弧度（橢圓）
            v.co.y *= (d / 2 + 0.02) / (lid_h + 0.02)
        ring.data.update()
        B.move(ring, rot_deg=(0, 90, 0), loc=(sx * (w / 2 - 0.12), 0, h))
        bm = bmesh.new(); bm.from_mesh(ring.data)
        bmesh.ops.delete(bm, geom=[v for v in bm.verts if v.co.z < h - 0.01], context='VERTS')
        bm.to_mesh(ring.data); bm.free()
        lps.append(ring)
    lps.append(bx('hasp', 0.07, 0.025, 0.1, 0, -d / 2 - 0.02, h + 0.01, lock, bev=0.006, uv=None))
    lidm = mk(lps, name + '_lid')
    pivot(lidm, (0, d / 2, h))
    return body, lidm


def vitrine(name, frame, glass, base, shelf, w=0.7, d=0.5, h=1.7, plinth=0.42, light='emissive_aqua', top='dome'):
    """玻璃展示櫃：實木／金屬底座＋四柱玻璃罩＋頂燈；回傳 (櫃體, 玻璃門 *_door)。"""
    ps = [bx('plinth', w, d, plinth, 0, 0, plinth / 2, base, bev=0.02, uv=0.7)]
    ps.append(bx('lip', w + 0.05, d + 0.05, 0.04, 0, 0, plinth + 0.02, frame, bev=0.008, uv=None))
    for sx in (-1, 1):
        for sy in (-1, 1):
            ps.append(bx('post', 0.03, 0.03, h - plinth - 0.08, sx * (w / 2 - 0.02), sy * (d / 2 - 0.02), (h + plinth) / 2 - 0.04, frame, bev=0.004, uv=None))
    ps.append(bx('shelf', w - 0.06, d - 0.06, 0.02, 0, 0, plinth + (h - plinth) * 0.45, shelf, bev=0.003, uv=None))
    ps.append(bx('cap', w + 0.04, d + 0.04, 0.05, 0, 0, h - 0.05, frame, bev=0.01, uv=None))
    ps.append(bx('glow', w - 0.12, d - 0.12, 0.012, 0, 0, h - 0.08, light, bev=0.003, uv=None))
    if top == 'dome':
        ps.append(lat('dome', [(0.0, h), (w * 0.32, h), (w * 0.26, h + 0.08), (w * 0.06, h + 0.14), (0.0, h + 0.15)], frame, 24, sub=2))
    # 側面與後面的玻璃（一片一片，薄）
    gz0, gz1 = plinth + 0.04, h - 0.08
    gl = [bx('glass', 0.008, d - 0.05, gz1 - gz0, sx * (w / 2 - 0.02), 0, (gz0 + gz1) / 2, glass, bev=0, uv=None) for sx in (-1, 1)]
    gl.append(bx('glass', w - 0.05, 0.008, gz1 - gz0, 0, d / 2 - 0.02, (gz0 + gz1) / 2, glass, bev=0, uv=None))
    body = mk(ps + gl, name)
    door = mk([bx('glass', w - 0.05, 0.008, gz1 - gz0, 0, 0, (gz0 + gz1) / 2, glass, bev=0, uv=None), bx('knob', 0.02, 0.03, 0.06, w / 2 - 0.07, -0.02, (gz0 + gz1) / 2, frame, bev=0.004, uv=None)], name + '_door')
    B.move(door, loc=(0, -d / 2 + 0.02, 0))
    pivot(door, (-w / 2 + 0.02, -d / 2 + 0.02, 0))
    return body, door


def easel_frame(name, x, y, z, w, h, mat, pic, rot=0.0):
    return frame_pic(name, x, y, z, w, h, mat, pic, rot=rot)


def stringlights(name, pts, mat_wire, mat_bulb, every=0.25, r=0.025):
    """一串小燈泡（垂掛的曲線）。"""
    ps = [tube(name + 'w', pts, 0.005, mat_wire, res=8)]
    L = sum(math.dist(a, b) for a, b in zip(pts[:-1], pts[1:]))
    n = int(L / every)
    seg = list(zip(pts[:-1], pts[1:]))
    acc = 0
    for i in range(1, n):
        t = i * every
        s = 0
        for a, b in seg:
            l = math.dist(a, b)
            if s + l >= t:
                k = (t - s) / l
                p = (a[0] + (b[0] - a[0]) * k, a[1] + (b[1] - a[1]) * k, a[2] + (b[2] - a[2]) * k - 0.03)
                ps.append(B.uvsphere(name + 'b', r, p, 8, 6, mat_bulb))
                break
            s += l
    return ps


def sag(a, b, drop, n=9):
    """兩點之間垂下來的弧線（燈串、繩子）。"""
    return [(a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t, a[2] + (b[2] - a[2]) * t - drop * 4 * t * (1 - t)) for t in [i / (n - 1) for i in range(n)]]
