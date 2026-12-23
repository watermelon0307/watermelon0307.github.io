// 首頁的小工具：還沒讀的文章。讀到一半的排前面
import { html } from '../../core/lib.mjs';
import { usePane } from '../../core/router.mjs';
import { Empty, Btn, loadCSS } from '../../core/ui.mjs';
import { unread, minutesOf } from './data.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

export function Later({ size }) {
  const pane = usePane(), l = unread(), list = [...l.filter((c) => c.state === 'reading'), ...l.filter((c) => c.state !== 'reading')].slice(0, size === 's' ? 1 : size === 'm' ? 3 : 6);
  if (!list.length) return html`<${Empty} small icon="book-open" title="沒有等著讀的文章" action=${html`<${Btn} size="s" onClick=${() => pane.go('#/clipper?add=1')}>剪一個網頁</${Btn}>`} />`;
  return html`<div class="cw-w">${list.map((c) => html`<a key=${c.id} href=${'#/clipper/' + c.id}><b>${c.title}</b><small>${[c.site, minutesOf(c) ? `${Math.max(1, Math.round(minutesOf(c) * (1 - (c.progress || 0))))} 分鐘` : '只有網址'].filter(Boolean).join('・')}</small></a>`)}</div>`;
}
