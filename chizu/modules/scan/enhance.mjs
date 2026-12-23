// 五種看起來的樣子，純計算。拍出來的紙有陰影、偏黃：先估每一塊紙本身有多亮，再把它除掉。
export const LOOKS = [
  { v: 'doc', label: '文件', icon: 'file-text' },
  { v: 'receipt', label: '收據', icon: 'receipt' },
  { v: 'board', label: '白板', icon: 'presentation' },
  { v: 'photo', label: '照片', icon: 'image' },
  { v: 'raw', label: '原圖', icon: 'circle-off' },
];
const SET = {
  doc: { white: 0.95, black: 0.16, gamma: 1.12, sat: 1.12, cell: 46 },
  receipt: { white: 0.86, black: 0.34, gamma: 1.05, sat: 0, cell: 34 },
  board: { white: 0.9, black: 0.26, gamma: 1.1, sat: 1.7, cell: 26 },
};

/** 一格一格估紙的顏色：每格取最亮那兩成的平均。照片、大塊深色蓋住的格子用旁邊的補 */
function paperOf({ w, h, data }, cells) {
  const size = Math.max(6, Math.round(Math.max(w, h) / cells)),
    C = Math.ceil(w / size),
    R = Math.ceil(h / size),
    map = new Float32Array(C * R * 3),
    light = new Float32Array(C * R),
    step = Math.max(1, Math.floor(size / 14)),
    bins = new Uint32Array(256);
  for (let r = 0; r < R; r++)
    for (let c = 0; c < C; c++) {
      bins.fill(0);
      let n = 0;
      const x1 = Math.min(w, (c + 1) * size),
        y1 = Math.min(h, (r + 1) * size),
        each = (fn) => {
          for (let y = r * size; y < y1; y += step)
            for (let x = c * size; x < x1; x += step) {
              const p = (y * w + x) * 4;
              fn(p, (data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8);
            }
        };
      each((p, l) => {
        bins[l]++;
        n++;
      });
      let cut = 255,
        k = 0;
      while (cut > 0 && (k += bins[cut]) < n * 0.22) cut--;
      let R1 = 0,
        G = 0,
        B = 0,
        m = 0;
      each((p, l) => {
        if (l >= cut) {
          R1 += data[p];
          G += data[p + 1];
          B += data[p + 2];
          m++;
        }
      });
      const o = (r * C + c) * 3;
      map[o] = R1 / m;
      map[o + 1] = G / m;
      map[o + 2] = B / m;
      light[r * C + c] = cut;
    }
  const sorted = Float32Array.from(light).sort(),
    top = sorted[Math.floor(sorted.length * 0.9)],
    ok = Uint8Array.from(light, (v) => (v > top * 0.5 ? 1 : 0));
  if (!ok.some(Boolean)) ok.fill(1);
  // 一格比四周都暗很多，多半是印了深色的東西，不是陰影
  for (let r = 0; r < R; r++)
    for (let c = 0; c < C; c++) {
      let most = 0;
      for (let j = -2; j <= 2; j++)
        for (let i = -2; i <= 2; i++) {
          const y = r + j,
            x = c + i;
          if (y >= 0 && x >= 0 && y < R && x < C) most = Math.max(most, light[y * C + x]);
        }
      if (light[r * C + c] < most * 0.72) ok[r * C + c] = 0;
    }
  for (let round = 0; round < C + R && ok.some((v) => !v); round++) {
    const add = [];
    for (let i = 0; i < C * R; i++) {
      if (ok[i]) continue;
      const c = i % C,
        r = (i - c) / C,
        sum = [0, 0, 0];
      let n = 0;
      for (const [dc, dr] of [
        [1, 0],
        [-1, 0],
        [0, 1],
        [0, -1],
      ]) {
        const x = c + dc,
          y = r + dr,
          j = y * C + x;
        if (x < 0 || y < 0 || x >= C || y >= R || !ok[j]) continue;
        for (let z = 0; z < 3; z++) sum[z] += map[j * 3 + z];
        n++;
      }
      if (n) add.push([i, sum.map((v) => v / n)]);
    }
    if (!add.length) break;
    for (const [i, v] of add) {
      map.set(v, i * 3);
      ok[i] = 1;
    }
  }
  let a = map;
  for (let round = 0; round < 2; round++) {
    const b = new Float32Array(a.length);
    for (let r = 0; r < R; r++)
      for (let c = 0; c < C; c++)
        for (let z = 0; z < 3; z++) {
          let s = 0,
            n = 0;
          for (let j = -1; j <= 1; j++)
            for (let i = -1; i <= 1; i++) {
              const y = r + j,
                x = c + i;
              if (y < 0 || x < 0 || y >= R || x >= C) continue;
              const k = (2 - Math.abs(i)) * (2 - Math.abs(j));
              s += a[(y * C + x) * 3 + z] * k;
              n += k;
            }
          b[(r * C + c) * 3 + z] = s / n;
        }
    a = b;
  }
  return { map: a, C, R, size };
}
/** 紙面有多少雜點（0–1）：暗處拍的照片雜點多，白的門檻要放低，紙才會是白的 */
function grain({ w, h, data }, { map, C, size }) {
  let s = 0,
    n = 0;
  for (let y = 2; y < h - 2; y += 5)
    for (let x = 2; x < w - 3; x += 7) {
      const p = (y * w + x) * 4,
        m = map[(Math.floor(y / size) * C + Math.floor(x / size)) * 3 + 1] || 1,
        a = data[p + 1] / m,
        b = data[p + 5] / m;
      if (a > 0.72 && b > 0.72) {
        s += Math.abs(a - b);
        n++;
      }
    }
  return n ? s / n : 0;
}
/** 雜點太多時先抹勻一點點，字的邊緣還看得清楚 */
function calm({ w, h, data }) {
  const src = data.slice(),
    W = w * 4;
  for (let y = 1; y < h - 1; y++)
    for (let x = 1; x < w - 1; x++) {
      const p = (y * w + x) * 4;
      for (let z = p; z < p + 3; z++)
        data[z] =
          (src[z - W - 4] +
            src[z - W + 4] +
            src[z + W - 4] +
            src[z + W + 4] +
            2 * (src[z - W] + src[z + W] + src[z - 4] + src[z + 4]) +
            4 * src[z]) >>
          4;
    }
}
function clean(img, { white, black, gamma, sat, cell }) {
  const { w, h, data } = img,
    paper = paperOf(img, cell),
    { map, C, R, size } = paper;
  let noise = grain(img, paper);
  if (noise > 0.03) {
    calm(img);
    noise = grain(img, paper) * 1.4;
  }
  white = Math.max(black + 0.3, Math.min(white, 1.02 - noise * 3.2));
  const curve = new Uint8ClampedArray(1025);
  for (let i = 0; i <= 1024; i++)
    curve[i] = 255 * Math.pow(Math.max(0, Math.min(1, ((i / 1024) * 1.25 - black) / (white - black))), gamma);
  const row = new Float32Array(w * 3),
    at = (v) => curve[v >= 1.25 ? 1024 : v <= 0 ? 0 : (v * 819.2) | 0];
  for (let y = 0; y < h; y++) {
    const v = Math.max(0, Math.min(R - 1.001, (y + 0.5) / size - 0.5)),
      r = v | 0,
      fy = v - r,
      r2 = Math.min(R - 1, r + 1);
    for (let x = 0; x < w; x++) {
      const u = Math.max(0, Math.min(C - 1.001, (x + 0.5) / size - 0.5)),
        c = u | 0,
        fx = u - c,
        c2 = Math.min(C - 1, c + 1);
      for (let z = 0; z < 3; z++)
        row[x * 3 + z] =
          (map[(r * C + c) * 3 + z] * (1 - fx) + map[(r * C + c2) * 3 + z] * fx) * (1 - fy) +
          (map[(r2 * C + c) * 3 + z] * (1 - fx) + map[(r2 * C + c2) * 3 + z] * fx) * fy;
    }
    for (let x = 0, p = y * w * 4; x < w; x++, p += 4) {
      let a = data[p] / (row[x * 3] || 1),
        b = data[p + 1] / (row[x * 3 + 1] || 1),
        c = data[p + 2] / (row[x * 3 + 2] || 1);
      const l = a * 0.299 + b * 0.587 + c * 0.114;
      if (sat !== 1) {
        a = l + (a - l) * sat;
        b = l + (b - l) * sat;
        c = l + (c - l) * sat;
      }
      data[p] = at(a);
      data[p + 1] = at(b);
      data[p + 2] = at(c);
    }
  }
  return img;
}
/** 照片：只把最暗和最亮拉開，不動顏色 */
function lift(img) {
  const { data } = img,
    bins = new Uint32Array(256);
  let n = 0;
  for (let p = 0; p < data.length; p += 28) {
    bins[(data[p] * 77 + data[p + 1] * 150 + data[p + 2] * 29) >> 8]++;
    n++;
  }
  const cut = (from, dir) => {
      let k = 0,
        i = from;
      while (i >= 0 && i < 256 && (k += bins[i]) < n * 0.006) i += dir;
      return i;
    },
    lo = Math.min(60, cut(0, 1)),
    hi = Math.max(170, cut(255, -1)),
    curve = new Uint8ClampedArray(256);
  for (let i = 0; i < 256; i++) curve[i] = 255 * Math.pow(Math.max(0, Math.min(1, (i - lo) / (hi - lo))), 0.96);
  for (let p = 0; p < data.length; p += 4) {
    data[p] = curve[data[p]];
    data[p + 1] = curve[data[p + 1]];
    data[p + 2] = curve[data[p + 2]];
  }
  return img;
}
/** 直接改 img.data */
export const enhance = (img, look) =>
  look === 'raw' ? img : look === 'photo' ? lift(img) : clean(img, SET[look] || SET.doc);
/** 猜一個適合的：細長的是收據；紙面顏色很多又不亮的是照片 */
export function guessLook({ w, h, data }) {
  const r = Math.max(w, h) / Math.min(w, h);
  let color = 0,
    bright = 0,
    n = 0;
  for (let p = 0; p < data.length; p += 4 * 97) {
    const a = data[p],
      b = data[p + 1],
      c = data[p + 2],
      hi = Math.max(a, b, c),
      lo = Math.min(a, b, c);
    if (hi && (hi - lo) / hi > 0.38) color++;
    if (hi > 120) bright++;
    n++;
  }
  if (r > 2.1 && color / n < 0.2) return 'receipt';
  return color / n > 0.42 || bright / n < 0.35 ? 'photo' : 'doc';
}
