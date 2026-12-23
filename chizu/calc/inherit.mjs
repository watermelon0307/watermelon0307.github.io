// 打進算式時，結果用什麼格式顯示：單價 NT$120 乘數量 3，當然也要顯示 NT$360。
// 只看算式怎麼寫、用到的格子是什麼格式，不看算出來的數字。比 Excel 多顧到的：金額除以金額是比例、日期相減是天數、金額乘百分比還是金額。
import { isDateFormat } from './numfmt.mjs';

const NONE = { kind: 'plain', num: '' }, FIXED = { kind: 'fixed', num: '' };
const PERCENT = { kind: 'percent', num: '0.00%' };
const kindOf = (num) => (!num || num === '@' ? 'plain' : isDateFormat(num) ? 'date' : /%/.test(num.replace(/"[^"]*"|\\./g, '')) ? 'percent' : 'amount');
const known = (num) => (kindOf(num) === 'plain' ? NONE : { kind: kindOf(num), num });

/** 函式 → 格式跟哪幾個參數一樣（從 0 算），第一個有格式的為準。 */
const FOLLOWS = {};
const follow = (names, args) => { for (const n of names.split(' ')) FOLLOWS[n] = args; };
follow('SUM AVERAGE AVERAGEA MIN MAX MINA MAXA MEDIAN MODE MODE.SNGL TRIMMEAN GEOMEAN HARMEAN IFERROR IFNA SORT UNIQUE FILTER TAKE DROP TRANSPOSE VSTACK HSTACK TOCOL TOROW', [0, 1, 2, 3, 4, 5, 6, 7, 8, 9]);
follow('ABS ROUND ROUNDUP ROUNDDOWN MROUND CEILING CEILING.MATH FLOOR FLOOR.MATH INT TRUNC EVEN ODD LARGE SMALL PERCENTILE PERCENTILE.INC PERCENTILE.EXC QUARTILE QUARTILE.INC QUARTILE.EXC STDEV STDEV.S STDEV.P STDEVP STDEVA STDEVPA SUMIFS AVERAGEIFS MAXIFS MINIFS SLN SYD DB DDB VDB', [0]);
follow('IF', [1, 2]); follow('SUMIF AVERAGEIF', [2, 0]); follow('SUBTOTAL NPV XNPV', [1]); follow('AGGREGATE PMT FV PV XLOOKUP', [2]); follow('IPMT PPMT ISPMT', [3]); follow('LOOKUP', [2, 1]);
follow('CHOOSE', [1, 2, 3, 4, 5, 6]); follow('IFS', [1, 3, 5, 7]); follow('SWITCH', [2, 4, 6]);
const RATES = new Set(['IRR', 'XIRR', 'MIRR', 'RATE', 'RRI', 'EFFECT', 'NOMINAL']);

function add(a, b, minus) {
  if (a.kind === 'date' && b.kind === 'date') return minus ? NONE : a;
  for (const kind of ['date', 'amount']) { if (a.kind === kind) return a; if (b.kind === kind && !(minus && kind === 'date')) return b; }
  // 1 - 折扣率 是百分比；一般的數字加百分比就不是
  return a.kind === 'percent' && b.kind !== 'plain' ? a : b.kind === 'percent' && a.kind !== 'plain' ? b : a.kind === 'fixed' && b.kind === 'fixed' ? FIXED : NONE;
}
function times(a, b) {
  if (a.kind === 'amount') return a;
  if (b.kind === 'amount') return b;
  const [x, y] = a.kind === 'percent' ? [a, b] : [b, a];
  return x.kind === 'percent' && (y.kind === 'percent' || y.kind === 'fixed') ? x : x.kind === 'fixed' && y.kind === 'fixed' ? FIXED : NONE;
}
function over(a, b) {
  if (a.kind === 'amount') return b.kind === 'amount' ? NONE : a;
  return a.kind === 'percent' && b.kind === 'fixed' ? a : a.kind === 'fixed' && b.kind === 'fixed' ? FIXED : NONE;
}

class Finder {
  constructor(sheet) { this.sheet = sheet; }
  target(ref) { return ref.sheet === null ? this.sheet : this.sheet.book.find(ref.sheet); }
  /** 範圍的格式看第一個有格式的格子；標題列通常沒有，往下找就會遇到。 */
  range(ref, col = null) {
    const s = this.target(ref);
    if (!s) return NONE;
    const c1 = col ?? ref.c1, c2 = col ?? Math.min(ref.c2, s.wide - 1), r2 = Math.min(ref.r2, s.lines.length - 1);
    for (let r = ref.r1, tries = 0; r <= r2 && tries < 500; r++) for (let c = c1; c <= c2 && tries < 500; c++, tries++) {
      const hit = known(s.styleAt(r, c).num);
      if (hit !== NONE && s.peek(r, c)?.raw !== null) return hit;
    }
    return NONE;
  }
  /** VLOOKUP、INDEX 要看取出來的是哪一欄。 */
  picked(table, column) {
    const n = column?.t === 'num' ? Math.trunc(column.v) : 0;
    return table?.t === 'range' ? this.range(table.ref, n >= 1 ? table.ref.c1 + n - 1 : null) : NONE;
  }
  of(node) {
    switch (node?.t) {
      case 'num': return FIXED;
      case 'pct': { const a = this.of(node.a); return a.kind === 'fixed' ? FIXED : NONE; }
      case 'cell': { const s = this.target(node.ref); return s ? known(s.styleAt(node.ref.r1, node.ref.c1).num) : NONE; }
      case 'range': return this.range(node.ref);
      case 'un': case 'group': case 'one': case 'spill': return this.of(node.a);
      case 'bin': return this.math(node);
      case 'call': return this.call(node);
      default: return NONE;
    }
  }
  math({ op, a, b }) {
    if (op === '+' || op === '-') return add(this.of(a), this.of(b), op === '-');
    return op === '*' ? times(this.of(a), this.of(b)) : op === '/' ? over(this.of(a), this.of(b)) : op === 'mod' ? this.of(a) : NONE;
  }
  call({ name, args }) {
    if (RATES.has(name)) return PERCENT;
    if (name === 'VLOOKUP') return this.picked(args[1], args[2]);
    if (name === 'INDEX') return this.picked(args[0], args[2]);
    if (name === 'SUMPRODUCT' || name === 'PRODUCT') return args.map((a) => this.of(a)).reduce(times);
    for (const i of FOLLOWS[name] || []) { const hit = args[i] ? this.of(args[i]) : NONE; if (hit !== NONE && hit !== FIXED) return hit; }
    return NONE;
  }
}

/** 算式該用的格式碼；看不出來就回空字串，照一般數字顯示。 */
export function inheritedFormat(sheet, code) {
  const { ast } = code;
  if (ast.t === 'pct' && ast.a.t === 'num') return Number.isInteger(ast.a.v) ? '0%' : '0.00%';
  return new Finder(sheet).of(ast).num;
}
