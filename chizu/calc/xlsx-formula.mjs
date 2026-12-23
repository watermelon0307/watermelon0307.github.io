// 我們的語法樹 → Excel 檔案裡的算式寫法。新函式要加前綴，不加的話 Excel 打開會顯示 #NAME?。
import { REGISTRY, typeAt } from './functions/registry.mjs';
import { isExcelUnit } from './functions/convert.mjs';
import { refText } from './parser.mjs';
import { MAX_COLS, MAX_ROWS, colName } from './refs.mjs';
import { numberToText } from './values.mjs';

/** 2010 年之後才加進 Excel 的函式。 */
const NEWER = new Set(('ACOT ACOTH AGGREGATE ARABIC BASE BETA.DIST BETA.INV BINOM.DIST BINOM.DIST.RANGE BINOM.INV BITAND BITLSHIFT BITOR BITRSHIFT BITXOR CEILING.MATH CEILING.PRECISE CHISQ.DIST CHISQ.DIST.RT CHISQ.INV CHISQ.INV.RT CHISQ.TEST COMBINA CONCAT CONFIDENCE.NORM CONFIDENCE.T COT COTH COVARIANCE.P COVARIANCE.S CSC CSCH DAYS DECIMAL ENCODEURL ERF.PRECISE ERFC.PRECISE EXPON.DIST F.DIST F.DIST.RT F.INV F.INV.RT F.TEST FLOOR.MATH FLOOR.PRECISE FORECAST.LINEAR FORMULATEXT GAMMA GAMMA.DIST GAMMA.INV GAMMALN.PRECISE GAUSS HYPGEOM.DIST IFNA IFS ISFORMULA ISOWEEKNUM LET LOGNORM.DIST LOGNORM.INV MAXIFS MINIFS MODE.MULT MODE.SNGL MUNIT NEGBINOM.DIST NORM.DIST NORM.INV NORM.S.DIST NORM.S.INV NUMBERVALUE PDURATION PERCENTILE.EXC PERCENTOF PERCENTILE.INC PERCENTRANK.EXC PERCENTRANK.INC PERMUTATIONA PHI POISSON.DIST QUARTILE.EXC QUARTILE.INC RANK.AVG RANK.EQ REGEXREPLACE REGEXTEST RRI SEC SECH SHEET SHEETS SKEW.P STDEV.P STDEV.S T.DIST T.DIST.2T T.DIST.RT T.INV T.INV.2T T.TEST TEXTAFTER TEXTBEFORE TEXTJOIN UNICHAR UNICODE VAR.P VAR.S WEIBULL.DIST XMATCH XOR Z.TEST '
  + 'BYCOL BYROW CHOOSECOLS CHOOSEROWS DROP EXPAND HSTACK LAMBDA MAKEARRAY MAP RANDARRAY REDUCE REGEXEXTRACT SCAN SEQUENCE SORTBY SWITCH TAKE TEXTSPLIT TOCOL TOROW UNIQUE VSTACK WRAPCOLS WRAPROWS XLOOKUP').split(' '));
const NEWEST = new Set(['FILTER', 'SORT']);
/** 名字不同、用法一樣的。 */
const RENAME = { REGEXMATCH: 'REGEXTEST', FLATTEN: 'TOCOL', LENGTH: 'LEN' };
/** Excel 沒有的函式；用到的格子匯出時改存目前的結果。 */
const OURS = new Set(['JOIN', 'SPLIT', 'CONTAINS', 'STARTSWITH', 'ENDSWITH', 'BIG5', 'PROGRESS', 'DATEADD', 'DATEBETWEEN', 'HOURS', 'MINUTES', 'STARTOF', 'ENDOF', 'AGE', 'EMPTY', 'QUARTER', 'ISDATE', 'COUNTUNIQUE']);
const SPILLING = new Set(['FILTER', 'SORT', 'SORTBY', 'UNIQUE', 'SEQUENCE', 'RANDARRAY', 'TRANSPOSE', 'TAKE', 'DROP', 'CHOOSECOLS', 'CHOOSEROWS', 'VSTACK', 'HSTACK', 'TOCOL', 'FLATTEN', 'TOROW', 'WRAPROWS', 'WRAPCOLS', 'EXPAND', 'MAP', 'SCAN', 'BYROW', 'BYCOL', 'MAKEARRAY', 'TEXTSPLIT', 'MMULT', 'MUNIT', 'MINVERSE', 'FREQUENCY', 'MODE.MULT', 'TREND', 'GROWTH', 'LINEST', 'LOGEST', 'ARRAYFORMULA']);

class Unsupported extends Error {}
const LEVEL = { '=': 1, '<>': 1, '<': 1, '>': 1, '<=': 1, '>=': 1, '&': 2, '+': 3, '-': 3, '*': 4, '/': 4, '^': 5 };

/** 編譯好的算式 → Excel 的寫法（不含等號）；有 Excel 沒有的函式回 null。knows(名稱) 說那張工作表有沒有一起匯出。 */
export function toExcelFormula(code, knows = () => true) {
  try { return write(code.ast, 0, { knows }); } catch (e) { if (e instanceof Unsupported) return null; throw e; }
}

