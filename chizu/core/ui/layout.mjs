// 版面元件。模組的畫面都包在 <Page> 裡；要左清單右內容就用 <Duo>。
// 版面依「這一格」的寬度變化（不是整個螢幕）：CSS 用 @container pane (max-width: 640px)，JS 用 usePane().size
import { html, signal, useRef, useState, useEffect, useLayoutEffect, createContext, useContext } from '../lib.mjs';
import { cx, usePress, isPhone, isTouch } from './hooks.mjs';
import { Icon, IconBtn } from './base.mjs';
import { menu, sheet } from './overlay.mjs';
import { useDrop } from './sort.mjs';
import { usePane } from '../router.mjs';
import { settings } from '../settings.mjs';
import { entry } from '../entries.mjs';

// 每一頁標題列最右邊都有的東西（外殼放「問芝芝」）
export const headEnd = signal(null);
export const headStart = signal(null);                                              // 標題最左邊：側邊欄收起來（手機、沉浸、小視窗）時，外殼放打開它的那一顆
const SubCtx = createContext(false);                                                // 並排的右邊那一格：左邊已經有選單，不再放一顆
const RailCtx = createContext(null);                                                // <Cols> 左邊那一欄現在的樣子，給標題旁邊的開關用
export const leave = signal(null);                                                  // 在餘溫裡打開時：收起芝芝，回到芝芝 AI
export const LeaveBtn = ({ label = '回餘溫' }) => html`<${IconBtn} n="caret-left" label=${label} class="cz-ph-back" onClick=${() => leave.value?.()} />`;
// 合併起來的功能在標題同一行切換，順序不變，正在看的那個放大。整個模組自己排標題的（對話、Flow）直接用這個
export function HubTabs({ at, children }) {
  const pane = usePane(), l = at ? at.hub.parts.map(([p, label]) => { const e = entry(p); return e && { ...e, label }; }).filter(Boolean) : [];
  return l.length < 2 ? children : html`<nav class="cz-hub" aria-label=${at.hub.name}>${l.map((e) => (e.id === at.part ? html`<span key="on" aria-current="page">${children}</span>` : html`<a key=${e.id} href=${e.href} title=${e.desc} onClick=${(ev) => { if (ev.metaKey || ev.ctrlKey) return; ev.preventDefault(); pane.go(e.href); }}>${e.label}</a>`))}</nav>`;
}
export const Start = () => (usePane().id === 'main' && headStart.value ? html`<${headStart.value} />` : null);
// title 大標；note 標題旁的小字；sub 一行說明；actions 右上按鈕；tabs 標題下的分頁列；back 顯示返回（函式或 true）；more 三點選單項目；end=false 不放「問芝芝」（右邊還有一格細節時，放在細節那邊）；hub=false 不把標題換成合併功能的切換
export function Page({ title, note, sub, icon, actions, more, tabs, back, foot, wide, flush, class: c, style, children, headless, start = true, end = true, hub = true, scrollRef, onScroll }) {
  const pane = usePane(), r = useRef(), sr = scrollRef || r, [stuck, set] = useState(false), rc = useContext(RailCtx), slim = pane.size === 'narrow', flip = rc && !slim && (rc.room ? rc.flip : rc.sheet), inner = useContext(SubCtx);
  return html`<div class=${cx('cz-page', wide && 'is-wide', flush && 'is-flush', foot && 'has-foot', c)} style=${style}>
    ${!headless && html`<header class=${cx('cz-ph', stuck && 'is-stuck')}>${start && !back && !inner && html`<${Start} />`}${flip && html`<${IconBtn} n=${rc.icon} label=${rc.on ? '收合側欄' : '展開側欄'} class="cz-ph-side" aria-expanded=${rc.on} onClick=${flip} />`}${back && html`<${IconBtn} n="caret-left" label="返回" class="cz-ph-back" onClick=${typeof back === 'function' ? back : pane.back} />`}<div class="cz-ph-t">${typeof title === 'string' ? html`<${HubTabs} at=${hub && !back && title && pane.hub}><h1>${icon && html`<${Icon} n=${icon} />`}${title}</h1></${HubTabs}>` : title}${note && html`<span class="cz-side">${note}</span>`}${sub && !slim && html`<p>${sub}</p>`}</div><div class="cz-ph-a">${actions}${more && html`<${IconBtn} n="dots-three" label="更多" onClick=${(e) => menu(e.currentTarget, typeof more === 'function' ? more() : more)} />`}${end && headEnd.value && html`<${headEnd.value} />`}</div>${sub && slim && html`<p class="cz-ph-s">${sub}</p>`}</header>`}
    ${tabs && html`<div class="cz-ph-tabs">${tabs}</div>`}
    <div class="cz-pb" ref=${sr} onScroll=${(e) => { const s = e.currentTarget.scrollTop > 6; if (s !== stuck) set(s); onScroll?.(e); }}>${children}</div>
    ${foot && html`<footer class="cz-pf">${foot}</footer>`}
  </div>`;
}
// 左清單＋右內容。窄的時候只顯示一邊：open=true 顯示右邊（右邊自己要放返回鈕）
export function Duo({ list, detail, open, id = 'duo', min = 240, width = 320, max = 520, class: c }) {
  const pane = usePane(), narrow = pane.size === 'narrow', [w, setW] = useState(settings.peek('duo.' + id, width)), g = useRef(null);
  if (narrow) return html`<div class=${cx('cz-duo is-one', c)}>${open ? html`<div class="cz-duo-d" key="d">${detail}</div>` : html`<div class="cz-duo-l" key="l">${list}</div>`}</div>`;
  const move = (e) => { if (g.current == null) return; setW(Math.max(min, Math.min(max, g.current.w + e.clientX - g.current.x))); };
  return html`<div class=${cx('cz-duo', c)} style=${{ '--dw': w + 'px' }}><div class="cz-duo-l">${list}</div><div class="cz-duo-s" role="separator" aria-orientation="vertical" aria-label="調整寬度" tabindex="0" onKeyDown=${(e) => { const d = { ArrowLeft: -16, ArrowRight: 16 }[e.key]; if (d) { const v = Math.max(min, Math.min(max, w + d)); setW(v); settings.set('duo.' + id, v); } }} onPointerDown=${(e) => { g.current = { x: e.clientX, w }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove=${move} onPointerUp=${() => { if (g.current) settings.set('duo.' + id, w); g.current = null; }} onDblClick=${() => { setW(width); settings.set('duo.' + id, width); }} /><div class="cz-duo-d"><${SubCtx.Provider} value=${true}>${detail}</${SubCtx.Provider}></div></div>`;
}
// 左邊一欄清單（rail）＋主內容＋右邊細節（detail）。寬的時候並排；不夠寬時清單收成標題下面的一排；窄的時候一次只看一格，主內容留著不重畫。
// children 是函式：(side)=>畫面，side 是現在左邊那一欄有沒有出現（沒有的話自己把 <Rail row> 放進 Page 的 tabs）
// lead：主內容是固定寬的清單、細節才是寬的那邊（筆記、信件、聯絡人）；width 這時是清單的寬度
// 左邊那一欄平常收著，標題旁的按鈕打開，各頁分開記住。railOpen：滑鼠操作的電腦預設打開。railSheet：放不下的時候，標題旁的按鈕改成叫它（沒給就不放按鈕）
export function Cols({ rail, railIcon = 'list', railOpen = false, railSheet, children, detail, id = 'cols', lead, solo, width = lead ? 304 : 420, min = lead ? 240 : 320, max = lead ? 420 : 680, class: c }) {
  const pane = usePane(), dir = lead ? 1 : -1, one = pane.size === 'narrow' || (!!solo && !!detail), room = !!rail && pane.size === 'wide' && !(solo && detail) && (!detail || pane.width >= (lead ? 980 : 1100)), key = `cols.${id}.rail`, shown = settings.get(key, railOpen && !isTouch.value), side = room && shown, [w, setW] = useState(settings.peek('cols.' + id, width)), g = useRef(null), fit = (v) => Math.max(min, Math.min(max, pane.width * 0.6, v)), save = (v) => { setW(v); settings.set('cols.' + id, v); };
  return html`<div class=${cx('cz-cols', side && 'has-r', detail && !one && 'has-d', lead && 'is-lead', c)} style=${{ '--dw': fit(w) + 'px' }}>${side && html`<div class="cz-cols-r cz-scroll" key="r">${rail}</div>`}<div class="cz-cols-m" key="m" hidden=${one && !!detail}><${RailCtx.Provider} value=${rail ? { room, on: side, icon: railIcon, sheet: railSheet, flip: () => settings.set(key, !shown) } : null}>${children(side)}</${RailCtx.Provider}></div>${detail && !one && html`<div class="cz-duo-s" key="s" role="separator" aria-orientation="vertical" aria-label="調整寬度" tabindex="0" onKeyDown=${(e) => { const d = { ArrowLeft: -16, ArrowRight: 16 }[e.key]; if (d) save(fit(w + d * dir)); }} onPointerDown=${(e) => { g.current = { x: e.clientX, w: fit(w) }; e.currentTarget.setPointerCapture(e.pointerId); }} onPointerMove=${(e) => { if (g.current) setW(fit(g.current.w + (e.clientX - g.current.x) * dir)); }} onPointerUp=${() => { if (g.current) save(w); g.current = null; }} onDblClick=${() => save(width)} />`}${detail && html`<div class="cz-cols-d" key="d"><${SubCtx.Provider} value=${!one}>${detail}</${SubCtx.Provider}></div>`}</div>`;
}
// 清單欄。items：{ id, label, icon, count, dot:'cheese'|'#色碼', depth, open, onOpen, menu()→選單項目, drop:{ accept, onDrop }, sub:true＝窄的時候收進「更多」 }、{ head:'專案', action }、'-'
// row：橫的一排（窄的時候用）
export function Rail({ items, value, onPick, label, row, foot }) {
  const list = items.filter(Boolean), r = useRef(), rc = useContext(RailCtx);
  useLayoutEffect(() => { const el = row && r.current?.querySelector('.is-on'), w = r.current; if (el && w.scrollWidth > w.clientWidth) w.scrollLeft = el.offsetLeft - w.clientWidth / 2 + el.offsetWidth / 2; }, [value, row]);
  if (!row) return html`<nav class="cz-rail" aria-label=${label}>${list.map((it, i) => (it === '-' ? html`<hr key=${i} />` : it.head ? html`<h4 key=${'h' + it.head}><span>${it.head}</span>${it.action}</h4>` : html`<${RailItem} key=${it.id} it=${it} on=${it.id === value} pick=${onPick} />`))}${foot}</nav>`;
  const main = list.filter((x) => x.id && (!x.sub || x.id === value)), rest = list.some((x) => x.sub || x.head);
  return html`<nav class="cz-rail is-row" aria-label=${label} ref=${r}>${main.map((it) => html`<button type="button" key=${it.id} class=${it.id === value ? 'is-on' : ''} aria-current=${it.id === value ? 'page' : undefined} onClick=${() => onPick(it.id)}>${it.label}${it.count ? html`<small>${it.count}</small>` : null}</button>`)}${rest && !rc?.room && html`<button type="button" class="is-more" onClick=${() => sheet(({ close }) => html`<${Rail} items=${items} value=${value} onPick=${(v) => { close(); onPick(v); }} foot=${foot} />`, { title: label, bare: true })}><${Icon} n="list" />更多</button>`}</nav>`;
}
function RailItem({ it, on, pick }) {
  const r = useRef(), press = usePress(it.menu && ((at) => menu(at, it.menu(), { title: it.label })), () => pick(it.id)); useDrop(r, { accept: (d) => !!it.drop?.accept(d), onDrop: (d) => it.drop.onDrop(d) });
  return html`<div class=${cx('cz-rail-i', on && 'is-on')} data-rail=${it.id} style=${it.depth ? { '--d': it.depth } : undefined} ref=${r}>${it.open !== undefined && html`<button type="button" class="cz-rail-o" aria-expanded=${it.open} aria-label=${(it.open ? '收起' : '展開') + it.label} onClick=${() => it.onOpen(!it.open)}><${Icon} n="caret-right" /></button>`}<button type="button" class="cz-rail-b" aria-current=${on ? 'page' : undefined} ...${press}>${it.dot ? html`<i class=${cx('cz-dot', it.dot[0] !== '#' && 't-' + it.dot)} style=${it.dot[0] === '#' ? { background: it.dot } : undefined} />` : html`<${Icon} n=${it.icon} />`}<span>${it.label}</span>${it.count ? html`<small>${it.count}</small>` : null}</button>${it.menu && html`<${IconBtn} n="dots-three" size="s" class="cz-rail-m" label=${`「${it.label}」的更多`} onClick=${(e) => menu(e.currentTarget, it.menu(), { title: it.label })} />`}</div>`;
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
