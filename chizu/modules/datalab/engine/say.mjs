// 把算出來的結果說成一句話：先講答案，再講最值得知道的一件事。
import { show } from './frame.mjs';
import { PARTS } from './steps.mjs';

const pct = (x) => `${Math.round(x * 100)}%`, label = (v, c) => (v === null ? '沒有填' : c?.type === 'date' || /^\d{4}-\d{2}-\d{2}$/.test(v) ? show(v, c).replace(/^(\d{4})-0?(\d+)-0?(\d+)/, '$1/$2/$3') : /^\d{4}-\d{2}$/.test(v) ? `${v.slice(0, 4)} 年 ${+v.slice(5)} 月` : /^\d 週/.test(v) ? v.slice(2) : show(v, c));
export function say({ look, table, p, used, all, spec }) {
  if (look.type === 'scatter') { if (look.r === null) return '能一起看的數字太少，看不出關係。'; const a = Math.abs(look.r), way = look.r > 0 ? `${look.x}越高，${look.y}也越高` : `${look.x}越高，${look.y}反而越低`; return a < 0.2 ? `${p.length.toLocaleString()} 筆裡看不出「${look.x}」和「${look.y}」有關係。` : `${way}，關係${a > 0.7 ? '很明顯' : a > 0.4 ? '算明顯' : '不太強'}（相關 ${look.r.toFixed(2)}）。`; }
  if (!table.rows.length || used === 0) return '沒有符合的資料。'; const of = used < all ? `（${used.toLocaleString()} 列裡）` : '', cols = table.cols, last = cols.length - 1, vc = cols[last];
  if (look.type === 'table') { const i = cols.findIndex((c) => c.name === look.rank), r = table.rows[0]; return `${look.rank}${spec.steps.some((s) => s.op === 'sort' && !s.by[0].desc) ? '最低' : '最高'}的是 ${show(r[i], cols[i])}，${cols.filter((c, k) => k !== i && c.type !== 'number' && r[k] !== null).slice(0, 2).map((c) => show(r[cols.indexOf(c)], c)).join('、')}。`.replace('，。', '。'); }
  const group = spec.steps.find((s) => s.op === 'group'), value = group?.values?.[0] || { fn: 'count' };
  if (cols.length === 1) { const x = show(table.rows[0][0], vc) || '算不出來'; return { count: `有 ${x} 筆。`, distinct: `${value.col}有 ${x} 種${of}。`, sum: `${value.col}總共 ${x}${of}。`, avg: `${value.col}平均 ${x}${of}。`, max: `${value.col}最高 ${x}${of}。`, min: `${value.col}最低 ${x}${of}。`, median: `${value.col}的中位數是 ${x}${of}。` }[value.fn]; }
  const kc = cols[0], rows = table.rows.filter((r) => r[last] !== null); if (!rows.length) return '算出來都是空的。'; const sum = rows.reduce((a, r) => a + (typeof r[last] === 'number' ? r[last] : 0), 0), adds = ['sum', 'count'].includes(value.fn), whole = adds && table.rows.length === table.n && !spec.steps.some((s) => s.op === 'limit'), max = rows.reduce((a, r) => (r[last] > a[last] ? r : a)), min = rows.reduce((a, r) => (r[last] < a[last] ? r : a)), name = (r) => (cols.length > 2 ? cols.slice(0, last).map((c, i) => label(r[i], c)).join('的') : label(r[0], kc));
  const tail = (s) => (/[\w]$/.test(s) ? s + ' ' : s), gap = (s) => (/^[\w]/.test(s) ? ' ' + s : s);
  if (rows.length === 1) return `${tail(name(max))}是 ${show(max[last], vc)}${of}。`; const share = whole && sum > 0 && min[last] >= 0 ? `，占 ${pct(max[last] / sum)}` : '';
  if (spec.steps.some((s) => s.op === 'limit') && rows.length > 1) return `${look.low ? '最少' : '最高'}的 ${rows.length} 個：${rows.slice(0, 3).map((r) => `${name(r)} ${show(r[last], vc)}`).join('、')}${rows.length > 3 ? '…' : ''}${of}。`; return look.low ? `${tail(name(min))}最少，${show(min[last], vc)}；最多的是${gap(name(max))}，${show(max[last], vc)}${of}。` : `${tail(name(max))}最高，${show(max[last], vc)}${share}；最低的是${gap(name(min))}，${show(min[last], vc)}${of}。`;
}
/** 沒辦法完全照著算的地方，說給人聽；都照著算了回空字串 */
export const doubt = (spec) => [spec.lack && `這份資料沒有${spec.lack}的欄位`, spec.left && `「${spec.left}」沒有聽懂`].filter(Boolean).join('，');
export { PARTS };
