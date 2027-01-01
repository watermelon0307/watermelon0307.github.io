// Only the role's local call memory is in scope. No speech or uploads.
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const src=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const start=src.indexOf('const ywPausedCallMemory=');
assert.ok(start>=0);
const fn=src.slice(start,src.indexOf('function ywInstallCallContext('));
const group=src.slice(src.indexOf('// 群通話裡的每一句：標上'),src.indexOf('// 聯機群只讀角色卡'));
const app={now:()=>new Date(100),db:{get(query,room){
  assert.equal(room,'g');
  return {type:'group',settings:'{}'};
}}};
const blocked=vm.runInNewContext(fn+'\n'+group+'\nywGcMeta',{
  localStorage:{getItem(){throw Error('Storage blocked')}}
});
assert.equal(blocked(app,{id:'ring'},'g').noMem,100);
let permitted=true,active=true,access='ok',value=null,paused=null;
const scope={
  YWIdn:{isCurrent:()=>active},ywLock:{writable:()=>permitted},
  st:(x,fallback)=>{try{return JSON.parse(x);}catch{return fallback;}},
  sessionStorage:{getItem:()=>paused,setItem:(_,v)=>{paused=v;},removeItem(){paused=null;}},
  localStorage:{
    getItem(){if(access==='blocked')throw Error('Storage blocked');return value;},
    setItem(k,v){if(access==='full')throw Error('Quota');if(access==='ok'||access==='after')value=v;if(access==='after')access='blocked';},
    removeItem(){if(access==='full')throw Error('Quota');if(access==='ok')value=null;}
  }
};
const {pref,meta}=vm.runInNewContext(fn+'\n'+group+'\n({pref:ywCallMemoryPreference,meta:ywGcMeta})',scope);
const enabled=()=>pref(app).on,marked=(e=app)=>meta(e,{id:'ring'},'g').noMem;
assert.equal(enabled(),false);
assert.equal(marked(),100);
for(access of ['silent','full','blocked']){
  assert.equal(pref(app,true).on,false);
  assert.equal(enabled(),false);
  assert.equal(marked(),100);
  assert.equal(value,null);
}
access='after';
assert.equal(pref(app,true).temporary,true,'verification interrupted after the opt-in write');
access='ok';
assert.equal(enabled(),false);
assert.equal(pref(app,false).saved,true);
assert.equal(pref(app,true).on,true);
assert.equal(marked(),undefined);
for(const settings of ['{"quiet": true}','{"noRecall": true}','{','null','[]']){
  assert.equal(marked({...app,db:{get:()=>({type:'group',settings})}}),100,settings);
}
for(const get of [()=>null,()=>{throw Error('closed');},()=>({type:'direct',settings:'{}'})]){
  assert.equal(marked({...app,db:{get}}),100);
}
for(access of ['silent','full','blocked']){
  assert.equal(pref(app,false).temporary,true);
  access='ok';
  assert.equal(value,'on');
  assert.equal(enabled(),false);
  assert.equal(pref({...app}).on,false,'reload keeps a pending opt-out');
  assert.equal(marked(),100);
  assert.equal(pref(app,false).saved,true);
  assert.equal(value,null);
  assert.equal(pref(app,true).on,true);
}
permitted=false;
assert.equal(enabled(),false);
assert.equal(pref(app,false).saved,false);
assert.equal(marked(),100);
permitted=true;
assert.equal(pref(app,false).saved,true);
active=false;
assert.equal(pref(app,true).on,false);
assert.equal(value,null);
console.log('✓ Group and direct call consent fails closed on blocked storage, stale owners, read-only and private rooms. Pending off survives reload.');
const writes=[];let updates=0;
for(const reason of ['default','empty','denied','owner','malformed','gone','quiet','noRecall','hidden','secret','sensitive','scrub','enabled']) {
  const scope={
    YWIdn:{isCurrent:()=>reason!=='owner'},
    localStorage:{getItem(k){
      assert.equal(k,'warmth.local.call.memory');
      if(reason==='denied')throw Error('unavailable');
      return reason==='default'?null:'on';
    }},
    ywNoMemWhy:()=>reason==='quiet'?'quiet':'',
    ywMainRow:()=>reason==='gone'?null:({settings:reason==='malformed'?null:{noRecall:reason==='hidden'}}),st:s=>s,
    ywPMSecret:text=>reason==='secret'?null:reason==='scrub'?'':text,
    ywSensHold:()=>reason==='sensitive',
    cv:()=>'',ot:()=>({nickname:'我'}),
    ywMemPut:(e,cid,t,o)=>{writes.push([cid,t.content,t.reviewed,o.source]);return "added";},
    ywMemoryChanged(){updates++}
  };
  const auto=vm.runInNewContext(fn+'\nywAutoCallNote',scope);
  auto({},{characterId:'role'},{id:'chat',settings:{noRecall:reason==='noRecall'}},reason==='empty'?[]:['日本語','中文'],34);
  assert.equal(writes.length,reason==='enabled'?1:0,reason);
}
assert.equal(updates,1);
assert.deepEqual(writes[0],['role','你們通了  的電話。我說了：「日本語」「中文」',null,'call']);
console.log('✓ Call memory requires opt-in, long-term access, visible recall and safe content. Restricted storage never blocks hangup.');
