# -*- coding: utf-8 -*-
"""迷霧劇場 3D：用 Blender（bpy）把擷取的程式化場景做成烘焙好的 GLB。

  python3.13 tools/mystery-blender/build.py hall manor …      （不給參數＝全部：props hall 八個主題）
  先要擷取程式化場景的版面：node tools/mystery-blender/capture.mjs
  環境變數 MYS_QUICK=1：低取樣快速預覽；MYS_ONLY=main,roomA…：只做某些節點

輸出 os/mystery/models/<場景>.glb：
  大廳 hall.glb：節點 hall（地板、牆、家具……全部烘好的光照）、hallCeil（天花板格樑；俯視時藏起來）
  包廂 <主題>.glb：節點 main（主包廂）、roomA／roomB（調查區域的兩種樣式）、roomS（公館的靈堂）
  每個節點兩種材質：bake（漫射，執行時用 MeshBasicMaterial 直接顯示）、bakeM（金屬、拋光的東西，執行時再加環境反射）
  extras：{ dims:{W,D,H}, k }（擷取時的房間大小、光照貼圖的亮度倍率）
"""
import sys, os, json, math, time
sys.path.insert(0, os.path.dirname(os.path.abspath(__file__)))
import mbl
from mbl import log, srgb, t2b
import numpy as np
import bpy
from mathutils import Vector

QUICK = os.environ.get('MYS_QUICK') == '1'
ONLY = set(filter(None, os.environ.get('MYS_ONLY', '').split(',')))
SAMPLES = int(os.environ.get('MYS_SAMPLES', '96'))   # 烘焙取樣數（最後再做一次輕微模糊去雜訊）

# 每個場景的燈光、解析度設定（three 的燈光強度 → Cycles：點光 W ≈ 4π × 燭光）
CFG = {
    'hall': {'size': 2048},
}

def key_weight(key):
    if key == 'ceil': return 0.25
    if key in ('wall',): return 0.7
    if key in ('floor', 'rug', 'runner', 'rugP'): return 1.0
    return 1.25

def set_face_weights(ob, fn):
    """依面的位置、法線調整貼圖權重（tw 已經是材質的基本權重×100）"""
    me = ob.data
    tw = me.attributes['tw']; w = np.empty(len(me.polygons), np.int32); tw.data.foreach_get('value', w)
    c = np.empty(len(me.polygons) * 3, np.float32); me.polygons.foreach_get('center', c); c = c.reshape(-1, 3)
    n = np.empty(len(me.polygons) * 3, np.float32); me.polygons.foreach_get('normal', n); n = n.reshape(-1, 3)
    ct = np.stack([c[:, 0], c[:, 2], -c[:, 1]], 1); nt = np.stack([n[:, 0], n[:, 2], -n[:, 1]], 1)
    f = fn(ct, nt)
    w = np.clip(np.round(w * f), 5, 400).astype(np.int32); tw.data.foreach_set('value', w)

