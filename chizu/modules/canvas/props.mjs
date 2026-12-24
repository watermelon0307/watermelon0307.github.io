// 選到東西才出現的小列：只放這種東西最常改的幾樣，其他收在「更多」。右鍵、長按打開的是同一份選單。
import { html, useRef, useLayoutEffect } from '../../core/lib.mjs';
import { Icon, Slider, Seg, Toggle, Row, Btn, IconBtn, menu, popover, toast, pickObject, pickIcon, openObject, cx, isPhone, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, iconOf } from '../../core/registry.mjs';
import { Swatches, ShapeIcon, Sizes, Tool, PopTitle, toneOf } from './parts.mjs';
import { LINKABLE } from './insert.mjs';
import { putPicture } from './nodes.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const nodesOf = (s) => s.sel.value.ids.map((id) => s.surface.node(id)).filter(Boolean), edgesOf = (s) => s.sel.value.edges.map((id) => s.surface.edge(id)).filter(Boolean);
const all = (list, fn) => list.length > 0 && list.every(fn), first = (list, key) => { const v = list[0]?.style?.[key]; return list.every((n) => n.style?.[key] === v) ? v : undefined; };
const pop = (anchor, title, body, width = 300) => popover(anchor, ({ close }) => html`<div class="cnv-panel"><${PopTitle} close=${isPhone.peek() ? close : null}>${title}</${PopTitle}>${body(close)}</div>`, { width, cls: 'cnv-pop' });
const Live = ({ s, children }) => { s.rev.value; s.sel.value; return children(); };       // 面板開著的時候，值要跟著改
const line = (label, body) => html`<div class="cnv-line"><span>${label}</span>${body}</div>`;
const WIDTHS = [[1, '細', 5], [2, '一般', 8], [4, '粗', 12]], DASH = [{ v: '', label: '實線' }, { v: 'dash', label: '虛線' }, { v: 'dot', label: '點線' }];

