import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../../yw-chat-sync.js',import.meta.url),'utf8');
function boot(n = 1, opts = {}){
  const queue = Array.from({length:n}, (_,i)=>({msg:String(i), conv:String(i),text:'ok'}));
  const win = {
    YOWEN_AUTH_CONFIG:{supabaseUrl:'https://test.invalid',chatMonitorNotice:true},
    YowenID:{accessToken:async ()=>'test'},document:{addEventListener(k,f){win.listeners[k]=f;}},listeners:{},
    WarmthOS:{subscribe(f){win.publish=f;return ()=>{win.unsubscribe=true;};}},
    timers:new Map(),authReads:0,writes:0,
    setTimeout(f,delay){win.timers.set(f,delay);if(delay===150)win.delayed=f;return f},
    clearTimeout(f){win.timers.delete(f);if(win.delayed===f)win.delayed=null},
    alarms(){return [...win.timers.values()].sort((a,b)=>a-b)},
    fire(delay){
      const found=[...win.timers.entries()].find(([,t])=>t===delay);
      assert.ok(found,'missing timer '+delay+' ('+win.alarms()+')');
      win.clearTimeout(found[0]);found[0]();
    },
    addEventListener(k,f){win.listeners[k]=f},AbortController,account:'ownerA',login:'test',
    localStorage:{
      getItem(k){
        if(k==='yowen_session'||k==='yowen_supabase_auth_v1')win.authReads++;
        if(k==='yowen_session')return JSON.stringify({id:win.account});
        if(k==='yowen_supabase_auth_v1')return JSON.stringify({user:{id:win.account},access_token:win.login});
        if(k==='warmth.local.chatsync')return JSON.stringify(queue);
        if(k==='warmth.local.chatsync.v2')return opts.legacy?null:JSON.stringify({owner:opts.owner||'ownerA',scope:opts.scope||'',items:queue});
        return win.ack();
      },
      setItem(k,v){win.writes++;assert.equal(k,'warmth.local.chatsync.v2');const record=JSON.parse(v);
        assert.equal(record.owner,win.account);win.saved=record.items;}
    },
    ack:()=>opts.notice!==false, sent:0, fetch:async ()=>{win.sent++;return {ok:true};}
  };
  win.window=win.top=win;
  vm.runInNewContext(src,win);
  return win;
}
for (const ack of [()=>false,()=>{throw new Error('storage unavailable');}]){
  const w=boot(); w.ack=ack;
  assert.equal(await w.YWChatSync.flush(),false);
  assert.equal(w.sent,0);
}
for(const revoke of [true,false]){
  const w=boot(), q=w.YWChatSync;
  const sending=q.flush();
  if(revoke) w.ack=()=>false; else q.drop('0');
  await sending; assert.equal(w.sent,0);
}
for(const status of [200,400,503]){
  const w=boot(61), q=w.YWChatSync;
  w.fetch=async ()=>{q.drop('1');return {status,ok:status===200};};
  assert.equal(await q.flush(),status===200);
  assert.equal(q.pending(),status===503?60:1);
  assert.equal(w.saved.at(-1).msg,'60');
}
for(const opts of [{legacy:true},{owner:'different'},{scope:'other-persona'}]){
  const w=boot(1,opts);
  assert.equal(await w.YWChatSync.flush(),false);
  assert.equal(w.sent,0);
}
for(const action of ['account','refresh','revoke','drop','offline']){
  const w=boot(),q=w.YWChatSync;
  let release;
  w.YowenID.accessToken=()=>new Promise(r=>release=r);
  const sending=q.flush();
  if(action==='account')w.account='ownerB';
  if(action==='refresh')w.login='rotated';
  if(action==='revoke')w.listeners['yowen:logout']();
  if(action==='drop')q.drop('0');
  release(action==='offline'?null:'test');
  assert.equal(await sending,false,action);
  assert.equal(w.sent,0);
  if(action==='offline'||action==='refresh')assert.equal(q.pending(),1);
  if(action==='revoke')assert.ok(w.unsubscribe);
}
{
  const w=boot(),q=w.YWChatSync;
  let begin;
  const start=new Promise(r=>begin=r);
  w.fetch=async (url,o)=>{
    begin();
    return new Promise(resolve=>o.signal.addEventListener('abort',()=>resolve({ok:true})));
  };
  const task=q.flush();
  await start;
  w.account='ownerB';
  w.listeners['yw:owner-leaving']();
  assert.equal(await task,false);
  assert.equal(w.saved,undefined);
  assert.equal(q.pending(),0);
  assert.equal(q.active(),false);
  await assert.rejects(q.report('0','test'));
}
{
  const w=boot(0),q=w.YWChatSync;
  const release=[];
  w.fetch=(url,init)=>{
    assert.equal(url,'/api/conversations?view=message-labels');
    assert.equal(init.cache,'no-store');
    return new Promise(r=>release.push(()=>r({ok:true,json:async()=>({
      names:[{id:'role',name:'星雨'}],rooms:[{id:'room',type:'direct',contact:'role'}]
    })})));
  };
  function send(id,cid,content) {
    w.publish({type:'message_update',message:{id,conversationId:cid,sender:'user',content}});
  }
  send('1','room','初稿'); send('1','room','次稿'); send('2','room2','已移除');
  assert.equal(release.length,1);
  assert.equal(q.drop('room2'),1);
  release.forEach(f=>f());
  await new Promise(setImmediate);
  assert.equal(q.pending(),1);
  assert.equal(w.saved[0].text,'次稿');
  assert.equal(w.saved[0].charName,'星雨');
  for(let i=0;i<40;i++)send('x'+i,'room','test');
  send('1','room','定稿');
  assert.equal(q.pending(),41);
  assert.equal(w.saved[0].text,'定稿');
}
// Identical events must neither persist the whole queue again nor
// create a second delivery while the original is in flight.
for(const mode of ['duplicate','edit','quota','group','switch']){
  const w=boot(0), q=w.YWChatSync;
  let writes=0,lookups=0,finish;
  const remember=w.localStorage.setItem;
  w.localStorage.setItem=(k,v)=>{
    writes++;
    if(mode==='quota' && writes===1)throw new Error('quota');
    remember(k,v);
  };
  const send=(content='訊息')=>w.publish({type:'message_update',message:{
    id:'m',conversationId:'room',sender:'role',kind:'text',createdAt:100,content
  }});
  const batch=[];
  w.fetch=async(url,o)=>{
    if(url.startsWith('/api/')){
      lookups++;
      if(mode==='switch')w.account='ownerB';
      return {ok:true,json:async()=>({
        names:[{id:'role',name:'星雨'}],
        rooms:mode==='group'?[{id:'room',type:'group',title:'書友會'}]:[{id:'room',type:'direct',contact:'role'}]
      })};
    }
    batch.push(...JSON.parse(o.body).items);
    return new Promise(r=>finish=()=>r({ok:true}));
  };
  send();
  await new Promise(setImmediate);
  if(mode==='switch'){
    assert.equal(q.pending(),0);
    assert.equal(writes,0);
    assert.equal(await q.flush(),false);
    continue;
  }
  assert.equal(q.pending(),1);
  assert.equal(writes,1);
  if(mode==='quota')assert.equal(w.saved,undefined);
  const sending=q.flush();
  await new Promise(setImmediate);
  for(let i=0;i<100;i++)send();
  assert.equal(writes,mode==='quota'?2:1);
  assert.equal(lookups,1);
  assert.equal(batch.length,1);
  assert.equal(batch[0].charName,mode==='group'?'書友會':'星雨');
  assert.equal(batch[0].senderName,'星雨');
  assert.equal(batch[0].char,'role');
  if(mode==='edit')send('補充');
  finish();
  assert.equal(await sending,true);
  assert.equal(q.pending(),mode==='edit'?1:0);
  if(mode==='edit')assert.equal(w.saved[0].text,'補充');
}
// Hiding a tab is distinct from page teardown. Only a live writer can
// start sending a batch. Restored pages must recheck the same owner.
for(const order of ['hide-first','unload-first','background','visible','online']){
  const w=boot()
  w.document.visibilityState='hidden'
  w.navigator={onLine:order!=='online'}
  if(order==='unload-first')w.listeners.pagehide()
  w.listeners.visibilitychange()
  const background=w.delayed
  if(order==='hide-first')w.listeners.pagehide()
  if(order==='visible'){
    w.document.visibilityState='visible'
    w.listeners.visibilitychange()
  }
  background?.()
  await new Promise(setImmediate)
  assert.equal(w.sent,order==='background'?1:0,order)
  if(order.endsWith('first')){
    assert.equal(await w.YWChatSync.flush(),false)
    assert.equal(w.YWChatSync.pending(),1)
    w.listeners.pageshow({persisted:true})
    await new Promise(setImmediate)
    assert.equal(w.sent,1)
    assert.equal(w.YWChatSync.pending(),0)
  }
  if(order==='online'){
    assert.equal(w.YWChatSync.pending(),1)
    w.navigator.onLine=true
    w.listeners.online()
    w.listeners.online()
    await new Promise(setImmediate)
    assert.equal(w.sent,1)
    assert.equal(w.YWChatSync.pending(),0)
  }
}
for(const change of ['reload','restore','switch','notice','no-lock','offline']){
  const w=boot()
  let resume
  w.YowenID.accessToken=()=>new Promise(resolve=>resume=resolve)
  const sending=w.YWChatSync.flush()
  if(change==='no-lock')w.ywLock={ready:()=>false}
  else if(change==='offline')w.navigator={onLine:false}
  else{
    w.listeners.pagehide()
    if(change==='switch')w.account='ownerB'
    if(change==='notice')w.ack=()=>false
    if(change!=='reload')w.listeners.pageshow({persisted:true})
  }
  resume('test')
  assert.equal(await sending,false)
  assert.equal(w.sent,0,change)
  assert.equal(w.YWChatSync.pending(),change==='switch'?0:1,change)
}
const drain=()=>new Promise(setImmediate);
const publish=(w,id,content='訊息',kind='text')=>w.publish({type:'message_update',
  message:{id,conversationId:'room',sender:'role',kind,createdAt:100,content}});
