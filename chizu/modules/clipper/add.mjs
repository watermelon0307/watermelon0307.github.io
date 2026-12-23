// 剪進來的入口：貼網址、貼內容。抓不到的時候說明原因，並給真的走得通的路。
import { html, useState, useRef, useEffect } from '../../core/lib.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { Btn, Icon, Spinner, dialog, sheet, toast, isTouch, isMac, cx, loadCSS } from '../../core/ui.mjs';
import { addClip, refreshClip, findClip, hasText } from './data.mjs';
import { cleanUrl, hostOf } from './url.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const open = (id) => go('#/clipper/' + id);
/** 存一個網址。抓得到就連內容一起；抓不到就問要怎麼辦 → clip 或 null */
export async function takeUrl(raw, { title = '', tags, quiet = false } = {}) {
  const url = cleanUrl(raw); if (!url) { toast('這不是一個網址，看看是不是少貼了一段。', { tone: 'warn' }); return null; }
  const had = findClip(url); if (had && hasText(had)) { toast('這一頁剪過了', { icon: 'scissors' }); open(had.id); return had; }
  try { const { fetchPage } = await import('./take.mjs'), data = await fetchPage(url), c = had ? refreshClip(had.id, data) : addClip({ ...data, title: data.title || title, tags }); toast('剪好了', { undo: true, icon: 'scissors' }); if (!quiet) open(c.id); return c; }
  catch (e) { if (e.name === 'AbortError') return null; return new Promise((ok) => openStuck({ url, title, tags, why: e, had }).done.then(ok)); }
}
/** 抓不到：三條路 */
function openStuck({ url, title, tags, why, had }) {
  const keep = () => had || addClip({ url, title, tags, via: 'link' });
  return dialog(({ close }) => html`<div class="cw-stuck"><h3>${why.message}</h3><p>${hostOf(url)}</p>
    <button type="button" onClick=${() => { const c = keep(); close(c); toast('網址存好了，放在還沒讀', { undo: true, icon: 'bookmark' }); }}><${Icon} n="bookmark" /><span><b>先存網址</b><small>之後再讀，內容隨時可以補</small></span></button>
    <button type="button" onClick=${() => { close(null); openPaste({ url, title, tags, clip: had }); }}><${Icon} n="clipboard-paste" /><span><b>貼上內容</b><small>打開那一頁，全選複製，回來貼上</small></span></button>
    <button type="button" onClick=${() => { close(null); go('#/clipper/ways'); }}><${Icon} n="puzzle" /><span><b>裝一顆按鈕</b><small>以後在那一頁按一下就剪好</small></span></button></div>`, { title: '沒有抓到內容', bare: true, size: 's' });
}

async function readBoard() {                                                         // 帶格式的優先，標題、圖片、連結才留得住
  const c = navigator.clipboard; if (c?.read) { const [it] = await c.read(); const get = async (t) => (it?.types.includes(t) ? (await it.getType(t)).text() : ''); return { html: await get('text/html'), text: await get('text/plain') }; }
  if (c?.readText) return { html: '', text: await c.readText() }; throw new Error('這個瀏覽器不讓網頁讀剪貼簿，請在下面的框裡貼上。');
}
function Paste({ url: first = '', title = '', tags, clip, close }) {
  const [url] = useState(first || clip?.url || ''), [busy, set] = useState(false), ta = useRef(), can = !!(navigator.clipboard?.read || navigator.clipboard?.readText);
  useEffect(() => { if (!isTouch.value) setTimeout(() => ta.current?.focus(), 80); }, []);
  const take = async (got) => {
    set(true); try { const { fromPaste } = await import('./take.mjs'), r = await fromPaste({ ...got, url }); if (!r) throw new Error('剪貼簿是空的，先回那一頁全選複製。'); if (r.link) { if (url) throw new Error('貼上的是網址。要的是那一頁的內容：打開後全選、複製，再回來貼。'); close(); takeUrl(r.link, { title: r.title, tags }); return; }
      const data = { ...r.data, title: clip?.title && clip.title !== hostOf(url) ? clip.title : title || r.data.title, url: url || r.data.url, tags }, c = clip ? refreshClip(clip.id, data) : addClip(data); close(c); toast('剪好了', { undo: true, icon: 'scissors' }); open(c.id); }
    catch (e) { toast(e.message, { tone: 'warn', ms: 5000 }); } set(false);
  };
  return html`<div class="cw-paste">${url && html`<ol><li><a class="cz-btn is-soft" href=${url} target="_blank" rel="noopener noreferrer"><${Icon} n="arrow-up-right" /><span>打開 ${hostOf(url)}</span></a></li><li>${isTouch.value ? '長按文章，選「全選」，再按「拷貝」' : html`按 <kbd class="cz-kbd">${isMac ? '⌘A' : 'Ctrl+A'}</kbd> 全選，<kbd class="cz-kbd">${isMac ? '⌘C' : 'Ctrl+C'}</kbd> 複製`}</li><li>回到這裡貼上</li></ol>`}
    <textarea ref=${ta} class="cw-drop" rows="5" placeholder=${url ? '在這裡貼上' : '貼上網址、文章，或從網頁複製的內容'} aria-label="貼上內容" disabled=${busy} onPaste=${(e) => { const d = e.clipboardData, got = { html: d.getData('text/html'), text: d.getData('text/plain') }; if (got.html || got.text) { e.preventDefault(); take(got); } }} />
    <footer>${busy ? html`<${Spinner} />` : html`${can && html`<${Btn} kind="primary" icon="clipboard-paste" onClick=${async () => { try { take(await readBoard()); } catch (e) { toast(/denied|permission|allowed/i.test(e.message + e.name) ? '瀏覽器沒有讓芝芝讀剪貼簿，請直接在框裡貼上。' : e.message, { tone: 'warn' }); ta.current?.focus(); } }}>從剪貼簿貼上</${Btn}>`}<${Btn} class=${cx(can && 'is-second')} onClick=${() => { const v = ta.current.value; if (v.trim()) take({ html: '', text: v }); else ta.current.focus(); }}>用框裡的字</${Btn}>`}</footer></div>`;
}
export const openPaste = (p = {}) => sheet(({ close }) => html`<${Paste} ...${p} close=${close} />`, { title: p.url || p.clip ? '貼上內容' : '剪一個網頁', size: 's' });

