// 整理資料：驗證、下拉、核取方塊、篩選、統計、找取代、移除重複、資料範圍。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sheet, SheetError } from '../../chizu/calc/sheet.mjs';

const NOW = '2026-12-24T09:30:00+08:00';
const sheet = (cells, options = {}) => new Sheet({ cells }, { now: NOW, ...options });
const ok = (s, ref, input) => s.validate(ref, input).ok;

test('驗證：數字、整數、日期、時間、字數、公式、提醒文字', () => {
  const s = sheet({ C1: 100, D1: '2026-12-01' });
  s.setRule('A1', { type: 'number', op: 'between', value: 1, value2: '=$C$1' });
  assert.deepEqual([ok(s, 'A1', '50'), ok(s, 'A1', '150'), ok(s, 'A1', 'abc'), ok(s, 'A1', '1,0'), ok(s, 'A1', '')], [true, false, false, false, true]);
  assert.equal(s.validate('A1', '150').message, '數字要介於 1 和 100。');
  s.set('C1', 200);
  assert.equal(ok(s, 'A1', '150'), true);
  s.setRule('A2', { type: 'integer', op: '>=', value: 0, message: '填件數', soft: true });
  assert.deepEqual(s.validate('A2', '1.5'), { ok: false, message: '填件數', soft: true });
  s.setRule('A3', { type: 'date', op: '>=', value: '=D1' });
  assert.deepEqual([ok(s, 'A3', '2026/12/24'), ok(s, 'A3', '2026/11/30'), ok(s, 'A3', '15:30'), ok(s, 'A3', '下個月')], [true, false, false, false]);
  s.setRule('A4', { type: 'time', op: '<', value: '12:00' });
  assert.deepEqual([ok(s, 'A4', '9:30'), ok(s, 'A4', '下午 3:00'), ok(s, 'A4', '5')], [true, false, false]);
  s.setRule('A5', { type: 'length', op: '<=', value: 3 });
  assert.deepEqual([ok(s, 'A5', '王小明'), ok(s, 'A5', '歐陽小明'), ok(s, 'A5', '😀😀😀')], [true, false, true]);
  s.setRule('B1:B9', { type: 'formula', formula: '=COUNTIF($B$1:$B$9,B1)=1' }); // 不能重複
  s.set('B1', 'x');
  assert.deepEqual([ok(s, 'B2', 'x'), ok(s, 'B2', 'y'), ok(s, 'B1', 'x'), s.get('B2')], [false, true, true, null]);
  s.setRule('A6', { type: 'any', blank: false });
  assert.equal(s.validate('A6', ' ').ok === false || s.validate('A6', '').ok === false, true);
  assert.throws(() => s.setRule('A1', { type: '奇怪' }), SheetError);
  assert.throws(() => s.setRule('A1', { type: 'number', op: '>', value: '=1+' }), /後面少了東西/);
});

