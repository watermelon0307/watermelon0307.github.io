"""心象美術館「午夜序曲」展廳的 3D 模型（無頭 Blender 程式建模 → GLB）。
  hall_pillar   古典凹槽立柱（柱礎、凹槽柱身、柱頭），高 4.4 公尺
  hall_arch     扁圓拱線腳＋拱心石（兩根立柱之間的拱門，寬 5.8）
  plinth        黑色鏡面石材展台（階梯線腳、銀色嵌線）＋環形光學玻璃基座
跑法（專案根目錄）：$BPY tools/blender/gallery/build.py [--preview]
"""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import bpy
import w3dbl as B

APP = os.path.basename(HERE)
OUT = os.path.abspath(os.path.join(HERE, '..', '..', '..', 'assets', 'models', APP))
TAU = math.tau


def build_pillar():
    H = 4.4
    FL = 20                                           # 凹槽數
    base = B.lathe('base', B.smooth_profile([
        (0.0, 0.0), (0.66, 0.0, 'c'), (0.66, 0.10), (0.62, 0.16, 'c'), (0.62, 0.24), (0.55, 0.30), (0.50, 0.36, 'c'), (0.49, 0.40),
        (0.44, 0.44), (0.0, 0.44)], 2), 64, 'plaster')
    B.uv_lathe(base, 1.0)

    def flute(i, th, r, z):                           # 柱身凹槽：每一格往內凹一段圓弧
        a = (th * FL / TAU) % 1.0
        return r * (1.0 - 0.07 * math.sin(math.pi * a) ** 0.8)
    shaft = B.lathe('shaft', [(0.0, 0.44), (0.40, 0.44), (0.40, 0.55), (0.385, 1.0), (0.36, H * 0.55), (0.335, H - 0.95), (0.33, H - 0.84), (0.0, H - 0.84)],
                    FL * 6, 'plaster', radial=lambda i, th, r, z: flute(i, th, r, z) if 0.55 < z < H - 0.9 else r)
    B.uv_lathe(shaft, 1.0)
    cap = B.lathe('cap', B.smooth_profile([
        (0.0, H - 0.84), (0.34, H - 0.84, 'c'), (0.40, H - 0.80), (0.42, H - 0.74, 'c'), (0.38, H - 0.70), (0.40, H - 0.60), (0.50, H - 0.46, 'c'),
        (0.58, H - 0.34), (0.60, H - 0.24, 'c'), (0.64, H - 0.20), (0.74, H - 0.14, 'c'), (0.74, H - 0.02), (0.0, H - 0.02)], 2), 64, 'plaster')
    B.uv_lathe(cap, 1.0)
    # 柱頭下的銀色細環
    ring = B.lathe('ring', [(0.0, 0.52), (0.405, 0.52), (0.405, 0.56), (0.0, 0.56)], 48, 'silver')
    ring2 = B.lathe('ring2', [(0.0, H - 0.86), (0.345, H - 0.86), (0.345, H - 0.82), (0.0, H - 0.82)], 48, 'silver')
    p = B.join([base, shaft, cap, ring, ring2], 'SM_HallPillar')
    B.finish(p, 40, weighted=False)
    p['w3d'] = {'unit': 'm', 'height': H}
    return [p], dict(max_tris=16000, closed=False, view=(1.0, -1.35, 0.4))


def build_arch():
    HW, RISE = 2.9, 1.75                              # 半寬、拱高（扁圓拱）
    pts = [(HW * math.cos(math.pi * (1 - i / 36)), RISE * math.sin(math.pi * (1 - i / 36))) for i in range(37)]
    prof = [(0.0, -0.13), (0.07, -0.12), (0.14, -0.07), (0.17, 0.0), (0.14, 0.07), (0.07, 0.12), (0.0, 0.13)]
    hood = B.molding('hood', pts, prof, z=0.0, material='plaster', closed=False)
    B.move(hood, rot_deg=(90, 0, 0))
    inner = [((HW - 0.26) * math.cos(math.pi * (1 - i / 36)), (RISE - 0.26) * math.sin(math.pi * (1 - i / 36))) for i in range(37)]
    thin = B.molding('thin', inner, [(0.0, -0.022), (0.03, -0.014), (0.03, 0.014), (0.0, 0.022)], z=0.12, material='silver', closed=False)
    B.move(thin, rot_deg=(90, 0, 0))
    key = B.box('keystone', (0.5, 0.34, 0.62), loc=(0, 0, RISE + 0.02), material='plaster')
    B.bevel(key, 0.03, 2)
    a = B.join([hood, thin, key], 'SM_HallArch')
    B.finish(a, 40, weighted=False)
    a['w3d'] = {'unit': 'm', 'halfWidth': HW, 'rise': RISE}
    return [a], dict(max_tris=12000, closed=False, view=(0.2, -1.6, 0.4))


def build_plinth():
    # 黑色鏡面石材展台：底座倒角、階梯、頂面微凹；銀色嵌線
    stone = B.lathe('stone', B.smooth_profile([
        (0.0, 0.0), (1.86, 0.0, 'c'), (1.86, 0.05), (1.82, 0.09, 'c'), (1.82, 0.13), (1.70, 0.16), (1.62, 0.18, 'c'),
        (1.62, 0.26), (1.58, 0.30, 'c'), (1.54, 0.32), (0.0, 0.32)], 2), 128, 'blackStone')
    B.uv_lathe(stone, 1.0)
    inlay = B.lathe('inlay', [(0.0, 0.322), (1.50, 0.322), (1.50, 0.327), (1.485, 0.327), (1.485, 0.322)][:5], 128, 'silver', close=False)
    inlay2 = B.lathe('inlay2', [(1.50, 0.3225), (1.50, 0.329), (1.47, 0.329), (1.47, 0.3225)], 128, 'silver', close=False)
    # 環形玻璃基座：圓角梯形斷面的環（真實厚度、倒角），坐在展台上
    rp = [(1.20, 0.32), (1.44, 0.32), (1.46, 0.335), (1.455, 0.39), (1.43, 0.41), (1.26, 0.41), (1.235, 0.39), (1.23, 0.335), (1.20, 0.32)]
    gl = B.lathe('glassring', rp, 128, 'opticalGlass', close=False)
    gl2 = B.lathe('glasscore', [(0.0, 0.32), (1.12, 0.32), (1.12, 0.345), (1.08, 0.36), (0.0, 0.36)], 96, 'opticalGlass')
    p = B.join([stone, inlay, inlay2], 'SM_Plinth')
    B.finish(p, 35, weighted=False)
    g = B.join([gl, gl2], 'SM_PlinthGlass')
    B.finish(g, 35, weighted=False)
    p['w3d'] = {'unit': 'm', 'top': 0.36, 'radius': 1.86}
    return [p, g], dict(max_tris=20000, closed=False, view=(1.0, -1.35, 0.55))


ASSETS = {
    'pillar': ('hall_pillar', build_pillar),
    'arch': ('hall_arch', build_arch),
    'plinth': ('plinth', build_plinth),
}

if __name__ == '__main__':
    sys.exit(1 if B.run(ASSETS, OUT, sys.argv[1:]) else 0)
