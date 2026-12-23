// 寫動態時的照片：排成發出去的樣子，按住可以拖著換順序。
//   const s = shots({ open(x), again(x), sort(新的順序) }); s.el 放進畫面；s.draw(照片們) 重畫；s.stop() 收掉
// 手指要按一下才拿得起來（不然會擋住捲動），滑鼠直接拖；鍵盤用左右鍵。拖的時候其他照片馬上讓位，看到的就是最後的樣子。
import { h, paint, pic, icon } from '../social/kit.mjs';
import { mediaURL } from '../social/media.mjs';
import { rows, fit, shape } from './entry.mjs';

const GAP = 4, still = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
/** 每一張放在哪裡。寬高用 cqw 算（外框是容器），平板、轉向都不用重算 */
function plan(list) {
  if (list.length === 1) { const s = fit(shape(list[0]), .7, 2.2); return { high: `min(${(100 / s).toFixed(2)}cqw, 300px)`, at: [{ left: '0px', top: '0px', width: `min(100cqw, ${Math.round(300 * s)}px)`, height: `min(${(100 / s).toFixed(2)}cqw, 300px)` }] }; }
  const at = []; let sum = 0; const lines = rows(list);
  lines.forEach((l, i) => {
    const r = list.slice(l.at, l.at + l.n).map((x) => fit(shape(x), .66, 1.9)), all = r.reduce((a, b) => a + b, 0), free = `(100cqw - ${(l.n - 1) * GAP}px)`, y = `calc(${(sum * 100).toFixed(3)}cqw + ${i * GAP}px)`; let left = 0;
    r.forEach((w, j) => { at.push({ left: `calc(${free} * ${(left / all).toFixed(5)} + ${j * GAP}px)`, top: y, width: `calc(${free} * ${(w / all).toFixed(5)})`, height: (l.high * 100).toFixed(3) + 'cqw' }); left += w; }); sum += l.high;
  });
  return { high: `calc(${(sum * 100).toFixed(3)}cqw + ${(lines.length - 1) * GAP}px)`, at };
}

