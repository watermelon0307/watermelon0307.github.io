// 新舊伺服器混用時，已取得版本的草稿不可以在失敗後降級重送。
import assert from 'node:assert/strict';
import {guest,response,deferred} from './guest-fixture.mjs';

const stamp='01'.repeat(32);
for (const outcome of ['fast','missing','denied','lost','changed','newer','recalled','late','retry','invalid','stop']){
  const x=await guest({local:true});
  const L=x.win.WarmthLink;
  let old=0;
  const calls=[],gate=deferred();
  x.local=async r=>response({text:'看那邊。',epoch:1,seen:r.body.messageId,stamp:outcome==='invalid'?'bad':stamp});
  L.sendTurn=async()=>{old++;return null;};
  L.sendChecked=async(room,key,body,epoch,origin,target,seen,cid,version)=>{
    calls.push([room,key,epoch,origin,target,seen,cid,version]);
    const fail=code=>{throw Object.assign(Error(code),{code});};
    if(outcome==='missing')fail('TURN_MISSING');
    if(outcome==='denied')fail('LINK_FORBIDDEN');
    if(outcome==='lost')fail('NET');
    if(outcome==='retry'&&calls.length===1)fail('LINK_RATE');
    if(outcome==='stop')await gate.promise;
    if(outcome==='changed'||outcome==='recalled'||(outcome==='newer'&&calls.length===1))return {stale:true};
    if(outcome==='late'&&calls.length===1){await gate.promise;return {stale:true};}
    return {id:13,kind:'bot',body,cid,meta:{key:'mine'},sender:'member-A'};
  };
  if(outcome==='recalled')x.history=[{id:12,kind:'system',meta:{recall:11}}];
  if(outcome==='newer')x.history=[{id:12,sender:'friend',kind:'text',body:'小樺，這邊呢？'}];
  x.message();await x.advance(60);
  if(outcome==='stop')await x.switchTo('B');
  if(outcome==='late')x.message(12);
  gate.resolve();
  await x.advance(18000);
  assert.equal(x.lookups,Number(['changed','recalled','newer','late','retry','invalid'].includes(outcome)),outcome+' refreshes');
  assert.equal(x.notes.length,['newer','late'].includes(outcome)?2:1,outcome+' models');
  assert.equal(old,Number(outcome==='invalid'),outcome+' old route');
  assert.equal(x.sent.length,0,outcome+' fallback');
  assert.equal(calls.length,outcome==='invalid'?0:['newer','late','retry'].includes(outcome)?2:1,outcome+' writes');
  assert.equal(x.emitted('sent').length,Number(['fast','newer','late','retry'].includes(outcome)),outcome+' emitted');
  if(calls.length){
    assert.deepEqual(calls[0],['books','mine',1,11,11,11,'client',stamp]);
    if(outcome==='retry')assert.deepEqual(calls[0],calls[1]);
    if(['newer','late'].includes(outcome))assert.deepEqual(calls[1],['books','mine',1,11,12,12,'client',stamp]);
  }
}
console.log('✓ 有效版本省掉送出前重讀，失敗不降級，撤回不送，收到新點名更新回覆，重試沿用編號');

{
  const x=await guest({local:true}),writes=[];
  x.local=async r=>response({text:'好',epoch:1,seen:r.body.messageId,stamp});
  x.win.WarmthLink.sendChecked=async(...args)=>{
    writes.push(args[7]);
    return writes.length===1?{retryMs:320}:{id:12,sender:'member-A',kind:'bot',cid:args[7],meta:{key:'mine'}};
  };
  x.message();await x.advance(367);
  assert.equal(writes.length,1);
  await x.advance(1);
  assert.deepEqual(writes,['client','client']);
  assert.equal(x.notes.length,1);
  assert.equal(x.emitted('sent').length,1);
  assert.equal(x.lookups,1);
}
console.log('✓ 跨裝置接手時只等剩下的冷卻，送出前再確認一次');
const peer={key:'cloud',name:'阿青',owner:'friend'};
for(const [mode,body,immediate] of [[false,'讀書會開始了',true],[true,'讀書會開始了',false],
    [null,'讀書會開始了',false],[false,'阿青，讀書會開始了',false],[false,'阿青、小樺，一起去嗎？',false]]){
  const x=await guest({local:true,others:[peer]});
  x.config({every:true});
  const L=x.win.WarmthLink,rpc=L.rpc;
  L.rpc=async(name,args)=>name==='ai'?{...await rpc(name,args),guests:[{...peer,every:mode}]}:rpc(name,args);
  x.watch.onRev(2);await x.advance(0);
  x.watch.onMessages([{id:11,kind:'text',sender:'reader',body}]);
  await x.advance(60);
  assert.equal(x.notes.length,Number(immediate),body+' '+mode);
  if(body.includes('小樺')){
    x.local=async()=>response({text:'先看封面。',seen:12,epoch:1});
    x.watch.onMessages([{id:12,kind:'bot',sender:'friend',meta:{key:'cloud'},body:'我想先看目錄。'}]);
    await x.advance(10);
    assert.equal(x.notes.length,1);
    assert.equal(x.notes[0].body.origin,11,'前一位回完就接話，保留點名的人');
    assert.equal(x.notes[0].body.messageId,11);
  }
}
{
  const x=await guest({local:true,others:[peer]});
  x.config({every:true});
  x.local=async()=>response({text:'好。',seen:12,epoch:1});
  x.watch.onMessages([{id:11,sender:'reader',kind:'text',body:'阿青、小樺，大家今天讀什麼？'},
    {id:12,kind:'bot',sender:'friend',meta:{key:'cloud'},body:'我先讀短篇。'}]);
  await x.advance(10);
  assert.deepEqual(x.notes.map(r=>r.body.origin),[11],'同批送達也保留點名的人並立即接話');
  assert.equal(x.sent.length,1);
}
console.log('✓ 略過已知不接話的候位，保留未知狀態及明確點名的順序');