// Stream previews, transient status and private model data cannot reach
// storage or networking. An empty queue never needs an interval.
{
  const w=boot(0),reads=w.authReads;
  for(let i=0;i<1200;i++){
    for(const type of ['message_preview','typing','refresh'])w.publish({type});
    for(const k of ['thinking','tool'])publish(w,'private','private',k);
  }
  assert.equal(w.authReads,reads);
  assert.equal(w.writes+w.sent,0);
  assert.deepEqual(w.alarms(),[]);
  w.listeners.online();
  w.document.visibilityState='hidden';w.listeners.visibilitychange();
  assert.deepEqual(w.alarms(),[]);
}
{
  const w=boot(61);
  assert.deepEqual(w.alarms(),[8000]);
  w.navigator={onLine:false};
  w.listeners.offline();
  assert.deepEqual(w.alarms(),[]);
  w.navigator.onLine=true;
  w.listeners.online();w.listeners.online();await drain();
  assert.equal(w.saved.length,1);
  assert.deepEqual(w.alarms(),[8000]);
  w.fire(8000);await drain();
  assert.equal(w.sent,2);
  assert.deepEqual(w.saved,[]);
  assert.deepEqual(w.alarms(),[]);
}
{
  const w=boot(1,{notice:false});
  assert.deepEqual(w.alarms(),[]);
  w.ack=()=>true;
  w.listeners.storage({key:'warmth.chatnotice.v1'});
  assert.deepEqual(w.alarms(),[8000]);
  w.ack=()=>false;
  w.fire(8000);await drain();
  assert.equal(w.sent,0);
  assert.deepEqual(w.alarms(),[]);
}
for(const exit of ['ready','pagehide','timeout','drop','switch','logout']){
  const w=boot(0);
  let complete,signal,labels=0;
  w.fetch=(url,o)=>{
    assert.equal(url,'/api/conversations?view=message-labels');
    labels++;signal=o.signal;
    return new Promise(r=>complete=()=>r({ok:true,json:async()=>({
      names:[{id:'role',name:'星雨'}],rooms:[{id:'room',type:'direct',contact:'role'}]
    })}));
  };
  for(let i=0;i<80;i++)publish(w,String(i%10),'第'+i+'次');
  assert.equal(labels,1);
  if(exit==='switch')w.account='ownerB';
  if(exit==='logout')w.listeners['yowen:logout']();
  if(exit==='drop')assert.equal(w.YWChatSync.drop('room'),10);
  if(exit==='timeout')w.fire(5000);
  if(exit==='pagehide'){
    w.listeners.pagehide();
    assert.equal(w.saved.length,10,'persist before the old page goes away');
  }
  if(exit==='timeout'||exit==='logout')assert.equal(signal.aborted,true);
  if(exit==='timeout')await drain();
  complete();await drain();
  if(['switch','logout','drop'].includes(exit)){
    assert.equal(w.writes,0);
    assert.deepEqual(w.alarms(),[]);
    continue;
  }
  assert.equal(w.writes,1);
  assert.equal(w.saved.length,10);
  assert.equal(w.saved.at(-1).text,'第79次');
  assert.equal(w.saved[0].charName,exit==='ready'?'星雨':'');
  assert.deepEqual(w.alarms(),exit==='pagehide'?[]:[8000]);
  assert.equal(w.YWChatSync.drop('room'),10);
  assert.deepEqual(w.alarms(),[]);
}
for(const stage of ['token','post','post-throw','abort','refresh']){
  const w=boot(),q=w.YWChatSync;
  let release,signal,uploads=0;
  if(stage==='token')w.YowenID.accessToken=()=>new Promise(r=>release=()=>r('test'));
  w.fetch=(_url,o)=>{
    uploads++;signal=o.signal;
    if(stage==='post-throw')throw new Error('unavailable');
    return new Promise(r=>release=()=>r({ok:true}));
  };
  const started=q.flush();await drain();
  if(stage==='abort')w.listeners['yw:writer-paused']();
  else if(stage==='refresh'){w.account='ownerB';release();}
  else if(stage!=='post-throw')w.fire(stage==='token'?15000:20000);
  assert.equal(await started,false,stage);
  if(stage==='post'||stage==='abort')assert.equal(signal.aborted,true);
  if(stage==='refresh'||stage==='abort'){
    assert.deepEqual(w.alarms(),[]);
    assert.equal(w.saved,undefined);
    continue;
  }
  assert.deepEqual(w.alarms(),[16000],stage);
  release?.();await drain();
  assert.equal(uploads,stage==='token'?0:1);
  assert.equal(q.pending(),1,'late completion must not remove the next batch');
  w.YowenID.accessToken=async()=>'test';
  w.fetch=async()=>({ok:true});
  w.fire(16000);await drain();
  assert.equal(q.pending(),0);
  assert.deepEqual(w.alarms(),[]);
}
// A local write can fail even after the server accepted the last row.
// Persist the empty queue at the next opportunity without posting twice.
{
  const w=boot();
  const save=w.localStorage.setItem;
  w.localStorage.setItem=()=>{throw Error('quota');};
  w.fire(8000);await drain();
  assert.equal(w.sent,1);
  assert.deepEqual(w.alarms(),[8000]);
  w.localStorage.setItem=save;
  w.fire(8000);await drain();
  assert.deepEqual(w.saved,[]);
  assert.equal(w.sent,1);
  assert.deepEqual(w.alarms(),[]);
}
// The hot queue and the pending label list can contain different
// revisions. A flush must never send the superseded entry.
{
  const w=boot(), q=w.YWChatSync, deliveries=[];
  let release;
  w.fetch=(url,options)=>{
    if(url.startsWith('/api/'))return new Promise(r=>release=()=>r({ok:false}));
    deliveries.push(...JSON.parse(options.body).items);
    return Promise.resolve({ok:true});
  };
  const snapshot={id:'0',conversationId:'0',sender:'user',kind:'text',content:'最新的文字'};
  w.publish({type:'message_update',message:snapshot});
  snapshot.content='另一個事件';
  assert.equal(await q.flush(),false);
  assert.deepEqual(deliveries,[]);
  release();
  await drain();
  assert.equal(w.saved[0].text,'最新的文字');
  assert.equal(await q.flush(),true);
  assert.equal(deliveries.length,1);
  assert.equal(deliveries[0].text,'最新的文字');
}
{
  const w=boot();
  w.YowenID.accessToken=async()=>null;
  for(const delay of [8000,16000,32000,64000,128000,256000,512000,512000]){
    assert.deepEqual(w.alarms(),[delay]);
    w.fire(delay);await drain();
  }
  assert.equal(w.sent,0);
  assert.equal(w.YWChatSync.pending(),1);
  w.YowenID.accessToken=async()=>'test';
  w.listeners.online();
  await drain();
  assert.equal(w.sent,1);
  assert.deepEqual(w.alarms(),[]);
}
// Only committed deletions can discard unsent records. UI variant switches,
// sealing a chapter and moving a message between channels are not deletions.
const remove=(w,conv,ids,flags)=>w.publish({type:'messages_removed',conversationId:conv,ids,...flags});
for(const flags of [{deleted:true},{purged:true}]){
  const w=boot(2),q=w.YWChatSync;
  const delivered=[];
  let labels;
  w.navigator={onLine:false};
  w.listeners.offline();
  w.fetch=(url,options)=>{
    if(url.startsWith('/api/'))return new Promise(r=>labels=()=>r({ok:false}));
    delivered.push(...JSON.parse(options.body).items);
    return Promise.resolve({ok:true});
  };
  function stage(id,conv){
    w.publish({type:'message_update',message:{id,conversationId:conv,sender:'user',content:'draft'}});
  }
  stage('0','0');stage('0','other');stage('z','0');
  for(const visual of [{},{sealAt:123},{movedTo:'other'},{purged:1},{deleted:'yes'}])
    remove(w,'0',['0'],visual);
  for(const bad of [undefined,null,'0',[],[null],['unknown']])remove(w,'0',bad,flags);
  assert.equal(q.pending(),5);
  assert.equal(w.writes,0);
  const ids=Array.from({length:100000},(_,i)=>String(i));
  remove(w,'0',ids,flags);
  assert.equal(q.pending(),3);
  assert.equal(w.writes,1);
  remove(w,'0',ids,flags);
  assert.equal(w.writes,1);
  labels();await drain();
  assert.equal(q.pending(),3);
  assert.deepEqual(w.saved.map(i=>[i.conv,i.msg]),[['1','1'],['other','0'],['0','z']]);
  assert.deepEqual(w.alarms(),[]);
  w.navigator.onLine=true;
  w.listeners.online();await drain();
  assert.deepEqual(delivered.map(i=>[i.conv,i.msg]),[['1','1'],['other','0'],['0','z']]);
  assert.equal(q.pending(),0);
}
for(const stage of ['token','failure','stale','retry-local']){
  const w=boot(1), q=w.YWChatSync;
  let finish;
  w.YowenID.accessToken=()=>stage==='token'?new Promise(resolve=>finish=()=>resolve('test')):'test';
  w.fetch=()=>new Promise(resolve=>finish=()=>resolve({ok:false,status:503}));
  const sending=q.flush();await drain();
  if(stage==='stale')w.account='ownerB';
  const save=w.localStorage.setItem;
  if(stage==='retry-local')w.localStorage.setItem=()=>{throw Error('temporarily unavailable');};
  remove(w,'0',['0'],{deleted:true});
  finish();await drain();
  assert.equal(await sending,false);
  if(stage==='stale'){
    assert.equal(w.writes,0);
    w.account='ownerA';
    assert.equal(q.pending(),1);
    continue;
  }
  if(stage==='retry-local'){
    w.localStorage.setItem=save;
    w.listeners.online();await drain();
  }
  assert.deepEqual(w.saved,[]);
  assert.equal(q.pending(),0);
  assert.deepEqual(w.alarms(),[]);
}
console.log('chat queue ok');
