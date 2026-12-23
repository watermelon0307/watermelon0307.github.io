// 今日頁的小工具：正在讀的書、每天一句摘過的話。
import { html } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { loadCSS } from '../../core/ui.mjs';
import { Box, Go } from '../today/widgets.mjs';
import { percent, isExcerpt, markHash, minutesFor } from './data.mjs';
import { spanText } from './logic.mjs';
import { Cover, hashOf } from './shelf.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);
export function NowReading({ size }) {
  const b = store.all('book').filter((x) => x.readAt && x.status !== 'done').sort((a, c) => (a.readAt < c.readAt ? 1 : -1))[0]; if (!b) return html`<${Box} title="正在讀" to="#/reader"><p class="td-quiet">書架上還沒有開始讀的書。</p></${Box}>`;
  const p = percent(b), rest = b.chars ? minutesFor(b, b.chars * (1 - (b.pct || 0))) : 0; return html`<${Box} title="正在讀" to="#/reader"><${Go} to=${hashOf(b)} class="wg-now"><${Cover} b=${b} /><span><b>${titleOf(b)}</b><i style=${{ '--p': p + '%' }} /><small>${p}%${size !== 's' && rest > 1 ? `，還要${spanText(rest)}` : ''}</small></span></${Go}></${Box}>`;
}
const hash = (s) => { let h = 2166136261; for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619); return h >>> 0; };
export function Quote() {
  const m = store.all('mark').filter((x) => isExcerpt(x) && x.text && x.text.length > 5 && store.peek(x.bookId) && !store.peek(x.bookId).deletedAt).sort((a, b) => hash(a.id + today()) - hash(b.id + today()))[0]; if (!m) return html`<${Box} title="摘句" to="#/reader/quotes"><p class="td-quiet">讀書時畫過的句子會出現在這裡。</p></${Box}>`;
  return html`<${Box} title="摘句" to="#/reader/quotes"><${Go} to=${markHash(m)} class="wg-quote"><p>${m.text}</p><small>《${titleOf(store.peek(m.bookId))}》</small></${Go}></${Box}>`;
}
