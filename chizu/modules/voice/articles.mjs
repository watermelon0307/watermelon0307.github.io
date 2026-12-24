// 存好的、可以唸的文章：剪藏，和研究裡追蹤的來源。只列出來，不連線。
import { store } from '../../core/store.mjs';
import { same } from '../../core/find.mjs';
import { titleOf } from '../../core/registry.mjs';
import { blocksToText } from '../../fmt/blocks.mjs';

const words = (c) => blocksToText(c.blocks || []).trim();
/** 有內文的剪藏，新的在前（只存了連結的唸不了） */
export const clipsToRead = () => store.all('webclip', { archived: false }).filter((c) => words(c).length > 20).sort((a, b) => ((a.createdAt || '') < (b.createdAt || '') ? 1 : -1));
clipsToRead.text = (c) => ({ title: titleOf(c), titled: true, text: [titleOf(c), words(c)].filter(Boolean).join('\n') });
/** 名稱對得上的那一篇 */
export function clipCalled(name) { const s = String(name).replace(/^[「『《]|[」』》]$|(?:這|那)?(?:一)?[篇則]?(?:的)?(?:剪藏|文章)$/g, '').trim(); return s.length > 1 ? clipsToRead().find((c) => same(titleOf(c), s)) || null : null; }
/** 追蹤的來源裡還沒看過的，新的在前 */
export function freshItems() {
  const list = store.all('research', { archived: false }).flatMap((r) => (r.feeds || []).flatMap((f) => (f.items || []).filter((x) => !x.seen && /^https?:/.test(x.link || '')))).sort((a, b) => ((a.at || '') < (b.at || '') ? 1 : -1));
  return list.map((x) => ({ title: String(x.title || x.link).slice(0, 60), url: x.link, host: new URL(x.link).hostname.replace(/^www\./, '') }));
}
