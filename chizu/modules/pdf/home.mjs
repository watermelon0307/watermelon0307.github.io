// PDF 首頁：接著看上次那一份，和不用打開就能做的幾件事。
import { html, useState, useRef } from '../../core/lib.mjs';
import { titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { has } from '../../core/find.mjs';
import { fmtAgo } from '../../core/time.mjs';
import { Page, Btn, IconBtn, Icon, Empty, Search, Section, Progress, Img, pickFiles, toast, useFileDrop, useMore, usePress, cx, loadCSS } from '../../core/ui.mjs';
import { books, addBooks, marksOf, percent } from '../reader/data.mjs';
import { oops } from '../reader/select.mjs';
import { bookMenu } from '../reader/shelf.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const isPdf = (f) => /\.pdf$/i.test(f.name) || f.type === 'application/pdf', isImage = (f) => /^image\//.test(f.type) || /\.(?:jpe?g|png|webp|heic|gif|bmp)$/i.test(f.name);
/** 加進來。只有一份就直接打開；拿到的是圖片就改成做 PDF */
export async function addPdfs(files) {
  const list = [...files], pdfs = list.filter(isPdf), pics = list.filter(isImage); if (!pdfs.length && pics.length) return (await import('./ops.mjs')).openImages(pics); if (!pdfs.length) return toast('這不是 PDF，也不是圖片。', { tone: 'bad' });
  const tell = pdfs.some((f) => f.size > 3e6) || pdfs.length > 3 ? toast('讀取中…', { icon: 'loader-circle', ms: 60000 }) : null; try { const r = await addBooks(pdfs, { onShelf: false }); tell?.(); if (r.failed.length) toast(`${r.failed[0].name}：${r.failed[0].why}`, { tone: 'bad' }); if (r.ids.length === 1) go('#/pdf/' + r.ids[0]); else if (r.ids.length) toast(`加了 ${r.ids.length} 份`, { icon: 'check' }); return r.ids; } catch (e) { tell?.(); oops(e); }
}
export async function pickPdfs() { const f = await pickFiles({ accept: '.pdf,application/pdf', multiple: true }); if (f?.length) return addPdfs(f); }
const TOOLS = [['合併', 'combine', 'openMerge'], ['拆分', 'split', 'openSplit'], ['圖片轉 PDF', 'images', 'openImages'], ['壓縮', 'file-down', 'openShrink'], ['加上密碼', 'lock', 'openLock'], ['辨識掃描檔', 'scan-text', 'openOcr']];
const pageOf = (b) => (b.place?.page ? `第 ${b.place.page} / ${b.pages} 頁` : b.pages ? `${b.pages} 頁` : '還沒打開過');
const Paper = ({ b, class: c }) => html`<span class=${cx('pf-paper-s', c)}>${b.poster ? html`<${Img} id=${b.poster} alt="" />` : html`<${Icon} n=${b.locked ? 'lock' : 'file-pdf'} />`}</span>`;
function Row({ b }) { const n = marksOf(b.id).filter((m) => m.type !== 'bookmark').length, press = usePress((e) => bookMenu(e, b)); return html`<div class="pf-row-i" ...${press}><a href=${'#/pdf/' + b.id}><${Paper} b=${b} /><span><b>${titleOf(b)}</b><small>${[pageOf(b), n && `${n} 處批註`, b.readAt && fmtAgo(b.readAt)].filter(Boolean).join('・')}</small></span></a><${IconBtn} n="ellipsis" label="更多" onClick=${(e) => bookMenu(e, b)} /></div>`; }

export default function Home() {
  const box = useRef(), [q, setQ] = useState(''), all = books().filter((b) => b.format === 'pdf').sort((a, b) => ((a.readAt || a.createdAt) < (b.readAt || b.createdAt) ? 1 : -1)), last = !q && all.find((b) => b.readAt && b.status !== 'done' && percent(b) < 100), list = all.filter((b) => b !== last && has([titleOf(b), b.author, ...(b.tags || [])], q)), [n, more] = useMore(list.length, 40);
  useFileDrop(box, ({ files }) => { if (files?.length) addPdfs(files); }); const run = async (f) => { try { (await import('./ops.mjs'))[f](); } catch (e) { oops(e); } };
  const tools = html`<div class="pf-dos">${TOOLS.map(([t, i, f]) => html`<button type="button" key=${f} onClick=${() => run(f)}><${Icon} n=${i} /><span>${t}</span></button>`)}</div>`, open = html`<${Btn} kind="primary" icon="folder-open" onClick=${pickPdfs}>打開 PDF</${Btn}>`;
  if (!all.length) return html`<${Page} title="PDF"><div ref=${box} class="pf-home"><${Empty} icon="file-pdf" title="看 PDF、畫重點、改檔案" text="檔案只存在你的裝置上，也可以直接拖進來。" action=${open} /><${Section} title="不用打開就能做">${tools}</${Section}></div></${Page}>`;
  return html`<${Page} title="PDF" actions=${open}><div ref=${box} class="pf-home">
    ${last && html`<a class="pf-now" href=${'#/pdf/' + last.id}><${Paper} b=${last} class="is-l" /><span><b>${titleOf(last)}</b><small>${pageOf(last)}・${fmtAgo(last.readAt)}</small><${Progress} value=${percent(last)} max=${100} label=${`看到 ${percent(last)}%`} /><em>接著看<${Icon} n="arrow-right" /></em></span></a>`}
    ${tools}
    ${all.length > (last ? 1 : 0) && html`<${Section} title=${last ? '其他 PDF' : '全部'} action=${all.length > 8 && html`<${Search} value=${q} onInput=${setQ} placeholder="找 PDF" />`}>${list.length ? html`<div class="pf-rows">${list.slice(0, n).map((b) => html`<${Row} key=${b.id} b=${b} />`)}</div>${more}` : html`<${Empty} small icon="search" title=${`沒有「${q}」`} />`}</${Section}>`}</div></${Page}>`;
}
