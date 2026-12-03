"""薔薇夜宴 Rose · 三個新樓層（第三輪），用 ../lvgen.py 蓋：
  閣樓   月光閣樓：酒紅錦緞壁紙、黑檀屋樑、魚鱗石板瓦的山牆屋頂與一扇看得到月亮的天窗、圓窗；
         月亮吊燈、音樂盒（打開蓋子，薔薇在裡面轉）、禮服人台（推一下會晃）、舊信箱、照片牆、書櫃、窗邊臥榻
  地下室 古董收藏室：黑檀護牆板＋錦緞、三道拱龕、黑白大理石棋盤地；落地大鐘（鐘擺）、古董地球儀（網頁端放上會轉的球）、
         三座收藏櫃、古董寶箱、扭蛋機、兩盞鐵燭台吊燈
  花園   月下薔薇園：深綠草地、修剪整齊的樹籬（開著薔薇）、石板小徑、哥德式路燈；三層石噴泉（月汐）、兩叢會綻放的薔薇、薔薇拱門；
         房子是深色石牆、尖頂的魚鱗石板瓦、屋脊上一排鐵花欄
跑法：$BPY tools/blender/space/rose/levels.py [attic cellar garden link]，再 python3 tools/blender/space/quantize.py rose"""
import sys, os, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from lvgen import *

GOLD, EB, WAL = 'gold_antique', 'darkWood_ebony', 'walnut_dark'
PAL = {
    '*': '#8a6a70', 'plaster_wine': '#520c22', 'plaster_mauve': '#a86070', 'darkWood_ebony': '#3a2118', 'walnut_dark': '#9a6448', 'walnut_rose': '#a06a50', 'gold_antique': '#d6ad52', 'slate_scale': '#3a3040',
    'velvet_wine': '#7a1230', 'velvet_rose': '#b23a56', 'velvet_black': '#241418', 'felt_gold': '#c9a24a', 'felt_moss': '#3a5a3a', 'felt_hedge': '#24402a', 'leather_wine': '#7a1230', 'leather_black': '#1a1014',
    'ceramic_bone': '#ebdcc2', 'ceramic_rose': '#c8203e', 'ceramic_ruby': '#8a0c24', 'ceramic_blush': '#f0a0b0', 'ceramic_leaf': '#2f6a46', 'marble_black': '#1a1418', 'marble_cream': '#d8ccb4',
    'paper_aged': '#e8d6b0', 'lacquer_black': '#0b0709', 'lacquer_wine': '#7a1230', 'plastic_wine': '#a01834', 'plastic_gold': '#d6ad52', 'plastic_black': '#201418', 'iron': '#2a2a30',
    'concrete_gothic': '#6a6272', 'concrete_rock': '#6a6068', 'concrete_deep': '#403840', 'concrete_path': '#8a8490', 'art_rug_rose': '#5a0f24', 'water_pond': '#2a3a5a', 'gold': '#f0c560',
    'ceramic_ph0': '#c8203e', 'ceramic_ph1': '#e8d6b0', 'ceramic_ph2': '#2a1a30', 'ceramic_ph3': '#b89060', 'ceramic_ph4': '#5a2040',
    'emissive_warm': '#ffd09a', 'emissive_amber': '#ffb25a', 'emissive_moon': '#e8eeff', 'emissive_sky': '#1a1030', 'emissive_win': '#2a1840', 'emissive_lit': '#ffb25a',
    '_skip': ('clearGlass', 'opticalGlass'),
}


def cresting(fy, by0, BD, pr):
    """屋脊上一排鐵花欄（尖矛＋小圓圈），兩端各一根尖塔。"""
    ps = []
    y, z = by0 + BD / 2, pr[-1][1] + 0.14
    ps.append(tube('crail', [(-3.9, y, z + 0.06), (3.9, y, z + 0.06)], 0.012, 'iron', res=4, bres=1, kind='POLY'))
    for k in range(27):
        x = -3.9 + k * 0.3
        ps.append(tube('cspk', [(x, y, z), (x, y, z + 0.2)], 0.01, 'iron', res=4, bres=1, kind='POLY'))
        ps.append(lat('ctip', [(0.0, z + 0.2), (0.022, z + 0.2), (0.0, z + 0.27)], 'iron', 4, sub=0))
        if k % 2:
            r = ring3d('cring', [(0.03, -0.006), (0.04, -0.006), (0.04, 0.006), (0.03, 0.006)], 10, 'iron')
            B.move(r, rot_deg=(90, 0, 0), loc=(x + 0.15, y, z + 0.14))
            ps.append(r)
    for sx in (-1, 1):
        ps.append(lat('spire', [(0.0, z - 0.1), (0.07, z - 0.1), (0.06, z + 0.1), (0.02, z + 0.5), (0.0, z + 0.62)], 'iron', 8, sub=0))
        B.move(ps[-1], loc=(sx * 3.95, y, 0))
    return ps


