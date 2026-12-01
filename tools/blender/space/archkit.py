"""WARMTH 3D SPACE 建築共用零件（第二輪精緻化）：每個房間自己的 arch.py 用它組牆面、地板與靜態擺設。
牆面座標：x 沿牆、y 厚度（室內面朝 -Y、內側表面 y = -T/2）、z 向上；牆高 H、厚 T。
一個牆／地板／擺設合併成一個物件、每種材質一個 primitive（draw call）。
重建任何 GLB 之後要再跑一次 tools/blender/space/quantize.py（把頂點資料量化，檔案約剩一半；網頁端 os/space-merge.js 載入時還原）。"""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, HERE)
from kit import *

H, T = 3.2, 0.24
IN = -T / 2                      # 室內側牆面的 y


def bx(name, sx, sy, sz, x, y, z, mat, bev=0.008, uv=0.8, seg=1, grain=None):
    """以「中心」定位的小方塊。"""
    return rbox(name, (sx, sy, sz), (x, y, z), mat, bev=bev, seg=seg, uv=uv, grain=grain)


def wall_body(w, cuts, mat, uv=0.9, h=H, t=T):
    body = rbox('body', (w, t, h), (0, 0, h / 2), mat, bev=0, uv=None)
    for i, oc in enumerate(cuts):
        c = B.extrude_outline('cut_%d' % i, oc, 0.8, mat)
        B.boolean(body, c, transfer_materials=False)
    B.apply(body)
    B.remove(*[o for o in bpy.data.objects if o.name.startswith('cut_')])
    B.uv_box(body, uv)
    B.bevel(body, 0.014, 2, angle=35)
    return body


def frame(outline, prof, mat, y=0.0):
    f = B.molding('frame', outline, prof, z=0.0, material=mat, closed=True)
    B.move(f, rot_deg=(90, 0, 0))
    if y:
        B.move(f, loc=(0, y, 0))
    return f


def inset_plate(outline, mat, y=IN + 0.004, th=0.014, uv=0.6):
    """貼在牆內側面的一塊板（壁龕底、畫布、絲絨面）。"""
    o = B.extrude_outline('plate', outline, th, mat)
    B.move(o, loc=(0, y - th / 2, 0))
    B.uv_fit(o, axis='Y') if uv is None else B.uv_box(o, uv)
    return o


def column(name, x, y, z0, z1, r, mat, flutes=12, seg=36, ridge=0.1):
    prof = [(0.0, z0), (r, z0), (r, z1), (0.0, z1)]
    o = B.lathe(name, prof, seg, mat, radial=(lambda i, t, rr, z: rr * (1 + ridge * math.cos(t * flutes))) if flutes else None)
    B.move(o, loc=(x, y, 0))
    B.uv_lathe(o, 0.8)
    return o


def dentils(name, x0, x1, y, z, mat, step=0.1, sx=0.045, sy=0.06, sz=0.05):
    n = int((x1 - x0) / step)
    ps = [bx(name, sx, sy, sz, x0 + (i + 0.5) * step, y, z, mat, bev=0.004, uv=None) for i in range(n)]
    return B.join(ps, name + 's')


