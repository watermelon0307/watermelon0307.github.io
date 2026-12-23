// 匯入別人的帳：欄位自己認得、民國日期與兩欄金額讀得懂、同一份再來一次不會變兩份。
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { parseDelimited } from '../../chizu/calc/csv.mjs';
import { compare, exportRows, guessMap, readRows, withKeys } from '../../chizu/modules/ledger/table.mjs';

const read = (csv, opt = {}) => { const { rows } = parseDelimited(new TextEncoder().encode(csv), {}), text = rows.map((r) => r.map((c) => String(c ?? ''))), g = guessMap(text); return { g, ...readRows(text, g, { currency: 'TWD', ...opt }) }; };

test('Moze 匯出：支出、收入、兩列的轉帳配成一筆', () => {
  const { g, items } = read(`帳戶,幣種,記錄類型,主類別,子類別,金額,手續費,折扣,名稱,商家,日期,時間,專案,描述,標籤,對象
現金,TWD,支出,飲食,午餐,-120,0,0,便當,巷口,2026/12/1,12:10,生活,加蛋,,
玉山,TWD,收入,收入,薪水,42000,0,0,薪水,,2026/12/5,09:00,生活,,,
玉山,TWD,轉出,轉帳,,-3000,-15,0,提款,,2026/12/6,10:00,生活,,,
現金,TWD,轉入,轉帳,,3000,0,0,提款,,2026/12/6,10:00,生活,,,`);
  assert.equal(g.from, 'Moze'); assert.deepEqual(items.map((i) => [i.type, i.amount, i.category, i.date]), [['out', 120, '餐飲', '2026-12-01'], ['in', 42000, '薪水', '2026-12-05'], ['transfer', 3000, null, '2026-12-06']]);
  assert.deepEqual([items[2].account, items[2].toAccount, items[2].fee], ['玉山', '現金', 15]); assert.equal(items[0].shop, '巷口');
});

test('AndroMoney：付款與收款帳戶決定是支出、收入還是轉帳', () => {
  const { g, items } = read(`Id,幣別,金額,分類,子分類,日期,付款(轉出),收款(轉入),備註,Periodic,專案,商家(公司),uid,時間
1,TWD,85,飲食,飲料,20261203,現金,,珍奶,,,,a1,1530
2,TWD,500,收入,獎金,20261204,,玉山,三倍券,,,,a2,0900
3,TWD,1000,轉帳,一般轉帳,20261205,玉山,現金,,,,,a3,1000`);
  assert.equal(g.from, 'AndroMoney'); assert.deepEqual(items.map((i) => [i.type, i.amount, i.account, i.date, i.time]), [['out', 85, '現金', '2026-12-03', '15:30'], ['in', 500, '玉山', '2026-12-04', '09:00'], ['transfer', 1000, '玉山', '2026-12-05', '10:00']]);
});

test('銀行明細：前面有抬頭、民國日期、支出與存入分兩欄，讀不懂的列說得出原因', () => {
  const { g, items, skipped } = read(`帳號,0123456789\n查詢期間,115/12/01-115/12/31\n交易日期,摘要,支出金額,存入金額,餘額\n115/12/02,全聯福利中心,"1,280",,"50,000"\n115/12/05,薪資轉帳,,"42,000","92,000"\n合計,,1280,42000,`);
  assert.equal(g.head, 2); assert.deepEqual(items.map((i) => [i.type, i.amount, i.date]), [['out', 1280, '2026-12-02'], ['in', 42000, '2026-12-05']]); assert.equal(items[0].category, '日用'); assert.deepEqual(skipped, [{ line: 6, why: '讀不出日期' }]);
});

test('存摺的「提出、存入」、信用卡只寫月日而且退款是負的', () => {
  const book = read(`交易日期,帳務日期,說明,提出,存入,餘額,備註\n2026/12/20,2026/12/20,跨行轉帳,"3,000",,"82,850",房租\n2026/12/05,2026/12/05,薪資,,"42,000","85,850",`);
  assert.deepEqual(book.items.map((i) => [i.date, i.type, i.amount]), [['2026-12-20', 'out', 3000], ['2026-12-05', 'in', 42000]]); assert.equal(book.skipped.length, 0);
  const card = read('消費日,入帳日,消費明細,金額,幣別\n12/18,12/20,UBER TRIP,235,TWD\n12/19,12/21,蝦皮退款,-499,TWD\n12/30,01/02,書店,380,TWD', { now: '2026-12-23' });
  assert.deepEqual(card.items.map((i) => [i.date, i.type, i.amount]), [['2026-12-18', 'out', 235], ['2026-12-19', 'in', 499], ['2025-12-30', 'out', 380]]);
});
test('同一份再匯入一次全部認得出來；兩筆一模一樣的帳都留著；手動記過的先放旁邊', () => {
  const csv = `日期,名稱,金額\n2026/12/01,咖啡,65\n2026/12/01,咖啡,65\n2026/12/02,午餐,120`, first = compare(withKeys(read(csv).items), []); assert.deepEqual(first.map((i) => i.state), ['new', 'new', 'new']); assert.equal(new Set(first.map((i) => i.importKey)).size, 3);
  assert.deepEqual(compare(withKeys(read(csv).items), first).map((i) => i.state), ['again', 'again', 'again']);
  assert.deepEqual(compare(withKeys(read(csv).items), [{ id: 'x', title: '便當', type: 'out', amount: 120, date: '2026-12-02', currency: 'TWD' }]).map((i) => i.state), ['new', 'new', 'maybe']);
});

test('自己匯出的檔案再匯入，每一筆都對得回來', () => {
  const list = [{ id: 'e1', type: 'out', title: '晚餐', amount: 180, currency: 'TWD', category: '餐飲', date: '2026-12-01', account: 'a', tags: ['聚餐'], note: '有「引號」,逗號' }, { id: 'e2', type: 'in', title: '薪水', amount: 42000, currency: 'TWD', category: '薪水', date: '2026-12-05', account: 'b' }, { id: 'e3', type: 'transfer', title: '提款', amount: 3000, currency: 'TWD', date: '2026-12-06', account: 'b', toAccount: 'a' }];
  const rows = exportRows(list, (id) => ({ a: '現金', b: '玉山' })[id] || '').map((r) => r.map((c) => String(c ?? ''))), g = guessMap(rows), { items, skipped } = readRows(rows, g, { currency: 'TWD' }); assert.equal(skipped.length, 0);
  assert.deepEqual(items.map((i) => [i.type, i.title, i.amount, i.account]).sort(), [['in', '薪水', 42000, '玉山'], ['out', '晚餐', 180, '現金'], ['transfer', '提款', 3000, '玉山']]); assert.deepEqual(compare(withKeys(items), list).map((i) => i.state), ['again', 'again', 'again']);
});