TH = dict(
    room='rose', PAL=PAL,
    a_roofkind='gable', a_skylight=True, a_winkind='round',
    a_floor=['walnut_rose', 'walnut_rose', 'walnut_rose'], a_edge=EB, a_wall='plaster_mauve', a_ceil=WAL, a_roof='slate_scale', a_beam=EB, a_trim=GOLD,
    a_sky='emissive_sky', a_win='emissive_win', a_rug=('art_rug_rose', 'velvet_wine'),
    wood=EB, wood2=WAL, metal=GOLD, fabric=['velvet_wine', 'velvet_rose', 'velvet_black', 'felt_gold'], leather='leather_wine', glow='emissive_warm', glass='clearGlass',
    covers=['leather_wine', 'velvet_black', 'felt_gold', 'leather_black', 'velvet_rose', 'paper_aged'], board='velvet_black', frames=[GOLD, EB, GOLD], ribbon='velvet_rose',
    trunk='leather_black', trunk_in='velvet_wine', side_top='marble_black', door=EB,
    c_style='panel', c_arches=True, c_wall='plaster_wine', c_wain=EB, c_wain2=WAL, c_trim=GOLD, c_beam=EB, c_alcove='velvet_black', c_tiles=('marble_cream', 'marble_black'), c_rug=('art_rug_rose', 'velvet_wine'),
    c_layers=[(0.5, 'concrete_rock'), (1.6, 'concrete_deep'), (2.6, 'concrete_rock'), (3.0, 'felt_moss')],
    vit_frame=GOLD, vit_base=EB, vit_shelf='ceramic_bone', vit_glow='emissive_amber', chest=EB, chest_in='velvet_wine', gems=['ceramic_rose', 'ceramic_leaf'],
    gacha_body='lacquer_wine', caps=['plastic_wine', 'plastic_gold', 'ceramic_bone', 'plastic_black'], stair=WAL,
    g_ground='felt_moss', g_layers=[(-0.45, 'concrete_rock'), (-0.25, 'concrete_deep'), (-0.02, 'felt_moss')], g_stone=['concrete_path'], g_fence='hedge', g_fencemat='felt_hedge', g_fencemat2='ceramic_rose', g_amp=0.5,
    f_wall='concrete_gothic', f_trim='ceramic_bone', f_roof='slate_scale', f_roofmat='slate_scale', f_door='lacquer_wine', f_glow='emissive_lit', f_winkind='arch', f_box=EB, f_flowers=['ceramic_rose', 'ceramic_ruby', 'ceramic_blush'],
    f_extra=cresting, f_step='ceramic_bone', f_wain='concrete_deep',
    clock_post='lacquer_black', clock_face='ceramic_bone', clock_ink='iron', bench_frame='lacquer_black', bench_wood=WAL, pet_wall='concrete_gothic', pet_roof='slate_scale', pet_trim='ceramic_bone',
    hatch_frame=EB, hatch_leaf=WAL, link_pad='ceramic_bone', link_stair='lacquer_black',
    link_layers=[(-0.7, 'concrete_rock'), (-0.5, 'concrete_deep'), (-0.32, 'felt_moss')],
)


def rose_head(name, x, y, z, r, mat, leaf='ceramic_leaf'):
    """一朵小薔薇：兩層壓扁的球＋一片葉子。"""
    a = B.uvsphere(name, r, (0, 0, 0), 10, 7, mat)
    B.move(a, scale=(1.0, 1.0, 0.7), loc=(x, y, z))
    b = B.uvsphere(name + 'c', r * 0.62, (0, 0, 0), 8, 6, mat)
    B.move(b, scale=(1.0, 1.0, 0.8), loc=(x, y, z + r * 0.45))
    lf = B.uvsphere(name + 'l', r * 0.7, (0, 0, 0), 6, 4, leaf)
    B.move(lf, scale=(1.3, 0.6, 0.25), loc=(x + r * 0.9, y, z - r * 0.4))
    return [a, b, lf]


