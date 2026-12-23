// 首頁的小工具：上次寫到哪裡，按一下接著寫。
import { html } from '../../core/lib.mjs';
import { loadCSS } from '../../core/ui.mjs';
import { Box, Go } from '../today/widgets.mjs';
import { books, partsOf, lastPart, partName, lastLine, wroteOn, bookName, urlOf } from './data.mjs';
import { fmtCount } from './count.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function Resume({ size }) {
  const list = books(), b = list[0], parts = b ? partsOf(b.id) : [], part = b && lastPart(b, parts), today = wroteOn(list);
  if (!part) return html`<${Box} title="接著寫" to="#/writer"><p class="td-quiet">還沒有作品。想到什麼故事，先開一本放著。</p></${Box}>`;
  return html`<${Box} title="接著寫" to="#/writer" note=${today ? `今天 ${fmtCount(today)} 字` : ''}><${Go} to=${urlOf(b.id, part.id)} class="wr-w"><b>${b.form === 'article' ? bookName(b) : `${bookName(b)}　${partName(b, part, parts)}`}</b><p class=${size === 's' ? 'is-s' : ''}>${lastLine(part) || part.line || '還沒開始寫'}</p></${Go}></${Box}>`;
}
