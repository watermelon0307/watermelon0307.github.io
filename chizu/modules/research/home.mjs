// 題目清單和文獻庫。
import { html, useState, useMemo } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { usePane, go } from '../../core/router.mjs';
import { has, foldReady } from '../../core/find.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Seg, Search, Field, Input, Area, Options, Empty, menu, sheet, toast, confirm, download, useMore, loadCSS } from '../../core/ui.mjs';
import { Chizu } from '../../mascot/index.mjs';
import { rooms, sources, sourcesOf, quotesOf, eventsOf, addRoom, dropRoom, statOf, shortOf, peek } from './data.mjs';
import { whenText } from './events.mjs';
import { Balance, SourceRow } from './parts.mjs';
import { openAdd, importFiles } from './add.mjs';
import { toBib } from './cite/bib.mjs';
import { toRis } from './cite/ris.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export function openRoom(init = {}) { return sheet(({ close }) => html`<${NewRoom} init=${init} close=${close} />`, { title: '開一個題目', size: 's' }).done; }
function NewRoom({ init, close }) {
  const [title, setTitle] = useState(init.title || ''), [why, setWhy] = useState(''), [kind, setKind] = useState('study'), save = () => { if (!title.trim()) return; const r = addRoom({ title, why, compare: kind === 'compare' }); close(r); if (!init.stay) go('#/research/' + r.id + (kind === 'compare' ? '/evidence?view=table' : '')); };
  return html`<div class="cz-form"><${Field} label="想弄清楚什麼"><${Area} auto rows=${2} value=${title} onInput=${setTitle} placeholder="寫成一個問題，例如：山泉水要多久才流出來？" /></${Field}>
    <${Field} label="從哪裡開始"><${Options} label="從哪裡開始" cols=${3} value=${kind} onChange=${setKind} options=${[{ v: 'study', label: '查資料', icon: 'book-marked' }, { v: 'paper', label: '寫論文', icon: 'graduation-cap' }, { v: 'compare', label: '比較幾樣', icon: 'columns-3' }]} /></${Field}>
    <${Field} label="為什麼想知道"><${Area} rows=${3} value=${why} onInput=${setWhy} placeholder="可以之後再寫。會放在報告的背景裡" /></${Field}><${Btn} kind="primary" block disabled=${!title.trim()} onClick=${save}>開始</${Btn}></div>`;
}
export const roomMenu = (r, done) => [{ label: r.state === 'done' ? '還要再查' : '標成做完了', icon: 'circle-check', run: () => store.update(r.id, { state: r.state === 'done' ? 'open' : 'done' }, { label: r.state === 'done' ? '重新打開題目' : '題目做完了' }) }, '-', { label: '刪除題目', icon: 'trash', danger: true, run: async () => { const n = statOf(r).quotes; if (n && !(await confirm({ title: '刪除這個題目？', text: `${n} 句摘錄會一起移到垃圾桶，來源還留在文獻庫。`, ok: '刪除', danger: true }))) return; dropRoom(r.id); done?.(); toast('刪掉了', { undo: true, icon: 'trash' }); } }];

