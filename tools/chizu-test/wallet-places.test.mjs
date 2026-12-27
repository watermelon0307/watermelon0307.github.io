import test from 'node:test';
import assert from 'node:assert/strict';
import {pinOf,pinKey,normalPlace,placeRows,placeTotals} from '../../chizu/modules/ledger/place-data.mjs';
import {checkedBackup} from '../../chizu/modules/ledger/restore-model.mjs';

const date='2026-12-25',a={id:'a',date,type:'out',amount:90,bookId:'family'};
const pin={lat:25.05,lng:121.55};
const d={kind:'moneyday',id:'moneyday_journal',date,stories:[{id:'a',pin,place:'台北'}]};
test('只取概略位置，不保存精細座標和裝置資訊',()=>{
  const p=pinOf({lat:25.03576,lng:121.53015,from:'GPS',altitude:600});
  assert.deepEqual(p,pin);
  assert.equal(pinKey(pinOf({lat:0,lng:180})),'0,-180');
  for(const v of [null,{...pin,lat:'25.05'},{lat:89,lng:180},{lat:0,lng:190},{...pin,lng:NaN}])assert.equal(pinOf(v),null);
  assert.equal(normalPlace('　臺北Ａ　'),'台北a');
});
test('帳本與個人心得各有標記，只取符合日期和範圍的一份，排除鎖定、私密、移除和轉帳',()=>{
  const other={lat:24.15,lng:120.7};
  const book={...d,bookId:'family',stories:[{id:'a',pin:other,place:'台中'}]};
  const pages=[book,d];
  assert.deepEqual(placeRows([a],pages).map(x=>x.pin),[pin]);
  assert.deepEqual(placeRows([a],pages,'family').map(x=>x.pin),[other]);
  assert.deepEqual(placeRows([a],[d],'family').map(x=>x.pin),[null]);
  assert.deepEqual(placeRows([a],[book]).map(x=>x.pin),[other]);
  assert.equal(placeRows([a],[{...d,date:'2026-12-24'}])[0].pin,null);
  assert.equal(placeRows([a],[{...d,bookId:'trip'}])[0].pin,null);
  for(const k of ['secret','locked','deletedAt']){
    assert.equal(placeRows([a],[{...d,[k]:true}])[0].pin,null);
    assert.equal(placeRows([{...a,[k]:true}],pages).length,0);
  }
  assert.equal(placeRows([{...a,type:'move'},{...a,type:'in'},{...a,adjust:true}],pages).length,0);
});
test('合併同一區，分攤額按傳入換算值計算，缺匯率仍保留筆數',()=>{
  const rows=placeRows([a,{...a,id:'b'},{...a,id:'c'}],[{...d,stories:[...d.stories,{id:'b',pin,place:'店家'}]}]);
  const r=placeTotals(rows,x=>x.id==='a'?x.amount/2:null);
  assert.deepEqual([r.count,r.miss,r.amount,r.points.length],[2,1,45,1]);
  const [point]=r.points;
  assert.deepEqual([point.amount,point.miss,point.rows.length],[45,1,2]);
  assert.deepEqual([...point.names],['台北','店家']);
});
test('還原舊心得與位置，拒絕帶精細定位、額外識別資訊或無效位置的備份',()=>{
  const record=checkedBackup({items:[{...d,pin:'0000',metadata:{pin:'0000'}}]}).items[0];
  assert.deepEqual(record.stories,d.stories);
  assert.ok(!('pin' in record)&&!('pin' in record.metadata));
  assert.deepEqual(checkedBackup({items:[record]}).items[0],record);
  assert.equal(placeRows([a],[record])[0].pin.lat,pin.lat);
  assert.doesNotThrow(()=>checkedBackup({items:[{...d,stories:[{id:'a',place:'台北'}]}]}));
  for(const bad of [{...pin,lat:25.000012},{...pin,gps:'raw'},{lat:-100,lng:100}])
    assert.throws(()=>checkedBackup({items:[{...d,stories:[{id:'a',pin:bad}]}]}),/消費心得及位置/);
});
