// 畫布清單：每張都是真的縮圖。新增時挑一種開始方式。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { Page, Btn, IconBtn, Icon, Search, Seg, Empty, sheet, menu, prompt, usePress, useMore, pickFiles, toast, loadCSS } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { store } from '../../core/store.mjs';
import { titleOf, routeOf } from '../../core/registry.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { go, usePane } from '../../core/router.mjs';
import { STARTS, GROUPS } from './starts.mjs';
import { Thumb } from './thumb.mjs';
import { docText } from './doc.mjs';
import { copyCanvas, removeCanvas } from './bars.mjs';
import { has } from '../../core/find.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const made = new Map(), docOf = (s) => { if (!made.has(s.id)) made.set(s.id, s.make()); return made.get(s.id); };
const StartCard = ({ st, onPick }) => html`<button type="button" class="cnv-start" onClick=${() => onPick(st)}><${Thumb} doc=${docOf(st)} px=${200} /><b>${st.name}</b></button>`;
const BLANK = { id: 'blank', name: '空白', make: () => ({ nodes: [], edges: [] }) };
function Starts({ onPick, blank = true }) {
  const [g, set] = useState('');
  return html`<div class="cnv-starts"><${Seg} block label="種類" value=${g} onChange=${set} options=${[{ v: '', label: '全部' }, ...GROUPS.map(([v, label]) => ({ v, label: label.replace('故事與畫面', '故事').replace('流程與圖', '圖表') }))]} /><div class="cnv-starts-g">${blank && !g && html`<button type="button" class="cnv-start" onClick=${() => onPick(BLANK)}><span class="cnv-th is-blank"><${Icon} n="plus" size=${26} /></span><b>空白</b></button>`}${STARTS.filter((s) => !g || s.group === g).map((s) => html`<${StartCard} key=${s.id} st=${s} onPick=${onPick} />`)}</div></div>`;
}
export const pickStart = ({ title = '新畫布', blank = false } = {}) => sheet(({ close }) => html`<${Starts} onPick=${close} blank=${blank} />`, { title, size: 'l' }).done;
export function createCanvas({ title = '', doc = { nodes: [], edges: [] }, mode = 'free', ...more } = {}) { return store.create('canvas', { title, doc, mode, count: doc.nodes.length, ...more }, { label: '新增畫布' }); }
export async function newCanvas() { const st = await pickStart({ blank: true }); if (st) openNew(st); }
export function openNew(st) { const o = createCanvas({ title: st.id === 'blank' ? '' : st.name, doc: st.make(), ...(st.mode ? { mode: st.mode } : {}) }); go(routeOf(o)); return o; }
async function importFile() { const [f] = await pickFiles({ accept: '.json,.excalidraw,.tldr,.canvas,.mmd,.mermaid,.md,.txt' }); if (!f) return; try { const { readFile } = await import('./import.mjs'), got = await readFile(f), o = createCanvas({ title: got.title, doc: got.doc }); go('#/canvas/' + o.id); if (got.notes?.length) toast(got.notes[0], { tone: 'warn' }); } catch (e) { toast(e.message, { tone: 'bad' }); } }

export function Item({ o }) {
  const pane = usePane(), to = routeOf(o), more = (e) => menu(e, [{ label: o.pinned ? '取消釘選' : '釘在前面', icon: 'push-pin', run: () => store.update(o.id, { pinned: !o.pinned }, { label: '釘選' }) }, { label: '改名字', icon: 'pencil', run: async () => { const t = await prompt({ title: '改名字', value: o.title }); if (t !== undefined) store.update(o.id, { title: t.trim() }, { label: '改畫布名稱' }); } }, { label: '複製一張', icon: 'copy', run: () => copyCanvas(o) }, { label: '匯出', icon: 'download', run: () => import('./export.mjs').then((m) => m.exportStored(o.id)) }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => removeCanvas(o) }]), press = usePress(more, (e) => { e.preventDefault(); pane.go(to, e.metaKey || e.ctrlKey ? { tab: true } : undefined); });
  return html`<article class="cnv-item" key=${o.id}><a href=${to} ...${press}><${Thumb} doc=${o.doc} px=${320} ratio=${1.6} /></a><footer><div><b title=${titleOf(o)}>${o.pinned && html`<${Icon} n="push-pin" size=${14} title="釘選" />`}${titleOf(o)}</b><small>${fmtAgo(o.updatedAt)}</small></div><${IconBtn} n="ellipsis" size="s" label=${`「${titleOf(o)}」的更多動作`} onClick=${(e) => more(e.currentTarget)} /></footer></article>`;
}
export default function CanvasList() {
  const [q, set] = useState(''), all = store.all('canvas'), pane = usePane();
  const list = useMemo(() => { const t = q.trim().toLowerCase(); return all.filter((o) => o.mode !== 'embed' && (!t || has([titleOf(o), docText(o.doc)], t))).sort((a, b) => !!b.pinned - !!a.pinned || b.updatedAt.localeCompare(a.updatedAt)); }, [all, q]), [n, end] = useMore(list.length, 36);
  const start = (st) => openNew(st), more = () => [{ label: '匯入檔案', icon: 'folder-input', run: importFile }, { label: '加入另一台的畫布', icon: 'users', run: () => import('./together.mjs').then((m) => m.joinLive()) }, { label: '流程室', icon: 'tree-structure', run: () => pane.go('#/flowroom') }];
  if (!all.length) return html`<${Page} title="畫布" wide more=${more}><div class="cnv-first"><${Chizu} state="idle" size=${92} /><div><h2>想從哪裡開始？</h2><p>挑一種版面直接改字，或從空白畫起。</p></div></div><${Starts} onPick=${start} /></${Page}>`;
  return html`<${Page} title="畫布" wide actions=${html`<${Btn} kind="primary" icon="plus" onClick=${newCanvas}>新增畫布</${Btn}>`} more=${more}>${all.length > 6 && html`<div class="cnv-search"><${Search} value=${q} onInput=${set} placeholder="找畫布，也會找畫布裡的字" /></div>`}${list.length ? html`<div class="cnv-list">${list.slice(0, n).map((o) => html`<${Item} key=${o.id} o=${o} />`)}</div><i ref=${end} />` : html`<${Empty} icon="search" title="沒有找到" text="換一個字試試" />`}</${Page}>`;
}
