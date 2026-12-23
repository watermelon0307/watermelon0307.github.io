// 參考板的上下兩條。下面那一條跟著手上的事換：平常、選到圖、畫記、裁切、取色、量比例、看分類。
import { html, useState } from '../../core/lib.mjs';
import { Icon, IconBtn, Btn, Slider, menu, popover, copyText, toast, cx, headStart, headEnd } from '../../core/ui.mjs';
import { settings } from '../../core/settings.mjs';
import { titleOf } from '../../core/registry.mjs';
import { inkOn } from '../../core/color.mjs';
import { PACKS } from './pack.mjs';
import { HOWS } from './classify.mjs';
import { savePalette } from './data.mjs';
import { askFiles, askUrl, pasteNow } from './io.mjs';
import { KINDS, COLORS, SIZES, markOf, holding, useMark, stopMark } from './marking.mjs';
import { pictureMenu, zoomMenu, alignMenu } from './menus.mjs';

const RATIOS = [[null, '自由'], ['same', '原比例'], [1, '1:1'], [4 / 5, '4:5'], [3 / 4, '3:4'], [16 / 9, '16:9']];
const Tool = ({ n, label, on, class: c, ...p }) => html`<button type="button" class=${cx('rb-tool', on && 'is-on', c)} aria-pressed=${on === undefined ? undefined : !!on} ...${p}><${Icon} n=${n} /><span>${label}</span></button>`;
const Bar = ({ label, class: c, children }) => html`<div class=${cx('rb-bar', c)} role="toolbar" aria-label=${label}>${children}</div>`;
const More = ({ s, items }) => html`<${Tool} n="ellipsis" label="更多" onClick=${(e) => menu(e.currentTarget, items(s))} />`;

// ── 上面 ──
export function TopBar({ s, board, pane, small, onMore }) {
  s.rev.value;
  const main = small && pane.id === 'main', undo = s.surface.canUndo && !s.trial.value;
  return html`<header class="rb-top rb-ui">
    ${headStart.value && html`<${headStart.value} />`}
    ${main && !headStart.value && html`<${IconBtn} n="chevron-left" label="返回" onClick=${() => pane.back()} />`}
    <button type="button" class="rb-name" aria-label=${board ? `「${titleOf(board)}」，換一塊板子` : '所有板子'} onClick=${() => pane.go('#/board/all')}><b>${board ? titleOf(board) : '新的板子'}</b><${Icon} n="chevron-down" /></button>
    <i />
    ${!small && html`<${Zoom} s=${s} />`}
    ${undo && html`<${IconBtn} n="undo-2" label="復原" onClick=${() => s.surface.undo()} />`}
    <${IconBtn} n="ellipsis" label="板子的更多功能" onClick=${(e) => menu(e.currentTarget, onMore())} />
    ${headEnd.value && html`<${headEnd.value} />`}
  </header>`;
}

export function Zoom({ s }) {
  const label = s.zoom.value < 0.1 ? (s.zoom.value * 100).toFixed(1) : Math.round(s.zoom.value * 100);
  return s.count.value ? html`<button type="button" class="rb-zoom" aria-label=${`縮放 ${label}%`} onClick=${(e) => menu(e.currentTarget, zoomMenu(s))}>${label}%</button>` : null;
}

// ── 下面 ──
export function BottomBar({ s, small }) {
  s.rev.value;
  const panel = s.panel.value, tool = s.tool.value, sel = s.sel.value;
  let bar = null;
  if (s.trial.value) bar = html`<${Trial} s=${s} />`;
  else if (s.mode.value === 'crop') bar = html`<${Crop} s=${s} />`;
  else if (panel === 'loupe') bar = html`<${Tray} s=${s} />`;
  else if (panel === 'measure') bar = html`<${Ruler} s=${s} />`;
  else if (holding(tool)) bar = html`<${Marks} s=${s} tool=${tool} />`;
  else if (panel && small) return null;                        // 手機的面板就在這個位置
  else if (sel.ids.length || sel.edges.length) bar = html`<${Chosen} s=${s} sel=${sel} />`;
  else if (s.count.value) bar = html`<${Idle} s=${s} />`;
  return bar && html`<footer class="rb-foot rb-ui">${bar}</footer>`;
}

