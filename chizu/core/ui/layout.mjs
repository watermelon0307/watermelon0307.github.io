// 版面元件。模組的畫面都包在 <Page> 裡；要左清單右內容就用 <Duo>。
// 版面依「這一格」的寬度變化（不是整個螢幕）：CSS 用 @container pane (max-width: 640px)，JS 用 usePane().size
import { html, signal, useRef, useState, useEffect, useLayoutEffect } from '../lib.mjs';
import { cx } from './hooks.mjs';
import { Icon, IconBtn } from './base.mjs';
import { menu } from './overlay.mjs';
import { usePane } from '../router.mjs';
import { settings } from '../settings.mjs';

// 每一頁標題列最右邊都有的東西（外殼放「問芝芝」）
export const headEnd = signal(null);
// 沒有上一頁的畫面，標題列最左邊放的東西（在餘溫裡打開時放「回餘溫」）
export const headStart = signal(null);
// title 大標；note 標題旁的小字；sub 一行說明；actions 右上按鈕；tabs 標題下的分頁列；back 顯示返回（函式或 true）；more 三點選單項目
export function Page({ title, note, sub, icon, actions, more, tabs, back, foot, wide, flush, class: c, children, headless, scrollRef, onScroll }) {
  const pane = usePane(), r = useRef(), sr = scrollRef || r, [stuck, set] = useState(false);
  return html`<div class=${cx('cz-page', wide && 'is-wide', flush && 'is-flush', foot && 'has-foot', c)}>
    ${!headless && html`<header class=${cx('cz-ph', stuck && 'is-stuck')}>${back && html`<${IconBtn} n="caret-left" label="返回" class="cz-ph-back" onClick=${typeof back === 'function' ? back : pane.back} />`}${!back && headStart.value && html`<${headStart.value} />`}<div class="cz-ph-t">${typeof title === 'string' ? html`<h1>${icon && html`<${Icon} n=${icon} />`}${title}</h1>` : title}${note && html`<span class="cz-side">${note}</span>`}${sub && html`<p>${sub}</p>`}</div><div class="cz-ph-a">${actions}${more && html`<${IconBtn} n="dots-three" label="更多" onClick=${(e) => menu(e.currentTarget, typeof more === 'function' ? more() : more)} />`}${headEnd.value && html`<${headEnd.value} />`}</div></header>`}
    ${tabs && html`<div class="cz-ph-tabs">${tabs}</div>`}
    <div class="cz-pb" ref=${sr} onScroll=${(e) => { const s = e.currentTarget.scrollTop > 6; if (s !== stuck) set(s); onScroll?.(e); }}>${children}</div>
    ${foot && html`<footer class="cz-pf">${foot}</footer>`}
  </div>`;
}
// 左清單＋右內容。窄的時候只顯示一邊：open=true 顯示右邊（右邊自己要放返回鈕）。solo：寬的時候也只留右邊（收起清單），右邊不會重新載入
export function Duo({ list, detail, open, solo, id = 'duo', min = 240, width = 320, max = 520, class: c }) {
  const pane = usePane(), narrow = pane.size === 'narrow', [w, setW] = useState(settings.peek('duo.' + id, width)), g = useRef(null);
  if (narrow) return html`<div class=${cx('cz-duo is-one', c)}>${open ? html`<div class="cz-duo-d" key="d">${detail}</div>` : html`<div class="cz-duo-l" key="l">${list}</div>`}</div>`;
  const move = (e) => { if (g.current == null) return; setW(Math.max(min, Math.min(max, g.current.w + e.clientX - g.current.x))); };
  if (solo) return html`<div class=${cx('cz-duo is-one', c)}><div class="cz-duo-d" key="d">${detail}</div></div>`;
  return html`<div class=${cx('cz-duo', c)} style=${{ '--dw': w + 'px' }}><div class="cz-duo-l" key="l">${list}</div><div class="cz-duo-s" key="s" role="separator" aria-orientation="vertical" aria-label="調整寬度" tabindex="0" onKeyDown=${(e) => { const d = { ArrowLeft: -16, ArrowRight: 16 }[e.key]; if (d) { const v = Math.max(min, Math.min(max, w + d)); setW(v); settings.set('duo.' + id, v); } }} onPointerDown=${(e) => { g.current = { x: e.clientX, w }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove=${move} onPointerUp=${() => { if (g.current) settings.set('duo.' + id, w); g.current = null; }} onDblClick=${() => { setW(width); settings.set('duo.' + id, width); }} /><div class="cz-duo-d" key="d">${detail}</div></div>`;
}
// 工具列：放不下時多的自動收進「更多」選單。items：{ icon, label, run, on, key } 或 '|'
export function Tools({ items, class: c, label = '工具列' }) {
  const r = useRef(), [n, set] = useState(items.length);
  useLayoutEffect(() => { const el = r.current; if (!el) return; const calc = () => { const w = el.clientWidth, bs = [...el.querySelectorAll('[data-i]')]; let used = 44, k = 0; el.classList.add('is-measure'); for (const b of bs) { used += b.offsetWidth + 2; if (used > w + (k === bs.length - 1 ? 44 : 0)) break; k++; } el.classList.remove('is-measure'); set(k); }; calc(); const ro = new ResizeObserver(calc); ro.observe(el); return () => ro.disconnect(); }, [items.length]);
  const cell = (it, i) => (it === '|' ? html`<hr key=${i} data-i=${i} class=${i >= n ? 'is-off' : ''} />` : it.node ? html`<span key=${i} data-i=${i} class=${i >= n ? 'is-off' : ''}>${it.node}</span>` : html`<button type="button" key=${i} data-i=${i} class=${cx('cz-ib', it.on && 'is-on', i >= n && 'is-off')} aria-label=${it.label} title=${it.label} aria-pressed=${it.on === undefined ? undefined : !!it.on} disabled=${it.disabled} onMouseDown=${(e) => e.preventDefault()} onClick=${it.run}><${Icon} n=${it.icon} />${it.text && html`<span>${it.text}</span>`}</button>`);
  return html`<div class=${cx('cz-tools', c)} role="toolbar" aria-label=${label} ref=${r}>${items.map(cell)}${n < items.length && html`<${IconBtn} n="dots-three" label="更多工具" onMouseDown=${(e) => e.preventDefault()} onClick=${(e) => menu(e.currentTarget, items.slice(n).filter((x) => x !== '|' && !x.node).map((x) => ({ label: x.label, icon: x.icon, run: x.run, checked: x.on, disabled: x.disabled })))} />`}</div>`;
}
// 捲到底自動多載入一批
export function useMore(total, step = 60) { const [n, set] = useState(step), r = useRef(); useEffect(() => { const el = r.current; if (!el || n >= total) return; const io = new IntersectionObserver((e) => { if (e.some((x) => x.isIntersecting)) set((k) => k + step); }, { rootMargin: '600px' }); io.observe(el); return () => io.disconnect(); }, [n, total]); return [Math.min(n, total), html`<i ref=${r} class="cz-more-mark" />`]; }