export function shots({ open, again, sort }) {
  const box = h('div', { role: 'list', 'aria-label': '照片' }), el = h('div.mo-shots', { key: 'shots' }, box), ac = new AbortController(); let list = [], drag = null;
  const cell = (x) => [...box.children].find((n) => n.dataset.k === x.key), over = (x) => (x.bad ? h('button.bad', { key: 'bad', 'data-still': '', 'aria-label': '沒傳上去，再試一次', onclick: () => again(x) }, icon('refresh')) : x.up < 1 ? h('i.up', { key: 'up' }, h('i', { style: { transform: `scaleX(${x.up})` } })) : null);
  const draw = (next) => {
    if (drag?.on) return; list = next; const p = plan(list); box.style.height = p.high;
    paint(box, list.map((x, i) => h('div', { key: x.key, role: 'listitem', data: { k: x.key }, style: p.at[i] }, pic(x.src || (() => mediaURL(x.t || x.id)), { key: 'p', alt: '第 ' + (i + 1) + ' 張' + (x.alt ? '，' + x.alt : ''), onclick: () => open(x) }), over(x))));
  };
  /** 傳到一半只動那一條線 */
  const tick = (x) => { const bar = cell(x)?.querySelector('.up > i'); if (bar) bar.style.transform = `scaleX(${x.up})`; };

  // ---------- 拖 ----------
  const zoom = () => box.getBoundingClientRect().width / box.offsetWidth || 1;
  const lay = (next) => {   // 只換位置，不動節點：正在拖的那一張不會被拔掉重放
    const was = new Map(list.map((x) => [x, cell(x)?.getBoundingClientRect()])), p = plan(next), k = zoom(); list = next; box.style.height = p.high;
    next.forEach((x, i) => { const n = cell(x), a = was.get(x); if (!n) return; Object.assign(n.style, p.at[i]); if (!a || still() || n === drag?.el) return; const b = n.getBoundingClientRect(), dx = (a.left - b.left) / k, dy = (a.top - b.top) / k; if (dx || dy) n.animate([{ transform: `translate3d(${dx}px, ${dy}px, 0)` }, { transform: 'none' }], { duration: 220, easing: 'cubic-bezier(.2,.8,.2,1)' }); });
  };
  const lift = (d) => {
    const k = zoom(), a = d.el.getBoundingClientRect(), b = box.getBoundingClientRect(), img = d.el.querySelector('img'); d.on = true; d.last = null; d.lx = d.x; d.ly = d.y;
    d.ghost = h('div.ghost', { 'aria-hidden': 'true', style: { left: (a.left - b.left) / k + 'px', top: (a.top - b.top) / k + 'px', width: a.width / k + 'px', height: a.height / k + 'px' } }, img?.src && h('img', { src: img.src })); el.append(d.ghost); d.el.classList.add('hole'); box.classList.add('sorting'); navigator.vibrate?.(8);
  };
  const carry = (d, e) => {
    const k = zoom(); d.ghost.style.transform = `translate3d(${(e.clientX - d.x) / k}px, ${(e.clientY - d.y) / k}px, 0) scale(1.04)`;
    const hit = list.find((x) => { const r = cell(x).getBoundingClientRect(); return e.clientX > r.left && e.clientX < r.right && e.clientY > r.top && e.clientY < r.bottom; }), me = list.find((x) => x.key === d.el.dataset.k);
    if (!hit || hit === me) { d.last = null; return; } if (hit === d.last || Math.hypot(e.clientX - d.lx, e.clientY - d.ly) < 10) return;   // 讓位以後手指底下可能又是別張：真的移動了才再換，不會抖
    d.last = hit; d.lx = e.clientX; d.ly = e.clientY; const next = list.filter((x) => x !== me); next.splice(list.indexOf(hit), 0, me); lay(next);
  };
  const end = () => {
    const d = drag; drag = null; if (!d) return; clearTimeout(d.t); if (!d.on) return;
    const eat = (e) => { e.preventDefault(); e.stopPropagation(); }; d.el.addEventListener('click', eat, true); setTimeout(() => d.el.removeEventListener('click', eat, true), 60);   // 放手的那一下不算點
    const k = zoom(), a = d.ghost.getBoundingClientRect(), b = d.el.getBoundingClientRect(), off = () => d.ghost.remove(), now = getComputedStyle(d.ghost).transform; d.el.classList.remove('hole'); box.classList.remove('sorting'); sort(list); if (still()) { off(); return; }
    d.ghost.animate([{ transform: now }, { transform: `translate3d(${(b.left - a.left) / k}px, ${(b.top - a.top) / k}px, 0) ${now === 'none' ? '' : now}`, opacity: 0 }], { duration: 200, easing: 'cubic-bezier(.2,.8,.2,1)', fill: 'forwards' }).finished.then(off, off);
  };
  box.addEventListener('pointerdown', (e) => {
    const n = e.target.closest('[data-k]'); if (!n || e.button || e.target.closest('[data-still]') || list.length < 2 || drag) return;
    const d = drag = { el: n, id: e.pointerId, x: e.clientX, y: e.clientY }; if (e.pointerType !== 'mouse') d.t = setTimeout(() => { if (drag === d) lift(d); }, 240);
  });
  const on = (type, fn) => window.addEventListener(type, (e) => { if (drag?.id === e.pointerId) fn(e, drag); }, { signal: ac.signal });
  on('pointermove', (e, d) => { if (!d.on) { if (Math.hypot(e.clientX - d.x, e.clientY - d.y) < 8) return; if (e.pointerType !== 'mouse') { end(); return; } lift(d); } carry(d, e); }); on('pointerup', end); on('pointercancel', end);
  box.addEventListener('touchmove', (e) => { if (drag?.on) e.preventDefault(); }, { passive: false });
  box.addEventListener('contextmenu', (e) => { if (e.target.closest('[data-k]')) e.preventDefault(); });
  box.addEventListener('keydown', (e) => { const n = e.target.closest('[data-k]'), step = { ArrowLeft: -1, ArrowRight: 1 }[e.key], i = list.findIndex((x) => x.key === n?.dataset.k), j = i + step; if (!step || i < 0 || !list[j]) return; e.preventDefault(); const next = [...list]; next.splice(j, 0, next.splice(i, 1)[0]); lay(next); sort(next); });
  return { el, draw, tick, stop: () => { ac.abort(); clearTimeout(drag?.t); } };
}
