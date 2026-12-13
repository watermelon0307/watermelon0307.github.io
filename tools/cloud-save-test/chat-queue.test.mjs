import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const src = readFileSync(new URL('../../yw-chat-sync.js',import.meta.url),'utf8');
function boot(n = 1){
  const queue = Array.from({length:n}, (_,i)=>({msg:String(i), conv:String(i),text:'ok'}));
  const win = {
    YOWEN_AUTH_CONFIG:{supabaseUrl:'https://test.invalid',chatMonitorNotice:true},
    YowenID:{accessToken:async ()=>'test'}, document:{addEventListener(){}},setTimeout(){},
    localStorage:{
      getItem(k){return k==='warmth.local.chatsync'?JSON.stringify(queue):win.ack();},
      setItem(k,v){win.saved=JSON.parse(v);}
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
console.log('chat queue ok');
