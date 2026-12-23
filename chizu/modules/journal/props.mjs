// 選到的東西可以改什麼。只列用得到的：文字有字體和底，照片有相框和濾鏡，膠帶就只有花樣。
import { html, useState } from '../../core/lib.mjs';
import { Icon, IconBtn, Btn, Seg, Slider, Stepper, ColorDots, Input, DateField, cx, sheet, menu } from '../../core/ui.mjs';
import { ElThumb, FILTERS, listText } from './page.mjs';
import { styleOf, faceList } from './styles.mjs';
import { FRAMES } from './tapes.mjs';
import { TAPES } from './tapes.mjs';
import { INKS, stampOf } from './stamps.mjs';
import { LABELS, labelOf } from './labels.mjs';
import { LIST_MARKS } from './model.mjs';
import { stickerOf } from './stickers.mjs';
import { normR, center } from './gear.mjs';
import { inkDots, softDots } from './trays.mjs';

const Tile = ({ label, on, onClick, children, c }) => html`<button type="button" class=${cx('jn-cellb', on && 'is-on', c)} aria-label=${label} title=${label} aria-pressed=${on} onClick=${onClick}>${children}</button>`;
const Grid = ({ min = 76, children }) => html`<div class="jn-grid" style=${{ '--min': min + 'px' }}>${children}</div>`;
const num = (v, d = 0) => Number(v).toFixed(d).replace(/\.0$/, '');

function TextProps({ el, page, put }) {
  const [tab, setTab] = useState('font'), s = styleOf(page.style), faces = faceList(), setBg = (l) => put(l ? { bg: l.id, px: l.pad[0], py: l.pad[1], fill: el.fill || (['line', 'dash', 'double', 'bracket'].includes(l.id) ? '#FFFFFF' : s.tint), h0: undefined } : { bg: undefined, px: 0, py: 0 }, '換文字的底');
  return html`<${Seg} block value=${tab} label="文字" options=${[{ v: 'font', label: '字' }, { v: 'flow', label: '排列' }, { v: 'bg', label: '底' }]} onChange=${setTab} />
    ${tab === 'font' && html`<div class="jn-faces-row">${faces.map((f) => html`<button type="button" key=${f.id} class=${cx('jn-face', el.font === f.id && 'is-on')} style=${{ fontFamily: f.stack, fontWeight: f.weight, fontStyle: f.italic ? 'italic' : undefined }} onClick=${() => put({ font: f.id }, '換字體')}>${f.name}</button>`)}<a class="jn-face is-add" href="#/fonts"><${Icon} n="plus" size=${16} />自己的字體</a></div>
      <${Slider} label="大小" value=${el.size} min=${7} max=${96} step=${1} format=${(v) => `大小 ${num(v)}`} onChange=${(v) => put({ size: v, lh: Math.round(v * (el.lh / el.size) * 10) / 10 }, '字的大小', 'size')} /><${ColorDots} label="顏色" colors=${inkDots(page)} value=${el.color} onChange=${(c) => put({ color: c }, '字的顏色')} />`}
    ${tab === 'flow' && html`<${Seg} block value=${el.vert ? 'vert' : el.align || 'left'} label="對齊" options=${[{ v: 'left', icon: 'align-left', label: '' }, { v: 'center', icon: 'align-center', label: '' }, { v: 'right', icon: 'align-right', label: '' }, { v: 'vert', label: '直書' }]} onChange=${(v) => put(v === 'vert' ? { vert: 1, align: 'left', ...(el.h < el.w && { w: el.h > 60 ? el.h : 72, h: Math.min(420, el.w) }) } : { align: v, ...(el.vert && { vert: undefined, w: Math.max(el.w, el.h), h: el.lh }) }, '對齊')} />
      <${Slider} label="行高" value=${el.lh / el.size} min=${1.1} max=${2.8} step=${0.05} format=${(v) => `行高 ${num(v, 2)}`} onChange=${(v) => put({ lh: Math.round(v * el.size * 10) / 10 }, '行高', 'lh')} /><${Slider} label="字距" value=${el.ls || 0} min=${0} max=${12} step=${0.5} format=${(v) => `字距 ${num(v, 1)}`} onChange=${(v) => put({ ls: v || undefined }, '字距', 'ls')} />
      <h3>格線</h3><${Seg} block value=${el.lines || ''} label="格線" options=${[{ v: '', label: '沒有' }, { v: 'solid', label: '實線' }, { v: 'dash', label: '虛線' }, { v: 'dot', label: '點線' }]} onChange=${(v) => put({ lines: v || undefined, lc: v ? el.lc || s.line : undefined }, '格線')} />
      ${!el.vert && html`<h3>每行前面</h3><div class="jn-faces-row">${[['', '沒有'], ...LIST_MARKS].map(([v, l]) => html`<button type="button" key=${v} class=${cx('jn-face', (el.mark || '') === v && 'is-on')} onClick=${() => put({ mark: v || undefined, main: el.main || s.main }, '改記號')}>${l}</button>`)}</div>`}`}
    ${tab === 'bg' && html`<${Grid} min=${84}><${Tile} label="沒有底" on=${!el.bg} onClick=${() => setBg(null)}><span class="jn-none">沒有</span></${Tile}>${LABELS.map((l) => html`<${Tile} key=${l.id} label=${l.name} on=${el.bg === l.id} onClick=${() => setBg(l)}><${ElThumb} el=${{ id: l.id, t: 'text', w: 120, h: 44, text: '', bg: l.id, fill: el.fill || s.tint }} page=${page} w=${72} h=${34} pad=${0.94} /></${Tile}>`)}</${Grid}>${el.bg && html`<${ColorDots} label="底色" colors=${softDots(page)} value=${el.fill} onChange=${(c) => put({ fill: c }, '底的顏色')} />`}`}`;
}