def studs(pts, r, mat, y, seg=8):
    return [B.uvsphere('stud', r, (x, y, z), seg, max(4, seg // 2), mat) for x, z in pts]


def put(objs, dx=0.0, dy=0.0, dz=0.0):
    for o in objs:
        B.move(o, loc=(o.location.x + dx, o.location.y + dy, o.location.z + dz)) if False else None
    return objs


def shift(o, dx=0.0, dy=0.0, dz=0.0, rot=None):
    B.move(o, loc=(dx, dy, dz), rot_deg=rot)
    return o


def door_leaf(oc, cx, hx, mat, trim_mat, ring_mat, glass_mat='clearGlass', stud=True, name='SM_Door', y=IN + 0.03):
    """門片（原點移到鉸鏈 hx）：外形 oc、中心 cx。"""
    leaf = B.extrude_outline('leaf', [(cx + (x - cx) * 0.93, z) for x, z in oc], 0.07, mat)
    B.move(leaf, loc=(0, y + 0.01, 0.0))
    B.uv_box(leaf, 0.8)
    B.bevel(leaf, 0.012, 2)
    parts = [leaf]
    ring = B.lathe('ring', [(0.07, -0.015), (0.1, -0.015), (0.105, 0.0), (0.1, 0.02), (0.07, 0.02)], 28, ring_mat, close=True)
    B.move(ring, loc=(cx - 0.36, y - 0.05, 1.05), rot_deg=(90, 0, 0))
    parts.append(ring)
    if stud:
        for sx in (-0.28, 0.28):
            for sz in (0.45, 0.75, 1.05, 1.35, 1.65, 1.95):
                parts.append(B.uvsphere('stud', 0.017, (cx + sx, y - 0.03, sz), 8, 6, ring_mat))
        for sz in (0.55, 1.25, 1.85):
            parts.append(rbox('strap', (0.62, 0.012, 0.04), (cx, y - 0.026, sz), ring_mat, bev=0.004, uv=None))
    lf = mk(parts, name, angle=35)
    pivot(lf, (hx, 0, 0))
    return lf


def tilt(o, ang, loc=None, axis='Y'):
    """繞自身中心旋轉再搬到 loc（物件必須是以原點建好的幾何）。ang＝度。"""
    rot = {'X': (ang, 0, 0), 'Y': (0, ang, 0), 'Z': (0, 0, ang)}[axis]
    B.move(o, rot_deg=rot, loc=loc if loc is not None else (0, 0, 0))
    return o


def slab(name, size, loc, mat, ang=0.0, axis='Y', bev=0.01, uv=0.8, grain=None):
    """原點建好、傾斜、再搬到 loc 的方塊（斜樑、斜撐）。"""
    o = rbox(name, size, (0, 0, 0), mat, bev=bev, uv=uv, grain=grain)
    return tilt(o, ang, loc, axis)


def seg_beam(name, p0, p1, w, d, mat, bev=0.01, uv=0.8):
    """XZ 平面上 p0→p1 的一根樑（寬 w、前後厚 d），中心 y 由 p0[2] 給（p0＝(x, y, z)）。"""
    dx, dz = p1[0] - p0[0], p1[2] - p0[2]
    L = math.hypot(dx, dz)
    ang = -math.degrees(math.atan2(dz, dx))
    return slab(name, (L, d, w), ((p0[0] + p1[0]) / 2, p0[1], (p0[2] + p1[2]) / 2), mat, ang, 'Y', bev=bev, uv=uv, grain='X')


def poly_wall(outline, mat, cuts=(), uv=0.9, t=T):
    """多邊形外形（XZ，逆時針）的牆體，可再挖洞。"""
    body = B.extrude_outline('body', outline, t, mat)
    for i, oc in enumerate(cuts):
        c = B.extrude_outline('cut_%d' % i, oc, 0.8, mat)
        B.boolean(body, c, transfer_materials=False)
    B.apply(body)
    B.remove(*[o for o in bpy.data.objects if o.name.startswith('cut_')])
    B.uv_box(body, uv)
    B.bevel(body, 0.014, 2, angle=35)
    return body


# ───────── 第二階段新增 ─────────
def rarch(cx, w, base, spring, rise, n=18):
    """圓拱窗外形（逆時針 [(x, z)…]），中心 cx、寬 w、窗底 base、起拱線 spring、拱頂 spring+rise。"""
    h = w / 2
    pts = [(cx - h, base), (cx + h, base), (cx + h, spring)]
    for i in range(1, n):
        a = math.pi * i / n
        pts.append((cx + h * math.cos(a), spring + rise * math.sin(a)))
    pts.append((cx - h, spring))
    return pts


def rrect(cx, w, base, top, r=0.18, n=5):
    """上緣圓角的矩形窗（逆時針）。"""
    h = w / 2
    pts = [(cx - h, base), (cx + h, base), (cx + h, top - r)]
    for i in range(1, n):
        a = math.pi / 2 * i / n
        pts.append((cx + h - r + r * math.cos(a), top - r + r * math.sin(a)))
    pts.append((cx + h - r, top))
    pts.append((cx - h + r, top))
    for i in range(1, n):
        a = math.pi / 2 + math.pi / 2 * i / n
        pts.append((cx - h + r + r * math.cos(a), top - r + r * math.sin(a)))
    pts.append((cx - h, top - r))
    return pts


def blade(name, p0, d, length, width, droop, mat, n=7, curl=0.0, taper=True):
    """一片葉／草葉（薄薄的封閉帶狀體，正反面都看得到）：從 p0 出發往水平方向 d=(dx, dy) 伸出 length，寬 width，尾端下垂 droop。"""
    dx, dy = d
    L = math.hypot(dx, dy)
    dx, dy = dx / L, dy / L
    nx, ny = -dy, dx
    verts, faces = [], []
    for i in range(n + 1):
        t = i / n
        wv = width * (math.sin(math.pi * min(1.0, 0.18 + t * 0.82)) if taper else 1.0) / 2
        cxp = p0[0] + dx * length * t
        cyp = p0[1] + dy * length * t
        cz = p0[2] + math.sin(t * 1.2) * length * 0.12 - droop * t * t
        verts.append((cxp + nx * wv, cyp + ny * wv, cz + curl * wv))
        verts.append((cxp - nx * wv, cyp - ny * wv, cz + curl * wv))
    m = len(verts)
    verts += [(x, y, z - 0.006) for (x, y, z) in verts]          # 背面再一層（薄薄的實體）：單層面從背面看會被剔除，葉子就不見了
    for i in range(n):
        a = 2 * i
        faces.append((a, a + 2, a + 3, a + 1))
        faces.append((m + a, m + a + 1, m + a + 3, m + a + 2))
        faces.append((a, a + 1, m + a + 1, m + a)) if i == 0 else None
        faces.append((a + 2, a, m + a, m + a + 2))
        faces.append((a + 1, a + 3, m + a + 3, m + a + 1))
    e = 2 * n
    faces.append((e, m + e, m + e + 1, e + 1))
    faces = [f for f in faces if f]
    o = B.mesh_obj(name, verts, faces, mat)
    B.fix_normals(o)
    return o


def hexpt(cx, cz, r, n=6, rot=0.0):
    return [(cx + r * math.cos(rot + TAU * i / n), cz + r * math.sin(rot + TAU * i / n)) for i in range(n)]


def ring3d(name, prof, seg, mat, radial=None):
    """環狀車削（甜甜圈／環帶）：剖面不碰軸心，首尾相接成封閉環，**不補蓋**（B.lathe 的 close=True 會把兩端補成整片圓盤，環帶會變成實心圓）。"""
    p = list(prof)
    if p[0] != p[-1]:
        p.append(p[0])
    return B.lathe(name, p, seg, mat, radial=radial, close=False)
