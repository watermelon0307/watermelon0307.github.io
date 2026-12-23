// 存成圖片、長圖、PDF、模板。檔案太多頁時會說做到第幾頁，也可以停。
import { html, useState } from '../../core/lib.mjs';
import { menu, toast, download, copyText, sheet, Btn, Input, Toggle, Field } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { allPages, pagesIn, pageText, titleOfPage, saveTemplate, isBlank } from './data.mjs';
import { pageCanvas, pageImage, monthImage, bookPDF } from './out.mjs';

const nameOf = (p) => `${p.date} 手帳${titleOfPage(p) ? ' ' + titleOfPage(p).slice(0, 20).replace(/[\\/:*?"<>|]/g, ' ') : ''}`;
/** 進度小視窗：做很多頁時才需要 */
function Busy({ s }) { const [n, set] = useState([0, s.total]); s.step = (a, b) => set([a, b]); return html`<div class="jn-busy"><p>${n[1] ? `第 ${n[0]} 頁，共 ${n[1]} 頁` : '準備中'}</p><progress max=${n[1] || 1} value=${n[0]}></progress><${Btn} onClick=${() => s.ctl.abort()}>停止</${Btn}></div>`; }
export async function withBusy(title, total, fn) {
  const s = { ctl: new AbortController(), total, step: () => {} }, box = total > 3 ? sheet(() => html`<${Busy} s=${s} />`, { title, size: 's', center: true, sticky: true }) : null, off = !box && toast('正在做圖…', { ms: 60000 });
  try { return await fn({ onStep: (a, b) => s.step(a, b), signal: s.ctl.signal }); } catch (e) { if (!s.ctl.signal.aborted) { console.error(e); toast(e.message || '沒有做成功，再試一次。', { tone: 'bad' }); } return null; } finally { box?.close(); off && off(); }
}
export const savePicture = async (page) => { const b = await withBusy('存成圖片', 1, () => pageImage(page)); if (b) { download(b, nameOf(page) + '.png', 'image/png'); toast('存成圖片了'); } };
async function sendPicture(page) { const b = await withBusy('做圖', 1, () => pageImage(page, { type: 'image/jpeg' })); if (!b) return; const f = new File([b], nameOf(page) + '.jpg', { type: 'image/jpeg' }); try { await navigator.share({ files: [f] }); } catch (e) { if (e.name !== 'AbortError') download(b, f.name, f.type); } }
export async function saveMonth(ym) {
  const m = new Map(); for (const p of allPages()) if (p.date.slice(0, 7) === ym && !isBlank(p) && !m.has(p.date)) m.set(p.date, p); const pages = [...m.values()]; if (!pages.length) return toast('這個月還沒有寫過的頁');
  const b = await withBusy('這個月的長圖', pages.length, (o) => monthImage(pages, { title: `${ym.slice(0, 4)}.${ym.slice(5)}`, sub: `${pages.length} 天`, style: pages[0].style, ...o })); if (b) { download(b, `${ym} 手帳.jpg`, 'image/jpeg'); toast('存成一張長圖了'); }
}
export async function saveBook(book, pages = pagesIn(book.id).filter((p) => !isBlank(p)), name = book.title) {
  if (!pages.length) return toast('這一本還沒有寫過的頁'); const { coverCanvas } = await import('./cover.mjs'), draws = [() => coverCanvas(book, 3), ...pages.map((p) => () => pageCanvas(p, 3))];
  const b = await withBusy('整本存成 PDF', draws.length, (o) => bookPDF(draws, name, o)); if (b) { download(b, `${name}.pdf`, 'application/pdf'); toast('存成 PDF 了'); }
}
export function shareMenu(anchor, page) {
  const can = (() => { try { return navigator.canShare?.({ files: [new File([new Blob(['x'])], 'a.jpg', { type: 'image/jpeg' })] }); } catch { return false; } })(), book = store.get(page.bookId);
  return menu(anchor, [can && { icon: 'share', label: '傳出去', run: () => sendPicture(page) }, { icon: 'image-down', label: '存成圖片', run: () => savePicture(page) }, { icon: 'gallery-vertical', label: '這個月存成一張長圖', run: () => saveMonth(page.date.slice(0, 7)) }, book && { icon: 'file-down', label: `「${book.title}」存成 PDF`, run: () => saveBook(book) }, { icon: 'copy', label: '拷貝文字', run: async () => { const t = pageText(page); if (!t) return toast('這一頁還沒有字'); if (await copyText(t)) toast('拷貝了'); } }]);
}
function Ask({ page, close }) { const [t, set] = useState(titleOfPage(page) || '我的版型'), [w, setW] = useState(false), ok = () => { saveTemplate(page, t.trim() || '我的版型', { words: w }); close(); toast('存好了，在「版型 → 我的」裡', { undo: true }); }; return html`<form class="jn-tray" onSubmit=${(e) => { e.preventDefault(); ok(); }}><${Field} label="叫什麼名字"><${Input} value=${t} onInput=${set} auto maxlength="20" /></${Field}><${Field} label="連寫的字一起留" hint="不留的話，字和照片會變成空位" row><${Toggle} on=${w} onChange=${setW} label="連寫的字一起留" /></${Field}><${Btn} kind="primary" type="submit" block>存成版型</${Btn}></form>`; }
export const askTemplate = (page) => sheet(({ close }) => html`<${Ask} page=${page} close=${close} />`, { title: '存成我的版型', size: 's', center: true }).done;
