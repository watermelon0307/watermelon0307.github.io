// Storage can be denied, unreadable or full in a private or low-storage tab.
// These tests only operate on an isolated Map.
import assert from 'node:assert/strict';
import {createRequire} from 'node:module';
const data=new Map(), counts=new Map();
let fail, drop;
globalThis.localStorage={
  getItem(k){
    if (k===fail) { fail=null; throw Error('temporary read failure'); }
    return data.get(k)??null;
  },
  setItem(k,value){
    if (k===drop) return;
    counts.set(k,(counts.get(k)||0)+1);
    data.set(k,String(value));
  },
  removeItem(k){data.delete(k);}
};
const Q=createRequire(import.meta.url)('../../yw-quick-core.js');
const {chars,cfg,local}=Q.KEYS;
const book={a:{rk:'原名',sig:{t:'保留',lock:true,ai:{mode:'auto',used:19}}},b:{tags:[['閱讀','#000000']]}};
data.set(chars,JSON.stringify(book));
data.set(cfg,JSON.stringify({float:{priv:true},keys:{spot:'Mod+K'}}));
data.set(local,JSON.stringify({pad:'備忘',clip:[['之前',123]],ops:[{i:'first',k:'char',id:'a',was:null}]}));
let updates=0;
Q.on(()=>updates++);
function untouched(change){
  const before=[...data], writes=[...counts], calls=updates;
  assert.ok(!change());
  assert.deepEqual([...data],before);
  assert.deepEqual([...counts],writes);
  assert.equal(updates,calls);
}
for(const [key,op] of [
  [chars,()=>Q.setChar('b',{st:{t:'新'}})],
  [chars,()=>Q.setRemark('a','改名')],
  [chars,()=>Q.setSig('a','更新',{by:'ai'})],
  [chars,()=>Q.patchSig('a',{show:false})],
  [chars,()=>Q.sigSpent('a',7)],
  [chars,()=>Q.clearMutes([['a',1]])],
  [chars,()=>Q.undo()],
  [cfg,()=>Q.setCfg({long:false})],
  [local,()=>Q.clip('新文字')],
  [local,()=>Q.logOp({k:'char',id:'b',was:null})],
  [local,()=>Q.undo()]
]){
  const raw=data.get(key);
  fail=key;
  untouched(op);
  assert.equal(fail,null,'did not exercise storage');
  for(const bad of ['','[','null','false','[]']){
    data.set(key,bad);
    untouched(op);
    assert.equal(data.get(key),bad);
  }
  data.set(key,raw);
}
for (const malformed of [{a:'舊資料'},{a:{sig:['舊版簽名']}}]){
  data.set(chars,JSON.stringify(malformed));
  untouched(()=>Q.setSig('a','新簽名'));
}
data.set(chars,JSON.stringify(book));
drop=chars;
untouched(()=>Q.setRemark('a','新名'));
drop=cfg;
untouched(()=>Q.setCfg({long:true}));
drop=null;
assert.equal(Q.setRemark('a','新名'),true);
assert.deepEqual(Q.char('b'),book.b);
assert.deepEqual(Q.char('a').sig,book.a.sig);
assert.equal(Q.char('a').nh[0][0],'原名');
assert.equal(Q.ops().length,2);
assert.equal(Q.undo().id,'a');
assert.deepEqual(JSON.parse(data.get(chars)),book);
assert.equal(Q.setCfg({long:false},'請記住'),true);
fail=cfg;
untouched(()=>Q.undo());
assert.equal(Q.cfg().float.priv,true);
assert.equal(Q.undo().k,'cfg');
assert.equal(Q.clip('新文字'),true);
assert.equal(Q.local().clip[1][0],'之前');
assert.equal(Q.local().pad,'備忘');
assert.equal(Q.ops().length,1);
console.log('PASS unavailable reads, damaged data, dropped writes, lock, history, undo and retry');
