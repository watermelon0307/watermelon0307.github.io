"""餘溫大富翁 · GLB 量化與合併（改寫自 tools/blender/space/quantize.py；網頁端在 os/tycoon-3d.js 的 readGLB() 直接讀）。
建模腳本 build.py 跑完之後的最後一步；不需要 bpy，只要 numpy。

第二輪起的格式（extras.wq = 2）：每個模型（node）的所有 primitive 合併成「一個」primitive——
  POSITION  int16×3（整個模型一組中心與半範圍；一座 4 格寬的地標精度約 0.06 公釐等級）
  NORMAL    int8×3
  _X        uint8×4：x＝烘好的環境遮蔽、y＝組裝順序/3、z＝擺動權重、w＝擺動種類×64＋細節×32＋亂數（0–31）
  _M        uint8：這個頂點用第幾個材質（材質名稱表在 node 的 extras.mats）
  索引      uint16（超過 65535 個頂點才用 uint32）
  UV 一律不存（這組模型全部是純色材質）。
原本一個材質一個 primitive，光是 JSON 就佔檔案的四分之一，GLTFLoader 也要多建很多物件；合併後 JSON 小很多、解析也快。
還原參數寫在 node 的 extras.wq = [cx,cy,cz,sx,sy,sz]。這不是標準的 KHR_mesh_quantization 佈局，
給別的檢視器看會是壓扁的單位方塊，所以不宣告那個擴充；網頁端一定要經過 os/tycoon-3d.js 的 readGLB()。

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
        Ps, Ns, Xs, Ms, Is, names, base = [], [], [], [], [], [], 0
        for pr in mesh.get('primitives', []):
            at = pr['attributes']
            name = mats[pr['material']]['name'] if pr.get('material') is not None else ''
            if name not in names:
                names.append(name)
            P = arr(at['POSITION']).astype(np.float64)
            cnt = P.shape[0]
            N = arr(at['NORMAL']).astype(np.float64) if 'NORMAL' in at else np.tile([0.0, 1.0, 0.0], (cnt, 1))
            # build.py 寫的每頂點標記（_AO 遮蔽、_ST 組裝順序、_WV 擺動權重、_WT 擺動種類、_DT 細節、_ID 亂數）打包成 _X
            one = lambda k, d: arr(at[k]).astype(np.float64).reshape(-1) if k in at else np.full(cnt, d, np.float64)
            ao, st, wv, wt, dt, rid = one('_AO', 1), one('_ST', 1), one('_WV', 0), one('_WT', 0), one('_DT', 0), one('_ID', 0)
            X = np.zeros((cnt, 4), np.uint8)
            X[:, 0] = np.clip(np.round(ao * 255), 0, 255)
            X[:, 1] = np.clip(np.round(np.clip(st, 0, 3) / 3 * 255), 0, 255)
            X[:, 2] = np.clip(np.round(np.clip(wv, 0, 1) * 255), 0, 255)
            X[:, 3] = np.clip(np.round(wt), 0, 3).astype(np.uint8) * 64 + (np.round(dt) > 0).astype(np.uint8) * 32 + np.clip(np.round(rid), 0, 31).astype(np.uint8)
            I = arr(pr['indices']).astype(np.uint32).reshape(-1) if pr.get('indices') is not None else np.arange(cnt, dtype=np.uint32)
            Ps.append(P); Ns.append(N); Xs.append(X); Ms.append(np.full(cnt, names.index(name), np.uint8)); Is.append(I + base)
            base += cnt
        P, N, X, M, I = np.concatenate(Ps), np.concatenate(Ns), np.concatenate(Xs), np.concatenate(Ms), np.concatenate(Is)
        mn, mx = P.min(0), P.max(0)
        c, s = (mn + mx) / 2, np.maximum((mx - mn) / 2, 1e-9)
        q = np.clip(np.round((P - c) / s * 32767), -32767, 32767).astype(np.int16)
        N /= np.maximum(np.linalg.norm(N, axis=1, keepdims=True), 1e-12)
        attrs = {'POSITION': add(q, 5122, 'VEC3', True, 34962, q.min(0).tolist(), q.max(0).tolist()),
                 'NORMAL': add(np.clip(np.round(N * 127), -127, 127).astype(np.int8), 5120, 'VEC3', True, 34962),
                 '_X': add(X, 5121, 'VEC4', True, 34962), '_M': add(M, 5121, 'SCALAR', False, 34962)}
        small = I.max(initial=0) < 65535
        prim = {'attributes': attrs, 'indices': add(I.astype(np.uint16) if small else I, 5123 if small else 5125, 'SCALAR', False, 34963),
                'material': mesh['primitives'][0].get('material', 0) if mesh.get('primitives') else 0}
        mesh['primitives'] = [prim]
        mesh_q.append({'wq': [round(float(x), 6) for x in list(c) + list(s)], 'mats': names})
    for nd in js.get('nodes', []):
        if nd.get('mesh') is not None:
            nd.setdefault('extras', {}).update(mesh_q[nd['mesh']])
    # 材質只留名字（網頁端依名字查顏色、粗糙度、發光種類），PBR 參數不需要
    js['materials'] = [{'name': m.get('name', '')} for m in mats]
    js['accessors'], js['bufferViews'] = nacc, nviews
    js['buffers'] = [{'byteLength': len(nbin)}]
    js.setdefault('extras', {})['wq'] = 2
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
