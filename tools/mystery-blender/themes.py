# -*- coding: utf-8 -*-
"""七＋一種主題包廂：燈光設定、調查區域的樣式、Blender 端加的細節。"""
import math, re
import mbl
from mbl import srgb

# 跟 os/mystery-3d.js 的 THEMES[*].light 對應（sky＝環境光顏色、amb＝天光強度、lamp＝頭上主燈燭光、lampY＝主燈高度）
CFG = {
    'hospital': {'sky': '#e2fff2', 'ground': '#203a30', 'hemi': 0.55, 'key': 1.0, 'keyC': '#e8fff6', 'lamp': 10, 'lampC': '#dffaf0'},
    'manor':    {'sky': '#ffd8b0', 'ground': '#2a1010', 'hemi': 0.45, 'key': 0.85, 'keyC': '#ffe0b8', 'lamp': 12, 'lampC': '#ffc98a'},
    'rabbit':   {'sky': '#ffd0e8', 'ground': '#2a1030', 'hemi': 0.6, 'key': 0.85, 'keyC': '#ffe2f0', 'lamp': 10, 'lampC': '#ffb8d8'},
    'train':    {'sky': '#ffe2c0', 'ground': '#2a1810', 'hemi': 0.5, 'key': 0.7, 'keyC': '#ffe8cc', 'keyPos': (1, 6, 3), 'lamp': 7, 'lampC': '#ffcf98', 'lampY': 2.15},
    'neon':     {'sky': '#8a5aff', 'ground': '#10061a', 'hemi': 0.45, 'key': 0.6, 'keyC': '#a8c8ff', 'lamp': 9, 'lampC': '#ff4ad8'},
    'school':   {'sky': '#ffd8b0', 'ground': '#3a2a1a', 'hemi': 0.7, 'key': 1.2, 'keyC': '#ffc890', 'keyPos': (-5, 4, -2), 'lamp': 7, 'lampC': '#fff0dc'},
    'snow':     {'sky': '#c8d8ff', 'ground': '#3a2014', 'hemi': 0.45, 'key': 0.5, 'keyC': '#b8ccff', 'keyPos': (4, 6, -3), 'lamp': 10, 'lampC': '#ffb870'},
    'river':    {'sky': '#9fb8d8', 'ground': '#1a2030', 'hemi': 0.5, 'key': 0.6, 'keyC': '#c8d8ff', 'lamp': 8, 'lampC': '#ffb070'},
}

SHRINE = re.compile('靈堂|靈位|喪禮|告別|靈柩|祭壇|灵堂|灵位|丧礼|告别|灵柩|祭坛')

def variant(theme, room):
    """調查區域的樣式：i 為偶數 roomA、奇數 roomB；公館名稱有「靈堂」的是 roomS"""
    if theme == 'manor' and SHRINE.search(room.get('name') or ''):
        return 'roomS'
    return 'roomA' if room['i'] % 2 == 0 else 'roomB'

def enhance(theme, node, room, objs, halos=()):
    fn = globals().get('enh_' + theme)
    if not fn: return
    if theme in ('manor', 'river'): fn(node, room, objs, halos=halos)
    else: fn(node, room, objs)

def lights(theme, node, room):
    fn = globals().get('lit_' + theme)
    if fn: fn(node, room)

# ───────────────────────── Blender 端加的細節 ─────────────────────────
import math as _m, random as _r
import bpy
import kit

def _d(room):
    d = room['dims']; return {'W': d['W'], 'D': d['D'], 'H': d['H']}

def _halos(cap_room_halos, ymin):
    return [h for h in cap_room_halos if h['pos'][1] >= ymin and h['size'] >= 0.9]

def common(room, crown=None, wain=0.0, panel=None, carve=None, base=None, cs=0.9, panel_sides=('back', 'left', 'right')):
    """所有包廂都有的：天花板冠頂線腳、踢腳線腳、護牆板的線腳框（＋菱形雕飾）"""
    d = _d(room); H = d['H']
    if crown is not None:
        kit.trims(d, crown, None, H=H - 0.12, cs=cs, base=False)
    if base is not None:
        kit.trims(d, None, base, crown=False, base=True, base_inset=0.09, bs=0.8)
    if panel is not None and wain > 0.5:
        kit.wain_panels(d, panel, 0.2, wain - 0.12, sides=panel_sides, spacing=1.0, z=0.06, carve=carve)

