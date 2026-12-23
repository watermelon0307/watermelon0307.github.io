// <InkPad>：可以放在任何地方的手寫板（筆記、手帳、便利貼、畫布、表單）。
//   value    { strokes, h?, paper?, tone?, bg? }，和筆記的 ink 區塊同一份資料；沒有就給 null
//   onChange(新的 value, { label })  停筆後才叫（連著寫的幾筆合成一次），離開畫面、收起來時會先送出
//   paper    '' 空白 'line' 橫線 'grid' 方格 'dot' 點陣 'cornell' 'staff' 'plan'；不給就用 value.paper
//   tools    'mini' 筆三支＋橡皮（預設）　'full' 再加螢光筆、套索、打字、直尺　false 不顯示（自己用 apiRef.setTool 控制）
//   readOnly 只看　tone 'auto'|'white'|'cream'|'dark'|'clear'（clear＝透明，疊在別的東西上面）
//   height   'fit' 照紙的高（預設）　'fill' 填滿外框　數字＝固定像素
//   grow     寫到底自動變長　finger 'draw' 手指一定可以寫（簽名用）　label 給報讀器的名稱　hint 空白時的提示
//   apiRef.current = { undo, redo, canUndo, canRedo, clear, setTool, toImage({ width, tone }) → Blob, toSVG() → 字串, flush, count, sheet }
import { html, useRef, useState, useEffect, useLayoutEffect } from '../../core/lib.mjs';
import { IconBtn, cx } from '../../core/ui.mjs';
import { Sheet } from './engine/sheet.mjs';
import { hOf } from './engine/paper.mjs';
import { lowest } from './engine/strokes.mjs';
import { Palette, boxNow, toolOf, useTool, askClear } from './box.mjs';
import { SelectBar } from './selbar.mjs';
import { settings } from '../../core/settings.mjs';
import { loadCSS } from '../../core/ui/hooks.mjs';
loadCSS(new URL('./ink.css', import.meta.url).href);

const MINI = ['pen0', 'pen1', 'pen2', 'rubber'], FULL = ['pen0', 'pen1', 'pen2', 'light', 'rubber', 'lasso', 'text'], REST = 420;
const pageOf = (v, { paper, tone, h }) => ({ id: 'pad', strokes: v?.strokes || [], h: v?.h || h, paper: paper ?? v?.paper ?? '', tone: tone && tone !== 'clear' ? tone : v?.tone, bg: v?.bg });

