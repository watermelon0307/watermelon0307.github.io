// 動圖（GIF）：挑顏色、只記變動的部分、壓縮。不靠任何外部程式。
//   const gif = gifWriter(w, h, { loop: 0 }); gif.add(imageData.data, 每格毫秒); … gif.done() → Blob
const CLEAR = 255; // 第 255 色留給「跟上一格一樣」

/** 挑出最能代表這一格的 255 色：把顏色最分散的那一堆一直對半切 */
function palette(px) {
  const count = new Uint32Array(32768);
  for (let i = 0; i < px.length; i += 4) count[((px[i] >> 3) << 10) | ((px[i + 1] >> 3) << 5) | (px[i + 2] >> 3)]++;
  const all = [];
  for (let k = 0; k < 32768; k++) if (count[k]) all.push(k);
  const at = (k, c) => (k >> (10 - c * 5)) & 31;
  const box = (list) => {
    let best = 0,
      wide = -1,
      n = 0;
    for (let c = 0; c < 3; c++) {
      let lo = 31,
        hi = 0;
      for (const k of list) {
        const v = at(k, c);
        if (v < lo) lo = v;
        if (v > hi) hi = v;
      }
      const w = (hi - lo) * [1, 1.25, 0.8][c];
      if (w > wide) {
        wide = w;
        best = c;
      }
    }
    for (const k of list) n += count[k];
    return { list, axis: best, score: wide * Math.sqrt(n) };
  };
  const boxes = [box(all)];
  while (boxes.length < CLEAR) {
    let i = 0;
    for (let k = 1; k < boxes.length; k++) if (boxes[k].score > boxes[i].score) i = k;
    const b = boxes[i];
    if (b.list.length < 2 || !(b.score > 0)) break;
    b.list.sort((x, y) => at(x, b.axis) - at(y, b.axis));
    let half = b.list.reduce((n, k) => n + count[k], 0) / 2,
      cut = 0;
    while (cut < b.list.length - 1 && half > 0) half -= count[b.list[cut++]];
    cut = Math.max(1, Math.min(b.list.length - 1, cut));
    boxes.splice(i, 1, box(b.list.slice(0, cut)), box(b.list.slice(cut)));
  }
  const table = new Uint8Array(768),
    map = new Uint8Array(32768);
  boxes.forEach((b, i) => {
    let r = 0,
      g = 0,
      l = 0,
      n = 0;
    for (const k of b.list) {
      const c = count[k];
      r += at(k, 0) * c;
      g += at(k, 1) * c;
      l += at(k, 2) * c;
      n += c;
      map[k] = i;
    }
    [r, g, l].forEach((v, c) => {
      table[i * 3 + c] = Math.min(255, Math.round((v / n) * 8.226));
    });
  });
  return { table, map };
}
function lzw(ix) {
  const out = [];
  let bits = 0,
    n = 0,
    size = 9,
    next = 258;
  let dict = new Map();
  const put = (code) => {
    bits |= code << n;
    n += size;
    while (n >= 8) {
      out.push(bits & 255);
      bits >>= 8;
      n -= 8;
    }
  };
  put(256);
  let cur = ix[0];
  for (let i = 1; i < ix.length; i++) {
    const key = (cur << 8) | ix[i],
      hit = dict.get(key);
    if (hit !== undefined) {
      cur = hit;
      continue;
    }
    put(cur);
    if (next < 4096) {
      dict.set(key, next++);
      if (next - 1 === 1 << size && size < 12) size++;
    } else {
      put(256);
      dict = new Map();
      next = 258;
      size = 9;
    }
    cur = ix[i];
  }
  put(cur);
  put(257);
  if (n > 0) out.push(bits & 255);
  const packed = [];
  for (let i = 0; i < out.length; i += 255) {
    const part = out.slice(i, i + 255);
    packed.push(part.length, ...part);
  }
  packed.push(0);
  return Uint8Array.from(packed);
}
export function gifWriter(w, h, { loop = 0 } = {}) {
  const parts = [
    new Uint8Array(
      [...'GIF89a']
        .map((c) => c.charCodeAt(0))
        .concat(
          w & 255,
          w >> 8,
          h & 255,
          h >> 8,
          0x70,
          0,
          0,
          0x21,
          0xff,
          11,
          ...[...'NETSCAPE2.0'].map((c) => c.charCodeAt(0)),
          3,
          1,
          loop & 255,
          loop >> 8,
          0
        )
    )
  ];
  let prev = null,
    count = 0;
  return {
    add(px, ms) {
      const { table, map } = palette(px),
        n = w * h,
        ix = new Uint8Array(n);
      let x0 = w,
        y0 = h,
        x1 = -1,
        y1 = -1;
      for (let i = 0, p = 0; i < n; i++, p += 4) {
        const same = prev && Math.abs(px[p] - prev[p]) + Math.abs(px[p + 1] - prev[p + 1]) + Math.abs(px[p + 2] - prev[p + 2]) < 14;
        if (same) {
          ix[i] = CLEAR;
          continue;
        }
        ix[i] = map[((px[p] >> 3) << 10) | ((px[p + 1] >> 3) << 5) | (px[p + 2] >> 3)];
        const x = i % w,
          y = (i / w) | 0;
        if (x < x0) x0 = x;
        if (x > x1) x1 = x;
        if (y < y0) y0 = y;
        if (y > y1) y1 = y;
        if (prev) {
          prev[p] = px[p];
          prev[p + 1] = px[p + 1];
          prev[p + 2] = px[p + 2];
        }
      }
      if (!prev) prev = new Uint8ClampedArray(px);
      if (x1 < 0) {
        x0 = y0 = x1 = y1 = 0;
      }
      const bw = x1 - x0 + 1,
        bh = y1 - y0 + 1,
        cut = new Uint8Array(bw * bh);
      for (let y = 0; y < bh; y++) cut.set(ix.subarray((y + y0) * w + x0, (y + y0) * w + x0 + bw), y * bw);
      const cs = Math.max(2, Math.round(ms / 10));
      parts.push(
        new Uint8Array([
          0x21,
          0xf9,
          4,
          0x05,
          cs & 255,
          cs >> 8,
          CLEAR,
          0,
          0x2c,
          x0 & 255,
          x0 >> 8,
          y0 & 255,
          y0 >> 8,
          bw & 255,
          bw >> 8,
          bh & 255,
          bh >> 8,
          0x87
        ]),
        table,
        new Uint8Array([8]),
        lzw(cut)
      );
      count++;
    },
    get size() {
      return parts.reduce((s, p) => s + p.length, 0);
    },
    get count() {
      return count;
    },
    done: () => new Blob([...parts, new Uint8Array([0x3b])], { type: 'image/gif' })
  };
}
