"""深海夢遊：海洋生物與珊瑚（魚三種、水母傘＋觸手、珊瑚四種、礁石）。魚頭朝 +X（匯出後同樣朝 +X），身長約 1。"""
import sys, os, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)
from kit import *
from build_big import scallop


def body_loft(name, stations, mat, n=12):
    """stations＝[(x, 半高, 半寬, 垂直偏移)…] 由尾到頭；做出魚身。"""
    secs = []
    for x, h, w, dz in stations:
        secs.append([(x, math.sin(TAU * k / n) * w, dz + math.cos(TAU * k / n) * h) for k in range(n)])
    o = B.loft(name, secs, mat, cap=True)
    return o


def fin(name, pts, thick, mat):
    o = B.extrude_outline(name, pts, thick, mat, axis='Y')
    B.bevel(o, thick * 0.3, 1)
    return o


def build_fish_a():     # 小丑魚：橘身＋兩道白帶
    ST = [(-0.5, 0.02, 0.012, 0), (-0.42, 0.08, 0.035, 0), (-0.3, 0.14, 0.07, 0), (-0.12, 0.2, 0.1, 0), (0.1, 0.2, 0.1, 0), (0.3, 0.15, 0.08, -0.01), (0.46, 0.08, 0.045, -0.015), (0.52, 0.03, 0.02, -0.015)]
    parts = [body_loft('b', ST, 'ceramic_coral')]
    for x0, x1 in ((-0.02, 0.04), (0.3, 0.34)):
        st = [(x0 - 0.005, 0.0, 0.0, 0)]
    band = []
    for xc, wd in ((0.16, 0.05), (-0.2, 0.04)):
        r = 0.205 * (1 - ((xc - 0.0) / 0.62) ** 2) ** 0.5
        b = body_loft('band', [(xc - wd, r * 0.99, r * 0.5, 0), (xc + wd, r * 0.99, r * 0.5, 0)], 'ceramic_pearl')
        band.append(b)
    tail = fin('t', [(-0.46, 0.0), (-0.66, 0.16), (-0.62, 0.0), (-0.66, -0.16)], 0.012, 'ceramic_coral')
    dors = fin('d', [(-0.2, 0.18), (-0.05, 0.3), (0.12, 0.28), (0.2, 0.18)], 0.01, 'ceramic_coral')
    pect = fin('p', [(0.1, -0.02), (0.0, -0.12), (0.14, -0.1)], 0.008, 'ceramic_pearl')
    pect2 = B.duplicate(pect)
    pect.location.y = 0.1
    pect2.location.y = -0.1
    B.apply_transform(pect)
    B.apply_transform(pect2)
    eyes = [B.uvsphere('e', 0.022, (0.38, sy * 0.062, 0.05), 8, 6, 'lacquer_navy') for sy in (-1, 1)]
    f = mk([parts[0]] + band + [tail, dors, pect, pect2] + eyes, 'SM_Fish_a', angle=50)
    return [f], dict(max_tris=1500, closed=False, view=(0.2, -1.6, 0.3))


def build_fish_b():     # 藍倒吊：藍身黃尾
    ST = [(-0.5, 0.02, 0.01, 0), (-0.38, 0.1, 0.03, 0), (-0.2, 0.2, 0.05, 0), (0.0, 0.26, 0.06, 0), (0.22, 0.2, 0.05, 0), (0.42, 0.1, 0.035, -0.02), (0.52, 0.04, 0.02, -0.03)]
    b = body_loft('b', ST, 'ceramic_blue')
    tail = fin('t', [(-0.46, 0.0), (-0.7, 0.2), (-0.62, 0.0), (-0.7, -0.2)], 0.01, 'ceramic_sun')
    dors = fin('d', [(-0.3, 0.2), (-0.1, 0.3), (0.2, 0.26), (0.3, 0.18)], 0.008, 'ceramic_blue')
    anal = fin('a', [(-0.2, -0.2), (0.0, -0.3), (0.2, -0.22)], 0.008, 'ceramic_blue')
    eyes = [B.uvsphere('e', 0.02, (0.4, sy * 0.04, 0.07), 8, 6, 'lacquer_navy') for sy in (-1, 1)]
    f = mk([b, tail, dors, anal] + eyes, 'SM_Fish_b', angle=50)
    return [f], dict(max_tris=1500, closed=False, view=(0.2, -1.6, 0.3))


