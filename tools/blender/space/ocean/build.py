"""深海夢遊 Ocean Dream：房間建築與大型家具（無頭 Blender → GLB）。
跑法（專案根目錄）：$BPY tools/blender/space/ocean/build.py [鍵…] [--preview]
其他零件：build_small.py（桌上小物）、build_sea.py（魚、水母、珊瑚）
"""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from kit import *

OUT = out_dir('ocean')
T_WALL, H_WALL = 0.24, 3.2
FRAME = [(0.0, -0.13), (0.07, -0.145), (0.115, -0.11), (0.115, 0.11), (0.07, 0.145), (0.0, 0.13)]


def frame_for(outline, mat='brass'):
    """沿窗洞外形的線腳（開口邊的銅框），outline＝[(x, z)…]。"""
    f = B.molding('frame', outline, FRAME, z=0.0, material=mat, closed=True)
    B.move(f, rot_deg=(90, 0, 0))
    return f


def make_wall(name, w, cuts, bars=(), door=None, glass=True):
    """cuts＝[outline…] 窗洞；bars＝[(x, z, sx, sz)…] 窗櫺（黃銅細條）；door＝(outline, hinge_x, z0) 門洞與門片。"""
    body = rbox('body', (w, T_WALL, H_WALL), (0, 0, H_WALL / 2), 'plaster_navy', bev=0, uv=None)
    wain = rbox('wain', (w - 0.04, 0.06, 0.92), (0, -(T_WALL / 2 + 0.03), 0.46), 'ceramic_pearl', bev=0, uv=None)
    allc = list(cuts) + ([door[0]] if door else [])
    for i, oc in enumerate(allc):
        c1 = B.extrude_outline('cut_a%d' % i, oc, 0.7, 'plaster_navy')
        c2 = B.extrude_outline('cut_b%d' % i, oc, 0.7, 'ceramic_pearl')
        B.boolean(body, c1, transfer_materials=False)
        B.boolean(wain, c2, transfer_materials=False)
    B.apply(body)
    B.apply(wain)
    B.remove(*[o for o in bpy.data.objects if o.name.startswith('cut_')])
    B.uv_box(body, 1.0)
    B.uv_box(wain, 0.6)
    B.bevel(body, 0.018, 2, angle=35)
    B.bevel(wain, 0.012, 2, angle=35)
    parts = [body, wain]
    # 踢腳線（淺色漂流木）與頂部線腳
    base = rbox('base', (w, 0.07, 0.14), (0, -(T_WALL / 2 + 0.065), 0.07), 'oak_bleach', bev=0.012, uv=0.5)
    crown = rbox('crown', (w, 0.16, 0.12), (0, -(T_WALL / 2 + 0.02), H_WALL - 0.06), 'ceramic_pearl', bev=0.02, uv=None)
    chair = rbox('rail', (w - 0.04, 0.085, 0.045), (0, -(T_WALL / 2 + 0.065), 0.94), 'oak_bleach', bev=0.012, uv=0.5)
    parts += [base, crown, chair]
    for i, oc in enumerate(allc):
        if door and i == len(allc) - 1:
            continue
        fr = frame_for(oc)
        parts.append(fr)
    for (x, z, sx, sz) in bars:
        parts.append(rbox('bar', (sx, 0.05, sz), (x, 0, z), 'brass', bev=0.008, uv=None))
    wall = mk(parts, 'SM_' + name, angle=38)
    objs = [wall]
    if glass:
        gl = [B.extrude_outline('g%d' % i, oc, 0.03, 'clearGlass') for i, oc in enumerate(cuts)]
        if gl:
            g = B.join(gl, 'SM_%s_glass' % name)
            B.shade(g, 180)
            objs.append(g)
    if door:
        oc, cx, hx = door
        leaf = B.extrude_outline('leaf', [(cx + (x - cx) * 0.93, z) for x, z in oc], 0.07, 'ceramic_coral')
        B.move(leaf, loc=(0, -0.09, 0.0))
        B.uv_box(leaf, 0.8)
        B.bevel(leaf, 0.012, 2)
        ring = B.lathe('ring', [(0.20, -0.02), (0.26, -0.02), (0.27, 0.0), (0.27, 0.03), (0.26, 0.045), (0.20, 0.045), (0.19, 0.02)], 36, 'brass', close=True)
        B.move(ring, loc=(cx, -0.135, 1.5), rot_deg=(90, 0, 0))
        port = B.cylinder('port', 0.205, 0.02, (0, 0, 0), 28, 'clearGlass')
        B.move(port, loc=(cx, -0.125, 1.5), rot_deg=(90, 0, 0))
        knob = B.uvsphere('knob', 0.045, (cx - 0.36, -0.155, 1.0), 12, 8, 'brass')
        studs = []
        for sx in (-0.3, 0.3):
            for sz in (0.5, 0.75, 1.95, 2.15):
                studs.append(B.uvsphere('stud', 0.018, (cx + sx, -0.13, sz), 8, 6, 'brass'))
        lf = mk([leaf, ring, port, knob] + studs, 'SM_%s_door' % name, angle=35)
        pivot(lf, (hx, 0, 0))
        objs.append(lf)
    objs += sockets(center=(0, 0, 1.6))
    return objs, dict(max_tris=9000, closed=False, view=(0.2, -1.8, 0.5))


