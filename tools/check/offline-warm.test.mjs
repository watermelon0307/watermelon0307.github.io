// A real service worker can terminate between two launches. Simulate a new
// global for each run and retain only Cache Storage. No production requests.
import assert from 'node:assert/strict';
import {accountScripts,entryFiles} from './offline-entry-set.mjs';
import {readFile} from 'node:fs/promises';
import {webcrypto} from 'node:crypto';
import vm from 'node:vm';
const src=await readFile(new URL('../../sw.js',import.meta.url),'utf8');
const scope='https://fixtures.invalid/warmth/';
const roster=JSON.parse(src.match(/const ROLE_PACK = (\[[^\n]+\]);/)[1])[0];
const roles=await readFile(new URL('../../'+roster,import.meta.url));
const artwork = new Map(await Promise.all(JSON.parse(src.match(/const APPLE_FILES = (\[[^\n]+\]);/)[1])
  .map(async ([name])=>[scope+name,await readFile(new URL('../../'+name,import.meta.url))])));
const chunks = new Map(await Promise.all(JSON.parse(src.match(/const ENTRY_MODULE_FILES = (\[[^\n]+\]);/)[1])
  .map(async ([name])=>[scope+name,await readFile(new URL('../../'+name,import.meta.url))])));
const story=new Map(await Promise.all(JSON.parse(src.match(/const VN_FILES = (\[[^\n]+\]);/)[1])
  .map(async ([name])=>[scope+name,await readFile(new URL('../../'+name,import.meta.url))])));
const memory=new Map(await Promise.all(['os/memory.js','os/memory-vec.js','os/memory-tidy.js','os/memory-shore.js','os/memory-3d.js','os/memory-3d-lite.js','os/memory.css']
  .map(async path=>[scope+path,await readFile(new URL('../../'+path,import.meta.url))])));
const wallet=new Map(await Promise.all(['os/Pay.html','os/pay-ask.js','os/pay.js','os/pay.css']
  .map(async path=>[scope+path,await readFile(new URL('../../'+path,import.meta.url))])));
const lesson=new Map(await Promise.all(['os/FirstChat.dc.html','os/first-chat.js','os/first-chat.css']
  .map(async path=>[scope+path,await readFile(new URL('../../'+path,import.meta.url))])));
const runtime=scope+'os/lib/dc-runtime.js';
const renderer=await readFile(new URL('../../os/lib/dc-runtime.js',import.meta.url));
const accounts=new Map(await Promise.all(accountScripts
  .map(async path=>[scope+path,await readFile(new URL('../../'+path,import.meta.url))])));
const js=scope+'os/chat-real.js', css=scope+'os/chat-forms.css';
const modified='Thu, 01 Jan 2026 12:00:00 GMT';
const hour=3600000;
function setup(){
  const stores=new Map(),calls=[];
  let now=Date.parse('2026-12-16T14:00:00Z');
  const options={blocked:false,full:false,offline:false,saveData:false,low:false};
  const time=class extends Date {static now(){return now;}};
  const cache=name=>{
    if(!stores.has(name))stores.set(name,new Map());
    return stores.get(name);
  };
  const caches={
    async keys(){return [...stores.keys()];},
    async match(k,o){
      if(options.blocked)throw Error('read unavailable');
      if(options.reopen && o.cacheName.startsWith('yw-shell-'))return options.reopen(k);
      return cache(o.cacheName).get(k)?.clone();
    },
    async delete(k){return stores.delete(k);},
    async open(name){
      if(options.blocked && !name.startsWith('yw-shell-'))throw Error('storage temporarily unavailable');
      const data=cache(name);
      return {
        async match(url){
          if(options.failOnce===url){options.failOnce=null;throw Error('transient Cache handle loss');}
          const entry=data.get(url);
          return entry?.type==='basic'?entry:entry?.clone();
        },
        async put(url,res){
          if(options.full && !name.startsWith('yw-shell-'))throw Error('quota');
          data.set(url,res);
        },
        async delete(url){return data.delete(url);}
      };
    }
  };
  function tagged(url,body,status,headers={}){
    const res=new Response(body,{status,headers});
    return Object.defineProperties(res,{url:{value:url},type:{value:'basic'}});
  }
  function file(url,headers={}){
    const path=new URL(url).pathname;
    const type=path.endsWith('.css')?'text/css':path.endsWith('.html')?'text/html':path.endsWith('.wasm')?'application/wasm':'application/javascript';
    if(url===runtime||chunks.has(url)||accounts.has(url)||memory.has(url)||lesson.has(url)||wallet.has(url)||story.has(url))return tagged(url,url===runtime?renderer:chunks.get(url)||accounts.get(url)||memory.get(url)||lesson.get(url)||wallet.get(url)||story.get(url),200,{'Content-Type':type,
      Date:new Date(now-hour*4).toUTCString(),ETag:'"public-v1"',...headers});
    if(artwork.has(url))return tagged(url,artwork.get(url),200,{'Content-Type':'image/webp',
      Date:new Date(now-hour*4).toUTCString(),ETag:'"public-v1"',...headers});
    if(url===scope+roster)return tagged(url,roles,200,{'Content-Type':'application/octet-stream',
      Date:new Date(now-hour*4).toUTCString(),ETag:'"public-v1"',...headers});
    return tagged(url,'old body',200,{'Content-Type':type,Date:new Date(now-hour*4).toUTCString(),
      ETag:'"public-v1"', 'Last-Modified':modified,...headers});
  }
  async function fetch(input,init){
    if(input?.cache==="only-if-cached" && options.httpCache)return options.httpCache(input);
    const url=typeof input==='string'?input:input.url;
    if(options.request)return options.request(url,init);
    const headers=new Headers(init?.headers);
    calls.push({url,tag:headers.get('If-None-Match'),date:headers.get('If-Modified-Since')});
    if(options.response)return options.response(url,headers);
    if(headers.has('If-None-Match'))return tagged(url,null,304,{ETag:headers.get('If-None-Match')});
    if(headers.has('If-Modified-Since'))return tagged(url,null,304,{'Last-Modified':modified});
    return file(url,{Date:new Date(now).toUTCString()});
  }
  const boot=(list=[js,css],source=src)=>{
    const events={};
    const self={location:new URL(scope),registration:{scope,waiting:options.waiting},crypto:options.noCrypto ? null : webcrypto,clients:{async claim(){}},
      navigator:{onLine:!options.offline,userAgentData:options.unverified?null:{brands:[{brand:'Chromium'}]},connection:{saveData:options.saveData,effectiveType:options.network},storage:{async estimate(){return {usage:options.low?95:15,quota:100};}}},
      addEventListener(key,fn){events[key]=fn;}};
    const api=vm.runInNewContext(source+'\n;({WARM_LIST,SHELL,asset,inflight,REOPEN,noteChecked,storeChecks,page,newer(){newAt=Date.now()}})',
      {self,caches,fetch,URL,Response,Request,Headers,AbortController,setTimeout,clearTimeout,Date:time,TextEncoder,crypto:webcrypto});
    if(list)api.WARM_LIST.splice(0,api.WARM_LIST.length,...list);
    function trigger(key,id,type='yw-warm'){
      let job;
      events[key]({data:{type},source:{id,url:options.source},waitUntil(result){job=result;}});
      return job;
    }
    return {shell:cache(api.SHELL),entries:[...api.WARM_LIST],name:api.SHELL,activate:()=>trigger('activate'),warm:id=>trigger('message',id),pause:id=>trigger('message',id,'yw-warm-pause'),
      required:api.REOPEN, newer:api.newer,
      async mark(url,response){
        const checked=[];
        assert.ok(await api.noteChecked(checked,api.WARM_LIST.indexOf(url),url,response,response,true));
        await api.storeChecks(checked);
      },
      document:(url,cache='default')=>api.page({waitUntil(){}},new Request(url,{cache}),new URL(url)),
      foreground:(url,cache='default')=>api.asset({waitUntil(){}},new Request(url,{cache}),new URL(url))};
  };
  function seed(mode,urls){
    const {shell,entries}=boot(urls);
    for(const url of entries){
      const r=file(url);
      if(mode==='date')r.headers.delete('ETag');
      shell.set(url,r);
    }
    return entries;
  }
  async function run(list,source){
    calls.length=0;
    await boot(list,source).warm();
    return calls.length;
  }
  return {boot,run,options,caches,cache,stores,calls,file,tagged,seed,tick:n=>now+=n};
}

