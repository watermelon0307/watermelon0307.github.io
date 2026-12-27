import assert from 'node:assert/strict';
import {sandbox,deferred,response} from './guest-fixture.mjs';

// Realtime listeners, delayed socket creation and polling must all
// retire on a change to the login generation, including A → B → A.
async function environment(){
  const x=sandbox(), {win}=x;
  Object.assign(x,{user:'A',requests:[],topics:[],listeners:0,closed:0,wakes:[],
    async subscribe(cb){
      x.topics.push(cb);x.listeners++;
      return ()=>{x.closed++;};
    },
    async reply(name){
      return response(name==='messages'?{messages:[{sender:'friend',kind:'text',id:41}],rev:1}:
        name==='rooms'?{rooms:[]}:name==='requests'?{incoming:[]}:true);
    },
    change(user){x.user=user;win.WarmthLink.bindInbox();}});
  x.doc.documentElement={classList:{contains:()=>false}};
  win.YowenID={mode:'supabase',session:()=>x.user?{id:x.user}:null,accessToken:async()=>x.user,
    provider:async()=>({watchFriends:cb=>x.subscribe(cb)})};
  win.fetch=async(url,options)=>{
    const name=url.split('warmth_link_')[1];x.requests.push(name);return x.reply(name);
  };
  x.load('link-api');
  return x;
}
const cases={};
for(const key of ['switch','roundTrip','logout','delayed','stopped','forbidden']){
  const x=await environment(),L=x.win.WarmthLink,sub=deferred();
  if(key==='delayed'){
    x.subscribe=async cb=>{x.topics.push(cb);x.listeners++;await sub.promise;return ()=>{x.closed++;};};
  }
  if(key==='forbidden')x.reply=async()=>response({message:'LINK_FORBIDDEN: 群組已結束'},400);
  const stops=[];
  stops.push(L.watchRoom('books',{first:10,onMessages:()=>x.wakes.push('room'),onGone:()=>x.wakes.push('gone')}).stop);
  if(key!=='forbidden'){
    stops.push(L.watchList(()=>x.wakes.push('list')).stop);
    stops.push(L.listen(()=>x.wakes.push('event')));
  }
  await x.advance(20);
  const initial=x.requests.length,initialEvents=x.wakes.length;
  if(key==='logout')x.doc.dispatchEvent(new Event('yowen:logout'));
  else if(key==='stopped')stops.forEach(stop=>stop());
  else if(key!=='forbidden'){x.change('B');if(key==='roundTrip')x.change('A');}
  sub.resolve();
  await x.advance(0);
  x.topics.forEach(cb=>cb('room'));
  x.win.dispatchEvent(new Event('online'));
  x.doc.dispatchEvent(new Event('visibilitychange'));
  await x.advance(65000);
  cases[key]={initial,initialEvents,closed:x.closed,started:x.listeners,
    repeated:x.requests.length-initial,later:x.wakes.length-initialEvents,timers:x.tasks.size};
  for(const stop of stops){stop();stop();}
  cases[key].final=x.closed;
}
console.log(JSON.stringify(cases));
for(const [key,r] of Object.entries(cases)){
  assert.equal(r.initialEvents,key==='forbidden'?1:2,key);
  assert.equal(r.started,key==='forbidden'?1:3,key);
  assert.equal(r.repeated,0,key+' stale poll');
  assert.equal(r.later,0,key+' stale listener');
  assert.equal(r.closed,r.started,key+' open subscription');
  assert.equal(r.final,r.started,key+' duplicate unsubscribe');
  assert.equal(r.timers,0,key+' pending wake');
}
console.log('✓ 切換帳號、同帳號重登、延後訂閱、手動結束與成員退出都停止輪詢並單次退訂');

