// 自動資料夾的條件：符合的檔案自己會出現在裡面，不用一個一個搬。純函式。
import { today, addDays, dateOf } from '../../core/time.mjs';
import { foldText } from '../../core/find.mjs';
import { TYPES, typeInfo, MARKS, markName } from './types.mjs';

const MB = 1e6;
// 用途、狀態的選項使用者可以自己改，畫面上再去拿（這個檔案不碰設定）
const label = (f, name) => ({ name, label: f, ops: { is: '是', not: '不是' }, make: () => '', test: (r, op, v) => (r[f] === v) === (op === 'is'), say: (op, v) => `${op === 'is' ? '' : '不是'}${v}` });
/** 每一種條件：怎麼比、怎麼念。v 是使用者填的值 */
export const FIELDS = {
  type: { name: '種類', ops: { is: '是', not: '不是' }, make: () => 'image', options: () => TYPES.map((t) => ({ v: t.id, label: t.name })), test: (r, op, v) => (r.type === v) === (op === 'is'), say: (op, v) => `${op === 'is' ? '' : '不是'}${typeInfo(v).name}` },
  name: { name: '檔名', ops: { has: '有', not: '沒有', starts: '開頭是', ends: '結尾是' }, make: () => '', input: '檔名裡的字', test: (r, op, v) => { const n = foldText(r.title), k = foldText(v); return op === 'has' ? n.includes(k) : op === 'not' ? !n.includes(k) : op === 'starts' ? n.startsWith(k) : foldText(r.base).endsWith(k) || n.endsWith(k); }, say: (op, v) => `檔名${{ has: '有', not: '沒有', starts: '開頭是', ends: '結尾是' }[op]}「${v}」` },
  text: { name: '內容', ops: { has: '有', not: '沒有' }, make: () => '', input: '內容裡的字', test: (r, op, v) => foldText(r.text || '').includes(foldText(v)) === (op === 'has'), say: (op, v) => `內容${op === 'has' ? '有' : '沒有'}「${v}」` },
  tag: { name: '標籤', ops: { is: '有', not: '沒有' }, make: () => '', tag: true, test: (r, op, v) => r.tags.some((t) => foldText(t) === foldText(v)) === (op === 'is'), say: (op, v) => `${op === 'is' ? '' : '沒有'}#${v}` },
  use: label('use', '用途'),
  state: label('state', '狀態'),
  mark: { name: '顏色', ops: { is: '是', not: '不是' }, make: () => 'strawberry', options: () => MARKS.map(([v, label]) => ({ v, label })), test: (r, op, v) => (r.mark === v) === (op === 'is'), say: (op, v) => `${op === 'is' ? '' : '不是'}標${markName(v)}色的` },
  date: { name: '加入時間', ops: { last: '最近', before: '早於' }, make: () => 7, number: '天', test: (r, op, v) => { const d = dateOf(r.at), edge = addDays(today(), -(Number(v) || 0)); return op === 'last' ? d >= edge : d < edge; }, say: (op, v) => (op === 'last' ? `最近 ${v} 天加的` : `${v} 天以前加的`) },
  size: { name: '大小', ops: { over: '大於', under: '小於' }, make: () => 10, number: 'MB', test: (r, op, v) => (op === 'over' ? r.size > v * MB : r.size < v * MB), say: (op, v) => `${op === 'over' ? '大於' : '小於'} ${v} MB` },
  from: { name: '在哪裡用', ops: { is: '用在', not: '不是用在' }, make: () => 'note', from: true, test: (r, op, v) => r.owners.some((o) => o.kind === v) === (op === 'is'), say: (op, v, nameOf) => `${op === 'is' ? '' : '不是'}用在${nameOf?.(v) || v}的` },
  star: { name: '星號', ops: { is: '有加', not: '沒加' }, make: () => true, test: (r, op) => !!r.star === (op === 'is'), say: (op) => (op === 'is' ? '有加星號' : '沒加星號') }
};
export const newRule = (f = 'type') => ({ f, op: Object.keys(FIELDS[f].ops)[0], v: FIELDS[f].make() });
const blank = (x) => x.v === '' || x.v == null || (typeof x.v === 'number' && !Number.isFinite(x.v));

/** rule：{ any, items:[{ f, op, v }] }。還沒填完的條件先不算；一個都沒填完就什麼都不收 */
export function matches(rule, row) {
  const items = (rule?.items || []).filter((x) => FIELDS[x.f] && !blank(x)); if (!items.length) return false;
  const test = (x) => { const f = FIELDS[x.f]; return f.test(row, f.ops[x.op] ? x.op : Object.keys(f.ops)[0], x.v); };
  return rule.any ? items.some(test) : items.every(test);
}
export const sayRule = (rule, nameOf) => { const l = (rule?.items || []).filter((x) => FIELDS[x.f] && !blank(x)).map((x) => FIELDS[x.f].say(x.op, x.v, nameOf)); return l.join(rule?.any ? ' 或 ' : '、') || '還沒設條件'; };
export const needsText = (rule) => (rule?.items || []).some((x) => x.f === 'text' && !blank(x));
