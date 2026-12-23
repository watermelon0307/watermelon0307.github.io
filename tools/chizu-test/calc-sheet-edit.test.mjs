// 試算表的編輯：插入刪除、複製貼上、搬移、填滿、排序、清除。算式的參照要跟著對。
import test from 'node:test';
import assert from 'node:assert/strict';
import { Book, Sheet, SheetError } from '../../chizu/calc/sheet.mjs';

const NOW = '2026-12-24T09:30:00+08:00';
const sheet = (cells, options = {}) => new Sheet({ cells }, { now: NOW, ...options });
const column = (s, range) => s.values(range).map((r) => r[0]);

test('插入刪除列欄，參照跟著改', () => {
  const s = sheet({ A1: 1, A2: 2, A3: 3, B1: '=SUM(A1:A3)', B2: '=A3', B3: '=$A$2', C1: '=SUM(A:A)', D1: '=SUM(2:2)' });
  s.insertRows(2);
  assert.deepEqual([s.get('B1'), s.get('B3'), s.get('B4'), s.get('C1'), s.get('D1')], ['=SUM(A1:A4)', '=A4', '=$A$3', '=SUM(A:A)', '=SUM(3:3)']);
  assert.equal(s.value('B1'), 6);
  s.set('A2', 10);
  assert.equal(s.value('B1'), 16);
  s.deleteRows(2);
  assert.deepEqual([s.get('B1'), s.get('B2'), s.value('B1')], ['=SUM(A1:A3)', '=A3', 6]);
  s.deleteRows(3);
  assert.deepEqual([s.get('B1'), s.get('B2'), s.value('B2'), s.value('B1')], ['=SUM(A1:A2)', '=#REF!', '#REF!', 3]);
  s.insertCols('A', 2);
  assert.deepEqual([s.get('D1'), s.get('E1'), s.get('C1')], ['=SUM(C1:C2)', '=SUM(C:C)', 1]);
  s.deleteCols('C');
  assert.deepEqual([s.get('C1'), s.value('C1')], ['=SUM(#REF!)', '#REF!']);
});

test('插入列帶著格式、列高、合併、凍結、規則、別張表的參照一起移', () => {
  const book = new Book({ sheets: [{ name: '甲', cells: { A1: '標題', A2: 1, A3: 2, B3: '=A3*2' }, styles: [{ b: 1 }, { bg: '#FFEECC' }], fmt: { 'A1:B1': 0, 'A2:B3': 1 }, heights: { 3: 50 }, merges: ['A5:B6'], freeze: { rows: 1 }, cond: [{ range: 'A2:A3', op: 'formula', formula: '=$A2>1', style: { b: 1 } }], rules: [{ range: 'A2:A3', type: 'number' }], notes: { A3: '記' }, filter: { range: 'A1:B3' } }, { name: '乙', cells: { A1: '=甲!A3' } }] }, { now: NOW });
  const [s, other] = book.sheets;
  s.insertRows(3, 2);
  assert.equal(other.get('A1'), '=甲!A5');
  assert.deepEqual([s.get('A5'), s.get('B5'), s.height(5), s.height(3)], [2, '=A5*2', 50, 28]);
  assert.equal(s.mergeAt('A7'), 'A7:B8');
  assert.deepEqual([s.style('A3').bg, s.style('B4').bg, s.style('C3').bg], ['#FFEECC', '#FFEECC', undefined]);
  const saved = s.toJSON();
  assert.deepEqual([saved.cond[0].range, saved.rules[0].range, saved.notes, saved.filter.range, saved.freeze], ['A2:A5', 'A2:A5', { A5: '記' }, 'A1:B5', { rows: 1 }]);
  // 在標題列（凍結）下面插入，要像資料列而不是標題
  s.insertRows(2);
  assert.deepEqual([s.style('A2').b, s.style('A2').bg], [undefined, '#FFEECC']);
  // 刪掉規則最上面那列，剩下的規則還是對到自己那一列
  s.deleteRows(2, 2);
  assert.equal(s.toJSON().cond[0].formula, '=$A2>1');
  assert.throws(() => s.deleteRows(1, 1000), SheetError);
});