// Cancelling the old Realtime safety timer is important even if no new
// signal arrives after a disconnect. A network 'online' event alone
// must not be mistaken for a working socket.
{
  const x=await environment(),L=x.win.WarmthLink;
  const watcher=L.watchRoom('books',{first:1000});
  await x.advance(0);
  const topic=x.topics[0],reads=()=>x.requests.filter(k=>k==='messages').length;
  topic('sync');await x.advance(60);
  assert.equal(reads(),1);
  await x.advance(200);
  topic('fallback');await x.advance(60);
  assert.equal(reads(),2,'do not wait 16 seconds after falling back');
  for(let i=0;i<10;i++)topic('fallback');
  await x.advance(100);assert.equal(reads(),2);
  x.win.dispatchEvent(new Event('online'));await x.advance(60);
  assert.equal(reads(),3);
  await x.advance(3000);
  assert.equal(reads(),4,'online does not mean realtime subscribed');
  for(let i=0;i<4;i++){topic('room');await x.advance(18);}
  assert.equal(reads(),5,'bursts must not postpone the first read');
  watcher.stop();
}
{
  const x=await environment(),hold=deferred(),refresh=x.reply;
  let reads=0;
  x.reply=async name=>name==='messages'&&++reads===1?hold.promise:refresh(name);
  const room=x.win.WarmthLink.watchRoom('books',{first:10});
  await x.advance(40);
  for(let i=0;i<8;i++)room.now();
  assert.equal(reads,1);
  hold.resolve(response({messages:[],rev:1}));
  await x.advance(100);
  assert.equal(reads,2,'one follow-up if a visible room wakes a busy reader');
  room.stop();
}
console.log('✓ 即時連線中斷立即補抓，恢復網路後維持輪詢，密集通知及重疊查詢只排一次');

// Realtime can acknowledge the channel well before the database starts
// sending changes. A message committed in that gap has no socket event.
async function joiningRoom(){
  const x=await environment(),channels=[],removed=[];
  x.win.location.href='https://app.invalid/';
  x.win.URL=URL;
  x.load('../yowen-supabase');
  const channel=()=>{
    const events={};
    const ch={
      on(type,filter,cb){events[type]=cb;return ch;},
      subscribe(fn){if(x.rejectJoin)throw Error('setup failed');ch.status=fn;return ch;},
      system(status='ok',extension='postgres_changes'){events.system?.({status,extension});},
      notify(topic='room'){events.postgres_changes({new:{topic}});}
    };
    channels.push(ch);return ch;
  };
  const provider=x.win.YowenSupabaseAuth.create({supabaseUrl:x.win.location.href,supabasePublishableKey:'test',redirectTo:x.win.location.href,
    createClient:()=>({auth:{getSession:async()=>({data:{session:{user:{id:x.user}}}})},channel,removeChannel:async c=>removed.push(c)})});
  x.win.YowenID.provider=async()=>provider;
  const watch=()=>x.win.WarmthLink.watchRoom('books',{first:1500});
  const w=watch();
  await x.advance(0);
  assert.equal(channels.length,1);
  const ch=channels[0];
  const reads=()=>x.requests.filter(k=>k==='messages').length;
  ch.status('SUBSCRIBED');await x.advance(60);
  assert.equal(reads(),1);
  return {x,ch,reads,w,watch,channels,removed};
}
{
  const {x,ch,reads,w,watch,channels,removed}=await joiningRoom();
  ch.system('ok','broadcast');await x.advance(100);
  assert.equal(reads(),1);
  ch.system();await x.advance(60);
  assert.equal(reads(),2,'catch messages committed between the socket join and database registration');
  await x.advance(3900);
  assert.equal(reads(),2,'no fast polling on a confirmed listener');
  const other=watch();await x.advance(65);
  assert.equal(channels.length,1);
  assert.equal(reads(),3,'a late observer catches up on the shared connection');
  w.stop();
  assert.equal(removed.length,0);
  ch.system('error');await x.advance(70);
  assert.equal(reads(),4,'catch up after a database subscription fails on an open socket');
  await x.advance(3000);
  assert.equal(reads(),5);
  ch.status('SUBSCRIBED');await x.advance(60);
  assert.equal(reads(),6);
  ch.system();ch.notify();ch.notify();await x.advance(60);
  assert.equal(reads(),7);
  other.stop();
  assert.equal(removed.length,1);
  const fresh=watch();await x.advance(0);
  assert.equal(channels.length,2);
  ch.system();ch.status('SUBSCRIBED');ch.notify();
  await x.advance(70);
  assert.equal(reads(),7,'retired socket must not wake a new room');
  fresh.stop();
  x.rejectJoin=true;
  const polling=watch();await x.advance(0);
  assert.equal(removed.length,3,'failed setup must retire the unusable channel');
  x.rejectJoin=false;
  const retry=watch();await x.advance(0);
  assert.equal(channels.length,4);
  channels[3].status('SUBSCRIBED');await x.advance(70);
  assert.equal(reads(),8,'only the recovered observer should wake');
  polling.stop();retry.stop();
  assert.equal(removed.length,4);
  assert.equal(x.tasks.size,0);
}
{
  const {x,ch,reads,w}=await joiningRoom();
  await x.advance(550);
  assert.equal(reads(),2,'the first probe covers an unconfirmed join');
  await x.advance(500);
  assert.equal(reads(),3,'also catch a fast response on a slow connection');
  await x.advance(2050);
  assert.equal(reads(),3,'missing registration must not cause a tight loop');
  await x.advance(1000);
  assert.equal(reads(),4,'keep normal fallback until a real database signal');
  ch.notify();await x.advance(60);
  assert.equal(reads(),5);
  await x.advance(4000);
  assert.equal(reads(),5);
  w.stop();
}
{
  const {x,ch,reads,w}=await joiningRoom(),gate=deferred(),base=x.reply;
  let waiting=true;
  x.reply=async name=>name==='messages'&&waiting?gate.promise:base(name);
  await x.advance(600);
  assert.equal(reads(),2);
  ch.system();ch.notify();await x.advance(600);
  assert.equal(reads(),2,'only one read may run at a time');
  waiting=false;gate.resolve(response({rev:1,messages:[]}));await x.advance(85);
  assert.equal(reads(),3,'a signal during a probe must be replayed');
  w.stop();
  assert.equal(x.tasks.size,0);
}
console.log('✓ 訂閱到資料庫就緒之間的空窗會補讀，保留共用連線，忽略舊頻道並避免空轉');

