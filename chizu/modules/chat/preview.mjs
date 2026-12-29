import { html } from '../../core/lib.mjs';
import { Icon, Md, ObjRow } from '../../core/ui.mjs';

// 執行前的預覽：文字，或 { text, changes:[{ title, field, from, to }], items:[物件 id 或 { title, sub, icon }] }
export function Preview({ value }) {
  if (!value) return null; if (typeof value === 'string') return html`<${Md} text=${value} class="ch-pv" />`; const v = Array.isArray(value) ? { changes: value } : value;
  return html`<div class="ch-pv">${v.text && html`<${Md} text=${v.text} />`}${v.changes?.length ? html`<ul class="ch-diff">${v.changes.slice(0, 30).map((c, i) => html`<li key=${i}>${c.title && html`<b>${c.title}</b>`}${c.field && html`<small>${c.field}</small>`}<span>${(c.from ?? c.before) != null && (c.from ?? c.before) !== '' && html`<del>${String((c.from ?? c.before))}</del>`}${(c.to ?? c.after) != null && (c.to ?? c.after) !== '' && html`<ins>${String(c.to ?? c.after)}</ins>`}</span></li>`)}</ul>${v.changes.length > 30 && html`<small>還有 ${v.changes.length - 30} 項沒有列出來</small>`}` : null}${v.items?.length ? html`<div class="cz-list">${v.items.slice(0, 12).map((x, i) => (typeof x === 'string' ? html`<${ObjRow} key=${x} id=${x} />` : html`<div class="cz-row" key=${i}><div class="cz-row-main">${x.icon && html`<span class="cz-row-ic"><${Icon} n=${x.icon} /></span>`}<span class="cz-row-tx"><b>${x.title}</b>${x.sub && html`<small>${x.sub}</small>`}</span></div></div>`))}</div>${v.items.length > 12 && html`<small>共 ${v.items.length} 項</small>`}` : null}</div>`;
}
