// 首頁的小工具：正在看的幾件，一碰加一
import { html } from '../../core/lib.mjs';
import { loadCSS } from '../../core/ui.mjs';
import { doing, progressText, shelfOf } from './data.mjs';
import { Cover } from './cover.mjs';
import { Plus, href } from './shelf.mjs';

loadCSS(new URL('./style.css', import.meta.url).href); loadCSS(new URL('../album/style.css', import.meta.url).href);
export function Now({ size }) {
  const list = doing().slice(0, { s: 1, m: 3, l: 5 }[size] || 3); if (!list.length) return html`<a class="cl-w-none" href="#/collection"><b>沒有正在看的</b><small>到收藏館挑一件</small></a>`;
  return html`<div class=${'cl-w is-' + size}>${list.map((x) => { const s = shelfOf(x.part); return html`<a key=${x.id} href=${href(x)}><${Cover} x=${x} shelf=${s} /><span><b>${x.title}</b><small>${progressText(x, s) || s.words.doing}</small></span>${s.unit && html`<${Plus} x=${x} s=${s} />`}</a>`; })}</div>`;
}
