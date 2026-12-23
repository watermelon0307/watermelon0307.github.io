// 條件格式、篩選、資料驗證共用的判斷：大於、介於、包含、空白、日期在這週…
import { dict } from './dict.mjs';
import { CalcError, DateValue, compareValues, isNumeric, toText } from './values.mjs';
import { partsOf, serialOf } from './dates.mjs';
import { parseInput, readRaw } from './input.mjs';

/** 給畫面做選單：args 是要填幾個值，kind 是比較適合哪種資料。 */
export const CONDITIONS = [
  { op: '=', name: '等於', args: 1, kind: 'any' }, { op: '<>', name: '不等於', args: 1, kind: 'any' },
  { op: '>', name: '大於', args: 1, kind: 'number' }, { op: '>=', name: '大於或等於', args: 1, kind: 'number' },
  { op: '<', name: '小於', args: 1, kind: 'number' }, { op: '<=', name: '小於或等於', args: 1, kind: 'number' },
  { op: 'between', name: '介於', args: 2, kind: 'number' }, { op: 'notBetween', name: '不介於', args: 2, kind: 'number' },
  { op: 'contains', name: '包含文字', args: 1, kind: 'text' }, { op: 'notContains', name: '不包含文字', args: 1, kind: 'text' },
  { op: 'starts', name: '開頭是', args: 1, kind: 'text' }, { op: 'ends', name: '結尾是', args: 1, kind: 'text' },
  { op: 'date', name: '日期在', args: 1, kind: 'date' },
  { op: 'blank', name: '空白', args: 0, kind: 'any' }, { op: 'notBlank', name: '不是空白', args: 0, kind: 'any' },
  { op: 'error', name: '有錯誤', args: 0, kind: 'any' }, { op: 'notError', name: '沒有錯誤', args: 0, kind: 'any' }
];
/** op 是 date 時，value 可以填的時段。一週從星期一開始。 */
export const DATE_PERIODS = [
  { id: 'today', name: '今天' }, { id: 'yesterday', name: '昨天' }, { id: 'tomorrow', name: '明天' }, { id: 'last7', name: '最近 7 天' }, { id: 'next7', name: '接下來 7 天' },
  { id: 'lastWeek', name: '上週' }, { id: 'thisWeek', name: '這週' }, { id: 'nextWeek', name: '下週' },
  { id: 'lastMonth', name: '上個月' }, { id: 'thisMonth', name: '這個月' }, { id: 'nextMonth', name: '下個月' },
  { id: 'lastYear', name: '去年' }, { id: 'thisYear', name: '今年' }, { id: 'nextYear', name: '明年' }, { id: 'past', name: '今天以前' }, { id: 'future', name: '今天以後' }
];

/** 時段 → [第一天, 最後一天] 的序號。 */
export function periodRange(id, today) {
  const { y, m, dow } = partsOf(today), monday = today - dow + 1;
  const month = (k) => [serialOf(y, m + k, 1), serialOf(y, m + k + 1, 1) - 1], year = (k) => [serialOf(y + k, 1, 1), serialOf(y + k, 12, 31)];
  return dict({
    today: [today, today], yesterday: [today - 1, today - 1], tomorrow: [today + 1, today + 1], last7: [today - 6, today], next7: [today, today + 6],
    lastWeek: [monday - 7, monday - 1], thisWeek: [monday, monday + 6], nextWeek: [monday + 7, monday + 13],
    lastMonth: month(-1), thisMonth: month(0), nextMonth: month(1), lastYear: year(-1), thisYear: year(0), nextYear: year(1), past: [-Infinity, today - 1], future: [today + 1, Infinity]
  })[id] || null;
}

/** 條件裡填的值：'100' 當數字、'2026/12/24' 當日期，跟在格子裡打字一樣。 */
export const conditionValue = (v) => (typeof v === 'string' ? readRaw(parseInput(v).raw) : v ?? null);

const blank = (v) => v === null || v === undefined || v === '';
const family = (v) => (isNumeric(v) ? 'n' : typeof v);
const COMPARE = dict({ '=': (d) => d === 0, '<>': (d) => d !== 0, '>': (d) => d > 0, '>=': (d) => d >= 0, '<': (d) => d < 0, '<=': (d) => d <= 0 });

/** 條件只寫日期，就只比日期：「12/24 以前」包含 12/24 下午的資料。 */
const sameGrain = (value, arg) => (value instanceof DateValue && value.kind === 'datetime' && arg instanceof DateValue && arg.kind === 'date' ? new DateValue(Math.floor(value.serial), 'date') : value);
/** 種類不同就不比大小：文字不會「大於 100」，空白也不會「小於 100」。 */
function compare(op, value, arg) {
  if (blank(value) || blank(arg)) return op === '=' ? blank(value) && blank(arg) : op === '<>' ? blank(value) !== blank(arg) : false;
  if (family(value) !== family(arg)) return op === '<>';
  return COMPARE[op](compareValues(sameGrain(value, arg), arg));
}
const TEXT = dict({ contains: (s, t) => s.includes(t), notContains: (s, t) => !s.includes(t), starts: (s, t) => s.startsWith(t), ends: (s, t) => s.endsWith(t) });

/**
 * 一個值符不符合條件。cond：{ op, value, value2 }；text 是畫面上的字；today 是今天的序號（日期時段才用到）。
 * args 給已經換算好的兩個值（條件裡寫算式時由外面先算）。
 */
export function meets(cond, value, text, { today = 0, args = [conditionValue(cond.value), conditionValue(cond.value2)] } = {}) {
  const { op } = cond, [a, b] = args;
  if (op === 'blank' || op === 'notBlank') return (blank(value) || (typeof value === 'string' && !value.trim())) === (op === 'blank');
  if (op === 'error' || op === 'notError') return value instanceof CalcError === (op === 'error');
  if (value instanceof CalcError || a instanceof CalcError || b instanceof CalcError) return op === 'notContains';
  if (op in TEXT) return TEXT[op]((typeof value === 'string' ? value : text).toLowerCase(), toText(a).toLowerCase());
  if (op === 'between' || op === 'notBetween') {
    if (blank(value)) return false;
    const [low, high] = !blank(a) && !blank(b) && compareValues(a, b) > 0 ? [b, a] : [a, b];
    return (compare('>=', value, low) && compare('<=', value, high)) === (op === 'between');
  }
  if (op === 'date') {
    const span = value instanceof DateValue && value.kind !== 'time' && value.kind !== 'duration' && periodRange(cond.value, today), day = Math.floor(+value);
    return !!span && day >= span[0] && day <= span[1];
  }
  return op in COMPARE && compare(op, value, a);
}

/** 條件的白話說明，例如「大於 100」「介於 1 和 5」。 */
export function describeCondition(cond) {
  const { name = '', args = 0 } = CONDITIONS.find((c) => c.op === cond.op) || {};
  if (cond.op === 'date') return `${name}${DATE_PERIODS.find((p) => p.id === cond.value)?.name ?? ''}`;
  if (args === 2) return `${name} ${cond.value} 和 ${cond.value2}`;
  return args ? `${name}${TEXT[cond.op] ? `「${cond.value}」` : ` ${cond.value}`}` : name;
}
