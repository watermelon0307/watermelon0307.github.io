import {duplicates,keptSeparate} from '../../chizu/modules/ledger/questions.mjs';
import test from 'node:test';
import assert from 'node:assert/strict';
import {bookWindow,inWindow,dueIn,condition,progress,monthCSV} from '../../chizu/modules/ledger/closing-model.mjs';
import {recordCompare,periodDiff} from '../../chizu/modules/ledger/period-model.mjs';

test('月度核對沿用結算日，跨月轉帳依兩邊較晚的日期，訂閱依下次到期日',()=>{
  const span=()=>['2026-11-24','2026-12-23'],m='2026-12';
  const d=bookWindow(m,span,'2026-12-20');
  assert.deepEqual(d,{m,from:'2026-11-24',to:'2026-12-20',end:'2026-12-23'});
  assert.equal(bookWindow(m,span,'2026-12-28').to,'2026-12-23');
  assert.equal(bookWindow(m,span,'2026-09-01'),null);
  for(const bad of ['',0,[],null,{},'2026-13','2026-03-04'])assert.equal(bookWindow(bad,span,'2026-12-27'),null);
  assert.ok(!inWindow(d,'2026-12-21'));
  assert.ok(dueIn(d,{kind:'sub',next:'2026-12-20',date:'2026-10-17'}));
  assert.ok(dueIn(d,{date:'2026-11-23',targetDate:'2026-11-24'}));
  assert.ok(!dueIn(d,{date:'2026-12-17',targetDate:'2026-12-22'}));
});

const snap={currency:'CNY',from:'2026-12-01',to:'2026-12-27',credit:true,start:-1250,end:-275.25,incoming:1000,outgoing:25.25,count:2,checked:1,flagged:1};
const record=(ending=275.25,opening)=>recordCompare(snap,periodDiff(snap,{opening,ending}),'2026-12-27');
test('期末餘額與逐筆核對分開。信用帳戶的差額以待還金額為正向，資料變動不沿用結果',()=>{
  const match=condition(snap,[record()]);
  assert.deepEqual(match,{state:'match',drift:null,gap:0,at:'2026-12-27'});
  const opening=condition(snap,[record(275.25,1300)]);
  assert.equal(opening.state,'opening');
  assert.equal(opening.drift,50);
  const gap=condition(snap,[record(250,1200)]);
  assert.equal(gap.state,'gap');
  assert.equal(gap.drift,-50);
  assert.equal(gap.gap,-25.25);
  const none=condition(null,[record()]);
  assert.equal(none.state,'missing');
  const stale=condition({...snap,checked:2,flagged:0},[record()]);
  assert.equal(stale.state,'stale');
  assert.equal(condition(snap,[{...record(),closing:null}]).state,'stale');
  assert.equal(condition(snap,[{...record(),currency:'TWD'}]).state,'new');
  assert.deepEqual(progress([none,match,gap,opening,stale,condition(snap)]),{checked:1,needs:4,open:1});
});

test('月度核對 CSV 預設只有合計及帳戶結果，文字欄防試算表公式，數字欄保留正負號',()=>{
  const out=monthCSV({range:snap,summary:{in:0,out:25.25,net:-25.25},currency:snap.currency,
    counters:[{label:'待確認帳單',count:2,unit:'筆'}],checks:{drafts:[{title:'敏感內容'}]},
    accounts:[{name:'=1+2',currency:'CNY',snap,...condition(snap,[record()])}]});
  assert.match(out,/結餘,CNY,-25\.25/);
  assert.match(out,/待確認帳單,2,筆/);
  assert.match(out,/'=1\+2,CNY,-1250,-275\.25,期末相符,,0,2,1,1/);
  assert.doesNotMatch(out,/敏感內容/);
});

test('重複組不跨帳本、幣別或方向，交易編號與發票重疊仍只算一次，分開保留不會錯放新紀錄',()=>{
  const base={title:'地鐵票',type:'out',amount:60,currency:'CNY',date:'2026-12-02'};
  const a={...base,id:'e1',reference:'R18'},b={...base,id:'e2',reference:'R19'};
  assert.deepEqual(duplicates([a,b]),[]);
  const c={...base,id:'e3',reference:'R18',invoice:'KE12345678',amount:61};
  const d={...base,id:'e4',invoice:'ke12345678',amount:59};
  assert.deepEqual(duplicates([a,b,c,d,{...d,currency:'JPY'},{...d,type:'in'},{...d,bookId:'other'},{...a,refundOf:'e1'}]),[[a,c,d]]);
  const kept=[a,c,d].map(e=>({...e,separateReview:'separate_'+'A'.repeat(26),separateCount:3}));
  assert.ok(keptSeparate(kept));
  assert.deepEqual(duplicates(kept),[]);
  assert.deepEqual(duplicates(kept,{includeKept:true}),[kept]);
  assert.equal(duplicates(kept.slice(0,2)).length,1);
  assert.equal(duplicates([...kept,base])[0].length,4);
  assert.deepEqual(duplicates([base,{...base,adjust:true},{...base,settle:{}}]),[]);
});
