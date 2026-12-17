import assert from 'node:assert/strict';
import {guest,response,deferred} from './guest-fixture.mjs';
const rows={};
for(const key of ['before','model','typed','cleared','recheck','lost','membership','consent','observedRev','pendingRev','permissionError','rateRecall','backlog','channel','rate','inactive','late','covered','replaced','fresh']){
  const x=await guest({local:true}),pending=deferred();
  if(!x.watch)throw Error('guest did not start');
  if(['model','late','covered','consent','membership','replaced'].includes(key))x.local=()=>pending.promise;
  if(key==='observedRev')x.refresh=async()=>{x.epoch=2;return {messages:[],rev:2};};
  if(key==='permissionError')x.refresh=async()=>{x.win.WarmthLink.room=async()=>{throw Error('offline');};return {messages:[],rev:2};};
  if(key==='backlog')x.refresh=async()=>({messages:[],more:true});
  if(key==='rateRecall')x.refresh=async()=>({messages:x.lookups>1?[{id:12,kind:'system',meta:{recall:11}}]:[]});
  if(key==='rate'||key==='rateRecall'){
    x.send=async()=>{throw Object.assign(new Error('slow'),{code:'LINK_RATE'});};
  }
  if(key==='recheck')x.refresh=async()=>({messages:[{id:12,kind:'system',meta:{recall:11}}]});
  if(key==='lost')x.refresh=async()=>{throw Error('offline');};
  if(key==='inactive')x.send=()=>pending.promise;
  x.message();
  if(key==='before')x.recall();
  await x.advance(['rate','inactive'].includes(key)?2200:740);
  if(key==='cleared')x.watch.onClear(11);
  if(key==='pendingRev'){
    x.win.WarmthLink.room=()=>pending.promise;
    x.watch.onRev(2);await x.advance(2200);
    x.enabled=false;
    pending.resolve({rev:2,kind:'direct',guests:[{key:'mine',name:'小樺',mine:true,owner:'member-A'}]});
  }
  if(['model','typed','rate'].includes(key))x.recall();
  if(key==='channel')x.user='B';
  if(key==='covered')x.watch.onMessages([{id:12,kind:'bot',sender:'member-A',cid:'away:11:11',meta:{key:'mine'}}]);
  if(['consent','membership'].includes(key)){
    x.epoch=2;
    if(key==='consent')x.enabled=false;
    x.watch.onRev(2);
  }
  if(key==='replaced')x.config({charId:'other'});
  if(['late','inactive'].includes(key))await x.switchTo('B');
  await x.advance(0);
  if(key==='inactive')pending.resolve({id:13,kind:'bot',sender:'member-A',body:'舊回執'});
  else pending.resolve(response({text:'好',seen:11,epoch:1}));
  await x.advance(9500);
  rows[key]={writes:x.sent.length,generations:x.notes.length,events:x.emitted('sent').length,
    typing:x.win.WarmthGuests.typing('books'),aborted:!!x.notes[0]?.signal?.aborted};
}
// Turning off and on again must not resume an old answer. A separate
// later message can still start a clean response under the new epoch.
{
  const x=await guest({local:true});
  x.message();await x.advance(640);
  x.enabled=false;x.watch.onRev(2);await x.advance(0);
  x.enabled=true;x.epoch=3;x.watch.onRev(3);await x.advance(2000);
  const older=x.sent.length;
  x.local=async()=>response({text:'新',seen:14,epoch:3});
  x.message(14);await x.advance(11000);
  rows.restart={older,newer:x.sent.length,models:x.notes.length};
}
{
  const x=await guest({local:true});
  x.send=async(room,kind,body,opts,id)=>{
    if(x.sent.length===1)throw Object.assign(Error('slow'),{code:'LINK_RATE'});
    return {id:15,kind:'bot',sender:'member-A',body};
  };
  x.message();await x.advance(10000);
  rows.rateOK={attempts:x.sent.length,once:new Set(x.sent).size,events:x.emitted('sent').length};
}
console.log(JSON.stringify(rows));
for(const [key,row] of Object.entries(rows)){
  if(!('writes' in row))continue;
  assert.equal(row.generations,key==='before'?0:1,key+' model');
  assert.equal(row.writes,+['fresh','rate','rateRecall','inactive'].includes(key),key+' delayed write');
  assert.equal(row.events,+(key==='fresh'),key+' event');
  assert.equal(row.typing,'',key+' still typing');
  if(['model','late','covered','consent','membership'].includes(key))assert.ok(row.aborted,key+' reader');
}
assert.deepEqual(rows.restart,{older:0,newer:1,models:2});
assert.deepEqual(rows.rateOK,{attempts:2,once:1,events:1});
console.log('✓ 角色排程、打字、確認、重試均重新核對原訊息、成員及授權；新訊息能重新啟動');
