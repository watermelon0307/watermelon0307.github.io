// 要先問一句、選一個的動作：移動、標籤、合併、拆分、匯出、上鎖…。清單、多選與筆記頁共用。
import { html, useMemo, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';

import { go, openSplit } from '../../core/router.mjs';
import { Btn, Row, Search, Field, Input, Toggle, TagField, ColorDots, Icon, Seg, sheet, dialog, popover, menu, toast, confirm, prompt, pickFiles, copyText, loadCSS } from '../../core/ui.mjs';
import { INBOX, childFolders, folderPath, makeFolder, homeOf, nameOf, createNote, blocksOf, isSealed } from './data.mjs';
import * as ops from './ops.mjs';
import { splitChoices } from './ops.mjs';
import { ext } from './ext.mjs';
import { canFloat, floatNote } from './float.mjs';
import { has } from '../../core/find.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const get = (ids) => [].concat(ids).map((id) => store.peek(id)).filter(Boolean);
const fail = (e) => toast(e?.message || '沒有完成，再試一次。', { tone: 'bad' });

// ---------- 移到資料夾 ----------
/** 選一個資料夾。回傳 folderId、null（收件箱），取消是 undefined */
export const pickFolder = (anchor, { value, title = '移到哪裡', not } = {}) => popover(anchor, ({ close }) => html`<${FolderPick} value=${value} title=${title} not=${not} close=${close} />`, { width: 300 }).done;
function FolderPick({ value, title, not = new Set(), close }) {
  const [q, set] = useState(''), s = q.trim().toLowerCase();
  const rows = useMemo(() => { const out = [], walk = (at, depth) => childFolders(at).forEach((f) => { if (not.has(f.id)) return; out.push([f, depth]); walk(f.id, depth + 1); }); walk(null, 0); return out; }, []);
  const shown = s ? rows.filter(([f]) => has(f.title, s)).map(([f]) => [f, 0]) : rows, make = () => close(makeFolder(q.trim() || '新資料夾').id);
  return html`<div class="cz-pick nt-fp"><${Search} auto value=${q} onInput=${set} placeholder=${title} onEnter=${() => (shown[0] ? close(shown[0][0].id) : q.trim() && make())} />
    <div class="nt-fp-l">${!s && html`<${Row} icon="inbox" title=${INBOX} on=${value === null} onClick=${() => close(null)} />`}
      ${shown.map(([f, d]) => html`<div key=${f.id} style=${{ paddingLeft: d * 16 + 'px' }}><${Row} icon="folder" title=${f.title || '未命名'} on=${value === f.id} onClick=${() => close(f.id)} /></div>`)}
      ${q.trim() ? html`<${Row} icon="folder-plus" title=${`新增「${q.trim()}」`} onClick=${make} />` : null}</div></div>`;
}
export async function askMove(anchor, ids) {
  const list = get(ids), to = await pickFolder(anchor, { value: list.length === 1 ? homeOf(list[0]) : undefined });
  if (to === undefined) return false;
  ops.moveTo(ids, to); toast(`移到${folderPath(to)}了`, { undo: true });
  return true;
}

// ---------- 標籤、顏色 ----------
export function askTags(ids) {
  const list = get(ids), one = list.length === 1 && list[0].id;
  if (one) return sheet(() => html`<${OneTags} id=${one} />`, { title: '標籤', center: true, size: 's' }).done;
  return sheet(({ close }) => html`<${ManyTags} ids=${list.map((n) => n.id)} close=${close} />`, { title: `標籤：${list.length} 則筆記`, center: true, size: 's' }).done;
}
const OneTags = ({ id }) => html`<div><${TagField} value=${store.get(id)?.tags || []} onChange=${(tags) => store.update(id, { tags }, { label: '修改標籤', merge: 'tag' + id, keepTime: true })} /></div>`;
function ManyTags({ ids, close }) {
  const [add, set] = useState([]), used = [...new Set(ids.flatMap((id) => store.get(id)?.tags || []))];
  return html`<div class="cz-form"><${Field} label="全部加上"><${TagField} value=${add} onChange=${set} /></${Field}>
    ${used.length > 0 && html`<${Field} label="按一下就從全部拿掉"><div class="nt-chips">${used.map((t) => html`<button type="button" key=${t} class="cz-chip" onClick=${() => { ops.dropTag(ids, t); toast(`拿掉 #${t} 了`, { undo: true }); }}>#${t}<${Icon} n="x" /></button>`)}</div></${Field}>`}
    <${Btn} kind="primary" block disabled=${!add.length} onClick=${() => { ops.addTags(ids, add); toast('加上標籤了', { undo: true }); close(); }}>加上</${Btn}></div>`;
}
export const askColor = (anchor, ids) => popover(anchor, ({ close }) => html`<div class="cz-pad nt-color"><${ColorDots} value=${get(ids)[0]?.color} onChange=${(color) => { const l = get(ids), off = l.every((n) => n.color === color); store.tx('筆記顏色', () => l.forEach((n) => store.update(n.id, { color: off ? null : color }, { keepTime: true }))); close(); }} /></div>`, { width: 330 }).done;

// ---------- 合併、拆分 ----------
export function askMerge(ids) {
  const list = get(ids).filter((n) => !isSealed(n));
  if (list.length < 2) return toast('選兩則以上沒有上鎖的筆記，才能合併。');
  return sheet(({ close }) => html`<${Merge} list=${list} close=${close} />`, { title: `合併 ${list.length} 則筆記`, icon: 'git-merge', center: true, size: 's' }).done;
}
function Merge({ list, close }) {
  const [title, setTitle] = useState(nameOf(list[0])), [keep, setKeep] = useState(false);
  const run = async () => { try { const n = await ops.mergeNotes(list.map((x) => x.id), { title, keep }); close(n); toast('合併好了', { undo: true }); go('#/notes/' + n.id); } catch (e) { fail(e); } };
  return html`<div class="cz-form"><${Field} label="合併後的標題"><${Input} value=${title} onInput=${setTitle} onEnter=${run} /></${Field}>
    <${Field} row label="原本的幾則留著" hint=${keep ? '新的這一則會連回去' : '會移到垃圾桶，30 天內找得回來'}><${Toggle} on=${keep} onChange=${setKeep} label="原本的幾則留著" /></${Field}>
    <${Btn} kind="primary" block onClick=${run}>合併</${Btn}></div>`;
}
/** 拆分。picked：編輯器裡選到的區塊 id */
export async function askSplit(id, picked = []) {
  const blocks = await blocksOf(store.peek(id)), levels = splitChoices(blocks);
  if (!picked.length && !levels.length) return toast('這則筆記沒有標題可以照著拆。先加上標題，或選一段文字再拆。');
  return sheet(({ close }) => html`<${Split} id=${id} picked=${picked} levels=${levels} close=${close} />`, { title: '拆成好幾則', icon: 'split', center: true, size: 's' }).done;
}
function Split({ id, picked, levels, close }) {
  const [how, setHow] = useState(picked.length ? 'pick' : 'head'), [level, setLevel] = useState(levels[0]?.level), [title, setTitle] = useState(''), titles = levels.find((x) => x.level === level)?.titles || [];
  const run = async () => { try { const made = await ops.splitNote(id, how === 'pick' ? { ids: picked, title } : { level }); close(true); toast(made.length > 1 ? `拆成 ${made.length} 則了` : '拆出一則了', { undo: true }); } catch (e) { fail(e); } };
  return html`<div class="cz-form">${picked.length && levels.length ? html`<${Seg} block value=${how} onChange=${setHow} options=${[{ v: 'pick', label: '選到的這段' }, { v: 'head', label: '照標題' }]} />` : null}
    ${how === 'pick' ? html`<${Field} label="新筆記的標題"><${Input} value=${title} onInput=${setTitle} placeholder="不填就用第一行" onEnter=${run} /></${Field}>` : html`${levels.length > 1 && html`<${Field} label="照哪一層標題"><${Seg} block value=${level} onChange=${setLevel} options=${levels.map((x) => ({ v: x.level, label: `標題 ${x.level}`, count: x.titles.length }))} /></${Field}>`}
      <ul class="nt-split">${titles.slice(0, 8).map((t, i) => html`<li key=${i}><${Icon} n="file-text" /><span>${t}</span></li>`)}${titles.length > 8 && html`<li><small>還有 ${titles.length - 8} 則</small></li>`}</ul>`}
    <p class="cz-dim">原本的地方會留下連結。</p><${Btn} kind="primary" block onClick=${run}>${how === 'pick' ? '拆出來' : `拆成 ${titles.length} 則`}</${Btn}></div>`;
}

// ---------- 匯出、匯入 ----------
export async function askExport(anchor, ids) {
  const { FORMATS, exportNotes } = await import('./files.mjs');
  const run = async (f) => { if (f.id === 'pdf') return (await import('./share/index.mjs')).openShare(ids, 'pdf'); const stop = toast('正在準備檔案…', { ms: 60000 }); try { const name = await exportNotes(ids, f.id); stop(); if (name) toast(`存成「${name}」了`); } catch (e) { stop(); fail(e); } };
  return menu(anchor, FORMATS.map((f) => ({ label: f.name, hint: f.desc, icon: f.icon, run: () => run(f) })), { title: '匯出成' });
}
export async function importHere(files, where = {}) {
  const { importFiles } = await import('./files.mjs'), stop = toast('正在讀檔案…', { ms: 60000 });
  try {
    const { notes, failed, hints } = await importFiles(files, where); stop();
    if (notes.length) toast(notes.length > 1 ? `匯入 ${notes.length} 則筆記了` : `匯入「${nameOf(notes[0])}」了`, { undo: true });
    if (failed.length) toast(failed[0] + (failed.length > 1 ? `（還有 ${failed.length - 1} 個檔案也打不開）` : ''), { tone: 'warn' });
    if (hints.length) toast(hints[0] + (hints.length > 1 ? `（還有 ${hints.length - 1} 件類似的）` : ''), { tone: 'warn', ms: 8000 });
    if (notes.length === 1) go('#/notes/' + notes[0].id);
    return notes;
  } catch (e) { stop(); fail(e); return []; }
}
export async function askImport(where) { const { ACCEPT } = await import('./files.mjs'), l = await pickFiles({ accept: ACCEPT, multiple: true }); if (l.length) await importHere(l, where); }
/** 剪貼簿裡的東西（文字、網頁內容、圖片）變成一則筆記 */
export async function fromClipboard(where = {}) {
  let items = null, text = '', html_ = '', files = [];
  try { items = await navigator.clipboard.read(); } catch { try { text = await navigator.clipboard.readText(); } catch { return toast('瀏覽器不讓網頁直接讀剪貼簿。開一則新筆記，自己貼上就可以。'); } }
  for (const it of items || []) {
    const img = it.types.find((t) => t.startsWith('image/')), read = async (t) => (await it.getType(t)).text();
    if (img) files.push(new File([await it.getType(img)], '剪貼簿圖片.png', { type: img }));
    else { if (it.types.includes('text/html')) html_ = await read('text/html'); if (it.types.includes('text/plain')) text = await read('text/plain'); }
  }
  if (!text.trim() && !html_ && !files.length) return toast('剪貼簿是空的');
  if (files.length) return importHere(files, where);
  const n = await createNote({ ...where, ...(html_ && /<(?:p|h\d|ul|ol|table|a|b|strong)\b/i.test(html_) ? { html: html_ } : { markdown: text }), source: 'clipboard' });
  go('#/notes/' + n.id); toast('存成筆記了', { undo: true });
  return [n];
}

// ---------- 封存、刪除、上鎖 ----------
export function doArchive(ids) { const l = get(ids), on = !l.every((n) => n.archived); ops.archive(ids, on); toast(on ? '收進封存了' : '從封存拿出來了', { undo: true, icon: 'archive' }); }
export async function askDeep(ids) {
  if (!(await confirm({ title: '深度封存', text: '內容會壓縮收起來，搜尋只找得到標題。打開那一則就會拿出來。', ok: '收起來', icon: 'archive' }))) return;
  try { const { deepArchive } = await import('./pack.mjs'), n = await deepArchive(ids); toast(`收好 ${n} 則了`, { undo: true, icon: 'archive' }); } catch (e) { fail(e); }
}
export function doTrash(ids) { const l = get(ids); if (!l.length) return; ops.trash(ids); toast(l.length === 1 ? `「${nameOf(l[0])}」移到垃圾桶了` : `${l.length} 則移到垃圾桶了`, { undo: true, icon: 'trash-2' }); }
export function askLock(id) {
  return dialog(({ close }) => html`<${LockForm} id=${id} close=${close} />`, { title: '幫這則筆記上鎖', size: 's' });
}
function LockForm({ id, close }) {
  const [a, setA] = useState(''), [b, setB] = useState(''), [err, setErr] = useState(''), [busy, setBusy] = useState(false);
  const run = async (e) => {
    e?.preventDefault?.();
    if (a.length < 4) return setErr('密碼至少要 4 個字。'); if (a !== b) return setErr('兩次輸入的不一樣。');
    setBusy(true);
    try { const { lockNote } = await import('./lock.mjs'); await lockNote(id, a); close(true); toast('鎖好了，內容已經加密', { icon: 'lock' }); } catch (x) { setBusy(false); setErr(x?.message || '沒有鎖成功，再試一次。'); }
  };
  return html`<form class="cz-form nt-lockf" onSubmit=${run}><p>鎖著的時候，搜尋和芝芝都看不到內容。標題還是看得到；裡面的圖片和檔案不會加密。</p>
    <${Field} label="密碼"><${Input} type="password" auto autocomplete="new-password" value=${a} onInput=${(v) => { setA(v); setErr(''); }} /></${Field}>
    <${Field} label="再輸入一次" error=${err}><${Input} type="password" autocomplete="new-password" value=${b} onInput=${(v) => { setB(v); setErr(''); }} /></${Field}>
    <p class="nt-warn"><${Icon} n="triangle-alert" />密碼忘記就打不開了，沒有人能幫你救回來。之前的版本紀錄和快照也會清掉。</p>
    <footer><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" type="submit" busy=${busy}>上鎖</${Btn}></footer></form>`;
}

// ---------- 換類型、存成模板、分享：由另外的資料夾提供 ----------
export async function askType(anchor, ids) {
  const { convertNote } = await ext.types(), { TYPES } = await import('./data.mjs'), now = get(ids)[0]?.type;
  if (!convertNote) return;
  return menu(anchor, TYPES.map((t) => ({ label: t.full, icon: t.icon, checked: t.id === now, run: async () => { try { for (const id of [].concat(ids)) await convertNote(id, t.id); } catch (e) { fail(e); } } })), { title: '換成別種筆記' });
}

// ---------- 一則筆記的選單（清單右鍵、長按） ----------
export function noteMenu(n, at, { pick, share, types, hide = [] } = {}) {
  const href = '#/notes/' + n.id, off = isSealed(n) || n.packed;
  return [
    { label: '在右邊並排打開', icon: 'columns-2', run: () => openSplit(href) },
    { label: '在新分頁打開', icon: 'app-window', run: () => go(href, { tab: true }) },
    canFloat() && { label: '浮在最上層', icon: 'picture-in-picture-2', run: () => floatNote(n.id) },
    pick && { label: '選取多則', icon: 'list-checks', run: pick }, '-',
    { label: n.pinned ? '取消釘選' : '釘選', icon: 'pin', run: () => ops.pin(n.id, !n.pinned) },
    { label: '移到資料夾', icon: 'folder-input', run: () => askMove(at, n.id) },
    { label: '標籤', icon: 'tag', run: () => askTags(n.id) },
    { label: '顏色', icon: 'palette', run: () => askColor(at, n.id) }, '-',
    share && { label: '分享', icon: 'share-2', run: () => share([n.id]) },
    !off && { label: '匯出', icon: 'download', run: () => askExport(at, [n.id]) },
    { label: '複製連結文字', icon: 'copy', run: async () => { if (await copyText(`[[${nameOf(n)}]]`)) toast('已複製，可以貼進別則筆記'); } },
    !off && { label: '再做一份', icon: 'copy-plus', run: () => { try { ops.duplicateNote(n.id); toast('再做了一份', { undo: true }); } catch (e) { fail(e); } } },
    types && !off && { label: '換成別種筆記', icon: 'shapes', run: () => askType(at, n.id) }, '-',
    { label: n.archived ? '取消封存' : '封存', icon: 'archive', run: () => doArchive(n.id) },
    !off && { label: '深度封存', icon: 'package', run: () => askDeep([n.id]) },
    { label: '移到垃圾桶', icon: 'trash-2', danger: true, run: () => doTrash(n.id) }
  ].filter((x) => x && !hide.includes(x.label));
}
export async function renameFolder(f) { const v = await prompt({ title: '資料夾名稱', value: f.title }); if (v?.trim()) store.update(f.id, { title: v.trim() }, { label: '改名' }); }
export async function dropFolder(f) {
  const inside = store.all('note').filter((n) => n.folderId === f.id).length, kids = childFolders(f.id);
  store.tx(`刪除資料夾「${f.title}」`, () => { for (const k of kids) store.update(k.id, { parentId: f.parentId || null }); for (const n of store.all('note', { veiled: true })) if (n.folderId === f.id) store.update(n.id, { folderId: f.parentId || null }, { keepTime: true }); store.remove(f.id); });
  toast(inside ? `資料夾刪掉了，裡面 ${inside} 則移到${folderPath(f.parentId)}` : '資料夾刪掉了', { undo: true });
}
