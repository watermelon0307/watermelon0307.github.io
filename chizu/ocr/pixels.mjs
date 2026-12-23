// 影像的基本功：全部是純計算（陣列進、陣列出），畫面、Worker、Node 都能跑，不碰 DOM。
// 灰階圖＝{ w, h, data:Uint8Array }；二值圖一樣的形狀，1＝字、0＝底。彩色圖就是 ImageData 的形狀 { width, height, data }。

export const blank = (w, h, v = 0) => ({ w, h, data: v ? new Uint8Array(w * h).fill(v) : new Uint8Array(w * h) });
const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);

/** 彩色 → 灰階。透明的地方當成白紙 */
export function toGray({ width: w, height: h, data }) {
  const out = blank(w, h),
    o = out.data;
  for (let i = 0, p = 0; i < o.length; i++, p += 4) {
    const y = (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8,
      a = data[p + 3];
    o[i] = a === 255 ? y : (y * a + 255 * (255 - a)) / 255;
  }
  return out;
}
/** 灰階 → 彩色（要畫回畫布時用） */
export function toRGBA({ w, h, data }) {
  const d = new Uint8ClampedArray(w * h * 4);
  for (let i = 0, p = 0; i < data.length; i++, p += 4) {
    d[p] = d[p + 1] = d[p + 2] = data[i];
    d[p + 3] = 255;
  }
  return { width: w, height: h, data: d };
}

// 縮小時取平均、放大時用平滑曲線，字的邊緣才不會出現鋸齒
function weights(from, to) {
  const k = from / to,
    wide = Math.max(1, k),
    reach = wide * (k > 1 ? 1 : 2),
    out = [];
  const curve = (x) => {
    x = Math.abs(x);
    if (k > 1) return x < 1 ? 1 - x : 0;
    return x < 1 ? 1.5 * x ** 3 - 2.5 * x * x + 1 : x < 2 ? -0.5 * x ** 3 + 2.5 * x * x - 4 * x + 2 : 0;
  };
  for (let i = 0; i < to; i++) {
    const c = (i + 0.5) * k - 0.5,
      a = Math.max(0, Math.ceil(c - reach)),
      b = Math.min(from - 1, Math.floor(c + reach)),
      w = [];
    let s = 0;
    for (let j = a; j <= b; j++) {
      const v = curve((j - c) / wide);
      w.push(v);
      s += v;
    }
    out.push([a, w.map((v) => v / (s || 1))]);
  }
  return out;
}
export function resize(img, w, h) {
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  if (w === img.w && h === img.h) return img;
  const wx = weights(img.w, w),
    wy = weights(img.h, h),
    mid = new Float32Array(w * img.h),
    out = blank(w, h);
  for (let x = 0; x < w; x++) {
    const [a, k] = wx[x],
      n = k.length;
    for (let y = 0; y < img.h; y++) {
      let s = 0;
      const r = y * img.w + a;
      for (let j = 0; j < n; j++) s += img.data[r + j] * k[j];
      mid[y * w + x] = s;
    }
  }
  for (let y = 0; y < h; y++) {
    const [a, k] = wy[y],
      n = k.length,
      r = y * w;
    for (let x = 0; x < w; x++) {
      let s = 0;
      for (let j = 0; j < n; j++) s += mid[(a + j) * w + x] * k[j];
      out.data[r + x] = clamp(s + 0.5, 0, 255);
    }
  }
  return out;
}

/** 輕輕模糊，去掉照片的雜點。times：做幾次 */
export function blur(img, times = 1) {
  let a = img;
  const { w, h } = img;
  for (let t = 0; t < times; t++) {
    const b = blank(w, h),
      c = blank(w, h),
      s = a.data;
    for (let y = 0; y < h; y++) {
      const r = y * w;
      for (let x = 0; x < w; x++)
        b.data[r + x] = (s[r + (x ? x - 1 : 0)] + 2 * s[r + x] + s[r + (x < w - 1 ? x + 1 : x)] + 2) >> 2;
    }
    for (let y = 0; y < h; y++) {
      const r = y * w,
        u = y ? r - w : r,
        d = y < h - 1 ? r + w : r;
      for (let x = 0; x < w; x++) c.data[r + x] = (b.data[u + x] + 2 * b.data[r + x] + b.data[d + x] + 2) >> 2;
    }
    a = c;
  }
  return a;
}

/** 每一點附近的「底色」：取附近一塊的中位數。字的面積比底小，所以中位數就是底，燈光不均、深淺混在一起都跟得上 */
export function groundOf(img, radius) {
  const f = Math.max(1, Math.floor(radius / 7)),
    w = Math.max(1, Math.ceil(img.w / f)),
    h = Math.max(1, Math.ceil(img.h / f)),
    small = blank(w, h),
    r = Math.max(2, Math.round(radius / f));
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++)
      small.data[y * w + x] =
        img.data[Math.min(img.h - 1, y * f + (f >> 1)) * img.w + Math.min(img.w - 1, x * f + (f >> 1))];
  const med = blank(w, h),
    hist = new Int32Array(256);
  for (let y = 0; y < h; y++) {
    const y0 = Math.max(0, y - r),
      y1 = Math.min(h - 1, y + r);
    hist.fill(0);
    let n = 0,
      m = 0,
      below = 0; // below＝比 m 小的有幾個
    const put = (x, d) => {
      for (let j = y0; j <= y1; j++) {
        const v = small.data[j * w + x];
        hist[v] += d;
        if (v < m) below += d;
      }
      n += d * (y1 - y0 + 1);
    };
    for (let x = 0; x < Math.min(w, r); x++) put(x, 1);
    for (let x = 0; x < w; x++) {
      if (x + r < w) put(x + r, 1);
      if (x - r - 1 >= 0) put(x - r - 1, -1);
      const half = n >> 1;
      while (below > half) below -= hist[--m];
      while (below + hist[m] <= half) below += hist[m++];
      med.data[y * w + x] = m;
    }
  }
  return f === 1 ? med : spread(med, img.w, img.h, f);
}
// 把縮小算的結果放回原尺寸（內插）
function spread(s, w, h, f) {
  const out = blank(w, h),
    X = new Int32Array(w),
    T = new Float32Array(w);
  for (let x = 0; x < w; x++) {
    const v = clamp((x - (f >> 1)) / f, 0, s.w - 1);
    X[x] = Math.min(s.w - 2, Math.floor(v));
    if (X[x] < 0) X[x] = 0;
    T[x] = s.w > 1 ? v - X[x] : 0;
  }
  for (let y = 0; y < h; y++) {
    const v = clamp((y - (f >> 1)) / f, 0, s.h - 1),
      y0 = Math.max(0, Math.min(s.h - 2, Math.floor(v))),
      t = s.h > 1 ? v - y0 : 0,
      a = y0 * s.w,
      b = Math.min(s.h - 1, y0 + 1) * s.w,
      r = y * w;
    for (let x = 0; x < w; x++) {
      const i = X[x],
        u = T[x],
        j = Math.min(s.w - 1, i + 1);
      out.data[r + x] =
        (s.data[a + i] * (1 - u) + s.data[a + j] * u) * (1 - t) + (s.data[b + i] * (1 - u) + s.data[b + j] * u) * t;
    }
  }
  return out;
}
/** 每一點附近最大的值（縮小算再放回去） */
export function peakOf(img, radius) {
  const f = Math.max(1, Math.floor(radius / 5)),
    w = Math.max(1, Math.ceil(img.w / f)),
    h = Math.max(1, Math.ceil(img.h / f)),
    a = blank(w, h),
    r = Math.max(1, Math.round(radius / f));
  for (let y = 0; y < img.h; y++) {
    const row = Math.floor(y / f) * w;
    for (let x = 0; x < img.w; x++) {
      const i = row + Math.floor(x / f),
        v = img.data[y * img.w + x];
      if (v > a.data[i]) a.data[i] = v;
    }
  }
  const b = blank(w, h),
    c = blank(w, h);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (let k = Math.max(0, x - r); k <= Math.min(w - 1, x + r); k++) {
        const v = a.data[y * w + k];
        if (v > m) m = v;
      }
      b.data[y * w + x] = m;
    }
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      let m = 0;
      for (let k = Math.max(0, y - r); k <= Math.min(h - 1, y + r); k++) {
        const v = b.data[k * w + x];
        if (v > m) m = v;
      }
      c.data[y * w + x] = m;
    }
  return f === 1 ? c : spread(c, img.w, img.h, f);
}