// An unopened keyboard is optional. Its first response is executable,
// so a stale or private response must never be handed to the browser.
{
  const t=setup();
  const {shell,required,entries,foreground}=t.boot(null);
  for(const name of ['zh','ja','ko','hw','hw-worker']){
    const rel='os/ime/'+name+'.js', url=scope+rel;
    assert.ok(!required.includes(url) && !entries.includes(url),rel);
    const bytes=await readFile(new URL('../../'+rel,import.meta.url));
    const stale=Buffer.from(bytes);
    stale[stale.length-1]^=1;
    const send=(body,headers={})=>t.tagged(url,body,200,{'Content-Type':'application/javascript',...headers});
    for(const response of [()=>send(stale),()=>send(bytes,{'Cache-Control':'private'})]){
      t.options.response=response;
      await assert.rejects(foreground(url),/Keyboard module does not match/);
      assert.ok(!shell.has(url));
    }
    t.options.response=()=>send(bytes);
    assert.deepEqual(Buffer.from(await (await foreground(url)).arrayBuffer()),bytes);
    shell.set(url,send(bytes));
    t.options.response=()=>{throw Error('unexpected network request');};
    const count=t.calls.length;
    assert.deepEqual(Buffer.from(await (await foreground(url)).arrayBuffer()),bytes);
    assert.equal(t.calls.length,count);
    shell.delete(url);
  }
  console.log('✓ keyboards load on demand and check the exact public script before first use');
}

