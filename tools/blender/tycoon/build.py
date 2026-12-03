"""餘溫大富翁 · 三個世界的微縮城市模型（無頭 Blender 5.x，用共用的 tools/blender/w3dbl.py）。

單位：1 = 棋盤上一格的寬度（網頁端把整座城縮放到桌面上）。Blender Z 軸向上、正面朝 -Y；匯出成 glTF 的 Y 向上、正面朝 +Z。
原點都在接地面中心。物件名稱 SM_<模型>；一個 GLB 裡放同一組的好幾個模型（網頁端用名稱取出、做 InstancedMesh 或合併）。
材質用名稱標記（W3D.mat 的鍵或 鍵_變體），網頁端依名稱換成引擎材質；`*_owner` 是「擁有者顏色」（網頁端用每個實例的顏色上色）。

每個世界兩個檔：
  <世界>_kit.glb   房子 B1–B5（新霓市多一個 B0 路邊攤）、棋子 PAWN、交通工具、街景小物、桌邊擺飾（全部 InstancedMesh 或合併）
  <世界>_lm.glb    5–6 座地標（網頁端依材質合併成少數幾個 draw call）

第二輪精修加的「每頂點標記」（join 之前寫進每個零件，匯出成自訂屬性，quantize.py 打包成一個 uint8×4 的 _X）：
  _AO  環境遮蔽：join 完在 Blender 裡用射線算（自己的幾何＋地面），網頁端乘進頂點色——角落、屋簷下、牆腳會暗下來，不必即時算
  _ST  組裝順序：0 地基、1 牆、2 屋頂、3 招牌與裝飾——網頁端蓋房時照這個順序一段一段落下
  _WV  擺動權重（0–1）＋ _WT 擺動種類（1 海草／樹葉的搖曳、2 旗子的飄動）：網頁端在頂點著色器裡動，不必每幀改物件
  _DT  細節（窗台、欄杆、雕飾…）：中、低畫質直接略過這些三角形
  _ID  每個零件一個 0–31 的亂數：網頁端拿來決定「這扇窗什麼時候亮」、霓虹什麼時候閃

用法（在 repo 根目錄）：
  <blender-venv>/bin/python tools/blender/tycoon/build.py [ocean_kit ocean_lm rose_kit …] [--preview]
  python3 tools/blender/tycoon/quantize.py          # 建完一定要量化（int16 位置／int8 法線／標記打包，檔案約剩 45%）
"""
import sys, os, math, random
import bpy, bmesh
from mathutils import Vector
from mathutils.bvhtree import BVHTree
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.abspath(os.path.join(HERE, '..')))
import w3dbl as B  # noqa: E402

TAU = math.tau
OUT = os.path.abspath(os.path.join(HERE, '..', '..', '..', 'assets', 'models', 'tycoon'))


# ───────────────────────── 每頂點標記 ─────────────────────────
TAGS = {}


def tag(o, st=None, wv=None, wt=0, dt=0):
    """標記一個零件：st＝組裝順序（None＝依高度自動判斷）、wv＝擺動權重（數字或 f(世界座標)→0–1）、wt＝擺動種類、dt＝細節。"""
    if isinstance(o, (list, tuple)):
        for x in o:
            tag(x, st, wv, wt, dt)
        return o
    old = TAGS.get(o.as_pointer(), {})
    TAGS[o.as_pointer()] = {'st': st if st is not None else old.get('st'), 'wv': wv if wv is not None else old.get('wv'),
                            'wt': wt or old.get('wt', 0), 'dt': dt or old.get('dt', 0)}
    return o


def F(o):                 # 地基
    return tag(o, st=0)


def W_(o):                # 牆
    return tag(o, st=1)


def R(o):                 # 屋頂
    return tag(o, st=2)


def S(o):                 # 招牌、旗子、尖飾
    return tag(o, st=3)


def Dt(o, st=None):       # 細節（中低畫質略過）
    return tag(o, st=st, dt=1)


def flag_w(x0, length):
    """旗子：離旗桿越遠擺得越大（旗面在 XZ 平面、往 +X 伸出）。"""
    return lambda co: max(0.0, min(1.0, (co.x - x0) / max(1e-6, length)))


def sway_w(z0, h):
    """搖曳：越高擺得越大（海草、樹冠）。"""
    return lambda co: max(0.0, min(1.0, (co.z - z0) / max(1e-6, h)))


GLOWISH = ('emissive', 'neon', 'glow')


def write_attrs(parts, seed=1):
    """join 之前：把每個零件的標記寫成頂點屬性（沒標的依高度與材質猜：貼地＝地基、擁有者色與頂端小零件＝裝飾）。"""
    parts = [p for p in parts if p is not None and p.type == 'MESH']
    zs_all = [(p.matrix_world @ v.co).z for p in parts for v in p.data.vertices]
    H = max(zs_all) if zs_all else 1.0
    rnd = random.Random(seed)
    for p in parts:
        t = TAGS.pop(p.as_pointer(), {})
        me = p.data
        cos = [p.matrix_world @ v.co for v in me.vertices]
        if not cos:
            continue
        z0, z1 = min(c.z for c in cos), max(c.z for c in cos)
        xs, ys = [c.x for c in cos], [c.y for c in cos]
        vol = (max(xs) - min(xs)) * (max(ys) - min(ys)) * (z1 - z0 + 1e-3)
        mats = [m.name for m in me.materials if m]
        st = t.get('st')
        if st is None:
            if z1 <= max(0.075, 0.07 * H):
                st = 0
            elif any(m.endswith('_owner') for m in mats) or (z0 > 0.72 * H and vol < 0.004):
                st = 3
            else:
                st = 1
        wv = t.get('wv')
        rid = rnd.randrange(32)
        vals = {'_ST': [float(st)] * len(cos), '_WT': [float(t.get('wt', 0))] * len(cos), '_DT': [float(t.get('dt', 0))] * len(cos),
                '_ID': [float(rid)] * len(cos), '_AO': [1.0] * len(cos),
                '_WV': [float(wv(c)) if callable(wv) else float(wv or 0) for c in cos]}
        for nm, arr in vals.items():
            a = me.attributes.get(nm) or me.attributes.new(nm, 'FLOAT', 'POINT')
            a.data.foreach_set('value', arr)


def bake_ao(o, dist=0.32, rays=22, ground=True, power=1.15, floor=0.3):
    """環境遮蔽烘進 _AO：每個頂點往法線半球打 rays 條射線（餘弦分布），打到自己或地面（z=0）就算遮住，越近越暗。"""
    me = o.data
    bm = bmesh.new()
    bm.from_mesh(me)
    bmesh.ops.triangulate(bm, faces=bm.faces)
    tree = BVHTree.FromBMesh(bm)
    bm.free()
    dirs = []
    for k in range(rays):
        u = (k + 0.5) / rays
        ph = k * 2.399963229728653
        r = math.sqrt(u)
        dirs.append((r * math.cos(ph), r * math.sin(ph), math.sqrt(max(0.0, 1 - u))))
    at = me.attributes.get('_AO') or me.attributes.new('_AO', 'FLOAT', 'POINT')
    out = [1.0] * len(me.vertices)
    for v in me.vertices:
        n = v.normal.copy()
        if n.length < 1e-6:
            continue
        n.normalize()
        p = v.co + n * 0.0025
        t = n.orthogonal().normalized()
        b = n.cross(t)
        occ = 0.0
        for dx, dy, dz in dirs:
            w = t * dx + b * dy + n * dz
            hit = tree.ray_cast(p, w, dist)
            hd = hit[3] if hit[0] is not None else None
            if ground and w.z < -1e-4 and p.z > -1e-4:
                tg = -p.z / w.z
                if hd is None or tg < hd:
                    hd = tg
            if hd is not None and hd < dist:
                occ += (1.0 - hd / dist) ** 0.7
        out[v.index] = max(floor, min(1.0, 1.0 - occ / rays * power))
    at.data.foreach_set('value', out)
    return o


def export_glb_x(path, objs, extras=True):
    """跟 w3dbl.export_glb 一樣，但匯出底線開頭的自訂屬性（_AO、_ST…），給 quantize.py 打包。"""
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
        export_apply=True, export_yup=True, export_cameras=False, export_lights=False,
        export_animations=False, export_skins=False, export_morph=False,
        export_draco_mesh_compression_enable=False, export_meshopt_compression_enable=False,
        export_materials='EXPORT', export_image_format='NONE', export_texcoords=False, export_normals=True,
        export_tangents=False, export_vertex_color='NONE', export_attributes=True, export_extras=bool(extras))
    return B.glb_info(path)


# ───────────────────────── 共用小工具 ─────────────────────────
def lathe(name, prof, seg, mat, radial=None, mats=None, close=True):
    return B.lathe(name, prof, seg=seg, material=mat, radial=radial, mats=mats, close=close)


def torus(name, R_, r, z, seg=16, rseg=6, mat='brass'):
    prof = [(R_ + r * math.cos(TAU * k / rseg + math.pi), z + r * math.sin(TAU * k / rseg + math.pi)) for k in range(rseg + 1)]
    return B.lathe(name, prof, seg=seg, material=mat, close=False)


def prism(name, r, h, tip, sides=6, mat='acrylic_aqua', z=0.0, waist=1.0):
    """水晶：n 角柱＋尖頂（平面著色）。"""
    return B.lathe(name, [(0, z), (r, z), (r * waist, z + h), (0, z + h + tip)], seg=sides, material=mat)


def place(o, loc=(0, 0, 0), rot=(0, 0, 0), scale=None):
    if isinstance(o, (list, tuple)):
        for x in o:
            B.move(x, loc=loc, rot_deg=rot, scale=scale)
        return o
    return B.move(o, loc=loc, rot_deg=rot, scale=scale)


def bbox_box(name, w, d, h, z=0.0, mat='pearl', bev=0.0, seg=1, x=0.0, y=0.0):
    o = B.box(name, (w, d, h), (x, y, z + h / 2), mat)
    if bev > 0:
        B.bevel(o, bev, segments=seg, angle=30)
    return o


def ring_band(name, r_out, r_in, z0, z1, seg, mat):
    """扁平的環帶（不是圓管）：做色帶、燈帶。"""
    return B.lathe(name, [(r_in, z0), (r_out, z0), (r_out, z1), (r_in, z1), (r_in, z0)], seg=seg, material=mat, close=False)


def flat(lst):
    out = []
    for x in lst:
        if isinstance(x, (list, tuple)):
            out += flat(x)
        elif x is not None:
            out.append(x)
    return out


def kit(objs, name, ao=0.3, seed=None):
    """把一個模型的零件合成一個物件：先寫標記，join，收尾，再烘遮蔽。"""
    objs = flat(objs)
    write_attrs(objs, seed if seed is not None else sum(map(ord, name)))
    o = B.join(objs, 'SM_' + name)
    B.finish(o, 38)
    if ao:
        bake_ao(o, dist=ao)
    return o


def lm_join(objs, key, ao=0.6):
    objs = flat(objs)
    write_attrs(objs, sum(map(ord, key)))
    o = B.join(objs, 'SM_LM_' + key)
    B.finish(o, 38)
    if ao:
        bake_ao(o, dist=ao, rays=18)
    return o


def facade_box(name, x, y, z, w, h, mat, t=0.03):
    """貼在正面（-Y）的一片：窗、門、招牌。y＝牆面的 y。"""
    return B.box(name, (w, t, h), (x, y - t / 2 + 0.004, z + h / 2), mat)


def win(name, x, y, z, w, h, glass='emissive_window', frame='lacquer_cream', f=0.014, t=0.018, sill=True, cross=False, arch=False, key=False):
    """一扇有外框的窗（貼在 -Y 牆面）：外框板（比玻璃大一圈）＋發光玻璃（略凸出）＋窗台＋十字窗櫺（細節）。"""
    out = []
    if arch:
        fr = B.extrude_outline(name + 'f', B.arch_outline(w + 2 * f, max(0.0, h + f - (w + 2 * f) * 0.866), n=4, base=z - f, cx=x), t, frame)
        out.append(place(fr, (0, y - t / 2 + 0.004, 0)))
        gl = B.extrude_outline(name + 'g', B.arch_outline(w, max(0.0, h - w * 0.866), n=4, base=z, cx=x), t + 0.008, glass)
        out.append(place(gl, (0, y - (t + 0.008) / 2 + 0.004, 0)))
    else:
        out.append(facade_box(name + 'f', x, y, z - f, w + 2 * f, h + 2 * f, frame, t=t))
        out.append(facade_box(name + 'g', x, y, z, w, h, glass, t=t + 0.008))
    if cross:
        top = h - (w * 0.866 if arch else 0)
        out.append(Dt(facade_box(name + 'mv', x, y, z, 0.007, top, frame, t=t + 0.014)))
        out.append(Dt(facade_box(name + 'mh', x, y, z + top * 0.55, w, 0.007, frame, t=t + 0.014)))
    if sill:
        out.append(Dt(B.box(name + 's', (w + 2 * f + 0.018, 0.03, 0.012), (x, y - 0.015 + 0.004, z - f - 0.006), frame)))
    if key and not arch:
        out.append(Dt(facade_box(name + 'k', x, y, z + h + f - 0.004, 0.028, 0.03, frame, t=t + 0.01)))
    return out


def around(parts, deg):
    """把一組零件繞原點（Z 軸）轉 deg 度：正面做好的窗，轉到側面或背面。"""
    return place(flat(parts), rot=(0, 0, deg))


def rail(name, x0, x1, y, z, h=0.05, n=None, mat='iron', post=0.006):
    """欄杆（沿 X）：上扶手＋一排直桿（細節）。"""
    L = x1 - x0
    n = n or max(2, int(L / 0.045))
    out = [Dt(B.box(name + 't', (L, 0.008, 0.008), ((x0 + x1) / 2, y, z + h), mat))]
    for k in range(n + 1):
        out.append(Dt(B.box(name + 'p%d' % k, (post, post, h), (x0 + L * k / n, y, z + h / 2), mat)))
    return out


def cornice(name, w, d, z, h=0.03, mat='lacquer_cream', x=0.0, y=0.0, step=0.014):
    """簷口：兩層往外疊出的線腳。"""
    return [bbox_box(name + 'a', w, d, h * 0.55, z, mat, x=x, y=y), Dt(bbox_box(name + 'b', w + step * 2, d + step * 2, h * 0.45, z + h * 0.55, mat, x=x, y=y))]


def chimney(name, x, y, z, h, w=0.08, mat='blackStone_trim', cap='blackStone'):
    return [R(bbox_box(name, w, w, h, z, mat, x=x, y=y)), R(bbox_box(name + 'c', w + 0.024, w + 0.024, 0.02, z + h, cap, x=x, y=y)),
            Dt(B.cylinder(name + 'p', w * 0.22, 0.04, (x - w * 0.18, y, z + h + 0.02), seg=6, material='copper'), 2),
            Dt(B.cylinder(name + 'q', w * 0.22, 0.03, (x + w * 0.2, y, z + h + 0.02), seg=6, material='copper'), 2)]


def pennant(name, x, y, z, s=1.0, mat='lacquer_owner'):
    """燕尾小旗（XZ 平面、朝 -Y），會飄。"""
    pts = [(0, 0), (0.12 * s, 0.015 * s), (0.095 * s, 0.04 * s), (0.12 * s, 0.065 * s), (0, 0.075 * s)]
    o = B.extrude_outline(name, pts, 0.008, mat)
    B.subdivide(o, 2)
    place(o, (x, y, z))
    return tag(o, st=3, wv=flag_w(x, 0.12 * s), wt=2)


def banner(name, x, y, z, w, h, mat='velvet_red', trim='gold'):
    """垂直掛布（貼在 -Y 牆面、上緣掛在 z）：會輕輕擺。"""
    o = B.grid(name, w, h, 2, 4, mat, plane='XZ')
    place(o, rot=(180, 0, 0))
    place(o, (x, y - 0.012, z))
    B.solidify(o, 0.006)
    out = [tag(o, st=3, wv=lambda co, zt=z, hh=h: max(0.0, min(1.0, (zt - co.z) / hh)) * 0.6, wt=1)]
    out.append(S(B.box(name + 'r', (w + 0.02, 0.012, 0.012), (x, y - 0.012, z), trim)))
    return out


def stats_tris(o):
    return B.stats(o)['tris']

# ═════════════════════════ 深海夢遊 ═════════════════════════
# 珍珠、玻璃泡泡與黃銅的海底小鎮：舷窗一圈黃銅框、玻璃穹頂有子午肋、底座有扇貝裙邊、旁邊長著會擺的海草。
def porthole(name, x, y, z, r=0.04, mat='emissive_window', rim='brass', t=0.02, rot=0):
    """舷窗（貼在 -Y 面）：黃銅圈＋發光玻璃。rot＝整組繞 Z 轉幾度（貼到圓柱的別的方向）。"""
    ring = place(torus(name + 'r', r, r * 0.22, 0, seg=8, rseg=3, mat=rim), rot=(90, 0, 0))
    place(ring, (x, y - 0.006, z))
    gl = place(B.cylinder(name + 'g', r * 0.86, t, (0, 0, -t / 2), seg=8, material=mat), rot=(90, 0, 0))
    place(gl, (x, y, z))
    out = [ring, gl]
    if rot:
        around(out, rot)
    return out


def kelp_tuft(name, x, y, h=0.22, n=3, mat='plastic_kelp', seed=0):
    """一叢海草（會搖）。"""
    rnd = random.Random(seed)
    out = []
    for k in range(n):
        g = B.grid('%s%d' % (name, k), 0.035, h * (0.7 + 0.5 * rnd.random()), 1, 5, mat, plane='XZ')
        a = rnd.random() * 180
        B.deform(g, lambda v, ph=rnd.random() * 6: (v.x + 0.025 * math.sin(v.z * 18 + ph), v.y, v.z))
        B.solidify(g, 0.006)
        place(g, rot=(0, 0, a))
        place(g, (x + (rnd.random() - 0.5) * 0.05, y + (rnd.random() - 0.5) * 0.05, 0))
        out.append(tag(g, st=3, wv=sway_w(0, h), wt=1, dt=1))
    return out


def scallop_skirt(name, r, z, h, n=12, mat='pearl'):
    """扇貝裙邊：底座外一圈小扇形（細節）。"""
    out = []
    for k in range(n):
        a = TAU * k / n
        s = B.uvsphere('%s%d' % (name, k), r * 0.16, (0, 0, 0), seg=6, rings=3, material=mat)
        B.deform(s, lambda v: (v.x * 0.6, v.y * 1.0, max(-0.0, v.z) * 1.4))
        place(s, rot=(0, 0, math.degrees(a)))
        place(s, (r * math.cos(a), r * math.sin(a), z))
        out.append(Dt(s, 0))
    return out


def ocean_b1():                    # 觀景艙：珍珠底座（扇貝裙邊）＋玻璃小穹頂（黃銅子午肋）＋一圈舷窗＋黃銅艙門
    base = F(lathe('b', [(0, 0), (0.34, 0), (0.36, 0.025), (0.355, 0.055), (0.32, 0.085), (0.27, 0.095), (0, 0.095)], 18, 'pearl'))
    wall = W_(lathe('w', [(0.265, 0.09), (0.27, 0.13), (0.262, 0.16), (0, 0.16)], 18, 'pearl_aqua'))
    dome = R(lathe('d', [(0.262, 0.155), (0.252, 0.2), (0.215, 0.26), (0.14, 0.305), (0, 0.325)], 18, 'opticalGlass_aqua'))
    ribs = []
    for k in range(4):
        rib = place(torus('rb%d' % k, 0.25, 0.009, 0, seg=16, rseg=3, mat='brass'), rot=(90, 0, 45 + 90 * k))
        B.bisect(rib, (0, 0, 0), (0, 0, -1), fill=False)
        ribs.append(R(Dt(place(rib, (0, 0, 0.16), scale=(1, 1, 0.68)))))
    crown = R(lathe('cr', [(0, 0.315), (0.04, 0.315), (0.03, 0.345), (0, 0.36)], 8, 'brass'))
    lamp = S(B.uvsphere('l', 0.03, (0, 0, 0.375), seg=8, rings=5, material='emissive_owner'))
    core = W_(B.uvsphere('c', 0.06, (0, 0, 0.2), seg=8, rings=5, material='emissive_owner'))
    ports = flat([porthole('p%d' % k, 0, -0.268, 0.125, 0.026, rot=k * 60 + 30) for k in range(6)])
    for p in ports:
        W_(p)
    door = [W_(facade_box('dr', 0, -0.27, 0.095, 0.09, 0.07, 'brass', t=0.03)), Dt(facade_box('dw', 0, -0.285, 0.115, 0.04, 0.03, 'emissive_owner', t=0.02), 3)]
    step = F(bbox_box('st', 0.12, 0.08, 0.02, 0.0, 'pearl_white', y=-0.33))
    skirt = scallop_skirt('sk', 0.35, 0.0, 0.05, 11)
    kelp = kelp_tuft('k', 0.27, 0.2, 0.2, 3, seed=1) + kelp_tuft('kk', -0.28, 0.16, 0.16, 2, seed=2)
    return kit([base, wall, dome, ribs, crown, lamp, core, ports, door, step, skirt, kelp], 'B1')


