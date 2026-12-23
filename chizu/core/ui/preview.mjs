// 執行前給人看的樣子：會改哪幾項、從什麼變成什麼。資料的格式見 core/preview.mjs
import { html } from '../lib.mjs';
import { tidyPreview, labelOf, words } from '../preview.mjs';
import { nameOfId } from '../registry.mjs';
import { Icon } from './base.mjs';
import { Md } from './md.mjs';
import { ObjRow } from './object.mjs';

/** 工具的預覽。max：最多列幾項 */
export function ToolPreview({ value, max = 30 }) {
  const v = tidyPreview(value); if (!v) return null; const more = v.changes.length - max, rest = v.items.length - 12;
  return html`<div class="cz-pv">${v.text && html`<${Md} text=${v.text} />`}
    ${v.changes.length ? html`<ul>${v.changes.slice(0, max).map((c, i) => html`<li key=${i}>${(c.title || c.field) && html`<b>${c.title || c.field}${c.title && c.field && html`<small>${c.field}</small>`}</b>`}${(c.from || c.to) && html`<span>${c.from && html`<del>${c.from}</del>`}${c.from && c.to && html`<${Icon} n="arrow-right" title="改成" />`}${c.to && html`<ins>${c.to}</ins>`}</span>`}${c.note && html`<small>${c.note}</small>`}</li>`)}</ul>` : null}${more > 0 && html`<small>還有 ${more} 項沒有列出來</small>`}
    ${v.items.length ? html`<div class="cz-list">${v.items.slice(0, 12).map((x, i) => (typeof x === 'string' ? html`<${ObjRow} key=${x} id=${x} />` : html`<div class="cz-row" key=${i}><div class="cz-row-main">${x.icon && html`<span class="cz-row-ic"><${Icon} n=${x.icon} /></span>`}<span class="cz-row-tx"><b>${words(x.title)}</b>${x.sub && html`<small>${words(x.sub)}</small>`}</span></div></div>`))}</div>` : null}${rest > 0 && html`<small>共 ${v.items.length} 項</small>`}</div>`;
}
/** 沒有預覽的工具：把要用的參數列出來 */
export function ToolArgs({ tool, args }) {
  const l = Object.entries(args || {}).filter(([, v]) => v !== '' && v !== null && v !== undefined);
  return l.length ? html`<dl class="cz-args">${l.map(([k, v]) => html`<div key=${k}><dt>${labelOf(tool?.params?.properties?.[k], k)}</dt><dd>${words(v, nameOfId)}</dd></div>`)}</dl>` : null;
}
