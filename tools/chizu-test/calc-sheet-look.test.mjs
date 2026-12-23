// 試算表的樣子：數字格式、樣式、框線、條件格式。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Sheet, SheetError, formatText, CONDITIONS, DATE_PERIODS, describeCondition } from '../../chizu/calc/sheet.mjs';

const NOW = '2026-12-24T09:30:00+08:00'; // 星期四
const sheet = (cells, options = {}) => new Sheet({ cells }, { now: NOW, ...options });

test('數字格式：千分位、貨幣、百分比、負數、條件、分數、科學記號、中文數字', () => {
  // 右邊是 Excel 顯示的結果
  const cases = [
    [1234.5, '#,##0.00', '1,234.50'], [-1234.5, '#,##0;(#,##0)', '(1,235)'], [0, '0;-0;"零"', '零'], [0.256, '0.0%', '25.6%'], [1234567, '#,##0,"千"', '1,235千'], [1234567, '0.0,,"百萬"', '1.2百萬'],
    [1200, '"NT$"#,##0', 'NT$1,200'], [5, '000', '005'], [0.5, '# ?/?', ' 1/2'], [12345, '0.00E+00', '1.23E+04'], [75, '[>=60]"及格";"不及格"', '及格'], [40, '[>=60]"及格";"不及格"', '不及格'],
    [886912345678, '+000-000-000-000', '+886-912-345-678'], [1234, '[DBNum1]', '一千二百三十四'], ['abc', '@"先生"', 'abc先生'], [3.14159, 'General', '3.14159'], [1e21, 'General', '1E+21'], [0.1 + 0.2, 'General', '0.3']
  ];
  for (const [value, code, want] of cases) assert.equal(formatText(value, code), want, `${value} ${code}`);
});

test('日期格式：西元、民國、星期、上午下午、經過的時數', () => {
  const s = sheet({ A1: '2026-12-24', A2: '2026-12-24T15:05', A3: '26:30', A4: '=TIME(9,5,7)' }), show = (ref, num) => { s.format(ref, { num }); return s.display(ref); };
  assert.equal(show('A1', 'yyyy/mm/dd'), '2026/12/24');
  assert.equal(show('A1', 'yyyy"年"m"月"d"日" aaaa'), '2026年12月24日 星期四');
  assert.equal(show('A1', '"民國"e"年"m"月"d"日"'), '民國115年12月24日');
  assert.equal(show('A1', '[$-409]ddd, mmm d'), 'Thu, Dec 24');
  assert.equal(show('A2', 'm/d hh:mm'), '12/24 15:05');
  assert.equal(show('A2', '上午/下午 h:mm'), '下午 3:05');
  assert.equal(show('A2', 'h:mm AM/PM'), '3:05 PM');
  assert.equal(show('A3', '[h]:mm'), '26:30');
  assert.equal(show('A4', 'hh:mm:ss'), '09:05:07');
});

test('樣式：套用、拿掉、整欄整列、框線、小數位數', () => {
  const s = sheet({ A1: 1.5, B2: 2, C3: 1000 });
  s.format('A1:B2', { bold: true, color: '#abc', num: '0.0' });
  assert.deepEqual(s.style('B1'), { num: '0.0', b: 1, color: '#AABBCC' });
  s.format('A1', { b: null });
  assert.deepEqual(s.style('A1'), { num: '0.0', color: '#AABBCC' });
  s.format('C:C', { bg: '#ffffff', num: '#,##0' }).format('2:2', { i: true });
  assert.deepEqual([s.style('C3').num, s.style('C50').bg, s.style('Z2').i, s.style('C2')], ['#,##0', '#FFFFFF', 1, { num: '#,##0', i: 1, bg: '#FFFFFF' }]);
  assert.deepEqual(s.style('B2'), { num: '0.0', b: 1, i: 1, color: '#AABBCC' });
  s.set('C60', '1234'); // 後來才填的格子也有整欄的格式
  assert.equal(s.display('C60'), '1,234');
  s.border('E5:F6', 'outer', 'medium #123456');
  assert.deepEqual([s.style('E5').border, s.style('F6').border], [{ t: 'medium #123456', l: 'medium #123456' }, { r: 'medium #123456', b: 'medium #123456' }]);
  s.border('E5:F6', 'none');
  assert.equal(s.style('E5').border, undefined);
  s.decimals('A1', 1); assert.equal(s.display('A1'), '1.50');
  s.decimals('A1', -2); assert.equal(s.display('A1'), '2');
  s.set('D1', 'NT$1,200'); s.decimals('D1', 2); assert.equal(s.display('D1'), 'NT$1,200.00');
  s.set('D2', 0.125); s.decimals('D2', -1); assert.equal(s.display('D2'), '0.13');
  s.format('A200:B201', { b: 1 }); // 超出目前大小就長大
  assert.equal(s.rows, 201);
});

