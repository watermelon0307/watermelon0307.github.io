// 匯出結果：一人一列。CSV 直接能用 Excel 打開；Excel 檔多一張各題統計。
import { toDelimited } from '../../calc/csv.mjs';
import { isInput, isNumber, textOf } from './fill/logic.mjs';
import { statOf, sayOf } from './stats.mjs';
import { rowsOf, formTitle } from './model.mjs';
const stamp = (iso) => { const d = new Date(iso), p = (n) => String(n).padStart(2, '0'); return `${d.getFullYear()}-${p(d.getMonth() + 1)}-${p(d.getDate())} ${p(d.getHours())}:${p(d.getMinutes())}`; };
const cell = (q, v) => (v === undefined ? '' : isNumber(q) && typeof v === 'number' ? v : q.type === 'date' ? String(v).replace('T', ' ') : textOf(q, v));
/** 題目 × 回覆的表：矩陣一列一欄 */
export function gridOf(form, rows = rowsOf(form)) {
  const cols = (form.questions || []).filter(isInput).flatMap((q) => (q.type === 'matrix' ? (q.rows || []).map((r) => ({ name: `${q.title}：${r.name}`, get: (a) => [].concat(a[q.id]?.[r.id] ?? []).map((c) => q.cols.find((x) => x.id === c)?.name || '').join('、') })) : [{ name: q.title || '沒有題目', get: (a) => cell(q, a[q.id]) }]));
  return [['填寫時間', ...cols.map((c) => c.name)], ...[...rows].reverse().map((r) => [stamp(r.at), ...cols.map((c) => c.get(r.answers))])];
}
// 有人在答案裡寫 =HYPERLINK(…) 之類的公式，Excel 打開會執行；guard 會在前面加一撇
export const csvOf = (form, rows) => '\ufeff' + toDelimited(gridOf(form, rows), ',', { guard: true });
const statRows = (form, rows) => [['題目', '結果', '選項', '人數', '占比'], ...form.questions.filter(isInput).flatMap((q) => { const s = statOf(q, rows), head = [q.title || '沒有題目', sayOf(s)]; if (s.kind === 'choice' || s.kind === 'scale' || s.kind === 'date') return s.items.map((o, i) => [...(i ? ['', ''] : head), o.name, o.count, s.n ? +(o.count / s.n).toFixed(3) : 0]); if (s.kind === 'matrix') return s.rows.flatMap((r, i) => s.cols.map((c, k) => [...(i || k ? ['', ''] : head), `${r.name}：${c.name}`, r.counts[k], r.n ? +(r.counts[k] / r.n).toFixed(3) : 0])); return [[...head, '', s.n, '']]; })];
export async function xlsxOf(form, rows = rowsOf(form)) {
  const [{ toXLSX }, { textRaw }] = await Promise.all([import('../../calc/sheet.mjs'), import('../../calc/input.mjs')]), sheet = (name, grid, widths) => ({ name, cells: grid.map((r) => r.map((v) => (v === '' ? null : typeof v === 'number' ? v : textRaw(String(v))))), widths, freeze: { rows: 1 } });
  return toXLSX({ sheets: [sheet('回覆', gridOf(form, rows), { A: 140 }), sheet('統計', statRows(form, rows), { A: 240, B: 240, C: 180 })] });
}
export const fileName = (form) => formTitle(form).replace(/[\\/:*?"<>|]/g, ' ').trim().slice(0, 60);
