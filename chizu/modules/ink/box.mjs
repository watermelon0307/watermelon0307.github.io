// 筆盒：三支常用的筆、螢光筆、橡皮、套索、打字。每一支記住自己的顏色與粗細，所有手寫的地方共用同一盒。
import { html, useState } from '../../core/lib.mjs';
import { settings } from '../../core/settings.mjs';
import { Icon, Btn, Seg, Slider, Toggle, Field, popover, confirm, cx } from '../../core/ui.mjs';
import { BRUSHES, INKS, LIGHTS, DEFAULT_BOX, brushOf, widthOf, colorVar, colorName } from './engine/pens.mjs';
import { outlineOf, centerline } from './engine/strokes.mjs';

/** 目前的筆盒（畫面裡用，會跟著更新） */
export const boxNow = (v = settings.get('ink.box', {})) => ({ ...DEFAULT_BOX, ...v, pens: DEFAULT_BOX.pens.map((p, i) => ({ ...p, ...v.pens?.[i] })), light: { ...DEFAULT_BOX.light, ...v.light }, rubber: { ...DEFAULT_BOX.rubber, ...v.rubber }, text: { ...DEFAULT_BOX.text, ...v.text } });
const saveBox = (patch) => settings.set('ink.box', { ...boxNow(settings.peek('ink.box', {})), ...patch });
const penIndex = (id) => (/^pen\d$/.test(id) ? +id[3] : -1);
/** 'pen0'、'light'、'rubber'、'lasso'、'text' → 引擎要的工具 */
export function toolOf(box, id) {
  const i = penIndex(id); if (i >= 0) return { kind: 'draw', ...box.pens[i] };
  return id === 'light' ? { kind: 'draw', ...box.light } : id === 'rubber' ? { kind: 'erase', ...box.rubber } : id === 'text' ? { kind: 'text', ...box.text } : { kind: 'lasso' };
}
const setPen = (box, id, patch) => { const i = penIndex(id); if (i >= 0) saveBox({ pens: box.pens.map((p, n) => (n === i ? { ...p, ...patch } : p)) }); else saveBox({ [id]: { ...box[id], ...patch } }); };

// 用真的筆畫一小條當按鈕：顏色、粗細、筆種一看就知道
const wave = (w, h, pad) => Array.from({ length: 25 }, (_, i) => { const t = i / 24; return { x: pad + (w - pad * 2) * t, y: h / 2 - Math.sin(t * Math.PI * 2) * (h / 2 - pad) * 0.72, p: 0.25 + 0.5 * Math.sin(Math.PI * Math.min(1, t * 1.15)) ** 0.8 }; });
export function Sample({ pen, w = 30, h = 24, k = 0.85, max = 9 }) {
  const flat = brushOf(pen.b).flat, size = Math.min(max, Math.max(1.6, widthOf(pen) * k * (pen.b === 'brush' ? 0.6 : 1))), pts = flat ? [{ x: 2, y: h / 2 + 1 }, { x: w - 2, y: h / 2 - 1 }] : wave(w, h, Math.min(h / 3, size / 2 + 2)), color = colorVar(pen.b, pen.c);
  return html`<svg class="ik-sample" width=${w} height=${h} viewBox=${`0 0 ${w} ${h}`} aria-hidden="true">${flat ? html`<path d=${centerline(pts, size)} fill="none" style=${{ stroke: color }} stroke-width=${size} opacity=".75" />` : html`<path d=${outlineOf(pts, pen.b, size)} style=${{ fill: color }} opacity=${pen.b === 'pencil' ? 0.72 : 1} />`}</svg>`;
}