function Idle({ s }) {
  const add = [
    { label: '選圖片', icon: 'images', run: () => askFiles(s) },
    { label: '貼上剪貼簿的圖', icon: 'clipboard-paste', run: () => pasteNow(s) },
    { label: '貼圖片網址', icon: 'link', run: () => askUrl(s) }
  ];
  const watch = [
    { label: '簡報播放', icon: 'presentation', run: () => import('./play.mjs').then((m) => m.slides(s)) },
    { label: '姿勢練習', icon: 'timer', run: () => import('./play.mjs').then((m) => m.practice(s)) }
  ];
  return html`<${Bar} label="參考板工具">
    <${Tool} n="image-plus" label="加圖片" onClick=${(e) => menu(e.currentTarget, add)} />
    <${Tool} n="pen" label="畫記" onClick=${() => useMark(s, settings.peek('board.kind', 'pen'))} />
    <${Tool} n="layout-grid" label="排緊" onClick=${(e) => openArrange(e, s)} />
    <${Tool} n="contrast" label="黑白" on=${!!s.obj?.gray} onClick=${() => s.toggleGray()} />
    <${Tool} n="pipette" label="取色" onClick=${() => { s.panel.value = 'loupe'; }} />
    <${Tool} n="play" label="播放" onClick=${(e) => menu(e.currentTarget, watch)} />
  </${Bar}>`;
}

const openArrange = (e, s) => popover(e.currentTarget, ({ close }) => html`<${Arrange} s=${s} close=${close} />`, { width: 300 });
function Arrange({ s, close }) {
  const [gap, setGap] = useState(settings.peek('board.gap', 12)), some = s.picked().length > 1, mode = settings.get('board.pack', 'rows');
  const sort = (how) => { close(); s.sort(how); };
  return html`<div class="rb-arr">
    <h4>${some ? `排緊選到的 ${s.picked().length} 張` : '整塊排緊'}</h4>
    <div class="rb-arr-m">${PACKS.map((p) => html`<button type="button" key=${p.v} class=${mode === p.v ? 'is-on' : ''} onClick=${() => s.arrange(p.v)}><${Icon} n=${p.icon} size=${24} /><span>${p.label}</span></button>`)}</div>
    <label><span>間距</span><${Slider} value=${gap} min=${0} max=${60} step=${2} label="間距" format=${(v) => v} onChange=${setGap} onDone=${(v) => { settings.set('board.gap', v); s.arrange(); }} /></label>
    <h4>自動分類</h4>
    <div class="rb-arr-h">${HOWS.map((h) => html`<button type="button" key=${h.v} onClick=${() => sort(h.v)}>${h.label}</button>`)}<button type="button" onClick=${() => sort('see')}>內容</button></div>
  </div>`;
}

