"""WARMTH 3D SPACE 共用建模小工具（五個房間的建模腳本都用它）。
單位：公尺；Blender Z 向上、正面朝 -Y（匯出後 three.js 的 +Z）；落地家具原點在接地面中心；會開合的零件原點在轉軸（pivot）。
材質用名稱標記：<W3D.mat 鍵>[_變體]，網頁端 os/space-mats.js 依名稱換成引擎材質；canvas_* 的面網頁端自己畫。"""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))                    # tools/blender/ → w3dbl.py
import bpy, bmesh
from mathutils import Vector
import w3dbl as B

TAU = math.tau
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))


def out_dir(room):
    return os.path.join(ROOT, 'assets', 'models', 'space', room)


def rbox(name, size, loc, mat, bev=0.01, seg=2, uv=1.0, grain=None, angle=30):
    """圓角方塊（loc＝中心）。uv＝世界尺度投影（None＝不給 UV）。"""
    o = B.box(name, size, loc, mat)
    if uv:
        B.uv_box(o, uv, grain=grain)
    if bev:
        B.bevel(o, bev, seg, angle=angle)
    return o


def cyl(name, r, h, loc, mat, seg=28, r2=None, bev=0.0, uv=1.0):
    o = B.cylinder(name, r, h, loc, seg, mat, r2=r2)
    if uv:
        B.uv_lathe(o, uv)
    if bev:
        B.bevel(o, bev, 2)
    return o


def lat(name, prof, mat, seg=40, uv=1.0, sub=2, radial=None, close=True):
    """車削：prof＝[(半徑, 高度[, 'c'])…] 會先補成平滑曲線。"""
    o = B.lathe(name, B.smooth_profile(prof, sub) if sub else [(p[0], p[1]) for p in prof], seg, mat, radial=radial, close=close)
    if uv:
        B.uv_lathe(o, uv)
    return o


def tube(name, pts, r, mat, res=6, bres=3, radii=None, kind='BEZIER'):
    c = B.curve_obj(name, pts, bevel=r, bevel_res=bres, res=res, kind=kind, radii=radii, material=mat)
    o = B.to_mesh(c, name)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.remove_doubles(bm, verts=bm.verts[:], dist=3e-4)
    bmesh.ops.dissolve_degenerate(bm, dist=3e-4, edges=bm.edges[:])
    bm.to_mesh(o.data)
    bm.free()
    return o


def pivot(o, p):
    """把物件原點移到世界點 p（幾何不動）。用在門、蓋子、旋鈕：網頁端繞這個點轉。"""
    p = Vector(p)
    for v in o.data.vertices:
        v.co -= p
    o.data.update()
    o.location = p
    return o


def mk(parts, name, angle=35, weighted=False, smooth=True):
    """合併＋收尾。parts 裡的修改器（倒角）會在 join 時套用。"""
    o = B.join(parts, name)
    bm = bmesh.new()
    bm.from_mesh(o.data)
    bmesh.ops.dissolve_degenerate(bm, dist=1e-5, edges=bm.edges[:])
    bm.to_mesh(o.data)
    bm.free()
    if smooth:
        B.finish(o, angle, weighted=weighted)
    return o


def flip_y(o):
    """把物件的前後（Y）翻過來：Blender 裡正面朝 -Y，建模時順手寫在 +Y 的零件用這個翻面。"""
    for v in o.data.vertices:
        v.co.y = -v.co.y
    o.data.flip_normals() if hasattr(o.data, 'flip_normals') else None
    o.data.update()
    return o


def sockets(**kw):
    return [B.socket(k, v) for k, v in kw.items()]


def arch_round(w, zb, zs, rise, n=18):
    """寬 w 的圓頂窗外形（逆時針 [(x, z)…]）：窗底 zb、肩線 zs、拱頂高 zs+rise（橢圓拱）。"""
    h = w / 2
    pts = [(-h, zb), (h, zb), (h, zs)]
    for i in range(1, n):
        a = math.pi * i / n
        pts.append((h * math.cos(a), zs + rise * math.sin(a)))
    pts.append((-h, zs))
    return pts


def ellipse(rx, rz, n=28, cx=0.0, cz=0.0):
    return [(cx + rx * math.cos(TAU * i / n), cz + rz * math.sin(TAU * i / n)) for i in range(n)]