test('畫一格需要的東西', () => {
  const s = sheet({ A1: 5, A2: '字', A3: true, A4: '=1/0', A5: '=SEQUENCE(2)', A8: -5 });
  assert.deepEqual([s.look('A1').align, s.look('A2').align, s.look('A3').align, s.look('B9').text], ['right', 'left', 'center', '']);
  assert.match(s.look('A4').error, /0/);
  assert.equal(s.look('A6').spilled, 'A5');
  s.format('A8', { num: '0;[紅色]-0' });
  assert.equal(s.look('A8').text, '-5');
  s.format('A8', { num: '0;[Red]-0' });
  assert.match(s.look('A8').color, /^#/);
});

test('條件格式：比較、公式、重複、前幾名、平均、日期', () => {
  const s = sheet({ A1: 10, A2: 20, A3: 30, A4: 20, A5: 'x', B1: '2026-12-24', B2: '2026-12-22', B3: '2026-12-31', B4: '2025-01-01' }), hits = (range, rule) => { s.clearConditions(); s.addCondition(range, { ...rule, style: { bg: '#FF0000' } }); return s.grid(range, (r, c) => (s.lookAt(r, c).bg ? 1 : 0)).flat().join(''); };
  assert.equal(hits('A1:A5', { op: '>', value: 15 }), '01110');
  assert.equal(hits('A1:A5', { op: 'between', value: 10, value2: 20 }), '11010');
  assert.equal(hits('A1:A5', { op: '=', value: '=$A$2' }), '01010');
  assert.equal(hits('A1:A5', { op: 'duplicate' }), '01010');
  assert.equal(hits('A1:A5', { op: 'unique' }), '10101');
  assert.equal(hits('A1:A5', { op: 'top', value: 1 }), '00100');
  assert.equal(hits('A1:A5', { op: 'bottom', value: 50, percent: true }), '11010'); // 四個數字的一半是兩名，第二名同分的也算
  assert.equal(hits('A1:A5', { op: 'above' }), '00100');
  assert.equal(hits('A1:A5', { op: 'contains', value: 'X' }), '00001');
  assert.equal(hits('A1:A6', { op: 'blank' }), '000001');
  assert.equal(hits('A1:B4', { op: 'formula', formula: '=$A1=20' }), '00110011');
  assert.equal(hits('B1:B4', { op: 'date', value: 'today' }), '1000');
  assert.equal(hits('B1:B4', { op: 'date', value: 'thisWeek' }), '1100'); // 一週從星期一開始：12/21–12/27
  assert.equal(hits('B1:B4', { op: 'date', value: 'nextWeek' }), '0010');
  assert.equal(hits('B1:B4', { op: 'date', value: 'past' }), '0101');
  assert.throws(() => s.addCondition('A1:A3', { op: 'formula', formula: '=A1+' }), /後面少了東西/);
  assert.throws(() => s.addCondition('??', { op: 'blank' }), SheetError);
});

test('條件格式：先後順序、停止、色階、橫條、圖示', () => {
  const s = sheet({ A1: 0, A2: 50, A3: 100, B1: -50, B2: 0, B3: 100 });
  s.addCondition('A1:A3', { op: '>=', value: 50, style: { bg: '#00FF00', b: 1 } });
  s.addCondition('A1:A3', { op: '>=', value: 100, style: { bg: '#0000FF' } }); // 後加的優先
  assert.deepEqual([s.look('A3').bg, s.look('A3').b, s.look('A2').bg], ['#0000FF', 1, '#00FF00']);
  s.removeCondition(0); s.addCondition('A1:A3', { op: '>=', value: 100, style: { bg: '#0000FF' }, stop: true });
  assert.equal(s.look('A3').b, undefined);
  s.clearConditions();
  s.addCondition('A1:A3', { op: 'scale', points: [{ at: 'min', color: '#000000' }, { at: 'max', color: '#FFFFFF' }] });
  assert.deepEqual(['A1', 'A2', 'A3'].map((r) => s.look(r).bg), ['#000000', '#808080', '#FFFFFF']);
  s.addCondition('B1:B3', { op: 'bar', color: '#00AA00' });
  const [low, zero, high] = ['B1', 'B2', 'B3'].map((r) => s.look(r).bar);
  assert.deepEqual([low.negative, low.from, +low.to.toFixed(3), zero.from === zero.to, +high.from.toFixed(3), high.to], [true, 0, 0.333, true, 0.333, 1]);
  s.addCondition('A1:A3', { op: 'icons', set: '3arrows', only: true });
  assert.deepEqual(['A1', 'A2', 'A3'].map((r) => [s.look(r).icon.index, s.look(r).text]), [[0, ''], [1, ''], [2, '']]);
  // 挖掉中間一塊，剩下的還在
  s.clearConditions('A2');
  assert.deepEqual([!!s.look('A1').icon, !!s.look('A2').icon, !!s.look('A3').icon], [true, false, true]);
  // 內容一改，馬上不一樣
  s.set('A1', 500);
  assert.equal(s.look('A1').icon.index, 2);
});

test('條件清單有白話說明', () => {
  assert.ok(CONDITIONS.length >= 15 && DATE_PERIODS.length >= 14);
  assert.equal(describeCondition({ op: 'between', value: 1, value2: 5 }), '介於 1 和 5');
  assert.equal(describeCondition({ op: 'contains', value: '急' }), '包含文字「急」');
  assert.equal(describeCondition({ op: 'date', value: 'thisWeek' }), '日期在這週');
});