def trunk_fill():
    """舊信箱裡：一綑一綑用緞帶綁好的舊信、一朵乾燥薔薇。"""
    ps = []
    for i, (x, y) in enumerate(((-0.22, 0.02), (0.02, -0.05), (0.24, 0.04))):
        ps.append(bx('bundle', 0.2, 0.14, 0.07, x, y, 0.4 + 0.01 * i, 'paper_aged', bev=0.006, uv=None))
        ps.append(bx('bband', 0.03, 0.15, 0.075, x, y, 0.4 + 0.01 * i, 'velvet_rose', bev=0.003, uv=None))
    ps += rose_head('drose', 0.05, 0.1, 0.47, 0.035, 'ceramic_ruby')
    return ps


def books_deco():
    """書櫃上：玻璃罩裡的一朵薔薇。"""
    ps = [cyl('jbase', 0.07, 0.025, (0.33, -0.02, 0.45), EB, 16, uv=None)]
    ps += rose_head('jrose', 0.33, -0.02, 0.54, 0.03, 'ceramic_rose')
    ps.append(lat('jar', [(0.0, 0.475), (0.06, 0.475), (0.06, 0.6), (0.04, 0.65), (0.0, 0.66)], 'clearGlass', 16, sub=1))
    B.move(ps[-1], loc=(0.33, -0.02, 0))
    return ps


def crescent(r=0.3, k=0.75, off=0.1, n=12):
    pts = []
    for i in range(n + 1):
        a = -math.pi / 2 + math.pi * i / n
        pts.append((r * math.cos(a), r * math.sin(a)))
    for i in range(n, -1, -1):
        a = -math.pi / 2 + math.pi * i / n
        pts.append((off + r * k * math.cos(a), r * 0.86 * math.sin(a)))
    return pts


