"""圓桌會議 · 圓桌與玻璃椅 → assets/models/roundtable/table.glb、chair.glb

執行：python tools/blender/roundtable/furniture.py [--preview=預覽圖資料夾] [--out=輸出資料夾]
"""
import math
import os
import sys

sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import bpy  # noqa: E402
import rtlib as L  # noqa: E402

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..'))
opt = dict(a[2:].split('=', 1) for a in sys.argv[1:] if a.startswith('--') and '=' in a)
OUT = opt.get('out') or os.path.join(ROOT, 'assets', 'models', 'roundtable')
PV = opt.get('preview')                         # 預覽圖要存到哪個資料夾（不給就不算預覽圖）

TABLE_R = 1.45        # 桌面半徑
TABLE_H = 0.74        # 桌面高度


def materials():
    L.mat('blackStone_top', '#1a2230', rough=0.16)
    L.mat('blackStone_base', '#11161f', rough=0.3)
    L.mat('silver_inlay', '#cdd6e2', metallic=1, rough=0.25)
    L.mat('silver_trim', '#b9c4d2', metallic=1, rough=0.3)
    L.mat('frostedGlass_lens', '#e9eef5', rough=0.35, transmission=0.9)
    L.mat('acrylic_shell', '#dfe8f4', rough=0.06, transmission=0.94, ior=1.49)
    L.mat('velvet_seat', '#1f2c44', rough=0.9)
    L.mat('brushedMetal_base', '#aeb8c6', metallic=1, rough=0.35)


def build_table():
    """圓桌：薄而有份量的石面（下緣大斜角，看起來輕）、兩圈銀嵌線、中央一口透光的淺井、沙漏形的單柱底座。"""
    R, H, TH = TABLE_R, TABLE_H, 0.052
    top = L.lathe('top', [
        (0.215, H - 0.022), (0.215, H - 0.002), (0.222, H), (R - 0.014, H), (R - 0.004, H - 0.003), (R, H - 0.012),
        (R, H - 0.026), (R - 0.006, H - 0.034), (R - 0.17, H - TH), (0.5, H - TH - 0.004), (0.5, H - TH - 0.03)
    ], 128, 'blackStone_top', sharp=28, uv='top')
    # 桌緣中段的一道金屬腰線
    trim = L.lathe('trim', [(R + 0.0006, H - 0.0255), (R + 0.0022, H - 0.0235), (R + 0.0022, H - 0.0145), (R + 0.0006, H - 0.0125)], 128, 'silver_trim', uv='ring')
    # 兩圈嵌在桌面上的銀線（略高於桌面，避免閃爍）
    def ring(name, r, w):
        return L.lathe(name, [(r - w / 2, H + 0.0002), (r - w / 2 + 0.0012, H + 0.0011), (r + w / 2 - 0.0012, H + 0.0011), (r + w / 2, H + 0.0002)], 128 if r > 0.6 else 96, 'silver_inlay', uv='ring')
    in1, in2 = ring('inlay1', R * 0.665, 0.011), ring('inlay2', R * 0.305, 0.008)
    # 中央的淺井：一圈金屬口、底下一片微凸的霧面玻璃（燈放在它下面，由網頁端加）
    lip = L.lathe('lip', [(0.2, H - 0.012), (0.2, H + 0.0012), (0.206, H + 0.0032), (0.219, H + 0.0032), (0.2245, H + 0.0008), (0.2245, H - 0.001)], 96, 'silver_trim', uv='ring')
    lens_profile = [(0.0, H - 0.0035)] + [(0.2 * math.sin(a), H - 0.012 + 0.0085 * math.cos(a)) for a in [math.pi / 2 * k / 6 for k in range(1, 7)]]
    lens = L.lathe('lens', lens_profile, 64, 'frostedGlass_lens', sharp=None, uv='top')
    # 底座：落地的薄盤 → 向上收成細腰 → 再張開托住桌面；腰上一道銀環
    base = L.lathe('base', [
        (0.0, 0.0), (0.66, 0.0), (0.672, 0.006), (0.672, 0.02), (0.655, 0.03), (0.54, 0.05), (0.4, 0.085), (0.27, 0.15), (0.17, 0.25),
        (0.118, 0.345), (0.108, 0.405), (0.118, 0.455), (0.17, 0.53), (0.27, 0.6), (0.4, 0.648), (0.5, 0.668), (0.5, H - TH - 0.004)
    ], 96, 'blackStone_base', sharp=40, uv='ring')
    collar = L.lathe('collar', [(0.1095, 0.385), (0.1165, 0.389), (0.1165, 0.421), (0.1095, 0.425)], 64, 'silver_trim', uv='ring')
    foot = L.lathe('foot', [(0.6725, 0.0085), (0.6755, 0.0105), (0.6755, 0.0165), (0.6725, 0.0185)], 128, 'silver_trim', uv='ring')
    stone = L.join('table_stone', [top, base])
    metal = L.join('table_metal', [trim, in1, in2, lip, collar, foot])
    lens.name = 'table_lens'
    root = L.empty('table', radius=R, height=H, well=0.2)
    for o in (stone, metal, lens):
        o.parent = root
    return root


