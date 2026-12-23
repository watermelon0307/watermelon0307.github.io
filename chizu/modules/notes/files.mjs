// 匯出與匯入。轉換都在 fmt/，這裡準備圖片、問要哪一種、把結果存成檔案或放進來。
import { html, useState, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { blobs, blobIdsIn } from '../../core/blobs.mjs';
import { newId } from '../../core/id.mjs';
import { titleOf } from '../../core/registry.mjs';
import { snapshot } from '../../core/versions.mjs';
import { nowISO } from '../../core/time.mjs';
import { sheet, toast, download, copyText, pickFiles, Icon, Btn, Field, Select, Spinner, Note, loadCSS } from '../../core/ui.mjs';
import { go } from '../../core/router.mjs';
import { newBlock, walk, blocksToText } from '../../fmt/blocks.mjs';
import { blocksToMd, mdToBlocks } from '../../fmt/md.mjs';
import { extOfMime } from '../../fmt/media.mjs';
import { nameOf, excerptOf, folderPath, folders, makeNote } from './data.mjs';
import { boxOf } from './secret.mjs';
loadCSS(new URL('./style.css', import.meta.url).href);

// ── 匯出 ──
const safe = (s) => String(s || '').replace(/[\\/:*?"<>|\n\r\t]+/g, ' ').trim().slice(0, 80) || '筆記';
// 上鎖的要先打開才匯得出去
const open = (n) => (n.secret ? (boxOf(n.id) ? { ...n, title: nameOf(n), secret: false, cipher: undefined, blocks: boxOf(n.id).blocks } : null) : { ...n, title: nameOf(n) });
const nameById = (id) => { const o = store.peek(id); return o ? titleOf(o) : null; };
const dataURL = (blob) => new Promise((ok, no) => { const r = new FileReader(); r.onload = () => ok(r.result); r.onerror = no; r.readAsDataURL(blob); });
async function toPNG(blob) { const img = await createImageBitmap(blob), c = document.createElement('canvas'), k = Math.min(1, 2400 / Math.max(img.width, img.height)); c.width = img.width * k; c.height = img.height * k; c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); return new Promise((r) => c.toBlob(r, 'image/png')); }
async function pictures(blocks) { const { DRAWN, pictureOf } = await import('../../editor/picture.mjs'), list = [], out = new Map(); walk(blocks, (b) => { if (DRAWN.has(b.type)) list.push(b); }); for (const b of list) { const p = await pictureOf(b); if (p) out.set(b.id, p); } return out; }

export const asMd = (n, opts) => blocksToMd(n, { nameOf: nameById, asset: (id, b) => 'asset:' + (b?.name || b?.title || id), ...opts });
async function asHtml(n, { theme = 'auto', print } = {}) {
  const { blocksToHtml } = await import('../../fmt/html.mjs'), urls = new Map(), pics = await pictures(n.blocks); for (const id of blobIdsIn(n.blocks)) { const b = await blobs.blob(id); if (b && b.size < 40e6) urls.set(id, await dataURL(b)); } const drawn = new Map(); for (const [id, p] of pics) drawn.set(id, await dataURL(p));
  return blocksToHtml(n, { standalone: true, theme, print, toc: !print, nameOf: nameById, asset: (id) => urls.get(id) || null, render: (b) => (drawn.has(b.id) ? `<p><img src="${drawn.get(b.id)}" alt="" style="max-width:100%"></p>` : null) });
}
async function asDocx(n) {
  const { blocksToDocx, docxAssets, docxImageOk } = await import('../../fmt/docx.mjs'), images = {}, pics = await pictures(n.blocks); for (const [id, p] of pics) images[id] = { bytes: new Uint8Array(await p.arrayBuffer()), mime: 'image/png' };
  for (const a of docxAssets(n)) if (a.type === 'image' && !images[a.key] && a.key.startsWith('blob_')) { const b = await blobs.blob(a.key); if (!b) continue; try { const x = docxImageOk(b.type) ? b : await toPNG(b); images[a.key] = { bytes: new Uint8Array(await x.arrayBuffer()), mime: x.type }; } catch { /* 這張圖讀不出來，Word 裡會留下說明文字 */ } }
  return blocksToDocx(n, { images, nameOf: nameById, now: nowISO() });
}
/** 一包 Markdown：資料夾、附件都在，Obsidian 直接打得開 */
export async function vaultZip(notes) {
  const [{ objectsToVault }, { zip }] = await Promise.all([import('../../fmt/obsidian.mjs'), import('../../fmt/zip.mjs')]), fs = new Map(); for (const n of notes) for (const f of folderPath(n.folderId)) fs.set(f.id, f);
  const ids = new Set(notes.flatMap((n) => [...blobIdsIn(n.blocks)])), attachments = []; for (const id of ids) { const r = await blobs.get(id); if (r) attachments.push({ id, name: /\.\w{2,5}$/.test(r.name) ? r.name : `${r.name}.${extOfMime(r.mime)}`, mime: r.mime, size: r.size, bytes: new Uint8Array(await r.blob.arrayBuffer()) }); }
  return zip(objectsToVault({ notes, folders: [...fs.values()], attachments }), { now: new Date() });
}
// 好幾篇變成一份：每篇的標題是大標
const bind = (list, title) => (list.length === 1 ? list[0] : { title, tags: [], blocks: list.flatMap((n) => [newBlock('heading', { level: 1, content: n.title }), ...n.blocks]) });
const WAYS = [['pdf', 'PDF', 'printer', '打開列印視窗，選「另存為 PDF」'], ['docx', 'Word', 'file-text', '圖片、表格、註腳都在'], ['html', '網頁', 'globe', '一個檔案，傳給誰都打得開'], ['md', 'Markdown', 'hash', '別的筆記軟體也看得懂'], ['txt', '純文字', 'type', '只有字'], ['zip', '一包 Markdown', 'file-archive', '有資料夾和附件，Obsidian 直接打開']];
export async function exportNotes(ids, way, title = '筆記') {
  const all = ids.map((i) => store.peek(i)).filter(Boolean), list = all.map(open).filter(Boolean), skip = all.length - list.length; if (!list.length) throw new Error('上鎖的筆記要先打開才能匯出'); const one = bind(list, title), name = safe(list.length === 1 ? list[0].title : title);
  if (way === 'zip' || (way === 'md' && (list.length > 1 || blobIdsIn(one.blocks).size))) download(await vaultZip(list), `${name}.zip`, 'application/zip');
  else if (way === 'md') download(asMd(one), `${name}.md`, 'text/markdown;charset=utf-8');
  else if (way === 'txt') download(`${one.title}\n\n${blocksToText(one.blocks, { markers: true })}\n`, `${name}.txt`, 'text/plain;charset=utf-8');
  else if (way === 'html') download(await asHtml(one), `${name}.html`, 'text/html;charset=utf-8');
  else if (way === 'docx') download(await asDocx(one), `${name}.docx`, 'application/vnd.openxmlformats-officedocument.wordprocessingml.document');
  else if (way === 'pdf') { const { printHTML } = await import('../../fmt/print.mjs'); await printHTML(await asHtml(one, { theme: 'light', print: true }), one.title); }
  return { count: list.length, skip };
}
function Export({ ids, title, close }) {
  const [busy, set] = useState(null), many = ids.length > 1, run = async (way) => { set(way); try { const r = await exportNotes(ids, way, title); toast(r.skip ? `有 ${r.skip} 篇上鎖的沒有匯出` : way === 'pdf' ? '在列印視窗選「另存為 PDF」' : '存好了', { icon: 'check' }); close(); } catch (e) { toast(e.message, { tone: 'bad' }); set(null); } };
  return html`<ul class="nt-ways">${WAYS.filter((w) => (many ? w[0] !== 'md' : w[0] !== 'zip')).map(([k, name, icon, sub]) => html`<li key=${k}><button type="button" disabled=${busy} onClick=${() => run(k)}>${busy === k ? html`<${Spinner} />` : html`<${Icon} n=${icon} />`}<span><b>${name}</b><small>${sub}</small></span></button></li>`)}
    ${!many && html`<li><button type="button" disabled=${busy} onClick=${async () => { const n = open(store.peek(ids[0])); if (n && await copyText(asMd(n, { frontmatter: false }))) toast('已複製', { icon: 'check' }); close(); }}><${Icon} n="copy" /><span><b>複製文字</b><small>貼到聊天或信裡</small></span></button></li>`}</ul>`;
}
export const openExport = (ids, title) => sheet(({ close }) => html`<${Export} ids=${ids} title=${title} close=${close} />`, { title: ids.length > 1 ? `匯出 ${ids.length} 篇` : '匯出這一篇', size: 's' }).done;

// ── 匯入 ──
export const ACCEPT = '.md,.markdown,.txt,.html,.htm,.docx,.zip';
export const canRead = (name) => /\.(md|markdown|txt|html?|docx|zip)$/i.test(name);
// Notion 匯出的檔名後面有一串編號，連結裡也有：一起拿掉，連結才對得上
const NOTION = /(?:%20|[ _-])[0-9a-f]{32}(?=[/.)%\]]|$)/g;
function tidyNotion(files, toText) { const names = Object.keys(files); if (!names.some((n) => /[ _-][0-9a-f]{32}[/.]/.test(n))) return files; const out = {}; for (const n of names) out[n.replace(NOTION, '')] = /\.(md|markdown|csv)$/i.test(n) ? toText(files[n]).replace(NOTION, '') : files[n]; return out; }
/** 檔案 → { notes, folders, attachments, warnings }。還沒存 */
export async function readFiles(list) {
  const out = { notes: [], folders: [], attachments: [], warnings: [] }, loose = {}, times = {}, note = (name, x, more = {}) => out.notes.push({ id: newId('note'), kind: 'note', title: x.title || name.replace(/\.[^.]+$/, ''), blocks: x.blocks, folderId: null, tags: [], ...more });
  for (const f of list) {
    const ext = f.name.split('.').pop().toLowerCase(), warn = (message) => out.warnings.push({ path: f.name, message });
    try {
      if (ext === 'zip') { const [{ unzip, listZip, toText }, { vaultToObjects }] = await Promise.all([import('../../fmt/zip.mjs'), import('../../fmt/obsidian.mjs')]), bytes = new Uint8Array(await f.arrayBuffer()), t = Object.fromEntries(listZip(bytes).filter((x) => x.mtime).map((x) => [x.name, x.mtime])), r = vaultToObjects(tidyNotion(unzip(bytes, { onError: (e, n) => warn(`${n || ''}：${e?.message || e}`) }), toText), { newId, times: t }); for (const k of Object.keys(out)) out[k].push(...r[k]); }
      else if (ext === 'docx') { const { docxToBlocks } = await import('../../fmt/docx.mjs'), r = docxToBlocks(new Uint8Array(await f.arrayBuffer()), { newId: () => newId('blob') }); out.attachments.push(...r.images); note(f.name, r); for (const w of r.warnings || []) warn(w.message || String(w)); }
      else if (/^html?$/.test(ext)) { const { htmlToBlocks } = await import('../../fmt/html.mjs'), t = await f.text(), title = /<title[^>]*>([^<]*)<\/title>/i.exec(t)?.[1]?.trim(); note(f.name, { title, blocks: htmlToBlocks(t) }); }
      else if (ext === 'txt') { const { toText } = await import('../../fmt/zip.mjs'), t = toText(new Uint8Array(await f.arrayBuffer())).replace(/\r\n?/g, '\n'); note(f.name, { blocks: t.split(/\n{2,}/).filter((x) => x.trim()).map((content) => newBlock('paragraph', { content: content.replace(/\n/g, '<br>') })) }); }
      else if (/^(md|markdown)$/.test(ext)) { loose[f.webkitRelativePath || f.name] = new Uint8Array(await f.arrayBuffer()); times[f.webkitRelativePath || f.name] = f.lastModified; }
      else warn('這種檔案讀不成筆記');
    } catch (e) { warn(e.message || '讀不出來'); }
  }
  if (Object.keys(loose).length) { const { vaultToObjects } = await import('../../fmt/obsidian.mjs'), r = vaultToObjects(loose, { newId, times }); for (const k of Object.keys(out)) out[k].push(...r[k]); }
  return out;
}
/** 存進來。同一個檔案再匯入一次：沒變的跳過，變了的更新 */
export async function saveImport(r, { folderId = null } = {}) {
  for (const a of r.attachments) if (a.bytes) await blobs.put(new Blob([a.bytes], { type: a.mime }), { name: a.name, id: a.id });
  const had = new Map(store.all('note').filter((n) => n.vault?.path).map((n) => [n.vault.path, n])), stat = { made: 0, changed: 0, same: 0, ids: [] }, swap = new Map(), todo = [];
  for (const n of r.notes) { const old = n.vault?.path && had.get(n.vault.path); if (!old) { todo.push([n]); continue; } swap.set(n.id, old.id); if (blocksToText(old.blocks) === blocksToText(n.blocks) && old.title === n.title) stat.same++; else todo.push([n, old]); }
  for (const [, old] of todo) if (old) await snapshot(old.id, '重新匯入前', { force: true });
  const paths = new Map(store.all('folder').filter((f) => f.vault?.path).map((f) => [f.vault.path, f.id])), home = new Map(); for (const f of r.folders) if (paths.has(f.vault?.path)) home.set(f.id, paths.get(f.vault.path));
  store.tx(`匯入 ${todo.length} 篇筆記`, () => {
    for (const f of r.folders) if (!home.has(f.id)) { const { kind, ...d } = f; store.create('folder', { ...d, parentId: home.get(f.parentId) || f.parentId || folderId }); }
    for (const [n, old] of todo) { const { kind, id, folderId: at, links = [], ...d } = n, put = { ...d, links: links.map((l) => ({ ...l, to: swap.get(l.to) || l.to })), excerpt: n.excerpt || excerptOf(n.blocks, n.title) }; if (old) { store.update(old.id, { title: put.title, blocks: put.blocks, tags: put.tags, excerpt: put.excerpt, vault: put.vault }); stat.changed++; stat.ids.push(old.id); } else { store.create('note', { id, folderId: home.get(at) || at || folderId, ...put }); stat.made++; stat.ids.push(id); } }
  });
  return stat;
}
function Import({ files, close }) {
  const [r, set] = useState(null), [to, setTo] = useState(''), [busy, setBusy] = useState(false); useEffect(() => { readFiles(files).then(set, (e) => set({ notes: [], folders: [], attachments: [], warnings: [{ path: '', message: e.message }] })); }, []);
  if (!r) return html`<p class="cz-dim nt-wait"><${Spinner} />正在讀 ${files.length > 1 ? `${files.length} 個檔案` : files[0].name}…</p>`;
  const go2 = async () => { setBusy(true); try { const s = await saveImport(r, { folderId: to || null }); close(); const n = s.made + s.changed; toast(n ? `放進 ${s.made} 篇${s.changed ? `，更新 ${s.changed} 篇` : ''}${s.same ? `，${s.same} 篇沒有變` : ''}` : '都已經有了，沒有變', { undo: !!n, icon: 'check' }); if (s.ids.length === 1) go('#/notes/' + s.ids[0]); } catch (e) { toast(e.message, { tone: 'bad' }); setBusy(false); } };
  return html`<div class="cz-form nt-imp">${r.notes.length > 0 && html`<p class="nt-sum"><b>${r.notes.length}</b> 篇筆記${r.folders.length > 0 && html`、<b>${r.folders.length}</b> 個資料夾`}${r.attachments.length > 0 && html`、<b>${r.attachments.length}</b> 個附件`}</p><ul class="nt-peek">${r.notes.slice(0, 6).map((n) => html`<li key=${n.id}><b>${n.title}</b><span>${excerptOf(n.blocks, n.title, 60)}</span></li>`)}${r.notes.length > 6 && html`<li class="cz-dim">還有 ${r.notes.length - 6} 篇</li>`}</ul>
    ${folders.value.list.length > 0 && html`<${Field} row label="放進哪裡"><${Select} size="s" value=${to} label="放進哪個資料夾" options=${[{ v: '', label: '最外面' }, ...folders.value.list.map(({ f, depth }) => ({ v: f.id, label: '　'.repeat(depth) + titleOf(f) }))]} onChange=${setTo} /></${Field}>`}`}
    ${r.warnings.length > 0 && html`<${Note} tone="warn">${r.warnings.slice(0, 5).map((w, i) => html`<div key=${i}>${w.path && html`<b>${w.path}</b>：`}${w.message}</div>`)}${r.warnings.length > 5 && html`<div>還有 ${r.warnings.length - 5} 項</div>`}</${Note}>`}
    <footer class="nt-imp-f"><${Btn} onClick=${() => close()}>取消</${Btn}><${Btn} kind="primary" busy=${busy} disabled=${!r.notes.length} onClick=${go2}>${r.notes.length ? `放進 ${r.notes.length} 篇` : '沒有讀到筆記'}</${Btn}></footer></div>`;
}
export const openImport = async (files) => { const list = files || await pickFiles({ accept: ACCEPT, multiple: true }); if (list?.length) return sheet(({ close }) => html`<${Import} files=${[...list]} close=${close} />`, { title: '匯入筆記', size: 'm' }).done; };
// 只有一份 Markdown 的文字（貼上、工具用）
export const noteFromMd = (md, more = {}) => { const r = mdToBlocks(md); return makeNote({ title: r.title || more.title || '', blocks: r.blocks, ...(Object.keys(r.frontmatter || {}).length ? { frontmatter: r.frontmatter } : {}), ...more }); };
