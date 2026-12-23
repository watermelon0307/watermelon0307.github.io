// 放在「今日」的兩個小工具：今天寫幾句、一直看得到的一篇。
import { html, useState, useRef } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { today, fmtDate } from '../../core/time.mjs';
import { usePane } from '../../core/router.mjs';
import { Icon, IconBtn, Btn, pickObject, loadCSS } from '../../core/ui.mjs';
import { BlockView } from '../../editor/view.mjs';
import { newBlock, blocksToText } from '../../fmt/blocks.mjs';
import { Box } from '../today/widgets.mjs';
import { daily as day, appendBlocks, nameOf, setBlocks, progressOf } from './data.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const MAX = { s: 5, m: 10, l: 24 };
export function daily({ size }) {
  const o = day(), [v, set] = useState(''), r = useRef(), text = o ? blocksToText(o.blocks).trim() : '', add = () => { const t = v.trim(); if (!t) return; const n = day(undefined, { create: true }); appendBlocks(n.id, t.split('\n').map((content) => newBlock('paragraph', { content })), { label: '寫進每日筆記' }); set(''); r.current?.focus(); };
  return html`<${Box} title="今天寫幾句" to=${o ? '#/notes/' + o.id : '#/notes?view=daily'} note=${fmtDate(today()).split('・')[0]}>${text && html`<div class="nt-w"><${BlockView} blocks=${o.blocks.slice(-MAX[size])} compact onCheck=${(id, on) => check(o.id, id, on)} /></div>`}<div class="nt-w-in"><textarea ref=${r} rows="2" value=${v} placeholder=${text ? '再補一句' : '今天過得怎麼樣？'} aria-label="寫進今天的每日筆記" onInput=${(e) => set(e.target.value)} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); add(); } }} />${v.trim() && html`<${IconBtn} n="arrow-up" kind="primary" size="s" label="寫進去" onClick=${add} />`}</div></${Box}>`;
}
// 唯讀畫面裡的勾選框也能勾；已經連著待辦的，兩邊一起改
function check(noteId, id, on) { const n = store.peek(noteId), run = (l) => l.map((b) => (b.id === id ? { ...b, checked: on } : b.cols ? { ...b, cols: b.cols.map((c) => ({ ...c, blocks: run(c.blocks) })) } : b)); let task = null; const find = (l) => l.forEach((b) => { if (b.id === id) task = b.taskId; b.cols?.forEach((c) => find(c.blocks)); }); find(n.blocks); setBlocks(noteId, run(n.blocks), { label: on ? '勾選' : '取消勾選' }); if (task && store.has(task)) import('../../core/agenda.mjs').then((m) => m.setTaskDone(task, on)); }
export function pick({ size, cfg, setCfg }) {
  const o = cfg?.id && store.get(cfg.id), pane = usePane(), p = o && progressOf(o), choose = async (e) => { const at = e.currentTarget, x = await pickObject(at, { kinds: ['note'], title: '選一篇筆記' }); if (x) setCfg({ id: typeof x === 'string' ? x : x.id }); };
  if (!o || o.deletedAt) return html`<${Box} title="一篇筆記"><p class="td-quiet">選一篇常常要看的，它會一直在這裡。</p><${Btn} size="s" icon="note" onClick=${choose}>選一篇</${Btn}></${Box}>`;
  return html`<${Box} title=${nameOf(o)} to=${'#/notes/' + o.id} note=${p ? `${p.done}/${p.total}` : ''} action=${html`<${IconBtn} n="arrow-left-right" size="s" label="換一篇" onClick=${choose} />`}>${o.secret ? html`<button type="button" class="td-quiet nt-w-l" onClick=${() => pane.go('#/notes/' + o.id)}><${Icon} n="lock" />上鎖了，打開要輸入密碼</button>` : html`<div class="nt-w"><${BlockView} blocks=${o.blocks} compact max=${MAX[size]} empty="這一篇還沒有內容" onCheck=${(id, on) => check(o.id, id, on)} /></div>`}</${Box}>`;
}
