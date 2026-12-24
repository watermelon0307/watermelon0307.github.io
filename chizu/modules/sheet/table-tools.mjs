// 排序、篩選、限制能填什麼：和工具列按的是同一套引擎，改完看得到、按得回去。
import { titleOf } from '../../core/registry.mjs';
import { colIndex, colName, rangeName } from '../../calc/sheet.mjs';
import { warmFind } from '../../core/find.mjs';
import { pick, editable, using, tabOf, boxOf, change, done } from './tools.mjs';
import { columnIn, columnWith, condWords, firstTable, headsOf, ruleWords, tableAt, valuesLike, valuesOf } from './columns.mjs';

const say = (t) => { throw new Error(t); }, list = (l, n = 6) => `${l.slice(0, n).join('、')}${l.length > n ? `…共 ${l.length} 種` : ''}`;
/** 眼前選到的那一格；開著的不是這一本就沒有 */
export const hereOf = (d) => { const s = typeof window !== 'undefined' && window.__sheet; if (s?.doc !== d || !s.sel) return null; const { row, col } = s.sel.peek(); return { row, col, sheet: s.sheet }; };
/** 先看指定的（或正在看的）那一張工作表，沒有這一欄再看其他張 */
export function seek(d, tab, find) { const here = hereOf(d), first = tabOf(d, tab), tabs = tab ? [first] : [first, ...d.book.sheets.filter((x) => x !== first && !x.hidden)]; for (const x of tabs) { const got = find(x, here?.sheet === x ? here : null); if (got) return got; } return null; }
const names = (d, tab) => { const x = tabOf(d, tab), t = firstTable(x); return t ? headsOf(x, t).map((h) => h.name) : []; };
function columnAt(d, tab, said) { return seek(d, tab, (x, here) => columnIn(x, said, here)) || say(names(d, tab).length ? `找不到「${said}」這一欄。有的是：${list(names(d, tab), 12)}` : '這張表還是空的'); }
const lines = (t) => t.box.r2 - t.box.r1 + (t.header ? 0 : 1);
const run = (name, plan, act, tell) => ({
  [name]: async (a, ctx) => { await warmFind(); const o = editable(await pick(a.sheet, ctx)); return using(o, async (d) => { d.book.recalc(); const p = plan(d, a), before = await change(o, d, p.label, () => act(p)); return done(o, d, tell(p, `「${titleOf(o)}」`), { before, data: p.data?.() }); }); },
  [`${name}_preview`]: async (a, ctx) => { await warmFind(); const o = await pick(a.sheet, ctx); return using(o, (d) => { d.book.recalc(); const p = plan(d, a); return [{ title: `${titleOf(o)}${d.book.sheets.length > 1 ? `・${p.sheet.name}` : ''}`, before: p.was || '現在的樣子', after: p.will }]; }); }
});

// ---------- 排序 ----------
function sorting(d, { tab, by, range }) {
  const keys = [].concat(by || []).map((k) => (typeof k === 'string' ? { column: k } : k)).filter((k) => k?.column); if (!keys.length) say('要照哪一欄排？'); const cols = keys.map((k) => ({ ...columnAt(d, tab, k.column), desc: !!k.desc })), [c] = cols;
  const t = range ? { box: c.sheet.clip(boxOf(d, c.sheet, range).box), header: c.header } : c; if (cols.some((k) => k.sheet !== c.sheet || k.col < t.box.c1 || k.col > t.box.c2)) say('要一起排的欄位不在同一張表裡'); if (lines(t) < 2) say('這裡不到兩列，不用排');
  const words = cols.map((k) => `「${k.name}」${k.desc ? '由大到小' : '由小到大'}`).join('，一樣的再照'); return { sheet: c.sheet, box: t.box, header: t.header, keys: cols.map((k) => ({ col: colName(k.col), desc: k.desc })), label: '排序', words, will: `${lines(t)} 列照${words}${c.total ? '，最下面的合計不動' : ''}` };
}
const { sort_sheet, sort_sheet_preview } = run('sort_sheet', sorting, (p) => p.sheet.sort(rangeName(p.box), p.keys, { header: p.header }), (p, name) => `${name}的 ${lines(p)} 列照${p.words}排好了`);

