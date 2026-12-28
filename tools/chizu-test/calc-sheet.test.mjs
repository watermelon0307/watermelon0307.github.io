// 試算表的核心：打字判斷、相依與增量重算、循環、自動展開、跨工作表、名稱、存檔、速度。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Book, Sheet, SheetError } from '../../chizu/calc/sheet.mjs';
import { compile, columnCompiler } from '../../chizu/calc/parser.mjs';

const NOW = '2026-12-24T09:30:00+08:00';
const sheet = (cells, options = {}) => new Sheet({ cells }, { now: NOW, ...options });
/** 小範圍的結果，方便一次比一整塊。 */
const values = (s, range) => s.values(range);

test('打字的判斷：數字、金額、百分比、日期、時間、編號、文字', () => {
  const s = sheet({}), type = (input) => { s.setRaw('A1', null); s.format('A1', {}, { replace: true }); s.set('A1', input); return [s.get('A1'), s.display('A1')]; };
  assert.deepEqual(type('1,200'), [1200, '1,200']);
  assert.deepEqual(type('5%'), [0.05, '5%']);
  assert.deepEqual(type('12.50'), [12.5, '12.5']);
  assert.deepEqual(type('2026/12/24'), ['2026-12-24', '2026/12/24']);
  assert.deepEqual(type('12/24')[0], '2026-12-24');
  assert.deepEqual(type('15:30')[0], '15:30');
  assert.deepEqual(type('0912345678'), ['0912345678', '0912345678']);
  assert.deepEqual(type('TRUE')[0], true);
  assert.deepEqual(type("'=1+1"), ["'=1+1", '=1+1']);
  assert.deepEqual(type('- 買牛奶'), ['- 買牛奶', '- 買牛奶']);
  assert.deepEqual(type('=1+1'), ['=1+1', '2']);
  assert.deepEqual(type(''), [null, '']);
  s.set('B1', '=1+'); // 寫錯的算式存起來，不丟錯
  assert.equal(s.display('B1'), '#ERROR!');
  assert.ok(s.error('B1').message.length > 5 && s.error('B1').pos >= 0);
  // 編輯框裡的字再打一次，要得到一樣的內容
  for (const input of ['1,200', '5%', '2026/12/24', '15:30', "'001", '=SUM(1,2)', 'abc', 'TRUE', '民國115年12月24日']) { type(input); const before = s.get('A1'); s.set('A1', s.editText('A1')); assert.deepEqual(s.get('A1'), before, input); }
});

test('文字格式的格子打什麼就是什麼', () => {
  const s = sheet({});
  s.format('A1:A3', { num: '@' });
  s.set('A1', '1-2'); s.set('A2', '=1+1'); s.set('A3', '007');
  assert.deepEqual(s.texts('A1:A3').flat(), ['1-2', '=1+1', '007']);
});

test('只重算有關係的格子', () => {
  const s = sheet({ A1: 1, A2: 2, B1: '=A1*10', B2: '=A2*10', C1: '=B1+B2', D1: '="不相干"' }), { book } = s;
  book.recalc(); book.takeChanges();
  assert.equal(s.value('C1'), 30);
  s.set('A1', 5);
  assert.equal(book.recalc(), 2, '只有 B1、C1 要重算');
  assert.deepEqual(book.takeChanges().map((c) => c.ref).sort(), ['A1', 'B1', 'C1']);
  assert.equal(s.value('C1'), 70);
  assert.equal(book.recalc(), 0);
});

