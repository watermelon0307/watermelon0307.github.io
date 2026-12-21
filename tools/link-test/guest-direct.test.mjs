import assert from 'node:assert/strict';
import {guest,response} from './guest-fixture.mjs';

const mine={owner:'member-A',name:'小樺',key:'mine'};
const other={...mine,owner:'friend'}, twin={...mine,owner:'friend-2'};
const text=(to,body='選哪本？')=>({id:11,sender:'friend',kind:'text',body,meta:{to_guest:to}});
for (const every of [false,true]){
  for(const to of [mine,other,{...mine,key:'old'},{...mine,name:'舊名'},{}]){
    const x=await guest({local:true,others:[other,twin]});
    x.config({every});
    const m=text(to,to===mine?'選哪本？':'小樺，選哪本？');
    x.watch.onMessages([m]);
    await x.advance(49);
    const expected=Number(to===mine);
    assert.equal(x.notes.length,expected,'only the selected seat, without a rank delay');
    await x.advance(18000);
    assert.equal(x.sent.length,expected);
    assert.equal(x.notes.length,expected);
  }
  const x=await guest({local:true,others:[other]});
  x.config({every});
  x.watch.onMessages([{id:14,sender:'friend',kind:'bot',body:'小樺，接著你說。',meta:{answered:12,key:other.key}}]);
  await x.advance(15000);
  assert.equal(x.notes.length,0,'a directed answer closes the turn');
  const p=x.win.WarmthGuests.roomContext('books','reader',1,[
    {id:13,member:'friend',text:'小樺',to_me:false},{id:15,member:'friend',text:'書',to_me:true}]);
  assert(p && p.addressed[15] && !p.addressed[13]);
}
for(const to of [mine,other,twin]){
  const x=await guest({local:true,others:[twin,other]});
  x.cards=[other,twin].map(c=>({...c,every:true}));
  x.ask=async()=>response({skip:true});
  const m={...text(to,'小樺和小樺，晚安'),sender:mine.owner};
  x.win.WarmthGuests.nudge('books',m,{replyOwner:other.owner,replyKey:other.key});
  await x.advance(15000);
  assert.deepEqual(x.requests.map(r=>r.body.owner),to===mine?[]:[to.owner]);
}
console.log('✓ Never confuse same-name guests or keys, override every/quotes, no cascade or fan-out to away models');
