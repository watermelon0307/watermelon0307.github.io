// 浮在最上面的小窗：畫圖時參考圖一直看得到。只有瀏覽器真的做得到才給這個選項。
// 小窗是另一個視窗，主視窗被蓋住時它的動畫時鐘會停，所以這裡的平移縮放直接改樣式，不靠畫布引擎。
import { html, render, useRef, useState, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { Icon, toast, cx } from '../../core/ui.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { unionBoxes, aabb, overlaps } from '../../canvas/geom.mjs';
import { blobs } from '../../core/blobs.mjs';
import { thumbOf } from '../sticky/paper.mjs';
import { DARK } from './session.mjs';
import { Shot } from './shot.mjs';

const pip = () => globalThis.documentPictureInPicture;
export const canFloat = () => !!pip();

/** 沒指定就是現在看得到的這一塊 */
function choose(s, ids) {
  if (ids?.length) return s.pictures.filter((n) => ids.includes(n.id));
  const f = s.surface, r = f.el.getBoundingClientRect(), a = f.toWorld(0, 0), b = f.toWorld(r.width, r.height), view = { x: a.x, y: a.y, w: b.x - a.x, h: b.y - a.y };
  const seen = s.pictures.filter((n) => overlaps(aabb(n), view));
  return seen.length ? seen : s.pictures;
}
export async function floatPictures(s, ids) {
  const list = choose(s, ids).sort((a, b) => (a.z || 0) - (b.z || 0)), box = unionBoxes(list), k = Math.min(520 / box.w, 460 / box.h);
  let w;
  try { w = await pip().requestWindow({ width: Math.round(Math.max(260, box.w * k)), height: Math.round(Math.max(220, box.h * k)) }); } catch (e) { console.warn(e); toast('小窗開不起來。先點一下頁面，再試一次。', { tone: 'warn' }); return; }
  const d = w.document, from = document.documentElement;
  for (const a of from.attributes) d.documentElement.setAttribute(a.name, a.value);
  d.title = s.obj ? titleOf(s.obj) : '參考板';
  for (const l of document.querySelectorAll('link[rel="stylesheet"], style')) { const c = l.cloneNode(true); if (l.href) c.href = l.href; d.head.append(c); }
  const host = d.createElement('div');
  host.className = 'rb-float'; host.style.background = s.back;
  Object.entries(DARK).forEach(([key, v]) => host.style.setProperty(key, v));
  d.body.append(host);
  render(html`<${Viewer} win=${w} list=${list} box=${box} start=${!!s.obj?.gray} />`, host);
  w.addEventListener('pagehide', () => render(null, host), { once: true });
  if (!settings.peek('board.floated')) { settings.set('board.floated', true); toast('小窗會一直在最上面。瀏覽器不讓網頁把它調成半透明。', { icon: 'picture-in-picture-2', ms: 7000 }); }
}

const Picture = ({ n, big }) => {
  const [src, set] = useState(null);
  useEffect(() => { (big ? blobs.url(n.data.blobId) : thumbOf(n.data.blobId, 960)).then(set, () => {}); }, []);
  return html`<div class="rb-float-n" style=${{ left: n.x + n.w / 2 + 'px', top: n.y + n.h / 2 + 'px', transform: `translate(-50%, -50%) rotate(${n.rot || 0}deg)` }}>${src && html`<${Shot} n=${{ ...n, rot: 0 }} w=${n.w} h=${n.h} src=${src} />`}</div>`;
};
function Viewer({ win, list, box, start }) {
  const root = useRef(), world = useRef(), view = useRef({ x: 0, y: 0, k: 1 }), hold = useRef(null), [gray, setGray] = useState(start), [mirror, setMirror] = useState(false);
  const put = (v) => { view.current = v; world.current.style.transform = `translate(${v.x}px, ${v.y}px) scale(${v.k})`; };
  const fit = () => { const w = root.current.clientWidth, h = root.current.clientHeight, k = Math.min(w / box.w, h / box.h); put({ k, x: w / 2 - (box.x + box.w / 2) * k, y: h / 2 - (box.y + box.h / 2) * k }); };
  useLayoutEffect(() => { fit(); win.addEventListener('resize', fit); return () => win.removeEventListener('resize', fit); }, []);
  const wheel = (e) => { e.preventDefault(); const r = root.current.getBoundingClientRect(), v = view.current, k = Math.max(0.01, Math.min(40, v.k * Math.exp(-e.deltaY * (e.deltaMode ? 0.05 : 0.0016)))), x = (mirror ? r.right - e.clientX : e.clientX - r.left), y = e.clientY - r.top; put({ k, x: x - ((x - v.x) * k) / v.k, y: y - ((y - v.y) * k) / v.k }); };
  const down = (e) => { if (e.target.closest('button')) return; hold.current = { x: e.clientX, y: e.clientY, v: view.current }; root.current.setPointerCapture(e.pointerId); };
  const move = (e) => { const h = hold.current; if (h) put({ ...h.v, x: h.v.x + (e.clientX - h.x) * (mirror ? -1 : 1), y: h.v.y + e.clientY - h.y }); };
  const key = (label, icon, on, run) => html`<button type="button" class=${cx(on && 'is-on')} aria-label=${label} title=${label} onClick=${run}><${Icon} n=${icon} size=${18} /></button>`;
  return html`<div class="rb-float-v" ref=${root} onWheel=${wheel} onPointerDown=${down} onPointerMove=${move} onPointerUp=${() => { hold.current = null; }} onDblClick=${fit}>
    <div class="rb-float-m" style=${{ transform: mirror ? 'scaleX(-1)' : '', filter: gray ? 'grayscale(1)' : '' }}><div class="rb-float-w" ref=${world}>${list.map((n) => html`<${Picture} key=${n.id} n=${n} big=${list.length < 7} />`)}</div></div>
    <div class="rb-float-b">${key('看全部', 'maximize', false, fit)}${key('左右翻轉', 'flip-horizontal-2', mirror, () => setMirror(!mirror))}${key('黑白', 'contrast', gray, () => setGray(!gray))}</div>
  </div>`;
}
