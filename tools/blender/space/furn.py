"""WARMTH 3D SPACE：四個新房間（蒸汽夢境、聖誕雪屋、巧克力信屋、薔薇夜宴）共用的家具建模庫。
以深海夢遊的家具為底（尺寸、節點名稱、插槽完全一致，網頁端的互動動畫才通用），款式與材質由 STYLE 決定：
  STYLE['map']    材質改名：把底稿用的名稱換成這個房間的材質名稱（<W3D.mat 鍵>[_變體]），網頁端 space-mats 再依名稱換成引擎材質
  STYLE['leg']    桌腳／椅腳款式 taper|ball|block|turned|claw|rod
  STYLE['crest']  衣櫃、展示櫃頂飾 arch|gable|bow|ring|none
  STYLE['sofa']   沙發款式 cloud|chalet|quilt|chester
  STYLE['chair']  轉椅椅背 arch|round|slats|ring
  STYLE['petbed'] 寵物窩蓋子 dome|roof|bow|cloche
  STYLE['toybox'] 玩具箱 gift|chest|cube|barrel
  STYLE['rug']    地毯 round|rect|oval
  STYLE['bev']    倒角倍率（蒸汽夢境圓潤、薔薇夜宴銳利）
底稿用的材質角色（名稱是深海夢遊的）：velvet_teal 主織物、velvet_coral 副織物、brass 金屬飾件、pearl 珍珠白小件、oak_bleach 淺木、darkWood_teak 深木、
ceramic_pearl 白瓷、ceramic_coral/teal/sand/sun/blue 彩色小件、lacquer_navy 深色烤漆、marble_white 檯面、chrome 鉻、frostedGlass_teal 磨砂玻璃、
clearGlass 透明玻璃、emissive_warm／emissive_aqua 發光、felt_sand／felt_coral 毛氈、leather_navy／leather_coral 皮革、plastic_* 塑料小件、gold 金、copper 銅。"""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
sys.path.insert(0, HERE)
from kit import *

STYLE = dict(map={}, leg='taper', crest='arch', sofa='chester', chair='arch', petbed='dome', toybox='gift', rug='round', bev=1.0)
_mat0 = B.mat


def _mat(name, *a, **k):
    return _mat0(STYLE['map'].get(name, name), *a, **k)


B.mat = _mat
_lathe0 = B.lathe


def _lathe(name, profile, seg=48, material=None, radial=None, close=True, mats=None):
    """環形剖面（兩端都不在轉軸上）不要補蓋（補蓋會把環中間填成一整片圓盤），改成把剖面接回起點、封成閉合的環。"""
    if close and profile and profile[0][0] > 1e-9 and profile[-1][0] > 1e-9 and mats is None:
        profile = list(profile) + [profile[0]]
        close = False
    return _lathe0(name, profile, seg, material, radial, close, mats)


B.lathe = _lathe


def bv(x):
    return x * STYLE['bev']


def rb(name, size, loc, mat, bev=0.01, seg=2, uv=1.0, **k):
    return rbox(name, size, loc, mat, bev=bv(bev) if bev else 0, seg=seg, uv=uv, **k)


# ───────────────────────── 通用零件 ─────────────────────────
def leg(loc, h, r=0.03, mat='brass', kind=None, name='leg'):
    """落地的腳：loc＝接地點 (x, y, z0)，高 h。"""
    kind = kind or STYLE['leg']
    x, y, z = loc
    if kind == 'ball':
        rod = cyl(name, r * 0.55, h, (x, y, z), mat, 10, uv=None)
        ball = B.uvsphere('b', r * 1.25, (x, y, z + r * 1.1), 14, 10, mat)
        return B.join([rod, ball], name)
    if kind == 'block':
        return rbox(name, (r * 2.2, r * 2.2, h), (x, y, z + h / 2), mat, bev=r * 0.3, seg=2, uv=0.5)
    if kind == 'turned':
        o = lat(name, [(0.0, 0.0), (r * 0.9, 0.0), (r * 0.7, h * 0.12, 'c'), (r * 1.15, h * 0.2), (r * 0.6, h * 0.34), (r * 0.6, h * 0.6), (r * 1.0, h * 0.7), (r * 0.8, h * 0.92), (r * 1.1, h)], mat, seg=14, uv=None, sub=0)
        o.location = (x, y, z)
        B.apply_transform(o)
        return o
    if kind == 'claw':
        t = tube(name + 't', [(x, y, z + h), (x, y, z + h * 0.55), (x + r * 0.5, y, z + h * 0.2), (x + r * 1.6, y, z + r * 0.4)], r * 0.8, mat, res=8, radii=[1, 0.85, 0.9, 0.6])
        ball = B.uvsphere('cb', r * 0.9, (x + r * 1.7, y, z + r * 0.9), 12, 8, mat)
        o = B.join([t, ball], name)
        ang = math.atan2(y, x) if (x or y) else 0
        return o
    if kind == 'rod':
        rod = cyl(name, r * 0.38, h, (x, y, z), mat, 10, uv=None)
        foot = cyl('ft', r * 1.1, r * 0.3, (x, y, z), mat, 16, uv=None)
        return B.join([rod, foot], name)
    return cyl(name, r, h, (x, y, z), mat, 12, r2=r * 0.6, uv=None)


def ell(name, r, loc, sc, mat, seg=16, rings=10):
    """橢球：先在原點建球、縮放，再移到 loc（B.uvsphere 的 loc 是烘進頂點的，直接縮放會偏移）。"""
    o = B.uvsphere(name, r, (0, 0, 0), seg, rings, mat)
    B.move(o, loc=loc, scale=sc)
    return o


def knob_at(loc, r=0.022, mat='brass', kind=None):
    kind = kind or STYLE['leg']
    if kind in ('block',):
        return rbox('kn', (r * 1.8, r * 1.2, r * 1.8), loc, mat, bev=r * 0.3, seg=2, uv=None)
    return B.uvsphere('kn', r, loc, 12, 8, mat)


def scallop(name, R, depth, mat, seg=96, ribs=11, th=0.05, sub=2, uv=0.8):
    outer = [(0.0, 0.0), (0.18 * R, 0.012 * depth, 'c'), (0.55 * R, 0.1 * depth), (0.85 * R, 0.5 * depth), (R, depth)]
    inner = [(R - th, depth), (0.85 * R - th, 0.5 * depth + th), (0.55 * R, 0.1 * depth + th), (0.0, th)]
    prof = B.smooth_profile([(p[0], p[1]) + ((p[2],) if len(p) > 2 else ()) for p in outer + inner], sub)

    def rbr(i, t, r, z):
        k = abs(math.sin(t * ribs / 2.0))
        return r * (1.0 - 0.045 * (r / R) * (1.0 - k ** 0.6)) if r > 0.2 * R else r
    o = B.lathe(name, prof, seg, mat, radial=rbr)
    B.uv_lathe(o, uv)
    return o


def crest_parts(W, y, z, mat='brass', mat2='pearl', scale=1.0, kind=None):
    """家具頂飾（立在 z 高度、前面 y 位置、寬 W）。"""
    kind = kind or STYLE['crest']
    parts = []
    if kind == 'none':
        return parts
    if kind == 'arch':          # 哥德尖拱山牆＋頂端尖飾
        w = W * 0.62
        ol = B.arch_outline(w, 0.0, 12, 0.0)
        o = B.extrude_outline('crest', ol, 0.07, mat, axis='Y')
        B.move(o, loc=(0, y, z), scale=(1, 1, scale))
        B.bevel(o, bv(0.012), 2)
        o2 = B.extrude_outline('crest2', [(x * 0.78, zz * 0.78 + 0.02) for x, zz in ol], 0.09, mat2, axis='Y')
        B.move(o2, loc=(0, y - 0.008, z), scale=(1, 1, scale))
        top = B.uvsphere('fin', 0.035, (0, y, z + w * 0.866 * scale + 0.04), 12, 8, mat)
        spike = cyl('sp', 0.012, 0.1, (0, y, z + w * 0.866 * scale + 0.06), mat, 8, r2=0.0, uv=None)
        parts += [o, o2, top, spike]
        for sx in (-1, 1):
            parts.append(cyl('pin', 0.022, 0.12, (sx * (W / 2 - 0.05), y, z), mat, 10, r2=0.0, uv=None))
    elif kind == 'gable':       # 木屋山牆
        o = B.extrude_outline('crest', [(-W / 2 - 0.04, 0.0), (W / 2 + 0.04, 0.0), (0.0, 0.34 * scale)], 0.5, mat, axis='Y')
        B.move(o, loc=(0, y + 0.1, z))
        B.bevel(o, bv(0.012), 2)
        trim = B.extrude_outline('crest2', [(-W / 2 + 0.06, 0.02), (W / 2 - 0.06, 0.02), (0.0, 0.27 * scale)], 0.04, mat2, axis='Y')
        B.move(trim, loc=(0, y - 0.2, z + 0.01))
        parts += [o, trim]
        parts.append(B.uvsphere('star', 0.03, (0, y - 0.2, z + 0.34 * scale + 0.03), 10, 8, 'emissive_warm'))
    elif kind == 'bow':         # 緞帶蝴蝶結＋糖霜波浪邊
        for sx in (-1, 1):
            parts.append(ell('lp', 0.1, (sx * 0.1, y, z + 0.09), (1.0, 0.45, 0.7), mat2))
            tl = rbox('tl', (0.05, 0.02, 0.2), (sx * 0.06, y, z + 0.02), mat2, bev=0.008, seg=1, uv=None)
            B.move(tl, rot_deg=(0, sx * 18, 0))
            parts.append(tl)
        parts.append(B.uvsphere('kn', 0.045, (0, y - 0.01, z + 0.09), 12, 8, mat2))
        for i in range(-4, 5):
            parts.append(B.uvsphere('sc', 0.05, (i * W * 0.108, y + 0.0, z + 0.0), 10, 8, mat))
    elif kind == 'ring':        # 懸浮的鉻環
        ring = B.lathe('rg', [(0.3, -0.012), (0.33, -0.012), (0.33, 0.012), (0.3, 0.012)], 48, mat, close=True)
        B.move(ring, loc=(0, y, z + 0.28), rot_deg=(90, 0, 0), scale=(min(1.2, W / 0.9), 1, 1))
        orb = B.uvsphere('orb', 0.07, (0, y, z + 0.28), 20, 14, mat2)
        parts += [ring, orb]
    return parts


