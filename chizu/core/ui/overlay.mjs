// 浮層：底部面板／對話框／選單／提示。全部用函式打開，關閉時回傳結果：
//   const name = await prompt({ title:'改名', value:'…' })
//   if (await confirm({ title:'要刪除嗎？', danger:true })) …
//   menu(按鈕元素或{x,y}, [{ label, icon, run, danger, checked, hint, keys, disabled, sub:[…] }, '-'])
//   const s = sheet(({ close }) => html`…`, { title, sub:'標題下的小字', icon:'標題左邊的圖示', size:'s'|'m'|'l'|'full', side:true, clear:true（背後不變暗） })
//   toast('已移到垃圾桶', { undo:true })
import { html, signal, useState, useRef, useEffect, useLayoutEffect } from '../lib.mjs';
import { cx, isPhone, showKey, inField, stylesReady } from './hooks.mjs';
import { popStart, popDone, goBack, held, layers } from '../router.mjs';
import { store } from '../store.mjs';
import { shortId } from '../id.mjs';
import { useBlobUrl } from '../blobs.mjs';
import { Icon, IconBtn, Btn, Guard, Tile } from './base.mjs';

const stack = signal([]), toasts = signal([]);
let ignore = 0;
// 關掉一個馬上再開一個時，前一格歷史還沒退完，新的這格要等它退完再加，不然會多退一頁
const late = [], addStep = (l) => { if (l.closing) return; l.hist = true; history.pushState({ ...history.state, ov: l.id }, ''); };
// 手機的返回手勢要先關浮層：打開時多一格歷史，關閉時退掉
if (typeof addEventListener === 'function') addEventListener('popstate', () => { if (ignore) { ignore--; popDone(); if (!ignore) late.splice(0).forEach(addStep); return; } const top = stack.peek().at(-1); if (top?.hist) { top.hist = false; closeLayer(top.id, undefined, true); } });
function openLayer(o) {
  // 關掉一層馬上開下一層（選單點一項跳出對話框）：這時焦點在正要消失的那一層裡，或已經掉回 body。記它的話，新的這層關掉後焦點就不見了，所以接著用上一層記的那顆按鈕
  const now = document.activeElement, prev = stack.peek().filter((x) => x.closing && (!now || now === document.body || x.el?.contains(now))).at(-1), from = prev ? prev.from : now;
  const id = shortId(), layer = { id, from, ...o }; let ok; layer.done = new Promise((r) => { ok = r; }); layer.resolve = ok;
  if (isPhone.peek() && o.type !== 'menu-pop' && !held) { if (ignore) late.push(layer); else addStep(layer); }
  stack.value = [...stack.peek(), layer]; layer.close = (v) => closeLayer(id, v);
  const css = stylesReady(); if (css) { layer.wait = true; css.then(() => { layer.wait = false; stack.value = [...stack.peek()]; }); }   // 第一次打開別的模組的面板：等它的樣式到了再出現，不要先閃一下沒排版的樣子
  return layer;
}
function closeLayer(id, value, fromPop) {
  const l = stack.peek().find((x) => x.id === id); if (!l || l.closing) return;
  l.closing = true; l.resolve(value); stack.value = [...stack.peek()];
  if (l.hist && !fromPop) { l.hist = false; if (history.state?.ov) { ignore++; popStart(); history.back(); } }   // 底下已經換到別頁的，不能再退
  setTimeout(() => { stack.value = stack.peek().filter((x) => x.id !== id); try { const now = document.activeElement; if (!l.keepFocus && l.from?.isConnected && !isPhone.peek() && (!now || now === document.body || now.closest('.is-out'))) l.from.focus({ preventScroll: true }); } catch { /* 原本的按鈕不在了 */ } }, 240);
}
export const closeAll = () => stack.peek().slice().reverse().forEach((l) => closeLayer(l.id));
// 換頁時把開著的面板收起來。打字打到一半、又不是從面板裡點的（例如點了提醒），就留著，內容不會不見
layers.leave = () => { const inside = globalThis.event?.target?.closest?.('.cz-sheet,.cz-pop'); for (const l of stack.peek().slice().reverse()) if (!l.closing) { if (l.sticky || (l.typed && !inside)) l.hist = false; else closeLayer(l.id); } };
export const hasLayer = () => stack.value.some((l) => !l.closing);
// 外殼按返回：先關最上面那一層。關了就回 true（不能關的也算擋下來，例如正在存檔的視窗）
export const closeTop = () => { const l = stack.peek().filter((x) => !x.closing).at(-1); if (!l) return false; if (!l.sticky) closeLayer(l.id); return true; };