def bake_node(name, size, k=0.5, samples=None, weights=None, tsize=None):
    """把目前場景裡可以匯出的物件合併、展開、烘焙。
       一般的東西：顏色×光照烘成一張圖（bake／bakeM）；標了 tiled 的大面積（地板、牆、地毯）：原本會重複的貼圖＋另外一張只有光照的圖（bakeT）"""
    allx = [o for o in bpy.context.scene.objects if o.type == 'MESH' and not o.get('noexport')]
    tiled = [o for o in allx if o.get('tiled')]
    exp = [o for o in allx if not o.get('tiled')]
    res = {'tex': None, 'groups': {}, 'tiled': None}
    if tiled:
        res['tiled'] = bake_tiled(name + '_T', tiled, tsize or max(512, size // 2), k, samples)
    for o in exp:
        if 'tw' not in o: o['tw'] = key_weight(o.get('key', ''))
    if not exp:
        return res
    ob = mbl.join(exp, name)
    if weights: set_face_weights(ob, weights)
    mbl.unwrap_atlas(ob)
    im = mbl.bake(ob, size, samples=samples or (24 if QUICK else SAMPLES))
    data, pil = mbl.lm_to_png_bytes(im, k, quality=80)
    pil.save(os.path.join(mbl.CACHE, name + '.png'))
    gr = mbl.mesh_arrays(ob, want_normals=True)
    mats = ob.data.materials
    out = {'bake': [], 'bakeM': []}
    for mi, (P, U, N, I) in gr.items():
        g = 'bakeM' if mats[mi].get('metal') else 'bake'
        out[g].append((P, U, N, I))
    for g, lst in out.items():
        if not lst: continue
        Ps, Us, Ns, Is, off = [], [], [], [], 0
        for (P, U, N, I) in lst:
            Ps.append(P); Us.append(U); Ns.append(N); Is.append(I + off); off += len(P)
        res['groups'][g] = (np.concatenate(Ps), np.concatenate(Us), np.concatenate(Ns), np.concatenate(Is))
    res['tex'] = data
    tris = sum(len(v[3]) // 3 for v in res['groups'].values())
    log('node', name, 'tris', tris, 'verts', sum(len(v[0]) for v in res['groups'].values()), 'tex', len(data) // 1024, 'KB')
    return res

def bake_tiled(name, objs, size, k, samples):
    """大面積的會重複的貼圖：每個材質一段（UV0＝原本的重複 UV、UV1＝光照貼圖），共用一張只有光照的圖"""
    for o in objs: o['tw'] = 1.0 if o.get('key') != 'ceil' else 0.4
    ob = mbl.join(objs, name)
    mbl.unwrap_atlas(ob, margin=0.004, angle=70)
    im = mbl.bake(ob, size, samples=samples or (24 if QUICK else SAMPLES), light_only=True)
    data, pil = mbl.lm_to_png_bytes(im, k, quality=78)
    pil.save(os.path.join(mbl.CACHE, name + '.png'))
    gr = mbl.mesh_arrays(ob, uv_name='tile', uv2_name='atlas')
    mats = ob.data.materials
    parts = []
    for mi, (P, U, N, I, U2) in gr.items():
        m = mats[mi]; im2 = tile_image(m)
        parts.append({'key': m.get('key'), 'P': P, 'U': U, 'U2': U2, 'I': I, 'img': im2})
    log('tiled', name, [(p['key'], len(p['I']) // 3) for p in parts], 'lm', len(data) // 1024, 'KB')
    return {'lm': data, 'parts': parts}

_tile_cache = {}
def tile_image(m):
    """材質用的重複貼圖（擷取的程式畫貼圖，或 Blender 畫的）→ WebP bytes"""
    from PIL import Image
    import io
    src = m.get('tile_png')
    if not src:
        for n in m.node_tree.nodes:
            if n.type == 'TEX_IMAGE' and n.image and n.name != 'bake_target': src = bpy.path.abspath(n.image.filepath); break
    if not src: return None
    if src in _tile_cache: return _tile_cache[src]
    img = Image.open(src).convert('RGB')
    # 材質的顏色乘上去（擷取的貼圖本身是白底灰階的也照樣對）
    b = m.node_tree.nodes.get('Principled BSDF')
    mix = next((n for n in m.node_tree.nodes if n.type == 'MIX' and n.blend_type == 'MULTIPLY'), None)
    if mix is not None:
        c = mix.inputs[7].default_value; lin = np.array(c[:3]); srgbc = np.where(lin <= 0.0031308, lin * 12.92, 1.055 * lin ** (1 / 2.4) - 0.055)
        if np.any(np.abs(srgbc - 1) > 0.01):
            a = np.asarray(img).astype(np.float32) / 255; a = (a ** 2.2 * lin) ** (1 / 2.2); img = Image.fromarray((np.clip(a, 0, 1) * 255 + 0.5).astype(np.uint8))
    bio = io.BytesIO(); img.save(bio, 'WEBP', quality=86, method=6)
    _tile_cache[src] = bio.getvalue()
    return _tile_cache[src]

def add_node(glb, name, nd, extras):
    prims = []
    if nd.get('tex'):
        t = glb.image(nd['tex'])
        for g, (P, U, N, I) in nd['groups'].items():
            mi = glb.material(g, tex=t)
            for (Pc, Ic, Uc, Nc) in mbl.chunk(P, I, (U, N)):
                prims.append((Pc, Uc, Nc if g == 'bakeM' else None, None, Ic, mi))
    td = nd.get('tiled')
    if td:
        lm = glb.image(td['lm'])
        for p in td['parts']:
            ti = glb.image(p['img'], repeat=True) if p['img'] else None
            mi = glb.material('bakeT', tex=ti, occlusion=lm, extras={'key': p['key']})
            for (Pc, Ic, Uc, U2c) in mbl.chunk(p['P'], p['I'], (p['U'], p['U2'])):
                prims.append((Pc, Uc, None, None, Ic, mi, U2c))
    m, tr, sc = glb.mesh(name, prims)
    ch = glb.node(name + '_q', mesh=m, translation=tr, scale=sc, root=False)   # 量化用的縮放放在子節點（執行時會改外層節點的位置、大小）
    glb.node(name, children=[ch], extras=extras)

def shift_scene(dx):
    for o in bpy.context.scene.objects:
        if o.parent is None: o.location.x -= dx

def import_room(cap, rk, theme):
    """擷取的一個房間（room0 主包廂…）匯進來；桌子當遮擋（不匯出）、窗外／招牌等保留的當光源"""
    b = next(x for x in cap['batches'] if x['name'] == rk)
    objs = mbl.import_batch(theme, b, include_keep=True, include_dyn=('table',))
    return objs

def lights_for_room(cap, rk, info, theme_cfg):
    room = cap['rooms'][rk]; d = room['dims']; H = d['H']
    L = theme_cfg
    # 頭上的主燈（執行時的 lamp）
    lp = (0, L.get('lampY', H - 0.7), 0) if room['main'] else (0, H - 0.6, 0.2)
    lamp_i = L.get('lamp', 10) * (1 if room['main'] else 0.8)
    mbl.point_light(lp, L.get('lampC', '#ffc98a'), power=4 * math.pi * lamp_i * L.get('lampK', 1.0), radius=0.3)
    # 環境光（three 的半球光＋環境貼圖）：天花板、地板讓光穿過（材質 see_through），家具、牆壁之間自然有 AO
    mbl.world(L.get('sky', '#ffd8b0'), L.get('hemi', 0.5) / math.pi * L.get('ambK', 1.7), ground=L.get('ground', '#2a1010'))
    # 主光（three 的 DirectionalLight；天花板不擋）
    kp = L.get('keyPos', (3, 7, 4)); tgt = (0, 0.6, 0)
    mbl.sun((tgt[0] - kp[0], tgt[1] - kp[1], tgt[2] - kp[2]), L.get('key', 0.8) * L.get('keyK', 1.0), L.get('keyC', '#ffe0b8'), angle=0.35)

def build_booth(theme):
    import themes
    cap = mbl.load_capture(theme)
    tcfg = themes.CFG.get(theme, {})
    glbs = {'main': mbl.GLB(), 'rooms': mbl.GLB()}
    nodes = [('room0', 'main')]
    for rk, r in cap['rooms'].items():
        if r['main']: continue
        v = themes.variant(theme, r)
        if v and not any(n == v for _, n in nodes): nodes.append((rk, v))
    for rk, node in nodes:
        if ONLY and node not in ONLY: continue
        room = cap['rooms'][rk]
        mbl.reset(samples=24 if QUICK else SAMPLES)
        objs = import_room(cap, rk, theme)
        shift_scene(room['ox'])
        halos = [dict(h, pos=[h['pos'][0] - room['ox'], h['pos'][1], h['pos'][2]]) for h in cap.get('halos', []) if abs(h['pos'][0] - room['ox']) < 15]
        themes.enhance(theme, node, room, objs, halos=halos)
        lights_for_room(cap, rk, room, tcfg)
        themes.lights(theme, node, room)
        mbl.auto_lights([o for o in bpy.context.scene.objects if o.type == 'MESH'], scale=tcfg.get('bulbK', 1.0))
        d = room['dims']
        def wf(c, n, d=d):
            f = np.ones(len(c), np.float32)
            f[c[:, 2] > d['D'] / 2 - 0.6] *= 0.45           # 前牆（鏡頭那側）很少看到
            f[(c[:, 1] > d['H'] - 0.05) & (n[:, 1] < -0.5)] *= 0.6
            near = np.hypot(c[:, 0], c[:, 2]) < 3.2; f[near & (c[:, 1] < 1.2)] *= 1.3   # 桌子附近的地板
            return f
        size = tcfg.get('size', 2048) if node == 'main' else tcfg.get('sizeRoom', 1024)
        nd = bake_node(theme + '_' + node, size, k=0.5, weights=wf)
        add_node(glbs['main' if node == 'main' else 'rooms'], node, nd, {'dims': d, 'k': 0.5})
    for part, glb in glbs.items():
        if not glb.j['nodes']: continue
        f = os.path.join(mbl.OUTDIR, theme + ('' if part == 'main' else '-rooms') + '.glb')
        n = glb.write(f)
        log('wrote', f, n // 1024, 'KB')

if __name__ == '__main__':
    args = sys.argv[1:] or ['props', 'hall', 'hospital', 'manor', 'rabbit', 'train', 'neon', 'school', 'snow', 'river']
    bad = []
    for a in args:
        t = time.time()
        try:
            if a == 'hall':
                import hall
                hall.build()
            elif a == 'props':
                import props
                props.build()
            else:
                build_booth(a)
        except Exception:
            import traceback; traceback.print_exc(); bad.append(a)
        log('done', a, round(time.time() - t), 's')
    if bad:
        log('FAILED', bad); sys.exit(1)