def crystal_replace(objs, centers, s, H, brass, crystal, glow, n=8):
    """把 JS 的黃銅圈吊燈（DECO.chandelier）換成水晶吊燈"""
    for (x, y, z) in centers:
        R = 0.5 * s
        kit.cull(objs, {'brass', 'glow', 'trim', 'gold'}, (x - R - 0.1, y - 0.15, z - R - 0.1), (x + R + 0.1, H + 0.01, z + R + 0.1))
        kit.crystal_chandelier((x, y, z), R, brass, crystal, glow, tiers=[(R, 0.0, n, 0.0), (R * 0.55, 0.25 * s + 0.04, max(4, n - 2), 0.3)], H=H, power=0.0, s=max(0.7, s))

def _mats():
    return {
        'gilt': kit.metal('gilt', '#d2a95a', 0.35), 'brass': kit.metal('brass', '#c39a4c', 0.3), 'chrome': kit.metal('chrome', '#d8dde4', 0.2),
        'crystal': kit.solid('crystal', '#eef4ff', rough=0.15, noise=0.0, metal=True), 'candle': kit.emit('candle', '#ffd9a0', 6.0),
        'walnut': kit.wood('walnut', '#24110a', '#4e2a17', scale=7), 'oak': kit.wood('oak', '#6a4a2a', '#a07a4a', scale=6),
        'iron': kit.metal('iron', '#2e3036', 0.5), 'leaf': kit.vcol('leaf', 0.7), 'vc': kit.vcol('deco', 0.6),
    }

# ── 廢棄病院：天花板的管線（含支架）、牆上的通風口、角落的點滴架影子 ──
def enh_hospital(node, room, objs):
    M = _mats(); d = _d(room); H = d['H']; W2, D2 = d['W'] / 2, d['D'] / 2
    pipe = kit.metal('pipe', '#7a8a84', 0.45); rust = kit.solid('rust', '#6a4a32', 0.8, noise=0.2)
    common(room, base=kit.solid('cove', '#4a6a5a', 0.6))
    p = kit.Mesh('pipes', pipe); br = kit.Mesh('pbr', rust)
    circ = lambda r: [(r * _m.cos(a), r * _m.sin(a)) for a in [i / 8 * _m.tau for i in range(9)]]
    for k, (r, z) in enumerate(((0.05, 0.14), (0.035, 0.28))):
        y = H - 0.22 - k * 0.06
        path = [(-W2 + z, y, D2 - 0.3), (-W2 + z, y, -D2 + z), (W2 - z, y, -D2 + z), (W2 - z, y, D2 - 0.3)]
        p.sweep(circ(r), path)
    for x in [-W2 + 0.8 + i * 1.2 for i in range(int(d['W'] / 1.2))]:
        br.box((0.04, 0.32, 0.36), (x, H - 0.16, -D2 + 0.18))
    p.done(tw=0.8); br.done(tw=0.6)
    v = kit.Mesh('vent', M['chrome'])
    for side, s in (('right', -D2 + 1.2), ('left', D2 - 2.4)):
        c, ry = kit.wall(d, side, s, H - 0.55, 0.01)
        v.box((0.6, 0.3, 0.02), c, (0, ry, 0))
        for i in range(6): v.box((0.56, 0.012, 0.03), kit.local(c, ry, (0, -0.12 + i * 0.048, 0.015)), (0.6, ry, 0))
    v.done(tw=0.7)

# ── 霧宅公館：冠頂線腳、護牆板線腳＋雕飾、水晶吊燈、窗上的布幔 ──
def enh_manor(node, room, objs, halos=()):
    M = _mats(); d = _d(room); H = d['H']; D2 = d['D'] / 2
    if node == 'roomS': return enh_shrine(room, objs, M)
    common(room, crown=kit.solid('cornice', '#2a0c10', 0.7, noise=0.04), wain=1.0, panel=M['walnut'], carve=M['gilt'], base=M['walnut'])
    if node == 'main':
        cs = [(h['pos'][0], h['pos'][1] - 0.05, h['pos'][2]) for h in halos if abs(h['size'] - 2.2) < 0.01]
        crystal_replace(objs, cs, 1.0, H, M['brass'], M['crystal'], M['candle'], n=8)
        # 後牆大窗上方的布幔（窗寬 1.5、上緣 0.75＋2.1）
        kit.drape_swag((-1.25, 0, -D2 + 0.22), (1.25, 0, -D2 + 0.22), 3.15, 0.3, kit.fabric('swag', '#5a0a18', 120))
        for sx in (-1, 1):
            t = kit.Mesh('tassel', M['gilt']); t.cyl(0.02, 0.05, 0.16, (sx * 1.25, 2.86, -D2 + 0.3), seg=10); t.sphere(0.03, (sx * 1.25, 2.96, -D2 + 0.3), seg=8, rings=5); t.done(tw=0.6)
    else:
        crystal_replace(objs, [(0, H - 0.7, 0)], 0.7, H, M['brass'], M['crystal'], M['candle'], n=6)