function PhotoProps({ el, page, put, tab, setTab }) {
  const fit = el.fit || {}, set = (o) => put({ fit: { x: 0, y: 0, z: 1, ...fit, ...o } }, '裁切照片', 'fit'), ex = { ...el, r: 0, cap: '', w: 100, h: 100 };
  return html`<${Seg} block value=${tab} label="照片" options=${[{ v: 'frame', label: '相框' }, { v: 'look', label: '濾鏡' }, { v: 'crop', label: '裁切' }]} onChange=${setTab} />
    ${tab === 'frame' && html`<${Grid} min=${72}>${FRAMES.map((f) => html`<${Tile} key=${f.id} label=${f.name} on=${(el.frame || 'none') === f.id} onClick=${() => put({ frame: f.id }, '換相框')}><${ElThumb} el=${{ ...ex, frame: f.id, ...(f.id === 'film' && { h: 72 }), ...(f.id === 'polaroid' && { w: 84 }) }} page=${page} w=${60} h=${60} pad=${0.9} /><small>${f.name}</small></${Tile}>`)}</${Grid}>`}
    ${tab === 'look' && html`<${Grid} min=${88}>${FILTERS.map(([v, l]) => html`<${Tile} key=${v} label=${l} on=${(el.look || '') === v} onClick=${() => put({ look: v || undefined }, '換濾鏡')}><${ElThumb} el=${{ ...ex, frame: 'none', look: v }} page=${page} w=${72} h=${72} pad=${0.96} /><small>${l}</small></${Tile}>`)}</${Grid}>`}
    ${tab === 'crop' && html`<p class="jn-say">在紙上拖照片，也可以挪位置。</p><${Slider} label="放大" value=${fit.z || 1} min=${1} max=${4} step=${0.02} format=${(v) => `放大 ${num(v, 1)}`} onChange=${(z) => set({ z })} /><${Slider} label="左右" value=${fit.x || 0} min=${-1} max=${1} step=${0.02} format=${() => '左右'} onChange=${(x) => set({ x })} /><${Slider} label="上下" value=${fit.y || 0} min=${-1} max=${1} step=${0.02} format=${() => '上下'} onChange=${(y) => set({ y })} /><${Btn} size="s" kind="plain" onClick=${() => put({ fit: undefined }, '裁切照片')}>回到原本</${Btn}>`}`;
}