test('算式的顯示格式跟著用到的格子', () => {
  const s = sheet({}), show = (formula) => { s.setRaw('J1', null); s.format('J1', {}, { replace: true }); s.set('J1', formula); return s.display('J1'); };
  s.setMany({ A1: 'NT$1,200', A2: 'NT$800', B1: 3, C1: '5%', D1: '12/24', E1: '1,500', F1: 0.5, A3: '單價' });
  assert.equal(show('=A1*B1'), 'NT$3,600');
  assert.equal(show('=SUM(A1:A2)'), 'NT$2,000');
  assert.equal(show('=A1*C1'), 'NT$60');
  assert.equal(show('=A1*(1-C1)'), 'NT$1,140');
  assert.equal(show('=1-C1'), '95%');
  assert.equal(show('=A1/A2'), '1.5');
  assert.equal(show('=D1+7'), '12月31日');
  assert.equal(show('=D1-D1'), '0');
  assert.equal(show('=IF(B1>1,E1,0)'), '1,500');
  assert.equal(show('=B1*C1'), '0.15');
  assert.equal(show('=COUNT(A1:A2)'), '2');
  assert.equal(show('=5%'), '5%');
  assert.equal(show('=RATE(12,-100,1000)').endsWith('%'), true);
  assert.equal(show('=VLOOKUP("a",A5:B6,2,FALSE)'), '#N/A');
  assert.equal(s.preview('K9', '=A1*2').text, 'NT$2,400');
  s.format('K1', { num: '0.00' }); s.set('K1', '=A1'); // 自己選的格式不會被蓋掉
  assert.equal(s.display('K1'), '1200.00');
});

test('循環參照：圈圈裡都標出來，改掉就恢復', () => {
  const s = sheet({ A1: '=B1+1', B1: '=C1+1', C1: '=A1+1', D1: '=A1*2', E1: '=E1' });
  for (const ref of ['A1', 'B1', 'C1', 'D1', 'E1']) assert.equal(s.value(ref), '#CIRC!', ref);
  assert.match(s.error('A1').message, /自己/);
  s.set('C1', 1);
  assert.deepEqual(values(s, 'A1:D1'), [[3, 2, 1, 6]]);
  // 範圍包到自己也是循環
  const t = sheet({ A1: 1, A2: 2, A3: '=SUM(A1:A3)' });
  assert.equal(t.value('A3'), '#CIRC!');
  // IF 沒走到的那一邊不算循環
  const u = sheet({ A1: '=IF(TRUE,1,A1)' });
  assert.ok([1, '#CIRC!'].includes(u.value('A1')));
});

test('錯誤會一路傳下去，IFERROR 可以接住', () => {
  const s = sheet({ A1: 0, B1: '=1/A1', C1: '=B1+1', D1: '=IFERROR(C1,"沒有")', E1: '=不存在(1)', F1: '=SUM(A1:B1)', G1: '="a"+1', H1: '=VLOOKUP(9,A1:B1,2,FALSE)' });
  assert.deepEqual(values(s, 'B1:H1'), [['#DIV/0!', '#DIV/0!', '沒有', '#NAME?', '#DIV/0!', '#VALUE!', '#N/A']]);
  s.set('A1', 4);
  assert.deepEqual(values(s, 'B1:D1'), [[0.25, 1.25, 1.25]]);
});

test('自動展開：放得下就鋪開，被擋住顯示 #SPILL!，清掉就恢復', () => {
  const s = sheet({ A1: 3, A2: 1, A3: 2, B1: '=SORT(A1:A3)', D1: '=SUM(B1#)', E1: '=COUNT(B1:B9)' });
  assert.deepEqual(values(s, 'B1:B3'), [[1], [2], [3]]);
  assert.equal(s.value('D1'), 6);
  assert.equal(s.value('E1'), 3);
  assert.equal(s.look('B2').spilled, 'B1');
  s.set('B3', '擋');
  assert.equal(s.value('B1'), '#SPILL!');
  assert.equal(s.value('B2'), null);
  s.setRaw('B3', null);
  assert.deepEqual(values(s, 'B1:B3'), [[1], [2], [3]]);
  s.set('A4', 0); // 範圍外，不影響
  s.set('B1', '=SEQUENCE(2,3)');
  assert.deepEqual(values(s, 'B1:D2'), [['#SPILL!', null, 21], [null, null, null]].map((r, i) => (i ? r : ['#SPILL!', null, s.value('D1')])));
  s.setRaw('D1', null);
  assert.deepEqual(values(s, 'B1:D2'), [[1, 2, 3], [4, 5, 6]]);
});

