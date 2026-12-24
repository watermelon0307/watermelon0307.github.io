// 工具真正做事的地方。畫面上正開著的那一本就直接改畫面那一份，使用者馬上看得到，也能按復原。
import { store } from '../../core/store.mjs';
import { titleOf, routeOf, canShareWithAI } from '../../core/registry.mjs';
import { snapshot } from '../../core/versions.mjs';
import { SHEET, openOne, whichOne } from '../../canvas/which.mjs';
import { shortId } from '../../core/id.mjs';
import { fromCSV, rangeName } from '../../calc/sheet.mjs';
import { bookData, mergeBooks, newBook, pack } from './model.mjs';
import { openDoc, closeDoc, liveDoc } from './doc.mjs';
import { readPlace } from './fx.mjs';
import { colNeeds } from './text.mjs';
import { startOf } from './starts.mjs';
import { createSheet } from './list.mjs';
import { chartRows, clearOf, suggest, TYPES } from './charts.mjs';
import { columnIn, firstTable, tableAt } from './columns.mjs';
import { hereOf, seek } from './table-tools.mjs';

const say = (text) => { throw new Error(text); }, LIMIT = 200;
/** 沒說哪一本就是現在打開的，再來是正在說的那一本，再不然是最近用的；回話裡都會說出是哪一本 */
export async function pick(id, ctx) {
  const said = id || (!openOne(SHEET) && (ctx?.ids || []).find((x) => store.peek(x)?.kind === 'sheet')), o = await whichOne(SHEET, said);
  if (ctx?.source === 'ai' && !canShareWithAI(o)) say('這本試算表設成不給芝芝看'); return o;
}
export const editable = (o) => (o.locked ? say(`「${titleOf(o)}」鎖住了，先解鎖才能改`) : o);
/** 打開來看或改，用完就還。 */
export async function using(o, fn) { const d = openDoc(o.id); try { return await fn(d); } finally { d.flush(); closeDoc(d); } }
const looking = (d) => (window.__sheet?.doc === d ? window.__sheet.sheet : d.book.sheets.find((s) => !s.hidden) || d.book.sheets[0]);
export const tabOf = (d, name) => (name ? d.book.find(name) || say(`沒有叫「${name}」的工作表`) : looking(d));
export const boxOf = (d, sheet, text) => { const p = text && readPlace(d.book, sheet, text); if (text && !p) say(`看不懂範圍「${text}」`); return p || { sheet, box: sheet.bounds() || { r1: 0, c1: 0, r2: 0, c2: 0 } }; };
const input = (v) => (v === null || v === undefined ? '' : typeof v === 'boolean' ? (v ? 'TRUE' : 'FALSE') : v);
export const done = (o, d, message, more) => ({ message, ids: [o.id], open: routeOf(o), undo: () => takeBack(o.id, d, more.before), data: more.data });
/** 復原這一步：畫面上的最後一步就是它，按那一份的復原；之後又改過、或已經關掉了，就只把這一步改的拿掉，後來改的留著 */
function takeBack(id, d, { step, before, after }) {
  const live = liveDoc(id); if (live === d && d.hist.past.at(-1) === step) { d.undo(); return true; } live?.flush(); const now = store.peek(id); if (!now || now.locked) return false;
  store.update(id, pack(newBook(mergeBooks(bookData(after), bookData(now), bookData(before)))), { label: '復原試算表' }); return true;
}
/** 改之前先留版本；整批當一步，可以一次復原。 */
export async function change(o, d, label, fn) {
  await snapshot(o.id, '芝芝修改前', { force: true }); const kept = () => { d.flush(); const { book, bookText } = store.peek(o.id); return { book, bookText }; }, before = kept(); d.run(label, () => fn(d.book)); d.book.recalc(); return { before, step: d.hist.past.at(-1), after: kept() };
}