# ───────────────────────── 大型家具 ─────────────────────────
def build_sofa():
    kind = STYLE['sofa']
    tl, tc = 'velvet_teal', 'velvet_coral'
    parts = []
    if kind == 'cloud':       # 雲朵沙發：全部圓潤的膠囊與球
        parts.append(rb('base', (1.95, 0.86, 0.3), (0, 0, 0.3), tl, bev=0.14, seg=4, uv=0.8))
        parts.append(rb('seat', (1.4, 0.74, 0.22), (0, -0.04, 0.5), tl, bev=0.1, seg=4, uv=0.8))
        parts.append(rb('back', (1.9, 0.34, 0.62), (0, 0.27, 0.62), tl, bev=0.16, seg=4, uv=0.8))
        for i, sx in enumerate((-0.62, 0, 0.62)):
            parts.append(ell('bump', 0.34, (sx, 0.27, 0.98), (1.0, 0.5, 0.55), tl, 20, 12))
        for sx in (-1, 1):
            parts.append(ell('arm', 0.26, (sx * 0.88, 0.0, 0.52), (0.56, 1.5, 1.0), tl, 20, 14))
        legs = [leg((sx, sy, 0.0), 0.17, 0.03, 'chrome', 'rod') for sx in (-0.82, 0.82) for sy in (-0.3, 0.3)]
        pils = [rb('pil', (0.4, 0.14, 0.36), (-0.4, -0.2, 0.74), tc, bev=0.14, seg=4, uv=0.5), rb('pil2', (0.36, 0.13, 0.34), (0.5, -0.18, 0.72), 'pearl_blue', bev=0.14, seg=4, uv=None)]
        B.move(pils[0], rot_deg=(-12, 0, 8)); B.move(pils[1], rot_deg=(-10, 0, -10))
        return [mk(parts + legs + pils, 'SM_Sofa', angle=50)] + sockets(sit=(0, -0.05, 0.6)), dict(max_tris=9000, closed=False, view=(1.0, -1.35, 0.7))
    parts.append(rb('base', (1.95, 0.84, 0.26), (0, 0, 0.3), 'oak_bleach' if kind == 'chalet' else tl, bev=0.05, seg=3, uv=0.8))
    parts.append(rb('seat', (1.34, 0.72, 0.17), (0, -0.04, 0.505), tl, bev=0.06, seg=3, uv=0.8))
    if kind == 'chalet':      # 木框絨布沙發：粗木扶手、釦飾椅背
        parts.append(rb('back', (1.95, 0.22, 0.62), (0, 0.31, 0.73), tl, bev=0.08, seg=3, uv=0.8))
        parts.append(rb('rail', (1.95, 0.2, 0.07), (0, 0.31, 1.08), 'oak_bleach', bev=0.02, seg=2, uv=0.8))
        for sx in (-1, 1):
            parts.append(rb('arm', (0.3, 0.86, 0.5), (sx * 0.83, 0, 0.5), 'oak_bleach', bev=0.03, seg=2, uv=0.8))
            parts.append(rb('acush', (0.24, 0.7, 0.07), (sx * 0.83, -0.02, 0.77), tl, bev=0.03, seg=3, uv=0.8))
        for i in range(-3, 4):
            for j in (0.62, 0.86):
                parts.append(B.uvsphere('bt', 0.016, (i * 0.22, 0.195, j), 8, 6, 'brass'))
    elif kind == 'quilt':     # 菱格軟包沙發：直條溝紋椅背
        for i in range(-5, 6):
            parts.append(rb('rib', (0.16, 0.2, 0.62), (i * 0.165, 0.3, 0.72), tl, bev=0.045, seg=3, uv=0.8))
        parts.append(rb('top', (1.95, 0.2, 0.06), (0, 0.3, 1.04), 'oak_bleach', bev=0.02, seg=2, uv=0.8))
        for sx in (-1, 1):
            parts.append(rb('arm', (0.28, 0.84, 0.46), (sx * 0.83, 0, 0.5), tl, bev=0.1, seg=3, uv=0.8))
            parts.append(rb('cap', (0.28, 0.84, 0.04), (sx * 0.83, 0, 0.745), 'pearl', bev=0.02, seg=2, uv=None))
    else:                     # chester：切斯特菲爾德式——捲筒扶手、尖拱椅背、鈕釦
        ol = B.arch_outline(1.5, 0.12, 12, 0.0)
        bk = B.extrude_outline('back', [(x, zz * 0.62 + 0.5) for x, zz in ol], 0.2, tl, axis='Y')
        B.move(bk, loc=(0, 0.3, 0.0))
        B.uv_box(bk, 0.8)
        B.bevel(bk, bv(0.05), 3)
        parts.append(bk)
        parts.append(rb('backw', (1.95, 0.2, 0.46), (0, 0.3, 0.73), tl, bev=0.05, seg=3, uv=0.8))
        for sx in (-1, 1):
            roll = cyl('roll', 0.15, 0.84, (0, 0, 0), tl, 24, uv=0.6)
            B.move(roll, loc=(sx * 0.83, 0.0, 0.66), rot_deg=(90, 0, 0))
            blk = rb('blk', (0.3, 0.84, 0.4), (sx * 0.83, 0, 0.45), tl, bev=0.05, seg=3, uv=0.8)
            parts += [roll, blk]
            for yy in (-0.43, 0.43):
                cap = cyl('cp', 0.15, 0.03, (0, 0, 0), 'brass', 24, uv=None)
                B.move(cap, loc=(sx * 0.83, yy, 0.66), rot_deg=(90, 0, 0))
                parts.append(cap)
        for i in range(-3, 4):
            for j in (0.62, 0.84):
                parts.append(B.uvsphere('bt', 0.017, (i * 0.2, 0.195, j + (0.1 if abs(i) == 3 else 0)), 8, 6, 'brass'))
    lk = 'claw' if kind == 'chester' else 'block' if kind == 'chalet' else 'ball'
    legs = [leg((sx, sy, 0.0), 0.17, 0.034, 'brass' if kind != 'chalet' else 'darkWood_teak', lk) for sx in (-0.85, 0.85) for sy in (-0.32, 0.32)]
    p1 = rb('pil', (0.4, 0.14, 0.36), (-0.42, -0.2, 0.74), 'velvet_coral', bev=0.06, seg=3, uv=0.5)
    B.move(p1, rot_deg=(-12, 0, 8))
    p2 = rb('pil2', (0.36, 0.13, 0.34), (0.5, -0.18, 0.72), 'pearl_blue', bev=0.06, seg=3, uv=None)
    B.move(p2, rot_deg=(-10, 0, -10))
    return [mk(parts + legs + [p1, p2], 'SM_Sofa', angle=44)] + sockets(sit=(0, -0.05, 0.6)), dict(max_tris=12000, closed=False, view=(1.0, -1.35, 0.7))


def build_coffee_table():
    kind = STYLE['leg']
    top = cyl('top', 0.56, 0.035, (0, 0, 0.405), 'frostedGlass_teal', 48, uv=None, bev=bv(0.008))
    rim = B.lathe('rim', [(0.555, 0.405), (0.575, 0.41), (0.58, 0.425), (0.575, 0.44), (0.555, 0.44), (0.55, 0.42)], 56, 'brass', close=True)
    ped = lat('ped', [(0.0, 0.0), (0.34, 0.0, 'c'), (0.34, 0.03), (0.3, 0.06, 'c'), (0.12, 0.11), (0.075, 0.2), (0.09, 0.32), (0.16, 0.395), (0.0, 0.405)], 'ceramic_pearl', seg=48,
              radial=lambda i, t, r, z: r * (1 + 0.05 * abs(math.sin(t * 6))) if z < 0.12 else r)
    ring = B.lathe('ring', [(0.337, 0.03), (0.342, 0.03), (0.342, 0.036), (0.337, 0.036)], 48, 'brass', close=False)
    parts = [top, rim, ped, ring]
    if kind in ('rod', 'claw', 'block'):     # 換成三隻腳的小圓桌
        parts = [top, rim]
        for k in range(3):
            a = TAU * k / 3 + 0.5
            parts.append(leg((math.cos(a) * 0.38, math.sin(a) * 0.38, 0.0), 0.405, 0.04, 'brass', kind))
        parts.append(B.lathe('rg2', [(0.34, 0.12), (0.37, 0.12), (0.37, 0.135), (0.34, 0.135)], 48, 'brass', close=True))
    t = mk(parts, 'SM_CoffeeTable', angle=35)
    return [t] + sockets(top=(0, 0, 0.44)), dict(max_tris=7000, closed=False)


def build_desk():
    top = rb('top', (1.62, 0.78, 0.05), (0, 0, 0.735), 'oak_bleach', bev=0.016, uv=0.9)
    ped = rb('ped', (0.5, 0.72, 0.7), (-0.54, 0, 0.35), 'oak_bleach', bev=0.012, uv=0.9)
    parts = [top, ped]
    for i, z in enumerate((0.58, 0.38, 0.18)):
        d = rb('dr', (0.44, 0.02, 0.17), (-0.54, -0.368, z), 'ceramic_pearl', bev=0.01, uv=None)
        parts += [d, knob_at((-0.54, -0.39, z))]
    for sy in (-0.3, 0.3):
        parts.append(leg((0.68, sy, 0.0), 0.7, 0.04, 'brass'))
    mbase = B.cylinder('mb', 0.1, 0.012, (0.1, 0.1, 0.76), 24, 'ceramic_pearl')
    mneck = B.cylinder('mn', 0.018, 0.2, (0.1, 0.1, 0.76), 12, 'chrome')
    body = rb('mon', (0.66, 0.04, 0.42), (0.1, 0.1, 1.09), 'ceramic_pearl', bev=0.016, uv=None)
    screen = B.box('SM_DeskPc_screen', (0.6, 0.004, 0.36), (0.1, 0.075, 1.09), 'canvas_screen')
    B.uv_fit(screen, axis='Y')
    kb = rb('kb', (0.36, 0.12, 0.014), (0.1, -0.12, 0.767), 'ceramic_pearl', bev=0.005, uv=None)
    keys = rb('keys', (0.33, 0.09, 0.006), (0.1, -0.12, 0.775), 'pearl_blue', bev=0.002, seg=1, uv=None)
    ms = ell('ms', 0.032, (0.42, -0.12, 0.77), (0.8, 1.2, 0.5), 'pearl', 12, 8)
    lamp_base = cyl('lb', 0.07, 0.02, (-0.6, 0.22, 0.76), 'brass', 20, uv=None)
    lamp_arm = tube('la', [(-0.6, 0.22, 0.78), (-0.6, 0.2, 1.05), (-0.5, 0.12, 1.2)], 0.012, 'brass', res=8)
    lamp_head = lat('lh', [(0.0, 0.0), (0.05, 0.0), (0.08, 0.06), (0.0, 0.07)], 'emissive_warm', seg=20, uv=None, sub=0)
    B.move(lamp_head, loc=(-0.5, 0.12, 1.14), rot_deg=(20, 0, 0))
    # 第四輪：桌上的小東西——馬克杯、一疊紙、筆筒
    mug = lat('mug', [(0.0, 0.0), (0.04, 0.0), (0.042, 0.01), (0.042, 0.1), (0.036, 0.1), (0.036, 0.012), (0.0, 0.012)], 'ceramic_pearl', seg=16, uv=None, sub=0)
    B.move(mug, loc=(0.58, 0.18, 0.76))
    mh = tube('mh', [(0.62, 0.18, 0.835), (0.66, 0.18, 0.815), (0.66, 0.18, 0.785), (0.62, 0.18, 0.77)], 0.008, 'ceramic_pearl', res=3, bres=1, kind='POLY')
    papers = []
    for k in range(3):
        pp = rb('pp', (0.22, 0.3, 0.006), (0, 0, 0), 'pearl', bev=0, uv=None)
        B.move(pp, rot_deg=(0, 0, -8 + k * 7), loc=(-0.25, 0.05, 0.763 + k * 0.007))
        papers.append(pp)
    cup = lat('pcup', [(0.0, 0.0), (0.035, 0.0), (0.035, 0.11), (0.03, 0.11), (0.03, 0.01), (0.0, 0.01)], 'brass', seg=12, uv=None, sub=0)
    B.move(cup, loc=(-0.72, -0.2, 0.76))
    pens = [tube('pen', [(-0.72 + dx, -0.2 + dy, 0.78), (-0.72 + dx * 2.2, -0.2 + dy * 2.2, 0.93)], 0.005, m, res=2, bres=1, kind='POLY') for dx, dy, m in ((0.01, 0.0, 'plastic_coral'), (-0.008, 0.01, 'pearl_blue'), (0.0, -0.012, 'brass'))]
    desk = mk(parts + [mbase, mneck, body, kb, keys, ms, lamp_base, lamp_arm, lamp_head, mug, mh, cup] + papers + pens, 'SM_DeskPc', angle=38)
    return [desk, screen] + sockets(seat=(0.1, -0.7, 0), screen=(0.1, 0.05, 1.09)), dict(max_tris=9000, closed=False, view=(1.0, -1.3, 0.7))