test('下拉清單：固定選項、來源範圍、會變動的來源、核取方塊', () => {
  const s = sheet({ F1: '台北', F2: '高雄', F3: '台北', F4: null, A1: '北', H1: '=SORT(UNIQUE(F1:F3))' });
  s.setRule('B1:B5', { type: 'list', values: ['待辦', '完成', 5] });
  assert.deepEqual(s.options('B2'), [{ value: '待辦', text: '待辦' }, { value: '完成', text: '完成' }, { value: 5, text: '5' }]);
  assert.deepEqual([ok(s, 'B1', '完成'), ok(s, 'B1', '5'), ok(s, 'B1', '取消'), s.look('B1').options], [true, true, false, true]);
  assert.match(s.validate('B1', '取消').message, /待辦、完成、5/);
  s.setRule('C1', { type: 'list', source: '=$F$1:$F$9' });
  assert.deepEqual(s.options('C1').map((o) => o.text), ['台北', '高雄']);
  s.set('F4', '花蓮');
  assert.equal(ok(s, 'C1', '花蓮'), true);
  s.setRule('D1', { type: 'list', source: '=H1#' });
  assert.equal(s.options('D1').length, 2);
  s.setRule('B3', null);
  assert.deepEqual([s.options('B3'), s.options('B4').length, s.ruleList().find((r) => r.values).range], [null, 3, 'B1:B2,B4:B5']);
  s.setRule('E1:E3', { type: 'checkbox' });
  assert.deepEqual([s.get('E1'), s.look('E1').checked, s.look('E1').text], [false, false, '']);
  s.toggle('E1');
  assert.deepEqual([s.get('E1'), s.look('E1').checked], [true, true]);
  s.setRule('E5', { type: 'checkbox', on: '有', off: '沒有' }); s.toggle('E5');
  assert.deepEqual([s.get('E5'), s.look('E5').checked], ['有', true]);
  // 後來才加的規則：找出不合的格子
  s.set('G1', 5).set('G2', -5).setRule('G1:G9', { type: 'number', op: '>', value: 0 });
  assert.deepEqual(s.invalid().filter((x) => x.ref[0] === 'G').map((x) => x.ref), ['G2']);
});

test('篩選：照內容、條件、前幾名、多欄、選單清單', () => {
  const s = sheet({ A1: '品項', B1: '分類', C1: '金額', A2: '米', B2: '食', C2: 300, A3: '襪', B3: '衣', C3: 90, A4: '麵', B4: '食', C4: 60, A5: '燈', C5: 1200, E1: '=SUBTOTAL(9,C2:C5)', E2: '=SUM(C2:C5)' });
  const shown = () => [2, 3, 4, 5].filter((r) => !s.isHidden(r - 1));
  s.setFilter('A1:C5');
  const menu = s.filterOptions('B');
  assert.deepEqual(menu.map((o) => `${o.text}${o.count}${o.shown}`).sort(), ['1true', '衣1true', '食2true']);
  assert.equal(menu[2].text, ''); // 空白排最後
  s.filterBy('B', { show: ['食'] });
  assert.deepEqual([shown(), s.value('E1'), s.value('E2'), s.filterInfo().shown, s.filterInfo().total], [[2, 4], 360, 1650, 2, 4]);
  s.filterBy('C', { op: '>', value: 100 });
  assert.deepEqual(shown(), [2]);
  assert.deepEqual(s.filterOptions('B').map((o) => [o.text, o.shown]), [['食', true], ['', false]]); // 金額被篩掉的「衣」不列
  s.filterBy('B', null); s.filterBy('C', { top: 2 });
  assert.deepEqual(shown(), [2, 5]);
  s.filterBy('C', { any: [{ op: '<', value: 80 }, { op: '>', value: 1000 }] });
  assert.deepEqual(shown(), [4, 5]);
  s.filterBy('C', null); s.filterBy('B', { hide: [''] });
  assert.deepEqual(shown(), [2, 3, 4]);
  s.filterBy('B', { show: [''] });
  assert.deepEqual(shown(), [5]);
  // 篩選中排序只動看得到的列，存檔讀回來還在
  s.filterBy('B', { show: ['食'] });
  s.sort('A2:C5', 'C');
  assert.deepEqual(s.values('A2:A5').flat(), ['麵', '襪', '米', '燈']);
  const back = new Sheet(JSON.parse(JSON.stringify(s)), { now: NOW });
  assert.equal(back.value('E1'), 360);
  assert.equal(back.isHidden(2), true);
  s.clearFilter();
  assert.deepEqual([shown(), s.filterInfo(), s.value('E1')], [[2, 3, 4, 5], null, 1650]);
  assert.throws(() => s.filterBy('B', { show: [] }), /開啟篩選/);
});