def build_chair():
    """玻璃椅：一體成形的透明殼（座面＋椅背，圓角長方形的椅背呼應原本 2D 的座椅）、薄坐墊、單柱圓盤底座。
    椅子面向 -Y… 匯出後 +Z 是正面（人面對的方向）。原點在地面、座面中心的正下方。"""
    SEAT_H, W = 0.455, 0.25
    # 殼的中心線（側面輪廓，y＝前後、z＝高）：座面前緣 → 座面 → 腰部圓弧 → 椅背（微微後仰）
    side = [(-0.235, 0.012, 0.00), (-0.16, 0.0, 0.02), (-0.03, -0.006, 0.0), (0.10, 0.0, 0.0), (0.185, 0.028, 0.0),
            (0.232, 0.10, 0.0), (0.252, 0.20, 0.0), (0.268, 0.31, 0.0), (0.282, 0.42, 0.0), (0.294, 0.512, 0.0)]
    # 每一排的半寬與兩側往上（往前）捲的量
    half = [0.228, 0.246, 0.25, 0.248, 0.24, 0.228, 0.222, 0.22, 0.212, 0.186]
    curl = [0.012, 0.02, 0.026, 0.03, 0.036, 0.042, 0.04, 0.034, 0.026, 0.016]
    cols = 7
    verts, faces = [], []
    for i, (y, z, _) in enumerate(side):
        # 這一排的「上方」方向（座面是 +Z，椅背是朝前 -Y）：取中心線的法線
        py, pz = side[max(0, i - 1)][0], side[max(0, i - 1)][1]
        ny, nz = side[min(len(side) - 1, i + 1)][0], side[min(len(side) - 1, i + 1)][1]
        ty, tz = ny - py, nz - pz
        ln = math.hypot(ty, tz) or 1
        upy, upz = -tz / ln, ty / ln
        for j in range(cols):
            u = -1 + 2 * j / (cols - 1)
            k = abs(u) ** 2.2 * curl[i]
            verts.append((u * half[i], y + upy * k, SEAT_H + z + upz * k))
    rows = len(side)
    for i in range(rows - 1):
        for j in range(cols - 1):
            a = i * cols + j
            faces.append((a, a + 1, a + cols + 1, a + cols))
    shell = L.obj('chair_shell', verts, faces, 'acrylic_shell', uv=None)
    so = shell.modifiers.new('solid', 'SOLIDIFY')
    so.thickness = 0.017
    so.offset = -1
    sub = shell.modifiers.new('sub', 'SUBSURF')
    sub.levels = 2
    sub.render_levels = 2
    L.bake(shell)
    L.fix_normals(shell)
    L.finish(shell, smooth=True, sharp=None, uv='box')
    # 坐墊：貼著座面的一片薄墊
    pv, pf = [], []
    PR, PC = 6, 6
    for i in range(PR):
        t = i / (PR - 1)
        y = -0.2 + 0.36 * t
        zc = 0.004 + 0.016 * (max(0.0, t - 0.78) / 0.22) ** 2 - 0.004 * math.sin(math.pi * t)
        for j in range(PC):
            u = -1 + 2 * j / (PC - 1)
            pv.append((u * (0.19 - 0.012 * t), y, SEAT_H + 0.0165 + zc + abs(u) ** 2.2 * 0.02))
    for i in range(PR - 1):
        for j in range(PC - 1):
            a = i * PC + j
            pf.append((a, a + 1, a + PC + 1, a + PC))
    pad = L.obj('chair_pad', pv, pf, 'velvet_seat', uv=None)
    ps = pad.modifiers.new('solid', 'SOLIDIFY')
    ps.thickness = 0.02
    ps.offset = 1
    pb = pad.modifiers.new('sub', 'SUBSURF')
    pb.levels = 1
    L.bake(pad)
    L.fix_normals(pad)
    L.finish(pad, smooth=True, sharp=None, uv='box', uv_scale=1.0)
    # 底座：圓盤 → 細柱 → 托盤
    base = L.lathe('chair_base', [
        (0.0, 0.0), (0.262, 0.0), (0.27, 0.004), (0.27, 0.011), (0.262, 0.016), (0.12, 0.024), (0.05, 0.036), (0.026, 0.06), (0.022, 0.1),
        (0.022, SEAT_H - 0.075), (0.03, SEAT_H - 0.05), (0.075, SEAT_H - 0.03), (0.125, SEAT_H - 0.024), (0.125, SEAT_H - 0.018), (0.0, SEAT_H - 0.018)
    ], 40, 'brushedMetal_base', sharp=38, uv='ring')
    root = L.empty('chair', seat=SEAT_H, back=SEAT_H + 0.512, head=SEAT_H + 0.66)
    for o in (shell, pad, base):
        o.parent = root
    return root


def main():
    L.reset()
    materials()
    t = build_table()
    L.export_glb(os.path.join(OUT, 'table.glb'))
    if PV:
        L.preview(os.path.join(PV, 'table.png'), cam_pos=(0.6, -4.2, 2.3), look=(0, 0, 0.55), lens=45, world=(0.05, 0.07, 0.11))
    L.reset()
    materials()
    c = build_chair()
    L.export_glb(os.path.join(OUT, 'chair.glb'))
    if PV:
        L.preview(os.path.join(PV, 'chair-a.png'), cam_pos=(1.25, -1.5, 1.15), look=(0, 0.02, 0.52), lens=50, world=(0.05, 0.07, 0.11))
        L.preview(os.path.join(PV, 'chair-b.png'), cam_pos=(-0.9, 1.7, 1.0), look=(0, 0.05, 0.55), lens=50, world=(0.05, 0.07, 0.11))
    void = (t, c)
    del void


main()