// A lost reply to a read (including an interrupted response body) must not
// swallow a newer message notification or block this room for 30 seconds.
async function delayedRead(){
  const x=await environment(),calls=[],received=[],errors=[],gone=[];
  const held=deferred();
  x.win.fetch=async(url,opt)=>{
    if(!url.endsWith('_messages'))return response(true);
    calls.push({cursor:JSON.parse(opt.body).p_after,signal:opt.signal});
    return calls.length===1?held.promise:x.next();
  };
  x.next=()=>response({rev:1,messages:[{id:53,sender:'other',kind:'text'}]});
  const room=x.win.WarmthLink.watchRoom('books',{first:0,after:41,
    onMessages:rows=>received.push(...rows.map(m=>m.id)),onError:e=>errors.push(e.code),
    onGone:e=>gone.push(e.code)});
  await x.advance(0);
  assert.equal(calls.length,1);
  return {x,calls,received,errors,gone,held,room};
}
for(const wake of ['online','new','visible','now','fallback']){
  const {x,calls,received,held,room}=await delayedRead();
  await x.advance(1600);
  const signal=x.topics[0];
  for(let i=0;i<8;i++){
    if(wake==='online')x.win.dispatchEvent(new Event('online'));
    if(wake==='new')signal('room');
    if(wake==='fallback'){signal('sync');signal('fallback');}
    if(wake==='visible')x.doc.dispatchEvent(new Event('wos:uncovered'));
    if(wake==='now')room.now();
    await x.advance(70);
  }
  assert.equal(calls.length,1);
  await x.advance(820);
  assert(!calls[0].signal.aborted,'allow a slow but healthy read to finish');
  await x.advance(100);
  assert(calls[0].signal.aborted,wake+' must retire a stuck read on a new signal');
  assert.deepEqual(calls.map(c=>c.cursor),[41,41]);
  assert.deepEqual(received,[53]);
  // Even a transport which delivers a late success cannot move the cursor,
  // acknowledge a different message, or replay content to the UI.
  held.resolve(response({messages:[{id:99,sender:'other',kind:'text'}]}));
  await x.advance(100);
  assert.deepEqual(received,[53]);assert.equal(room.after(),53);
  assert.equal(calls.length,2);
  room.stop();assert.equal(x.tasks.size,0);
}
for(const mode of ['dropped','rejected','logout','stop','forbidden','rate','empty','hidden','old']){
  const {x,calls,received,errors,gone,held,room}=await delayedRead();
  const tick=x.topics[0];
  if(mode==='old')await x.advance(5300);
  if(mode!=='empty')tick('room');
  if(mode==='dropped')held.resolve({ok:true,text:async()=>{throw TypeError('stream closed')}});
  if(mode==='rejected')held.resolve(Promise.reject(TypeError('offline')));
  if(mode==='logout')x.doc.dispatchEvent(new Event('yowen:logout'));
  if(mode==='stop')room.stop();
  if(mode==='forbidden')held.resolve(response({message:'LINK_FORBIDDEN: 已離開群組'},403));
  if(mode==='rate')held.resolve(response({message:'LINK_RATE: 請等一下'},429));
  if(mode==='empty')held.resolve(response(null));
  if(mode==='hidden')x.doc.hidden=true;
  await x.advance(250);
  if(['dropped','rejected','old'].includes(mode)){
    assert.deepEqual(received,[53],mode);
    await x.advance(120);
    assert.equal(calls.length,2);
  }else{
    assert.equal(calls.length,1,mode);
    if(mode==='stop'||mode==='logout')assert(calls[0].signal.aborted);
    if(mode==='forbidden')assert.deepEqual(gone,['LINK_FORBIDDEN']);
    if(mode==='rate')assert.deepEqual(errors,['LINK_RATE']);
    if(mode==='empty'||mode==='rate'){
      await x.advance(5650);assert.equal(calls.length,1);
      await x.advance(200);assert.deepEqual(received,[53]);
    }
    if(mode==='hidden'){
      await x.advance(6000);assert.equal(calls.length,1);
      x.doc.hidden=false;x.doc.dispatchEvent(new Event('visibilitychange'));
      await x.advance(155);assert.deepEqual(received,[53]);
    }
  }
  held.resolve(response({messages:[]}));
  room.stop();await x.advance(50000);
  assert.equal(x.tasks.size,0,mode);
}
{
  const {x,room,calls,received}=await delayedRead();
  // No new signal: the standard network budget and backoff apply.
  await x.advance(29990);
  assert(!calls[0].signal.aborted);
  await x.advance(40);
  assert(calls[0].signal.aborted);
  await x.advance(5950);assert.equal(calls.length,1);
  await x.advance(45);assert.deepEqual(received,[53]);
  room.stop();assert.equal(x.tasks.size,0);
}
{
  const {x,calls,held,room}=await delayedRead();
  const second=deferred();
  x.next=()=>second.promise;
  x.topics[0]('room');
  held.resolve(Promise.reject(TypeError('offline')));
  await x.advance(100);
  assert.equal(calls.length,2);
  for(let i=0;i<3;i++)x.topics[0]('room');
  await x.advance(3800);
  assert(!calls[1].signal.aborted,'the follow-up gets a full opportunity to finish');
  second.resolve(Promise.reject(TypeError('offline')));
  await x.advance(11000);
  assert.equal(calls.length,2,'no fast retry loop');
  room.stop();assert.equal(x.tasks.size,0);
}
// No cursor advance, wake or delivery acknowledgement from an incomplete
// page, an out-of-room row or an unsorted batch. A repeated boundary row
// is ignored while newer rows in the same result are still delivered.
for(const bad of [
  {messages:[{id:42},{}]}, {messages:[{id:42,room:'garden'}]},
  {messages:[{id:44},{id:43}]}, {messages:[{id:42},{id:42}]},
  {messages:[{id:'45'}]}, {messages:[{id:41}],more:true}, {messages:[],more:true}
]){
  const {x,room,calls,received,held,errors}=await delayedRead();
  held.resolve(response(bad));
  await x.advance(1000);
  assert.equal(room.after(),41);
  assert.deepEqual(received,[]);
  assert.deepEqual(errors,['HTTP']);
  x.next=()=>response({messages:[{id:41,room:'books'},{id:55,room:'books'}]});
  await x.advance(5100);
  assert.deepEqual(calls.map(c=>c.cursor),[41,41]);
  assert.deepEqual(received,[55]);
  room.stop();assert.equal(x.tasks.size,0);
}
{
  const {x,calls,room,held}=await delayedRead();
  x.win.navigator.onLine=false;
  x.topics[0]('sync');
  await x.advance(5000);
  assert(!calls[0].signal.aborted);
  x.win.navigator.onLine=true;
  x.win.dispatchEvent(new Event('online'));
  await x.advance(180);
  assert(calls[0].signal.aborted);
  assert.equal(calls.length,2);
  room.stop();held.resolve(response(null));assert.equal(x.tasks.size,0);
}
console.log('✓ New signals recover a stuck read from the same cursor, ignore stale replies and honor account, visibility and backoff');