def build_chair():
    kind = STYLE['chair']
    seat = lat('seat', [(0.0, 0.0), (0.25, 0.0, 'c'), (0.27, 0.025), (0.25, 0.07, 'c'), (0.0, 0.075)], 'velvet_coral', seg=36, uv=0.5, sub=2)
    B.move(seat, loc=(0, 0, 0.44))
    post = cyl('post', 0.03, 0.4, (0, 0, 0.06), 'chrome', 14, uv=None)
    star = []
    for k in range(5):
        a = TAU * k / 5
        arm = rb('sa', (0.3, 0.04, 0.03), (0.15, 0, 0.07), 'brass', bev=0.01, uv=None)
        arm.rotation_euler = (0, 0, a)
        wh = B.uvsphere('wh', 0.032, (math.cos(a) * 0.3, math.sin(a) * 0.3, 0.032), 10, 8, 'chrome')
        star += [arm, wh]
    back = []
    if kind == 'arch':
        ol = B.arch_outline(0.44, 0.1, 12, 0.0)
        b = B.extrude_outline('bk', ol, 0.05, 'velvet_coral', axis='Y')
        B.move(b, loc=(0, 0.24, 0.56))
        B.uv_box(b, 0.5)
        B.bevel(b, bv(0.016), 3)
        fr = B.extrude_outline('bk2', [(x * 1.12, zz * 1.1 - 0.03) for x, zz in ol], 0.03, 'brass', axis='Y')
        B.move(fr, loc=(0, 0.27, 0.56))
        back = [b, fr]
    elif kind == 'round':
        b = cyl('bk', 0.26, 0.07, (0, 0, 0), 'velvet_coral', 36, uv=0.5, bev=bv(0.03))
        B.move(b, loc=(0, 0.24, 0.84), rot_deg=(90, 0, 0))
        rg = B.lathe('rg', [(0.255, -0.04), (0.285, -0.04), (0.285, 0.04), (0.255, 0.04)], 36, 'brass', close=True)
        B.move(rg, loc=(0, 0.24, 0.84), rot_deg=(90, 0, 0))
        nk = rb('nk', (0.05, 0.04, 0.3), (0, 0.22, 0.6), 'brass', bev=0.01, uv=None)
        back = [b, rg, nk]
    elif kind == 'slats':
        for sx in (-0.19, 0.19):
            back.append(rb('st', (0.04, 0.04, 0.55), (sx, 0.23, 0.76), 'darkWood_teak', bev=0.01, uv=0.5))
        for i in range(4):
            back.append(rb('sl', (0.4, 0.03, 0.06), (0, 0.23, 0.6 + i * 0.12), 'darkWood_teak', bev=0.01, uv=0.5))
    else:
        rg = B.lathe('rg', [(0.22, -0.02), (0.26, -0.02), (0.26, 0.02), (0.22, 0.02)], 40, 'chrome', close=True)
        B.move(rg, loc=(0, 0.24, 0.86), rot_deg=(90, 0, 0))
        orb = B.uvsphere('ob', 0.05, (0, 0.24, 0.86), 16, 10, 'pearl')
        nk = rb('nk', (0.03, 0.03, 0.3), (0, 0.24, 0.6), 'chrome', bev=0.008, uv=None)
        back = [rg, orb, nk]
    ch = mk([seat, post] + back + star, 'SM_Chair', angle=40)
    return [ch] + sockets(seat=(0, 0, 0.52)), dict(max_tris=7000, closed=False)


def build_wardrobe():
    W, D, H = 1.56, 0.62, 2.26
    car = rb('car', (W, D, H), (0, 0, H / 2 + 0.1), 'oak_bleach', bev=0, uv=0.9)
    cut = B.box('cut_in', (W - 0.1, D - 0.07, H - 0.12), (0, -0.04, H / 2 + 0.1), 'oak_bleach')
    B.boolean(car, cut, transfer_materials=False)
    B.apply(car)
    B.remove(cut)
    B.uv_box(car, 0.9)
    B.bevel(car, bv(0.014), 2)
    back = rb('back', (W - 0.1, 0.012, H - 0.12), (0, D / 2 - 0.045, H / 2 + 0.1), 'velvet_teal', bev=0, uv=0.5)
    rail = B.cylinder('rail', 0.013, W - 0.1, (0, 0, 0), 12, 'brass')
    B.move(rail, loc=(0, 0.0, H - 0.2), rot_deg=(0, 90, 0))
    shelf = rb('shelf', (W - 0.1, D - 0.12, 0.025), (0, 0.0, H - 0.5), 'oak_bleach', bev=0.006, uv=0.9)
    cornice = rb('cor', (W + 0.08, D + 0.06, 0.07), (0, 0, H + 0.1 + 0.02), 'oak_bleach', bev=0.016, uv=0.9)
    plinth = rb('pl', (W + 0.04, D + 0.04, 0.1), (0, 0, 0.05), 'oak_bleach', bev=0.012, uv=0.9)
    crest = crest_parts(W, -D / 2 + 0.03, H + 0.14, 'brass', 'pearl', 1.0)
    body = mk([car, back, rail, shelf, cornice, plinth] + crest, 'SM_Wardrobe', angle=38)
    objs = [body]
    dw = W / 2 - 0.03
    for side, nm in ((-1, 'doorL'), (1, 'doorR')):
        fr = rb('fr', (dw, 0.036, H - 0.1), (side * (dw / 2 + 0.01), -D / 2 - 0.006, H / 2 + 0.1), 'oak_bleach', bev=0.012, uv=0.9)
        pn = rb('pn', (dw - 0.2, 0.012, H - 0.45), (side * (dw / 2 + 0.01), -D / 2 - 0.028, H / 2 + 0.1), 'ceramic_pearl', bev=0.01, uv=None)
        cr = lat('cr', [(0.0, 0.0), (0.13, 0.0), (0.15, 0.02), (0.0, 0.05)], 'pearl', seg=18, uv=None, sub=0)
        B.move(cr, loc=(side * (dw / 2 + 0.01), -D / 2 - 0.035, H / 2 + 0.55), rot_deg=(90, 0, 0))
        dp = [fr, pn, cr, B.uvsphere('kn', 0.026, (side * 0.08, -D / 2 - 0.05, H / 2 + 0.1), 12, 8, 'brass')]
        # 第四輪：鉸鏈、鎖孔片、門板的一圈壓線——近看才有做工
        for hz in (0.45, H - 0.25):
            dp.append(cyl('hg', 0.011, 0.1, (side * (W / 2 - 0.045), -D / 2 - 0.026, hz), 'brass', 8, uv=None))
        dp.append(rb('esc', (0.026, 0.006, 0.06), (side * 0.08, -D / 2 - 0.028, H / 2 + 0.01), 'brass', bev=0.003, uv=None))
        for (sx, sz, px, pz) in ((dw - 0.16, 0.012, 0, (H - 0.45) / 2 + 0.02), (dw - 0.16, 0.012, 0, -(H - 0.45) / 2 - 0.02), (0.012, H - 0.41, (dw - 0.16) / 2, 0), (0.012, H - 0.41, -(dw - 0.16) / 2, 0)):
            dp.append(rb('mold', (sx, 0.01, sz), (side * (dw / 2 + 0.01) + px, -D / 2 - 0.03, H / 2 + 0.1 + pz), 'brass', bev=0.002, uv=None))
        door = mk(dp, 'SM_Wardrobe_' + nm, angle=40)
        pivot(door, (side * (W / 2 - 0.045), -D / 2 - 0.006, 0))
        objs.append(door)
    hs = {'hanger%d' % i: (-0.6 + i * 0.24, 0.0, H - 0.22) for i in range(6)}
    objs += sockets(**hs)
    return objs, dict(max_tris=14000, closed=False, view=(1.0, -1.35, 0.6))


def build_cabinet():
    W, D, H = 1.1, 0.44, 2.0
    car = rb('car', (W, D, H), (0, 0, H / 2 + 0.08), 'oak_bleach', bev=0, uv=0.9)
    cut = B.box('cut_in', (W - 0.08, D - 0.05, H - 0.1), (0, -0.04, H / 2 + 0.08), 'oak_bleach')
    B.boolean(car, cut, transfer_materials=False)
    B.apply(car)
    B.remove(cut)
    B.uv_box(car, 0.9)
    B.bevel(car, bv(0.012), 2)
    back = rb('back', (W - 0.08, 0.01, H - 0.1), (0, D / 2 - 0.03, H / 2 + 0.08), 'pearl_blue', bev=0, uv=None)
    parts = [car, back]
    for z in (0.5, 0.95, 1.4, 1.85):
        parts.append(rb('sh', (W - 0.08, D - 0.09, 0.012), (0, -0.01, z), 'clearGlass', bev=0, uv=None))
    strip = rb('strip', (W - 0.14, 0.035, 0.014), (0, -D / 2 + 0.07, H + 0.02), 'emissive_aqua', bev=0, uv=None)
    plinth = rb('pl', (W + 0.04, D + 0.04, 0.08), (0, 0, 0.04), 'oak_bleach', bev=0.01, uv=0.9)
    crest = crest_parts(W, -D / 2 + 0.03, H + 0.1, 'brass', 'pearl', 0.8)
    body = mk(parts + [strip, plinth] + crest, 'SM_Cabinet', angle=40)
    fw = W - 0.06
    fr = [rb('f1', (0.04, 0.03, H - 0.08), (-fw / 2 + 0.02, 0, H / 2 + 0.08), 'oak_bleach', bev=0.006, uv=0.9),
          rb('f2', (0.04, 0.03, H - 0.08), (fw / 2 - 0.02, 0, H / 2 + 0.08), 'oak_bleach', bev=0.006, uv=0.9),
          rb('f3', (fw, 0.03, 0.04), (0, 0, 0.12), 'oak_bleach', bev=0.006, uv=0.9),
          rb('f4', (fw, 0.03, 0.04), (0, 0, H + 0.04), 'oak_bleach', bev=0.006, uv=0.9),
          rb('gl', (fw - 0.06, 0.008, H - 0.14), (0, 0, H / 2 + 0.08), 'clearGlass', bev=0, uv=None),
          knob_at((fw / 2 - 0.07, -0.035, H / 2 + 0.08))]
    for hz in (0.35, H - 0.2):   # 第四輪：鉸鏈
        fr.append(cyl('hg', 0.01, 0.09, (-fw / 2 + 0.004, -0.022, hz), 'brass', 8, uv=None))
    door = mk(fr, 'SM_Cabinet_door', angle=40)
    for v in door.data.vertices:
        v.co.y += -D / 2 - 0.012
    door.data.update()
    pivot(door, (-fw / 2, -D / 2 - 0.012, 0))
    return [body, door] + sockets(inside=(0, 0, 1.0)), dict(max_tris=10000, closed=False, view=(1.0, -1.35, 0.6))