def enh_shrine(room, objs, M):
    """靈堂：白幔換成有褶的布、頂上的黑白綵球、花圈的菊花更密、棺木加上線腳與銅角"""
    d = _d(room); H = d['H']; D2 = d['D'] / 2
    kit.cull(objs, {'vc'}, (-1.75, 0.0, -D2 - 0.01), (1.75, H, -D2 + 0.2))
    kit.curtain((0, 0, -D2 + 0.02), 0.0, 3.4, H - 0.32, kit.fabric('white', '#ece8de', 160), folds=14, depth=0.05, tie=False)
    band = kit.Mesh('band', kit.fabric('black', '#141414', 160)); band.box((3.5, 0.3, 0.14), (0, H - 0.3, -D2 + 0.12)); band.done(tw=0.8)
    # 黑白綵球（布幔上緣中央）
    b = kit.Mesh('bow', kit.vcol('bow'), color='#141414')
    for k in range(10):
        a = k / 10 * _m.tau; b.sphere(0.07, (_m.cos(a) * 0.1, H - 0.3 + _m.sin(a) * 0.1, -D2 + 0.22), scale=(1, 1, 0.5), seg=8, rings=5, color='#f4f2ec' if k % 2 else '#141414')
    for sx in (-1, 1): b.sweep([(0.04, 0.0), (-0.04, 0.0)], [(sx * 0.15, H - 0.32, -D2 + 0.2), (sx * 0.8, H - 0.45, -D2 + 0.2), (sx * 1.6, H - 0.33, -D2 + 0.2)], color='#141414')
    b.done(tw=0.8)
    # 花圈：在環上加一圈小菊花（每朵一個扁平的花瓣盤＋花心）
    rnd = _r.Random(4); fl = kit.Mesh('mums', kit.vcol('mums', 0.8), color='#f6f2e6')
    for s in (-1, 1):
        x, z = s * 1.45, -D2 + 0.55 + 0.12
        for k in range(34):
            a = k / 34 * _m.tau + rnd.random() * 0.1; rr = 0.36 + (rnd.random() - 0.5) * 0.12
            c = '#f0c840' if rnd.random() < 0.25 else '#f6f2e6'
            fl.cyl(0.05, 0.035, 0.03, (x + _m.cos(a) * rr, 1.45 + _m.sin(a) * rr, z), rot=(_m.pi / 2, 0, 0), seg=10, color=c)
            fl.sphere(0.016, (x + _m.cos(a) * rr, 1.45 + _m.sin(a) * rr, z + 0.02), seg=6, rings=4, color='#c8a030')
    fl.done(tw=0.9)
    # 棺木：側面的線腳＋銅角
    zc = -D2 + 1.75
    m = kit.Mesh('cmould', M['walnut'])
    for sz in (-1, 1): m.box((1.94, 0.04, 0.03), (0, 0.56, zc + sz * 0.31)); m.box((1.94, 0.03, 0.03), (0, 0.22, zc + sz * 0.31))
    m.done(tw=1.0)
    g = kit.Mesh('ccorner', M['brass'])
    for sx in (-1, 1):
        for sz in (-1, 1): g.sphere(0.035, (sx * 0.95, 0.66, zc + sz * 0.32), seg=8, rings=5)
    g.done(tw=0.8)

