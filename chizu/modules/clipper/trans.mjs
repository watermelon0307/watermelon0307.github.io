// 翻譯整篇：一段一段翻，翻好的存在剪藏自己身上，下次離線也看得到。
import { store } from '../../core/store.mjs';
import { settings } from '../../core/settings.mjs';
import { inlineText } from '../../fmt/blocks.mjs';

const TEXT = new Set(['paragraph', 'heading', 'quote', 'bullet', 'number', 'todo', 'callout', 'toggle']);
/** 要翻的段落 → [{ id, text }]；程式碼、表格、公式不翻 */
export function partsOf(blocks, out = []) { for (const b of blocks || []) { const t = TEXT.has(b.type) ? inlineText(b.content || '') : b.type === 'image' ? inlineText(b.caption || '') : ''; if (/\p{L}/u.test(t)) out.push({ id: b.id, text: t.trim() }); if (b.children?.length) partsOf(b.children, out); } return out; }
export const doneOf = (clip) => { const t = clip.trans?.items || {}; return partsOf(clip.blocks).every((p) => t[p.id]); };
/** 譯文版的區塊：看「只看譯文」時用 */
export const swapped = (blocks, items) => blocks.map((b) => { const t = items[b.id], n = t ? (b.type === 'image' ? { ...b, caption: t } : { ...b, content: t }) : b; return b.children?.length ? { ...n, children: swapped(b.children, items) } : n; });

/** 翻還沒翻的段落。邊翻邊存，中途停下來也不會白費 → 還有幾段沒翻好 */
export async function translateClip(id, { to = settings.peek('clipper.to', 'zh-Hant'), signal, onStep } = {}) {
  const clip = store.peek(id), { translateMany, detectLang } = await import('../translate/engine.mjs'), old = clip.trans?.to === to ? clip.trans.items : {}, parts = partsOf(clip.blocks), left = parts.filter((p) => !old[p.id]); if (!left.length) return 0;
  const from = await detectLang(parts.slice(0, 12).map((p) => p.text).join('\n').slice(0, 1500)); if (from === to) throw new Error('這一篇本來就是這種文字，不用翻。');
  let items = { ...old }; const put = () => store.update(id, { trans: { from, to, items } }, { undo: false, keepTime: true, label: '翻譯文章' }); let n = 0;
  const missing = await translateMany(left.map((p, i) => ({ i, text: p.text })), { from: from || 'auto', to, signal, title: clip.title, onPart: (map) => { for (const [i, text] of map) if (left[i] && text) { items[left[i].id] = text; n++; } items = { ...items }; put(); onStep?.(Object.keys(old).length + n, parts.length); } });
  put(); return [...missing].length;
}