/** 一律變成「白紙黑字」：深底白字、有色底、光線不均都處理掉。floor：比底色差不到這麼多的當成雜訊；sign：1 只取比底亮的、-1 只取比底暗的（描邊的字幕兩種都有，要分開看） */
export function flatten(img, { radius = 40, floor = 46, sign = 0 } = {}) {
  const bg = groundOf(img, radius),
    n = img.data.length,
    far = blank(img.w, img.h);
  let up = 0,
    down = 0;
  for (let i = 0; i < n; i++) {
    const d = img.data[i] - bg.data[i];
    if (d > floor) up += d;
    else if (d < -floor) down -= d;
    far.data[i] = sign ? Math.max(0, d * sign) : Math.abs(d);
  }
  const top = peakOf(far, radius),
    out = blank(img.w, img.h);
  for (let i = 0; i < n; i++) {
    const m = top.data[i] < floor ? floor : top.data[i];
    out.data[i] = 255 - Math.min(255, (far.data[i] * 255) / m);
  }
  out.up = up;
  out.down = down;
  return out;
}
export const inkOf = (img, cut = 128) => {
  const out = blank(img.w, img.h);
  for (let i = 0; i < img.data.length; i++) out.data[i] = img.data[i] < cut ? 1 : 0;
  return out;
};