test('複製貼上：相對與絕對參照、重複貼滿、只貼值、轉置、整本 JSON 也能帶走', () => {
  const s = sheet({ A1: 1, A2: 2, B1: '=A1*$A$2', B2: '=A2*$A$2', C1: '=SUM(A$1:A1)' });
  s.format('B1:B2', { num: '#,##0.00' });
  s.paste('D1', JSON.parse(JSON.stringify(s.copy('B1:B2'))));
  assert.deepEqual([s.get('D1'), s.get('D2'), s.display('D2')], ['=C1*$A$2', '=C2*$A$2', '0.00']);
  s.paste('C2:C5', s.copy('C1'));
  assert.deepEqual(s.raws('C2:C5').flat(), ['=SUM(A$1:A2)', '=SUM(A$1:A3)', '=SUM(A$1:A4)', '=SUM(A$1:A5)']);
  assert.equal(s.paste('F1', s.copy('B1:B2'), { only: 'values' }), 'F1:F2');
  assert.deepEqual([s.get('F1'), s.get('F2'), s.style('F1').num], [2, 4, undefined]);
  s.paste('G1', s.copy('B1:B2'), { only: 'formats' });
  assert.deepEqual([s.get('G1'), s.style('G1').num], [null, '#,##0.00']);
  s.paste('A8', s.copy('A1:B2'), { transpose: true });
  assert.deepEqual(s.raws('A8:B9'), [[1, 2], ['=A8*$A$2', '=B8*$A$2']]);
  assert.equal(s.copy('A1:B2').text, '1\t2.00\r\n2\t4.00');
  // 往左上貼超出去的參照變成 #REF!
  s.paste('A20', s.copy('B1'));
  assert.equal(s.value('A20'), '#REF!');
  // 表格外面：表格自己長大
  s.paste('A150', s.copy('A1'));
  assert.deepEqual([s.get('A150'), s.rows], [1, 150]);
});

test('貼上外面來的文字，照打字的規則判斷', () => {
  const s = sheet({});
  assert.equal(s.pasteTable('B2', [['日期', '金額'], ['2026/12/24', '1,200'], ['12/25', '=C3*2']]), 'B2:C4');
  assert.deepEqual(s.texts('B2:C4'), [['日期', '金額'], ['2026/12/24', '1,200'], ['12月25日', '2,400']]);
});

test('剪下貼上：指到它的算式跟著走', () => {
  const book = new Book({ sheets: [{ name: '甲', cells: { A1: 5, B1: '=A1+1', C1: '=B1*2', D1: '=SUM(A1:B1)' } }, { name: '乙', cells: { A1: '=甲!A1' } }] }, { now: NOW }), [s, other] = book.sheets;
  s.move('A1', 'A5');
  assert.deepEqual([s.get('B1'), other.get('A1'), s.get('D1'), s.value('C1'), s.get('A1')], ['=A5+1', '=甲!A5', '=SUM(A1:B1)', 12, null]);
  s.move('B1:C1', 'E3');
  assert.deepEqual([s.get('E3'), s.get('F3'), s.value('F3')], ['=A5+1', '=E3*2', 12]);
  s.move('E3', 'A1', { sheet: other });
  assert.deepEqual([other.get('A1'), s.get('F3'), s.value('F3')], ['=甲!A5+1', '=乙!A1*2', 12]);
});

