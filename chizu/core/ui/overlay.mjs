// 浮層：底部面板／對話框／選單／提示。全部用函式打開，關閉時回傳結果：
//   const name = await prompt({ title:'改名', value:'…' })
//   if (await confirm({ title:'要刪除嗎？', danger:true })) …
//   menu(按鈕元素或{x,y}, [{ label, icon, run, danger, checked, hint, keys, disabled, sub:[…] }, { head:'小標' }, '-'])
//   const s = sheet(({ close }) => html`…`, { title, sub:'標題下的小字', icon:'標題左邊的圖示', size:'s'|'m'|'l'|'full', side:true, clear:true（背後不變暗） })
//   toast('已移到垃圾桶', { undo:true })
import { Art, mascotOn } from './face.mjs';
import { html, signal, useState, useRef, useEffect, useLayoutEffect } from '../lib.mjs';
import { cx, isPhone, showKey, inField } from './hooks.mjs';
import { popStart, popDone, goBack, embedded } from '../router.mjs';
import { store, flush, saveState } from '../store.mjs';
import { shortId } from '../id.mjs';
import { useBlobUrl } from '../blobs.mjs';
import { Icon, IconBtn, Btn, Guard, Tile } from './base.mjs';

const stack = signal([]), toasts = signal([]);
let ignore = 0;
// 退場的面板仍會留在堆疊 240 毫秒。連續返回時，每一步都要落在仍開著的面板上。
const topLayer = () => stack.peek().findLast(l => !l.closing);
// 手機的返回手勢要先關浮層：打開時多一格歷史，關閉時退掉
if (typeof addEventListener === 'function') addEventListener('popstate', () => {
  if (ignore) {
    ignore--;
    popDone();
    // WebKit 會合併同一輪的多次返回。收到前一次的結果後才退下一層。
    if (ignore) history.back();
    else stack.peek().forEach(l => l.wait && !l.closing && mark(l));
    return;
  }
  const top = topLayer();
  if (top?.hist) { top.hist = false; closeLayer(top.id, undefined, true); }
});
// 上一層還在退的時候先等它退完再加，不然會多退一步、離開整個頁面
const mark = (l) => { l.wait = false; l.hist = true; history.pushState({ ov: l.id }, ''); };
function openLayer(o) {
  const id = shortId(), layer = { id, at: performance.now(), from: document.activeElement, ...o }; let ok; layer.done = new Promise((r) => { ok = r; }); layer.resolve = ok;
  if (!embedded && isPhone.peek() && o.type !== 'menu-pop') { if (ignore) layer.wait = true; else mark(layer); }
  // 快速連開面板時直接卸下已結束的上一層，避免它繼續重繪舊表單、搶回焦點。
  // 手機仍由 popstate 完成原有的歷史清理。
  const active = stack.peek().filter(l => !l.closing);
  stack.value = [...active, layer]; layer.close = (v) => closeLayer(id, v); return layer;
}
function closeLayer(id, value, fromPop) {
  const l = stack.peek().find((x) => x.id === id); if (!l || l.closing) return;
  l.closing = true; l.resolve(value); stack.value = [...stack.peek()];
  if (l.hist && !fromPop) { l.hist = false; popStart(); if (++ignore === 1) history.back(); }
  setTimeout(() => {
    if (!stack.peek().includes(l)) return;
    stack.value = stack.peek().filter((x) => x.id !== id);
    try {
      if (!l.keepFocus && l.from?.isConnected && !isPhone.peek()) l.from.focus({ preventScroll: true });
    } catch { /* 原本的按鈕不在了 */ }
  }, 240);
}
export function closeTop() {
  const top = topLayer();
  if (!top) return false;
  closeLayer(top.id);
  return true;
}
export const closeAll = () => stack.peek().slice().reverse().forEach((l) => closeLayer(l.id));
// 鎖定時不能讓正在退場的面板和提示繼續顯示私密內容。先結束對話，保留返回手勢的歷史清理。
export const hasPrivateLayer=area=>stack.peek().some(l=>l.privateArea===area);
export function dismissPrivate(){
  stack.peek().forEach(layer=>{layer.keepFocus=true;});
  closeAll();
  stack.value=[];
  toasts.value=[];
}
export const hasLayer = () => stack.value.some((l) => !l.closing);