def build_tv():
    W, D, H = 1.95, 0.5, 0.52
    body = rb('body', (W, D, H - 0.06), (0, 0, 0.06 + (H - 0.06) / 2), 'oak_bleach', bev=0.02, uv=0.9)
    top = rb('top', (W + 0.06, D + 0.04, 0.03), (0, 0, H + 0.015), 'ceramic_pearl', bev=0.01, uv=None)
    parts = [body, top]
    for sx in (-0.62, 0, 0.62):
        parts += [rb('fr', (0.56, 0.02, 0.36), (sx, -D / 2 - 0.004, 0.3), 'ceramic_pearl', bev=0.012, uv=None), knob_at((sx, -D / 2 - 0.02, 0.3), 0.02)]
    for sx in (-0.85, 0.85):
        parts.append(leg((sx, 0, 0.0), 0.08, 0.04, 'brass'))
    stand = rb('stand', (0.5, 0.2, 0.025), (0, 0.05, H + 0.04), 'chrome', bev=0.008, uv=None)
    neck = rb('neck', (0.08, 0.04, 0.2), (0, 0.1, H + 0.15), 'chrome', bev=0.008, uv=None)
    tvb = rb('tv', (1.32, 0.05, 0.78), (0, 0.1, H + 0.65), 'lacquer_navy', bev=0.02, uv=None)
    screen = B.box('SM_Tv_screen', (1.24, 0.004, 0.7), (0, 0.073, H + 0.65), 'canvas_screen')
    B.uv_fit(screen, axis='Y')
    tvm = mk(parts + [stand, neck, tvb], 'SM_Tv', angle=38)
    return [tvm, screen] + sockets(top=(0.7, 0, H + 0.03), left=(-0.7, 0, H + 0.03), screen=(0, 0.07, H + 0.65)), dict(max_tris=8000, closed=False, view=(1.0, -1.35, 0.55))


def build_vanity():
    top = rb('top', (1.12, 0.52, 0.04), (0, 0, 0.74), 'oak_bleach', bev=0.014, uv=0.9)
    parts = [top]
    for sx in (-0.5, 0.5):
        for sy in (-0.2, 0.2):
            parts.append(leg((sx, sy, 0.0), 0.72, 0.035, 'oak_bleach'))
    for sx in (-0.2, 0.2):
        parts += [rb('dr', (0.34, 0.45, 0.14), (sx, 0, 0.6), 'oak_bleach', bev=0.01, uv=0.9), rb('fc', (0.32, 0.02, 0.12), (sx, -0.235, 0.6), 'ceramic_pearl', bev=0.008, uv=None), knob_at((sx, -0.255, 0.6))]
    ring = B.lathe('ring', [(0.34, -0.02), (0.4, -0.02), (0.42, 0.0), (0.42, 0.03), (0.4, 0.05), (0.34, 0.05), (0.33, 0.015)], 56, 'brass', close=True)
    B.move(ring, loc=(0, 0.1, 1.28), rot_deg=(90, 0, 0))
    mir = B.cylinder('SM_Vanity_mirror', 0.345, 0.012, (0, 0, 0), 56, 'chrome')
    B.move(mir, loc=(0, 0.1, 1.28), rot_deg=(90, 0, 0))
    bulbs = [B.uvsphere('bu', 0.024, (math.cos(TAU * (k + 0.5) / 10) * 0.37, 0.07, 1.28 + math.sin(TAU * (k + 0.5) / 10) * 0.37), 10, 8, 'emissive_warm') for k in range(10)]
    arm = rb('arm', (0.06, 0.05, 0.16), (0, 0.18, 0.82), 'brass', bev=0.01, uv=None)
    body = mk(parts + [ring, arm] + bulbs, 'SM_Vanity', angle=38)
    mir_o = mk([mir], 'SM_Vanity_mirror', angle=60)
    return [body, mir_o] + sockets(mirror=(0, 0.06, 1.28)), dict(max_tris=10000, closed=False, view=(1.0, -1.35, 0.7))


def build_stool():
    seat = lat('seat', [(0.0, 0.0), (0.2, 0.0, 'c'), (0.22, 0.02), (0.2, 0.065, 'c'), (0.0, 0.07)], 'velvet_teal', seg=36, uv=0.5, sub=2)
    B.move(seat, loc=(0, 0, 0.4))
    lg = []
    for k in range(3):
        a = TAU * k / 3 + 0.4
        lg.append(tube('lg', [(math.cos(a) * 0.13, math.sin(a) * 0.13, 0.4), (math.cos(a) * 0.19, math.sin(a) * 0.19, 0.2), (math.cos(a) * 0.23, math.sin(a) * 0.23, 0.0)], 0.018, 'brass', res=6, radii=[1, 1, 0.8]))
    ring = B.lathe('rg', [(0.17, 0.2), (0.185, 0.2), (0.185, 0.212), (0.17, 0.212)], 36, 'brass', close=False)
    return [mk([seat, ring] + lg, 'SM_Stool', angle=40)], dict(max_tris=3000, closed=False)


def build_kitchen():
    W, D = 2.3, 0.66
    low = rb('low', (W, D, 0.84), (0, 0, 0.5), 'oak_bleach', bev=0.012, uv=0.9)
    plin = rb('plin', (W - 0.1, D - 0.1, 0.08), (0, 0, 0.04), 'darkWood_teak', bev=0.01, uv=0.9)
    cnt = rb('cnt', (W + 0.04, D + 0.04, 0.05), (0, 0, 0.945), 'marble_white', bev=0.012, uv=0.8)
    sink = B.box('cut_sink', (0.5, 0.36, 0.2), (-0.62, -0.02, 0.97), 'marble_white')
    B.boolean(cnt, sink, transfer_materials=False)
    B.apply(cnt)
    B.remove(sink)
    B.uv_box(cnt, 0.8)
    basin = rb('basin', (0.52, 0.38, 0.012), (-0.62, -0.02, 0.88), 'chrome', bev=0.004, seg=1, uv=None)
    parts = [low, plin, cnt, basin]
    for i, sx in enumerate((-0.76, -0.25, 0.26, 0.77)):
        parts += [rb('dr', (0.46, 0.02, 0.72), (sx, -D / 2 - 0.004, 0.5), 'ceramic_pearl', bev=0.012, uv=None), knob_at((sx + (0.18 if i % 2 == 0 else -0.18), -D / 2 - 0.022, 0.62), 0.02)]
    fau = tube('fau', [(-0.62, 0.2, 0.97), (-0.62, 0.2, 1.22), (-0.62, 0.05, 1.28), (-0.62, -0.05, 1.18)], 0.016, 'chrome', res=8)
    for sx in (0.55, 1.0):
        b = lat('bu', [(0.03, 0.0), (0.09, 0.0), (0.1, 0.012), (0.03, 0.015)], 'iron', seg=24, uv=None, sub=0)
        b.location = (sx - 0.1, -0.02, 0.972)
        B.apply_transform(b)
        parts.append(b)
    pot = lat('pot', [(0.0, 0.0), (0.12, 0.0), (0.135, 0.02), (0.135, 0.16), (0.14, 0.17), (0.125, 0.17), (0.125, 0.04), (0.0, 0.03)], 'copper', seg=32, uv=None, sub=0)
    B.move(pot, loc=(0.45, -0.02, 0.972))
    lid = lat('lid', [(0.0, 0.17), (0.12, 0.17), (0.14, 0.18), (0.0, 0.22)], 'copper', seg=32, uv=None, sub=0)
    B.move(lid, loc=(0.45, -0.02, 0.972))
    splash = rb('sp', (W, 0.05, 0.3), (0, D / 2 + 0.02, 1.12), 'ceramic_pearl', bev=0.012, uv=None)
    kit = mk(parts + [fau, pot, splash], 'SM_Kitchen', angle=38)
    lidm = mk([lid], 'SM_Kitchen_lid', angle=40)
    pivot(lidm, (0.45, -0.02, 1.14))
    return [kit, lidm] + sockets(steam=(0.45, -0.02, 1.2), board=(0.0, -0.02, 0.97), sink=(-0.62, 0.0, 0.9)), dict(max_tris=13000, closed=False, view=(1.0, -1.4, 0.7))


# ───────────────────────── 小物與功能家具 ─────────────────────────
def knob(name, r, h, loc, mat='brass', seg=24, ridges=0):
    prof = [(0.0, 0.0), (r, 0.0), (r * 1.03, h * 0.2), (r * 0.92, h * 0.85), (r * 0.8, h), (0.0, h)]
    rad = (lambda i, t, rr, z: rr * (1 + 0.04 * math.cos(t * ridges))) if ridges else None
    o = B.lathe(name, prof, seg, mat, radial=rad)
    B.move(o, loc=loc, rot_deg=(90, 0, 0))
    return o


def build_phone():
    body = rbox('body', (0.078, 0.0095, 0.158), (0, 0, 0.1), 'chrome', bev=0.0075, seg=3, uv=None)
    back = rbox('back', (0.072, 0.002, 0.15), (0, 0.0055, 0.1), 'pearl_blue', bev=0.004, seg=2, uv=None)
    cam = B.cylinder('cam', 0.013, 0.004, (0, 0, 0), 20, 'lacquer_navy')
    B.move(cam, loc=(-0.02, 0.0085, 0.16), rot_deg=(90, 0, 0))
    cam2 = B.cylinder('cam2', 0.013, 0.004, (0, 0, 0), 20, 'lacquer_navy')
    B.move(cam2, loc=(-0.02, 0.0085, 0.13), rot_deg=(90, 0, 0))
    screen = B.box('SM_Phone_screen', (0.068, 0.0016, 0.148), (0, -0.0049, 0.1), 'canvas_screen')
    B.uv_fit(screen, axis='Y')
    pad = lat('pad', [(0.0, 0.0), (0.095, 0.0, 'c'), (0.1, 0.012), (0.09, 0.02, 'c'), (0.0, 0.022)], 'ceramic_pearl', seg=40, uv=None, sub=2)
    stand = rbox('stand', (0.07, 0.02, 0.05), (0, 0.03, 0.045), 'brass', bev=0.006, seg=2, uv=None)
    B.move(stand, rot_deg=(-14, 0, 0))
    ph = mk([body, back, cam, cam2, pad, stand], 'SM_Phone', angle=40)
    return [ph, screen] + sockets(screen=(0, -0.006, 0.1)), dict(max_tris=5000, closed=False, view=(0.8, -1.4, 0.5))


