// 播放：一個外框就是一頁。沒有外框時改用「記住的位置」，都沒有就整張看。
import { html, useRef, useState, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { IconBtn, sheet, cx, toast, loadCSS } from '../../core/ui.mjs';
import { createSurface } from '../../canvas/surface.mjs';
import { nodeTypes } from './nodes.mjs';
import { framesOf, subtree } from './doc.mjs';
import { inside } from './session.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
function Player({ s, pages, start, close }) {
  const host = useRef(), f = useRef(), box = useRef(), [i, set] = useState(start), [quiet, setQuiet] = useState(false), idle = useRef(0), touch = useRef(null), go = (n) => set((v) => Math.max(0, Math.min(pages.length - 1, typeof n === 'function' ? n(v) : n)));
  const show = (ms = 0) => { const p = pages[i], c = f.current; if (!c) return; if (p.doc) { c.setDoc(p.doc); c.fit([p.id], { padding: 0, ms }); } else if (p.view) c.setView(p.view, ms); else c.fit(undefined, { ms }); };
  useLayoutEffect(() => {
    const c = f.current = createSurface(host.current, { doc: pages[i].doc || s.surface.getDoc(), nodeTypes: nodeTypes({ ...s, readOnly: true, shots: s.shots, blob: s.blob, surface: null }), readOnly: true, hotkeys: false, grid: null, loadImage: (n) => (n.data.blobId ? s.blob(n.data.blobId) : inside(n.data.src)), label: '播放', insets: { top: 0, right: 0, bottom: 0, left: 0 }, maxZoom: 16 });
    const ro = new ResizeObserver(() => show()); ro.observe(host.current); box.current.focus(); return () => { ro.disconnect(); c.destroy(); f.current = null; };
  }, []);
  useEffect(() => { host.current.classList.remove('is-in'); void host.current.offsetWidth; host.current.classList.add('is-in'); show(pages[i].view ? 500 : 0); }, [i]);
  const wake = () => { setQuiet(false); clearTimeout(idle.current); idle.current = setTimeout(() => setQuiet(true), 2600); };
  useEffect(() => { wake(); return () => clearTimeout(idle.current); }, []);
  const key = (e) => { const n = { ArrowRight: 1, ArrowDown: 1, PageDown: 1, ' ': 1, Enter: 1, ArrowLeft: -1, ArrowUp: -1, PageUp: -1, Backspace: -1 }[e.key]; if (e.target.closest?.('.cnv-present button, video, input') && (e.key === ' ' || e.key === 'Enter')) return; if (n) go((v) => v + n); else if (e.key === 'Home') go(0); else if (e.key === 'End') go(pages.length - 1); else if (e.key === 'f') full(); else if (e.key === 'Escape') close(); else return; e.preventDefault(); e.stopPropagation(); wake(); };
  // 焦點可能停在別的地方（剛從選單打開），所以整個視窗都聽
  const latest = useRef(); latest.current = key; useEffect(() => { const h = (e) => latest.current(e); addEventListener('keydown', h, true); return () => removeEventListener('keydown', h, true); }, []);
  const full = () => (document.fullscreenElement ? document.exitFullscreen() : box.current.requestFullscreen?.())?.catch?.(() => toast('這個瀏覽器不能全螢幕', { tone: 'warn' }));
  // 手指左右滑換頁；兩指還是可以放大看細節
  const down = (e) => { touch.current = e.touches.length === 1 ? { x: e.touches[0].clientX, y: e.touches[0].clientY } : null; }, up = (e) => { const t = touch.current, p = e.changedTouches[0]; touch.current = null; if (!t || !p) return; const dx = p.clientX - t.x, dy = p.clientY - t.y; if (Math.abs(dx) > 60 && Math.abs(dx) > Math.abs(dy) * 1.8) go((v) => v + (dx < 0 ? 1 : -1)); wake(); };
  return html`<div class=${cx('cnv-present', quiet && 'is-quiet')} ref=${box} tabindex="-1" onPointerMove=${wake} onTouchStart=${down} onTouchEnd=${up}><div class="cnv-present-h" ref=${host} />${pages.length > 1 && html`<button type="button" class="cnv-edge is-l" aria-label="上一頁" disabled=${!i} onClick=${() => go(i - 1)} /><button type="button" class="cnv-edge is-r" aria-label="下一頁" disabled=${i === pages.length - 1} onClick=${() => go(i + 1)} />`}
    <div class="cnv-bar cnv-present-b" role="toolbar" aria-label="播放">${pages.length > 1 && html`<${IconBtn} n="chevron-left" label="上一頁" disabled=${!i} onClick=${() => go(i - 1)} /><span aria-live="polite">${i + 1}／${pages.length}</span><${IconBtn} n="chevron-right" label="下一頁" disabled=${i === pages.length - 1} onClick=${() => go(i + 1)} />`}${document.documentElement.requestFullscreen && html`<${IconBtn} n="maximize" label="全螢幕" onClick=${full} />`}<${IconBtn} n="x" label="結束播放" onClick=${() => { if (document.fullscreenElement) document.exitFullscreen(); close(); }} /></div></div>`;
}
export function pagesOf(s) {
  const doc = s.surface.getDoc(), frames = framesOf(doc); if (frames.length) return frames.map((n) => ({ id: n.id, name: n.data.title, doc: subtree(doc, n.id) }));
  const marks = s.obj?.marks || []; return marks.length ? marks.map((m) => ({ id: m.id, name: m.name, view: m.view })) : [{ id: 'all', name: '全部' }];
}
export function present(s, from) { const pages = pagesOf(s); s.surface.endEdit(true); return sheet(({ close }) => html`<${Player} s=${s} pages=${pages} start=${Math.max(0, pages.findIndex((p) => p.id === from))} close=${close} />`, { bare: true, size: 'full', title: '播放', cls: 'cnv-full' }).done; }
