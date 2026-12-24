// 筆記網站：選一個資料夾，做成可以直接放上網的靜態網站。網址 #/notes/share/site
import { html, useMemo, useState } from '../../../core/lib.mjs';
import { store } from '../../../core/store.mjs';
import { settings } from '../../../core/settings.mjs';
import { usePane } from '../../../core/router.mjs';
import { nowISO } from '../../../core/time.mjs';
import { Page, Btn, Empty, Field, Input, Select, Seg, Toggle, Options, Spinner, sheet, toast, download, useAsync, cx } from '../../../core/ui.mjs';
import { folders, folderPath, insideOf, nameOf, homeOf, dayOf, wordsOf, folderOr } from '../data.mjs';
import { blobIdsIn, blobs } from '../../../core/blobs.mjs';
import { checkShare } from './check.mjs';
import { ready, drawer, fileName } from './pack.mjs';
import { COLORS, buildSite } from './site.mjs';
import { Warn } from './sheet.mjs';
import './index.mjs';

const listOf = (folderId) => { const inside = folderId === 'all' ? null : insideOf(folderId); return store.all('note').filter((n) => !n.archived && !n.stub && (!inside || inside.has(n.folderId))).sort((a, b) => nameOf(a).localeCompare(nameOf(b), 'zh-Hant', { numeric: true })); };
const EXT = { 'image/jpeg': 'jpg', 'image/png': 'png', 'image/webp': 'webp', 'image/gif': 'gif', 'image/svg+xml': 'svg', 'audio/mpeg': 'mp3', 'video/mp4': 'mp4' };
/** 準備內容與附件，交給 buildSite。preview：附件用暫時的網址，不讀檔 */
async function make(form, notes, mask, preview) {
  const list = [], assets = {}, paths = new Map(), top = form.folder === 'all' ? '' : folderPath(form.folder, '/') + '/';
  for (const n of notes) { const f = await ready(n.id, { mask }); if (!f) continue; const path = homeOf(n) ? (folderPath(n.folderId, '/') + '/').replace(top, '') : ''; list.push({ id: n.id, title: f.title, blocks: f.blocks, tags: f.tags, aliases: f.aliases, day: dayOf(n), folder: path.split('/').filter(Boolean) }); }
  for (const id of blobIdsIn(list.map((n) => n.blocks))) { const f = await blobs.get(id); if (!f) continue; if (preview) { paths.set(id, URL.createObjectURL(f.blob)); continue; } const ext = /\.([a-z0-9]{2,5})$/i.exec(f.name || '')?.[1] || EXT[(f.mime || f.blob.type || '').split(';')[0]] || 'bin', path = `files/${id.slice(-10).replace(/[^\w-]/g, '')}.${ext.toLowerCase()}`; paths.set(id, path); assets[path] = new Uint8Array(await f.blob.arrayBuffer()); }
  const draw = await drawer(list.flatMap((n) => n.blocks)), out = buildSite({ title: form.title || '我的筆記', desc: form.desc, notes: list, home: form.home, color: form.color, serif: form.serif, index: form.index }, { asset: (id) => paths.get(id) || '', render: draw }); return { ...out, files: { ...out.files, ...assets }, assets: Object.keys(assets).length };
}
export default function SiteView({ query = {} }) {
  const pane = usePane(), all = folders(), kept = settings.get('notes.share.sites', {}), first = folderOr(query.folder) || all.find((f) => listOf(f.id).length)?.id || 'all', [folder, setFolder] = useState(first), blankForm = (id) => ({ title: id === 'all' ? '我的筆記' : store.peek(id)?.title || '我的筆記', desc: '', home: null, color: 'cheese', serif: false, index: true, ...(kept[id] || {}) });
  const [f, set] = useState(() => blankForm(first)), [mask, setMask] = useState(true), [busy, setBusy] = useState(false), put = (p) => set((o) => ({ ...o, ...p })), every = useMemo(() => listOf(folder), [folder]), seen = useMemo(() => checkShare(every, wordsOf), [every]), notes = every.filter((n) => !n.sealed && !seen.secret.includes(n));
  const pick = (id) => { setFolder(id); set(blankForm(id)); }, wide = pane.size === 'wide', key = JSON.stringify([folder, f.title, f.desc, f.home, f.color, f.serif, mask]);
  const [shot, bad] = useAsync(async () => { if (!notes.length) return null; const r = await make({ ...f, folder }, notes.slice(0, 60), mask, true); return r.files['index.html'].replace(/<link rel="stylesheet"[^>]*>/, () => `<style>${r.files['site.css']}</style>`).replace(/<script[\s\S]*?<\/script>/g, '').replace('<details class="side" open>', '<details class="side">'); }, [key]);
  const build = async () => { setBusy(true); try { const r = await make({ ...f, folder }, notes, mask, false), { zip } = await import('../../../fmt/zip.mjs'); download(zip(r.files), fileName(f.title) + ' 網站.zip', 'application/zip'); settings.set('notes.share.sites', (o = {}) => ({ ...o, [folder]: { ...f, at: nowISO(), count: r.count } })); how(r); } catch (e) { console.error(e); toast(e.message || '沒有做成功，再試一次', { tone: 'bad' }); } setBusy(false); };
  if (!store.all('note').some((n) => !n.sealed)) return html`<${Page} title="做成網站" back=${pane.back}><${Empty} icon="folders" title="還沒有筆記可以放" action=${html`<${Btn} onClick=${() => pane.go('#/notes/new')}>寫一則</${Btn}>`} /></${Page}>`;
  const opts = [{ v: 'all', label: `全部筆記（${listOf('all').length}）` }, ...all.map((x) => ({ v: x.id, label: `${folderPath(x.id)}（${listOf(x.id).length}）`, icon: 'folder' }))];
  return html`<${Page} title="做成網站" back=${pane.back}><div class=${cx('ntsh-site', wide && 'is-wide')}><div class="ntsh-form">
      <${Field} label="哪個資料夾"><${Select} value=${folder} options=${opts} onChange=${pick} label="哪個資料夾" /></${Field}>${(seen.secret.length > 0 || seen.locked.length > 0 || seen.found.length > 0) && html`<${Warn} seen=${{ ...seen, secret: [] }} mask=${mask} setMask=${setMask} />`}${seen.secret.length > 0 && html`<p class="ntsh-say">標成私人的 ${seen.secret.length} 則不會放進去。</p>`}
      <${Field} label="網站名稱"><${Input} value=${f.title} onInput=${(title) => put({ title })} aria-label="網站名稱" /></${Field}><${Field} label="一句話介紹"><${Input} value=${f.desc} onInput=${(desc) => put({ desc })} placeholder="可以不寫" aria-label="一句話介紹" /></${Field}>
      <${Field} label="首頁"><${Select} value=${f.home || ''} label="首頁" options=${[{ v: '', label: '列出最近的筆記' }, ...notes.slice(0, 200).map((n) => ({ v: n.id, label: nameOf(n) }))]} onChange=${(v) => put({ home: v || null })} /></${Field}>
      <${Field} label="顏色"><${Options} cols=${4} value=${f.color} onChange=${(color) => put({ color })} label="顏色" options=${COLORS.map((c) => ({ v: c.v, label: c.label, node: html`<i class="ntsh-dot" style=${{ background: c.light }} />` }))} /></${Field}><${Field} label="字體"><${Seg} block value=${f.serif ? 'serif' : 'sans'} onChange=${(v) => put({ serif: v === 'serif' })} label="字體" options=${[{ v: 'sans', label: '黑體' }, { v: 'serif', label: '宋體' }]} /></${Field}>
      <div class="ntsh-row"><span>讓搜尋引擎找得到</span><${Toggle} on=${f.index} onChange=${(index) => put({ index })} label="讓搜尋引擎找得到" /></div>
      <${Btn} kind="primary" block icon="download" busy=${busy} disabled=${!notes.length} onClick=${build}>${notes.length ? `產生網站（${notes.length} 頁）` : '這裡沒有可以放的筆記'}</${Btn}></div>
    <div class="ntsh-shot">${bad ? html`<p class="ntsh-say">預覽沒有做出來，還是可以產生看看。</p>` : shot ? html`<iframe sandbox="" srcdoc=${shot} title="首頁預覽" />` : notes.length ? html`<div class="ntsh-wait"><${Spinner} /></div>` : null}</div></div></${Page}>`;
}
const how = (r) => sheet(() => html`<div class="ntsh-how"><p>${r.count} 頁、${r.links} 個互相連結${r.assets ? `、${r.assets} 個附件` : ''}。解壓縮後打開 index.html 就能看。</p><ol><li>在 GitHub 建一個公開的儲存庫</li><li>把解壓縮出來的檔案全部上傳</li><li>到 Settings → Pages，分支選 main，按 Save</li></ol><p>過一兩分鐘，那一頁上面會出現網址。這些步驟也寫在壓縮檔裡。</p></div>`, { title: '網站做好了', icon: 'globe', size: 's' });
