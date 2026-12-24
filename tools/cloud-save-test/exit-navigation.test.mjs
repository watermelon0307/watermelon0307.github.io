// Pure guards in the shipped shell. The companion browser test uses real
// navigation, SQLite, an occupied IndexedDB store and a late second edit.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {runInNewContext} from 'node:vm';

const app = await readFile(new URL('../../index.app.js', import.meta.url), 'utf8');
const start = app.indexOf('let ywMoveEpoch ='), end = app.indexOf('\n// 寫入型 API', start);
assert.ok(start > 0 && end > start);
const here = 'https://warmth.test/app/index.html?from=intro';
const next = here+'&part=two';
const tick = () => new Promise(resolve=>setImmediate(resolve));
function room(){
  const routes=[], pending=[], env={
    URL, console, JE:{}, DD:new Set(), gF:false, ywLoadOk:true, ywFileEpoch:1, ywRestoreTransaction:null,
    YWIdn:{isCurrent:()=>true}, ywLock:{writable:()=>true}, ywExitWatching:true,
    location:{href:here,origin:new URL(here).origin,pathname:new URL(here).pathname, assign:v=>routes.push(['push',v]), replace:v=>routes.push(['replace',v])},
    ywSessionOwner:()=> 'member A', setTimeout:fn=>setImmediate(fn),
    bD(){const write=Promise.withResolvers();pending.push(write);return write.promise;}
  };
  const {move,forget}=runInNewContext(app.slice(start,end)+'\n;({move:ywWaitForSave,forget:ywForgetMove})',env,{timeout:1000});
  const navigate=(patch={})=>{
    const event={isTrusted:true, canIntercept:true, cancelable:true, destination:{url:next},
      navigationType:'push',preventDefault(){this.canceled=this.defaultPrevented=true;},...patch};
    move(event);return !!event.canceled;
  };
  return {routes,pending,env,navigate,forget};
}

for (const patch of [
  {isTrusted:false},{canIntercept:false},{cancelable:false},{defaultPrevented:true},{userInitiated:true},
  {sourceElement:{}},{formData:{}},{info:{}},{downloadRequest:''},{navigationType:'reload'},{navigationType:'traverse'},
  {destination:{url:next,sameDocument:true}},{destination:{url:next,getState:()=>({page:1})}},
  ...['https://another.test/app/index.html','https://warmth.test/signin','https://x@warmth.test/app/index.html',
    'http://warmth.test/app/index.html','data:text/plain,hello'].map(url=>({destination:{url}}))
]){
  const r=room();
  assert.equal(r.navigate(patch),false,JSON.stringify(patch));
  assert.equal(r.pending.length,0);
}
for(const patch of [
  {JE:null},{ywExitWatching:false},{gF:true},{ywLoadOk:false},{ywRestoreTransaction:{}},
  {DD:new Set([{inTx:1}])},{ywLock:{writable:()=>false}},{YWIdn:{isCurrent:()=>false}}
]){
  const r=room(); Object.assign(r.env,patch);
  assert.equal(r.navigate(),false);
  assert.equal(r.pending.length,0);
}
for(const cancel of [
  r=>r.forget(),r=>r.env.gF=true,r=>r.env.ywRestoreTransaction={},r=>r.env.JE={},
  r=>r.env.ywFileEpoch++,r=>r.env.ywSessionOwner=()=> 'member B',
  r=>r.env.YWIdn.isCurrent=()=>false,r=>r.env.ywLock.writable=()=>false,
  r=>r.env.location.href=here+'#another',r=>r.navigate({userInitiated:true}),
  r=>r.navigate({navigationType:'replace',destination:{sameDocument:true,url:next}}),
  r=>r.pending[0].reject(new Error('write failed'))
]){
  const r=room();
  assert(r.navigate());
  cancel(r);
  r.env.ywExitWatching=false;
  r.pending[0].resolve(); await tick();
  assert.deepEqual(r.routes,[]);
}
for(const navigationType of ['replace','push']){
  const r=room();
  assert(r.navigate({navigationType}));
  // Router metadata for the current entry must not cancel the request.
  assert(!r.navigate({navigationType:'replace',destination:{sameDocument:true,url:here}}));
  for(let i=0;i<3;i++){
    r.pending[i].resolve(); await tick(); await tick();
    assert.deepEqual(r.routes,[]);
  }
  r.env.ywExitWatching=false;
  r.pending[3].resolve(); await tick();
  assert.deepEqual(r.routes,[[navigationType,next]]);
}
{
  const r=room();
  r.env.navigator={userActivation:{isActive:true}};
  assert(!r.navigate({userInitiated:true,sourceElement:{tagName:'A'}}));
  assert(!r.navigate({userInitiated:true,formData:{}}));
  assert(r.navigate({userInitiated:true}));
  r.env.ywExitWatching=false;
  r.pending[0].resolve();await tick();
  assert.deepEqual(r.routes,[['push',next]]);
}
console.log('✓ Cross-page save guards preserve native navigation and cancel stale account, writer, restore and superseded routes');
