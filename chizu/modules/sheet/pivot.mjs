// 樞紐分析：把一堆列照欄位分組，交叉統計成一張表。純函式。
// def：{ source:{ sheet, box, header }, rows:[{ field, by }], cols:[{ field, by }], values:[{ field, fn, as }], filters:[{ field, only:[字] }], totals:true }
// by（日期欄）：year quarter month day；fn：sum count unique avg min max median；as：'' 原本的數字、total 占全部、row 占同列、col 占同欄
import { isBlank } from './text.mjs';
export const FNS = [['sum', '總和'], ['count', '筆數'], ['unique', '不重複的個數'], ['avg', '平均'], ['max', '最大'], ['min', '最小'], ['median', '中位數']];
export const BYS = [['', '每一個值'], ['year', '年'], ['quarter', '季'], ['month', '月'], ['day', '日']];
export const fnName = (fn) => FNS.find(([k]) => k === fn)?.[1] || '總和';
const NONE = '（空白）', isDay = (v) => typeof v === 'string' && /^\d{4}-\d{2}-\d{2}/.test(v), coll = new Intl.Collator('zh-Hant-TW', { numeric: true });
const bucket = (v, by) => { if (isBlank(v)) return NONE; if (!by || !isDay(v)) return v; const y = v.slice(0, 4), m = v.slice(5, 7); return by === 'year' ? y : by === 'quarter' ? `${y} Q${Math.ceil(+m / 3)}` : by === 'month' ? `${y}-${m}` : v.slice(0, 10); };
const order = (a, b) => (a === NONE) - (b === NONE) || (typeof a === 'number' && typeof b === 'number' ? a - b : coll.compare(String(a), String(b)));
const asNumber = (v) => (typeof v === 'number' ? v : typeof v === 'boolean' ? +v : null);

class Bag {                                                                          // 一格裡的資料：平均不能拿小計再平均，所以每一層都從原始數字算
  constructor() { this.n = 0; this.sum = 0; this.nums = []; this.seen = new Set(); }
  add(v) { if (isBlank(v)) return; this.n++; this.seen.add(v); const x = asNumber(v); if (x !== null) { this.sum += x; this.nums.push(x); } }
  get(fn) { const k = this.nums; if (fn === 'count') return this.n || null; if (fn === 'unique') return this.seen.size || null; if (!k.length) return null; if (fn === 'avg') return this.sum / k.length; if (fn === 'max' || fn === 'min') return k.reduce((a, b) => (fn === 'max' ? Math.max(a, b) : Math.min(a, b))); if (fn === 'median') { const s = k.slice().sort((a, b) => a - b), h = s.length >> 1; return s.length % 2 ? s[h] : (s[h - 1] + s[h]) / 2; } return +this.sum.toPrecision(15); }
}
const SEP = '\u0001', keyOf = (path) => path.map((v) => `${typeof v}:${v}`).join(SEP);

