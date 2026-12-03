"""辯論社 3D 議事廳 · GLB 量化（建模腳本跑完之後的最後一步；不需要 bpy，只要 numpy）。抄自 tools/blender/space/quantize.py。
把 assets/models/debate/*.glb 的頂點資料壓小——檔案約剩 45%：
  POSITION  float32×3 → int16×3（每個 primitive 自己的中心與半範圍）
  NORMAL    float32×3 → int8×3
  TEXCOORD  float32×2 → uint16×2（每個 primitive 自己的原點與範圍）
  不帶貼圖的材質（自發光、玻璃、水、純色金屬、觀眾剪影…）直接不存 UV；索引能用 uint16 就用 uint16。
還原用的中心與範圍寫在節點的 extras.wq = { p: [[cx,cy,cz,sx,sy,sz]…], t: [[u0,v0,su,sv] | 0…] }（依 primitive 順序），
網頁端 os/debate-3d.js 的 dequant() 載入時還原成 Float32。
注意：這不是標準的 KHR_mesh_quantization 佈局，給別的檢視器看會是壓扁的單位方塊。

用法：python3 tools/blender/debate/quantize.py [檔名…]      # 不給＝全部；已經量化過的檔案會跳過
      python3 tools/blender/debate/quantize.py --check       # 只列出大小
重建 GLB（kit.py／halls.py）之後要再跑一次。"""
import sys, os, json, struct, glob
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', 'assets', 'models', 'debate'))
# 這些材質在網頁端都是沒有貼圖的（純色、自發光、玻璃），UV 不存
NO_UV = {'k_affGlow', 'k_negGlow', 'k_micRing', 'k_glass', 'k_water', 'k_metal', 'k_crowd', 'k_dark', 'k_frame', 'h_emit', 'h_emit2', 'h_glass', 'h_glow', 'h_metal', 'h_dark', 'h_fin', 'h_sky'}
KEEP_UV = {}
CT = {5120: np.int8, 5121: np.uint8, 5122: np.int16, 5123: np.uint16, 5125: np.uint32, 5126: np.float32}
NC = {'SCALAR': 1, 'VEC2': 2, 'VEC3': 3, 'VEC4': 4, 'MAT4': 16}


def read_glb(path):
    d = open(path, 'rb').read()
    magic, ver, total = struct.unpack_from('<III', d, 0)
    assert magic == 0x46546C67, path
    off, js, binc = 12, None, b''
    while off + 8 <= len(d):
        ln, tp = struct.unpack_from('<II', d, off)
        chunk = d[off + 8:off + 8 + ln]
        if tp == 0x4E4F534A:
            js = json.loads(chunk.decode('utf8'))
        elif tp == 0x004E4942:
            binc = chunk
        off += 8 + ln
    return js, binc


def write_glb(path, js, binc):
    jb = json.dumps(js, separators=(',', ':'), ensure_ascii=False).encode('utf8')
    jb += b' ' * ((4 - len(jb) % 4) % 4)
    binc = bytes(binc) + b'\0' * ((4 - len(binc) % 4) % 4)
    out = struct.pack('<III', 0x46546C67, 2, 12 + 8 + len(jb) + 8 + len(binc)) + struct.pack('<II', len(jb), 0x4E4F534A) + jb + struct.pack('<II', len(binc), 0x004E4942) + binc
    open(path, 'wb').write(out)
    return len(out)