/** 連在一起的點算一塊 → [{ x, y, w, h, n, e }]（八個方向都算相連；n＝幾個點，e＝在邊上的點，兩個一比就知道筆畫多粗） */
export function blobsOf(bin, { limit = 60000 } = {}) {
  const { w, h, data } = bin,
    tag = new Int32Array(w * h),
    up = [0];
  const root = (i) => {
    while (up[i] !== i) {
      up[i] = up[up[i]];
      i = up[i];
    }
    return i;
  };
  let next = 1;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x;
      if (!data[i]) continue;
      let t = 0;
      const near = (j) => {
        const k = tag[j];
        if (!k) return;
        const r = root(k);
        if (!t) t = r;
        else if (r !== t) {
          if (r < t) {
            up[t] = r;
            t = r;
          } else up[r] = t;
        }
      };
      if (x && data[i - 1]) near(i - 1);
      if (y) {
        if (x && data[i - w - 1]) near(i - w - 1);
        if (data[i - w]) near(i - w);
        if (x < w - 1 && data[i - w + 1]) near(i - w + 1);
      }
      if (!t) {
        t = next;
        up[next] = next++;
      }
      tag[i] = t;
    }
  const box = new Map();
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const t = tag[y * w + x];
      if (!t) continue;
      const r = root(t);
      let b = box.get(r);
      if (!b) {
        if (box.size > limit) return [...box.values()].map(done);
        box.set(r, (b = { x, y, x1: x, y1: y, n: 0, e: 0 }));
      }
      if (x < b.x) b.x = x;
      if (x > b.x1) b.x1 = x;
      if (y > b.y1) b.y1 = y;
      b.n++;
      const i = y * w + x;
      if (!x || !y || x === w - 1 || y === h - 1 || !data[i - 1] || !data[i + 1] || !data[i - w] || !data[i + w]) b.e++;
    }
  return [...box.values()].map(done);
}
const done = (b) => ({ x: b.x, y: b.y, w: b.x1 - b.x + 1, h: b.y1 - b.y + 1, n: b.n, e: b.e });

/** 擦掉表格線、分隔線：又長又細的一條。long：多長才算線；thick：最粗幾點 */
export function eraseRules(img, bin, { long, thick = 4 }) {
  const { w, h } = bin,
    d = bin.data,
    kill = new Uint8Array(w * h);
  let hit = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; ) {
      if (!d[y * w + x]) {
        x++;
        continue;
      }
      let e = x;
      while (e < w && d[y * w + e]) e++;
      if (e - x >= long) {
        for (let k = x; k < e; k++) kill[y * w + k] |= 1;
        hit++;
      }
      x = e;
    }
  for (let x = 0; x < w; x++)
    for (let y = 0; y < h; ) {
      if (!d[y * w + x]) {
        y++;
        continue;
      }
      let e = y;
      while (e < h && d[e * w + x]) e++;
      if (e - y >= long) {
        for (let k = y; k < e; k++) kill[k * w + x] |= 2;
        hit++;
      }
      y = e;
    }
  if (!hit) return false;
  // 一整塊的深色（按鈕、照片）不是線：垂直方向太厚的不擦
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const i = y * w + x,
        k = kill[i];
      if (!k) continue;
      let ok = false;
      if (k & 1) {
        let a = y,
          b = y;
        while (a > 0 && kill[(a - 1) * w + x] & 1) a--;
        while (b < h - 1 && kill[(b + 1) * w + x] & 1) b++;
        ok = b - a < thick;
      }
      if (!ok && k & 2) {
        let a = x,
          b = x;
        while (a > 0 && kill[y * w + a - 1] & 2) a--;
        while (b < w - 1 && kill[y * w + b + 1] & 2) b++;
        ok = b - a < thick;
      }
      if (ok)
        for (let yy = Math.max(0, y - 1); yy <= Math.min(h - 1, y + 1); yy++)
          for (let xx = Math.max(0, x - 1); xx <= Math.min(w - 1, x + 1); xx++) {
            const j = yy * w + xx;
            if (kill[j] || !d[j]) {
              img.data[j] = 255;
            }
          }
    }
  for (let i = 0; i < d.length; i++) if (d[i] && img.data[i] === 255) d[i] = 0;
  return true;
}

