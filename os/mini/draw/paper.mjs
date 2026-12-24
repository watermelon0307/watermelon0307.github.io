// 紙：幾種尺寸、幾種質地。同一套紋理用在畫面上（CSS 背景）和匯出的圖上。
import { noise } from './brush.mjs';

export const SIZES = { tall: ['直幅', 1200, 1600], wide: ['橫幅', 1600, 1200], square: ['方形', 1400, 1400], post: ['明信片', 1500, 1000], scroll: ['長軸', 900, 1800] };
/** dark＝深色的紙：預設換成淺色的筆 */
export const PAPERS = {   // 紙的顏色是畫的一部分，每種色調都一樣
  white: { name: '畫紙', c: '#FAF9F5', bump: 3, k: 5 },
  cold: { name: '水彩紙', c: '#F5F4EE', bump: 9, k: 7 },
  cream: { name: '奶油紙', c: '#F3E9D7', bump: 4, k: 5 },
  rose: { name: '藕色紙', c: '#EFE0DD', bump: 4, k: 6 },
  kraft: { name: '牛皮紙', c: '#CFB38C', bump: 7, k: 4, fleck: 1 },
  grid: { name: '方格紙', c: '#F8F8F3', bump: 2, k: 5, grid: '#C3D3DE' },
  night: { name: '夜色紙', c: '#1F2737', bump: 5, k: 5, dark: true }
};
const T = 512, tiles = {}, urls = {};
const rgb = (c) => [1, 3, 5].map((i) => parseInt(c.slice(i, i + 2), 16));
/** 一塊可以無限接下去的紙（512×512） */
export function tile(kind) {
  if (tiles[kind]) return tiles[kind];
  const P = PAPERS[kind] || PAPERS.white, c = document.createElement('canvas'); c.width = c.height = T; const g = c.getContext('2d'), im = g.createImageData(T, T), a = noise(5 + P.k, P.k), b = noise(9, 27), f = noise(15, 1.6), base = rgb(P.c);
  for (let y = 0; y < T; y++) for (let x = 0; x < T; x++) {   // 左上打光：紋理的坡度變成明暗
    const i = y * T + x, r = y * T + (x + 1) % T, d = ((y + 1) % T) * T + x, e = ((a[i] - a[r]) + (a[i] - a[d])) * P.bump * 1.7 + (b[i] - .5) * 3 + (f[i] - .5) * P.bump * .7, fl = P.fleck && f[i] > .93 && a[i] > .55 ? -18 : 0;
    for (let k = 0; k < 3; k++) im.data[i * 4 + k] = base[k] + e + fl; im.data[i * 4 + 3] = 255;
  }
  g.putImageData(im, 0, 0);
  if (P.grid) { g.strokeStyle = P.grid; g.globalAlpha = .55; g.lineWidth = 1.4; g.beginPath(); for (let i = 0; i < T; i += 64) { g.moveTo(i + .5, 0); g.lineTo(i + .5, T); g.moveTo(0, i + .5); g.lineTo(T, i + .5); } g.stroke(); }
  return (tiles[kind] = c);
}
/** CSS 用的背景 */
export const url = (kind) => (urls[kind] ||= 'url(' + tile(kind).toDataURL('image/jpeg', .92) + ')');
/** 畫在匯出的圖上：k＝一個單位幾個像素；(x, y) 是左上角在紙上的位置 */
export function lay(g, w, h, kind, k = 1, x = 0, y = 0) { const p = g.createPattern(tile(kind), 'repeat'); p.setTransform(new DOMMatrix([k, 0, 0, k, -x * k, -y * k])); g.save(); g.fillStyle = p; g.fillRect(0, 0, w, h); g.restore(); }
export const paperOf = (d) => (PAPERS[d?.paper] ? d.paper : 'white');
export const sizeOf = (d) => { const s = SIZES[d?.size] || SIZES.tall; return { w: s[1], h: s[2] }; };