export function sheet(render, opts = {}) { const l = openLayer({ type: 'sheet', render, ...opts }); return { close: l.close, done: l.done }; }
export const dialog = (render, opts = {}) => sheet(render, { center: true, size: 's', ...opts });
export const confirm = ({ title, text, ok = '確定', cancel = '取消', danger, icon, body }) => dialog(({ close }) => html`<div class="cz-ask">${icon && html`<span class=${cx('cz-ask-ic', danger && 't-bad')}><${Icon} n=${icon} size=${26} /></span>`}<h3>${title}</h3>${text && html`<p>${text}</p>`}${body}<footer>${cancel && html`<${Btn} onClick=${() => close(false)} data-auto=${danger ? '' : undefined}>${cancel}</${Btn}>`}<${Btn} kind=${danger ? 'danger' : 'primary'} onClick=${() => close(true)} data-auto=${danger ? undefined : ''}>${ok}</${Btn}></footer></div>`, { bare: true }).done.then((v) => !!v);
/** alertBox('標題', '說明')，或和 confirm 一樣給一個物件 */
export const alertBox = (title, text, opts) => confirm({ ok: '知道了', cancel: null, ...(title && typeof title === 'object' ? title : { title, text, ...opts }) });
export const prompt = ({ title, text, value = '', placeholder = '', ok = '儲存', multiline, type, validate }) => dialog(({ close }) => html`<${PromptBody} ...${{ title, text, value, placeholder, ok, multiline, type, validate, close }} />`, { bare: true }).done.then((v) => (v === undefined ? null : v));
function PromptBody({ title, text, value, placeholder, ok, multiline, type, validate, close }) {
  const [v, set] = useState(value), [err, setErr] = useState(''), r = useRef();
  useEffect(() => { const t = setTimeout(() => { r.current?.focus(); r.current?.select?.(); }, 80); return () => clearTimeout(t); }, []);
  const done = () => { const e = validate?.(v); if (e) setErr(e); else close(v); };
  return html`<form class="cz-ask" onSubmit=${(e) => { e.preventDefault(); done(); }}><h3>${title}</h3>${text && html`<p>${text}</p>`}${multiline ? html`<textarea ref=${r} class="cz-area" rows="5" placeholder=${placeholder} value=${v} onInput=${(e) => set(e.target.value)} />` : html`<span class="cz-in"><input ref=${r} type=${type || 'text'} placeholder=${placeholder} value=${v} onInput=${(e) => { set(e.target.value); setErr(''); }} /></span>`}${err && html`<small class="cz-err">${err}</small>`}<footer><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" type="submit">${ok}</${Btn}></footer></form>`;
}

const rectOf = (a) => { if (!a) return { left: innerWidth / 2, right: innerWidth / 2, top: innerHeight / 2, bottom: innerHeight / 2 }; if (a.getBoundingClientRect) return a.getBoundingClientRect(); const x = a.clientX ?? a.x, y = a.clientY ?? a.y; return { left: x, right: x, top: y, bottom: y }; };
export function menu(anchor, items, { title, width } = {}) { const list = items.filter(Boolean); if (!list.length) return Promise.resolve(); anchor?.preventDefault?.(); return openLayer(isPhone.peek() ? { type: 'sheet', bare: true, title, cls: 'is-menu', render: ({ close }) => html`<${MenuList} items=${list} close=${close} title=${title} />` } : { type: 'menu-pop', rect: rectOf(anchor?.currentTarget || anchor), width, items: list, title }).done; }
export function popover(anchor, render, { width = 300, cls } = {}) { const l = openLayer(isPhone.peek() ? { type: 'sheet', bare: true, cls, render } : { type: 'menu-pop', rect: rectOf(anchor?.currentTarget || anchor), width, render, cls }); return { close: l.close, done: l.done }; }