def build_wall_a():       # 後牆：海底觀景大窗（偏左，右邊留給電視與展示櫃）
    w = 7.6
    cx = -0.9
    big = [(x + cx, z) for x, z in arch_round(2.5, 0.98, 1.85, 0.8, 22)]
    bars = [(cx, 1.78, 2.5, 0.04), (cx - 0.42, 1.62, 0.035, 1.5), (cx + 0.42, 1.62, 0.035, 1.5)]
    return make_wall('WallA', w, [big], bars)


def build_wall_b():       # 左牆：兩個圓形舷窗
    w = 6.24
    cuts = [ellipse(0.6, 0.6, 32, -1.35, 1.95), ellipse(0.6, 0.6, 32, 1.35, 1.95)]
    bars = []
    for cx in (-1.35, 1.35):
        bars.append((cx, 1.95, 1.2, 0.03))
        bars.append((cx, 1.95, 0.03, 1.2))
    return make_wall('WallB', w, cuts, bars)


def build_wall_c():       # 左牆：拱門（門在 -x 側，世界座標靠前）＋小舷窗
    w = 6.24
    cx = -0.9
    door = [(x + cx, z) for x, z in arch_round(1.1, -0.05, 1.45, 0.62, 16)]
    cuts = [ellipse(0.5, 0.5, 28, 1.4, 1.95)]
    bars = [(1.4, 1.95, 1.0, 0.03), (1.4, 1.95, 0.03, 1.0)]
    return make_wall('WallC', w, cuts, bars, door=(door, cx, cx + 0.55))


def build_floor():
    """地板：圓角厚板（石板＋珍珠鑲邊＋底座裙邊），上面是有鑲嵌圖案的地面。"""
    W, D, TH = 7.64, 6.24, 0.34
    base = rbox('slab', (W + 0.3, D + 0.3, TH), (0, 0, -TH / 2), 'blackStone_navy', bev=0.05, uv=1.0)
    skirt = rbox('skirt', (W + 0.36, D + 0.36, 0.1), (0, 0, -0.17), 'brass', bev=0.02, uv=None)
    top = rbox('top', (W, D, 0.04), (0, 0, -0.016), 'marble_floor', bev=0.008, uv=1.0)
    inlay = B.lathe('inlay', [(0.0, 0.0), (1.9, 0.0), (1.92, 0.006), (1.78, 0.012), (0.0, 0.012)], 64, 'pearl_inlay', close=False)
    f = mk([base, skirt, top], 'SM_Floor', angle=35)
    return [f], dict(max_tris=3000, view=(0.8, -1.4, 0.8))


def build_rug():
    """貝殼地毯：扇貝邊的圓毯（放射溝紋）。"""
    def sc(i, th, r, z):
        k = 18
        return r * (1.0 + 0.045 * (abs(math.sin(th * k / 2)) ** 0.7) * (1 if r > 1.2 else 0))
    r = lat('rug', [(0.0, 0.0), (1.55, 0.0), (1.6, 0.012), (1.52, 0.03), (0.0, 0.032)], 'felt_sand', seg=144, uv=0.8, sub=0, radial=sc)
    ring = B.lathe('ring', [(1.0, 0.03), (1.04, 0.03), (1.04, 0.034), (1.0, 0.034)], 72, 'felt_coral', close=False)
    ring2 = B.lathe('ring2', [(0.48, 0.03), (0.5, 0.03), (0.5, 0.034), (0.48, 0.034)], 72, 'felt_coral', close=False)
    rug = mk([r, ring, ring2], 'SM_Rug', angle=60)
    return [rug], dict(max_tris=3000, closed=False, view=(0.3, -1.4, 1.2))


ASSETS = {}      # 牆、地板、地毯、靜態擺設改由 arch.py 產生（第二輪）
sys.path.insert(0, HERE)
import build_big, build_small
ASSETS.update(build_big.ASSETS)
ASSETS.update(build_small.ASSETS)
try:
    import build_sea
    ASSETS.update(build_sea.ASSETS)
except ImportError:
    pass

if __name__ == '__main__':
    sys.path.insert(0, HERE)
    rc = 1 if B.run(ASSETS, OUT, sys.argv[1:]) else 0
    sys.path.insert(0, os.path.join(os.path.dirname(os.path.abspath(__file__)), '..'))
    import quantize                      # 建完直接量化（檔案約剩一半），並把 report.json 的大小改成量化後的
    quantize.after_build(OUT)
    sys.exit(rc)