function Colors({ list, value, onChange }) {
  const own = /^#/.test(value || '');
  return html`<div class="ik-colors" role="radiogroup" aria-label="顏色">${list.map(([c, name]) => html`<button type="button" key=${c} role="radio" aria-checked=${value === c} aria-label=${name} title=${name} class=${cx(value === c && 'is-on')} onClick=${() => onChange(c)}><i style=${{ background: list === LIGHTS ? `var(--${c})` : colorVar('pen', c) }}></i></button>`)}
    <label class=${cx('ik-own', own && 'is-on')} title="自己調"><i style=${own ? { background: value } : null}>${!own && html`<${Icon} n="plus" size=${14} />`}</i><input type="color" value=${own ? value : '#7a6a55'} aria-label="自己調顏色" onChange=${(e) => onChange(e.target.value)} /></label></div>`;
}
const SPAN = { pen: [1.5, 14], ball: [1.2, 10], pencil: [2, 16], brush: [6, 60], highlighter: [3, 16] };
function PenOptions({ id }) {
  const box = boxNow(), pen = id === 'light' ? box.light : box.pens[penIndex(id)], put = (p) => setPen(box, id, p), [min, max] = SPAN[pen.b];
  return html`<div class="ik-opt"><div class="ik-opt-see"><${Sample} pen=${pen} w=${240} h=${56} k=${1.3} max=${40} /></div>
    ${id !== 'light' && html`<div class="ik-kinds" role="radiogroup" aria-label="筆">${['pen', 'ball', 'pencil', 'brush'].map((b) => html`<button type="button" key=${b} role="radio" aria-checked=${pen.b === b} class=${cx(pen.b === b && 'is-on')} onClick=${() => put({ b, s: BRUSHES[b].sizes[1] })}><${Sample} pen=${{ ...pen, b, s: BRUSHES[b].sizes[1] }} w=${44} h=${22} max=${8} /><span>${BRUSHES[b].name}</span></button>`)}</div>`}
    <${Colors} list=${id === 'light' ? LIGHTS : INKS} value=${pen.c} onChange=${(c) => put({ c })} />
    <${Field} label="粗細"><${Slider} value=${pen.s} min=${min} max=${max} step=${0.1} label="粗細" onChange=${(s) => put({ s: Math.round(s * 10) / 10 })} /></${Field}></div>`;
}
function RubberOptions({ onClear, close }) {
  const box = boxNow(), r = box.rubber, put = (p) => setPen(box, 'rubber', p);
  return html`<div class="ik-opt"><${Seg} block label="橡皮" value=${r.mode} options=${[{ v: 'part', label: '碰到哪擦哪' }, { v: 'whole', label: '整筆擦掉' }]} onChange=${(mode) => put({ mode })} />
    <${Field} label="大小"><${Slider} value=${r.size} min=${8} max=${80} label="橡皮大小" onChange=${(size) => put({ size })} /></${Field}>
    <${Field} row label="只擦螢光筆"><${Toggle} on=${r.only} label="只擦螢光筆" onChange=${(only) => put({ only })} /></${Field}>
    ${onClear && html`<${Btn} kind="danger" block icon="trash-2" onClick=${() => { close(); onClear(); }}>擦掉整頁</${Btn}>`}</div>`;
}
function TextOptions() { const box = boxNow(); return html`<div class="ik-opt"><${Colors} list=${INKS} value=${box.text.c} onChange=${(c) => setPen(box, 'text', { c })} /><${Field} label="字的大小"><${Slider} value=${box.text.s} min=${18} max=${96} label="字的大小" onChange=${(s) => setPen(box, 'text', { s })} /></${Field}></div>`; }

// 直的筆盒把設定開在旁邊，才不會蓋住其他的筆
const beside = (n) => { const r = n.getBoundingClientRect(), right = r.left < innerWidth / 2; return { x: right ? r.right + 10 : r.left - 302, y: r.top - 6 }; };
/** 一排（或一欄）工具。點一下換工具，點已經選到的那一個就打開它的設定 */
export function Palette({ tool, onTool, items, dir = 'row', onClear, class: cls, children }) {
  const box = boxNow(); let anchor = null;
  const open = (e, id) => { anchor = e.currentTarget; if (tool !== id) return onTool(id); if (id === 'lasso') return; popover(dir === 'col' ? beside(anchor) : anchor, ({ close }) => html`<${Live} id=${id} onClear=${onClear} close=${close} />`, { width: 292 }); };
  const NAMES = { light: '螢光筆', rubber: '橡皮', lasso: '套索', text: '打字' }, ICONS = { rubber: 'eraser', lasso: 'lasso', text: 'type' };
  return html`<div class=${cx('ik-pal', `is-${dir}`, cls)} role="toolbar" aria-label="筆盒" aria-orientation=${dir === 'col' ? 'vertical' : 'horizontal'}>${items.map((id) => {
    if (id === '-') return html`<hr />`; const pen = id === 'light' ? box.light : box.pens[penIndex(id)], label = pen ? `${id === 'light' ? '螢光筆' : BRUSHES[pen.b].name}，${colorName(pen.c)}` : NAMES[id];
    return html`<button type="button" key=${id} class=${cx('ik-pt', tool === id && 'is-on')} aria-pressed=${tool === id} aria-label=${label} title=${tool === id && id !== 'lasso' ? `${label}（再點一下調整）` : label} onClick=${(e) => open(e, id)}>${pen ? html`<${Sample} pen=${pen} />` : html`<${Icon} n=${ICONS[id]} size=${20} />`}</button>`;
  })}${children}</div>`;
}
// 設定改了面板要跟著重畫，所以讀設定的元件要包在裡面
function Live({ id, ...p }) { settings.get('ink.box'); return id === 'rubber' ? html`<${RubberOptions} ...${p} />` : id === 'text' ? html`<${TextOptions} />` : html`<${PenOptions} id=${id} />`; }

/** 選了哪一支筆：每個地方自己記，但一開始都從上次用的那一支開始 */
export function useTool(items) {
  const last = settings.peek('ink.last', 'pen0'), [tool, set] = useState(items.includes(last) ? last : items.find((x) => /^pen/.test(x)) || items[0]);
  return [tool, (id) => { set(id); if (/^pen|light/.test(id)) settings.set('ink.last', id); }];
}
export const askClear = async (n) => !n || (await confirm({ title: '擦掉這一頁？', text: `上面有 ${n} 筆。擦掉之後可以按復原拿回來。`, ok: '擦掉', danger: true }));
