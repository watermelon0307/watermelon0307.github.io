// 唯讀顯示一份區塊（卡片、預覽、分享、差異比較）。摺疊可以打開，但只在這個畫面，不會改到內容。
import { html, useMemo, signal } from '../core/lib.mjs';
import { cx, loadCSS } from '../core/ui/hooks.mjs';
import { listNumbers, hiddenIds } from '../fmt/blocks.mjs';
import { RowView, setRows } from './rows.mjs';
loadCSS(new URL('./editor.css', import.meta.url).href);   // 只用唯讀的（小工具、版本比較）也要有樣式

function Rows({ blocks, view }) {
  const nums = useMemo(() => listNumbers(blocks), [blocks]), hid = hiddenIds(blocks);
  return (hid.size ? blocks.filter((b) => !hid.has(b.id)) : blocks).map((b) => html`<${RowView} key=${b.id} b=${b} n=${nums.get(b.id)} view=${view} />`);
}
setRows(Rows);

// max：最多顯示幾塊　onCheck(id, on)：讓唯讀畫面裡的待辦也能勾
export function BlockView({ blocks = [], compact, max, onCheck, class: c, empty }) {
  const folds = useMemo(() => signal(new Map()), []), f = folds.value, view = useMemo(() => ({ compact, onCheck, fold: (id) => { const m = new Map(folds.peek()); m.set(id, !m.get(id)); folds.value = m; } }), [compact, onCheck]);
  const list = useMemo(() => (f.size ? blocks.map((b) => (f.get(b.id) ? (b.type === 'toggle' ? { ...b, open: b.open === false } : { ...b, folded: !b.folded }) : b)) : blocks), [blocks, f]), cut = max && list.length > max ? list.slice(0, max) : list;
  if (!cut.length || (cut.length === 1 && cut[0].type === 'paragraph' && !cut[0].content)) return empty ? html`<p class="ed-none">${empty}</p>` : null;
  return html`<div class=${cx('ed is-view', compact && 'is-compact', c)}><div class="ed-root"><${Rows} blocks=${cut} view=${view} /></div>${cut.length < list.length && html`<p class="ed-more">還有 ${list.length - cut.length} 段</p>`}</div>`;
}
