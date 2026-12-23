// 首頁小工具：最近用過的幾段，按一下就複製。
import { html } from '../../core/lib.mjs';
import { IconBtn } from '../../core/ui.mjs';
import { Box, Go } from '../today/widgets.mjs';
import { all, isSet, lineOf, markOf } from './data.mjs';
import { quickCopy } from './parts.mjs';
import { loadStyle } from './style.mjs';

loadStyle();
export function Quick({ size, title }) {
  const list = all().slice(0, size === 's' ? 3 : 5);
  return html`<${Box} title=${title || '常用程式碼'} to="#/snippets">${list.length ? html`<ul class="sn-its sn-w">${list.map((s) => html`<li key=${s.id} class="sn-it"><${Go} to=${'#/snippets/' + s.id}><em class=${isSet(s) ? 'is-set' : ''}>${markOf(s)}</em><span><b>${s.title}</b><small>${lineOf(s)}</small></span></${Go}>${!isSet(s) && html`<${IconBtn} n="copy" size="s" label=${`複製「${s.title}」`} onClick=${(e) => quickCopy(e.currentTarget, s)} />`}</li>`)}</ul>` : html`<p class="td-quiet">還沒有片段</p>`}</${Box}>`;
}
