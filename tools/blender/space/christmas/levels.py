"""聖誕小屋 Christmas · 三個新樓層（第三輪），用 ../lvgen.py 蓋：
  閣樓   星空閣樓：積雪的山牆屋頂、屋頂上一大扇看得到星星的天窗、圓窗；望遠鏡、舊玩具箱（打開彈出小丑）、搖搖木馬、星星吊燈、照片牆、書櫃、窗邊臥榻
  地下室 禮物倉庫：直條松木板牆、紅色護條；一疊會倒下來的禮物、雪橇、三座收藏櫃、雪橇木箱（錢包）、禮物扭蛋機、兩盞星星吊燈
  花園   雪地庭院：積雪的地面與白色木柵欄、掛燈的松樹、雪人、結冰的小池塘（月亮倒影＝月汐）、路燈；房子正面有花圈、紅門、煙囪
跑法：$BPY tools/blender/space/christmas/levels.py [attic cellar garden link]，再 python3 tools/blender/space/quantize.py christmas"""
import sys, os, math, random
HERE = os.path.dirname(os.path.abspath(__file__))
sys.path.insert(0, os.path.dirname(HERE))
from lvgen import *

GOLD, WAL, PINE = 'gold_warm', 'walnut_beam', 'oak_pine'
PAL = {
    '*': '#a89880', 'oak_floor': '#c89a62', 'oak_pine': '#e0b27a', 'oak_plank': '#d6a06a', 'walnut_beam': '#6a4026', 'gold_warm': '#e8b85a', 'ribbon_gold': '#e8b85a',
    'snow_cap': '#f2f7ff', 'ceramic_snow': '#f8fbff', 'ceramic_ice': '#d4e8f8', 'ceramic_red': '#c8202e', 'ceramic_green': '#1f7a4a', 'ceramic_cream': '#f3ead2', 'ceramic_gold': '#e8b85a',
    'felt_red': '#b8202c', 'felt_cream': '#f1e6cc', 'felt_pine': '#1f6a3a', 'velvet_red': '#b01a30', 'velvet_green': '#1f6a42', 'leather_brown': '#6a3a22', 'leather_red': '#a8202c',
    'pine_green': '#2a6a40', 'lacquer_pine': '#12402e', 'lacquer_toyred': '#b8242c', 'plastic_red': '#d02a2a', 'plastic_green': '#2a9a4a', 'plastic_gold': '#e8b85a', 'iron': '#3a3f48',
    'concrete_stone': '#9a958e', 'concrete_deep': '#5a5048', 'concrete_rock': '#7a746c', 'stone_hearth': '#b8b0a4', 'ceramic_paper': '#f4eee0', 'paper_kraft': '#e0c494', 'art_rug_knit': '#c8403a',
    'ceramic_ph0': '#e85a50', 'ceramic_ph1': '#5a9a6a', 'ceramic_ph2': '#f2d8b0', 'ceramic_ph3': '#9ab8d8', 'ceramic_ph4': '#c8a060', 'gold': '#f0c560',
    'emissive_warm': '#ffd9a0', 'emissive_win': '#ffe2b0', 'emissive_sky': '#2a3a6a', 'emissive_star': '#fff2c0', 'emissive_fire': '#ff7a2a',
    '_skip': ('clearGlass', 'opticalGlass', 'ice_clear', 'frostedGlass_ice'),
}


def wreath(cx, fy):
    w = ring3d('wreath', [(0.16, -0.05), (0.26, -0.05), (0.26, 0.05), (0.16, 0.05)], 24, 'pine_green')
    B.move(w, rot_deg=(90, 0, 0), loc=(cx, fy - 0.03, 1.65))
    ps = [w]
    for k in range(8):
        a = TAU * k / 8
        ps.append(B.uvsphere('berry', 0.03, (cx + 0.21 * math.cos(a), fy - 0.09, 1.65 + 0.21 * math.sin(a)), 6, 4, 'ceramic_red'))
    ps.append(bx('bow', 0.18, 0.05, 0.08, cx, fy - 0.1, 1.42, 'felt_red', bev=0.02, uv=None))
    return ps