/** 歪了幾度：把字的點投影到不同角度，行與行分得最開的那個角度就是正的。回傳要轉回來的角度 */
export function skewOf(bin, { max = 12 } = {}) {
  const { w, h, data } = bin,
    pts = [];
  let n = 0;
  for (let i = 0; i < data.length; i++) if (data[i]) n++;
  if (n < 80) return { angle: 0, sure: 0 };
  const step = Math.max(1, Math.floor(n / 24000));
  let c = 0;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) if (data[y * w + x] && !(c++ % step)) pts.push(x - w / 2, y - h / 2);
  const bins = new Float64Array(Math.ceil(Math.hypot(w, h)) + 4),
    mid = bins.length / 2;
  const score = (deg) => {
    const r = (deg * Math.PI) / 180,
      s = Math.sin(r),
      k = Math.cos(r);
    bins.fill(0);
    for (let i = 0; i < pts.length; i += 2) {
      const v = pts[i + 1] * k - pts[i] * s + mid,
        a = v | 0;
      bins[a] += 1 - (v - a);
      bins[a + 1] += v - a;
    }
    let q = 0;
    for (let i = 1; i < bins.length; i++) {
      const d = bins[i] - bins[i - 1];
      q += d * d;
    }
    return q;
  };
  let best = 0,
    top = score(0);
  const flat = top;
  for (let a = -max; a <= max; a += 1) {
    const q = score(a);
    if (q > top) {
      top = q;
      best = a;
    }
  }
  for (const st of [0.5, 0.25, 0.1])
    for (const a of [best - st, best + st]) {
      const q = score(a);
      if (q > top) {
        top = q;
        best = a;
      }
    }
  return { angle: Math.abs(best) < 0.15 ? 0 : best, sure: top / (flat || 1) };
}
/** 轉正（deg＝skewOf 給的角度），多出來的地方補白 */
export function rotate(img, deg, fill = 255) {
  const r = (deg * Math.PI) / 180,
    s = Math.sin(r),
    c = Math.cos(r),
    w = Math.ceil(Math.abs(img.w * c) + Math.abs(img.h * s)),
    h = Math.ceil(Math.abs(img.w * s) + Math.abs(img.h * c)),
    out = blank(w, h, fill),
    cx = img.w / 2,
    cy = img.h / 2;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const dx = x - w / 2,
        dy = y - h / 2,
        u = dx * c - dy * s + cx,
        v = dx * s + dy * c + cy,
        a = Math.floor(u),
        b = Math.floor(v);
      if (a < 0 || b < 0 || a >= img.w - 1 || b >= img.h - 1) continue;
      const fu = u - a,
        fv = v - b,
        i = b * img.w + a;
      out.data[y * w + x] =
        (img.data[i] * (1 - fu) + img.data[i + 1] * fu) * (1 - fv) +
        (img.data[i + img.w] * (1 - fu) + img.data[i + img.w + 1] * fu) * fv;
    }
  return out;
}
/** 轉 90 度的倍數（順時針） */
export function turn(img, deg) {
  const t = ((deg % 360) + 360) % 360;
  if (!t) return img;
  const { w, h, data } = img,
    out = t === 180 ? blank(w, h) : blank(h, w),
    W = out.w;
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const v = data[y * w + x];
      if (t === 90) out.data[x * W + (h - 1 - y)] = v;
      else if (t === 180) out.data[(h - 1 - y) * w + (w - 1 - x)] = v;
      else out.data[(w - 1 - x) * W + y] = v;
    }
  return out;
}
export function crop(img, x, y, w, h, fill = 255) {
  x = Math.round(x);
  y = Math.round(y);
  w = Math.max(1, Math.round(w));
  h = Math.max(1, Math.round(h));
  const out = blank(w, h, fill);
  for (let j = Math.max(0, -y); j < h && y + j < img.h; j++) {
    const a = Math.max(0, x),
      b = Math.min(img.w, x + w);
    if (b > a) out.data.set(img.data.subarray((y + j) * img.w + a, (y + j) * img.w + b), j * w + (a - x));
  }
  return out;
}
