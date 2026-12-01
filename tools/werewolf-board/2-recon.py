# 從深度圖重建村莊：擬合地面 → 定出相機俯角 → 每個像素還原成 3D 點。輸出俯視與側視的檢查圖。
# python3 -I dio-recon.py <圖> <depth.npy> <輸出資料夾> [f(原圖像素)] [phi 度；不給就用廣場要是正圓來解]
import sys, json, numpy as np
from PIL import Image
src, dnpy, out = sys.argv[1:4]; F = float(sys.argv[4]) if len(sys.argv) > 4 else 3440.0; PHI = float(sys.argv[5]) if len(sys.argv) > 5 else None
X0, X1 = 98, 2322
im = Image.open(src).convert('RGB').crop((X0, 0, X1, 1668)); rgb = np.asarray(im); H, W = rgb.shape[:2]
d = np.load(dnpy)[1][:, X0:X1].astype(np.float64)
cx, cy = W / 2, H / 2
yy, xx = np.mgrid[0:H, 0:W]; u, v = xx - cx, yy - cy
# 地面取樣：廣場（去掉中間的爪痕）＋前面那條石板路
PC, PA, PB = (1152.0, 727.0), 304.0, 147.0
e = np.hypot((xx - PC[0]) / PA, (yy - PC[1]) / PB)
g = ((e > 0.42) & (e < 0.93)) | ((np.abs(xx - 1135) < 60) & (yy > 1060) & (yy < 1380))
A = np.stack([u[g], v[g], np.ones(g.sum())], 1); al, be, ga = np.linalg.lstsq(A, d[g], rcond=None)[0]
res = d[g] - A @ np.array([al, be, ga]); print('plane', al, be, ga, 'rms', res.std(), 'd range', d.min(), d.max())
gn = F * np.hypot(al, be)
def recon(phi):
    bp = gn * np.tan(np.radians(phi)) - ga
    inv = np.maximum(d + bp, 1e-6 * 0 + 0.02 * (ga + bp)); z = 1.0 / inv                 # 天空的視差接近 0：限制在一個很遠但有限的距離
    P = np.stack([u / F * z, v / F * z, z], -1)
    n = np.array([al * F, be * F, ga + bp]); n /= np.linalg.norm(n)                         # 地面法線（相機座標，y 向下）
    return P, n, bp
def plane_pt(px, py, n, bp):
    uu, vv = px - cx, py - cy; z = 1.0 / (al * uu + be * vv + ga + bp); return np.array([uu / F * z, vv / F * z, z])
def circ(phi):
    P, n, bp = recon(phi)
    l, r, t, b = (plane_pt(PC[0] - PA, PC[1], n, bp), plane_pt(PC[0] + PA, PC[1], n, bp), plane_pt(PC[0], PC[1] - PB, n, bp), plane_pt(PC[0], PC[1] + PB, n, bp))
    return np.linalg.norm(r - l) / np.linalg.norm(b - t)
if PHI is None:
    lo, hi = 8.0, 70.0
    for _ in range(40):
        mid = (lo + hi) / 2
        if circ(mid) > 1: hi = mid            # 太扁（寬 > 深）→ 俯角要更小
        else: lo = mid
    PHI = (lo + hi) / 2
print('phi', PHI, 'circ', circ(PHI))
P, n, bp = recon(PHI)
# 世界座標：原點＝廣場中心，y 朝上（地面法線，指向相機那一側），x 朝畫面右邊
o = plane_pt(PC[0], PC[1], n, bp); up = -n if n[1] > 0 else n
ex = np.array([1.0, 0, 0]); ex = ex - up * (ex @ up); ex /= np.linalg.norm(ex); ez = np.cross(ex, up)
Rm = np.stack([ex, up, ez]); Wp = (P - o) @ Rm.T
cam = (-o) @ Rm.T; fwd = np.array([0, 0, 1.0]) @ Rm.T
rad = np.linalg.norm(plane_pt(PC[0] + PA, PC[1], n, bp) - o)
print('plaza radius', rad, 'cam', cam, 'fwd', fwd, 'cam dist', np.linalg.norm(cam))
np.save(out + '/world.npy', Wp.astype(np.float32))
json.dump({'F': F, 'phi': PHI, 'bp': bp, 'plane': [al, be, ga], 'cam': cam.tolist(), 'fwd': fwd.tolist(), 'plaza': rad, 'W': W, 'H': H}, open(out + '/recon.json', 'w'))
# 檢查圖：俯視（x–z）與側視（z–y）
S = rad * 4.2; N = 900
def splat(a, b, keep, name, flip=False):
    img = np.zeros((N, N, 3), np.uint8); zb = np.full((N, N), -1e9)
    ia = ((a / S * 0.5 + 0.5) * N).astype(int); ib = ((b / S * 0.5 + 0.5) * N).astype(int)
    ok = keep & (ia >= 0) & (ia < N) & (ib >= 0) & (ib < N); img[ib[ok], ia[ok]] = rgb[ok]
    Image.fromarray(img[::-1] if flip else img).save(out + '/' + name)
near = np.linalg.norm(Wp[..., [0, 2]], axis=-1) < S * 0.5
splat(Wp[..., 0], -Wp[..., 2] * -1, near & (Wp[..., 1] > -rad * 0.6), 'top.png')
splat(Wp[..., 2], Wp[..., 1], near, 'side.png', flip=True)
