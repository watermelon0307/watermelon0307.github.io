import test from 'node:test';
import assert from 'node:assert/strict';
import * as M from '../../chizu/modules/cards/model.mjs';
import {fromText,parseCards,choices,exportCards} from '../../chizu/modules/cards/exchange.mjs';

const now='2026-12-27T23:52:00+08:00',deck={id:'deck1',perDay:1};
const [c,d]=['1','2'].map((id,i)=>({id,deckId:'deck1',front:'問題'+i,back:'答案'+i,hint:'提示'+i}));
test('知識卡只把排程欄位交給 FSRS，首次評分不外洩答案',()=>{
  const intervals=M.outcomes(c,now);
  assert.deepEqual(intervals.map(v=>v.name),['忘記','困難','記得','簡單']);
  for(const step of intervals){
    const patch=M.gradePatch(c,step.grade,now);
    assert.equal(patch.due,step.due);assert.equal(patch.srs.reps,1);
    for(const key of ['front','back','hint','id','suspended','deckId'])assert(!Object.hasOwn(patch.srs,key));
    assert.equal(patch.firstReview,now);
  }
});
test('每日新卡上限隨當地午夜重算，當天複習舊卡不佔新額度，暫停與修正不會多扣',()=>{
  assert.deepEqual(M.plan(deck,[c,d],now).due,[c]);
  const learned={...c,...M.gradePatch(c,1,now)};
  assert.equal(M.plan(deck,[learned,d],now).due.length,0);
  const then='2026-12-27T23:54:00+08:00';
  assert.deepEqual(M.plan(deck,[d,learned],then).due,[learned]);
  assert.equal(M.plan(deck,[d,{...learned,suspended:true}],then).due.length,0);
  const next='2026-12-28T00:01:00+08:00';
  const due=M.plan(deck,[d,learned],next);
  assert.deepEqual(due.due,[learned,d]);
  const after={...learned,...M.gradePatch(learned,3,next)};
  assert.equal(after.firstReview,now);
  assert.equal(M.plan(deck,[d,after],next).newDue,1);
  assert.equal(M.plan(deck,[{...learned,...M.undoPatch(c)},d],then).introduced,0);
  assert.deepEqual(M.dueQueue([M.plan(deck,[d],now),M.plan({...deck,perDay:0},[learned],then)]),[learned,d]);
});
test('儲存上限、前後空白、搜尋提示、重複預覽、分頁標星',()=>{
  for(const perDay of [-1,0.5,'',501])assert.throws(()=>M.deckFields({title:'日文',perDay}));
  assert.equal(M.deckFields({title:' 日文 ',perDay:'0'}).perDay,0);
  const p=M.plan(deck,[{...c,pinned:true},d],now);
  assert.equal(M.filterCards(p,'提示１',0)[0].id,d.id);
  assert.equal(M.filterCards(p,'',3)[0].id,c.id);
  assert.deepEqual(choices([c,d,{...d,front:'問題１ '}],[c]).map(x=>x.pick),[false,true,false]);
});
test('術語、引號換行、雙語 CSV、TSV、JSON 只讀問答與提示，試算表防公式',()=>{
  const rows=[c,d].map(M.cardFields);
  rows[0].back='逗號, 引號"\n新的一行';
  for(const ext of ['tsv','csv','json'])assert.deepEqual(parseCards(exportCards(rows,ext),ext),rows);
  assert.equal(parseCards('原文,譯文\nsky,天空')[0].front,'sky');
  assert.equal(parseCards('看板 ＝ かんばん\n雲 = くも')[1].back,'くも');
  assert.equal(parseCards('[{"id":"spoof","front":"a","back":"b","noteId":"secret"}]')[0].id,undefined);
  assert.match(exportCards([{front:'=壞公式',back:'+B'}],'csv'),/'=壞公式,'\+B/);
  for(const input of ['a',' ,b','[[1,2,3,4]]','[{}]','{"id":"x"}', 'a,b\n'.repeat(501)])assert.throws(()=>parseCards(input));
});
test('僅從使用者提供的教材抽取問答，沒有可用內容會停在預覽前',async()=>{
  const text='地理課堂重點\n緯線是連接地表上所有相同緯度的地點所形成的圓圈。赤道是地球上最長的一條緯線，它將地球區分為北半球與南半球。經線是連接南北兩極的半圓弧線。臺灣位於亞洲東部，東邊面向太平洋，西邊與中國大陸之間隔著臺灣海峽。地圖上的比例尺表示圖上距離與實際距離的比值。';
  const rows=await fromText(text,'cloze');
  assert(rows.length>0&&rows.every(x=>text.includes(x.back)&&x.front.includes('____')));
  await assert.rejects(()=>fromText('日記'));
  await assert.rejects(()=>fromText('經'.repeat(20001)));
});
