// 元件共用的小鉤子
import { useState, useEffect, useLayoutEffect, useRef, useCallback, signal } from '../lib.mjs';

export const isPhone = signal(false), isTouch = signal(false), reduced = signal(false);
if (typeof matchMedia === 'function') {
  for (const [s, q] of [[isPhone, '(max-width: 699px)'], [isTouch, '(pointer: coarse)'], [reduced, '(prefers-reduced-motion: reduce)']]) { const m = matchMedia(q); s.value = m.matches; m.addEventListener('change', () => { s.value = m.matches; }); }
}
export const isMac = typeof navigator !== 'undefined' && /Mac|iPhone|iPad/.test(navigator.platform || navigator.userAgent);
export const cx = (...a) => a.flat().filter(Boolean).join(' ');

export function useSize(ref) {
  const [s, set] = useState({ w: 0, h: 0 });
  useLayoutEffect(() => { const el = ref.current; if (!el) return; const r = el.getBoundingClientRect(); set({ w: r.width, h: r.height }); const ro = new ResizeObserver(([e]) => { const { width: w, height: h } = e.contentRect; set((o) => (Math.abs(o.w - w) < 1 && Math.abs(o.h - h) < 1 ? o : { w, h })); }); ro.observe(el); return () => ro.disconnect(); }, []);
  return s;
}
// 每 ms 更新一次的現在時間（畫面不在前景時自動停）
export function useNow(ms = 60000) { const [n, set] = useState(() => new Date()); useEffect(() => { let t; const tick = () => { set(new Date()); t = setTimeout(tick, ms - (Date.now() % ms)); }; const vis = () => { clearTimeout(t); if (!document.hidden) tick(); }; t = setTimeout(tick, ms - (Date.now() % ms)); document.addEventListener('visibilitychange', vis); return () => { clearTimeout(t); document.removeEventListener('visibilitychange', vis); }; }, [ms]); return n; }
export function useDebounced(fn, ms = 300) { const r = useRef(fn), t = useRef(0); r.current = fn; useEffect(() => () => clearTimeout(t.current), []); return useCallback((...a) => { clearTimeout(t.current); t.current = setTimeout(() => r.current(...a), ms); }, [ms]); }
export function useLatest(v) { const r = useRef(v); r.current = v; return r; }
export function useOutside(ref, fn, on = true) { const f = useLatest(fn); useEffect(() => { if (!on) return; const h = (e) => { if (ref.current && !ref.current.contains(e.target)) f.current(e); }; document.addEventListener('pointerdown', h, true); return () => document.removeEventListener('pointerdown', h, true); }, [on]); }
// 非同步載入：const [data, error, reload] = useAsync(() => …, [deps])。帶文字代碼的錯誤（檔案不在、離線、要密碼…）畫面自己會說，不記成程式錯誤
export function useAsync(fn, deps = []) { const [s, set] = useState({}); const [n, again] = useState(0); useEffect(() => { let live = true; set((o) => ({ data: o.data, loading: true })); Promise.resolve().then(fn).then((data) => live && set({ data }), (error) => { if (live) { if (typeof error?.code !== 'string') console.error(error); set({ error }); } }); return () => { live = false; }; }, [...deps, n]); return [s.data, s.error, () => again((x) => x + 1), !!s.loading]; }

// 快捷鍵：'mod+shift+n'（mod＝⌘ 或 Ctrl）。輸入框裡只有帶 mod 或 allowInput 的才會觸發
export function matchKey(e, combo) {
  const p = combo.toLowerCase().split('+'), k = p.pop(), mod = isMac ? e.metaKey : e.ctrlKey;
  if (p.includes('mod') !== mod && !(p.includes('ctrl') && e.ctrlKey)) return false;
  if (p.includes('shift') !== e.shiftKey || p.includes('alt') !== e.altKey) return false;
  const key = e.key.toLowerCase(), code = e.code.toLowerCase();
  return key === k || code === 'key' + k || code === 'digit' + k || (k === 'space' && code === 'space') || (k === 'esc' && key === 'escape');
}
export const inField = (t) => !!t?.closest?.('input,textarea,select,[contenteditable=""],[contenteditable=true]');
export function useHotkey(combo, fn, { allowInput = false, target } = {}) { const f = useLatest(fn); useEffect(() => { const t = target?.current || document, h = (e) => { if (e.isComposing || e.defaultPrevented || !matchKey(e, combo)) return; if (!allowInput && !combo.includes('mod') && inField(e.target)) return; e.preventDefault(); f.current(e); }; t.addEventListener('keydown', h); return () => t.removeEventListener('keydown', h); }, [combo]); }
export const showKey = (combo) => combo.split('+').map((k) => (isMac ? { mod: '⌘', shift: '⇧', alt: '⌥', ctrl: '⌃', enter: '↵', space: '空白' } : { mod: 'Ctrl', shift: 'Shift', alt: 'Alt', enter: 'Enter', space: '空白' })[k] || (k.length === 1 ? k.toUpperCase() : k)).join(isMac ? '' : '+');

