// 一份頁面快照：看當時的樣子（唯讀）、和現在比哪裡不一樣、只把其中幾樣換回來。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { iconOf, titleOf } from '../../core/registry.mjs';
import { usePane } from '../../core/router.mjs';
import { fmtDate, fmtRelDay, dateOf, hm } from '../../core/time.mjs';
import { Btn, Check, Empty, Icon, List, Page, Row, Section, Seg, Skeleton, download, loadCSS, menu, prompt, sheet, toast, useAsync, cx } from '../../core/ui.mjs';
import { whenText } from '../../core/ui/object.mjs';
import { excerptOf, nameOf } from '../notes/data.mjs';
import { SNAP, ROLES, attachmentsOf, diffOf, itemsOf, pageOf, renameSnap, restoreItems, shownBlocks, snapHtml, sumOf } from './page-snaps.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
export const snapWhen = (at) => `${fmtRelDay(dateOf(at))} ${hm(new Date(at))}`;
const history = () => import('../history/index.mjs');
export async function rename(s) { const v = await prompt({ title: '這份快照叫什麼', label: '名字', value: s.title, ok: '改好' }); if (v?.trim()) renameSnap(s.id, v); }
export async function exportSnap(s) { try { const f = await snapHtml(s); download(f, f.name); toast('存成一個網頁檔了，瀏覽器直接看'); } catch (e) { console.warn(e); toast(e.message || '沒有做成功，再試一次', { tone: 'warn' }); } }
export function drop(s) { store.remove(s.id, { label: '丟掉快照' }); toast('快照移到垃圾桶了，筆記沒有動', { undo: true }); }
/** 快照的動作：清單和這一頁共用同一份 */
export const snapMenu = (s, after) => [{ label: '改名', icon: 'pencil', run: () => rename(s) }, { label: '匯出成網頁檔', icon: 'download', run: () => exportSnap(s) }, '-', { label: '丟掉這份', icon: 'trash', danger: true, run: () => { drop(s); after?.(); } }];

const peek = async (o) => { const { Look } = await history(); return sheet(() => html`<div class="br-sheet"><${Look} o=${o} /></div>`, { title: titleOf(o), icon: iconOf(o), size: 'm' }).done; };
const saveAs = async (f) => { const { saveFile } = await import('../../editor/blocks/kit.mjs'); try { await saveFile({ blobId: f.blobId }, f.name); } catch { toast('這個附件不在這台裝置上', { tone: 'warn' }); } };
const factOf = (o) => (o.kind === 'note' ? excerptOf(o.blocks || []) : [o.kind === 'task' && (o.status === 'done' ? '做完了' : '還沒做'), whenText(o)].filter(Boolean).join('・'));

function Then({ snap }) {
  const page = pageOf(snap), blocks = useMemo(() => shownBlocks(snap), [snap]), [E] = useAsync(() => import('../../editor/index.mjs'), []), files = attachmentsOf(snap), hidden = snap.items.filter((i) => i.role !== 'page').length - ROLES.reduce((n, [r]) => n + itemsOf(snap, r).filter((i) => i.o).length, 0);
  return html`<div class="br-then">${page ? html`<article><h2>${nameOf(page)}</h2>${E ? html`<${E.BlockView} blocks=${blocks} />` : html`<${Skeleton} lines=${6} />`}</article>` : html`<${Empty} small icon="lock" title="這一頁現在上了鎖" text="快照裡的內容也一起藏起來了。" />`}
    ${ROLES.map(([role, name]) => { const list = itemsOf(snap, role).filter((i) => i.o); return list.length > 0 && html`<${Section} key=${role} title=${name}><${List}>${list.map(({ o }) => html`<${Row} key=${o.id} icon=${role === 'task' && o.status === 'done' ? 'circle-check' : iconOf(o)} title=${titleOf(o)} sub=${factOf(o)} onClick=${() => peek(o)} />`)}</${List}></${Section}>`; })}
    ${files.length > 0 && html`<${Section} title="附件"><${List}>${files.map((f) => html`<${Row} key=${f.blobId} icon=${{ image: 'image', gallery: 'image', audio: 'audio-lines', video: 'video' }[f.type] || 'paperclip'} title=${f.name} sub=${f.size ? `${Math.max(1, Math.round(f.size / 1024)).toLocaleString('zh-TW')} KB` : ''} onClick=${() => saveAs(f)} end=${html`<${Icon} n="download" size=${17} />`} />`)}</${List}></${Section}>`}
    ${hidden > 0 && html`<p class="br-dim">有 ${hidden} 樣上了鎖，沒有顯示。</p>`}</div>`;
}