# ── 白兔遊樂園：金色冠頂線腳、牆頂一圈條紋布幔＋金色流蘇球 ──
def enh_rabbit(node, room, objs):
    M = _mats(); d = _d(room); H = d['H']; W2, D2 = d['W'] / 2, d['D'] / 2
    common(room, crown=M['gilt'], wain=0.9, panel=M['gilt'], panel_sides=('back', 'left', 'right'))
    sw = kit.stripes('swagR', '#d8304a', '#fff3e2', scale=14, axis='X')
    pom = kit.Mesh('pom', M['gilt'])
    for side, L in (('back', d['W']), ('left', d['D']), ('right', d['D'])):
        n = max(2, int(L / 1.6)); w = (L - 0.4) / n
        for i in range(n):
            s0 = -L / 2 + 0.2 + i * w
            p0, ry = kit.wall(d, side, s0, 0, 0.06); p1, _ = kit.wall(d, side, s0 + w, 0, 0.06)
            kit.drape_swag(p0, p1, H - 0.14, 0.22, sw, depth=0.06, n=12)
            pom.sphere(0.04, (p1[0], H - 0.5, p1[2]), seg=8, rings=5)
    pom.done(tw=0.7)

# ── 永夜列車：兩側的行李架（黃銅管＋支架）、架上的皮箱、車廂頂的弧形肋條 ──
def enh_train(node, room, objs):
    M = _mats(); d = _d(room); H = d['H']; W2, D2 = d['W'] / 2, d['D'] / 2
    common(room, base=M['walnut'])
    if node != 'main': return
    rack = kit.Mesh('rack', M['brass']); circ = [(0.012 * _m.cos(a), 0.012 * _m.sin(a)) for a in [i / 6 * _m.tau for i in range(7)]]
    rnd = _r.Random(3); bags = kit.Mesh('bags', kit.vcol('bags', 0.7), color='#5a3a22')
    for sx in (-1, 1):
        for off in (0.08, 0.36):
            rack.sweep(circ, [(sx * (W2 - off), 2.02, -D2 + 0.9), (sx * (W2 - off), 2.02, D2 - 0.9)])
        for z in [(-D2 + 0.9) + i * 0.9 for i in range(int((d['D'] - 1.8) / 0.9) + 1)]:
            rack.sweep(circ, [(sx * (W2 - 0.01), 2.12, z), (sx * (W2 - 0.2), 2.02, z), (sx * (W2 - 0.4), 2.02, z)])
        z = -D2 + 1.4
        while z < D2 - 1.6:
            w = 0.5 + rnd.random() * 0.3
            if rnd.random() < 0.6:
                c = rnd.choice(['#5a3a22', '#3a2418', '#6a2a1a', '#2a3a4a', '#4a4030'])
                bags.box((0.3, 0.2 + rnd.random() * 0.08, w), (sx * (W2 - 0.22), 2.14, z + w / 2), rot=(0, rnd.random() * 0.1, 0), color=c)
                bags.box((0.05, 0.02, 0.12), (sx * (W2 - 0.38), 2.27, z + w / 2), color='#c8a257')
            z += w + 0.25
    rack.done(tw=0.9); bags.done(bevel=0.012, tw=1.0)

# ── 新霓之城：天花板垂下來的電線、牆上的冷氣機、通風管 ──
def enh_neon(node, room, objs):
    M = _mats(); d = _d(room); H = d['H']; W2, D2 = d['W'] / 2, d['D'] / 2
    common(room, base=kit.solid('baseN', '#1a1822', 0.5))
    cab = kit.Mesh('cables', kit.solid('cable', '#0a0a0e', 0.5)); rnd = _r.Random(5)
    circ = lambda r: [(r * _m.cos(a), r * _m.sin(a)) for a in [i / 6 * _m.tau for i in range(7)]]
    for k in range(6):
        x0 = -W2 + 0.4 + rnd.random() * (d['W'] - 0.8); x1 = x0 + (rnd.random() - 0.5) * 2.5; z0 = -D2 + 0.3; z1 = -D2 + 1.5 + rnd.random() * 3
        pts = [(x0 + (x1 - x0) * t, H - 0.05 - _m.sin(t * _m.pi) * (0.25 + rnd.random() * 0.2), z0 + (z1 - z0) * t) for t in [i / 10 for i in range(11)]]
        cab.sweep(circ(0.012 + rnd.random() * 0.01), pts)
    cab.done(tw=0.6)
    ac = kit.Mesh('ac', kit.solid('acbox', '#c8ccd4', 0.5))
    c, ry = kit.wall(d, 'left', -D2 + 1.4, H - 0.55, 0.0)
    ac.box((0.9, 0.3, 0.22), kit.local(c, ry, (0, 0, 0.11)), (0, ry, 0))
    for i in range(8): ac.box((0.8, 0.01, 0.02), kit.local(c, ry, (0, -0.1 + i * 0.025, 0.225)), (0, ry, 0))
    ac.done(bevel=0.01, tw=0.8)
    du = kit.Mesh('duct', kit.metal('duct', '#6a707a', 0.5))
    du.sweep([(0.12 * _m.cos(a), 0.12 * _m.sin(a)) for a in [i / 12 * _m.tau for i in range(13)]], [(W2 - 0.2, H - 0.2, -D2 + 0.2), (W2 - 0.2, H - 0.2, D2 - 0.6)])
    du.done(tw=0.6)