// A page can have downloaded the shell before the worker became active.
// Use the exact build's files and a separate HTTP cache. Network responses
// below are counted independently of local lookups and Cache Storage reads.
{
  const core=scope+'index.app.js', style=scope+'index.app.css';
  const realCore=await readFile(new URL('../../index.app.js',import.meta.url));
  const realStyle=await readFile(new URL('../../index.app.css',import.meta.url));
  const html=await readFile(new URL('../../index.html',import.meta.url),'utf8');
  const versioned=scope+html.match(/src="\.\/(index\.app\.js\?v=[0-9a-f]{20})"/)[1];
  const stamp=Date.parse('2026-12-16T14:00:00Z');
  const date=ms=>new Date(stamp+ms).toUTCString();
  function cache(t,url,bytes,headers={},status=200) {
    return t.tagged(url,bytes,status,{'Content-Type':url===style?'text/css':'application/javascript',
      'Date':date(0),'Cache-Control':'max-age=600','Vary':'Accept-Encoding',
      'Content-Encoding':'gzip','Content-Length':'99','ETag':'"desktop"',...headers});
  }
  for (const [url,original,bytes] of [[core,versioned,realCore],[style,style,realStyle]]) {
    const t=setup(), w=t.boot([url]);
    t.options.source=scope+'index.html?from=intro#/';
    let lookups=0;
    t.options.httpCache=r=>{
      assert.equal(r.url,original);
      assert.equal(r.cache,'only-if-cached');
      assert.equal(r.mode,'same-origin');
      assert.equal(r.redirect,'error');
      lookups++;
      return cache(t,original,bytes);
    };
    await w.warm('a');
    assert.equal(lookups,1);
    assert.equal(t.calls.length,0,'fresh verified file should not be requested again');
    const local=w.shell.get(url);
    assert.equal(local?.url,original);
    assert.deepEqual(Buffer.from(await local.clone().arrayBuffer()),bytes);
    await t.boot([url]).warm('b');
    assert.equal(lookups,1,'existing shell takes priority');
    assert.equal(t.calls.length,0);
    assert.deepEqual(Buffer.from(await (await w.foreground(original)).clone().arrayBuffer()),bytes);
    assert.equal(t.calls.length,0);
    if(url===core) {
      t.tick(5*hour);
      await w.warm('c');
      assert.deepEqual(t.calls,[{url:core,tag:null,date:null}],'never forward an alias validator');
    }
  }
  const invalid=Buffer.from(realStyle);
  invalid[0]^=1;
  for (const [why,headers] of [
      ['damaged',{}],['missing',{}],['foreign',{}],['redirect',{}],['short',{}],['abort',{}],
      ['html',{'Content-Type':'text/html'}],['length',{'Content-Encoding':'','Content-Length':'3'}],
      ['private',{'Cache-Control':'private,max-age=600'}],['no store',{'Cache-Control':'no-store, max-age=600'}],
      ['must check',{'Cache-Control':'must-revalidate,max-age=600'}],['no-cache',{'Pragma':'no-cache'}],
      ['label',{'Vary':'Accept-Language'}],['account',{'Vary':'Cookie'}],['range',{'Content-Range':'bytes 0-99/200'}],
      ['expired',{'Date':date(-600000)}],['ahead',{'Date':date(1000)}],['bad date',{'Date':'no'}],
      ['old proxy',{'Age':'600'}],['bad age',{'Age':'-1'}],['too short',{'Cache-Control':'max-age=33'}],
      ['concurrent update',{}]]) {
    const t=setup(), w=t.boot([style]);
    t.options.source=scope;
    let read=0;
    t.options.httpCache=()=>{
      read++;
      if (why==='abort') throw Error('cache lookup unavailable');
      if (why==='missing') return undefined;
      const reply=cache(t,why==='foreign'?style+'?v=wrong':style,
        why==='damaged'?invalid:why==='short'?realStyle.subarray(0,-1):realStyle,headers);
      if (why==='length')reply.headers.delete('Content-Encoding');
      if (why==='redirect')Object.defineProperty(reply,'redirected',{value:true});
      if (why==='concurrent update') w.newer();
      return reply;
    };
    await w.warm('a');
    assert.equal(read,1,why);
    assert.equal(t.calls.length,1,why);
    assert.equal(t.calls[0].url,style,why);
    assert.equal(await w.shell.get(style).clone().text(),'old body',why);
  }
  for (const why of ['other','cross-origin','unverified','crypto','newer','unknown','stamped','existing']) {
    const t=setup(), key=why==='unknown'?scope+'extra.js':core;
    if(why==='crypto') t.options.noCrypto=true;
    if(why==='unverified'){
      t.options.unverified=true;
      t.options.response=url=>cache(t,url,realCore);
    }
    t.options.source=why==='other'?scope+'os/App.html':why==='cross-origin'?'https://elsewhere.invalid/':scope;
    const w=t.boot([key]);
    if(why==='newer')w.newer();
    if(why==='existing')w.shell.set(key,t.file(key));
    let read=0;
    t.options.httpCache=()=>{read++;return cache(t,versioned+'0',realCore)};
    await w.warm('a');
    assert.equal(read,why==='stamped'?1:0,why);
    assert.equal(t.calls.length,1,why);
  }
  // An unsupported probe for "/" may silently go online. Do not save
  // that response against index.html: its URL and validators differ.
  for(const source of [scope,scope+'index.html?from=intro']) {
    const t=setup(),key=scope+'index.html';
    t.options.unverified=true;
    t.options.source=source;
    const w=t.boot([key]);
    t.options.response=url=>t.tagged(url,html,200,{
      'Content-Type':'text/html','Cache-Control':'max-age=600',Date:date(0)});
    await w.warm('a');
    assert.deepEqual(t.calls.map(c=>c.url),[key]);
    assert.equal(w.shell.get(key)?.url,key);
  }
  // Reproduce a transient Cache handle loss and the two-minute window
  // after ANY other document has changed. Neither changes the exact
  // release stamp requested by the desktop.
  for(const location of [core,versioned]){
    const wrong=Buffer.from(realCore);
    wrong[wrong.length-1]^=1;
    for(const issue of ['missing','lost','update','truncated','wrong','other','vary','private','expired',
                        'reload','no-cache','no-store','no-validation','query','plain','unversioned']){
      const t=setup(), w=t.boot(null);
      const damaged=issue==='truncated'||issue==='wrong';
      const response=cache(t,issue==='other'?versioned+'0':location,
        damaged?(issue==='wrong'?wrong:realCore.subarray(0,realCore.length-1)):realCore,
        issue==='vary'?{Vary:'Cookie'}:issue==='private'?{'Cache-Control':'private'}:
        issue==='no-validation'?{'Cache-Control':'no-cache'}:{});
      if(issue!=='missing')w.shell.set(core,response);
      if (issue==='lost' || issue==='missing') {
        t.options.failOnce=core;
        t.options.reopen=key=>key===core?response:undefined;
        if(issue==='missing')delete t.options.reopen;
      } else w.newer();
      if(issue==='expired')t.tick(11*60*1000);
      const target=issue==='query'?versioned+'&other=1':
        issue==='plain'||issue==='unversioned'?core:versioned;
      const method=['no-cache','reload','no-store'].includes(issue)?issue:'default';
      if(issue==='plain')t.options.failOnce=core;
      const expected=['lost','update'].includes(issue)?0:1;
      t.options.response=url=>cache(t,url,realCore);
      const download=await w.foreground(target,method);
      assert.equal(t.calls.length,expected,issue+' '+location);
      assert.deepEqual(Buffer.from(await download.arrayBuffer()),realCore);
      if(issue==='lost')assert.equal(t.options.failOnce,null);
    }
  }
  // Losing the first Cache handle and losing its replacement's body
  // are different failures. Check the current shell one more time
  // within the original deadline, but never re-read a rejected digest.
  for(const issue of ['read','stream','twice','damaged','expired','private','wrong-build']){
    const t=setup(), w=t.boot(null);
    const damaged=Buffer.from(realCore);
    damaged[2]^=1;
    let reads=0;
    w.newer();
    const good=()=>cache(t,versioned,realCore);
    const unreadable=()=>{
      const saved=good();
      saved.clone=()=>{throw Error('transient body failure')};
      return saved;
    };
    if(issue==='read')t.options.failOnce=core;
    else w.shell.set(core,issue==='damaged'?cache(t,versioned,damaged):unreadable());
    t.options.reopen=key=>{
      assert.equal(key,core);
      reads++;
      if(issue==='read' && reads===1)throw Error('transient cache read');
      if(issue==='twice')return unreadable();
      if(issue==='expired')return cache(t,versioned,realCore,{Age:'601'});
      if(issue==='private')return cache(t,versioned,realCore,{'Cache-Control':'private'});
      if(issue==='wrong-build')return cache(t,versioned+'1',realCore);
      return good();
    };
    t.options.response=url=>cache(t,url,realCore);
    const result=await w.foreground(versioned);
    assert.deepEqual(Buffer.from(await result.arrayBuffer()),realCore);
    assert.equal(t.calls.length,['read','stream'].includes(issue)?0:1,'entry fallback network '+issue);
    assert.equal(reads,issue==='read'?2:issue==='damaged'?0:1,'entry recovery reads '+issue);
  }
  for(const issue of ['missing','second-error','timeout','wrong-bytes']){
    const t=setup(), w=t.boot(null);
    w.newer();
    // A body that threw during verification cannot be used as the fallback
    // if the network is also down. It might contain only a partial script.
    const saved=cache(t,versioned,realCore);
    saved.clone=()=>{throw Error('inactive response')};
    w.shell.set(core,saved);
    let calls=0;
    t.options.reopen=key=>{
      assert.equal(key,core); calls++;
      if(issue==='missing')return;
      if(issue==='second-error')throw Error('storage not ready');
      if(issue==='timeout')return new Promise(()=>{});
      const broken=Buffer.from(realCore);
      broken[2]^=1;
      return cache(t,versioned,broken);
    };
    t.options.response=()=>{throw Error('connection down')};
    await assert.rejects(w.foreground(versioned),/connection down/,issue);
    assert.equal(t.calls.length,1,issue);
    assert.equal(t.calls[0].tag,null);
    assert.equal(calls,1,issue);
  }
  for(const issue of ['age','bad-offline','stuck']){
    const t=setup(),w=t.boot(null);
    const bad=Buffer.from(realCore);
    bad[0]^=1;
    t.options.response=url=>cache(t,url,realCore);
    w.newer();
    if(issue==='bad-offline'){
      w.shell.set(core,cache(t,core,bad));
      t.options.response=()=>{throw Error('connection down')};
      await assert.rejects(w.foreground(versioned),/connection down/);
      assert.equal(t.calls[0].tag,null);
    }else{
      if(issue==='age')w.shell.set(core,cache(t,versioned,realCore,{Age:'601'}));
      else t.options.reopen=()=>new Promise(()=>{});
      const download=await w.foreground(versioned);
      assert.deepEqual(Buffer.from(await download.arrayBuffer()),realCore);
    }
    assert.equal(t.calls.length,1,issue);
  }
  console.log('✓ the current desktop stamp survives lost handles and other page updates, with expiry and reload intact');
  // Engines without reliable cache-only fetch still get one ordinary GET.
  // Exercise both a direct URL and the release-stamped module.
  for (const [key,request,bytes] of [[style,style,realStyle],[core,versioned,realCore]]) {
    for (const issue of ['ok','no-cache','abort','private','no-store','error','foreign',
                         'cookie','range','redirect','partial','corrupt','both bad','update','paused']) {
      const t=setup();
      t.options.source=scope;
      t.options.unverified=true;
      const w=t.boot([key]);
      let probes=0;
      const reads=[];
      t.options.httpCache=()=>{probes++;throw Error('unexpected cache probe')};
      t.options.request=(url,init)=>{
        reads.push({url,cache:init.cache,tag:new Headers(init.headers).get('If-None-Match')});
        if (issue==='abort')throw Error('no network');
        const fail=reads.length===1;
        const headers=issue==='private'?{'Cache-Control':'private, max-age=600'}:
          issue==='no-store'?{'Cache-Control':'no-store'}:issue==='no-cache'?{'Cache-Control':'no-cache'}:
          issue==='cookie'?{Vary:'Cookie, Accept-Encoding'}:issue==='range'?{'Content-Range':'bytes 0-9/20'}:{};
        const bad=issue==='both bad'||issue==='corrupt'&&fail;
        const body=bad?Buffer.from(bytes):bytes;
        if (bad)body[body.length-1]^=1;
        const status=issue==='error'?503:issue==='partial'?206:200;
        const r=cache(t,issue==='foreign'?url+'?t=old':url,body,headers,status);
        if (issue==='redirect')Object.defineProperty(r,'redirected',{value:true});
        if (issue==='update')w.newer();
        if (issue==='paused')w.pause('desktop');
        return r;
      };
      await w.warm('desktop');
      assert.equal(probes,0,issue);
      const expected=[{url:request,cache:'default',tag:null}];
      if(issue==='corrupt'||issue==='both bad')expected.push({url:key,cache:'reload',tag:null});
      assert.deepEqual(reads,expected,issue);
      const stored=w.shell.get(key);
      if(['ok','no-cache','corrupt'].includes(issue)){
        assert.equal(stored?.url,issue==='corrupt'?key:request,issue);
        assert.deepEqual(Buffer.from(await stored.clone().arrayBuffer()),bytes);
      }else assert.equal(stored,undefined,issue);
    }
  }
  console.log('✓ Ordinary HTTP cache misses require one request, bad bytes retry once, and private or interrupted responses are never copied');
  console.log('✓ Desktop warm-up checks the exact body, version, public headers, expiry and source before reusing an HTTP entry');
}

