// 試算表清單：每一本都看得到裡面前幾格。新增時從空白、檔案或常用的樣子開始。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { Page, Btn, IconBtn, Icon, Search, Empty, sheet, menu, prompt, usePress, useMore, pickFiles, useFileDrop, cx, loadCSS } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { go, usePane } from '../../core/router.mjs';
import { has } from '../../core/find.mjs';
import { isDark } from '../../core/theme.mjs';
import { useRef } from '../../core/lib.mjs';
import { pack, thumbOf, newBook } from './model.mjs';
import { STARTS } from './starts.mjs';
import { trash, pick } from './bars.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function createSheet({ title = '', book = null, live = null, ...more } = {}) { return store.create('sheet', { title, ...pack(live || newBook(book || { sheets: [{ name: '工作表 1' }] })), ...more }, { label: '新增試算表' }); }
const looks = new Map(), lookOf = (st) => { if (!looks.has(st.id)) looks.set(st.id, thumbOf(newBook(st.make()), 7, 4)); return looks.get(st.id); };
export function Thumb({ look, icon }) { if (!look) return html`<span class="ss-th is-blank">${html`<${Icon} n=${icon || 'table'} size=${26} />`}</span>`; const sum = look.w.reduce((a, b) => a + b, 0) || 1; return html`<span class="ss-th" aria-hidden="true" style=${{ '--ss-tint': isDark.value ? '28%' : '100%' }}><span class="ss-th-g" style=${{ gridTemplateColumns: look.w.map((w) => `${(w / sum) * 100}fr`).join(' ') }}>${look.rows.flatMap((r, y) => r.map((c, x) => html`<i key=${y + '.' + x} class=${cx(c.b && 'is-b')} style=${{ background: c.bg ? `color-mix(in srgb, ${c.bg} var(--ss-tint), var(--surface))` : undefined, textAlign: c.a }}>${c.t}</i>`))}</span></span>`; }
function Starts({ onPick }) { return html`<div class="ss-starts"><button type="button" onClick=${() => onPick({ id: 'blank' })}><${Thumb} icon="plus" /><b>空白</b></button><button type="button" onClick=${() => onPick({ id: 'file' })}><${Thumb} icon="file-up" /><b>開啟檔案</b><small>Excel、CSV</small></button>${STARTS.map((st) => html`<button type="button" key=${st.id} onClick=${() => onPick(st)}><${Thumb} look=${lookOf(st)} /><b>${st.name}</b></button>`)}</div>`; }
export async function openFile() { const [f] = await pickFiles({ accept: '.xlsx,.csv,.tsv,.txt,text/csv' }); if (f) (await import('./io.mjs')).openAsNew(f); }
function use(st) { if (st.id === 'file') return openFile(); const o = createSheet({ title: st.id === 'blank' ? '' : st.name, book: st.make?.() }); go('#/sheet/' + o.id); return o; }
export async function newSheet() { const st = await sheet(({ close }) => html`<${Starts} onPick=${close} />`, { title: '新的試算表', size: 'l' }).done; if (st) use(st); }

function Item({ o }) {
  const more = (at) => menu(at, [{ label: o.pinned ? '取消釘選' : '釘在前面', icon: 'pin', run: () => store.update(o.id, { pinned: !o.pinned }, { label: '釘選' }) }, { label: '改名字', icon: 'pencil', run: async () => { const t = await prompt({ title: '改名字', value: o.title }); if (t !== null) store.update(o.id, { title: t.trim() }, { label: '改試算表名稱' }); } }, { label: '再複製一本', icon: 'copy', run: () => store.create('sheet', { ...pick(o), title: `${titleOf(o)}（複本）` }, { label: '複製試算表' }) }, { label: '匯出成 Excel', icon: 'file-down', run: () => import('./io.mjs').then((m) => m.exportStored(o.id, 'xlsx')) }, '-', { label: '刪除', icon: 'trash-2', danger: true, run: () => trash(o) }]), press = usePress({ onLong: more, onMenu: more });
  return html`<article class="ss-item"><a href=${'#/sheet/' + o.id} ...${press}><${Thumb} look=${o.look} /></a><footer><div><b title=${titleOf(o)}>${o.pinned && html`<${Icon} n="pin" size=${14} title="釘選" />`}${titleOf(o)}</b><small>${fmtAgo(o.updatedAt)}</small></div><${IconBtn} n="ellipsis" size="s" label=${`「${titleOf(o)}」的更多動作`} onClick=${(e) => more(e.currentTarget)} /></footer></article>`;
}
export default function SheetList() {
  const [q, set] = useState(''), all = store.all('sheet'), box = useRef(); usePane(); useFileDrop(box, (d) => { const f = d.files?.[0]; if (f) import('./io.mjs').then((m) => m.openAsNew(f)); });
  const list = useMemo(() => all.filter((o) => !q.trim() || has([titleOf(o), o.excerpt], q)).sort((a, b) => !!b.pinned - !!a.pinned || b.updatedAt.localeCompare(a.updatedAt)), [all, q]), [n, end] = useMore(list.length, 36);
  if (!all.length) return html`<${Page} title="試算表" wide><div ref=${box}><div class="ss-first"><${Chizu} state="idle" size=${92} label="" /><div><h2>從哪裡開始？</h2><p>開一本空白的，或把手上的檔案丟進來。</p></div></div><${Starts} onPick=${use} /></div></${Page}>`;
  return html`<${Page} title="試算表" wide actions=${html`<${Btn} kind="primary" icon="plus" onClick=${newSheet}>新增</${Btn}>`} more=${() => [{ label: '開啟檔案', icon: 'file-up', run: openFile }]}><div ref=${box}>${all.length > 6 && html`<div class="ss-search"><${Search} value=${q} onInput=${set} placeholder="找試算表，也會找格子裡的字" /></div>`}${list.length ? html`<div class="ss-list">${list.slice(0, n).map((o) => html`<${Item} key=${o.id} o=${o} />`)}</div>${end}` : html`<${Empty} icon="search" title="沒有找到" text="換一個字試試" />`}</div></${Page}>`;
}
