// 檔案能做的事：選單、詳細頁、選取列共用同一份，按哪裡結果都一樣。
import { html, useState } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { titleOf, modules, isOn } from '../../core/registry.mjs';
import { Btn, Icon, Row, List, TagField, menu, sheet, prompt, toast, download, pickFiles, confirm } from '../../core/ui.mjs';
import { boxes, newBox, putIn, takeFrom, addTags, setStar, rename, removeFiles, addFiles, withJob, fileOf, rowOf, allFileTags, load } from './data.mjs';
import { sizeText, splitName } from './types.mjs';
import { openersOf, handTo } from './hand.mjs';

const oops = (e) => { if (e?.name !== 'AbortError') toast(/[\u4e00-\u9fff]/.test(e?.message) ? e.message : '沒有成功，再試一次', { tone: 'bad' }); };

/** 放進檔案櫃，說清楚結果。list 是 File；回傳 blob id */
export async function addAndTell(list, opt = {}) {
  if (!list.length) return []; await load();
  try {
    const r = await withJob('放進檔案', list.length, (j) => addFiles(list, { ...opt, ...j })), ids = [...r.ids, ...r.same], said = [r.ids.length && (r.ids.length === 1 ? `「${rowOf(r.ids[0])?.name || list[0].name}」放好了` : `放好 ${r.ids.length} 個檔案`), r.same.length && `${r.same.length} 個本來就有`, r.failed.length && `${r.failed.length} 個放不進來`, r.stopped && '已停止'].filter(Boolean).join('，');
    toast(said || '沒有放進任何檔案', { icon: r.failed.length ? 'alert-triangle' : 'check', tone: r.failed.length ? 'warn' : undefined, undo: r.undo || undefined, action: !r.undo && r.same[0] ? { label: '看看', run: () => go('#/files/all?f=' + r.same[0]) } : undefined });
    if (r.failed.length) console.warn(r.failed.map((f) => `${f.name}：${f.why}`).join('\n')); return ids;
  } catch (e) { oops(e); return []; }
}
export const pickAndAdd = async (opt) => addAndTell(await pickFiles({ multiple: true }), opt);

export async function saveOut(rows) {
  try { if (rows.length === 1) { const f = await fileOf(rows[0]); download(f, f.name); return; }
    const { packZip } = await import('./zipread.mjs'), files = []; for (const r of rows) files.push({ name: r.name, at: r.taken || r.at, blob: r.blob || (await fileOf(r)) });
    const z = await withJob('打包', 100, ({ signal, step }) => packZip(files, { signal, onProgress: (k) => step(Math.round(k * 100)) })); download(z, `檔案 ${new Date().toISOString().slice(0, 10)}.zip`); toast(`打包好 ${rows.length} 個檔案，${sizeText(z.size)}`, { icon: 'check' }); } catch (e) { oops(e); }
}
export async function shareOut(rows) { try { const files = await Promise.all(rows.slice(0, 20).map(fileOf)); if (!navigator.canShare?.({ files })) { toast('這個瀏覽器不能直接分享檔案，先存到裝置再傳', { tone: 'warn' }); return; } await navigator.share({ files }); } catch (e) { oops(e); } }

/** 放進哪個資料夾。不用拖曳也能搬 */
export async function chooseBox(at, ids, { from } = {}) {
  const make = async () => { const t = await prompt({ title: '新資料夾', placeholder: '例如：合約', ok: '建立並放進去' }); if (t?.trim()) store.tx(`放進「${t.trim()}」`, () => { const b = newBox(t); putIn(ids, b.id); }); if (t?.trim()) toast(`放進「${t.trim()}」了`, { undo: true }); };
  const list = boxes().filter((b) => !b.rule); if (!list.length) return make(); const inAll = (b) => ids.every((i) => rowOf(i)?.boxes.includes(b.id));
  return menu(at, [...list.map((b) => ({ label: b.title, icon: b.icon || 'folder', checked: inAll(b), run: () => { if (inAll(b)) { takeFrom(ids, b.id); toast(`從「${b.title}」拿出來了`, { undo: true }); } else { putIn(ids, b.id); toast(`放進「${b.title}」了`, { undo: true }); } } })), '-', { label: '新資料夾…', icon: 'folder-plus', run: make }, from && { label: '從這個資料夾拿出來', icon: 'folder-minus', run: () => { takeFrom(ids, from); toast('拿出來了，檔案還在', { undo: true }); } }].filter(Boolean), { title: ids.length > 1 ? `${ids.length} 個檔案放進` : '放進' });
}
function Tags({ ids, close }) {
  const shared = rowOf(ids[0])?.tags.filter((t) => ids.every((i) => rowOf(i)?.tags.includes(t))) || [], [v, setV] = useState(shared);
  return html`<div class="cz-form"><${TagField} value=${v} onChange=${setV} suggest=${allFileTags().map(([t]) => t)} placeholder="例如：參考圖、已交稿、2026" /><${Btn} kind="primary" block onClick=${() => { addTags(ids, v, shared.filter((t) => !v.includes(t))); close(); toast(ids.length > 1 ? `${ids.length} 個檔案的標籤改好了` : '標籤改好了', { undo: true }); }}>好了</${Btn}></div>`;
}
export const openTags = (ids) => sheet(({ close }) => html`<${Tags} ids=${ids} close=${close} />`, { title: ids.length > 1 ? `${ids.length} 個檔案的標籤` : '標籤', size: 's', center: true });

