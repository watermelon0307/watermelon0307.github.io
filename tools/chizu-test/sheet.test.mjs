// 試算表存檔與樞紐的邏輯。跑法：node --test tools/chizu-test/sheet.test.mjs
import test from 'node:test';
import assert from 'node:assert/strict';
import { newBook, openBook, pack, Packer, mergeBooks, tableIn } from '../../chizu/modules/sheet/model.mjs';
import { STARTS } from '../../chizu/modules/sheet/starts.mjs';
import { pivot } from '../../chizu/modules/sheet/pivot.mjs';

test('打開的每一本都知道今天幾號：TODAY() 和 NOW() 不會是錯誤', () => {
  const b = newBook({ sheets: [{ name: 'a', cells: { A1: '=TODAY()', A2: '=TODAY()+1-TODAY()', A3: '=NOW()' } }] }); b.recalc(); assert.match(b.sheets[0].value('A1'), /^\d{4}-\d{2}-\d{2}$/); assert.equal(b.sheets[0].value('A2'), 1); assert.doesNotMatch(String(b.sheets[0].value('A3')), /^#/);
});
test('每個範本算得出來，沒有一格是錯誤', () => {
  for (const st of STARTS) { const b = newBook(st.make()); b.recalc(); for (const s of b.sheets) for (const row of s.texts(s.bounds())) for (const t of row) assert.doesNotMatch(t, /^#(REF|VALUE|NAME|DIV|N\/A|NUM|NULL|SPILL)/, `${st.name}：${t}`); }
  const cost = newBook(STARTS.find((x) => x.id === 'cost').make()).sheets[0]; assert.equal(cost.value('J2'), 68600); assert.equal(cost.value('J4'), 80000 - 62700); const quote = newBook(STARTS.find((x) => x.id === 'quote').make()).sheets[0]; assert.equal(quote.value('E17'), 67620);
});
test('存進物件再打開，內容、樣式、欄寬都在；大表分段寫的字和一次寫的一樣', () => {
  const b = newBook(STARTS[0].make()), s = b.sheets[0]; s.setNote?.('B2', '記得報帳'); const again = openBook(pack(b)); assert.deepEqual(again.toJSON(), b.toJSON());
  const p = new Packer(b); for (const _ of p.steps()); assert.deepEqual(openBook({ bookText: p.text() }).toJSON(), b.toJSON()); s.set('B2', '早午餐'); p.touch(s, 1); assert.equal(p.text(), null); for (const _ of p.steps()); assert.equal(openBook({ bookText: p.text() }).sheets[0].value('B2'), '早午餐');
});
test('兩個地方同時改：各自改的格子都留下來，撞到同一格留自己的', () => {
  const cells = (c) => ({ sheets: [{ name: 'a', cells: c }] }), out = openBook({ book: mergeBooks(cells({ A1: 1, B1: 1, C1: 1 }), cells({ A1: 2, B1: 1, C1: 5 }), cells({ A1: 1, B1: 3, C1: 9 })) }).sheets[0]; assert.deepEqual([out.value('A1'), out.value('B1'), out.value('C1')], [2, 3, 5]);
});
test('樞紐分析：列、欄、合計都對', () => {
  const b = newBook({ sheets: [{ name: 'a' }] }), s = b.sheets[0]; s.setMany('A1', [['月', '分類', '金額'], ['一月', '吃飯', 100], ['一月', '交通', 30], ['二月', '吃飯', 50], ['一月', '吃飯', 20]]);
  const p = pivot({ rows: [{ field: '分類' }], cols: [{ field: '月' }], values: [{ field: '金額', fn: 'sum' }] }, tableIn(s, { r1: 0, c1: 0, r2: 4, c2: 2 })), flat = JSON.stringify(p); for (const n of [120, 50, 30, 150, 200]) assert.ok(flat.includes(String(n)), `少了 ${n}：${flat.slice(0, 600)}`);
});
