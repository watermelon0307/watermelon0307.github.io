// Control the time between lookup, reply, retry and delivery. Providers
// deliberately complete after cancellation in several of these cases.
import assert from 'node:assert/strict';
import {guest,deferred,response} from './guest-fixture.mjs';
const results={};
for(const phase of ['queued','cards','credentials','inFlight','failure','oldMissing','retry','refresh','logout','roundTrip','directSwitch']){
  const x=await guest(),hold=deferred();
  if(phase==='cards')x.cards=hold.promise;
  if(phase==='credentials')x.issue=()=>hold.promise;
  if(['inFlight','failure','oldMissing'].includes(phase))x.ask=()=>hold.promise;
  if(['retry','refresh'].includes(phase))x.ask=async()=>response({again:1400});
  if(phase==='refresh')x.refresh=()=>hold.promise;
  x.nudge();
  await x.advance(['queued','cards','logout','roundTrip','directSwitch'].includes(phase)?(phase==='cards'?200:159):810);
  const started=x.requests.length;
  if(phase==='directSwitch')x.user='B';
  else await x.switchTo(phase==='logout'?'':'B');
  if(phase==='roundTrip')await x.switchTo('A');
  if(phase==='cards')hold.resolve([{key:'cloud',owner:'friend',every:true}]);
  if(phase==='credentials')hold.resolve('fixture-A');
  if(phase==='refresh')hold.resolve({messages:[]});
  if(phase==='inFlight')hold.resolve(response({msg:{id:19,body:'舊的回執'}}));
  if(phase==='failure'||phase==='oldMissing')hold.resolve(response({error:'old'},phase==='failure'?429:404));
  await x.advance(8000);
  const extra=x.requests.length-started,events=x.events.length;
  const aborted=!!x.requests[0]?.signal?.aborted;
  if(phase==='oldMissing'){
    x.ask=async()=>response({msg:{id:22,body:'新的回執'}});
    x.nudge(22);await x.advance(1200);
  }
  results[phase]={started,extra,events,aborted,after:x.requests.length};
}
// A suspended, superseded request must never clear a new account's
// indicator or emit its delayed message into another room/session.
{
  const x=await guest(),one=deferred(),two=deferred();
  x.ask=()=>one.promise;
  x.nudge();
  await x.advance(2100);
  const before=x.win.WarmthGuests.typing('books');
  await x.switchTo('B');
  x.ask=()=>two.promise;
  x.nudge(13);
  await x.advance(2100);
  one.resolve(response({msg:{id:21,body:'舊'}}));
  await x.advance(0);
  const during=x.win.WarmthGuests.typing('books');
  two.resolve(response({msg:{id:23,body:'新'}}));
  await x.advance(0);
  results.typing={before,during,end:x.win.WarmthGuests.typing('books'),ids:x.emitted('sent').map(e=>e.detail.msg.id)};
}
{
  const x=await guest();
  for(let i=0;i<9;i++)x.nudge();
  await x.advance(1400);
  const first=x.requests.length;
  for(let i=0;i<8;i++)x.nudge();
  await x.advance(800);
  await x.switchTo('B');
  x.nudge();await x.advance(1000);
  results.valid={first,users:x.requests.map(q=>q.user),sent:x.emitted('sent').length};
}
{
  const x=await guest();
  x.ask=async()=>response({again:1000});
  x.nudge();await x.advance(12000);
  results.backoff={requests:x.requests.length,reads:x.lookups,events:x.events.length};
}
console.log(JSON.stringify(results));
for(const [k,r] of Object.entries(results)){
  if(!('extra' in r))continue;
  assert.equal(r.started,+['inFlight','failure','oldMissing','retry','refresh'].includes(k),k+' test phase');
  assert.equal(r.extra,0,k+' crossed account boundary');
  assert.equal(r.events,0,k+' leaked events');
  if(['inFlight','failure','oldMissing'].includes(k))assert.ok(r.aborted,k+' request not stopped');
}
assert.equal(results.oldMissing.after,2);
assert.deepEqual(results.typing,{before:'阿青',during:'阿青',end:'',ids:[23]});
assert.deepEqual(results.valid,{first:1,users:['A','B'],sent:2});
assert.deepEqual(results.backoff,{requests:4,reads:3,events:0});
console.log('✓ 切換帳號或登出會取消舊代回覆、重試與延遲通知，同一觸發只送一次，新帳號仍能正常使用');
