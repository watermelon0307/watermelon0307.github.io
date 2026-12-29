import test from 'node:test';
import assert from 'node:assert/strict';
import { deskExamples, question } from '../../chizu/modules/ledger/questions.mjs';
import { walletQuestion } from '../../chizu/modules/ledger/query-language.mjs';
import { savingsRequest } from '../../chizu/modules/ledger/wallet-request.mjs';
import { entryIntent } from '../../chizu/modules/ledger/entry-language.mjs';
import { amountRule } from '../../chizu/modules/ledger/phrase.mjs';

test('常用問題、跨語言查詢與一般對話分開', () => {
  for (const q of [...deskExamples, '上个月买了哪些衣服？', 'How much did I spend last month?',
    'Which subscriptions are due next month?', '今月はいくら使いましたか？','이번 달 얼마 썼어?',
    '幫我查一下上次的 230 元','上个月有哪些待确认账单?']) assert.equal(walletQuestion(q),true,q);
  for (const q of ['午餐 160 元','訂閱費 300 元','轉帳 60 元','已收到退款 230 元','幫我寫一封信',
    '請教我如何記帳','明天記得繳 600 元的手機費','請問基金有哪些類型？','什麼是現金流？',
    '請為我解釋什麼是總資產？','What is a subscription?', '有 100 元可以如何分配',
    '查帳單\n備忘錄：看書','報告「這個月花了多少錢」']) assert.equal(walletQuestion(q),false,q);
});
test('品名裡的「搜尋」和真的查帳指令分開', () => {
  for (const s of ['AI搜尋 120 元','AI 搜尋 120 元','搜尋引擎月費 120 元','我剛買了AI搜尋，花了120元','午餐120元AI搜尋75元，共195元']) {
    assert.equal(walletQuestion(s),false,s);
    assert.equal(entryIntent(s),'entry',s);
  }
  for (const s of ['搜尋單筆 120 元的交易','幫我搜索 120 元','幫我查草莓蛋糕 230 元','請查上次買的AI搜尋 120 元','查 $230','列出 180 元的支出']) {
    assert.equal(walletQuestion(s),true,s);
    assert.equal(entryIntent(s),'',s);
  }
});
test('精確比對單筆金額，沒有時間就用完整購買歷史找上次', () => {
  const q = '幫我查一下上次的 230 元';
  assert.equal(question(q).period,'all');
  assert.equal(question('這個月上次的 230 元').period,'month');
  for (const s of [q,'搜尋單筆 ２３０ 元的交易','金額 NT$230.00 元','列出昨天 230 塊的交易'])
    assert.deepEqual(amountRule(s),{min:230,max:230},s);
  for (const s of ['查上次的 230 公克','查 2026.12','查 12 月 22 日的帳','查 230 元和 260 元的交易','搜尋 200 元到 220 件'])
    assert.deepEqual(amountRule(s),{},s);
  assert.deepEqual(amountRule('搜尋 200 元到 220 元'),{min:200,max:220});
  assert.deepEqual(amountRule('查 $230'),{min:230,max:230});
  assert.deepEqual(amountRule('查 230 元以上的支出'),{min:230});
  assert.deepEqual(amountRule('查單筆 230 到 250 元的支出'),{min:230,max:250});
});
test('指定存錢罐的句子只填入原始金額，不能轉成收支', () => {
  for (const text of ['旅行基金存入 1200 元','幫我存 1,200 元到旅行基金','存 １２００ 塊到旅行基金','幫我往旅行基金再存 1,200'])
    assert.deepEqual(savingsRequest(text),{title:'旅行基金',amount:'1200'},text);
  for (const text of ['存 1,20 元到旅行基金','每月旅行基金存 10','旅行基金存 0 元','明天存 300 元到旅行基金',
    '旅行基金存入 -10 元','我想存 300 元到基金','存 300 元到銀行','存 100 美元到旅行基金']) assert.equal(savingsRequest(text),null,text);
  for (const text of ['幫我查一下上次的 230 元','這週訂閱 128 元的項目有哪些','昨天那筆 200 元的改成 230 元',
    '100 元可以買什麼','旅行基金存 500 元','存 100 元到旅行基金']) assert.equal(entryIntent(text),'',text);
  assert.equal(entryIntent('從銀行轉帳 300 元到現金'),'review');
  assert.equal(entryIntent('筆記本 100 元'),'entry');
});

test('小金庫、期間記帳和薪資的本機問句，不把標題誤認為查詢條件', () => {
  for(const text of ['芝芝，請問我的小金庫還剩多少？','我的小金库余额是多少？','小金庫還有多少錢']) {
    assert.equal(walletQuestion(text),true,text);
    assert.equal(question(text).intent,'assets');
  }
  for(const [text,period] of [['昨天有沒有記帳？','yesterday'],['我今天有沒有記帳','today'],['上個月有記帳嗎？','last'],['芝芝，這週有記帳嗎？','week']]){
    assert.equal(walletQuestion(text),true,text);
    assert.equal(question(text).period,period);
    assert.equal(question(text).keyword,'');
  }
  for(const text of ['今天薪水多少','這個月薪資有多少','去年收入多少錢？']) assert.equal(walletQuestion(text),true,text);
  assert.equal(question('小金庫這個月預算還剩多少？').intent,'budget');
  for(const text of ['今天要教我記帳嗎','我今天會收到多少薪水','小金庫是什麼','一個小金庫大概要多少錢','今天想買一個小金庫花 250 元'])
    assert.equal(walletQuestion(text),false,text);
});
