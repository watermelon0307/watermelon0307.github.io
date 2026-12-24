// 做一張表情：裁一下、去掉背景、加一圈白邊。全部在這台裝置上算，存的時候才上傳做好的那一張。
//   const made = await cutout(stage, 檔案, { to: '放進哪一包' }) → { blob, w, h, name }，取消是 null
import { h, btn, field, iconBtn, input, list, paint, range, switchRow } from '../../social/kit.mjs';
import { crop } from '../../social/crop.mjs';
import { BYTES } from './packs.mjs';
import { png8 } from './png8.mjs';

const SIDE = 420, canvas = (w, hh) => { const c = document.createElement('canvas'); c.width = Math.max(1, Math.round(w)); c.height = Math.max(1, Math.round(hh)); return c; }, two = (c) => c.getContext('2d', { willReadFrequently: true });
const image = async (src) => { const im = new Image(); im.src = src; try { await im.decode(); } catch { throw new Error('這張圖讀不出來，換一張試試'); } return im; };
const onto = (im, w = im.naturalWidth, hh = im.naturalHeight) => { const k = Math.min(1, SIDE / Math.max(w, hh)), c = canvas(w * k, hh * k); c.getContext('2d').drawImage(im, 0, 0, c.width, c.height); return c; };
/** 兩個顏色看起來差多少（0–765 左右） */
const far = (d, i, r, g, b) => { const m = (d[i] + r) / 2, x = d[i] - r, y = d[i + 1] - g, z = d[i + 2] - b; return Math.sqrt((2 + m / 256) * x * x + 4 * y * y + (2 + (255 - m) / 256) * z * z); };

/** 從邊緣（和點過的地方）往裡面淹：顏色差不多、連在一起的都拿掉。回傳每一點留多少（0–255） */
function flood(px, w, hh, seeds, tol) {
  const gone = new Uint8Array(w * hh), stack = new Int32Array(w * hh * 4), run = (from, base) => {
    let n = 0; const [r, g, b] = base, push = (i) => { if (!gone[i] && (px[i * 4 + 3] < 12 || far(px, i * 4, r, g, b) < tol)) { gone[i] = 1; stack[n++] = i; } }; for (const i of from) push(i);
    while (n) { const i = stack[--n], x = i % w; if (x) push(i - 1); if (x < w - 1) push(i + 1); if (i >= w) push(i - w); if (i < w * (hh - 1)) push(i + w); }
  }, at = (i) => [px[i * 4], px[i * 4 + 1], px[i * 4 + 2]], rim = [];
  for (let x = 0; x < w; x++) rim.push(x, (hh - 1) * w + x); for (let y = 0; y < hh; y++) rim.push(y * w, y * w + w - 1);
  for (const i of [0, w - 1, (hh - 1) * w, hh * w - 1]) run(rim, at(i)); for (const [x, y] of seeds) { const i = Math.min(hh - 1, Math.round(y * hh)) * w + Math.min(w - 1, Math.round(x * w)); if (!gone[i]) run([i], at(i)); }
  const keep = new Uint8ClampedArray(w * hh); for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) { const i = y * w + x; if (gone[i]) continue; let n = 0; for (let b = -1; b <= 1; b++) for (let a = -1; a <= 1; a++) n += x + a < 0 || y + b < 0 || x + a >= w || y + b >= hh ? 1 : 1 - gone[i + b * w + a]; keep[i] = Math.min(255, Math.max(0, (n / 9 - .42) / .5 * 255)); }   // 邊緣收一點、柔一點
  return keep;
}
const bounds = (c) => { const { width: w, height: hh } = c, d = two(c).getImageData(0, 0, w, hh).data; let x0 = w, y0 = hh, x1 = -1, y1 = -1; for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) if (d[(y * w + x) * 4 + 3] > 24) { x0 = Math.min(x0, x); x1 = Math.max(x1, x); y0 = Math.min(y0, y); y1 = Math.max(y1, y); } return x1 < 0 ? null : [x0, y0, x1 - x0 + 1, y1 - y0 + 1]; };
const flat = (c, color) => { const o = canvas(c.width, c.height), g = o.getContext('2d'); g.drawImage(c, 0, 0); g.globalCompositeOperation = 'source-in'; g.fillStyle = color; g.fillRect(0, 0, o.width, o.height); return o; };