def build_fish_c():     # 蝴蝶魚：圓盤身、珍珠藍
    ST = [(-0.4, 0.03, 0.015, 0), (-0.3, 0.2, 0.04, 0), (-0.1, 0.34, 0.06, 0), (0.1, 0.34, 0.06, 0), (0.28, 0.24, 0.05, 0), (0.42, 0.1, 0.03, -0.02), (0.5, 0.04, 0.02, -0.02)]
    b = body_loft('b', ST, 'pearl_blue')
    st = body_loft('st', [(0.12, 0.345, 0.062, 0), (0.18, 0.325, 0.058, 0)], 'ceramic_sun')
    tail = fin('t', [(-0.36, 0.0), (-0.55, 0.12), (-0.52, 0.0), (-0.55, -0.12)], 0.01, 'pearl')
    dors = fin('d', [(-0.2, 0.32), (0.0, 0.46), (0.2, 0.34)], 0.008, 'ceramic_sun')
    anal = fin('a', [(-0.1, -0.32), (0.05, -0.44), (0.22, -0.28)], 0.008, 'ceramic_sun')
    eyes = [B.uvsphere('e', 0.02, (0.36, sy * 0.045, 0.06), 8, 6, 'lacquer_navy') for sy in (-1, 1)]
    f = mk([b, st, tail, dors, anal] + eyes, 'SM_Fish_c', angle=50)
    return [f], dict(max_tris=1500, closed=False, view=(0.2, -1.6, 0.3))


def build_jelly():
    R = 0.5
    prof = [(0.0, 0.46), (0.18, 0.45), (0.34, 0.4), (0.46, 0.28), (0.5, 0.14), (0.5, 0.06), (0.46, 0.0), (0.38, -0.02), (0.3, 0.04), (0.0, 0.1)]
    def rib(i, t, r, z):
        return r * (1.0 + 0.035 * math.cos(t * 12) * min(1.0, (0.5 - z) * 2.4))
    bell = lat('bell', prof, 'frostedGlass_jelly', seg=40, uv=None, sub=2, radial=rib)
    core = B.uvsphere('core', 0.2, (0, 0, 0.2), 20, 12, 'emissive_jelly')
    B.deform(core, lambda v: (v.x, v.y, v.z * 0.7 + 0.0))
    arms = []
    for k in range(4):
        a = TAU * k / 4 + 0.4
        arms.append(tube('ar', [(math.cos(a) * 0.12, math.sin(a) * 0.12, 0.05), (math.cos(a) * 0.2, math.sin(a) * 0.2, -0.2), (math.cos(a) * 0.1, math.sin(a) * 0.1, -0.45)], 0.04, 'frostedGlass_jelly', res=5, bres=2, radii=[1, 0.8, 0.2]))
    bm = mk([bell] + arms, 'SM_Jelly_bell', angle=60)
    cm = mk([core], 'SM_Jelly_core', angle=60)
    tens = []
    for k in range(10):
        a = TAU * k / 10
        rr = 0.36
        pts = [(math.cos(a) * rr, math.sin(a) * rr, 0.0)]
        for j in range(1, 6):
            pts.append((math.cos(a) * rr * (1 - j * 0.1) + 0.05 * math.sin(j * 1.4 + k), math.sin(a) * rr * (1 - j * 0.1) + 0.05 * math.cos(j * 1.4 + k), -j * 0.24))
        tens.append(tube('t', pts, 0.008, 'acrylic_jelly', res=3, bres=1, radii=[1, 0.9, 0.8, 0.7, 0.5, 0.3]))
    tm = mk(tens, 'SM_Jelly_tentacles', angle=70)
    return [bm, cm, tm], dict(max_tris=8000, closed=False, view=(0.2, -1.8, 0.2))


def branch(pts, r, mat, depth, rnd, out):
    out.append(tube('br', pts, r, mat, res=5, bres=2, radii=[1, 0.8, 0.55]))
    if depth == 0:
        return
    p0, p1 = Vector(pts[-2]), Vector(pts[-1])
    d = (p1 - p0).normalized()
    for s in (-1, 1):
        ax = Vector((rnd.uniform(-1, 1), rnd.uniform(-1, 1), 0.3)).normalized()
        nd = (d + ax * 0.9 * s).normalized()
        nd.z = abs(nd.z) * 0.8 + 0.4
        nd.normalize()
        L = rnd.uniform(0.18, 0.28)
        a = p1 - d * 0.04
        branch([tuple(a), tuple(a + nd * L * 0.5 + Vector((0, 0, 0.02))), tuple(a + nd * L)], r * 0.62, mat, depth - 1, rnd, out)


