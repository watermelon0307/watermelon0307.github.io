// SUMIF 那一家：把條件（">=60"、"蘋果*"、"<>"）變成判斷函式，再彙總。
import { define } from './registry.mjs';
import { CalcError, DateValue, compareNumbers, compareText, isNumeric, readNumber } from '../values.mjs';
import { parseDate } from '../dates.mjs';
import { fail, likeDate, need, sum } from './shared.mjs';

const RE_CRITERION = /^(<=|>=|<>|=|<|>|≤|≥|≠)?([\s\S]*)$/;
const OPS = { '≤': '<=', '≥': '>=', '≠': '<>' };
const PASS = { '=': (c) => c === 0, '<>': (c) => c !== 0, '<': (c) => c < 0, '>': (c) => c > 0, '<=': (c) => c <= 0, '>=': (c) => c >= 0 };

export const hasWildcard = (s) => /[*?~]/.test(s);
/** 萬用字元：* 任意長度、? 一個字、~ 後面的符號照原樣。 */
export function wildcard(pattern, whole = true) {
  let re = '';
  for (let i = 0; i < pattern.length; i++) {
    const c = pattern[i];
    if (c === '~' && '*?~'.includes(pattern[i + 1] || ' ')) re += '\\' + pattern[++i];
    else if (c === '*') re += whole ? '[\\s\\S]*' : '[\\s\\S]*?';
    else if (c === '?') re += '[\\s\\S]';
    else re += c.replace(/[\\^$.|+()[\]{}/]/g, '\\$&');
  }
  return new RegExp(whole ? `^${re}$` : re, 'iu');
}

