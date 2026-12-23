// 批次改名：規則一條一條疊上去，先算出結果給人看，再真的改。純函式。
// 規則只動主檔名，副檔名留著（改錯副檔名檔案會打不開），要統一大小寫另外有一條。
import { splitName } from './types.mjs';
import { toHalf } from '../toolbox/logic/cases.mjs';

const pad = (n, w) => String(n).padStart(w, '0');
const place = (base, bit, at, sep) => (at === 'start' ? bit + (base ? sep : '') + base : base + (base ? sep : '') + bit);
export const DATE_FORMS = ['YYYY-MM-DD', 'YYYYMMDD', 'YYYY年M月D日', 'YYMMDD', 'YYYY-MM-DD HHmm'];
export function dateText(iso, form = 'YYYY-MM-DD') { const d = new Date(iso); if (!iso || Number.isNaN(+d)) return ''; const v = { YYYY: d.getFullYear(), YY: pad(d.getFullYear() % 100, 2), MM: pad(d.getMonth() + 1, 2), DD: pad(d.getDate(), 2), HH: pad(d.getHours(), 2), mm: pad(d.getMinutes(), 2), M: d.getMonth() + 1, D: d.getDate() }; return form.replace(/YYYY|YY|MM|DD|HH|mm|M|D/g, (k) => v[k]); }
const titled = (s) => s.toLowerCase().replace(/(^|[\s_\-.(])([a-z])/g, (_, a, b) => a + b.toUpperCase());

/** 每條規則：make 是預設值，run(主檔名, 規則, { i, row }) → 新的主檔名 */
export const RULES = {
  whole: { name: '全部換成', icon: 'pencil-simple', make: () => ({ text: '' }), run: (b, r) => (r.text.trim() ? r.text.trim() : b) },
  replace: { name: '取代', icon: 'replace', make: () => ({ find: '', to: '' }), run: (b, r) => (r.find ? b.split(r.find).join(r.to) : b) },
  insert: { name: '加字', icon: 'text-cursor-input', make: () => ({ text: '', at: 'start' }), run: (b, r) => (r.at === 'end' ? b + r.text : r.text + b) },
  number: { name: '編號', icon: 'list-ordered', make: () => ({ from: 1, step: 1, pad: 2, at: 'end', sep: ' ' }), run: (b, r, { i }) => place(b, pad((Number(r.from) || 0) + i * (Number(r.step) || 1), Math.max(1, Number(r.pad) || 1)), r.at, r.sep) },
  date: { name: '日期', icon: 'calendar', make: () => ({ src: 'taken', form: DATE_FORMS[0], at: 'start', sep: ' ' }), run: (b, r, { row }) => { const t = dateText((r.src === 'taken' && row.taken) || row.at, r.form); return t ? place(b, t, r.at, r.sep) : b; } },
  case: { name: '大小寫', icon: 'case-sensitive', make: () => ({ mode: 'lower' }), run: (b, r) => ({ lower: () => b.toLowerCase(), upper: () => b.toUpperCase(), title: () => titled(b) }[r.mode] || (() => b))() },
  clean: { name: '清理', icon: 'eraser', make: () => ({ copy: true, space: true, half: false }), run: (b, r) => { let s = b; if (r.half) s = toHalf(s); if (r.copy) s = s.replace(/(?:\s*[-_]?\s*(?:複製|副本|拷貝|copy)(?:\s*\(?\d+\)?)?|\s*[（(]\d{1,3}[)）])+$/i, ''); if (r.space) s = s.replace(/[_\s]+/g, ' ').trim(); return s || b; } },
  regex: { name: '正規表示式', icon: 'regex', make: () => ({ find: '', to: '', i: false }), run: (b, r) => { const re = compile(r); return re instanceof RegExp ? b.replace(re, r.to) : b; } },
  ext: { name: '副檔名', icon: 'file-type', make: () => ({ mode: 'lower' }), run: (b) => b }
};
const WHY = [[/unterminated group|missing \)/i, '少了右括號 )'], [/unmatched/i, '括號沒有成對'], [/nothing to repeat/i, '* + ? 前面要有東西'], [/character class|missing \]/i, '少了右方括號 ]'], [/range out of order/i, '範圍寫反了'], [/escape|\\ at end/i, '最後多了一個反斜線']];
function compile(r) { if (!r.find) return null; try { return new RegExp(r.find, 'gu' + (r.i ? 'i' : '')); } catch (e) { try { return new RegExp(r.find, 'g' + (r.i ? 'i' : '')); } catch { return WHY.find(([re]) => re.test(e.message))?.[1] || '這個寫法看不懂'; } } }
/** 規則本身寫錯時的說明；沒問題回空字串 */
export const wrongWith = (r) => { const c = r.t === 'regex' ? compile(r) : null; return typeof c === 'string' ? c : ''; };
export const newRule = (t) => ({ t, ...RULES[t].make() });

const BAD = /[\\/:*?"<>|\u0000-\u001f]/g;                                   // Windows 與 macOS 都存不了的字
const key = (n) => n.normalize('NFC').toLowerCase();
/**
 * 算出每個檔案的新名字。rows：[{ id, name, at, taken }]；others：同一個資料夾裡沒有要改的名字，也不能撞
 * → [{ id, from, to, changed, problem }]　problem：'' 'empty' 'clash'
 */
export function plan(rows, rules, { dedupe = true, others = [] } = {}) {
  const out = rows.map((row, i) => {
    const [base, ext] = splitName(row.name); let b = base, e = ext;
    for (const r of rules) { b = RULES[r.t]?.run(b, r, { i, row }) ?? b; if (r.t === 'ext' && e) e = r.mode === 'upper' ? e.toUpperCase() : e.toLowerCase(); }
    b = b.replace(BAD, ' ').replace(/\s{2,}/g, ' ').trim().replace(/\.+$/, '').slice(0, 200); return { id: row.id, from: row.name, base: b, ext: e };
  });
  const seen = new Map(others.map((n) => [key(n), 1])), nameOf = (b, e) => (e ? `${b}.${e}` : b);
  return out.map((x) => {
    if (!x.base) return { id: x.id, from: x.from, to: x.from, changed: false, problem: 'empty' };
    let to = nameOf(x.base, x.ext), problem = ''; if (seen.has(key(to))) { if (dedupe) { let n = 2; while (seen.has(key(nameOf(`${x.base} ${n}`, x.ext)))) n++; to = nameOf(`${x.base} ${n}`, x.ext); } else problem = 'clash'; }
    seen.set(key(to), 1); return { id: x.id, from: x.from, to, changed: to !== x.from, problem };
  });
}
/** 左右對照要標出改了哪裡：頭尾一樣的不標 → [前, 改掉的, 後] */
export function changedPart(a, b) { let i = 0; while (i < a.length && i < b.length && a[i] === b[i]) i++; let j = 0; while (j < a.length - i && j < b.length - i && a[a.length - 1 - j] === b[b.length - 1 - j]) j++; const mid = b.slice(i, b.length - j), t = mid.trim(), k = t ? mid.indexOf(t) : 0, len = (t || mid).length;
  return [b.slice(0, i + k), t || mid, b.slice(i + k + len)]; }                                              // 頭尾的空格留在標記外面，不然看起來像是黏在一起
