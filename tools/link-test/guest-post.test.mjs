// Once a send might have been accepted, no network error, timeout,
// signed-out state or denied room may lead to a second path for the draft.
import assert from 'node:assert/strict';
import {guest,sandbox,response} from './guest-fixture.mjs';
const output={};
for(const status of [200,400,401,403,404,429,500,503]){
  for(const code of ['PGRST202','42883','OTHER']){
    const x=sandbox(),{win}=x;
    win.YowenID={mode:'supabase',session:()=>({id:'A'}),accessToken:async()=>'fixture'};
    win.fetch=async()=>response({code,message:'not deployed'},status);
    x.load('link-api');
    const result=await win.WarmthLink.sendTurn('books','mine','好',1,11,11,11,'once').then(()=>'ok',e=>e.code);
    assert.equal(result==='TURN_MISSING',status===404&&code==='PGRST202',status+' '+code);
  }
}
for(const key of ['new','lost','denied','inactive','missing','missingThenRecall','oldRate','newRate','offline',
    'stale','recalled','noConsent','noFlag','noEpoch','noEnabled','flagOff','swap','bound']){
  const x=await guest({local:true}),L=x.win.WarmthLink,writes=[];
  const fail=code=>{throw Object.assign(Error(code),{code});};
  if(key==='noConsent')x.consent=false;
  if(key==='noFlag')x.consent=undefined;
  if(key==='noEpoch')x.epoch=null;
  if(key==='noEnabled')x.enabled=undefined;
  if(key.startsWith('no')){x.watch.onRev(2);await x.advance(0);}
  if(key==='missingThenRecall')x.refresh=async()=>({messages:x.lookups===2?[{id:12,kind:'system',meta:{recall:11}}]:[]});
  if(key==='oldRate')x.send=async(room,kind,body)=>{
    if(x.sent.length===1)fail('LINK_RATE');
    return {id:12,sender:'member-A',kind,body};
  };
  const args=[];
  L.sendTurn=async(room,role,body,epoch,origin,target,seen,cid)=>{
    writes.push(cid);args.push([room,role,epoch,origin,target,seen]);
    if(key==='inactive')x.user='B';
    if(['missing','missingThenRecall','inactive','oldRate'].includes(key))fail('TURN_MISSING');
    if(key==='lost')fail('NET');
    if(key==='offline')fail('MISSING');
    if(key==='denied')fail('LINK_FORBIDDEN');
    if(key==='newRate'&&writes.length===1)fail('LINK_RATE');
    if(key==='stale')return null;
    return {kind:'bot',sender:'member-A',id:12,cid,body,recalled:key==='recalled',meta:{key:'mine'}};
  };
  if(key==='flagOff'){x.config({every:true,groupRole:{wpm:60}});x.message();await x.advance(230);x.consent=false;x.watch.onRev(2);}
  else if(key==='bound'||key==='swap'){
    x.config({groupRole:{wpm:60}});
    x.win.WarmthGuests.nudge('books',{kind:'text',sender:'friend',id:11,body:'小樺，一起去嗎？'});
    await x.advance(230);
    if(key==='swap')x.config({key:'other'});
  }else x.message();
  await x.advance(16000);
  output[key]={models:x.notes.length,turn:writes.length,legacy:x.sent.length,
    events:x.emitted('sent').length,ids:new Set([...writes,...x.sent]).size};
  assert.ok(args.every(row=>JSON.stringify(row)===JSON.stringify(['books','mine',1,11,11,11])),key+' turn identity');
}
console.log(JSON.stringify(output));
for(const [k,r] of Object.entries(output)){
  const noWrites=k.startsWith('no')||k==='flagOff'||k==='swap';
  assert.equal(r.models,+!k.startsWith('no'),k+' model');
  assert.equal(r.turn,noWrites?0:k==='newRate'?2:1,k+' new route');
  assert.equal(r.legacy,k==='oldRate'?2:k==='missing'?1:0,k+' fallback');
  assert.equal(r.events,+['new','missing','oldRate','newRate','bound'].includes(k),k+' event');
  assert.equal(r.ids,+!noWrites,k+' identity');
}
console.log('✓ 24 種 HTTP 與錯誤碼組合、18 種回合結果，只有明確缺少新函式才允許改走舊路徑');