def quantize(path, room):
    js, binc = read_glb(path)
    if js.get('extras', {}).get('wq'):
        return None
    acc, views = js.get('accessors', []), js.get('bufferViews', [])

    def arr(i):
        a = acc[i]
        v = views[a['bufferView']]
        n, dt = NC[a['type']], np.dtype(CT[a['componentType']])
        start = v.get('byteOffset', 0) + a.get('byteOffset', 0)
        stride = v.get('byteStride') or n * dt.itemsize
        if stride == n * dt.itemsize:
            return np.frombuffer(binc, dt, a['count'] * n, start).reshape(a['count'], n).copy()
        raw = np.frombuffer(binc, np.uint8, a['count'] * stride, start).reshape(a['count'], stride)[:, :n * dt.itemsize]
        return np.frombuffer(raw.tobytes(), dt).reshape(a['count'], n).copy()

    nbin, nviews, nacc = bytearray(), [], []

    def add(data, ctype, atype, normalized=False, target=None, mn=None, mx=None):
        nbin.extend(b'\0' * ((4 - len(nbin) % 4) % 4))
        b = np.ascontiguousarray(data).tobytes()
        v = {'buffer': 0, 'byteOffset': len(nbin), 'byteLength': len(b)}
        if target:
            v['target'] = target
        nviews.append(v)
        nbin.extend(b)
        a = {'bufferView': len(nviews) - 1, 'componentType': ctype, 'count': int(data.shape[0]), 'type': atype}
        if normalized:
            a['normalized'] = True
        if mn is not None:
            a['min'], a['max'] = mn, mx
        nacc.append(a)
        return len(nacc) - 1

    mats = js.get('materials', [])
    keep = KEEP_UV.get(room, set())
    mesh_q = []
    for mesh in js.get('meshes', []):
        qp, qt = [], []
        for pr in mesh.get('primitives', []):
            at = pr['attributes']
            name = mats[pr['material']]['name'] if pr.get('material') is not None else ''
            P = arr(at['POSITION']).astype(np.float64)
            mn, mx = P.min(0), P.max(0)
            c, s = (mn + mx) / 2, np.maximum((mx - mn) / 2, 1e-9)
            q = np.clip(np.round((P - c) / s * 32767), -32767, 32767).astype(np.int16)
            new = {'POSITION': add(q, 5122, 'VEC3', True, 34962, q.min(0).tolist(), q.max(0).tolist())}
            qp.append([round(float(x), 6) for x in list(c) + list(s)])
            if 'NORMAL' in at:
                N = arr(at['NORMAL']).astype(np.float64)
                N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
                new['NORMAL'] = add(np.clip(np.round(N * 127), -127, 127).astype(np.int8), 5120, 'VEC3', True, 34962)
            t = 0
            if 'TEXCOORD_0' in at and not (name in NO_UV and name not in keep):
                U = arr(at['TEXCOORD_0']).astype(np.float64)
                u0, u1 = U.min(0), U.max(0)
                su = np.maximum(u1 - u0, 1e-9)
                new['TEXCOORD_0'] = add(np.clip(np.round((U - u0) / su * 65535), 0, 65535).astype(np.uint16), 5123, 'VEC2', True, 34962)
                t = [round(float(x), 6) for x in list(u0) + list(su)]
            qt.append(t)
            for k in at:
                if k not in ('POSITION', 'NORMAL', 'TEXCOORD_0'):
                    a0 = acc[at[k]]
                    new[k] = add(arr(at[k]), a0['componentType'], a0['type'], bool(a0.get('normalized')), 34962)
            pr['attributes'] = new
            if pr.get('indices') is not None:
                I = arr(pr['indices']).astype(np.uint32).reshape(-1)
                pr['indices'] = add(I.astype(np.uint16) if I.max(initial=0) < 65535 else I, 5123 if I.max(initial=0) < 65535 else 5125, 'SCALAR', False, 34963)
        mesh_q.append({'p': qp, 't': qt})
    for nd in js.get('nodes', []):
        if nd.get('mesh') is not None:
            nd.setdefault('extras', {})['wq'] = mesh_q[nd['mesh']]
    js['accessors'], js['bufferViews'] = nacc, nviews
    js['buffers'] = [{'byteLength': len(nbin)}]
    js.setdefault('extras', {})['wq'] = 1
    # 不宣告 KHR_mesh_quantization：這裡的佈局不是標準的（還原參數在 extras.wq、int16 的 VEC3 每頂點 6 位元組），宣告了別的檢視器反而會誤判
    return write_glb(path, js, nbin)


def after_build(out_dir):
    """各房間 build.py／arch.py 建完模型後呼叫：把 out_dir 裡還沒量化的 GLB 量化，並把 report.json 裡每個檔案的大小改成量化後的實際大小。"""
    room = os.path.basename(os.path.normpath(out_dir))
    done = 0
    for f in sorted(glob.glob(os.path.join(out_dir, '*.glb'))):
        if quantize(f, room) is not None:
            done += 1
    rp = os.path.join(out_dir, 'report.json')
    if os.path.exists(rp):
        try:
            rep = json.load(open(rp, encoding='utf-8'))
            for name, e in rep.items():
                f = os.path.join(out_dir, name + '.glb')
                if isinstance(e, dict) and os.path.exists(f):
                    g = e.setdefault('glb', {})
                    if isinstance(g, dict):
                        g['bytes'] = os.path.getsize(f)
                        g['kb'] = round(os.path.getsize(f) / 1024, 1)
                        g['quantized'] = True
            json.dump(rep, open(rp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
        except Exception as ex:   # 報告壞了不影響模型
            print('report.json 沒更新：', ex)
    print('量化：%s 這次處理 %d 個檔案' % (room, done))
    return done


def main(argv):
    names = [a for a in argv if not a.startswith('--')]
    files = sorted(glob.glob(os.path.join(ROOT, '*.glb')))
    if names:
        files = [f for f in files if os.path.basename(f) in names or os.path.splitext(os.path.basename(f))[0] in names]
    for f in files:
        before = os.path.getsize(f)
        done = quantize(f, 'debate') is not None if '--check' not in argv else False
        print('%-22s %s %7.1f KB → %7.1f KB' % (os.path.basename(f), '量化' if done else '略過', before / 1024, os.path.getsize(f) / 1024))


if __name__ == '__main__':
    main(sys.argv[1:])