test('填滿：等差、日期、星期、文字加數字、算式、往上往左', () => {
  const s = sheet({ A1: 1, A2: 3, B1: '2026-01-31', C1: '週一', D1: '第 1 週', E1: '=A1*2', F5: 10, F6: 20, G1: '紅', G2: '藍', J1: '甲', H1: '2026-01-31', H2: '2026-02-28', I1: 7 });
  s.fill('A1:A2', 'A1:A5'); assert.deepEqual(column(s, 'A1:A5'), [1, 3, 5, 7, 9]);
  s.fill('B1', 'B1:B3'); assert.deepEqual(column(s, 'B1:B3'), ['2026-01-31', '2026-02-01', '2026-02-02']);
  s.fill('C1', 'C1:C8'); assert.deepEqual(column(s, 'C1:C8').slice(5), ['週六', '週日', '週一']);
  s.fill('D1', 'D1:D3'); assert.deepEqual(column(s, 'D1:D3'), ['第 1 週', '第 2 週', '第 3 週']);
  s.fill('E1', 'E1:E3'); assert.deepEqual(s.raws('E1:E3').flat(), ['=A1*2', '=A2*2', '=A3*2']);
  s.fill('F5:F6', 'F3:F6'); assert.deepEqual(column(s, 'F3:F6'), [-10, 0, 10, 20]);
  s.fill('G1:G2', 'G1:G5'); assert.deepEqual(column(s, 'G1:G5'), ['紅', '藍', '紅', '藍', '紅']);
  s.fill('J1', 'J1:J4'); assert.deepEqual(column(s, 'J1:J4'), ['甲', '乙', '丙', '丁']);
  s.fill('H1:H2', 'H1:H4'); assert.deepEqual(column(s, 'H1:H4'), ['2026-01-31', '2026-02-28', '2026-03-31', '2026-04-30']);
  s.fill('I1', 'I1:I3'); assert.deepEqual(column(s, 'I1:I3'), [7, 7, 7]);
  s.fill('A1:A2', 'A1:A5', { mode: 'copy' }); assert.deepEqual(column(s, 'A1:A5'), [1, 3, 1, 3, 1]);
  const t = sheet({ A1: 1, B1: 2, A2: '=A1+B1' });
  t.fill('A1:B1', 'A1:E1'); assert.deepEqual(t.values('A1:E1')[0], [1, 2, 3, 4, 5]);
  t.fill('A2', 'A2:D2'); assert.equal(t.get('D2'), '=D1+E1');
  t.fill('A1', 'A1:A200'); assert.deepEqual([t.rows, t.get('A200')], [200, 1]);
});

test('排序：多鍵、空白在後、算式跟著走、標題不動', () => {
  const s = sheet({ A1: '姓名', B1: '分數', C1: '加倍', A2: '王', B2: 80, C2: '=B2*2', A3: '李', B3: 95, C3: '=B3*2', A4: '張', C4: '=B4*2', A5: '陳', B5: 80, C5: '=B5*2', E1: '=B3' });
  s.format('A3', { b: true });
  assert.equal(s.guessHeader('A1:C5'), true);
  s.sort('A1:C5', [{ col: 'B', desc: true }, 'A'], { header: true });
  assert.deepEqual(s.values('A1:C5').map((r) => r.slice(1)), [['分數', '加倍'], [95, 190], [80, 160], [80, 160], [null, 0]]);
  assert.equal(s.value('A2'), '李');
  assert.deepEqual([s.get('C2'), s.style('A2').b, s.style('A3').b], ['=B2*2', 1, undefined]);
  assert.equal(s.get('E1'), '=B3'); // 範圍外的算式不跟著排
  s.sort('A2:C5', '-A');
  assert.equal(s.value('B2') === null || typeof s.value('B2') === 'number', true);
  // 數字、文字、是非；錯誤和空白不管往哪邊排都在最後，才不會擋在有用的資料前面
  const t = sheet({ A1: 'b', A2: true, A3: 3, A4: 'A', A5: null, A6: -1, A7: '#N/A' });
  t.sort('A1:A7', 'A');
  assert.deepEqual(column(t, 'A1:A7'), [-1, 3, 'A', 'b', true, '#N/A', null]);
  t.sort('A1:A7', '-A');
  assert.deepEqual(column(t, 'A1:A7'), [true, 'b', 'A', 3, -1, '#N/A', null]);
  t.merge('A1:B1');
  assert.throws(() => t.sort('A1:B7', 'A'), /合併/);
  // 中文照注音或筆畫都好，但一定要固定，而且數字編號照大小
  const u = sheet({ A1: '第10課', A2: '第2課', A3: '第1課' });
  u.sort('A1:A3', 'A');
  assert.deepEqual(column(u, 'A1:A3'), ['第1課', '第2課', '第10課']);
});