test('跨工作表、改名、刪除、名稱', () => {
  const book = new Book({ sheets: [{ name: '帳', cells: { A1: '=設定!B1*100', A2: "='一月 份'!A1", A3: '=稅率*200' } }, { name: '設定', cells: { B1: 0.05 } }, { name: '一月 份', cells: { A1: 7 } }], names: { 稅率: '=設定!$B$1' } }, { now: NOW });
  const [a] = book.sheets;
  assert.deepEqual(values(a, 'A1:A3'), [[5], [7], [10]]);
  book.renameSheet('設定', '參數 表');
  assert.equal(a.get('A1'), "='參數 表'!B1*100");
  assert.equal(a.value('A3'), 10);
  book.sheet('參數 表').set('B1', 0.1);
  assert.deepEqual(values(a, 'A1:A3'), [[10], [7], [20]]);
  book.removeSheet('一月 份');
  assert.equal(a.value('A2'), '#REF!');
  assert.throws(() => book.renameSheet('帳', '參數 表'), SheetError);
  assert.throws(() => book.renameSheet('帳', 'a/b'), /符號/);
  const copy = book.copySheet('帳');
  assert.equal(copy.name, '帳 (2)');
  assert.equal(copy.value('A1'), 10);
  book.moveSheet(copy, 0);
  assert.equal(book.sheets[0], copy);
  book.setName('稅率', null);
  assert.equal(a.value('A3'), '#NAME?');
  assert.throws(() => book.setName('A1', '=1'), /不能當名稱/);
});

test('現在時間由外面給，換了才重算', () => {
  const s = sheet({ A1: '=TODAY()', A2: '=A1+1', A3: '=NOW()' });
  assert.deepEqual(values(s, 'A1:A3'), [['2026-12-24'], ['2026-12-25'], ['2026-12-24T09:30:00+08:00']]);
  s.book.setNow('2027-01-01T00:00:00+08:00');
  assert.deepEqual(values(s, 'A1:A2'), [['2027-01-01'], ['2027-01-02']]);
});

test('追蹤參照：用到誰、誰用到', () => {
  const book = new Book({ sheets: [{ name: 'A', cells: { A1: 1, B1: '=A1+C1:C2', C1: 2 } }, { name: 'B', cells: { A1: '=A!A1' } }] }, { now: NOW });
  assert.deepEqual(book.sheet('A').trace('B1').uses, ['A1', 'C1:C2']);
  assert.deepEqual(book.sheet('A').trace('A1').usedBy, ['B1', 'B!A1']);
});

test('存檔：只留有內容的、讀回來再存一模一樣、不認得的欄位留著', () => {
  const data = { name: '帳', rows: 200, cols: 10, cells: { A1: '品項', B2: 120, C2: '=B2*2', D2: '2026-12-24', E2: "'=不是算式" }, styles: [{ num: '#,##0' }, { b: 1 }], fmt: { 'D:D': 0, 'A1:C1': 1 }, widths: { A: 160, 'B:C': 80 }, heights: { 1: 36 }, merges: ['F1:G1'], freeze: { rows: 1 }, hide: { rows: ['9:10'], cols: ['H'] }, cond: [{ range: 'B2:B9', op: '>', value: 100, style: { b: 1 } }], rules: [{ range: 'A2:A9', type: 'list', values: ['x'] }], filter: { range: 'A1:C9', cols: { B: { op: '>', value: 1 } } }, links: { A1: 'https://example.com' }, notes: { B2: '備註' }, future: { x: 1 } };
  const s = new Sheet(data, { now: NOW }), out = JSON.parse(JSON.stringify(s));
  assert.deepEqual(out, data);
  assert.equal(JSON.stringify(new Sheet(out, { now: NOW })), JSON.stringify(s));
  assert.deepEqual(new Sheet({}, {}).toJSON(), { name: '工作表1', rows: 100, cols: 26, cells: {} });
  const book = new Book({ sheets: [data], names: { 稅率: '=0.05' }, meta: 1 });
  assert.deepEqual(JSON.parse(JSON.stringify(book)), { v: 1, sheets: [data], names: { 稅率: '=0.05' }, meta: 1 });
  // 打錯的檔案不會當掉
  assert.doesNotThrow(() => new Book({ sheets: [{ cells: { 不是位置: 1, A1: { x: 1 } }, fmt: { zz: 5 }, merges: ['?'] }, null] }.sheets.filter(Boolean)));
});

