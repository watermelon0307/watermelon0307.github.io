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
// 停下來一會兒之後才跟上的值（打字搜尋、算字數）
export function useSettled(v, ms = 200) { const [x, set] = useState(v); useEffect(() => { const t = setTimeout(() => set(v), ms); return () => clearTimeout(t); }, [v, ms]); return x; }
export function useDebounced(fn, ms = 300) { const r = useRef(fn), t = useRef(0); r.current = fn; useEffect(() => () => clearTimeout(t.current), []); return useCallback((...a) => { clearTimeout(t.current); t.current = setTimeout(() => r.current(...a), ms); }, [ms]); }
export function useLatest(v) { const r = useRef(v); r.current = v; return r; }
export function useOutside(ref, fn, on = true) { const f = useLatest(fn); useEffect(() => { if (!on) return; const h = (e) => { if (ref.current && !ref.current.contains(e.target)) f.current(e); }; document.addEventListener('pointerdown', h, true); return () => document.removeEventListener('pointerdown', h, true); }, [on]); }
// 非同步載入：const [data, error, reload] = useAsync(() => …, [deps])
export function useAsync(fn, deps = []) { const [s, set] = useState({}); const [n, again] = useState(0); useEffect(() => { let live = true; set((o) => ({ data: o.data, loading: true })); Promise.resolve().then(fn).then((data) => live && set({ data }), (error) => { if (live) { console.error(error); set({ error }); } }); return () => { live = false; }; }, [...deps, n]); return [s.data, s.error, () => again((x) => x + 1), !!s.loading]; }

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
// 從主畫面或安裝好的 App 打開，不是在瀏覽器分頁裡
export const inApp = typeof matchMedia === 'function' && (matchMedia('(display-mode: standalone)').matches || navigator.standalone === true);
export const showKey = (combo) => combo.split('+').map((k) => (isMac ? { mod: '⌘', shift: '⇧', alt: '⌥', ctrl: '⌃', enter: '↵', space: '空白' } : { mod: 'Ctrl', shift: 'Shift', alt: 'Alt', enter: 'Enter', space: '空白' })[k] || (k.length === 1 ? k.toUpperCase() : k)).join(isMac ? '' : '+');

// 觸控時，按住不放只會有一種結果：開選單、開始拖、開始滑。先成立的那個把其他的取消
const holds = new Set();
export const holdOn = (cancel) => { holds.add(cancel); return () => holds.delete(cancel); };
export const claimHold = (me) => { for (const h of [...holds]) if (h !== me) h(); holds.clear(); };

