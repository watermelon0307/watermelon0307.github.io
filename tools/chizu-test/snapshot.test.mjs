import {test} from 'node:test';
import assert from 'node:assert/strict';
import {checkedBackup} from '../../chizu/modules/ledger/restore-model.mjs';
import {compareShots,seriesFor} from '../../chizu/modules/ledger/snapshot-model.mjs';

const row=(id,amount,currency='CNY',value=amount,extra={})=>({id,name:id,currency,amount,value,group:'銀行存款',...extra});
const shot=(date,net,rows,extra={})=>({id:date,date,assets:net,net,liabilities:0,rows,currency:'CNY',...extra});
const a=shot('2026-02-09',2847.31,[row('main',2000),row('us',100,'USD',707),row('order',-58.69),row('book',199)],{assets:2906,liabilities:58.69});
const b=shot('2026-04-09',3016.31,[row('main',2050,'CNY',2050,{name:'新名稱'}),row('us',110,'USD',782.1),row('order',-14.79),row('book',199)],{assets:3031.1,liabilities:14.79});
test('資產、負債與淨值分開計算，記住過去原幣和當次換算的金額',()=>{
  const d=compareShots([a,b]);
  assert.deepEqual([d.net,d.assets,d.debt,d.residual],[169,125.1,-43.9,0]);
  assert.deepEqual(d.lines.map(x=>[x.name,x.native,x.value]),[['us',10,75.1],['新名稱',50,50],['order',43.9,43.9],['book',0,0]]);
  assert.equal(d.lines[1].was,'main');
  assert.equal(d.lines[3].state,'same');
  assert.deepEqual(compareShots([a,{...b,currency:'TWD'}]),{error:'pair'});
});
test('依分帳性質合計，不能把同序號的不同人配對，換幣或退出項目也要另外標明',()=>{
  const r=(id,n)=>row('shared_'+id,n,'CNY',n,{group:n>0?'分帳應收':'分帳應付'});
  const p=shot('2026-01-01',153,[r(0,10),r(1,-7),r(2,50),row('other',100)]);
  const q=shot('2026-01-02',117,[r(0,-11),r(1,61),row('other',10,'USD',67)]);
  const d=compareShots([p,q]);
  assert.deepEqual(d.lines.map(x=>[x.name,x.state,x.value]),[['other','out',-100],['other','in',67],['分帳應付','change',-4],['分帳應收','change',1]]);
  assert.equal(d.net,-36);
});
test('舊版的外幣列仍看得到原幣差，未保存的匯率和未換算的帳戶不會自動補零',()=>{
  const old=structuredClone(a);
  for(const r of old.rows)delete r.value;
  let d=compareShots([old,b]);
  const foreign=d.lines.find(x=>x.currency==='USD');
  assert.deepEqual([d.net,d.residual,d.unknown,foreign.native,foreign.value],[169,null,1,10,null]);
  d=compareShots([old,{...b,miss:1}]);
  assert.deepEqual([d.plot,d.net,d.assets,d.debt,d.partial],[[],null,null,null,true]);
  old.rows[0].miss=1;
  d=compareShots([old,b]);
  assert.equal(d.lines.find(x=>x.was==='main').native,null);
  assert.deepEqual(compareShots([a,{...a,miss:1},b]).plot,[]);
});
test('中間任一筆隱藏，不能從折線、合計、分別排序還原差額',()=>{
  const mid=structuredClone(a);
  mid.rows[0].hidden=true;
  assert.deepEqual(compareShots([a,mid,b]),{error:'hidden'});
  assert.deepEqual(compareShots([a,b],id=>id==='us'),{error:'hidden'});
});
test('備份檔的快照也會核對日期、原幣、金額、換算、重複列和遮蔽旗標',()=>{
  const item={...a,id:'assetshot_A',kind:'assetshot'};
  assert.equal(checkedBackup({items:[item]}).items[0].rows[1].value,707);
  for(const bad of [{date:'invalid'},{net:Infinity},{rows:[null]},{rows:[a.rows[0],a.rows[0]]},
    {rows:[row('x',10,'pt:代幣')]},{rows:[row('x',10,'USD',NaN)]},{rows:[row('x',10,'USD',7,{hidden:'false'})]}]){
    assert.throws(()=>checkedBackup({items:[{...item,...bad}]}),/資產快照/);
  }
});
test('同日舊版本、其他幣別、已刪除與錯誤日期不重複，現在可另與今日快照比較',()=>{
  const live={...b,id:'live',live:true};
  const old={...b,id:'old',updatedAt:'2026-04-07'};
  const all=[{...b,updatedAt:'2026-04-10'},a,old,{...a,date:'2026-02-31'},{...a,date:'2026-02-13',archived:true},{...a,date:'2026-02-17',deletedAt:'2026-02-20'},{...a,id:'eu',currency:'EUR'}];
  assert.deepEqual(seriesFor(all,'CNY',live).map(x=>x.id),[a.id,b.id,'live']);
  assert.deepEqual(seriesFor(all,'EUR',live).map(x=>x.id),['eu']);
  assert.deepEqual(compareShots([]),{error:'pair'});
});