def build_diary():
    W, D = 0.15, 0.21
    cv = 'leather_navy'
    back = rbox('back', (W, D, 0.006), (0, 0, 0.003), cv, bev=0.003, seg=2, uv=0.4)
    spine = rbox('spine', (0.012, D, 0.04), (-W / 2 + 0.002, 0, 0.02), cv, bev=0.005, seg=2, uv=0.4)
    pages = rbox('pages', (W - 0.014, D - 0.012, 0.028), (0.004, 0, 0.02), 'paper', bev=0.002, seg=1, uv=0.3)
    ribbon = rbox('rib', (0.008, 0.07, 0.002), (0.02, -D / 2 - 0.03, 0.006), 'felt_coral', bev=0, uv=None)
    base = mk([back, spine, pages, ribbon], 'SM_Diary', angle=40)
    cov = rbox('cov', (W - 0.004, D, 0.006), (0.0, 0, 0.0), cv, bev=0.003, seg=2, uv=0.4)
    inl = lat('inl', [(0.0, 0.0), (0.03, 0.0), (0.032, 0.002), (0.03, 0.004), (0.0, 0.004)], 'pearl', seg=32, uv=None, sub=0)
    B.move(inl, loc=(0.002, 0.01, 0.003))
    star = B.extrude_outline('star', [(math.cos(TAU * i / 10 + math.pi / 2) * (0.014 if i % 2 == 0 else 0.0065) + 0.002, math.sin(TAU * i / 10 + math.pi / 2) * (0.014 if i % 2 == 0 else 0.0065) + 0.01) for i in range(10)], 0.002, 'gold', axis='Z')
    B.move(star, loc=(0, 0, 0.0055))
    corners = [rbox('cn', (0.018, 0.018, 0.0075), (sx * (W / 2 - 0.007), sy * (D / 2 - 0.007), 0.0), 'brass', bev=0.002, seg=1, uv=None) for sx in (-1, 1) for sy in (-1, 1)]
    for o in [cov, inl, star] + corners:
        for v in o.data.vertices:
            v.co.z += 0.036
        o.data.update()
    cover = mk([cov, inl, star] + corners, 'SM_Diary_cover', angle=40)
    pivot(cover, (-W / 2 + 0.002, 0, 0.036))
    return [base, cover], dict(max_tris=4000, closed=False, view=(0.8, -1.4, 0.7))


def build_radio():
    W, D, H = 0.46, 0.2, 0.28
    body = rb('body', (W, D, H), (0, 0, H / 2 + 0.02), 'oak_bleach', bev=0.034, seg=3, uv=0.5)
    face = rb('face', (W - 0.04, 0.01, H - 0.04), (0, -D / 2 - 0.0, H / 2 + 0.02), 'ceramic_pearl', bev=0.02, seg=2, uv=None)
    parts = [body, face]
    for k, r in enumerate((0.1, 0.082, 0.064, 0.046, 0.028)):
        ring = B.lathe('gr', [(r - 0.006, 0.0), (r, 0.0), (r, 0.006), (r - 0.006, 0.006)], 36, 'brass' if k % 2 == 0 else 'pearl_blue', close=True)
        B.move(ring, loc=(-0.12, -D / 2 - 0.004, H / 2 + 0.02), rot_deg=(90, 0, 0))
        parts.append(ring)
    dial = B.box('SM_Radio_dial', (0.15, 0.003, 0.06), (0.1, -D / 2 - 0.0065, H / 2 + 0.1), 'canvas_dial')
    B.uv_fit(dial, axis='Y')
    frame = rb('fr', (0.17, 0.008, 0.08), (0.1, -D / 2 - 0.003, H / 2 + 0.1), 'brass', bev=0.004, seg=1, uv=None)
    handle = tube('hd', [(-0.16, 0, H + 0.03), (-0.16, 0, H + 0.1), (0.16, 0, H + 0.1), (0.16, 0, H + 0.03)], 0.007, 'brass', res=8)
    ant = tube('ant', [(0.2, 0.07, H + 0.02), (0.26, 0.1, H + 0.3)], 0.004, 'chrome', kind='POLY')
    ant_t = B.uvsphere('at', 0.01, (0.26, 0.1, H + 0.3), 10, 8, 'brass')
    feet = [cyl('ft', 0.016, 0.02, (sx * 0.19, sy * 0.07, 0.0), 'brass', 12, r2=0.01, uv=None) for sx in (-1, 1) for sy in (-1, 1)]
    r = mk(parts + [frame, handle, ant, ant_t] + feet, 'SM_Radio', angle=40)
    k1 = knob('SM_Radio_knob1', 0.026, 0.02, (0.06, -D / 2 - 0.012, H / 2 - 0.04), ridges=14)
    k2 = knob('SM_Radio_knob2', 0.026, 0.02, (0.14, -D / 2 - 0.012, H / 2 - 0.04), ridges=14)
    k1m = mk([k1], 'SM_Radio_knob1', angle=40)
    k2m = mk([k2], 'SM_Radio_knob2', angle=40)
    pivot(k1m, (0.06, -D / 2 - 0.012, H / 2 - 0.04))
    pivot(k2m, (0.14, -D / 2 - 0.012, H / 2 - 0.04))
    return [r, dial, k1m, k2m] + sockets(speaker=(-0.12, -D / 2 - 0.01, H / 2 + 0.02)), dict(max_tris=6000, closed=False, view=(0.8, -1.4, 0.5))