function Diff({ snap, onDone }) {
  const stamp = snap.items.map((i) => { const o = store.get(i.id); return o ? o.updatedAt + (o.deletedAt || '') : ''; }).join(), { list, later } = useMemo(() => diffOf(snap), [snap, stamp]), can = list.filter((r) => r.state !== 'same' && r.state !== 'shut'), [on, setOn] = useState([]), [open, setOpen] = useState(''), [busy, setBusy] = useState(false), [H] = useAsync(history, []), picked = on.filter((id) => can.some((r) => r.item.id === id));
  const flip = (id) => setOn((l) => (l.includes(id) ? l.filter((x) => x !== id) : [...l, id]));
  const back = async () => { setBusy(true); try { const n = await restoreItems(snap, picked); toast(`${n} 樣換回當時的樣子了`, { undo: true }); setOn([]); onDone?.(); } catch (e) { toast(e.message || '沒有還原成功，再試一次', { tone: 'bad' }); } setBusy(false); };
  return html`<div class="br-compare">${can.length ? html`<p class="br-dim">勾起來的會換回當時的樣子，其他不動。</p>` : html`<p class="br-dim">和現在一模一樣，沒有要還原的。</p>`}
    <ul class="br-rows">${list.map((r) => { const id = r.item.id, live = can.includes(r); return html`<li key=${id} class=${cx(open === id && 'is-open')}><div>${live ? html`<${Check} on=${on.includes(id)} onChange=${() => flip(id)} label=${`還原「${titleOf(r.was)}」`} />` : html`<${Icon} n=${r.state === 'shut' ? 'lock' : 'check'} size=${18} />`}<span><b>${r.was ? titleOf(r.was) : '鎖著的內容'}</b><small>${r.state === 'shut' ? '上了鎖，看不到' : r.text}</small></span></div>
      ${r.state === 'changed' && html`<${Btn} kind="plain" size="s" aria-expanded=${open === id} onClick=${() => setOpen(open === id ? '' : id)}>${open === id ? '收起來' : '看差別'}</${Btn}>`}${open === id && H && r.now && html`<div class="br-what"><${H.Compare} a=${r.was} b=${r.now} /></div>`}</li>`; })}</ul>
    ${later.length > 0 && html`<p class="br-dim">之後才連上的：${later.slice(0, 12).map(titleOf).join('、')}${later.length > 12 ? ` 等 ${later.length} 樣` : ''}。這些不會動。</p>`}
    ${can.length > 0 && html`<footer class="br-foot"><${Btn} kind="primary" block icon="undo-2" busy=${busy} disabled=${!picked.length} onClick=${back}>${picked.length ? `還原勾起來的 ${picked.length} 樣` : '還原勾起來的'}</${Btn}><p class="br-dim">還原前會先存一版，之後可以從版本紀錄找回來。</p></footer>`}</div>`;
}

export default function Snap({ route }) {
  const pane = usePane(), snap = store.get(route.path[1]), [tab, setTab] = useState(route.query.see === 'diff' ? 'diff' : 'then'), note = snap && store.get(snap.noteId), leave = () => pane.go('#/brain/pages');
  if (!snap || snap.kind !== SNAP || snap.deletedAt || store.veiled(snap)) return html`<${Page} title="快照" back=${leave}><${Empty} icon="camera" title="找不到這份快照" text="可能已經丟掉了，垃圾桶裡或許還有。" action=${html`<${Btn} onClick=${leave}>看其他快照</${Btn}>`} /></${Page}>`;
  const from = note && !note.deletedAt && !store.veiled(note);
  return html`<${Page} class="br-page br-snap" title=${snap.title} back=${leave} more=${() => [...(from ? [{ label: '打開現在的筆記', icon: 'arrow-up-right', run: () => pane.go('#/notes/' + note.id) }] : []), ...snapMenu(snap, leave)]}>
    <p class="br-dim">${fmtDate(dateOf(snap.at), { year: true })} ${hm(new Date(snap.at))} 留的${sumOf(snap) ? `，連同${sumOf(snap)}` : ''}。只能看，不會被改到。</p>
    <${Seg} value=${tab} onChange=${setTab} label="怎麼看" options=${[{ v: 'then', label: '當時的樣子' }, { v: 'diff', label: '和現在比' }]} />
    ${tab === 'then' ? html`<${Then} snap=${snap} />` : html`<${Diff} snap=${snap} />`}</${Page}>`;
}
