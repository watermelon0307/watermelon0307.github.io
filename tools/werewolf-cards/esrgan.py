# Real-ESRGAN（動漫 6B）放大 4 倍：不裝 torch，直接讀權重、用 numpy 跑。
# 用法：from esrgan import Upscaler; up = Upscaler('x.pth'); out = up(img_uint8_rgb)  → 4 倍大的 uint8 RGB
import zipfile, pickle, numpy as np
class _Stub:
    def __init__(self, *a, **k): pass
def _load(path):
    z = zipfile.ZipFile(path); root = [n for n in z.namelist() if n.endswith('data.pkl')][0][:-len('data.pkl')]
    def rebuild(storage, offset, size, stride, *rest):
        a = storage[offset:offset + int(np.prod(size)) if size else offset + 1]; return a.reshape(size)
    class U(pickle.Unpickler):
        def find_class(self, mod, name):
            if name == '_rebuild_tensor_v2': return rebuild
            if name == 'OrderedDict': import collections; return collections.OrderedDict
            if name == '_rebuild_parameter': return lambda data, *a: data
            if name.endswith('Storage'): return name
            return _Stub
        def persistent_load(self, pid):
            _, stype, key, _, numel = pid
            dt = {'FloatStorage': '<f4', 'HalfStorage': '<f2', 'DoubleStorage': '<f8', 'LongStorage': '<i8'}[stype if isinstance(stype, str) else 'FloatStorage']
            return np.frombuffer(z.read(root + 'data/' + str(key)), dtype=dt)
    d = U(z.open(root + 'data.pkl')).load()
    return d.get('params_ema', d.get('params', d))
def conv(x, w, b):                                # x: (C,H,W)，3×3、pad 1
    C, H, W = x.shape; O = w.shape[0]
    xp = np.pad(x, ((0, 0), (1, 1), (1, 1)))
    cols = np.lib.stride_tricks.sliding_window_view(xp, (3, 3), axis=(1, 2))              # (C,H,W,3,3)
    out = np.empty((O, H, W), np.float32); wm = w.reshape(O, -1)
    for y0 in range(0, H, 64):                    # 分段做，省記憶體
        blk = np.ascontiguousarray(cols[:, y0:y0 + 64].transpose(1, 2, 0, 3, 4)).reshape(-1, C * 9)
        out[:, y0:y0 + 64] = (blk @ wm.T + b).T.reshape(O, -1, W)
    return out
lrelu = lambda x: np.where(x > 0, x, 0.2 * x)
class Upscaler:
    def __init__(self, path): self.p = {k: np.asarray(v, np.float32) for k, v in _load(path).items()}; self.nb = 1 + max(int(k.split('.')[1]) for k in self.p if k.startswith('body.'))
    def c(self, name, x): return conv(x, self.p[name + '.weight'], self.p[name + '.bias'])
    def rdb(self, pre, x):
        x1 = lrelu(self.c(pre + '.conv1', x)); x2 = lrelu(self.c(pre + '.conv2', np.concatenate([x, x1])))
        x3 = lrelu(self.c(pre + '.conv3', np.concatenate([x, x1, x2]))); x4 = lrelu(self.c(pre + '.conv4', np.concatenate([x, x1, x2, x3])))
        return self.c(pre + '.conv5', np.concatenate([x, x1, x2, x3, x4])) * 0.2 + x
    def __call__(self, img):
        x = img.astype(np.float32).transpose(2, 0, 1) / 255.0
        f = self.c('conv_first', x); b = f
        for i in range(self.nb):
            r = b
            for j in (1, 2, 3): r = self.rdb('body.%d.rdb%d' % (i, j), r)
            b = r * 0.2 + b
        f = f + self.c('conv_body', b)
        up = lambda t: t.repeat(2, 1).repeat(2, 2)
        f = lrelu(self.c('conv_up1', up(f))); f = lrelu(self.c('conv_up2', up(f)))
        o = self.c('conv_last', lrelu(self.c('conv_hr', f)))
        return (np.clip(o, 0, 1).transpose(1, 2, 0) * 255 + 0.5).astype(np.uint8)