def ocean_b2():                    # 水晶艙：六角底座（黃銅包邊）＋主水晶＋小水晶群＋發光帶＋珍珠鉚釘＋貝殼長椅
    base = F(lathe('b', [(0, 0), (0.37, 0), (0.38, 0.04), (0.34, 0.085), (0, 0.085)], 6, 'pearl'))
    trim = F(Dt(torus('bt', 0.372, 0.012, 0.035, seg=6, rseg=4, mat='brass')))
    col = W_(lathe('c', [(0.215, 0.08), (0.24, 0.08), (0.24, 0.13), (0.215, 0.13)], 6, 'brass'))
    main = W_(prism('m', 0.2, 0.38, 0.22, 6, 'acrylic_aqua', z=0.12, waist=1.08))
    inner = W_(prism('mi', 0.09, 0.3, 0.12, 6, 'emissive_cyan', z=0.14))
    s1 = R(place(prism('s1', 0.085, 0.18, 0.1, 6, 'acrylic_lilac'), (0.23, -0.1, 0.06), (0, -18, 20)))
    s2 = R(place(prism('s2', 0.07, 0.13, 0.08, 6, 'acrylic_aqua'), (-0.21, 0.12, 0.06), (14, 16, -30)))
    s3 = R(place(prism('s3', 0.05, 0.1, 0.06, 6, 'acrylic_pink'), (-0.12, -0.24, 0.06), (-20, 10, 0)))
    band = S(ring_band('o', 0.345, 0.30, 0.03, 0.06, 6, 'emissive_owner'))
    studs = [Dt(B.uvsphere('pd%d' % k, 0.018, (0.33 * math.cos(TAU * k / 6 + TAU / 12), 0.33 * math.sin(TAU * k / 6 + TAU / 12), 0.088), seg=6, rings=4, material='pearl_white'), 0) for k in range(6)]
    bench = [Dt(place(lathe('bn', [(0, 0), (0.06, 0.0), (0.07, 0.03), (0, 0.035)], 10, 'pearl_rose'), (0.2, -0.28, 0)), 3)]
    kelp = kelp_tuft('k', -0.3, -0.12, 0.18, 2, seed=3)
    return kit([base, trim, col, main, inner, s1, s2, s3, band, studs, bench, kelp], 'B2')


def ocean_b3():                    # 珍珠館：四根有柱頭柱礎的陶瓷柱撐起扇貝屋頂，頂上珍珠，前面台階、魚形旗
    base = F(lathe('b', [(0, 0), (0.42, 0), (0.43, 0.03), (0.4, 0.06), (0, 0.06)], 18, 'pearl'))
    steps = [F(bbox_box('st%d' % k, 0.3 - k * 0.06, 0.06, 0.02, 0.0 + k * 0.02, 'pearl_white', y=-0.42 + k * 0.04)) for k in range(2)]
    cols = []
    for k in range(4):
        a = TAU * (k + 0.5) / 4
        x, y = 0.27 * math.cos(a), 0.27 * math.sin(a)
        cols.append(W_(lathe('c%d' % k, [(0, 0.06), (0.04, 0.06), (0.04, 0.08), (0.026, 0.09), (0.028, 0.44), (0.045, 0.46), (0.045, 0.48), (0, 0.48)], 10, 'ceramic')))
        place(cols[-1], (x, y, 0))
    room = W_(lathe('rm', [(0.17, 0.06), (0.17, 0.4), (0, 0.4)], 14, 'pearl_aqua'))
    ports = flat([porthole('p%d' % k, 0, -0.17, 0.24, 0.035, rot=k * 90) for k in range(4)])
    tag(ports, st=1)
    ribs = 9
    shell = R(lathe('s', [(0.46, 0.47), (0.43, 0.53), (0.33, 0.61), (0.17, 0.66), (0, 0.68)], 18, 'pearl_rose',
                    radial=lambda i, t, r, z: r * (1 + 0.08 * abs(math.cos(t * ribs / 2)))))
    under = R(lathe('u', [(0, 0.47), (0.45, 0.47), (0.45, 0.48), (0, 0.48)], 18, 'ceramic'))
    rim = R(Dt(torus('ri', 0.45, 0.012, 0.475, seg=18, rseg=4, mat='brass')))
    pearl = S(B.uvsphere('p', 0.075, (0, 0, 0.75), seg=12, rings=7, material='pearl'))
    lamp = S(B.cylinder('l', 0.05, 0.05, (0, 0, 0.06), seg=8, material='emissive_owner'))
    pole = S(B.cylinder('fp', 0.008, 0.3, (0.3, -0.3, 0.06), seg=5, material='brass'))
    fl = B.extrude_outline('fl', [(0, 0), (0.1, 0.012), (0.13, 0.035), (0.1, 0.058), (0, 0.07)], 0.008, 'lacquer_owner')
    B.subdivide(fl, 2)
    place(fl, (0.3, -0.3, 0.28))
    tag(fl, st=3, wv=flag_w(0.3, 0.13), wt=2)
    kelp = kelp_tuft('k', -0.34, 0.2, 0.22, 3, seed=4)
    return kit([base, steps, cols, room, ports, shell, under, rim, pearl, lamp, pole, fl, kelp], 'B3')


def ocean_b4():                    # 穹頂館：兩層環形基座、大玻璃穹頂（六道黃銅子午肋＋兩道環）、中央塔有舷窗、氣閘門廊、海草園
    base = F(lathe('b', [(0, 0), (0.45, 0), (0.46, 0.04), (0.43, 0.07), (0.41, 0.1), (0, 0.1)], 24, 'pearl'))
    skirt = scallop_skirt('sk', 0.45, 0.0, 0.05, 12)
    dome = R(lathe('d', [(0.395, 0.1), (0.39, 0.26), (0.345, 0.42), (0.245, 0.55), (0.12, 0.62), (0, 0.645)], 24, 'opticalGlass'))
    r1 = W_(torus('r1', 0.398, 0.016, 0.12, seg=24, rseg=4, mat='brass'))
    r2 = R(torus('r2', 0.3, 0.012, 0.49, seg=18, rseg=4, mat='brass'))
    ribs = []
    for k in range(6):
        prof = [(0.4, 0.1), (0.395, 0.26), (0.35, 0.42), (0.25, 0.55), (0.125, 0.62), (0.0, 0.648)]
        pts = [(r * math.cos(TAU * k / 6), r * math.sin(TAU * k / 6), z) for r, z in prof]
        c = B.curve_obj('rb%d' % k, pts, bevel=0.009, bevel_res=1, res=3, material='brass')
        ribs.append(R(Dt(B.to_mesh(c, 'rbm%d' % k))))
    tower = W_(lathe('t', [(0, 0.1), (0.12, 0.1), (0.105, 0.36), (0.075, 0.42), (0, 0.44)], 12, 'ceramic'))
    ports = flat([porthole('p%d' % k, 0, -0.112, 0.25, 0.024, rot=k * 90 + 45) for k in range(4)])
    tag(ports, st=1)
    top = S(B.uvsphere('o', 0.045, (0, 0, 0.47), seg=8, rings=5, material='emissive_owner'))
    crown = R(lathe('c', [(0, 0.63), (0.065, 0.63), (0.05, 0.68), (0, 0.73)], 8, 'brass'))
    beacon = S(B.uvsphere('bc', 0.022, (0, 0, 0.75), seg=6, rings=4, material='emissive_owner'))
    # 氣閘門廊：半截圓筒＋黃銅門框
    lock = W_(place(B.cylinder('lk', 0.09, 0.16, (0, 0, -0.08), seg=12, material='pearl_aqua'), (0, -0.4, 0.16), (90, 0, 0)))
    B.bisect(lock, (0, 0, 0.1), (0, 0, -1), fill=True)
    lockr = W_(Dt(place(torus('lkr', 0.09, 0.012, 0, seg=12, rseg=4, mat='brass'), (0, -0.48, 0.16), (90, 0, 0))))
    door = W_(facade_box('ld', 0, -0.478, 0.1, 0.09, 0.1, 'emissive_warm', t=0.012))
    kelp = kelp_tuft('k', 0.36, 0.3, 0.26, 3, seed=5) + kelp_tuft('kk', -0.38, 0.26, 0.22, 3, seed=6) + kelp_tuft('kq', -0.4, -0.25, 0.18, 2, seed=7)
    return kit([base, skirt, dome, r1, r2, ribs, tower, ports, top, crown, beacon, lock, lockr, door, kelp], 'B4')


def ocean_b5():                    # 海底地標：三層基座（三道拱門）、螺旋尖塔、兩層珍珠觀景台（欄杆）、舷窗、發光珍珠、擁有者旗
    base = F(lathe('b', [(0, 0), (0.47, 0), (0.48, 0.04), (0.41, 0.08), (0.37, 0.14), (0.31, 0.16), (0, 0.16)], 24, 'pearl'))
    arches = []
    for k in range(3):
        a = B.extrude_outline('ar%d' % k, B.arch_outline(0.1, 0.02, n=5), 0.04, 'emissive_warm')
        place(a, (0, -0.385, 0.04))
        arches.append(W_(around([a], k * 120)[0]))
    rows = [(0.27, 0.16), (0.25, 0.35), (0.22, 0.6), (0.185, 0.85), (0.15, 1.1), (0.115, 1.35), (0.08, 1.6), (0.045, 1.8), (0, 1.98)]
    spire = W_(lathe('s', rows, 14, 'pearl_aqua', radial=lambda i, t, r, z: r * (1 + 0.16 * math.cos(3 * t + z * 5.5))))
    r1 = R(torus('r1', 0.3, 0.018, 0.62, seg=18, rseg=4, mat='brass'))
    r2 = R(torus('r2', 0.22, 0.014, 1.12, seg=16, rseg=4, mat='brass'))
    decks = []
    for k, (z, r) in enumerate(((0.62, 0.32), (1.12, 0.24))):
        decks.append(R(lathe('dk%d' % k, [(0, z - 0.02), (r, z - 0.02), (r + 0.01, z), (0, z)], 18, 'pearl_white')))
        for j in range(12):
            a = TAU * j / 12
            decks.append(Dt(B.cylinder('dp%d_%d' % (k, j), 0.005, 0.05, (r * math.cos(a), r * math.sin(a), z), seg=4, material='brass'), 2))
        decks.append(Dt(torus('dt%d' % k, r, 0.006, z + 0.05, seg=18, rseg=3, mat='brass'), 2))
    ports = flat([porthole('p%d' % k, 0, -0.23, 0.42, 0.03, rot=k * 120) for k in range(3)] + [porthole('q%d' % k, 0, -0.17, 0.92, 0.025, rot=k * 120 + 60) for k in range(3)])
    tag(ports, st=1)
    orb = S(B.uvsphere('o', 0.08, (0, 0, 2.03), seg=12, rings=7, material='emissive_owner'))
    halo = S(Dt(torus('oh', 0.12, 0.008, 2.03, seg=16, rseg=3, mat='brass')))
    fls = []
    for k, sx in enumerate((-1, 1)):
        pole = S(B.cylinder('fp%d' % k, 0.007, 0.32, (sx * 0.32, -0.12, 0.62), seg=5, material='brass'))
        fl = B.extrude_outline('fl%d' % k, [(0, 0), (0.1, 0.012), (0.13, 0.035), (0.1, 0.058), (0, 0.07)], 0.008, 'lacquer_owner')
        B.subdivide(fl, 2)
        place(fl, (sx * 0.32, -0.12, 0.86))
        tag(fl, st=3, wv=flag_w(sx * 0.32, 0.13), wt=2)
        fls += [pole, fl]
    kelp = kelp_tuft('k', 0.4, 0.3, 0.28, 3, seed=8) + kelp_tuft('kk', -0.42, 0.22, 0.24, 3, seed=9)
    return kit([base, arches, spire, r1, r2, decks, ports, orb, halo, fls, kelp], 'B5')


def ocean_pawn():                  # 棋子：珍珠身體、擁有者顏色的腰帶、玻璃泡泡頭（裡面有一顆同色小燈）
    prof = [(0, 0), (0.3, 0), (0.315, 0.03), (0.3, 0.07), (0.24, 0.1), (0.2, 0.13), (0.2, 0.17), (0.15, 0.2), (0.105, 0.3), (0.09, 0.46), (0.1, 0.52), (0.14, 0.56), (0.13, 0.6), (0, 0.6)]
    mats = ['pearl', 'pearl', 'pearl', 'pearl', 'lacquer_owner', 'lacquer_owner', 'pearl', 'pearl', 'pearl', 'pearl', 'brass', 'brass', 'brass']
    body = lathe('body', prof, 24, None, mats=mats)
    head = lathe('head', [(0, 0.58), (0.1, 0.6), (0.16, 0.68), (0.165, 0.76), (0.14, 0.84), (0.08, 0.89), (0, 0.9)], 20, 'opticalGlass_aqua')
    core = B.uvsphere('core', 0.06, (0, 0, 0.74), seg=10, rings=6, material='emissive_owner')
    fin = B.extrude_outline('fin', [(-0.02, 0.86), (0.03, 0.86), (0.09, 0.98), (0.0, 0.95)], 0.02, 'pearl')
    return kit([body, head, core, fin], 'PAWN', ao=0.15)


def ocean_train():                 # 海底列車的一節車廂：沿 X 軸的膠囊、一排舷窗、黃銅腰線、車燈
    prof = [(0, -0.5), (0.1, -0.49), (0.15, -0.44), (0.17, -0.34), (0.17, -0.2), (0.17, 0.2), (0.17, 0.34), (0.15, 0.44), (0.1, 0.49), (0, 0.5)]
    mats = ['chrome', 'chrome', 'lacquer_navy', 'lacquer_navy', 'lacquer_navy', 'lacquer_navy', 'lacquer_navy', 'chrome', 'chrome']
    car = lathe('car', prof, 16, None, mats=mats)
    place(car, (0, 0, 0), (0, 90, 0))
    place(car, (0, 0, 0.17))
    belt = place(B.box('bl', (0.72, 0.348, 0.018), (0, 0, 0.13), 'brass'), (0, 0, 0))
    wins = []
    for k in range(5):
        for sy in (-1, 1):
            g = place(B.cylinder('w%d%d' % (k, sy + 1), 0.04, 0.02, (0, 0, -0.01), seg=10, material='emissive_window'), rot=(90, 0, 0))
            wins.append(place(g, (-0.28 + k * 0.14, sy * 0.168, 0.2)))
    lamp = B.uvsphere('hl', 0.035, (0.5, 0, 0.17), seg=8, rings=5, material='emissive_warm')
    skid = bbox_box('k', 0.8, 0.1, 0.04, 0.0, 'chrome')
    return kit([car, belt, wins, lamp, skid], 'TRAIN', ao=0.12)


def ocean_decor():
    out = []
    # 珊瑚枝：幾支錐形圓柱，往外散開
    parts = [B.cylinder('c0', 0.05, 0.42, (0, 0, 0), seg=6, material='ceramic_coral', r2=0.03)]
    for k, (a, tilt, h) in enumerate([(0, 34, 0.3), (120, 40, 0.26), (240, 30, 0.32), (60, 55, 0.18), (190, 58, 0.2)]):
        c = B.cylinder('c%d' % (k + 1), 0.035, h, (0, 0, 0), seg=6, material='ceramic_coral', r2=0.016)
        place(c, (0, 0, 0), (tilt, 0, a))
        place(c, (0.04 * math.cos(math.radians(a + 90)), 0.04 * math.sin(math.radians(a + 90)), 0.16 + 0.05 * (k % 2)))
        parts.append(c)
    for k in range(5):
        a = TAU * k / 5
        parts.append(B.uvsphere('t%d' % k, 0.03, (0.18 * math.cos(a), 0.18 * math.sin(a), 0.36 + 0.03 * (k % 2)), seg=6, rings=4, material='ceramic_coral'))
    out.append(kit(parts, 'CORAL'))
    # 扇珊瑚：一片薄扇（會輕輕擺）
    fan_pts = [(0, 0)] + [(0.34 * math.cos(math.radians(a)), 0.05 + 0.34 * math.sin(math.radians(a))) for a in range(20, 161, 14)]
    fan = B.extrude_outline('f', fan_pts, 0.025, 'ceramic_fan')
    tag(fan, wv=sway_w(0, 0.4), wt=1)
    stem = B.cylinder('fs', 0.02, 0.08, (0, 0, 0), seg=6, material='ceramic_fan')
    out.append(kit([fan, stem], 'FAN'))
    # 海草：扭動的長條（雙面），一株三片，越高擺得越大
    ks = []
    for j, (dx, dy, hh) in enumerate(((0, 0, 0.9), (0.05, 0.03, 0.7), (-0.04, 0.04, 0.6))):
        g = B.grid('k%d' % j, 0.1, hh, 1, 8, 'plastic_kelp', plane='XZ')
        B.deform(g, lambda v, ph=j * 1.7: (v.x + 0.06 * math.sin(v.z * 6.0 + ph), v.y + 0.03 * math.cos(v.z * 5.0), v.z))
        B.solidify(g, 0.012)
        place(g, rot=(0, 0, j * 55))
        place(g, (dx, dy, 0))
        ks.append(tag(g, wv=sway_w(0, 0.9), wt=1))
    out.append(kit(ks, 'KELP', ao=0.1))
    # 岩石：壓扁、隨機凹凸的球
    rock = B.uvsphere('r', 0.3, (0, 0, 0.12), seg=9, rings=6, material='blackStone_reef')
    B.deform(rock, lambda v: (v.x * (1 + 0.18 * math.sin(v.y * 9)), v.y * (1 + 0.15 * math.cos(v.x * 7)), max(0.0, v.z * 0.62)))
    out.append(kit([rock], 'ROCK'))
    # 小水晶叢
    cr = [prism('x0', 0.06, 0.18, 0.08, 6, 'acrylic_aqua')]
    for k, (x, y, rx, ry) in enumerate([(0.08, 0.02, 20, 10), (-0.06, 0.06, -18, 14), (0.0, -0.08, 12, -22)]):
        cr.append(place(prism('x%d' % (k + 1), 0.04, 0.11, 0.06, 6, 'acrylic_lilac' if k % 2 else 'acrylic_aqua'), (x, y, 0), (rx, ry, 0)))
    cr.append(B.uvsphere('xg', 0.03, (0, 0, 0.05), seg=6, rings=4, material='emissive_cyan'))
    out.append(kit(cr, 'CRYSTALS'))
    # 水母（網頁端成群地慢慢浮動）
    bell = lathe('jb', [(0, 0.3), (0.12, 0.28), (0.19, 0.2), (0.2, 0.12), (0.16, 0.1), (0, 0.16)], 14, 'emissive_jelly')
    tent = []
    for k in range(5):
        a = TAU * k / 5
        t = B.cylinder('jt%d' % k, 0.012, 0.3, (0.1 * math.cos(a), 0.1 * math.sin(a), -0.18), seg=4, material='emissive_jelly', r2=0.003)
        tent.append(t)
    out.append(kit([bell, *tent], 'JELLY', ao=0))
    # 魚（小魚群）
    fish = lathe('fb', [(0, -0.12), (0.035, -0.08), (0.045, 0.0), (0.03, 0.08), (0, 0.11)], 8, 'pearl_fish')
    place(fish, rot=(0, 90, 0))
    tail = B.extrude_outline('ft', [(0, 0), (0.07, 0.05), (0.07, -0.05)], 0.01, 'pearl_fish')
    place(tail, (0.1, 0, 0))
    eye = B.uvsphere('fe', 0.008, (-0.08, -0.03, 0.01), seg=4, rings=3, material='lacquer_black')
    out.append(kit([fish, tail, eye], 'FISH', ao=0))
    # 貝殼：扇貝＋海螺（地面散落）
    sc = scallop('sh', 0.14, 11, 'pearl_rose', flat=0.5)
    conch = lathe('cn', [(0, 0), (0.05, 0.01), (0.07, 0.05), (0.05, 0.1), (0.02, 0.14), (0, 0.16)], 10, 'pearl_gold', radial=lambda i, t, r, z: r * (1 + 0.18 * math.sin(t * 2 + z * 30)))
    place(conch, rot=(0, 70, 0))
    place(conch, (0.16, 0.06, 0.05))
    out.append(kit([sc, conch], 'SHELL'))
    # 海星
    star = B.extrude_outline('st', [(0.12 * math.cos(TAU * k / 10 + TAU / 4) * (1 if k % 2 == 0 else 0.42), 0.12 * math.sin(TAU * k / 10 + TAU / 4) * (1 if k % 2 == 0 else 0.42)) for k in range(10)], 0.02, 'ceramic_coral', axis='Z')
    out.append(kit([star], 'STAR', ao=0))
    # 海葵：一圈會擺的觸手
    an = [lathe('ab', [(0, 0), (0.07, 0), (0.06, 0.05), (0, 0.06)], 10, 'ceramic_fan')]
    for k in range(9):
        a = TAU * k / 9
        t = B.cylinder('at%d' % k, 0.012, 0.12, (0, 0, 0), seg=4, material='emissive_pink', r2=0.004)
        place(t, rot=(25, 0, math.degrees(a) + 90))
        place(t, (0.04 * math.cos(a), 0.04 * math.sin(a), 0.04))
        an.append(tag(t, wv=sway_w(0.04, 0.12), wt=1))
    out.append(kit(an, 'ANEMONE', ao=0.08))
    # 海底燈籠（軌道邊）：黃銅柱＋玻璃燈
    ln = [B.cylinder('lp', 0.02, 0.5, (0, 0, 0), seg=6, material='brass'), lathe('lg', [(0, 0.5), (0.05, 0.52), (0.055, 0.6), (0.03, 0.64), (0, 0.65)], 8, 'emissive_cyan'),
          lathe('lc', [(0, 0.64), (0.045, 0.64), (0, 0.7)], 8, 'brass'), lathe('lb', [(0, 0), (0.06, 0), (0.05, 0.03), (0, 0.03)], 8, 'pearl')]
    out.append(kit(ln, 'LANTERN'))
    # 列車軌道的支架：珍珠圓墩＋黃銅托架
    py = [lathe('pb', [(0, 0), (0.08, 0), (0.07, 0.04), (0.04, 0.06), (0.04, 0.16), (0, 0.16)], 10, 'pearl'), bbox_box('pa', 0.05, 0.28, 0.02, 0.16, 'brass')]
    out.append(kit(py, 'PYLON'))
    return out