export async function renameOne(r) {
  const [base, ext] = splitName(r.name), v = await prompt({ title: '改名', value: base, ok: '改名', validate: (t) => (!t.trim() ? '名字不能空白' : /[\\/:*?"<>|]/.test(t) ? '檔名不能有 \\ / : * ? " < > |' : '') }); if (v == null || v.trim() === base) return; rename([{ id: r.id, to: ext ? `${v.trim()}.${ext}` : v.trim() }]); toast('改好了', { undo: true });
}
export const openRename = (rows, opt) => import('./rename-view.mjs').then((m) => m.openRename(rows, opt));
export const openShrink = (rows) => import('./shrink.mjs').then((m) => m.openShrink(rows));

/** 刪除：有人在用的不刪，告訴他在哪裡用 */
export function removeAndTell(ids, after) {
  const { removed, blocked } = removeFiles(ids); if (removed.length) { toast(removed.length > 1 ? `${removed.length} 個檔案移到垃圾桶` : `「${removed[0].name}」移到垃圾桶`, { icon: 'trash', undo: true }); after?.(); }
  if (blocked.length) sheet(({ close }) => html`<div class="fx-used"><p>${blocked.length > 1 ? '這幾個檔案' : `「${blocked[0].name}」`}還有地方在用，刪了那裡就看不到。先到那邊拿掉，再回來刪。</p><${List}>${blocked.flatMap((r) => r.owners.map((o) => ({ r, o }))).slice(0, 40).map(({ r, o }) => { const x = store.peek(o.id); return html`<${Row} key=${r.id + o.id} icon=${x?.secret ? 'lock' : 'link'} title=${x?.secret ? '鎖起來的內容' : titleOf(x)} sub=${blocked.length > 1 ? r.name : ''} onClick=${() => { close(); import('../../core/ui/object.mjs').then((m) => m.openObject(x)); }} />`; })}</${List}></div>`, { title: '還在用', size: 's', center: true });
}

/** 這種檔案接下來最可能想做的事 → [{ label, icon, run }] */
export function nextFor(r) {
  const on = (id) => modules.has(id) && isOn(id), out = [], file = () => fileOf(r), add = (label, icon, run) => out.push({ label, icon, run: () => Promise.resolve().then(run).catch(oops) });
  for (const o of openersOf(r.ext)) add(o.title, o.icon || 'arrow-square-out', async () => { const h = await o.run({ id: r.id, objId: r.obj?.id, name: r.name }); if (h) go(h); });
  if (['audio', 'video'].includes(r.type) && r.obj && on('media')) add('逐字稿與章節', 'captions', () => go('#/media/' + r.obj.id));
  if (r.ext === 'ics' && on('calendar')) add('放進日曆', 'calendar-plus', async () => { const { readICS, addRows } = await import('../calendar/sync/ics.mjs'), { plainText } = await import('./read-text.mjs'), d = readICS(await plainText(await file(), 8e6)), news = d.rows.filter((x) => x.kind !== 'same'); if (!news.length) { toast('這些日程日曆上都有了'); return; } addRows(news, { source: 'user' }); toast(`放進日曆 ${news.length} 個`, { undo: true }); });
  if (/^(csv|tsv|xlsx)$/.test(r.ext) && on('database')) add('變成資料庫', 'database', async () => { const { readTable } = await import('../../views/io.mjs'), { openImport } = await import('../database/create.mjs'); openImport({ table: await readTable(await file()) }); });
  if (/^(docx|md|markdown|txt|html?)$/.test(r.ext) && on('notes')) add('做成筆記', 'file-pen-line', async () => { const { importFiles } = await import('../notes/files.mjs'), got = await importFiles([await file()]); if (!got.notes.length) throw new Error(got.failed[0] || '讀不出來'); store.link(got.notes[0].id, r.obj?.id); toast('做成筆記了', { undo: true, action: { label: '打開', run: () => go('#/notes/' + got.notes[0].id) } }); go('#/notes/' + got.notes[0].id); });
  if (/^(apkg|colpkg)$/.test(r.ext) && on('cards')) add('匯入成記憶卡', 'layers', async () => handTo('#/cards/import', await file(), '在這一頁選同一個檔案，就會匯入成卡片'));
  if (r.type === 'font' && on('fonts')) add('加到字體', 'type', async () => { const { addFile } = await import('../fonts/library.mjs'); await addFile(await file()); toast('加到字體了，在主題工坊可以換成它', { action: { label: '去看看', run: () => go('#/fonts') } }); });
  if (r.type === 'image' && !/^(svg|gif|ico)$/.test(r.ext) && !r.temp) add('壓縮或轉檔', 'image-down', () => openShrink([r]));
  return out;
}
/** 右鍵、長按、更多 */
export function fileMenu(r, { place, arg, select, open } = {}) {
  const share = typeof navigator !== 'undefined' && navigator.canShare;
  return [open && { label: '整頁打開', icon: 'maximize-2', run: open }, ...nextFor(r).slice(0, 3), '-', { label: r.star ? '拿掉星號' : '加星號', icon: r.star ? 'star-off' : 'star', run: () => setStar([r.id], !r.star) }, { label: '放進資料夾…', icon: 'folder-input', run: () => chooseBox(anchor, [r.id], { from: place === 'box' && !store.peek(arg)?.rule ? arg : null }) }, { label: '標籤…', icon: 'tag', run: () => openTags([r.id]) }, { label: '改名', icon: 'pencil-simple', run: () => renameOne(r) }, r.type === 'image' && { label: '找相似的圖', icon: 'images', run: () => go('#/files/same?like=' + r.id) }, '-', { label: '存到這台裝置', icon: 'download', run: () => saveOut([r]) }, share && { label: '分享', icon: 'share', run: () => shareOut([r]) }, select && { label: '選取多個', icon: 'check-square', run: select }, '-', { label: '刪除', icon: 'trash', danger: true, run: () => removeAndTell([r.id]) }].filter(Boolean);
}
// 選單裡再開選單時，用最後一次按的位置
const anchor = { x: 0, y: 0 }; if (typeof addEventListener === 'function') addEventListener('pointerdown', (e) => { anchor.x = e.clientX; anchor.y = e.clientY; }, { capture: true, passive: true });

/** 收成一個 zip，原本的檔案要不要一起刪由使用者決定 */
export async function archive(rows, title = '封存') {
  const size = rows.reduce((n, r) => n + r.size, 0), name = await prompt({ title: `把 ${rows.length} 個檔案收成一個 zip`, text: `共 ${sizeText(size)}。收好會放在檔案櫃裡，原本的檔案不會動。`, value: title, ok: '收成一個' }); if (!name?.trim()) return null;
  try {
    const { packZip } = await import('./zipread.mjs'), files = []; for (const r of rows) files.push({ name: r.name, at: r.taken || r.at, blob: await fileOf(r) }); const z = await withJob('打包', 100, ({ signal, step }) => packZip(files, { signal, onProgress: (k) => step(Math.round(k * 100)) })), [id] = (await addFiles([new File([z], name.trim().replace(/\.zip$/i, '') + '.zip', { type: 'application/zip' })])).ids; if (!id) return null;
    const free = rows.filter((r) => !r.owners.length); if (free.length && await confirm({ title: '原本的檔案要刪掉嗎', text: `已經收進「${name.trim()}.zip」（${sizeText(z.size)}）。${free.length < rows.length ? `有 ${rows.length - free.length} 個還有地方在用，會留著。` : ''}刪掉的會在垃圾桶放 30 天。`, ok: `刪掉 ${free.length} 個`, cancel: '都留著' })) removeAndTell(free.map((r) => r.id)); else toast('收好了', { icon: 'check' }); return id;
  } catch (e) { oops(e); return null; }
}

export { oops };
