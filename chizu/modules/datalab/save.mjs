// 整理好的資料帶去哪裡：試算表、資料庫、報告筆記，或存成檔案。
import { toast, download } from '../../core/ui.mjs';
import { store } from '../../core/store.mjs';
import { titleOf } from '../../core/registry.mjs';
import { go } from '../../core/router.mjs';
import { today } from '../../core/time.mjs';
import { newBlock } from '../../fmt/blocks.mjs';
import { show, TYPES } from './engine/frame.mjs';
import { sayStep } from './engine/steps.mjs';
import { gist, num } from './parts.mjs';

const SHEET_MAX = 50000, DB_MAX = 5000, XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet';
const fileName = (s) => (s || '資料').replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 60) || '資料';
const whole = (lab) => lab.call('all', { steps: lab.steps });
const tried = (fn) => async (lab) => { try { return await fn(lab); } catch (e) { console.warn(e); toast(/[\u4e00-\u9fff]/.test(e?.message) ? e.message : '沒有存成功，再試一次。', { tone: 'bad', ms: 6000 }); return null; } };

/** 小數留到這一欄用到的位數：整數不要拖一個點，年份不要加逗號 */
function numberFormat(c, rows, i) { let d = 0, year = /年|year/i.test(c.name); for (const r of rows) { const v = r[i]; if (typeof v !== 'number') continue; if (d < 4 && !Number.isInteger(v)) d = Math.max(d, Math.min(4, (String(+v.toFixed(4)).split('.')[1] || '').length)); if (v < 1800 || v > 2200 || !Number.isInteger(v)) year = false; } return year ? '0' : `#,##0${d ? '.' + '0'.repeat(d) : ''}`; }
/** 變成試算表引擎的一本：數字照原本的樣子顯示，像 001 的字不會被當成數字 */
async function bookOf(title, t) {
  const [{ Book }, { textRaw }] = await Promise.all([import('../../calc/sheet.mjs'), import('../../calc/input.mjs')]), book = new Book({ sheets: [{ name: fileName(title).replace(/[[\]']/g, ' ').slice(0, 31) }] }), s = book.sheets[0], last = t.cols.length - 1;
  s.fit(t.rows.length + 1, t.cols.length); s.setMany('A1', [t.cols.map((c) => textRaw(c.name)), ...t.rows.map((r) => r.map((v, i) => (v === null ? null : typeof v === 'string' && t.cols[i].type === 'text' ? textRaw(v) : typeof v === 'string' ? v.replace('T', ' ') : v)))]);
  s.format({ r1: 0, c1: 0, r2: 0, c2: last }, { b: true }); t.cols.forEach((c, i) => { const box = { r1: 1, c1: i, r2: Math.max(1, t.rows.length), c2: i }; if (c.type === 'number') { s.format(box, { num: c.fmt === 'percent' ? '0.0%' : numberFormat(c, t.rows, i) }); s.format({ r1: 0, c1: i, r2: 0, c2: i }, { align: 'right' }); } s.widths.set(i, Math.min(260, Math.max(80, 24 + 8 * Math.max([...c.name].length * 1.7, ...t.rows.slice(0, 40).map((r) => [...show(r[i], c)].reduce((a, ch) => a + (ch.charCodeAt(0) > 0x2e7f ? 1.7 : 1), 0)))))); }); s.freeze(1, 0); book.recalc(); return book;
}
export const toSheet = tried(async (lab) => {
  const t = await whole(lab); if (t.n > SHEET_MAX) throw new Error(`試算表一次最多放 ${num(SHEET_MAX)} 列，這份有 ${num(t.n)} 列。先篩選或分組，或直接匯出檔案。`); const { createSheet } = await import('../sheet/list.mjs'), o = createSheet({ title: titleOf(lab.o), live: await bookOf(titleOf(lab.o), t) });
  toast('存成試算表了', { action: { label: '打開', run: () => go('#/sheet/' + o.id) }, ms: 6000 }); return o;
});
export const toDatabase = tried(async (lab) => {
  const t = await whole(lab); if (t.n > DB_MAX) throw new Error(`資料庫一次最多放 ${num(DB_MAX)} 筆，這份有 ${num(t.n)} 筆。先篩選或分組再存。`); if (!t.n) throw new Error('整理之後沒有資料可以存。');
  const [{ planImport }, { importAsDatabase }] = await Promise.all([import('../../views/io.mjs'), import('../database/create.mjs')]), plain = (v, c) => (v === null ? '' : typeof v === 'number' ? (c.fmt === 'percent' ? `${+(v * 100).toFixed(4)}%` : String(v)) : show(v, c)), rows = [t.cols.map((c) => c.name), ...t.rows.map((r) => r.map((v, i) => plain(v, t.cols[i])))], { plan, body } = planImport({ rows, header: true }), r = importAsDatabase(titleOf(lab.o), plan, body);
  toast(`存成資料庫了，共 ${num(r.added)} 筆`, { action: { label: '打開', run: () => go('#/database/' + r.col.id) }, ms: 6000 }); return r.col;
});
export const toCSV = tried(async (lab) => { const t = await whole(lab), { toDelimited } = await import('../../calc/csv.mjs'); download('\uFEFF' + toDelimited([t.cols.map((c) => c.name), ...t.rows.map((r) => r.map((v, i) => (v === null ? '' : typeof v === 'number' ? v : show(v, t.cols[i]))))], ',', { guard: true }), `${fileName(titleOf(lab.o))} ${today()}.csv`, 'text/csv'); toast('匯出好了'); });
/** 一列一個物件，欄名當鑰匙：給程式讀的 */
export const toJSON = tried(async (lab) => { const t = await whole(lab), names = t.cols.map((c) => c.name); download(`[\n${t.rows.map((r) => JSON.stringify(Object.fromEntries(names.map((n, i) => [n, r[i]])))).join(',\n')}\n]\n`, `${fileName(titleOf(lab.o))} ${today()}.json`, 'application/json'); toast('匯出好了'); });
export const toExcel = tried(async (lab) => { const t = await whole(lab), { toXLSX } = await import('../../calc/sheet.mjs'); if (t.n > 200000) throw new Error('超過 20 萬列，Excel 檔會太大。改匯出 CSV。'); download(toXLSX(await bookOf(titleOf(lab.o), t)), `${fileName(titleOf(lab.o))} ${today()}.xlsx`, XLSX); toast('匯出好了'); });

// ---------- 筆記 ----------
const table = (head, rows, align) => newBlock('table', { header: true, rows: [head, ...rows].map((r) => r.map((x) => String(x ?? '').replace(/\|/g, '｜'))), ...(align ? { align } : {}) });
async function answerBlocks(a, r, type) {
  const out = [newBlock('heading', { level: 3, content: a.q }), newBlock('paragraph', { content: r.text })]; if (!r.table || r.table.cols.length < 2) return out;
  const t = r.table, { chartProps } = await import('./answers.mjs'), kind = r.look.type === 'scatter' ? 'scatter' : type; if (!['table', 'number', 'scatter'].includes(kind)) { const p = chartProps(r, kind); out.push(newBlock('chart', { chartType: p.type, data: p.series?.length > 1 ? p.data.map((d) => ({ [t.cols[0].name]: d.x, ...Object.fromEntries(p.series.map((s) => [s.name, d[s.key] ?? null])) })) : p.data.map((d) => ({ [t.cols[0].name]: d.name, [t.cols.at(-1).name]: d.value })) })); } else if (kind === 'table') out.push(table(t.cols.map((c) => c.name), t.rows.slice(0, 20).map((x) => x.map((v, i) => show(v, t.cols[i]))))); return out;
}
/** 一個答案放進新的筆記 */
export async function answerToNote(lab, a, r, type) { const o = store.create('note', { title: a.q, blocks: [...(await answerBlocks(a, r, type)).slice(1), newBlock('paragraph', { content: `資料：[[${titleOf(lab.o)}]]` })], links: [{ to: lab.id, rel: '來自' }] }, { label: '放進筆記' }); toast('放進筆記了', { action: { label: '打開', run: () => go('#/notes/' + o.id) }, ms: 6000 }); return o; }
/** 整份報告：資料長什麼樣子、整理過什麼、問到什麼 */
export const toReport = tried(async (lab) => {
  const o = lab.o, { profile: p, before, report } = lab.out.peek(), ctx = { partName: (id) => o.parts?.find((x) => x.id === id)?.name }, notes = new Map(report.map((r) => [r.id, r])), done = (o.steps || []).filter((s) => !s.off), asks = await Promise.all((o.asks || []).slice().reverse().map(async (a) => { try { return [a, await lab.call('ask', { steps: lab.steps, spec: a.spec })]; } catch { return null; } }));
  const blocks = [newBlock('paragraph', { content: `這份資料有 ${num(p.n)} 列、${p.cols.length} 欄${before !== p.n ? `（原本 ${num(before)} 列）` : ''}，${p.miss ? `空白的有 ${num(p.miss)} 格` : '沒有空白'}。` })];
  for (const x of asks.filter(Boolean)) blocks.push(...(await answerBlocks(x[0], x[1], x[0].type || x[1].look.type)));
  blocks.push(newBlock('heading', { level: 2, content: '每一欄' }), table(['欄名', '種類', '內容', '空白'], p.cols.map((c) => [c.name, TYPES[c.type], gist(c), c.miss ? num(c.miss) : '']))); if (done.length) blocks.push(newBlock('heading', { level: 2, content: '整理過的地方' }), ...done.map((s) => newBlock('bullet', { content: `${sayStep(s, ctx)}${notes.get(s.id)?.note ? `：${notes.get(s.id).note}` : ''}` }))); blocks.push(newBlock('paragraph', { content: `原始檔案：${o.file?.name || ''}` }));
  const note = store.create('note', { title: `${titleOf(o)}：報告`, blocks, links: [{ to: o.id, rel: '來自' }] }, { label: '存成報告' }); toast('報告寫好了', { action: { label: '打開', run: () => go('#/notes/' + note.id) }, ms: 6000 }); return note;
});
export const saveItems = (lab) => [{ label: '試算表', icon: 'table', hint: '繼續用算式算', run: () => toSheet(lab) }, { label: '資料庫', icon: 'database', hint: '一筆一筆管理', run: () => toDatabase(lab) }, { label: '報告筆記', icon: 'file-text', hint: '答案和圖都放進去', run: () => toReport(lab) }, '-', { label: 'CSV 檔', icon: 'download', run: () => toCSV(lab) }, { label: 'Excel 檔', icon: 'download', run: () => toExcel(lab) }, { label: 'JSON 檔', icon: 'download', run: () => toJSON(lab) }];
