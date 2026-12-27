import test from 'node:test';
import assert from 'node:assert/strict';
import {namedRange,amountRule,withinAmount} from '../../chizu/modules/ledger/phrase.mjs';
import {question} from '../../chizu/modules/ledger/questions.mjs';
const range=s=>namedRange(s,'2026-12-27');

test('查帳範圍採用曆日，跨年、閏日、整個季別與帳務月分別處理',()=>{
  assert.deepEqual(range('2026 年 12 月 1 日到 20 日'),['2026-12-01','2026-12-20']);
  assert.deepEqual(range('去年十二月 12/1 到 12/24'),['2025-12-01','2025-12-24']);
  assert.deepEqual(range('2024-02-29 至 2025-01-01'),['2024-02-29','2025-01-01']);
  assert.deepEqual(range('2026.02.28'),['2026-02-28','2026-02-28']);
  assert.deepEqual(range('2025年11月至2026年2月支出'),['2025-11-01','2026-02-28']);
  assert.deepEqual(range('2024年第一季'),['2024-01-01','2024-03-31']);
  assert.deepEqual(range('Q4'),['2026-10-01','2026-12-31']);
  assert.deepEqual(range('近 14 天'),['2026-12-14','2026-12-27']);
  assert.deepEqual(range('過去 3 個月'),['2026-09-28','2026-12-27']);
  assert.deepEqual(range('12月25日到今天'),['2026-12-25','2026-12-27']);
  assert.equal(range('2026.12'),null);
  assert.equal(range('金額 2000.55 元以上'),null);
  assert.equal(question('2025.12').month,12);
  assert.equal(question('2025.12').year,2025);
  assert.equal(question('依商家統計每月消費').dimension,'shop');
  for(const bad of ['2026/2/29','12月31日到1月1日','2026年13月','近0天','2026年11月至12月32日','近40000天'])
    assert.throws(()=>range(bad));
});
test('幣別符號、全形數字、嚴格上下界與金額範圍',()=>{
  const r=amountRule('帳戶「現金」單筆超過 １００.５０ 元，且不超過 ¥1,200.75');
  assert.deepEqual(r,{min:100.5,minOpen:true,max:1200.75});
  assert.deepEqual([100.5,100.51,1200.75,1200.76,null].map(n=>withinAmount(n,r)),[false,true,true,false,false]);
  assert.deepEqual(amountRule('單筆 $100 至 $300 元'),{min:100,max:300});
  assert.deepEqual(amountRule('餐飲 100 元以上 小於 220'),{min:100,max:220,maxOpen:true});
  assert.deepEqual(amountRule('2026年1月1日到10日'),{});
  assert.deepEqual(amountRule('過去 10 天，按日統計'),{});
  assert.deepEqual(amountRule('等於 NT$125 的交易'),{min:125,max:125});
});

test('同時指定日期與價格，不會互相影響',()=>{
  assert.deepEqual(amountRule('支出 2026-12-01 至 2026-12-20'),{});
  assert.deepEqual(amountRule('收入 2026-12-01 到 2026-12-20 100 元以上'),{min:100});
  assert.deepEqual(amountRule('支出2026.12.01 至 2026.12.20，最多 50 元'),{max:50});
  assert.deepEqual(amountRule('金額 2026.12 元以上'),{min:2026.12});
  assert.deepEqual(amountRule('支出超過 2026.12'),{min:2026.12,minOpen:true});
  assert.deepEqual(amountRule('金額 2000 至 2100'),{min:2000,max:2100});
  for(const q of ['消費 ¥2026.12 以上','單筆超過 2026.12','金額 2026.12元','費用 2026.12 以上'])
    assert.equal(question(q).month,null,q);
  assert.equal(question('2025 年 12 月的支出').year,2025);
  assert.deepEqual(namedRange('支出 2026-12-01 到 2026-12-20 100 元以上','2027-01-01'),['2026-12-01','2026-12-20']);
});
