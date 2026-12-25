// 畫布的共用外框：底部工具列、筆的設定、選取時的浮動小列、縮放。便利貼牆、參考板都放在這裡面，只給自己的節點和按鈕。
//   <CanvasPane doc save={(next, { patches, label })=>…} tools={['select','sticky','text','pen','link','frame']} sel={(sel, api)=>小列的按鈕} surface={引擎選項} api={ref} onReady blank />
//   save 收到的是套用後的整份文件；同一次操作只會叫一次。文件從外面變了（復原、同步）會自己跟上，鏡頭不動。
import { html, useState, useRef, useEffect } from '../core/lib.mjs';
import { store } from '../core/store.mjs';
import { settings } from '../core/settings.mjs';
import { loadCSS, useLatest, isTouch, isPhone, IconBtn, Icon, Btn, menu, cx } from '../core/ui.mjs';
import { createSurface, applyPatches } from './surface.mjs';

const TOOL = { select: ['mouse-pointer-2', '選取'], sticky: ['sticky-note', '便利貼'], image: ['image-plus', '圖片'], text: ['type', '文字'], pen: ['pencil', '筆'], link: ['spline', '連線'], frame: ['frame', '框起來'], shape: ['square', '方框'], arrow: ['arrow-up-right', '箭頭'] };
export const INKS = ['ink', 'strawberry-ink', 'caramel-ink', 'matcha-ink', 'sea-ink', 'taro-ink'];
const PENS = [['pen', 'pen-tool', '鋼筆'], ['marker', 'pencil', '麥克筆'], ['highlighter', 'highlighter', '螢光筆'], ['eraser', 'eraser', '橡皮擦']], SIZES = [3, 6, 12];
const ready = () => Promise.all(['./canvas.css', './pane.css'].map((f) => loadCSS(new URL(f, import.meta.url).href)));

