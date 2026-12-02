"""WARMTH 桌遊俱樂部 · 3D 微縮棋盤的模型（建築十二種 × 三個尺寸 × 兩級細節、八種地塊、街景、六款棋子、空地與成長零件）。

單位：棋盤單位（一格 = 1）。Blender Z 向上、正面朝 -Y；匯出後 three.js Y 向上、正面朝 +Z。原點＝接地面中心。
地產建築的佔地在 x∈[-0.42, 0.42]、y∈[-0.36, 0.36] 之內（格子是 0.92 見方的地塊板，前面留前院）。

材質只帶名稱（顏色＝預覽色，也是網頁端烘進頂點色的顏色）。網頁端 os/bg-mini.js 依「家族」合併：
  plaster_*→牆（灰泥貼圖）  concrete_brick*→磚  concrete_*/marble_*→石  ceramic_roof*→屋瓦（程序貼圖）
  walnut_*/oak_*/darkWood_*→木  emissive_*→窗與燈（夜裡逐棟亮）  canvas_*→招牌圖集（uv 攤成 0…1）
  clearGlass_*→溫室玻璃  其餘（lacquer、iron、brass、gold、felt、velvet、wax 葉、pearl 花）→不帶貼圖的「素面」家族
所以每棟建築在網頁端只有家族數那麼多個 draw call，而且整個棋盤的同家族會再合併成一個。

輸出 assets/models/boardgame/：
  bld_<原型>.glb   節點 SM_<原型>_S1/S2/S3（三個尺寸：小屋／兩層／地標）＋ _L1 精簡版（遠景、低畫質）
  tiles.glb        地塊板（草地、石板、馬賽克）與七種特殊地塊的主體（起點門、商店攤、事件塔、寶箱、月台、涼亭、傳送門）
  props.glb        路燈、三種樹、長椅、噴泉、樹籬、花圃、路牌、灌木
  pawns.glb        六款棋子（貓、兔、熊、狐、蒸汽小火車、飛艇）：主體 ceramic_pawn（網頁端換成玩家色）＋黃銅底座
  growth.glb       Lv.0 空地（圍籬、待售牌、測量樁）、鷹架、旗桿與旗、屋頂花園、彩旗、金頂冠
跑法：$BPY tools/blender/boardgame/build.py [鍵…] [--preview]；之後自動量化（quantize.py）。"""
import sys, os, math
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
import bpy
import w3dbl as B

OUT = os.path.abspath(os.path.join(HERE, '..', '..', '..', 'assets', 'models', 'boardgame'))
UV = 0.25          # 1 UV = 0.25 格
FH = 0.17          # 一層樓高
PI = math.pi

# ───────────────────────── 調色（預覽色＝網頁端的頂點色） ─────────────────────────
COL = {
    'plaster_cream': '#E8DBC2', 'plaster_rose': '#D9A9A2', 'plaster_sage': '#B9C6A9', 'plaster_ivory': '#F0E9DA',
    'plaster_ochre': '#D7B27A', 'plaster_blush': '#E6C6B8', 'plaster_slate': '#A4ABB2', 'plaster_lilac': '#BFAFC9',
    'plaster_mint': '#C9D8CC', 'plaster_wine': '#9C5A62',
    'concrete_brick': '#9E5B47', 'concrete_brickDark': '#6F3E34', 'concrete_stone': '#D3CAB8', 'concrete_dark': '#8C8678',
    'marble_white': '#EEEBE3',
    'ceramic_roofSlate': '#4B5262', 'ceramic_roofRed': '#A5533F', 'ceramic_roofRose': '#9F5A6A', 'ceramic_roofGreen': '#4E6B58',
    'ceramic_roofTeal': '#3F6667', 'ceramic_roofPlum': '#5D415A', 'ceramic_roofOchre': '#A97F45',
    'iron_black': '#232427', 'brass_trim': '#C9A35C', 'gold_leaf': '#E2B55A', 'copper_roof': '#B9714E',
    'lacquer_green': '#2F4B3D', 'lacquer_wine': '#6C2534', 'lacquer_navy': '#283650', 'lacquer_cream': '#EEE5D0',
    'lacquer_black': '#1C1D20', 'lacquer_verd': '#7AA898', 'lacquer_white': '#F3F0E8', 'lacquer_teal': '#2F5F60',
    'lacquer_rose': '#B4556B', 'lacquer_ochre': '#C2924A', 'lacquer_plum': '#5A3352',
    'walnut_door': '#5B3B27', 'oak_frame': '#A27C54', 'darkWood_beam': '#3B2B21', 'oak_crate': '#B08A5A',
    'velvet_wine': '#7B2030', 'felt_cream': '#EFE5CF', 'felt_rose': '#B4556B', 'felt_green': '#3E6650', 'felt_navy': '#2F3E5C',
    'felt_ochre': '#C79A4E', 'felt_flag': '#F4F1EA', 'felt_plum': '#6A3B62',
    'wax_leaf': '#4E7944', 'wax_leafDark': '#33563A', 'wax_leafLight': '#83A55E', 'wax_lawn': '#6F9252', 'wax_soil': '#5A4434',
    'wax_blossom': '#E7B6C2', 'wax_cypress': '#2F4B35',
    'pearl_rose': '#D94F6A', 'pearl_white': '#F4EFE6', 'pearl_yellow': '#E9C55B', 'pearl_lilac': '#B58BD1', 'pearl_coral': '#E58A6A',
    'emissive_window': '#FFD9A0', 'emissive_lamp': '#FFE2B0', 'emissive_portal': '#9FD8FF',
    'canvas_sign': '#3D4F9A', 'canvas_clock': '#F1EADB', 'canvas_poster': '#7B2030', 'canvas_books': '#6C4A3A', 'canvas_hang': '#3D4F9A', 'canvas_marquee': '#7B2030', 'canvas_lot': '#EFE5CF', 'canvas_street': '#2F4B3D',
    'clearGlass_green': '#DCEFE6',
    'ceramic_pawn': '#E9E2D4', 'ceramic_pawnDark': '#2A2A2E',
}


def M(name):
    return B.mat(name, color=COL.get(name))


# ───────────────────────── 基本零件 ─────────────────────────
def fin(o, angle=35):
    B.shade(o, angle)
    B.weighted_normal(o)
    B.apply(o)
    return o


def bx(size, loc, mat, bev=0.0, uv=UV, seg=1):
    """方塊（中心定位）。bev＞0 時倒角（LOD1 自動略過）。"""
    o = B.box('p', size, loc, M(mat))
    if bev and B.bevel(o, bev, seg, angle=30):
        B.apply(o)
    if uv:
        B.uv_box(o, uv)
    return o


def cyl(r, h, loc, mat, seg=12, r2=None, uv=UV):
    o = B.cylinder('c', r, h, loc, seg, M(mat), r2=r2)
    if uv:
        B.uv_box(o, uv)
    return o


def ball(r, loc, mat, seg=8, rings=5, sz=1.0):
    o = B.uvsphere('s', r, (0, 0, 0), seg, rings, M(mat))
    B.move(o, loc=loc, scale=(1, 1, sz))
    return o


def place(objs, loc=(0, 0, 0), rz=0.0):
    for o in objs:
        if o is not None:
            B.move(o, loc=loc, rot_deg=(0, 0, rz))
    return objs


def quad(verts, mat):
    o = B.mesh_obj('q', verts, [(0, 1, 2, 3)], M(mat))
    return o


def prism(outline, length, mat, axis='X', loc=(0, 0, 0), uv=UV):
    """XZ 平面的外形，沿 X（或 Y）擠出 length。"""
    o = B.extrude_outline('pr', outline, length, M(mat))
    if axis == 'X':
        B.move(o, rot_deg=(0, 0, 90))
    B.move(o, loc=loc)
    if uv:
        B.uv_box(o, uv)
    return o


def uv_roof(o, tile=UV):
    """屋瓦 UV：u 沿屋簷（水平切線）、v 沿坡度，瓦片一排排平行屋簷。"""
    me = o.data
    lay = me.uv_layers.active or me.uv_layers.new(name='UVMap')
    from mathutils import Vector
    up = Vector((0, 0, 1))
    for p in me.polygons:
        n = p.normal
        t = n.cross(up)
        if t.length < 1e-4:
            t = Vector((1, 0, 0))
        t.normalize()
        s = t.cross(n).normalized()
        for li in p.loop_indices:
            co = me.vertices[me.loops[li].vertex_index].co
            lay.data[li].uv = (co.dot(t) / tile, co.dot(s) / tile)
    return o


# ───────────────────────── 窗、門、招牌 ─────────────────────────
def window(w, h, frame='lacquer_cream', style='rect', mull=2, sill=True, shutters=None, box=None, lintel='concrete_stone'):
    """以窗中心為原點、牆面在 y=0、外側朝 -Y 的一扇窗。回傳零件清單。"""
    f = 0.012 if w > 0.05 else 0.009
    out = []
    if style == 'arch':
        ol = [(x, z) for x, z in B.arch_outline(w + 2 * f, h * 0.55, 6, base=-h / 2 - f)]
        fr = B.extrude_outline('fr', ol, 0.012, M(frame)); B.move(fr, loc=(0, -0.006, 0)); B.uv_box(fr, UV); out.append(fr)
        pl = B.arch_outline(w, h * 0.55 - f * 0.5, 6, base=-h / 2)
        pn = B.extrude_outline('pn', pl, 0.004, M('emissive_window')); B.move(pn, loc=(0, -0.014, 0)); out.append(pn)
        top = -h / 2 + h * 0.55 + w * 0.866
    elif style == 'round':
        ol = B.circle_outline(w / 2 + f, 12)
        fr = B.extrude_outline('fr', ol, 0.012, M(frame)); B.move(fr, loc=(0, -0.006, 0)); B.uv_box(fr, UV); out.append(fr)
        pn = B.extrude_outline('pn', B.circle_outline(w / 2, 12), 0.004, M('emissive_window')); B.move(pn, loc=(0, -0.014, 0)); out.append(pn)
        top = w / 2
        h = w
    else:
        out.append(bx((w + 2 * f, 0.012, h + 2 * f), (0, -0.006, 0), frame))
        out.append(quad([(-w / 2, -0.0125, -h / 2), (w / 2, -0.0125, -h / 2), (w / 2, -0.0125, h / 2), (-w / 2, -0.0125, h / 2)], 'emissive_window'))
        top = h / 2 + f
    if mull and B.lod0():
        out.append(bx((0.006, 0.005, h * (0.9 if style != 'rect' else 1.0)), (0, -0.017, -h * 0.02 if style != 'rect' else 0), frame, uv=None))
        if mull > 1 and style != 'round':
            out.append(bx((w, 0.005, 0.006), (0, -0.017, h * 0.12), frame, uv=None))
    if sill:
        out.append(bx((w + 2 * f + 0.02, 0.026, 0.011), (0, -0.013, -h / 2 - f - 0.004), 'concrete_stone'))
    if lintel and style == 'rect' and B.lod0():
        out.append(bx((w + 2 * f + 0.014, 0.016, 0.014), (0, -0.008, top + 0.007), lintel))
    if shutters and B.lod0():
        for s in (-1, 1):
            out.append(bx((w * 0.48, 0.007, h + 2 * f), (s * (w / 2 + f + w * 0.25 + 0.003), -0.004, 0), shutters, uv=None))
    if box and B.lod0():
        bz = -h / 2 - f - 0.026
        out.append(bx((w + 0.03, 0.03, 0.024), (0, -0.026, bz), box))
        for i, c in enumerate(('pearl_rose', 'pearl_white', 'pearl_rose', 'pearl_yellow')[:3 if w < 0.07 else 4]):
            n = 3 if w < 0.07 else 4
            x = (i - (n - 1) / 2) * (w + 0.01) / n
            out.append(ball(0.011, (x, -0.028, bz + 0.016), 'wax_leaf', 5, 3, 0.8))
            out.append(ball(0.006, (x + 0.004, -0.036, bz + 0.024), c, 4, 2))
    return out


def door(w, h, leaf='walnut_door', frame='lacquer_cream', style='rect', step=True, lamp=True, transom=True):
    """以門底中心為原點、牆面 y=0。"""
    f = 0.012
    out = []
    if style == 'arch':
        ol = B.arch_outline(w + 2 * f, h * 0.62, 6, base=0)
        fr = B.extrude_outline('df', ol, 0.014, M(frame)); B.move(fr, loc=(0, -0.007, 0)); B.uv_box(fr, UV); out.append(fr)
        lf = B.extrude_outline('dl', B.arch_outline(w, h * 0.62 - f * 0.5, 6, base=0), 0.01, M(leaf)); B.move(lf, loc=(0, -0.017, 0)); B.uv_box(lf, UV); out.append(lf)
    else:
        out.append(bx((w + 2 * f, 0.014, h + f), (0, -0.007, (h + f) / 2), frame))
        out.append(bx((w, 0.01, h), (0, -0.017, h / 2), leaf))
        if transom and B.lod0():
            out.append(bx((w * 0.8, 0.004, 0.022), (0, -0.023, h - 0.018), 'emissive_window', uv=None))
    if B.lod0():
        out.append(bx((0.008, 0.008, 0.008), (w * 0.3, -0.026, h * 0.45), 'brass_trim', uv=None))
        if w > 0.06:
            for s in (-1, 1):
                out.append(bx((w * 0.36, 0.004, h * 0.28), (s * w * 0.22, -0.023, h * 0.25), leaf))
    if step:
        out.append(bx((w + 0.05, 0.05, 0.014), (0, -0.026, 0.007), 'concrete_stone'))
    if lamp and B.lod0():
        for s in ((-1, 1) if w > 0.09 else (1,)):
            x = s * (w / 2 + f + 0.022)
            out.append(bx((0.016, 0.016, 0.024), (x, -0.02, h * 0.82), 'emissive_lamp', uv=None))
            out.append(bx((0.022, 0.022, 0.008), (x, -0.02, h * 0.82 + 0.016), 'iron_black', uv=None))
            out.append(bx((0.006, 0.016, 0.006), (x, -0.006, h * 0.82 + 0.01), 'iron_black', uv=None))
    return out


def sign_board(w, h, mat='canvas_sign', frame='lacquer_black', depth=0.012):
    """招牌：框＋圖面（canvas_*，uv 攤平）。原點在中心、正面 -Y。"""
    fr = bx((w + 0.016, depth, h + 0.016), (0, 0, 0), frame, uv=None)
    pl = B.box('sg', (w, 0.004, h), (0, -depth / 2 - 0.002, 0), M(mat))
    B.uv_fit(pl, axis='Y')
    return [fr, pl]


def hang_sign(w, h, mat='canvas_hang'):
    """牆上伸出的掛牌（鐵臂＋雙面牌），原點在牆面上的掛點、伸向 -Y。"""
    out = [bx((0.006, 0.07, 0.006), (0, -0.035, 0), 'iron_black', uv=None),
           bx((0.004, 0.004, 0.012), (0, -0.065, -0.01), 'iron_black', uv=None)]
    pl = B.box('hs', (0.006, w, h), (0, -0.04, -0.016 - h / 2), M(mat))
    B.uv_fit(pl, axis='X')
    out.append(pl)
    out.append(bx((0.009, w + 0.012, 0.008), (0, -0.04, -0.016), 'brass_trim', uv=None))
    return out


def awning(w, depth, drop, colors=('felt_cream', 'felt_rose'), n=None):
    """條紋遮陽篷：原點在牆面上緣中心，斜向 -Y 往下。"""
    n = n or max(3, int(w / 0.03))
    out = []
    ang = math.atan2(drop, depth)
    L = math.hypot(depth, drop)
    sw = w / n
    for i in range(n):
        o = bx((sw * 1.001, L, 0.006), (0, 0, 0), colors[i % 2], uv=None)
        B.move(o, rot_deg=(-math.degrees(ang), 0, 0))
        B.move(o, loc=(-w / 2 + sw * (i + 0.5), -depth / 2, -drop / 2))
        out.append(o)
        if B.lod0():
            v = bx((sw * 0.98, 0.004, 0.02), (-w / 2 + sw * (i + 0.5), -depth - 0.002, -drop - 0.008), colors[i % 2], uv=None)
            out.append(v)
    return out