/** 清單上面那一列：貼網址按 Enter；貼的是一大段內容就直接收下 */
export function TakeBar({ auto }) {
  const [v, set] = useState(''), [busy, setBusy] = useState(false), r = useRef(); useEffect(() => { if (auto) setTimeout(() => r.current?.focus(), 80); }, [auto]);
  const run = async (text, rich = '') => {
    if (busy || (!text.trim() && !rich)) return; setBusy(true); try { const { fromPaste } = await import('./take.mjs'), got = await fromPaste({ html: rich, text }); if (got?.link) { const c = await takeUrl(got.link, { title: got.title }); if (c) set(''); } else if (got) { const c = addClip(got.data); set(''); toast('剪好了', { undo: true, icon: 'scissors' }); open(c.id); } } catch (e) { toast(e.message, { tone: 'bad' }); } setBusy(false);
  };
  return html`<form class=${cx('cw-take', busy && 'is-busy')} onSubmit=${(e) => { e.preventDefault(); run(v); }}><${Icon} n="link" /><input ref=${r} value=${v} inputmode="url" enterkeyhint="done" placeholder="貼上網址，或從網頁複製的內容" aria-label="貼上網址或內容" onInput=${(e) => set(e.target.value)} onPaste=${(e) => { const d = e.clipboardData, t = d.getData('text/plain'), h = d.getData('text/html'); if (t.includes('\n') || t.length > 400) { e.preventDefault(); run(t, h); } }} />${busy ? html`<${Spinner} size=${16} />` : html`<${Btn} kind="primary" size="s" type="submit" disabled=${!v.trim()}>剪下來</${Btn}>`}</form>`;
}
/** 拖進來的東西：連結、一段內容、存在電腦裡的網頁檔 */
export async function takeDrop(d) {
  const page = d.files?.find((f) => /\.(x?html?|htm)$/i.test(f.name) || f.type === 'text/html'); if (page) return takeFile(page); if (d.files?.length) { toast('這裡收網頁和網址。其他檔案可以拖到檔案櫃。', { tone: 'warn' }); return null; }
  if (d.url && !/\n/.test((d.text || '').trim())) return takeUrl(d.url, { title: d.text && d.text.trim() !== d.url ? d.text.trim() : '' });
  const { fromPaste } = await import('./take.mjs'), got = await fromPaste({ html: d.html || '', text: d.text || d.url || '' }); if (got?.link) return takeUrl(got.link, { title: got.title }); if (!got) return null; const c = addClip(got.data); toast('剪好了', { undo: true, icon: 'scissors' }); open(c.id); return c;
}
/** 另存在電腦裡的 .html */
export async function takeFile(file) {
  const [{ fromHtml }, { decodeFeed }] = await Promise.all([import('./take.mjs'), import('../../connect/feed.mjs')]), raw = decodeFeed(new Uint8Array(await file.arrayBuffer()), 'text/html'), url = /<!--\s*saved from url=\(\d+\)(\S+)/.exec(raw)?.[1] || /<link[^>]+rel=["']?canonical["']?[^>]*href=["']([^"']+)/i.exec(raw)?.[1] || '';
  const data = await fromHtml(raw, url, { via: 'file' }); if (data.thin) { toast('這個檔案裡找不到文章的內容。', { tone: 'warn' }); return null; } const c = addClip({ ...data, title: data.title || file.name.replace(/\.x?html?$/i, '') }); toast('剪好了', { undo: true, icon: 'scissors' }); open(c.id); return c;
}
