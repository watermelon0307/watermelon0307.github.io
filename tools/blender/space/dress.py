"""WARMTH 3D SPACE · 樓層的「有人住過」（第四輪）：沿著牆擺書架、層板、壁燈、畫框、木箱、植物、書堆、燭台、提籃…
用法（lvgen.py 的 build_* 在家具都放好之後呼叫）：
    d = Dresser(th, 'cellar', fu, walls={...})  →  d.wall('back', [...配方...])  →  d.nodes() 回傳 W_<牆>_d 節點＋G_dress
  ・靠牆的東西掛在 W_<牆>_d 節點（網頁端跟著那面牆降低；降到一半就整組藏起來，不會擋住鏡頭）；
  ・房間中間的小東西放 G_dress（不會動，網頁端依材質合併）。
  ・每件擺設放之前先檢查會不會撞到家具（家具的 3D 包圍盒＋門口、樓梯口、窗戶留的空間），撞到就換下一個位置或下一件。
  ・燭火、壁燈的位置記在 levels.json 的 <層>._glow（網頁端加光暈與點光源）。
材質全部從房間的 TH 來（wood／wood2／metal／fabric／covers／glow／frames…），沒有的用 d_* 的預設（網頁端 space-levels.js 的 DRESS 表）。
座標：Blender（x 右、y 往後、z 上）；牆的區域座標 u＝沿牆、d＝離牆面往房間裡。"""
import math, random, os
from levelkit import *
from mathutils import Vector


def _aabb(o):
    bpy.context.view_layer.update()
    ps = [o.matrix_world @ Vector(c) for c in o.bound_box]
    return [min(p.x for p in ps), max(p.x for p in ps), min(p.y for p in ps), max(p.y for p in ps), min(p.z for p in ps), max(p.z for p in ps)]


def qbox(name, sx, sy, sz, cx, cy, cz, mat, faces='fxXz'):
    """只做看得到的面的方塊（f＝正面 -Y、b＝背面、x／X＝左右、z／Z＝頂／底）：靠牆、站在層板上的東西用，三角形少一半。"""
    hx, hy, hz = sx / 2, sy / 2, sz / 2
    V = [(cx + a * hx, cy + b * hy, cz + c * hz) for a in (-1, 1) for b in (-1, 1) for c in (-1, 1)]
    # 頂點編號：i = ax*4 + by*2 + cz（各 0＝負、1＝正）
    F = {'f': (0, 4, 5, 1), 'b': (2, 3, 7, 6), 'x': (0, 1, 3, 2), 'X': (4, 6, 7, 5), 'z': (1, 5, 7, 3), 'Z': (0, 2, 6, 4)}
    return B.mesh_obj(name, V, [F[k] for k in faces], mat)


def _cells(o, cell=0.2):
    """大件（房子正面、一圈樹籬、地毯…）的包圍盒會蓋住整個房間：改成在三角形上取樣，記下每個 20 公分格子的高度範圍。
    貼地的（最高不到 4 公分：地面、地毯）不算。"""
    dg = bpy.context.evaluated_depsgraph_get()
    e = o.evaluated_get(dg)
    me = e.to_mesh()
    mw = o.matrix_world
    me.calc_loop_triangles()
    C = {}
    for t in me.loop_triangles:
        a, b, c = (mw @ me.vertices[i].co for i in t.vertices)
        L = max((a - b).length, (b - c).length, (c - a).length)
        n = max(1, int(L / (cell * 0.5)))
        for i in range(n + 1):
            for j in range(n + 1 - i):
                p = a + (b - a) * (i / n) + (c - a) * (j / n)
                k = (math.floor(p.x / cell), math.floor(p.y / cell))
                z = C.get(k)
                if z is None:
                    C[k] = [p.z, p.z]
                else:
                    z[0] = min(z[0], p.z)
                    z[1] = max(z[1], p.z)
    e.to_mesh_clear()
    return [[kx * cell, (kx + 1) * cell, ky * cell, (ky + 1) * cell, z0, z1] for (kx, ky), (z0, z1) in C.items() if z1 > 0.04]


def _hit(a, b, m=0.03):
    return a[0] < b[1] + m and a[1] > b[0] - m and a[2] < b[3] + m and a[3] > b[2] - m and a[4] < b[5] + m and a[5] > b[4] - m


