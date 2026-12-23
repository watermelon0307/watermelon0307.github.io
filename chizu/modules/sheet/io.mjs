// 開啟與匯出：Excel、CSV、TSV。大檔案放到背景讀，畫面不會卡住。
import { html } from '../../core/lib.mjs';
import { toast, download, pickFiles, sheet, Spinner, loadCSS } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { go } from '../../core/router.mjs';
import { titleOf } from '../../core/registry.mjs';
import { today } from '../../core/time.mjs';
import { toCSV, toXLSX } from '../../calc/sheet.mjs';
import { openBook, newBook } from './model.mjs';
import { colNeeds } from './text.mjs';
import { createSheet } from './list.mjs';
import { liveDoc } from './doc.mjs';

loadCSS(new URL('./style.css', import.meta.url).href);
const LIMIT = 80 * 1024 * 1024, ROWS = 200000;
const fileName = (s) => (s || '試算表').replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 60) || '試算表';
export async function parseBook(name, bytes) {
  const { fromCSV, fromXLSX } = await import('../../calc/sheet.mjs'); if (/\.xlsx$/i.test(name) || (bytes[0] === 0x50 && bytes[1] === 0x4b)) { const { warnings, ...book } = fromXLSX(bytes); return { book, warnings: warnings || [], kind: 'xlsx' }; }
  const { sheets, warnings } = fromCSV(bytes, { name: name.replace(/\.[^.]+$/, '').slice(0, 31).replace(/[[\]:*?/\\]/g, ' ') || '工作表 1', maxRows: ROWS, ...(/\.tsv$/i.test(name) ? { delimiter: '\t' } : {}) }); return { book: { sheets }, warnings: warnings || [], kind: 'csv' };
}
/** 檔案 → { book（引擎）, title, warnings }。讀不懂時丟出白話的錯。 */
export async function readFile(file) {
  if (/\.(xls|ods|numbers)$/i.test(file.name)) throw new Error('這種格式讀不了，先另存成 .xlsx 或 .csv 再試。'); if (file.size > LIMIT) throw new Error('檔案超過 80 MB，太大了。先拆成幾份再試。'); const bytes = new Uint8Array(await file.arrayBuffer()); if (!bytes.length) throw new Error('這個檔案是空的。');
  const got = bytes.length > 400000 ? await inWorker(file.name, bytes) : await parseBook(file.name, bytes), book = newBook(got.book); if (got.kind === 'csv') neat(book.sheets[0]); return { book, title: file.name.replace(/\.[^.]+$/, ''), warnings: got.warnings };
}
function inWorker(name, bytes) { return new Promise((ok, no) => { let w; try { w = new Worker(new URL('./io-worker.mjs', import.meta.url), { type: 'module' }); } catch { parseBook(name, bytes).then(ok, no); return; } w.onmessage = (e) => { w.terminate(); if (e.data.error) no(Object.assign(new Error(e.data.error), { plain: true })); else ok({ ...e.data, book: JSON.parse(e.data.book) }); }; w.onerror = () => { w.terminate(); parseBook(name, bytes).then(ok, no); }; w.postMessage({ name, bytes }); }); }
// CSV 沒有格式：欄寬調到看得完，第一列像標題就加粗、固定住
function neat(s) { const u = s.used; for (let c = 0; c < Math.min(u.cols, 60); c++) { const w = colNeeds(s, c, { from: 0, to: Math.min(u.rows, 200) }); if (w) s.widths.set(c, Math.min(320, Math.max(64, w))); } const b = s.bounds(); if (b && b.r2 > 1 && s.guessHeader({ r1: 0, c1: 0, r2: b.r2, c2: b.c2 })) { s.format({ r1: 0, c1: 0, r2: 0, c2: b.c2 }, { b: true }); s.freeze(1, 0); } }
async function busy(file, fn) { let box = null; const t = setTimeout(() => { box = sheet(() => html`<div class="ss-busy"><${Spinner} /><p>正在打開「${file.name}」</p></div>`, { center: true, size: 's', bare: true }); }, 350); try { return await fn(await readFile(file)); } catch (e) { const own = e.plain || ['ImportError', 'SheetError', 'Error'].includes(e.name); if (!own) console.error(e); toast(own ? e.message : '這個檔案沒有讀成功。確認它可以用別的程式打開，再試一次。', { tone: 'bad', ms: 6000 }); return null; } finally { clearTimeout(t); box?.close(); } }
const warn = (list) => { if (list?.length) toast(list.length > 1 ? `${list[0]}（另外還有 ${list.length - 1} 項沒有帶進來）` : list[0], { tone: 'warn', ms: 7000 }); };
export const openAsNew = (file) => busy(file, ({ book, title, warnings }) => { const o = createSheet({ title, live: book }); go('#/sheet/' + o.id); warn(warnings); return o; });
export const askInto = async (s) => { const [f] = await pickFiles({ accept: '.xlsx,.csv,.tsv,.txt,text/csv' }); if (f) importInto(s, f); };
/** 把檔案裡的工作表加到打開的這一本。 */
export const importInto = (s, file) => busy(file, ({ book, warnings }) => { let first; if (s.do('加入檔案', (_, home) => { for (const x of book.sheets) { const made = home.addSheet(x.name, home.sheets.length, x.toJSON()); first ||= made; } }, { whole: true })) { s.show(first); toast(book.sheets.length > 1 ? `加了 ${book.sheets.length} 張工作表` : `加了「${first.name}」`, { action: { label: '復原', run: () => s.undo() } }); warn(warnings); } });

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
export function save(book, sheet, title, format) {
  const name = fileName(title), many = book.sheets.length > 1;
  if (format === 'xlsx') { const warnings = [], charts = book.sheets.some((x) => x.extra.charts?.length); download(toXLSX(book, { warnings }), `${name}.xlsx`, XLSX); toast(charts ? '已匯出。圖表留在這裡，Excel 檔裡沒有。' : warnings.length ? `已匯出。${warnings[0]}` : '已匯出', { tone: charts || warnings.length ? 'warn' : 'ok' }); return; }
  const tab = format === 'tsv'; download(toCSV(sheet, { delimiter: tab ? '\t' : ',', bom: true, guard: true }), `${name}${many ? ' ' + fileName(sheet.name) : ''} ${today()}.${format}`, tab ? 'text/tab-separated-values' : 'text/csv'); toast(many ? `已匯出「${sheet.name}」這一張` : '已匯出');
}
export function exportAs(s, format) { if (s.edit.peek() && !s.commit()) return; try { save(s.book, s.sheet, titleOf(s.obj), format); } catch (e) { console.error(e); toast('匯出沒有成功，再試一次。', { tone: 'bad' }); } }
export function exportStored(id, format) { const o = store.peek(id), book = liveDoc(id)?.book || openBook(o); try { save(book, book.sheets[0], titleOf(o), format); } catch (e) { console.error(e); toast('匯出沒有成功，再試一次。', { tone: 'bad' }); } }
