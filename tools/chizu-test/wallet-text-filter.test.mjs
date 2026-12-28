import test from 'node:test';
import assert from 'node:assert/strict';
import {textFilter,hitField} from '../../chizu/modules/ledger/text-filter.mjs';

test('同一筆跨欄找詞，保留繁簡、全半形、大小寫和重音原文',()=>{
  const fields=Object.freeze(['筆記本','臺灣書店','日文學習','Ｃａｆé','ＡＢ-９０５','家庭帳本']);
  const match=textFilter('  书店　AB-９０５\t咖啡  ');
  assert.equal(match(fields),false);
  assert.equal(match([...fields,'咖啡']),true);
  assert.equal(textFilter('cafe\u0301  AB-905 台湾 家庭账本 学习 笔记本')(fields),true);
  assert.equal(textFilter('本臺灣')(fields),false,'相鄰欄位不可拼接');
  assert.equal(textFilter('發票 發票')([null,'电子发票',undefined]),true);
  assert.equal(textFilter('１＋２')(['1+2']),true);
  assert.equal(textFilter('１２３')([123]),true);
  assert.equal(textFilter('　 '),null);
  assert.equal(textFilter(),null);
  const hit=hitField('2026.12 书店 AB-905');
  assert.deepEqual(fields.filter(hit),['臺灣書店','ＡＢ-９０５']);
  assert.equal(hitField('2026/12'),null);
  assert.equal(fields[1],'臺灣書店');
});

test('日期按完整年月日篩選，交易編號中的短數字不會命中日期',()=>{
  for(const q of ['2026.1','２０２６／０１','2026年1月','2026.01.02','2026/1/02','2026-01-2','2026年1月2日']){
    const testRow=textFilter(q+' 书店');
    assert.equal(testRow(['街角書店'],'2026-01-02'),true,q);
    assert.equal(testRow(['街角書店'],'2026-10-02'),false,q);
    assert.equal(testRow(['街角書店'],'2025-01-02'),false,q);
    assert.equal(testRow(['文具店'],'2026-01-02'),false,q);
  }
  assert.equal(textFilter('2026-1-2')(['書店'],'2026-01-20'),false);
  assert.equal(textFilter('2026-1-2')(['書店'],'2025-12-31','2026-01-02'),true);
  for(const q of ['1/2','01-02','１月２日','1月']){
    assert.equal(textFilter(q)(['日文書'],'2025-01-02'),true);
    assert.equal(textFilter(q)(['日文書'],'2025-10-02'),false);
  }
  assert.equal(textFilter('2025年')(['日文書'],'2025-07-01'),true);
  assert.equal(textFilter('2025年')(['日文書'],'2026-07-01'),false);
  assert.equal(textFilter('9.5')(['商品 9.50'],'2025-09-07'),true,'小數不當月日');
  assert.equal(textFilter('12')(['紙袋'],'2026-12-26'),false);
  assert.equal(textFilter('12')(['訂單 123'],'2026-10-06'),true);
  assert.equal(textFilter('2026.12')(['專案 2026.12']),true);
  assert.equal(textFilter('2026.13')(['訂單 2026.13'],'2026-12-26'),true);
});