def attic(furn):
    fu = []
    # 月亮吊燈：彎月（發光）＋金框，從屋脊垂下來
    ps = [B.extrude_outline('moon', crescent(0.26), 0.08, 'emissive_moon')]
    ps.append(B.uvsphere('mstar', 0.035, (-0.06, 0, -0.32), 8, 6, GOLD))
    ps.append(cyl('cord', 0.006, 1.3, (0, 0, 0.3), 'iron', 6, uv=None))
    ps.append(B.uvsphere('cap', 0.03, (0, 0, 0.3), 8, 6, GOLD))
    ps.append(tube('mhang', [(0, 0, 0.3), (0, 0, 0.26)], 0.008, GOLD, res=4, bres=1, kind='POLY'))
    fu += furn('attic', 'lamp', [mk(ps, 'moonlamp')], (0.0, 0.1), 0.0, fp=(0.5, 0.5), y=1.75)
    # 音樂盒（放在大理石小圓桌上）：蓋子 musicbox_lid 從後緣掀開，裡面一朵薔薇 musicbox_spin 會轉
    ps = [lat('mtab', [(0.0, 0.0), (0.2, 0.0), (0.18, 0.03), (0.05, 0.08), (0.035, 0.6), (0.1, 0.64), (0.0, 0.64)], EB, 24, sub=0),
          cyl('mtop', 0.3, 0.025, (0, 0, 0.64), 'marble_cream', 32, uv=None), ring3d('medge', [(0.29, -0.012), (0.31, -0.012), (0.31, 0.012), (0.29, 0.012)], 32, GOLD)]
    B.move(ps[-1], loc=(0, 0, 0.665))
    ps.append(bx('mbox', 0.34, 0.24, 0.12, 0, 0, 0.725, 'lacquer_wine', bev=0.01, uv=None))
    ps.append(bx('mband', 0.35, 0.25, 0.02, 0, 0, 0.75, GOLD, bev=0.003, uv=None))
    ps.append(bx('min', 0.3, 0.2, 0.01, 0, 0, 0.784, 'velvet_wine', bev=0, uv=None))
    for sx in (-1, 1):
        for sy in (-1, 1):
            ps.append(B.uvsphere('mfoot', 0.018, (sx * 0.15, sy * 0.1, 0.67), 8, 6, GOLD))
    lid = mk([bx('mlid', 0.34, 0.24, 0.035, 0, 0, 0.805, 'lacquer_wine', bev=0.01, uv=None), bx('mplate', 0.12, 0.07, 0.006, 0, 0, 0.825, GOLD, bev=0.002, uv=None)], 'musicbox_lid')
    pivot(lid, (0, 0.12, 0.79))
    sp = [cyl('mst', 0.006, 0.1, (0, 0, 0.785), GOLD, 6, uv=None), cyl('mdisc', 0.05, 0.01, (0, 0, 0.785), GOLD, 20, uv=None)]
    sp += rose_head('mrose', 0, 0, 0.9, 0.04, 'ceramic_rose')
    spin = mk(sp, 'musicbox_spin')
    fu += furn('attic', 'musicbox', [mk(ps, 'musictable'), lid, spin], (-2.5, 1.05), 0.6, top=0.665, fp=(0.65, 0.65))
    # 禮服人台：裙子＋上身 dress_sway 以底座為支點晃
    ps = [lat('dbase', [(0.0, 0.0), (0.24, 0.0), (0.22, 0.03), (0.04, 0.06), (0.0, 0.06)], EB, 20, sub=0), cyl('dpole', 0.015, 0.2, (0, 0, 0.05), GOLD, 8, uv=None)]
    skirt = lat('skirt', [(0.0, 0.16), (0.44, 0.16), (0.43, 0.24), (0.34, 0.48), (0.22, 0.78), (0.15, 0.94), (0.0, 0.94)], 'velvet_wine', 28, sub=1)
    hem = ring3d('hem', [(0.42, -0.018), (0.45, -0.018), (0.45, 0.018), (0.42, 0.018)], 36, GOLD)
    B.move(hem, loc=(0, 0, 0.19))
    bod = lat('bodice', [(0.0, 0.92), (0.15, 0.92), (0.135, 1.02), (0.17, 1.16), (0.165, 1.3), (0.1, 1.37), (0.04, 1.39), (0.0, 1.39)], 'velvet_black', 24, sub=1)
    sash = ring3d('sash', [(0.145, -0.03), (0.165, -0.03), (0.165, 0.03), (0.145, 0.03)], 24, 'velvet_rose')
    B.move(sash, loc=(0, 0, 0.95))
    bow = bx('dbow', 0.18, 0.05, 0.09, 0, 0.16, 0.95, 'velvet_rose', bev=0.025, uv=None)
    neck = cyl('dneck', 0.025, 0.09, (0, 0, 1.38), EB, 10, uv=None)
    knob = B.uvsphere('dknob', 0.045, (0, 0, 1.5), 10, 6, GOLD)
    dress = mk([skirt, hem, bod, sash, bow, neck, knob] + rose_head('drose', 0.08, -0.15, 1.2, 0.035, 'ceramic_rose'), 'dress_sway')
    pivot(dress, (0, 0, 0.16))
    fu += furn('attic', 'dress', [mk(ps, 'dressbase'), dress], (-1.45, 1.6), 0.5, fp=(0.9, 0.9))
    return fu