def chimney_snow(fy, by0, BD, pr):
    return [bx('csnow', 0.66, 0.66, 0.06, 2.4, by0 + BD / 2 + 0.6, pr[-1][1] + 0.7, 'snow_cap', bev=0.03, uv=None)]


TH = dict(
    room='christmas', PAL=PAL,
    a_roofkind='gable', a_skylight=True, a_winkind='round',
    a_floor=['oak_floor', 'oak_floor', PINE], a_edge=WAL, a_wall='oak_plank', a_ceil=PINE, a_roof='snow_cap', a_beam=WAL, a_trim=GOLD,
    a_sky='emissive_sky', a_win='emissive_win', a_rug=('felt_red', 'felt_cream'),
    wood=WAL, wood2=PINE, metal=GOLD, fabric=['velvet_red', 'felt_cream', 'velvet_green', 'felt_red'], leather='leather_brown', glow='emissive_warm', glass='clearGlass',
    covers=['leather_red', 'velvet_green', 'felt_cream', 'leather_brown', 'ceramic_gold', 'felt_red'], board='felt_cream', frames=[GOLD, WAL, 'ceramic_cream'], ribbon='felt_red',
    trunk='lacquer_toyred', trunk_in='velvet_green', side_top='ceramic_cream', door='lacquer_toyred',
    c_style='boards', c_wall='oak_plank', c_wall2=PINE, c_beam=WAL, c_trim='felt_red', c_floor=['oak_floor', PINE], c_rug=('art_rug_knit', 'felt_cream'),
    c_layers=[(0.5, 'concrete_rock'), (1.6, 'concrete_deep'), (2.6, 'concrete_rock'), (3.0, 'snow_cap')],
    vit_frame=GOLD, vit_base='lacquer_pine', vit_shelf='ceramic_cream', vit_glow='emissive_warm', chest=WAL, chest_in='velvet_red', gems=['ceramic_red', 'ceramic_green'],
    gacha_body='lacquer_toyred', caps=['plastic_red', 'plastic_green', 'plastic_gold', 'ceramic_snow'], stair=PINE,
    g_ground='snow_cap', g_layers=[(-0.45, 'concrete_rock'), (-0.25, 'concrete_deep'), (-0.02, 'snow_cap')], g_stone=['concrete_stone', 'stone_hearth'], g_fence='picket', g_fencemat='ceramic_snow', g_fencemat2='ceramic_cream', g_amp=1.6,
    f_wall='oak_plank', f_trim=WAL, f_roof='snow_cap', f_roofmat='snow_cap', f_door='lacquer_toyred', f_glow='emissive_lit', f_winkind='arch', f_box=WAL, f_flowers=['ceramic_red', 'pine_green'],
    f_wreath=wreath, f_chimney='stone_hearth', f_extra=chimney_snow, f_step='stone_hearth', f_wain=WAL,
    clock_post='lacquer_pine', clock_face='ceramic_cream', clock_ink='iron', bench_frame='lacquer_pine', bench_wood=PINE, pet_wall='lacquer_toyred', pet_roof='snow_cap', pet_trim=WAL,
    hatch_frame=WAL, hatch_leaf=PINE, link_pad='ceramic_snow', link_stair=WAL,
    link_layers=[(-0.7, 'concrete_rock'), (-0.5, 'concrete_deep'), (-0.32, 'snow_cap')],
)