export function sheet(render, opts = {}) { const l = openLayer({ type: 'sheet', render, ...opts }); return { close: l.close, done: l.done }; }
export const dialog = (render, opts = {}) => sheet(render, { center: true, size: 's', ...opts });
export function confirm({ title, text, ok = '確定', cancel = '取消', danger, icon, body, signal }) {
  if (signal?.aborted) return Promise.resolve(false);
  const layer = dialog(({ close }) => html`<div class="cz-ask">
    ${icon && html`<span class=${cx('cz-ask-ic', danger && 't-bad')}><${Icon} n=${icon} size=${26} /></span>`}
    <h3>${title}</h3>${text && html`<p>${text}</p>`}${body}
    <footer>
      ${cancel && html`<${Btn} onClick=${() => close(false)} data-auto=${danger ? '' : undefined}>${cancel}</${Btn}>`}
      <${Btn} kind=${danger ? 'danger' : 'primary'} onClick=${() => close(true)} data-auto=${danger ? undefined : ''}>${ok}</${Btn}>
    </footer>
  </div>`, { bare: true });
  // 私密來源撤回時連預覽一起關。沿用浮層的返回與焦點清理。
  const stop = () => layer.close(false);
  signal?.addEventListener('abort', stop, { once: true });
  return layer.done.then(v => {
    signal?.removeEventListener('abort', stop);
    return !!v && !signal?.aborted;
  });
}
export const alertBox = (title, text, opts) => confirm({ title, text, ok: '知道了', cancel: null, ...opts });

// 只更新啟動期間確實失敗的同站預載，不將目前頁面的帳戶、雜湊或查詢參數帶入請求。
async function refreshPreloads() {
  const root = new URL('../../', import.meta.url).href;
  const links = document.head.querySelectorAll('link[rel="modulepreload"][data-cz-retry]');
  if (!links.length) return;
  const controller = new AbortController();
  const timeout = setTimeout(() => controller.abort(), 15000);
  try {
    await Promise.all(Array.from(links, async link => {
      const url = link.href;
      if (!url.startsWith(root) || !/^(?:shell|modules\/[\w-]+)\/[\w-]+\.mjs$/.test(url.slice(root.length))) return;
      const response = await fetch(url, { cache:'reload', redirect:'error', signal:controller.signal });
      if (!response.ok) throw Error();
      await response.arrayBuffer();
      link.removeAttribute('data-cz-retry');
    }));
  } finally { clearTimeout(timeout); controller.abort(); }
}