def ocean_table():                 # 桌邊擺飾（棋盤外的桌面）：大海螺、打開的蚌殼與珍珠、一枝紅珊瑚
    out = []
    conch = lathe('cn', [(0, 0), (0.25, 0.04), (0.36, 0.2), (0.3, 0.42), (0.18, 0.6), (0.08, 0.72), (0, 0.78)], 18, 'pearl_gold',
                  radial=lambda i, t, r, z: r * (1 + 0.14 * math.sin(t * 3 + z * 9)))
    lip = lathe('cl', [(0.2, 0.05), (0.3, 0.12), (0.34, 0.24), (0.28, 0.3)], 18, 'pearl_rose', close=False)
    B.solidify(lip, 0.02)
    for o in (conch, lip):
        place(o, rot=(0, 78, 20))
        place(o, (0, 0, 0.22))
    out.append(kit([conch, lip], 'T_CONCH', ao=0.4))
    low = scallop('cl', 0.5, 13, 'pearl_rose')
    top = scallop('ct', 0.5, 13, 'pearl_rose')
    place(top, rot=(180, 0, 0))
    place(top, rot=(180 - 62, 0, 0))
    pe = [B.uvsphere('p%d' % k, 0.09 - k * 0.015, (0.1 * (k - 1), -0.22 + 0.05 * (k % 2), 0.1 - k * 0.01), seg=12, rings=8, material='pearl_white') for k in range(3)]
    out.append(kit([low, top] + pe, 'T_CLAM', ao=0.35))
    cor = [B.cylinder('c0', 0.05, 0.6, (0, 0, 0), seg=7, material='ceramic_coral', r2=0.025)]
    for k, (a, tilt, h, z) in enumerate([(0, 40, 0.4, 0.2), (130, 45, 0.35, 0.3), (250, 38, 0.38, 0.25), (60, 60, 0.25, 0.42), (200, 55, 0.22, 0.45)]):
        c = B.cylinder('c%d' % (k + 1), 0.035, h, (0, 0, 0), seg=6, material='ceramic_coral', r2=0.012)
        place(c, rot=(tilt, 0, a))
        place(c, (0, 0, z))
        cor.append(c)
    cor.append(lathe('cb', [(0, 0), (0.16, 0), (0.15, 0.04), (0, 0.05)], 12, 'blackStone_reef'))
    out.append(kit(cor, 'T_CORAL', ao=0.3))
    return out


def ocean_kit():
    objs = [ocean_b1(), ocean_b2(), ocean_b3(), ocean_b4(), ocean_b5(), ocean_pawn(), ocean_train()] + ocean_decor() + ocean_table()
    return objs, {'max_tris': 4200, 'closed': False, 'layout': (6, 1.3, 1.3)}


def ocean_station():               # 海底列車總站：月台＋玻璃拱頂（黃銅拱肋）＋鐘＋站牌
    o = []
    o.append(bbox_box('plat', 3.6, 1.3, 0.14, 0.0, 'pearl', 0.03))
    o.append(bbox_box('edge', 3.6, 0.08, 0.02, 0.14, 'emissive_cyan', 0, x=0, y=-0.6))
    # 拱頂：半圓柱玻璃（沿 X）
    arch = lathe('roof', [(0.62, -1.7), (0.62, 1.7)], 18, 'clearGlass_aqua', close=False)
    place(arch, (0, 0, 0), (0, 90, 0))
    B.bisect(arch, (0, 0, 0), (0, 0, -1), fill=False)
    place(arch, (0, 0, 0.16))
    o.append(arch)
    for k in range(6):
        x = -1.6 + k * 0.64
        rib = torus('rib%d' % k, 0.63, 0.022, 0.0, seg=20, rseg=4, mat='brass')
        place(rib, (0, 0, 0), (90, 0, 90))
        B.bisect(rib, (0, 0, 0), (0, 0, -1), fill=True)
        place(rib, (x, 0, 0.16))
        o.append(rib)
    post = B.cylinder('post', 0.035, 0.7, (1.2, -0.35, 0.14), seg=8, material='brass')
    clock = B.cylinder('clock', 0.13, 0.05, (0, 0, 0), seg=18, material='ceramic')
    place(clock, (1.2, -0.38, 0.95), (90, 0, 0))
    rim = torus('crim', 0.13, 0.015, 0.0, seg=18, rseg=4, mat='brass')
    place(rim, (1.2, -0.405, 0.95), (90, 0, 0))
    sign = bbox_box('sign', 0.9, 0.05, 0.2, 0.62, 'emissive_sign', 0, x=-0.9, y=-0.5)
    sp1 = B.cylinder('sp1', 0.02, 0.62, (-1.3, -0.5, 0.14), seg=6, material='brass')
    sp2 = B.cylinder('sp2', 0.02, 0.62, (-0.5, -0.5, 0.14), seg=6, material='brass')
    for k in range(3):
        o.append(bbox_box('bench%d' % k, 0.42, 0.14, 0.08, 0.14, 'oak', 0.01, x=-0.6 + k * 0.6, y=0.35))
    return o + [post, clock, rim, sign, sp1, sp2]


def ocean_jelly():                 # 水母花園：大玻璃穹頂罩著一座珊瑚花園（水母在網頁端另外放、會浮動）
    o = []
    o.append(lathe('base', [(0, 0), (1.5, 0), (1.53, 0.06), (1.48, 0.14), (1.4, 0.16), (0, 0.16)], 32, 'pearl'))
    o.append(lathe('sand', [(0, 0.16), (1.38, 0.16), (1.2, 0.2), (0.6, 0.24), (0, 0.25)], 24, 'plaster_sand'))
    o.append(lathe('dome', [(1.39, 0.16), (1.37, 0.5), (1.27, 0.88), (1.08, 1.2), (0.8, 1.45), (0.42, 1.6), (0, 1.65)], 32, 'opticalGlass'))
    o.append(torus('r0', 1.4, 0.03, 0.18, seg=32, rseg=4, mat='brass'))
    o.append(torus('r1', 1.1, 0.022, 1.18, seg=28, rseg=4, mat='brass'))
    o.append(lathe('cap', [(0, 1.62), (0.18, 1.62), (0.14, 1.7), (0, 1.78)], 12, 'brass'))
    for k in range(7):
        a = TAU * k / 7
        r = 0.55 + 0.35 * (k % 3) / 2
        c = B.cylinder('cor%d' % k, 0.05, 0.3 + 0.12 * (k % 3), (r * math.cos(a), r * math.sin(a), 0.2), seg=6, material='ceramic_coral' if k % 2 else 'ceramic_fan', r2=0.02)
        o.append(c)
        o.append(B.uvsphere('cb%d' % k, 0.06, (r * math.cos(a), r * math.sin(a), 0.5 + 0.12 * (k % 3)), seg=6, rings=4, material='ceramic_coral' if k % 2 else 'ceramic_fan'))
    o.append(lathe('lamp', [(0, 0.24), (0.1, 0.24), (0.06, 0.5), (0.0, 0.52)], 8, 'emissive_cyan'))
    return o


def ocean_palace():                # 水晶宮殿：珍珠基座、拱門，七支水晶塔
    o = []
    o.append(lathe('plinth', [(0, 0), (1.45, 0), (1.47, 0.08), (1.3, 0.14), (1.25, 0.3), (1.1, 0.34), (0, 0.34)], 8, 'pearl'))
    o.append(torus('trim', 1.27, 0.03, 0.31, seg=8, rseg=4, mat='brass'))
    spires = [(0, 0, 0.42, 1.9, 0.7), (0.62, 0.1, 0.24, 1.15, 0.42), (-0.55, 0.35, 0.22, 1.0, 0.4), (0.15, -0.66, 0.2, 0.9, 0.36),
              (-0.35, -0.5, 0.18, 0.78, 0.32), (0.5, 0.62, 0.17, 0.7, 0.3), (-0.75, -0.1, 0.15, 0.6, 0.28)]
    for k, (x, y, r, h, tip) in enumerate(spires):
        p = prism('sp%d' % k, r, h, tip, 6, 'acrylic_aqua' if k % 3 else 'opticalGlass_aqua', z=0.34, waist=0.86)
        place(p, (x, y, 0))
        o.append(p)
        o.append(place(ring_band('col%d' % k, r * 1.08, r * 0.7, 0.34, 0.42, 6, 'brass'), (x, y, 0)))
    # 正面拱門（三座）
    for k in range(3):
        x = -0.6 + k * 0.6
        a = B.extrude_outline('arch%d' % k, B.arch_outline(0.34, 0.3, n=6), 0.08, 'pearl')
        place(a, (x, -1.28, 0.34))
        o.append(a)
    o.append(B.uvsphere('heart', 0.12, (0, 0, 1.4), seg=10, rings=6, material='emissive_cyan'))
    return o


def ocean_coral():                 # 珊瑚商業街：弧形街道、四間泡泡小店、珊瑚拱門
    o = []
    o.append(bbox_box('street', 3.2, 1.2, 0.08, 0.0, 'plaster_sand', 0.02))
    o.append(bbox_box('walk', 3.0, 0.36, 0.02, 0.08, 'pearl', 0, y=-0.1))
    cols = ['lacquer_coral', 'lacquer_lilac', 'lacquer_mint', 'lacquer_gold']
    for k in range(4):
        x = -1.2 + k * 0.8
        o.append(lathe('pod%d' % k, [(0, 0.08), (0.28, 0.08), (0.3, 0.3), (0.24, 0.5), (0.12, 0.6), (0, 0.62)], 14, 'pearl'))
        place(o[-1], (x, 0.28, 0))
        aw = lathe('aw%d' % k, [(0.0, 0.42), (0.32, 0.34), (0.33, 0.32), (0.0, 0.4)], 10, cols[k])
        B.bisect(aw, (0, 0, 0), (0, 1, 0), fill=True)
        place(aw, (x, 0.12, 0))
        o.append(aw)
        o.append(place(bbox_box('win%d' % k, 0.26, 0.02, 0.16, 0.12, 'emissive_window'), (x, 0.0, 0)))
    for k in range(2):
        x = -1.5 + k * 3.0
        arc = torus('arc%d' % k, 0.6, 0.06, 0.0, seg=14, rseg=5, mat='ceramic_coral')
        place(arc, (0, 0, 0), (90, 0, 0))
        B.bisect(arc, (0, 0, 0), (0, 0, -1), fill=True)
        place(arc, (x, -0.2, 0.08), (0, 0, 90))
        o.append(arc)
    return o


def ocean_lab():                   # 深海觀察站：三腳架上的球艙、一圈舷窗燈、天線
    o = []
    o.append(lathe('pad', [(0, 0), (0.9, 0), (0.92, 0.05), (0.85, 0.09), (0, 0.09)], 16, 'concrete_sea'))
    for k in range(3):
        a = TAU * k / 3
        leg = B.cylinder('leg%d' % k, 0.04, 0.85, (0, 0, 0), seg=6, material='iron')
        place(leg, (0, 0, 0), (-18, 0, math.degrees(a) + 90))
        place(leg, (0.55 * math.cos(a), 0.55 * math.sin(a), 0.07))
        o.append(leg)
    o.append(B.uvsphere('pod', 0.55, (0, 0, 1.15), seg=20, rings=12, material='chrome_sub'))
    o.append(place(ring_band('belt', 0.565, 0.53, 1.08, 1.2, 20, 'emissive_cyan'), (0, 0, 0)))
    o.append(B.cylinder('mast', 0.025, 0.55, (0, 0, 1.68), seg=6, material='brass'))
    o.append(B.uvsphere('tip', 0.05, (0, 0, 2.25), seg=8, rings=5, material='emissive_warm'))
    hatch = B.cylinder('hatch', 0.16, 0.05, (0, 0, 0), seg=14, material='brass')
    place(hatch, (0, -0.55, 1.2), (90, 0, 0))
    o.append(hatch)
    return o


def scallop(name, r, ribs, mat, flat=0.32):
    """扇貝殼的一半：壓扁的球、放射狀的稜，只留 y<0 的那半（扇形，鉸鍊在 x 軸上）。"""
    sh = B.uvsphere(name, r, (0, 0, 0), seg=28, rings=10, material=mat)

    def f(v):
        t = math.atan2(v.y, v.x)
        k = 1 + 0.07 * abs(math.cos(t * ribs / 2))
        return (v.x * k, v.y * k, v.z * flat)
    B.deform(sh, f)
    B.bisect(sh, (0, 0, 0), (0, 1, 0), fill=True)
    B.bisect(sh, (0, 0, 0), (0, 0, -1), fill=True)
    return sh


def ocean_resort():                # 珍珠度假村：打開的大扇貝，裡面一顆大珍珠，前面木棧道
    o = []
    low = scallop('low', 1.25, 13, 'pearl_rose')
    o.append(low)
    top = scallop('top', 1.25, 13, 'pearl_rose')
    place(top, (0, 0, 0), (180, 0, 0))        # 翻過來：殼口朝下、扇面朝 +y
    place(top, (0, 0, 0), (180 - 58, 0, 0))   # 繞鉸鍊（x 軸）掀開
    place(top, (0, 0.02, 0.06))
    o.append(top)
    o.append(lathe('hinge', [(0, -0.12), (0.12, -0.12), (0.12, 0.12), (0, 0.12)], 10, 'pearl'))
    place(o[-1], (0, 0, 0), (0, 90, 0))
    place(o[-1], (0, 0.0, 0.06))
    o.append(B.uvsphere('pearl', 0.36, (0, -0.55, 0.34), seg=20, rings=12, material='pearl'))
    o.append(bbox_box('deck', 2.6, 0.46, 0.06, 0.0, 'oak', 0.01, y=-1.42))
    for k in range(6):
        o.append(B.cylinder('pile%d' % k, 0.03, 0.12, (-1.15 + k * 0.46, -1.62, -0.06), seg=6, material='oak'))
    return o

def ocean_lm():
    sets = [('station', ocean_station), ('jelly', ocean_jelly), ('palace', ocean_palace), ('coral', ocean_coral), ('lab', ocean_lab), ('resort', ocean_resort)]
    objs = [lm_join(fn(), k) for k, fn in sets]
    return objs, {'max_tris': 4200, 'closed': False, 'layout': (3, 3.8, 3.8)}



# ═════════════════════════ 薔薇夜宴 ═════════════════════════
# 維多利亞哥德式小鎮：奶油色灰泥牆、黑石板屋頂、酒紅與黃銅點綴、暖黃燈窗。正面朝 -Y（網頁端朝街道）。
# 第二輪：每扇窗都有外框與窗台、屋簷有線腳、門有門廊、屋頂有鐵花脊飾與煙囪帽，旗子會飄。
def gable(name, w, d, h, z, mat, ridge='Y'):
    """人字屋頂（三角柱）：ridge='Y'＝屋脊前後走向（三角形山牆朝正面），'X'＝屋脊左右走向。"""
    if ridge == 'Y':
        return B.extrude_outline(name, [(-w / 2, z), (w / 2, z), (0, z + h)], d, mat)
    o = B.extrude_outline(name, [(-d / 2, z), (d / 2, z), (0, z + h)], w, mat)
    return place(o, rot=(0, 0, 90))


def hip(name, w, d, h, z, mat, x=0.0, y=0.0):
    """四坡屋頂：矩形收成一條屋脊。"""
    rl = max(0.002, w - d)
    return B.loft(name, [B.rect_section(x, y, z, w, d), B.rect_section(x, y, z + h, rl, 0.002)], mat)


def mansard(name, w, d, h, z, mat, k=0.72, x=0.0, y=0.0):
    """馬薩式屋頂：陡坡收到較小的平頂。"""
    return B.loft(name, [B.rect_section(x, y, z, w, d), B.rect_section(x, y, z + h, w * k, d * k)], mat)


def spire(name, r, h, z, mat, sides=4, x=0.0, y=0.0):
    """尖塔頂：四角錐（面對齊 X/Y）或 n 角錐。"""
    o = lathe(name, [(0, z), (r * (math.sqrt(2) if sides == 4 else 1), z), (0, z + h)], sides, mat)
    if sides == 4:
        place(o, rot=(0, 0, 45))
    return place(o, (x, y, 0))


def arch_win(name, x, y, z, w, h, mat='emissive_window', t=0.03, frame='lacquer_cream'):
    """哥德尖拱窗（貼在 -Y 牆面）：第二輪起一律帶外框（frame=None 不要框）。"""
    if frame:
        return win(name, x, y, z, w, h, glass=mat, frame=frame, f=max(0.008, w * 0.14), t=t * 0.7, sill=w > 0.07, arch=True)
    o = B.extrude_outline(name, B.arch_outline(w, max(0.0, h - w * 0.866), n=4, base=z, cx=x), t, mat)
    return place(o, (0, y - t / 2 + 0.004, 0))


def crest(name, x0, x1, y, z, n=None, mat='iron'):
    """屋脊上的鐵花脊飾：一排小尖矛（細節）。"""
    n = n or max(3, int((x1 - x0) / 0.05))
    out = [Dt(B.box(name + 'b', (x1 - x0, 0.008, 0.008), ((x0 + x1) / 2, y, z + 0.004), mat), 2)]
    for k in range(n + 1):
        x = x0 + (x1 - x0) * k / n
        out.append(Dt(lathe('%s%d' % (name, k), [(0, z), (0.006, z), (0.003, z + 0.03), (0, z + 0.04)], 4, mat), 2))
        place(out[-1], (x, y, 0))
    return out