def trunk_fill():
    """舊玩具箱裡：積木、小鼓、一隻小熊（彈出來的小丑網頁端另外做）。"""
    ps = []
    for i, (x, y, c) in enumerate(((0.12, 0.05, 'plastic_red'), (0.22, -0.06, 'plastic_green'), (0.3, 0.07, 'plastic_gold'))):
        ps.append(bx('blk', 0.09, 0.09, 0.09, x, y, 0.4 + 0.02 * i, c, bev=0.01, uv=None))
    ps.append(cyl('drum', 0.08, 0.08, (-0.25, 0.0, 0.37), 'ceramic_red', 16, uv=None))
    ps.append(cyl('drumt', 0.082, 0.01, (-0.25, 0.0, 0.45), 'ceramic_cream', 16, uv=None))
    ps.append(B.uvsphere('bear', 0.08, (0.0, 0.1, 0.45), 12, 8, 'leather_brown'))
    ps.append(B.uvsphere('bearh', 0.06, (0.0, 0.1, 0.56), 12, 8, 'leather_brown'))
    return ps


def books_deco():
    g = B.uvsphere('globe', 0.09, (0.33, -0.02, 0.56), 16, 10, 'ceramic_ice')
    return [g, cyl('gbase', 0.07, 0.04, (0.33, -0.02, 0.46), WAL, 14, uv=None)]


def attic(furn):
    fu = []
    fu += furn('attic', 'scope', telescope(GOLD, WAL, band='felt_red'), (-2.5, 1.05), 0.6, fp=(0.9, 0.9))
    # 星星吊燈（從屋脊垂下來）
    st = B.extrude_outline('star', star_pts(0.26, 0.11), 0.1, 'emissive_star')
    ps = [st, B.extrude_outline('starf', star_pts(0.3, 0.14), 0.06, GOLD)]
    ps.append(cyl('cord', 0.006, 1.3, (0, 0, 0.3), 'iron', 6, uv=None))
    ps.append(B.uvsphere('cap', 0.03, (0, 0, 0.3), 8, 6, GOLD))
    fu += furn('attic', 'lamp', [mk(ps, 'starlamp')], (0.0, 0.1), 0.0, fp=(0.5, 0.5), y=1.75)
    # 搖搖木馬（horse_rock 會前後搖：鉸點在弧形底座的中心）
    ps = []
    for s in (-1, 1):
        arc = [(0.62 * math.sin(a), s * 0.2, 0.62 - 0.62 * math.cos(a) + 0.03) for a in [k / 10 * 1.4 - 0.7 for k in range(11)]]
        ps.append(tube('rocker', arc, 0.03, WAL, res=6, bres=1, kind='POLY'))
    for x in (-0.28, 0.28):
        for s in (-1, 1):
            ps.append(tube('leg', [(x, s * 0.2, 0.1), (x * 0.8, s * 0.12, 0.42)], 0.025, WAL, res=6, bres=1, kind='POLY'))
    body = B.uvsphere('body', 0.22, (0, 0, 0.5), 18, 10, 'ceramic_cream')
    B.move(body, scale=(1.6, 0.75, 0.75))
    ps.append(body)
    ps.append(tube('neck', [(0.25, 0, 0.55), (0.36, 0, 0.78)], 0.08, 'ceramic_cream', res=8, bres=1, kind='POLY'))
    hd = B.uvsphere('head', 0.11, (0.42, 0, 0.82), 14, 8, 'ceramic_cream')
    B.move(hd, scale=(1.4, 0.8, 0.85))
    ps.append(hd)
    for k in range(6):
        ps.append(B.uvsphere('mane', 0.045, (0.22 + k * 0.035, 0, 0.66 + k * 0.035), 8, 6, 'felt_red'))
    ps.append(bx('saddle', 0.22, 0.3, 0.04, -0.02, 0, 0.66, 'felt_red', bev=0.01, uv=None))
    ps.append(tube('tail', [(-0.33, 0, 0.55), (-0.45, 0, 0.5), (-0.5, 0, 0.38)], 0.03, 'felt_red', res=6, bres=1, kind='POLY'))
    for s in (-1, 1):
        ps.append(B.uvsphere('eye', 0.015, (0.52, s * 0.06, 0.86), 6, 4, 'iron'))
    horse = mk(ps, 'horse_rock')
    pivot(horse, (0, 0, 0.65))
    fu += furn('attic', 'horse', [horse], (-1.45, 1.6), 0.5, fp=(1.1, 0.6))
    return fu