def cornice(w, d, z, cx=0.0, cy=0.0, mat='concrete_stone', big=1.0):
    prof = [(0.0, 0.0), (0.006 * big, 0.0), (0.006 * big, 0.008 * big), (0.014 * big, 0.014 * big), (0.014 * big, 0.022 * big), (0.0, 0.022 * big)]
    o = B.molding('cn', B.rect_outline(w, d, cx, cy), prof, z=z, material=M(mat))
    B.uv_box(o, UV)
    return o


def facade(face, cx, cy, w, d, z0, h, items):
    """把以「牆面原點」建好的零件放到建築的某一面。face：F 前 -Y、B 後、L 左、R 右；items＝[(u, z, 零件清單)]。"""
    out = []
    for u, z, parts in items:
        if face == 'F':
            loc, rz = (cx + u, cy - d / 2, z0 + z), 0
        elif face == 'B':
            loc, rz = (cx - u, cy + d / 2, z0 + z), 180
        elif face == 'R':
            loc, rz = (cx + w / 2, cy + u, z0 + z), 90
        else:
            loc, rz = (cx - w / 2, cy - u, z0 + z), -90
        out += place(parts, loc, rz)
    return out


def windows_row(face, cx, cy, w, d, z0, n, ww, wh, zc, span=None, **kw):
    span = span if span is not None else ((w if face in 'FB' else d) - 0.08)
    us = [(-span / 2 + span * (i + 0.5) / n) for i in range(n)]
    return facade(face, cx, cy, w, d, z0, 0, [(u, zc, window(ww, wh, **kw)) for u in us])


# ───────────────────────── 屋頂 ─────────────────────────
def gable(w, d, z0, H, mat, wall, o=0.03, cx=0.0, cy=0.0, along='X', t=0.016):
    """山形屋頂：兩片有厚度的屋面（出簷 o）＋山牆三角（牆材質）＋屋脊。along＝屋脊方向。"""
    out = []
    L = (w if along == 'X' else d) + 2 * o
    a = (d if along == 'X' else w) / 2 + o
    ang = math.atan2(H, a - o)
    s = math.hypot(a, a * math.tan(ang)) + 0.004
    for side in (-1, 1):
        sl = B.box('rf', (L, s, t), (0, 0, 0), M(mat))
        B.move(sl, rot_deg=(side * math.degrees(ang), 0, 0))
        dz = (a * math.tan(ang)) / 2
        B.move(sl, loc=(0, -side * a / 2, z0 + H - dz + t / 2 - 0.001))
        out.append(sl)
    tri = [(-(a - o), 0.0), ((a - o), 0.0), (0.0, H)]
    g = B.extrude_outline('gb', [(x, z0 + z) for x, z in tri], (w if along == 'X' else d) - 0.004, M(wall))
    B.move(g, rot_deg=(0, 0, 90))
    out.append(g)
    ridge = bx((L + 0.004, 0.022, 0.018), (0, 0, z0 + H + t * 0.8), 'concrete_dark', uv=None)
    out.append(ridge)
    for p in out[:2]:
        uv_roof(p)
    B.uv_box(g, UV)
    if along == 'Y':
        place(out, rz=90)
    place(out, loc=(cx, cy, 0))
    return out


def hip(w, d, z0, H, mat, o=0.03, cx=0.0, cy=0.0, ridge=None):
    """四坡頂（ridge＝屋脊長度比例；0＝金字塔）。"""
    W, D = w / 2 + o, d / 2 + o
    r = (w - d) / 2 if ridge is None else ridge
    r = max(0.0, r)
    t = 0.014
    vs = [(-W, -D, z0), (W, -D, z0), (W, D, z0), (-W, D, z0), (-W, -D, z0 + t), (W, -D, z0 + t), (W, D, z0 + t), (-W, D, z0 + t)]
    if r > 1e-4:
        vs += [(-r, 0, z0 + H + t), (r, 0, z0 + H + t)]
        fs = [(3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 9, 8), (5, 6, 9), (6, 7, 8, 9), (7, 4, 8)]
    else:
        vs += [(0, 0, z0 + H + t)]
        fs = [(3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 8), (5, 6, 8), (6, 7, 8), (7, 4, 8)]
    o_ = B.mesh_obj('hip', vs, fs, M(mat))
    B.fix_normals(o_)
    B.move(o_, loc=(cx, cy, 0))
    uv_roof(o_)
    return [o_]


def mansard(w, d, z0, h1, mat, top='concrete_dark', o=0.02, inset=0.06, cx=0.0, cy=0.0, cap=0.025):
    W, D = w / 2 + o, d / 2 + o
    iw, idd = w / 2 - inset, d / 2 - inset
    vs = [(-W, -D, z0), (W, -D, z0), (W, D, z0), (-W, D, z0), (-iw, -idd, z0 + h1), (iw, -idd, z0 + h1), (iw, idd, z0 + h1), (-iw, idd, z0 + h1)]
    fs = [(3, 2, 1, 0), (0, 1, 5, 4), (1, 2, 6, 5), (2, 3, 7, 6), (3, 0, 4, 7), (4, 5, 6, 7)]
    m = B.mesh_obj('ms', vs, fs, M(mat)); B.fix_normals(m); uv_roof(m)
    out = [m]
    hp = hip(iw * 2, idd * 2, z0 + h1, cap, top, o=0.006)
    out += hp
    out.append(cornice(w + 0.004, d + 0.004, z0 - 0.018, mat='concrete_stone'))
    place(out, loc=(cx, cy, 0))
    return out


def flat_roof(w, d, z0, mat='concrete_stone', cx=0.0, cy=0.0, parapet=0.03):
    out = [bx((w - 0.01, d - 0.01, 0.01), (cx, cy, z0 + 0.005), 'concrete_dark', uv=None)]
    t = 0.014
    for s in (-1, 1):
        out.append(bx((w + 0.012, t, parapet), (cx, cy + s * (d / 2 - t / 2 + 0.006), z0 + parapet / 2), mat))
        out.append(bx((t, d - 2 * t + 0.012, parapet), (cx + s * (w / 2 - t / 2 + 0.006), cy, z0 + parapet / 2), mat))
    out.append(cornice(w + 0.006, d + 0.006, z0 - 0.02, cx, cy, mat))
    return out


def dome(r, z0, mat='copper_roof', seg=16, finial=True, cx=0.0, cy=0.0, drum=0.0, drum_mat='marble_white'):
    out = []
    if drum:
        out.append(cyl(r * 1.02, drum, (cx, cy, z0), drum_mat, seg))
        z0 += drum
    prof = [(0.0, 0.0)] + [(r * math.cos(a), r * 0.95 * math.sin(a)) for a in [i * (PI / 2) / 6 for i in range(6)]] + [(0.0, r * 0.95)]
    d = B.lathe('dm', prof, seg, M(mat))
    B.move(d, loc=(cx, cy, z0))
    uv_roof(d)
    out.append(d)
    if finial:
        out.append(cyl(0.008, 0.05, (cx, cy, z0 + r * 0.93), 'gold_leaf', 6))
        out.append(ball(0.014, (cx, cy, z0 + r * 0.93 + 0.055), 'gold_leaf', 8, 5))
    return out


def chimney(x, y, z0, h, mat='concrete_brick'):
    return [bx((0.05, 0.05, h), (x, y, z0 + h / 2), mat, bev=0.004), bx((0.062, 0.062, 0.012), (x, y, z0 + h + 0.006), 'concrete_stone', uv=None)]


def column(x, y, z0, h, r=0.014, mat='marble_white'):
    return [cyl(r * 1.35, 0.012, (x, y, z0), 'concrete_stone', 8), cyl(r, h - 0.024, (x, y, z0 + 0.012), mat, 10),
            bx((r * 2.8, r * 2.8, 0.012), (x, y, z0 + h - 0.006), 'concrete_stone', uv=None)]


def pediment(w, z0, H, y, mat='marble_white', depth=0.04):
    tri = [(-w / 2, z0), (w / 2, z0), (0.0, z0 + H)]
    o = B.extrude_outline('pd', tri, depth, M(mat)); B.move(o, loc=(0, y, 0)); B.uv_box(o, UV)
    return [o, bx((w + 0.02, depth + 0.01, 0.014), (0, y, z0 - 0.007), 'concrete_stone', uv=None)]


def steps(w, n, y, rise=0.012, run=0.022, mat='concrete_stone'):
    return [bx((w + 0.02 * (n - i), run * (n - i), rise), (0, y - run * (n - i) / 2, rise * (i + 0.5)), mat) for i in range(n)]


def shrub(x, y, r=0.035, mat='wax_leaf', flowers=None, sz=0.8):
    out = [ball(r, (x, y, r * sz * 0.9), mat, 7, 4, sz)]
    if flowers and B.lod0():
        for i in range(3):
            a = i * 2.1 + x * 10
            out.append(ball(r * 0.22, (x + math.cos(a) * r * 0.6, y + math.sin(a) * r * 0.6, r * sz * 1.4), flowers, 4, 2))
    return out


def planter(x, y, w=0.06, mat='lacquer_green', flowers='pearl_rose'):
    out = [bx((w, w * 0.6, 0.03), (x, y, 0.015), mat, bev=0.003)]
    out += shrub(x, y, w * 0.45, 'wax_leaf', flowers)
    for o in out[1:]:
        B.move(o, loc=(0, 0, 0.022))
    return out


def potted_tree(x, y, h=0.09):
    return [cyl(0.018, 0.025, (x, y, 0), 'concrete_stone', 8), cyl(0.004, h * 0.5, (x, y, 0.025), 'darkWood_beam', 5, uv=None),
            ball(0.03, (x, y, 0.025 + h * 0.55), 'wax_leafDark', 7, 4, 1.1)]


def bench(x, y, rz=0.0):
    out = [bx((0.07, 0.022, 0.005), (0, 0, 0.022), 'oak_frame', uv=None), bx((0.07, 0.004, 0.02), (0, 0.011, 0.036), 'oak_frame', uv=None)]
    for s in (-1, 1):
        out.append(bx((0.004, 0.022, 0.022), (s * 0.03, 0, 0.011), 'iron_black', uv=None))
    return place(out, (x, y, 0), rz)


def lantern_post(x, y, h=0.16):
    return [cyl(0.008, 0.012, (x, y, 0), 'iron_black', 6, uv=None), cyl(0.0035, h, (x, y, 0.012), 'iron_black', 6, uv=None),
            bx((0.018, 0.018, 0.026), (x, y, h + 0.012 + 0.013), 'emissive_lamp', uv=None),
            cyl(0.016, 0.014, (x, y, h + 0.038), 'iron_black', 4, r2=0.002, uv=None)]


def flag_banner(x, y, z, h, col='felt_rose', side=1):
    """立面上的垂直旗幟（鐵桿＋布）。"""
    return [bx((0.004, 0.03, 0.004), (x, y - 0.015, z), 'iron_black', uv=None),
            bx((0.004, 0.026, h), (x, y - 0.028, z - h / 2), col, uv=None)]


def body(w, d, h, mat, z0=0.0, cx=0.0, cy=0.0, bev=0.007):
    return bx((w, d, h), (cx, cy, z0 + h / 2), mat, bev=bev)


def plinth(w, d, h=0.03, cx=0.0, cy=0.0, mat='concrete_stone'):
    return bx((w + 0.02, d + 0.02, h), (cx, cy, h / 2), mat, bev=0.004)


def string_course(w, d, z, cx=0.0, cy=0.0, mat='concrete_stone'):
    return bx((w + 0.012, d + 0.012, 0.012), (cx, cy, z), mat, uv=None)


def timber(face, cx, cy, w, d, z0, h, mat='darkWood_beam'):
    """半木構造：立面上的木框（給旅店）。"""
    span = w if face in 'FB' else d
    parts = []
    n = 4
    for i in range(n + 1):
        u = -span / 2 + span * i / n
        parts.append((u, h / 2, [bx((0.012, 0.006, h), (0, -0.003, 0), mat, uv=None)]))
    parts.append((0, 0.006, [bx((span, 0.006, 0.012), (0, -0.003, 0), mat, uv=None)]))
    parts.append((0, h - 0.006, [bx((span, 0.006, 0.012), (0, -0.003, 0), mat, uv=None)]))
    if B.lod0():
        for i in range(n):
            u = -span / 2 + span * (i + 0.5) / n
            dg = bx((0.008, 0.006, math.hypot(span / n, h) * 0.98), (0, -0.003, 0), mat, uv=None)
            B.move(dg, rot_deg=(0, (1 if i % 2 else -1) * math.degrees(math.atan2(span / n, h)), 0))
            parts.append((u, h / 2, [dg]))
    return facade(face, cx, cy, w, d, z0, h, parts)


def clock_face(r, rim='brass_trim'):
    """鐘面（canvas_clock），原點在中心、正面 -Y。"""
    rm = B.cylinder('ck', r + 0.008, 0.012, (0, 0, 0), 16, M(rim)); B.move(rm, rot_deg=(90, 0, 0)); B.move(rm, loc=(0, 0.006 - 0.006, 0))
    fc = B.cylinder('cf', r, 0.004, (0, 0, 0), 16, M('canvas_clock')); B.move(fc, rot_deg=(90, 0, 0)); B.move(fc, loc=(0, -0.012, 0))
    B.uv_fit(fc, axis='Y')
    return [rm, fc]


