// Exercise the real worker with a clock and cached public files. The device
// still claims it is online, but the connection to the origin is down.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import vm from 'node:vm';
const scope='https://local.invalid/',handlers={},calls=[];
let now=Date.now(),reply='drop',rejectLate;
const worker={registration:{scope},location:new URL(scope),navigator:{onLine:true},
  addEventListener(k,f){handlers[k]=f}};
const shell=new Map();
for(const path of ['index.html','os/Home.dc.html','os/Main.dc.html','os/bridge.js']){
  const mime=path.endsWith('.html')?'text/html':'application/javascript';
  shell.set(scope+path,()=>new Response(path,{headers:{'content-type':mime,etag:'"etag1"'}}));
}
const stores={open:async name=>({match:async k=>name.startsWith('yw-shell-')?shell.get(k)?.():undefined,
    put:async()=>{},keys:async()=>[],delete:async()=>false}),match:async()=>undefined};
let lastSignal;
const fetch=async (req,options={})=>{
  lastSignal=options.signal || req.signal;
  calls.push(req.url||req);
  if(reply==='drop')throw new TypeError('disconnected');
  if(reply==='late')return new Promise((_,reject)=>{rejectLate=reject;});
  if(reply==='abort')throw new DOMException('cancelled','AbortError');
  const r=new Response(null,{status:reply});
  Object.defineProperty(r,'type',{value:'basic'});
  return r;
};
const ctx=vm.createContext({self:worker,navigator:worker.navigator,caches:stores,Headers,URL,Response,Request,
  setTimeout,clearTimeout,fetch,AbortController,Date:class extends Date{static now(){return now}}});
vm.runInContext(readFileSync(new URL('../../sw.js',import.meta.url),'utf8'),ctx);
const get=async(path,options={})=>{
  const request=new Request(scope+path,options);
  if(!path.endsWith('.js'))Object.defineProperty(request,'mode',{value:'navigate'});
  const tasks=[];let response;
  handlers.fetch({request,respondWith(v){response=v},waitUntil(p){tasks.push(p)}});
  const r=await response;
  await Promise.all(tasks);
  return r?.text();
};
const home='os/Home.dc.html',chat='os/Main.dc.html';
function memoryHint(url=scope+'os/Memory.html',type='window') {
  let closed=false,answer;
  const port={postMessage(value){answer=value},close(){closed=true}};
  handlers.message({source:{type,url},data:{type:'yw-memory-link'},ports:[port]});
  assert.equal(closed,true);
  return answer;
}
assert.equal(memoryHint(),false);
assert.equal(await get('index.html'),'index.html');
assert.equal(memoryHint(),true);
assert.equal(memoryHint(scope+'os/Memory.html?view=map#stars'),true);
assert.equal(memoryHint(scope+'os/Memory.html','worker'),undefined);
assert.equal(memoryHint(scope+'os/Universe.html?source=memory'),true);
assert.equal(memoryHint(scope+'os/Universe.html','worker'),undefined);
assert.equal(memoryHint(scope+'os/Universe.html.other'),undefined);
assert.equal(memoryHint('https://other.invalid/os/Universe.html'),undefined);
assert.equal(memoryHint(scope+'os/Memory.html.other'),undefined);
assert.equal(memoryHint('https://other.invalid/os/Memory.html'),undefined);
assert.equal(memoryHint(scope+'os/Notes.html'),undefined);
assert.equal(calls.length,1,'no connectivity probe when opening the notebook');
assert.equal(await get(home),home);
assert.equal(await get(chat),chat);
assert.deepEqual(calls,[scope+'index.html'],'cached documents must share a brief connection failure');
assert.equal(await get('os/bridge.js'),'os/bridge.js');
assert.equal(calls.length,1,'do not revalidate an already verified shell script on a broken connection');
assert.equal(await get('index.html?token=hidden'),undefined);
assert.equal(await get(home,{headers:{authorization:'Bearer fixture'}}),undefined);
assert.equal(await get('api/chat'),undefined);
assert.equal(calls.length,1,'private requests are outside this cache');
await get('uncached.html');
assert.equal(calls.length,2,'uncached pages still try the network');
await get(home,{cache:'reload'});
assert.equal(calls.length,3,'explicit reload bypasses the pause');
await get(home);
assert.equal(calls.length,3);
now+=5100;
await get(chat);
assert.equal(calls.length,4,'retry after the short pause even without a connection event');
handlers.online();
await get(chat);
assert.equal(calls.length,5,'reconnect immediately resumes network checks');
reply=304;
await get(chat,{cache:'no-cache'});
await get(home);
assert.equal(calls.length,7,'successful revalidation resets the pause');
reply=503;
await get(chat);
await get(home);
assert.equal(calls.length,9,'an HTTP failure is not loss of connectivity');
reply='drop';
const cancellation=new AbortController();cancellation.abort();
await get(home,{signal:cancellation.signal});
assert.equal(calls.length,9,'cancellation before dispatch must not start a revalidation');
assert.equal(memoryHint(),false);
reply='late';
const started=new AbortController();
const interrupted=get(home,{signal:started.signal});
for(let i=0;i<100 && !rejectLate;i++)await new Promise(resolve=>setImmediate(resolve));
assert.equal(typeof rejectLate,'function','revalidation should have started');
assert.equal(lastSignal?.aborted,false,'there must be a deadline for a cached document');
started.abort();
assert.equal(lastSignal.aborted,true,'release an obsolete document before its deadline');
rejectLate(new TypeError('cancelled navigation'));
await interrupted;
rejectLate=null;
assert.equal(calls.length,10);
assert.equal(calls.at(-1),scope+home);
assert.equal(memoryHint(),false,'cancelling a pending navigation is not a connection outage');
reply='drop';
await get(chat);
assert.equal(calls.at(-1),scope+chat);
assert.equal(calls.length,11,'aborting one navigation must not suppress other documents');
handlers.online();
reply='late';
const pending=get(chat);
while(!rejectLate)await new Promise(resolve=>setImmediate(resolve));
handlers.message({source:{type:'window',url:scope+'index.html'},data:{type:'yw-online'}});
rejectLate(new TypeError('old connection closed'));
assert.equal(await pending,chat);
reply=304;
assert.equal(await get(home),home);
assert.equal(calls.length,13,'late errors before reconnect must not trip the new connection');
assert.equal(memoryHint(),false);
reply='drop';
await get(chat,{cache:'reload'});
assert.equal(memoryHint(),true);
now+=30000;
assert.equal(memoryHint(),false,'a transient outage cannot permanently disable 3D');
worker.navigator.onLine=false;
assert.equal(memoryHint(),true);
worker.navigator.onLine=true;
await get(chat,{cache:'reload'});
assert.equal(memoryHint(),true);
handlers.message({source:{type:'window',url:scope+'index.html'},data:{type:'yw-online'}});
assert.equal(memoryHint(),false,'the next mount can try the full renderer');
console.log('✓ public page fallback, explicit reload, reconnect, stale failures and cache isolation');

