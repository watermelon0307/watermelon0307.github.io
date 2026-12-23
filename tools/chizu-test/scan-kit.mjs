// 掃描測試共用：畫一張放在桌上的紙（知道四個角在哪），以及把畫面餵給瀏覽器當相機。
import { homography, project, order } from '../../chizu/modules/scan/geometry.mjs';
export function desk({
  w = 960,
  h = 720,
  quad,
  desk: base = [92, 74, 58],
  paper = [234, 230, 222],
  seed = 3,
  shade = 0.22,
  words = true,
} = {}) {
  let s = seed;
  const rnd = () => {
      s = (s + 0x6d2b79f5) | 0;
      const t = Math.imul(s ^ (s >>> 15), 1 | s);
      return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
    },
    d = new Uint8ClampedArray(w * h * 4),
    q = order(quad),
    m = homography(q, [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]);
  for (let y = 0; y < h; y++)
    for (let x = 0; x < w; x++) {
      const [u, v] = project(m, x + 0.5, y + 0.5),
        p = (y * w + x) * 4,
        k = 1 - shade * (x / w),
        n = (rnd() - 0.5) * 10 + Math.sin(y * 0.23 + Math.sin(x * 0.01) * 3) * 6;
      let c = base,
        t = n;
      if (u >= 0 && v >= 0 && u <= 1 && v <= 1) {
        t = (rnd() - 0.5) * 8;
        const row = Math.floor(v * 30);
        c =
          words && v > 0.1 && v < 0.9 && u > 0.1 && u < 0.86 && row % 2 && Math.sin(u * 300 + row * 7) > 0
            ? [48, 46, 44]
            : paper;
      }
      d[p] = c[0] * k + t;
      d[p + 1] = c[1] * k + t;
      d[p + 2] = c[2] * k + t;
      d[p + 3] = 255;
    }
  return { w, h, data: d, quad: q };
}
/** RGBA → Y4M（一種沒壓縮的影片），瀏覽器可以拿它當假的相機 */
export function y4m(frames, fps = 10) {
  const { w, h } = frames[0],
    parts = [Buffer.from(`YUV4MPEG2 W${w} H${h} F${fps}:1 Ip A1:1 C420jpeg\n`)];
  for (const { data } of frames) {
    const Y = Buffer.alloc(w * h),
      U = Buffer.alloc((w * h) / 4),
      V = Buffer.alloc((w * h) / 4);
    for (let y = 0; y < h; y++)
      for (let x = 0; x < w; x++) {
        const p = (y * w + x) * 4,
          r = data[p],
          g = data[p + 1],
          b = data[p + 2];
        Y[y * w + x] = 0.299 * r + 0.587 * g + 0.114 * b;
        if (!(y % 2) && !(x % 2)) {
          const o = (y / 2) * (w / 2) + x / 2;
          U[o] = 128 - 0.169 * r - 0.331 * g + 0.5 * b;
          V[o] = 128 + 0.5 * r - 0.419 * g - 0.081 * b;
        }
      }
    parts.push(Buffer.from('FRAME\n'), Y, U, V);
  }
  return Buffer.concat(parts);
}