{
  // Simulate a controlled shell with only its canonical public files
  // cached. WebKit must resolve each stamped URL without an extra GET.
  const html=await readFile(new URL('../../index.html',import.meta.url),'utf8');
  const t=setup();
  t.options.offline=true;
  t.options.response=()=>{throw Error('no network');};
  const {shell,required,foreground}=t.boot(null);
  for(const path of ['os/Motion.html','os/motion-center.css','os/motion-center.js','os/motion-engine.js']){
    const base=scope+path;
    assert.ok(required.includes(base),path+' absent from offline settings');
    shell.set(base,t.file(base));
    assert.equal(await (await foreground(base)).text(),'old body');
  }
  for(const path of ['index.app.js','yw-device.js','yw-mind.js','os/badge.js','yw-tutorial.css','yw-share.js',
    'yw-agency.js','yw-human-sense.js','yw-nl.js','os/vecmem.js',...accountScripts]){
    const base=scope+path;
    const tag=html.split('./'+path+'?v=')[1].split('"')[0];
    assert.match(tag,/^[a-f0-9]{20}$/);
    const alias=base+'?v='+tag;
    assert.ok(required.includes(base),path);
    shell.set(base,t.file(base));
    const before=t.calls.length;
    const response=await foreground(alias);
    if(accounts.has(base))assert.deepEqual(Buffer.from(await response.arrayBuffer()),accounts.get(base));
    else assert.equal(await response.text(),'old body');
    assert.equal(t.calls.length,before,path);
    assert.ok(!shell.has(alias));
    for(const other of [alias+'0',alias+'&user=test',base+'?v=other']){
      await assert.rejects(foreground(other),/no network/);
    }
  }
  assert.ok(required.includes(runtime),'Home needs its renderer');
  shell.set(runtime,t.file(runtime));
  const tag=Buffer.from(await webcrypto.subtle.digest('SHA-256',renderer)).toString('hex').slice(0,20);
  const alias=runtime+'?v='+tag, before=t.calls.length;
  assert.deepEqual(Buffer.from(await (await foreground(alias)).arrayBuffer()),renderer);
  assert.equal(t.calls.length,before);
  assert.ok(!shell.has(alias));
  for(const bad of [alias+'&other=1',runtime+'?v=old',alias+'0'])
    await assert.rejects(foreground(bad),/no network/);
  const memoryHtml=await readFile(new URL('../../os/Memory.html',import.meta.url),'utf8');
  const first=scope+'os/FirstChat.dc.html';
  const lessonHtml=lesson.get(first).toString('utf8');
  assert.ok(!required.includes(first));
  const pay=scope+'os/Pay.html',walletHtml=wallet.get(pay).toString('utf8');
  assert.ok(!required.includes(pay));
  for(const [base,bytes] of [...memory,...lesson,...wallet]){
    if(base===first || base===pay)continue;
    const tag=(wallet.has(base)?walletHtml:lesson.has(base)?lessonHtml:memoryHtml).split('="'+base.split('/').pop()+'?v=')[1].split('"')[0];
    assert.match(tag,/^[a-f0-9]{20}$/);
    assert.ok(!required.includes(base),'Opening Home must not force an unopened application');
    shell.set(base,t.file(base));
    const n=t.calls.length, alias=base+'?v='+tag;
    assert.deepEqual(Buffer.from(await (await foreground(alias)).arrayBuffer()),bytes);
    assert.equal(t.calls.length,n);
    for(const bad of [alias+'0',alias+'&user=test',base+'?v=other'])
      await assert.rejects(foreground(bad),/no network/);
  }
  console.log('✓ only current public entry aliases can reopen the canonical offline copy');
}
{
  const t=setup(), url=scope+'os/FirstChat.dc.html';
  const {shell,document}=t.boot(null);
  const expected=lesson.get(url);
  t.options.response=()=>{throw new TypeError('offline')};
  shell.set(url,t.file(url));
  assert.deepEqual(Buffer.from(await (await document(url)).arrayBuffer()),expected);
  assert.equal(t.calls.length,0,'a verified lesson opens without waiting for a network timeout');
  const wrong=Buffer.from(expected);
  wrong[17]^=1;
  shell.set(url,t.tagged(url,wrong,200,{'content-type':'text/html'}));
  assert.notDeepEqual(Buffer.from(await (await document(url)).arrayBuffer()),wrong);
  t.options.response=path=>t.file(path);
  assert.deepEqual(Buffer.from(await (await document(url)).arrayBuffer()),expected);
  console.log('✓ compiled lesson checks cached bytes, rejects an altered page and recovers online');
}
{
  const t=setup(),all=t.seed('tag',null);
  const first=await t.run(null),second=await t.run(null);
  t.tick(hour);
  const expired=await t.run(null);
  console.log('Warm launches',JSON.stringify({assets:all.length,first,second,expired}));
  assert.ok(all.includes(scope+roster));
  assert.deepEqual(Array.from(all.slice(0,4)),['index.html','index.app.js','index.app.css','yw-sqlite.wasm'].map(p=>scope+p));
  // Verified immutable data is already current regardless of HTTP age.
  assert.equal(artwork.size,3);
  assert.deepEqual([...chunks.keys()],entryFiles.map(path=>scope+path));
  const controls=scope+'os/vn-entry.js';
  for (const path of story.keys()) assert.equal(all.includes(path),path===controls);
  const ask=scope+'os/pay-ask.js';
  for(const path of wallet.keys())assert.equal(all.includes(path),path===ask);
  const pinned=new Set([ask,runtime,scope+roster,...artwork.keys(),...chunks.keys(),...accounts.keys(),controls]);
  assert.equal(pinned.size,4+artwork.size+entryFiles.length+accountScripts.length);
  for(const url of pinned)assert.ok(all.includes(url));
  assert.equal(first,all.length-pinned.size);
  assert.equal(expired,all.length-pinned.size);
  assert.ok(!t.calls.some(c=>pinned.has(c.url)));
  assert.equal(second,0,'restart within one hour should not repeat successful checks');
}
// A foreground receipt belongs to this release, exact public headers and
// a short window. An ordinary warm-up 304 never earns this permission.
{
  const t=setup(), all=t.boot(null);
  const assets=JSON.parse(src.split('const PATCH_FILES = ')[1].split('; // release patches')[0]);
  for(const [path] of assets){
    assert.ok(all.entries.includes(scope+path),path+' outside preload shell');
    assert.ok(all.required.includes(scope+path),path+' not mandatory');
  }
  assert.ok(!assets.some(([path])=>path==='index.html'),'the root must always check for a new release');
}
for (const kind of ['verified','ordinary','expire','clock','new-release','changed','reload','none','no-cache','must-revalidate','short','vary','page','new-page']){
  const t=setup(), document=kind==='page'||kind==='new-page';
  const url=scope+(document?'os/Home.dc.html':'index.app.css'), list=[url];
  const header={'Cache-Control':'max-age=600','Vary':'Accept-Encoding'};
  const first=t.boot(list);
  const response=t.file(url,header);
  first.shell.set(url,response);
  if(kind==='ordinary')assert.equal(await t.run(list),1);
  else await first.mark(url,response);
  if(kind==='changed')first.shell.set(url,t.file(url,{...header,ETag:'"other"'}));
  if(kind==='none')t.options.blocked=true;
  if(kind==='expire')t.tick(600000);
  else if(kind==='clock')t.tick(-1);
  else t.tick(599999);
  if(kind==='must-revalidate'||kind==='no-cache')response.headers.set('Cache-Control',kind+', max-age=600');
  if(kind==='short')response.headers.set('Cache-Control','max-age=60');
  if(kind==='vary')response.headers.set('Vary','X-Profile');
  t.calls.length=0;
  const boot=t.boot(list,kind==='new-release'?src.replace(/const VERSION = "[^"]+"/,'const VERSION = "new-release"'):src);
  boot.shell.set(url,first.shell.get(url));
  if(kind==='new-page')boot.newer();
  if(document)await boot.document(url);
  else await boot.foreground(url,kind==='reload'?'reload':'default');
  assert.equal(t.calls.length,kind==='verified'||kind==='page'?0:1,kind);
}
console.log('✓ only an exact public copy defers a normal reopen for ten minutes');
// A document can be returned as 200 when its validator changed or was
// unavailable. Only a verified current, public response may leave unrelated
// cached desktop scripts alone. Real changes still trigger revalidation.
{
  for(const path of ['index.html','os/Home.dc.html','os/Main.dc.html','os/Settings.dc.html','offline.html']){
    const bytes=await readFile(new URL('../../'+path,import.meta.url));
    const wrong=Buffer.from(bytes);
    wrong[wrong.length-1]^=1;
    for(const issue of ['same','old','changed','truncated','no-crypto','pending','already-new',
                        'private','no-store','cookie','unexpected-vary','range','reload','stale-worker']){
      const t=setup(),url=scope+path;
      if(issue==='no-crypto')t.options.noCrypto=true;
      if(issue==='pending')t.options.waiting=true;
      const w=t.boot(null,issue==='stale-worker'?src.replace(/const VERSION = "[^"]+"/,'const VERSION = "old-release"'):src);
      const html=(body,headers={})=>t.tagged(url,body,200,{'Content-Type':'text/html',
        'Cache-Control':'public, max-age=600',Vary:'Accept-Encoding',...headers});
      w.shell.set(url,html(issue==='old'?wrong:bytes,{ETag:'"old"',Date:'Thu, 01 Jan 2026 12:00:00 GMT'}));
      const headers=issue==='unexpected-vary'?{Vary:'X-Profile'}:issue==='cookie'?{Vary:'Cookie'}:
        issue==='range'?{'Content-Range':'bytes 0-11/20'}:
        issue==='private'||issue==='no-store'?{'Cache-Control':issue}:{};
      const css=scope+'index.app.css';
      w.shell.set(css,t.file(css,{Date:'Wed, 16 Dec 2026 14:00:00 GMT'}));
      if(issue==='already-new')w.newer();
      t.options.response=key=>key===url?html(issue==='changed'?wrong:issue==='truncated'?bytes.subarray(0,-1):bytes,
        {ETag:'"new"',...headers}):t.file(key);
      await w.document(url,issue==='reload'?'reload':'default');
      await w.foreground(css);
      const reuse=issue==='same'||(path==='offline.html'&&issue==='old');
      const exempt=issue==='range'; // an invalid HTML body already falls back to the previous page
      assert.deepEqual(t.calls.map(c=>c.url),reuse||exempt?[url]:[url,css],path+' '+issue);
    }
  }
  console.log('✓ a current document does not invalidate unrelated desktop files, changed releases still do');
}
// A real foreground conditional request can renew a stale copy in this
// worker, without changing its body or inheriting a background warm-up.
{
  const start=Date.parse('2026-12-16T14:00:00Z');
  const good='"public-v1"';
  const policy={'Cache-Control':'max-age=600',Vary:'Accept-Encoding'};
  const headers={...policy,Date:new Date(start).toUTCString(),ETag:good};
  const invalid=[
    ['absent tag',{ETag:''}],['unrelated tag',{ETag:'"new"'}],['weak tag',{ETag:'W/'+good}],
    ['unknown variant',{Vary:'X-Profile'}],['cookie variant',{Vary:'Cookie'}],
    ['no-store',{'Cache-Control':'max-age=600, no-store'}],['no-cache',{Pragma:'no-cache'}],
    ['private',{'Cache-Control':'private, max-age=600'}],['short',{'Cache-Control':'max-age=10'}],
    ['age too high',{Age:'600'}],['invalid age',{Age:'4.5'}],['clock skew',{Date:new Date(start+5000).toUTCString()}],
    ['missing time',{Date:''}],['stale',{Date:new Date(start-600000).toUTCString()}]
  ];
  async function fixture(path='index.app.css',extra={},responseHeaders={},status=304){
    const t=setup(),url=scope+path;
    const running=t.boot([url]);
    running.shell.set(url,t.file(url,{...policy,...extra}));
    t.options.response=key=>t.tagged(key,null,status,{...headers,...responseHeaders});
    await running.foreground(url);
    assert.equal(t.calls.length,1);
    return {t,url,running};
  }
  for(const [why,bad] of invalid){
    const {t,url,running}=await fixture(undefined,{},bad);
    await running.foreground(url);
    assert.equal(t.calls.length,2,why);
  }
  for(const [kind,patch] of [
    ['changed tag',{ETag:'"brand-new"'}],['body length',{'Content-Length':'12'}],
    ['new owner variant',{Vary:'X-Profile'}],['mandatory',{'Cache-Control':'must-revalidate, max-age=600'}]
  ]){
    const {t,url,running}=await fixture();
    running.shell.set(url,t.file(url,{...policy,...patch}));
    await running.foreground(url);
    assert.equal(t.calls.length,2,kind);
  }
  for(const kind of ['expired','valid','worker restarted','clock','newer','reload','no-cache','server error','not in shell','html']){
    const path=kind==='not in shell'?'not-pinned.js':kind==='html'?'os/Home.dc.html':'index.app.css';
    const {t,url,running}=await fixture(path,{}, {Age:'593'},kind==='server error'?503:304);
    t.tick(kind==='expired'?7000:kind==='clock'?-1:6999);
    if(kind==='newer')running.newer();
    const worker=kind==='worker restarted'?t.boot([url]):running;
    await worker.foreground(url,['no-cache','reload'].includes(kind)?kind:'default');
    assert.equal(t.calls.length,kind==='valid'?1:2,kind);
    if(kind==='valid'){
      t.tick(1);
      await worker.foreground(url);
      assert.equal(t.calls.length,2,'reading the file must not extend the deadline');
    }
  }
  console.log('✓ only a matching 304 on public static files renews in-memory freshness within the server lifetime');
}
// Every case starts with a new worker. Checks must apply only to the exact
// public representation and time window that earned them.
for(const mode of ['tag','date']){
  const t=setup();
  t.seed(mode);
  assert.equal(await t.run(),2);
  if(mode==='date')assert.deepEqual(t.calls.map(c=>c.date),[modified,modified]);
  t.tick(hour-1);
  assert.equal(await t.run(),0);
  t.tick(1);
  assert.equal(await t.run(),2);
  assert.equal(await t.run(),0);
  t.tick(-1);
  assert.equal(await t.run(),2);
  const worker=t.boot();
  assert.equal(await t.run(),0);
  const direct=await worker.foreground(js);
  assert.equal(t.calls.length,1,'foreground validation remains independent');
  assert.equal(await direct.text(),'old body');
  console.log('✓ exact expiry, clock rollback and foreground checks',mode);
}
{
  const t=setup();
  t.seed('tag');
  await t.run();
  const worker=t.boot(),shell=worker.shell;
  const amended=t.file(js,{ETag:'"different"'});
  shell.set(js,amended);
  assert.equal(await t.run(),1);
  assert.equal(t.calls[0].tag,'"different"');
  assert.equal(await t.run(),0);
  shell.delete(js);
  assert.equal(await t.run(),1);
  assert.equal(t.calls[0].tag,null);
  assert.equal(t.calls[0].url,js);
  assert.ok(shell.has(js));
  assert.equal(await t.run([css,js]),1,'never apply a different file’s record');
  const version=src.replace(/const VERSION = "[^"]+"/,'const VERSION = "next"');
  const next=t.boot([js,css],version);
  next.shell.set(js,amended);
  next.shell.set(css,shell.get(css));
  assert.equal(await t.run([js,css],version),2,'new release must recheck');
  console.log('✓ replacement, eviction, moved entries and new version');
}
for(const [kind,headers] of [
  ['private',{'Cache-Control':'private'}],['no-store',{'Cache-Control':'no-store'}],['cookie',{Vary:'Cookie'}],
  ['unknown vary',{Vary:'X-Profile'}],['mismatch',{ETag:'"other"'}],['invalid tag',{ETag:'*'}]
]){
  const t=setup();
  t.seed('tag');
  t.options.response=url=>t.tagged(url,null,304,headers);
  assert.equal(await t.run(),2);
  assert.equal(await t.run(),2);
  console.log('✓ rejected 304',kind);
}
for(const kind of ['wrong url','bad status','server error','wrong date','missing validator','weak tag','redirect','no connection','vary','public']){
  const t=setup();
  t.seed(kind==='wrong date'?'date':'tag');
  const ok=kind==='weak tag'||kind==='public';
  t.options.response=(url,headers)=>{
    const r=t.tagged(kind==='wrong url'?url+'?unknown':url,null,kind==='server error'?503:kind==='bad status'?204:304,
      kind==='wrong date'?{'Last-Modified':'Wed, 31 Dec 2025 12:00:00 GMT'}:{ETag:kind==='weak tag'?'W/"public-v1"':'"public-v1"',Vary:'Accept-Encoding'});
    if(kind==='redirect')Object.defineProperty(r,'redirected',{value:true});
    if(kind==='no connection')throw Error('no network');
    return r;
  };
  const w=t.boot();
  for(const file of w.shell.values()){
    if(kind==='vary')file.headers.set('Vary','X-Profile');
    if(kind==='missing validator'){
      file.headers.delete('Last-Modified');
      file.headers.delete('ETag');
    }
  }
  assert.equal(await t.run(),2);
  assert.equal(await t.run(),ok?0:2,kind);
  console.log('✓ varying response',kind);
}
for(const failure of ['blocked','full','malformed','old','too many','future','none','oversize','corrupt','extra fields']){
  const t=setup();
  t.seed('tag');
  const w=t.boot();
  const first=await t.run();
  assert.equal(first,2);
  const key=[...t.stores].find(([name,files])=>name!==w.name && files.size);
  assert.ok(key);
  const bucket=key[1], [name,response]=[...bucket][0];
  const raw=await response.clone().text();
  assert.ok(!raw.includes('public-v1') && !raw.includes(scope) && !raw.includes('old body'));
  const data=JSON.parse(raw);
  if(failure==='blocked'||failure==='full'){
    if(failure==='full')bucket.clear();
    t.options[failure]=true;
  } else if(failure==='none')bucket.clear();
  else if(failure==='malformed')bucket.set(name,new Response('{'));
  else {
    if(failure==='old')data.version='prior';
    if(failure==='too many')data.items.push(data.items[0]);
    if(failure==='future')data.items.forEach(x=>x[0]+=hour);
    if(failure==='corrupt')data.items[0][1]='f'.repeat(64);
    if(failure==='oversize')data.items[0][1]='g'.repeat(257);
    if(failure==='extra fields')data.items[0].push('ignored');
    bucket.set(name,new Response(JSON.stringify(data)));
  }
  assert.equal(await t.run(),['extra fields','corrupt','oversize'].includes(failure)?1:2,failure);
  assert.equal(w.shell.size,2,'no replacement of valid bytes');
  if(failure==='full')assert.equal(await t.run(),2);
  console.log('✓ fallback for metadata',failure);
}
{
  const t=setup();
  t.seed('tag');
  t.options.noCrypto=true;
  assert.equal(await t.run(),2);
  assert.equal(await t.run(),2);
  t.options.noCrypto=false;
  assert.equal(await t.run(),2);
  assert.equal(await t.run(),0);
  t.options.noCrypto=true;
  assert.equal(await t.run(),2);
  console.log('✓ no digest implementation is a safe miss');
}
{
  const t=setup();
  t.seed('tag');
  const w=t.boot();
  await t.run();
  const other=t.file(js,{ETag:'"public-v1"','Last-Modified':'Fri, 02 Jan 2026 12:00:00 GMT'});
  w.shell.set(js,other);
  assert.equal(await t.run(),1);
  const wrong=t.file(js+'?token=untrusted');
  w.shell.set(js,wrong);
  assert.equal(await t.run(),1);
  assert.equal(t.calls[0].tag,null);
  assert.equal(t.calls[0].date,null);
  console.log('✓ changed headers and credentialed aliases do not inherit receipts');
}
for(const kind of ['offline','low','saveData']){
  const t=setup();
  t.seed('tag');
  t.options[kind]=true;
  assert.equal(await t.run(),0);
  assert.equal(t.stores.size,1);
  t.options[kind]=false;
  assert.equal(await t.run(),2);
  console.log('✓ preload policy',kind);
}
{
  const t=setup();
  t.seed('tag');
  const w=t.boot();
  let gate=Promise.withResolvers();
  t.options.response=async url=>{await gate.promise;return t.tagged(url,null,304,{ETag:'"public-v1"'});};
  const job=w.warm();
  assert.equal(w.warm(),job);
  gate.resolve();
  await job;
  assert.equal(t.calls.length,2);
  assert.equal(await t.run(),0);
  console.log('✓ simultaneous background messages share one batch');
}
for(const second of [false,true]){
  const t=setup(),urls=Array.from({length:11},(_,i)=>scope+'os/idle-'+i+'.js');
  t.seed('tag',urls);
  const w=t.boot(urls);
  const gate=Promise.withResolvers(),started=Promise.withResolvers();
  t.options.response=async url=>{
    if(t.calls.length===4)started.resolve();
    await gate.promise;
    return t.tagged(url,null,304,{ETag:'"public-v1"'});
  };
  const job=w.warm('a');
  assert.equal(w.warm('a'),job);
  if(second)assert.equal(w.warm('b'),job);
  await started.promise;
  w.pause('a');w.pause('a');
  gate.resolve();
  await job;
  assert.equal(t.calls.length,second?11:4);
  delete t.options.response;
  await w.warm('a');
  // The next batch picks up remaining items without redownloading the four.
  assert.equal(t.calls.length,11);
}
for(const network of ['2g','slow-2g']){
  const t=setup();t.options.network=network;
  assert.equal(await t.run(),0);
}
console.log('✓ data saver drains only issued work, respects other tabs, and resumes');