def build_wallet():
    W, D = 0.2, 0.11
    body = rbox('body', (W, D, 0.03), (0, 0, 0.015), 'leather_coral', bev=0.008, seg=3, uv=0.3)
    stitch = rbox('st', (W - 0.02, D - 0.02, 0.0015), (0, 0, 0.0305), 'ceramic_sand', bev=0, uv=None)
    coins = [cyl('co', 0.016, 0.003, (-0.045 + (k % 3) * 0.01, -0.01 + (k // 3) * 0.015, 0.03 + 0.003 * (k % 3)), 'gold', 20, uv=None) for k in range(5)]
    base = mk([body, stitch] + coins, 'SM_Wallet', angle=40)
    flap = rbox('flap', (W, D * 0.7, 0.012), (0, -D * 0.35 + 0.0, 0.0), 'leather_coral', bev=0.005, seg=2, uv=0.3)
    clasp = cyl('clasp', 0.012, 0.006, (0, -D * 0.63, 0.005), 'brass', 20, uv=None)
    pr = B.uvsphere('pr', 0.009, (0, -D * 0.63, 0.012), 12, 8, 'pearl')
    for o in (flap, clasp, pr):
        for v in o.data.vertices:
            v.co.z += 0.036
            v.co.y += D / 2
        o.data.update()
    fl = mk([flap, clasp, pr], 'SM_Wallet_flap', angle=40)
    pivot(fl, (0, D / 2, 0.036))
    return [base, fl], dict(max_tris=3500, closed=False, view=(0.8, -1.4, 0.7))


def build_camera():
    body = rbox('body', (0.11, 0.034, 0.066), (0, 0, 0.044), 'silver', bev=0.006, seg=3, uv=None)
    top = rbox('top', (0.11, 0.034, 0.018), (0, 0, 0.083), 'ceramic_pearl', bev=0.005, seg=2, uv=None)
    flash = rbox('fl', (0.026, 0.004, 0.014), (0.036, -0.0175, 0.07), 'pearl', bev=0.002, seg=1, uv=None)
    shut = cyl('sh', 0.009, 0.007, (0.03, 0.0, 0.092), 'brass', 14, uv=None)
    grip = rbox('gr', (0.022, 0.006, 0.05), (-0.044, -0.018, 0.044), 'lacquer_navy', bev=0.002, seg=1, uv=None)
    scr = rbox('scr', (0.056, 0.002, 0.038), (0.0, 0.017, 0.044), 'lacquer_navy', bev=0.002, seg=1, uv=None)
    strap = tube('strap', [(-0.05, 0.0, 0.07), (-0.08, -0.01, 0.0), (-0.03, -0.03, 0.0)], 0.003, 'felt_coral', res=8)
    stand = rbox('stand', (0.12, 0.04, 0.004), (0, 0, 0.002), 'silver', bev=0.001, seg=1, uv=None)
    cm = mk([body, top, flash, shut, grip, scr, strap, stand], 'SM_Camera', angle=40)
    lens = lat('lens', [(0.0, 0.0), (0.027, 0.0, 'c'), (0.027, 0.01), (0.023, 0.012, 'c'), (0.023, 0.026), (0.019, 0.028, 'c'), (0.019, 0.03), (0.0, 0.03)], 'chrome', seg=36, uv=None, sub=0)
    glass = B.lathe('lg', [(0.0, 0.031), (0.0165, 0.031), (0.0165, 0.0285), (0.0, 0.024)], 28, 'opticalGlass', close=False)
    ring = B.lathe('lr', [(0.021, 0.0), (0.0275, 0.0), (0.0275, 0.004), (0.021, 0.004)], 36, 'brass', close=True)
    ring.location.z = 0.012
    B.apply_transform(ring)
    for o in (lens, glass, ring):
        B.move(o, loc=(-0.0, -0.017, 0.044), rot_deg=(90, 0, 0))
    lm = mk([lens, glass, ring], 'SM_Camera_lens', angle=40)
    pivot(lm, (0, -0.017, 0.044))
    return [cm, lm] + sockets(lens=(0, -0.05, 0.044)), dict(max_tris=5000, closed=False, view=(0.8, -1.4, 0.5))


def build_console():
    body = rbox('body', (0.17, 0.028, 0.1), (0, 0, 0.07), 'plastic_coral', bev=0.012, seg=3, uv=None)
    bezel = rbox('bz', (0.1, 0.004, 0.076), (0.0, -0.0145, 0.075), 'lacquer_navy', bev=0.003, seg=1, uv=None)
    screen = B.box('SM_Console_screen', (0.088, 0.002, 0.064), (0.0, -0.0168, 0.075), 'canvas_screen')
    B.uv_fit(screen, axis='Y')
    pad = rbox('pad', (0.02, 0.004, 0.006), (-0.065, -0.015, 0.075), 'ceramic_pearl', bev=0.001, seg=1, uv=None)
    pad2 = rbox('pad2', (0.006, 0.004, 0.02), (-0.065, -0.015, 0.075), 'ceramic_pearl', bev=0.001, seg=1, uv=None)
    btns = [cyl('b', 0.007, 0.004, (0, 0, 0), 'plastic_teal', 16, uv=None) for _ in range(2)]
    for b, (x, z) in zip(btns, ((0.067, 0.082), (0.077, 0.066))):
        B.move(b, loc=(x, -0.016, z), rot_deg=(90, 0, 0))
    slot = rbox('slot', (0.056, 0.014, 0.006), (0.0, 0.0, 0.122), 'lacquer_navy', bev=0.001, seg=1, uv=None)
    foot = rbox('ft', (0.1, 0.04, 0.012), (0, 0.0, 0.006), 'pearl', bev=0.004, seg=2, uv=None)
    con = mk([body, bezel, pad, pad2, slot, foot] + btns, 'SM_Console', angle=40)
    cart = rbox('cart', (0.05, 0.01, 0.056), (0, 0, 0.0), 'plastic_teal', bev=0.003, seg=2, uv=None)
    lab = B.box('lab', (0.034, 0.0016, 0.028), (0, -0.0056, 0.006), 'ceramic_sand')
    pin = rbox('pin', (0.036, 0.006, 0.004), (0, 0, -0.026), 'gold', bev=0, uv=None)
    ct = mk([cart, lab, pin], 'SM_Console_cart', angle=40)
    pivot(ct, (0, 0, 0.0))
    ct.location = (0, 0, 0.125)
    return [con, screen, ct] + sockets(slot=(0, 0, 0.124)), dict(max_tris=3500, closed=False, view=(0.8, -1.4, 0.6))


def build_easel():
    legs = []
    for sx in (-0.34, 0.34):
        legs.append(tube('lg', [(sx, -0.12, 0.0), (sx * 0.8, -0.02, 0.9), (sx * 0.6, 0.05, 1.7)], 0.02, 'oak_bleach', res=6, kind='POLY'))
    legs.append(tube('lb', [(0, 0.34, 0.0), (0, 0.18, 0.9), (0, 0.06, 1.72)], 0.02, 'oak_bleach', res=6, kind='POLY'))
    ledge = rb('led', (0.74, 0.1, 0.03), (0, -0.075, 0.5), 'oak_bleach', bev=0.008, uv=0.5)
    top = rb('top', (0.36, 0.05, 0.035), (0, 0.05, 1.7), 'oak_bleach', bev=0.008, uv=0.5)
    cross = rb('cr', (0.7, 0.04, 0.03), (0, -0.03, 1.15), 'oak_bleach', bev=0.008, uv=0.5)
    pal = B.lathe('pal', [(0.0, 0.0), (0.09, 0.0), (0.09, 0.006), (0.0, 0.006)], 28, 'oak_bleach', close=True)
    B.move(pal, loc=(0.2, -0.08, 0.53), scale=(1.2, 0.8, 1))
    dots = [B.uvsphere('dt', 0.011, (0.2 + dx, -0.08 + dy, 0.545), 8, 6, m) for dx, dy, m in ((-0.06, 0.0, 'plastic_coral'), (-0.02, -0.03, 'plastic_teal'), (0.03, -0.02, 'gold'), (0.06, 0.02, 'pearl_blue'))]
    ea = mk(legs + [ledge, top, cross, pal] + dots, 'SM_Easel', angle=40)
    cv = rbox('cv', (0.58, 0.022, 0.72), (0, 0, 0.0), 'ceramic_pearl', bev=0.004, seg=1, uv=None)
    face = B.box('SM_Easel_canvas', (0.54, 0.002, 0.68), (0, -0.0125, 0.0), 'canvas_art')
    B.uv_fit(face, axis='Y')
    cvm = mk([cv], 'SM_Easel_board', angle=40)
    for o in (cvm, face):
        for v in o.data.vertices:
            v.co.z += 0.5 + 0.015 + 0.36
            v.co.y += -0.02
        o.data.update()
    for o in (cvm, face):
        B.move(o, rot_deg=(-6, 0, 0))
        pivot(o, (0, -0.02, 0.515))
    return [ea, cvm, face] + sockets(canvas=(0, -0.04, 0.9)), dict(max_tris=6000, closed=False, view=(0.8, -1.4, 0.5))


def build_mailbox():
    post = cyl('post', 0.03, 1.0, (0, 0, 0.0), 'brass', 16, r2=0.022, uv=None)
    foot = lat('ft', [(0.0, 0.0), (0.16, 0.0, 'c'), (0.16, 0.03), (0.07, 0.07, 'c'), (0.0, 0.07)], 'brass', seg=32, uv=None, sub=1)
    body = lat('body', [(0.0, -0.22), (0.15, -0.22, 'c'), (0.17, -0.2), (0.17, 0.2), (0.15, 0.22, 'c'), (0.0, 0.22)], 'ceramic_teal', seg=36, uv=None, sub=1)
    B.move(body, loc=(0, 0, 1.18), rot_deg=(90, 0, 0))
    B.bisect(body, (0, 0, 1.18), (0, 0, -1))
    belly = rbox('belly', (0.34, 0.44, 0.1), (0, 0, 1.13), 'ceramic_teal', bev=0.03, seg=3, uv=None)
    slot = rbox('slot', (0.22, 0.01, 0.02), (0, -0.222, 1.3), 'lacquer_navy', bev=0.002, seg=1, uv=None)
    ring = B.lathe('rg', [(0.15, -0.205), (0.178, -0.205), (0.178, -0.19), (0.15, -0.19)], 36, 'brass', close=True)
    B.move(ring, loc=(0, 0, 1.18), rot_deg=(90, 0, 0))
    B.bisect(ring, (0, 0, 1.18), (0, 0, -1))
    mb = mk([post, foot, body, belly, slot, ring], 'SM_Mailbox', angle=40)
    fpole = rbox('fp', (0.012, 0.012, 0.16), (0, 0, 0.08), 'brass', bev=0.002, seg=1, uv=None)
    flag = rbox('flag', (0.12, 0.012, 0.075), (0.066, 0, 0.14), 'plastic_coral', bev=0.004, seg=2, uv=None)
    fg = mk([fpole, flag], 'SM_Mailbox_flag', angle=40)
    pivot(fg, (0.185, 0.0, 1.22))
    return [mb, fg] + sockets(slot=(0, -0.24, 1.3)), dict(max_tris=5000, closed=False, view=(0.8, -1.4, 0.6))


def build_toybox():
    kind = STYLE['toybox']
    W, D, H = 0.84, 0.52, 0.42
    if kind == 'chest':
        body = rb('body', (W, D, H), (0, 0, H / 2 + 0.04), 'ceramic_coral', bev=0.02, seg=3, uv=None)
    elif kind == 'cube':
        body = rb('body', (W, D, H), (0, 0, H / 2 + 0.04), 'ceramic_coral', bev=0.07, seg=4, uv=None)
    else:
        body = rb('body', (W, D, H), (0, 0, H / 2 + 0.04), 'ceramic_coral', bev=0.03, seg=3, uv=None)
    bands = [rb('bd', (0.06, D + 0.02, H + 0.01), (sx, 0, H / 2 + 0.04), 'brass', bev=0.006, seg=1, uv=None) for sx in ((-0.3, 0.3) if kind in ('chest', 'cube') else (0.0,))]
    if kind == 'gift':
        bands.append(rb('bd2', (W + 0.02, 0.06, H + 0.01), (0, 0, H / 2 + 0.04), 'brass', bev=0.006, seg=1, uv=None))
    ft = [leg((sx * 0.36, sy * 0.2, -0.0), 0.05, 0.035, 'brass', 'ball' if kind != 'gift' else 'block') for sx in (-1, 1) for sy in (-1, 1)] if kind != 'gift' else []
    inside = rb('in', (W - 0.1, D - 0.1, 0.01), (0, 0, H + 0.04), 'felt_sand', bev=0, uv=None)
    toy = mk([body, inside] + bands + ft, 'SM_Toybox', angle=40)
    lid = rb('lid', (W + 0.02, D + 0.02, 0.07), (0, 0, 0.0), 'pearl', bev=0.025, seg=3, uv=None)
    extra = []
    if kind == 'gift':
        extra += [rb('lb', (0.06, D + 0.03, 0.075), (0, 0, 0.0), 'brass', bev=0.006, seg=1, uv=None), rb('lb2', (W + 0.03, 0.06, 0.075), (0, 0, 0.0), 'brass', bev=0.006, seg=1, uv=None)]
        for sx in (-1, 1):
            extra.append(ell('lp', 0.11, (sx * 0.1, 0, 0.1), (1.0, 0.5, 0.7), 'brass'))
        extra.append(B.uvsphere('bk', 0.045, (0, 0, 0.1), 12, 8, 'brass'))
    else:
        extra.append(tube('hd', [(-0.1, -D / 2 - 0.02, 0.0), (-0.1, -D / 2 - 0.05, 0.0), (0.1, -D / 2 - 0.05, 0.0), (0.1, -D / 2 - 0.02, 0.0)], 0.01, 'brass', res=6))
    for o in [lid] + extra:
        for v in o.data.vertices:
            v.co.z += H + 0.04 + 0.035
            if kind != 'gift' or True:
                v.co.y += D / 2
        o.data.update()
    lm = mk([lid] + extra, 'SM_Toybox_lid', angle=40)
    pivot(lm, (0, D / 2 + 0.0, H + 0.04))
    return [toy, lm] + sockets(inside=(0, 0, H + 0.1)), dict(max_tris=5000, closed=False, view=(0.8, -1.4, 0.7))


def build_petbed():
    from archkit import ring3d
    kind = STYLE['petbed']
    bowl = lat('bowl', [(0.0, 0.0), (0.5, 0.0, 'c'), (0.56, 0.05), (0.56, 0.18), (0.5, 0.24, 'c'), (0.46, 0.24), (0.46, 0.06), (0.0, 0.05)], 'pearl', seg=56, uv=0.8, sub=1)
    cush = lat('cu', [(0.0, 0.05), (0.42, 0.06), (0.46, 0.1), (0.42, 0.16), (0.3, 0.19), (0.0, 0.2)], 'velvet_coral', seg=40, uv=0.5, sub=2)
    pearl = B.uvsphere('pr', 0.05, (0.0, 0.22, 0.2), 18, 12, 'pearl')
    # 第四輪：床墊的拉扣（凹下去的釦子）、一圈滾邊、碗口的圓邊、四個小腳、一顆小枕頭——近看才不會是一塊素面
    tufts = [(0.0, 0.0)] + [(0.24 * math.cos(TAU * k / 6 + 0.3), 0.24 * math.sin(TAU * k / 6 + 0.3)) for k in range(6)]
    for v in cush.data.vertices:
        if v.co.z > 0.12:
            dent = sum(math.exp(-((v.co.x - tx) ** 2 + (v.co.y - ty) ** 2) / 0.0028) for tx, ty in tufts)
            v.co.z -= 0.026 * min(1.0, dent)
    cush.data.update()
    parts = [bowl, cush, pearl]
    for tx, ty in tufts:
        r = math.hypot(tx, ty)
        z = 0.2 - 0.1 * (r / 0.46) ** 2 - 0.024
        parts.append(B.uvsphere('btn', 0.017, (tx, ty, z), 8, 6, 'pearl'))
    rnd = lambda R, z, r, n=8: [(R + r * math.cos(TAU * k / n), z + r * math.sin(TAU * k / n)) for k in range(n + 1)]
    parts.append(ring3d('pipe', rnd(0.455, 0.105, 0.011), 40, 'pearl'))
    parts.append(ring3d('rim', rnd(0.53, 0.245, 0.03, 10), 56, 'pearl'))
    for k in range(4):
        a = TAU * k / 4 + TAU / 8
        f = B.uvsphere('ft', 0.045, (0.4 * math.cos(a), 0.4 * math.sin(a), 0.012), 10, 6, 'brass')
        B.move(f, scale=(1, 1, 0.55))
        parts.append(f)
    pil = rbox('pil', (0.34, 0.15, 0.09), (0, 0, 0), 'velvet_teal', bev=0.04, seg=3, uv=0.5)
    B.apply(pil)
    for v in pil.data.vertices:
        v.co.z *= max(0.5, 1 - (abs(v.co.x) / 0.17) ** 2 * 0.45)
    pil.data.update()
    B.move(pil, rot_deg=(-28, 0, 4), loc=(0.0, 0.25, 0.235))
    parts.append(pil)
    pb = mk(parts, 'SM_Petbed', angle=40)
    if kind == 'roof':      # 小木屋屋頂
        lid = B.extrude_outline('lid', [(-0.6, 0.0), (0.6, 0.0), (0.0, 0.5)], 0.9, 'oak_bleach', axis='Y')
        B.move(lid, loc=(0, 0.0, 0.0))
        lid2 = B.extrude_outline('lid2', [(-0.5, 0.0), (0.5, 0.0), (0.0, 0.4)], 0.84, 'ceramic_pearl', axis='Y')
        B.move(lid2, loc=(0, 0.0, 0.0))
        parts = [lid, lid2, B.uvsphere('st', 0.05, (0, -0.46, 0.4), 10, 8, 'emissive_warm')]
    elif kind == 'bow':     # 圓蓋＋蝴蝶結
        d = lat('d', [(0.0, 0.5), (0.56, 0.0, 'c'), (0.56, 0.02)], 'pearl', seg=2, uv=None, sub=0) if False else None
        dome = B.uvsphere('dome', 0.56, (0, 0, 0.0), 40, 14, 'pearl')
        B.bisect(dome, (0, 0, 0), (0, 0, -1))
        B.move(dome, scale=(1, 1, 0.72))
        parts = [dome]
        for sx in (-1, 1):
            parts.append(ell('lp', 0.13, (sx * 0.14, 0, 0.36), (1.0, 0.5, 0.75), 'ceramic_coral'))
        parts.append(B.uvsphere('bk', 0.06, (0, 0, 0.36), 12, 8, 'ceramic_coral'))
    elif kind == 'cloche':  # 玻璃鐘罩
        dome = B.uvsphere('dome', 0.56, (0, 0, 0.0), 40, 16, 'clearGlass')
        B.bisect(dome, (0, 0, 0), (0, 0, -1))
        B.move(dome, scale=(1, 1, 1.05))
        parts = [dome, B.uvsphere('kn', 0.045, (0, 0, 0.62), 12, 8, 'brass')]
    else:                   # dome：透明球罩（第四輪：底圈、六道金屬肋、頂上的尖飾）
        dome = B.uvsphere('dome', 0.56, (0, 0, 0.0), 40, 16, 'opticalGlass')
        B.bisect(dome, (0, 0, 0), (0, 0, -1))
        B.move(dome, scale=(1, 1, 0.9))
        parts = [dome, B.uvsphere('kn', 0.05, (0, 0, 0.52), 12, 8, 'chrome')]
        parts.append(ring3d('dring', [(0.552 + 0.022 * math.cos(TAU * k / 8), 0.02 + 0.022 * math.sin(TAU * k / 8)) for k in range(9)], 48, 'brass'))
        for k in range(6):
            a = TAU * k / 6
            pts = [(0.566 * math.cos(t) * math.cos(a), 0.566 * math.cos(t) * math.sin(a), 0.9 * 0.566 * math.sin(t)) for t in [math.pi / 2 * i / 9 * 0.93 for i in range(10)]]
            parts.append(tube('rib', pts, 0.008, 'brass', res=2, bres=1, kind='POLY'))
        parts.append(lat('fin', [(0.0, 0.55), (0.03, 0.56), (0.012, 0.62), (0.02, 0.66), (0.0, 0.7)], 'brass', 12, sub=1, uv=None))
    for o in parts:
        for v in o.data.vertices:
            v.co.z += 0.24
            v.co.y += 0.52 if False else 0
        o.data.update()
    lm = mk(parts, 'SM_Petbed_lid', angle=40 if kind != 'dome' else 120)
    # 蓋子的轉軸在窩後緣；幾何要向前補償，使關上時蓋在窩正上方
    for v in lm.data.vertices:
        v.co.y += -0.52
    lm.data.update()
    pivot(lm, (0, 0.52, 0.24))
    return [pb, lm] + sockets(sleep=(0, 0, 0.2)), dict(max_tris=9000, closed=False, view=(0.8, -1.4, 0.8))


def build_toys():
    """三件會從玩具箱彈出來的小東西（節點名稱固定 SM_Toy_a／b／c，房間用材質名稱換顏色）。"""
    a = B.uvsphere('a', 0.1, (0, 0, 0.1), 24, 14, 'plastic_blue')
    B.deform(a, lambda v: (v.x * 1.4, v.y * 1.0, v.z * 0.95 + 0.02 * math.sin(v.x * 20)))
    tail = rbox('tl', (0.02, 0.1, 0.05), (-0.16, 0, 0.14), 'plastic_blue', bev=0.01, seg=2, uv=None)
    eyes = [B.uvsphere('ey', 0.012, (0.11, sy * 0.07, 0.14), 8, 6, 'lacquer_navy') for sy in (-1, 1)]
    ta = mk([a, tail] + eyes, 'SM_Toy_a', angle=60)
    pts = [(math.cos(TAU * i / 10 + math.pi / 2) * (0.1 if i % 2 == 0 else 0.045), math.sin(TAU * i / 10 + math.pi / 2) * (0.1 if i % 2 == 0 else 0.045)) for i in range(10)]
    st = B.extrude_outline('st', pts, 0.035, 'plastic_coral', axis='Z')
    B.bevel(st, 0.012, 3)
    tb = mk([st], 'SM_Toy_b', angle=60)
    hs = ell('hs', 0.07, (0, 0, 0.09), (1, 1, 1.15), 'ceramic_sun', 20, 12)
    ct = B.uvsphere('ct', 0.03, (0, 0, 0.19), 12, 8, 'pearl')
    tc = mk([hs, ct], 'SM_Toy_c', angle=60)
    return [ta, tb, tc], dict(max_tris=3000, closed=False, layout=(3, 0.3, 0.3), view=(0.8, -1.4, 0.7))


def build_crystal():
    base = lat('base', [(0.0, 0.0), (0.13, 0.0, 'c'), (0.14, 0.012), (0.12, 0.03, 'c'), (0.07, 0.05), (0.05, 0.08), (0.075, 0.11, 'c'), (0.1, 0.125), (0.0, 0.125)], 'brass', seg=40, uv=None, sub=2)
    claws = [tube('cl', [(math.cos(TAU * k / 3) * 0.1, math.sin(TAU * k / 3) * 0.1, 0.12), (math.cos(TAU * k / 3) * 0.125, math.sin(TAU * k / 3) * 0.125, 0.16), (math.cos(TAU * k / 3) * 0.115, math.sin(TAU * k / 3) * 0.115, 0.22)], 0.007, 'brass', res=8, radii=[1, 0.9, 0.5]) for k in range(3)]
    pb = mk([base] + claws, 'SM_Crystal', angle=40)
    ball = B.uvsphere('ball', 0.12, (0, 0, 0.23), 40, 24, 'opticalGlass')
    bl = mk([ball], 'SM_Crystal_ball', angle=180)
    return [pb, bl] + sockets(core=(0, 0, 0.23)), dict(max_tris=6000, closed=False, view=(0.8, -1.4, 0.4))


def build_rug():
    kind = STYLE['rug']
    if kind == 'rect':
        body = rbox('rug', (3.0, 2.2, 0.03), (0, 0, 0.015), 'felt_sand', bev=0.008, seg=2, uv=0.8)
        b1 = rbox('b1', (2.7, 1.9, 0.034), (0, 0, 0.017), 'felt_coral', bev=0.004, seg=1, uv=0.8)
        b2 = rbox('b2', (2.55, 1.75, 0.038), (0, 0, 0.019), 'felt_sand', bev=0.004, seg=1, uv=0.8)
        parts = [body, b1, b2]
        for i in range(-12, 13):
            parts.append(rbox('fr', (0.02, 0.1, 0.012), (i * 0.12, 1.15, 0.006), 'felt_sand', bev=0, uv=None))
            parts.append(rbox('fr', (0.02, 0.1, 0.012), (i * 0.12, -1.15, 0.006), 'felt_sand', bev=0, uv=None))
        for k in range(-3, 4):
            parts.append(rbox('dm', (0.18, 0.18, 0.04), (k * 0.36, 0.0, 0.02), 'felt_coral', bev=0.0, uv=None))
        rug = mk(parts, 'SM_Rug', angle=60)
        for o in [rug]:
            pass
        return [rug], dict(max_tris=5000, closed=False, view=(0.3, -1.4, 1.2))
    sx = 1.3 if kind == 'oval' else 1.0
    r = lat('rug', [(0.0, 0.0), (1.55, 0.0), (1.6, 0.012), (1.52, 0.03), (0.0, 0.032)], 'felt_sand', seg=144, uv=0.8, sub=0,
            radial=(lambda i, th, rr, z: rr * (1.0 + 0.045 * (abs(math.sin(th * 9)) ** 0.7)) if rr > 1.2 else rr) if kind == 'round' else None)
    ring = B.lathe('ring', [(1.0, 0.03), (1.04, 0.03), (1.04, 0.034), (1.0, 0.034)], 72, 'felt_coral', close=False)
    ring2 = B.lathe('ring2', [(0.48, 0.03), (0.5, 0.03), (0.5, 0.034), (0.48, 0.034)], 72, 'felt_coral', close=False)
    rug = mk([r, ring, ring2], 'SM_Rug', angle=60)
    if sx != 1.0:
        B.move(rug, scale=(sx, 1.0, 1.0))
    return [rug], dict(max_tris=5000, closed=False, view=(0.3, -1.4, 1.2))


ASSETS = {
    'sofa': ('sofa', build_sofa), 'coffee': ('coffee_table', build_coffee_table), 'desk': ('desk', build_desk), 'chair': ('chair', build_chair),
    'wardrobe': ('wardrobe', build_wardrobe), 'cabinet': ('cabinet', build_cabinet), 'tv': ('tv_console', build_tv), 'vanity': ('vanity', build_vanity),
    'stool': ('stool', build_stool), 'kitchen': ('kitchen', build_kitchen),
    'phone': ('phone', build_phone), 'diary': ('diary', build_diary), 'radio': ('radio', build_radio), 'crystal': ('crystal', build_crystal),
    'wallet': ('wallet', build_wallet), 'camera': ('camera', build_camera), 'console': ('console', build_console), 'easel': ('easel', build_easel),
    'mailbox': ('mailbox', build_mailbox), 'toybox': ('toybox', build_toybox), 'toys': ('toys', build_toys), 'petbed': ('petbed', build_petbed), 'rug': ('rug', build_rug),
}


# ───────────────────────── 建築 ─────────────────────────
T_WALL, H_WALL = 0.24, 3.2


def make_wall(name, w, cuts, bars=(), door=None, glass=True, body_mat='plaster_navy', wain_mat='ceramic_pearl', trim_mat='oak_bleach', frame_mat='brass', wain_h=0.92,
              panels=False, beams=0, glass_mat='clearGlass', door_mat='ceramic_coral', body_uv=1.0, frame_prof=None, solid=True, crown=True, door_extra=None, extra=None):
    """通用牆：cuts＝窗洞外形；bars＝窗櫺；door＝(外形, 門中心 x, 鉸鏈 x)。solid=False＝玻璃牆（只留矮牆＋鋼框＋玻璃面）。"""
    FRAME = frame_prof or [(0.0, -0.13), (0.07, -0.145), (0.115, -0.11), (0.115, 0.11), (0.07, 0.145), (0.0, 0.13)]
    allc = list(cuts) + ([door[0]] if door else [])
    parts = []
    if solid:
        body = rbox('body', (w, T_WALL, H_WALL), (0, 0, H_WALL / 2), body_mat, bev=0, uv=None)
        for i, oc in enumerate(allc):
            c1 = B.extrude_outline('cut_a%d' % i, oc, 0.7, body_mat)
            B.boolean(body, c1, transfer_materials=False)
        B.apply(body)
        B.remove(*[o for o in bpy.data.objects if o.name.startswith('cut_')])
        B.uv_box(body, body_uv)
        B.bevel(body, bv(0.018), 2, angle=35)
        parts.append(body)
        if wain_h > 0:
            wain = rbox('wain', (w - 0.04, 0.06, wain_h), (0, -(T_WALL / 2 + 0.03), wain_h / 2), wain_mat, bev=0, uv=None)
            for i, oc in enumerate(allc):
                c2 = B.extrude_outline('cut_b%d' % i, oc, 0.7, wain_mat)
                B.boolean(wain, c2, transfer_materials=False)
            B.apply(wain)
            B.remove(*[o for o in bpy.data.objects if o.name.startswith('cut_')])
            B.uv_box(wain, 0.6)
            B.bevel(wain, bv(0.012), 2, angle=35)
            parts.append(wain)
            if panels:   # 護牆板的凸起方框
                n = max(3, int(w / 0.9))
                pw = (w - 0.2) / n - 0.1
                for k in range(n):
                    cx = -w / 2 + 0.1 + (k + 0.5) * (w - 0.2) / n
                    if any(abs(cx - (min(p[0] for p in oc) + max(p[0] for p in oc)) / 2) < (max(p[0] for p in oc) - min(p[0] for p in oc)) / 2 + pw / 2 for oc in allc if oc and min(p[1] for p in oc) < wain_h):
                        continue
                    parts.append(rbox('pn', (pw, 0.03, wain_h - 0.3), (cx, -(T_WALL / 2 + 0.075), wain_h / 2 + 0.02), trim_mat, bev=bv(0.01), seg=2, uv=0.6))
        base = rbox('base', (w, 0.07, 0.14), (0, -(T_WALL / 2 + 0.065), 0.07), trim_mat, bev=bv(0.012), uv=0.5)
        parts.append(base)
        if crown:
            parts.append(rbox('crown', (w, 0.16, 0.12), (0, -(T_WALL / 2 + 0.02), H_WALL - 0.06), wain_mat, bev=bv(0.02), uv=None))
        if wain_h > 0:
            parts.append(rbox('rail', (w - 0.04, 0.085, 0.045), (0, -(T_WALL / 2 + 0.065), wain_h + 0.02), trim_mat, bev=bv(0.012), uv=0.5))
    else:
        base = rbox('base', (w, T_WALL, 0.5), (0, 0, 0.25), body_mat, bev=bv(0.02), uv=1.0)
        parts.append(base)
        top = rbox('top', (w, T_WALL + 0.04, 0.08), (0, 0, H_WALL - 0.04), frame_mat, bev=bv(0.02), uv=None)
        parts.append(top)
        parts.append(rbox('edgeL', (0.1, T_WALL + 0.02, H_WALL), (-w / 2 + 0.05, 0, H_WALL / 2), frame_mat, bev=bv(0.02), uv=None))
        parts.append(rbox('edgeR', (0.1, T_WALL + 0.02, H_WALL), (w / 2 - 0.05, 0, H_WALL / 2), frame_mat, bev=bv(0.02), uv=None))
    for k in range(beams):     # 直立木柱（木屋）
        x = -w / 2 + (k + 0.5) * w / beams
        parts.append(rbox('beam', (0.16, 0.1, H_WALL - 0.12), (x, -(T_WALL / 2 + 0.05), H_WALL / 2 - 0.06), trim_mat, bev=bv(0.02), uv=0.5))
    for i, oc in enumerate(allc):
        if door and i == len(allc) - 1:
            continue
        f = B.molding('frame', oc, FRAME, z=0.0, material=frame_mat, closed=True)
        B.move(f, rot_deg=(90, 0, 0))
        parts.append(f)
    for (x, z, sx, sz) in bars:
        parts.append(rbox('bar', (sx, 0.05, sz), (x, 0, z), frame_mat, bev=bv(0.008), uv=None))
    if extra:
        parts += extra()
    wall = mk(parts, 'SM_' + name, angle=38)
    objs = [wall]
    if glass:
        gl = [B.extrude_outline('g%d' % i, oc, 0.03, glass_mat) for i, oc in enumerate(cuts)]
        if not solid:
            gl.append(B.box('gw', (w - 0.2, 0.03, H_WALL - 0.62), (0, 0, 0.5 + (H_WALL - 0.62) / 2), glass_mat))
        if gl:
            g = B.join(gl, 'SM_%s_glass' % name)
            B.shade(g, 180)
            objs.append(g)
    if door:
        oc, cx, hx = door
        leaf = B.extrude_outline('leaf', [(cx + (x - cx) * 0.93, z) for x, z in oc], 0.07, door_mat)
        B.move(leaf, loc=(0, -0.09, 0.0))
        B.uv_box(leaf, 0.8)
        B.bevel(leaf, bv(0.012), 2)
        dparts = [leaf]
        ring = B.lathe('ring', [(0.20, -0.02), (0.26, -0.02), (0.27, 0.0), (0.27, 0.03), (0.26, 0.045), (0.20, 0.045), (0.19, 0.02)], 36, frame_mat, close=True)
        B.move(ring, loc=(cx, -0.135, 1.5), rot_deg=(90, 0, 0))
        port = B.cylinder('port', 0.205, 0.02, (0, 0, 0), 28, glass_mat)
        B.move(port, loc=(cx, -0.125, 1.5), rot_deg=(90, 0, 0))
        dparts += [ring, port, B.uvsphere('knob', 0.045, (cx - 0.36, -0.155, 1.0), 12, 8, frame_mat)]
        for sx in (-0.3, 0.3):
            for sz in (0.5, 0.75, 1.95, 2.15):
                dparts.append(B.uvsphere('stud', 0.018, (cx + sx, -0.13, sz), 8, 6, frame_mat))
        if door_extra:
            dparts += door_extra(cx)
        lf = mk(dparts, 'SM_%s_door' % name, angle=35)
        pivot(lf, (hx, 0, 0))
        objs.append(lf)
    objs += sockets(center=(0, 0, 1.6))
    return objs, dict(max_tris=12000, closed=False, view=(0.2, -1.8, 0.5))


def make_floor(top_mat='marble_floor', slab_mat='blackStone_navy', skirt_mat='brass', inlay=None):
    W, D, TH = 7.64, 6.24, 0.34
    base = rbox('slab', (W + 0.3, D + 0.3, TH), (0, 0, -TH / 2), slab_mat, bev=bv(0.05), uv=1.0)
    skirt = rbox('skirt', (W + 0.36, D + 0.36, 0.1), (0, 0, -0.17), skirt_mat, bev=bv(0.02), uv=None)
    top = rbox('top', (W, D, 0.04), (0, 0, -0.016), top_mat, bev=bv(0.008), uv=1.0)
    parts = [base, skirt, top]
    if inlay:
        parts += inlay
    f = mk(parts, 'SM_Floor', angle=35)
    return [f], dict(max_tris=4000, view=(0.8, -1.4, 0.8))


def rect_win(cx, z0, w, h):
    return [(cx - w / 2, z0), (cx + w / 2, z0), (cx + w / 2, z0 + h), (cx - w / 2, z0 + h)]


def round_rect_win(cx, z0, w, h, r=0.12, n=5):
    pts = []
    for ccx, ccz, a0 in ((cx + w / 2 - r, z0 + r, -90), (cx + w / 2 - r, z0 + h - r, 0), (cx - w / 2 + r, z0 + h - r, 90), (cx - w / 2 + r, z0 + r, 180)):
        for i in range(n + 1):
            a = math.radians(a0 + 90 * i / n)
            pts.append((ccx + r * math.cos(a), ccz + r * math.sin(a)))
    return pts


def heart_outline(cx, cz, s, n=40):
    """愛心外形（逆時針 [(x, z)…]），s＝約略的半寬。"""
    pts = []
    for i in range(n):
        t = TAU * i / n
        x = 16 * math.sin(t) ** 3
        y = 13 * math.cos(t) - 5 * math.cos(2 * t) - 2 * math.cos(3 * t) - math.cos(4 * t)
        pts.append((cx + x / 16.0 * s, cz + y / 16.0 * s))
    return pts[::-1] if _area(pts) < 0 else pts


def _area(p):
    return sum(p[i][0] * p[(i + 1) % len(p)][1] - p[(i + 1) % len(p)][0] * p[i][1] for i in range(len(p))) / 2


def star_outline(cx, cz, r1, r2, n=5, rot=math.pi / 2):
    return [(cx + math.cos(rot + math.pi * i / n) * (r1 if i % 2 == 0 else r2), cz + math.sin(rot + math.pi * i / n) * (r1 if i % 2 == 0 else r2)) for i in range(2 * n)]
