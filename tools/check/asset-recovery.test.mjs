// Exercise the production service worker with a deterministic clock.
// Real element fetches and iframe navigations live in the two recovery E2Es.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {accountScripts} from './offline-entry-set.mjs';
import {webcrypto} from 'node:crypto';

const src=await readFile(new URL('../../sw.js',import.meta.url),'utf8');
const scope='https://test.invalid/path/';
const source=scope+'os/connect.js', alias=source+'?v=20261216-mobile1';
const frame=scope+'os/Angel.html';
function resource(url,{status=503,type='basic',redirected=false,headers={},body='test'}={}) {
  const mime=url.endsWith('.html')?'text/html':url.endsWith('.css')?'text/css':'application/javascript';
  const entry=new Response(body,{status,headers:{'Content-Type':mime,...headers}});
  return Object.defineProperties(entry,{type:{value:type},url:{value:url},redirected:{value:redirected}});
}
function fixture(runtime=false) {
  let now=50000;
  const calls=[],waits=[],events={},timers=new Set(),data=new Map();
  const opts={};
  const navigator={onLine:true,connection:{}};
  const self={registration:{scope},navigator,location:new URL(scope),addEventListener(k,f){events[k]=f;}};
  const caches={
    async match(url,options){
      if(options?.cacheName!==state.SHELL || options.ignoreSearch)throw Error('unsafe lookup');
      return data.get(url);
    },
    async open(name){
      return {async match(key){return name===state.SHELL?data.get(key):null;},
        async put(key,res){data.set(key,res);},async keys(){return [...data.keys()];}};
    }
  };
  const fetch=async(url,init)=>{
    calls.push({url,init});
    if(opts.hang)return new Promise((_,fail)=>init.signal.addEventListener('abort',()=>fail(Error('deadline'))));
    if(opts.throw)throw Error('network');
    return resource(opts.change||url.url||url,{status:200,...opts.retry});
  };
  function setTimeout(fn,ms){
    const task={fn,ms};timers.add(task);
    waits.push(ms);
    setImmediate(()=>{
      if(!timers.delete(task))return;
      if(ms<1500)opts.delay?.();
      fn();
    });
    return task;
  }
  if(runtime)self.crypto=webcrypto;
  const state=vm.runInNewContext(src+'\n;({SHELL,retryAsset,pairedAsset,retriedAssets,asset,ENTRY_ALIASES})',
    {self,caches,fetch,URL,Response,Headers,Request,AbortController,Date:{now:()=>now},
      setTimeout:runtime?globalThis.setTimeout:setTimeout,clearTimeout:runtime?clearTimeout:task=>timers.delete(task)});
  async function run({url=alias,req={},first={},headers={}}={}){
    const r={url,method:'GET',cache:'default',mode:'cors',credentials:'same-origin',
      headers:new Headers(headers),...req};
    const error=resource(url,first);
    const response=await state.retryAsset(r,url,error);
    return {recovered:error!==response,response};
  }
  return {calls,waits,timers,events,state,opts,navigator,run,data,advance:ms=>now+=ms};
}
// The public scripts are versioned together. Validate cache hits and live
// replacements before executing them, even while a new worker is installing.
for(const path of accountScripts){
  const url=scope+path,bytes=await readFile(new URL('../../'+path,import.meta.url));
  const changed=Buffer.from(bytes);changed[0]^=1;
  for(const scenario of ['hit','damaged','reload','stale','offline']){
    const t=fixture(true),jobs=[];
    const key=[...t.state.ENTRY_ALIASES].find(([,target])=>target===url)?.[0];
    assert.ok(key?.startsWith(url+'?v='));
    const req=new Request(key,{cache:scenario==='reload'?'reload':'default'});
    const fetchIt=()=>t.state.asset({waitUntil:p=>jobs.push(p)},req,new URL(key));
    if(scenario!=='stale')t.data.set(url,resource(url,{status:200,body:scenario==='damaged'?changed:bytes}));
    if(scenario==='offline'){t.navigator.onLine=false;t.opts.throw=true;}
    t.opts.retry={body:scenario==='damaged'?bytes:changed};
    if(scenario==='stale'){
      await assert.rejects(fetchIt(),/Account module does not match/);
      assert.equal(t.data.size,0);
    }else{
      const res=await fetchIt();
      assert.deepEqual(Buffer.from(await res.arrayBuffer()),bytes,scenario);
    }
    await Promise.all(jobs);
    assert.equal(t.calls.length,['hit','offline'].includes(scenario)?0:1,scenario);
    for(const {url:request,init} of t.calls){
      assert.equal(request.url,url);
      assert.equal(init.credentials,'omit');
      assert.equal(init.redirect,'error');
    }
  }
  console.log('✓ account code stays on its exact version, online and offline',path);
}