// The event reader and the renderer share a hint, with different deadlines.
// A slow worker must not enable an unreachable editor on the first click.
{
  const src=readFileSync(new URL('../../os/bridge.js',import.meta.url),'utf8');
  const code=src.slice(src.indexOf('  function memoryLinkDown('),src.indexOf('    send(token,until){'));
  assert(code.includes('const memoryIntent=Object.freeze'));
  const probes=[];
  let cached=false,answer=true,success=false,delay=260;
  const nav={onLine:true,serviceWorker:{controller:{postMessage(data,[port]){
    assert.equal(data.type,'yw-memory-link');
    if(answer==='error')throw new Error('old worker');
    if(answer==='silent'){port.close();return;}
    const value=answer;
    setTimeout(()=>{port.postMessage(value);port.close();},delay);
  }}}};
  const controls=vm.runInNewContext(code+'}); memoryIntent;',{
    navigator:nav,MessageChannel,setTimeout,clearTimeout,AbortController,URL,
    TOP:{document:{querySelector:()=>({content:'correct-build'})}},
    location:{href:scope+'os/Universe.html?never-send-this'},
    caches:{async match(url,options){
      assert.ok(['yw-shell-correct-build','yw-pages-correct-build'].includes(options.cacheName));
      return cached?{ok:true,type:'basic'}:null;
    }},
    async fetch(url,options){
      assert.equal(url.href,scope+'os/Memory.html');
      assert.equal(options.method,'HEAD');
      assert.equal(options.credentials,'omit');
      assert.equal(options.referrerPolicy,'no-referrer');
      assert.equal(options.redirect,'error');
      assert.equal(options.cache,'no-store');
      probes.push(url.href);
      return {ok:success};
    }
  });
  assert.equal(await controls.available(),false);
  delay=0;cached=true;
  assert.equal(await controls.available(),true);
  cached=false;answer=false;
  assert.equal(await controls.available(),true);
  assert.equal(probes.length,0);
  answer='silent';
  assert.equal(await controls.available(),false);
  assert.equal(probes.length,1);
  answer='error';success=true;
  assert.equal(await controls.available(),true);
  nav.onLine=false;
  assert.equal(await controls.available(),false);
  cached=true;
  assert.equal(await controls.available(),true);
  assert.equal(probes.length,2);
  console.log('✓ delayed, unavailable and older workers, isolated memory cache and reconnect');
}