test('選取範圍的統計', () => {
  const s = sheet({ A1: 10, A2: 20, A3: 'x', A4: true, B1: 0.1, B2: 0.2, C1: '2026-12-24', C2: '2026-12-26', D1: '8:30', D2: '1:45' });
  s.format('A1:A2', { num: '"NT$"#,##0' });
  const a = s.stats('A1:A5');
  assert.deepEqual([a.cells, a.count, a.numbers, a.sum, a.average, a.min, a.max, a.text.sum], [5, 4, 2, 30, 15, 10, 20, 'NT$30']);
  assert.equal(s.stats('B1:B2').sum, 0.3);
  assert.deepEqual([s.stats('C1:C2').text.sum, s.stats('C1:C2').text.max], ['', '2026/12/26']);
  assert.equal(s.stats('D1:D2').text.sum, '10:15');
  assert.equal(s.stats(['A1:A2', 'A2:B2']).sum, 30.2); // 重疊的只算一次
  s.hide('2:2');
  assert.equal(s.stats('A1:A5').sum, 10);
  assert.deepEqual(s.stats('Z1').average, null);
});

test('找與取代', () => {
  const s = sheet({ A1: '蘋果派', A2: '青蘋果', A3: '=A1&"！"', A4: 1200, A5: 'Apple apple', A6: "'=蘋果" });
  assert.deepEqual(s.find('蘋果').map((h) => [h.ref, h.start]), [['A1', 0], ['A2', 1], ['A3', 0], ['A6', 1]]);
  assert.deepEqual(s.find('apple', { matchCase: true }).map((h) => h.start), [6]);
  assert.deepEqual(s.find('蘋果派', { whole: true }).map((h) => h.ref), ['A1']);
  assert.deepEqual(s.find('A1', { formulas: true }).map((h) => h.ref), ['A3']);
  assert.deepEqual(s.find('^青', { regex: true }).map((h) => h.ref), ['A2']);
  assert.deepEqual(s.find('*果', { wildcards: true, whole: true }).map((h) => h.ref), ['A2', 'A6']);
  assert.throws(() => s.find('(', { regex: true }), /正規表示式/);
  assert.deepEqual(s.find('a+b(').length, 0); // 特殊符號當一般文字
  assert.deepEqual(s.replace('蘋果', '香蕉', { range: 'A1:A3' }), { cells: 2, count: 2, skipped: ['A3'] });
  assert.deepEqual([s.get('A1'), s.value('A3'), s.get('A6')], ['香蕉派', '香蕉派！', "'=蘋果"]);
  s.replace('蘋果', '1+1');
  assert.equal(s.display('A6'), '=1+1'); // 還是文字，不會變成算式
  assert.deepEqual(s.replace('(a)pple', '$1$$', { regex: true }), { cells: 1, count: 2, skipped: [] });
  assert.equal(s.get('A5'), 'A$ a$');
  s.replace('200', '500');
  assert.equal(s.get('A4'), 1500);
  s.replace('A1', 'A2', { formulas: true });
  assert.equal(s.value('A3'), '青香蕉！');
});

test('移除重複、連在一起的資料範圍', () => {
  const s = sheet({ A1: '名', B1: '數', A2: 'a', B2: 1, A3: 'b', B3: 2, A4: 'A', B4: 1, A5: 'a', B5: 3, D1: '別的', C2: '=B2*2', C4: '=B4*2', C5: '=B5*2' });
  assert.equal(s.region('A3'), 'A1:D5');
  assert.equal(s.region('H9'), 'H9');
  assert.equal(s.removeDuplicates('A1:C5', { header: true, cols: ['A', 'B'] }), 1);
  assert.deepEqual(s.values('A2:C5'), [['a', 1, 2], ['b', 2, null], ['a', 3, 6], [null, null, null]]);
  assert.equal(s.removeDuplicates('A1:C5', { header: true, cols: ['A'] }), 1);
  assert.deepEqual(s.values('A2:B4'), [['a', 1], ['b', 2], [null, null]]);
});
