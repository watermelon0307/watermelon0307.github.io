import test from 'node:test';
import assert from 'node:assert/strict';
import table from '../../chizu/lang/ledger.mjs';
import {deskExamples,question} from '../../chizu/modules/ledger/questions.mjs';
import {amountRule,namedRange} from '../../chizu/modules/ledger/phrase.mjs';
import {queryKey,queryText} from '../../chizu/modules/ledger/query-language.mjs';

test('29 個常用問句可直接用英、日、韓文重打，辨識到相同功能和期間',()=>{
  const entries=new Map(table.trim().split('\n').map(x=>{const [key,...rest]=x.split('|');return [key,rest];}));
  assert.equal(deskExamples.length,29);
  for(const key of deskExamples){
    const {intent,period}=question(key);
    const local=entries.get(key);
    assert.equal(local?.length,3,key);
    for(const text of local){
      const q=question(text);
      if(intent==='usage')assert.deepEqual(q.usage,question(key).usage,text);
      if(intent==='watch')assert.deepEqual(q.watch,question(key).watch,text);
      assert.deepEqual([q.intent,q.period],[intent,period],text);
    }
  }
});
test('簡繁、全形及混合輸入，店名、標籤與帳本不參與指令或日期判定',()=>{
  assert.equal(queryText('帮我找出重复记账的项目？'),'幫我找出重複記帳的項目');
  assert.equal(queryKey('我的 旅行帳本'),queryKey('我的旅行账本'));
  assert.equal(queryKey('雲端訂閱'),queryKey('云端订阅'));
  assert.equal(question('我的旅行预算还剩多少？').intent,'budget');
  assert.equal(question('上个月买了哪些衣服？').keyword,'衣服');
  for(const s of [
    '商家「2024年12月訂閱」支出 #發票','店家“1998年报告”支出 #訂閱',
    'Spending at “Travel Fund” #invoices', '口座「来月のサブスク」の支出','계좌 “2025년 식비” 지출',
    '分類「未確認」 交易 #待繳', '支出，關鍵字「單筆 > 300」'
  ]){
    const q=question(s);
    assert.deepEqual([q.intent,q.period,q.year,q.month],['spend','month',0,null],s);
    assert.equal(namedRange(q.clause,'2026-12-27'),null);
    assert.deepEqual(amountRule(q.clause),{});
  }
  assert.equal(queryText('A merchant “Travel Fund!” #上月'), 'A 商家「Travel Fund!」 #上月');
  assert.equal(queryText('店家「Tea?」'), '店家「Tea?」');
});
test('跨語言的曆日、收支分組和金額門檻互不干擾',()=>{
  for(const s of [
    '过去 30 天，餐饮支出至少 100 元，按商家统计',
    'Food spending of at least 100 in the last 30 days by merchant',
    '直近30日間の100以上の食費を店舗別に',
    '최근 30일 100원 이상 식비 지출을 매장별로'
  ]){
    const q=question(s);
    assert.equal(q.dimension,'shop',s);
    assert.match(q.text,/餐飲/);
    assert.deepEqual(namedRange(q.clause,'2026-12-27'),['2026-11-28','2026-12-27'],s);
    assert.deepEqual(amountRule(q.clause),{min:100},s);
  }
  for(const text of ['Dec 1, 2026 to Dec 19, 2026 spending','2026年12月1日から12月19日までの支出',
    '2026년 12월 1일부터 12월 19일까지 지출']){
    const q=question(text);
    assert.deepEqual(namedRange(q.clause,'2026-05-01'),['2026-12-01','2026-12-19'],q.text);
  }
  const test=s=>amountRule(question(s).clause);
  assert.deepEqual(test('Last month over 25 but no more than 250'),{min:25,minOpen:true,max:250});
  assert.deepEqual(test('Spending between $100 and $250 by account'),{min:100,max:250});
  assert.deepEqual(test('上个月单笔不超过220元'),{max:220});
  assert.equal(question('Income for December 2026 by category').month,12);
});

test('開封、用完與回購問句，保留引號、帳本和費用語意',()=>{
  for(const [t,type,keyword] of [
    ['使用「空瓶藍」的日均成本？','daily','空瓶藍'],['我回购保湿霜花了多少钱？','repeat','保湿霜'],
    ['這個月用完哪些物品？','finished',''],['上個月有哪些空瓶？','finished',''],
    ['What is the daily cost of “Blue Ink”?','daily','Blue Ink'],['「ブルーインク」の1日あたりの費用は？','daily','ブルーインク'],
    ['이번 달에 다 쓴 물건은？','finished','']]){
    assert.deepEqual(question(t).usage,{type,keyword},t);
  }
  assert.equal(question('我的旅行預算用完了嗎？').intent,'budget');
  assert.equal(question('「回購」上次買多少錢？').intent,'price');
  assert.notEqual(question('我的虹幣用完了嗎？').intent,'usage');
});