def build_coral_branch():
    rnd = random.Random(7)
    out = []
    branch([(0, 0, 0), (0.02, 0.01, 0.12), (0.0, 0.02, 0.26)], 0.05, 'ceramic_coral', 2, rnd, out)
    c = mk(out, 'SM_Coral_branch', angle=60)
    return [c], dict(max_tris=6000, closed=False, view=(0.2, -1.6, 0.6))


def build_coral_tube():
    rnd = random.Random(11)
    parts = []
    for k in range(7):
        a = rnd.uniform(0, TAU)
        d = rnd.uniform(0.0, 0.14)
        h = rnd.uniform(0.18, 0.4)
        r = rnd.uniform(0.032, 0.05)
        t = lat('tb', [(0.0, 0.0), (r, 0.0), (r * 1.05, h * 0.7), (r * 1.35, h), (r * 1.2, h + 0.01), (r * 0.8, h - 0.01), (0.0, h * 0.85)], 'ceramic_teal', seg=16, uv=None, sub=0)
        B.move(t, loc=(math.cos(a) * d, math.sin(a) * d, 0))
        parts.append(t)
    c = mk(parts, 'SM_Coral_tube', angle=60)
    return [c], dict(max_tris=4000, closed=False, view=(0.2, -1.6, 0.6))


def build_coral_brain():
    s = B.uvsphere('s', 0.2, (0, 0, 0.0), 40, 24, 'ceramic_sand')
    B.deform(s, lambda v: (v.x, v.y, max(v.z * 0.8, 0.0) if v.z > -0.01 else 0.0))
    def grooves(v):
        r = v.length
        k = 1.0 + 0.045 * math.sin(v.x * 70 + math.sin(v.y * 40) * 1.8) * math.sin(v.y * 66 + math.sin(v.z * 50) * 1.4)
        return (v.x * k, v.y * k, v.z * k)
    B.deform(s, grooves)
    c = mk([s], 'SM_Coral_brain', angle=80)
    return [c], dict(max_tris=3000, closed=False, view=(0.2, -1.6, 0.6))


def build_shellfan():
    sh = scallop('sh', 0.3, 0.1, 'pearl', seg=48, ribs=9, th=0.018)
    B.move(sh, rot_deg=(100, 0, 0))
    B.bisect(sh, (0, 0, 0.0), (0, 0, -1))
    B.move(sh, loc=(0, 0, 0.0))
    c = mk([sh], 'SM_ShellFan', angle=60)
    return [c], dict(max_tris=3000, closed=False, view=(0.2, -1.6, 0.6))


def build_rock():
    rnd = random.Random(3)
    out = []
    for k, (x, y, r) in enumerate(((0, 0, 0.5), (0.45, 0.2, 0.3), (-0.4, 0.25, 0.28))):
        s = B.uvsphere('r', r, (x, y, 0), 18, 12, 'concrete_sea')
        ph = rnd.uniform(0, 6)
        B.deform(s, lambda v, ph=ph, x=x, y=y: (v.x * (1 + 0.18 * math.sin(v.z * 9 + ph + x)), v.y * (1 + 0.15 * math.sin(v.x * 8 + ph)), max(v.z * 0.85 + 0.03 * math.sin(v.x * 12 + ph), -0.05)))
        out.append(s)
    r = mk(out, 'SM_Rock', angle=55)
    return [r], dict(max_tris=2000, closed=False, view=(0.2, -1.6, 0.6))


ASSETS = {
    'fish_a': ('fish_a', build_fish_a), 'fish_b': ('fish_b', build_fish_b), 'fish_c': ('fish_c', build_fish_c), 'jelly': ('jelly', build_jelly),
    'coral_branch': ('coral_branch', build_coral_branch), 'coral_tube': ('coral_tube', build_coral_tube), 'coral_brain': ('coral_brain', build_coral_brain),
    'shellfan': ('shellfan', build_shellfan), 'rock': ('rock', build_rock),
}
