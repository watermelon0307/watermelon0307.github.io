// 分欄：2～4 欄，每一欄是一個完整的編輯器。拖中間的線調寬；窄的畫面自動改成上下排。
import { html, useRef, useState } from '../../core/lib.mjs';
import { cx } from '../../core/ui/hooks.mjs';
import { defineBlock, createBlock, blockText } from '../registry.mjs';
import { cloneBlocks } from '../../fmt/blocks.mjs';
import { BlockEditor } from '../index.mjs';
import { Box, Tool, More, dragBy, clamp } from './kit.mjs';

const MAX = 4, even = (n) => Math.round(100 / n), blank = (blocks) => !blocks?.some((b) => b.type !== 'paragraph' || b.content);
const colsOf = (b) => (b.cols?.length ? b.cols : [{ w: 50, blocks: [] }, { w: 50, blocks: [] }]).map((c) => ({ ...c, w: c.w > 0 ? c.w : 50, blocks: c.blocks || [] }));

function ColumnsBlock({ block, update, api, readOnly, selected }) {
  const box = useRef(), [live, setLive] = useState(null), cols = colsOf(block), ws = live || cols.map((c) => c.w), now = () => colsOf(api.block?.(block.id) || block);
  const put = (next, label) => update({ cols: next }, { label });
  const type = (i, blocks, info) => update({ cols: now().map((c, j) => (j === i ? { ...c, blocks } : c)) }, { label: info?.label || '打字', merge: info?.merge ? `${block.id}:${i}:${info.merge}` : undefined });
  const add = () => { const n = cols.length + 1; put([...now().map((c) => ({ ...c, w: even(n) })), { w: even(n), blocks: [] }], '加一欄'); };
  // 拿掉一欄時內容不能跟著不見：接到前一欄後面
  const drop = (i) => { const c = now(), to = i ? i - 1 : 1, rest = blank(c[i].blocks) ? [] : c[i].blocks; put(c.map((x, j) => (j !== to ? x : { ...x, blocks: i ? [...x.blocks.filter((b, k, a) => k < a.length - 1 || b.type !== 'paragraph' || b.content), ...rest] : [...rest, ...x.blocks] })).filter((_, j) => j !== i).map((x) => ({ ...x, w: even(c.length - 1) })), '拿掉一欄'); };
  const melt = () => { const all = now().flatMap((c) => (blank(c.blocks) ? [] : c.blocks)); api.replace([block.id], all.length ? all : [createBlock('paragraph')], { label: '取消分欄' }); };
  const leave = (dir) => { if (dir === 'up' && now().every((c) => blank(c.blocks))) api.replace([block.id], [createBlock('paragraph')], { label: '取消分欄' }); else api.leave(block.id, dir); return true; };
  const widths = (i, d) => { const sum = cols[i].w + cols[i + 1].w, a = clamp(cols[i].w + d, sum * 0.2, sum * 0.8); return cols.map((c, j) => Math.round(j === i ? a : j === i + 1 ? sum - a : c.w)); };
  const down = (e, i) => { const all = cols.reduce((s, c) => s + c.w, 0), px = box.current.clientWidth - 24 * (cols.length - 1), part = (dx) => widths(i, (dx / px) * all); dragBy(e, { move: (dx) => setLive(part(dx)), done: (dx) => { setLive(null); if (dx) { const w = part(dx); put(now().map((c, j) => ({ ...c, w: w[j] })), '調整欄寬'); } } }); };
  const more = () => [
    { label: '每欄一樣寬', icon: 'columns-3', run: () => put(now().map((c) => ({ ...c, w: even(cols.length) })), '調整欄寬') },
    cols.length > 2 && { label: '拿掉一欄', icon: 'trash', sub: cols.map((_, i) => ({ label: `第 ${i + 1} 欄`, hint: blank(cols[i].blocks) ? '空的' : '內容併到旁邊', run: () => drop(i) })) },
    { label: '取消分欄', icon: 'rows-3', run: melt }
  ];
  return html`<${Box} kind="columns" ...${{ selected, readOnly }} tools=${html`${cols.length < MAX && html`<${Tool} n="between-vertical-start" label="加一欄" onClick=${add} />`}<${More} items=${more} />`}>
    <div class=${cx('eb-co', `n-${cols.length}`)} ref=${box}>${cols.map((c, i) => html`<div class="eb-co-i" key=${i} style=${{ flexGrow: ws[i] }}>
      ${i > 0 && !readOnly && html`<i class="eb-co-r" data-live="" role="separator" tabindex="0" aria-orientation="vertical" aria-label="調整欄寬" onPointerDown=${(e) => down(e, i - 1)} onKeyDown=${(e) => { const d = { ArrowLeft: -4, ArrowRight: 4 }[e.key]; if (d) { e.preventDefault(); const w = widths(i - 1, d); put(now().map((x, j) => ({ ...x, w: w[j] })), '調整欄寬'); } }} />`}
      <${BlockEditor} blocks=${c.blocks} readOnly=${readOnly} noteId=${api.noteId} tail=${0} label=${`第 ${i + 1} 欄`} placeholder="寫在這一欄" onChange=${(blocks, info) => type(i, blocks, info)} onLeave=${leave} /></div>`)}</div></${Box}>`;
}
const make = (n) => ({ cols: Array.from({ length: n }, () => ({ w: even(n), blocks: [] })) });
defineBlock({ type: 'columns', name: '分欄', group: 'more', icon: 'columns-2', keywords: 'columns layout 並排 左右 版面', View: ColumnsBlock,
  variants: [2, 3, 4].map((n) => ({ id: n === 2 ? 'columns' : 'columns' + n, name: ['兩', '三', '四'][n - 2] + '欄', icon: `columns-${n}`, keywords: `${n} 欄`, fields: make(n) })),
  toText: (b) => colsOf(b).flatMap((c) => c.blocks.map(blockText)).filter(Boolean).join('\n'), turnInto: [], from: (b) => ({ content: undefined, cols: [{ w: 50, blocks: cloneBlocks([{ ...createBlock('paragraph'), content: b.content || '' }]) }, { w: 50, blocks: [] }] }) });
