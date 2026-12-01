# 把月亮從村莊圖裡拿出來：(1) 找到月亮 (2) 另存一張有透明邊的月亮 (3) 原圖那一塊用周圍的天空補起來 → 之後月亮可以放在畫面上任何位置
# python3 -I dio-moon.py <原圖> <輸出：補好的圖.png> <輸出：月亮.webp>
import sys, numpy as np
from PIL import Image, ImageFilter
src, out_img, out_moon = sys.argv[1:4]
im = Image.open(src).convert('RGB'); a = np.asarray(im, np.float32); H, W = a.shape[:2]
lum = a.mean(2); reg = np.zeros_like(lum, bool); reg[:190, 1600:1850] = True
ys, xs = np.where(reg & (lum > 120)); cx, cy = xs.mean(), ys.mean(); r = float(np.sqrt(len(xs) / np.pi)) + 1.5
print('moon', cx, cy, r)
yy, xx = np.mgrid[0:H, 0:W]; dist = np.hypot(xx - cx, yy - cy)
# 月亮貼圖：圓盤本身＋一點邊緣的柔邊
S = int(r * 1.25); box = (int(cx) - S, int(cy) - S, int(cx) + S, int(cy) + S)
crop = np.zeros((2 * S, 2 * S, 4), np.uint8); sy0 = max(0, box[1]); crop[sy0 - box[1]:, :, :3] = a[sy0:box[3], box[0]:box[2]].astype(np.uint8)
dd = np.hypot(*np.mgrid[0:2 * S, 0:2 * S][::-1] - np.array([cx - box[0], cy - box[1]])[:, None, None])
crop[..., 3] = (np.clip((r - 0.5 - dd) / 3.0, 0, 1) * 255).astype(np.uint8)
Image.fromarray(crop, 'RGBA').resize((256, 256), Image.LANCZOS).save(out_moon, quality=92, method=6)
# 補天空：月亮與光暈那一圈，用「把月亮遮掉之後的大範圍模糊」填回去
R2 = r * 2.3; m = np.clip((R2 - dist) / (r * 0.9), 0, 1)              # 1＝要換掉
keep = (dist > r * 1.9).astype(np.float32)
def box(x, r):
    k = 2 * r + 1; c = np.cumsum(np.pad(x, ((0, 0), (r + 1, r)), mode='edge'), 1); x = (c[:, k:] - c[:, :-k]) / k
    c = np.cumsum(np.pad(x, ((r + 1, r), (0, 0)), mode='edge'), 0); return (c[k:] - c[:-k]) / k
def blur(x, s): return box(box(x.astype(np.float64), s), s)
den = blur(keep, 70) + 1e-4
fill = np.stack([blur(a[..., k] * keep, 70) / den for k in range(3)], -1)
rng = np.random.default_rng(3); fill += rng.normal(0, 1.2, fill.shape)
res = a * (1 - m[..., None]) + fill * m[..., None]
Image.fromarray(np.clip(res, 0, 255).astype(np.uint8)).save(out_img)
X0, X1 = 98, 2322
edge = np.concatenate([res[:40, X0:X1].reshape(-1, 3), res[-60:, X0:X1].reshape(-1, 3), res[:, X0:X0 + 40].reshape(-1, 3), res[:, X1 - 40:X1].reshape(-1, 3)])
print('edge mean', edge.mean(0), 'top', res[:40, X0:X1].reshape(-1, 3).mean(0), 'bottom', res[-60:, X0:X1].reshape(-1, 3).mean(0))
print('moon in cropped px', cx - X0, cy, r)
