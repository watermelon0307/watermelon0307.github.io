import assert from 'node:assert/strict';
import {guest,response,deferred} from './guest-fixture.mjs';
const rows={};
for(const key of ['before','model','typed','cleared','recheck','lost','membership','consent','observedRev','pendingRev','permissionError','rateRecall','backlog','channel','rate','inactive','late','covered','replaced','fresh']){
  const x=await guest({local:true}),pending=deferred();
  if(['typed','cleared','pendingRev','channel'].includes(key))x.config({groupRole:{wpm:60}});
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
  await x.advance(['rate','inactive'].includes(key)?2200:240);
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
  x.config({groupRole:{wpm:60}});
  x.message();await x.advance(240);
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

// A saved brief must be scoped to the signed-in member, active group and
// exact invitation. A bad record must stop a turn, not reveal a longer bio.
{
  const x=await guest({local:true,others:[]}),G=x.win.WarmthGuests;
  const cfg={key:'mine',charId:'reader'},slot='warmth.local.link.role.member-A.books';
  const bio='在手作社只摺紙船';
  const profile={brief:bio,style:'熱心',wpm:0,ties:{}};
  const read=()=>G.roomContext('books','reader',1);
  assert(G.localProfile('member-A','books',cfg,profile));
  assert(G.localProfile('member-A','poetry',cfg,{...profile,brief:'在詩社讀宋詞'}));
  assert.equal(read().brief,bio);
  assert.equal(read().style,'熱心');
  assert.doesNotMatch(JSON.stringify(read()),/宋詞/);
  assert.doesNotMatch(x.win.localStorage.getItem('warmth.link.guest.member-A'),/摺紙船/);
  assert.equal(G.localProfile('member-B','books',cfg),null);
  assert.equal(G.localProfile('member-A','books',{...cfg,key:'changed'}),null);
  assert.equal(G.localProfile('member-A','books',{...cfg,charId:'another'}),null);
  for(const brief of ['','  ',null,false,{},'紙'.repeat(241),'\ud800','\u202e','\u0000']){
    assert.equal(G.localProfile('member-A','books',cfg,{...profile,brief}),false);
    assert.equal(read().brief,bio);
  }
  const hold=deferred();
  x.local=()=>hold.promise;
  x.message();await x.advance(240);
  assert.equal(x.notes.length,1);
  x.config({groupRole:{...profile,brief:'改去做紙飛機'}});
  G.profileChanged('books');
  assert(x.notes[0].signal.aborted);
  hold.resolve(response({text:'舊稿',seen:11,epoch:1}));
  await x.advance(2500);
  assert.equal(x.sent.length,0);
  for(const invalid of ['{','null',JSON.stringify({...cfg,profile:{brief:''}}),JSON.stringify(cfg)]){
    x.win.localStorage.setItem(slot,invalid);
    assert.equal(G.localProfile('member-A','books',cfg),undefined);
    assert.equal(read(),null);
  }
  x.message(15);await x.advance(2500);
  assert.equal(x.notes.length,1);
  assert.equal(x.sent.length,0);
  const revocations=[];
  const rpc=x.win.WarmthLink.rpc;
  x.win.WarmthLink.rpc=async (op,d)=>{
    if(op!=='guest_review')return rpc(op,d);
    revocations.push({...d});
    return {away:false};
  };
  x.win.localStorage.setItem('warmth.link.card.member-A',JSON.stringify({books:'?'}));
  await G.sync();await x.advance(0);
  assert.deepEqual(revocations,[{p_room:'books',p_owner:'member-A',p_key:'mine',p_op:'stop'}]);
  assert.equal(read(),null);
  const other=await guest({local:true});
  other.config({groupRole:profile});
  assert.equal(other.win.WarmthGuests.roomContext('books','reader',1).brief,undefined);
}
// Only the current room/profile/epoch may supply the model with group
// cues. Identically named members keep independent notes across renames.
{
  const x=await guest({local:true}),G=x.win.WarmthGuests,L=x.win.WarmthLink;
  const a={id:'member-A',nickname:'小夏',joined_at:'j-a',me:true,remark:'私下備註'},
    b={id:'friend',nickname:'小夏',joined_at:'j-b',owner:true,friend:true},
    c={id:'peer-3',nickname:'小夏',joined_at:'j-c'},
    d={id:'blocked',nickname:'已封鎖',blocked:true};
  const members=[a,b,c,d],info={...await L.room(),me:{id:a.id},members};
  L.room=async()=>info;
  const peers=G.roomPeers(info);
  assert.equal(peers.length,4);
  const collision=G.roomPeers({members:[a,b,{id:'suffix',nickname:'小夏（成員2）'},{id:'hidden',nickname:'小\u200b夏'}],
    guests:[{owner:b.id,key:'copy',name:'小夏'}]});
  assert.equal(collision.length,5);
  assert.equal(new Set(collision.map(p=>p.label.normalize('NFKC').replaceAll('\u200b',''))).size,5);
  assert.equal(peers[3].by,peers[1].label);
  assert.equal(new Set(peers.map(p=>p.label)).size,4);
  const profile={style:'說話很輕',ties:Object.fromEntries(peers.map((p,i)=>[p.key,'對象'+i]))};
  const books={key:'mine',charId:'reader',groupRole:{style:'其他裝置的稱呼'}};
  x.win.localStorage.setItem('warmth.link.guest.member-A',JSON.stringify({books}));
  assert.equal(G.roomContext('books','reader',1).style,'','ignore settings supplied by restored data');
  x.config({groupRole:profile});
  assert.equal(G.localProfile('member-A','other',books),null);
  assert.equal(G.localProfile('member-A','books',{...books,charId:'another'}),null);
  assert.equal(G.localProfile('member-A','books',{...books,key:'new-invite'}),null);
  assert.equal(G.localProfile('member-B','books',books),null);
  assert.doesNotMatch(x.win.localStorage.getItem('warmth.link.guest.member-A'),/對象|說話很輕/);
  x.watch.onRev(2);await x.advance(0);
  const read=()=>G.roomContext('books','reader',1);
  x.watch.onMessages([
    {id:10,sender:b.id,kind:'text',body:'私人測試'},
    {id:11,sender:c.id,kind:'text',body:'小樺，星期天呢？',reply:10},
    {id:12,sender:b.id,kind:'bot',meta:{key:'cloud'},body:'看看天氣'},
    {id:13,sender:d.id,kind:'text',body:'不應匹配'}
  ]);
  const ctx=read();
  assert.equal(ctx.cast[0].me,true);
  assert.equal(ctx.cast[0].host,false);
  assert.equal(ctx.cast[1].host,true);
  assert.deepEqual({...ctx.authors},{10:1,11:2,12:3});
  assert.deepEqual({...ctx.replies},{11:10});
  assert.deepEqual({...ctx.addressed},{11:true});
  assert.equal(ctx.cast[3].tie,'對象3');
  const slots=G.roomContext('books','reader',1,[],[
    {owner:b.id,key:'cloud'}, {owner:c.id,key:'cloud'}, {owner:b.id,key:'new'},
    {name:peers[3].name}, null
  ]);
  assert.deepEqual(Array.from(slots.roster),[3,-1,-1,-1,-1]);
  assert.doesNotMatch(JSON.stringify(slots),/member-A|friend|peer-3|cloud|私下備註|j-b/);
  assert.doesNotMatch(JSON.stringify(ctx),/member-A|friend|peer-3|私人測試|私下備註|已封鎖|j-b/);
  b.nickname='夏日';
  x.watch.onRev(3);
  assert.equal(read(),null,'refresh is unresolved');
  await x.advance(0);
  assert.equal(read().cast[1].tie,'對象1','keep ties when display name changes');
  b.joined_at='j-new';x.watch.onRev(4);await x.advance(0);
  assert.equal(read().cast[1].tie,'');
  assert.equal(read().cast[3].tie,'','a guest attached to a new seat cannot inherit an old tie');
  assert.equal(G.roomContext('other','reader',1),null);
  assert.equal(G.roomContext('books','other',1),null);
  assert.equal(G.roomContext('books','reader',2),null);
  x.consent=false;x.watch.onRev(5);await x.advance(0);assert.equal(read(),null);
  await x.switchTo('B');assert.equal(read(),null);
}
for(const phase of ['generating','typing','checking','retry']){
  const x=await guest({local:true}),hold=deferred();
  x.config({groupRole:{style:'原本的聲線',wpm:phase==='typing'?60:0}});
  if(phase==='generating')x.local=()=>hold.promise;
  if(phase==='checking')x.refresh=()=>hold.promise;
  if(phase==='retry')x.send=async()=>{throw Object.assign(Error('slow'),{code:'LINK_RATE'});};
  x.message();await x.advance(220);
  assert.equal(x.notes.length,1);
  x.config({groupRole:{style:'新聲線'}});
  if(phase==='typing'){
    const ev=new Event('storage');ev.key='warmth.local.link.role.member-A.books';x.win.dispatchEvent(ev);
  }else x.win.WarmthGuests.profileChanged('books');
  assert.equal(x.win.WarmthGuests.typing('books'),'');
  assert.equal(x.notes[0].signal.aborted,true);
  hold.resolve(phase==='checking'?{messages:[]}:response({text:'舊設定',seen:11,epoch:1}));
  await x.advance(15000);
  assert.equal(x.sent.length,phase==='retry'?1:0,phase);
  assert.equal(x.emitted('sent').length,0,phase);
}
console.log('✓ 同名成員、改名、退群重進、封鎖、換帳號和設定變更都不會沿用錯誤關係或舊草稿');
