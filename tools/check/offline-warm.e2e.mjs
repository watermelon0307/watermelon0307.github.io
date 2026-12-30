// Real Cache Storage, HTTP 304s and worker restarts. Synthetic public
// resources on loopback only, except for the public content-addressed
// catalog, artwork and route modules which must match real digests. Do not run app code.
import assert from 'node:assert/strict';
import {accountScripts,entryFiles} from './offline-entry-set.mjs';
import {readFile,writeFile,mkdtemp,rm} from 'node:fs/promises';
import {join} from 'node:path';
import {tmpdir} from 'node:os';
import {localBrowser} from './browser-fixture.mjs';
const reference=process.env.WARM_REFERENCE;
const source=await readFile(reference || new URL('../../sw.js',import.meta.url),'utf8');
const build=source.match(/const VERSION = "([^"]+)"/)[1];
const pack=source.match(/const ROLE_PACK = \["([^"]+)"/)?.[1];
const catalog=pack?await readFile(new URL('../../'+pack,import.meta.url)):null;
const artwork = new Map(await Promise.all(JSON.parse(source.match(/const APPLE_FILES = (\[[^\n]+\]);/)?.[1] || '[]')
  .map(async ([name])=>[name,await readFile(new URL('../../'+name,import.meta.url))])));
const chunks = new Map(await Promise.all(JSON.parse(source.match(/const (?:ENTRY_MODULE_FILES|CLASSIC_VIEW_FILES) = (\[[^\n]+\]);/)?.[1] || '[]')
  .map(async ([name])=>[name,await readFile(new URL('../../'+name,import.meta.url))])));
const accountPaths=reference
  ? JSON.parse(source.match(/const PROFILE_ENTRY = (\[[^\n]+\]);/)?.[1] || '[]')
  : accountScripts;
assert.ok(accountPaths.every(path=>accountScripts.includes(path)));
const accounts=new Map(await Promise.all(accountPaths.map(async path=>
  [path,await readFile(new URL('../../'+path,import.meta.url))])));
