// Hold the other guest's turn until just before its reservation expires.
// Use an explicit paced draft when testing updates during composition.
import assert from 'node:assert/strict';
import {guest,response,deferred} from './guest-fixture.mjs';
const rows={};
const trigger={kind:'text',id:11,sender:'person',body:'明天去哪裡？'};
const peer={id:12,sender:'friend',kind:'bot',meta:{key:'cloud'},body:'一起去看展'};
async function group(){
  const x=await guest({local:true});
  x.config({every:true});
  x.local=async r=>response({text:'好',seen:r.body.messageId,epoch:1});
  x.send=async(room,kind,body)=>({kind,id:20,body,sender:'member-A',meta:{key:'mine'}});
  return x;
}
function record(x,values={}){
  return {targets:x.notes.map(r=>r.body.messageId),writes:x.sent.length,events:x.emitted('sent').length,...values};
}
for(const key of ['second','alone','called','quoted','cancel','recall','replace','toggle','revoke','cutoff','otherDevice','duplicate']){
  const x=await group();
  const send=m=>x.watch.onMessages([structuredClone(m)]);
  if(key==='quoted')send({...peer,id:10,sender:'member-A',meta:{key:'mine'}});
  send(key==='called'?{...trigger,body:'小樺，明天去哪裡？'}:key==='quoted'?{...trigger,reply:10}:trigger);
  await x.advance(2100);
  const early=x.sent.length;
  if(key==='cancel')await x.switchTo('B');
  if(key==='recall')x.recall();
  if(key==='replace')x.config({charId:'new',every:true});
  if(key==='toggle')x.config({every:false});
  if(key==='revoke'){x.enabled=false;x.watch.onRev(2);}
  if(key==='cutoff')x.watch.onClear(11);
  if(key==='otherDevice')send({...peer,meta:{key:'mine'},sender:'member-A'});
  await x.advance(2299);  // the first role is still composing
  const before=x.notes.length;
  if(key==='second'||key==='duplicate'){
    send(peer);
    if(key==='duplicate'){send(peer);send(trigger);}
  }
  await x.advance(20000);
  rows[key]=record(x,{before,early});
}
// A slow reader must not use an obsolete draft if two replies arrive
// within one typing interval or if four turns have already elapsed.
for(const key of ['changedAgain','fourth','sameRole','duringCheck','whileRetry','backlogOutOfOrder']){
  const x=await group(),hold=deferred();
  if(!['duringCheck','whileRetry'].includes(key))x.config({every:true,groupRole:{wpm:60}});
  if(key==='whileRetry')x.send=async(room,kind,body)=>{
    if(x.sent.length===1)throw Object.assign(Error('slow'),{code:'LINK_RATE'});
    return {id:19,kind,body,sender:'member-A',meta:{key:'mine'}};
  };
  if(key==='duringCheck')x.refresh=()=>hold.promise;
  x.message();await x.advance(200);
  if(key==='duringCheck'){
    await x.advance(2000);
    x.watch.onMessages([peer]);
    hold.resolve({messages:[peer]});
  }else if(key==='whileRetry'){
    await x.advance(2000);
    x.history=[peer];
  }else if(key==='backlogOutOfOrder'){
    x.watch.onMessages([{...peer,id:14},{...peer,id:13},peer]);
  }else{
    x.watch.onMessages([peer]);await x.advance(50);
    if(key==='changedAgain')x.watch.onMessages([{...peer,id:13}]);
    if(key==='sameRole')x.watch.onMessages([{...peer,id:13,sender:'member-A',meta:{key:'mine'}}]);
    if(key==='fourth')x.watch.onMessages([13,14,15].map(id=>({...peer,id})));
  }
  await x.advance(50000);
  rows[key]=record(x);
  if(key==='duringCheck')assert.deepEqual(x.notes.map(r=>[r.body.origin,r.body.messageId]),[[11,11],[11,12]]);
}
console.log(JSON.stringify(rows));
for(const key of ['second','duplicate']){
  assert.equal(rows[key].before,0,key+' must wait for the earlier guest');
  assert.deepEqual(rows[key].targets,[12]);
  assert.equal(rows[key].events,1);
}
assert.deepEqual(rows.alone.targets,[11]);
assert.equal(rows.alone.events,1);
for(const key of ['called','quoted'])assert.equal(rows[key].early,1,key);
for(const key of ['cancel','recall','replace','toggle','revoke','cutoff','otherDevice'])assert.equal(rows[key].writes,0,key);
for(const key of ['fourth','sameRole'])assert.equal(rows[key].events,0,key);
for(const key of ['changedAgain','duringCheck','backlogOutOfOrder']){
  assert.equal(rows[key].events,1,key);
  assert.equal(rows[key].targets.at(-1),key==='duringCheck'?12:key==='changedAgain'?13:14,key+' latest');
}
assert.deepEqual(rows.whileRetry,{targets:[11,12],writes:2,events:1});
console.log('✓ 輪流發言、引用、設定更改、跨裝置代答、撤回、補抓及連續四句上限');
