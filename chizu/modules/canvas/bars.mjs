// 上面一條（名字、復原、縮放、分享）和下面一條（工具）。畫筆的顏色粗細只有在畫的時候才出現。
import { html } from '../../core/lib.mjs';
import { Icon, IconBtn, Btn, EditText, Slider, Toggle, menu, popover, toast, headEnd, headStart, showKey, pickFiles, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { route } from '../../core/router.mjs';
import { titleOf, routeOf } from '../../core/registry.mjs';
import { Tool, Swatches, Sizes, PopTitle } from './parts.mjs';
import { openShapes, openInsert, addFiles } from './insert.mjs';
import { framesOf } from './doc.mjs';
import { pair } from './live.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const later = (file, name) => (...a) => import(file).then((m) => m[name](...a));
export const openExport = later('./export.mjs', 'openExport'), present = later('./present.mjs', 'present'), openTimeline = later('./timeline.mjs', 'openTimeline'), shareLive = later('./together.mjs', 'shareLive');

// ── 上面 ──
export async function removeCanvas(o, back) { store.remove(o.id, { label: `刪除畫布「${titleOf(o)}」` }); toast(`「${titleOf(o)}」已移到垃圾桶`, { undo: true, icon: 'trash' }); back?.(); }
export function copyCanvas(o) { const n = store.create('canvas', { title: titleOf(o) + '（副本）', doc: structuredClone(o.doc), mode: o.mode, grid: o.grid, dir: o.dir, count: o.count, source: o.source || '', ...(o.textStyle ? { textStyle: o.textStyle } : {}), ...(o.autoLayout === false ? { autoLayout: false } : {}) }, { label: '複製畫布' }); toast('多了一份一樣的', { icon: 'copy' }); return n; }
function moreItems(s, { back, go, small, tight, extraItems }) {
  const o = s.obj, ro = s.readOnly, words = route.peek().id === 'flowroom', side = (v) => () => { s.panel.value = s.panel.peek() === v ? null : v; }, set = (patch, label) => store.update(s.id, patch, { label }), grid = o.grid ?? 'dots';
  return [
    ...(extraItems?.() || []), tight && { label: '分享、匯出', icon: 'share', run: () => openExport(s) }, (tight || extraItems) && '-',
    { label: '圖層', icon: 'layers', run: side('layers') }, { label: '找畫布上的字', icon: 'search', keys: small ? undefined : 'mod+f', run: side('find') }, { label: '記住的位置', icon: 'bookmark', run: side('marks') }, { label: '以前的版本', icon: 'history', run: side('versions') }, '-',
    { label: '播放外框', icon: 'presentation', run: () => present(s) }, { label: '重播畫的過程', icon: 'clapperboard', run: () => openTimeline(s) }, !ro && !pair.peek() && { label: '和另一台一起畫', icon: 'users', run: () => { s.flush(); shareLive(s.id); } }, '-',
    !ro && { label: '格線', icon: 'grid-3x3', sub: [['dots', '點'], ['lines', '方格'], ['iso', '等距（斜的）'], ['none', '不要']].map(([v, label]) => ({ label, checked: grid === v, run: () => { set({ grid: v }, '換格線'); s.surface.setOptions({ grid: s.grid() }); } })).concat(['-', { label: '東西對齊格線', checked: !!o.snapGrid, run: () => { set({ snapGrid: !o.snapGrid }, '對齊格線'); s.surface.setOptions({ snap: { objects: true, gaps: true, grid: !o.snapGrid } }); } }]) },
    !small && { label: '滾輪', icon: 'mouse', sub: [['pan', '移動畫面（⌘ 加滾輪縮放）'], ['zoom', '直接縮放']].map(([v, label]) => ({ label, checked: settings.peek('canvas.wheel', 'pan') === v, run: () => { settings.set('canvas.wheel', v); s.surface.setOptions({ wheel: v }); } })) },
    !ro && { label: '排整齊', icon: 'wand-2', run: () => { if (!s.relayout()) s.surface.tidy('grid'); s.surface.fit(); } }, !ro && { label: '匯入檔案', icon: 'folder-input', run: async () => { const f = await pickFiles({ accept: '.json,.excalidraw,.tldr,.canvas,.mmd,.mermaid,.md,.txt,image/*', multiple: true }); if (f.length) addFiles(s, f).catch((e) => s.fail(e)); } }, '-',
    !small && { label: '快速鍵', icon: 'keyboard', run: openKeys }, { label: words ? '在畫布打開' : '用文字編輯', icon: words ? 'bezier-curve' : 'text-cursor-input', run: () => { s.flush(); go((words ? '#/canvas/' : '#/flowroom/') + s.id); } }, { label: '複製整張畫布', icon: 'copy', run: () => { s.flush(); go(routeOf(copyCanvas(s.obj))); } }, back && { label: '刪除畫布', icon: 'trash', danger: true, run: () => removeCanvas(o, back) }
  ];
}
function openKeys() {
  const K = [['V', '選取'], ['H', '移動畫面（或按住空白鍵）'], ['P', '筆'], ['E', '橡皮擦'], ['R', '形狀'], ['T', '文字'], ['N', '便利貼'], ['C', '連線'], ['mod+z', '復原'], ['mod+shift+z', '重做'], ['mod+c', '複製'], ['mod+d', '再來一份'], ['mod+g', '組成群組'], ['mod+a', '全部選起來'], ['mod+f', '找字'], ['Tab', '心智圖、流程圖：長下一個'], ['Enter', '心智圖、流程圖：長同層'], ['Esc', '取消、放開']];
  popover(null, ({ close }) => html`<div class="cnv-panel"><${PopTitle} close=${close}>快速鍵</${PopTitle}><dl class="cnv-keys">${K.map(([k, v]) => html`<div key=${k}><dt><kbd class="cz-kbd">${/\+/.test(k) ? showKey(k) : k}</kbd></dt><dd>${v}</dd></div>`)}</dl></div>`, { width: 360, cls: 'cnv-pop' });
}
function Zoom({ s }) {
  const z = Math.round(s.zoom.value * 100), f = s.surface;
  return html`<button type="button" class="cnv-zoom" aria-label=${`縮放，現在 ${z}%`} title="縮放" onClick=${(e) => menu(e.currentTarget, [{ label: '放大', icon: 'zoom-in', keys: 'mod+=', run: () => f.zoomIn() }, { label: '縮小', icon: 'zoom-out', keys: 'mod+-', run: () => f.zoomOut() }, { label: '原本大小', icon: 'square', keys: 'mod+0', run: () => f.zoomTo(1) }, '-', { label: '看全部', icon: 'maximize', run: () => f.fit() }, s.sel.peek().ids.length > 0 && { label: '看選到的', icon: 'scan', run: () => f.fit(s.sel.peek().ids) }])}>${z}%</button>`;
}
/** tight：這一格不寬，次要的收進「更多」，名字才看得到 */
export function TopBar({ s, o, pane, back, small, tight, extra, extraItems }) {
  const [undo, redo] = s.hist.value, f = s.surface; s.rev.value;
  const frames = f ? framesOf(f.getDoc()).length : 0;
  return html`<header class="cnv-top cnv-ui" data-cv-keep>
    <div class="cnv-bar">${headStart.value && !back && html`<${headStart.value} />`}${back && html`<${IconBtn} n="chevron-left" label="回畫布清單" onClick=${() => back()} />`}<${EditText} class="cnv-title" value=${o.title || ''} placeholder="未命名的畫布" onSave=${(title) => store.update(s.id, { title }, { label: '改畫布名稱' })} />${s.readOnly && html`<${Icon} n="lock" size=${16} title="鎖定中，只能看" />`}<${IconBtn} n="ellipsis" label="更多" onClick=${(e) => menu(e.currentTarget, moreItems(s, { back, go: pane.go, small, tight, extraItems }))} /></div>
    <span class="sp" />${pair.value?.id === s.id && html`<button type="button" class="cnv-peers is-far" aria-label=${`正在和「${pair.value.name}」一起畫`} onClick=${(e) => menu(e.currentTarget, [{ label: '停止一起畫', icon: 'unplug', run: () => pair.peek()?.stop() }], { title: `和「${pair.value.name}」一起畫` })}><${Icon} n="users" size=${16} />${!small && !tight && pair.value.name}</button>`}${s.peers.value > 0 && !small && html`<span class="cnv-peers" title="這台裝置上還有別的視窗開著同一張，改動會即時出現"><${Icon} n="app-window" size=${16} />${s.peers.value + 1} 個視窗</span>`}
    <div class="cnv-bar">${!s.readOnly && html`<${IconBtn} n="undo-2" label="復原" disabled=${!undo} onClick=${() => f.undo()} />${(redo || !(small || tight)) && html`<${IconBtn} n="redo-2" label="重做" disabled=${!redo} onClick=${() => f.redo()} />`}`}${!small && !tight && html`<${Zoom} s=${s} />`}${frames > 1 && !small && !tight && html`<${IconBtn} n="presentation" label="播放" onClick=${() => present(s)} />`}${extra}${!tight && html`<${IconBtn} n="share" label="分享、匯出" onClick=${() => openExport(s)} />`}${headEnd.value && html`<${headEnd.value} />`}</div></header>`;
}

// ── 畫筆 ──
const BRUSH = [['pen', '鋼筆', 'pen'], ['marker', '麥克筆', 'pen-line'], ['pencil', '鉛筆', 'pencil'], ['highlighter', '螢光筆', 'highlighter']], SIZE = { pen: [2.5, 4, 8], marker: [6, 10, 18], pencil: [1.5, 2.5, 5], highlighter: [14, 22, 34], eraser: [10, 24, 48] };
const COLORS = ['ink', 'red', 'caramel', 'cheese', 'matcha', 'sea', 'taro'];
export const penOf = () => ({ brush: 'pen', color: 'ink', sizes: {}, colors: {}, fix: true, eraser: 24, ...settings.peek('canvas.pen', {}) });
export function usePen(s, patch = {}) { const p = { ...penOf(), ...patch }; settings.set('canvas.pen', p); const color = p.colors[p.brush] || (p.brush === 'highlighter' ? 'cheese' : 'ink'); s.surface.setTool('pen', { brush: p.brush, size: p.sizes[p.brush] || SIZE[p.brush][1], color, fix: p.fix ? undefined : false }); }
function PenBar({ s, small }) {
  const tool = s.tool.value.name, p = { ...penOf(), ...settings.get('canvas.pen', {}) }, on = tool === 'pen', color = p.colors[p.brush] || (p.brush === 'highlighter' ? 'cheese' : 'ink');
  const erase = (size = p.eraser) => { settings.set('canvas.pen', { ...p, eraser: size }); s.surface.setTool('eraser', { size }); };
  const kinds = (e) => menu(e.currentTarget, BRUSH.map(([v, label, icon]) => ({ label, icon, checked: p.brush === v, run: () => usePen(s, { brush: v }) })));
  const thick = (at) => popover(at, () => html`<div class="cnv-panel"><${PopTitle}>粗細</${PopTitle}><${PenSize} s=${s} /></div>`, { width: 260, cls: 'cnv-pop' });
  return html`<div class="cnv-bar cnv-pen cnv-ui" data-cv-keep role="toolbar" aria-label="畫筆">
    ${small ? html`<${Tool} n=${BRUSH.find((b) => b[0] === p.brush)[2]} label="換筆" on=${on} onClick=${(e) => (on ? kinds(e) : usePen(s))} />` : BRUSH.map(([v, l, n]) => html`<${Tool} key=${v} n=${n} label=${l} on=${on && p.brush === v} onClick=${() => usePen(s, { brush: v })} />`)}
    <${Tool} n="eraser" label="橡皮擦" on=${tool === 'eraser'} onClick=${() => erase()} />${!small && html`<${Tool} n="lasso" label="圈選" on=${tool === 'lasso'} onClick=${() => s.surface.setTool('lasso')} /><${Tool} n="spline" label="曲線" on=${tool === 'path'} onClick=${() => s.surface.setTool('path', { color: color, style: { stroke: color, strokeWidth: 3 } })} />`}<i class="cnv-sep" />
    ${tool === 'eraser' ? html`<${Sizes} label="橡皮擦大小" value=${p.eraser} options=${SIZE.eraser.map((v, i) => [v, ['小', '中', '大'][i], [7, 13, 20][i]])} onPick=${erase} />` : html`<div class="cnv-ink" role="radiogroup" aria-label="筆的顏色">${COLORS.slice(0, small ? 5 : 7).map((c) => html`<button type="button" role="radio" key=${c} aria-checked=${color === c} aria-label=${c} class=${color === c ? 'is-on' : ''} style=${{ '--c': `var(--${c})` }} onClick=${() => usePen(s, { colors: { ...p.colors, [p.brush]: c } })} />`)}</div>${!small && html`<${Sizes} label="筆的粗細" value=${p.sizes[p.brush] || SIZE[p.brush][1]} options=${SIZE[p.brush].map((v, i) => [v, ['細', '中', '粗'][i], [5, 9, 14][i]])} onPick=${(v) => usePen(s, { sizes: { ...p.sizes, [p.brush]: v } })} />`}`}
    <${Tool} n="sliders-horizontal" label="更多" onClick=${({ currentTarget: at }) => (small ? menu(at, [{ label: '粗細與顏色', icon: 'circle', run: () => thick(at) }, { label: '圈選', icon: 'lasso', run: () => s.surface.setTool('lasso') }, { label: '曲線', icon: 'spline', run: () => s.surface.setTool('path', { style: { stroke: color, strokeWidth: 3 } }) }, '-', { label: '畫完停一下，自動變整齊', checked: p.fix, run: () => usePen(s, { fix: !p.fix }) }]) : popover(at, () => html`<div class="cnv-panel"><${PenSize} s=${s} /></div>`, { width: 280, cls: 'cnv-pop' }))} /></div>`;
}
function PenSize({ s }) {
  const p = { ...penOf(), ...settings.get('canvas.pen', {}) }, list = SIZE[p.brush], color = p.colors[p.brush] || (p.brush === 'highlighter' ? 'cheese' : 'ink');
  return html`<div class="cnv-line"><span>粗細</span><${Slider} label="筆的粗細" min=${1} max=${Math.round(list[2] * 1.6)} value=${p.sizes[p.brush] || list[1]} onChange=${(v) => usePen(s, { sizes: { ...p.sizes, [p.brush]: v } })} /></div><${Swatches} kind="line" value=${color} label="筆的顏色" onPick=${(c) => usePen(s, { colors: { ...p.colors, [p.brush]: c } })} /><div class="cnv-line"><span>畫完停一下，自動變整齊</span><${Toggle} on=${p.fix} label="自動變整齊" onChange=${(fix) => usePen(s, { fix })} /></div>`;
}

// ── 下面 ──
const DRAWS = ['pen', 'eraser', 'lasso', 'path'];
export function ToolBar({ s, small, tools }) {
  const now = s.tool.value.name, f = s.surface, mode = s.mode.value, tool = (name, opts) => () => f.setTool(name, opts);
  if (mode) return html`<div class="cnv-tools-b cnv-ui" data-cv-keep><div class="cnv-bar cnv-done"><span>${mode === 'crop' ? '拖邊框裁切' : '拖圓點改曲線'}</span><${Btn} kind="primary" size="s" onClick=${() => f.endEdit(true)}>完成</${Btn}></div></div>`;
  const items = [
    ['select', 'mouse-pointer-2', '選取', tool('select')], !small && ['hand', 'hand', '移動', tool('hand')], ['pen', 'pen', '筆', () => usePen(s)], ['shape', 'shapes', '形狀', (e) => openShapes(e.currentTarget, s)], ['text', 'type', '文字', tool('text')],
    ['sticky', 'sticky-note', '便利貼', () => f.setTool('shape', { node: { type: 'sticky', w: 180, h: 180, data: { text: '' }, style: { fill: settings.peek('canvas.sticky', 'cheese-soft') }, edit: true } })], ['connect', 'move-up-right', '連線', tool('connect')],
    !small && ['image', 'image', '圖片', async () => { const list = await pickFiles({ accept: 'image/*', multiple: true }); if (list.length) addFiles(s, list).catch((e) => s.fail(e)); }], ['more', 'plus', '插入', (e) => openInsert(e.currentTarget, s, { hand: small })]
  ].filter((t) => t && (!tools || tools.includes(t[0])));
  const lit = DRAWS.includes(now) ? 'pen' : now === 'shape' ? (s.tool.value.node?.type === 'sticky' ? 'sticky' : 'shape') : now === 'marquee' ? 'select' : now;
  return html`<div class="cnv-tools-b">${DRAWS.includes(now) && html`<${PenBar} s=${s} small=${small} />`}<div class="cnv-bar cnv-main cnv-ui" data-cv-keep role="toolbar" aria-label="工具">${items.map(([k, n, label, run]) => html`<${Tool} key=${k} n=${n} label=${label} text=${label} on=${lit === k} onClick=${run} />`)}</div></div>`;
}