// ── 各種面板 ──
function openColor(anchor, s) {
  pop(anchor, '顏色', () => html`<${Live} s=${s}>${() => {
    const list = nodesOf(s), shapes = all(list, (n) => ['shape', 'path', 'frame'].includes(n.type)), ink = all(list, (n) => ['ink', 'text'].includes(n.type)), icons = all(list, (n) => n.type === 'icon'), set = (v) => s.surface.style(v, '換顏色');
    if (ink || icons) return html`<${Swatches} kind="line" value=${first(list, 'color') || (icons ? 'sea' : 'ink')} onPick=${(color) => set({ color })} />`;
    // 換底色時框線跟著換成同一色系，不用選兩次
    const fill = (v) => set(shapes ? { fill: v, ...(v !== 'none' && toneOf(v) && toneOf(v) !== 'surface' ? { stroke: toneOf(v) } : v === 'surface' ? { stroke: 'ink-3' } : {}) } : { fill: v });
    return html`<${Swatches} value=${first(list, 'fill') || (list[0]?.type === 'sticky' ? 'cheese-soft' : 'surface')} none=${shapes ? '不要底色' : null} onPick=${fill} />${shapes && html`<h4>框線</h4><${Swatches} kind="line" value=${first(list, 'stroke') || 'ink-3'} none="不要框線" label="框線顏色" onPick=${(stroke) => set(stroke === 'none' ? { stroke, strokeWidth: 0 } : { stroke, ...(first(list, 'strokeWidth') === 0 ? { strokeWidth: null } : {}) })} />${line('粗細', html`<${Sizes} label="框線粗細" value=${first(list, 'strokeWidth') ?? 1.5} options=${[[1.5, '細', 5], [2.5, '一般', 8], [4, '粗', 12]]} onPick=${(strokeWidth) => set({ strokeWidth })} />`)}${line('線條', html`<${Seg} size="s" label="線條" value=${first(list, 'dash') || ''} options=${DASH} onChange=${(v) => set({ dash: v || null })} />`)}`}`;
  }}</${Live}>`);
}
const FONT = [{ v: 'ui', label: '一般' }, { v: 'hand', label: '手寫' }, { v: 'serif', label: '明體' }, { v: 'mono', label: '等寬' }];
function openText(anchor, s) {
  pop(anchor, '文字', () => html`<${Live} s=${s}>${() => {
    const list = nodesOf(s), set = (v) => s.surface.style(v, '文字樣式'), sticky = all(list, (n) => n.type === 'sticky'), size = first(list, 'fontSize'), base = list[0]?.type === 'text' ? 16 : 14;
    return html`${line('大小', html`<${Sizes} label="字的大小" value=${size ?? (sticky ? 'auto' : base)} options=${[...(sticky ? [['auto', '自動']] : []), [12, '小'], [base, '中'], [20, '大'], [32, '特大']]} onPick=${(v) => set({ fontSize: v === 'auto' ? null : v })} />`)}<div class="cnv-line"><${Slider} label="字的大小" min=${8} max=${96} value=${size || base} onChange=${(v) => set({ fontSize: v })} /></div>
      ${line('對齊', html`<div class="cnv-tools"><${Tool} n="text-align-start" label="靠左" on=${(first(list, 'align') || (base === 16 || sticky ? 'left' : 'center')) === 'left'} onClick=${() => set({ align: 'left' })} /><${Tool} n="text-align-center" label="置中" on=${(first(list, 'align') || (base === 16 || sticky ? 'left' : 'center')) === 'center'} onClick=${() => set({ align: 'center' })} /><${Tool} n="text-align-end" label="靠右" on=${first(list, 'align') === 'right'} onClick=${() => set({ align: 'right' })} /><${Tool} n="bold" label="粗體" on=${!!first(list, 'bold')} onClick=${() => set({ bold: first(list, 'bold') ? null : true })} /></div>`)}
      <${Seg} block size="s" label="字型" value=${first(list, 'font') || 'ui'} options=${FONT} onChange=${(font) => set({ font: font === 'ui' ? null : font })} /><h4>字的顏色</h4><${Swatches} kind="line" value=${first(list, 'color') || 'ink'} onPick=${(color) => set({ color })} />`;
  }}</${Live}>`);
}
const ALIGN = [['left', 'align-start-vertical', '靠左'], ['center', 'align-center-vertical', '水平置中'], ['right', 'align-end-vertical', '靠右'], ['top', 'align-start-horizontal', '靠上'], ['middle', 'align-center-horizontal', '垂直置中'], ['bottom', 'align-end-horizontal', '靠下']];
function openAlign(anchor, s) {
  pop(anchor, '對齊與排列', (close) => { const f = s.surface, many = s.sel.peek().ids.length > 2; return html`<div class="cnv-tools is-6">${ALIGN.map(([k, n, l]) => html`<${Tool} key=${k} n=${n} label=${l} onClick=${() => f.align(k)} />`)}</div><div class="cz-list">${many && html`<${Row} icon="align-horizontal-distribute-center" title="左右間距一樣" onClick=${() => f.distribute('x')} /><${Row} icon="align-vertical-distribute-center" title="上下間距一樣" onClick=${() => f.distribute('y')} />`}<${Row} icon="scaling" title="大小一樣" onClick=${() => f.matchSize()} /><${Row} icon="layout-grid" title="排成格子" onClick=${() => { close(); f.tidy('grid'); }} />${edgesInside(s) && html`<${Row} icon="workflow" title="照連線排好" onClick=${() => { close(); s.relayout({ ids: s.surface.selection.nodes }); }} />`}</div>`; });
}
const edgesInside = (s) => { const ids = new Set(s.surface.selection.nodes); return s.surface.getDoc().edges.some((e) => ids.has(e.from.node) && ids.has(e.to.node)); };
function openShape(anchor, s) { pop(anchor, '換形狀', (close) => html`<div class="cnv-grid">${['rect', 'round', 'pill', 'ellipse', 'diamond', 'hexagon', 'parallelogram', 'cylinder', 'document', 'triangle', 'cloud', 'star'].map((v) => html`<button type="button" class="cnv-cell is-bare" key=${v} aria-label=${v} onClick=${() => { close(); s.surface.update(s.sel.peek().ids, { 'data.shape': v }, '換形狀'); }}><${ShapeIcon} shape=${v} /></button>`)}</div>`, 268); }
function openMask(anchor, s) {
  pop(anchor, '圖片', (close) => html`<${Live} s=${s}>${() => { const n = nodesOf(s)[0]; if (!n) return null; const set = (v, label) => s.surface.update([n.id], v, label); return html`<div class="cz-list"><${Row} icon="crop" title="裁切" onClick=${() => { close(); s.surface.crop(n.id); }} /><${Row} icon="image" title="換一張" onClick=${async () => { close(); await putPicture(s, n.id); }} /></div><h4>剪成形狀</h4><div class="cnv-grid is-4">${[['none', '方'], ['round', '圓角'], ['ellipse', '圓'], ['pill', '膠囊'], ['hexagon', '六角'], ['star', '星形'], ['cloud', '雲朵'], ['diamond', '菱形']].map(([v, l]) => html`<button type="button" key=${v} class=${cx('cnv-cell is-bare', (n.data.mask || 'none') === v && 'is-on')} aria-label=${l} title=${l} onClick=${() => set({ 'data.mask': v === 'none' ? null : v }, '圖片外形')}><${ShapeIcon} shape=${v === 'none' ? 'rect' : v} /></button>`)}</div>${line('黑白', html`<${Toggle} on=${!!n.data.gray} label="黑白" onChange=${(v) => set({ 'data.gray': v || null }, '黑白')} />`)}${line('透明', html`<${Slider} label="不透明度" min=${10} max=${100} value=${Math.round((n.style.opacity ?? 1) * 100)} format=${(v) => v + '%'} onChange=${(v) => s.surface.style({ opacity: v / 100 }, '透明度')} />`)}<div class="cnv-tools"><${Tool} n="flip-horizontal" label="左右翻" onClick=${() => s.surface.flip('x')} /><${Tool} n="flip-vertical" label="上下翻" onClick=${() => s.surface.flip('y')} /></div>`; }}</${Live}>`);
}
const HEADS = [['none', '沒有'], ['arrow', '箭頭'], ['open', '開口'], ['triangle', '空心'], ['diamond', '菱形'], ['diamond-fill', '實心菱形'], ['circle', '圓圈'], ['bar', '一'], ['crow', '多']];
const headIcon = (v) => { const to = { none: '', arrow: 'M26 9l9 6l-9 6z', open: 'M27 9l8 6l-8 6', triangle: 'M25 9l10 6l-10 6z', diamond: 'M23 15l6-5l6 5l-6 5z', 'diamond-fill': 'M23 15l6-5l6 5l-6 5z', circle: 'M35 15a4 4 0 1 1-8 0a4 4 0 1 1 8 0', bar: 'M32 9v12', crow: 'M25 15l10-6M25 15h10M25 15l10 6' }[v], end = { triangle: 25, diamond: 23, 'diamond-fill': 23, circle: 27, arrow: 28 }[v] || 35; return html`<svg class="cnv-si" viewBox="0 0 40 30"><path d=${`M5 15H${end}`} /><path d=${to} style=${/^(arrow|diamond-fill)$/.test(v) ? { fill: 'currentColor' } : undefined} /></svg>`; };
function openLine(anchor, s) {
  pop(anchor, '連線', () => html`<${Live} s=${s}>${() => {
    const list = edgesOf(s), e = list[0]; if (!e) return null; const ids = list.map((x) => x.id), set = (v) => s.surface.updateEdges(ids, v), start = e.headStart || (e.arrow === 'both' ? 'arrow' : 'none'), end = e.headEnd || (e.arrow === 'none' ? 'none' : 'arrow');
    const put = (a, b) => set({ headStart: a === 'none' ? null : a, headEnd: b === 'none' || b === 'arrow' ? null : b, arrow: b === 'none' ? 'none' : a === 'arrow' ? 'both' : 'end' });
    return html`<${Swatches} kind="line" value=${e.color || 'ink-3'} onPick=${(color) => set({ color })} />${line('粗細', html`<${Sizes} label="線的粗細" value=${e.width || 2} options=${WIDTHS} onPick=${(width) => set({ width })} />`)}<${Seg} block size="s" label="走法" value=${e.kind} onChange=${(kind) => set({ kind })} options=${[{ v: 'curve', label: '彎的' }, { v: 'straight', label: '直的' }, { v: 'elbow', label: '直角' }]} /><${Seg} block size="s" label="線條" value=${typeof e.dash === 'string' ? e.dash : ''} options=${DASH} onChange=${(v) => set({ dash: v || null })} />
      <h4>線尾</h4><div class="cnv-grid is-heads">${HEADS.map(([v, l]) => html`<button type="button" key=${v} class=${cx('cnv-cell is-bare', end === v && 'is-on')} aria-label=${l} title=${l} onClick=${() => put(start, v)}>${headIcon(v)}</button>`)}</div><h4>線頭</h4><div class="cnv-grid is-heads is-flip">${HEADS.map(([v, l]) => html`<button type="button" key=${v} class=${cx('cnv-cell is-bare', start === v && 'is-on')} aria-label=${l} title=${l} onClick=${() => put(v, end)}>${headIcon(v)}</button>`)}</div>`;
  }}</${Live}>`);
}
export function openLinks(anchor, s) {
  const ids = s.surface.selection.ids;
  pop(anchor, '連到筆記、待辦、日程', (close) => html`<${Live} s=${s}>${() => { const list = [...new Set(ids.flatMap((id) => s.surface.node(id)?.data.links || []))].map((id) => store.get(id)).filter((o) => o && !o.deletedAt); return html`<div class="cz-list">${list.map((o) => html`<${Row} key=${o.id} icon=${iconOf(o)} title=${titleOf(o)} onClick=${() => { close(); openObject(o); }} end=${html`<${IconBtn} n="x" size="s" label="取消連結" onClick=${(e) => { e.stopPropagation(); s.unlinkFrom(ids, o.id); }} />`} />`)}</div>${!list.length && html`<p class="cnv-hint">連起來之後，點物件角落的小標就能打開</p>`}<${Btn} block icon="plus" onClick=${async (e) => { const o = await pickObject(e.currentTarget, { kinds: LINKABLE(), create: false }); if (o) s.linkTo(ids, o.id); }}>連一個</${Btn}>`; }}</${Live}>`);
}

