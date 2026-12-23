// 示範用的板子：幾張當場畫的風景，一打開就看得出來參考板可以放什麼。
import { blobs } from '../../core/blobs.mjs';
import { colorsOf } from '../../core/color.mjs';
import { today } from '../../core/time.mjs';
import { pack } from './pack.mjs';
import { boxFor, swatchUnder } from './data.mjs';

// 天空由上到下、太陽（位置、大小、顏色）、由遠到近的山
const VIEWS = [
  { name: '日落的海邊', size: [900, 600], sky: ['#3d3a6b', '#d9708a', '#ffc27a'], sun: [0.62, 0.66, 0.07, '#fff0c9'], hills: ['#a85572', '#5b3a5e', '#2f2442'], sea: 0.7 },
  { name: '清晨的霧', size: [600, 800], sky: ['#cfe0e4', '#eaf0e6', '#fbf4dd'], sun: [0.3, 0.34, 0.08, '#fffdf0'], hills: ['#b7ccc6', '#86a79f', '#547a72', '#2f5049'] },
  { name: '沙丘', size: [900, 560], sky: ['#6fb1cf', '#bfe0e2', '#f7ead0'], sun: [0.8, 0.24, 0.05, '#ffffff'], hills: ['#eec587', '#d99a5b', '#a9653c'] },
  { name: '晚上的城外', size: [640, 640], sky: ['#0e1530', '#24305f', '#53598f'], sun: [0.7, 0.24, 0.05, '#f6f1d8'], hills: ['#2b325e', '#1a2145', '#0c1129'], stars: 60 },
  { name: '下雪的山', size: [860, 640], sky: ['#8fb0d6', '#c9d9ec', '#f3f1f3'], sun: [0.2, 0.3, 0.04, '#ffffff'], hills: ['#ffffff', '#c6d3e6', '#7f98bb', '#42587d'] },
  { name: '抹茶田', size: [700, 900], sky: ['#f2d7c0', '#f8ebd0', '#f3f3dc'], sun: [0.54, 0.3, 0.1, '#ffd98a'], hills: ['#cbd8a0', '#9dba74', '#6b9152', '#3f6438'] }
];
/** 固定的亂數：每次畫出來都一樣 */
const dice = (seed) => () => { seed = (seed * 16807) % 2147483647; return seed / 2147483647; };
function paint(v, k) {
  const [w, h] = v.size, c = Object.assign(document.createElement('canvas'), { width: w, height: h }), g = c.getContext('2d'), next = dice(k * 977 + 13), sky = g.createLinearGradient(0, 0, 0, h * 0.8);
  v.sky.forEach((color, i) => sky.addColorStop(i / (v.sky.length - 1), color));
  g.fillStyle = sky; g.fillRect(0, 0, w, h);
  g.fillStyle = 'rgba(255, 255, 255, .8)';
  for (let i = 0; i < (v.stars || 0); i++) { g.beginPath(); g.arc(next() * w, next() * h * 0.6, 0.6 + next() * 1.3, 0, 7); g.fill(); }
  const [x, y, r, light] = v.sun, glow = g.createRadialGradient(x * w, y * h, 0, x * w, y * h, r * w * 5);
  glow.addColorStop(0, light + '99'); glow.addColorStop(1, light + '00');
  g.fillStyle = glow; g.fillRect(0, 0, w, h);
  g.fillStyle = light; g.beginPath(); g.arc(x * w, y * h, r * w, 0, 7); g.fill();
  v.hills.forEach((color, i) => {
    const base = h * ((v.sea || 0.5) + (i * (1 - (v.sea || 0.5))) / (v.hills.length + 0.4)), high = h * (0.1 - i * 0.012), a = next() * 7, b = next() * 7;
    g.fillStyle = color; g.beginPath(); g.moveTo(0, h);
    for (let px = 0; px <= w; px += 4) g.lineTo(px, base - high * (0.6 * Math.sin(px / w * 5 + a) + 0.3 * Math.sin(px / w * 13 + b) + 0.08 * Math.sin(px / w * 41 + a)));
    g.lineTo(w, h); g.fill();
  });
  return c;
}
export async function addBoardSample({ create }) {
  const pictures = [];
  for (const [i, v] of VIEWS.entries()) {
    const canvas = paint(v, i + 1), blob = await new Promise((ok) => canvas.toBlob(ok, 'image/jpeg', 0.9)), blobId = await blobs.put(blob, { name: v.name + '.jpg' });
    pictures.push({ id: 'n_view' + i, ...boxFor(...v.size), canvas, data: { blobId, alt: v.name, nw: v.size[0], nh: v.size[1], bytes: blob.size, mime: 'image/jpeg', at: today() } });
  }
  const spots = pack(pictures, { mode: 'rows', gap: 12, ratio: 1.5 });
  const nodes = pictures.map(({ id, data }, i) => ({ id, type: 'image', ...spots.get(id), rot: 0, z: i + 1, style: {}, data }));
  const colors = (await colorsOf(pictures[0].canvas, 6)).map((c) => c.hex.toUpperCase()), low = Math.max(...nodes.map((n) => n.y + n.h));
  nodes.push({ id: 'n_colors', rot: 0, z: 20, ...swatchUnder(nodes[0], colors, '日落的海邊'), x: 0, y: low + 24 });
  create('board', { title: '光線與配色', group: '場景', doc: { nodes, edges: [] }, count: nodes.length });
}