class Dresser:
    """walls：{ 名稱: (原點 x, 原點 y, 角度度數, 半長, zmax(u) 或 None) }——原點在牆面（內側），角度讓物件的正面（-Y）朝向房間。"""

    def __init__(self, th, level, furniture, walls, seed=1):
        self.th, self.level, self.walls = th, level, walls
        self.occ = []
        for o in furniture:
            if o is None or o.type != 'MESH':
                continue
            bb = _aabb(o)
            if (bb[1] - bb[0]) * (bb[3] - bb[2]) > 3.0:
                self.occ += _cells(o)
            else:
                self.occ.append(bb)
        self.parts = {k: [] for k in walls}
        self.parts['G'] = []
        self.glow = []
        self.rnd = random.Random(seed)
        self.why = {}
        self.blocks = []      # 落地擺設的地面矩形（網頁端擋家具拖放）
        self.low_h = 1.1      # 比這矮的落地擺設放 G_dress（牆降下來也看得到；不會擋鏡頭）
        W = th('d_wood', th('wood'))    # d_wood：擺設用的木頭（主題的 wood 若會被裝修換色，擺設另外指定，免得書櫃跟著地板變色）
        self.M = dict(W=W, W2=th('wood2', W), M=th('metal'), FAB=th('fabric'), COV=th('covers'), GLOW=th('glow'), FR=th('frames', [th('metal'), W]),
                      wax=th('d_wax', 'ceramic_dWax'), pot=th('d_pot', 'ceramic_dTerra'), leaf=th('d_leaf', ['ceramic_dLeaf', 'ceramic_dLeaf2']),
                      jars=th('d_jars', ['ceramic_dAmber', 'ceramic_dBottle', 'ceramic_dWax', 'ceramic_dRuby']), paper=th('d_paper', 'ceramic_dPaper'),
                      pages=th('pages', 'ceramic_paper'), basket=th('d_basket', 'ceramic_dWicker'), plate=th('d_plate', th('metal')))

    def block(self, box):
        """手動留空（門口、樓梯口、窗戶）：[x0, x1, y0, y1, z0, z1]。"""
        self.occ.append(list(box))

    # —— 擺放：item＝(parts, glows)，parts 在原點建好（背面 y=0、正面朝 -Y、底 z=0） ——
    def put(self, key, item, u, z=0.0, d=0.0, test=True, spin=0.0):
        parts, glows = item
        parts = [p for p in parts if p is not None]
        if not parts:
            return False
        o = mk(parts, 'dr_' + key)
        if key == 'G':
            ox, oy, ang = u[0], u[1], spin
            lx, ly = 0.0, 0.0
        else:
            ox, oy, ang, half, zmax = self.walls[key]
            lx, ly = u, -d
        a = math.radians(ang)
        ca, sa = math.cos(a), math.sin(a)
        wx, wy = ox + ca * lx - sa * ly, oy + sa * lx + ca * ly
        B.move(o, rot_deg=(0, 0, ang), loc=(wx, wy, z))
        bb = _aabb(o)
        if test:
            if key != 'G':
                hw = max(abs(bb[1] - bb[0]), abs(bb[3] - bb[2])) / 2
                if abs(u) + hw > half + 0.02:
                    self.why['span'] = self.why.get('span', 0) + 1
                    B.remove(o)
                    return False
                zm = self.walls[key][4]
                if zm and bb[5] > zm(u, bb):
                    self.why['roof'] = self.why.get('roof', 0) + 1
                    B.remove(o)
                    return False
            hits = [b for b in self.occ if _hit(bb, b)]
            if hits:
                self.why['hit'] = self.why.get('hit', 0) + 1
                if os.environ.get('DRESS_DEBUG'):
                    print('    hit', key, round(u, 2), [round(v, 2) for v in bb], [round(v, 2) for v in hits[0]])
                B.remove(o)
                return False
        self.occ.append(bb)
        dest = key
        if key != 'G' and z < 0.05 and bb[5] < self.low_h:
            dest = 'G'
        if z < 0.05 and bb[5] - bb[4] > 0.3:   # 草叢、小花不擋
            self.blocks.append(bb[:4])
        self.parts[dest].append(o)
        for (gx, gy, gz, col) in glows:
            lx2, ly2 = (gx + (lx if key != 'G' else 0.0)), (gy + (ly if key != 'G' else 0.0))
            self.glow.append((ox + ca * lx2 - sa * ly2, oy + sa * lx2 + ca * ly2, z + gz, col))
        return True

    def run(self, key, recipe, step=0.14, start=None, end=None, cycle=False, jitter=0.0):
        """沿著一面牆，照配方一件一件往下擺：每件 (名稱, item 產生器, 寬, z, 離牆, 之後留的空)；擺不下就往後挪一點再試。cycle＝配方用完從頭再來。"""
        half = self.walls[key][3]
        u = -half + 0.1 if start is None else start
        stop = half - 0.1 if end is None else end
        i, n, tries, placed, skips = 0, len(recipe), 0, 0, 0
        while u < stop and tries < 260 and (cycle or i < n):
            nm, gen, w, z, d, gap = recipe[i % n]
            uc = u + w / 2
            if uc + w / 2 > stop:
                i += 1
                skips += 1
                if skips > n:
                    break
                continue
            ok = self.put(key, gen(), uc, z, d)
            tries += 1
            if ok:
                u = uc + w / 2 + gap + self.rnd.uniform(0, jitter)
                i += 1
                placed += 1
                skips = 0
            else:
                u += step
        return placed

    def nodes(self):
        out = []
        for k, ps in self.parts.items():
            if not ps:
                continue
            if k == 'G':
                out.append(mk(ps, 'G_dress'))
            else:
                ox, oy = self.walls[k][0], self.walls[k][1]
                out.append(wall_node(ps, 'W_%s_d' % k, ox, oy))
        return out

    def scatter(self, recipe, n, area, tries=60):
        """房間中間隨機擺幾件（area＝(x0, x1, y0, y1)）：撞到家具或別的擺設就換位置。"""
        R, placed, t = self.rnd, 0, 0
        while placed < n and t < tries:
            t += 1
            nm, gen = recipe[(placed + t) % len(recipe)]
            if self.put('G', gen(), (R.uniform(area[0], area[1]), R.uniform(area[2], area[3])), 0.0, spin=R.uniform(0, 360)):
                placed += 1
        return placed

    def block_list(self):
        """網頁端（three 區域座標）：[x0, z0, x1, z1]。"""
        return [[round(b[0], 2), round(-b[3], 2), round(b[1], 2), round(-b[2], 2)] for b in self.blocks]

    def glow_list(self):
        return [[round(x, 3), round(z, 3), round(-y, 3), c] for (x, y, z, c) in self.glow]

    # ═════════════ 零件（背面在 y=0、正面朝 -Y、底在 z=0） ═════════════
    def bookcase(self, w=1.0, h=1.9, d=0.32, top=None):
        M, R = self.M, self.rnd
        ps = []
        t = 0.04
        for sx in (-1, 1):
            ps.append(bx('bcs', t, d, h, sx * (w / 2 - t / 2), -d / 2, h / 2, M['W'], bev=0.006, uv=0.8))
        ps.append(bx('bct', w + 0.04, d + 0.03, 0.05, 0, -d / 2 - 0.01, h + 0.02, M['W'], bev=0.01, uv=0.8))
        ps.append(bx('bcb', w, 0.015, h, 0, -0.01, h / 2, M['W2'], bev=0.002, uv=0.8))
        ps.append(bx('bck', w - 0.02, d - 0.02, 0.08, 0, -d / 2, 0.04, M['W'], bev=0.006, uv=0.8))
        n = max(2, int((h - 0.12) / 0.4))
        sh = [0.08 + (h - 0.14) * k / n for k in range(n + 1)]
        for k, z in enumerate(sh[1:-1]):
            ps.append(bx('bcsh', w - 2 * t, d - 0.03, 0.025, 0, -d / 2, z, M['W2'], bev=0.003, uv=0.8))
        for k, z in enumerate(sh[:-1]):
            z0 = z + (0.0125 if k else 0.0)
            x1 = w / 2 - t - 0.04
            if k == n - 1 and R.random() < 0.7:   # 最上面一層：一半是書、一半放小東西
                ps += self.books_row(-w / 2 + t + 0.02, 0.0, -d / 2, z0, hmin=0.17, hmax=0.25)
                ps += self.jar_group(0.18, -d / 2, z0)
            else:
                ps += self.books_row(-w / 2 + t + 0.02, x1, -d / 2, z0, hmin=0.17, hmax=min(0.3, sh[k + 1] - z0 - 0.03))
        if top == 'plant':
            ps += self.plant_parts(0.12, -d / 2, h + 0.045, r=0.12)
        return ps, []

    def books_row(self, x0, x1, y, z, hmin=0.17, hmax=0.25, depth=0.17):
        """一排站著的書（每本一個不倒角的方塊：遠看一樣，三角形只有原本的五分之一）。"""
        R, M = self.rnd, self.M
        ps, x = [], x0
        while x < x1 - 0.03:
            w = 0.025 + R.random() * 0.03
            h = hmin + R.random() * (hmax - hmin)
            if R.random() < 0.1 and x < x1 - 0.2:
                x += 0.05
                continue
            ps.append(qbox('bk', w, depth, h, x + w / 2, y, z + h / 2, M['COV'][R.randint(0, len(M['COV']) - 1)]))
            x += w + 0.004
        if x < x1 - 0.12 and R.random() < 0.6:   # 最後一本斜靠
            hh = hmin + R.random() * (hmax - hmin)
            b = qbox('bkl', 0.035, depth, hh, 0, 0, hh / 2, M['COV'][R.randint(0, len(M['COV']) - 1)], faces='fxXzb')
            B.move(b, rot_deg=(0, 18, 0), loc=(x + 0.02, y, z))
            ps.append(b)
        return ps

    def jar_group(self, x, y, z, n=3):
        """幾個瓶瓶罐罐：圓罐（有蓋）、細口瓶、矮罐。"""
        R, ps = self.rnd, []
        for k in range(n):
            c = self.M['jars'][R.randint(0, len(self.M['jars']) - 1)]
            xx = x + k * 0.085 - 0.02
            kind = R.randint(0, 2)
            if kind == 0:
                ps.append(lat('jar', [(0.0, 0), (0.035, 0), (0.04, 0.02), (0.04, 0.1), (0.028, 0.115), (0.0, 0.118)], c, 10, sub=0))
                ps.append(cyl('jlid', 0.03, 0.018, (0, 0, 0.115), self.M['M'], 10, uv=None))
            elif kind == 1:
                ps.append(lat('btl', [(0.0, 0), (0.03, 0), (0.032, 0.015), (0.03, 0.12), (0.016, 0.15), (0.01, 0.2), (0.0, 0.2)], c, 10, sub=0))
            else:
                ps.append(lat('pot', [(0.0, 0), (0.04, 0), (0.048, 0.03), (0.04, 0.07), (0.044, 0.08), (0.0, 0.08)], c, 10, sub=0))
            for p in ps[-2 if kind == 0 else -1:]:
                B.move(p, loc=(xx, y, z))
        return ps

    def plant_parts(self, x, y, z, r=0.18, tall=0.0):
        """一盆植物：陶盆＋一叢葉片（一片一片的 blade）。"""
        R, M = self.rnd, self.M
        ps = [lat('pp', [(0.0, 0), (r * 0.62, 0), (r * 0.7, 0.02), (r * 0.9, r * 0.95), (r * 0.98, r * 1.05), (r * 0.86, r * 1.1), (0.0, r * 1.02)], M['pot'], 14, sub=0)]
        h0 = r * 1.0
        nl = 7 + int(tall * 6)
        for k in range(nl):
            a = TAU * k / nl + R.uniform(-0.2, 0.2)
            L = r * R.uniform(1.4, 2.2) + tall
            lf = M['leaf'][k % len(M['leaf'])]
            ps.append(blade('lf', (0.0, 0.0, h0), (math.cos(a), math.sin(a)), L * 0.75, r * 0.55, L * R.uniform(0.15, 0.45), lf, n=4, curl=0.4))
            # 葉子往上翹一點
            kk = 1.0 / (1.0 + tall * 1.4)
            for v in ps[-1].data.vertices:
                dd = math.hypot(v.co.x, v.co.y)
                v.co.z += dd * (0.9 + tall * 1.6)
                v.co.x *= kk
                v.co.y *= kk
            ps[-1].data.update()
        for p in ps:
            B.move(p, loc=(x, y, z))
        return ps

    def plant(self, r=0.18, tall=0.0):
        return self.plant_parts(0, -r - 0.1, 0, r=r, tall=tall), []

    def sconce(self, kind=0):
        """壁燈：背板＋彎臂＋燭杯＋蠟燭＋火焰（kind 1＝小提燈）。"""
        M = self.M
        ps = [lat('scp', [(0.0, 0.0), (0.06, 0.0), (0.07, 0.01), (0.05, 0.02), (0.0, 0.022)], M['M'], 10, sub=0, uv=None)]
        B.move(ps[0], rot_deg=(90, 0, 0), loc=(0, 0.0, 0.0))
        if kind == 1:
            ps.append(tube('sca', [(0, -0.01, 0.0), (0, -0.12, 0.02), (0, -0.16, 0.1)], 0.008, M['M'], res=4, bres=1, kind='POLY'))
            ln = self.lamp(0, -0.16, 0.1 - 0.42 * 0.62, s=0.62)
            ps.append(ln)
            return ps, [(0, -0.16, 0.1 - 0.42 * 0.62 + 0.15 * 0.62, '#ffc070')]
        ps.append(tube('sca', [(0, -0.01, -0.04), (0, -0.1, -0.06), (0, -0.16, 0.0)], 0.009, M['M'], res=3, bres=1, kind='BEZIER'))
        ps.append(lat('scc', [(0.0, 0.0), (0.035, 0.0), (0.045, 0.02), (0.02, 0.025), (0.0, 0.025)], M['M'], 10, sub=0, uv=None))
        B.move(ps[-1], loc=(0, -0.16, 0.0))
        ps.append(cyl('scw', 0.016, 0.11, (0, -0.16, 0.022), M['wax'], 8, uv=None))
        f = B.uvsphere('flame', 0.012, (0, 0, 0), 6, 4, M['GLOW'])
        B.move(f, scale=(1, 1, 1.9), loc=(0, -0.16, 0.155))
        ps.append(f)
        return ps, [(0, -0.16, 0.16, '#ffb860')]

    def frames(self, n=None, w=0.9):
        """一組畫框（大小錯落，貼著牆）。"""
        R, M = self.rnd, self.M
        n = n or R.choice((1, 2, 3))
        ps = []
        if n == 1:
            spec = [(0, 0, R.uniform(0.42, 0.6), R.uniform(0.5, 0.7))]
        elif n == 2:
            spec = [(-0.2, 0.04, 0.34, 0.44), (0.2, -0.04, 0.3, 0.38)]
        else:
            spec = [(-0.28, 0.0, 0.28, 0.36), (0.06, 0.08, 0.32, 0.42), (0.34, -0.06, 0.22, 0.26)]
        for k, (x, z, fw, fh) in enumerate(spec):
            ps.append(self.frame(x * w / 0.9, z, fw, fh, M['FR'][R.randint(0, len(M['FR']) - 1)], 'ceramic_ph%d' % R.randint(0, 4)))
        return ps, []

    def frame(self, x, z, w, h, fm, pic, depth=0.035, b=0.04):
        """畫框（便宜版）：四條框只做看得到的面＋畫面＋一圈內緣。"""
        ps = [qbox('fpp', w - b, 0.01, h - b, x, -0.012, z, pic, faces='f')]
        for sx, sz, px, pz, f in ((w, b, 0, h / 2 - b / 2, 'fxXz'), (w, b, 0, -h / 2 + b / 2, 'fxXZ'), (b, h - 2 * b, w / 2 - b / 2, 0, 'fX'), (b, h - 2 * b, -w / 2 + b / 2, 0, 'fx')):
            ps.append(qbox('fpf', sx, depth, sz, x + px, -depth / 2, z + pz, fm, faces=f))
        o = mk(ps, 'frame')
        return o

    def shelf(self, w=0.9, things=True):
        """牆上的層板：木板＋兩支鐵托架＋上面的瓶罐、小書、蠟燭。"""
        R, M = self.rnd, self.M
        ps = [bx('shb', w, 0.22, 0.03, 0, -0.11, 0.0, M['W2'], bev=0.006, uv=0.8)]
        for sx in (-1, 1):
            ps.append(lat('shk', [(0.0, 0.0), (0.012, 0.0), (0.012, 0.16), (0.0, 0.16)], M['M'], 6, sub=0))
            B.move(ps[-1], rot_deg=(0, 0, 0), loc=(sx * (w / 2 - 0.12), -0.012, -0.16))
            ps.append(tube('shkb', [(sx * (w / 2 - 0.12), -0.02, -0.15), (sx * (w / 2 - 0.12), -0.16, -0.02)], 0.008, M['M'], res=4, bres=1, kind='POLY'))
        glows = []
        if things:
            ps += self.jar_group(-w / 2 + 0.1, -0.11, 0.015, n=3)
            ps += self.books_row(w / 2 - 0.26, w / 2 - 0.04, -0.11, 0.015, hmin=0.15, hmax=0.21, depth=0.15)
            if R.random() < 0.55:
                c, g = self.candle_parts(0.02, -0.12, 0.015, h=0.12)
                ps += c
                glows += g
        return ps, glows

    def candle_parts(self, x, y, z, h=0.14, dish=True):
        M = self.M
        ps = []
        if dish:
            ps.append(lat('cd', [(0.0, 0.0), (0.045, 0.0), (0.05, 0.012), (0.03, 0.014), (0.0, 0.014)], M['plate'], 10, sub=0))
            B.move(ps[-1], loc=(x, y, z))
        ps.append(cyl('cw', 0.02, h, (x, y, z + 0.012), M['wax'], 8, uv=None))
        f = B.uvsphere('flame', 0.013, (0, 0, 0), 6, 4, M['GLOW'])
        B.move(f, scale=(1, 1, 1.9), loc=(x, y, z + 0.012 + h + 0.022))
        ps.append(f)
        return ps, [(x, y, z + h + 0.04, '#ffb860')]

    def candles(self):
        """地上的一組蠟燭（三根高低不一，放在托盤上）。"""
        R = self.rnd
        ps = [cyl('ctr', 0.17, 0.02, (0, -0.2, 0), self.M['plate'], 20, uv=None)]
        gl = []
        for k, (x, y, h) in enumerate(((-0.06, -0.22, 0.26), (0.06, -0.24, 0.18), (0.0, -0.13, 0.12))):
            c, g = self.candle_parts(x, y, 0.02, h=h, dish=False)
            ps += c
            gl += g
        return ps, gl

    def crates(self, w=0.62, lantern_on=False):
        R, M = self.rnd, self.M
        ps = [self.crate(0, -0.3, 0, w, 0.5, 0.42, M['W'], M['W2'], 0)]
        if R.random() < 0.8:
            ps.append(self.crate(0.04, -0.28, 0.42, w * 0.78, 0.42, 0.34, M['W2'], M['W'], R.uniform(-6, 6)))
            top = 0.76
        else:
            top = 0.42
        fab = M['FAB'][R.randint(0, len(M['FAB']) - 1)]
        c = rbox('drape', (w * 0.7, 0.4, 0.035), (0, 0, 0), fab, bev=0.014, seg=2, uv=None)
        B.move(c, rot_deg=(0, 0, R.uniform(-8, 8)), loc=(-0.06, -0.3, top + 0.0175))
        ps.append(c)
        gl = []
        if lantern_on:
            ps.append(self.lamp(0.12, -0.3, top + 0.03, s=0.7))
            gl.append((0.12, -0.3, top + 0.03 + 0.15 * 0.7, '#ffc070'))
        return ps, gl

    def crate(self, x, y, z, sx, sy, sz, wood, edge, rot):
        """木箱（便宜版）：箱身一個倒角方塊、上下兩圈箍條、四根角柱。"""
        ps = [bx('cr', sx, sy, sz, 0, 0, sz / 2, wood, bev=0.012, uv=0.7)]
        t = 0.035
        for zz in (t / 2, sz - t / 2):
            ps.append(bx('cre', sx + 0.012, sy + 0.012, t, 0, 0, zz, edge, bev=0, uv=0.7))
        for sxn in (-1, 1):
            ps.append(qbox('crc', t, t, sz, sxn * (sx / 2 - t / 2 + 0.008), -(sy / 2 - t / 2 + 0.008), sz / 2, edge, faces='fxXz'))
        o = mk(ps, 'cr')
        B.move(o, rot_deg=(0, 0, rot), loc=(x, y, z))
        return o

    def lamp(self, x, y, z, s=1.0):
        """小提燈（便宜版）：底座、四根柱、玻璃罩、燈芯（發光）、頂蓋、提環。"""
        M = self.M
        ps = [lat('lpb', [(0.0, 0), (0.09 * s, 0), (0.1 * s, 0.03 * s), (0.08 * s, 0.05 * s), (0.0, 0.05 * s)], M['M'], 10, sub=0, uv=None)]
        for k in range(4):
            a = TAU * (k + 0.5) / 4
            ps.append(cyl('lpp', 0.008 * s, 0.22 * s, (0.072 * s * math.cos(a), 0.072 * s * math.sin(a), 0.05 * s), M['M'], 4, uv=None))
        ps.append(cyl('lpg', 0.066 * s, 0.2 * s, (0, 0, 0.06 * s), self.th('glass', 'clearGlass'), 10, uv=None))
        ps.append(B.uvsphere('lpf', 0.03 * s, (0, 0, 0.15 * s), 6, 4, M['GLOW']))
        ps.append(lat('lpt', [(0.0, 0.27 * s), (0.1 * s, 0.27 * s), (0.06 * s, 0.33 * s), (0.02 * s, 0.36 * s), (0.0, 0.37 * s)], M['M'], 10, sub=0, uv=None))
        r = ring3d('lpr', [(0.035 * s, -0.006 * s), (0.045 * s, -0.006 * s), (0.045 * s, 0.006 * s), (0.035 * s, 0.006 * s)], 8, M['M'])
        B.move(r, loc=(0, 0, 0.41 * s), rot_deg=(90, 0, 0))
        ps.append(r)
        o = mk(ps, 'lamp')
        B.move(o, loc=(x, y, z))
        return o

    def bookstack(self, candle=True):
        R, M = self.rnd, self.M
        ps, z = [], 0.0
        for k in range(R.randint(3, 6)):
            th_ = R.uniform(0.035, 0.06)
            wv, dv = R.uniform(0.2, 0.28), R.uniform(0.15, 0.2)
            b = book('bs', 0, 0, 0, th_, dv, wv, M['COV'][R.randint(0, len(M['COV']) - 1)], pages=M['pages'], lie=True)
            B.move(b, rot_deg=(0, 0, R.uniform(-14, 14)), loc=(R.uniform(-0.02, 0.02), -0.16, z))
            ps.append(b)
            z += th_
        gl = []
        if candle:
            c, g = self.candle_parts(0.02, -0.16, z, h=0.1)
            ps += c
            gl += g
        return ps, gl

    def basket(self):
        R, M = self.rnd, self.M
        ps = [lat('bsk', [(0.0, 0), (0.16, 0), (0.2, 0.04), (0.22, 0.22), (0.24, 0.24), (0.21, 0.25), (0.19, 0.06), (0.0, 0.03)], M['basket'], 16, sub=0, close=False)]
        for k in range(3):   # 捲起來的布／毛線
            c = cyl('yarn', 0.06, 0.2, (0, 0, 0), M['FAB'][k % len(M['FAB'])], 12, uv=None)
            B.move(c, rot_deg=(R.uniform(50, 80), 0, R.uniform(0, 180)), loc=(R.uniform(-0.08, 0.08), R.uniform(-0.06, 0.06), 0.14))
            ps.append(c)
        for p in ps:
            B.move(p, loc=(0, -0.26, 0))
        return ps, []

    def barrel(self):
        r, h, n = 0.28, 0.72, 16
        ps = [lat('brl', [(0.0, 0), (r * 0.86, 0), (r * 0.96, h * 0.25), (r, h * 0.5), (r * 0.96, h * 0.75), (r * 0.86, h), (0.0, h)], self.M['W'], n, sub=0, uv=0.8)]
        for zz in (0.12, 0.88):
            rr = r * (0.86 + 0.14 * math.sin(math.pi * zz)) + 0.006
            ps.append(ring3d('brh', [(rr - 0.004, zz * h - 0.02), (rr + 0.006, zz * h - 0.02), (rr + 0.006, zz * h + 0.02), (rr - 0.004, zz * h + 0.02)], n, self.M['M']))
        for p in ps:
            B.move(p, loc=(0, -0.32, 0))
        return ps, []

    def hatboxes(self):
        R, M = self.rnd, self.M
        ps, z = [], 0.0
        for k, r in enumerate((0.22, 0.17, 0.12)):
            h = r * 0.9
            c = M['FAB'][(k + 1) % len(M['FAB'])] if k % 2 == 0 else M['jars'][k % len(M['jars'])]
            ps.append(cyl('hb', r, h, (R.uniform(-0.02, 0.02), -0.25, z), c, 16, uv=0.6))
            ps.append(cyl('hbl', r + 0.008, 0.03, (R.uniform(-0.01, 0.01), -0.25, z + h - 0.02), M['jars'][(k + 2) % len(M['jars'])], 16, uv=None))
            z += h + 0.012
        return ps, []

    def post(self, h=2.95, w=0.14):
        """樑柱：靠牆的一根方柱（柱頭、柱腳加一圈線板）。"""
        M = self.M
        ps = [bx('pst', w, w * 0.7, h, 0, -w * 0.35, h / 2, M['W'], bev=0.01, uv=0.8)]
        ps.append(bx('pstb', w + 0.05, w * 0.7 + 0.04, 0.16, 0, -w * 0.35 - 0.01, 0.08, M['W'], bev=0.012, uv=0.8))
        ps.append(bx('pstc', w + 0.05, w * 0.7 + 0.04, 0.1, 0, -w * 0.35 - 0.01, h - 0.05, M['W'], bev=0.012, uv=0.8))
        return ps, []

    def pipes(self, L=2.0, z0=0.0):
        """沿牆的管線（銅管兩條＋閥門＋壓力錶）。"""
        M = self.M
        ps = []
        for k, (dz, r) in enumerate(((0.0, 0.035), (0.12, 0.025))):
            ps.append(cyl('pp', r, L, (0, 0, 0), M['M'], 12, uv=None))
            B.move(ps[-1], rot_deg=(0, 90, 0), loc=(-L / 2, -0.08 - k * 0.02, z0 + dz))
            for x in (-L / 2 + 0.2, L / 2 - 0.2):
                ps.append(bx('ppc', 0.04, 0.1, 0.05, x, -0.05, z0 + dz, M['M'], bev=0.006, uv=None))
        g = cyl('gauge', 0.06, 0.03, (0, 0, 0), M['M'], 18, uv=None)
        B.move(g, rot_deg=(90, 0, 0), loc=(0.3, -0.1, z0 + 0.25))
        ps.append(g)
        fc = cyl('gface', 0.05, 0.005, (0, 0, 0), M['pages'], 18, uv=None)
        B.move(fc, rot_deg=(90, 0, 0), loc=(0.3, -0.132, z0 + 0.25))
        ps.append(fc)
        ps.append(cyl('vstem', 0.012, 0.08, (-0.4, -0.08, z0 + 0.03), M['M'], 8, uv=None))
        wh = ring3d('valve', [(0.04, -0.008), (0.05, -0.008), (0.05, 0.008), (0.04, 0.008)], 14, self.M['jars'][-1])
        B.move(wh, loc=(-0.4, -0.08, z0 + 0.12))
        ps.append(wh)
        return ps, []

    def garland(self, L=1.6, leaf=None):
        """一條垂下來的乾燥花／葉串（掛在牆頂）。"""
        R, M = self.rnd, self.M
        ps = []
        pts = sag((-L / 2, -0.06, 0.0), (L / 2, -0.06, 0.0), 0.22, 10)
        ps.append(tube('gw', pts, 0.006, M['M'], res=4, bres=1, kind='POLY'))
        for k, p in enumerate(pts[1:-1]):
            for j in range(1):
                a = R.uniform(0, TAU)
                s = B.uvsphere('gl', 0.05, (0, 0, 0), 6, 4, (leaf or M['leaf'])[(k + j) % len(leaf or M['leaf'])])
                B.move(s, scale=(1.4, 0.6, 0.9), rot_deg=(0, 0, math.degrees(a)), loc=(p[0] + math.cos(a) * 0.03, p[1] - 0.02, p[2] - 0.02 - j * 0.04))
                ps.append(s)
            if k % 2 == 0:
                ps.append(B.uvsphere('gb', 0.028, (p[0], p[1] - 0.04, p[2] - 0.07), 6, 4, M['jars'][k % len(M['jars'])]))
        return ps, []

    def stool_lamp(self):
        """小凳子＋桌燈（燈罩發光）。"""
        M = self.M
        ps = [cyl('stt', 0.17, 0.04, (0, -0.22, 0.42), M['W'], 20, uv=None)]
        for k in range(3):
            a = TAU * k / 3
            ps.append(tube('stl', [(0.12 * math.cos(a), -0.22 + 0.12 * math.sin(a), 0.0), (0.08 * math.cos(a), -0.22 + 0.08 * math.sin(a), 0.42)], 0.016, M['W2'], res=4, bres=1, kind='POLY'))
        ps.append(cyl('lb', 0.05, 0.03, (0, -0.22, 0.46), M['M'], 14, uv=None))
        ps.append(cyl('ls', 0.012, 0.22, (0, -0.22, 0.49), M['M'], 8, uv=None))
        ps.append(lat('lsh', [(0.06, 0.0), (0.12, 0.0), (0.075, 0.13), (0.055, 0.13)], M['GLOW'], 20, sub=0, close=False))
        B.move(ps[-1], loc=(0, -0.22, 0.62))
        return ps, [(0, -0.22, 0.68, '#ffc888')]

    def floor_lamp(self, h=1.45):
        """立燈：圓底座、細桿、會發光的燈罩（晚上是房間裡一團暖光）。"""
        M = self.M
        ps = [lat('flb', [(0.0, 0.0), (0.15, 0.0), (0.16, 0.015), (0.1, 0.035), (0.03, 0.05), (0.0, 0.05)], M['M'], 12, sub=0, uv=None)]
        ps.append(cyl('flp', 0.014, h - 0.05, (0, 0, 0.05), M['M'], 6, uv=None))
        ps.append(lat('fls', [(0.1, 0.0), (0.2, 0.0), (0.13, 0.26), (0.11, 0.26)], self.th('d_shade', M['GLOW']), 14, sub=0, close=False, uv=None))
        B.move(ps[-1], loc=(0, 0, h - 0.18))
        for p in ps:
            B.move(p, loc=(0, -0.24, 0))
        return ps, [(0, -0.24, h - 0.05, '#ffc888')]

    def tall_plant(self, h=1.25):
        """大盆栽（琴葉榕之類）：陶盆、樹幹、一層一層的大葉子。"""
        R, M = self.rnd, self.M
        r = 0.2
        ps = [lat('tpp', [(0.0, 0), (r * 0.7, 0), (r * 0.95, r * 1.2), (r * 1.02, r * 1.3), (r * 0.9, r * 1.32), (0.0, r * 1.25)], M['pot'], 14, sub=0, uv=None)]
        ps.append(tube('tpt', [(0, 0, r * 1.2), (0.03, 0.0, h * 0.5), (-0.02, 0.01, h * 0.92)], 0.022, M['W2'], res=3, bres=1, kind='BEZIER'))
        for k in range(11):
            t = 0.3 + 0.7 * k / 10
            a = k * 2.4 + R.uniform(-0.3, 0.3)
            z = r * 1.2 + (h - r * 1.2) * t
            L = 0.28 - 0.12 * t + R.uniform(-0.03, 0.03)
            ps.append(blade('tpl', (0.0, 0.0, z), (math.cos(a), math.sin(a)), L, 0.16, L * 0.35, M['leaf'][k % len(M['leaf'])], n=3, curl=0.25))
        for p in ps:
            B.move(p, loc=(0, -0.3, 0))
        return ps, []

    def trunks(self):
        """兩三個疊起來的舊皮箱（皮帶、銅角）。"""
        R, M = self.rnd, self.M
        ps, z = [], 0.0
        for k, (w, d, hh) in enumerate(((0.78, 0.46, 0.3), (0.62, 0.38, 0.24), (0.46, 0.3, 0.18))[:R.choice((2, 3))]):
            c = M['COV'][R.randint(0, len(M['COV']) - 1)]
            rz = R.uniform(-7, 7)
            q = [bx('trk', w, d, hh, 0, 0, hh / 2, c, bev=0.02, uv=None)]
            for sx in (-0.28, 0.28):
                q.append(qbox('trs', 0.05, d + 0.01, hh + 0.01, sx * w, 0, hh / 2, M['W2'], faces='fbz'))
            q.append(qbox('trh', 0.12, 0.03, 0.02, 0, -d / 2 - 0.012, hh * 0.72, M['M'], faces='fxXz'))
            o = mk(q, 'trunk')
            B.move(o, rot_deg=(0, 0, rz), loc=(R.uniform(-0.03, 0.03), -0.3, z))
            ps.append(o)
            z += hh
        return ps, []

    # ═════════════ 花園 ═════════════
    def flowers_parts(self, x, y, z, r=0.14, n=7, cols=None):
        R, M = self.rnd, self.M
        cols = cols or self.th('d_flowers', M['jars'])
        ps = []
        for k in range(n):
            a = TAU * k / n + R.uniform(-0.3, 0.3)
            rr = r * R.uniform(0.2, 0.75)
            h = R.uniform(0.08, 0.2)
            ps.append(tube('fst', [(x + rr * math.cos(a) * 0.5, y + rr * math.sin(a) * 0.5, z), (x + rr * math.cos(a), y + rr * math.sin(a), z + h)], 0.005, M['leaf'][0], res=4, bres=1, kind='POLY'))
            f = B.uvsphere('fl', R.uniform(0.026, 0.04), (0, 0, 0), 6, 4, cols[k % len(cols)])
            B.move(f, scale=(1, 1, 0.7), loc=(x + rr * math.cos(a), y + rr * math.sin(a), z + h + 0.01))
            ps.append(f)
        for k in range(3):
            a = TAU * k / 3 + R.uniform(-0.3, 0.3)
            ps.append(blade('fl', (x, y, z), (math.cos(a), math.sin(a)), r * 0.9, 0.05, 0.04, M['leaf'][k % len(M['leaf'])], n=3, curl=0.3))
        return ps

    def pots(self):
        """兩三個陶盆：一盆開花、一盆葉子。"""
        R = self.rnd
        ps = []
        for k, (x, r) in enumerate(((-0.16, 0.15), (0.14, 0.11), (0.02, 0.09))[:R.choice((2, 3))]):
            y = -0.2 - (0.12 if k == 2 else 0.0)
            if k == 1 or R.random() < 0.4:
                ps += self.plant_parts(x, y, 0, r=r, tall=0.05)
            else:
                ps.append(lat('fpot', [(0.0, 0), (r * 0.62, 0), (r * 0.9, r * 0.95), (r * 0.98, r * 1.05), (r * 0.86, r * 1.1), (0.0, r * 1.02)], self.M['pot'], 12, sub=0))
                B.move(ps[-1], loc=(x, y, 0))
                ps += self.flowers_parts(x, y, r * 1.02, r=r * 0.9, n=6)
        return ps, []

    def planter(self, w=1.0):
        M = self.M
        ps = [bx('plb', w, 0.3, 0.26, 0, -0.17, 0.13, M['W'], bev=0.012, uv=0.7)]
        for sx in (-1, 1):
            ps.append(bx('plf', 0.05, 0.32, 0.3, sx * (w / 2 - 0.02), -0.17, 0.15, M['W2'], bev=0.006, uv=0.7))
        ps.append(bx('pls', w - 0.06, 0.24, 0.02, 0, -0.17, 0.255, M['W2'], bev=0.0, uv=None))
        n = int(w / 0.22)
        for k in range(n):
            ps += self.flowers_parts(-w / 2 + 0.12 + k * (w - 0.24) / max(1, n - 1), -0.17, 0.26, r=0.13, n=4)
        return ps, []

    def can(self):
        M = self.M
        ps = [lat('can', [(0.0, 0), (0.1, 0), (0.11, 0.02), (0.1, 0.2), (0.08, 0.22), (0.0, 0.22)], M['M'], 12, sub=0)]
        ps.append(tube('spout', [(0.08, 0, 0.05), (0.2, 0, 0.18), (0.26, 0, 0.26)], 0.012, M['M'], res=4, bres=1, kind='BEZIER'))
        ps.append(tube('hdl', [(-0.06, 0, 0.21), (-0.02, 0, 0.32), (0.05, 0, 0.21)], 0.01, M['M'], res=6, bres=1, kind='BEZIER'))
        for p in ps:
            B.move(p, rot_deg=(0, 0, 30), loc=(0, -0.2, 0))
        return ps, []

    def tuft(self, r=0.18):
        R, M = self.rnd, self.M
        ps = []
        for k in range(7):
            a = TAU * k / 7 + R.uniform(-0.3, 0.3)
            L = r * R.uniform(0.8, 1.4)
            ps.append(blade('gt', (0, 0, 0), (math.cos(a), math.sin(a)), L, 0.035, -L * 0.6, M['leaf'][k % len(M['leaf'])], n=3, curl=0.2))
        return ps, []

    def ground_lantern(self):
        M = self.M
        ps = [self.lamp(0, -0.15, 0, s=0.9)]
        return ps, [(0, -0.15, 0.15 * 0.9, '#ffc070')]