export function CanvasPane(props) {
  const { doc, tools = ['select', 'text', 'pen'], sel, more, label, api, children } = props, host = useRef(), sf = useRef(), bar = useRef(), p = useLatest(props), cur = useRef(doc), mine = useRef(null), [tool, setTool] = useState({ name: 'select' }), [, tick] = useState(0), [open, setOpen] = useState(false);
  useEffect(() => {
    let s, dead = false; const offs = [], root = document.documentElement; root.dataset.canvas = '';
    ready().then(() => {
      if (dead) return; const o = p.current;
      s = sf.current = createSurface(host.current, { doc: cur.current, label, grid: { type: 'dots', size: 24 }, insets: { top: 16, right: 16, bottom: isPhone.peek() ? 146 : 80, left: 16 }, edgeDefaults: { kind: 'curve', arrow: 'end', color: 'ink-2', width: 2 }, onUndo: () => store.undo(), onRedo: () => store.redo(), ...o.surface,
        onChange: (patches, x) => { const next = applyPatches(cur.current, patches); cur.current = mine.current = { ...next, view: s.view }; p.current.save(cur.current, { patches, label: x.label }); },
        onTool: (name, t) => { setTool(t); setOpen(false); }, onContext: (e) => p.current.onContext?.(e, s), onBlank: (e) => p.current.onBlank?.(e, s), onOpen: (n) => p.current.onOpen?.(n, s), onView: (v) => p.current.onView?.(v), onDropExternal: (d, at, x) => p.current.onDrop?.(d, at, x, s) });
      offs.push(s.on('select', () => tick((n) => n + 1)), s.on('edit', () => tick((n) => n + 1)), s.on('change', () => tick((n) => n + 1)), s.on('selbox', place)); if (!isPhone.peek()) s.zoomBar(); if (api) api.current = s; setReady(true);
      if (!cur.current.view) requestAnimationFrame(() => !dead && s.fit(null, { maxZoom: 1, minZoom: 0.3 })); p.current.onReady?.(s);
    });
    // 浮動小列貼在選取框上方；太靠上就改到下面
    const place = (r) => { const el = bar.current; if (!el) return; const hide = !r || r.busy || r.editing; el.classList.toggle('is-off', hide); if (hide) return; const W = host.current.clientWidth, H = host.current.clientHeight, w = el.offsetWidth, h = el.offsetHeight, up = r.y - h - 14, y = up > 8 ? up : Math.min(H - h - 84, r.y + r.h + 14); el.style.transform = `translate(${Math.round(Math.max(8, Math.min(W - w - 8, r.x + r.w / 2 - w / 2)))}px, ${Math.round(Math.max(8, y))}px)`; };
    return () => { dead = true; delete root.dataset.canvas; offs.forEach((f) => f?.()); s?.destroy(); sf.current = null; if (api) api.current = null; };
  }, []);
  const [on, setReady] = useState(false);
  useEffect(() => { const s = sf.current; if (!s || doc === mine.current) return; if (same(doc, cur.current)) { cur.current = { ...doc, view: s.view }; return; } cur.current = doc; s.setDoc({ ...doc, view: s.view }, { keepView: true }); }, [doc, on]);
  useEffect(() => { if (on) document.documentElement.dataset.canvas = open ? 'pen' : ''; }, [open, on]);
  const s = sf.current, put = (n, opts) => { const v = s.view; s.setTool('select'); return s.add({ ...n, x: v.x - n.w / 2, y: v.y - n.h / 2 }, { select: true, ...opts }); }, act = {
    select: () => s.setTool('select'), pen: () => { if (tool.name === 'pen' || tool.name === 'eraser') setOpen(!open); else { usePen({}); setTimeout(() => setOpen(true)); } }, link: () => s.setTool('connect'), text: () => s.setTool('text'),
    arrow: () => s.setTool('connect'), shape: () => s.setTool('shape', { shape: 'rect' }), frame: () => put({ type: 'frame', w: 460, h: 340, z: -1, data: { title: '' }, parentId: null }, { edit: true }), sticky: () => p.current.addSticky?.(s), image: () => p.current.addImage?.(s)
  }, pen = settings.get('canvas.pen', { brush: 'pen', color: 'ink', size: 3 });
  const usePen = (x) => { const v = { ...pen, ...x }; settings.set('canvas.pen', v); if (v.brush === 'eraser') s.setTool('eraser', { size: 22, keep: true }); else s.setTool('pen', { brush: v.brush, color: v.brush === 'highlighter' && v.color === 'ink' ? 'cheese' : v.color, size: v.brush === 'highlighter' ? v.size * 5 : v.size, keep: true }); };
  const isOn = (t) => ({ select: ['select', 'hand', 'marquee', 'lasso'], pen: ['pen', 'eraser'], link: ['connect'], arrow: ['connect'] })[t]?.includes(tool.name) || tool.name === t, picked = on && s ? s.selection : null, tools2 = picked && (picked.ids.length || picked.edges.length) && sel ? sel(picked, s) : null;
  return html`<div class="cvp"><div class="cvp-h" ref=${host} />
    <div class=${cx('cvp-sel', !tools2 && 'is-none')} ref=${bar} role="toolbar" aria-label="選取的內容">${tools2}</div>
    ${on && open && html`<div class="cvp-pen" role="group" aria-label="筆">${PENS.map(([v, n, name]) => html`<${IconBtn} key=${v} n=${n} label=${name} on=${pen.brush === v} onClick=${() => usePen({ brush: v })} />`)}<hr />${pen.brush !== 'eraser' && html`${SIZES.map((v) => html`<button type="button" key=${v} class=${cx('cvp-sz', pen.size === v && 'is-on')} aria-label=${`粗細 ${v}`} aria-pressed=${pen.size === v} onClick=${() => usePen({ size: v })}><i style=${{ width: v + 3 + 'px', height: v + 3 + 'px' }} /></button>`)}<hr />${INKS.map((c, i) => html`<button type="button" key=${c} class=${cx('cvp-ink', pen.color === c && 'is-on')} aria-label=${['黑', '莓', '橘', '綠', '藍', '紫'][i] + '色'} aria-pressed=${pen.color === c} onClick=${() => usePen({ color: c })}><i style=${{ background: `var(--${c})` }} /></button>`)}`}</div>`}
    ${on && html`<div class="cvp-bar" role="toolbar" aria-label="畫布工具">${tools.map((t) => html`<${IconBtn} key=${t} n=${TOOL[t][0]} label=${TOOL[t][1]} on=${isOn(t)} aria-pressed=${!!isOn(t)} onClick=${act[t]} />`)}${more && html`<hr /><${IconBtn} n="ellipsis" label="更多" onClick=${(e) => menu(e.currentTarget, more(s))} />`}</div>`}
    ${children}</div>`;
}
// 同一份內容就不要重設，免得打到一半的字被蓋掉
const same = (a, b) => a.nodes.length === b.nodes.length && (a.edges || []).length === (b.edges || []).length && JSON.stringify([a.nodes, a.edges || []]) === JSON.stringify([b.nodes, b.edges || []]);
/** 對齊、分布、整理的選單；一次選很多個時用 */
export const arrangeMenu = (s) => [{ label: '排整齊', icon: 'layout-grid', run: () => s.tidy('grid') }, { label: '靠左對齊', icon: 'align-left', run: () => s.align('left') }, { label: '靠上對齊', icon: 'align-vertical-justify-start', run: () => s.align('top') }, { label: '一樣大', icon: 'maximize-2', run: () => s.matchSize() }, '-', { label: '群組', icon: 'group', run: () => s.group() }, { label: '解散群組', icon: 'ungroup', run: () => s.ungroup() }];
export const orderMenu = (s) => [{ label: '移到最上層', icon: 'bring-to-front', run: () => s.order('front') }, { label: '移到最下層', icon: 'send-to-back', run: () => s.order('back') }];