def flower_box(name, x, y, z, w):
    """窗下花台：木箱＋一排玫瑰（細節）。"""
    out = [Dt(B.box(name, (w, 0.04, 0.03), (x, y - 0.02, z), 'walnut'), 1)]
    for k in range(3):
        out.append(Dt(B.uvsphere('%s%d' % (name, k), 0.016, (x + (k - 1) * w * 0.32, y - 0.025, z + 0.02), seg=5, rings=3, material='plastic_leaf' if k % 2 else 'ceramic_rose'), 3))
    return out


def door_lamp(name, x, y, z):
    """門邊的壁燈：鐵臂＋燭光燈籠。"""
    return [S(B.box(name + 'a', (0.008, 0.04, 0.008), (x, y - 0.02, z), 'iron')), S(B.box(name + 'g', (0.024, 0.024, 0.034), (x, y - 0.04, z - 0.012), 'emissive_candle')),
            Dt(lathe(name + 'c', [(0, z + 0.005), (0.02, z + 0.005), (0, z + 0.022)], 4, 'iron'), 3)]


def porch(name, x, y, w, h, d=0.1, col='lacquer_cream', roof='ceramic_black'):
    """門廊：兩根柱子撐著一個小山牆雨遮，前面一級台階。y＝牆面。"""
    out = [F(bbox_box(name + 'st', w + 0.06, d + 0.04, 0.025, 0.0, 'marble', x=x, y=y - d / 2 - 0.02))]
    for sx in (-1, 1):
        out.append(W_(lathe('%sc%d' % (name, sx + 1), [(0, 0.025), (0.016, 0.025), (0.012, 0.035), (0.011, h - 0.01), (0.016, h), (0, h)], 8, col)))
        place(out[-1], (x + sx * w / 2, y - d + 0.012, 0))
    out.append(R(bbox_box(name + 'b', w + 0.05, d + 0.02, 0.02, h, col, x=x, y=y - d / 2)))
    g = gable(name + 'g', w + 0.07, d + 0.03, 0.06, h + 0.02, roof)
    out.append(R(place(g, (x, y - d / 2, 0))))
    return out


def shop_sign(name, x, y, z, mat='lacquer_owner'):
    """掛在牆上的店招：鐵臂伸出、下面吊一塊擁有者顏色的木牌（會輕輕晃）。"""
    out = [S(B.box(name + 'a', (0.008, 0.1, 0.008), (x, y - 0.05, z), 'iron')),
           S(Dt(B.box(name + 'h', (0.004, 0.004, 0.02), (x, y - 0.085, z - 0.01), 'iron')))]
    bd = B.box(name + 'b', (0.012, 0.07, 0.05), (x, y - 0.085, z - 0.045), mat)
    out.append(tag(bd, st=3, wv=lambda co, zt=z: max(0.0, min(1.0, (zt - co.z) / 0.07)) * 0.5, wt=2))
    return out


def rose_b1():                     # 小屋：黑石基座、半木構奶油色牆、人字黑瓦屋頂（博風板）、煙囪、框窗＋花台、擁有者顏色的門與店招
    o = [F(bbox_box('pl', 0.72, 0.66, 0.05, 0, 'blackStone', 0.012)),
         W_(bbox_box('w', 0.58, 0.5, 0.34, 0.05, 'plaster_sand')),
         R(gable('r', 0.72, 0.64, 0.32, 0.37, 'ceramic_black')),
         W_(B.extrude_outline('gw', [(-0.29, 0.39), (0.29, 0.39), (0, 0.66)], 0.48, 'plaster_sand')),
         chimney('ch', 0.17, 0.08, 0.5, 0.3),
         W_(facade_box('drf', 0, -0.25, 0.05, 0.15, 0.23, 'lacquer_cream', t=0.02)),
         W_(facade_box('dr', 0, -0.25, 0.05, 0.11, 0.2, 'lacquer_owner', t=0.028)),
         Dt(facade_box('dk', 0.035, -0.25, 0.14, 0.012, 0.012, 'brass', t=0.034), 1),
         win('w1', -0.18, -0.25, 0.17, 0.1, 0.11, cross=True), win('w2', 0.18, -0.25, 0.17, 0.1, 0.11, cross=True),
         flower_box('fb1', -0.18, -0.25, 0.14, 0.13), flower_box('fb2', 0.18, -0.25, 0.14, 0.13),
         S(place(B.cylinder('gw2', 0.045, 0.02, (0, 0, 0), seg=12, material='emissive_window'), (0, -0.245, 0.5), (90, 0, 0))),
         Dt(place(torus('gw2r', 0.048, 0.008, 0, seg=12, rseg=3, mat='lacquer_cream'), (0, -0.255, 0.5), (90, 0, 0)), 2),
         F(bbox_box('st', 0.2, 0.08, 0.025, 0.05, 'blackStone_trim', y=-0.29)),
         door_lamp('dl', 0.1, -0.25, 0.22), shop_sign('sg', -0.3, -0.2, 0.33)]
    # 半木構：轉角柱、腰梁（細節）
    for sx in (-1, 1):
        o.append(Dt(facade_box('tp%d' % (sx + 1), sx * 0.28, -0.25, 0.05, 0.022, 0.34, 'darkWood', t=0.012), 1))
    o.append(Dt(facade_box('tb', 0, -0.25, 0.3, 0.58, 0.018, 'darkWood', t=0.012), 1))
    # 博風板：山牆兩道斜邊（細節）
    for sx in (-1, 1):
        bb = B.box('bb%d' % (sx + 1), (0.4, 0.02, 0.026), (0, 0, 0), 'lacquer_cream')
        place(bb, rot=(0, -sx * 42.5, 0))
        o.append(Dt(place(bb, (sx * 0.17, -0.325, 0.53)), 2))
    for k, sx in enumerate((-1, 1)):
        o.append(Dt(B.uvsphere('bu%d' % k, 0.06, (sx * 0.28, -0.31, 0.08), seg=7, rings=4, material='plastic_leaf'), 3))
        o.append(Dt(B.uvsphere('ro%d' % k, 0.022, (sx * 0.28, -0.35, 0.13), seg=5, rings=3, material='ceramic_rose'), 3))
    return kit(o, 'B1')


def rose_b2():                     # 洋房：兩層玫瑰灰泥、隅石、腰線簷口、凸窗、二樓鐵欄陽台、門廊、馬薩屋頂＋老虎窗、鐵花脊飾、兩支煙囪
    o = [F(bbox_box('pl', 0.8, 0.72, 0.05, 0, 'blackStone', 0.012)),
         W_(bbox_box('w', 0.64, 0.54, 0.6, 0.05, 'plaster_rose')),
         W_(cornice('cor', 0.66, 0.56, 0.35, 0.03)),
         R(cornice('eav', 0.68, 0.58, 0.64, 0.04)),
         R(mansard('rf', 0.7, 0.6, 0.22, 0.68, 'ceramic_black', 0.7)),
         R(bbox_box('rt', 0.49, 0.42, 0.02, 0.9, 'blackStone_trim')),
         crest('cr', -0.22, 0.22, 0, 0.92),
         W_(bbox_box('bay', 0.26, 0.1, 0.5, 0.05, 'lacquer_cream', y=-0.31, x=0.17)),
         win('bw1', 0.17, -0.36, 0.13, 0.16, 0.15, cross=True, sill=False, f=0.01), win('bw2', 0.17, -0.36, 0.4, 0.16, 0.15, cross=True, sill=False, f=0.01),
         R(bbox_box('bcap', 0.29, 0.13, 0.03, 0.55, 'lacquer_wine', y=-0.31, x=0.17)),
         W_(facade_box('dr', -0.17, -0.27, 0.05, 0.11, 0.21, 'lacquer_owner', t=0.026)),
         Dt(facade_box('dtr', -0.17, -0.27, 0.26, 0.14, 0.02, 'lacquer_cream', t=0.024), 1),
         porch('po', -0.17, -0.27, 0.16, 0.25, d=0.09),
         win('w2', -0.17, -0.27, 0.42, 0.1, 0.15, cross=True, key=True),
         chimney('ch', 0.24, 0.16, 0.76, 0.26), chimney('ch2', -0.25, 0.18, 0.76, 0.22, w=0.07)]
    # 二樓的鐵欄小陽台（在門廊上方）
    o.append(W_(bbox_box('bal', 0.2, 0.08, 0.015, 0.37, 'blackStone_trim', x=-0.17, y=-0.31)))
    o += rail('br', -0.27, -0.07, -0.345, 0.385, h=0.045)
    for sx in (-1, 1):
        o.append(Dt(facade_box('q%d' % (sx + 1), sx * 0.315, -0.27, 0.05, 0.03, 0.59, 'lacquer_cream', t=0.012), 1))
    for k, sx in enumerate((-1, 1)):
        o.append(W_(bbox_box('dm%d' % k, 0.1, 0.12, 0.1, 0.72, 'lacquer_cream', x=sx * 0.18, y=-0.24)))
        o.append(R(place(gable('dmr%d' % k, 0.13, 0.14, 0.07, 0.82, 'ceramic_black'), (sx * 0.18, -0.24, 0))))
        o.append(win('dmw%d' % k, sx * 0.18, -0.3, 0.74, 0.055, 0.065, sill=False, f=0.008))
        o.append(S(B.cylinder('fi%d' % k, 0.012, 0.08, (sx * 0.22, 0, 0.92), seg=6, material='brass', r2=0.002)))
    # 側面也有窗（轉到 ±X 面）
    for sx in (-1, 1):
        o.append(around(win('sw%d' % (sx + 1), 0.06, -0.32, 0.42, 0.09, 0.14) + win('sx%d' % (sx + 1), 0.06, -0.32, 0.14, 0.09, 0.14), 90 * sx))
    return kit(o, 'B2')


def rose_b3():                     # 宅邸：酒紅主樓＋奶油色簷口、四坡頂、中央鐘樓（尖頂、擁有者旗）、框起來的尖拱窗、門廊、陽台、壁燈、煙囪
    o = [F(bbox_box('pl', 0.92, 0.8, 0.06, 0, 'blackStone', 0.015)),
         W_(bbox_box('wl', 0.84, 0.5, 0.46, 0.06, 'lacquer_wine')),
         R(cornice('cr', 0.88, 0.54, 0.51, 0.04)),
         R(hip('rl', 0.9, 0.56, 0.2, 0.55, 'ceramic_black')),
         crest('cs', -0.17, 0.17, 0, 0.75),
         W_(bbox_box('tw', 0.24, 0.24, 0.86, 0.06, 'lacquer_cream', y=-0.2)),
         R(cornice('twc', 0.26, 0.26, 0.9, 0.035, 'blackStone_trim', y=-0.2)),
         R(spire('tsp', 0.135, 0.36, 0.935, 'ceramic_black', y=-0.2)),
         S(B.cylinder('fin', 0.01, 0.16, (0, -0.2, 1.27), seg=6, material='brass', r2=0.003)),
         pennant('flag', 0.01, -0.2, 1.33),
         S(place(B.cylinder('clk', 0.06, 0.012, (0, 0, 0), seg=16, material='pearl_white'), (0, -0.322, 0.74), (90, 0, 0))),
         S(place(torus('clr', 0.066, 0.008, 0, seg=16, rseg=4, mat='brass'), (0, -0.33, 0.74), (90, 0, 0))),
         Dt(B.box('ch1', (0.006, 0.006, 0.045), (0, -0.334, 0.755), 'iron'), 3), Dt(B.box('ch2', (0.035, 0.006, 0.006), (0.014, -0.334, 0.74), 'iron'), 3),
         arch_win('dr', 0, -0.32, 0.06, 0.12, 0.22, 'emissive_warm'),
         porch('po', 0, -0.32, 0.2, 0.28, d=0.08),
         arch_win('tw1', 0, -0.32, 0.42, 0.08, 0.16),
         chimney('chA', 0.33, 0.12, 0.6, 0.22), chimney('chB', -0.33, 0.12, 0.6, 0.22),
         door_lamp('dl1', -0.13, -0.32, 0.26), door_lamp('dl2', 0.13, -0.32, 0.26)]
    for k, sx in enumerate((-1, 1)):
        for j, z in enumerate((0.12, 0.32)):
            o.append(arch_win('w%d%d' % (k, j), sx * 0.24, -0.25, z, 0.08, 0.15))
            o.append(arch_win('v%d%d' % (k, j), sx * 0.37, -0.25, z, 0.06, 0.15))
        o.append(W_(bbox_box('bl%d' % k, 0.2, 0.07, 0.014, 0.29, 'blackStone_trim', x=sx * 0.305, y=-0.285)))
        o += rail('bal%d' % k, sx * 0.305 - 0.1, sx * 0.305 + 0.1, -0.315, 0.304, h=0.04)
        o.append(around(arch_win('sw%d' % k, 0, -0.42, 0.18, 0.08, 0.17), 90 * (1 if sx > 0 else -1)))
    return kit(o, 'B3')


def rose_b4():                     # 莊園：石砌台地＋欄杆、奶油色主樓＋馬薩頂、兩座圓塔（酒紅尖頂、擁有者旗）、玻璃溫室、玫瑰樹籬、門柱燈
    o = [F(bbox_box('pl', 0.96, 1.02, 0.06, 0, 'blackStone', 0.015)),
         W_(bbox_box('wl', 0.7, 0.46, 0.56, 0.06, 'plaster_sand', y=0.12)),
         R(cornice('cr', 0.74, 0.5, 0.6, 0.035, 'lacquer_wine', y=0.12)),
         R(mansard('rf', 0.74, 0.5, 0.2, 0.635, 'ceramic_black', 0.68, y=0.12)),
         R(bbox_box('rt', 0.5, 0.34, 0.02, 0.835, 'blackStone_trim', y=0.12)),
         crest('cs', -0.2, 0.2, 0.12, 0.855),
         chimney('ch', 0.22, 0.24, 0.7, 0.24),
         W_(facade_box('dr', 0, -0.11, 0.06, 0.14, 0.22, 'lacquer_owner', t=0.026)),
         porch('po', 0, -0.11, 0.18, 0.3, d=0.08),
         W_(lathe('gh', [(0.0, 0.06), (0.17, 0.06), (0.17, 0.12), (0.15, 0.2), (0.1, 0.26), (0, 0.29)], 14, 'clearGlass')),
         Dt(torus('ghr', 0.17, 0.008, 0.12, seg=14, rseg=4, mat='brass'), 1),
         W_(B.uvsphere('ghp', 0.06, (0, 0, 0.1), seg=7, rings=4, material='plastic_leaf')),
         S(lathe('ghf', [(0, 0.28), (0.012, 0.28), (0, 0.33)], 6, 'brass'))]
    for p in o[-5:]:
        place(p, (0.0, -0.34, 0))
    for k, sx in enumerate((-1, 1)):
        x = sx * 0.36
        o.append(W_(B.cylinder('tw%d' % k, 0.12, 0.78, (x, -0.1, 0.06), seg=14, material='plaster_sand')))
        o.append(R(B.cylinder('tb%d' % k, 0.135, 0.03, (x, -0.1, 0.84), seg=14, material='lacquer_cream')))
        o.append(R(place(lathe('ts%d' % k, [(0, 0.87), (0.145, 0.87), (0.06, 1.05), (0, 1.22)], 14, 'lacquer_wine'), (x, -0.1, 0))))
        o.append(S(B.cylinder('tf%d' % k, 0.008, 0.12, (x, -0.1, 1.2), seg=5, material='brass')))
        o.append(pennant('fl%d' % k, x, -0.1, 1.25, 0.9))
        for j, z in enumerate((0.2, 0.48)):
            o.append(arch_win('tw%d%d' % (k, j), x, -0.215, z, 0.06, 0.13))
        for j, z in enumerate((0.16, 0.4)):
            o.append(win('w%d%d' % (k, j), sx * 0.15, -0.11, z, 0.09, 0.14, cross=True, key=True))
        o.append(Dt(bbox_box('hg%d' % k, 0.3, 0.07, 0.07, 0.06, 'plastic_leaf', 0.02, x=sx * 0.27, y=-0.46), 3))
        for j in range(3):
            o.append(Dt(B.uvsphere('rs%d%d' % (k, j), 0.022, (sx * (0.16 + j * 0.1), -0.47, 0.14), seg=5, rings=3, material='ceramic_rose'), 3))
        # 前院門柱＋燈
        o.append(F(bbox_box('gp%d' % k, 0.05, 0.05, 0.12, 0.06, 'marble', x=sx * 0.12, y=-0.48)))
        o.append(S(B.uvsphere('gl%d' % k, 0.022, (sx * 0.12, -0.48, 0.2), seg=6, rings=4, material='emissive_candle')))
        # 側翼窗
        o.append(around(win('sw%d' % k, 0.12, -0.35, 0.3, 0.09, 0.15, cross=True), 90 * sx))
    # 台地前緣的欄杆
    o += rail('tr', -0.46, -0.16, -0.5, 0.06, h=0.04, mat='marble', post=0.012)
    o += rail('tr2', 0.16, 0.46, -0.5, 0.06, h=0.04, mat='marble', post=0.012)
    return kit(o, 'B4')


def rose_b5():                     # 藝術地標：黑石哥德教堂——雙塔尖頂（小尖塔）、擁有者顏色的玫瑰窗（金色花窗格）、三重尖拱門、飛扶壁＋尖頂、立面掛布
    o = [F(bbox_box('st1', 0.98, 1.08, 0.05, 0, 'marble', 0.01)),
         F(bbox_box('st2', 0.88, 0.98, 0.05, 0.05, 'marble', 0.01)),
         W_(bbox_box('nv', 0.46, 0.78, 0.74, 0.1, 'blackStone_trim', y=0.06)),
         R(gable('nr', 0.5, 0.8, 0.3, 0.84, 'ceramic_black')),
         crest('cs', -0.0, 0.0, 0.06, 1.14, n=1),
         W_(bbox_box('fc', 0.5, 0.06, 0.9, 0.1, 'blackStone', y=-0.36)),
         R(place(B.extrude_outline('fg', [(-0.25, 1.0), (0.25, 1.0), (0, 1.26)], 0.06, 'blackStone'), (0, -0.36, 0))),
         S(place(B.cylinder('rw', 0.11, 0.02, (0, 0, 0), seg=20, material='emissive_owner'), (0, -0.39, 0.74), (90, 0, 0))),
         S(place(torus('rwr', 0.11, 0.012, 0, seg=20, rseg=4, mat='gold'), (0, -0.405, 0.74), (90, 0, 0))),
         S(B.cylinder('cf', 0.01, 0.12, (0, -0.36, 1.25), seg=5, material='gold'))]
    # 玫瑰窗的花窗格：八道金色輻條＋內圈（細節）
    for k in range(8):
        sp = B.box('rs%d' % k, (0.2, 0.006, 0.006), (0, 0, 0), 'gold')
        place(sp, rot=(0, k * 22.5, 0))
        o.append(Dt(place(sp, (0, -0.408, 0.74)), 3))
    o.append(Dt(place(torus('rwi', 0.045, 0.006, 0, seg=12, rseg=3, mat='gold'), (0, -0.41, 0.74), (90, 0, 0)), 3))
    # 三重尖拱門（中間大、兩側小），每道門外一圈線腳
    for k, (x, w, h) in enumerate(((0, 0.16, 0.34), (-0.16, 0.08, 0.22), (0.16, 0.08, 0.22))):
        o.append(arch_win('dr%d' % k, x, -0.39, 0.1, w, h, 'emissive_candle', frame='marble'))
    for k, sx in enumerate((-1, 1)):
        x = sx * 0.3
        o.append(W_(bbox_box('t%d' % k, 0.2, 0.2, 1.18, 0.1, 'blackStone', x=x, y=-0.3)))
        o.append(R(bbox_box('tc%d' % k, 0.23, 0.23, 0.03, 1.28, 'gold', x=x, y=-0.3)))
        o.append(R(spire('sp%d' % k, 0.11, 0.62, 1.31, 'blackStone_trim', x=x, y=-0.3)))
        o.append(S(B.cylinder('sf%d' % k, 0.012, 0.14, (x, -0.3, 1.9), seg=6, material='gold', r2=0.002)))
        for jx in (-1, 1):
            for jy in (-1, 1):
                o.append(Dt(R(lathe('pn%d%d%d' % (k, jx + 1, jy + 1), [(0, 1.31), (0.018, 1.31), (0, 1.42)], 4, 'blackStone_trim')), 2))
                place(o[-1], (x + jx * 0.1, -0.3 + jy * 0.1, 0))
        for j, z in enumerate((0.2, 0.62, 1.0)):
            o.append(arch_win('tw%d%d' % (k, j), x, -0.4, z, 0.07, 0.17, 'emissive_window' if j < 2 else 'emissive_candle'))
        o.append(banner('bn%d' % k, x, -0.4, 0.58, 0.1, 0.26))
        for j in range(3):
            y = -0.1 + j * 0.26
            fb = B.extrude_outline('fb%d%d' % (k, j), [(0, 0), (0.12, 0), (0.12, 0.08), (0, 0.62)], 0.05, 'blackStone')
            if sx < 0:
                place(fb, rot=(0, 0, 180))
            o.append(W_(place(fb, (sx * 0.23, y, 0.1))))
            o.append(Dt(R(lathe('fp%d%d' % (k, j), [(0, 0.18), (0.022, 0.18), (0, 0.32)], 4, 'blackStone_trim')), 2))
            place(o[-1], (sx * 0.34, y, 0))
            nw = arch_win('nw%d%d' % (k, j), 0, 0, 0.3, 0.07, 0.22, 'emissive_owner')
            around(nw, 90 * sx)
            o.append(W_(place(nw, (0, y + 0.13, 0))))
    return kit(o, 'B5', ao=0.36)


