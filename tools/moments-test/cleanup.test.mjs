// Exercises the actual offline cleanup code. All responses and identities
// are local fixtures. No real notification, forum or account is contacted.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import vm from 'node:vm';

const source=readFileSync(new URL('../../os/char-gone.js',import.meta.url),'utf8');
const key='warmth.chargone.forum',actor='fixture-owner';
const token=uid=>'.'+btoa(JSON.stringify({sub:uid}))+'.';
const reply=(status=200,data=[])=>({status,ok:status===200,json:async()=>data});
function fixture(){
  const store=new Map(),calls=[],writes=[];
  const env={uid:actor,writable:true,names:[],status:200,access:async()=>token(actor)};
  const window=new EventTarget(),document=new EventTarget();
  const localStorage={
    get length(){return store.size;},key:i=>[...store.keys()][i],
    getItem:k=>store.get(k)??null,setItem(k,v){writes.push(k);store.set(k,v);},
    removeItem:k=>store.delete(k)
  };
  Object.assign(window,{
    YOWEN_AUTH_CONFIG:{supabaseUrl:'https://local.invalid'},
    YowenID:{accessToken:()=>env.access()},
    YWIdn:{account:actor,scope:'',isCurrent:()=>env.uid===actor},
    ywLock:{writable:()=>env.writable},__yuwenLocal:{ok:true}
  });
  const fetch=async(url,init)=>{
    if(url==='/api/characters?view=labels')return reply(env.status,env.names.map(name=>({name})));
    assert.equal(url,'https://local.invalid/functions/v1/llm/forum/purge-char');
    assert.equal(init.method,'POST');
    assert.equal(init.headers.Authorization,'Bearer '+token(actor));
    calls.push(JSON.parse(init.body).char_name);
    return env.send?env.send(init.signal):reply();
  };
  vm.runInNewContext(source,{window,document,localStorage,fetch,console,AbortController,
    atob,CustomEvent,clearTimeout,setTimeout:fn=>{env.scheduled=fn;return 1;}});
  const gone=window.YWCharGone;
  return {env,document,store,writes,calls,gone,pending:()=>[...gone.pending()]};
}

{
  const {gone,store,writes}=fixture();
  await gone.flush();
  assert.equal(store.has(key),false);
  assert.deepEqual(writes,[]);
  store.set(key,JSON.stringify([{name:'久遠',at:Date.now()-31*864e5}]));
  await gone.flush();
  assert.equal(store.get(key),'[]');
  await gone.flush();
  assert.deepEqual(writes,[key]);
  console.log('✓ empty checks make no writes and expired entries are pruned once');
}
{
  const {env,gone,pending,calls}=fixture();
  gone('local1','春');
  gone('local2','夏',{dup:true});
  env.access=async()=>token('another');
  assert.equal(await gone.flush(),false);
  env.access=async()=>{env.uid='another';return token(actor);};
  assert.equal(await gone.flush(),false);
  env.uid=actor;
  env.writable=false;
  env.access=async()=>token(actor);
  assert.equal(await gone.flush(),false);
  assert.deepEqual(pending(),['春']);
  assert.deepEqual(calls,[]);
  console.log('✓ different credential, late token and read-only tab retain the original queue');
}
{
  const {env,gone,pending,calls}=fixture();
  gone('local3','秋');
  env.names=['秋'];
  await gone.flush();
  assert.deepEqual(calls,[]);
  assert.deepEqual(pending(),['秋']);
  env.names=[];
  env.status=503;
  await gone.flush();
  assert.deepEqual(calls,[]);
  assert.deepEqual(pending(),['秋']);
  env.status=200;
  env.send=async()=>reply(503);
  assert.equal(await gone.flush(),false);
  assert.deepEqual(pending(),['秋']);
  env.send=async()=>{gone('local4','冬');return reply();};
  await gone.flush();
  assert.deepEqual(pending(),['冬']);
  env.send=null;
  assert.equal(await gone.flush(),true);
  assert.deepEqual(pending(),[]);
  assert.deepEqual(calls,['秋','秋','冬']);
  console.log('✓ restored name, read failure, temporary service failure and concurrent enqueue');
}
{
  const {env,gone,pending,calls}=fixture();
  gone('local7','晨光');
  env.send=async()=>reply(400,{code:'TEMPORARY'});
  assert.equal(await gone.flush(),false);
  assert.deepEqual(pending(),['晨光']);
  env.send=async()=>reply(400,{code:'FORUM_CHAR'});
  assert.equal(await gone.flush(),true);
  assert.deepEqual(pending(),[]);
  assert.deepEqual(calls,['晨光','晨光']);
  console.log('✓ only a confirmed invalid character name drops a rejected entry');
}
for(const event of ['yw:writer-paused','yw:owner-leaving','yowen:logout']){
  const {env,gone,document,pending,calls}=fixture();
  gone('local5','書店');
  gone('local6','圖書館');
  let aborted=false;
  env.send=async signal=>{
    document.dispatchEvent(new Event(event));
    aborted=signal.aborted;
    return reply();
  };
  assert.equal(await gone.flush(),false);
  assert.equal(aborted,true);
  assert.deepEqual(calls,['書店']);
  assert.deepEqual(pending(),['書店','圖書館']);
}
console.log('✓ writer handover, logout and owner switch interrupt an in-flight batch');
