// 修一張表情：裁切、去白邊（把背景變透明）、加一句字。會動的圖不進來。
//   editSticker(stage, { url, name, busy }) → Promise<{ blob, w, h, url, name }｜null>
import { h, btn, css, input, range, segmented } from '../social/kit.mjs';
import { pack } from './sticker-box.mjs';
await css(import.meta.url, './packs.css');

const INK = ['#FFFFFF', '#22304A', '#E0637A', '#F2B441', '#4FA08A', '#5B8FD6'];
/** 從四邊往內把跟邊緣同色的地方變透明；tol 0–100 */
export function clearEdge(src, tol) {
  const w = src.width, hh = src.height, c = document.createElement('canvas'); c.width = w; c.height = hh; const g = c.getContext('2d', { willReadFrequently: true }); g.drawImage(src, 0, 0); if (!tol) return c;
  const im = g.getImageData(0, 0, w, hh), d = im.data, seen = new Uint8Array(w * hh), st = [], T = (tol * 2.2) ** 2; const at = (i) => [d[i * 4], d[i * 4 + 1], d[i * 4 + 2]];
  const cs = [0, w - 1, (hh - 1) * w, hh * w - 1].filter((i) => d[i * 4 + 3] > 8).map(at), base = cs.length ? cs : [[255, 255, 255]];
  const far = (i) => { const [r, gg, b] = at(i); return Math.min(...base.map((q) => (r - q[0]) ** 2 + (gg - q[1]) ** 2 + (b - q[2]) ** 2)); }, push = (i) => { if (!seen[i]) { seen[i] = 1; st.push(i); } };
  for (let x = 0; x < w; x++) { push(x); push((hh - 1) * w + x); } for (let y = 0; y < hh; y++) { push(y * w); push(y * w + w - 1); }
  while (st.length) { const i = st.pop(), a = d[i * 4 + 3], q = a < 9 ? 0 : far(i); if (q > T * 1.9) continue; if (q > T) { d[i * 4 + 3] = Math.min(a, Math.round(255 * (q / T - 1) / .9)); continue; } d[i * 4 + 3] = 0; const x = i % w, y = (i - x) / w; if (x) push(i - 1); if (x < w - 1) push(i + 1); if (y) push(i - w); if (y < hh - 1) push(i + w); }
  g.putImageData(im, 0, 0); return c;
}
/** 剪掉四周全透明的地方 */
export function trim(c, pad = 4) { const g = c.getContext('2d', { willReadFrequently: true }), d = g.getImageData(0, 0, c.width, c.height).data; let x0 = c.width, y0 = c.height, x1 = -1, y1 = -1; for (let y = 0; y < c.height; y++) for (let x = 0; x < c.width; x++) if (d[(y * c.width + x) * 4 + 3] > 12) { if (x < x0) x0 = x; if (x > x1) x1 = x; if (y < y0) y0 = y; if (y > y1) y1 = y; } if (x1 < 0) return c; x0 = Math.max(0, x0 - pad); y0 = Math.max(0, y0 - pad); x1 = Math.min(c.width - 1, x1 + pad); y1 = Math.min(c.height - 1, y1 + pad); const o = document.createElement('canvas'); o.width = x1 - x0 + 1; o.height = y1 - y0 + 1; o.getContext('2d').drawImage(c, -x0, -y0); return o; }

