// 可以翻的本子：票根簿和郵票冊。手指往左拖就把這一頁掀起來，放開翻過去；按鈕和左右鍵也能翻。
import { h } from '../../social/kit.mjs';
import { render } from './board.mjs';

const still = () => matchMedia('(prefers-reduced-motion: reduce)').matches || document.documentElement.classList.contains('wk-lite');
/** o：{ K, ids, at 第幾頁, read(id) → body, onturn(i), ontap(e, id) } → { el, go(±1), at(), fresh(id) } */
export function album(o) {
  const { K } = o, n = o.ids.length; let i = Math.min(n - 1, Math.max(0, o.at || 0)), busy = false, act = null; const leaves = new Map();
  const el = h('div.dg-album', { tabindex: '0', role: 'group', 'aria-label': K.name + '，左右鍵翻頁' });
  const leaf = (k) => {
    if (k < 0 || k >= n) return null; let x = leaves.get(k); if (x) return x; const box = h('div.dg-leaf', h('i')); x = { el: box, k }; leaves.set(k, x); el.append(box);
    (async () => { try { const body = await o.read(o.ids[k]), w = el.clientWidth || 390, d = Math.min(3, window.devicePixelRatio || 1) * (document.documentElement.classList.contains('wos-wide') ? 1.35 : 1), c = await render(K, body, Math.min(2.4, w * d / K.W)); if (leaves.get(k) !== x) return; c.setAttribute('role', 'img'); c.setAttribute('aria-label', `第 ${k + 1} 頁`); box.prepend(c); box.classList.add('ok'); } catch (e) { if (leaves.get(k) !== x) return; box.prepend(h('p.dg-lost', e.code === 'NET' ? '連上網路再看這一頁' : '這一頁打不開')); } })(); return x;
  };
  const turn = (x, t, move) => { x.el.style.transition = move ? 'transform .36s cubic-bezier(.4,.05,.3,1), opacity .36s' : 'none'; x.el.style.transform = t ? `rotateY(${-96 * t}deg)` : ''; x.el.style.opacity = t > .96 ? '0' : '1'; x.el.lastElementChild.style.opacity = String(Math.min(.5, t * .55)); };
  /** 疊起來：前一頁（掀過去的）、這一頁、下一頁 */
  const lay = () => { for (const [k, x] of leaves) if (Math.abs(k - i) > 1) { x.el.remove(); leaves.delete(k); } for (const k of [i + 1, i, i - 1]) { const x = leaf(k); if (!x) continue; x.el.style.zIndex = String(3 - (k - i)); turn(x, k < i ? 1 : 0); x.el.toggleAttribute('inert', k !== i); x.el.setAttribute('aria-hidden', String(k !== i)); } };
  const go = (d) => { const to = i + d; if (busy || to < 0 || to >= n) return false; const x = leaf(d > 0 ? i : i - 1); if (still()) { i = to; lay(); o.onturn?.(i); return true; } busy = true; turn(x, d > 0 ? 1 : 0, true); setTimeout(() => { busy = false; i = to; lay(); o.onturn?.(i); }, 370); return true; };
  el.addEventListener('keydown', (e) => { if (e.key === 'ArrowRight' && go(1)) e.preventDefault(); if (e.key === 'ArrowLeft' && go(-1)) e.preventDefault(); });
  el.addEventListener('pointerdown', (e) => { if (busy || e.button) return; act = { id: e.pointerId, x: e.clientX, y: e.clientY, t: performance.now(), on: 0 }; });
  el.addEventListener('pointermove', (e) => {
    if (act?.id !== e.pointerId) return; const dx = e.clientX - act.x, dy = e.clientY - act.y; if (!act.on) { if (Math.hypot(dx, dy) < 9) return; if (Math.abs(dy) > Math.abs(dx) || (dx < 0 ? i >= n - 1 : i <= 0)) { act = null; return; } act.on = dx < 0 ? 1 : -1; try { el.setPointerCapture(e.pointerId); } catch { /* 已經放開了 */ } }
    const w = el.getBoundingClientRect().width || 1, t = act.on > 0 ? Math.max(0, Math.min(1, -dx / w * 1.15)) : 1 - Math.max(0, Math.min(1, dx / w * 1.15)); act.p = t; turn(leaves.get(act.on > 0 ? i : i - 1), t);
  });
  const up = (e) => { if (act?.id !== e.pointerId) return; const a = act; act = null; if (!a.on) { if (Math.hypot(e.clientX - a.x, e.clientY - a.y) < 9 && e.type === 'pointerup') o.ontap?.(e, o.ids[i]); return; } const far = a.on > 0 ? a.p : 1 - a.p, quick = performance.now() - a.t < 260 && far > .08; if (far > .3 || quick) { go(a.on); return; } turn(leaves.get(a.on > 0 ? i : i - 1), a.on > 0 ? 0 : 1, true); };
  el.addEventListener('pointerup', up); el.addEventListener('pointercancel', up);
  requestAnimationFrame(lay); return { el, go, at: () => i, leaf: () => leaves.get(i)?.el.querySelector('canvas'), fresh: (id) => { const k = o.ids.indexOf(id), x = leaves.get(k); if (x) { x.el.remove(); leaves.delete(k); lay(); } } };
}