# ───────────────────────── 十二種建築原型（t＝1 小屋、2 兩層、3 地標） ─────────────────────────
def b_theatre(t):
    o = []
    w, d = (0.56, 0.44, 0.74)[t - 1] if False else (0.56, 0.66, 0.78)[t - 1], (0.42, 0.5, 0.6)[t - 1]
    fl = (1, 2, 2)[t - 1]
    h = FH * fl + (0.0, 0.03, 0.08)[t - 1]
    cy = 0.02
    o.append(plinth(w, d, 0.025, 0, cy))
    o.append(body(w, d, h, 'plaster_rose', 0.025, 0, cy))
    z0 = 0.025
    if t >= 2:   # 舞台塔（後方高起的量體）
        fw, fd = w * 0.7, d * 0.45
        o.append(body(fw, fd, h * 0.55, 'plaster_wine', z0 + h, 0, cy + d * 0.25))
        o += gable(fw, fd, z0 + h + h * 0.55, 0.06, 'ceramic_roofSlate', 'plaster_wine', o=0.015, cy=cy + d * 0.25, along='X')
        o += windows_row('L', 0, cy, w, d, z0, 2, 0.04, 0.07, h * 0.55)
        o += windows_row('R', 0, cy, w, d, z0, 2, 0.04, 0.07, h * 0.55)
    # 立面：柱廊、拱門、跑馬燈雨棚、直立招牌、海報
    n = (2, 4, 6)[t - 1]
    span = w * 0.86
    for i in range(n):
        x = -span / 2 + span * i / (n - 1)
        o += column(x, cy - d / 2 - 0.03, z0, FH * (1.0 if t < 3 else 1.6), 0.012 if t < 3 else 0.016)
    o.append(bx((span + 0.05, 0.07, 0.022), (0, cy - d / 2 - 0.03, z0 + FH * (1.0 if t < 3 else 1.6) + 0.011), 'marble_white'))
    o += facade('F', 0, cy, w, d, z0, 0, [(0, 0, door(0.09 if t > 1 else 0.07, 0.12, leaf='velvet_wine', frame='brass_trim', style='arch', lamp=False))])
    if t >= 2:
        o += facade('F', 0, cy, w, d, z0, 0, [(s * 0.13, 0, door(0.06, 0.1, leaf='velvet_wine', frame='brass_trim', style='arch', lamp=False, step=False)) for s in (-1, 1)])
    # 跑馬燈雨棚：底面一排燈
    mz = z0 + 0.15
    mw = (0.22, 0.3, 0.36)[t - 1]
    if t < 3:
        o.append(bx((mw, 0.08, 0.03), (0, cy - d / 2 - 0.04, mz), 'lacquer_black'))
        o.append(bx((mw - 0.02, 0.004, 0.018), (0, cy - d / 2 - 0.081, mz), 'emissive_lamp', uv=None))
        if B.lod0():
            for i in range(9):
                o.append(ball(0.005, (-mw / 2 + 0.01 + (mw - 0.02) * i / 8, cy - d / 2 - 0.078, mz - 0.017), 'emissive_lamp', 4, 2))
    # 二樓：拱窗＋陽台
    if t >= 2:
        z2 = z0 + FH * (1.0 if t < 3 else 1.6) + 0.02
        o += windows_row('F', 0, cy, w, d, z2, (3, 5)[t - 2], 0.05, 0.09, 0.06, span=w * 0.7, style='arch', frame='brass_trim', sill=False)
        o.append(cornice(w, d, z0 + h - 0.02, 0, cy, 'marble_white', 1.2))
    else:
        o.append(cornice(w, d, z0 + h - 0.02, 0, cy, 'marble_white'))
        o += windows_row('F', 0, cy, w, d, z0, 2, 0.04, 0.05, 0.15, span=w * 0.75, style='round', frame='brass_trim', sill=False)
    # 直立招牌（劇院一眼認得的東西）
    sz0 = z0 + (0.1, 0.2, 0.28)[t - 1]
    sh = (0.12, 0.18, 0.22)[t - 1]
    vs = B.box('vs', (0.012, 0.05, sh), (w / 2 - 0.05, cy - d / 2 - 0.035, sz0 + sh / 2), M('canvas_marquee')); B.uv_fit(vs, axis='X'); o.append(vs)
    o.append(bx((0.018, 0.058, sh + 0.012), (w / 2 - 0.05 + 0.0005, cy - d / 2 - 0.035, sz0 + sh / 2), 'brass_trim', uv=None))
    # 海報框
    if B.lod0():
        o += facade('F', 0, cy, w, d, z0, 0, [(s * (w / 2 - 0.05), 0.07, sign_board(0.04, 0.06, 'canvas_poster', 'brass_trim', 0.008)) for s in (-1,)])
    # 屋頂
    if t == 3:
        o += dome(0.14, z0 + h, 'copper_roof', 16, drum=0.05, cy=cy - 0.05)
        for s in (-1, 1):
            o.append(cyl(0.012, 0.03, (s * (w / 2 - 0.03), cy - d / 2 + 0.03, z0 + h), 'concrete_stone', 8))
            o.append(ball(0.016, (s * (w / 2 - 0.03), cy - d / 2 + 0.03, z0 + h + 0.045), 'gold_leaf', 8, 5, 1.2))
        o += pediment(w * 0.55, z0 + h, 0.06, cy - d / 2 + 0.02)
    else:
        o += flat_roof(w, d, z0 + h, 'marble_white', 0, cy)
    # 街景：路燈、海報柱、花
    if B.lod0():
        o += lantern_post(-w / 2 + 0.02, cy - d / 2 - 0.13, 0.13)
        o += planter(w / 2 - 0.12, cy - d / 2 - 0.1, 0.06, 'lacquer_wine', 'pearl_rose')
        o += planter(-w / 2 + 0.12, cy - d / 2 - 0.1, 0.06, 'lacquer_wine', 'pearl_rose') if t > 1 else []
    return o


def b_antique(t):
    o = []
    w, d = (0.4, 0.46, 0.56)[t - 1], (0.4, 0.44, 0.5)[t - 1]
    fl = t + (0 if t < 3 else 0)
    h = FH * fl
    cy = 0.04
    o.append(plinth(w, d, 0.02, 0, cy))
    z0 = 0.02
    o.append(body(w, d, h, 'plaster_sage', z0, 0, cy))
    # 一樓：深色店面＋凸窗陳列
    o.append(bx((w + 0.006, d + 0.006, FH * 0.95), (0, cy, z0 + FH * 0.475), 'lacquer_green', bev=0.004))
    o += facade('F', 0, cy, w, d, z0, 0, [(-w * 0.22, 0, door(0.07, 0.12, leaf='lacquer_green', frame='brass_trim'))])
    bw = w * 0.42
    o.append(bx((bw, 0.05, 0.1), (w * 0.17, cy - d / 2 - 0.025, z0 + 0.075), 'lacquer_green', bev=0.004))
    o.append(bx((bw - 0.02, 0.004, 0.07), (w * 0.17, cy - d / 2 - 0.051, z0 + 0.08), 'emissive_window', uv=None))
    o.append(bx((0.004, 0.034, 0.07), (w * 0.17 - bw / 2 + 0.002, cy - d / 2 - 0.03, z0 + 0.08), 'emissive_window', uv=None))
    o.append(bx((0.004, 0.034, 0.07), (w * 0.17 + bw / 2 - 0.002, cy - d / 2 - 0.03, z0 + 0.08), 'emissive_window', uv=None))
    if B.lod0():
        for i in range(3):
            o.append(bx((0.004, 0.005, 0.07), (w * 0.17 - bw / 2 + bw * (i + 1) / 4, cy - d / 2 - 0.054, z0 + 0.08), 'brass_trim', uv=None))
        # 陳列：古董花瓶、鐘
        o.append(cyl(0.01, 0.03, (w * 0.08, cy - d / 2 - 0.03, z0 + 0.04), 'brass_trim', 8, uv=None))
        o.append(ball(0.012, (w * 0.25, cy - d / 2 - 0.03, z0 + 0.055), 'lacquer_teal', 8, 5))
    o += facade('F', 0, cy, w, d, z0, 0, [(w * 0.17, FH * 0.95, sign_board(bw + 0.03, 0.035, 'canvas_sign', 'lacquer_black'))])
    o += facade('F', 0, cy, w, d, z0, 0, [(-w / 2 + 0.005, FH * 1.0, hang_sign(0.05, 0.05))])
    o += awning(bw + 0.03, 0.06, 0.04, ('felt_cream', 'felt_green'))[0:0]
    for f in range(1, fl):
        zf = z0 + FH * f
        o += windows_row('F', 0, cy, w, d, zf, 2, 0.055, 0.09, FH * 0.5, style='rect', frame='lacquer_cream', shutters='lacquer_green', box='lacquer_green')
        o += windows_row('L', 0, cy, w, d, zf, 2, 0.045, 0.08, FH * 0.5)
        o += windows_row('R', 0, cy, w, d, zf, 2, 0.045, 0.08, FH * 0.5)
        o += windows_row('B', 0, cy, w, d, zf, 2, 0.045, 0.08, FH * 0.5)
        o.append(string_course(w, d, zf, 0, cy))
    o += windows_row('L', 0, cy, w, d, z0, 1, 0.045, 0.07, FH * 0.5, frame='brass_trim')
    o += windows_row('B', 0, cy, w, d, z0, 1, 0.045, 0.07, FH * 0.5)
    # 曼薩爾屋頂＋老虎窗
    rz = z0 + h
    mh = 0.11 if t > 1 else 0.09
    o += mansard(w, d, rz, mh, 'ceramic_roofSlate', 'concrete_dark', cy=cy)
    for s in ((-1, 1) if t > 1 else (0,)):
        dx = s * w * 0.22
        dw = 0.06
        o.append(bx((dw, 0.05, 0.07), (dx, cy - d / 2 + 0.05, rz + 0.05), 'plaster_sage'))
        o += hip(dw, 0.05, rz + 0.085, 0.03, 'ceramic_roofSlate', o=0.008, cx=dx, cy=cy - d / 2 + 0.05, ridge=0)
        o += place(window(0.032, 0.04, frame='lacquer_cream', sill=False, lintel=None), (dx, cy - d / 2 + 0.025, rz + 0.05))
    o += chimney(w * 0.3, cy + d * 0.25, rz + 0.04, 0.12 + 0.03 * t, 'concrete_brickDark')
    if t == 3:   # 轉角塔樓（尖頂）
        tx, ty = w / 2 - 0.03, cy - d / 2 + 0.03
        o.append(cyl(0.06, h + 0.04, (tx, ty, z0), 'plaster_sage', 12))
        o.append(cyl(0.068, 0.12, (tx, ty, z0 + h + 0.04), 'ceramic_roofSlate', 12, r2=0.0))
        o += [o_ for o_ in [cyl(0.004, 0.04, (tx, ty, z0 + h + 0.15), 'gold_leaf', 6, uv=None)]]
        o += facade('F', tx, ty + 0.06, 0.12, 0.12, z0, 0, [(0, FH * 1.5, window(0.03, 0.07, frame='lacquer_cream', sill=False, lintel=None)), (0, FH * 2.5, window(0.03, 0.07, frame='lacquer_cream', sill=False, lintel=None))])
    if B.lod0():
        o += planter(-w * 0.42, cy - d / 2 - 0.08, 0.05, 'lacquer_green', 'pearl_white')
        o += bench(w * 0.18, cy - d / 2 - 0.12)
    return o


def b_manor(t):
    o = []
    w, d = (0.56, 0.66, 0.78)[t - 1], (0.36, 0.4, 0.46)[t - 1]
    fl = (1, 2, 2)[t - 1]
    h = FH * fl + 0.02
    cy = 0.06
    z0 = 0.035
    o.append(plinth(w, d, z0, 0, cy))
    o.append(body(w, d, h, 'plaster_ivory', z0, 0, cy))
    for f in range(fl):
        zf = z0 + FH * f
        n = (4, 5, 6)[t - 1]
        o += windows_row('F', 0, cy, w, d, zf, n, 0.045, 0.1, FH * 0.55, span=w * 0.86, shutters='lacquer_green', box='lacquer_green' if f else None)
        o += windows_row('B', 0, cy, w, d, zf, n - 1, 0.045, 0.1, FH * 0.55)
        o += windows_row('L', 0, cy, w, d, zf, 2, 0.045, 0.1, FH * 0.55)
        o += windows_row('R', 0, cy, w, d, zf, 2, 0.045, 0.1, FH * 0.55)
        if f:
            o.append(string_course(w, d, zf, 0, cy))
    # 中央門廊：四柱＋山花
    pw = 0.2 if t > 1 else 0.14
    for i in range(4 if t > 1 else 2):
        x = -pw / 2 + pw * i / (3 if t > 1 else 1)
        o += column(x, cy - d / 2 - 0.05, z0, FH * (1.25 if t > 1 else 0.95), 0.011)
    pz = z0 + FH * (1.25 if t > 1 else 0.95)
    o.append(bx((pw + 0.05, 0.08, 0.016), (0, cy - d / 2 - 0.035, pz + 0.008), 'marble_white'))
    o += pediment(pw + 0.05, pz + 0.016, 0.05, cy - d / 2 - 0.035, depth=0.06)
    o += facade('F', 0, cy, w, d, z0, 0, [(0, 0, door(0.075, 0.13, leaf='walnut_door', frame='marble_white', style='arch', step=False))])
    o += steps(pw + 0.04, 3, cy - d / 2 - 0.0, 0.012, 0.03)
    # 門前的莊園名牌（石柱上的黃銅銘板）
    for s_ in (-1, 1):
        o.append(bx((0.03, 0.03, 0.07), (s_ * (pw / 2 + 0.06), cy - d / 2 - 0.16, 0.035), 'concrete_stone', bev=0.003))
        o.append(ball(0.012, (s_ * (pw / 2 + 0.06), cy - d / 2 - 0.16, 0.08), 'brass_trim', 6, 4))
    o += place(sign_board(0.1, 0.03, 'canvas_sign', 'brass_trim', 0.008), (pw / 2 + 0.06 + 0.07, cy - d / 2 - 0.16, 0.05))
    o.append(bx((0.006, 0.006, 0.05), (pw / 2 + 0.06 + 0.07, cy - d / 2 - 0.155, 0.025), 'iron_black', uv=None))
    o += hip(w, d, z0 + h, 0.12 + 0.02 * t, 'ceramic_roofSlate', o=0.03, cy=cy)
    o.append(cornice(w, d, z0 + h - 0.02, 0, cy, 'marble_white'))
    o += chimney(-w * 0.32, cy, z0 + h + 0.03, 0.13)
    o += chimney(w * 0.32, cy, z0 + h + 0.03, 0.13)
    if t == 3:   # 兩翼＋中央穹頂小塔
        for s in (-1, 1):
            ww, wd = 0.12, d * 0.8
            xw = s * (w / 2 + ww / 2 - 0.01)
            o.append(body(ww, wd, FH + 0.02, 'plaster_ivory', z0, xw, cy + 0.03))
            o += hip(ww, wd, z0 + FH + 0.02, 0.07, 'ceramic_roofSlate', o=0.02, cx=xw, cy=cy + 0.03, ridge=0.0)
            o += facade('F', xw, cy + 0.03, ww, wd, z0, 0, [(0, FH * 0.55, window(0.05, 0.1, style='arch', frame='lacquer_cream'))])
        o += dome(0.05, z0 + h + 0.14, 'copper_roof', 12, drum=0.04, cy=cy)
    if B.lod0():   # 規整花園：樹籬、圓錐樹、花
        for s in (-1, 1):
            o.append(bx((0.16, 0.035, 0.035), (s * (pw / 2 + 0.12), cy - d / 2 - 0.12, 0.0175), 'wax_leafDark', bev=0.008))
            o += shrub(s * (pw / 2 + 0.02), cy - d / 2 - 0.13, 0.03, 'wax_leaf', 'pearl_white')
            o.append(cyl(0.022, 0.1, (s * (w / 2 - 0.02), cy - d / 2 - 0.1, 0.01), 'wax_cypress', 8, r2=0.0, uv=None))
        o += lantern_post(-pw / 2 - 0.03, cy - d / 2 - 0.07, 0.12)
    return o


def b_gallery(t):
    o = []
    w, d = (0.5, 0.6, 0.74)[t - 1], (0.4, 0.46, 0.54)[t - 1]
    h = (0.2, 0.3, 0.34)[t - 1]
    cy = 0.04
    z0 = 0.05
    o += steps(w * 0.5, 3, cy - d / 2 + 0.002, 0.016, 0.03)
    o.append(bx((w + 0.03, d + 0.03, z0), (0, cy, z0 / 2), 'concrete_stone', bev=0.004))
    o.append(body(w, d, h, 'marble_white', z0, 0, cy))
    # 前方大拱窗與入口
    o += facade('F', 0, cy, w, d, z0, 0, [(0, 0, door(0.08, 0.13, leaf='lacquer_black', frame='brass_trim', style='arch', lamp=False, step=False))])
    n = (2, 2, 4)[t - 1]
    span = w * 0.8
    for i in range(n):
        u = -span / 2 + span * (i + 0.5) / n
        if abs(u) < 0.07:
            continue
        o += facade('F', 0, cy, w, d, z0, 0, [(u, h * 0.5, window(0.06, h * 0.55, style='arch', frame='brass_trim', sill=False))])
    o += windows_row('L', 0, cy, w, d, z0, 2, 0.06, h * 0.5, h * 0.5, style='arch', frame='brass_trim', sill=False)
    o += windows_row('R', 0, cy, w, d, z0, 2, 0.06, h * 0.5, h * 0.5, style='arch', frame='brass_trim', sill=False)
    o += windows_row('B', 0, cy, w, d, z0, 2, 0.06, h * 0.5, h * 0.5, style='arch', frame='brass_trim', sill=False)
    o += facade('F', 0, cy, w, d, z0, 0, [(0, min(h - 0.03, 0.16), sign_board(0.16, 0.026, 'canvas_sign', 'brass_trim', 0.008))])
    # 壁柱
    if B.lod0():
        for i in range(5):
            u = -w / 2 + 0.01 + (w - 0.02) * i / 4
            o += facade('F', 0, cy, w, d, z0, 0, [(u, h / 2, [bx((0.018, 0.012, h), (0, -0.006, 0), 'concrete_stone', uv=None)])])
    # 展覽布旗（看得出是美術館）
    for s in (-1, 1):
        o += facade('F', 0, cy, w, d, z0, 0, [(s * w * 0.3, h - 0.02, flag_banner(0, 0, 0, 0.12, 'felt_navy' if s < 0 else 'felt_rose'))])
    o.append(cornice(w, d, z0 + h - 0.024, 0, cy, 'concrete_stone', 1.3))
    if t == 1:
        o += flat_roof(w, d, z0 + h, 'marble_white', 0, cy)
        o.append(bx((w * 0.4, d * 0.4, 0.04), (0, cy, z0 + h + 0.02), 'clearGlass_green', uv=None))
    else:
        o += flat_roof(w, d, z0 + h, 'marble_white', 0, cy)
        # 天窗（玻璃山形）
        gw, gd = w * 0.6, d * 0.5
        o += gable(gw, gd, z0 + h + 0.012, 0.05, 'clearGlass_green', 'marble_white', o=0.0, cy=cy, along='X', t=0.008)
        o += pediment(w * 0.7, z0 + h, 0.07, cy - d / 2 + 0.02, 'marble_white', 0.05)
    if t == 3:   # 圓廳
        o.append(cyl(0.16, 0.06, (0, cy + d * 0.15, z0 + h), 'marble_white', 16))
        o += dome(0.15, z0 + h + 0.06, 'copper_roof', 16, cy=cy + d * 0.15)
    if B.lod0():   # 雕像＋樹
        o.append(bx((0.04, 0.04, 0.05), (-w / 2 + 0.04, cy - d / 2 - 0.12, 0.025), 'concrete_stone'))
        o.append(ball(0.016, (-w / 2 + 0.04, cy - d / 2 - 0.12, 0.07), 'marble_white', 8, 5, 1.4))
        o.append(cyl(0.012, 0.03, (-w / 2 + 0.04, cy - d / 2 - 0.12, 0.05), 'marble_white', 8))
        o += potted_tree(w / 2 - 0.04, cy - d / 2 - 0.12)
    return o


