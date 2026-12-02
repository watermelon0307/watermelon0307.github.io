#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""餘溫 WARMTH · Live2D 模型打包（把創作者給的 Cubism 模型資料夾做成網頁用的版本）

用法（來源資料夾只當資料讀，不執行裡面任何東西；請用 -I 隔離模式跑）：
    python3 -I tools/live2d/pack.py <來源資料夾> <輸出資料夾> [--profile tools/live2d/dafeiyu.profile.src.json]
例：
    python3 -I tools/live2d/pack.py ~/DeepSeek assets/live2d/dafeiyu

做的事：
  1. 檔名全部改成 ASCII（<id>.model3.json、<id>.moc3.gz、<id>.physics3.json、motions/*.motion3.json、expressions/*.exp3.json）。
  2. moc3 用 gzip 預壓（mtime=0，同樣的輸入每次產生一模一樣的位元組）。倉庫只放 .moc3.gz：GitHub Pages 不會幫二進位檔壓縮，
     預壓之後第一次下載少 7 MB；引擎（os/l2d.js）抓下來自己解開。要給別的檢視器用：gunzip 一下就是原檔。
  3. 貼圖用「預乘透明度＋Lanczos」縮成幾個等級（設定檔 textures.tiers），存 WebP。原始大圖不輸出。
  4. 只放白名單裡的表情檔與動作檔；設定檔 blocked 列的參數（服裝／體型類開關）出現在任何動作曲線裡就報錯、
     出現在表情檔裡的零值項目會拿掉。
  5. physics3.json 拿掉設定檔 stripPhysics 列的幾組（胸部、前傾、體型），並同步修正 Meta 的統計數字。
  6. 產生 model3.json（補 LipSync 群組、列出動作與表情）與 profile.json（設定檔原樣＋檔案清單：路徑、位元組數、sha256，
     給進度條與快取版本用）。
  7. 自我檢查：沒有非 ASCII 檔名、參照到的檔都在、輸出裡沒有被排除的東西。

poster.webp（模型自己算出來的預設姿勢靜態圖）要有瀏覽器才畫得出來，另外用 tools/live2d/poster.js 產生；
已經有的 poster.webp 這支腳本不會動它，並會把它記進 profile.json 的檔案清單。

需要：Python 3.9+、Pillow（有 WebP）。
"""
import sys, os, io, json, gzip, hashlib, shutil, argparse

try:
    from PIL import Image
except Exception as e:  # pragma: no cover
    sys.exit('需要 Pillow：pip install Pillow（%s）' % e)

Image.MAX_IMAGE_PIXELS = None  # 原始貼圖有 8192×8192，是我們自己要處理的資料


def die(msg):
    sys.exit('pack.py：' + msg)


def sha256(b):
    return hashlib.sha256(b).hexdigest()


def is_ascii(s):
    try:
        s.encode('ascii')
        return True
    except UnicodeEncodeError:
        return False


def dump_json(obj):
    return (json.dumps(obj, ensure_ascii=False, separators=(',', ':')) + '\n').encode('utf-8')


def find_one(folder, suffix):
    hits = sorted(f for f in os.listdir(folder) if f.endswith(suffix))
    if len(hits) != 1:
        die('來源資料夾裡應該剛好有一個 *%s，找到 %d 個' % (suffix, len(hits)))
    return os.path.join(folder, hits[0])


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('src')
    ap.add_argument('out')
    ap.add_argument('--profile', default=os.path.join(os.path.dirname(os.path.abspath(__file__)), 'dafeiyu.profile.src.json'))
    ap.add_argument('--skip-textures', action='store_true', help='貼圖已經做好時跳過（只重做 JSON；仍會檢查貼圖檔都在）')
    a = ap.parse_args()
    src, out = os.path.abspath(a.src), os.path.abspath(a.out)
    if not os.path.isdir(src):
        die('找不到來源資料夾 ' + src)
    prof = json.load(open(a.profile, encoding='utf-8'))
    pk = prof.get('pack') or die('設定檔沒有 pack 區塊')
    mid = prof['id']
    if not is_ascii(mid):
        die('id 要是 ASCII')
    blocked = set(prof.get('blocked') or [])
    os.makedirs(out, exist_ok=True)
    written = {}   # 相對路徑 -> bytes

    def put(rel, data):
        if not is_ascii(rel):
            die('輸出檔名不是 ASCII：' + rel)
        p = os.path.join(out, rel)
        os.makedirs(os.path.dirname(p), exist_ok=True)
        if not (os.path.exists(p) and open(p, 'rb').read() == data):
            with open(p, 'wb') as f:
                f.write(data)
        written[rel] = data

    # ---- 1. moc3 ----
    moc_path = find_one(src, '.moc3')
    moc = open(moc_path, 'rb').read()
    if moc[:4] != b'MOC3':
        die('moc3 檔頭不是 MOC3')
    moc_ver = moc[4]
    if moc_ver not in (1, 2, 3, 4, 5):
        die('看不懂的 moc3 版本位元組 %d' % moc_ver)
    buf = io.BytesIO()
    with gzip.GzipFile(filename='', mode='wb', fileobj=buf, compresslevel=9, mtime=0) as g:
        g.write(moc)
    put(mid + '.moc3.gz', buf.getvalue())
    print('moc3  %d → gzip %d 位元組（MOC3 版本 %d）' % (len(moc), len(buf.getvalue()), moc_ver))

    # ---- 2. 來源的 model3.json（只拿貼圖順序與群組）----
    src_model = json.load(open(find_one(src, '.model3.json'), encoding='utf-8'))
    src_tex = src_model['FileReferences']['Textures']

    # ---- 3. 貼圖 ----
    tiers = prof['textures']['tiers']          # { lite: { scale: [..每張的比例..] }, ... }
    q = int(prof['textures'].get('quality', 90))
    made = {}                                   # (張, 比例) -> 相對路徑
    tier_files = {}
    for name in tiers:
        scales = tiers[name]['scale']
        if len(scales) != len(src_tex):
            die('貼圖等級 %s 的比例數量跟貼圖張數不合' % name)
    for ti, rel_src in enumerate(src_tex):
        need = sorted({tiers[n]['scale'][ti] for n in tiers})
        im = pm = None
        for k in need:
            owner = [n for n in tiers if tiers[n]['scale'][ti] == k][0]    # 同一個比例只存一份，放在第一個用到它的等級資料夾
            rel = 'tex-%s/texture_%02d.webp' % (owner, ti)
            made[(ti, k)] = rel
            p = os.path.join(out, rel)
            if a.skip_textures:
                if not os.path.exists(p):
                    die('--skip-textures 但找不到 ' + rel)
                written[rel] = open(p, 'rb').read()
                continue
            if im is None:
                im = Image.open(os.path.join(src, rel_src)).convert('RGBA')
                im.load()
                pm = im.convert('RGBa')        # 預乘透明度再縮，邊緣才不會出現暗邊
            w, h = max(1, round(im.size[0] * k)), max(1, round(im.size[1] * k))
            sm = pm.resize((w, h), Image.LANCZOS).convert('RGBA')
            b = io.BytesIO()
            sm.save(b, 'WEBP', quality=q, alpha_quality=100, method=4, exact=False)
            put(rel, b.getvalue())
            print('貼圖  %s ×%.3f → %s  %d×%d  %d 位元組' % (os.path.basename(rel_src), k, rel, w, h, len(b.getvalue())), flush=True)
        del im, pm
    tex_info = {}
    for name in tiers:
        files, gpu = [], 0
        for ti in range(len(src_tex)):
            rel = made[(ti, tiers[name]['scale'][ti])]
            files.append(rel)
            with Image.open(io.BytesIO(written[rel])) as t:
                gpu += t.size[0] * t.size[1] * 4
                if max(t.size) > 4096:
                    die('%s 超過 4096，行動裝置收不下' % rel)
        tier_files[name] = files
        tex_info[name] = {'label': tiers[name].get('label', name), 'scale': tiers[name]['scale'], 'minScale': min(tiers[name]['scale'][i] for i in prof['textures'].get('detailTextures', range(len(src_tex)))), 'files': files, 'gpuBytes': gpu, 'bytes': sum(len(written[f]) for f in files)}

    # ---- 4. physics ----
    phys = json.load(open(find_one(src, '.physics3.json'), encoding='utf-8'))
    strip = set(pk.get('stripPhysics') or [])
    names = [d['Name'] for d in phys['Meta']['PhysicsDictionary']]
    missing = strip - set(names)
    if missing:
        die('stripPhysics 裡有來源沒有的物理組：%s' % sorted(missing))
    keep = [i for i, n in enumerate(names) if n not in strip]
    phys['PhysicsSettings'] = [phys['PhysicsSettings'][i] for i in keep]
    phys['Meta']['PhysicsDictionary'] = [phys['Meta']['PhysicsDictionary'][i] for i in keep]
    for s in phys['PhysicsSettings']:
        for o in s['Output']:
            if o['Destination']['Id'] in blocked:
                die('物理組 %s 還在輸出被封鎖的參數 %s，請把它加進 stripPhysics' % (s['Id'], o['Destination']['Id']))
    phys['Meta']['PhysicsSettingCount'] = len(phys['PhysicsSettings'])
    phys['Meta']['TotalInputCount'] = sum(len(s['Input']) for s in phys['PhysicsSettings'])
    phys['Meta']['TotalOutputCount'] = sum(len(s['Output']) for s in phys['PhysicsSettings'])
    phys['Meta']['VertexCount'] = sum(len(s['Vertices']) for s in phys['PhysicsSettings'])
    put(mid + '.physics3.json', dump_json(phys))
    print('物理  %d 組 → %d 組（拿掉 %s）' % (len(names), len(keep), '、'.join(sorted(strip)) or '無'))

    # ---- 5. 動作 ----
    motions_def = {}
    for m in pk['motions']:                       # { group, file, src, loop, fadeIn, fadeOut }
        p = os.path.join(src, m['src'])
        if not os.path.exists(p):
            die('找不到動作檔 ' + m['src'])
        j = json.load(open(p, encoding='utf-8'))
        for c in j['Curves']:
            if c['Id'] in blocked:
                die('動作檔 %s 會動到被封鎖的參數 %s' % (m['src'], c['Id']))
        j['Meta']['Loop'] = bool(m.get('loop', False))
        if 'fadeIn' in m:
            j['Meta']['FadeInTime'] = m['fadeIn']
        if 'fadeOut' in m:
            j['Meta']['FadeOutTime'] = m['fadeOut']
        rel = 'motions/%s.motion3.json' % m['file']
        put(rel, dump_json(j))
        motions_def.setdefault(m['group'], []).append({'File': rel})
    print('動作  %d 個：%s' % (len(pk['motions']), '、'.join(m['file'] for m in pk['motions'])))

    # ---- 6. 表情 ----
    exps = []
    for e in pk['expressions']:                   # { name, src }
        p = os.path.join(src, e['src'])
        if not os.path.exists(p):
            die('找不到表情檔 ' + e['src'])
        j = json.load(open(p, encoding='utf-8'))
        keepp = []
        for prm in j['Parameters']:
            if prm['Id'] in blocked:
                if abs(prm.get('Value', 0)) > 1e-9:
                    die('表情檔 %s 會動到被封鎖的參數 %s' % (e['src'], prm['Id']))
                continue                           # 零值的互斥項目直接拿掉
            keepp.append(prm)
        j['Parameters'] = keepp
        rel = 'expressions/%s.exp3.json' % e['name']
        put(rel, dump_json(j))
        exps.append({'Name': e['name'], 'File': rel})
    print('表情  %d 個：%s' % (len(exps), '、'.join(e['Name'] for e in exps)))

    # ---- 7. model3.json ----
    default_tier = prof['textures'].get('default', 'std')
    groups = [g for g in src_model.get('Groups', []) if g.get('Name') != 'LipSync']
    groups.append({'Target': 'Parameter', 'Name': 'LipSync', 'Ids': pk.get('lipSync', ['ParamMouthOpenY'])})
    model3 = {'Version': 3, 'FileReferences': {'Moc': mid + '.moc3', 'Textures': tier_files[default_tier], 'Physics': mid + '.physics3.json', 'Motions': motions_def, 'Expressions': exps}, 'Groups': groups}
    put(mid + '.model3.json', dump_json(model3))

    # ---- 8. profile.json ----
    poster_rel = prof.get('poster', 'poster.webp')
    extra = {}
    for rel in (poster_rel, 'README.md'):
        p = os.path.join(out, rel)
        if os.path.exists(p):
            extra[rel] = open(p, 'rb').read()
    outp = {k: v for k, v in prof.items() if k != 'pack'}
    outp['model'] = mid + '.model3.json'
    outp['moc'] = {'path': mid + '.moc3', 'gz': mid + '.moc3.gz', 'bytes': len(moc), 'gzBytes': len(written[mid + '.moc3.gz']), 'version': moc_ver, 'sha256': sha256(moc)}
    outp['textures'] = dict(prof['textures'], tiers=tex_info)
    outp['motions'] = {m['group']: {'file': 'motions/%s.motion3.json' % m['file'], 'loop': bool(m.get('loop', False))} for m in pk['motions']}
    outp['expressions'] = [e['name'] for e in pk['expressions']]
    files = []
    for rel in sorted(written):
        role = 'moc' if rel.endswith('.moc3.gz') else 'texture' if rel.startswith('tex-') else 'json'
        files.append({'path': rel, 'bytes': len(written[rel]), 'sha256': sha256(written[rel])[:16], 'role': role})
    if poster_rel in extra:
        files.append({'path': poster_rel, 'bytes': len(extra[poster_rel]), 'sha256': sha256(extra[poster_rel])[:16], 'role': 'poster'})
    outp['files'] = files
    # 版本：模型內容（不含 poster、profile 自己）的指紋，快取用它當鍵
    h = hashlib.sha256()
    for f in files:
        if f['role'] != 'poster':
            h.update((f['path'] + ':' + f['sha256'] + '\n').encode())
    outp['version'] = h.hexdigest()[:12]
    put('profile.json', (json.dumps(outp, ensure_ascii=False, indent=1) + '\n').encode('utf-8'))

    # ---- 9. 自我檢查 ----
    for root, _, fs in os.walk(out):
        for f in fs:
            rel = os.path.relpath(os.path.join(root, f), out).replace(os.sep, '/')
            if not is_ascii(rel):
                die('輸出資料夾裡有非 ASCII 檔名：' + rel)
            if rel not in written and rel not in extra:
                die('輸出資料夾裡有不是這次產生的檔案：%s（舊的輸出請先刪掉）' % rel)
            if os.path.getsize(os.path.join(root, f)) > 40 * 1024 * 1024:
                die('%s 超過 40 MB' % rel)
    refs = [model3['FileReferences']['Physics']] + [m['File'] for g in motions_def.values() for m in g] + [e['File'] for e in exps]
    for n in tier_files:
        refs += tier_files[n]
    for r in refs:
        if r not in written:
            die('model3.json／profile.json 參照到不存在的檔：' + r)
    banned_words = list(pk.get('excludedNames') or [])
    for rel, data in written.items():
        if rel.endswith('.json') and rel != 'profile.json':
            txt = data.decode('utf-8')
            j = json.loads(txt)
            ids = set()
            if rel.endswith('.motion3.json'):
                ids = {c['Id'] for c in j['Curves']}
            elif rel.endswith('.exp3.json'):
                ids = {p['Id'] for p in j['Parameters']}
            if ids & blocked:
                die('%s 還有被封鎖的參數：%s' % (rel, sorted(ids & blocked)))
            for wd in banned_words:
                if wd in txt:
                    die('%s 裡出現被排除的名稱「%s」' % (rel, wd))
    for sub in ('motions', 'expressions'):
        for f in os.listdir(os.path.join(out, sub)):
            if ('%s/%s' % (sub, f)) not in written:
                die('多出來的檔：%s/%s' % (sub, f))
    total = sum(len(v) for v in written.values()) + sum(len(v) for v in extra.values())
    print('完成  %d 個檔，共 %.2f MB；模型版本 %s' % (len(written) + len(extra), total / 1048576, outp['version']))
    for n in tex_info:
        print('      貼圖 %-4s 下載 %.2f MB、顯示記憶體 %.0f MB' % (n, tex_info[n]['bytes'] / 1048576, tex_info[n]['gpuBytes'] / 1048576))
    if poster_rel not in extra:
        print('      還沒有 %s：請跑 node tools/live2d/poster.js 產生，再重跑這支腳本（加 --skip-textures 很快）' % poster_rel)


if __name__ == '__main__':
    main()
