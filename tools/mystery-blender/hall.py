# -*- coding: utf-8 -*-
"""大廳：半寫實的私人劇院＋偵探事務所（24×21 公尺、挑高 4.6 公尺）。"""
import os, math
import numpy as np
import bpy
import mbl
from mbl import log
import build as BLD
import hall_detail

HALL = {'x0': -12, 'x1': 12, 'z0': -10, 'z1': 11, 'H': 4.6}

def build_hall():
    cap = mbl.load_capture('hall')
    QUICK = BLD.QUICK
    mbl.reset(samples=24 if QUICK else BLD.SAMPLES)
    hb = next(x for x in cap['batches'] if x['name'] == 'hall')
    cb = next(x for x in cap['batches'] if x['name'] == 'hallCeil')
    objs = mbl.import_batch('hall', hb, include_keep=True)
    cobjs = mbl.import_batch('hall', cb, include_keep=True, coll_name='ceil')
    for _, o, _ in cobjs: o['ceilnode'] = 1
    hall_detail.enhance(objs)
    # 燈光（跟 os/mystery-3d.js 的 hall() 一樣：半球光、主光、三盞點光）＋燈泡
    mbl.world('#ffd8b0', 0.62 / math.pi * 1.7, ground='#3a1a14')
    mbl.sun((-5, -12, -6), 1.05, '#ffe2bc', angle=0.4)
    mbl.point_light((0, 3.0, -2.4), '#ffc988', power=4 * math.pi * 26, radius=0.5)
    mbl.point_light((0, 3.1, -7.2), '#ffc988', power=4 * math.pi * 12, radius=0.4)
    mbl.point_light((HALL['x1'] - 2.4, 2.6, -2.6), '#b8c8ff', power=4 * math.pi * 6, radius=0.3)
    hall_detail.lights()
    mbl.auto_lights([o for o in bpy.context.scene.objects if o.type == 'MESH'], scale=0.8, max_lights=64)
    # 天花板格樑另外一個節點（俯視時藏起來）：先烘它（大廳主體當遮擋），再烘主體
    glb = mbl.GLB()
    ceil_objs = [o for o in bpy.context.scene.objects if o.type == 'MESH' and o.get('ceilnode') and not o.get('noexport')]
    for o in ceil_objs: o['noexport'] = 1; o['ceil_tmp'] = 1
    def wf(c, n):
        f = np.ones(len(c), np.float32)
        f[(c[:, 1] > HALL['H'] - 0.05) & (n[:, 1] < -0.5)] *= 0.5
        f[np.abs(n[:, 1]) > 0.7] *= 1.0
        return f
    nd = BLD.bake_node('hall', 2048 if not QUICK else 2048, k=0.5, weights=wf)
    BLD.add_node(glb, 'hall', nd, {'k': 0.5})
    # 主體已經合併成 hall（不再匯出）；換格樑
    for o in bpy.context.scene.objects:
        if o.get('ceil_tmp'): o['noexport'] = 0
        elif o.type == 'MESH': o['noexport'] = 1
    nd2 = BLD.bake_node('hallCeil', 512, k=0.5)
    BLD.add_node(glb, 'hallCeil', nd2, {'k': 0.5})
    f = os.path.join(mbl.OUTDIR, 'hall.glb')
    n = glb.write(f)
    log('wrote', f, n // 1024, 'KB')

def build():   # build.py 呼叫 hall.build()
    build_hall()