export function InkPad({ value, onChange, paper, tools = 'mini', readOnly = false, tone, height = 'fit', grow = false, finger, label = '手寫板', hint = '', apiRef, class: cls, onEmptyChange }) {
  const box = useRef(), host = useRef(), sheet = useRef(null), sent = useRef(value), latest = useRef({}), timer = useRef(0), own = useRef(null), items = tools === 'full' ? FULL : MINI, [tool, setTool] = useTool(items), [, tick] = useState(0), [sel, setSel] = useState(null);
  const start = typeof height === 'number' ? 400 : 420, count = sheet.current?.pages[0]?.strokes.length ?? value?.strokes?.length ?? 0; latest.current = { onChange, value };
  // 連著寫的時候不要每一筆都存一次；停筆、離開、收起來再送
  const flush = () => { clearTimeout(timer.current); timer.current = 0; const s = sheet.current, p = s?.pages[0]; if (!p || p.strokes === sent.current?.strokes) return; const { id, tone: t, ...rest } = p, next = { ...latest.current.value, ...rest, h: Math.max(rest.h, hOf(lowest(p.strokes) + 30)), paper: latest.current.value?.paper ?? rest.paper }; sent.current = next; latest.current.onChange?.(next, { label: s.past.at(-1)?.label || '手寫' }); };
  useLayoutEffect(() => {
    const fill = () => (height === 'fit' ? 0 : ((box.current?.clientHeight || 0) / (box.current?.clientWidth || 1)) * 1000), later = () => { clearTimeout(timer.current); timer.current = setTimeout(flush, REST); };
    const s = sheet.current = new Sheet(host.current, { box: box.current, width: () => box.current?.clientWidth || 0, clear: tone === 'clear', readOnly, grow, finger, minRows: fill, onChange: later, onState: () => tick((n) => n + 1), onSelect: (x) => setSel(x ? { x, at: x.rect } : null), paintBg: async (p, w) => (await import('./backdrop.mjs')).paintBackdrop(p, w) });
    s.setPages([pageOf(value, { paper, tone, h: start })]); s.need();
    const hide = () => document.hidden && flush(); addEventListener('pagehide', flush); document.addEventListener('visibilitychange', hide);
    return () => { flush(); removeEventListener('pagehide', flush); document.removeEventListener('visibilitychange', hide); s.destroy(); sheet.current = null; };
  }, [readOnly, tone === 'clear', grow, height]);
  useLayoutEffect(() => { sheet.current?.setTool(own.current || toolOf(boxNow(), tool)); });
  const pick = (id) => { own.current = null; setTool(id); };
  // 外面換了內容（復原、同步、換一則）才重放；自己送出去的不用
  useEffect(() => { const s = sheet.current; if (!s || timer.current) return; const now = s.pages[0], next = pageOf(value, { paper, tone, h: start }); if (value?.strokes === sent.current?.strokes && now.paper === next.paper && now.tone === next.tone && now.bg === next.bg) return; if (value?.strokes === now.strokes || value === sent.current) s.show([{ ...now, ...next }]); else s.setPages([next]); sent.current = value; }, [value, paper, tone]);
  useEffect(() => { onEmptyChange?.(!count); }, [!count]);
  const clear = async () => { const s = sheet.current, p = s.pages[0]; if (p.strokes.length && (await askClear(p.strokes.length))) s.commit([{ ...p, strokes: [] }], '擦掉整頁'); };
  if (apiRef) apiRef.current = {
    undo: () => sheet.current?.undo(), redo: () => sheet.current?.redo(), canUndo: !!sheet.current?.past.length, canRedo: !!sheet.current?.next.length, clear, flush, count, get sheet() { return sheet.current; },
    setTool: (t) => { if (typeof t === 'string') pick(t); else sheet.current?.setTool(own.current = { kind: 'draw', ...t }); }, toImage: async (o) => (await import('./export.mjs')).toImage(sheet.current.pages[0], o), toSVG: async (o) => (await import('./export.mjs')).toSVG(sheet.current.pages[0], o)
  };
  settings.get('ink.box'); const s = sheet.current, key = (e) => { if (readOnly || !(e.ctrlKey || e.metaKey) || e.target.closest?.('textarea')) return; const k = e.key.toLowerCase(); if (k === 'z' || k === 'y') { e.preventDefault(); e.stopPropagation(); if (k === 'y' || e.shiftKey) s.redo(); else s.undo(); } };
  return html`<div class=${cx('ik-pad', typeof height === 'number' && 'is-fixed', height === 'fill' && 'is-fill', tone === 'clear' && 'is-clear', cls)} onKeyDown=${key}>
    <div class="ik-pad-in" ref=${box} style=${typeof height === 'number' ? { height: height + 'px' } : null}><div ref=${host} tabindex=${readOnly ? undefined : 0} role="img" aria-label=${count ? `${label}，${count} 筆` : `${label}，空白`}></div>${!count && hint && html`<p class="ik-hint" aria-hidden="true">${hint}</p>`}${sel && html`<${SelectBar} sel=${sel.x} at=${sel.at} />`}</div>
    ${!readOnly && tools && html`<${Palette} dir="row" class="is-pad" tool=${tool} onTool=${pick} items=${items} onClear=${count ? clear : null}><span class="ik-grow"></span>${tools === 'full' && html`<${IconBtn} n="ruler" label="直尺" on=${!!s?.ruler} onClick=${() => s.toggleRuler()} />`}<${IconBtn} n="undo-2" label="復原" disabled=${!s?.past.length} onClick=${() => s.undo()} /><${IconBtn} n="redo-2" label="重做" disabled=${!s?.next.length} onClick=${() => s.redo()} /></${Palette}>`}</div>`;
}
export default InkPad;
