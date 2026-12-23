// 公式語言：三種用法、優先順序、日期、錯誤訊息、相依、安全。
import test from 'node:test';
import assert from 'node:assert/strict';
import { CalcError, DateValue, FormulaError, Grid, calculate, compile, evaluate, getPath, offsetRef, pathFrom, retarget, rewriteRefs, toPlain } from '../../chizu/calc/formula.mjs';
import { canonical } from '../../chizu/calc/lexer.mjs';

const NOW = '2026-12-24T15:00:00+08:00';
const cells = { A1: 10, A2: 20, A3: 30, B1: '蘋果', B2: '', B3: null, C1: true, D1: '2026-12-24', D2: '2026-12-31' };
const sheetScope = {
  now: NOW,
  cell: (ref) => ({ ...cells, "'工作表 2'!B3": 7 }[ref] ?? null),
  range: (ref) => (ref === 'A1:A3' ? [[10], [20], [30]] : ref === 'A1:B2' ? [[10, '蘋果'], [20, '']] : ref === 'A:A' ? [[10], [20], [30]] : [[null]])
};
const value = (src, mode = 'sheet', scope = sheetScope) => toPlain(evaluate(compile(src, { mode }), scope));
const same = (list, mode, scope) => { for (const [src, want] of list) assert.deepEqual(value(src, mode, scope), want, src); };
const problem = (src, mode = 'sheet') => { try { compile(src, { mode }); } catch (e) { assert.ok(e instanceof FormulaError, `${src}：${e.stack}`); return e; } return assert.fail(`${src} 應該要有語法錯誤`); };

test('運算子與優先順序（跟 Excel 一樣）', () => {
  same([
    ['=1+2*3', 7], ['(1+2)*3', 9], ['-2^2', 4], ['2^3^2', 64], ['2^-1', 0.5], ['10%', 0.1], ['200*15%', 30], ['50%%', 0.005], ['10 % 3', 1], ['7%*2', 0.14], ['"a"&1+2', 'a3'],
    ['1+1=2', true], ['"A"="a"', true], ['2<>3', true], ['3>=3', true], ['"b">"a"', true], ['1<"a"', true], ['TRUE and 1=2', false], ['not 1=2', true], ['1=2 or 2=2 and not FALSE', true], ['0.1+0.2=0.3', true], ['1-0.9-0.1', 0], ['"3"*2', 6], ['"5%"+1', 1.05], ['--"4"', 4], ['1.1+2.2', 3.3]
  ]);
});

test('儲存格、範圍、跨工作表、全形符號', () => {
  same([['=SUM(A1:A3)*2', 120], ["='工作表 2'!B3+1", 8], ['=$A$1+A$2', 30], ['=SUM(A:A)', 60], ['=sum(a1:a3)', 60], ['＝ＳＵＭ（Ａ１：Ａ３）×２', 120], ['=IF(A1≥10，「夠」，"不夠")', '夠'], ['=B1&"派"', '蘋果派'], ['=SUM({1,2;3,4})', 10], ['=D2-D1', 7], ['=D1+1', '2026-12-25']]);
  assert.equal(canonical('＝ＳＵＭ（Ａ１：Ａ３）×２&「好，嗎」'), '=SUM(A1:A3)*2&"好，嗎"');
  assert.deepEqual([value('=A1:A3*2'), value('={1,2;3,4}*2')], [[20, 40, 60], [[2, 4], [6, 8]]]);
});

test('欄位公式：{欄位}、prop()、清單、判斷比較寬鬆', () => {
  const row = { 單價: 120, 數量: 3, 狀態: '完成', 標籤: ['急', '家'], 截止: '2026-12-24T18:00:00+08:00', 備註: null, 打勾: true, 'a}b': 1 };
  const scope = { now: NOW, field: (n) => row[n] };
  same([['{單價}*{數量}', 360], ['prop("單價") * prop("數量")', 360], ['if({狀態}="完成","✓","")', '✓'], ['{狀態} = "完成" and {數量} > 2', true], ['length({標籤})', 2], ['contains({標籤}, "急")', true], ['join({標籤}, "、")', '急、家'],
    ['{備註} = ""', true], ['empty({備註})', true], ['if({打勾}, "是", "否")', '是'], ['datebetween({截止}, now, "hours")', 3], ['{單價} & " 元"', '120 元'], ['average({單價}, {備註})', 120], ['[1,2,3]', [1, 2, 3]], ['join("、", {標籤})', '急、家'], ['｛單價｝＋１', 121]], 'field', scope);
  const missing = evaluate(compile('{不存在}', { mode: 'field' }), scope);
  assert.ok(missing instanceof CalcError);
  assert.match(missing.message, /沒有叫「不存在」的欄位/);
  assert.match(problem('單價*2', 'field').message, /\{單價\}/);
});

