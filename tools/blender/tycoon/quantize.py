"""餘溫大富翁 · GLB 量化（改寫自 tools/blender/space/quantize.py；還原在 os/tycoon-3d.js 的 dequant）。
建模腳本 build.py 跑完之後的最後一步；不需要 bpy，只要 numpy。

把 assets/models/tycoon/*.glb 的頂點資料壓小（檔案約剩一半）：
  POSITION  float32×3 → int16×3（每個 primitive 自己的中心與半範圍；一座 3.6 格寬的地標精度約 0.06 公釐等級）
  NORMAL    float32×3 → int8×3
  TEXCOORD  這組模型的材質全部是純色（網頁端用顏色＋粗糙度＋金屬度），UV 一律不存；只有 canvas_* 材質例外（保留 uint16）
  索引能用 uint16 就用 uint16。
還原用的中心與範圍寫在節點的 extras.wq = { p: [[cx,cy,cz,sx,sy,sz]…], t: [[u0,v0,su,sv] | 0…] }（依 primitive 順序）。
注意：這不是標準的 KHR_mesh_quantization 佈局（還原參數在 extras，不在節點變換上），給別的檢視器看會是壓扁的單位方塊，
所以這裡不宣告那個擴充；網頁端一定要經過 os/tycoon-3d.js 的 dequant()。

用法：python3 tools/blender/tycoon/quantize.py [檔名…]      # 不給＝全部；已經量化過的檔案會跳過
      python3 tools/blender/tycoon/quantize.py --check     # 只列出大小
"""
import sys, os, json, struct, glob
import numpy as np

HERE = os.path.dirname(os.path.abspath(__file__))
ROOT = os.path.abspath(os.path.join(HERE, '..', '..', '..', 'assets', 'models', 'tycoon'))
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


def quantize(path):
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
            if 'TEXCOORD_0' in at and name.startswith('canvas'):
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
                small = I.max(initial=0) < 65535
                pr['indices'] = add(I.astype(np.uint16) if small else I, 5123 if small else 5125, 'SCALAR', False, 34963)
        mesh_q.append({'p': qp, 't': qt})
    for nd in js.get('nodes', []):
        if nd.get('mesh') is not None:
            nd.setdefault('extras', {})['wq'] = mesh_q[nd['mesh']]
    js['accessors'], js['bufferViews'] = nacc, nviews
    js['buffers'] = [{'byteLength': len(nbin)}]
    js.setdefault('extras', {})['wq'] = 1
    return write_glb(path, js, nbin)


def main(argv):
    names = [a for a in argv if not a.startswith('--')]
    files = sorted(glob.glob(os.path.join(ROOT, '*.glb')))
    if names:
        files = [f for f in files if os.path.basename(f) in [n if n.endswith('.glb') else n + '.glb' for n in names]]
    before = sum(os.path.getsize(f) for f in files)
    done = 0
    if '--check' not in argv:
        done = sum(1 for f in files if quantize(f) is not None)
    after = sum(os.path.getsize(f) for f in files)
    rp = os.path.join(ROOT, 'report.json')
    if os.path.exists(rp):
        rep = json.load(open(rp, encoding='utf-8'))
        for name, e in rep.items():
            f = os.path.join(ROOT, name + '.glb')
            if isinstance(e, dict) and os.path.exists(f) and isinstance(e.get('glb'), dict):
                e['glb']['bytes'] = os.path.getsize(f)
                e['glb']['kb'] = round(os.path.getsize(f) / 1024, 1)
                e['glb']['quantized'] = bool(read_glb(f)[0].get('extras', {}).get('wq'))
        json.dump(rep, open(rp, 'w', encoding='utf-8'), ensure_ascii=False, indent=1)
    total = sum(os.path.getsize(f) for f in glob.glob(os.path.join(ROOT, '*.glb')))
    for f in files:
        print('  %-22s %7.1f KB' % (os.path.basename(f), os.path.getsize(f) / 1024))
    print('量化 %d 個檔案：%.2f MB → %.2f MB；資料夾合計 %.2f MB' % (done, before / 1e6, after / 1e6, total / 1e6))


if __name__ == '__main__':
    main(sys.argv[1:])