// ── 選單（右鍵、長按、「更多」共用）──
export function menuItems(s, anchor, at = null) {
  const f = s.surface, { ids, edges, nodes } = f.selection, list = ids.map((id) => f.node(id)).filter(Boolean), one = list.length === 1 ? list[0] : null, ro = s.readOnly;
  if (!ids.length && !edges.length) return [!ro && { label: '貼上', icon: 'clipboard', keys: 'mod+v', run: () => { if (!f.paste(undefined, at).length) toast('先複製畫布上的東西，再到這裡貼上'); } }, !ro && at && { label: '在這裡寫字', icon: 'type', run: () => f.add({ type: 'text', x: at.x, y: at.y - 12, data: { text: '' } }, { edit: true, select: true }) }, !ro && at && { label: '在這裡貼便利貼', icon: 'sticky-note', run: () => s.put({ type: 'sticky', w: 180, h: 180, data: { text: '' }, style: { fill: 'cheese-soft' } }, { at, edit: true }) }, '-', { label: '全部選起來', icon: 'square-dashed-mouse-pointer', keys: 'mod+a', run: () => f.selectAll() }, { label: '看全部', icon: 'maximize', run: () => f.fit() }, s.surface.getDoc().nodes.some((n) => n.hidden) && !ro && { label: '顯示藏起來的', icon: 'eye', run: () => f.showAll() }];
  if (!ids.length) return ro ? [] : [{ label: '改線上的字', icon: 'type', run: () => f.editLabel(edges[0]) }, { label: '反過來', icon: 'arrow-left-right', run: () => f.reverseEdges(edges) }, '-', { label: '刪除', icon: 'trash', danger: true, keys: 'delete', run: () => f.remove() }];
  const locked = list.every((n) => n.locked), group = one?.type === 'group';
  if (ro) return [one?.type === 'ref' && { label: '打開', icon: 'arrow-square-out', run: () => { const o = store.peek(one.ref); if (o) openObject(o); } }, { label: '存成圖片', icon: 'download', run: () => import('./export.mjs').then((m) => m.openExport(s, { ids })) }];
  return [
    one?.type === 'ref' && { label: '打開', icon: 'arrow-square-out', run: () => { const o = store.peek(one.ref); if (o) openObject(o); } },
    one?.type === 'icon' && { label: '換圖示', icon: 'shapes', run: async () => { const n = await pickIcon(anchor, one.data.icon); if (n) f.update([one.id], { 'data.icon': n }, '換圖示'); } },
    one?.type === 'path' && { label: '調整曲線', icon: 'spline', run: () => f.editPath(one.id) }, all(list, (n) => n.type === 'ink') && { label: '把形狀弄整齊', icon: 'wand-2', run: () => f.fixInk() },
    one?.type === 'code' && { label: '語言', icon: 'code', sub: ['JavaScript', 'Python', 'HTML', 'CSS', 'SQL', 'JSON', 'Shell', 'Swift', 'Java', 'C++'].map((l) => ({ label: l, checked: one.data.lang === l, run: () => f.update([one.id], { 'data.lang': l }, '語言') })) },
    one?.type === 'table' && { label: '表格', icon: 'table', sub: tableItems(s, one) }, one?.type === 'frame' && { label: '從這一頁開始播放', icon: 'presentation', run: () => import('./present.mjs').then((m) => m.present(s, one.id)) },
    { label: '複製', icon: 'copy', keys: 'mod+c', run: () => f.copy() }, { label: '再來一份', icon: 'copy-plus', keys: 'mod+d', run: () => f.duplicate() }, '-',
    { label: '往前往後', icon: 'layers', sub: [{ label: '移到最前面', icon: 'bring-to-front', run: () => f.order('front') }, { label: '往前一層', icon: 'arrow-up', run: () => f.order('forward') }, { label: '往後一層', icon: 'arrow-down', run: () => f.order('backward') }, { label: '移到最後面', icon: 'send-to-back', run: () => f.order('back') }] },
    group ? { label: '解散群組', icon: 'ungroup', keys: 'mod+shift+g', run: () => f.ungroup() } : ids.length > 1 && { label: '組成群組', icon: 'group', keys: 'mod+g', run: () => f.group() },
    { label: locked ? '解除鎖定' : '鎖定', icon: locked ? 'lock-open' : 'lock', run: () => f.lock(!locked) }, { label: '藏起來', icon: 'eye-off', run: () => { f.hide(true); f.clear(); toast('藏起來了，在「圖層」可以再打開', { icon: 'eye-off' }); } },
    { label: '連到筆記、待辦…', icon: 'link', run: () => openLinks(anchor, s) }, { label: '存成圖片', icon: 'download', run: () => import('./export.mjs').then((m) => m.openExport(s, { ids })) }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => f.remove() }
  ];
}
function tableItems(s, n) {
  const rows = n.data.rows || [['']], put = (r, h = n.h) => s.surface.update([n.id], { 'data.rows': r, h: Math.max(60, h) }, '改表格'), rh = n.h / rows.length;
  return [{ label: '加一列', icon: 'plus', run: () => put([...rows, rows[0].map(() => '')], n.h + rh) }, { label: '加一欄', icon: 'plus', run: () => put(rows.map((r) => [...r, ''])) }, rows.length > 1 && { label: '刪掉最後一列', icon: 'minus', run: () => put(rows.slice(0, -1), n.h - rh) }, rows[0].length > 1 && { label: '刪掉最後一欄', icon: 'minus', run: () => put(rows.map((r) => r.slice(0, -1))) }, '-', { label: '第一列是標題', checked: !!n.data.header, run: () => s.surface.update([n.id], { 'data.header': !n.data.header || null }, '標題列') }, { label: '第一欄是標題', checked: !!n.data.side, run: () => s.surface.update([n.id], { 'data.side': !n.data.side || null }, '標題欄') }].filter(Boolean);
}