def gift(name, x, y, z, s, paper, ribbon, rot=0.0):
    o = mk([bx(name + 'b', s[0], s[1], s[2], 0, 0, s[2] / 2, paper, bev=0.012, uv=0.5),
            bx(name + 'r1', s[0] + 0.01, 0.04, s[2] + 0.01, 0, 0, s[2] / 2, ribbon, bev=0.004, uv=None),
            bx(name + 'r2', 0.04, s[1] + 0.01, s[2] + 0.01, 0, 0, s[2] / 2, ribbon, bev=0.004, uv=None),
            B.uvsphere(name + 'bow', 0.05, (0, 0, s[2] + 0.02), 8, 6, ribbon)], name)
    B.move(o, rot_deg=(0, 0, rot), loc=(x, y, z))
    return o


def cellar(furn):
    fu = []
    # 一疊禮物（每個禮物是獨立節點 gift_<n>，網頁端點一下會被物理推倒，長按重新疊好）
    ps = [bx('pal', 1.7, 0.8, 0.1, 0, 0, 0.05, WAL, bev=0.01, uv=0.8)]
    pap = [('felt_red', GOLD), ('velvet_green', 'felt_red'), ('ceramic_cream', 'felt_red'), ('paper_kraft', 'velvet_green'), ('ceramic_gold', 'felt_red'), ('felt_red', 'ceramic_cream')]
    gs = [(-0.5, 0.0, 0.1, (0.55, 0.5, 0.42)), (0.12, 0.05, 0.1, (0.5, 0.5, 0.36)), (0.6, -0.05, 0.1, (0.4, 0.42, 0.3)),
          (-0.45, 0.02, 0.52, (0.4, 0.38, 0.3)), (0.1, 0.0, 0.46, (0.36, 0.34, 0.3)), (-0.42, 0.0, 0.82, (0.26, 0.26, 0.22))]
    gifts = [gift('gift_%d' % i, x, y, z, s, pap[i][0], pap[i][1], rot=(i * 23) % 40 - 20) for i, (x, y, z, s) in enumerate(gs)]
    fu += furn('cellar', 'gifts', [mk(ps, 'pallet')] + gifts, (-2.78, -2.3), 0.1, fp=(1.75, 0.85))
    # 雪橇（鈴鐺 sled_bells 會晃）
    ps = []
    for s in (-1, 1):
        run = [(-0.75, s * 0.32, 0.04), (0.55, s * 0.32, 0.04), (0.75, s * 0.32, 0.12), (0.82, s * 0.32, 0.3), (0.72, s * 0.32, 0.4)]
        ps.append(tube('run', run, 0.025, GOLD, res=6, bres=2))
        for x in (-0.5, 0.0, 0.45):
            ps.append(cyl('strut', 0.02, 0.22, (x, s * 0.32, 0.05), GOLD, 8, uv=None))
    ps.append(bx('seat', 1.2, 0.72, 0.18, -0.05, 0, 0.36, 'lacquer_toyred', bev=0.04, uv=0.7))
    ps.append(bx('back', 0.16, 0.72, 0.42, -0.62, 0, 0.62, 'lacquer_toyred', bev=0.06, uv=0.7))
    ps.append(bx('front', 0.12, 0.66, 0.24, 0.52, 0, 0.5, 'lacquer_toyred', bev=0.04, uv=0.7))
    ps.append(cushion('scush', -0.1, 0, 0.47, 0.9, 0.62, 0.1, 'felt_cream'))
    ps.append(tube('trim', [(-0.68, -0.37, 0.84), (-0.68, 0.37, 0.84)], 0.022, GOLD, res=6, bres=1, kind='POLY'))
    ps.append(gift('sg1', -0.2, 0.05, 0.52, (0.34, 0.3, 0.26), 'velvet_green', GOLD, rot=12))
    ps.append(gift('sg2', 0.15, -0.1, 0.52, (0.26, 0.24, 0.2), 'ceramic_cream', 'felt_red', rot=-18))
    bells = [tube('strap', [(0.55, -0.34, 0.62), (0.55, 0.34, 0.62)], 0.012, 'leather_red', res=4, bres=1, kind='POLY')]
    for k in range(4):
        bells.append(B.uvsphere('bell', 0.04, (0.6, -0.24 + k * 0.16, 0.57), 10, 8, GOLD))
    bl = mk(bells, 'sled_bells')
    pivot(bl, (0.55, 0, 0.62))
    fu += furn('cellar', 'sled', [mk(ps, 'sled'), bl], (2.75, -1.0), -0.5, top=0.5, fp=(1.7, 0.9))
    return fu


