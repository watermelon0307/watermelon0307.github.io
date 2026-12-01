# 把村莊圖烘成遊戲用的檔案：貼圖（webp 兩種大小）＋深度格點（Uint16）＋相機與座標參數（json）
# python3 -I dio-bake.py <圖> <depth.npy> <recon.json> <輸出資料夾>
import sys, json, numpy as np
from PIL import Image, ImageFilter
src, dnpy, rj, out = sys.argv[1:5]
X0, X1 = 98, 2322
R = json.load(open(rj)); F, phi, bp = R['F'], R['phi'], R['bp']; al, be, ga = R['plane']
im = Image.open(src).convert('RGB').crop((X0, 0, X1, 1668)); W, H = im.size; cx, cy = W / 2, H / 2
d = np.load(dnpy)[1][:, X0:X1].astype(np.float32)
# 前景往外擴一點：拉伸的那一圈三角形會落在背景的顏色上，不會把屋頂、樹梢的顏色拖出去
dmx = np.asarray(Image.fromarray(d, 'F').filter(ImageFilter.MaxFilter(11)), np.float32)
def box(a, r):                                   # 可分離的方框模糊（PIL 的高斯模糊不吃浮點圖）
    k = 2 * r + 1; c = np.cumsum(np.pad(a, ((0, 0), (r + 1, r)), mode='edge'), 1); a = (c[:, k:] - c[:, :-k]) / k
    c = np.cumsum(np.pad(a, ((r + 1, r), (0, 0)), mode='edge'), 0); return (c[k:] - c[:-k]) / k
dimg = box(box(dmx.astype(np.float64), 2), 2)
STEP = 8; GW, GH = W // STEP + 1, H // STEP + 1
xs = np.linspace(0, W - 1, GW); ys = np.linspace(0, H - 1, GH)
dd = np.asarray(dimg, np.float32)[np.round(ys).astype(int)][:, np.round(xs).astype(int)].astype(np.float64)
n = np.array([al * F, be * F, ga + bp]); n /= np.linalg.norm(n)
def plane_pt(px, py):
    uu, vv = px - cx, py - cy; z = 1.0 / (al * uu + be * vv + ga + bp); return np.array([uu / F * z, vv / F * z, z])
# 棋盤的圓周：金框最左、最右兩點落在地面上的位置 → 圓心與半徑
L, Rr = plane_pt(34, 800), plane_pt(2182, 810); C = (L + Rr) / 2; rad = np.linalg.norm(Rr - L) / 2
front = plane_pt(1112, 1448); print('radius', rad, 'front/rad', np.linalg.norm(front - C) / rad, 'plaza/rad', R['plaza'] / rad)
up = -n if n[1] > 0 else n
ex = np.array([1.0, 0, 0]); ex -= up * (ex @ up); ex /= np.linalg.norm(ex); ez = np.cross(ex, up); Rm = np.stack([ex, up, ez]) / rad
cam = (-C) @ Rm.T; fwd = (np.array([0, 0, 1.0]) @ Rm.T) * rad; cup = (np.array([0, -1.0, 0]) @ Rm.T) * rad
# 視差 → 相機深度。天空（視差接近 0）收在棋盤後緣再往後一點的地方，平滑地接過去
inv = dd + bp
zc = np.linalg.norm(C); far = 1.0 / (zc + 4.0 * rad); k = far * 0.5
inv = np.where(inv > far + k, inv, far + k * np.exp((inv - far - k) / k))          # 柔性下限
z = 1.0 / inv
lo, hi = float(inv.min()), float(inv.max()); q = np.round((inv - lo) / (hi - lo) * 65535).astype('<u2'); q.tofile(out + '/depth.bin')
meta = {'w': W, 'h': H, 'gw': GW, 'gh': GH, 'f': F, 'inv': [lo, hi], 'rot': Rm.tolist(), 'origin': C.tolist(), 'cam': cam.tolist(), 'fwd': fwd.tolist(), 'up': cup.tolist(), 'phi': phi, 'fovY': float(np.degrees(2 * np.arctan(H / 2 / F))), 'aspect': W / H}
json.dump(meta, open(out + '/village.json', 'w'), separators=(',', ':'))
im.resize((2048, 1536), Image.LANCZOS).save(out + '/village.webp', quality=84, method=6)
im.resize((1024, 768), Image.LANCZOS).save(out + '/village-1k.webp', quality=82, method=6)
print(json.dumps({k: meta[k] for k in ('gw', 'gh', 'cam', 'fwd', 'up', 'fovY', 'inv')}))