// The queue and split timing are device local. No network polling while waiting.
for (const [wpm,deadline] of [[0,3300],[60,9000],[80,9000]]) {
  const x=await guest({local:true,others:[peer]});
  x.config({groupRole:{wpm}});
  x.local=async r=>response({text:'水',epoch:1,seen:r.body.messageId,stamp});
  x.watch.onMessages([{id:11,kind:'text',sender:'reader',body:'阿青、小樺，這個呢？'}]);
  await x.advance(deadline-1);
  assert.equal(x.notes.length,0);
  await x.advance(1);
  assert.deepEqual(x.notes.map(r=>r.body.guestKey),['mine']);
  assert.equal(x.notes.length,1);
}
{
  const x=await guest({local:true,others:[{key:'mine',name:'阿青',owner:'friend'}]});
  const G=x.win.WarmthGuests;
  x.local=r=>new Promise(ok=>x.win.setTimeout(()=>ok(response({text:'涼風',modelMs:152,seen:12,epoch:1,stamp})),212));
  x.win.WarmthLink.sendChecked=async(...args)=>new Promise(ok=>x.win.setTimeout(()=>ok({
    id:13,sender:'member-A',kind:'bot',meta:{key:'mine'},cid:args[7]
  }),45));
  x.watch.onMessages([{id:11,kind:'text',sender:'reader',body:'阿青、小樺，今天的天氣如何？'}]);
  await x.advance(350);
  assert.equal(x.notes.length,0);
  x.watch.onMessages([{id:12,kind:'bot',meta:{key:'mine'},sender:'friend',body:'微風'}]);
  await x.advance(256);
  assert.equal(G.timing('books','member-A','mine'),null);
  await x.advance(1);
  assert.deepEqual({...G.timing('books','member-A','mine')},{queue:350,prepare:60,model:152,wait:0,post:45,total:607});
  assert.equal(G.timing('books','member-B','mine'),null);
  assert.equal(G.timing('books','member-A','other'),null);
  assert.equal(x.notes[0].body.origin,11);
  x.enabled=false;x.watch.onRev(2);await x.advance(0);
  assert.equal(G.timing('books','member-A','mine'),null);
}
console.log('✓ 不同邀請人用同一代號按發言身分排隊，最快模式縮短點名等候，授權變動會清除分段耗時');

for (const [author,n] of [['friend',2],['different',1]]) {
  const x=await guest({local:true}), gate=deferred();
  x.local=async r=>{
    if(r.body.messageId===11)await gate.promise;
    return response({text:'一起去書店吧。',epoch:1,seen:r.body.messageId,stamp});
  };
  x.win.WarmthLink.sendChecked=async(...args)=>({id:13,sender:'member-A',kind:'bot',meta:{key:'mine'},cid:args[7]});
  x.message();await x.advance(60);
  x.watch.onMessages([{id:12,kind:'text',sender:author,body:'我想去找一本書。'}]);
  gate.resolve();await x.advance(200);
  assert.equal(x.notes.length,n);
  assert.ok(x.notes.every(r=>r.body.origin===11));
  assert.equal(x.notes.at(-1).body.messageId,n===2?12:11);
  assert.equal(x.emitted('sent').length,1);
}
console.log('✓ 補充內容只認同一位點名者，保留原點名，其他人的普通插話不會多叫模型');