const CAL = [['lines', '細線'], ['dots', '小的'], ['bubble', '圓圈'], ['grid', '格子布'], ['press', '鉛印'], ['strip', '直條']];
function Cells({ el, page, put }) {
  if (el.t === 'cal') return html`<${Grid} min=${84}>${CAL.map(([v, l]) => html`<${Tile} key=${v} label=${l} on=${(el.look || 'lines') === v} onClick=${() => put({ look: v }, '換月曆')}><${ElThumb} el=${{ id: v, t: 'cal', look: v, notes: {}, w: 300, h: 260 }} page=${page} w=${72} h=${62} pad=${0.96} /><small>${l}</small></${Tile}>`)}</${Grid}><div class="jn-propr"><span>月份</span><${DateField} size="s" value=${(el.m || page.date.slice(0, 7)) + '-01'} clear=${false} onChange=${(d) => d && put({ m: d.slice(0, 7) }, '換月份')} /></div>`;
  if (el.t === 'table') return el.look === 'hours' ? html`<div class="jn-propr"><span>從幾點</span><${Stepper} value=${el.from ?? 7} min=${0} max=${(el.to ?? 22) - 2} onChange=${(v) => put({ from: v }, '改時間欄')} /></div><div class="jn-propr"><span>到幾點</span><${Stepper} value=${el.to ?? 22} min=${(el.from ?? 7) + 2} max=${23} onChange=${(v) => put({ to: v }, '改時間欄')} /></div>`
    : html`<div class="jn-propr"><span>幾列</span><${Stepper} value=${el.rows || 6} min=${1} max=${16} onChange=${(v) => put({ rows: v }, '改表格')} /></div><div class="jn-propr"><span>幾欄</span><${Stepper} value=${(el.cols || [1, 1]).length} min=${1} max=${6} onChange=${(v) => put({ cols: Array.from({ length: v }, (_, i) => el.cols?.[i] || 0.3), ...(el.head && { head: Array.from({ length: v }, (_, i) => el.head[i] || '') }) }, '改表格')} /></div>
      <div class="jn-propr"><span>欄位名稱</span><${Input} value=${(el.head || []).join('、')} placeholder="用、分開" onInput=${(v) => put({ head: v.trim() ? v.split(/[、,，]/).slice(0, (el.cols || [1, 1]).length) : undefined }, '改表格', 'head')} /></div>`;
  const s = styleOf(page.style); return html`${!['faces', 'sky', 'count', 'bar', 'month', 'hours', 'grid'].includes(el.k) && html`<div class="jn-propr"><span>幾個</span><${Stepper} value=${el.n || 5} min=${1} max=${12} onChange=${(n) => put({ n }, '改格子')} /></div>`}${el.k === 'grid' && html`<div class="jn-propr"><span>橫的幾格</span><${Stepper} value=${el.cols || 7} min=${1} max=${31} onChange=${(cols) => put({ cols }, '改格子')} /></div><div class="jn-propr"><span>幾列</span><${Stepper} value=${el.rows || 1} min=${1} max=${12} onChange=${(rows) => put({ rows }, '改格子')} /></div>`}<${ColorDots} label="顏色" colors=${inkDots(page)} value=${el.main || s.main} onChange=${(c) => put({ main: c }, '換顏色')} />`;
}