def cellar(furn):
    fu = []
    # 落地大鐘：鐘擺 gclock_pend 在玻璃門後面擺
    ps = [bx('gplinth', 0.62, 0.4, 0.12, 0, 0, 0.06, EB, bev=0.015, uv=0.7), bx('gcase', 0.5, 0.32, 1.5, 0, 0, 0.87, EB, bev=0.015, uv=0.7),
          bx('ghood', 0.62, 0.38, 0.52, 0, 0, 1.87, EB, bev=0.015, uv=0.7), bx('gcrown', 0.7, 0.42, 0.06, 0, 0, 2.16, GOLD, bev=0.01, uv=None)]
    ps.append(B.extrude_outline('gped', rarch(0, 0.6, 2.19, 2.19, 0.16), 0.36, EB))
    for sx in (-1, 0, 1):
        ps.append(B.uvsphere('gfin', 0.04 if sx else 0.05, (sx * 0.3, 0, 2.24 if sx else 2.4), 8, 6, GOLD))
    face = cyl('gface', 0.2, 0.02, (0, 0, 0), 'ceramic_bone', 32, uv=None)
    B.move(face, rot_deg=(90, 0, 0), loc=(0, -0.19, 1.87))
    ps.append(face)
    ring = ring3d('gring', [(0.19, -0.012), (0.225, -0.012), (0.225, 0.012), (0.19, 0.012)], 32, GOLD)
    B.move(ring, rot_deg=(90, 0, 0), loc=(0, -0.2, 1.87))
    ps.append(ring)
    for k in range(12):
        a = TAU * k / 12
        ps.append(bx('tk', 0.014, 0.006, 0.04 if k % 3 else 0.06, 0.165 * math.sin(a), -0.205, 1.87 + 0.165 * math.cos(a), 'iron', bev=0, uv=None))
    ps.append(bx('hh', 0.016, 0.006, 0.11, 0.025, -0.21, 1.92, 'iron', bev=0, uv=None))
    ps.append(bx('mh', 0.012, 0.006, 0.15, -0.05, -0.212, 1.9, 'iron', bev=0, uv=None))
    ps.append(bx('gwin', 0.3, 0.01, 0.92, 0, -0.165, 0.98, 'clearGlass', bev=0.002, uv=None))
    for (sx, sz, x, z) in ((0.36, 0.04, 0, 1.46), (0.36, 0.04, 0, 0.5), (0.04, 0.96, -0.17, 0.98), (0.04, 0.96, 0.17, 0.98)):
        ps.append(bx('gwf', sx, 0.03, sz, x, -0.165, z, GOLD, bev=0.005, uv=None))
    pend = [cyl('prod', 0.008, 0.78, (0, -0.08, 0.62), GOLD, 6, uv=None)]
    bob = cyl('pbob', 0.085, 0.02, (0, 0, 0), GOLD, 28, uv=None)
    B.move(bob, rot_deg=(90, 0, 0), loc=(0, -0.08, 0.62))
    pend.append(bob)
    pd = mk(pend, 'gclock_pend')
    pivot(pd, (0, -0.08, 1.4))
    fu += furn('cellar', 'gclock', [mk(ps, 'gclock'), pd], (-2.9, -2.4), 0.0, fp=(0.7, 0.5))
    # 古董地球儀的底座與子午環（球是網頁端加的，才會有貼圖、會轉）
    ps = [lat('gst', [(0.0, 0.0), (0.26, 0.0), (0.25, 0.04), (0.08, 0.09), (0.05, 0.5), (0.09, 0.56), (0.0, 0.57)], EB, 24, sub=0)]
    for k in range(3):
        a = TAU * k / 3
        ps.append(tube('gleg', [(0.06 * math.cos(a), 0.06 * math.sin(a), 0.5), (0.37 * math.cos(a), 0.37 * math.sin(a), 0.95)], 0.015, GOLD, res=4, bres=1, kind='POLY'))
    hz = ring3d('ghz', [(0.34, -0.015), (0.4, -0.015), (0.4, 0.015), (0.34, 0.015)], 40, GOLD)
    B.move(hz, loc=(0, 0, 0.95))
    ps.append(hz)
    mer = ring3d('gmer', [(0.335, -0.01), (0.355, -0.01), (0.355, 0.01), (0.335, 0.01)], 40, GOLD)
    B.move(mer, rot_deg=(90, 0, 0), loc=(0, 0, 0.95))
    ps.append(mer)
    fu += furn('cellar', 'globe', [mk(ps, 'globe')], (2.75, -0.95), -0.4, fp=(0.9, 0.9))
    return fu


def cellar_lamp(i):
    """鐵燭台吊燈：一圈鐵環上六根蠟燭（火焰發光）。"""
    ps = [ring3d('cring', [(0.3, -0.012), (0.33, -0.012), (0.33, 0.012), (0.3, 0.012)], 28, 'iron')]
    B.move(ps[0], loc=(0, 0, -0.75))
    for k in range(6):
        a = TAU * k / 6
        x, y = 0.315 * math.cos(a), 0.315 * math.sin(a)
        ps.append(cyl('ccup', 0.03, 0.02, (x, y, -0.75), GOLD, 10, uv=None))
        ps.append(cyl('ccan', 0.018, 0.1, (x, y, -0.73), 'ceramic_bone', 10, uv=None))
        fl = B.uvsphere('cfl', 0.014, (0, 0, 0), 6, 4, 'emissive_warm')
        B.move(fl, scale=(1, 1, 1.8), loc=(x, y, -0.6))
        ps.append(fl)
        ps.append(tube('cch', [(x * 0.95, y * 0.95, -0.75), (0, 0, -0.05)], 0.004, 'iron', res=4, bres=1, kind='POLY'))
    ps.append(cyl('ccap', 0.05, 0.04, (0, 0, -0.06), GOLD, 12, uv=None))
    ps.append(cyl('ccord', 0.008, 0.1, (0, 0, -0.06), 'iron', 6, uv=None))
    o = mk(ps, 'lamp%d' % i)
    B.move(o, loc=(0, 0, 0.9))
    return o