// 使用者可以先取消去儲存草稿。重新連線期間若已切頁，或仍有變更未寫入，都留在原處。
export function ReloadBtn({ children, ...props }) {
  const [busy, setBusy] = useState(false);
  async function reload(e) {
    const href = location.href, button = e.currentTarget;
    const current = () => button.isConnected && location.href === href;
    if (!await confirm({ title:'重新載入整頁？', text:'這個分頁會重新開啟，未送出的內容可能會遺失。請先儲存其他編輯。', ok:'重新載入' }) || !current()) return;
    setBusy(true);
    try {
      await refreshPreloads();
      if (!current()) return;
      await flush();
      if (saveState.peek() !== 'saved') return toast('還有修改沒存好，暫不重新載入。', { tone:'warn' });
      if (current()) location.reload();
    } catch {
      if (current()) toast('檔案仍未載入，請確認連線後再試一次。', { tone:'warn' });
    } finally { setBusy(false); }
  }
  return html`<${Btn} ...${props} busy=${busy} onClick=${reload}>${children}</${Btn}>`;
}
export const prompt = ({ title, text, value = '', placeholder = '', ok = '儲存', multiline, type, validate, privateArea }) => dialog(({ close }) => html`<${PromptBody} ...${{ title, text, value, placeholder, ok, multiline, type, validate, close }} />`, { bare: true, privateArea }).done.then((v) => (v === undefined ? null : v));
function PromptBody({ title, text, value, placeholder, ok, multiline, type, validate, close }) {
  const [v, set] = useState(value), [err, setErr] = useState(''), r = useRef();
  useEffect(() => { const t = setTimeout(() => { r.current?.focus(); r.current?.select?.(); }, 80); return () => clearTimeout(t); }, []);
  const done = () => { const e = validate?.(v); if (e) setErr(e); else close(v); };
  return html`<form class="cz-ask" noValidate onSubmit=${(e) => { e.preventDefault(); done(); }}><h3>${title}</h3>${text && html`<p>${text}</p>`}${multiline ? html`<textarea ref=${r} class="cz-area" rows="5" placeholder=${placeholder} value=${v} onInput=${(e) => set(e.target.value)} />` : html`<span class="cz-in"><input ref=${r} type=${type || 'text'} placeholder=${placeholder} value=${v} onInput=${(e) => { set(e.target.value); setErr(''); }} /></span>`}${err && html`<small class="cz-err">${err}</small>`}<footer><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" type="submit">${ok}</${Btn}></footer></form>`;
}

const rectOf = (a) => { if (!a) return { left: innerWidth / 2, right: innerWidth / 2, top: innerHeight / 2, bottom: innerHeight / 2 }; if (a.getBoundingClientRect) return a.getBoundingClientRect(); const x = a.clientX ?? a.x, y = a.clientY ?? a.y; return { left: x, right: x, top: y, bottom: y }; };
export function menu(anchor, items, { title, width } = {}) { const list = items.filter(Boolean); if (!list.length) return Promise.resolve(); anchor?.preventDefault?.(); return openLayer(isPhone.peek() ? { type: 'sheet', bare: true, title, cls: 'is-menu', render: ({ close }) => html`<${MenuList} items=${list} close=${close} title=${title} />` } : { type: 'menu-pop', rect: rectOf(anchor?.currentTarget || anchor), width, items: list, title }).done; }
export function popover(anchor, render, { width = 300, cls } = {}) { const l = openLayer(isPhone.peek() ? { type: 'sheet', bare: true, cls, render } : { type: 'menu-pop', rect: rectOf(anchor?.currentTarget || anchor), width, render, cls }); return { close: l.close, done: l.done }; }

// 提示：undo:true 會在最右邊放「復原」，復原剛剛那一步；action 可以一起給
export function toast(text, { tone, icon, scene = tone === 'bad' ? 'oops' : undefined, action, undo, ms = undo || action ? 6000 : tone === 'bad' ? 4200 : 2600 } = {}) {
  const id = shortId(), step = undo ? (typeof undo === 'string' ? undo : store.lastTx) : null;
  const acts = [action, step && { label: '復原', run: () => { const l = store.undoStep(step); if (l) toast('已復原：' + l); } }].filter(Boolean);
  toasts.value = [...toasts.peek().slice(-2), { id, at: performance.now(), text, tone, icon, scene, acts }]; const drop = () => { toasts.value = toasts.peek().map((t) => (t.id === id ? { ...t, out: true } : t)); setTimeout(() => { toasts.value = toasts.peek().filter((t) => t.id !== id); }, 220); };
  setTimeout(drop, ms); return drop;
}