// 長按（觸控）或右鍵（滑鼠）：開啟情境選單。回傳要展開到元素上的 props
// 長按打開的選單常常就長在手指底下：放開的那一下不能算是點了它
function eatTap() {
  const stop = (e) => { if (e.cancelable) e.preventDefault(); e.stopPropagation(); }, off = () => { removeEventListener('touchend', stop, true); removeEventListener('click', stop, true); }, end = () => setTimeout(off, 60);
  addEventListener('touchend', stop, { capture: true, passive: false }); addEventListener('click', stop, true); addEventListener('pointerup', end, { capture: true, once: true }); addEventListener('pointercancel', end, { capture: true, once: true }); setTimeout(off, 8000);
}
export function usePress(onMenu, onTap) {
  const s = useRef({}), m = useLatest(onMenu), t = useLatest(onTap);
  return useRef({
    onContextMenu: (e) => { if (!m.current) return; e.preventDefault(); if (!s.current.fired) m.current({ x: e.clientX, y: e.clientY, target: e.currentTarget }); },
    onPointerDown: (e) => { const o = s.current; o.fired = false; if (e.pointerType === 'mouse') return; o.x = e.clientX; o.y = e.clientY; const el = e.currentTarget; o.stop ||= () => { clearTimeout(o.t); o.t = 0; o.off?.(); }; o.stop(); o.off = holdOn(o.stop); o.t = setTimeout(() => { if (!m.current) return; o.fired = true; claimHold(o.stop); eatTap(); navigator.vibrate?.(8); m.current({ x: o.x, y: o.y, target: el }); }, 480); },
    onPointerMove: (e) => { const o = s.current; if (o.t && Math.hypot(e.clientX - o.x, e.clientY - o.y) > 9) o.stop(); },
    onPointerUp: () => s.current.stop?.(), onPointerCancel: () => s.current.stop?.(),
    onClick: (e) => { if (s.current.fired) { s.current.fired = false; e.preventDefault(); e.stopPropagation(); return; } t.current?.(e); }
  }).current;
}
// 清單只畫看得到的部分。回傳 { ref, onScroll, start, end, top, total }，用在固定行高的長清單
export function useVirtual(count, rowH, { overscan = 6 } = {}) { const ref = useRef(), [r, set] = useState([0, 40]); const calc = useCallback(() => { const el = ref.current; if (!el) return; const a = Math.max(0, Math.floor(el.scrollTop / rowH) - overscan), b = Math.min(count, Math.ceil((el.scrollTop + el.clientHeight) / rowH) + overscan); set((o) => (o[0] === a && o[1] === b ? o : [a, b])); }, [count, rowH]); useLayoutEffect(() => { calc(); const ro = new ResizeObserver(calc); if (ref.current) ro.observe(ref.current); return () => ro.disconnect(); }, [calc]); return { ref, onScroll: calc, start: r[0], end: Math.min(r[1], count), top: r[0] * rowH, total: count * rowH }; }
export async function copyText(text) { try { await navigator.clipboard.writeText(text); return true; } catch { const t = document.createElement('textarea'); t.value = text; t.style.cssText = 'position:fixed;opacity:0'; document.body.append(t); t.select(); let ok = false; try { ok = document.execCommand('copy'); } catch { /* 不給複製 */ } t.remove(); return ok; } }
export function download(data, name, mime) { const b = data instanceof Blob ? data : new Blob([data], { type: mime || 'application/octet-stream' }), a = document.createElement('a'); a.href = URL.createObjectURL(b); a.download = name; document.body.append(a); a.click(); a.remove(); setTimeout(() => URL.revokeObjectURL(a.href), 30000); }
export const pickFiles = ({ accept = '', multiple = false, capture } = {}) => new Promise((ok) => { const i = document.createElement('input'); i.type = 'file'; i.accept = accept; i.multiple = multiple; if (capture) i.setAttribute('capture', capture); i.style.display = 'none'; i.onchange = () => { ok([...i.files]); i.remove(); }; i.addEventListener('cancel', () => { ok([]); i.remove(); }); document.body.append(i); i.click(); });
export const loadScript = (() => { const done = new Map(); return (src) => { if (!done.has(src)) done.set(src, new Promise((ok, no) => { const s = document.createElement('script'); s.src = src; s.onload = ok; s.onerror = () => { done.delete(src); no(new Error('載入失敗：' + src)); }; document.head.append(s); })); return done.get(src); }; })();
// 獨立入口可能已開始載入樣式。共用同一份請求和完成訊號，失敗時再用一般方式載入。
export const loadCSS = (() => {
  const done = new Map();
  return href => {
    if (!done.has(href)) done.set(href, new Promise(ok => {
      const load = () => {
        const link = document.createElement('link');
        link.rel = 'stylesheet';
        link.href = href;
        link.onload = ok;
        // 失敗的樣式不能永遠被視為已載入。仍讓原有呼叫者自行決定是否需要攔下畫面。
        link.onerror = e => { done.delete(href); link.remove(); ok(e); };
        document.head.append(link);
      };
      const early = document.head.querySelector?.('link[data-cz-style]');
      if (early?.href !== href) return load();
      if (early.dataset.czStyle === 'ready') return ok();
      early.addEventListener('load', ok, {once:true});
      early.addEventListener('error', load, {once:true});
    }));
    return done.get(href);
  };
})();