def cellar_lamp(i):
    st = B.extrude_outline('star', star_pts(0.16, 0.07), 0.08, 'emissive_star')
    B.move(st, loc=(0, 0, -0.95))
    ps = [st, B.extrude_outline('starf', star_pts(0.19, 0.09), 0.05, GOLD)]
    B.move(ps[-1], loc=(0, 0, -0.95))
    ps.append(cyl('cord', 0.006, 0.8, (0, 0, -0.8), 'iron', 6, uv=None))
    ps.append(cyl('cap', 0.05, 0.03, (0, 0, 0.0), GOLD, 12, uv=None))
    o = mk(ps, 'lamp%d' % i)
    B.move(o, loc=(0, 0, 0.9))
    return o


def garden_deco():
    ps = []
    rnd = random.Random(4)
    for i, (x, z, h) in enumerate(((3.45, 2.6, 1.3), (-3.55, 2.55, 1.1), (2.6, -2.8, 1.0), (-1.0, -2.85, 0.9))):
        p = mk(pine('pn%d' % i, h, 0.5 * h, 'pine_green', snow='snow_cap', lights=['emissive_warm', 'ceramic_red', 'ceramic_gold'], seed=i), 'pn%d' % i)
        B.move(p, loc=P(x, z))
        ps.append(p)
    for i in range(9):   # 小雪堆
        x, z = rnd.uniform(-3.6, 3.6), rnd.uniform(-2.6, 2.7)
        m = B.uvsphere('mound', rnd.uniform(0.15, 0.3), (0, 0, 0), 12, 6, 'snow_cap')
        B.move(m, scale=(1.0, 0.8, 0.35), loc=P(x, z, -0.03))
        ps.append(m)
    for i, (x, z) in enumerate(((-1.05, -1.55), (0.95, -0.25))):   # 路燈
        o = mk([lat('lp', [(0.0, 0), (0.07, 0), (0.06, 0.05), (0.03, 0.08), (0.03, 1.1), (0.0, 1.1)], 'lacquer_pine', 12, sub=0),
                lantern('ll', 0, 0, 1.1, GOLD, glass='clearGlass', glow='emissive_warm', s=1.0),
                cyl('lsnow', 0.09, 0.03, (0, 0, 1.43), 'snow_cap', 10, uv=None)], 'lp%d' % i)
        B.move(o, loc=P(x, z))
        ps.append(o)
    return ps


