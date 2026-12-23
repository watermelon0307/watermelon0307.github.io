// 把一張投影片畫到畫面上：編輯區、縮圖、播放都用它。只換有變的那幾塊，打字和拖拉時圖才不會閃。
import { html, signal, useRef, useLayoutEffect, useEffect, useState } from '../../core/lib.mjs';
import { cx, loadCSS } from '../../core/ui.mjs';
import { blobs } from '../../core/blobs.mjs';
import { ensureFont } from '../../core/fonts.mjs';
import { isSafeSrc } from '../../fmt/chars.mjs';
import { sceneOf } from './scene.mjs';
import { paint, fontsIn } from './paint.mjs';
import { chartNow, chartsReady } from './chart.mjs';
import { ratioOf } from './model.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const urls = new Map(), urlsReady = signal(0);
/** 圖片代號 → 現在能用的網址；還沒好先給空的，好了會自己重畫 */
export function urlNow(src) {
  if (!src) return ''; if (!String(src).startsWith('blob_')) return isSafeSrc(src) ? src : '';
  if (!urls.has(src)) { urls.set(src, ''); blobs.url(src).then((u) => { urls.set(src, u || ''); if (u) urlsReady.value++; else urls.delete(src); }); } return urls.get(src);
}
/** 圖或圖表準備好就會變；讀它的元件會重畫 */
export const drawStamp = () => urlsReady.value + chartsReady.value;
blobs.on((ids) => { for (const id of ids) urls.delete(id); });

const box = document.createElement('template');
/** 比對新舊兩份，一樣的節點留著 */
export function patch(root, scene, opts = {}) {
  const old = root._parts || new Map(), next = new Map(), list = [...(scene.grid ? [{ id: '~grid', html: paint({ ...scene, els: [] }) }] : []), ...scene.els.filter((e) => !opts.hide || e.path !== opts.hide).map((e) => ({ id: e.id, html: paint({ ...scene, grid: null, els: [e] }, { url: urlNow, chart: chartNow, ...opts }) }))];
  let at = 0;
  for (const p of list) {
    if (!p.html) continue; const was = old.get(p.id); let node = was?.html === p.html ? was.node : null;
    if (!node) { box.innerHTML = p.html; node = box.content.firstElementChild; } next.set(p.id, { html: p.html, node });
    if (root.children[at] !== node) root.insertBefore(node, root.children[at] || null); at++;
  }
  while (root.children.length > at) root.lastElementChild.remove(); root._parts = next; root.style.background = scene.bg;
  for (const f of fontsIn(scene)) ensureFont(f);
}
/** k：縮放。edit：顯示提示字　hide：正在改的那一格先不要畫 */
export function Page({ deck, i, k = 1, edit = false, links = false, hide, cls, inner }) {
  const own = useRef(), ref = inner || own, scene = sceneOf(deck, i), stamp = drawStamp();
  useLayoutEffect(() => { if (scene) patch(ref.current, scene, { edit, links, hide }); }, [scene, edit, links, hide, stamp]);
  if (!scene) return null;
  return html`<div class=${cx('sl-page', cls)} style=${{ width: scene.W * k + 'px', height: scene.H * k + 'px' }}><div class="sl-paper" ref=${ref} style=${{ width: scene.W + 'px', height: scene.H + 'px', transform: `scale(${k})` }} /></div>`;
}

// 縮圖：捲到附近才畫，一百多張也不卡
let watcher; const seen = new WeakMap();
function watch(el, fn) { watcher ||= new IntersectionObserver((list) => { for (const e of list) if (e.isIntersecting) { seen.get(e.target)?.(); watcher.unobserve(e.target); } }, { rootMargin: '400px' }); seen.set(el, fn); watcher.observe(el); return () => watcher.unobserve(el); }
/** w：寬度（px）；不給就填滿外框 */
export function Thumb({ deck, i, w, cls, fill = !w }) {
  const ref = useRef(), [near, set] = useState(false), [size, setSize] = useState(w || 0), scene = near ? sceneOf(deck, i) : null, R = scene || { W: 16, H: 9 };
  useEffect(() => watch(ref.current, () => set(true)), []);
  useLayoutEffect(() => { if (!fill) return; const el = ref.current, ro = new ResizeObserver(() => { const x = el.clientWidth; if (x) setSize(x); }); ro.observe(el); return () => ro.disconnect(); }, [fill]);
  const width = w || size, ratio = deckRatio(deck);
  return html`<div class=${cx('sl-thumb', cls)} ref=${ref} style=${{ ...(w ? { width: w + 'px' } : {}), aspectRatio: ratio }} aria-hidden="true">${scene && width > 0 && html`<${Page} deck=${deck} i=${i} k=${width / R.W} />`}</div>`;
}
export const deckRatio = (deck) => { const r = ratioOf(deck.ratio); return `${r.w} / ${r.h}`; };