/** 一張圖存成什麼樣子：放在資料右邊，用到哪幾欄 */
const chartIn = (sheet, box, { type, title, hide }) => ({ id: shortId(8), box, type, title, ...(hide?.length && { hide }), at: clearOf(sheet, { row: box.r1, col: (sheet.bounds()?.c2 ?? box.c2) + 1 }), dx: 16, dy: 4 + (sheet.extra.charts?.length || 0) * 24, w: 440, h: 280 });
const placeChart = (sheet, c) => { sheet.fit(c.at.row + 12, c.at.col + 5); sheet.extra = { ...sheet.extra, charts: [...(sheet.extra.charts || []), c] }; };
export async function create_sheet({ title = '', rows, csv, start, chart }) {
  let book; if (csv) book = newBook({ sheets: fromCSV(csv, { text: false }).sheets }); else if (startOf(start)) book = newBook(startOf(start).make()); else book = newBook({ sheets: [{ name: '工作表 1' }] }); const s = book.sheets[0];
  if (rows?.length) { s.fit(rows.length + 20, Math.max(...rows.map((r) => r.length)) + 2); rows.forEach((r, i) => r.forEach((v, c) => { if (v !== null && v !== '') s.set({ row: i, col: c }, input(v)); })); const u = s.bounds(); if (u && u.r2 > 0) { s.format({ r1: 0, c1: 0, r2: 0, c2: u.c2 }, { b: true, bg: '#FFF1C9' }); s.freeze(1, 0); } book.recalc(); for (let c = 0; c <= (u?.c2 ?? -1); c++) { const w = colNeeds(s, c); if (w) s.widths.set(c, Math.min(320, Math.max(72, w))); } }
  const data = chart && chartRows(s, { box: s.bounds() || { r1: 0, c1: 0, r2: 0, c2: 0 } }), kind = data && (TYPES.find(([k]) => k === chart)?.[0] || (await suggest(data))); if (chart && !data?.ys.length) say('這些資料裡沒有數字，畫不出圖'); if (chart) placeChart(s, chartIn(s, s.bounds(), { type: kind, title: title.trim() || (data.ys.length === 1 ? data.ys[0] : '') }));
  const o = createSheet({ title: title.trim(), live: book }), u = s.bounds(); return { message: chart ? `畫好了，${TYPES.find(([k]) => k === kind)[1]}圖和資料放在「${titleOf(o)}」` : `開好了「${titleOf(o)}」`, data: { id: o.id, 範圍: u ? rangeName(u) : '空白' }, ids: [o.id], open: routeOf(o) };
}
export const create_sheet_preview = ({ rows, csv, start }) => (rows?.length ? rows.slice(0, 8).map((r) => r.join('　')).join('\n') + (rows.length > 8 ? `\n…共 ${rows.length} 列` : '') : csv ? csv.split('\n').slice(0, 8).join('\n') : start ? `用「${startOf(start)?.name}」的樣子` : '空白的試算表');
export const read_sheet = async ({ sheet, tab, range, formulas }, ctx) => { const o = await pick(sheet, ctx); return using(o, (d) => {
  const at = boxOf(d, tabOf(d, tab), range), box = at.sheet.clip(at.box), r2 = Math.min(box.r2, box.r1 + LIMIT - 1), part = { ...box, r2: Math.max(box.r1, r2) }, name = rangeName(part); d.book.recalc(); const values = at.sheet.texts(name), bad = []; values.forEach((r, i) => r.forEach((v, c) => { if (/^#[A-Z/0!?]+$/.test(v)) bad.push(rangeName({ r1: box.r1 + i, c1: box.c1 + c, r2: box.r1 + i, c2: box.c1 + c })); }));
  return { message: `「${titleOf(o)}」${at.sheet.name} ${name}${box.r2 > r2 ? `（共到第 ${box.r2 + 1} 列，先給前 ${LIMIT} 列）` : ''}`, data: { 工作表: d.book.sheets.map((s) => { const u = s.bounds(); return `${s.name}${u ? ` ${rangeName(u)}` : '（空白）'}`; }), 範圍: name, 值: values, ...(formulas ? { 算式: at.sheet.raws(name).map((r) => r.map((v) => (typeof v === 'string' && v[0] === '=' ? v : ''))) } : {}), ...(bad.length ? { 有錯的格子: bad.slice(0, 20) } : {}) }, ids: [o.id], open: routeOf(o) };
}); };

/** cells 或 start＋rows → [{ sheet, row, col, value }] */
function targets(d, a) { const home = tabOf(d, a.tab), out = []; for (const c of a.cells || []) { const p = readPlace(d.book, home, c.ref); if (!p) say(`看不懂「${c.ref}」是哪一格`); out.push({ sheet: p.sheet, row: p.box.r1, col: p.box.c1, value: input(c.value) }); } if (a.rows?.length) { const p = readPlace(d.book, home, a.start || 'A1'); if (!p) say(`看不懂「${a.start}」是哪一格`); a.rows.forEach((r, i) => r.forEach((v, c) => out.push({ sheet: p.sheet, row: p.box.r1 + i, col: p.box.c1 + c, value: input(v) }))); } if (!out.length) say('沒有說要改哪幾格'); return out; }
const refOf = (d, t) => (d.book.sheets.length > 1 ? `${t.sheet.name}!` : '') + rangeName({ r1: t.row, c1: t.col, r2: t.row, c2: t.col });
export const write_cells_preview = async (a, ctx) => { const o = await pick(a.sheet, ctx); return using(o, (d) => { const list = targets(d, a); return [...list.slice(0, 40).map((t) => ({ title: refOf(d, t), before: t.sheet.editText({ row: t.row, col: t.col }) || '空白', after: String(t.value) || '清空' })), ...(list.length > 40 ? [{ title: `還有 ${list.length - 40} 格`, before: '', after: '' }] : [])]; }); };
export const write_cells = async (a, ctx) => { const o = editable(await pick(a.sheet, ctx)); return using(o, async (d) => { const list = targets(d, a), before = await change(o, d, '芝芝改格子', () => { for (const t of list) { t.sheet.fit(t.row + 1, t.col + 1); t.sheet.set({ row: t.row, col: t.col }, t.value); } }), bad = list.filter((t) => t.sheet.error({ row: t.row, col: t.col })); return done(o, d, `改了 ${list.length} 格${bad.length ? `，其中 ${bad.length} 格算不出來：${bad.slice(0, 3).map((t) => `${refOf(d, t)} ${t.sheet.error({ row: t.row, col: t.col }).message}`).join('；')}` : ''}`, { before }); }); };

const formulaOf = (t) => '=' + String(t).trim().replace(/^=/, '');
export const add_formula_preview = async (a, ctx) => { const o = await pick(a.sheet, ctx); return using(o, (d) => { const p = boxOf(d, tabOf(d, a.tab), a.cell), at = { row: p.box.r1, col: p.box.c1 }, x = p.sheet.preview(at, formulaOf(a.formula)); return [{ title: `${refOf(d, { sheet: p.sheet, ...at })}${a.fill_to ? ` 填到 ${a.fill_to}` : ''}`, before: p.sheet.editText(at) || '空白', after: `${formulaOf(a.formula)}${x.ok ? `　算出來是 ${x.text}` : `　算不出來：${x.error?.message || x.error || ''}`}` }]; }); };
export const add_formula = async (a, ctx) => { const o = editable(await pick(a.sheet, ctx)); return using(o, async (d) => { const p = boxOf(d, tabOf(d, a.tab), a.cell), { sheet } = p, at = { row: p.box.r1, col: p.box.c1 }, end = a.fill_to ? boxOf(d, sheet, a.fill_to).box : null, name = rangeName({ r1: at.row, c1: at.col, r2: at.row, c2: at.col }), before = await change(o, d, '寫算式', () => { sheet.fit((end?.r2 ?? at.row) + 1, (end?.c2 ?? at.col) + 1); sheet.set(at, formulaOf(a.formula)); if (end) sheet.fill(name, rangeName({ r1: at.row, c1: at.col, r2: Math.max(at.row, end.r2), c2: Math.max(at.col, end.c2) }), { mode: 'copy' }); }), bad = sheet.error(at); return done(o, d, bad ? `寫好了，但算不出來：${bad.message}` : `${name} 算出來是 ${sheet.display(at)}${end ? `，已填到 ${a.fill_to}` : ''}`, { before, data: { 值: sheet.get(at) } }); }); };
/** 要畫哪一塊、哪幾欄：說了欄名就從那張表畫，其他的數字先不畫 */
function chartPlace(d, a) {
  const cols = [].concat(a.columns || []).filter(Boolean).map((n) => seek(d, a.tab, (x, here) => columnIn(x, n, here)) || say(`找不到「${n}」這一欄`)), home = tabOf(d, a.tab), here = hereOf(d);
  const at = a.range ? boxOf(d, home, a.range) : cols[0] || (here?.sheet === home && full(home, here) ? { sheet: home, ...tableAt(home, here) } : { sheet: home, ...(firstTable(home) || { box: { r1: 0, c1: 0, r2: 0, c2: 0 } }) }), box = at.sheet.clip(at.box), all = chartRows(at.sheet, { box }), want = cols.map((c) => c.name), hide = want.length && all ? all.nums.filter((n) => !want.includes(n)) : [];
  const data = hide.length ? chartRows(at.sheet, { box, hide }) : all; if (!data?.ys.length) say(want.length ? `「${want.join('、')}」這一欄沒有數字，畫不出圖` : '這個範圍裡沒有數字，畫不出圖'); return { sheet: at.sheet, box, hide, data };
}
const full = (x, { row, col }) => x.peek(row, col)?.value != null && x.peek(row, col).value !== '';
export const make_chart_preview = async (a, ctx) => { const o = await pick(a.sheet, ctx); return using(o, async (d) => { d.book.recalc(); const p = chartPlace(d, a), type = a.type || (await suggest(p.data)); return `用「${titleOf(o)}」${p.sheet.name} 的 ${rangeName(p.box)} 畫${TYPES.find(([k]) => k === type)?.[1] || ''}圖：${p.data.ys.join('、')}`; }); };
export const make_chart = async (a, ctx) => { const o = editable(await pick(a.sheet, ctx)); return using(o, async (d) => { d.book.recalc(); const p = chartPlace(d, a), type = a.type || (await suggest(p.data)), c = chartIn(p.sheet, p.box, { type, title: a.title || (p.data.ys.length === 1 ? p.data.ys[0] : ''), hide: p.hide }), before = await change(o, d, '畫圖表', () => placeChart(p.sheet, c)); return done(o, d, `畫好了${TYPES.find(([k]) => k === type)[1]}圖，放在「${titleOf(o)}」的 ${p.sheet.name}`, { before, data: { 圖表: c.id } }); }); };