export function editSticker(stage, { url, name = '' }) {
  const v = stage.push((v) => {
    let im = null, base = null, tool = 'crop', crop = { x: 0, y: 0, w: 1, h: 1 }, tol = 0, word = { t: '', at: 'bottom', c: 0 }, nm = name; const cv = h('canvas'), wrap = h('div.se-w'), box = h('div.se-box', ['nw', 'ne', 'sw', 'se'].map((k) => h('i', { class: k, data: { k } })));
    v.title('修圖'); v.el.classList.add('se');
    const cut = () => { const c = document.createElement('canvas'), W = base.width, H = base.height; c.width = Math.max(8, Math.round(W * crop.w)); c.height = Math.max(8, Math.round(H * crop.h)); c.getContext('2d').drawImage(base, -W * crop.x, -H * crop.y); return c; };
    const say = (c) => { if (!word.t.trim()) return c; const g = c.getContext('2d'); let s = Math.round(c.width * .2); const f = (n) => `700 ${n}px "Noto Sans TC", "PingFang TC", sans-serif`; g.font = f(s); while (s > 12 && g.measureText(word.t).width > c.width * .92) { s -= 2; g.font = f(s); } g.textAlign = 'center'; g.textBaseline = word.at === 'top' ? 'top' : 'bottom'; g.lineJoin = 'round'; g.lineWidth = s * .24; const ink = INK[word.c]; g.strokeStyle = word.c === 0 ? '#22304A' : '#FFFFFF'; g.fillStyle = ink; const y = word.at === 'top' ? c.height * .03 + s * .06 : c.height * .97; g.strokeText(word.t, c.width / 2, y); g.fillText(word.t, c.width / 2, y); return c; };
    const paint = () => { if (!im) return; const show = tool === 'crop' ? base : say(cut()); cv.width = show.width; cv.height = show.height; cv.getContext('2d').drawImage(show, 0, 0); box.hidden = tool !== 'crop'; for (const [k, x] of [['left', crop.x], ['top', crop.y], ['width', crop.w], ['height', crop.h]]) box.style[k] = x * 100 + '%'; };
    const redo = () => { const c = document.createElement('canvas'), k = Math.min(1, 480 / Math.max(im.naturalWidth, im.naturalHeight)); c.width = Math.max(1, Math.round(im.naturalWidth * k)); c.height = Math.max(1, Math.round(im.naturalHeight * k)); const g = c.getContext('2d'); g.imageSmoothingQuality = 'high'; g.drawImage(im, 0, 0, c.width, c.height); base = clearEdge(c, tol); paint(); };
    let grab = null; const pt = (e) => { const r = cv.getBoundingClientRect(); return [(e.clientX - r.left) / r.width, (e.clientY - r.top) / r.height]; };
    box.addEventListener('pointerdown', (e) => { e.preventDefault(); grab = { k: e.target.dataset?.k || 'move', p: pt(e), c: { ...crop } }; box.setPointerCapture(e.pointerId); });
    box.addEventListener('pointermove', (e) => { if (!grab) return; const [x, y] = pt(e), dx = x - grab.p[0], dy = y - grab.p[1], c = grab.c, L = .12, cl = (n, a, b) => Math.max(a, Math.min(b, n)); if (grab.k === 'move') { crop.x = cl(c.x + dx, 0, 1 - c.w); crop.y = cl(c.y + dy, 0, 1 - c.h); } else { let x0 = c.x, y0 = c.y, x1 = c.x + c.w, y1 = c.y + c.h; if (grab.k.includes('w')) x0 = cl(x0 + dx, 0, x1 - L); else x1 = cl(x1 + dx, x0 + L, 1); if (grab.k.includes('n')) y0 = cl(y0 + dy, 0, y1 - L); else y1 = cl(y1 + dy, y0 + L, 1); crop = { x: x0, y: y0, w: x1 - x0, h: y1 - y0 }; } paint(); });
    for (const n of ['pointerup', 'pointercancel']) box.addEventListener(n, () => { grab = null; });
    wrap.append(h('div.se-f', cv, box)); v.head.after(wrap);
    const el = new Image(); el.onload = () => { im = el; redo(); }; el.onerror = () => { stage.toast('這張圖打不開'); v.close(); }; el.src = url;
    v.foot(btn('用這張', stage.run(async () => { if (!im) return; const out = await pack(trim(say(cut()))); v.close({ ...out, url: URL.createObjectURL(out.blob), name: nm.trim() }); }), { kind: 'main' }));
    v.draw(() => h('div.se-p', segmented([['crop', '裁切'], ['clear', '去背景'], ['word', '加字'], ['name', '名字']], tool, (k) => { tool = k; if (k === 'clear' && !v.tried) { v.tried = 1; if (!tol) { tol = 18; redo(); } } paint(); v.redraw(); }, { name: 'se-tool', key: 'seg', label: '工具' }),
      tool === 'crop' ? h('div.se-one', { key: 'c' }, h('p', '拖四個角'), btn('整張', () => { crop = { x: 0, y: 0, w: 1, h: 1 }; paint(); }, { small: true }))
        : tool === 'clear' ? h('div.se-rg', { key: 't' }, h('span', '原樣'), range(tol, (n, end) => { tol = n; if (end || !v.hot) { v.hot = setTimeout(() => { v.hot = 0; redo(); }, end ? 0 : 60); } }, { max: 60, label: '去背景的範圍' }), h('span', '多一點'))
          : tool === 'word' ? h('div.se-wd', { key: 'w' }, input({ value: word.t, max: 12, placeholder: '寫幾個字', label: '字', oninput: (t) => { word.t = t; paint(); } }), h('div.se-ln', h('div.se-ink', { role: 'radiogroup', 'aria-label': '字的顏色' }, INK.map((c, i) => h('button', { key: c, role: 'radio', 'aria-checked': word.c === i, 'aria-label': '顏色 ' + (i + 1), style: { '--c': c }, onclick: () => { word.c = i; paint(); v.redraw(); } }))), btn(word.at === 'top' ? '放上面' : '放下面', () => { word.at = word.at === 'top' ? 'bottom' : 'top'; paint(); v.redraw(); }, { small: true })))
            : h('div', { key: 'n' }, input({ value: nm, max: 20, placeholder: '例如：收到', label: '表情的名字', oninput: (t) => { nm = t; } }))));
    v.onHide(() => {});
  });
  return v.done;
}