def rose_pawn():                   # 棋子：黑漆皇后棋——黃銅底環、擁有者顏色的絲絨裙帶、珍珠頸、金冠＋發光寶石
    prof = [(0, 0), (0.3, 0), (0.31, 0.035), (0.29, 0.07), (0.22, 0.1), (0.2, 0.13), (0.15, 0.2), (0.12, 0.3), (0.1, 0.44), (0.09, 0.52), (0.13, 0.56), (0.14, 0.6), (0.1, 0.63), (0, 0.63)]
    mats = ['brass', 'brass', 'brass', 'lacquer_black', 'lacquer_owner', 'lacquer_owner', 'lacquer_black', 'lacquer_black', 'lacquer_black', 'pearl_white', 'pearl_white', 'pearl_white', 'pearl_white']
    body = lathe('body', prof, 24, None, mats=mats)
    head = B.uvsphere('head', 0.1, (0, 0, 0.7), seg=14, rings=8, material='lacquer_black')
    crown = lathe('crown', [(0.07, 0.76), (0.11, 0.78), (0.12, 0.86), (0.09, 0.84), (0.07, 0.8)], 15, 'gold',
                  radial=lambda i, t, r, z: r * (1 + (0.3 * max(0.0, math.cos(t * 5)) ** 2 if z > 0.83 else 0)))
    gem = B.uvsphere('gem', 0.045, (0, 0, 0.87), seg=8, rings=5, material='emissive_owner')
    return kit([body, head, crown, gem], 'PAWN', ao=0.15)


def rose_decor():
    out = [kit([bbox_box('h', 0.62, 0.22, 0.26, 0, 'plastic_leaf', 0.05, seg=2)] +
               [B.uvsphere('hr%d' % k, 0.026, (-0.24 + k * 0.12, -0.11, 0.2 + 0.03 * (k % 2)), seg=5, rings=3, material='ceramic_rose') for k in range(5)], 'HEDGE')]
    bush = [B.uvsphere('b0', 0.17, (0, 0, 0.14), seg=8, rings=5, material='plastic_leaf'),
            B.uvsphere('b1', 0.12, (0.13, 0.05, 0.1), seg=7, rings=4, material='plastic_leaf'),
            B.uvsphere('b2', 0.11, (-0.12, -0.04, 0.09), seg=7, rings=4, material='plastic_leaf')]
    for k, (x, y, z) in enumerate([(0.05, -0.15, 0.22), (-0.09, -0.1, 0.19), (0.16, -0.06, 0.18), (-0.02, 0.06, 0.3), (0.1, 0.1, 0.22), (-0.15, 0.06, 0.16)]):
        bush.append(B.uvsphere('r%d' % k, 0.038, (x, y, z), seg=6, rings=4, material='ceramic_rose'))
    tag(bush, wv=lambda co: max(0.0, co.z - 0.12) * 1.2, wt=1)
    out.append(kit(bush, 'ROSEBUSH'))
    # 鑄鐵路燈：有座、有柱身線腳、雙臂、兩盞燭光燈籠、頂飾
    lamp = [lathe('lb', [(0, 0), (0.06, 0), (0.06, 0.03), (0.04, 0.05), (0.03, 0.09), (0, 0.09)], 8, 'iron'),
            B.cylinder('lp', 0.016, 0.66, (0, 0, 0.09), seg=6, material='iron'),
            Dt(torus('lr', 0.02, 0.006, 0.4, seg=6, rseg=3, mat='brass')),
            B.box('la', (0.24, 0.012, 0.012), (0, 0, 0.74), 'iron'),
            Dt(place(torus('lsc', 0.05, 0.006, 0, seg=10, rseg=3, mat='iron'), (0, 0, 0.7), (90, 0, 0))),
            lathe('lt', [(0, 0.74), (0.03, 0.74), (0, 0.8)], 6, 'iron'), B.cylinder('lf', 0.005, 0.05, (0, 0, 0.79), seg=4, material='brass')]
    for sx in (-1, 1):
        lamp += [bbox_box('lg%d' % (sx + 1), 0.06, 0.06, 0.09, 0.64, 'emissive_candle', x=sx * 0.12),
                 spire('lc%d' % (sx + 1), 0.045, 0.05, 0.73, 'iron', x=sx * 0.12), bbox_box('lo%d' % (sx + 1), 0.07, 0.07, 0.012, 0.63, 'iron', x=sx * 0.12)]
    out.append(kit(lamp, 'LAMP', ao=0.12))
    bench = [bbox_box('s', 0.5, 0.16, 0.025, 0.16, 'walnut'), bbox_box('bk', 0.5, 0.025, 0.14, 0.22, 'walnut', y=0.07)]
    for sx in (-1, 1):
        bench.append(bbox_box('l%d' % (sx + 1), 0.025, 0.16, 0.16, 0, 'iron', x=sx * 0.22))
        bench.append(bbox_box('a%d' % (sx + 1), 0.025, 0.14, 0.03, 0.24, 'iron', x=sx * 0.24))
    out.append(kit(bench, 'BENCH'))
    # 童話馬車：酒紅車廂（金色腰環與車頂冠飾）、有輻條的大輪、車夫座、兩盞車燈、一匹白馬（簡化）；沿 X 軸前進
    body = lathe('cb', [(0, 0.12), (0.13, 0.13), (0.18, 0.2), (0.19, 0.3), (0.16, 0.39), (0.08, 0.44), (0, 0.45)], 14, 'lacquer_wine',
                 radial=lambda i, t, r, z: r * (1 + 0.08 * abs(math.cos(t * 3))))
    band = torus('cr', 0.185, 0.012, 0.3, seg=14, rseg=4, mat='gold')
    for p in (body, band):
        place(p, scale=(1.35, 1, 1))
    car = [body, band, B.cylinder('cw', 0.012, 0.06, (0, 0, 0.45), seg=6, material='gold'), B.uvsphere('cwb', 0.02, (0, 0, 0.52), seg=6, rings=4, material='gold'),
           bbox_box('cs', 0.5, 0.2, 0.03, 0.1, 'darkWood'),
           facade_box('cwn', 0, -0.17, 0.24, 0.12, 0.1, 'emissive_window'),
           place(facade_box('cwm', 0, -0.17, 0.24, 0.12, 0.1, 'emissive_window'), rot=(0, 0, 180)),
           bbox_box('dv', 0.1, 0.18, 0.12, 0.13, 'darkWood', x=0.3), bbox_box('dvs', 0.1, 0.18, 0.02, 0.25, 'velvet_red', x=0.3)]
    for sy in (-1, 1):
        car.append(bbox_box('lt%d' % (sy + 1), 0.035, 0.035, 0.05, 0.28, 'emissive_candle', x=0.36, y=sy * 0.1))
    for k, (x, y, r) in enumerate([(-0.18, -0.13, 0.095), (0.2, -0.13, 0.075), (-0.18, 0.13, 0.095), (0.2, 0.13, 0.075)]):
        w = place(torus('w%d' % k, r, 0.012, 0, seg=14, rseg=4, mat='iron'), rot=(90, 0, 0))
        car.append(place(w, (x, y, r)))
        for j in range(3):
            sp = B.box('wp%d%d' % (k, j), (r * 1.9, 0.006, 0.006), (0, 0, 0), 'gold')
            place(sp, rot=(0, j * 60, 0))
            car.append(Dt(place(sp, (x, y, r))))
    # 白馬：身體、脖子、頭、四條腿（低多邊形）
    hb = B.uvsphere('hb', 0.1, (0, 0, 0), seg=10, rings=6, material='pearl_white')
    place(hb, scale=(1.6, 0.8, 0.85))
    place(hb, (0.62, 0, 0.3))
    nk = B.cylinder('hn', 0.045, 0.16, (0, 0, 0), seg=8, material='pearl_white', r2=0.035)
    place(nk, rot=(0, 35, 0))
    place(nk, (0.74, 0, 0.33))
    hd = B.uvsphere('hh', 0.05, (0, 0, 0), seg=8, rings=5, material='pearl_white')
    place(hd, scale=(1.5, 0.8, 0.9))
    place(hd, (0.84, 0, 0.46))
    mane = bbox_box('hm', 0.12, 0.02, 0.03, 0.44, 'lacquer_black', x=0.76)
    place(mane, rot=(0, 35, 0))
    place(mane, (0.0, 0, 0))
    car += [hb, nk, hd, Dt(bbox_box('hm2', 0.1, 0.022, 0.025, 0.4, 'lacquer_black', x=0.75)), B.box('hp', (0.32, 0.012, 0.012), (0.42, 0.06, 0.24), 'brass'), B.box('hq', (0.32, 0.012, 0.012), (0.42, -0.06, 0.24), 'brass')]
    for k, (x, y) in enumerate([(0.52, -0.04), (0.52, 0.04), (0.71, -0.04), (0.71, 0.04)]):
        car.append(B.cylinder('hl%d' % k, 0.016, 0.24, (x, y, 0.0), seg=5, material='pearl_white', r2=0.013))
    car.append(B.cylinder('ht', 0.012, 0.14, (0.46, 0, 0.18), seg=4, material='lacquer_black', r2=0.005))
    out.append(kit(car, 'CARRIAGE', ao=0.15))
    # 旗桿：黃銅桿＋酒紅長旗（會飄）
    pole = [B.cylinder('fp', 0.014, 1.0, (0, 0, 0), seg=6, material='brass'), B.uvsphere('fk', 0.025, (0, 0, 1.01), seg=6, rings=4, material='gold'),
            lathe('fb', [(0, 0), (0.06, 0), (0.05, 0.04), (0, 0.04)], 8, 'blackStone')]
    fl = B.grid('fl', 0.34, 0.2, 6, 2, 'velvet_red', plane='XZ')
    place(fl, (0.17, 0, 0.74))
    B.solidify(fl, 0.006)
    pole.append(tag(fl, wv=flag_w(0.0, 0.34), wt=2))
    out.append(kit(pole, 'FLAGPOLE', ao=0.1))
    # 圓錐樹籬盆：黑石盆＋圓錐灌木＋頂上一朵玫瑰
    top = [lathe('tp', [(0, 0), (0.1, 0), (0.12, 0.12), (0.1, 0.13), (0, 0.13)], 8, 'blackStone_trim'),
           lathe('tc', [(0, 0.12), (0.11, 0.13), (0.07, 0.32), (0.02, 0.44), (0, 0.46)], 9, 'plastic_leaf'),
           B.uvsphere('tr', 0.03, (0, 0, 0.47), seg=6, rings=4, material='ceramic_rose')]
    tag(top[1], wv=0.15, wt=1)
    out.append(kit(top, 'TOPIARY'))
    # 花甕：大理石座上的玫瑰甕
    urn = [bbox_box('ub', 0.16, 0.16, 0.14, 0, 'marble'), lathe('uv', [(0, 0.14), (0.05, 0.14), (0.03, 0.18), (0.09, 0.24), (0.1, 0.3), (0, 0.3)], 12, 'marble')]
    for k in range(5):
        a = TAU * k / 5
        urn.append(B.uvsphere('ur%d' % k, 0.035, (0.05 * math.cos(a), 0.05 * math.sin(a), 0.32), seg=6, rings=4, material='ceramic_rose' if k % 2 else 'plastic_leaf'))
    out.append(kit(urn, 'URN'))
    # 鑄鐵圍籬：一段（沿 X），兩端石柱
    fe = [bbox_box('fe0', 0.06, 0.06, 0.2, 0, 'blackStone_trim', x=-0.3), bbox_box('fe1', 0.06, 0.06, 0.2, 0, 'blackStone_trim', x=0.3),
          B.box('ft', (0.56, 0.008, 0.008), (0, 0, 0.16), 'iron'), B.box('fm', (0.56, 0.008, 0.008), (0, 0, 0.05), 'iron')]
    for k in range(9):
        fe.append(Dt(lathe('fs%d' % k, [(0, 0), (0.005, 0), (0.005, 0.17), (0.01, 0.17), (0, 0.2)], 4, 'iron')))
        place(fe[-1], (-0.24 + k * 0.06, 0, 0))
    out.append(kit(fe, 'FENCE'))
    return out


def rose_table():                  # 桌邊擺飾：黃銅燭台（三支蠟燭）、玫瑰花瓶、一疊金幣、沙漏
    out = []
    can = [lathe('cb', [(0, 0), (0.22, 0), (0.2, 0.04), (0.08, 0.08), (0.05, 0.3), (0.07, 0.34), (0.04, 0.4), (0, 0.4)], 16, 'brass')]
    for sx in (-1, 0, 1):
        h = 0.62 if sx == 0 else 0.52
        if sx:
            arm = B.curve_obj('ca%d' % (sx + 1), [(0, 0, 0.36), (sx * 0.12, 0, 0.36), (sx * 0.22, 0, 0.46)], bevel=0.016, bevel_res=1, res=4, material='brass')
            can.append(B.to_mesh(arm))
        can.append(lathe('cc%d' % (sx + 1), [(0, h - 0.06), (0.06, h - 0.06), (0.05, h), (0, h)], 10, 'brass'))
        can.append(B.cylinder('cw%d' % (sx + 1), 0.035, 0.2, (0, 0, h), seg=10, material='wax'))
        can.append(lathe('cf%d' % (sx + 1), [(0, h + 0.2), (0.018, h + 0.22), (0.012, h + 0.27), (0, h + 0.3)], 6, 'emissive_candle'))
        for p in can[-3:]:
            place(p, (sx * 0.22, 0, 0))
    out.append(kit(can, 'T_CANDLE', ao=0.3))
    vase = [lathe('vv', [(0, 0), (0.12, 0), (0.18, 0.12), (0.17, 0.26), (0.1, 0.36), (0.09, 0.42), (0.12, 0.46), (0, 0.46)], 16, 'ceramic_ivory'),
            Dt(torus('vr', 0.175, 0.012, 0.2, seg=16, rseg=4, mat='gold'))]
    rnd = random.Random(4)
    for k in range(9):
        a, r = TAU * k / 9 + rnd.random() * 0.4, 0.05 + rnd.random() * 0.12
        x, y, z = r * math.cos(a), r * math.sin(a), 0.62 + rnd.random() * 0.14
        st = B.curve_obj('vs%d' % k, [(0, 0, 0.4), (x * 0.5, y * 0.5, 0.52), (x, y, z)], bevel=0.008, bevel_res=0, res=3, material='plastic_leaf')
        vase.append(B.to_mesh(st))
        vase.append(B.uvsphere('vf%d' % k, 0.045, (x, y, z + 0.02), seg=6, rings=4, material='ceramic_rose'))
    out.append(kit(vase, 'T_VASE', ao=0.3))
    coins = []
    for k in range(9):
        coins.append(B.cylinder('cn%d' % k, 0.1, 0.022, (0.004 * math.sin(k * 2.1), 0.004 * math.cos(k * 1.7), k * 0.022), seg=12, material='gold'))
    for k in range(4):
        coins.append(B.cylinder('cm%d' % k, 0.1, 0.022, (0.21 + 0.004 * math.sin(k), 0.05, k * 0.022), seg=12, material='gold'))
    c2 = B.cylinder('cl', 0.1, 0.022, (0, 0, 0), seg=16, material='gold')
    place(c2, rot=(0, 70, 30))
    coins.append(place(c2, (-0.2, 0.1, 0.08)))
    out.append(kit(coins, 'T_COINS', ao=0.25))
    hg = [bbox_box('hb', 0.24, 0.24, 0.03, 0, 'walnut'), bbox_box('ht', 0.24, 0.24, 0.03, 0.47, 'walnut'),
          lathe('hg', [(0, 0.03), (0.09, 0.05), (0.08, 0.15), (0.02, 0.25), (0.08, 0.35), (0.09, 0.45), (0, 0.47)], 14, 'clearGlass'),
          lathe('hs', [(0, 0.03), (0.08, 0.05), (0.05, 0.1), (0, 0.13)], 10, 'plaster_sand')]
    for k in range(3):
        a = TAU * k / 3 + 0.5
        hg.append(B.cylinder('hp%d' % k, 0.012, 0.44, (0.1 * math.cos(a), 0.1 * math.sin(a), 0.03), seg=6, material='brass'))
    out.append(kit(hg, 'T_GLASS', ao=0.25))
    return out


def rose_kit():
    objs = [rose_b1(), rose_b2(), rose_b3(), rose_b4(), rose_b5(), rose_pawn()] + rose_decor() + rose_table()
    return objs, {'max_tris': 5200, 'closed': False, 'layout': (6, 1.3, 1.6)}


def rose_theatre():                # 薔薇劇院：哥德式大劇院——三個尖拱入口、大玫瑰窗、雙塔、天鵝絨布幕窗、燈泡遮棚
    o = [bbox_box('st', 3.4, 2.0, 0.1, 0, 'marble', 0.02),
         bbox_box('bd', 3.0, 1.6, 1.3, 0.1, 'plaster_sand', y=0.1),
         bbox_box('cr', 3.08, 1.68, 0.06, 1.4, 'lacquer_wine', y=0.1),
         hip('rf', 3.04, 1.64, 0.5, 1.46, 'ceramic_black', y=0.1),
         bbox_box('fc', 1.3, 0.08, 1.7, 0.1, 'plaster_sand', y=-0.72),
         place(B.extrude_outline('fg', [(-0.65, 1.8), (0.65, 1.8), (0, 2.35)], 0.08, 'lacquer_wine'), (0, -0.72, 0)),
         place(B.cylinder('rw', 0.36, 0.03, (0, 0, 0), seg=24, material='emissive_pink'), (0, -0.765, 1.3), (90, 0, 0)),
         place(torus('rwr', 0.37, 0.035, 0, seg=24, rseg=4, mat='gold'), (0, -0.78, 1.3), (90, 0, 0)),
         bbox_box('mq', 1.9, 0.36, 0.06, 0.78, 'lacquer_black', y=-0.92),
         bbox_box('mqf', 1.94, 0.02, 0.12, 0.74, 'gold', y=-1.1)]
    for k in range(10):
        o.append(B.uvsphere('bl%d' % k, 0.026, (-0.855 + k * 0.19, -1.11, 0.8), seg=4, rings=3, material='emissive_candle'))
    for k, x in enumerate((-0.42, 0, 0.42)):
        o.append(arch_win('dr%d' % k, x, -0.76, 0.1, 0.28 if x == 0 else 0.22, 0.6 if x == 0 else 0.5, 'emissive_warm'))
    for k, sx in enumerate((-1, 1)):
        x = sx * 1.25
        o.append(bbox_box('t%d' % k, 0.5, 0.5, 2.0, 0.1, 'plaster_sand', x=x, y=-0.55))
        o.append(bbox_box('tb%d' % k, 0.56, 0.56, 0.06, 2.1, 'lacquer_wine', x=x, y=-0.55))
        o.append(spire('ts%d' % k, 0.27, 0.9, 2.16, 'ceramic_black', x=x, y=-0.55))
        o.append(B.cylinder('tf%d' % k, 0.02, 0.2, (x, -0.55, 3.04), seg=6, material='gold', r2=0.003))
        for j, z in enumerate((0.3, 0.95, 1.55)):
            o.append(arch_win('tw%d%d' % (k, j), x, -0.8, z, 0.14, 0.34, 'emissive_window'))
        o.append(arch_win('cv%d' % k, sx * 0.82, -0.7, 0.75, 0.2, 0.46, 'velvet_red'))
        o.append(arch_win('cg%d' % k, sx * 0.82, -0.71, 0.75, 0.24, 0.5, 'gold', t=0.02))
    return o