def lamp_post(name, x, z):
    o = mk([lat(name + 'p', [(0.0, 0), (0.09, 0), (0.08, 0.06), (0.035, 0.1), (0.03, 1.15), (0.05, 1.18), (0.0, 1.18)], 'lacquer_black', 12, sub=0),
            lantern(name + 'l', 0, 0, 1.18, 'iron', glass='clearGlass', glow='emissive_amber', s=1.0),
            lat(name + 't', [(0.0, 1.48), (0.02, 1.48), (0.0, 1.62)], 'iron', 6, sub=0)], name)
    B.move(o, loc=P(x, z))
    return o


def bush(name, r, seed, blooms=True, mat='ceramic_rose'):
    """一叢薔薇：幾顆壓扁的深綠球（葉）＋花。回傳 (葉, [花])。"""
    rnd = random.Random(seed)
    lv, fl = [], []
    for k in range(6):
        a = TAU * k / 6 + rnd.uniform(-0.3, 0.3)
        rr = r * rnd.uniform(0.3, 0.6)
        s = B.uvsphere(name + 'lf', r * rnd.uniform(0.45, 0.6), (0, 0, 0), 12, 8, 'felt_hedge')
        B.move(s, scale=(1, 1, 0.8), loc=(rr * math.cos(a), rr * math.sin(a), r * rnd.uniform(0.45, 0.75)))
        lv.append(s)
    top = B.uvsphere(name + 'lt', r * 0.55, (0, 0, r * 1.0), 12, 8, 'felt_hedge')
    lv.append(top)
    if blooms:
        for k in range(9):
            a = TAU * k / 9 + rnd.uniform(-0.2, 0.2)
            h = r * rnd.uniform(0.5, 1.35)
            rr = r * (0.75 if h < r else 0.5)
            fl += rose_head(name + 'f%d' % k, rr * math.cos(a), rr * math.sin(a), h, r * 0.16, [mat, 'ceramic_ruby', 'ceramic_blush'][k % 3])
    return lv, fl


def garden_deco():
    ps = []
    for i, (x, z) in enumerate(((-1.05, -1.55), (0.95, -0.25))):
        ps.append(lamp_post('lp%d' % i, x, z))
    for i, (x, z) in enumerate(((-3.55, 2.55), (3.45, 2.6), (-1.0, -2.85), (2.6, -2.8))):   # 小薔薇叢
        lv, fl = bush('sb%d' % i, 0.34, 10 + i)
        o = mk(lv + fl, 'sb%d' % i)
        B.move(o, loc=P(x, z))
        ps.append(o)
    for i, (x, z) in enumerate(((-2.2, -2.75), (0.3, -2.8))):   # 圓錐形修剪樹
        o = mk([lat('tp', [(0.0, 0.0), (0.12, 0.0), (0.12, 0.2), (0.0, 0.22)], 'concrete_gothic', 12, sub=0),
                lat('tc', [(0.0, 0.2), (0.3, 0.25), (0.22, 0.7), (0.12, 1.05), (0.0, 1.25)], 'felt_hedge', 16, sub=1)], 'topi%d' % i)
        B.move(o, loc=P(x, z))
        ps.append(o)
    return ps