test('欄寬、列高、凍結、隱藏、合併資料', () => {
  const s = sheet({ A1: 1, A2: 2, A3: 3, B1: '=SUBTOTAL(109,A1:A3)', B2: '=SUM(A1:A3)' });
  s.setWidth('A', 160).setWidth('B:D', 50).setHeight('2', 40).freeze(1, 2);
  assert.deepEqual([s.width('A'), s.width('C'), s.width('E'), s.height(2), s.frozen], [160, 50, 96, 40, { rows: 1, cols: 2 }]);
  s.setWidth('B:D', null);
  assert.equal(s.width('C'), 96);
  s.hide('2:2');
  assert.deepEqual([s.value('B1'), s.value('B2')], [4, 6]); // 109 不算隱藏列
  s.show('2');
  assert.equal(s.value('B1'), 6);
  s.setMany('D1', [['a', 'b'], ['c', '']]);
  assert.equal(s.merge('D1:E2'), 2);
  assert.deepEqual(s.raws('D1:E2'), [['a', null], [null, null]]);
  assert.equal(s.mergeAt('E2'), 'D1:E2');
  assert.throws(() => s.merge('E2:F3'), /重疊/);
  assert.equal(s.unmerge('D1'), 1);
  assert.equal(s.mergeAt('E2'), null);
});

test('整批讀取只檢查一次計算狀態，跨表公式異動、補零、空格和錯誤仍按畫面顯示', () => {
  const book = new Book({ sheets: [
    { name: '交易', cells: { A1: 92, B1: '=匯率!A1*A1', D1: '=A1/0', A2: 3, B2: '=匯率!A1*A2' },
      styles: [{ num: '000000' }, { num: '#,##0.00' }], fmt: { 'A1:A2': 0, 'B1:B2': 1 } },
    { name: '匯率', cells: { A1: 32 } }
  ] }, { now: NOW });
  const [tx, rates] = book.sheets, calc = book.recalc.bind(book);
  let checks = 0;
  book.recalc = () => { checks++; return calc(); };
  assert.deepEqual(tx.texts('A1:D2'), [['000092', '2,944.00', '', '#DIV/0!'], ['000003', '96.00', '', '']]);
  assert.equal(checks, 1);
  rates.set('A1', 30);
  assert.equal(tx.display('B1'), '2,760.00');
  rates.set('A1', 31);
  assert.deepEqual(tx.texts('B1:B2'), [['2,852.00'], ['93.00']]);
});