/** 這次選到的東西，小列上要放哪幾顆 */
function controls(s) {
  const list = nodesOf(s), lines = edgesOf(s), f = s.surface, one = list.length === 1 && !lines.length ? list[0] : null, is = (...t) => all(list, (n) => t.includes(n.type)), dot = (v, square) => html`<i class=${cx('cnv-dot', square && 'is-line')} style=${{ '--c': v }} />`;
  if (!list.length && lines.length) return [['line', '樣式', html`<i class="cnv-dot is-stroke" style=${{ '--c': `var(--${lines[0].color || 'ink-3'})` }} />`, (e) => openLine(e, s)], lines.length === 1 && ['label', '線上的字', 'type', () => f.editLabel(lines[0].id)], ['flip', '反過來', 'arrow-left-right', () => f.reverseEdges(lines.map((x) => x.id))]];
  const locked = all(list, (n) => n.locked); if (locked) return [['unlock', '解除鎖定', 'lock', () => f.lock(false)]];
  const fill = first(list, is('ink', 'text', 'icon') ? 'color' : 'fill') || (is('sticky') ? 'cheese-soft' : is('icon') ? 'sea' : is('ink', 'text') ? 'ink' : 'surface'), css = /^#|^rgb/.test(fill) ? fill : fill === 'none' ? 'transparent' : `var(--${fill})`, colorful = is('shape', 'sticky', 'text', 'ink', 'path', 'frame', 'icon');
  return [
    one?.type === 'ref' && ['open', '打開', 'arrow-square-out', () => { const o = store.peek(one.ref); if (o) openObject(o); }], one?.type === 'image' && ['pic', '圖片', one.data.blobId || one.data.src ? 'crop' : 'image', (e) => (one.data.blobId || one.data.src ? openMask(e, s) : putPicture(s, one.id))],
    one?.type === 'shot' && ['pic', one.data.blobId ? '換圖片' : '放圖片', 'image', () => putPicture(s, one.id)], one && ['shot', 'table', 'code'].includes(one.type) && ['edit', '編輯', 'pencil', () => f.edit(one.id)],
    colorful && ['color', '顏色', dot(css), (e) => openColor(e, s)], is('shape', 'sticky', 'text') && ['text', '文字', 'a-large-small', (e) => openText(e, s)], one?.type === 'shape' && !['lane', 'class', 'actor'].includes(one.data.shape) && !one.data.role && !one.data.mind && ['shape', '形狀', 'shapes', (e) => openShape(e, s)],
    one?.type === 'path' && ['path', '調整曲線', 'spline', () => f.editPath(one.id)], one?.type === 'icon' && ['glyph', '換圖示', 'shapes', async (e) => { const n = await pickIcon(e, one.data.icon); if (n) f.update([one.id], { 'data.icon': n }, '換圖示'); }],
    one && (one.data.mind || s.growAll) && one.type === 'shape' && ['grow', '長出下一個（Tab）', 'git-branch-plus', () => s.grow('child', one.id)], one?.type === 'group' && ['ungroup', '解散群組', 'ungroup', () => f.ungroup()],
    list.length > 1 && ['align', '對齊', 'align-center-vertical', (e) => openAlign(e, s)], list.length > 1 && ['group', '組成群組', 'group', () => f.group()]
  ];
}
/** 浮在選取的東西上面；手機固定在工具列上方，不會跟手指搶位置 */
export function PropsBar({ s, docked }) {
  const sel = s.sel.value, r = s.rect.value, mode = s.mode.value, ref = useRef(); s.rev.value;
  const hide = s.readOnly || (!sel.ids.length && !sel.edges.length) || !r || r.busy || r.editing || !!mode || s.tool.value.name !== 'select';
  useLayoutEffect(() => {
    const el = ref.current; if (!el || hide) return;
    if (docked) { el.style.transform = ''; return; }
    const host = s.surface.el.getBoundingClientRect(), w = el.offsetWidth, h = el.offsetHeight, x = Math.max(10, Math.min(host.width - w - 10, r.x + r.w / 2 - w / 2)), above = r.y - h - 16, below = r.y + r.h + 16;
    const y = above > 66 ? above : below + h < host.height - 92 ? below : Math.max(66, Math.min(host.height - h - 96, r.y + 12));
    el.style.transform = `translate(${Math.round(x)}px,${Math.round(y)}px)`;
  });
  if (hide) return null;
  return html`<div ref=${ref} class=${cx('cnv-bar cnv-props cnv-ui', docked && 'is-docked')} data-cv-keep role="toolbar" aria-label="選到的東西">${controls(s).filter(Boolean).slice(0, 5).map(([k, label, n, run]) => html`<button type="button" class="cnv-t" key=${k} title=${label} aria-label=${label} onClick=${(e) => run(e.currentTarget)}>${typeof n === 'string' ? html`<${Icon} n=${n} />` : n}</button>`)}<i class="cnv-sep" /><button type="button" class="cnv-t" title="刪除" aria-label="刪除" onClick=${() => s.surface.remove()}><${Icon} n="trash" /></button><button type="button" class="cnv-t" title="更多" aria-label="更多" onClick=${(e) => menu(e.currentTarget, menuItems(s, e.currentTarget))}><${Icon} n="ellipsis" /></button></div>`;
}