# ── 放學後的教室：踢腳板、牆角的盆栽、黑板上方的格言框 ──
def enh_school(node, room, objs):
    M = _mats(); d = _d(room); H = d['H']; W2, D2 = d['W'] / 2, d['D'] / 2; rnd = _r.Random(9)
    common(room, crown=kit.solid('crownS', '#e8dfca', 0.7), base=kit.solid('baseS', '#4a3a2a', 0.6), cs=0.6)
    kit.plant((W2 - 0.45, 0, D2 - 0.9), kit.solid('potS', '#a85a3a', 0.8), M['leaf'], rnd, s=1.0, kind='fern')

# ── 雪夜山莊：車輪吊燈換成鹿角吊燈、牆角的柴堆上加雪靴 ──
def enh_snow(node, room, objs):
    M = _mats(); d = _d(room); H = d['H']
    if node != 'main':
        return
    kit.cull(objs, {'logs2', 'iron', 'vc', 'glow'}, (-0.7, H - 0.9, -0.7), (0.7, H - 0.12, 0.7))
    antler = kit.solid('antlerB', '#e8dcc4', 0.7, noise=0.1); rnd = _r.Random(2)
    a = kit.Mesh('antlers', antler); y = H - 0.8
    for i in range(6):
        t = i / 6 * _m.tau; prof = [(0.025 * _m.cos(b), 0.025 * _m.sin(b)) for b in [k / 6 * _m.tau for k in range(7)]]
        pts = [(_m.cos(t) * r, y + 0.15 * _m.sin(r * 3) + r * 0.2, _m.sin(t) * r) for r in [0.05 + k * 0.1 for k in range(7)]]
        a.sweep(prof, pts)
        for k in (2, 4):
            p = pts[k]; a.sweep([(u * 0.7, v * 0.7) for (u, v) in prof], [p, (p[0] + _m.cos(t + 0.5) * 0.08, p[1] + 0.16, p[2] + _m.sin(t + 0.5) * 0.08)])
    a.done(tw=0.9)
    c = kit.Mesh('candles', kit.solid('wax', '#efe4cc', 0.6)); g = kit.Mesh('flames', M['candle'])
    for i in range(6):
        t = i / 6 * _m.tau + 0.5; x, z = _m.cos(t) * 0.55, _m.sin(t) * 0.55
        c.cyl(0.022, 0.022, 0.12, (x, y + 0.23, z), seg=10); g.sphere(0.016, (x, y + 0.31, z), scale=(1, 1.8, 1), seg=8, rings=5)
    c.done(tw=0.7); g.done(tw=0.5)
    ch = kit.Mesh('chain', M['iron'])
    for i in range(3):
        t = i / 3 * _m.tau; ch.sweep([(0.006, 0), (-0.006, 0)], [(_m.cos(t) * 0.4, y + 0.2, _m.sin(t) * 0.4), (0, H - 0.12, 0)])
    ch.done(tw=0.5)