def rose_clock():                  # 古董鐘樓：方形鐘樓（四面大鐘、指針）、尖頂、底下一間古董店（櫥窗、酒紅遮棚、招牌）
    o = [bbox_box('st', 2.2, 1.8, 0.08, 0, 'blackStone', 0.02),
         bbox_box('tw', 0.8, 0.8, 2.0, 0.08, 'blackStone_trim', y=0.25),
         bbox_box('tb', 0.9, 0.9, 0.08, 2.0, 'brass', y=0.25),
         bbox_box('tbx', 0.86, 0.86, 0.5, 2.08, 'plaster_sand', y=0.25),
         bbox_box('tc', 0.94, 0.94, 0.06, 2.58, 'lacquer_wine', y=0.25),
         spire('sp', 0.47, 1.1, 2.64, 'ceramic_black', y=0.25),
         B.cylinder('sf', 0.025, 0.28, (0, 0.25, 3.72), seg=6, material='gold', r2=0.004),
         bbox_box('sh', 1.9, 0.8, 0.7, 0.08, 'plaster_sand', y=-0.4),
         gable('shr', 1.98, 0.88, 0.32, 0.78, 'ceramic_black', ridge='X'),
         facade_box('win1', -0.5, -0.8, 0.22, 0.56, 0.36, 'emissive_window'),
         facade_box('win2', 0.5, -0.8, 0.22, 0.56, 0.36, 'emissive_window'),
         facade_box('dr', 0, -0.8, 0.08, 0.24, 0.46, 'lacquer_wine'),
         facade_box('sg', 0, -0.81, 0.62, 1.2, 0.12, 'lacquer_black'),
         facade_box('sgt', 0, -0.835, 0.65, 0.9, 0.06, 'gold')]
    aw = B.extrude_outline('aw', [(-0.95, 0), (0.95, 0), (0.95, 0.03), (-0.95, 0.03)], 0.3, 'lacquer_wine')
    place(aw, rot=(-20, 0, 0)); place(aw, (0, -0.94, 0.56)); o.append(aw)
    for k, rz in enumerate((0, 90, 180, 270)):
        face = place(B.cylinder('cf%d' % k, 0.28, 0.03, (0, 0, 0), seg=20, material='pearl_white'), (0, -0.43, 2.33), (90, 0, 0))
        ring = place(torus('cr%d' % k, 0.29, 0.025, 0, seg=20, rseg=4, mat='gold'), (0, -0.455, 2.33), (90, 0, 0))
        h1 = B.box('h1%d' % k, (0.025, 0.012, 0.2), (0, -0.47, 2.33 + 0.09), 'iron')
        h2 = B.box('h2%d' % k, (0.14, 0.012, 0.022), (0.06, -0.47, 2.33), 'iron')
        for p in (face, ring, h1, h2):
            place(p, rot=(0, 0, rz))
            place(p, (0, 0.25, 0))
        o += [face, ring, h1, h2]
    for k, sx in enumerate((-1, 1)):
        o.append(place(lathe('ur%d' % k, [(0, 0), (0.06, 0), (0.09, 0.08), (0.06, 0.18), (0.08, 0.24), (0, 0.24)], 8, 'pearl_gold'), (sx * 0.9, -0.98, 0.08)))
    return o


def rose_manor():                  # 永夜玫瑰莊園：大宅（中央塔、兩翼）、馬薩屋頂、整排暖窗、前院玫瑰花園、鐵門
    o = [bbox_box('st', 3.4, 2.6, 0.06, 0, 'blackStone', 0.02),
         bbox_box('mb', 1.4, 0.9, 1.2, 0.06, 'plaster_sand', y=0.6),
         mansard('mr', 1.46, 0.96, 0.4, 1.26, 'ceramic_black', 0.66, y=0.6),
         bbox_box('mc', 1.5, 1.0, 0.06, 1.22, 'lacquer_wine', y=0.6),
         bbox_box('ct', 0.5, 0.5, 1.9, 0.06, 'plaster_sand', y=0.1),
         bbox_box('ctc', 0.56, 0.56, 0.06, 1.96, 'lacquer_wine', y=0.1),
         spire('cts', 0.29, 0.8, 2.02, 'ceramic_black', y=0.1),
         B.cylinder('ctf', 0.02, 0.2, (0, 0.1, 2.82), seg=6, material='gold', r2=0.003),
         place(B.cylinder('ctw', 0.14, 0.02, (0, 0, 0), seg=16, material='emissive_pink'), (0, -0.16, 1.5), (90, 0, 0)),
         arch_win('dr', 0, -0.16, 0.06, 0.26, 0.5, 'emissive_warm'),
         bbox_box('pth', 0.4, 1.0, 0.012, 0.06, 'marble', y=-0.62)]
    for k, sx in enumerate((-1, 1)):
        x = sx * 1.05
        o.append(bbox_box('wg%d' % k, 0.9, 0.8, 0.8, 0.06, 'plaster_sand', x=x, y=0.5))
        o.append(hip('wr%d' % k, 0.96, 0.86, 0.36, 0.9, 'ceramic_black', x=x, y=0.5))
        o.append(bbox_box('wc%d' % k, 0.96, 0.86, 0.04, 0.86, 'lacquer_wine', x=x, y=0.5))
        for j in range(3):
            for i, z in enumerate((0.2, 0.52)):
                o.append(arch_win('w%d%d%d' % (k, j, i), x + (j - 1) * 0.27, 0.1, z, 0.1, 0.2))
        for i, z in enumerate((0.3, 0.75)):
            o.append(arch_win('m%d%d' % (k, i), sx * 0.45, 0.15, z, 0.12, 0.26))
        o.append(bbox_box('ch%d' % k, 0.14, 0.14, 0.5, 1.0, 'blackStone_trim', x=sx * 1.3, y=0.7))
        o.append(bbox_box('hd%d' % k, 0.5, 0.14, 0.16, 0.06, 'plastic_leaf', 0.04, x=sx * 0.45, y=-0.55))
        o.append(bbox_box('he%d' % k, 0.8, 0.14, 0.16, 0.06, 'plastic_leaf', 0.04, x=sx * 1.15, y=-0.3))
        for j in range(4):
            o.append(B.uvsphere('rb%d%d' % (k, j), 0.08, (sx * (0.32 + j * 0.3), -0.85, 0.12), seg=5, rings=3, material='plastic_leaf'))
            o.append(B.uvsphere('rr%d%d' % (k, j), 0.032, (sx * (0.32 + j * 0.3), -0.91, 0.19), seg=4, rings=3, material='ceramic_rose'))
        o.append(B.cylinder('gp%d' % k, 0.06, 0.5, (sx * 0.32, -1.15, 0.06), seg=8, material='blackStone_trim'))
        o.append(B.uvsphere('gl%d' % k, 0.05, (sx * 0.32, -1.15, 0.6), seg=6, rings=4, material='emissive_candle'))
    for k in range(9):
        o.append(B.cylinder('gb%d' % k, 0.008, 0.38, (-0.24 + k * 0.06, -1.15, 0.06), seg=4, material='iron'))
    o.append(bbox_box('gt', 0.56, 0.02, 0.02, 0.42, 'iron', y=-1.15))
    return o


def rose_gallery():                # 午夜美術館：深色大理石館身、白大理石六柱門廊與山牆、玻璃圓頂（黃銅環）、台階、門前兩盞燈
    o = [bbox_box('s1', 3.0, 2.4, 0.08, 0, 'marble', 0.02),
         bbox_box('s2', 2.7, 2.1, 0.08, 0.08, 'marble', 0.02),
         bbox_box('bd', 2.4, 1.5, 1.1, 0.16, 'marble_black', y=0.2),
         bbox_box('en', 2.5, 1.6, 0.08, 1.26, 'marble', y=0.2),
         bbox_box('pr', 2.0, 0.5, 0.06, 1.1, 'marble', y=-0.72),
         place(B.extrude_outline('pd', [(-1.05, 1.16), (1.05, 1.16), (0, 1.56)], 0.5, 'marble'), (0, -0.72, 0)),
         lathe('dm', [(0.62, 1.34), (0.62, 1.42), (0.56, 1.66), (0.42, 1.86), (0.22, 1.98), (0, 2.02)], 20, 'clearGlass'),
         torus('dr1', 0.62, 0.025, 1.42, seg=20, rseg=4, mat='brass'),
         B.cylinder('dmb', 0.66, 0.08, (0, 0, 1.26), seg=20, material='marble'),
         lathe('lan', [(0, 1.98), (0.09, 1.98), (0.08, 2.14), (0.0, 2.24)], 8, 'brass'),
         B.uvsphere('inner', 0.3, (0, 0, 1.4), seg=10, rings=6, material='emissive_violet'),
         facade_box('dr', 0, -0.55, 0.16, 0.36, 0.62, 'emissive_warm')]
    for p in o[6:11]:
        place(p, (0, 0.2, 0))
    for k in range(6):
        x = -0.85 + k * 0.34
        o.append(B.cylinder('c%d' % k, 0.07, 0.94, (x, -0.8, 0.16), seg=8, material='marble'))
        o.append(bbox_box('cb%d' % k, 0.17, 0.17, 0.05, 0.16, 'marble', x=x, y=-0.8))
        o.append(bbox_box('cc%d' % k, 0.17, 0.17, 0.05, 1.06, 'marble', x=x, y=-0.8))
    for k, sx in enumerate((-1, 1)):
        for j, x in enumerate((0.55, 0.98)):
            o.append(facade_box('pf%d%d' % (k, j), sx * x, -0.55, 0.42, 0.24, 0.32, 'gold'))
            o.append(facade_box('pi%d%d' % (k, j), sx * x, -0.57, 0.45, 0.18, 0.26, 'emissive_violet' if j == 0 else 'emissive_blue'))
        o.append(B.cylinder('lp%d' % k, 0.02, 0.7, (sx * 1.2, -1.02, 0.16), seg=6, material='iron'))
        o.append(bbox_box('lg%d' % k, 0.1, 0.1, 0.14, 0.86, 'emissive_candle', x=sx * 1.2, y=-1.02))
    return o


def rose_fountain():               # 玫瑰噴泉：兩層大理石水池、玻璃水面、中央玫瑰柱、四張長椅與燈
    o = [lathe('bs', [(0, 0), (1.3, 0), (1.32, 0.04), (1.3, 0.26), (1.18, 0.28), (1.16, 0.12), (0, 0.12)], 24, 'marble'),
         lathe('wt', [(0, 0.2), (1.17, 0.2), (1.17, 0.21), (0, 0.21)], 24, 'clearGlass_aqua'),
         lathe('cl', [(0, 0.12), (0.22, 0.12), (0.16, 0.3), (0.12, 0.8), (0.18, 0.86), (0, 0.86)], 12, 'marble'),
         lathe('b2', [(0.12, 0.8), (0.62, 0.86), (0.66, 0.96), (0.58, 0.98), (0.12, 0.92)], 20, 'marble'),
         lathe('w2', [(0, 0.93), (0.58, 0.93), (0.58, 0.94), (0, 0.94)], 20, 'clearGlass_aqua'),
         lathe('tp', [(0, 0.92), (0.1, 0.92), (0.07, 1.3), (0.12, 1.36), (0, 1.38)], 10, 'marble'),
         B.uvsphere('rose', 0.16, (0, 0, 1.48), seg=10, rings=6, material='ceramic_rose'),
         lathe('sp', [(0.02, 1.36), (0.2, 1.62), (0.35, 1.46), (0.42, 1.1), (0.4, 0.98), (0.38, 1.1), (0.3, 1.4), (0.18, 1.52), (0.0, 1.44)], 12, 'clearGlass_aqua', close=False)]
    for k in range(4):
        a = TAU * k / 4 + TAU / 8
        x, y = 1.75 * math.cos(a), 1.75 * math.sin(a)
        b = [bbox_box('s%d' % k, 0.6, 0.18, 0.03, 0.18, 'walnut'), bbox_box('bk%d' % k, 0.6, 0.03, 0.16, 0.24, 'walnut', y=0.08)]
        for sx in (-1, 1):
            b.append(bbox_box('l%d%d' % (k, sx + 1), 0.03, 0.18, 0.18, 0, 'iron', x=sx * 0.27))
        for p in b:
            place(p, rot=(0, 0, math.degrees(a) + 90))
            place(p, (x, y, 0))
        o += b
        x2, y2 = 1.75 * math.cos(a + TAU / 8), 1.75 * math.sin(a + TAU / 8)
        o.append(B.cylinder('lp%d' % k, 0.02, 0.75, (x2, y2, 0), seg=6, material='iron'))
        o.append(bbox_box('lg%d' % k, 0.09, 0.09, 0.12, 0.75, 'emissive_candle', x=x2, y=y2))
    return o

def rose_lm():
    sets = [('theatre', rose_theatre), ('clock', rose_clock), ('manor', rose_manor), ('gallery', rose_gallery), ('fountain', rose_fountain)]
    objs = [lm_join(fn(), k) for k, fn in sets]
    return objs, {'max_tris': 5200, 'closed': False, 'layout': (3, 4.2, 4.2)}



# ═════════════════════════ 新霓市 ═════════════════════════
# 夜裡的未來城市：深色玻璃與混凝土、鉻金屬收邊、霓虹燈條；擁有者顏色是 LED 燈帶（emissive_owner）或招牌。
# 第二輪：窗都有窗框與樓板線、四面都有窗、屋頂有空調機與水塔、直立霓虹招牌、露台、停機坪的 H 字。
def led_band(name, w, d, z, h, mat='emissive_owner', grow=0.012, x=0.0, y=0.0):
    """繞建築一圈的燈帶（比牆面大一點點）。"""
    return bbox_box(name, w + grow, d + grow, h, z, mat, x=x, y=y)


def win_rows(prefix, w, y, z0, z1, rows, cols, mat='emissive_window', ww=None, hh=None, x0=0.0, frame='chrome', slab='concrete_light', grid=None):
    """正面（-Y）一格一格的窗。
    少量的窗：每扇一片發光玻璃（各自一個亂數，網頁端拿來決定什麼時候亮）＋樓板線＋直櫺（細節）。
    大面積（rows×cols ≥ 12，或 grid=True）：整面只放一片 emissive_grid 玻璃帷幕，網頁端的著色器畫出窗格、窗框，
    每一格自己決定亮不亮——三角形少很多，窗反而更密（帷幕牆）。"""
    if grid is None:
        grid = rows * cols >= 12
    if grid:
        gm = 'emissive_gridblue' if mat == 'emissive_blue' else 'emissive_grid'
        out = [facade_box(prefix + 'gr', x0, y, z0, w, z1 - z0, gm, t=0.012)]
        if frame:
            out.append(Dt(facade_box(prefix + 'gt', x0, y, z1 - 0.004, w + 0.02, 0.018, frame, t=0.022)))
        return out
    out = []
    cw, rh = w / cols, (z1 - z0) / rows
    for r in range(rows):
        for c in range(cols):
            out.append(facade_box('%s%d_%d' % (prefix, r, c), x0 - w / 2 + cw * (c + 0.5), y, z0 + rh * r + rh * 0.18, ww or cw * 0.7, hh or rh * 0.62, mat, t=0.016))
        if slab:
            out.append(Dt(facade_box('%ss%d' % (prefix, r), x0, y, z0 + rh * r + rh * 0.02, w + 0.02, 0.014, slab, t=0.03)))
    if frame:
        for c in range(cols + 1):
            out.append(Dt(facade_box('%sm%d' % (prefix, c), x0 - w / 2 + cw * c, y, z0, 0.012, z1 - z0, frame, t=0.024)))
    return out


def four_sides(fn, w, d):
    """四面都做窗：fn(前綴, 面寬, 牆面 y) → 零件；正面做好後轉到其他三面。"""
    out = []
    for k, a in enumerate((0, 90, 180, 270)):
        ww, yy = (w, -d / 2) if a in (0, 180) else (d, -w / 2)
        out += around(fn('f%d' % k, ww, yy), a)
    return out


def ac_unit(name, x, y, z, s=1.0):
    """屋頂空調主機：箱子＋上面一圈風扇格柵（細節）。"""
    return [S(bbox_box(name, 0.14 * s, 0.11 * s, 0.07 * s, z, 'brushedMetal', x=x, y=y)),
            Dt(S(B.cylinder(name + 'f', 0.035 * s, 0.006, (x, y, z + 0.07 * s), seg=10, material='iron_dark')))]


def water_tank(name, x, y, z, s=1.0):
    """屋頂水塔：四腳架＋圓桶＋錐頂。"""
    out = [S(B.cylinder(name, 0.06 * s, 0.11 * s, (x, y, z + 0.06 * s), seg=10, material='walnut')),
           S(place(lathe(name + 'c', [(0, 0), (0.065 * s, 0), (0, 0.04 * s)], 10, 'iron'), (x, y, z + 0.17 * s)))]
    for k, (dx, dy) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1))):
        out.append(Dt(S(B.box(name + 'l%d' % k, (0.008, 0.008, 0.06 * s), (x + dx * 0.04 * s, y + dy * 0.04 * s, z + 0.03 * s), 'iron'))))
    return out


def blade(name, x, y, z, h, mat='emissive_pink', w=0.03, d=0.13):
    """直立霓虹招牌（垂直於牆面伸出）：黑框＋兩面發光燈管（會閃）。"""
    return [S(bbox_box(name, w + 0.016, d + 0.016, h + 0.016, z - 0.008, 'iron_dark', x=x, y=y)),
            S(bbox_box(name + 'g', w + 0.024, d - 0.02, h - 0.03, z + 0.015, mat, x=x, y=y)),
            Dt(S(B.box(name + 'a', (0.008, 0.06, 0.008), (x, y + d / 2 + 0.03, z + h * 0.8), 'iron')))]


def neon_b0():                     # 路邊攤位：白色餐車＋擁有者條紋遮雨棚、串燈、霓虹小招牌、菜單板、高腳凳、瓦斯桶
    o = [W_(bbox_box('ct', 0.46, 0.3, 0.3, 0.0, 'lacquer_white', 0.02)),
         W_(facade_box('ctw', 0, -0.15, 0.12, 0.38, 0.1, 'emissive_warm')),
         Dt(facade_box('ctb', 0, -0.15, 0.1, 0.42, 0.015, 'chrome', t=0.05)),
         R(bbox_box('top', 0.5, 0.34, 0.025, 0.3, 'chrome')),
         W_(B.cylinder('p1', 0.012, 0.32, (-0.21, 0.13, 0.32), seg=5, material='chrome')),
         W_(B.cylinder('p2', 0.012, 0.32, (0.21, 0.13, 0.32), seg=5, material='chrome')),
         R(place(B.extrude_outline('aw', [(-0.27, 0), (0.27, 0), (0.27, 0.025), (-0.27, 0.025)], 0.42, 'lacquer_owner'), (0, -0.04, 0.62), (14, 0, 0))),
         S(facade_box('sg', 0, 0.14, 0.66, 0.34, 0.1, 'emissive_pink', t=0.03)),
         S(facade_box('sgf', 0, 0.145, 0.65, 0.37, 0.12, 'iron_dark', t=0.02)),
         S(bbox_box('mn', 0.12, 0.02, 0.16, 0.34, 'lacquer_black', x=-0.16, y=-0.15)),
         Dt(S(facade_box('mnt', -0.16, -0.16, 0.38, 0.09, 0.1, 'emissive_white', t=0.008))),
         Dt(B.cylinder('gas', 0.04, 0.12, (0.26, 0.08, 0), seg=8, material='lacquer_red'))]
    for k in range(7):
        x = -0.24 + k * 0.08
        o.append(Dt(S(B.uvsphere('bl%d' % k, 0.012, (x, -0.255, 0.585 - 0.012 * math.sin(k / 6 * math.pi)), seg=5, rings=3, material='emissive_candle'))))
    for k, sx in enumerate((-1, 1)):
        o.append(B.cylinder('st%d' % k, 0.008, 0.18, (sx * 0.14, -0.3, 0), seg=4, material='chrome'))
        o.append(B.cylinder('ss%d' % k, 0.045, 0.02, (sx * 0.14, -0.3, 0.18), seg=8, material='lacquer_black'))
        o.append(Dt(torus('sr%d' % k, 0.04, 0.005, 0.07, seg=8, rseg=3, mat='chrome')))
        place(o[-1], (sx * 0.14, -0.3, 0))
    return kit(o, 'B0', ao=0.2)