let count=0;
for(const status of [502,503,504]){
  const t=fixture();
  const {recovered}=await t.run({first:{status}});
  assert.ok(recovered);
  assert.equal(t.calls.length,1);
  const {url,init}=t.calls[0];
  assert.equal(url,alias);
  assert.equal(init.credentials,'omit');
  assert.equal(init.referrerPolicy,'no-referrer');
  assert.equal(init.cache,'no-cache');
  assert.equal(init.method,'GET');
  assert.equal(init.redirect,'error');
  assert.equal(init.headers,undefined);
  assert.ok(t.waits[0]>=180&&t.waits[0]<=300);
  assert.equal(t.waits[1],1500);
  assert.equal(t.timers.size,0);
  count++;
}
for(const params of [
  ...[200,400,401,403,404,409,429,500,501,505].map(status=>({first:{status}})),
  ...['api/chat.js','os/unknown.js','index.html','os/Angel.html','os/ta-phone.js?c=profile',
    'os/ta-phone.js?v=stale','os/skin/aero-sky.svg','sw.js'].map(path=>({url:scope+path})),
  {url:'https://other.invalid/os/connect.js'}, {url:frame+'?build=1',req:{mode:'navigate',destination:'iframe'}},
  {req:{method:'POST'}},{req:{credentials:'include'}},{req:{cache:'no-store'}},{req:{cache:'only-if-cached'}},
  {req:{url:source}},{req:{signal:AbortSignal.abort()}},
  ...['X-Api-Key','X-Goog-Api-Key','X-Account','Authorization','Proxy-Authorization','Cookie','Range']
    .map(key=>({headers:{[key]:'fixture'}})),
  {headers:{'Cache-Control':'no-store'}},{first:{type:'opaque'}},{first:{redirected:true}},
  ...[{'Retry-After':'0'},{'Content-Range':'bytes 1-2/3'},{Vary:'*'},{Vary:'Authorization'},
    {Vary:'Origin'},{'Cache-Control':'private'},{'Cache-Control':'no-store'}].map(headers=>({first:{headers}}))
]){
  const t=fixture();
  const {recovered}=await t.run(params);
  assert.equal(recovered,false,JSON.stringify(params));
  assert.equal(t.calls.length,0);
  assert.equal(t.waits.length,0);
  count++;
}
for(const mode of ['offline','saveData','cancel','laterOffline','laterSaveData']){
  const t=fixture();
  const c=new AbortController();
  if(mode==='offline')t.navigator.onLine=false;
  if(mode==='saveData')t.navigator.connection.saveData=true;
  t.opts.delay=()=>{
    if(mode==='cancel')c.abort();
    if(mode==='laterOffline')t.navigator.onLine=false;
    if(mode==='laterSaveData')t.navigator.connection.saveData=true;
  };
  assert.equal((await t.run({req:{signal:c.signal}})).recovered,false);
  assert.equal(t.calls.length,0);
  assert.equal(t.timers.size,0);
  count++;
}
for(const opts of [
  {throw:true},{hang:true},{change:source},
  ...[{status:503},{status:206},{type:'opaque'},{redirected:true},{body:null},
    ...[{'Content-Range':'bytes 1-2/3'},{'Content-Type':'text/html'},{'Content-Length':'0'},
      {Vary:'Cookie'},{Vary:'Origin'},{'Cache-Control':'no-store'},{'Cache-Control':'private'}].map(headers=>({headers}))
  ].map(retry=>({retry}))
]){
  const t=fixture();
  Object.assign(t.opts,opts);
  const {response,recovered}=await t.run();
  assert.equal(recovered,false);
  assert.equal(response.status,503);
  assert.equal(t.calls.length,1);
  assert.equal(t.timers.size,0);
  if(opts.hang)assert.ok(t.calls[0].init.signal.aborted);
  count++;
}
{
  const t=fixture();
  // Two distinct peers compete with a duplicate and its version alias.
  // Do not assume that CacheStorage finishes before an unrelated lookup.
  const urls=[alias,alias,source,frame,scope+'os/ta-phone.js'];
  const run=url=>t.run({url,req:url.endsWith('.html')?{mode:'navigate',destination:'iframe',credentials:'include'}:{}});
  const attempts=await Promise.all(urls.map(run));
  assert.equal(attempts.filter(v=>v.recovered).length,3);
  assert.equal(t.calls.length,3);
  assert.equal(t.calls.filter(v=>[alias,source].includes(v.url)).length,1);
  assert.equal((await run(scope+'os/Workspace.html')).recovered,false);
  assert.equal(t.calls.length,3);
  t.advance(29999);
  assert.equal((await run(alias)).recovered,false);
  t.advance(1);
  assert.equal((await run(alias)).recovered,true);
  assert.equal(t.state.retriedAssets.size,1);
  t.advance(-60000);
  assert.equal((await run(alias)).recovered,true);
  count++;
}
for (const [key,other] of [[source,alias],[alias,source]]) {
  const t=fixture();
  const value=resource(other,{status:200});
  t.data.set(other,value);
  assert.equal((await t.run({url:key})).response,value);
  assert.equal(t.calls.length,0);
  assert.equal(t.state.retriedAssets.size,0);
  assert.equal(await t.state.pairedAsset(source+'?v=stale'),null);
  for(const bad of [resource(other+'?id=1',{status:200}),resource(other,{status:200,redirected:true}),
    resource(other,{status:200,headers:{Vary:'origin'}}),resource(other,{status:200,headers:{'Cache-Control':'private'}})]){
    t.data.set(other,bad);
    assert.ok(!(await t.state.pairedAsset(key)));
  }
  count++;
}
console.log('✓',count,'static retry, deadline, credential, cache alias and shared budget cases');