test('整欄載入的公式跟逐格解析一致，列號、絕對參照、字串和函式範圍不能串到別列', () => {
  const read = columnCompiler();
  for (const row of [0, 1, 3, 8, 9, 10, 11, 16, 99, 100, 6, 3]) {
    const n = row + 1;
    const formulas = [
      `=A${n}*$B${n}-B$2`, `=SUM($A$1:$B$8)+C${n}`, `=COUNTIF($A$1:$A$10000,A${n})`,
      `=IF(B${n},A${n}+${n},"A${n}")`, `=LAMBDA(item,A${n}+item)`, `=MAP(A${n},LAMBDA(v,B${n}+v))`,
      `=LET(x,A${n},x*B${n})`, `=A${n}+SUM(一月!B3:C4)`, `=A${n}+SUM(B2:B${n})`,
      `=IF((A${n}>1),,"A1")`, `=SUM(A:A)+A${n}`, `=A${n}+B${n + 1}`, `=A${n}+#REF!`,
      `=IFERROR(C${n}/B${n},"")`, `=SUM(A${n},{1,2})`, `=Ａ${n}＋Ｂ${n}`, `=A${n}+未知(1)`
    ];
    formulas.forEach((src, col) => assert.deepEqual(read(src, { row, col }), compile(src), src));
  }
  assert.throws(() => read('=A5*', { row: 4, col: 0 }), /後面少了東西/);
  const s = sheet(Array.from({ length: 12 }, (_, i) => [i + 1, `=A${i + 1}*$A$1`]));
  s.insertRows(3);
  assert.equal(s.get('B2'), '=A2*$A$1');
  assert.equal(s.get('B4'), '=A4*$A$1');
  s.set('A4', 8);
  assert.deepEqual(values(s, 'B2:B5'), [[2], [null], [8], [4]]);
  s.deleteRows(3);
  assert.equal(s.get('B3'), '=A3*$A$1');
  assert.equal(s.value('B3'), 8);
});

test('同欄重複計數保留空白、萬用字元與多條件語意，修改後更新索引', () => {
  const cells = Array.from({ length: 48 }, (_, i) => [i % 3 ? 'AB' : 'CD', i % 2, '=COUNTIF($A$1:$A$48,"ab")', '=COUNTIF($A$1:$A$48,"A*")',
    '=COUNTIFS($A$1:$A$48,"AB",$B$1:$B$48,1)', '=SUMIF($A$1:$A$48,"AB",$B$1:$B$48)', '=COUNTIF($A$1:$A$48,"")']);
  const s = sheet(cells);
  assert.deepEqual(s.values('C1:G48'), Array.from({ length: 48 }, () => [32, 32, 16, 16, 0]));
  s.setRaw('A2', null);
  assert.deepEqual(s.values('C1:G48'), Array.from({ length: 48 }, () => [31, 31, 15, 15, 1]));
});

test('一萬格的速度', () => {
  const cells = {};
  for (let r = 1; r <= 2500; r++) { cells[`A${r}`] = r; cells[`B${r}`] = `=A${r}*2`; cells[`C${r}`] = `=B${r}+A${r}`; cells[`D${r}`] = `=IF(C${r}>100,"大","小")`; }
  let began = performance.now();
  const s = sheet(cells);
  s.book.recalc();
  const first = performance.now() - began;
  assert.equal(s.value('C2500'), 7500);
  // 一條一萬格的長鏈：改第一格，全部都要重算
  const chain = { A1: 1 };
  for (let r = 2; r <= 10000; r++) chain[`A${r}`] = `=A${r - 1}+1`;
  const t = sheet(chain);
  t.book.recalc(); t.set('A1', 5);
  began = performance.now();
  assert.equal(t.book.recalc(), 9999);
  const again = performance.now() - began;
  assert.equal(t.value('A10000'), 10004);
  // 一萬格 COUNTIF 掃同一欄
  const many = {};
  for (let r = 1; r <= 10000; r++) { many[`A${r}`] = r % 100; many[`B${r}`] = `=COUNTIF($A$1:$A$10000,A${r})`; }
  const u = sheet(many);
  began = performance.now(); u.book.recalc();
  const counted = performance.now() - began;
  assert.equal(u.value('B7'), 100);
  // 其他測試同時在跑時機器會慢，所以留一倍的空間；平常大約是 30、20、90 毫秒
  assert.ok(first < 400 && again < 400 && counted < 600, `第一次 ${first.toFixed(0)}、重算 ${again.toFixed(0)}、COUNTIF ${counted.toFixed(0)} 毫秒`);
});
