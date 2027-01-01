// Run the shipped worker in a small CacheStorage fixture. The real two-
// interruption and replacement tests live in offline-resume.e2e.mjs.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import vm from 'node:vm';
import {accountScripts} from './offline-entry-set.mjs';
import {webcrypto} from 'node:crypto';

const src=await readFile(new URL('../../sw.js',import.meta.url),'utf8');
const roster=JSON.parse(src.match(/const ROLE_PACK = (\[[^\n]+\]);/)[1])[0];
const roles=await readFile(new URL('../../'+roster,import.meta.url));
const artwork = new Map(await Promise.all(JSON.parse(src.match(/const APPLE_FILES = (\[[^\n]+\]);/)[1])
  .map(async ([name])=>[name,await readFile(new URL('../../'+name,import.meta.url))])));
const chunks = new Map(await Promise.all(JSON.parse(src.match(/const ENTRY_MODULE_FILES = (\[[^\n]+\]);/)[1])
  .map(async ([name])=>[name,await readFile(new URL('../../'+name,import.meta.url))])));
// The Device preview, account styles and first-use hints are checked before the main script.
// Use the shipped files and their MIME types so the interruption reaches that script.
for(const path of [...accountScripts,'icons/icon-96.png','yowen-id.css','os/vn-entry.js','os/lib/dc-runtime.js','os/tutorial.json'])
  chunks.set(path,await readFile(new URL('../../'+path,import.meta.url)));