/** 選到東西時：最常做的放外面，其他在更多 */
function Chosen({ s, sel }) {
  const f = s.surface, ids = s.picked(), one = ids.length === 1 && sel.ids.length === 1 ? f.node(ids[0]) : null;
  const drop = html`<${Tool} n="trash-2" label="刪除" onClick=${() => f.remove()} />`, more = html`<${More} s=${s} items=${pictureMenu} />`;
  const panel = (name) => ({ on: s.panel.value === name, onClick: () => { s.panel.value = s.panel.value === name ? null : name; } });
  if (!ids.length) return html`<${Other} s=${s} sel=${sel} more=${more} drop=${drop} />`;
  if (!one) return html`<${Bar} label=${`選了 ${ids.length} 張`}>
    <${Tool} n="layout-grid" label="排緊" onClick=${(e) => openArrange(e, s)} />
    <${Tool} n="align-start-vertical" label="對齊" onClick=${(e) => menu(e.currentTarget, alignMenu(s))} />
    <${Tool} n="group" label="群組" onClick=${() => f.group()} />
    <${Tool} n="flip-horizontal-2" label="翻轉" onClick=${() => s.flip('x')} />
    <${Tool} n="sliders-horizontal" label="調整" ...${panel('adjust')} />
    ${more}
  </${Bar}>`;
  return html`<${Bar} label="這張圖">
    ${one.data.media && html`<${Tool} n="step-forward" label="逐格" onClick=${() => s.open(one)} />`}
    <${Tool} n="crop" label="裁切" onClick=${() => f.crop(one.id)} />
    <${Tool} n="flip-horizontal-2" label="翻轉" onClick=${() => s.flip('x')} />
    <${Tool} n="sliders-horizontal" label="調整" ...${panel('adjust')} />
    <${Tool} n="palette" label="顏色" ...${panel('colors')} />
    ${!one.data.media && drop}
    ${more}
  </${Bar}>`;
}

/** 選到的是字、色卡、筆跡或線 */
function Other({ s, sel, more, drop }) {
  const f = s.surface, node = sel.ids.length === 1 ? f.node(sel.ids[0]) : null, kind = node?.type;
  if (kind === 'swatch') {
    const hexes = node.data.colors.map((c) => c.toUpperCase());
    return html`<${Bar} label="色卡">
      <${Tool} n="copy" label="複製色碼" onClick=${async () => { await copyText(hexes.join('  ')); toast('複製了整組色碼', { icon: 'check' }); }} />
      <${Tool} n="swatch-book" label="存成色票" onClick=${() => { savePalette(node.data.colors, node.data.title || '色卡'); toast('存進色票了', { icon: 'check' }); }} />
      ${drop}${more}
    </${Bar}>`;
  }
  const paint = (c) => (sel.edges.length ? f.updateEdges(sel.edges, { color: c }, '換顏色') : f.update(sel.ids, { 'style.color': c }, '換顏色'));
  const size = (k) => f.update(sel.ids, (n) => ({ 'style.fontSize': Math.round((n.style.fontSize || 16) * k) }), '換字的大小');
  return html`<${Bar} label="選到的東西">
    ${kind === 'text' && html`<${Tool} n="pencil" label="改字" onClick=${() => f.edit(node.id)} /><${Tool} n="minus" label="小一點" onClick=${() => size(0.8)} /><${Tool} n="plus" label="大一點" onClick=${() => size(1.25)} />`}
    ${(kind === 'text' || kind === 'ink' || sel.edges.length > 0) && html`<${Dots} onPick=${paint} />`}
    ${drop}${sel.ids.length > 0 && more}
  </${Bar}>`;
}
const Dots = ({ value, onPick }) => html`<div class="rb-dots" role="radiogroup" aria-label="顏色">${COLORS.map(([c, name]) => html`<button type="button" role="radio" key=${c} class=${c === value ? 'is-on' : ''} aria-checked=${c === value} aria-label=${name} title=${name} style=${{ '--c': c }} onClick=${() => onPick(c)} />`)}</div>`;

function Marks({ s, tool }) {
  const kind = holding(tool), now = markOf(), pick = (k, patch) => { settings.set('board.kind', k === 'eraser' ? 'pen' : k); useMark(s, k, patch); };
  return html`<${Bar} label="畫記" class="is-marks">
    <div class="rb-kinds">${KINDS.map(([k, icon, label]) => html`<${Tool} key=${k} n=${icon} label=${label} on=${kind === k} onClick=${() => pick(k)} />`)}</div>
    ${kind !== 'eraser' && html`<div class="rb-pens"><${Dots} value=${now.color} onPick=${(color) => pick(kind, { color })} /><div class="rb-sizes" role="radiogroup" aria-label="粗細">${SIZES.map(([v, name]) => html`<button type="button" role="radio" key=${v} class=${now.size === v ? 'is-on' : ''} aria-checked=${now.size === v} aria-label=${name} title=${name} onClick=${() => pick(kind, { size: v })}><i style=${{ width: v * 1.3 + 2 + 'px', height: v * 1.3 + 2 + 'px' }} /></button>`)}</div></div>`}
    <button type="button" class="rb-done" onClick=${() => stopMark(s)}>完成</button>
  </${Bar}>`;
}

