# 用 Depth Anything V2 估整張圖的相對深度（視差：大＝近）。先整張跑一次，再分塊跑、對齊到整張的結果後羽化拼起來，細節比較多。
# python3 -I depth.py <圖> <模型.onnx> <輸出.npy>
import sys, numpy as np
from PIL import Image
import onnxruntime as ort
src, model, out = sys.argv[1:4]
im = Image.open(src).convert('RGB'); W, H = im.size
so = ort.SessionOptions(); so.intra_op_num_threads = 4
sess = ort.InferenceSession(model, sess_options=so, providers=['CPUExecutionProvider']); name = sess.get_inputs()[0].name
MEAN = np.array([0.485, 0.456, 0.406], np.float32); STD = np.array([0.229, 0.224, 0.225], np.float32)
def run(tile):
    a = np.asarray(tile.resize((518, 518), Image.BICUBIC), np.float32) / 255.0
    a = ((a - MEAN) / STD).transpose(2, 0, 1)[None]
    d = sess.run(None, {name: a})[0][0]
    return np.asarray(Image.fromarray(d.astype(np.float32), 'F').resize(tile.size, Image.BICUBIC), np.float32)
g = run(im); print('global', g.min(), g.max(), flush=True)
acc = np.zeros((H, W), np.float64); wsum = np.zeros((H, W), np.float64)
NX, NY, OV = 4, 3, 0.35
tw, th = int(W / (NX - (NX - 1) * OV)), int(H / (NY - (NY - 1) * OV))
for j in range(NY):
    for i in range(NX):
        x0 = int(round(i * (W - tw) / (NX - 1))); y0 = int(round(j * (H - th) / (NY - 1)))
        t = run(im.crop((x0, y0, x0 + tw, y0 + th))); ref = g[y0:y0 + th, x0:x0 + tw]
        A = np.stack([t.ravel(), np.ones(t.size, np.float32)], 1)[::7]; b = ref.ravel()[::7]
        s, o = np.linalg.lstsq(A, b, rcond=None)[0]
        if s <= 0: s, o = 0.0, float(ref.mean())          # 這一塊沒有可靠的深度線索（例如整塊都是天空）
        t = t * s + o
        wx = np.minimum(np.arange(tw) + 1, tw - np.arange(tw)) / (tw * OV / 2); wy = np.minimum(np.arange(th) + 1, th - np.arange(th)) / (th * OV / 2)
        w = np.clip(wy, 0, 1)[:, None] * np.clip(wx, 0, 1)[None, :] + 1e-4
        acc[y0:y0 + th, x0:x0 + tw] += t * w; wsum[y0:y0 + th, x0:x0 + tw] += w
        print('tile', i, j, round(float(s), 3), round(float(o), 3), flush=True)
fine = (acc / wsum).astype(np.float32)
np.save(out, np.stack([g, fine]))
for k, d in (('g', g), ('f', fine)):
    v = (d - d.min()) / (d.max() - d.min()); Image.fromarray((v * 255).astype(np.uint8)).resize((1210, 834)).save(out.replace('.npy', '-' + k + '.png'))