/** table：{ head, rows }。回傳 { rows:[[值]], heads:上面幾列是標題, side:左邊幾欄是標題, total:最後一列是合計, nums:[每欄的來源欄位] } */
export function pivot(def, table) {
  const at = (name) => table.head.indexOf(name), rowF = (def.rows || []).filter((f) => at(f.field) >= 0), colF = (def.cols || []).filter((f) => at(f.field) >= 0), vals = (def.values || []).filter((v) => at(v.field) >= 0), filters = (def.filters || []).filter((f) => at(f.field) >= 0 && f.only);
  if (!vals.length && !rowF.length && !colF.length) return { rows: [], heads: 0, side: 0, total: false, nums: [] };
  const bags = new Map(), rk = new Map(), ck = new Map(), V = vals.length ? vals : [{ field: (rowF[0] || colF[0]).field, fn: 'count' }], only = filters.map((f) => [at(f.field), new Set(f.only.map(String))]);
  const bag = (r, c, i) => { const k = r + '\u0002' + c + '\u0002' + i; let b = bags.get(k); if (!b) bags.set(k, (b = new Bag())); return b; };
  for (const line of table.rows) {
    if (line.every(isBlank) || only.some(([i, set]) => !set.has(isBlank(line[i]) ? '' : String(line[i])))) continue;
    const rp = rowF.map((f) => bucket(line[at(f.field)], f.by)), cp = colF.map((f) => bucket(line[at(f.field)], f.by)), r = keyOf(rp), c = keyOf(cp); if (!rk.has(r)) rk.set(r, rp); if (!ck.has(c)) ck.set(c, cp);
    V.forEach((v, i) => { const x = line[at(v.field)]; bag(r, c, i).add(x); bag(r, '*', i).add(x); bag('*', c, i).add(x); bag('*', '*', i).add(x); });
  }
  const sorted = (m) => [...m.entries()].sort(([, a], [, b]) => { for (let i = 0; i < a.length; i++) { const d = order(a[i], b[i]); if (d) return d; } return 0; }), R = sorted(rk), C = sorted(ck), many = V.length > 1, side = Math.max(1, rowF.length), totals = def.totals !== false, sideTotal = totals && colF.length > 0 && C.length > 1;
  const label = (v) => v.name || `${v.field}（${fnName(v.fn)}）`, cells = [...C.map(([c]) => c), ...(sideTotal ? ['*'] : [])];
  const value = (r, c, i) => { const v = V[i], x = bags.get(r + '\u0002' + c + '\u0002' + i)?.get(v.fn) ?? null; if (!v.as || x === null) return x; const base = bags.get((v.as === 'row' ? r : '*') + '\u0002' + (v.as === 'col' ? c : '*') + '\u0002' + i)?.get(v.fn); return base ? x / base : null; };
  const out = [], pad = (n) => Array(n).fill(null);
  // 只有一種數字時，列的名稱和最後一層欄標題放在同一列：拿這張表去畫圖、再篩選都不用先整理
  const names = rowF.length ? rowF.map((f) => f.field) : [colF.length ? colF.at(-1).field : null], alone = colF.length > 0 && !many;
  colF.forEach((f, level) => {
    const line = alone && level === colF.length - 1 ? [...names] : [f.field, ...pad(side - 1)]; let last = null;
    C.forEach(([, p]) => { const k = keyOf(p.slice(0, level + 1)); V.forEach((_, i) => line.push(i || k === last ? null : p[level])); last = k; });
    if (sideTotal) V.forEach((_, i) => line.push(i || level !== (alone ? colF.length - 1 : 0) ? null : '合計'));
    out.push(line);
  });
  if (!alone) out.push([...names, ...cells.flatMap(() => V.map(label))]);
  let last = null; for (const [r, p] of R) { const heads = rowF.length ? p.map((v, i) => { const k = keyOf(p.slice(0, i + 1)); return i < p.length - 1 && last && keyOf(last.slice(0, i + 1)) === k ? null : v; }) : [label(V[0])]; out.push([...heads, ...cells.flatMap((c) => V.map((_, i) => value(r, c, i)))]); last = p; }
  const foot = totals && rowF.length > 0 && R.length > 1; if (foot) out.push(['合計', ...pad(side - 1), ...cells.flatMap((c) => V.map((_, i) => value('*', c, i)))]);
  return { rows: out, heads: out.length - R.length - (foot ? 1 : 0), side, total: foot, nums: [...pad(side), ...cells.flatMap(() => V)] };
}
/** 照欄位的樣子先擺一個合理的起點：字少的當列、日期當欄（照月）、數字加總。 */
export function firstPivot(table) {
  const info = table.head.map((h, i) => { const v = table.rows.map((r) => r[i]).filter((x) => !isBlank(x)), nums = v.filter((x) => typeof x === 'number').length, days = v.filter(isDay).length; return { h, n: v.length, num: v.length && nums > v.length * 0.8, day: v.length && days > v.length * 0.8, kinds: new Set(v).size }; }), text = info.filter((x) => !x.num && !x.day && x.n && x.kinds < Math.max(3, x.n * 0.7)).sort((a, b) => a.kinds - b.kinds), nums = info.filter((x) => x.num && !/編號|代號|序號|^id$|年$/i.test(x.h)), day = info.find((x) => x.day);
  const row = text[0] || info.find((x) => !x.num && x.n) || info[0]; return { rows: row ? [{ field: row.h, ...(row.day ? { by: 'month' } : {}) }] : [], cols: day && row !== day ? [{ field: day.h, by: 'month' }] : [], values: nums.length ? [{ field: nums.at(-1).h, fn: 'sum' }] : row ? [{ field: row.h, fn: 'count' }] : [], filters: [], totals: true };
}