function Crop({ s }) {
  const f = s.surface, id = f.editing, n = f.node(id), [ratio, set] = useState(null);
  const pick = (r) => {
    set(r);
    const c = n.data.crop || { w: 1, h: 1 };
    f.endEdit(false);
    f.crop(id, { ratio: r === 'same' ? (n.w / c.w) / (n.h / c.h) : r });
  };
  return html`<${Bar} label="裁切" class="is-crop">
    <div class="rb-pick" role="radiogroup" aria-label="比例">${RATIOS.map(([v, label]) => html`<button type="button" role="radio" key=${label} aria-checked=${ratio === v} class=${ratio === v ? 'is-on' : ''} onClick=${() => pick(v)}>${label}</button>`)}</div>
    <button type="button" class="rb-done is-plain" onClick=${() => f.endEdit(false)}>取消</button>
    <button type="button" class="rb-done" onClick=${() => f.endEdit(true)}>完成</button>
  </${Bar}>`;
}

/** 取色時：剛剛取到的顏色排在這裡 */
function Tray({ s }) {
  const list = s.tray.value, done = () => { s.panel.value = null; }, name = `${titleOf(s.obj || { kind: 'board', title: '參考板' })} 的顏色`;
  const place = () => { s.putSwatch(list); s.tray.value = []; done(); };
  const keep = () => { savePalette(list, name); s.tray.value = []; toast('存進色票了', { icon: 'check' }); };
  return html`<${Bar} label="取色" class=${cx('is-tray', list.length && 'has-tray')}>
    ${list.length ? html`<div class="rb-tray">${list.map((c) => html`<button type="button" key=${c} style=${{ background: c, color: inkOn(c, '#1b1b1b', '#ffffff') }} aria-label=${`複製 ${c}`} onClick=${() => { copyText(c); toast(`複製了 ${c}`, { icon: 'check' }); }}>${c}</button>`)}</div>` : html`<p>${matchMedia('(hover: hover)').matches ? '點一下圖上的顏色' : '按住圖片，移到想要的顏色再放開'}</p>`}
    ${list.length > 0 && html`<${Tool} n="image-plus" label="放到板上" onClick=${place} /><${Tool} n="swatch-book" label="存成色票" onClick=${keep} />`}
    <button type="button" class="rb-done" onClick=${done}>完成</button>
  </${Bar}>`;
}

function Ruler({ s }) {
  const n = s.lines.value.length;
  return html`<${Bar} label="量比例" class="is-tray">
    <p>${!n ? '先畫一條當基準，例如一個頭的高度' : n === 1 ? '再畫別的地方，看是基準的幾倍' : '拖線的兩端可以修正'}</p>
    ${n > 0 && html`<button type="button" class="rb-done is-plain" onClick=${() => { s.lines.value = []; }}>重來</button>`}
    <button type="button" class="rb-done" onClick=${() => { s.panel.value = null; }}>完成</button>
  </${Bar}>`;
}

function Trial({ s }) {
  const t = s.trial.value;
  return html`<${Bar} label="分類預覽" class="is-tray">
    <p>${t.count} 張分成 ${t.groups} 堆，這樣可以嗎</p>
    <button type="button" class="rb-done is-plain" onClick=${() => s.endTrial(false)}>不要</button>
    <button type="button" class="rb-done" onClick=${() => s.endTrial(true)}>就這樣</button>
  </${Bar}>`;
}