function write(n, level, env) {
  const arg = (x) => write(x, 0, env), call = (name, args) => `${prefixed(name)}(${args.map(arg).join(',')})`;
  switch (n.t) {
    case 'num': return numberToText(n.v);
    case 'str': return literal(n.v);
    case 'bool': return n.v ? 'TRUE' : 'FALSE';
    case 'err': return n.v;
    case 'cell': case 'range': return place(n.ref, env);
    case 'group': return `(${arg(n.a)})`;
    case 'pct': return `${write(n.a, 6, env)}%`;
    case 'un': return paren(`${n.op}${write(n.a, 6, env)}`, level > 5);
    case 'not': return `NOT(${arg(n.a)})`;
    case 'one': return `_xlfn.SINGLE(${arg(n.a)})`;
    case 'spill': return `_xlfn.ANCHORARRAY(${place(n.a.ref, env)})`;
    case 'span': return `${arg(n.a)}:${arg(n.b)}`;
    case 'array': return `{${n.rows.map((r) => r.map(arg).join(',')).join(';')}}`;
    case 'name': return n.v;
    case 'var': return `_xlpm.${n.v}`;
    case 'let': return `_xlfn.LET(${n.params.map((p, i) => `_xlpm.${p},${arg(n.values[i])}`).join(',')},${arg(n.body)})`;
    case 'invoke': return `${arg(n.f)}(${n.args.map(arg).join(',')})`;
    case 'empty': return '';
    case 'bin': return binary(n, level, env);
    case 'call':
      if (n.name === 'LAMBDA') return `_xlfn.LAMBDA(${[...n.params.map((p) => `_xlpm.${p}`), arg(n.body)].join(',')})`;
      if (n.name === 'ARRAYFORMULA') return paren(arg(n.args[0]), level > 0);
      if (OURS.has(n.name) || !REGISTRY.has(n.name) || (n.name === 'CONVERT' && n.args.slice(1).some((x) => x.t === 'str' && !isExcelUnit(x.v)))) throw new Unsupported(n.name);
      return call(RENAME[n.name] || n.name, n.args);
    default: throw new Unsupported(n.t);
  }
}
const paren = (s, yes) => (yes ? `(${s})` : s);
const prefixed = (name) => (NEWEST.has(name) ? `_xlfn._xlws.${name}` : NEWER.has(name) ? `_xlfn.${name}` : name);
/** and、or、取餘數在 Excel 要改成函式；連加很長時用迴圈走左邊，不會爆堆疊。 */
function binary(n, level, env) {
  const spine = [];
  let left = n;
  while (left.t === 'bin') { spine.push(left); left = left.a; }
  let out = write(left, own(spine[spine.length - 1].op), env), at = 9;
  for (let i = spine.length - 1; i >= 0; i--) {
    const { op, b } = spine[i];
    if (op === 'and' || op === 'or') { out = `${op.toUpperCase()}(${out},${write(b, 0, env)})`; at = 9; continue; }
    if (op === 'mod') { out = `MOD(${out},${write(b, 0, env)})`; at = 9; continue; }
    out = paren(out, at < LEVEL[op]) + op + write(b, LEVEL[op] + 1, env);
    at = LEVEL[op];
  }
  return paren(out, at < level);
}
const own = (op) => LEVEL[op] || 0;
/** Excel 一段文字最多 255 個字，太長就切開用 & 接。 */
function literal(s) {
  const parts = [];
  for (let i = 0; i < s.length || !i; i += 250) parts.push(`"${s.slice(i, i + 250).replace(/"/g, '""')}"`);
  return parts.length > 1 ? `(${parts.join('&')})` : parts[0];
}
/** A2:A 這種一路到底的寫法，Excel 要寫出最後一列。 */
function place(ref, { knows }) {
  if (ref.sheet !== null && !knows(ref.sheet)) throw new Unsupported(ref.sheet);
  const text = refText(ref);
  if (ref.kind !== 'range') return text;
  if (ref.r2 === MAX_ROWS - 1) return text.replace(/:(\$?[A-Z]+)$/, `:$1${MAX_ROWS}`);
  return ref.c2 === MAX_COLS - 1 ? text.replace(/:(\$?)(\d+)$/, `:${colName(MAX_COLS - 1)}$1$2`) : text;
}

/** 會不會算出好幾格：這種要標成動態陣列，不然 Excel 會自己加上 @ 而只算一格。 */
function many(n) {
  switch (n.t) {
    case 'range': case 'spill': case 'array': case 'span': return true;
    case 'bin': return many(n.a) || many(n.b);
    case 'un': case 'pct': case 'not': case 'group': return many(n.a);
    case 'let': return many(n.body);
    case 'invoke': return true;
    case 'call': return SPILLING.has(n.name) || lifts(n);
    default: return false;
  }
}
function lifts(n) {
  const def = REGISTRY.get(n.name);
  return !!def && !def.lazy && n.args.some((a, i) => i < def.max && 'nisbdv'.includes(typeAt(def, i)) && many(a));
}
export const needsArray = (ast) => many(ast) || inside(ast);
function inside(n) {
  switch (n.t) {
    case 'bin': return many(n.a) || many(n.b) || inside(n.a) || inside(n.b);
    case 'un': case 'pct': case 'not': return many(n.a) || inside(n.a);
    case 'group': return inside(n.a);
    case 'let': case 'invoke': case 'spill': return true;
    case 'call': return SPILLING.has(n.name) || n.name === 'LAMBDA' || lifts(n) || n.args.some(inside);
    default: return false;
  }
}