// 提示：undo:true 會在右邊放「復原」，復原剛剛那一步
export function toast(text, { tone, icon, action, undo, ms = undo || action ? 6000 : 2600 } = {}) {
  const id = shortId(), step = undo ? (typeof undo === 'string' ? undo : store.lastTx) : null;
  const back = step && { label: '復原', run: () => { const l = store.undoStep(step); if (l) toast('已復原：' + l); } }, act = back || action, act2 = back && action;   // 兩個都給時並排：「復原」「再買一個」
  toasts.value = [...toasts.peek().slice(-2), { id, text, tone, icon, act, act2 }]; const drop = () => { toasts.value = toasts.peek().map((t) => (t.id === id ? { ...t, out: true } : t)); setTimeout(() => { toasts.value = toasts.peek().filter((t) => t.id !== id); }, 220); };
  setTimeout(drop, ms); return drop;
}

function MenuList({ items, close, title }) {
  const [sub, setSub] = useState(null), r = useRef(), list = sub ? sub.sub : items;
  useEffect(() => { if (!isPhone.peek()) r.current?.querySelector('button:not(:disabled)')?.focus({ preventScroll: true }); }, [sub]);
  const key = (e) => { const bs = [...r.current.querySelectorAll('button:not(:disabled)')], i = bs.indexOf(document.activeElement); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]?.focus(); } else if (e.key === 'ArrowLeft' && sub) setSub(null); else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) bs.find((b) => b.textContent.trim().toLowerCase().startsWith(e.key.toLowerCase()))?.focus(); };
  return html`<div class="cz-menu" role="menu" ref=${r} onKeyDown=${key}>${(title || sub) && html`<div class="cz-menu-t">${sub ? html`<button type="button" class="cz-menu-b" onClick=${() => setSub(null)}><${Icon} n="caret-left" />${sub.label}</button>` : title}</div>`}${list.filter(Boolean).map((it, i) => (it === '-' ? html`<hr key=${i} />` : html`<button type="button" role=${it.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked=${it.checked === undefined ? undefined : !!it.checked} key=${i} class=${cx(it.danger && 'is-danger', it.checked && 'is-on')} disabled=${it.disabled} onClick=${() => { if (it.sub) { setSub(it); return; } close(it); setTimeout(() => it.run?.(), 0); }}>${it.color ? html`<i class="cz-dot" style=${{ background: it.color }} />` : it.icon ? html`<${Icon} n=${it.icon} />` : null}<span>${it.label}${it.hint && html`<small>${it.hint}</small>`}</span>${it.keys && html`<kbd class="cz-kbd">${showKey(it.keys)}</kbd>`}${it.checked && html`<${Icon} n="check" class="end" />`}${it.sub && html`<${Icon} n="caret-right" class="end" />`}</button>`))}</div>`;
}
// 正在收起的那一層設成 inert：點不到、Tab 不進去、不會被朗讀。焦點還在裡面時先不設：inert 會當場把焦點趕出去、觸發 blur，
// 手機上「離開就存」的欄位就會在面板收起時多存一次（原本不會）。這裡只管「收起中的不算數」，不改欄位什麼時候存
const gone = (l, el) => (l.closing && !el?.contains(document.activeElement)) || undefined;
function Pop({ l }) {
  const r = useRef(), [pos, set] = useState(null);
  const place = () => { const el = r.current; if (!el) return; const b = el.getBoundingClientRect(), a = l.rect, m = 10, w = el.offsetWidth, h = el.offsetHeight; let x = Math.min(a.left, innerWidth - w - m), y = a.bottom + 6; if (y + h > innerHeight - m) y = a.top - h - 6 >= m ? a.top - h - 6 : Math.max(m, innerHeight - h - m); set({ left: Math.max(m, x) + 'px', top: y + 'px', transformOrigin: `${Math.max(12, a.left - x + 14)}px ${y < a.top ? '100%' : '0'}` }); return b; };
  useLayoutEffect(() => { l.el = r.current; place(); const ro = new ResizeObserver(place); ro.observe(r.current); return () => ro.disconnect(); }, []);
  return html`<div class=${cx('cz-pop', l.cls, l.closing && 'is-out')} ref=${r} inert=${gone(l, r.current)} style=${{ ...(pos || { visibility: 'hidden' }), width: l.width ? l.width + 'px' : undefined }}>${l.render ? html`<${Guard}>${l.render({ close: l.close })}</${Guard}>` : html`<${MenuList} items=${l.items} close=${l.close} title=${l.title} />`}</div>`;
}
function Sheet({ l }) {
  const box = useRef(), g = useRef({}), phone = isPhone.value, side = l.side && !phone, center = (l.center || !l.side) && !phone;
  useEffect(() => { const el = box.current; if (!el) return; l.el = el; const a = el.querySelector('[data-auto],[autofocus]'); if (!phone) (a || el).focus({ preventScroll: true }); }, []);
  // 手機：抓著上緣往下拖就關閉
  const down = (e) => { if (!phone) return; const o = g.current; o.y = e.clientY; o.t = e.timeStamp; o.d = 0; e.currentTarget.setPointerCapture(e.pointerId); box.current.style.transition = 'none'; };
  const move = (e) => { const o = g.current; if (o.y == null) return; o.d = Math.max(0, e.clientY - o.y); box.current.style.transform = `translateY(${o.d}px)`; };
  const up = (e) => { const o = g.current; if (o.y == null) return; const v = o.d / Math.max(1, e.timeStamp - o.t); o.y = null; const el = box.current; el.style.transition = ''; if (o.d > 110 || (v > 0.55 && o.d > 24)) { el.style.transform = ''; l.close(); } else el.style.transform = ''; };
  // 正在收起的那 240ms：已經不是對話框了。不拿掉的話，連開兩張時輔助科技會看到兩個「對話框」，Tab 也會被留在正要消失的那一層
  return html`<div class=${cx('cz-sheet-w', side ? 'is-side' : center ? 'is-center' : 'is-bottom', l.closing && 'is-out', l.cls === 'is-light' && 'is-light-w', l.clear && 'is-clear')} inert=${gone(l, box.current)} onPointerDown=${(e) => { if (e.target === e.currentTarget && !l.sticky) l.close(); }}><div class=${cx('cz-sheet', 'sz-' + (l.size || 'm'), l.bare && 'is-bare', l.cls)} ref=${box} role=${l.closing ? undefined : 'dialog'} aria-modal=${l.closing ? undefined : 'true'} aria-label=${l.title || '面板'} tabindex="-1" onInput=${() => { l.typed = true; }}>${phone && html`<div class="cz-grab" onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} />`}${!l.bare && html`<header class="cz-sheet-h">${l.icon && html`<${Tile} n=${l.icon} main />`}${l.sub ? html`<div><h3>${l.title}</h3><small>${l.sub}</small></div>` : html`<h3>${l.title}</h3>`}<span class="sp" />${l.actions?.({ close: l.close })}<${IconBtn} n="x" label="關閉" onClick=${() => l.close()} /></header>`}<div class="cz-sheet-b"><${Guard}>${l.render({ close: l.close })}</${Guard}></div></div></div>`;
}
export function Overlays() {
  const list = stack.value;
  useEffect(() => {
    const h = (e) => {
      const top = stack.peek().filter((l) => !l.closing).at(-1); if (!top) return;
      const box = [...document.querySelectorAll('.cz-sheet-w:not(.is-out) > .cz-sheet, .cz-pop:not(.is-out)')].at(-1), own = e.target.closest?.('[data-own-keys]');   // 正在收起的那一層不算：上面那層關掉的瞬間，Tab 要留在還開著的這一層
      if (own && box?.contains(own) && own.dataset.ownKeys.includes(e.key)) return;  // 編輯器自己要用 Esc（收小選單、選整塊）和 Tab（縮排），用完才輪到面板
      if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); if (!top.sticky) top.close(); return; }
      if (e.key !== 'Tab') return;                                                  // 焦點留在最上層的浮層裡
      if (!box) return;
      const f = [...box.querySelectorAll('a[href],button:not(:disabled),input:not(:disabled),textarea,select,[tabindex]:not([tabindex="-1"]),[contenteditable=true]')].filter((x) => x.offsetParent); if (!f.length) return;
      const i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1 || i < 0) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    };
    document.addEventListener('keydown', h, true); return () => document.removeEventListener('keydown', h, true);
  }, []);
  // out：同一個 l 只改了 closing，畫面不會自己重畫；多傳一個值，收起的動畫與「焦點還給原本的按鈕」才會發生
  return html`<div class="cz-over">${list.filter((l) => !l.wait).map((l) => (l.type === 'menu-pop' ? html`<div key=${l.id} class="cz-pop-w" onPointerDown=${(e) => { if (e.target === e.currentTarget) l.close(); }} onContextMenu=${(e) => { if (e.target === e.currentTarget) { e.preventDefault(); l.close(); } }}><${Pop} l=${l} out=${!!l.closing} /></div>` : html`<${Sheet} key=${l.id} l=${l} out=${!!l.closing} />`))}</div>
  <div class="cz-toasts" role="status" aria-live="polite">${toasts.value.map((t) => html`<div key=${t.id} class=${cx('cz-toast', t.tone && 't-' + t.tone, t.out && 'is-out')}>${(t.icon || t.tone) && html`<${Icon} n=${t.icon || { bad: 'warning-circle', warn: 'warning', ok: 'check-circle' }[t.tone]} />`}<span>${t.text}</span>${[t.act, t.act2].map((a) => a && html`<button type="button" key=${a.label} onClick=${() => { a.run(); toasts.value = toasts.peek().filter((x) => x.id !== t.id); }}>${a.label}</button>`)}</div>`)}</div>`;
}
// 全螢幕看圖：可左右換張、雙指縮放
// 一張可以是檔案編號、網址，或 { blobId｜id｜url｜src, caption｜title｜alt }
const asPic = (x) => (typeof x === 'string' ? { url: x } : { blobId: x.blobId || (x.url || x.src ? null : x.id), url: x.url || x.src, caption: x.caption ?? x.title ?? x.alt ?? '' });
export function lightbox(list, start = 0) { const items = list.map(asPic); return sheet(({ close }) => html`<${Light} items=${items} start=${start} close=${close} />`, { bare: true, size: 'full', cls: 'is-light', title: '看圖' }); }
function Light({ items, start, close }) {
  const [i, set] = useState(start), z = useRef({ s: 1, x: 0, y: 0, p: new Map() }), im = useRef(), it = items[i];
  const draw = () => { if (im.current) im.current.style.transform = `translate(${z.current.x}px,${z.current.y}px) scale(${z.current.s})`; };
  useEffect(() => { Object.assign(z.current, { s: 1, x: 0, y: 0 }); draw(); const h = (e) => { if (e.key === 'ArrowRight') set((n) => Math.min(items.length - 1, n + 1)); if (e.key === 'ArrowLeft') set((n) => Math.max(0, n - 1)); }; addEventListener('keydown', h); return () => removeEventListener('keydown', h); }, [i]);
  const mv = (e) => { const o = z.current, a = o.p.get(e.pointerId); if (!a) return; const old = [...o.p.values()].map((q) => ({ ...q })); a.x = e.clientX; a.y = e.clientY; const now = [...o.p.values()]; if (now.length > 1) { const d = (q) => Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y); o.s = Math.max(1, Math.min(8, o.s * d(now) / Math.max(1, d(old)))); } if (o.s > 1 || now.length === 1) { o.x += now[0].x - old[0].x; o.y += (o.s > 1 ? now[0].y - old[0].y : 0); } draw(); };
  const up = (e) => { const o = z.current; o.p.delete(e.pointerId); if (!o.p.size && o.s <= 1.02) { if (o.x < -70 && i < items.length - 1) set(i + 1); else if (o.x > 70 && i > 0) set(i - 1); o.s = 1; o.x = o.y = 0; draw(); } };
  return html`<div class="cz-light" onWheel=${(e) => { const o = z.current; o.s = Math.max(1, Math.min(8, o.s * Math.exp(-e.deltaY / 300))); if (o.s === 1) o.x = o.y = 0; draw(); }} onPointerDown=${(e) => { if (e.target.closest('button')) return; e.currentTarget.setPointerCapture(e.pointerId); z.current.p.set(e.pointerId, { x: e.clientX, y: e.clientY }); }} onPointerMove=${mv} onPointerUp=${up} onPointerCancel=${up} onDblClick=${() => { const o = z.current; o.s = o.s > 1 ? 1 : 2.5; o.x = o.y = 0; draw(); }}><${LightImg} it=${it} r=${im} /><footer><span>${it.caption || ''}</span>${items.length > 1 && html`<small>${i + 1} / ${items.length}</small>`}<${IconBtn} n="x" label="關閉" kind="glass" onClick=${() => close()} /></footer></div>`;
}
function LightImg({ it, r }) { const u = useBlobUrl(it.blobId || it.url); return u ? html`<img ref=${r} src=${u} alt=${it.caption || ''} draggable=${false} />` : null; }
export { goBack, inField };
