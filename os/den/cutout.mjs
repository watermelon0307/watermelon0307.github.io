// 去背：從四邊往內，把跟背景差不多的顏色變透明。平拍、單色背景效果最好；全部在這台裝置上做，照片不送出去。
//   cut(圖片網址, { tol 容許的色差, spots [[x, y]…] 另外要清掉的地方（0–1） }) → { data, w, h, left 剩下多少 }
//   await cutSheet(stage, 圖片網址) → 去好背的 data URL，取消是 null
import { h, btn, range, icon } from '../social/kit.mjs';
const load = (src) => new Promise((ok, no) => { const im = new Image(); im.onload = () => ok(im); im.onerror = () => no(new Error('圖片讀不出來')); im.src = src; });
export async function cut(src, { tol = 34, spots = [], side = 720 } = {}) {
  const im = typeof src === 'string' ? await load(src) : src, k = Math.min(1, side / Math.max(im.naturalWidth, im.naturalHeight)), w = Math.max(1, Math.round(im.naturalWidth * k)), hh = Math.max(1, Math.round(im.naturalHeight * k)), c = document.createElement('canvas'); c.width = w; c.height = hh; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(im, 0, 0, w, hh);
  const d = g.getImageData(0, 0, w, hh), px = d.data, seen = new Uint8Array(w * hh), T = tol * tol * 3, S = Math.max(10, tol * .38) ** 2 * 3, q = new Int32Array(w * hh); let head = 0, tail = 0;
  // 每個起點記得自己的底色：跟底色太遠、或跟旁邊差太多就停，陰影漸層才吃得進去、衣服的邊緣才留得住
  const base = new Int32Array(w * hh), diff = (i, j) => { const a = i * 4, b = j * 4, r = px[a] - px[b], e = px[a + 1] - px[b + 1], l = px[a + 2] - px[b + 2]; return r * r + e * e + l * l; }, push = (i, b) => { if (!seen[i] && px[i * 4 + 3] > 8) { seen[i] = 1; base[i] = b; q[tail++] = i; } };
  const corner = [0, w - 1, (hh - 1) * w, hh * w - 1]; for (let x = 0; x < w; x++) for (const i of [x, (hh - 1) * w + x]) if (corner.some((b) => diff(i, b) < T)) push(i, i); for (let y = 0; y < hh; y++) for (const i of [y * w, y * w + w - 1]) if (corner.some((b) => diff(i, b) < T)) push(i, i); for (const [x, y] of spots) { const i = Math.min(hh - 1, Math.round(y * hh)) * w + Math.min(w - 1, Math.round(x * w)); push(i, i); }
  while (head < tail) { const i = q[head++], b = base[i], x = i % w; for (const j of [x ? i - 1 : -1, x < w - 1 ? i + 1 : -1, i - w, i + w]) if (j >= 0 && j < w * hh && !seen[j] && diff(j, b) < T && diff(j, i) < S * 2.200) push(j, b); }
  let left = 0; for (let i = 0; i < seen.length; i++) if (seen[i]) px[i * 4 + 3] = 0; else left++;
  for (let y = 1; y < hh - 1; y++) for (let x = 1; x < w - 1; x++) { const i = y * w + x; if (seen[i]) continue; const n = seen[i - 1] + seen[i + 1] + seen[i - w] + seen[i + w]; if (n) px[i * 4 + 3] = Math.min(px[i * 4 + 3], 255 - n * 52); }   // 邊緣柔一點
  g.putImageData(d, 0, 0); let x0 = w, y0 = hh, x1 = 0, y1 = 0; for (let y = 0; y < hh; y++) for (let x = 0; x < w; x++) if (px[(y * w + x) * 4 + 3] > 20) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; }
  return { canvas: c, w, h: hh, left: left / seen.length, box: left ? [x0, y0, x1 - x0 + 1, y1 - y0 + 1] : [0, 0, w, hh] };
}
/** 裁掉四周空白再存，擺起來才抓得準 */
function out(r) { const [x, y, w, hh] = r.box, c = document.createElement('canvas'); let k = 1; for (let i = 0; i < 6; i++) { c.width = Math.max(1, Math.round(w * k)); c.height = Math.max(1, Math.round(hh * k)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.clearRect(0, 0, c.width, c.height); g.drawImage(r.canvas, x, y, w, hh, 0, 0, c.width, c.height); let d = c.toDataURL('image/webp', .88); if (!d.startsWith('data:image/webp')) d = c.toDataURL('image/png'); if (d.length <= 330000) return d; k *= .8; } return c.toDataURL('image/png'); }
export async function cutSheet(stage, src) {
  const im = await load(src); let tol = 34, spots = [], r = await cut(im, { tol }), t = 0, on = true; const box = h('div.cu-box'), paint = () => { r.canvas.className = 'cu-cv'; box.replaceChildren(on ? r.canvas : Object.assign(im, { className: 'cu-cv' })); };
  const again = () => { clearTimeout(t); t = setTimeout(async () => { r = await cut(im, { tol, spots }); on = true; paint(); s.redraw(); }, 90); };
  box.addEventListener('click', (e) => { const b = r.canvas.getBoundingClientRect(); if (!on) return; const x = (e.clientX - b.left) / b.width, y = (e.clientY - b.top) / b.height; if (x < 0 || y < 0 || x > 1 || y > 1) return; spots.push([x, y]); again(); });
  const s = stage.sheet({ title: '去背', full: true, body: () => [h('div', { key: 'b', keep: true, ref: (el) => { if (!el.firstChild) el.append(box); } }), h('p.cu-note', { key: 'n' }, r.left < .04 ? '去掉太多了，把範圍調小一點' : r.left > .97 ? '背景和主體太像，點一下背景試試' : '點一下還沒去掉的地方'), h('div.so-fld', { key: 'r' }, h('label', '範圍'), range(tol, (x) => { tol = x; again(); }, { min: 8, max: 90, label: '去背範圍' })), h('div.so-btns', { key: 'u' }, btn('上一步', () => { spots.pop(); again(); }, { small: true, disabled: !spots.length, icon: 'undo' }), btn(on ? '看原圖' : '看結果', () => { on = !on; paint(); s.redraw(); }, { small: true }))], foot: [btn('不去背', () => s.close('raw')), btn('好了', () => s.close('ok'), { kind: 'main' })] }); paint();
  const k = await s.done; return k === 'ok' && r.left > .01 ? out(r) : k === 'raw' ? src : null;
}
export { icon };