test('自動化運算式：路徑、索引、函式、now', () => {
  const data = { tasks: { pending: [{ title: '買米', n: 2 }, { title: '繳費', n: 5 }] }, trigger: { title: '洗碗' }, event: { startAt: '2026-12-27T09:00:00+08:00' }, steps: { '步驟 1': { output: 8 } } };
  const scope = { now: NOW, path: pathFrom(data) };
  same([['tasks.pending.length', 2], ['trigger.title & " 完成了"', '洗碗 完成了'], ['days(event.startAt, now)', 3], ['tasks.pending[0].title', '買米'], ['tasks.pending.1.title', '繳費'], ['tasks.pending.last.n + 1', 6], ['steps["步驟 1"].output * 2', 16], ['sum(tasks.pending.n)', 7],
    ['tasks.none.title', null], ['empty(tasks.none)', true], ["trigger.title = '洗碗'", true], ['tasks.pending.length > 1 && !empty(trigger.title)', true], ['STDEV.S(tasks.pending.n) > 2', true], ['join(tasks.pending.title, "、")', '買米、繳費'], ['let(x, tasks.pending.length, x * 10)', 20], ['filter(tasks.pending.title, tasks.pending.n > 3)', '繳費'],
    ['map(tasks.pending, lambda(t, t.title & t.n))', ['買米2', '繳費5']]], 'expr', scope);
  // 只看得到資料自己的欄位，也拿不到函式
  same([['trigger.constructor', null], ['trigger.__proto__', null], ['constructor', null], ['tasks.pending.map', []], ['trigger.title.length', 2]], 'expr', scope);
  assert.equal(getPath({ a: { b: [1, 2] } }, 'a.b[-1]'), 2);
  assert.equal(getPath(Object.create({ secret: 1 }), 'secret'), undefined);
});

test('自訂函式、LET、LAMBDA', () => {
  const scope = { ...sheetScope, functions: { 加稅: (n) => n * 1.05, 名單: () => ['甲', '乙'] } };
  same([['加稅(100)', 105], ['COUNTA(名單())', 2], ['LET(x, 5, y, x*2, x+y)', 15], ['LAMBDA(a, b, a*b)(3,4)', 12], ['SUM(MAP({1,2,3}, LAMBDA(x, x^2)))', 14], ['REDUCE(0, {1,2,3}, LAMBDA(a, x, a+x))', 6]], 'sheet', scope);
  assert.equal(evaluate(compile('加稅(1/0)'), scope).code, '#DIV/0!');
});

test('日期與時刻：加減、時差、比較', () => {
  same([['DATE(2026,12,24)+7', '2026-12-31'], ['"2026-12-24"-"2026-12-20"', 4], ['TIME(9,30,0)+TIME(1,45,0)', '11:15'], ['NOW()', '2026-12-24T15:00:00+08:00'], ['TODAY()', '2026-12-24'], ['TODAY()+0.5', '2026-12-24T12:00:00'], ['DATE(2026,12,24)>DATE(2026,12,1)', true], ['TEXT("2026-12-24","m月d日 aaa")', '12月24日 週四'], ['HOUR("2026-12-24T01:00:00Z")', 9]]);
  const gap = evaluate(compile('a - b', { mode: 'expr' }), { now: NOW, path: (p) => ({ a: '2026-12-24T09:00:00+09:00', b: '2026-12-24T07:00:00+08:00' }[p]) });
  assert.equal(gap * 24, 1); // 東京 9 點其實是台北 8 點
});

test('算出來的錯誤：代碼與白話說明，外面接得住', () => {
  for (const [src, code] of [['1/0', '#DIV/0!'], ['"a"+1', '#VALUE!'], ['SQRT(-1)', '#NUM!'], ['NA()', '#N/A'], ['沒有這個', '#NAME?'], ['=#REF!+1', '#REF!'], ['沒這函式(1)', '#NAME?'], ['VLOOKUP("x",A1:B2,2,FALSE)', '#N/A'], ['1E300*1E300', '#NUM!'], ['CHOOSE(9,1)', '#VALUE!'], ['A1:A3+{1;2}', null]]) {
    const v = evaluate(compile(src), sheetScope);
    if (code === null) { assert.equal(v.at(2, 0).code, '#N/A'); continue; }
    assert.equal(v.code, code, src);
    assert.ok(v.message.length > 6 && !v.message.includes('undefined'), `${src}：${v.message}`);
  }
  same([['IFERROR(1/0, "壞")', '壞'], ['IFNA(NA(), 9)', 9], ['ISERROR(A1/0)', true], ['ERROR.TYPE(1/0)', 2], ['IF(FALSE, 1/0, 5)', 5]]);
  assert.match(evaluate(compile('VLOKUP(1,A1:A3,1)'), sheetScope).message, /VLOOKUP/);
  assert.deepEqual(calculate('1/0', sheetScope).error.code, '#DIV/0!');
});