def b_teahouse(t):
    o = []
    w, d = (0.44, 0.52, 0.62)[t - 1], (0.38, 0.42, 0.48)[t - 1]
    fl = (1, 2, 2)[t - 1]
    cy = 0.05
    z0 = 0.03
    o.append(plinth(w + 0.04, d + 0.04, z0, 0, cy, 'oak_frame'))
    h1 = FH
    o.append(body(w, d, h1, 'plaster_blush', z0, 0, cy))
    # 木格門窗（圓窗＋格子）
    o += facade('F', 0, cy, w, d, z0, 0, [(0, 0, door(0.08, 0.12, leaf='oak_frame', frame='darkWood_beam', lamp=False))])
    o += facade('F', 0, cy, w, d, z0, 0, [(s * w * 0.3, FH * 0.55, window(0.07, 0.07, style='round', frame='darkWood_beam')) for s in (-1, 1)])
    o += windows_row('L', 0, cy, w, d, z0, 2, 0.06, 0.07, FH * 0.55, frame='darkWood_beam')
    o += windows_row('R', 0, cy, w, d, z0, 2, 0.06, 0.07, FH * 0.55, frame='darkWood_beam')
    o += windows_row('B', 0, cy, w, d, z0, 2, 0.06, 0.07, FH * 0.55, frame='darkWood_beam')
    # 四角木柱
    for sx in (-1, 1):
        for sy in (-1, 1):
            o.append(bx((0.018, 0.018, h1 * fl + (0.02 if fl > 1 else 0)), (sx * (w / 2 + 0.004), cy + sy * (d / 2 + 0.004), z0 + (h1 * fl) / 2), 'darkWood_beam', uv=None))
    # 曲簷屋頂：多層四坡＋翹角
    def eave_roof(ww, dd, zz, H, o_=0.06):
        out = hip(ww, dd, zz, H, 'ceramic_roofTeal', o=o_, cy=cy)
        if B.lod0():
            for sx in (-1, 1):
                for sy in (-1, 1):
                    hn = cyl(0.008, 0.05, (0, 0, 0), 'ceramic_roofTeal', 5, r2=0.0, uv=None)
                    B.move(hn, rot_deg=(sy * 50, -sx * 50, 0))
                    B.move(hn, loc=(sx * (ww / 2 + o_ - 0.006), cy + sy * (dd / 2 + o_ - 0.006), zz + 0.006))
                    out.append(hn)
                    out.append(bx((0.012, 0.012, 0.02), (sx * (ww / 2 + o_ - 0.03), cy + sy * (dd / 2 + o_ - 0.03), zz - 0.012), 'emissive_lamp', uv=None))
        return out
    o += eave_roof(w, d, z0 + h1, 0.07)
    if fl > 1:
        w2, d2 = w * 0.72, d * 0.72
        o.append(body(w2, d2, FH * 0.9, 'plaster_blush', z0 + h1 + 0.03, 0, cy))
        o += windows_row('F', 0, cy, w2, d2, z0 + h1 + 0.03, 3, 0.04, 0.06, FH * 0.45, frame='darkWood_beam', sill=False)
        o += windows_row('B', 0, cy, w2, d2, z0 + h1 + 0.03, 2, 0.04, 0.06, FH * 0.45, frame='darkWood_beam', sill=False)
        o += eave_roof(w2, d2, z0 + h1 + 0.03 + FH * 0.9, 0.08 if t == 2 else 0.06, 0.05)
    if t == 3:
        w3, d3 = w * 0.42, d * 0.42
        z3 = z0 + h1 + 0.03 + FH * 0.9 + 0.025
        o.append(body(w3, d3, FH * 0.7, 'plaster_blush', z3, 0, cy))
        o += windows_row('F', 0, cy, w3, d3, z3, 2, 0.03, 0.05, FH * 0.35, frame='darkWood_beam', sill=False)
        o += eave_roof(w3, d3, z3 + FH * 0.7, 0.1, 0.04)
        o.append(cyl(0.006, 0.07, (0, cy, z3 + FH * 0.7 + 0.1), 'gold_leaf', 6, uv=None))
    # 招牌（茶杯）＋門簾＋戶外茶座
    o += facade('F', 0, cy, w, d, z0, 0, [(0, FH * 0.86, sign_board(0.12, 0.035, 'canvas_sign', 'darkWood_beam'))])
    if B.lod0():
        for i in range(3):
            o += facade('F', 0, cy, w, d, z0, 0, [(-0.03 + 0.03 * i, 0.105, [bx((0.026, 0.003, 0.03), (0, -0.026, 0), 'felt_navy', uv=None)])])
        for s in (-1, 1):
            tx = s * w * 0.32
            ty = cy - d / 2 - 0.12
            o.append(cyl(0.025, 0.004, (tx, ty, 0.035), 'oak_frame', 10, uv=None))
            o.append(cyl(0.004, 0.035, (tx, ty, 0.0), 'iron_black', 5, uv=None))
            o.append(cyl(0.004, 0.09, (tx, ty, 0.039), 'oak_frame', 5, uv=None))
            o.append(cyl(0.05, 0.03, (tx, ty, 0.12), 'felt_rose' if s < 0 else 'felt_cream', 8, r2=0.0, uv=None))
        o += shrub(-w / 2 + 0.02, cy - d / 2 - 0.04, 0.03, 'wax_blossom')
    return o


def b_clocktower(t):
    o = []
    tw = (0.2, 0.24, 0.28)[t - 1]
    th = (0.32, 0.56, 0.82)[t - 1]
    cy = 0.04
    z0 = 0.03
    o.append(plinth(tw + 0.06, tw + 0.06, z0, 0, cy))
    # 底部附屋（鐘錶店）
    aw, ad = (0.42, 0.5, 0.6)[t - 1], 0.24
    o.append(body(aw, ad, FH, 'plaster_ochre', z0, 0, cy - 0.06))
    o += hip(aw, ad, z0 + FH, 0.06, 'ceramic_roofRed', o=0.025, cy=cy - 0.06)
    o += facade('F', 0, cy - 0.06, aw, ad, z0, 0, [(-0.12 if t > 1 else -0.1, 0, door(0.06, 0.11, frame='lacquer_cream'))])
    o += facade('F', 0, cy - 0.06, aw, ad, z0, 0, [(0.07, FH * 0.5, window(0.09, 0.08, frame='lacquer_cream', box='oak_frame'))])
    if t > 1:
        o += facade('F', 0, cy - 0.06, aw, ad, z0, 0, [(-0.2, FH * 0.5, window(0.05, 0.08, frame='lacquer_cream'))])
    o += facade('L', 0, cy - 0.06, aw, ad, z0, 0, [(0, FH * 0.5, window(0.05, 0.08, frame='lacquer_cream'))])
    o += facade('R', 0, cy - 0.06, aw, ad, z0, 0, [(0, FH * 0.5, window(0.05, 0.08, frame='lacquer_cream'))])
    o += facade('F', 0, cy - 0.06, aw, ad, z0, 0, [(0.07, FH * 0.92, sign_board(0.12, 0.03))])
    # 塔身
    tc = cy + 0.06
    o.append(body(tw, tw, th, 'concrete_brick', z0, 0, tc, 0.006))
    for f in range(1, int(th / 0.14)):
        o.append(string_course(tw, tw, z0 + 0.14 * f, 0, tc))
    for face in 'FBLR':
        for k in range(1, max(2, int(th / 0.14))):
            if z0 + 0.14 * k + 0.07 > z0 + th - 0.08:
                continue
            if k == 1 and face == 'F':
                continue
            o += facade(face, 0, tc, tw, tw, z0, 0, [(0, 0.14 * k + 0.07, window(0.03, 0.06, style='arch', frame='concrete_stone', sill=False, mull=1))])
    # 鐘室：四面鐘＋拱窗鐘樓
    cz = z0 + th
    ch = 0.12
    o.append(body(tw + 0.02, tw + 0.02, ch, 'concrete_stone', cz, 0, tc))
    for face in 'FBLR':
        o += facade(face, 0, tc, tw + 0.02, tw + 0.02, cz, 0, [(0, ch / 2, clock_face(tw * 0.32))])
    o.append(cornice(tw + 0.02, tw + 0.02, cz + ch - 0.02, 0, tc))
    bz = cz + ch
    if t >= 2:   # 開敞鐘樓：四角柱＋鐘
        bh = 0.1
        for sx in (-1, 1):
            for sy in (-1, 1):
                o.append(bx((0.03, 0.03, bh), (sx * (tw / 2 - 0.01), tc + sy * (tw / 2 - 0.01), bz + bh / 2), 'concrete_stone', uv=None))
        o.append(cyl(0.035, 0.05, (0, tc, bz + 0.03), 'brass_trim', 10, r2=0.015, uv=None))
        o.append(bx((tw + 0.03, tw + 0.03, 0.016), (0, tc, bz + bh + 0.008), 'concrete_stone', uv=None))
        bz += bh + 0.016
    sp = (0.14, 0.2, 0.3)[t - 1]
    o.append(cyl(tw * 0.72, sp, (0, tc, bz), 'ceramic_roofSlate', 8 if t < 3 else 8, r2=0.0))
    o[-1].rotation_euler = (0, 0, PI / 8)
    B.move(o[-1])
    uv_roof(o[-1])
    o.append(cyl(0.004, 0.06, (0, tc, bz + sp - 0.01), 'gold_leaf', 6, uv=None))
    o.append(ball(0.01, (0, tc, bz + sp + 0.05), 'gold_leaf', 8, 5))
    if t == 3:   # 角塔小尖頂
        for sx in (-1, 1):
            for sy in (-1, 1):
                o.append(cyl(0.02, 0.09, (sx * (tw / 2 + 0.005), tc + sy * (tw / 2 + 0.005), cz + ch), 'ceramic_roofSlate', 6, r2=0.0))
    if B.lod0():
        o += lantern_post(aw / 2 - 0.02, cy - 0.06 - ad / 2 - 0.08, 0.12)
        o += bench(-aw / 2 + 0.08, cy - 0.06 - ad / 2 - 0.1)
        o += shrub(aw / 2 + 0.03, tc, 0.035, 'wax_leaf', 'pearl_yellow')
    return o


def b_workshop(t):
    o = []
    w, d = (0.5, 0.6, 0.72)[t - 1], (0.38, 0.44, 0.5)[t - 1]
    h = (FH * 1.1, FH * 1.6, FH * 2.0)[t - 1]
    cy = 0.04
    z0 = 0.02
    o.append(plinth(w, d, z0, 0, cy, 'concrete_dark'))
    o.append(body(w, d, h, 'concrete_brick', z0, 0, cy))
    # 大木門（雙開＋鐵條）
    gw, gh = 0.13, 0.14
    o += facade('F', 0, cy, w, d, z0, 0, [(-w * 0.15, 0, door(gw, gh, leaf='oak_crate', frame='concrete_stone', style='arch', lamp=True))])
    if B.lod0():
        for k in (0.04, 0.1):
            o += facade('F', 0, cy, w, d, z0, 0, [(-w * 0.15, k, [bx((gw * 0.9, 0.006, 0.008), (0, -0.024, 0), 'iron_black', uv=None)])])
    o += facade('F', 0, cy, w, d, z0, 0, [(w * 0.25, FH * 0.55, window(0.1, 0.08, frame='lacquer_navy', mull=2))])
    o += windows_row('L', 0, cy, w, d, z0, 2, 0.06, 0.08, FH * 0.6, frame='lacquer_navy')
    o += windows_row('R', 0, cy, w, d, z0, 2, 0.06, 0.08, FH * 0.6, frame='lacquer_navy')
    o += windows_row('B', 0, cy, w, d, z0, 3, 0.06, 0.08, FH * 0.6, frame='lacquer_navy')
    if t > 1:
        o += windows_row('F', 0, cy, w, d, z0 + FH, 3, 0.07, 0.07, h - FH - 0.06, frame='lacquer_navy', style='arch', sill=False)
        o += windows_row('B', 0, cy, w, d, z0 + FH, 3, 0.07, 0.07, h - FH - 0.06, frame='lacquer_navy', style='arch', sill=False)
    # 鋸齒屋頂（北窗）
    n = (2, 3, 4)[t - 1]
    seg = d / n
    for i in range(n):
        y0 = cy - d / 2 + seg * i
        tri = [(0, 0), (seg, 0), (seg, 0.07)]
        p = B.extrude_outline('st', [(x, z0 + h + z) for x, z in tri], w + 0.02, M('ceramic_roofSlate'))
        B.move(p, rot_deg=(0, 0, 90)); B.move(p, loc=(0, y0, 0))
        uv_roof(p)
        o.append(p)
        o.append(bx((w - 0.02, 0.004, 0.05), (0, y0 + seg - 0.003, z0 + h + 0.034), 'emissive_window', uv=None))
    o += chimney(w / 2 - 0.05, cy + d / 2 - 0.06, z0 + h, (0.14, 0.2, 0.26)[t - 1], 'concrete_brickDark')
    o.append(cyl(0.02, 0.01, (w / 2 - 0.05, cy + d / 2 - 0.06, z0 + h + (0.14, 0.2, 0.26)[t - 1] + 0.012), 'iron_black', 8, uv=None))
    # 齒輪招牌（工坊的辨識物）
    gz = z0 + (h if t == 1 else FH) + (0.04 if t == 1 else 0.0)
    gear = B.cylinder('gr', 0.045, 0.012, (0, 0, 0), 12, M('brass_trim'))
    B.move(gear, rot_deg=(90, 0, 0))
    out = [gear]
    if B.lod0():
        for k in range(8):
            a = TAU8 = k * PI / 4
            tooth = bx((0.016, 0.012, 0.016), (math.cos(a) * 0.05, 0, math.sin(a) * 0.05), 'brass_trim', uv=None)
            B.move(tooth, rot_deg=(0, -math.degrees(a), 0))
            out.append(tooth)
    out.append(bx((0.03, 0.014, 0.03), (0, -0.002, 0), 'iron_black', uv=None))
    if t == 1:
        o += place(out, (w * 0.25, cy - d / 2 - 0.008, z0 + h + 0.03))
    else:
        o += place(out, (w / 2 + 0.004, cy - d / 2 + 0.06, z0 + FH + 0.04), 90)
    o += facade('F', 0, cy, w, d, z0, 0, [(w * 0.25, FH * 0.95, sign_board(0.14, 0.03, 'canvas_sign', 'iron_black'))])
    if t == 3:   # 水塔
        o += [cyl(0.006, 0.08, (sx * 0.04 - w * 0.25, cy + sy * 0.04, z0 + h + 0.07), 'iron_black', 5, uv=None) for sx in (-1, 1) for sy in (-1, 1)]
        o.append(cyl(0.06, 0.08, (-w * 0.25, cy, z0 + h + 0.15), 'oak_crate', 12))
        o.append(cyl(0.065, 0.04, (-w * 0.25, cy, z0 + h + 0.23), 'ceramic_roofSlate', 12, r2=0.0))
    o += planter(w * 0.06, cy - d / 2 - 0.06, 0.06, 'oak_crate', 'pearl_yellow')
    o += shrub(-w / 2 - 0.02, cy + d * 0.2, 0.04, 'wax_leafDark')
    if B.lod0():   # 木箱、桶、推車
        o.append(bx((0.045, 0.045, 0.045), (w / 2 - 0.05, cy - d / 2 - 0.08, 0.0225), 'oak_crate'))
        o.append(bx((0.035, 0.035, 0.035), (w / 2 - 0.1, cy - d / 2 - 0.07, 0.0175), 'oak_crate'))
        o.append(cyl(0.02, 0.05, (-w / 2 + 0.04, cy - d / 2 - 0.08, 0), 'oak_crate', 10))
        o += lantern_post(-w / 2 + 0.1, cy - d / 2 - 0.12, 0.12)
    return o