def garden(furn):
    fu = []
    # 三層石噴泉（月汐）：水面 fountain_water（網頁端漾開、亮起來）
    ps = [lat('fbasin', [(0.0, 0.0), (0.82, 0.0), (0.85, 0.06), (0.86, 0.28), (0.8, 0.32), (0.74, 0.3), (0.72, 0.1), (0.0, 0.1)], 'ceramic_bone', 40, sub=1),
          lat('fped', [(0.0, 0.1), (0.16, 0.1), (0.12, 0.3), (0.08, 0.6), (0.12, 0.7), (0.0, 0.72)], 'ceramic_bone', 20, sub=1),
          lat('fbowl', [(0.0, 0.66), (0.42, 0.7), (0.45, 0.78), (0.4, 0.8), (0.0, 0.74)], 'ceramic_bone', 32, sub=1),
          lat('fped2', [(0.0, 0.78), (0.07, 0.78), (0.05, 1.05), (0.08, 1.1), (0.0, 1.12)], 'ceramic_bone', 16, sub=1),
          lat('fbowl2', [(0.0, 1.08), (0.22, 1.1), (0.24, 1.16), (0.2, 1.17), (0.0, 1.13)], 'ceramic_bone', 24, sub=1),
          lat('ftop', [(0.0, 1.15), (0.04, 1.15), (0.03, 1.3), (0.06, 1.34), (0.0, 1.42)], GOLD, 12, sub=1)]
    ps += rose_head('frose', 0.0, 0.0, 1.45, 0.05, 'ceramic_rose')
    water = mk([cyl('fw1', 0.74, 0.02, (0, 0, 0.24), 'water_pond', 40, uv=None), cyl('fw2', 0.38, 0.015, (0, 0, 0.76), 'water_pond', 32, uv=None),
                cyl('fw3', 0.19, 0.01, (0, 0, 1.15), 'water_pond', 20, uv=None)], 'fountain_water')
    fu += furn('garden', 'fountain', [mk(ps, 'fountain'), water], (2.55, 0.45), 0.0, fp=(1.8, 1.8))
    # 兩叢會綻放的大薔薇（花 bush_petals 網頁端從花苞放大）
    for i, (x, z) in enumerate(((-3.4, -2.3), (3.45, -1.35))):
        lv, fl = bush('rb%d' % i, 0.55, 30 + i)
        fu += furn('garden', 'rosebush%d' % i, [mk(lv, 'rbush%d' % i), mk(fl, 'bush_petals%d' % i)], (x, z), 0.4 * i, fp=(1.1, 1.1))
    # 薔薇拱門：兩根鐵柱＋半圓拱，爬滿薔薇
    ps = []
    for sx in (-1, 1):
        ps.append(tube('apost', [(sx * 0.55, 0, 0.0), (sx * 0.55, 0, 1.5)], 0.025, 'lacquer_black', res=4, bres=1, kind='POLY'))
        ps.append(tube('apost', [(sx * 0.55, 0.18, 0.0), (sx * 0.55, 0.18, 1.5)], 0.02, 'lacquer_black', res=4, bres=1, kind='POLY'))
    for dy in (0.0, 0.18):
        arc = [(0.55 * math.cos(a), dy, 1.5 + 0.55 * math.sin(a)) for a in [k / 12 * math.pi for k in range(13)]]
        ps.append(tube('aarc', arc, 0.022, 'lacquer_black', res=8, bres=1, kind='POLY'))
    rnd = random.Random(12)
    for k in range(22):
        a = rnd.uniform(0, math.pi)
        if k < 8:
            x, z = (-0.55 if k % 2 else 0.55), rnd.uniform(0.3, 1.45)
        else:
            x, z = 0.55 * math.cos(a), 1.5 + 0.55 * math.sin(a)
        lf = B.uvsphere('alf', rnd.uniform(0.07, 0.11), (0, 0, 0), 8, 6, 'felt_hedge')
        B.move(lf, scale=(1, 1.6, 1), loc=(x, 0.09, z))
        ps.append(lf)
        if k % 2 == 0:
            ps += rose_head('ar%d' % k, x + 0.03, 0.0 if k % 4 else 0.18, z + 0.05, 0.05, ['ceramic_rose', 'ceramic_ruby', 'ceramic_blush'][k % 3])
    fu += furn('garden', 'arbor', [mk(ps, 'arbor')], (1.35, 1.95), -0.35, fp=(1.3, 0.5))
    return fu


HOOKS = dict(trunk_fill=trunk_fill, books_deco=books_deco, attic=attic, cellar=cellar, cellar_lamp=cellar_lamp, garden_deco=garden_deco, garden=garden)

if __name__ == '__main__':
    run(TH, HOOKS, sys.argv[1:])