// ---------- 篩選 ----------
const OPS = ['=', '<>', '>', '>=', '<', '<=', 'between', 'notBetween', 'contains', 'notContains', 'starts', 'ends', 'date', 'blank', 'notBlank', 'top', 'bottom'];
function filtering(d, { tab, column, values, op, value, value2, clear }) {
  const only = [].concat(values ?? []).map(String).filter((v) => v !== '');
  if (clear) { const x = seek(d, tab, (s) => (s.filtering ? s : null)); if (!x) say('現在沒有篩選，全部都看得到'); const at = column && columnAt(d, tab, column); return { sheet: x, clear: true, col: at?.col, label: '取消篩選', will: at ? `「${at.name}」不篩了` : '全部的列都看得到' }; }
  if (!only.length && !op) say('要留下哪些？給內容，或一個條件'); if (op && !OPS.includes(op)) say(`沒有「${op}」這種條件`); const c = column ? columnAt(d, tab, column) : seek(d, tab, (x, here) => columnWith(x, only[0] ?? value, here)); if (!c) say(`這張表裡沒有「${only[0] ?? value}」。欄位有：${list(names(d, tab), 12)}`);
  const hits = [...new Set(only.flatMap((v) => (v === '空白' ? [''] : valuesLike(c.sheet, c.col, c, v))))]; if (only.length && !hits.length) say(`「${c.name}」裡沒有「${only.join('、')}」。有的是：${list(valuesOf(c.sheet, c.col, c))}`);
  if (/^(?:top|bottom)$/.test(op) && !(+value >= 1)) say('要留下幾個？給一個數字'); const how = only.length ? { show: hits } : /^(?:top|bottom)$/.test(op) ? { [op]: Math.round(+value) } : { op, ...(value !== undefined && { value }), ...(value2 !== undefined && { value2 }) }, words = `「${c.name}」${only.length ? '是' : ''}${condWords(how)}`; return { ...c, how, label: '篩選', words, will: `只看${words}的，其他的先藏起來。內容不會變` };
}
function filterNow(p) {
  const x = p.sheet; if (p.clear) { if (p.col === undefined) x.clearFilter(); else x.filterBy(colName(p.col), null); return; }
  const f = x.filtering?.box; if (!f || p.col < f.c1 || p.col > f.c2 || p.box.r1 !== f.r1) x.setFilter(rangeName(p.header ? p.box : { ...p.box, r1: Math.max(0, p.box.r1 - 1) })); x.filterBy(colName(p.col), p.how);
}
const { filter_sheet, filter_sheet_preview } = run('filter_sheet', filtering, filterNow, (p, name) => { if (p.clear) return `${name}的篩選拿掉了`; const i = p.sheet.filterInfo(); return `${name}只看${p.words}的，${i.total} 列裡有 ${i.shown} 列${i.shown ? '' : '。沒有符合的，可以復原'}`; });

// ---------- 只能填什麼 ----------
const TYPES = ['list', 'checkbox', 'number', 'integer', 'date', 'time', 'length', 'formula', 'unique'];
function limiting(d, { tab, column, range, type, options, op, value, value2, message, soft, clear }) {
  if (!column && !range) say('要限制哪一欄？'); const at = range ? boxOf(d, tabOf(d, tab), range) : null, c = at ? { sheet: at.sheet, name: rangeName(at.box) } : columnAt(d, tab, column);
  // 標題和最下面的合計不受限制；沒有合計就一路管到最後一列，之後新增的也算
  const box = at?.box || { r1: c.box.r1 + (c.header ? 1 : 0), c1: c.col, r2: c.total ? c.box.r2 : Math.max(c.box.r2, c.sheet.rows - 1), c2: c.col }, name = rangeName(box), old = c.sheet.ruleAt(box.r1, box.c1)?.rule, base = { sheet: c.sheet, name, title: c.name, was: ruleWords(old), data: () => ({ 範圍: name }) };
  if (clear) { if (!old) say(`「${c.name}」本來就沒有限制`); return { ...base, rule: null, label: '拿掉限制', will: '什麼都可以填' }; } const picks = [...new Set([].concat(options ?? []).map((v) => String(v).trim()).filter(Boolean))], kind = type || (picks.length ? 'list' : '');
  if (!TYPES.includes(kind)) say('要限制成什麼？可以是清單、數字、整數、日期、時間、字數、打勾'); if (kind === 'list' && !picks.length) say('要從哪些裡面選？至少給一個選項'); if (kind === 'formula' && !value) say('要給一條算式，像 =LEN(A2)<=10');
  if (kind === 'unique') { const top = rangeName({ ...box, r2: box.r1 }), all = rangeName(box).replace(/([A-Z]+)(\d+)/g, '$$$1$$$2'); return { ...base, rule: { type: 'formula', formula: `=COUNTIF(${all}, ${top})<=1`, message: message || '前面已經有一樣的了，這一欄不能重複。', ...(soft && { soft: true }) }, label: '設定限制', will: '不能重複' }; }
  const rule = { type: kind, ...(kind === 'list' && { values: picks }), ...(kind === 'formula' ? { formula: '=' + String(value).replace(/^=/, '') } : op && { op, value, ...(value2 !== undefined && { value2 }) }), ...(message && { message: String(message).slice(0, 200) }), ...(soft && { soft: true }) }; return { ...base, rule, label: '設定限制', will: `只能填${kind === 'list' ? `這幾種：${picks.join('、')}` : ruleWords(rule)}` };
}
const { set_validation, set_validation_preview } = run('set_validation', limiting, (p) => p.sheet.setRule(p.name, p.rule), (p, name) => {
  if (!p.rule) return `${name}的「${p.title}」什麼都可以填了`; const [box] = [p.sheet.clip(p.name)], bad = p.sheet.invalid(1000).filter((x) => { const m = /^([A-Z]+)(\d+)$/.exec(x.ref); const col = m ? colIndex(m[1]) : -1; return m && col >= box.c1 && col <= box.c2 && +m[2] - 1 >= box.r1 && +m[2] - 1 <= box.r2; });   // 欄名不能直接比字：AA 在 Z 後面
  return `${name}的「${p.title}」以後${p.will}${bad.length ? `。現在有 ${bad.length} 格不符合（${bad.slice(0, 3).map((x) => x.ref).join('、')}${bad.length > 3 ? '…' : ''}），不會自動改掉` : ''}`;
});
export { sort_sheet, sort_sheet_preview, filter_sheet, filter_sheet_preview, set_validation, set_validation_preview, tableAt };