function MenuList({ items, close, title }) {
  const [sub, setSub] = useState(null), r = useRef(), list = sub ? sub.sub : items;
  useEffect(() => { if (!isPhone.peek()) r.current?.querySelector('button:not(:disabled)')?.focus({ preventScroll: true }); }, [sub]);
  const key = (e) => { const bs = [...r.current.querySelectorAll('button:not(:disabled)')], i = bs.indexOf(document.activeElement); if (e.key === 'ArrowDown' || e.key === 'ArrowUp') { e.preventDefault(); bs[(i + (e.key === 'ArrowDown' ? 1 : -1) + bs.length) % bs.length]?.focus(); } else if (e.key === 'ArrowLeft' && sub) setSub(null); else if (e.key.length === 1 && !e.metaKey && !e.ctrlKey) bs.find((b) => b.textContent.trim().toLowerCase().startsWith(e.key.toLowerCase()))?.focus(); };
  return html`<div class="cz-menu" role="menu" ref=${r} onKeyDown=${key}>${(title || sub) && html`<div class="cz-menu-t">${sub ? html`<button type="button" class="cz-menu-b" onClick=${() => setSub(null)}><${Icon} n="caret-left" />${sub.label}</button>` : title}</div>`}${list.filter(Boolean).map((it, i) => (it === '-' ? html`<hr key=${i} />` : it.head ? html`<div key=${i} class="cz-menu-t" role="presentation">${it.head}</div>` : html`<button type="button" role=${it.checked === undefined ? 'menuitem' : 'menuitemradio'} aria-checked=${it.checked === undefined ? undefined : !!it.checked} key=${i} class=${cx(it.danger && 'is-danger', it.checked && 'is-on')} disabled=${it.disabled} onClick=${() => { if (it.sub) { setSub(it); return; } close(it); setTimeout(() => it.run?.(), 0); }}>${it.color ? html`<i class="cz-dot" style=${{ background: it.color }} />` : it.icon ? html`<${Icon} n=${it.icon} />` : null}<span>${it.label}${it.hint && html`<small>${it.hint}</small>`}</span>${it.keys && html`<kbd class="cz-kbd">${showKey(it.keys)}</kbd>`}${it.checked && html`<${Icon} n="check" class="end" />`}${it.sub && html`<${Icon} n="caret-right" class="end" />`}</button>`))}</div>`;
}
// layer 會原地記錄歷史狀態。另傳 closing，讓讀取 signals 的面板收到新的屬性、立即停止接收輸入。
function Pop({ l, closing }) {
  const r = useRef(), [pos, set] = useState(null);
  const place = () => { const el = r.current; if (!el) return; const b = el.getBoundingClientRect(), a = l.rect, m = 10, w = el.offsetWidth, h = el.offsetHeight; let x = Math.min(a.left, innerWidth - w - m), y = a.bottom + 6; if (y + h > innerHeight - m) y = a.top - h - 6 >= m ? a.top - h - 6 : Math.max(m, innerHeight - h - m); set({ left: Math.max(m, x) + 'px', top: y + 'px', transformOrigin: `${Math.max(12, a.left - x + 14)}px ${y < a.top ? '100%' : '0'}` }); return b; };
  useLayoutEffect(() => { place(); const ro = new ResizeObserver(place); ro.observe(r.current); return () => ro.disconnect(); }, []);
  return html`<div class=${cx('cz-pop', l.cls, closing && 'is-out')} ref=${r} style=${{ ...(pos || { visibility: 'hidden' }), width: l.width ? l.width + 'px' : undefined }}>${l.render ? html`<${Guard}>${l.render({ close: l.close })}</${Guard}>` : html`<${MenuList} items=${l.items} close=${l.close} title=${l.title} />`}</div>`;
}
function Sheet({ l, closing }) {
  const box = useRef(), g = useRef({}), phone = isPhone.value, side = l.side && !phone, center = (l.center || !l.side) && !phone;
  useEffect(() => { const el = box.current; if (!el) return; const a = el.querySelector('[data-auto],[autofocus]'); if (!phone && !l.closing && stack.peek().at(-1)?.id===l.id && !el.contains(document.activeElement)) (a || el).focus({ preventScroll: true }); }, []);
  // 私密表單不能在退場期間重繪舊值，例如剛隱藏金額又立即顯示。歷史與焦點仍由 closeLayer 收尾。
  if (closing && l.privateArea) return null;
  // 手機：抓著上緣往下拖就關閉
  const down = (e) => { if (!phone) return; const o = g.current; o.y = e.clientY; o.t = e.timeStamp; o.d = 0; e.currentTarget.setPointerCapture(e.pointerId); box.current.style.transition = 'none'; };
  const move = (e) => { const o = g.current; if (o.y == null) return; o.d = Math.max(0, e.clientY - o.y); box.current.style.transform = `translateY(${o.d}px)`; };
  const up = (e) => { const o = g.current; if (o.y == null) return; const v = o.d / Math.max(1, e.timeStamp - o.t); o.y = null; const el = box.current; el.style.transition = ''; if (o.d > 110 || (v > 0.55 && o.d > 24)) { el.style.transform = ''; l.close(); } else el.style.transform = ''; };
  return html`<div inert=${closing} class=${cx('cz-sheet-w', side ? 'is-side' : center ? 'is-center' : 'is-bottom', closing && 'is-out', l.cls === 'is-light' && 'is-light-w', l.clear && 'is-clear')} onPointerDown=${(e) => { if (e.target === e.currentTarget && !l.sticky) l.close(); }}><div class=${cx('cz-sheet', 'sz-' + (l.size || 'm'), l.bare && 'is-bare', l.cls)} ref=${box} role="dialog" aria-modal="true" aria-label=${l.title || '面板'} tabindex="-1">${phone && html`<div class="cz-grab" onPointerDown=${down} onPointerMove=${move} onPointerUp=${up} onPointerCancel=${up} />`}${!l.bare && html`<header class="cz-sheet-h">${l.icon && html`<${Tile} n=${l.icon} main />`}${l.sub ? html`<div><h3>${l.title}</h3><small>${l.sub}</small></div>` : html`<h3>${l.title}</h3>`}<span class="sp" />${l.actions?.({ close: l.close })}<${IconBtn} n="x" label="關閉" onClick=${() => l.close()} /></header>`}<div class="cz-sheet-b"><${Guard}>${l.render({ close: l.close })}</${Guard}></div></div></div>`;
}
export function Overlays() {
  const list = stack.value;
  useEffect(() => {
    const h = (e) => {
      const top = topLayer(); if (!top) return;
      if (e.key === 'Escape' && !e.isComposing) { e.preventDefault(); e.stopPropagation(); if (!top.sticky) top.close(); return; }
      if (e.key !== 'Tab') return;                                                  // 焦點留在最上層的浮層裡
      const box = [...document.querySelectorAll('.cz-sheet-w:not(.is-out) > .cz-sheet,.cz-pop:not(.is-out)')].at(-1); if (!box) return;
      const f = [...box.querySelectorAll('a[href],button:not(:disabled),input:not(:disabled),textarea,select,[tabindex]:not([tabindex="-1"]),[contenteditable=true]')].filter((x) => x.offsetParent); if (!f.length) return;
      const i = f.indexOf(document.activeElement); if (e.shiftKey ? i <= 0 : i === f.length - 1 || i < 0) { e.preventDefault(); f[e.shiftKey ? f.length - 1 : 0].focus(); }
    };
    document.addEventListener('keydown', h, true); return () => document.removeEventListener('keydown', h, true);
  }, []);
  // 手機開著底部面板：之前的提示先收起來（那是上一件事），新的提示換到上面，都不擋住面板的按鈕
  const low = isPhone.value ? stack.value.findLast((l) => l.type === 'sheet' && !l.closing) : null;
  return html`<div class="cz-over">${list.map((l) => (l.type === 'menu-pop' ? html`<div key=${l.id} class="cz-pop-w" inert=${!!l.closing} onPointerDown=${(e) => { if (e.target === e.currentTarget) l.close(); }} onContextMenu=${(e) => { if (e.target === e.currentTarget) { e.preventDefault(); l.close(); } }}><${Pop} l=${l} closing=${!!l.closing} /></div>` : html`<${Sheet} key=${l.id} l=${l} closing=${!!l.closing} />`))}</div>
  <div class=${cx('cz-toasts', low && 'is-top')} role="status" aria-live="polite">${toasts.value.filter((t) => !low || t.at > low.at).map((t) => html`<div key=${t.id} class=${cx('cz-toast', t.tone && 't-' + t.tone, t.out && 'is-out', t.scene && mascotOn() && 'has-art')}>${t.scene && mascotOn() ? html`<${Art} scene=${t.scene} size=${44} />` : (t.icon || t.tone) && html`<${Icon} n=${t.icon || { bad: 'warning-circle', warn: 'warning', ok: 'check-circle' }[t.tone]} />`}<span>${t.text}</span>${t.acts.map((a) => html`<button type="button" key=${a.label} onClick=${() => { a.run(); toasts.value = toasts.peek().filter((x) => x.id !== t.id); }}>${a.label}</button>`)}</div>`)}</div>`;
}
// 全螢幕看圖：可左右換張、雙指縮放
export function lightbox(items, start = 0) { return sheet(({ close }) => html`<${Light} items=${items} start=${start} close=${close} />`, { bare: true, size: 'full', cls: 'is-light', title: '看圖' }); }
function Light({ items, start, close }) {
  const [i, set] = useState(start), z = useRef({ s: 1, x: 0, y: 0, p: new Map() }), im = useRef(), it = items[i];
  const draw = () => { if (im.current) im.current.style.transform = `translate(${z.current.x}px,${z.current.y}px) scale(${z.current.s})`; };
  useEffect(() => { Object.assign(z.current, { s: 1, x: 0, y: 0 }); draw(); const h = (e) => { if (e.key === 'ArrowRight') set((n) => Math.min(items.length - 1, n + 1)); if (e.key === 'ArrowLeft') set((n) => Math.max(0, n - 1)); }; addEventListener('keydown', h); return () => removeEventListener('keydown', h); }, [i]);
  const mv = (e) => { const o = z.current, a = o.p.get(e.pointerId); if (!a) return; const old = [...o.p.values()].map((q) => ({ ...q })); a.x = e.clientX; a.y = e.clientY; const now = [...o.p.values()]; if (now.length > 1) { const d = (q) => Math.hypot(q[0].x - q[1].x, q[0].y - q[1].y); o.s = Math.max(1, Math.min(8, o.s * d(now) / Math.max(1, d(old)))); } if (o.s > 1 || now.length === 1) { o.x += now[0].x - old[0].x; o.y += (o.s > 1 ? now[0].y - old[0].y : 0); } draw(); };
  const up = (e) => { const o = z.current; o.p.delete(e.pointerId); if (!o.p.size && o.s <= 1.02) { if (o.x < -70 && i < items.length - 1) set(i + 1); else if (o.x > 70 && i > 0) set(i - 1); o.s = 1; o.x = o.y = 0; draw(); } };
  return html`<div class="cz-light" onWheel=${(e) => { const o = z.current; o.s = Math.max(1, Math.min(8, o.s * Math.exp(-e.deltaY / 300))); if (o.s === 1) o.x = o.y = 0; draw(); }} onPointerDown=${(e) => { if (e.target.closest('button')) return; e.currentTarget.setPointerCapture(e.pointerId); z.current.p.set(e.pointerId, { x: e.clientX, y: e.clientY }); }} onPointerMove=${mv} onPointerUp=${up} onPointerCancel=${up} onDblClick=${() => { const o = z.current; o.s = o.s > 1 ? 1 : 2.5; o.x = o.y = 0; draw(); }}><${LightImg} it=${it} r=${im} /><footer><span>${it.caption || ''}</span>${items.length > 1 && html`<small>${i + 1} / ${items.length}</small>`}<${IconBtn} n="x" label="關閉" kind="glass" onClick=${() => close()} /></footer></div>`;
}
function LightImg({ it, r }) { const u = useBlobUrl(it.blobId || it.url || it); return u ? html`<img ref=${r} src=${u} alt=${it.caption || ''} draggable=${false} />` : null; }
export { goBack, inField };
