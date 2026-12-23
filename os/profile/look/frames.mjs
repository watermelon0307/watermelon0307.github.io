// 頭像框：工作室（os/frame-*.js）裡的一組設定 → 一張 60 KB 以內的靜態圖，朋友的手機不用載整個引擎也看得到。
// 存進裝扮的樣子 { m:圖, n:名字, k:圖的寬是頭像的千分之幾, c:[一兩個代表色], s:開口不是圓的時候的輪廓 }。
import { h } from '../../social/dom.mjs';
import { face, nameOf, okImg } from '../../social/kit.mjs';
import { mediaURL, putMedia } from '../../social/media.mjs';
import { fit } from './png8.mjs';

let eng = null;
const script = (name) => new Promise((ok, no) => { const s = h('script', { src: new URL('../../' + name + '.js', import.meta.url).href }); s.onload = ok; s.onerror = () => { s.remove(); no(Object.assign(new Error('頭像框沒有載入，檢查網路再試一次'), { code: 'NET' })); }; document.head.append(s); });
/** 工作室的畫框引擎（約 200 KB），用到才載 */
export const engine = () => (eng ||= (async () => { if (!window.FrameKit?.seriesData) for (const f of ['frame-core', 'frame-art', 'frame-lib', 'frame-pack']) await script(f); return window.FrameKit; })().catch((e) => { eng = null; throw e; }));
const canvas = (px) => { const c = document.createElement('canvas'); c.width = c.height = px; return c; };

/** 畫一張只有框的圖：後景（光暈、翅膀）挖掉頭像那一塊，才不會蓋在臉上 */
async function shot(FK, cfg, px, at) {
  const P = await FK.prepare(cfg, px, { frameOnly: true, cache: new Map() }), all = P.cfg.layers, back = canvas(px), front = canvas(px), draw = (c, on) => { P.cfg.layers = { ...all, ...on }; FK.draw(c.getContext('2d'), P, at ?? P.cfg.anim.L * .3, { still: true, auto: true, now: 0 }); };
  draw(back, { avatar: false, frame: false, orn: false, hl: false, front: false, text: false }); const g = back.getContext('2d'), k = px / 512; g.globalCompositeOperation = 'destination-out'; g.setTransform(k, 0, 0, k, px / 2, px / 2); g.fill(P.avPath);
  draw(front, { avatar: false, glow: false, back: false }); const f = front.getContext('2d'); f.globalCompositeOperation = 'destination-over'; f.drawImage(back, 0, 0); P.cfg.layers = all; return { P, c: front };
}
/** 透明的邊有多寬：回傳從中心往外要留多少（0–1） */
function reach(c) { const n = c.width, px = c.getContext('2d').getImageData(0, 0, n, n).data; let far = 0; for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (px[(y * n + x) * 4 + 3] > 10) far = Math.max(far, Math.abs(x + .5 - n / 2), Math.abs(y + .5 - n / 2)); return Math.min(1, (far + 1.5) / (n / 2)); }
/** 工作室的設定 → { blob, k, c, s, n } */
export async function render(cfg) {
  const FK = await engine(), probe = await shot(FK, cfg, 192), { shape } = probe.P.cfg, D = 2 * (shape.R - shape.w * .5), part = reach(probe.c), ol = probe.P.ol, line = ol.inner || ol.pts, rs = line.map(([x, y]) => Math.hypot(x, y) / shape.R), round = Math.min(...rs) > .9 && Math.max(...rs) < 1.06;
  const blob = await fit(async (side) => { const { c } = await shot(FK, cfg, Math.round(side / part)), out = canvas(side), off = (c.width - side) / 2; out.getContext('2d').drawImage(c, -off, -off); return out; }, 60000, [[288, 256], [256, 224], [224, 192], [192, 160], [160, 96], [128, 64]]);
  const pal = probe.P.cfg.pal, hex = [pal.a, pal.b].map((c) => FK.color.rgbHex(...FK.color.hexRGB(c)).toLowerCase());
  return { blob, k: Math.min(2600, Math.max(1000, Math.round(512 * part / D * 1000))), c: hex, n: String(probe.P.cfg.name || '').replace(/[・·]/g, ' ').trim().slice(0, 24), ...(round ? {} : { s: FK.geo.resample(line, 84).flatMap(([x, y]) => [Math.round(x / D * 1000), Math.round(y / D * 1000)]) }) };
}
/** 上傳，得到可以存進裝扮的一份 */
export async function upload(made) { const m = await putMedia(made.blob, { name: '頭像框' }); return { m, n: made.n, k: made.k, c: made.c, ...(made.s ? { s: made.s } : {}) }; }

// ---------- 戴上去 ----------
const polygon = (s, k) => { const pts = []; for (let i = 0; i < s.length; i += 2) pts.push((50 + s[i] / k * 100).toFixed(2) + '% ' + (50 + s[i + 1] / k * 100).toFixed(2) + '%'); return 'polygon(' + pts.join(',') + ')'; };
/** 疊在頭像上的那一層，父層要是 position: relative、overflow: visible。小於 30 px 只畫一圈代表色，細節反正看不見。
    photo／letter：開口不是圓的時候，要照輪廓重畫一次頭像。src 是還沒上傳時的預覽圖 */
export function worn(frame, size, { photo, letter, src, id } = {}) {
  const mark = { key: 'w' + (frame.m || src || ''), 'data-w': id, 'data-s': size };
  if (size < 30) return h('i.lo-w.ring', { ...mark, style: { '--c1': frame.c?.[0] || '#9fb0c4', '--c2': frame.c?.[1] || frame.c?.[0] || '#dfe6ee' } });
  const img = h('img', { alt: '' }), k = frame.k || 1500; if (src) img.src = src; else mediaURL(frame.m).then((u) => { img.src = u; }, () => {});
  return h('i.lo-w', { ...mark, style: { '--k': k / 1000 } }, frame.s && h('i.cut', { style: { clipPath: polygon(frame.s, k) } }, okImg(photo) ? h('img', { alt: '', src: photo, style: spread(frame.s, k) }) : h('b', letter)), h('span', img));
}
const spread = (s, k) => { let x0 = 0, x1 = 0, y0 = 0, y1 = 0; for (let i = 0; i < s.length; i += 2) { x0 = Math.min(x0, s[i]); x1 = Math.max(x1, s[i]); y0 = Math.min(y0, s[i + 1]); y1 = Math.max(y1, s[i + 1]); } const w = Math.max(x1 - x0, y1 - y0) / k * 100, x = (x0 + x1) / 2 / k * 100, y = (y0 + y1) / 2 / k * 100; return { width: w + '%', height: w + '%', left: 50 + x - w / 2 + '%', top: 50 + y - w / 2 + '%' }; };
export const wornBy = (who, frame, size, o) => worn(frame, size, { id: who.id, photo: who.avatar, letter: face(nameOf(who)), ...o });