/** put(要改的欄位, 說明, 合併用的鍵) */
export function Props({ el, page, put, tab, setTab }) {
  const s = styleOf(page.style); let body = null;
  if (el.t === 'text') body = html`<${TextProps} ...${{ el, page, put }} />`;
  else if (el.t === 'photo') body = html`<${PhotoProps} ...${{ el, page, put, tab, setTab }} />`;
  else if (el.t === 'sticker' && stickerOf(el.s)?.tint) body = html`<${ColorDots} label="顏色" colors=${inkDots(page)} value=${el.color} onChange=${(c) => put({ color: c }, '換顏色')} />`;
  else if (el.t === 'tape') body = html`<${Grid} min=${108}>${TAPES.map((t) => html`<${Tile} key=${t.id} label=${t.name} on=${el.s === t.id} onClick=${() => put({ s: t.id }, '換膠帶')}><${ElThumb} el=${{ id: t.id, t: 'tape', s: t.id, w: 112, h: 21 }} page=${page} w=${96} h=${28} pad=${0.96} /></${Tile}>`)}</${Grid}>`;
  else if (el.t === 'shape') body = html`${el.stroke && html`<h3>線</h3><${ColorDots} label="線的顏色" colors=${inkDots(page)} value=${el.stroke} onChange=${(c) => put({ stroke: c }, '線的顏色')} /><${Slider} label="粗細" value=${el.sw || 1} min=${0.4} max=${10} step=${0.2} format=${(v) => `粗細 ${num(v, 1)}`} onChange=${(sw) => put({ sw }, '線的粗細', 'sw')} /><${Seg} block label="線的樣子" value=${el.dash || ''} options=${[{ v: '', label: '實線' }, { v: '5 4', label: '虛線' }, { v: '1 4', label: '點線' }]} onChange=${(v) => put({ dash: v || undefined }, '線的樣子')} />`}${['rect', 'oval', 'path'].includes(el.k) && html`<h3>裡面</h3><${ColorDots} label="填色" colors=${softDots(page)} value=${el.fill} onChange=${(c) => put({ fill: c }, '填色')} />`}`;
  else if (el.t === 'stamp') body = html`<${ColorDots} label="印泥" colors=${INKS.map((c, i) => [c, ['朱紅', '深藍', '橄欖', '棕', '墨', '莓紫'][i]])} value=${el.color} onChange=${(c) => put({ color: c }, '換印泥')} />${stampOf(el.s).kind === 'text' && html`<${Input} value=${el.text || ''} maxlength="12" placeholder="要刻的字" onInput=${(v) => put({ text: v }, '改印章的字', 'stext')} />`}${stampOf(el.s).kind === 'date' && html`<div class="jn-propr"><span>日期</span><${DateField} size="s" value=${el.date || page.date} clear=${false} onChange=${(d) => put({ date: d === page.date ? undefined : d }, '改印章的日期')} /></div>`}`;
  else if (['cal', 'table', 'track'].includes(el.t)) body = html`<${Cells} ...${{ el, page, put }} />`;
  void s; return html`<div class="jn-tray">${body}<${Slider} label="透明度" value=${Math.round((el.o ?? 1) * 100)} min=${10} max=${100} format=${(v) => `濃淡 ${v}%`} onChange=${(v) => put({ o: v >= 100 ? undefined : v / 100 }, '改濃淡', 'o')} /></div>`;
}
/** 不用拖也能放準：直接按數字 */
export function askPlaceOf(getEl, put) {
  return sheet(() => { const el = getEl(); if (!el) return null; const row = (l, v, on, o) => html`<div class="jn-propr"><span>${l}</span><${Stepper} value=${Math.round(v)} label=${l} onChange=${on} ...${o} /></div>`, size = (w, h) => { const [cx, cy] = center(el); put({ x: cx - w / 2, y: cy - h / 2, w, h }, '改大小', 'size'); };
    return html`<div class="jn-tray">${row('左右', el.x, (x) => put({ x }, '移動', 'pos'), { step: 2 })}${row('上下', el.y, (y) => put({ y }, '移動', 'pos'), { step: 2 })}${row('寬', el.w, (w) => size(w, ['sticker', 'stamp', 'ink', 'pad', 'moon'].includes(el.t) ? (el.h * w) / el.w : el.h), { step: 4, min: 8, max: 900 })}${!['sticker', 'stamp', 'ink', 'pad', 'moon'].includes(el.t) && row('高', el.h, (h) => size(el.w, h), { step: 4, min: 2, max: 900 })}${row('轉幾度', el.r || 0, (r) => put({ r: normR(r) }, '旋轉', 'rot'), { step: 5 })}</div>`; }, { title: '位置與大小', size: 's' });
}
export { listText, labelOf, menu, IconBtn };