# ── 忘川河畔：鏤空的紅燈籠（肋骨＋流蘇）、柱頭的斗栱、彼岸花 ──
def enh_river(node, room, objs, halos=()):
    M = _mats(); d = _d(room); H = d['H']; W2, D2 = d['W'] / 2, d['D'] / 2; rnd = _r.Random(11)
    paper = kit.emit('lanternP', '#ff6a3a', 1.6); lac = kit.solid('lacK', '#140c0a', 0.5); red = kit.solid('lacR', '#6a1414', 0.4)
    common(room, crown=kit.solid('crownR', '#120e0c', 0.7), base=lac, cs=0.7)
    def lantern(x, y, z, s=1.0):
        kit.cull(objs, {'paperL', 'lacquerK'}, (x - 0.25 * s, y - 0.45 * s, z - 0.25 * s), (x + 0.25 * s, y + 0.06, z + 0.25 * s))
        prof = [(0.0, 0.0), (0.09, -0.01), (0.15, -0.06), (0.17, -0.18), (0.15, -0.3), (0.09, -0.35), (0.0, -0.36)]
        p = kit.Mesh('lantern', paper); p.lathe([(r * s, yy * s) for (r, yy) in prof], (x, y, z), seg=16); p.done(tw=0.6)
        r = kit.Mesh('lribs', lac)
        for i in range(8):
            a = i / 8 * _m.tau
            r.sweep([(0.006, 0.0), (-0.006, 0.0)], [(x + _m.cos(a) * rr * s * 1.03, y + yy * s, z + _m.sin(a) * rr * s * 1.03) for (rr, yy) in prof[1:-1]])
        r.cyl(0.08 * s, 0.08 * s, 0.04 * s, (x, y + 0.01, z), seg=12); r.cyl(0.08 * s, 0.08 * s, 0.04 * s, (x, y - 0.37 * s, z), seg=12)
        r.done(tw=0.7)
        t = kit.Mesh('tassel', red); t.cyl(0.012, 0.04, 0.22 * s, (x, y - 0.5 * s, z), seg=8); t.done(tw=0.5)
    if node == 'main':
        for (x, z) in ((-1.7, -1.7), (1.7, -1.7), (-1.7, 1.7), (1.7, 1.7)):
            lantern(x, H - 0.45, z)
        # 柱頭的斗栱（三層交錯的木塊）
        db = kit.Mesh('dougong', red)
        for (x, z) in ((-W2 + 0.45, -D2 + 0.45), (W2 - 0.45, -D2 + 0.45), (-W2 + 0.45, D2 - 0.45), (W2 - 0.45, D2 - 0.45)):
            for k in range(3):
                w = 0.32 + k * 0.14; y = H - 0.62 + k * 0.1
                db.box((w, 0.08, 0.14), (x, y, z)); db.box((0.14, 0.08, w), (x, y + 0.05, z))
        db.done(bevel=0.008, tw=0.9)
        lilies(rnd, [(W2 - 0.55, D2 - 1.6), (-W2 + 0.55, D2 - 1.7), (W2 - 0.9, -D2 + 1.3)])
    else:
        lantern(0, H - 0.51, 0.2, 1.05)
        lilies(rnd, [(-d['W'] / 2 + 0.6, -D2 + 0.6), (d['W'] / 2 - 0.6, D2 - 0.6)], pot=True)

def lilies(rnd, spots, pot=False):
    """彼岸花：細莖頂端一圈往外捲的細花瓣＋長長的花蕊"""
    f = kit.Mesh('lily', kit.vcol('lily', 0.6), color='#c81a22')
    if pot:
        pm = kit.Mesh('lpot', kit.solid('potR', '#6a6660', 0.9, noise=0.15))
        for (x, z) in spots: pm.cyl(0.28, 0.24, 0.3, (x, 0.15, z), seg=14)
        pm.done(tw=0.7)
    for (x, z) in spots:
        for k in range(8):
            a = rnd.random() * _m.tau; dd = rnd.random() * 0.18; h = 0.35 + rnd.random() * 0.25
            bx, bz = x + _m.cos(a) * dd, z + _m.sin(a) * dd; top = 0.3 + h
            f.cyl(0.005, 0.005, h, (bx, 0.3 + h / 2, bz), seg=4, color='#2a4a22')
            for i in range(6):
                t = i / 6 * _m.tau + rnd.random() * 0.3
                pts = [(bx + _m.cos(t) * r, top + 0.03 + 0.04 * _m.sin(r * 20) - r * 0.25, bz + _m.sin(t) * r) for r in (0.0, 0.03, 0.06, 0.09)]
                f.sweep([(0.012, 0.0), (-0.012, 0.0)], pts, color='#d0202a' if i % 2 else '#b01420')
                f.sweep([(0.002, 0.0), (-0.002, 0.0)], [(bx, top, bz), (bx + _m.cos(t + 0.3) * 0.11, top + 0.1, bz + _m.sin(t + 0.3) * 0.11)], color='#e83a3a')
    f.done(tw=0.8)
