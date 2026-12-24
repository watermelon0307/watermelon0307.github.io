// 某一段以前的樣子：從整則筆記留下的版本裡挑出這一塊，每次不一樣的各列一份，只把這一段換回去。
import { html, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { db } from '../../../core/db.mjs';
import { ymd, timeOf, fmtRelDay } from '../../../core/time.mjs';
import { sheet, toast, useAsync, Btn, Empty, Skeleton, cx, loadCSS } from '../../../core/ui.mjs';
import { BlockView } from '../../../editor/index.mjs';
import { isTextType, blockName } from '../../../editor/registry.mjs';
import { inlineText } from '../../../fmt/blocks.mjs';
import { diffWords } from '../../../text/diff.mjs';
import { eachBlock } from '../data.mjs';
loadCSS(new URL('../style.css', import.meta.url).href);

// 收合、縮排、連著哪件待辦不算內容
const QUIET = new Set(['id', 'taskId', 'eventId', 'indent', 'folded', 'open', 'locked']);
const faceOf = (b) => JSON.stringify(Object.keys(b).filter((k) => !QUIET.has(k) && b[k] !== undefined && b[k] !== null && b[k] !== '' && b[k] !== false).sort().map((k) => [k, b[k]]));
const find = (blocks, id) => { let hit = null; eachBlock(blocks || [], (b) => { if (b.id === id) hit = b; }); return hit; };
const isBare = (b) => isTextType(b.type) && !String(b.content || '').trim();

/** 這一塊以前的樣子，新的在前：[{ at, label, block }]。和現在一樣的、空白的、重複的都不列 */
export async function pastOf(noteId, id) {
  const { flushKeep } = await import('../../history/keep.mjs'); await flushKeep().catch(() => {});
  const list = (await db.versionsOf(noteId)).sort((a, b) => (a.at < b.at ? 1 : -1)), now = find(store.peek(noteId)?.blocks, id), seen = new Set(now ? [faceOf(now)] : []), out = [];
  for (const v of list) { const b = Array.isArray(v.data?.blocks) && find(v.data.blocks, id); if (!b || isBare(b)) continue; const f = faceOf(b); if (seen.has(f)) continue; seen.add(f); out.push({ at: v.at, label: v.label, block: b }); }
  return out;
}
const wordsOf = (b) => inlineText(b.content || '');
// 文字：和現在不一樣的字加底色；圖片、表格這些就照原樣畫
function Face({ b, now }) {
  if (!now || !isTextType(b.type) || !isTextType(now.type)) return html`<${BlockView} blocks=${[{ ...b, indent: 0 }]} compact />`;
  const parts = diffWords(wordsOf(b), wordsOf(now)).filter((w) => w.op !== 'add'), all = !parts.some((w) => w.op === 'same');
  return html`<p>${parts.map((w, i) => (w.op === 'del' && !all ? html`<mark key=${i}>${w.text}</mark>` : w.text))}</p>${b.type !== now.type && html`<small>那時候是${blockName(b)}</small>`}`;
}
function Past({ noteId, id, api, close }) {
  const [list] = useAsync(() => pastOf(noteId, id), []), [busy, set] = useState(false), now = find(store.get(noteId)?.blocks, id);
  if (!list) return html`<${Skeleton} lines=${4} />`;
  const whole = () => { close(); import('../../history/index.mjs').then((m) => m.openHistory(noteId)); };
  if (!list.length) return html`<${Empty} small icon="history" title="這一段沒有別的樣子" text="每天第一次修改之前會自動留一份。改過之後再來看，就會列在這裡。" action=${html`<${Btn} onClick=${whole}>看整則的版本</${Btn}>`} />`;
  const back = async (x) => {
    set(true); const { snapshot } = await import('../../../core/versions.mjs'); await snapshot(noteId, '放回一段之前', { force: true }); const cur = api.block(id); close();
    if (!cur) return void toast('這一段剛剛不見了，沒有動到內容。', { tone: 'warn' });
    api.replace([id], [{ ...x.block, id, indent: cur.indent || 0, ...(cur.taskId && { taskId: cur.taskId }), ...(cur.eventId && { eventId: cur.eventId }) }], { label: '放回以前的一段', focus: false }); toast('放回來了，只換了這一段', { action: { label: '復原', run: () => api.undo() } });
  };
  return html`<ol class="nt-past">${list.map((x, i) => html`<li key=${x.at + i}><header><b>${x.label || `${fmtRelDay(ymd(new Date(x.at)))} ${timeOf(x.at)}`}</b>${x.label && html`<small>${fmtRelDay(ymd(new Date(x.at)))} ${timeOf(x.at)}</small>`}<span class="sp" /><${Btn} size="s" busy=${busy} onClick=${() => back(x)}>放回</${Btn}></header><div class=${cx('nt-past-b', isTextType(x.block.type) && 'is-' + x.block.type)}><${Face} b=${x.block} now=${now} /></div></li>`)}</ol>
    <button type="button" class="nt-link" onClick=${whole}>看整則的版本</button>`;
}
export function openBlockPast(noteId, id, api) { return sheet(({ close }) => html`<${Past} ...${{ noteId, id, api, close }} />`, { title: '這一段以前的樣子', icon: 'history', side: true, size: 'm' }); }