// 長按（觸控）或右鍵（滑鼠）：開啟情境選單。回傳要展開到元素上的 props
export function usePress(onMenu, onTap) {
  const s = useRef({}), m = useLatest(onMenu), t = useLatest(onTap);
  return useRef({
    onContextMenu: (e) => { if (!m.current) return; e.preventDefault(); if (!s.current.fired) m.current({ x: e.clientX, y: e.clientY, target: e.currentTarget }); },
    onPointerDown: (e) => { if (e.pointerType === 'mouse') return; const o = s.current; o.x = e.clientX; o.y = e.clientY; o.fired = false; const el = e.currentTarget; clearTimeout(o.t); o.t = setTimeout(() => { if (!m.current) return; o.fired = true; navigator.vibrate?.(8); m.current({ x: o.x, y: o.y, target: el }); }, 480); },
    onPointerMove: (e) => { const o = s.current; if (o.t && Math.hypot(e.clientX - o.x, e.clientY - o.y) > 9) { clearTimeout(o.t); o.t = 0; } },
    onPointerUp: () => { clearTimeout(s.current.t); s.current.t = 0; }, onPointerCancel: () => { clearTimeout(s.current.t); s.current.t = 0; },
    onClick: (e) => { if (s.current.fired) { s.current.fired = false; e.preventDefault(); e.stopPropagation(); return; } t.current?.(e); }
  }).current;
}
// 清單只畫看得到的部分。回傳 { ref, onScroll, start, end, top, total }，用在固定行高的長清單
export function useVirtual(count, rowH, { overscan = 6 } = {}) { const ref = useRef(), [r, set] = useState([0, 40]); const calc = useCallback(() => { const el = ref.current; if (!el) return; const a = Math.max(0, Math.floor(el.scrollTop / rowH) - overscan), b = Math.min(count, Math.ceil((el.scrollTop + el.clientHeight) / rowH) + overscan); set((o) => (o[0] === a && o[1] === b ? o : [a, b])); }, [count, rowH]); useLayoutEffect(() => { calc(); const ro = new ResizeObserver(calc); if (ref.current) ro.observe(ref.current); return () => ro.disconnect(); }, [calc]); return { ref, onScroll: calc, start: r[0], end: Math.min(r[1], count), top: r[0] * rowH, total: count * rowH }; }
// 複製成功會發 chizu:copied，剪貼簿功能才留得住「按按鈕複製」的東西（選字複製瀏覽器自己會發 copy）
// say：複製好之後說的話；瀏覽器不給複製時也會說。不給就自己看回傳值
export async function copyText(text, say) {
  const ok = await toClipboard(text); if (ok) dispatchEvent(new CustomEvent('chizu:copied', { detail: { text } }));
  if (say) import('./overlay.mjs').then((m) => (ok ? m.toast(say, { icon: 'check' }) : m.toast('瀏覽器不讓網頁複製。選起來再按複製就可以。', { tone: 'warn' }))); return ok;
}
async function toClipboard(text) { try { await navigator.clipboard.writeText(text); return true; } catch { const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* 不給複製 */ } t.remove(); return ok; } }
export function download(data, name, mime) { const b = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/octet-stream' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
export const pickFiles = ({ accept = '', multiple = false, capture, folder = false } = {}) => new Promise((ok) => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple; if (folder) i.webkitdirectory = true; if (capture) i.setAttribute('capture', capture); i.style.display = 'none'; i.onchange = () => { ok([...i.files]); i.remove(); }; i.addEventListener('cancel', () => { ok([]); i.remove(); }); document.body.append(i); i.click(); });
export const loadScript = (() => { const done = new Map(); return (src) => { if (!done.has(src)) done.set(src, new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { done.delete(src); no(new Error('載入失敗：' + src)); }; document.head.append(s); })); return done.get(src); }; })();
const styling = new Set();   // 還在下載的樣式
export const loadCSS = (() => { const done = new Map(); return (href) => { if (!done.has(href)) { const p = new Promise((ok) => { if (typeof document === 'undefined') return ok(); const l = document.createElement('link'); l.rel = 'stylesheet'; l.href = href; l.onload = l.onerror = ok; document.head.append(l); }); done.set(href, p); if (typeof document !== 'undefined') { styling.add(p); p.then(() => styling.delete(p)); } } return done.get(href); }; })();
/** 樣式都到齊了就回 null；還在下載就回一個等它們的 Promise（最多等 max 毫秒，網路慢也不會卡住） */
export const stylesReady = (max = 900) => (styling.size ? Promise.race([Promise.all([...styling]), new Promise((ok) => setTimeout(ok, max))]) : null);
