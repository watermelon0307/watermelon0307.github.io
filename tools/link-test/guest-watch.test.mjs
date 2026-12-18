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