/** 底圖＋設定 → 做好的那一張 */
function make(base, o) {
  let c = base; if (o.cut) { c = canvas(base.width, base.height); const g = two(c); g.drawImage(base, 0, 0); const im = g.getImageData(0, 0, c.width, c.height), keep = flood(im.data, c.width, c.height, o.seeds, o.tol); for (let i = 0; i < keep.length; i++) im.data[i * 4 + 3] = Math.min(im.data[i * 4 + 3], keep[i]); g.putImageData(im, 0, 0); }
  const b = bounds(c); if (!b) return null; const [x, y, w, hh] = b, e = o.edge ? o.edge : 0, pad = e ? e + 3 : 1, out = canvas(w + pad * 2, hh + pad * 2), g = out.getContext('2d');
  if (e) for (const [ink, r] of [['rgba(38,50,66,.22)', e + 1.5], ['#ffffff', e]]) { const s = flat(c, ink); for (let a = 0; a < 40; a++) g.drawImage(s, x, y, w, hh, pad + Math.cos(a / 20 * Math.PI) * r, pad + Math.sin(a / 20 * Math.PI) * r, w, hh); }   /* lint-ok 內容美術：貼紙的白邊與一圈很淡的影子 */
  g.drawImage(c, x, y, w, hh, pad, pad, w, hh); out.from = [x - pad, y - pad]; return out;   // from：這張的左上角在原圖的哪裡，點畫面的時候換得回去
}
/** 壓到傳得出去的大小：有透明的存 PNG，沒有的存 JPEG */
async function pack(c, clear) {
  for (const [side, colours] of [[360, 256], [320, 256], [300, 192], [260, 160], [220, 128], [180, 96]]) {
    const k = Math.min(1, side / Math.max(c.width, c.height)), o = canvas(c.width * k, c.height * k), g = o.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(c, 0, 0, o.width, o.height);
    const blob = clear ? await png8(o, colours) : await new Promise((ok) => o.toBlob(ok, 'image/jpeg', .84)); if (blob && blob.size <= BYTES) return { blob, w: o.width, h: o.height };
  }
  throw new Error('這張圖太複雜，存不進去。裁小一點再試');
}

export async function cutout(stage, file, { to = '' } = {}) {
  const own = typeof file !== 'string', url = own ? URL.createObjectURL(file) : file; let base, clear = false;
  try { const im = await image(url), probe = onto(im), d = two(probe).getImageData(0, 0, probe.width, probe.height).data; for (let i = 3; i < d.length && !clear; i += 4) clear = d[i] < 200; if (clear) base = probe; else { const got = await crop(stage, file, { title: '裁出要的地方', ratio: 1, round: false, side: 720, ok: '下一步' }); if (!got) return null; base = onto(await image(got)); } } finally { if (own) URL.revokeObjectURL(url); }
  const o = { cut: !clear, tol: 60, seeds: [], edge: 0, name: '' }; let made = null, timer = 0;
  const v = stage.push((v) => {
    const box = h('div.lo-cut', { role: 'button', tabindex: '0', 'aria-label': '點還沒去掉的地方，再去一塊', onclick: (e) => { if (!o.cut || !made) return; const r = made.getBoundingClientRect(), x = ((e.clientX - r.left) / r.width * made.width + made.from[0]) / base.width, y = ((e.clientY - r.top) / r.height * made.height + made.from[1]) / base.height; if (x < 0 || y < 0 || x > 1 || y > 1) return; o.seeds = [...o.seeds, [x, y]]; draw(); v.redraw(); } });
    const draw = () => { made = make(base, o); paint(box, made ? h('div', { key: 'c', ref: (el) => el.replaceChildren(made) }) : h('p', { key: 'n' }, '全部都去掉了，範圍調小一點')); foot(); };
    const soon = () => { cancelAnimationFrame(timer); timer = requestAnimationFrame(draw); }, foot = () => v.foot(btn(to ? '放進「' + to + '」' : '做好了', stage.run(async () => { const r = await pack(made, o.cut || clear || o.edge > 0); v.close({ ...r, name: o.name.trim() }); }), { kind: 'main', block: true, disabled: !made }));
    v.title('做表情'); v.el.classList.add('lo-make');
    v.draw(() => [box, h('div.lo-make-o', list(
      switchRow({ key: 'cut', title: '去掉背景', sub: '單純的底色最乾淨', on: o.cut, onchange: (on) => { o.cut = on; o.seeds = []; draw(); v.redraw(); } }),
      o.cut && h('div.lo-make-r', { key: 'tol' }, h('span', '範圍'), range(o.tol, (n) => { o.tol = n; soon(); }, { min: 8, max: 190, label: '去背的範圍' }), iconBtn('undo', '拿回上一塊', () => { o.seeds = o.seeds.slice(0, -1); draw(); v.redraw(); }, { disabled: !o.seeds.length })),
      switchRow({ key: 'edge', title: '白邊', on: !!o.edge, onchange: (on) => { o.edge = on ? 7 : 0; draw(); v.redraw(); } }),
      o.edge > 0 && h('div.lo-make-r', { key: 'e' }, h('span', '粗細'), range(o.edge, (n) => { o.edge = n; soon(); }, { min: 3, max: 16, label: '白邊的粗細' }))),
      field('名字', input({ value: o.name, max: 20, placeholder: '選填，找的時候比較快', oninput: (t) => { o.name = t; } })))]);
    queueMicrotask(draw);
  });
  return (await v.done) || null;
}