def garden(furn):
    fu = []
    # 結冰的小池塘（月汐）：冰面 pond_ice、月亮倒影 pond_moon、石頭圍邊
    ps = []
    rnd = random.Random(9)
    for k in range(14):
        a = TAU * k / 14
        ps.append(rock('pr', 0.78 * math.cos(a), 0.55 * math.sin(a), 0.0, 0.11 + rnd.uniform(0, 0.05), 'concrete_stone', seed=k, squash=0.6, seg=9))
        ps.append(B.uvsphere('ps', 0.07, (0.78 * math.cos(a), 0.55 * math.sin(a), 0.09), 8, 5, 'snow_cap'))
    base = mk(ps, 'pond_rim')
    ice = cyl('pond_ice', 0.74, 0.03, (0, 0, 0.0), 'ceramic_ice', 40, uv=None)
    B.move(ice, scale=(1.0, 0.7, 1.0))
    moon = cyl('pond_moon', 0.16, 0.004, (0.15, 0.08, 0.032), 'emissive_moon', 24, uv=None)
    fu += furn('garden', 'pond', [base, mk([ice], 'pond_ice'), mk([moon], 'pond_moon')], (2.55, 0.45), 0.0, fp=(1.8, 1.3))
    # 雪人（帽子 snowman_hat 會跳起來）
    ps = [B.uvsphere('b1', 0.34, (0, 0, 0.3), 20, 12, 'snow_cap'), B.uvsphere('b2', 0.25, (0, 0, 0.78), 18, 10, 'snow_cap'), B.uvsphere('b3', 0.18, (0, 0, 1.13), 16, 10, 'snow_cap')]
    nose = lat('nose', [(0.0, 0.0), (0.03, 0.0), (0.0, 0.16)], 'ceramic_orange', 10, sub=0)
    B.move(nose, rot_deg=(90, 0, 0), loc=(0, -0.17, 1.13))
    ps.append(nose)
    for s in (-1, 1):
        ps.append(B.uvsphere('eye', 0.022, (s * 0.06, -0.16, 1.19), 6, 4, 'iron'))
        ps.append(tube('arm', [(s * 0.22, 0, 0.85), (s * 0.5, 0, 1.0), (s * 0.58, 0, 1.12)], 0.015, WAL, res=4, bres=1, kind='POLY'))
    for k in range(3):
        ps.append(B.uvsphere('btn', 0.025, (0, -0.245 + 0.005 * k, 0.86 - k * 0.1), 6, 4, 'iron'))
    sc = ring3d('scarf', [(0.16, -0.04), (0.2, -0.04), (0.2, 0.04), (0.16, 0.04)], 20, 'felt_red')
    B.move(sc, loc=(0, 0, 0.99))
    ps.append(sc)
    ps.append(bx('scarft', 0.08, 0.03, 0.22, 0.12, -0.17, 0.88, 'felt_red', bev=0.01, uv=None))
    hat = mk([cyl('brim', 0.17, 0.02, (0, 0, 1.27), 'iron', 18, uv=None), cyl('crown', 0.11, 0.2, (0, 0, 1.28), 'iron', 18, uv=None), cyl('hband', 0.112, 0.04, (0, 0, 1.3), 'felt_red', 18, uv=None)], 'snowman_hat')
    pivot(hat, (0, 0, 1.27))
    fu += furn('garden', 'snowman', [mk(ps, 'snowman'), hat], (1.35, 1.95), -0.35, fp=(0.8, 0.8))
    # 兩棵可以搖的大松樹（搖一下雪掉下來）
    for i, (x, z, h) in enumerate(((-3.45, -2.35, 1.9), (3.45, -1.35, 1.7))):
        fu += furn('garden', 'pine%d' % i, [mk(pine('tree%d' % i, h, 0.48 * h, 'pine_green', snow='snow_cap', lights=['emissive_warm', 'ceramic_red', 'ceramic_gold', 'emissive_star'], seed=7 + i), 'tree')], (x, z), 0.0, fp=(1.0, 1.0))
    return fu


HOOKS = dict(trunk_fill=trunk_fill, books_deco=books_deco, attic=attic, cellar=cellar, cellar_lamp=cellar_lamp, garden_deco=garden_deco, garden=garden)

if __name__ == '__main__':
    run(TH, HOOKS, sys.argv[1:])