def neon_b1():                     # 獨立店鋪：淺色混凝土小店、分格落地窗＋玻璃門、擁有者遮雨棚與燈箱、直立霓虹招牌、屋頂女兒牆與空調
    o = [F(bbox_box('pl', 0.74, 0.66, 0.03, 0, 'concrete_dark')),
         Dt(F(bbox_box('cb', 0.76, 0.1, 0.02, 0, 'concrete_light', y=-0.33))),
         W_(bbox_box('w', 0.66, 0.56, 0.5, 0.03, 'concrete_light')),
         R(bbox_box('rf', 0.7, 0.6, 0.04, 0.53, 'chrome')),
         R(bbox_box('pa', 0.7, 0.03, 0.05, 0.57, 'concrete_light', y=-0.285)),
         W_(facade_box('gl', -0.07, -0.28, 0.05, 0.4, 0.28, 'emissive_window')),
         W_(facade_box('door', 0.22, -0.28, 0.03, 0.14, 0.26, 'emissive_warm')),
         Dt(facade_box('dfr', 0.22, -0.28, 0.03, 0.16, 0.28, 'iron', t=0.02)),
         R(place(B.extrude_outline('aw', [(-0.33, 0), (0.33, 0), (0.33, 0.02), (-0.33, 0.02)], 0.16, 'lacquer_owner'), (0, -0.35, 0.38), (18, 0, 0))),
         S(facade_box('sg', 0, -0.285, 0.41, 0.46, 0.08, 'emissive_owner')),
         S(facade_box('sgf', 0, -0.285, 0.4, 0.5, 0.1, 'iron_dark', t=0.022)),
         blade('bd', -0.36, -0.2, 0.18, 0.26, 'emissive_cyan'),
         ac_unit('ac', 0.18, 0.12, 0.57), ac_unit('ac2', -0.12, 0.15, 0.57, 0.8),
         Dt(bbox_box('pt', 0.12, 0.08, 0.06, 0.0, 'concrete', x=-0.27, y=-0.36)),
         Dt(B.uvsphere('ptl', 0.05, (-0.27, -0.36, 0.08), seg=6, rings=4, material='plastic_leaf'), 3)]
    for c in range(1, 4):
        o.append(Dt(facade_box('mul%d' % c, -0.27 + c * 0.1, -0.28, 0.05, 0.012, 0.28, 'iron', t=0.024)))
    o.append(Dt(facade_box('mh', -0.07, -0.28, 0.24, 0.4, 0.01, 'iron', t=0.024)))
    o.append(around(win_rows('sw', 0.4, -0.33, 0.12, 0.44, 1, 2, frame='iron', slab=None), 90))
    return kit(o, 'B1')


def neon_b2():                     # 旗艦店：三層玻璃帷幕（樓板線、直櫺）、每層一圈擁有者燈帶、入口雨遮、屋頂燈箱看板、盆栽
    W, D = 0.74, 0.64
    o = [F(bbox_box('pl', 0.84, 0.76, 0.03, 0, 'concrete_dark')),
         W_(bbox_box('core', W, D, 0.96, 0.03, 'lacquer_glass')),
         W_(facade_box('lob', 0, -0.32, 0.03, 0.6, 0.26, 'emissive_white')),
         Dt(facade_box('lobm', 0, -0.32, 0.03, 0.012, 0.26, 'chrome', t=0.03)),
         W_(bbox_box('can', 0.5, 0.12, 0.02, 0.26, 'chrome', y=-0.38)),
         Dt(bbox_box('canl', 0.48, 0.1, 0.006, 0.255, 'emissive_white', y=-0.38)),
         R(bbox_box('cap', 0.78, 0.68, 0.04, 0.99, 'chrome'))]
    for k, z in enumerate((0.31, 0.63)):
        o.append(S(led_band('led%d' % k, W, D, z, 0.025)))
    o += four_sides(lambda p, w, y: win_rows(p, w - 0.12, y, 0.34, 0.95, 2, 4, grid=True), W, D)
    o += [S(bbox_box('bb', 0.5, 0.06, 0.24, 1.03, 'lacquer_black', y=0.1)), S(facade_box('bbf', 0, 0.07, 1.06, 0.44, 0.18, 'emissive_pink'))]
    for sx in (-1, 1):
        o.append(S(B.cylinder('bp%d' % (sx + 1), 0.012, 0.06, (sx * 0.2, 0.1, 0.99), seg=4, material='brushedMetal')))
        o.append(Dt(bbox_box('pt%d' % (sx + 1), 0.1, 0.1, 0.07, 0.03, 'concrete', x=sx * 0.35, y=-0.36)))
        o.append(Dt(place(lathe('ptt%d' % (sx + 1), [(0, 0.08), (0.06, 0.1), (0.04, 0.26), (0, 0.3)], 6, 'plastic_leaf'), (sx * 0.35, -0.36, 0)), 3))
    o += ac_unit('ac', -0.24, 0.16, 1.03)
    return kit(o, 'B2')


def neon_b3():                     # 生產工廠：鋸齒採光屋頂（發光玻璃面）、高煙囪（發光環）、有橫肋的捲門、裝卸台、儲槽＋爬梯、管線
    o = [F(bbox_box('pl', 0.9, 0.86, 0.03, 0, 'concrete_dark')),
         W_(bbox_box('w', 0.82, 0.62, 0.36, 0.03, 'concrete', y=0.06)),
         S(led_band('st', 0.82, 0.62, 0.09, 0.03, 'lacquer_owner', 0.008, y=0.06)),
         W_(facade_box('dr', -0.16, -0.25, 0.03, 0.26, 0.22, 'brushedMetal')),
         S(facade_box('drl', -0.16, -0.26, 0.26, 0.26, 0.02, 'emissive_warm', t=0.015)),
         F(bbox_box('dock', 0.32, 0.08, 0.05, 0.0, 'concrete_light', x=-0.16, y=-0.29)),
         W_(facade_box('of', 0.2, -0.25, 0.14, 0.26, 0.14, 'emissive_window')),
         Dt(facade_box('ofm', 0.2, -0.25, 0.14, 0.012, 0.14, 'iron', t=0.026)),
         W_(B.cylinder('ch', 0.07, 1.1, (0.3, 0.24, 0.03), seg=10, material='concrete_light', r2=0.055)),
         S(place(torus('chr', 0.062, 0.012, 0.95, seg=10, rseg=4, mat='emissive_owner'), (0.3, 0.24, 0))),
         S(place(torus('chr2', 0.066, 0.01, 0.6, seg=10, rseg=4, mat='emissive_red'), (0.3, 0.24, 0))),
         S(B.uvsphere('chb', 0.022, (0.3, 0.24, 1.15), seg=6, rings=4, material='emissive_red'))]
    for k in range(5):
        o.append(Dt(facade_box('rb%d' % k, -0.16, -0.25, 0.05 + k * 0.042, 0.26, 0.006, 'iron', t=0.036)))
    for k in range(3):
        y = -0.25 + k * 0.2
        tooth = B.extrude_outline('t%d' % k, [(0, 0), (0.2, 0), (0, 0.16)], 0.8, 'concrete_light')
        place(tooth, rot=(0, 0, 90))
        o.append(R(place(tooth, (0, y, 0.39))))
        o.append(R(B.box('tg%d' % k, (0.78, 0.012, 0.13), (0, y - 0.004, 0.465), 'emissive_cyan')))
    for k in range(3):
        x = -0.32 + k * 0.14
        o.append(W_(B.cylinder('tk%d' % k, 0.06, 0.24, (x, 0.38, 0.03), seg=10, material='brushedMetal')))
        o.append(Dt(S(place(lathe('tc%d' % k, [(0, 0), (0.062, 0), (0, 0.03)], 10, 'brushedMetal'), (x, 0.38, 0.27)))))
        o.append(Dt(B.box('ld%d' % k, (0.012, 0.012, 0.24), (x, 0.315, 0.15), 'iron')))
    pipe = B.curve_obj('pp', [(-0.32, 0.38, 0.22), (-0.32, 0.38, 0.34), (-0.32, 0.3, 0.42)], bevel=0.012, bevel_res=1, res=3, material='steel')
    o.append(Dt(B.to_mesh(pipe, 'ppm')))
    o += ac_unit('ac', 0.28, -0.05, 0.39)
    return kit(o, 'B3')


def neon_b4():                     # 品牌總部：深色玻璃塔（四面樓層燈窗、直櫺）、四角擁有者燈條、品牌燈箱、雨遮、屋頂皇冠與航空燈
    H = 1.9
    o = [F(bbox_box('pl', 0.86, 0.86, 0.04, 0, 'concrete_dark')),
         W_(bbox_box('pod', 0.82, 0.82, 0.22, 0.04, 'concrete_light')),
         W_(facade_box('lob', 0, -0.41, 0.04, 0.6, 0.18, 'emissive_white')),
         Dt(bbox_box('can', 0.5, 0.12, 0.02, 0.22, 'chrome', y=-0.46)),
         W_(bbox_box('tw', 0.62, 0.62, H, 0.26, 'lacquer_glass')),
         R(bbox_box('cr', 0.66, 0.66, 0.05, 0.26 + H, 'chrome')),
         R(place(lathe('crown', [(0.0, 2.21), (0.26, 2.21), (0.2, 2.36), (0.0, 2.4)], 4, 'chrome'), rot=(0, 0, 45))),
         S(ring_band('crl', 0.215, 0.2, 2.3, 2.315, 4, 'emissive_owner')),
         S(B.cylinder('ant', 0.012, 0.3, (0, 0, 2.38), seg=5, material='brushedMetal')),
         S(B.uvsphere('beacon', 0.03, (0, 0, 2.7), seg=6, rings=4, material='emissive_red')),
         S(facade_box('logo', 0, -0.31, 1.88, 0.36, 0.12, 'emissive_owner', t=0.02)),
         S(facade_box('logf', 0, -0.31, 1.87, 0.4, 0.14, 'iron_dark', t=0.014))]
    place(o[7], rot=(0, 0, 45))
    for sx in (-1, 1):
        for sy in (-1, 1):
            o.append(S(bbox_box('fin%d%d' % (sx + 1, sy + 1), 0.03, 0.03, H, 0.26, 'emissive_owner', x=sx * 0.31, y=sy * 0.31)))
    o += four_sides(lambda p, w, y: win_rows(p, w - 0.12, y, 0.34, 1.82 if p == 'f0' else 2.1, 6 if p == 'f0' else 7, 3, hh=0.08), 0.62, 0.62)
    o += ac_unit('ac', -0.15, 0.15, 2.21) + ac_unit('ac2', 0.15, 0.12, 2.21)
    return kit(o, 'B4', ao=0.36)


def neon_b5():                     # 商業集團：三段退縮的摩天樓（四面燈窗）、露台欄杆與小樹、擁有者燈帶、直立霓虹招牌、停機坪 H、尖塔
    o = [F(bbox_box('pl', 0.94, 0.94, 0.04, 0, 'concrete_dark')),
         W_(bbox_box('s1', 0.86, 0.86, 1.1, 0.04, 'lacquer_slate')),
         W_(bbox_box('s2', 0.68, 0.68, 1.0, 1.14, 'lacquer_glass')),
         R(bbox_box('s3', 0.48, 0.48, 0.8, 2.14, 'lacquer_slate')),
         S(led_band('l1', 0.86, 0.86, 1.1, 0.04)),
         S(led_band('l2', 0.68, 0.68, 2.1, 0.04)),
         S(led_band('l3', 0.48, 0.48, 2.9, 0.04)),
         R(B.cylinder('hp', 0.15, 0.06, (0, 0, 2.94), seg=12, material='chrome', r2=0.11)),
         S(torus('hpr', 0.152, 0.012, 2.965, seg=12, rseg=4, mat='emissive_owner')),
         Dt(S(B.box('hh1', (0.012, 0.09, 0.006), (-0.03, 0, 3.003), 'emissive_white'))),
         Dt(S(B.box('hh2', (0.012, 0.09, 0.006), (0.03, 0, 3.003), 'emissive_white'))),
         Dt(S(B.box('hh3', (0.06, 0.012, 0.006), (0, 0, 3.003), 'emissive_white'))),
         S(lathe('sp', [(0, 2.95), (0.05, 2.95), (0.012, 3.55), (0, 3.6)], 6, 'chrome')),
         S(place(lathe('sp2', [(0, 2.95), (0.03, 2.95), (0.008, 3.25), (0, 3.28)], 6, 'chrome'), (0.18, 0.18, 0))),
         S(B.uvsphere('top', 0.035, (0, 0, 3.6), seg=6, rings=4, material='emissive_owner')),
         W_(facade_box('lob', 0, -0.43, 0.04, 0.6, 0.22, 'emissive_white')),
         Dt(bbox_box('can', 0.66, 0.14, 0.02, 0.26, 'chrome', y=-0.49)),
         blade('vs', 0.45, -0.18, 1.2, 0.9, 'emissive_pink', w=0.04, d=0.16)]
    o += four_sides(lambda p, w, y: win_rows(p, w - 0.12, y, 0.3, 1.08, 3, 4, hh=0.1), 0.86, 0.86)
    o += four_sides(lambda p, w, y: win_rows(p, w - 0.1, y, 1.18, 2.1, 4, 4, 'emissive_blue', hh=0.09), 0.68, 0.68)
    o += four_sides(lambda p, w, y: win_rows(p, w - 0.08, y, 2.18, 2.9, 3, 3, hh=0.09, grid=True), 0.48, 0.48)
    # 兩層露台：欄杆＋四角的小樹（會搖）
    for k, (z, hw) in enumerate(((1.14, 0.43), (2.14, 0.34))):
        for a in (0, 90, 180, 270):
            o += around(rail('rl%d%d' % (k, a), -hw, hw, -hw, z, h=0.04, n=int(hw * 2 / 0.09), mat='chrome', post=0.008), a)
        for j, (sx, sy) in enumerate(((-1, -1), (1, -1), (-1, 1), (1, 1))):
            tr = [Dt(B.cylinder('tt%d%d' % (k, j), 0.03, 0.04, (0, 0, z), seg=6, material='concrete_light')),
                  Dt(B.uvsphere('tl%d%d' % (k, j), 0.045, (0, 0, z + 0.08), seg=6, rings=4, material='plastic_leaf'), 3)]
            tag(tr[1], wv=0.4, wt=1)
            o += place(tr, ((hw - 0.04) * sx, (hw - 0.04) * sy, 0))
    o += ac_unit('ac', 0.15, -0.13, 2.94, 0.8)
    return kit(o, 'B5', ao=0.4)


def neon_pawn():                   # 棋子：白色膠囊小機器人、擁有者顏色的發光面罩、鉻底座、天線燈
    prof = [(0, 0), (0.3, 0), (0.31, 0.03), (0.28, 0.07), (0.2, 0.09), (0.17, 0.14), (0.16, 0.36), (0.18, 0.46), (0.19, 0.56), (0.18, 0.66), (0.14, 0.74), (0.08, 0.79), (0, 0.8)]
    mats = ['chrome', 'chrome', 'chrome', 'lacquer_white', 'lacquer_white', 'lacquer_white', 'lacquer_white', 'lacquer_white', 'lacquer_white', 'lacquer_white', 'lacquer_white', 'lacquer_white']
    body = lathe('body', prof, 24, None, mats=mats)
    visor = lathe('visor', [(0.186, 0.5), (0.196, 0.54), (0.196, 0.6), (0.186, 0.64)], 24, 'emissive_owner', close=False,
                  radial=lambda i, t, r, z: r if math.sin(t) < -0.2 else r * 0.9)
    ring = torus('belt', 0.172, 0.02, 0.3, seg=20, rseg=4, mat='lacquer_owner')
    ant = B.cylinder('ant', 0.01, 0.14, (0.06, 0, 0.76), seg=5, material='chrome')
    tip = B.uvsphere('tip', 0.025, (0.06, 0, 0.91), seg=6, rings=4, material='emissive_owner')
    return kit([body, visor, ring, ant, tip], 'PAWN', ao=0.15)