test('清除內容、格式、全部；算式換成值；連結與註記', () => {
  const s = sheet({ A1: 1, B1: '=A1+1', C1: '=SEQUENCE(2)' });
  s.format('A1:B1', { b: true, bg: 'fff' }).setLink('A1', 'https://example.com').setNote('A1', '備註');
  s.freezeValues('B1:C2');
  assert.deepEqual([s.get('B1'), s.get('C1'), s.get('C2')], [2, 1, 2]);
  s.clear('A1:B1');
  assert.deepEqual([s.get('A1'), s.style('A1').b, s.look('A1').link], [null, 1, 'https://example.com']);
  s.clear('A1:B1', 'formats');
  assert.deepEqual([s.style('A1'), s.look('A1').note], [{}, '備註']);
  s.clear('A1', 'all');
  assert.equal(s.look('A1').note, undefined);
  s.format('D:D', { b: true }); s.set('D3', 5);
  s.clear('D3', 'all');
  assert.deepEqual([s.get('D3'), s.style('D3').b, s.style('D4').b], [null, undefined, 1]);
  s.clear('D:D', 'formats');
  assert.equal(s.style('D4').b, undefined);
});

test('展開的結果旁邊插入、搬動、排序', () => {
  const s = sheet({ A1: 3, A2: 1, A3: 2, C1: '=SORT(A1:A3)' });
  s.insertRows(2);
  assert.deepEqual(column(s, 'C1:C4'), [1, 2, 3, null]); // 空白格不參加排序
  s.deleteRows(2);
  assert.deepEqual(column(s, 'C1:C3'), [1, 2, 3]);
  assert.throws(() => s.sort('C1:C3', '-C'), /自動展開/);
  s.move('C1', 'D2');
  assert.deepEqual(column(s, 'D1:D4'), [null, 1, 2, 3]);
  assert.equal(s.value('C1'), null);
});

test('亂做一堆操作，結果要和重新開一次檔案一樣', () => {
  let seed = 20261224;
  const rnd = (n) => (seed = (seed * 1103515245 + 12345) % 2147483648) % n, cell = () => 'ABCDEF'[rnd(6)] + (1 + rnd(12)), area = () => { const [a, b] = [cell(), cell()].sort(); return `${a}:${b}`; };
  const formulas = [() => `=${cell()}+${cell()}`, () => `=SUM(${area()})`, () => `=IF(${cell()}>5,${cell()},"小")`, () => `=COUNTIF(${area()},">3")`, () => `=$A$1*${cell()}`, () => `=MAX(${area()})-MIN(${area()})`, () => `=乙!${cell()}`];
  for (let round = 0; round < 60; round++) {
    const book = new Book({ sheets: [{ name: '甲' }, { name: '乙' }] }, { now: NOW });
    for (let step = 0; step < 40; step++) {
      const s = book.sheets[rnd(2)];
      try {
        switch (rnd(12)) {
          case 0: s.insertRows(1 + rnd(8), 1 + rnd(2)); break;
          case 1: s.deleteRows(1 + rnd(8)); break;
          case 2: s.insertCols(1 + rnd(4)); break;
          case 3: s.deleteCols(1 + rnd(4)); break;
          case 4: s.paste(cell(), s.copy(area())); break;
          case 5: s.move(cell(), cell(), { sheet: book.sheets[rnd(2)] }); break;
          case 6: s.sort('A1:F12', 'ABCDEF'[rnd(6)]); break;
          case 7: { const c = cell(); s.fill(c, `${c}:${c[0]}14`); break; }
          default: s.set(cell(), rnd(3) ? rnd(20) : formulas[rnd(formulas.length)]());
        }
      } catch (e) { if (!(e instanceof SheetError)) throw e; }
    }
    const fresh = new Book(JSON.parse(JSON.stringify(book)), { now: NOW });
    book.sheets.forEach((s, i) => assert.deepEqual(s.values('A1:J30'), fresh.sheets[i].values('A1:J30'), `第 ${round} 輪`));
  }
});
