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
    setTimeout(f,delay){if(delay===150)win.delayed=f;return f},
    clearTimeout(f){if(win.delayed===f)win.delayed=null},
    addEventListener(k,f){win.listeners[k]=f},AbortController,account:'ownerA',login:'test',
    localStorage:{
      getItem(k){
        if(k==='yowen_session')return JSON.stringify({id:win.account});
        if(k==='yowen_supabase_auth_v1')return JSON.stringify({user:{id:win.account},access_token:win.login});
        if(k==='warmth.local.chatsync')return JSON.stringify(queue);
        if(k==='warmth.local.chatsync.v2')return opts.legacy?null:JSON.stringify({owner:opts.owner||'ownerA',scope:opts.scope||'',items:queue});
        return win.ack();
      },
      setItem(k,v){assert.equal(k,'warmth.local.chatsync.v2');const record=JSON.parse(v);
        assert.equal(record.owner,win.account);win.saved=record.items;}
    },
    ack:()=>true, sent:0, fetch:async ()=>{win.sent++;return {ok:true};}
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
  w.fetch=url=>new Promise(r=>release.push(()=>r({ok:true,json:async()=>url==='/api/characters'?
    [{id:'role',name:'星雨'}]:[{id:'room',type:'direct',members:['role']}]})));
  function send(id,cid,content) {
    w.publish({type:'message_update',message:{id,conversationId:cid,sender:'user',content}});
  }
  send('1','room','初稿'); send('1','room','次稿'); send('2','room2','已移除');
  assert.equal(release.length,2);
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
console.log('chat queue ok');
