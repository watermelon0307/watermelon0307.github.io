// 計算：算式、報價、貸款、大寫金額、時區與尺寸（純函式，不開瀏覽器）
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { calculate, looksLikeSum } from '../../chizu/modules/calc/expr.mjs';
import { capitalMoney, costTotals, loanPlan, quoteTotals, trueRate, bmiOf } from '../../chizu/modules/calc/money.mjs';
import { readQuoteText } from '../../chizu/modules/calc/quote-text.mjs';
import { shiftZone } from '../../chizu/modules/calc/cities.mjs';
import { findSize } from '../../chizu/modules/calc/size-data.mjs';

const v = (s, o) => { const r = calculate(s, o); return r.ok ? Number(r.value) : r.error ? '錯' : '還沒打完'; };
test('算式：先乘除、括號、百分比像手機計算機、小數不失真', () => {
  assert.equal(v('123*4'), 492); assert.equal(v('(1200+350)×2'), 3100); assert.equal(v('1200+10%'), 1320); assert.equal(v('1200×85%'), 1020); assert.equal(v('0.1+0.2'), 0.3); assert.equal(v('2^10'), 1024); assert.equal(v('√(9+16)'), 5); assert.equal(v('sin(30)'), 0.5);
});
test('算式：除以零、多一個小數點會說明；打到一半不當成錯', () => {
  assert.match(calculate('5÷0').error, /0/); assert.match(calculate('1.2.3').error, /小數點/); assert.equal(calculate('12+').pending, true); assert.equal(looksLikeSum('123*4'), true); assert.equal(looksLikeSum('2026-12-23'), false); assert.equal(looksLikeSum('0912-345-678'), false);
});
test('報價：折扣先扣再加稅；含稅價反推稅額；定額折扣不會扣到變負的', () => {
  const items = [{ name: '網站', qty: 1, price: 48000 }];
  const a = quoteTotals({ items, discount: { kind: 'percent', value: 10 }, tax: { mode: 'add', rate: 5 }, date: '2026-12-23', validDays: 14 }); assert.deepEqual([a.subtotal, a.discount, a.net, a.tax, a.total, a.until], [48000, 4800, 43200, 2160, 45360, '2027-01-06']);
  const b = quoteTotals({ items: [{ qty: 1, price: 1050 }], tax: { mode: 'included', rate: 5 } }); assert.deepEqual([b.tax, b.total], [50, 1050]); assert.equal(quoteTotals({ items, discount: { kind: 'amount', value: 99999 } }).total, 0);
});
test('一句話開報價單：客戶、品項、數量、折扣', () => {
  const q = readQuoteText('給小安設計報價，網站設計 30000、維護 1500*12 個月，打九折'); assert.equal(q.client, '小安設計'); assert.equal(q.discount, 10); assert.deepEqual(q.items.map((i) => [i.name, i.price, i.qty]), [['網站設計', 30000, 1], ['維護', 1500, 12]]);
  assert.deepEqual(readQuoteText('拍攝 1.5萬 剪輯 8,000元').items.map((i) => i.price), [15000, 8000]);
});
test('貸款：每月金額、利息合計、最後一期剛好還完', () => {
  const p = loanPlan({ amount: 1e6, rate: 2.1, months: 240 }); assert.equal(p.first, 5106); assert.equal(p.rows.length, 240); assert.equal(p.rows.at(-1).left, 0); assert.equal(p.rows.reduce((s, r) => s + r.principal, 0), 1e6); assert.equal(p.total, 1e6 + p.interest);
  const g = loanPlan({ amount: 1e6, rate: 2.4, months: 36, grace: 12 }); assert.equal(g.rows[0].principal, 0); assert.equal(g.rows[0].pay, 2000); assert.equal(g.rows.at(-1).left, 0); assert.equal(loanPlan({ amount: 0 }), null);
});
test('零利率加手續費的真正利率、專案成本、BMI', () => {
  assert.equal(trueRate({ price: 12000, monthly: 1000, months: 12 }), 0); const r = trueRate({ price: 12000, monthly: 1000, months: 12, fee: 600 }); assert.ok(r > 9 && r < 10, '手續費 600 相當於年利率 9～10%，得到 ' + r);
  assert.ok(costTotals({ people: [{ rate: 8000, qty: 3 }], costs: [{ amount: 6000 }], reserve: 10, profit: 20, tax: 5 }).total > 30000); assert.equal(Math.round(bmiOf(165, 58).bmi * 10) / 10, 21.3);
});
test('大寫金額：中間的零、萬位、角分', () => {
  assert.equal(capitalMoney(12880), '壹萬貳仟捌佰捌拾元整'); assert.equal(capitalMoney(1001), '壹仟零壹元整'); assert.equal(capitalMoney(100000), '壹拾萬元整'); assert.equal(capitalMoney(100010), '壹拾萬零壹拾元整'); assert.match(capitalMoney(12.5), /壹拾貳元伍角/);
});
test('時區跨日、夏令時間；尺寸表', () => {
  const ny = shiftZone('2026-12-23', '09:00', 'Asia/Taipei', 'America/New_York'); assert.deepEqual([ny.date, ny.time, ny.days, ny.diff], ['2026-12-22', '20:00', -1, -780]); assert.equal(shiftZone('2026-07-01', '09:00', 'Asia/Taipei', 'America/New_York').time, '21:00');
  const row = findSize('shoes-w', '歐洲', '38'); if (row) assert.equal(Object.values(row).includes('24'), true);
});
