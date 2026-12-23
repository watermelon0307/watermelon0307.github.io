// 整理標點與錯字、自動排版：先選規則，再一處一處看差異，沒按「收下」就什麼都不會變。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { Btn, Seg, Toggle, sheet, toast, loadCSS } from '../../core/ui.mjs';
import { RULES, tidyBlocks, defaultRules } from './tidy.mjs';
import { autoLayout } from './layout.mjs';
import { partsOf, savePart, unitOf, keep, partName } from './data.mjs';
import { countBlocks } from './count.mjs';
import { reviewBlocks } from './review.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
/** 好幾章一起看差異：只列有改的那幾段，收下之後照 id 放回各自的章節 */
export async function reviewMany(changes, { title, why = '整理前' }) {
  const before = [], after = []; for (const { part, blocks } of changes) blocks.forEach((b) => { const old = part.blocks.find((x) => x.id === b.id); if (old && old !== b) { before.push(old); after.push(b); } });
  if (!after.length) { toast('沒有需要改的地方'); return 0; } const got = await reviewBlocks({ title, before, after, ok: '收下選的' }); if (!got) return 0;
  const to = new Map(got.map((b) => [b.id, b])); await keep(changes.map((c) => c.part), why); let n = 0;
  store.tx(title, () => changes.forEach(({ part }) => { let hit = 0; const blocks = store.peek(part.id).blocks.map((b) => { const x = to.get(b.id); if (!x || x.content === b.content) return b; hit++; return { ...b, content: x.content }; }); if (hit) { n += hit; store.update(part.id, { blocks, words: countBlocks(blocks).all }); } }));
  toast(n ? `改了 ${n} 段` : '都維持原本的', { undo: n > 0 }); return n;
}
export const tidyChanges = (parts, rules) => parts.map((part) => ({ part, ...tidyBlocks(part.blocks, rules) })).filter((x) => x.count);
function TidyForm({ book, part, whole, close }) {
  const [on, set] = useState(() => new Set(settings.peek('writer.tidy', [...defaultRules()]))), [all, setAll] = useState(whole ? 'all' : 'one'), parts = all === 'all' ? partsOf(book.id) : [part], n = tidyChanges(parts, on).reduce((s, x) => s + x.count, 0);
  const flip = (id) => { const s = new Set(on); if (!s.delete(id)) s.add(id); set(s); settings.set('writer.tidy', [...s]); }, run = () => { close(); reviewMany(tidyChanges(parts, on), { title: '整理標點與錯字' }); };
  return html`<div class="cz-form">${book.form !== 'article' && html`<${Seg} block label="範圍" value=${all} onChange=${setAll} options=${[{ v: 'one', label: `這一${unitOf(book)}` }, { v: 'all', label: '整本' }]} />`}
    <ul class="wr-rules">${RULES.map((r) => html`<li key=${r.id}><span><b>${r.name}</b><small>${r.eg}</small></span><${Toggle} label=${r.name} on=${on.has(r.id)} onChange=${() => flip(r.id)} /></li>`)}</ul>
    <${Btn} kind="primary" size="l" block disabled=${!n} onClick=${run}>${n ? `看 ${n} 段要改的` : '沒有要改的地方'}</${Btn}></div>`;
}
export const openTidy = (book, part, whole) => sheet(({ close }) => html`<${TidyForm} book=${book} part=${part} whole=${whole} close=${close} />`, { title: '整理標點與錯字', sub: part && book.form !== 'article' ? partName(book, part) : undefined, size: 's' }).done;
export async function openLayout(part) {
  const after = tidyBlocks(autoLayout(part.blocks), defaultRules()).blocks, got = await reviewBlocks({ title: '自動排版：標題、清單、標點', before: part.blocks, after, ok: '照這樣排' });
  if (!got) return false; await keep(part, '排版前'); savePart(part.id, got, { label: '自動排版' }); toast('排好了', { undo: true }); return true;
}