/** 條件 → (值) => 是否符合。空白條件當 0，跟 Excel 一樣。 */
export function criterion(c) {
  if (c instanceof CalcError) return (v) => v instanceof CalcError && v.code === c.code;
  if (c === null || c === undefined) return numberTest('=', 0);
  if (isNumeric(c)) return numberTest('=', +c);
  if (typeof c === 'boolean') return (v) => v === c;
  const m = RE_CRITERION.exec(String(c)), op = OPS[m[1]] || m[1] || '=', text = m[2];
  if (!text) {
    if (op === '<>') return (v) => v !== null && v !== undefined;
    if (!m[1]) return (v) => v === null || v === undefined || v === '';
    return op === '=' ? (v) => v === null || v === undefined : () => false;
  }
  const number = readNumber(text)?.n ?? parseDate(text)?.serial;
  if (number !== undefined) return numberTest(op, number, text);
  if (/^(true|false)$/i.test(text) && (op === '=' || op === '<>')) { const want = /^true$/i.test(text); return (v) => (v === want) === (op === '='); }
  if (/^#[A-Z/0!?]+$/i.test(text)) return (v) => (v instanceof CalcError && v.code === text.toUpperCase()) === (op !== '<>');
  return textTest(op, text);
}
function numberTest(op, n, text = null) {
  const pass = PASS[op];
  return (v) => {
    if (isNumeric(v)) return pass(compareNumbers(+v, n));
    if (op === '<>') return !(typeof v === 'string' && v === text);
    return op === '=' && typeof v === 'string' && text !== null && v.trim() === text;
  };
}
function textTest(op, text) {
  if (op === '=' || op === '<>') {
    const low = text.toLowerCase(), re = hasWildcard(text) ? wildcard(text) : null;
    const hit = re ? (v) => typeof v === 'string' && re.test(v) : (v) => typeof v === 'string' && v.toLowerCase() === low;
    return op === '=' ? hit : (v) => !hit(v);
  }
  return (v) => typeof v === 'string' && v !== '' && PASS[op](compareText(v, text));
}

/** 完全等於某個值的條件可以查表；整欄都在做 COUNTIF 時差很多。查不了就回 null。 */
function quickHits(ctx, grid, c) {
  if (!ctx.lookupIndex || grid.cols !== 1) return null;
  if (typeof c === 'number' || c instanceof DateValue) return ctx.lookupIndex(grid)?.all(+c) ?? null;
  if (typeof c !== 'string' || !c || /^[<>=≤≥≠]/.test(c) || hasWildcard(c) || readNumber(c) || /^(true|false|#)/i.test(c) || parseDate(c)) return null;
  return ctx.lookupIndex(grid)?.all(c) ?? null;
}

/** 符合所有條件的位置，一個一個交給 fn(列, 欄)。若只查筆數，單一精確條件可以直接讀索引長度。 */
function eachMatch(ctx, conditions, fn) {
  const [[first]] = conditions;
  need(conditions.every(([g]) => g.rows === first.rows && g.cols === first.cols), '每個條件範圍的大小要一樣。', '#VALUE!');
  const hits = quickHits(ctx, first, conditions[0][1]);
  if (!fn && hits && conditions.length === 1) return hits.length;
  const tests = conditions.map(([, c]) => criterion(c));
  let n = 0;
  const accept = fn ?? (() => { n++; });
  if (hits) {
    for (const r of hits) if (conditions.every(([g], i) => i === 0 || tests[i](g.at(r, 0)))) accept(r, 0);
    return n;
  }
  for (let r = 0; r < first.rows; r++) for (let c = 0; c < first.cols; c++) if (conditions.every(([g], i) => tests[i](g.at(r, c)))) accept(r, c);
  return n;
}
const pairUp = (list) => { const out = []; for (let i = 0; i < list.length; i += 2) out.push([list[i], list[i + 1]]); return out; };

/** 加總範圍跟條件範圍大小不同時，以左上角為準延伸成一樣大。 */
function sameShape(ctx, target, shape) {
  if (!target) return shape;
  if (target.rows === shape.rows && target.cols === shape.cols) return target;
  return target.ref ? ctx.area(target.ref.sheet, target.ref.r1, target.ref.c1, target.ref.r1 + shape.rows - 1, target.ref.c1 + shape.cols - 1) : target;
}
function gather(ctx, target, conditions) {
  const out = [];
  eachMatch(ctx, conditions, (r, c) => {
    const v = target.at(r, c);
    if (v instanceof CalcError) throw v;
    if (isNumeric(v)) out.push(v);
  });
  return out;
}
const strict = (target, conditions) => { need(target.rows === conditions[0][0].rows && target.cols === conditions[0][0].cols, '要計算的範圍和條件範圍大小要一樣。', '#VALUE!'); return target; };

const total = (list) => { const clocks = list.length && list.every((v) => v instanceof DateValue && v.kind !== 'date' && v.kind !== 'datetime'), s = sum(list.map(Number)); return clocks ? new DateValue(s, 'duration') : s; };
const average = (list) => { if (!list.length) fail('#DIV/0!', '沒有符合條件的數字，算不出平均。'); return likeDate(sum(list.map(Number)) / list.length, list[0]); };
const pickBy = (list, better) => list.reduce((a, b) => (a === null || better(+b, +a) ? b : a), null) ?? 0;
/** 整欄的範圍只拿到有資料的部分；條件符合空白時，後面沒拿到的空白格也要算。 */
const beyond = (conditions) => (conditions.every(([g, c]) => g.hiddenBlank && criterion(c)(null)) ? conditions[0][0].hiddenBlank : 0);
const counted = (ctx, conditions) => eachMatch(ctx, conditions) + beyond(conditions);

define('條件彙總', [
  ['SUMIF', '條件範圍, 條件, [加總範圍]', '符合條件的才加總', 'SUMIF({60,80,95}, ">=80")', '175', 'gvg?', (ctx, g, c, t) => total(gather(ctx, sameShape(ctx, t, g), [[g, c]])), { ctx: true, errs: true }],
  ['SUMIFS', '加總範圍, 條件範圍1, 條件1, …', '同時符合好幾個條件才加總', 'SUMIFS({10,20,30}, {1,2,3}, ">1", {1,2,3}, "<3")', '20', 'g(gv)+', (ctx, t, ...c) => { const list = pairUp(c); return total(gather(ctx, strict(t, list), list)); }, { ctx: true, errs: true }],
  ['COUNTIF', '範圍, 條件', '符合條件的有幾格；條件可以用 * 和 ? 代替任意字', 'COUNTIF({"蘋果","香蕉","蘋果派"}, "蘋果*")', '2', 'gv', (ctx, g, c) => counted(ctx, [[g, c]]), { ctx: true, errs: true }],
  ['COUNTIFS', '範圍1, 條件1, [範圍2, 條件2], …', '同時符合好幾個條件的有幾格', 'COUNTIFS({1,2,3}, ">1", {5,6,7}, "<7")', '1', '(gv)+', (ctx, ...c) => counted(ctx, pairUp(c)), { ctx: true, errs: true }],
  ['AVERAGEIF', '條件範圍, 條件, [平均範圍]', '符合條件的才平均', 'AVERAGEIF({60,80,100}, ">=80")', '90', 'gvg?', (ctx, g, c, t) => average(gather(ctx, sameShape(ctx, t, g), [[g, c]])), { ctx: true, errs: true }],
  ['AVERAGEIFS', '平均範圍, 條件範圍1, 條件1, …', '同時符合好幾個條件才平均', 'AVERAGEIFS({10,20,30}, {1,2,3}, ">1")', '25', 'g(gv)+', (ctx, t, ...c) => { const list = pairUp(c); return average(gather(ctx, strict(t, list), list)); }, { ctx: true, errs: true }],
  ['MAXIFS', '範圍, 條件範圍1, 條件1, …', '符合條件裡最大的', 'MAXIFS({10,20,30}, {1,2,3}, "<3")', '20', 'g(gv)+', (ctx, t, ...c) => { const list = pairUp(c); return pickBy(gather(ctx, strict(t, list), list), (a, b) => a > b); }, { ctx: true, errs: true }],
  ['MINIFS', '範圍, 條件範圍1, 條件1, …', '符合條件裡最小的', 'MINIFS({10,20,30}, {1,2,3}, ">1")', '20', 'g(gv)+', (ctx, t, ...c) => { const list = pairUp(c); return pickBy(gather(ctx, strict(t, list), list), (a, b) => a < b); }, { ctx: true, errs: true }]
]);