const scope='https://test.invalid/reader/', previous='yw-shell-before-resume';
const app=scope+'index.app.js', root=scope+'index.html';
const old='"installed"', current='"retry"', replaced='"replaced"';
function resource(url,tag=current,headers={},body='asset') {
  const path=new URL(url).pathname;
  const type=path.endsWith('.wasm')?'application/wasm':path.endsWith('.html')?'text/html':
    path.endsWith('.png')?'image/png':path.endsWith('.css')?'text/css':
    path.endsWith('.json')?'application/json':'application/javascript; charset=utf-8';
  const file=new Response(body,{headers:{'Content-Type':type,...tag&&{ETag:tag},...headers}});
  return Object.defineProperties(file,{type:{value:'basic'},url:{value:url}});
}
function fixture() {
  const stores=new Map([[previous,new Map([[app,resource(app,old)],[root,resource(root,old)]])]]);
  const calls=[],listeners={},opts={tag:current,headers:{},fail:true,putFailure:false,usage:0,lookups:[]};
  const caches={
    async keys(){return [...stores.keys()];},
    async delete(name){return stores.delete(name);},
    async open(name) {
      if(!stores.has(name))stores.set(name,new Map());
      const data=stores.get(name);
      return {
        async match(url,options={}) {
          if(name===state.SHELL&&opts.failOnce===url){ opts.failOnce=null;throw Error('read interrupted'); }
          if(name===state.RETRY_CACHE&&opts.badRead)throw Error('retry unreadable');
          if(options.ignoreSearch) {
            for(const [key,entry] of data)if(key.split('?')[0]===url.split('?')[0])return entry;
          }
          return data.get(url);
        },
        async put(url,res){
          if((opts.putFailure && name===state.RETRY_CACHE) || (opts.mainFailure && url===app)) {
            throw new DOMException('quota','QuotaExceededError');
          }
          if(url===app&&opts.recheck)opts.usage=85;
          data.set(url,res);
        },
        async keys(){return [...data.keys()];}
      };
    },
    async match(url,options={}) {
      opts.lookups.push([url,options.cacheName]);
      const keys=options.cacheName?[options.cacheName]:[...stores.keys()];
      for(const key of keys) if(stores.has(key)){
        const entry=await (await caches.open(key)).match(url,options);
        if(entry)return entry;
      }
    }
  };
  const self={crypto:webcrypto,registration:{scope},location:new URL(scope),clients:{async claim(){}},skipWaiting(){},
    navigator:{connection:{},storage:{async estimate(){return {quota:100,usage:opts.usage};}}},
    addEventListener(event,fn){listeners[event]=fn;}};
  async function fetch(addr,init={}) {
    const url=typeof addr==='string'?addr:addr.url;
    if(opts.offline)throw Error('offline');
    if(opts.response)return opts.response;
    if(url===root){
      if(opts.fail)return new Response('gateway',{status:503});
      return resource(url,current,{},'<meta name="yw-build" content="'+state.VERSION+'"><script data-yw-roster="./'+roster+'"></script>');
    }
    if (chunks.has(url.slice(scope.length)))return resource(url,current,{},chunks.get(url.slice(scope.length)));
    if (artwork.has(url.slice(scope.length)))return resource(url,current,{'Content-Type':'image/webp'},artwork.get(url.slice(scope.length)));
    if (url===scope+roster)return resource(url,current,{'Content-Type':'application/octet-stream'},roles);
    if (url!==app)return resource(url);
    const match=init.headers?.['If-None-Match']||'';
    calls.push(match);
    if(opts.mismatch)return new Response(null,{status:304,headers:{ETag:replaced}});
    if(match && match===opts.tag)return new Response(null,{status:304,headers:{ETag:match}});
    return resource(url,opts.tag,opts.headers);
  }
  const state=vm.runInNewContext(src+'\n;({VERSION,SHELL,PAGES,RETRY_CACHE,RETRY_URL,REOPEN,asset,keep,page})',
    {self,caches,fetch,URL,Response,Headers,AbortController,setTimeout,clearTimeout});
  async function dispatch(event) {
    const tasks=[];
    listeners[event]({waitUntil(p){tasks.push(p);}});
    await Promise.all(tasks);
  }
  async function interrupt(){
    await assert.rejects(dispatch('install'));
    assert.equal(stores.has(state.SHELL),false);
    assert.equal(stores.get(previous).get(app).headers.get('ETag'),old);
  }
  async function finish(){
    opts.fail=false;
    await dispatch('install');
    await dispatch('activate');
    assert.ok(!stores.has(previous)&&!stores.has(state.RETRY_CACHE));
    assert.equal(stores.get(state.SHELL).get(app).headers.get('ETag'),opts.tag);
  }
  function saved() {
    const bucket=stores.get(state.RETRY_CACHE);
    if (!bucket?.size)return null;
    assert.deepEqual([...bucket.keys()],[state.RETRY_URL]);
    assert.notEqual(new URL(state.RETRY_URL).pathname,new URL(app).pathname);
    return bucket.get(state.RETRY_URL).headers.get('ETag');
  }
  async function get(url,cache='default',destination=''){
    const work=[];
    const req=new Request(url,{cache});
    if (destination)Object.defineProperty(req,'destination',{value:destination});
    const result=await state.asset({waitUntil(p){work.push(p);}},req,new URL(url));
    await Promise.all(work);
    return result;
  }
  return {stores,opts,state,calls,interrupt,finish,saved,get};
}