function Rooms() {
  const l = rooms(), open = l.filter((r) => r.state !== 'done'), done = l.filter((r) => r.state === 'done');
  if (!l.length) return html`<${Empty} art=${html`<${Chizu} state="think" size=${120} label="" />`} title="有什麼想弄清楚的？" text="寫下問題，把找到的資料放在一起，芝芝幫你整理正反兩邊和參考書目。" action=${html`<${Btn} kind="primary" onClick=${() => openRoom()}>開一個題目</${Btn}>`} />`;
  const card = (r) => { const s = statOf(r); return html`<div class="rs-room" key=${r.id}><a href=${'#/research/' + r.id}><b>${r.title}</b><${Balance} n=${s} /><small>${[s.sources ? `${s.sources} 個來源` : '還沒有來源', s.claims > 0 && `${s.claims} 個主張`, fmtAgo(r.updatedAt)].filter(Boolean).join('・')}</small></a><${IconBtn} n="dots-three" size="s" label=${`「${r.title}」的更多`} onClick=${(e) => menu(e.currentTarget, roomMenu(r), { title: r.title })} /></div>`; };
  return html`<div class="rs-rooms">${open.map(card)}</div>${done.length > 0 && html`<h2 class="rs-h">做完的</h2><div class="rs-rooms is-done">${done.map(card)}</div>`}`;
}
function Library() {
  const [q, setQ] = useState(''), all = sources(), fold = foldReady(), list = useMemo(() => (q.trim() ? all.filter((s) => has([s.title, s.container, s.publisher, s.date, s.doi, s.key, ...(s.authors || []).map((a) => a.literal || `${a.given} ${a.family}`), ...(s.tags || [])], q.trim())) : all), [q, all, fold]), [n, mark] = useMore(list.length, 60);
  if (!all.length) return html`<${Empty} icon="book-marked" title="文獻庫是空的" text="貼上 DOI、ISBN 或網址就能加一份，也可以匯入 BibTeX、RIS 檔。" action=${html`<${Btn} onClick=${() => openAdd()}>加一個來源</${Btn}>`} />`;
  return html`<div class="rs-find"><${Search} value=${q} onInput=${setQ} placeholder="找題名、作者、期刊、年份" /></div>${list.slice(0, n).map((s) => html`<${SourceRow} key=${s.id} s=${s} n=${quotesOf(s.id).length} />`)}${mark}${!list.length && html`<${Empty} small icon="magnifying-glass" title="找不到" />`}`;
}
// 試算表會把 = 開頭的字當成公式算，前面加一撇
const cell = (v) => { const s = String(v ?? ''), safe = /^[=+\-@\t\r]/.test(s) ? "'" + s : s; return /[",\n]/.test(safe) ? `"${safe.replace(/"/g, '""')}"` : safe; };
/** 時間軸表格：給人看的時間之外，另外留一欄排得了順序的 */
export const eventsCsv = (events, nameOf) => '\ufeff' + [['時間', '開始', '結束', '發生了什麼', '出自', '在哪裡', '原文'], ...events.map((e) => [whenText(e), e.from.replace(/^-/, '前'), (e.to || '').replace(/^-/, '前'), e.text, e.sourceId ? nameOf(e.sourceId) : '', e.at, e.quote])].map((r) => r.map(cell).join(',')).join('\r\n');
const nameOf = (id) => { const s = peek(id); return s && !s.deletedAt ? shortOf(s) : ''; };
/** 一個題目的匯出：書目，有記事件的再加時間軸 */
export const roomExport = (r) => { const name = r.title.slice(0, 40), ev = eventsOf(r), src = sourcesOf(r.id); return [...(src.length ? exportMenu(src, name) : []), ...(ev.length ? [{ label: '匯出時間軸（CSV）', icon: 'download', run: () => download(eventsCsv(ev, nameOf), name + '・時間軸.csv', 'text/csv;charset=utf-8') }] : [])]; };
export const exportMenu = (list, name = '參考書目') => [{ label: '匯出 BibTeX', icon: 'download', run: () => download(toBib(list), name + '.bib', 'application/x-bibtex;charset=utf-8') }, { label: '匯出 RIS', icon: 'download', run: () => download(toRis(list), name + '.ris', 'application/x-research-info-systems;charset=utf-8') }];
export function Home({ tab, query }) {
  const pane = usePane(), lib = tab === 'library', all = sources();
  return html`<${Page} title="研究室" class="rs-home" actions=${html`<${IconBtn} n="plus" label=${lib ? '加一個來源' : '開一個題目'} onClick=${() => (lib ? openAdd() : openRoom())} />`} more=${() => [{ label: '匯入 BibTeX、RIS 檔', icon: 'file-input', run: () => importFiles() }, ...(all.length ? exportMenu(all, '芝芝文獻庫') : []), '-', { label: '看一則內容從哪裡來', icon: 'waypoints', run: () => pane.go('#/research/trace') }]} tabs=${html`<${Seg} block label="研究室的分頁" value=${tab} onChange=${(v) => pane.go('#/research' + (v ? '/' + v : ''))} options=${[{ v: '', label: '題目' }, { v: 'library', label: '文獻庫' }]} />`}>${lib ? html`<${Library} />` : html`<${Rooms} />`}</${Page}>`;
}