def neon_decor():
    out = []
    t = [W_(bbox_box('tw', 0.6, 0.6, 2.2, 0, 'lacquer_glass')), R(bbox_box('cp', 0.64, 0.64, 0.04, 2.2, 'chrome')),
         S(led_band('led', 0.6, 0.6, 1.4, 0.03, 'emissive_blue', 0.02))]
    t += four_sides(lambda p, w, y: win_rows(p, w - 0.1, y, 0.1, 2.1, 8, 3, hh=0.07), 0.6, 0.6)
    t += water_tank('wt', 0.14, 0.12, 2.24) + ac_unit('ac', -0.14, -0.1, 2.24)
    out.append(kit(t, 'TOWER_S', ao=0.3))
    tree = [B.cylinder('tr', 0.035, 0.3, (0, 0, 0), seg=6, material='walnut', r2=0.025),
            B.uvsphere('c0', 0.2, (0, 0, 0.42), seg=8, rings=5, material='plastic_leaf'),
            B.uvsphere('c1', 0.14, (0.1, 0.05, 0.55), seg=7, rings=4, material='plastic_leaf'),
            B.uvsphere('c2', 0.12, (-0.1, -0.06, 0.5), seg=7, rings=4, material='plastic_leaf'),
            B.cylinder('pot', 0.12, 0.08, (0, 0, 0), seg=8, material='concrete_light'),
            Dt(ring_band('pr', 0.13, 0.115, 0.07, 0.085, 8, 'chrome'))]
    tag(tree[1:4], wv=sway_w(0.25, 0.5), wt=1)
    out.append(kit(tree, 'TREE', ao=0.2))
    sg = [B.cylinder('p1', 0.02, 0.7, (-0.25, 0, 0), seg=6, material='iron'), B.cylinder('p2', 0.02, 0.7, (0.25, 0, 0), seg=6, material='iron'),
          bbox_box('fr', 0.66, 0.06, 0.36, 0.62, 'iron'),
          facade_box('f1', 0, -0.03, 0.65, 0.6, 0.3, 'emissive_pink'),
          place(facade_box('f2', 0, -0.03, 0.65, 0.6, 0.3, 'emissive_blue'), rot=(0, 0, 180)),
          Dt(B.box('cw', (0.5, 0.06, 0.012), (0, 0, 0.99), 'iron')),
          Dt(bbox_box('sp1', 0.04, 0.04, 0.03, 0.99, 'emissive_white', x=-0.15)), Dt(bbox_box('sp2', 0.04, 0.04, 0.03, 0.99, 'emissive_white', x=0.15))]
    out.append(kit(sg, 'SIGN', ao=0.15))
    # 車：車身、深色車窗（前後擋風＋側窗）、輪框、車燈、尾燈、後照鏡；沿 +X 前進
    body = B.loft('cb', [B.rect_section(0, 0, 0.05, 0.5, 0.24), B.rect_section(0, 0, 0.15, 0.52, 0.25), B.rect_section(0.02, 0, 0.19, 0.48, 0.24)], 'lacquer_owner')
    cab = B.loft('cc', [B.rect_section(0.0, 0, 0.19, 0.3, 0.22), B.rect_section(-0.01, 0, 0.28, 0.2, 0.18)], 'glass_dark')
    roof = B.loft('cr', [B.rect_section(-0.01, 0, 0.278, 0.2, 0.18), B.rect_section(-0.01, 0, 0.29, 0.17, 0.16)], 'lacquer_owner')
    car = [body, cab, roof]
    for k, (x, y) in enumerate([(-0.16, -0.12), (0.16, -0.12), (-0.16, 0.12), (0.16, 0.12)]):
        car.append(place(B.cylinder('wh%d' % k, 0.055, 0.045, (0, 0, -0.0225), seg=12, material='plastic_black'), (x, y, 0.055), (90, 0, 0)))
        car.append(Dt(place(B.cylinder('hb%d' % k, 0.03, 0.05, (0, 0, -0.025), seg=8, material='chrome'), (x, y, 0.055), (90, 0, 0))))
    for sy in (-1, 1):
        car.append(bbox_box('hl%d' % (sy + 1), 0.015, 0.06, 0.025, 0.12, 'emissive_white', x=0.258, y=sy * 0.08))
        car.append(bbox_box('tl%d' % (sy + 1), 0.015, 0.06, 0.022, 0.13, 'emissive_red', x=-0.252, y=sy * 0.08))
        car.append(Dt(bbox_box('mr%d' % (sy + 1), 0.02, 0.03, 0.02, 0.2, 'lacquer_black', x=0.09, y=sy * 0.13)))
    car.append(Dt(bbox_box('gr', 0.012, 0.12, 0.03, 0.08, 'chrome', x=0.26)))
    out.append(kit(car, 'CAR', ao=0.12))
    # 路燈：細長燈桿＋彎臂＋發光燈罩
    sl = [B.cylinder('sp', 0.014, 0.82, (0, 0, 0), seg=6, material='steel'),
          B.cylinder('sb', 0.035, 0.05, (0, 0, 0), seg=8, material='iron_dark'),
          B.box('sa', (0.22, 0.016, 0.012), (0.1, 0, 0.82), 'steel'),
          bbox_box('sh', 0.1, 0.05, 0.016, 0.795, 'iron_dark', x=0.18),
          bbox_box('sg', 0.09, 0.04, 0.008, 0.789, 'emissive_white', x=0.18)]
    out.append(kit(sl, 'STREETLIGHT', ao=0.1))
    # 紅綠燈：燈桿＋橫臂＋燈箱（紅、黃、綠三顆；網頁端用 uTraffic 決定哪顆亮）
    tl = [B.cylinder('tp', 0.016, 0.7, (0, 0, 0), seg=6, material='iron_dark'),
          B.box('ta', (0.26, 0.014, 0.014), (0.12, 0, 0.66), 'iron_dark'),
          bbox_box('th', 0.05, 0.045, 0.15, 0.53, 'lacquer_black', x=0.22),
          bbox_box('tv', 0.065, 0.006, 0.17, 0.52, 'lacquer_black', x=0.22, y=-0.024)]
    for k, (z, m) in enumerate(((0.65, 'emissive_trafficR'), (0.605, 'emissive_trafficY'), (0.56, 'emissive_trafficG'))):
        tl.append(place(B.cylinder('tlg%d' % k, 0.015, 0.008, (0, 0, -0.004), seg=8, material=m), (0.22, -0.026, z), (90, 0, 0)))
    tl.append(Dt(bbox_box('pb', 0.03, 0.02, 0.05, 0.3, 'lacquer_gold', y=-0.02)))
    out.append(kit(tl, 'TRAFFIC', ao=0.1))
    # 地鐵入口：玻璃雨棚、往下的樓梯口（發光）、兩側扶手牆、M 字燈箱
    me = [F(bbox_box('mf', 0.46, 0.6, 0.02, 0, 'concrete_dark')),
          bbox_box('mw1', 0.03, 0.5, 0.12, 0.02, 'concrete_light', x=-0.2), bbox_box('mw2', 0.03, 0.5, 0.12, 0.02, 'concrete_light', x=0.2),
          bbox_box('mh', 0.36, 0.42, 0.006, 0.015, 'emissive_warm', y=0.03),
          B.cylinder('mp1', 0.012, 0.36, (-0.2, -0.24, 0.02), seg=5, material='chrome'), B.cylinder('mp2', 0.012, 0.36, (0.2, -0.24, 0.02), seg=5, material='chrome'),
          B.cylinder('mp3', 0.012, 0.36, (-0.2, 0.24, 0.02), seg=5, material='chrome'), B.cylinder('mp4', 0.012, 0.36, (0.2, 0.24, 0.02), seg=5, material='chrome'),
          B.extrude_outline('mr', [(-0.25, 0.37), (0.25, 0.37), (0.25, 0.39), (0, 0.43), (-0.25, 0.39)], 0.56, 'clearGlass_blue'),
          B.cylinder('ms', 0.012, 0.46, (-0.27, -0.3, 0), seg=5, material='chrome'),
          bbox_box('mb', 0.12, 0.03, 0.12, 0.44, 'iron_dark', x=-0.27, y=-0.3),
          facade_box('mm', -0.27, -0.316, 0.45, 0.1, 0.1, 'emissive_cyan', t=0.006)]
    for k in range(4):
        me.append(Dt(bbox_box('stp%d' % k, 0.36, 0.06, 0.01, 0.017 - k * 0.002, 'concrete', y=-0.18 + k * 0.08)))
    out.append(kit(me, 'METRO', ao=0.2))
    return out


def neon_table():                  # 桌邊擺飾：全息投影座（光錐）、外帶咖啡杯（霓虹杯套）、一疊籌碼
    out = []
    ho = [lathe('hb', [(0, 0), (0.26, 0), (0.27, 0.03), (0.24, 0.07), (0, 0.07)], 20, 'lacquer_black'),
          ring_band('hr', 0.25, 0.22, 0.07, 0.08, 20, 'emissive_cyan'),
          B.cylinder('hd', 0.16, 0.012, (0, 0, 0.07), seg=20, material='chrome'),
          lathe('hc', [(0.0, 0.08), (0.14, 0.08), (0.3, 0.55), (0.0, 0.55)], 20, 'hologram'),
          place(lathe('hx', [(0, 0.22), (0.12, 0.3), (0, 0.38)], 4, 'emissive_cyan'), rot=(0, 0, 45))]
    for k in range(3):
        ho.append(ring_band('hl%d' % k, 0.18 + k * 0.035, 0.172 + k * 0.035, 0.2 + k * 0.1, 0.205 + k * 0.1, 20, 'emissive_blue'))
    out.append(kit(ho, 'T_HOLO', ao=0.2))
    cup = [lathe('cu', [(0, 0), (0.12, 0), (0.15, 0.36), (0.155, 0.37), (0, 0.37)], 18, 'lacquer_white'),
           ring_band('cs', 0.142, 0.125, 0.1, 0.22, 18, 'emissive_pink'),
           lathe('cl', [(0, 0.37), (0.16, 0.37), (0.16, 0.4), (0.12, 0.43), (0, 0.43)], 18, 'plastic_black'),
           B.cylinder('cst', 0.008, 0.16, (0.05, 0, 0.42), seg=5, material='emissive_lime')]
    out.append(kit(cup, 'T_CUP', ao=0.25))
    ch = []
    cols = ['lacquer_red', 'lacquer_black', 'lacquer_blue', 'lacquer_white']
    for s, (x, y, n) in enumerate(((0, 0, 7), (0.2, 0.06, 4), (0.08, 0.2, 5))):
        for k in range(n):
            ch.append(B.cylinder('c%d%d' % (s, k), 0.08, 0.02, (x + 0.003 * math.sin(k * 2.3), y + 0.003 * math.cos(k * 1.9), k * 0.02), seg=12, material=cols[(s + k) % 4]))
    out.append(kit(ch, 'T_CHIPS', ao=0.25))
    return out


def neon_kit():
    objs = [neon_b0(), neon_b1(), neon_b2(), neon_b3(), neon_b4(), neon_b5(), neon_pawn()] + neon_decor() + neon_table()
    return objs, {'max_tris': 7000, 'closed': False, 'layout': (6, 1.3, 1.6)}


def neon_tower():                  # 霓虹金融中心：最高的雙塔、空橋、皇冠燈環、尖塔
    o = [bbox_box('pl', 3.0, 2.4, 0.08, 0, 'concrete_dark'),
         bbox_box('pod', 2.6, 1.8, 0.5, 0.08, 'concrete_light'),
         facade_box('lob', 0, -0.9, 0.08, 1.6, 0.36, 'emissive_white'),
         bbox_box('br', 0.7, 0.4, 0.2, 2.6, 'chrome'),
         facade_box('brl', 0, -0.2, 2.62, 0.66, 0.06, 'emissive_cyan')]
    for k, sx in enumerate((-1, 1)):
        x, H = sx * 0.7, 3.3 if sx < 0 else 2.8
        o.append(bbox_box('t%d' % k, 0.9, 0.9, H, 0.58, 'lacquer_glass', x=x))
        o.append(bbox_box('tc%d' % k, 0.94, 0.94, 0.06, 0.58 + H, 'chrome', x=x))
        o.append(led_band('tl%d' % k, 0.9, 0.9, 0.58 + H - 0.3, 0.05, 'emissive_blue', x=x))
        o.append(place(lathe('sp%d' % k, [(0, 0.64 + H), (0.3, 0.64 + H), (0.06, 1.4 + H), (0, 1.5 + H)], 4, 'chrome'), (x, 0, 0), (0, 0, 45)))
        o.append(B.uvsphere('bc%d' % k, 0.05, (x, 0, 1.52 + H), seg=6, rings=4, material='emissive_red'))
        for sy in (-1, 1):
            o.append(bbox_box('f%d%d' % (k, sy + 1), 0.04, 0.04, H, 0.58, 'emissive_violet', x=x + 0.45 * sx, y=sy * 0.45))
        o += win_rows('w%d' % k, 0.76, -0.45, 0.7, 0.4 + H, 10, 3, 'emissive_window', hh=0.13, x0=x)
    return o


def neon_alley():                  # 舊巷市集：一排老公寓、紅燈籠串、直立招牌、攤販棚
    o = [bbox_box('pl', 3.2, 1.8, 0.06, 0, 'concrete_dark')]
    cols = ['plaster_sand', 'plaster_rose', 'concrete_light', 'plaster']
    for k in range(4):
        x, H = -1.2 + k * 0.8, [1.3, 1.6, 1.15, 1.45][k]
        o.append(bbox_box('b%d' % k, 0.76, 0.9, H, 0.06, cols[k], x=x, y=0.3))
        o.append(bbox_box('rf%d' % k, 0.8, 0.94, 0.04, 0.06 + H, 'concrete_dark', x=x, y=0.3))
        o += win_rows('w%d' % k, 0.6, -0.15, 0.5, H - 0.05, 3 if H > 1.3 else 2, 2, 'emissive_warm', hh=0.16, x0=x)
        o.append(facade_box('sh%d' % k, x, -0.15, 0.06, 0.6, 0.3, 'emissive_window'))
        o.append(bbox_box('vs%d' % k, 0.05, 0.12, 0.6, 0.55, ['emissive_red', 'emissive_lime', 'emissive_sign', 'emissive_cyan'][k], x=x + 0.34, y=-0.25))
        o.append(place(B.extrude_outline('aw%d' % k, [(-0.36, 0), (0.36, 0), (0.36, 0.02), (-0.36, 0.02)], 0.3, ['lacquer_red', 'lacquer_teal', 'lacquer_gold', 'lacquer_blue'][k]), (x, -0.3, 0.42), (16, 0, 0)))
        o.append(bbox_box('ac%d' % k, 0.16, 0.1, 0.1, 0.8, 'brushedMetal', x=x - 0.2, y=-0.2))
    for k in range(13):
        x = -1.5 + k * 0.25
        o.append(B.uvsphere('ln%d' % k, 0.05, (x, -0.65, 1.0 + 0.06 * math.cos(k * 0.9)), seg=6, rings=4, material='emissive_red'))
    o.append(place(B.cylinder('wire', 0.006, 3.1, (0, 0, 0), seg=4, material='iron'), (-1.55, -0.65, 1.06), (0, 90, 0)))
    for k in range(3):
        x = -0.9 + k * 0.9
        o.append(bbox_box('st%d' % k, 0.4, 0.24, 0.22, 0.06, 'lacquer_white', x=x, y=-0.75))
        o.append(place(B.extrude_outline('sa%d' % k, [(-0.24, 0), (0.24, 0), (0.24, 0.02), (-0.24, 0.02)], 0.3, 'lacquer_red' if k % 2 else 'lacquer_teal'), (x, -0.78, 0.5), (12, 0, 0)))
        for sx in (-1, 1):
            o.append(B.cylinder('sp%d%d' % (k, sx + 1), 0.01, 0.48, (x + sx * 0.18, -0.9, 0.06), seg=4, material='chrome'))
    return o


def neon_stage():                  # 星港娛樂：圓形演唱會場館（燈環）、大螢幕、探照燈塔
    o = [lathe('bowl', [(0, 0), (1.5, 0), (1.55, 0.1), (1.5, 0.7), (1.35, 0.8), (1.2, 0.78), (0, 0.78)], 28, 'lacquer_slate'),
         torus('r1', 1.52, 0.04, 0.45, seg=28, rseg=4, mat='emissive_pink'),
         torus('r2', 1.4, 0.03, 0.8, seg=28, rseg=4, mat='emissive_violet'),
         lathe('roof', [(1.36, 0.8), (1.2, 1.0), (0.8, 1.15), (0.3, 1.2), (0, 1.2)], 28, 'clearGlass_blue'),
         B.uvsphere('core', 0.36, (0, 0, 0.76), seg=12, rings=6, material='emissive_sign'),
         bbox_box('scr', 1.4, 0.08, 0.8, 0.9, 'lacquer_black', y=-1.66),
         facade_box('scrf', 0, -1.7, 0.95, 1.3, 0.7, 'emissive_blue')]
    for sx in (-1, 1):
        o.append(B.cylinder('lg%d' % (sx + 1), 0.04, 0.9, (sx * 0.55, -1.66, 0), seg=6, material='brushedMetal'))
        o.append(B.cylinder('sl%d' % (sx + 1), 0.05, 1.8, (sx * 1.45, -1.25, 0), seg=6, material='brushedMetal'))
        o.append(place(B.cylinder('sb%d' % (sx + 1), 0.12, 0.12, (0, 0, 0), seg=10, material='emissive_white'), (sx * 1.45, -1.25, 1.8), (30, 0, 0)))
    return o


def neon_lab():                    # 瀾核科技：白色研究所、發光圓頂、兩道旋轉環（靜態）、天線陣列
    o = [bbox_box('pl', 2.8, 2.4, 0.06, 0, 'concrete_dark'),
         bbox_box('bd', 2.2, 1.4, 0.7, 0.06, 'lacquer_white', 0.05, y=0.2),
         led_band('bl', 2.2, 1.4, 0.4, 0.04, 'emissive_cyan', y=0.2),
         facade_box('gl', 0, -0.5, 0.1, 1.8, 0.24, 'emissive_window'),
         lathe('dome', [(0.75, 0.76), (0.72, 1.0), (0.6, 1.25), (0.38, 1.42), (0, 1.5)], 24, 'clearGlass_blue'),
         B.uvsphere('core', 0.36, (0, 0, 1.08), seg=12, rings=8, material='emissive_cyan')]
    for p in o[4:6]:
        place(p, (0, 0.2, 0))
    r1 = place(torus('ring1', 0.95, 0.03, 0, seg=24, rseg=4, mat='chrome'), rot=(16, 0, 0))
    r2 = place(torus('ring2', 1.02, 0.025, 0, seg=24, rseg=4, mat='emissive_blue'), rot=(-10, 12, 0))
    o += [place(r1, (0, 0.2, 1.12)), place(r2, (0, 0.2, 1.06))]
    for k in range(3):
        x = 0.9 - k * 0.22
        o.append(B.cylinder('an%d' % k, 0.015, 0.5 + k * 0.15, (x, 0.65, 0.76), seg=5, material='brushedMetal'))
        o.append(B.uvsphere('at%d' % k, 0.03, (x, 0.65, 1.28 + k * 0.15), seg=6, rings=4, material='emissive_red'))
    return o


def neon_under():                  # 地下灰線：地鐵入口（玻璃頂、樓梯口發光）、巨大直立霓虹招牌、通風塔
    o = [bbox_box('pl', 2.6, 2.2, 0.06, 0, 'concrete_dark'),
         bbox_box('pit', 1.0, 1.2, 0.02, 0.06, 'emissive_violet', y=-0.2),
         bbox_box('wl', 1.1, 0.06, 0.4, 0.06, 'concrete', y=0.42),
         bbox_box('wr', 0.06, 1.3, 0.4, 0.06, 'concrete', x=-0.55, y=-0.2),
         bbox_box('wr2', 0.06, 1.3, 0.4, 0.06, 'concrete', x=0.55, y=-0.2),
         place(B.extrude_outline('cn', [(-0.62, 0.46), (0.62, 0.46), (0.62, 0.5), (0.0, 0.66), (-0.62, 0.5)], 1.4, 'clearGlass'), (0, -0.2, 0)),
         bbox_box('sgp', 0.12, 0.12, 2.4, 0.06, 'iron', x=0.95, y=0.6),
         bbox_box('sg', 0.1, 0.5, 1.6, 0.8, 'lacquer_black', x=0.95, y=0.6),
         bbox_box('sgf', 0.12, 0.44, 1.5, 0.85, 'emissive_violet', x=0.95, y=0.6),
         bbox_box('vt', 0.5, 0.5, 0.9, 0.06, 'concrete_light', x=-0.85, y=0.6),
         facade_box('vg', -0.85, 0.35, 0.3, 0.4, 0.5, 'iron_dark'),
         led_band('vl', 0.5, 0.5, 0.9, 0.04, 'emissive_lime', x=-0.85, y=0.6)]
    for k in range(5):
        o.append(bbox_box('stp%d' % k, 0.9, 0.16, 0.02, 0.07, 'concrete_light', y=-0.7 + k * 0.2))
    return o


def neon_wheel():                  # 海堤濱海：摩天輪（16 個車廂）、支架、碼頭木棧道、燈柱
    o = [bbox_box('pier', 3.0, 1.2, 0.08, 0, 'darkWood', y=-0.6),
         bbox_box('base', 1.4, 0.7, 0.1, 0.08, 'concrete_light', y=0.3)]
    R, cz = 1.4, 1.86
    rim = torus('rim', R, 0.035, 0, seg=32, rseg=4, mat='emissive_cyan')
    rim2 = torus('rim2', R * 0.96, 0.02, 0, seg=32, rseg=4, mat='chrome')
    hub = B.cylinder('hub', 0.16, 0.26, (0, 0, -0.13), seg=12, material='chrome')
    parts = [rim, rim2, hub]
    for k in range(8):
        parts.append(place(B.box('sp%d' % k, (R * 1.94, 0.02, 0.02), (0, 0, 0), 'chrome'), rot=(0, 0, 180 * k / 8)))
    for p in parts:
        place(p, rot=(90, 0, 0))
        place(p, (0, 0.3, cz))
    o += parts
    for k in range(16):
        a = TAU * k / 16
        x, z = R * math.cos(a), cz + R * math.sin(a)
        o.append(place(lathe('cab%d' % k, [(0, -0.12), (0.09, -0.1), (0.1, 0.0), (0.06, 0.08), (0, 0.1)], 8, 'emissive_pink' if k % 2 else 'emissive_window'), (x, 0.3, z - 0.1)))
    for sx in (-1, 1):
        for sy in (-1, 1):
            o.append(B.loft('lg%d%d' % (sx + 1, sy + 1), [B.rect_section(sx * 0.6, 0.3 + sy * 0.28, 0.18, 0.09, 0.09), B.rect_section(sx * 0.04, 0.3 + sy * 0.15, cz, 0.06, 0.06)], 'chrome'))
    for k in range(6):
        x = -1.25 + k * 0.5
        o.append(B.cylinder('lp%d' % k, 0.015, 0.5, (x, -1.12, 0.08), seg=5, material='iron'))
        o.append(B.uvsphere('lb%d' % k, 0.035, (x, -1.12, 0.6), seg=6, rings=4, material='emissive_warm'))
    return o

def neon_lm():
    sets = [('tower', neon_tower), ('alley', neon_alley), ('stage', neon_stage), ('lab', neon_lab), ('under', neon_under), ('wheel', neon_wheel)]
    objs = [lm_join(fn(), k) for k, fn in sets]
    return objs, {'max_tris': 6000, 'closed': False, 'layout': (3, 4.2, 4.2)}


ASSETS = {
    'ocean_kit': ('ocean_kit', ocean_kit),
    'ocean_lm': ('ocean_lm', ocean_lm),
    'rose_kit': ('rose_kit', rose_kit),
    'rose_lm': ('rose_lm', rose_lm),
    'neon_kit': ('neon_kit', neon_kit),
    'neon_lm': ('neon_lm', neon_lm),
}

if __name__ == '__main__':
    argv = sys.argv[sys.argv.index('--') + 1:] if '--' in sys.argv else sys.argv[1:]
    B.export_glb = export_glb_x            # 要匯出 _AO／_ST… 這些自訂屬性
    bad = B.run(ASSETS, OUT, argv)
    sys.exit(1 if bad else 0)