for(const [name,options] of Object.entries({
  'missing validator':{tag:null},
  'wildcard':{tag:'*'},
  'malformed validator':{tag:'not-quoted'},
  'private':{headers:{'Cache-Control':'private'}},
  'varies by user':{headers:{Vary:'Cookie'}},
  'oversize':{headers:{'Content-Length':String(25*1024**2)}},
  'main cache write failed':{mainFailure:true},
  'optional copy failed':{putFailure:true},
  'limited space after staging':{recheck:true},
  'empty':{headers:{'Content-Length':'0'}},
  'partial body':{headers:{'Content-Range':'bytes 0-99/200'}},
  'wrong type':{headers:{'Content-Type':'text/html'}},
  'no-store':{headers:{'Cache-Control':'no-store'}}
})) {
  const test=fixture();
  Object.assign(test.opts,options);
  await test.interrupt();
  assert.equal(test.saved(),null,name);
  assert.deepEqual(test.calls,[old]);
  console.log('✓ no retained file:',name);
}
for(const tag of [current,'W/'+current]){
  const t=fixture();
  Object.assign(t.opts,{tag,headers:{Vary:'Accept-Encoding'}});
  await t.interrupt();
  assert.equal(t.saved(),tag);
  await t.interrupt();
  assert.equal(t.saved(),tag);
  await t.finish();
  assert.deepEqual(t.calls,[old,tag,tag]);
  console.log('✓ conditional validation and activation cleanup',tag);
}
{
  const t=fixture();
  await t.interrupt();
  t.opts.tag=replaced;
  await t.interrupt();
  assert.equal(t.saved(),replaced);
  await t.finish();
  assert.deepEqual(t.calls,[old,current,replaced]);
  console.log('✓ replaced asset supersedes the single retry slot');
}
{
  const t=fixture();
  await t.interrupt();
  t.opts.badRead=true;
  await t.finish();
  assert.deepEqual(t.calls,[old,old]);
  console.log('✓ optional cache read failure does not prevent a clean installation');
}
{
  const t=fixture();
  await t.interrupt();
  t.opts.mismatch=true;
  await t.interrupt();
  assert.equal(t.saved(),null);
  t.opts.mismatch=false;
  await t.finish();
  assert.deepEqual(t.calls,[old,current,old]);
  console.log('✓ a contradictory 304 cannot activate a retained file');
}
{
  const t=fixture();
  t.stores.set(t.state.SHELL,new Map([[app,resource(app)]]));
  await t.interrupt();
  assert.equal(t.saved(),current);
  await t.finish();
  assert.deepEqual(t.calls,[current,current]);
  console.log('✓ interrupted process with a complete main file');
}
for(const filename of ['older-build','redirected','unreadable']) {
  const t=fixture();
  const slot=filename==='older-build'?t.state.RETRY_URL.replace(t.state.VERSION,'older-build'):t.state.RETRY_URL;
  const file=filename==='redirected'?resource(scope+'other.js'):filename==='unreadable'?new Response('partial'):resource(app);
  t.stores.set(t.state.RETRY_CACHE,new Map([[slot,file]]));
  await t.finish();
  assert.deepEqual(t.calls,[old]);
  console.log('✓ ignore unexpected candidate',filename);
}
{
  const t=fixture();
  const path=scope+'os/mcp.js';
  t.stores.set('unrelated',new Map([[path+'?v=stale',resource(path)]]));
  t.stores.set('yw-shell-other',new Map([[path,resource(path)]]));
  t.opts.offline=true;
  await assert.rejects(t.get(path),/offline/);
  const slot=t.stores.get(t.state.SHELL);
  slot.set(path+'?v=stale',resource(path+'?v=stale',replaced));
  await assert.rejects(t.get(path),/offline/);
  const known=path+'?v=20261216-mobile1';
  slot.set(known,resource(known,old));
  assert.equal((await t.get(path)).headers.get('ETag'),old);
  await assert.rejects(t.get(path+'?v=unknown'),/offline/);
  await assert.rejects(t.get(path+'?account=other'),/offline/);
  console.log('✓ offline version aliases cannot read unrelated caches, other releases or arbitrary queries');
}
{
  const t=fixture();
  t.opts.offline=true;
  for (const [path,kind] of [['os/fx.css','style'],['os/mcp-chat.js','script']]){
    const url=scope+path;
    // A cached copy belonging to another release is not a fallback.
    t.stores.set('yw-shell-other',new Map([[url,resource(url)]]));
    const response=await t.get(url,'default',kind);
    assert.equal(response.status,503);
    assert.equal(response.headers.get('Cache-Control'),'no-store');
    assert.equal(await response.text(),'');
    await assert.rejects(t.get(url),/offline/);
  }
  console.log('✓ offline styles and scripts report an explicit failure without changing fetch errors');
}
for (const [kind,headers,query] of [
  ['private',{'Cache-Control':'private'},''],
  ['account-varying',{Vary:'Origin, Cookie'},''],
  ['credential URL',{},'?access_token=fixture']
]) {
  const t=fixture(), path=scope+'yw-idn.js';
  t.opts.offline=true;
  const asset=resource(path+query,current,headers);
  t.stores.set(t.state.SHELL,new Map([[path+query,asset]]));
  t.stores.set(t.state.PAGES,new Map([[path,asset]]));
  await assert.rejects(t.get(path),/offline/);
  console.log('✓ ignore previously cached',kind);
}
{
  const t=fixture(), url=scope+'yw-chat-sync.js';
  t.stores.set(t.state.SHELL,new Map([[url,resource(url,old)]]));
  t.opts.response=new Response(null,{status:503});
  assert.equal((await t.get(url,'reload')).headers.get('ETag'),old);
  t.opts.response=resource(url,current,{'Content-Type':'text/html'},'<html>busy</html>');
  assert.equal((await t.get(url,'reload')).headers.get('ETag'),old);
  assert.equal(t.stores.get(t.state.SHELL).get(url).headers.get('ETag'),old);
  console.log('✓ explicit reload cannot replace a working script with an error page');
}
{
  // A Cache object need not track a replacement named cache after an
  // interruption. A second lookup may use only this worker's shell.
  const t=fixture(), script=scope+'os/moments-feed.js'
  t.opts.offline=true
  const navigation=url=>t.state.page({waitUntil(){}},new Request(url),new URL(url))
  const open=await navigation(root)
  assert.equal(open.status,503)
  t.stores.set(t.state.SHELL,new Map([
    [root,resource(root,current,{},'same release')],
    [script,resource(script,current,{},'public feed')],
  ]))
  const retry=await navigation(root+'?from=intro')
  assert.equal(retry.status,200)
  assert.equal(await retry.text(),'same release')
  assert.equal(await (await t.get(script)).text(),'public feed')
  assert.ok(t.opts.lookups.some(([key,name])=>key===root&&name===t.state.SHELL))
  assert.ok(t.opts.lookups.every(([,name])=>name&&name!==previous))
  console.log('✓ stale Cache object reopened by name, same release and local path only')
}
{
  const t=fixture(), script=scope+'os/moments-feed.js'
  t.opts.offline=true
  t.stores.set(t.state.SHELL,new Map([[script,resource(script,current,{},'reloaded')]]))
  t.opts.failOnce=script
  assert.equal(await (await t.get(script)).text(),'reloaded')
  assert.equal(t.opts.failOnce,null)
  assert.equal(t.opts.lookups.filter(([url])=>url===script).length,1)
  console.log('✓ transient read failure retried exactly once')
}
for(const variant of ['unrelated','redirect','private','markup','different','parameter','partial','secret']){
  const t=fixture(), script=scope+'os/moments-feed.js'
  t.opts.offline=true
  await assert.rejects(t.get(script))
  const file=variant==='different'?resource(scope+'other.js'):
    variant==='private'?resource(script,current,{'Vary':'Cookie'}):
    variant==='markup'?resource(script,current,{'Content-Type':'text/html'}):
    variant==='secret'?resource(script,current,{'Cache-Control':'private'}):
    variant==='partial'?resource(script,current,{'Content-Range':'bytes 0-5/10'}):resource(script)
  if(variant==='redirect')Object.defineProperty(file,'redirected',{value:true})
  t.stores.set(variant==='unrelated'?previous:t.state.SHELL,new Map([[script,file]]))
  await assert.rejects(t.get(script+(variant==='parameter'?'?v=another':'')))
  assert.ok(t.opts.lookups.every(([,name])=>name&&name!==previous))
  console.log('✓ rejected recovery from',variant)
}
// A device can still report online behind a disconnected access point.
// A transient cache handle failure must not send a known local renderer,
// theme or service to a broken origin before reopening this release.
for(const name of ['os/abyss-scene.js','os/opening/season.mjs','os/opening/gothic.mjs','yw-phone-routes.mjs','yw-classic-routes.mjs','yw-role-routes.mjs','yw-editor-routes.mjs','yw-memory-routes.mjs','yw-life-routes.mjs','yw-history-routes.mjs', 'yw-action-routes.mjs','yw-sticker-routes.mjs','yw-social-routes.mjs','yw-room-routes.mjs']){
  const body=await readFile(new URL('../../'+name,import.meta.url));
  for(const stale of [true,false]){
    const t=fixture(),url=scope+name;
    if(stale){
      t.opts.offline=true;
      assert.equal((await t.get(url,'default','script')).status,503);
      t.opts.offline=false;
    } else t.opts.failOnce=url;
    t.stores.set(t.state.SHELL,new Map([[url,resource(url,current,{},body)]]));
    let attempts=0;
    Object.defineProperty(t.opts,'response',{get(){attempts++;return new Response(null,{status:503})}});
    const n=t.opts.lookups.length;
    const response=await t.get(url,'default','script');
    assert.deepEqual(t.opts.lookups.slice(n),[[url,t.state.SHELL]]);
    assert.equal(response.status,200,name);
    assert.deepEqual(Buffer.from(await response.arrayBuffer()),body);
    assert.equal(attempts,0);
  }
  const bad=fixture(),url=scope+name,bytes=Buffer.from(body);
  bytes[0]^=1;
  bad.stores.set(bad.state.SHELL,new Map([[url,resource(url,current,{},bytes)]]));
  bad.opts.failOnce=url;
  bad.opts.response=new Response(null,{status:503});
  assert.equal((await bad.get(url,'default','script')).status,503);
  for(const headers of [{'Vary':'Cookie'},{'Cache-Control':'private'},{'Content-Type':'text/html'}]){
    const denied=fixture();
    denied.stores.set(denied.state.SHELL,new Map([[url,resource(url,current,headers,body)]]));
    denied.opts.failOnce=url;
    denied.opts.response=new Response(null,{status:503});
    assert.equal((await denied.get(url,'default','script')).status,503);
  }
  for(const mode of ['reload','no-cache']){
    const manual=fixture();
    manual.stores.set(manual.state.SHELL,new Map([[url,resource(url,current,{},body)]]));
    manual.opts.failOnce=url;
    manual.opts.response=new Response(null,{status:503});
    assert.equal((await manual.get(url,mode,'script')).status,503);
    assert.equal(manual.opts.lookups.length,0);
  }
  console.log('✓ verified local script wins over an unreachable origin after a stale handle',name);
}
// Optional app files can live in the active shell even though they aren't
// mandatory on first launch. Simulate both forms of interrupted reads.
for(const name of ['os/album-store.js','os/travel/from-wander.mjs','os/travel/store.mjs','os/travel/travel.css']){
  for(const stale of [true,false]){
    const t=fixture(),url=scope+name
    t.opts.offline=true
    if(stale)await assert.rejects(t.get(url))
    else t.opts.failOnce=url
    t.stores.set(t.state.SHELL,new Map([[url,resource(url,current,{},'trip')]]))
    const n=t.opts.lookups.length
    assert.equal(await (await t.get(url)).text(),'trip',name)
    assert.deepEqual(t.opts.lookups.slice(n),[[url,t.state.SHELL]])
    assert.ok(!t.state.REOPEN.includes(url),'optional resources stay optional')
  }
  console.log('✓ reopened optional file without adding startup requests',name)
}
for(const variant of ['foreign','private','vary','partial','redirect','unknown','html','different','query','previous','staging','pages']){
  const t=fixture(),script=scope+'os/album-store.js'
  const url=variant==='query'?script+'?v=untrusted':variant==='unknown'?scope+'os/not-listed.js':script
  t.opts.offline=true
  await assert.rejects(t.get(url))
  const n=t.opts.lookups.length
  const headers=variant==='private'?{'Cache-Control':'private'}:variant==='vary'?{Vary:'X-Profile'}:
    variant==='partial'?{'Content-Range':'bytes 0-5/15'}:variant==='html'?{'Content-Type':'text/html'}:{}
  const file=resource(variant==='different'?scope+'other.js':variant==='foreign'?'https://other.invalid/other.js':url,current,headers)
  if(variant==='redirect')Object.defineProperty(file,'redirected',{value:true})
  const name=variant==='previous'?previous:variant==='staging'?t.state.RETRY_CACHE:variant==='pages'?t.state.PAGES:t.state.SHELL
  t.stores.set(name,new Map([[url,file]]))
  await assert.rejects(t.get(url),variant)
  assert.ok(t.opts.lookups.slice(n).every(([k,shell])=>k===url&&shell===t.state.SHELL))
  if(variant==='unknown'||variant==='query')assert.equal(t.opts.lookups.length,n)
}
console.log('✓ rejected wrong, sensitive, unlisted and other-version album recovery')