const shell='yw-shell-'+build, key='os/chat-real.js',removed='os/chat-forms.css';
// Observe the promise registered by the production listener, without
// replacing the preload list, clearing its timers or changing its code.
const worker=source+`
const instance=crypto.randomUUID();
self.addEventListener('message',event=>{
  if (!event.ports[0]) return;
  event.waitUntil(Promise.resolve(warming).then(()=>event.ports[0].postMessage({instance,assets:WARM_LIST.length})));
});
`;
const next='next-build';
let stage='setup',version=1,upgrade=false,evicted=false;
const calls=[],errors=[];
const kit=process.env.CHECK_WEBKIT==='1';
const profile=kit ? await mkdtemp(join(tmpdir(),'warmth-warm-')) : '';
let {browser,context,page,base,srv,restart}=await localBrowser(undefined,[],{serviceWorkers:'allow',persistentWebKit:profile,
  async serve(req,res,path,type){
    if(path==='probe.html'){
      res.writeHead(200,{'Content-Type':'text/html','Cache-Control':'no-store'}).end('<!doctype html><title>Local preload</title>');
      return true;
    }
    if(path==='sw.js'){
      res.writeHead(200,{'Content-Type':'text/javascript','Cache-Control':'no-cache'}).end(upgrade ? worker.replace('const VERSION = "'+build+'"','const VERSION = "'+next+'"') : worker);
      return true;
    }
    if(stage==='setup'&&path==='offline.html'){
      // Start with an empty shell AND an empty browser HTTP cache.
      res.writeHead(200,{'Content-Type':type,'Cache-Control':'no-store'}).end('offline');
      return true;
    }
    const root=path==='index.html' && upgrade;
    const rev=root?3:path===removed&&evicted?4:path===key?version:1;
    const tag='"synthetic-'+rev+'"';
    const changed=req.headers['if-none-match']!==tag;
    const status=changed?200:304;
    const doc='<meta name="yw-build" content="'+next+'"/>'+(pack?'<script data-yw-roster="./'+pack+'"></script>':'');
    const body=changed?(root?doc:path===pack?catalog:artwork.get(path)||chunks.get(path)||accounts.get(path)||'/* synthetic version '+rev+' */'):'';
    if(path!=='favicon.ico')calls.push({stage,status,path,bytes:body.length});
    const headers={'Content-Type':type,'Cache-Control':'no-cache',ETag:tag,
      'Date':new Date(Date.now()-4*3600000).toUTCString()};
    res.writeHead(status,headers).end(body);
    return true;
  }
}).catch(async error=>{
  if(profile) await rm(profile,{recursive:true,force:true});
  throw error;
});
page.on('pageerror',error=>errors.push(error.message));
const report={build,browser:browser.version(),reference:!!reference,stages:{},errors};
const note=()=>{
  const rows=calls.filter(r=>r.stage===stage);
  const row={requests:rows.length,unchanged:rows.filter(r=>r.status===304).length,bytes:rows.reduce((sum,r)=>sum+r.bytes,0)};
  report.stages[stage]=row;
  console.log(stage,JSON.stringify(row));
  return row;
};
async function run(name){
  stage=name;
  const result=await page.evaluate(()=>new Promise((resolve,reject)=>{
    const channel=new MessageChannel();
    const timer=setTimeout(()=>reject(Error('background message timed out')),90000);
    channel.port1.onmessage=event=>{clearTimeout(timer);channel.port1.close();resolve(event.data);};
    navigator.serviceWorker.controller.postMessage({type:'yw-warm'},[channel.port2]);
  }));
  return {...result,...note()};
}
try{
  await page.goto(base+'/probe.html');
  await page.evaluate(async()=>{
    await navigator.serviceWorker.register('/sw.js',{updateViaCache:'none'});
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  const session=kit?null:await context.newCDPSession(page);
  await session?.send('ServiceWorker.enable');
  await page.evaluate(async shell=>{
    await (await caches.open(shell)).delete('/offline.html');
  },shell);
  const initial=await run('seed');
  const n=initial.assets;
  assert.ok(n>100);
  assert.equal(initial.requests,n);
  assert.equal(initial.unchanged,0);
  const first=await run('validate');
  // The immutable catalog is checked against SHA-256 locally. Unlike a
  // mutable document it never gets an ETag or a last-checked metadata slot.
  const checked=n-Number(!!pack)-artwork.size-chunks.size-accounts.size;
  if(!reference)assert.deepEqual([...chunks.keys()],entryFiles);
  if(!reference)assert.equal(artwork.size,3);
  for(const [path,bytes] of [...artwork,...chunks,...accounts])
    assert.deepEqual(calls.filter(c=>c.path===path).map(c=>[c.stage,c.bytes]),[['seed',bytes.length]]);
  if(pack)assert.deepEqual(calls.filter(c=>c.path===pack).map(c=>[c.stage,c.bytes]),[['seed',catalog.length]]);
  assert.equal(first.requests,checked);
  assert.equal(first.unchanged,checked);
  assert.equal(first.bytes,0);
  const same=await run('sameWorker');
  if(!reference){
    const meta=await page.evaluate(async()=>{
      const name=(await caches.keys()).find(key=>key.startsWith('yw-checked-v1:'));
      const metadata=await caches.open(name);
      const entries=await metadata.keys();
      const doc=await (await metadata.match(entries[0])).text();
      return {count:entries.length,bytes:new TextEncoder().encode(doc).length,
        items:JSON.parse(doc).items.filter(Boolean).length,
        exposed:/synthetic|127\.0\.0\.1|chat-real|\/os\//.test(doc)};
    });
    assert.equal(meta.count,1);
    assert.ok(meta.bytes>0 && meta.bytes<=n*96);
    assert.equal(meta.items,checked);
    assert.equal(meta.exposed,false);
    report.meta=meta;
  }
  if(kit){
    // WebKit has no CDP stop command. Close the entire browser, keep only
    // its disposable disk profile and reconnect to the same loopback origin.
    stage='restart';
    ({browser,context,page}=await restart());
    page.on('pageerror',error=>errors.push(error.message));
    await page.goto(base+'/probe.html');
    await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  }else await session.send('ServiceWorker.stopAllWorkers');
  const again=await run('restarted');
  assert.notEqual(again.instance,same.instance);
  report.restarted=true;
  assert.equal(same.requests,reference?n:0);
  assert.equal(again.requests,reference?n:0);
  // A foreground fetch must see a changed server representation immediately.
  stage='foreground';
  version=2;
  const text=await page.evaluate(async key=>(await fetch('/'+key,{cache:'no-cache'})).text(),key);
  assert.equal(text,'/* synthetic version 2 */');
  assert.equal(note().requests,1);
  await page.waitForFunction(async({shell,key})=>(await (await caches.open(shell)).match('/'+key))?.headers.get('etag')==='"synthetic-2"',{shell,key});
  const edited=await run('changed');
  assert.equal(edited.requests,reference?n:1);
  assert.equal(edited.unchanged,edited.requests);
  assert.ok(calls.some(r=>r.stage==='changed' && r.path===key));
  assert.equal(await page.evaluate(async({shell,removed})=>(await caches.open(shell)).delete('/'+removed),{shell,removed}),true);
  // Evict the file and change its server version. WebKit may otherwise
  // satisfy a missing CacheStorage entry from the ordinary HTTP cache.
  evicted=true;
  const missing=await run('evicted');
  assert.equal(missing.requests,reference?n:1);
  assert.equal(missing.requests-missing.unchanged,1);
  assert.ok(calls.some(r=>r.stage==='evicted' && r.path===removed && r.status===200));
  const restored=await run('restored');
  assert.equal(restored.requests,reference?n:1);
  assert.equal(restored.unchanged,restored.requests);
  const stable=await run('stable');
  assert.equal(stable.requests,reference?n:0);
  report.assets=n;
  report.entries=await page.evaluate(async shell=>(await (await caches.open(shell)).keys()).length,shell);
  assert.equal(report.entries,n);
  // Install a new worker. Each previously downloaded shell resource must
  // earn its own fresh validation. The very next warm-up should not repeat it.
  stage='install';
  upgrade=true;
  await page.evaluate(async()=>{
    const previous=navigator.serviceWorker.controller;
    const registration=await navigator.serviceWorker.ready;
    const changed=new Promise((resolve,reject)=>{
      const timer=setTimeout(()=>reject(Error('worker activation timeout')),70000);
      navigator.serviceWorker.addEventListener('controllerchange',()=>{
        clearTimeout(timer);
        if(navigator.serviceWorker.controller===previous)reject(Error('worker did not change'));
        else resolve();
      },{once:true});
    });
    await registration.update();
    await changed;
  });
  const install=note();
  assert.ok(install.unchanged>100);
  assert.ok(calls.some(r=>r.stage==='install' && r.path===key && r.status===304));
  const post=await run('afterUpgrade');
  assert.notEqual(post.instance,stable.instance);
  const touched=new Set(calls.filter(r=>r.stage==='install' && r.status===304).map(r=>r.path));
  report.repeated=calls.filter(r=>r.stage==='afterUpgrade' && touched.has(r.path)).length;
  if(reference) {
    assert.equal(post.requests,n);
    assert.equal(report.repeated,install.unchanged);
  } else {
    assert.equal(report.repeated,0);
    assert.equal(post.requests,checked-install.unchanged);
    if(pack)assert.equal(calls.filter(c=>c.path===pack).length,1);
    for(const path of [...artwork.keys(),...chunks.keys(),...accounts.keys()])assert.equal(calls.filter(c=>c.path===path).length,1);
  }
  await context.setOffline(true);
  const offline=await run('offline');
  assert.equal(offline.requests,0);
  if(kit){
    // In WebKit's emulated offline mode fetch() can reject before a
    // service-worker fetch event. Disconnect the actual origin instead,
    // leaving the browser able to deliver that event to the active worker.
    const closed=new Promise(resolve=>srv.close(resolve));
    srv.closeAllConnections();
    await closed;
    await context.setOffline(false);
    assert.equal(srv.listening,false);
  }
  report.latest=await page.evaluate(async key=>(await fetch('/'+key)).text(),key);
  assert.equal(report.latest,'/* synthetic version 2 */');
  assert.deepEqual(errors,[]);
  console.log('✓ background validation, restart, replacement, eviction and offline reading');
}finally{
  try {
    await (kit?context:browser).close();
  }finally{
    srv.closeAllConnections();
    if(srv.listening)srv.close();
    if(profile) await rm(profile,{recursive:true,force:true});
  }
  if(process.env.WARM_OUT)await writeFile(process.env.WARM_OUT,JSON.stringify(report,null,2)+'\n');
}
