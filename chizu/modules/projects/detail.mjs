// 任務的詳細。寬的時候停在看板右邊，窄的時候從旁邊（手機從底下）出來。
// 欄位用共用的 FieldForm；這裡補上子任務、檢查清單、附件、時間、留言。沒有內容的只留一顆小鈕，不佔位置。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { Icon, IconBtn, Btn, Check, Input, Area, Img, DurationField, Progress, menu, popover, sheet, toast, pickFiles, lightbox, download, cx } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { blobs } from '../../core/blobs.mjs';
import { titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { shortId } from '../../core/id.mjs';
import { childrenOf, setTaskDone, isLate } from '../../core/agenda.mjs';
import { nowISO, fmtAgo, fmtDuration, fmtRelDay } from '../../core/time.mjs';
import { FieldForm, recordMenu, keepFiles } from '../../views/index.mjs';
import { logTime, spentOf } from '../tasks/logic.mjs';
import { projectSource } from './source.mjs';
import { addTasks } from './templates.mjs';

// 專案頁開著而且夠寬時，由它接手把詳細放在右邊
let host = null;
export function setHost(fn) { host = fn; return () => { if (host === fn) host = null; }; }
export function openTask(projectId, id, how) {
  if (how === 'page') return go('#/tasks/' + id); if (host?.(projectId, id)) return null;
  return sheet(({ close }) => html`<${Pages} projectId=${projectId} id=${id} close=${close} />`, { title: titleOf(store.peek(projectId)), side: true, size: 'l', cls: 'pj-sheet', actions: ({ close }) => html`<${Tools} id=${id} source=${projectSource(projectId)} close=${close} />` });
}
function Pages({ projectId, id }) { const [cur, set] = useState(id); return html`<${TaskBody} key=${cur} projectId=${projectId} id=${cur} onOpen=${set} />`; }
const Tools = ({ id, source, close }) => html`<${IconBtn} n="arrows-out" label="打開完整的一頁" onClick=${() => { close(); setTimeout(() => go('#/tasks/' + id), 60); }} /><${IconBtn} n="dots-three" label="更多" onClick=${(e) => menu(e.currentTarget, recordMenu(source, store.peek(id), { after: close }))} />`;

/** 停在右邊的那一欄 */
export function TaskPanel({ projectId, id, onOpen, onClose }) {
  const source = projectSource(projectId); useEffect(() => { const h = (e) => { if (e.key === 'Escape' && !e.defaultPrevented && !document.querySelector('.cz-sheet, .cz-pop') && !/^(?:INPUT|TEXTAREA)$/.test(e.target.tagName)) onClose(); }; document.addEventListener('keydown', h); return () => document.removeEventListener('keydown', h); }, []);
  return html`<aside class="pj-panel" aria-label="任務詳細"><header><${IconBtn} n="x" label="關閉" onClick=${onClose} /><span class="sp" /><${Tools} id=${id} source=${source} close=${onClose} /></header><div class="pj-panel-b"><${TaskBody} key=${id} projectId=${projectId} id=${id} onOpen=${onOpen} /></div></aside>`;
}

function TaskBody({ projectId, id, onOpen }) {
  const source = projectSource(projectId), t = store.get(id), [shown, show] = useState([]); if (!source) return null; if (!t || t.deletedAt) return html`<${FieldForm} source=${source} item=${{ id }} />`;
  const parent = t.parentId && store.get(t.parentId), kids = childrenOf(id), on = (k, has) => has || shown.includes(k), parts = [['kids', '子任務', 'tree-structure', kids.length > 0], ['check', '檢查清單', 'list-checks', t.checklist?.length > 0], ['files', '附件', 'paperclip', t.attachments?.length > 0], ['time', '時間', 'timer', spentOf(id) > 0]];
  const add = (k, e) => (k === 'files' ? addFiles(id) : k === 'time' ? askTime(e, id) : show([...shown, k])), blank = parts.filter(([k, , , has]) => !on(k, has));
  return html`${parent && !parent.deletedAt && html`<button type="button" class="pj-up" onClick=${() => onOpen(parent.id)}><${Icon} n="caret-left" /><span>${titleOf(parent)}</span></button>`}
    <${FieldForm} source=${source} item=${t}>
      ${on('kids', kids.length) && html`<${Kids} t=${t} kids=${kids} auto=${shown.includes('kids')} onOpen=${onOpen} />`}${on('check', t.checklist?.length) && html`<${Checks} t=${t} auto=${shown.includes('check')} />`}${t.attachments?.length > 0 && html`<${Files} id=${id} list=${t.attachments} />`}${spentOf(id) > 0 && html`<${Spent} t=${t} />`}
      ${blank.length > 0 && html`<div class="pj-adds">${blank.map(([k, name, icon]) => html`<${Btn} key=${k} kind="plain" size="s" icon=${icon} onClick=${(e) => add(k, e.currentTarget)}>${name}</${Btn}>`)}</div>`}
      <${Comments} t=${t} /></${FieldForm}>`;
}
const Part = ({ title, note, action, children }) => html`<section class="pj-part"><header><h4>${title}</h4>${note && html`<small>${note}</small>`}<span class="sp" />${action}</header>${children}</section>`;
/** 打一行按 Enter 就加一件，貼上好幾行就加好幾件 */
function AddLine({ label, onAdd, auto }) {
  const [v, set] = useState(''), send = (text = v) => { const l = text.split('\n').map((x) => x.replace(/^[-*•]\s*(?:\[.\]\s*)?/, '').trim()).filter(Boolean); if (l.length) onAdd(l); set(''); };
  return html`<label class="pj-line"><${Icon} n="plus" /><${Input} class="is-bare" value=${v} onInput=${set} placeholder=${label} aria-label=${label} auto=${auto} enterkeyhint="done" onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); send(); } }} onBlur=${() => send()} onPaste=${(e) => { const s = e.clipboardData?.getData('text/plain') || ''; if (s.includes('\n')) { e.preventDefault(); send(v + s); } }} /></label>`;
}
function Kids({ t, kids, auto, onOpen }) {
  const done = kids.filter((k) => k.status === 'done').length;
  return html`<${Part} title="子任務" note=${kids.length ? `${done}/${kids.length}` : ''}>${kids.map((k) => html`<div class=${cx('pj-kid', k.status === 'done' && 'is-done')} key=${k.id}><${Check} on=${k.status === 'done'} label=${`完成「${titleOf(k)}」`} onChange=${(v) => setTaskDone(k.id, v)} /><button type="button" onClick=${() => onOpen(k.id)}><span>${titleOf(k)}</span>${k.due && html`<small class=${isLate(k) ? 'is-bad' : ''}>${fmtRelDay(k.due)}</small>`}</button></div>`)}<${AddLine} label="加一件子任務" auto=${auto} onAdd=${(l) => addTasks(t.projectId, l.map((title) => ({ title, parent: t.id })))} /></${Part}>`;
}
function Checks({ t, auto }) {
  const list = t.checklist || [], set = (checklist, label = '改檢查清單') => store.update(t.id, { checklist }, { label }), at = (i, patch) => list.map((c, k) => (k === i ? { ...c, ...patch } : c)), done = list.filter((c) => c.completed).length;
  return html`<${Part} title="檢查清單" note=${list.length ? `${done}/${list.length}` : ''}>${list.map((c, i) => html`<div class=${cx('pj-kid', c.completed && 'is-done')} key=${i + c.title}><${Check} on=${c.completed} label=${c.title} onChange=${(v) => set(at(i, { completed: v }), v ? '勾一項' : '取消勾選')} /><${Line} value=${c.title} onSave=${(title) => set(title ? at(i, { title }) : list.filter((_, k) => k !== i))} /><${IconBtn} n="x" size="s" label=${`拿掉「${c.title}」`} onClick=${() => set(list.filter((_, k) => k !== i), '拿掉一項')} /></div>`)}<${AddLine} label="加一項" auto=${auto} onAdd=${(l) => set([...(store.peek(t.id).checklist || []), ...l.map((title) => ({ title, completed: false }))], '加檢查項目')} /></${Part}>`;
}
function Line({ value, onSave }) { const [v, set] = useState(value); useEffect(() => set(value), [value]); return html`<${Area} class="pj-edit" rows=${1} value=${v} aria-label="檢查項目" onInput=${(x) => set(x.replace(/\n/g, ' '))} onBlur=${() => v.trim() !== value && onSave(v.trim())} onKeyDown=${(e) => { if (e.key === 'Enter' && !e.isComposing) { e.preventDefault(); e.target.blur(); } }} />`; }

// ---------- 附件 ----------
const fileId = (f) => f.id || f.blobId, isPic = (f) => f.mime?.startsWith('image/');
export async function addFiles(id, given) {
  const files = given || (await pickFiles({ multiple: true })); if (!files?.length) return; const made = (await keepFiles(files)).map(({ blobId, ...f }) => ({ id: blobId, ...f })); if (!made.length) return;
  store.update(id, { attachments: [...(store.peek(id).attachments || []), ...made] }, { label: `加 ${made.length} 個附件` });
}
export async function saveFile(f) { const b = await blobs.get(fileId(f)); if (b) download(b.blob || b, f.name); else toast('這個檔案不在這台裝置上', { tone: 'warn' }); }
export const sizeText = (n) => (!n ? '' : n < 1024 ? `${n} B` : n < 1048576 ? `${Math.round(n / 1024)} KB` : `${(n / 1048576).toFixed(1)} MB`);
export function Files({ id, list, bare }) {
  const pics = list.filter(isPic), drop = (f) => { const owner = f.owner || id; store.update(owner, { attachments: (store.peek(owner).attachments || []).filter((x) => fileId(x) !== fileId(f)) }, { label: '拿掉附件' }); toast('拿掉附件了', { undo: true }); };
  const body = html`<div class="pj-files">${list.map((f) => html`<div key=${fileId(f)} class=${isPic(f) ? 'is-pic' : ''}><button type="button" title=${f.name} onClick=${() => (isPic(f) ? lightbox(pics.map((p) => ({ blobId: fileId(p), caption: p.name })), pics.indexOf(f)) : saveFile(f))}>${isPic(f) ? html`<${Img} id=${fileId(f)} alt=${f.name} />` : html`<${Icon} n="file-text" />`}<span><b>${f.name}</b><small>${[f.from, sizeText(f.size)].filter(Boolean).join('・')}</small></span></button><${IconBtn} n="dots-three" size="s" label=${`「${f.name}」的選項`} onClick=${(e) => menu(e.currentTarget, [{ label: '下載', icon: 'download', run: () => saveFile(f) }, { label: '拿掉', icon: 'trash', danger: true, run: () => drop(f) }])} /></div>`)}</div>`;
  return bare ? body : html`<${Part} title="附件" note=${list.length} action=${html`<${IconBtn} n="plus" size="s" label="加附件" onClick=${() => addFiles(id)} />`}>${body}</${Part}>`;
}

// ---------- 時間 ----------
function askTime(anchor, id) {
  popover(anchor, ({ close }) => html`<${TimeBox} done=${(m) => { close(); if (m > 0) { logTime(id, m); toast(`記下 ${fmtDuration(m)}`, { undo: true }); } }} />`, { width: 280, cls: 'pj-time' });
}
function TimeBox({ done }) { const [m, set] = useState(30); return html`<h4>剛剛花了多久</h4><${DurationField} value=${m} onChange=${set} /><${Btn} kind="primary" block disabled=${!m} onClick=${() => done(m)}>記下來</${Btn}>`; }
function Spent({ t }) {
  const spent = spentOf(t.id), over = t.estimate && spent > t.estimate;
  return html`<${Part} title="時間" action=${html`<${IconBtn} n="plus" size="s" label="記時間" onClick=${(e) => askTime(e.currentTarget, t.id)} />`}><p class="pj-spent">花了 ${fmtDuration(spent)}${t.estimate ? html`<small class=${over ? 'is-bad' : ''}>${over ? `比預估多 ${fmtDuration(spent - t.estimate)}` : `預估 ${fmtDuration(t.estimate)}`}</small>` : ''}</p>${t.estimate > 0 && html`<${Progress} value=${Math.min(spent, t.estimate)} max=${t.estimate} label="已花的時間" />`}</${Part}>`;
}

// ---------- 留言 ----------
function Comments({ t }) {
  const list = t.comments || [], [v, set] = useState(''), [edit, setEdit] = useState(null), save = (comments, label) => store.update(t.id, { comments }, { label });
  const send = () => { const text = v.trim(); if (!text) return; if (edit) save(list.map((c) => (c.id === edit ? { ...c, text } : c)), '改留言'); else save([...list, { id: shortId(8), text, at: nowISO() }], '留言'); set(''); setEdit(null); };
  const opts = (c) => (e) => menu(e.currentTarget, [{ label: '修改', icon: 'pencil-simple', run: () => { setEdit(c.id); set(c.text); } }, { label: '刪除', icon: 'trash', danger: true, run: () => { save(list.filter((x) => x.id !== c.id), '刪除留言'); toast('刪掉留言了', { undo: true }); } }]);
  return html`<${Part} title="留言" note=${list.length || ''}>${list.map((c) => html`<div class=${cx('pj-say', edit === c.id && 'is-on')} key=${c.id}><p>${c.text}</p><footer><small>${fmtAgo(c.at)}</small><${IconBtn} n="dots-three" size="s" label="留言的選項" onClick=${opts(c)} /></footer></div>`)}
    <div class="pj-send"><${Area} value=${v} rows=${1} max=${160} placeholder=${edit ? '改這則留言' : '寫下進展或想法'} aria-label="留言" onInput=${set} onKeyDown=${(e) => { if (e.key === 'Enter' && (e.metaKey || e.ctrlKey) && !e.isComposing) { e.preventDefault(); send(); } if (e.key === 'Escape' && edit) { e.stopPropagation(); setEdit(null); set(''); } }} />${v.trim() && html`<${IconBtn} n="arrow-up" label=${edit ? '儲存留言' : '送出留言'} on onClick=${send} />`}</div></${Part}>`;
}