test('語法錯誤：指出位置，並說怎麼改', () => {
  const list = [
    ['=SUM(A1:A3', 'sheet', 4, /左括號沒有關起來。在最後面補上右括號/], ['=1+', 'sheet', 2, /「\+」後面少了東西/], ['=1,234+5', 'sheet', 2, /千分位逗號。直接寫 1234/], ['="abc', 'sheet', 1, /少了結尾的引號/], ["='abc'", 'sheet', 1, /改成 "abc"/], ['=A1 B1', 'sheet', 4, /中間少了運算符號/], ['=1+*2', 'sheet', 3, /連在一起/],
    ['=(1+2))', 'sheet', 6, /多了一個右括號/], ['=()', 'sheet', 1, /括號裡面是空的/], ['=IF()', 'sheet', 1, /IF 至少要 2 個參數/], ['=ABS(1,2)', 'sheet', 1, /ABS 最多 1 個參數/], ['=5元', 'sheet', 2, /5 & "元"/], ['=A1>1?2:3', 'sheet', 5, /IF\(條件/], ['=2**3', 'sheet', 2, /次方請用 \^/], ['', 'sheet', 0, /算式是空的/], ['=', 'sheet', 1, /算式是空的/], ['=工作表2!', 'sheet', 1, /後面要接儲存格/], ['={1,2;3}', 'sheet', 1, /個數不一樣/], ['=1￥2', 'sheet', 2, /看不懂/],
    ['{單價', 'field', 0, /少了右大括號/], ['{}', 'field', 0, /大括號裡面是空的/], ['prop(單價)', 'field', 5, /要直接寫欄位名稱/], ['tasks.', 'expr', 5, /少了名稱/], ['a ? b : c', 'expr', 2, /IF\(/], ['=LET(A1,1,A1)', 'sheet', 5, /不能當名稱/]
  ];
  for (const [src, mode, pos, re] of list) {
    const e = problem(src, mode);
    assert.equal(e.pos, pos, `${src} 的位置：${e.message}`);
    assert.match(e.message, re, src);
    assert.ok(e.end > e.pos && !/undefined|\bnull\b/.test(e.message), src);
  }
  assert.throws(() => compile('('.repeat(300) + '1'), FormulaError);
  assert.throws(() => compile('1'.padEnd(20000, '+1')), /太長/);
});

test('相依：用到哪些格子、範圍、欄位、路徑', () => {
  assert.deepEqual(compile("=A1+SUM(B1:B3)+$A$1+'工作表 2'!C3+SUM(D:D)").deps, { cells: ['A1', "'工作表 2'!C3"], ranges: ['B1:B3', 'D:D'], fields: [], paths: [] });
  assert.deepEqual(compile('{單價}*prop("數量")+{單價}', { mode: 'field' }).deps.fields, ['單價', '數量']);
  assert.deepEqual(compile('tasks.pending.length + days(event.startAt, now) + steps["步驟 1"].n', { mode: 'expr' }).deps.paths, ['tasks.pending.length', 'event.startAt', 'steps["步驟 1"].n']);
  assert.deepEqual([compile('=NOW()').volatile, compile('=OFFSET(A1,1,0)').dynamic, compile('=A1').volatile], [true, true, false]);
  assert.match(compile('=SUMM(A1)').warnings[0].message, /SUM/);
});

test('改寫參照：插入刪除、相對複製，其他字不動', () => {
  const f = compile('= sum( A1:A3 ) + $B$2 & "A1"');
  assert.equal(rewriteRefs(f, (r) => offsetRef(r, 1, 1)), '= sum( B2:B4 ) + $B$2 & "A1"');
  assert.equal(rewriteRefs(compile('=A1+1'), (r) => offsetRef(r, -1, 0)), '=#REF!+1');
  assert.equal(rewriteRefs(compile('=SUM(A$2:A3)'), (r) => offsetRef(r, -2, 0)), '=SUM(A1:A$2)');
  const g = retarget(compile('=A5*2+B1'), (r) => (r.r1 === 4 ? { ...r, r1: 5, r2: 5 } : r));
  assert.deepEqual([g.src, g.refs.map((r) => [r.from, r.to])], ['=A6*2+B1', [[1, 3], [6, 8]]]);
});

test('很長、很深、很大的算式也不會當掉', () => {
  assert.equal(value('=' + Array.from({ length: 5000 }, () => '1').join('+')), 5000);
  assert.equal(value('='.padEnd(60, '-') + '1'), 1 * (-1) ** 59);
  assert.equal(evaluate(compile('SEQUENCE(5000,5000)')).code, '#NUM!');
  assert.equal(evaluate(compile('REPT("a",99999999)')).code, '#VALUE!');
  assert.ok(evaluate(compile('REDUCE(0,SEQUENCE(20000),LAMBDA(a,x,a+x))')) === 200010000);
  assert.ok(new Grid([[1]]).at(0, 0) === 1 && new DateValue(46380, 'date').toISO() === '2026-12-24');
});