def b_greenhouse(t):
    o = []
    w, d = (0.46, 0.58, 0.72)[t - 1], (0.34, 0.4, 0.46)[t - 1]
    cy = 0.04
    z0 = 0.04
    h = (0.12, 0.15, 0.18)[t - 1]
    o.append(bx((w + 0.02, d + 0.02, z0), (0, cy, z0 / 2), 'concrete_brick', bev=0.004))
    # 鐵架玻璃屋：牆面玻璃＋白色鐵框
    o.append(bx((w, d, h), (0, cy, z0 + h / 2), 'clearGlass_green', uv=None))
    nf = int(w / 0.06)
    for i in range(nf + 1):
        x = -w / 2 + w * i / nf
        for s in (-1, 1):
            o.append(bx((0.008, 0.008, h), (x, cy + s * d / 2, z0 + h / 2), 'lacquer_white', uv=None))
    for s in (-1, 1):
        for k in range(3):
            y = cy - d / 2 + d * k / 2
            o.append(bx((0.008, 0.008, h), (s * w / 2, y, z0 + h / 2), 'lacquer_white', uv=None))
    for z in (z0 + 0.004, z0 + h):
        o.append(bx((w + 0.01, 0.01, 0.01), (0, cy - d / 2, z), 'lacquer_white', uv=None))
        o.append(bx((w + 0.01, 0.01, 0.01), (0, cy + d / 2, z), 'lacquer_white', uv=None))
        o.append(bx((0.01, d, 0.01), (-w / 2, cy, z), 'lacquer_white', uv=None))
        o.append(bx((0.01, d, 0.01), (w / 2, cy, z), 'lacquer_white', uv=None))
    # 拱頂（半圓柱玻璃＋肋）
    R = d / 2
    prof = [(math.cos(a) * R, math.sin(a) * R * 0.8) for a in [PI * i / 10 for i in range(11)]]
    outer = [(x * 1.0, z) for x, z in prof]
    inner = [(x * 0.96, z * 0.96) for x, z in reversed(prof)]
    arch = outer + inner
    ar = B.extrude_outline('ar', [(x, z0 + h + z) for x, z in arch], w, M('clearGlass_green'))
    B.move(ar, rot_deg=(0, 0, 90)); B.move(ar, loc=(0, cy, 0))
    o.append(ar)
    for i in range(nf + 1):
        x = -w / 2 + w * i / nf
        rib = B.extrude_outline('rb', [(px, z0 + h + pz) for px, pz in [(x_ * 1.02, z_ * 1.02) for x_, z_ in prof] + [(x_ * 0.98, z_ * 0.98) for x_, z_ in reversed(prof)]], 0.008, M('lacquer_white'))
        B.move(rib, rot_deg=(0, 0, 90)); B.move(rib, loc=(x, cy, 0))
        o.append(rib)
    # 室內植物（從玻璃看得到）＋室內燈
    for i in range(max(3, nf // 2)):
        x = -w / 2 + 0.05 + (w - 0.1) * i / max(2, nf // 2 - 1)
        o += shrub(x, cy + 0.04 * (1 if i % 2 else -1), 0.045, 'wax_leaf' if i % 2 else 'wax_leafLight', 'pearl_rose' if i % 3 == 0 else ('pearl_lilac' if i % 3 == 1 else 'pearl_yellow'), 1.2)
        for p in o[-4:]:
            B.move(p, loc=(0, 0, z0))
    if t >= 2:   # 中央棕櫚
        o.append(cyl(0.008, 0.18, (0, cy, z0), 'darkWood_beam', 6, uv=None))
        for k in range(5):
            a = k * TAU5 if False else k * 2 * PI / 5
            lf = bx((0.012, 0.09, 0.004), (0, 0.045, 0), 'wax_leafLight', uv=None)
            B.move(lf, rot_deg=(-25, 0, math.degrees(a)))
            B.move(lf, loc=(0, cy, z0 + 0.18))
            o.append(lf)
    o.append(bx((0.06, 0.03, 0.03), (0, cy + 0.0, z0 + h + R * 0.8 + 0.01), 'lacquer_white', uv=None))
    o.append(bx((0.02, 0.02, 0.016), (0, cy, z0 + h - 0.01), 'emissive_lamp', uv=None))
    # 前門（玻璃門＋小山牆）
    o += facade('F', 0, cy, w, d, z0, 0, [(0, 0, door(0.07, 0.11, leaf='lacquer_white', frame='lacquer_white', lamp=False, step=False, transom=False))])
    o += facade('F', 0, cy, w, d, z0, 0, [(0, h + 0.02, sign_board(0.1, 0.03, 'canvas_sign', 'lacquer_white'))])
    if t == 3:   # 側翼八角亭
        for s in (-1, 1):
            xw = s * (w / 2 + 0.07)
            o.append(cyl(0.08, z0, (xw, cy, 0), 'concrete_brick', 8))
            o.append(cyl(0.075, h, (xw, cy, z0), 'clearGlass_green', 8, uv=None))
            o.append(cyl(0.085, 0.1, (xw, cy, z0 + h), 'clearGlass_green', 8, r2=0.0, uv=None))
            o.append(ball(0.012, (xw, cy, z0 + h + 0.105), 'lacquer_white', 6, 4))
    # 花圃、澆水壺、盆栽
    if B.lod0():
        for s in (-1, 1):
            o.append(bx((0.14, 0.04, 0.02), (s * w * 0.28, cy - d / 2 - 0.06, 0.01), 'wax_soil', uv=None))
            for k in range(4):
                o.append(ball(0.012, (s * w * 0.28 - 0.05 + k * 0.033, cy - d / 2 - 0.06, 0.026), ('pearl_rose', 'pearl_white', 'pearl_lilac', 'pearl_coral')[k], 5, 3))
        o += potted_tree(-w / 2 - 0.02, cy - d / 2 - 0.1, 0.08)
    return o


def b_bookshop(t):
    o = []
    w, d = (0.42, 0.5, 0.6)[t - 1], (0.38, 0.42, 0.48)[t - 1]
    fl = t
    cy = 0.04
    z0 = 0.02
    h = FH * fl
    o.append(plinth(w, d, z0, 0, cy))
    o.append(body(w, d, h, 'plaster_lilac' if t > 1 else 'plaster_cream', z0, 0, cy))
    # 一樓店面：深綠木作、整面書牆櫥窗
    o.append(bx((w + 0.008, 0.02, FH * 0.92), (0, cy - d / 2 - 0.006, z0 + FH * 0.46), 'lacquer_navy', bev=0.003))
    o += facade('F', 0, cy, w, d, z0, 0, [(w * 0.3, 0, door(0.06, 0.12, leaf='lacquer_navy', frame='brass_trim', lamp=False, step=True))])
    sw = w * 0.5
    sx = -w * 0.14
    bk = B.box('bk', (sw, 0.004, 0.085), (sx, cy - d / 2 - 0.02, z0 + 0.075), M('canvas_books')); B.uv_fit(bk, axis='Y'); o.append(bk)
    o.append(bx((sw - 0.01, 0.003, 0.016), (sx, cy - d / 2 - 0.023, z0 + 0.128), 'emissive_window', uv=None))
    if B.lod0():
        o.append(bx((0.005, 0.006, 0.085), (sx, cy - d / 2 - 0.024, z0 + 0.075), 'brass_trim', uv=None))
    o += facade('F', 0, cy, w, d, z0, 0, [(0, FH * 0.93, sign_board(w * 0.8, 0.032, 'canvas_sign', 'brass_trim'))])
    o += place(awning(w * 0.86, 0.07, 0.04, ('felt_green', 'felt_cream')), (0, cy - d / 2 - 0.02, z0 + FH * 0.85))
    for f in range(1, fl):
        zf = z0 + FH * f
        o += windows_row('F', 0, cy, w, d, zf, 3, 0.05, 0.09, FH * 0.5, frame='lacquer_cream', box='lacquer_navy' if f == 1 else None)
        o += windows_row('B', 0, cy, w, d, zf, 2, 0.05, 0.09, FH * 0.5)
        o += windows_row('L', 0, cy, w, d, zf, 2, 0.04, 0.08, FH * 0.5)
        o += windows_row('R', 0, cy, w, d, zf, 2, 0.04, 0.08, FH * 0.5)
        o.append(string_course(w, d, zf, 0, cy))
    o += windows_row('L', 0, cy, w, d, z0, 1, 0.05, 0.08, FH * 0.5, frame='lacquer_navy')
    o += windows_row('B', 0, cy, w, d, z0, 2, 0.05, 0.08, FH * 0.5)
    # 複折式（Gambrel）屋頂：兩段坡
    rz = z0 + h
    a = d / 2 + 0.025
    prof = [(-a, rz - 0.005), (-a * 0.62, rz + 0.09), (0, rz + 0.13), (a * 0.62, rz + 0.09), (a, rz - 0.005), (a - 0.016, rz - 0.005), (a * 0.62 - 0.012, rz + 0.076), (0, rz + 0.114), (-a * 0.62 + 0.012, rz + 0.076), (-a + 0.016, rz - 0.005)]
    rf = B.extrude_outline('gm', prof, w + 0.04, M('ceramic_roofPlum'))
    B.move(rf, rot_deg=(0, 0, 90)); B.move(rf, loc=(0, cy, 0)); uv_roof(rf)
    o.append(rf)
    gab = [(-a + 0.02, rz), (-a * 0.62 + 0.01, rz + 0.085), (0, rz + 0.122), (a * 0.62 - 0.01, rz + 0.085), (a - 0.02, rz)]
    for s in (-1, 1):
        g = B.extrude_outline('gw', gab, 0.01, M('plaster_lilac' if t > 1 else 'plaster_cream'))
        B.move(g, rot_deg=(0, 0, 90)); B.move(g, loc=(s * (w / 2 - 0.006), cy, 0)); B.uv_box(g, UV)
        o.append(g)
        o += place(window(0.04, 0.05, style='round', frame='lacquer_cream', sill=False, lintel=None), (s * (w / 2 + 0.0), cy, rz + 0.06), 90 * s)
    o += chimney(-w * 0.3, cy + 0.06, rz + 0.06, 0.1)
    if t == 3:   # 閱覽塔（八角）
        tx = w / 2 - 0.05
        ty = cy - d / 2 + 0.05
        o.append(cyl(0.07, h + 0.1, (tx, ty, z0), 'plaster_lilac', 8))
        o.append(cyl(0.08, 0.12, (tx, ty, z0 + h + 0.1), 'ceramic_roofPlum', 8, r2=0.0))
        for k in range(4):
            a_ = k * PI / 2 - PI / 2
            o += place(window(0.03, 0.06, style='arch', frame='lacquer_cream', sill=False, lintel=None), (tx + math.cos(a_) * 0.066, ty + math.sin(a_) * 0.066, z0 + h + 0.03), math.degrees(a_) + 90)
    if B.lod0():   # 門口書車、長椅、路燈
        o.append(bx((0.07, 0.035, 0.035), (-w * 0.14, cy - d / 2 - 0.08, 0.025), 'oak_frame'))
        for k in range(5):
            o.append(bx((0.008, 0.026, 0.02), (-w * 0.14 - 0.024 + k * 0.012, cy - d / 2 - 0.08, 0.052), ('felt_rose', 'felt_navy', 'felt_ochre', 'felt_green', 'felt_plum')[k], uv=None))
        o += lantern_post(w / 2 - 0.02, cy - d / 2 - 0.1, 0.12)
    return o


def b_inn(t):
    o = []
    w, d = (0.46, 0.56, 0.66)[t - 1], (0.38, 0.44, 0.5)[t - 1]
    fl = (1, 2, 3)[t - 1]
    cy = 0.04
    z0 = 0.03
    o.append(plinth(w, d, z0, 0, cy, 'concrete_stone'))
    # 一樓石砌、二樓以上半木構造外推
    o.append(body(w, d, FH, 'concrete_stone', z0, 0, cy))
    o += facade('F', 0, cy, w, d, z0, 0, [(0, 0, door(0.075, 0.12, leaf='walnut_door', frame='darkWood_beam', style='arch'))])
    o += facade('F', 0, cy, w, d, z0, 0, [(s * w * 0.3, FH * 0.5, window(0.07, 0.07, frame='darkWood_beam', box='oak_frame')) for s in (-1, 1)])
    o += windows_row('L', 0, cy, w, d, z0, 2, 0.05, 0.07, FH * 0.5, frame='darkWood_beam')
    o += windows_row('R', 0, cy, w, d, z0, 2, 0.05, 0.07, FH * 0.5, frame='darkWood_beam')
    o += windows_row('B', 0, cy, w, d, z0, 2, 0.05, 0.07, FH * 0.5, frame='darkWood_beam')
    zt = z0 + FH
    for f in range(1, fl):
        jw, jd = w + 0.03, d + 0.03
        zf = z0 + FH * f
        o.append(body(jw, jd, FH, 'plaster_cream', zf, 0, cy, 0.004))
        for face in 'FBLR':
            o += timber(face, 0, cy, jw, jd, zf, FH)
        o += windows_row('F', 0, cy, jw, jd, zf, 3, 0.045, 0.07, FH * 0.5, frame='darkWood_beam', box='oak_frame', mull=2)
        o += windows_row('B', 0, cy, jw, jd, zf, 2, 0.045, 0.07, FH * 0.5, frame='darkWood_beam')
        o += windows_row('L', 0, cy, jw, jd, zf, 2, 0.045, 0.07, FH * 0.5, frame='darkWood_beam')
        o += windows_row('R', 0, cy, jw, jd, zf, 2, 0.045, 0.07, FH * 0.5, frame='darkWood_beam')
        zt = zf + FH
    # 陡山形屋頂＋兩支煙囪
    o += gable(w + (0.03 if fl > 1 else 0), d + (0.03 if fl > 1 else 0), zt, 0.15 + 0.02 * t, 'ceramic_roofRed', 'plaster_cream' if fl > 1 else 'concrete_stone', o=0.03, cy=cy, along='X')
    o += chimney(-w * 0.32, cy + 0.05, zt + 0.02, 0.17 + 0.02 * t, 'concrete_stone')
    if t >= 2:
        o += chimney(w * 0.32, cy - 0.05, zt + 0.02, 0.15 + 0.02 * t, 'concrete_stone')
        # 陽台（花台）
        o.append(bx((w * 0.5, 0.05, 0.01), (0, cy - d / 2 - 0.04, zt - FH * 1.0 + 0.002), 'darkWood_beam', uv=None))
        if B.lod0():
            for i in range(9):
                o.append(bx((0.004, 0.004, 0.03), (-w * 0.25 + w * 0.5 * i / 8, cy - d / 2 - 0.062, zt - FH + 0.02), 'darkWood_beam', uv=None))
            o.append(bx((w * 0.5, 0.006, 0.006), (0, cy - d / 2 - 0.062, zt - FH + 0.036), 'darkWood_beam', uv=None))
    # 掛牌（床與酒杯）＋馬車燈＋酒桶
    o += facade('F', 0, cy, w, d, z0, 0, [(-w / 2 + 0.01, FH * 0.95, hang_sign(0.06, 0.06))])
    if t == 3:   # 側邊馬廄小屋
        o.append(body(0.14, d * 0.7, FH * 0.8, 'concrete_stone', z0, w / 2 + 0.06, cy + 0.04))
        o += gable(0.14, d * 0.7, z0 + FH * 0.8, 0.06, 'ceramic_roofRed', 'concrete_stone', o=0.015, cx=w / 2 + 0.06, cy=cy + 0.04, along='Y')
        o += facade('F', w / 2 + 0.06, cy + 0.04, 0.14, d * 0.7, z0, 0, [(0, 0, door(0.08, 0.1, leaf='oak_crate', frame='darkWood_beam', lamp=False))])
    if B.lod0():
        o.append(cyl(0.02, 0.045, (w * 0.42, cy - d / 2 - 0.06, 0), 'oak_crate', 10))
        o.append(cyl(0.02, 0.045, (w * 0.42 - 0.045, cy - d / 2 - 0.06, 0), 'oak_crate', 10))
        o += lantern_post(-w * 0.18, cy - d / 2 - 0.1, 0.12)
        o += shrub(w * 0.15, cy - d / 2 - 0.06, 0.028, 'wax_leaf', 'pearl_rose')
    return o


def b_station(t):
    o = []
    w, d = (0.62, 0.72, 0.84)[t - 1], (0.3, 0.34, 0.4)[t - 1]
    cy = 0.08
    z0 = 0.035
    h = (FH * 1.1, FH * 1.4, FH * 1.6)[t - 1]
    o.append(plinth(w, d, z0, 0, cy))
    o.append(body(w, d, h, 'concrete_brick', z0, 0, cy))
    # 前方月台雨棚（鑄鐵柱）
    cw, cd = w + 0.04, 0.16
    for i in range(5):
        x = -cw / 2 + 0.02 + (cw - 0.04) * i / 4
        o.append(cyl(0.006, FH * 0.95, (x, cy - d / 2 - cd + 0.02, z0), 'iron_black', 6, uv=None))
    can = bx((cw, cd + 0.02, 0.012), (0, cy - d / 2 - cd / 2 + 0.008, z0 + FH * 0.95 + 0.006), 'ceramic_roofGreen', uv=None)
    B.move(can, rot_deg=(-6, 0, 0)); uv_roof(can)
    o.append(can)
    o.append(bx((cw, 0.006, 0.02), (0, cy - d / 2 - cd + 0.012, z0 + FH * 0.95 - 0.012), 'lacquer_cream', uv=None))
    # 拱窗列＋中央大鐘
    n = (4, 5, 6)[t - 1]
    o += windows_row('F', 0, cy, w, d, z0, n, 0.05, 0.1, FH * 0.55, span=w * 0.88, style='arch', frame='lacquer_cream')
    o += windows_row('B', 0, cy, w, d, z0, n, 0.05, 0.1, FH * 0.55, span=w * 0.88, style='arch', frame='lacquer_cream')
    o += windows_row('L', 0, cy, w, d, z0, 1, 0.05, 0.1, FH * 0.55, style='arch', frame='lacquer_cream')
    o += windows_row('R', 0, cy, w, d, z0, 1, 0.05, 0.1, FH * 0.55, style='arch', frame='lacquer_cream')
    o += hip(w, d, z0 + h, 0.08, 'ceramic_roofSlate', o=0.025, cy=cy)
    o.append(cornice(w, d, z0 + h - 0.02, 0, cy))
    # 中央鐘樓山牆
    gw = 0.16
    o.append(body(gw, d + 0.02, h + 0.1, 'concrete_brick', z0, 0, cy))
    o += gable(gw, d + 0.02, z0 + h + 0.1, 0.07, 'ceramic_roofSlate', 'concrete_brick', o=0.015, cy=cy, along='Y')
    o += facade('F', 0, cy, gw, d + 0.02, z0, 0, [(0, h + 0.04, clock_face(0.035))])
    o += facade('F', 0, cy, gw, d + 0.02, z0, 0, [(0, 0, door(0.08, 0.13, leaf='lacquer_green', frame='lacquer_cream', style='arch', lamp=False))])
    o += facade('F', 0, cy, w, d, z0, 0, [(-w * 0.3, h - 0.025, sign_board(0.14, 0.03, 'canvas_sign', 'lacquer_green'))])
    if t >= 2:   # 拱形車棚（後方）
        R = d * 0.6
        prof = [(math.cos(a) * R, math.sin(a) * R * 0.7) for a in [PI * i / 10 for i in range(11)]]
        arch = [(x, z) for x, z in prof] + [(x * 0.95, z * 0.95) for x, z in reversed(prof)]
        sh = B.extrude_outline('sh', [(x, z0 + h * 0.6 + z) for x, z in arch], w * (0.7 if t == 2 else 0.9), M('clearGlass_green'))
        B.move(sh, rot_deg=(0, 0, 90)); B.move(sh, loc=(0, cy + d / 2 + R * 0.4, 0))
        o.append(sh)
        for k in range(5 if t == 2 else 7):
            x = -w * (0.35 if t == 2 else 0.45) + w * (0.7 if t == 2 else 0.9) * k / (4 if t == 2 else 6)
            rib = B.extrude_outline('rb', [(px, z0 + h * 0.6 + pz) for px, pz in [(x_ * 1.03, z_ * 1.03) for x_, z_ in prof] + [(x_, z_) for x_, z_ in reversed(prof)]], 0.008, M('iron_black'))
            B.move(rib, rot_deg=(0, 0, 90)); B.move(rib, loc=(x, cy + d / 2 + R * 0.4, 0))
            o.append(rib)
    if t == 3:   # 兩側塔樓
        for s in (-1, 1):
            o.append(body(0.08, 0.08, h + 0.14, 'concrete_brick', z0, s * (w / 2 - 0.02), cy - d / 2 + 0.03))
            o += hip(0.08, 0.08, z0 + h + 0.14, 0.08, 'ceramic_roofSlate', o=0.01, cx=s * (w / 2 - 0.02), cy=cy - d / 2 + 0.03, ridge=0)
    for s_ in (-1, 1):   # 月台花箱
        o += planter(s_ * (w / 2 - 0.06), cy - d / 2 - 0.035, 0.06, 'lacquer_green', 'pearl_rose')
        o += potted_tree(s_ * (w / 2 + 0.02), cy + 0.02, 0.08)
    # 鐵軌（地面上兩條軌道＋枕木）
    if B.lod0():
        for i in range(10):
            o.append(bx((0.012, 0.05, 0.004), (-w / 2 + w * i / 9, cy - d / 2 - cd - 0.06, 0.002), 'darkWood_beam', uv=None))
        for s in (-1, 1):
            o.append(bx((w + 0.04, 0.005, 0.006), (0, cy - d / 2 - cd - 0.06 + s * 0.015, 0.007), 'iron_black', uv=None))
        o += bench(-w * 0.2, cy - d / 2 - 0.05)
        o += bench(w * 0.2, cy - d / 2 - 0.05)
    return o


def b_bank(t):
    o = []
    w, d = (0.5, 0.6, 0.72)[t - 1], (0.42, 0.48, 0.54)[t - 1]
    h = (0.2, 0.3, 0.38)[t - 1]
    cy = 0.03
    z0 = 0.05
    o.append(bx((w + 0.03, d + 0.03, z0), (0, cy, z0 / 2), 'concrete_stone', bev=0.004))
    o += steps(w * 0.7, 4, cy - d / 2 - 0.005, 0.0125, 0.022)
    o.append(body(w, d, h, 'concrete_stone', z0, 0, cy))
    # 粗石砌線（橫溝）
    if B.lod0():
        for k in range(1, int(h / 0.04)):
            o.append(bx((w + 0.006, d + 0.006, 0.005), (0, cy, z0 + 0.04 * k), 'concrete_dark', uv=None))
    # 柱廊＋山花
    n = (4, 6, 6)[t - 1]
    span = w * 0.78
    ch = h * 0.85
    for i in range(n):
        x = -span / 2 + span * i / (n - 1)
        o += column(x, cy - d / 2 - 0.035, z0, ch, 0.014 + 0.002 * t)
    o.append(bx((span + 0.06, 0.08, 0.024), (0, cy - d / 2 - 0.025, z0 + ch + 0.012), 'marble_white'))
    o += pediment(span + 0.06, z0 + ch + 0.024, 0.06 + 0.01 * t, cy - d / 2 - 0.025, 'marble_white', 0.07)
    if B.lod0():   # 山花裡的金幣徽記
        cn = B.cylinder('cn', 0.02, 0.006, (0, 0, 0), 12, M('gold_leaf')); B.move(cn, rot_deg=(90, 0, 0)); B.move(cn, loc=(0, cy - d / 2 - 0.063, z0 + ch + 0.05))
        o.append(cn)
    o += facade('F', 0, cy, w, d, z0, 0, [(0, 0, door(0.085, 0.14, leaf='brass_trim', frame='marble_white', lamp=False, step=False))])
    o += windows_row('F', 0, cy, w, d, z0, 2, 0.05, 0.1, h * 0.45, span=w * 0.45, frame='iron_black', sill=True)
    o += windows_row('L', 0, cy, w, d, z0, 3 if t > 1 else 2, 0.045, 0.11, h * 0.5, frame='iron_black')
    o += windows_row('R', 0, cy, w, d, z0, 3 if t > 1 else 2, 0.045, 0.11, h * 0.5, frame='iron_black')
    o += windows_row('B', 0, cy, w, d, z0, 3, 0.045, 0.11, h * 0.5, frame='iron_black')
    o.append(cornice(w, d, z0 + h - 0.024, 0, cy, 'marble_white', 1.3))
    o += flat_roof(w, d, z0 + h, 'marble_white', 0, cy)
    o += facade('F', 0, cy, w, d, z0, 0, [(0, h - 0.012, sign_board(w * 0.5, 0.028, 'canvas_sign', 'brass_trim', 0.008))])
    if t == 3:
        o += dome(0.13, z0 + h, 'copper_roof', 16, drum=0.06, cy=cy + 0.05)
    elif t == 2:
        o.append(bx((w * 0.4, d * 0.4, 0.05), (0, cy + 0.05, z0 + h + 0.025), 'concrete_stone', bev=0.004))
        o += hip(w * 0.4, d * 0.4, z0 + h + 0.05, 0.05, 'copper_roof', o=0.01, cy=cy + 0.05, ridge=0)
    if B.lod0():   # 門口兩盞燈柱＋盆栽
        for s in (-1, 1):
            o += lantern_post(s * (span / 2 + 0.06), cy - d / 2 - 0.08, 0.1)
            o += potted_tree(s * (w / 2 - 0.01), cy - d / 2 - 0.12, 0.07)
    return o


BUILDINGS = {
    'theatre': b_theatre, 'antique': b_antique, 'manor': b_manor, 'gallery': b_gallery, 'teahouse': b_teahouse,
    'clocktower': b_clocktower, 'workshop': b_workshop, 'greenhouse': b_greenhouse, 'bookshop': b_bookshop,
    'inn': b_inn, 'station': b_station, 'bank': b_bank,
}


def make_building(key, lod):
    def build():
        objs = []
        if True:
            B.set_lod(lod)
            for t in (1, 2, 3):
                parts = [p for p in BUILDINGS[key](t) if p is not None]
                o = B.join(parts, 'SM_%s_S%d%s' % (key.capitalize(), t, '_L1' if lod else ''))
                fin(o)
                o['w3d'] = {'unit': 'tile', 'kind': key, 'size': t, 'lod': lod}
                objs.append(o)
        B.set_lod(0)
        return objs, dict(max_tris=6000, closed=False, layout=(3, 1.0, 1.0))
    return build


# ───────────────────────── 地塊與特殊地塊 ─────────────────────────
def plate(top_mat, name, edge='concrete_stone', curb=True):
    """地塊板：0.92 見方石板（倒角）＋頂面嵌一塊草地／鋪面。原點在板頂面中心（z=0 是頂面）。"""
    s = 0.92
    p = bx((s, s, 0.06), (0, 0, -0.03), edge, bev=0.012, seg=2)
    top = bx((s - 0.07, s - 0.07, 0.01), (0, 0, 0.002), top_mat, bev=0.004)
    parts = [p, top]
    o = B.join(parts, name)
    fin(o)
    return o


def t_start():
    o = []
    # 玫瑰拱門＋兩根石柱＋鍍金星
    for s in (-1, 1):
        o.append(bx((0.07, 0.07, 0.3), (s * 0.28, 0, 0.15), 'concrete_stone', bev=0.006))
        o.append(bx((0.09, 0.09, 0.02), (s * 0.28, 0, 0.31), 'marble_white', uv=None))
        o.append(ball(0.03, (s * 0.28, 0, 0.35), 'gold_leaf', 10, 6))
    prof = [(math.cos(a) * 0.28, math.sin(a) * 0.12) for a in [PI * i / 12 for i in range(13)]]
    arc = [(x * 1.06, z * 1.06 + 0.3) for x, z in prof] + [(x * 0.94, z * 0.94 + 0.3) for x, z in reversed(prof)]
    ar = B.extrude_outline('arc', arc, 0.04, M('iron_black')); o.append(ar)
    if B.lod0():
        for i in range(14):
            a = PI * i / 13
            o.append(ball(0.022, (math.cos(a) * 0.28, 0, math.sin(a) * 0.12 + 0.3), 'wax_leafDark', 6, 4))
            if i % 2 == 0:
                o.append(ball(0.012, (math.cos(a) * 0.28, -0.02, math.sin(a) * 0.12 + 0.31), 'pearl_rose', 5, 3))
    sg = sign_board(0.22, 0.06, 'canvas_sign', 'brass_trim')
    o += place(sg, (0, -0.03, 0.47))
    # 地面金色箭頭
    arrow = B.extrude_outline('ar', [(-0.06, 0), (0.06, 0), (0.06, 0.14), (0.12, 0.14), (0, 0.26), (-0.12, 0.14), (-0.06, 0.14)], 0.006, M('gold_leaf'), axis='Z')
    B.move(arrow, rot_deg=(0, 0, 90)); B.move(arrow, loc=(-0.13, -0.24, 0.004))
    o.append(arrow)
    return o


def t_shop():
    o = []
    # 市集攤：木攤台、條紋篷、貨箱、吊燈
    o.append(bx((0.42, 0.18, 0.1), (0, 0.05, 0.05), 'oak_frame', bev=0.004))
    o.append(bx((0.44, 0.2, 0.012), (0, 0.05, 0.106), 'walnut_door'))
    for sx in (-1, 1):
        for sy in (-1, 1):
            o.append(bx((0.014, 0.014, 0.26), (sx * 0.2, 0.05 + sy * 0.08, 0.13), 'walnut_door', uv=None))
    o += place(awning(0.48, 0.24, 0.07, ('felt_cream', 'felt_rose'), 10), (0, 0.17, 0.3))
    if B.lod0():
        for i, c in enumerate(('pearl_coral', 'pearl_yellow', 'pearl_rose', 'wax_leafLight', 'pearl_lilac')):
            x = -0.16 + i * 0.08
            o.append(bx((0.06, 0.06, 0.03), (x, 0.0, 0.127), 'oak_crate'))
            for k in range(3):
                o.append(ball(0.012, (x - 0.015 + k * 0.015, 0.0, 0.148), c, 5, 3))
        o.append(bx((0.03, 0.03, 0.04), (0, -0.02, 0.27), 'emissive_lamp', uv=None))
    o += place(sign_board(0.18, 0.045, 'canvas_sign', 'walnut_door'), (0, -0.05, 0.215))
    return o


def t_event():
    o = []
    # 占卜亭：八角基座、絲絨帳、水晶球、星形尖頂
    o.append(cyl(0.18, 0.04, (0, 0.02, 0), 'concrete_stone', 8))
    o.append(cyl(0.15, 0.2, (0, 0.02, 0.04), 'velvet_wine', 8, r2=0.12))
    o.append(cyl(0.17, 0.14, (0, 0.02, 0.24), 'ceramic_roofPlum', 8, r2=0.0))
    o[-1].rotation_euler = (0, 0, PI / 8); B.move(o[-1]); uv_roof(o[-1])
    o.append(cyl(0.005, 0.06, (0, 0.02, 0.37), 'gold_leaf', 6, uv=None))
    star = B.extrude_outline('st', [(math.cos(a) * (0.04 if i % 2 == 0 else 0.017), math.sin(a) * (0.04 if i % 2 == 0 else 0.017) + 0.46) for i, a in enumerate([PI / 2 + k * PI / 5 for k in range(10)])], 0.01, M('gold_leaf'))
    B.move(star, loc=(0, 0.02, 0)); o.append(star)
    # 正面開口：發光的水晶球
    o.append(bx((0.1, 0.02, 0.12), (0, -0.115, 0.11), 'lacquer_black', uv=None))
    o.append(ball(0.035, (0, -0.13, 0.12), 'emissive_portal', 10, 6))
    o += place(sign_board(0.14, 0.04, 'canvas_sign', 'gold_leaf'), (0, -0.14, 0.215))
    if B.lod0():
        for s in (-1, 1):
            o += place(lantern_post(0, 0, 0.18), (s * 0.27, -0.2, 0))
    return o


def t_chest():
    o = []
    # 寶箱：木箱、鐵條、弧形蓋、半開露出金光
    o.append(bx((0.24, 0.16, 0.1), (0, 0, 0.07), 'oak_crate', bev=0.006))
    lid = B.extrude_outline('ld', [(math.cos(a) * 0.08, math.sin(a) * 0.05) for a in [PI * i / 8 for i in range(9)]], 0.24, M('oak_crate'))
    B.move(lid, rot_deg=(0, 0, 90)); B.move(lid, loc=(0, -0.08, 0)); B.move(lid, rot_deg=(-28, 0, 0)); B.move(lid, loc=(0, 0.08, 0.12))
    B.uv_box(lid, UV); o.append(lid)
    for x in (-0.09, 0, 0.09):
        o.append(bx((0.016, 0.166, 0.104), (x, 0, 0.07), 'iron_black', uv=None))
    o.append(bx((0.22, 0.14, 0.01), (0, 0, 0.125), 'emissive_lamp', uv=None))
    if B.lod0():
        for i in range(6):
            o.append(B.cylinder('cn', 0.016, 0.005, (-0.06 + 0.024 * i, -0.02 + 0.01 * (i % 2), 0.13 + 0.005 * (i % 3)), 10, M('gold_leaf')))
        for i in range(4):
            o.append(B.cylinder('cn', 0.016, 0.005, (-0.15 + 0.03 * i, -0.14, 0.0 + 0.004 * i), 10, M('gold_leaf')))
    o.append(bx((0.03, 0.01, 0.03), (0, -0.085, 0.1), 'brass_trim', uv=None))
    o.append(bx((0.3, 0.22, 0.02), (0, 0, 0.01), 'concrete_stone', bev=0.004))
    return o


def t_station():
    o = []
    # 月台：石台、鐵軌、站牌、鑄鐵燈、小候車亭
    o.append(bx((0.8, 0.26, 0.04), (0, 0.15, 0.02), 'concrete_stone', bev=0.004))
    o.append(bx((0.8, 0.02, 0.006), (0, 0.03, 0.041), 'pearl_yellow', uv=None))
    for i in range(12):
        o.append(bx((0.014, 0.09, 0.005), (-0.38 + 0.069 * i, -0.15, 0.0025), 'darkWood_beam', uv=None))
    for s in (-1, 1):
        o.append(bx((0.82, 0.008, 0.008), (0, -0.15 + s * 0.028, 0.009), 'iron_black', uv=None))
    # 候車亭
    for s in (-1, 1):
        o.append(cyl(0.006, 0.18, (s * 0.12, 0.08, 0.04), 'iron_black', 6, uv=None))
    can = bx((0.32, 0.16, 0.01), (0, 0.15, 0.225), 'ceramic_roofGreen', uv=None); B.move(can, rot_deg=(-8, 0, 0)); B.move(can, loc=(0, 0, 0)); uv_roof(can)
    o.append(can)
    o.append(bx((0.28, 0.008, 0.12), (0, 0.24, 0.11), 'clearGlass_green', uv=None))
    o += bench(0, 0.18, 0)
    for p in o[-4:]:
        B.move(p, loc=(0, 0, 0.04))
    o += place(sign_board(0.16, 0.045, 'canvas_sign', 'lacquer_green'), (0.28, 0.08, 0.2))
    o.append(cyl(0.005, 0.18, (0.28, 0.09, 0.04), 'iron_black', 6, uv=None))
    o += lantern_post(-0.3, 0.1, 0.16)
    for p in o[-4:]:
        B.move(p, loc=(0, 0, 0.04))
    return o


def t_rest():
    o = []
    # 涼亭：六角亭、圓頂、長椅、花叢
    o.append(cyl(0.22, 0.03, (0, 0.03, 0), 'concrete_stone', 6))
    for k in range(6):
        a = k * PI / 3
        o.append(cyl(0.008, 0.2, (math.cos(a) * 0.19, 0.03 + math.sin(a) * 0.19, 0.03), 'lacquer_white', 6, uv=None))
    o.append(cyl(0.24, 0.03, (0, 0.03, 0.23), 'lacquer_white', 6, r2=0.22))
    rf = cyl(0.24, 0.1, (0, 0.03, 0.26), 'ceramic_roofGreen', 6, r2=0.0); uv_roof(rf); o.append(rf)
    o.append(ball(0.016, (0, 0.03, 0.37), 'gold_leaf', 8, 5))
    o.append(bx((0.03, 0.03, 0.02), (0, 0.03, 0.215), 'emissive_lamp', uv=None))
    o += bench(0, 0.12, 180)
    for p in o[-4:]:
        B.move(p, loc=(0, 0, 0.03))
    if B.lod0():
        for k, (x, y) in enumerate(((-0.3, -0.25), (0.3, -0.25), (-0.33, 0.25), (0.33, 0.25))):
            o += shrub(x, y, 0.045, 'wax_leaf', ('pearl_rose', 'pearl_lilac', 'pearl_white', 'pearl_yellow')[k])
    return o


def t_portal():
    o = []
    # 傳送門：石環＋符文柱＋發光漩渦面
    ring = B.lathe('rg', [(0.17, -0.025), (0.22, -0.025), (0.22, 0.025), (0.17, 0.025)], 24, M('concrete_stone'))
    B.move(ring, rot_deg=(90, 0, 0)); B.move(ring, loc=(0, 0, 0.27)); B.uv_box(ring, UV)
    o.append(ring)
    disc = B.cylinder('pd', 0.17, 0.006, (0, 0, 0), 24, M('emissive_portal')); B.move(disc, rot_deg=(90, 0, 0)); B.move(disc, loc=(0, 0.003, 0.27))
    o.append(disc)
    o.append(bx((0.3, 0.14, 0.05), (0, 0, 0.025), 'concrete_stone', bev=0.006))
    if B.lod0():
        for k in range(8):
            a = k * PI / 4
            o.append(bx((0.03, 0.06, 0.03), (math.cos(a) * 0.22, 0, math.sin(a) * 0.22 + 0.27), 'gold_leaf', uv=None))
            B.move(o[-1], loc=(0, 0, 0))
        for s in (-1, 1):
            o.append(bx((0.05, 0.05, 0.22), (s * 0.3, 0, 0.11), 'concrete_dark', bev=0.004))
            o.append(ball(0.025, (s * 0.3, 0, 0.25), 'emissive_portal', 8, 5))
    return o


def build_tiles():
    objs = []
    for lod in (0, 1):
        B.set_lod(lod)
        sfx = '_L1' if lod else ''
        if lod == 0:
            objs.append(plate('wax_lawn', 'SM_PlateLawn'))
            objs.append(plate('concrete_stone', 'SM_PlatePaved', edge='concrete_dark'))
            objs.append(plate('marble_white', 'SM_PlateMosaic', edge='concrete_stone'))
        for key, fn in (('Start', t_start), ('Shop', t_shop), ('Event', t_event), ('Chest', t_chest), ('Station', t_station), ('Rest', t_rest), ('Portal', t_portal)):
            o = B.join([p for p in fn() if p is not None], 'SM_Tile' + key + sfx)
            fin(o)
            objs.append(o)
    B.set_lod(0)
    return objs, dict(max_tris=6000, closed=False, layout=(4, 1.0, 1.0))


# ───────────────────────── 街景 ─────────────────────────
def build_props():
    objs = []
    # 路燈（雙燈頭、鑄鐵）
    p = [cyl(0.016, 0.03, (0, 0, 0), 'iron_black', 8, uv=None), cyl(0.007, 0.34, (0, 0, 0.03), 'iron_black', 8, uv=None),
         bx((0.13, 0.008, 0.008), (0, 0, 0.35), 'iron_black', uv=None)]
    for s in (-1, 1):
        p += [bx((0.032, 0.032, 0.044), (s * 0.06, 0, 0.32), 'emissive_lamp', uv=None), cyl(0.028, 0.026, (s * 0.06, 0, 0.342), 'iron_black', 4, r2=0.004, uv=None)]
        p[-1].rotation_euler = (0, 0, PI / 4); B.move(p[-1])
    p.append(ball(0.012, (0, 0, 0.37), 'iron_black', 6, 4))
    objs.append(fin(B.join(p, 'SM_Lamp')))
    # 樹：圓冠、柏樹、櫻花（薔薇夜宴的粉花樹）
    t = [cyl(0.018, 0.16, (0, 0, 0), 'darkWood_beam', 6, r2=0.012)]
    for (x, y, z, r) in ((0, 0, 0.22, 0.11), (0.06, 0.03, 0.18, 0.075), (-0.05, -0.03, 0.17, 0.07), (0.01, -0.05, 0.28, 0.07)):
        t.append(ball(r, (x, y, z), 'wax_leaf', 8, 6, 0.9))
    objs.append(fin(B.join(t, 'SM_TreeRound'), 60))
    t = [cyl(0.014, 0.06, (0, 0, 0), 'darkWood_beam', 6), cyl(0.07, 0.4, (0, 0, 0.04), 'wax_cypress', 8, r2=0.0, uv=None),
         cyl(0.055, 0.25, (0, 0, 0.2), 'wax_cypress', 8, r2=0.0, uv=None)]
    objs.append(fin(B.join(t, 'SM_TreeCypress'), 60))
    t = [cyl(0.016, 0.14, (0, 0, 0), 'darkWood_beam', 6, r2=0.01)]
    for (x, y, z, r) in ((0, 0, 0.2, 0.1), (0.07, 0.02, 0.17, 0.07), (-0.06, -0.02, 0.18, 0.07), (0.0, 0.06, 0.24, 0.06), (0.02, -0.05, 0.26, 0.06)):
        t.append(ball(r, (x, y, z), 'wax_blossom', 8, 6, 0.85))
    objs.append(fin(B.join(t, 'SM_TreeBlossom'), 60))
    # 長椅
    objs.append(fin(B.join(bench(0, 0) + [], 'SM_Bench')))
    B.move(objs[-1], scale=(2.2, 2.2, 2.2))
    # 樹籬
    objs.append(fin(B.join([bx((0.4, 0.07, 0.07), (0, 0, 0.035), 'wax_leafDark', bev=0.016, seg=2)], 'SM_Hedge')))
    # 花圃
    fb = [bx((0.3, 0.12, 0.03), (0, 0, 0.015), 'concrete_stone', bev=0.006), bx((0.27, 0.095, 0.01), (0, 0, 0.03), 'wax_soil', uv=None)]
    for i in range(7):
        x = -0.11 + i * 0.037
        fb.append(ball(0.022, (x, 0.012 * (1 if i % 2 else -1), 0.048), 'wax_leaf', 6, 4))
        fb.append(ball(0.012, (x, 0.012 * (1 if i % 2 else -1) - 0.008, 0.07), ('pearl_rose', 'pearl_white', 'pearl_rose', 'pearl_lilac')[i % 4], 5, 3))
    objs.append(fin(B.join(fb, 'SM_Flowerbed')))
    # 路牌
    sp = [cyl(0.008, 0.26, (0, 0, 0), 'iron_black', 6, uv=None)] + place(sign_board(0.14, 0.04, 'canvas_street', 'lacquer_green'), (0.07, 0, 0.23))
    objs.append(fin(B.join(sp, 'SM_Signpost')))
    # 灌木
    objs.append(fin(B.join(shrub(0, 0, 0.06, 'wax_leaf', 'pearl_rose', 0.8), 'SM_Bush'), 60))
    # 噴泉（中央廣場主角）：三層水盤＋雕像
    f = []
    f.append(B.lathe('bs', [(0.0, 0.0), (0.62, 0.0), (0.64, 0.02), (0.64, 0.09), (0.6, 0.1), (0.57, 0.1), (0.57, 0.04), (0.0, 0.04)], 32, M('concrete_stone')))
    f.append(B.cylinder('wt', 0.57, 0.04, (0, 0, 0.04), 32, M('lacquer_teal')))
    f.append(B.lathe('c1', [(0.0, 0.0), (0.07, 0.0), (0.06, 0.18), (0.24, 0.2), (0.26, 0.24), (0.2, 0.25), (0.0, 0.23)], 24, M('marble_white')))
    B.move(f[-1], loc=(0, 0, 0.04))
    f.append(B.lathe('c2', [(0.0, 0.0), (0.04, 0.0), (0.035, 0.14), (0.13, 0.15), (0.14, 0.18), (0.1, 0.19), (0.0, 0.18)], 20, M('marble_white')))
    B.move(f[-1], loc=(0, 0, 0.27))
    f.append(B.lathe('c3', [(0.0, 0.0), (0.025, 0.0), (0.02, 0.1), (0.05, 0.13), (0.02, 0.18), (0.0, 0.2)], 16, M('gold_leaf')))
    B.move(f[-1], loc=(0, 0, 0.45))
    for o in f:
        B.uv_lathe(o, UV)
    for k in range(8):
        a = k * PI / 4
        f.append(ball(0.05, (math.cos(a) * 0.68, math.sin(a) * 0.68, 0.04), 'wax_leafDark', 7, 4))
        f.append(ball(0.02, (math.cos(a) * 0.7, math.sin(a) * 0.7 - 0.01, 0.08), 'pearl_rose', 5, 3))
    objs.append(fin(B.join(f, 'SM_Fountain'), 40))
    # 涼亭拱門（玫瑰拱）
    ra = [bx((0.03, 0.03, 0.28), (s * 0.16, 0, 0.14), 'lacquer_white', uv=None) for s in (-1, 1)]
    arc = [(math.cos(a) * 0.16, math.sin(a) * 0.1 + 0.28) for a in [PI * i / 10 for i in range(11)]]
    ra.append(B.extrude_outline('ra', [(x * 1.1, z + (z - 0.28) * 0.1) for x, z in arc] + [(x * 0.9, z - 0.02) for x, z in reversed(arc)], 0.03, M('lacquer_white')))
    for i in range(11):
        a = PI * i / 10
        ra.append(ball(0.03, (math.cos(a) * 0.16, 0, math.sin(a) * 0.1 + 0.28), 'wax_leafDark', 6, 4))
        if i % 2 == 0:
            ra.append(ball(0.014, (math.cos(a) * 0.16, -0.025, math.sin(a) * 0.1 + 0.29), 'pearl_rose', 5, 3))
    objs.append(fin(B.join(ra, 'SM_RoseArch')))
    return objs, dict(max_tris=8000, closed=False, layout=(4, 1.0, 1.0))


# ───────────────────────── 棋子（原創造型；主體 ceramic_pawn 由網頁端換成玩家色） ─────────────────────────
def pawn_base():
    b = B.lathe('pb', [(0.0, 0.0), (0.085, 0.0), (0.09, 0.008), (0.088, 0.02), (0.07, 0.028), (0.0, 0.028)], 24, M('brass_trim'))
    return [b]


def build_pawns():
    objs = []
    Z = 0.028
    # 貓：坐姿、尖耳、尾巴捲到前面、領結
    p = pawn_base()
    p.append(B.lathe('bd', [(0.0, 0.0), (0.06, 0.0), (0.065, 0.04), (0.05, 0.1), (0.032, 0.13), (0.0, 0.14)], 16, M('ceramic_pawn')))
    B.move(p[-1], loc=(0, 0, Z))
    p.append(ball(0.05, (0, 0, Z + 0.17), 'ceramic_pawn', 14, 10, 0.9))
    for s in (-1, 1):
        e = cyl(0.02, 0.045, (0, 0, 0), 'ceramic_pawn', 4, r2=0.0, uv=None); B.move(e, rot_deg=(0, s * 18, 45)); B.move(e, loc=(s * 0.03, 0, Z + 0.2)); p.append(e)
        p.append(ball(0.008, (s * 0.018, -0.044, Z + 0.18), 'ceramic_pawnDark', 6, 4))
    tail = B.curve_obj('tl', [(0.05, 0.03, Z + 0.01), (0.07, -0.03, Z + 0.01), (0.03, -0.065, Z + 0.015), (-0.02, -0.06, Z + 0.012)], bevel=0.011, res=6)
    p.append(B.to_mesh(tail)); B.slot(p[-1], M('ceramic_pawn'))
    p.append(bx((0.04, 0.012, 0.016), (0, -0.04, Z + 0.125), 'lacquer_rose', uv=None))
    objs.append(fin(B.join(p, 'SM_PawnCat'), 50))
    # 兔：長耳、圓尾、胡蘿蔔胸針
    p = pawn_base()
    p.append(B.lathe('bd', [(0.0, 0.0), (0.058, 0.0), (0.066, 0.05), (0.048, 0.11), (0.0, 0.125)], 16, M('ceramic_pawn'))); B.move(p[-1], loc=(0, 0, Z))
    p.append(ball(0.045, (0, -0.005, Z + 0.155), 'ceramic_pawn', 14, 10))
    for s in (-1, 1):
        e = ball(0.018, (0, 0, 0), 'ceramic_pawn', 8, 6, 3.6); B.move(e, rot_deg=(0, s * 12, 0)); B.move(e, loc=(s * 0.022, 0.005, Z + 0.245)); p.append(e)
        p.append(ball(0.007, (s * 0.017, -0.043, Z + 0.163), 'ceramic_pawnDark', 6, 4))
    p.append(ball(0.022, (0, 0.06, Z + 0.03), 'pearl_white', 8, 6))
    p.append(cyl(0.008, 0.025, (0, 0, 0), 'pearl_coral', 6, r2=0.0, uv=None)); B.move(p[-1], rot_deg=(150, 0, 0)); B.move(p[-1], loc=(0.02, -0.055, Z + 0.09))
    objs.append(fin(B.join(p, 'SM_PawnRabbit'), 50))
    # 熊：圓耳、肚子、蝴蝶結
    p = pawn_base()
    p.append(ball(0.068, (0, 0, Z + 0.065), 'ceramic_pawn', 14, 10, 1.05))
    p.append(ball(0.052, (0, -0.004, Z + 0.165), 'ceramic_pawn', 14, 10))
    for s in (-1, 1):
        p.append(ball(0.02, (s * 0.04, 0.0, Z + 0.21), 'ceramic_pawn', 8, 6))
        p.append(ball(0.007, (s * 0.018, -0.048, Z + 0.175), 'ceramic_pawnDark', 6, 4))
        p.append(ball(0.022, (s * 0.06, -0.025, Z + 0.07), 'ceramic_pawn', 8, 6))
    p.append(ball(0.02, (0, -0.05, Z + 0.152), 'pearl_white', 8, 6, 0.8))
    p.append(bx((0.05, 0.014, 0.02), (0, -0.05, Z + 0.118), 'lacquer_navy', uv=None))
    objs.append(fin(B.join(p, 'SM_PawnBear'), 50))
    # 狐：尖臉、大尾巴、白尾尖
    p = pawn_base()
    p.append(B.lathe('bd', [(0.0, 0.0), (0.055, 0.0), (0.06, 0.05), (0.04, 0.11), (0.0, 0.12)], 16, M('ceramic_pawn'))); B.move(p[-1], loc=(0, 0, Z))
    p.append(ball(0.045, (0, 0, Z + 0.15), 'ceramic_pawn', 14, 10))
    sn = cyl(0.028, 0.06, (0, 0, 0), 'ceramic_pawn', 8, r2=0.004, uv=None); B.move(sn, rot_deg=(90, 0, 0)); B.move(sn, loc=(0, -0.03, Z + 0.14)); p.append(sn)
    p.append(ball(0.007, (0, -0.092, Z + 0.14), 'ceramic_pawnDark', 6, 4))
    for s in (-1, 1):
        e = cyl(0.022, 0.05, (0, 0, 0), 'ceramic_pawn', 4, r2=0.0, uv=None); B.move(e, rot_deg=(0, s * 15, 45)); B.move(e, loc=(s * 0.028, 0.005, Z + 0.18)); p.append(e)
        p.append(ball(0.007, (s * 0.02, -0.038, Z + 0.162), 'ceramic_pawnDark', 6, 4))
    tl = ball(0.035, (0, 0, 0), 'ceramic_pawn', 10, 8, 2.0); B.move(tl, rot_deg=(-60, 0, 30)); B.move(tl, loc=(0.03, 0.06, Z + 0.06)); p.append(tl)
    p.append(ball(0.02, (0.055, 0.09, Z + 0.1), 'pearl_white', 8, 6))
    objs.append(fin(B.join(p, 'SM_PawnFox'), 50))
    # 蒸汽小火車：鍋爐、煙囪、駕駛室、四輪
    p = pawn_base()
    p.append(bx((0.1, 0.13, 0.02), (0, 0, Z + 0.03), 'lacquer_black', uv=None))
    bo = B.cylinder('bo', 0.035, 0.1, (0, 0, 0), 16, M('ceramic_pawn')); B.move(bo, rot_deg=(90, 0, 0)); B.move(bo, loc=(0, 0.035, Z + 0.075)); p.append(bo)
    p.append(bx((0.09, 0.06, 0.09), (0, 0.04, Z + 0.085), 'ceramic_pawn'))
    p.append(bx((0.1, 0.07, 0.012), (0, 0.04, Z + 0.136), 'lacquer_black', uv=None))
    p.append(bx((0.06, 0.004, 0.03), (0, 0.009, Z + 0.1), 'emissive_window', uv=None))
    p.append(cyl(0.012, 0.05, (0, -0.045, Z + 0.1), 'lacquer_black', 10, r2=0.018, uv=None))
    p.append(ball(0.012, (0, -0.07, Z + 0.075), 'emissive_lamp', 6, 4))
    for sx in (-1, 1):
        for sy in (-0.04, 0.035):
            w_ = B.cylinder('wh', 0.022, 0.012, (0, 0, 0), 12, M('brass_trim')); B.move(w_, rot_deg=(0, 90, 0)); B.move(w_, loc=(sx * 0.05, sy, Z + 0.03)); p.append(w_)
    objs.append(fin(B.join(p, 'SM_PawnTrain'), 50))
    # 飛艇：橢圓氣囊、吊艙、尾翼、螺旋槳（立在支柱上）
    p = pawn_base()
    p.append(cyl(0.006, 0.1, (0, 0, Z), 'brass_trim', 6, uv=None))
    env = ball(0.05, (0, 0, 0), 'ceramic_pawn', 16, 10, 1.0); B.move(env, scale=(1.0, 2.0, 1.0)); B.move(env, loc=(0, 0, Z + 0.16)); p.append(env)
    p.append(bx((0.03, 0.06, 0.025), (0, 0.0, Z + 0.1), 'oak_frame'))
    p.append(bx((0.032, 0.04, 0.008), (0, 0.0, Z + 0.105), 'emissive_window', uv=None))
    for a in (0, 90, 180, 270):
        fn = bx((0.004, 0.035, 0.035), (0, 0, 0), 'lacquer_rose', uv=None); B.move(fn, loc=(0, 0.0, 0.03)); B.move(fn, rot_deg=(0, a, 0)); B.move(fn, loc=(0, 0.095, Z + 0.16)); p.append(fn)
    for s in (-1, 1):
        p.append(bx((0.03, 0.004, 0.006), (s * 0.025, 0.03, Z + 0.1), 'brass_trim', uv=None))
    for k in range(4):
        r_ = bx((0.008, 0.002, 0.006), (0, 0, 0), 'lacquer_rose', uv=None); B.move(r_, loc=(0, 0, 0)); B.move(r_, rot_deg=(0, 0, 0))
    objs.append(fin(B.join(p, 'SM_PawnAirship'), 50))
    return objs, dict(max_tris=3000, closed=False, layout=(3, 0.3, 0.3))


# ───────────────────────── 成長零件 ─────────────────────────
def build_growth():
    objs = []
    # Lv.0 空地：翻土、木圍籬、待售牌、測量樁、一小堆磚
    g = [bx((0.62, 0.52, 0.012), (0, 0.04, 0.006), 'wax_soil', uv=None)]
    for k in range(9):
        x = -0.32 + k * 0.08
        g.append(bx((0.014, 0.014, 0.07), (x, -0.24, 0.035), 'oak_frame', uv=None))
        g.append(bx((0.014, 0.014, 0.07), (x, 0.32, 0.035), 'oak_frame', uv=None))
    for k in range(1, 7):
        y = -0.24 + k * 0.08
        g.append(bx((0.014, 0.014, 0.07), (-0.32, y, 0.035), 'oak_frame', uv=None))
        g.append(bx((0.014, 0.014, 0.07), (0.32, y, 0.035), 'oak_frame', uv=None))
    for z in (0.03, 0.055):
        for y in (-0.24, 0.32):
            g.append(bx((0.66, 0.008, 0.012), (0, y, z), 'oak_frame', uv=None))
        for x in (-0.32, 0.32):
            g.append(bx((0.008, 0.56, 0.012), (x, 0.04, z), 'oak_frame', uv=None))
    g += [cyl(0.006, 0.18, (0.0, -0.26, 0), 'oak_frame', 6, uv=None)]
    g += place(sign_board(0.16, 0.08, 'canvas_lot', 'oak_frame'), (0, -0.27, 0.17))
    for (x, y) in ((-0.2, -0.1), (0.2, 0.2), (-0.2, 0.2), (0.2, -0.1)):
        g.append(bx((0.008, 0.008, 0.05), (x, y, 0.025), 'oak_frame', uv=None))
        g.append(bx((0.012, 0.003, 0.01), (x, y - 0.005, 0.045), 'lacquer_rose', uv=None))
    for k in range(6):
        g.append(bx((0.04, 0.02, 0.016), (0.1 + (k % 3) * 0.042, 0.1, 0.02 + 0.016 * (k // 3)), 'concrete_brick', uv=None))
    objs.append(fin(B.join(g, 'SM_Lot')))
    # 鷹架（升級演出用；網頁端依建築高度縮放 z）
    s = []
    for x in (-0.32, 0.0, 0.32):
        for y in (-0.3, 0.3):
            s.append(bx((0.008, 0.008, 1.0), (x, y, 0.5), 'oak_frame', uv=None))
    for z in (0.25, 0.5, 0.75, 1.0):
        for y in (-0.3, 0.3):
            s.append(bx((0.66, 0.008, 0.008), (0, y, z), 'oak_frame', uv=None))
            s.append(bx((0.64, 0.05, 0.006), (0, y - 0.03 * (1 if y < 0 else -1), z - 0.006), 'oak_crate', uv=None))
        for x in (-0.32, 0.32):
            s.append(bx((0.008, 0.6, 0.008), (x, 0, z), 'oak_frame', uv=None))
    objs.append(fin(B.join(s, 'SM_Scaffold')))
    # 所有權旗：旗桿（黃銅）＋旗面（felt_flag，網頁端換成玩家色）
    f = [cyl(0.006, 0.36, (0, 0, 0), 'brass_trim', 6, uv=None), ball(0.011, (0, 0, 0.365), 'gold_leaf', 8, 5)]
    fl = B.grid('fl', 0.12, 0.08, 6, 2, M('felt_flag'), plane='XZ')
    B.deform(fl, lambda v: (v.x, math.sin((v.x + 0.06) * 30) * 0.008, v.z))
    B.solidify(fl, 0.004); B.apply(fl)
    B.move(fl, loc=(0.066, 0, 0.27))
    f.append(fl)
    objs.append(fin(B.join(f, 'SM_Flag')))
    # 屋頂花園（Lv.7 起；放在屋頂平面上）
    r = [bx((0.2, 0.12, 0.03), (0, 0, 0.015), 'oak_frame'), bx((0.18, 0.1, 0.01), (0, 0, 0.032), 'wax_soil', uv=None)]
    for i in range(5):
        r.append(ball(0.022, (-0.07 + i * 0.035, 0.0, 0.05), 'wax_leaf' if i % 2 else 'wax_leafLight', 6, 4))
        r.append(ball(0.01, (-0.07 + i * 0.035, -0.01, 0.07), ('pearl_rose', 'pearl_yellow', 'pearl_white')[i % 3], 4, 2))
    objs.append(fin(B.join(r, 'SM_RoofGarden')))
    # 彩旗串（Lv.7 起、節慶時更多）：一串三角旗
    b = []
    for i in range(9):
        x = -0.24 + i * 0.06
        z = -0.025 * math.sin(PI * i / 8)
        tri = B.extrude_outline('bt', [(-0.018, 0.0), (0.018, 0.0), (0.0, -0.035)], 0.003, M(('felt_rose', 'felt_cream', 'felt_ochre', 'felt_green')[i % 4]))
        B.move(tri, loc=(x, 0, z))
        b.append(tri)
    b.append(bx((0.5, 0.002, 0.002), (0, 0, 0), 'iron_black', uv=None))
    objs.append(fin(B.join(b, 'SM_Bunting')))
    # Lv.10 金頂冠：星形尖飾＋光環
    c = [cyl(0.03, 0.02, (0, 0, 0), 'gold_leaf', 12), cyl(0.008, 0.08, (0, 0, 0.02), 'gold_leaf', 8, r2=0.003)]
    star = B.extrude_outline('st', [(math.cos(a) * (0.045 if i % 2 == 0 else 0.019), math.sin(a) * (0.045 if i % 2 == 0 else 0.019) + 0.13) for i, a in enumerate([PI / 2 + k * PI / 5 for k in range(10)])], 0.012, M('gold_leaf'))
    c.append(star)
    objs.append(fin(B.join(c, 'SM_Crown')))
    # 聚光燈（Lv.10 立面打光）
    sp = [bx((0.03, 0.03, 0.02), (0, 0, 0.01), 'iron_black', uv=None), cyl(0.014, 0.03, (0, 0, 0), 'iron_black', 8, uv=None)]
    B.move(sp[-1], rot_deg=(60, 0, 0)); B.move(sp[-1], loc=(0, 0.0, 0.02))
    sp.append(B.cylinder('sl', 0.012, 0.004, (0, 0, 0), 8, M('emissive_lamp'))); B.move(sp[-1], rot_deg=(60, 0, 0)); B.move(sp[-1], loc=(0, -0.026, 0.035))
    objs.append(fin(B.join(sp, 'SM_Spotlight')))
    return objs, dict(max_tris=4000, closed=False, layout=(4, 0.9, 0.9))


ASSETS = {k: ('bld_' + k, make_building(k, 0)) for k in BUILDINGS}
ASSETS.update({k + '_l1': ('bld_' + k + '_l1', make_building(k, 1)) for k in BUILDINGS})
ASSETS.update({'tiles': ('tiles', build_tiles), 'props': ('props', build_props), 'pawns': ('pawns', build_pawns), 'growth': ('growth', build_growth)})

if __name__ == '__main__':
    bad = B.run(ASSETS, OUT, sys.argv[1:])
    if '--noq' not in sys.argv:
        import quantize
        quantize.main([a for a in sys.argv[1:] if not a.startswith('--')])
    sys.exit(0)
