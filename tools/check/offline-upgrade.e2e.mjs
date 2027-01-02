// Real Chromium ServiceWorker, Cache Storage, SQLite and IndexedDB. The
// server can change releases or drop every connection. No external requests.
import assert from 'node:assert/strict';
import {entryFiles} from './offline-entry-set.mjs';
import {readFile,writeFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {resolve} from 'node:path';
import {fileURLToPath} from 'node:url';
import {localBrowser,disconnectOrigin} from './browser-fixture.mjs';

const root=fileURLToPath(new URL('../../',import.meta.url));
const previous=process.env.OFFLINE_BASE||root;
const current=await readFile(resolve(root,'sw.js'),'utf8');
const build=current.match(/const VERSION = "([^"]+)"/)[1];
const old='previous-offline-fixture';
// A verified unchanged entry should be reused without a request. To
// exercise a failed download even when checking out two matching releases,
// give just the *old* fixture a different valid script and matching pin.
const imeCheck=process.env.OFFLINE_IME==='1';
async function checkLocalKeyboard(){
  if(!await page.evaluate(()=>!!window.WarmthIME))
    await page.addScriptTag({url:base+'/os/ime/ime.js'});
  const typed=await page.evaluate(async()=>{
    const I=WarmthIME;
    const [Z,data,bigram]=await Promise.all([I.loadScript('Zh','zh'),I.fetchData('zh'),I.fetchData('zh-bi')]);
    const lex=Z.open(data);
    const active=lex.setBigram(bigram);
    const en=Z.pinyin(lex,{script:'hant',learn:false});
    for(const key of 'jintiantianqihenhao')en.feed(key);
    const tone=Z.zhuyin(lex,{script:'hant',learn:false});
    for(const key of 'ㄨㄛˇㄒㄧㄤˇㄋㄧˇ')tone.feed(key);
    return [active,en.cands[0]?.t,tone.cands[0]?.t];
  });
  assert.deepEqual(typed,[true,'今天天氣很好','我想你']);
}
const walletCheck=process.env.OFFLINE_WALLET==='1';
const walletAssets=['os/Pay.html','os/pay.css','os/pay-ask.js','os/pay.js'];
const phoneModule='yw-phone-routes.mjs';
const phoneReuse=process.env.OFFLINE_PHONE_REUSE==='1';
let phoneRequests=0;
const oldFixture=await (async()=>{
  const files=[];
  if(process.env.OFFLINE_ROLES==='1')files.push('yw-angel.js');
  if(process.env.OFFLINE_PHONE_CLOCKS==='1')files.push(phoneModule);
  const museum=new Set(['os/memory.js','os/memory-tidy.js','os/memory.css']);
  if(process.env.OFFLINE_MEMORY_REVIEW==='1'&&!process.env.OFFLINE_MEMORY_COLD)files.push(...museum);
  if(phoneReuse)assert.ok(files.includes(phoneModule));
  const overrides=new Map();
  if(!files.length)return overrides;
  let worker=await readFile(resolve(previous,'sw.js'),'utf8');
  for(const file of files){
    const reusable=phoneReuse && file===phoneModule;
    if(file===phoneModule && !worker.includes(JSON.stringify(file))){
      assert.ok(!reusable,'missing old entry '+file);
      continue;
    }
    const body=await readFile(resolve(previous,file));
    const same=body.equals(await readFile(resolve(root,file)));
    const pin=data=>JSON.stringify([file,data.length,createHash('sha256').update(data).digest('hex')]);
    if(reusable){
      assert.ok(same && worker.includes(pin(body)),'same-module control needs a matching old pin');
      continue;
    }
    if(!same)continue;
    const script=Buffer.concat([body,Buffer.from('\n/* previous release */\n')]);
    const edited=worker.replace(pin(body),pin(script));
    if(museum.has(file)){
      // Give an identical previous asset a different, valid identity.
      // Otherwise verified reuse would prevent the intended outage.
      const page='os/Memory.html';
      const html=(overrides.get(page)||await readFile(resolve(previous,page))).toString();
      const tag=data=>file.slice(3)+'?v='+JSON.parse(pin(data))[2].slice(0,20);
      if(html.includes(tag(body))){
        assert.notEqual(edited,worker,'missing old pin for '+file);
        overrides.set(page,Buffer.from(html.replace(tag(body),tag(script))));
      }
    } else if(worker.includes('const ENTRY_MODULE_FILES ='))assert.notEqual(edited,worker,'missing pin for '+file);
    worker=edited;
    overrides.set(file,script);
  }
  if(overrides.size)overrides.set('sw.js',Buffer.from(worker));
  return overrides;
})();
const packChecks=process.env.OFFLINE_CATALOG==='1';
const adapterChecks=process.env.OFFLINE_ADAPTERS==='1';
const classicEntries=process.env.OFFLINE_CLASSIC==='1' ?
  JSON.parse(current.match(/const ENTRY_MODULE_FILES = (\[[^\n]+\]);/)[1]) : [];
const classicFiles=classicEntries.map(([path])=>path);
const archivePin=classicEntries.find(([path])=>path==='yw-memory-routes.mjs');
const dailyPin=classicEntries.find(([path])=>path==='yw-life-routes.mjs');
const historyPin=classicEntries.find(([path])=>path==='yw-history-routes.mjs');
const stickerPin=classicEntries.find(([path])=>path==='yw-sticker-routes.mjs');
const angelServices=classicEntries.filter(([path])=>/^yw-(?:social|room)-routes\.mjs$/.test(path));

const actionPin=classicEntries.find(([path])=>path==='yw-action-routes.mjs');
const art=process.env.OFFLINE_APPLE==='1';
const styleFiles=JSON.parse(current.match(/const APPLE_FILES = (\[[^\n]+\]);/)[1]).map(([path])=>path);
const styleUsed=art && (await readFile(resolve(previous,'sw.js'),'utf8')).includes('const APPLE_FILES =');
const portraits=process.env.OFFLINE_PORTRAITS==='1';
const portraitsUsed=portraits && (await readFile(resolve(previous,'sw.js'),'utf8')).includes('const ANGEL_PORTRAITS');
const images=Array.from({length:16},(_,i)=>'avatars/angel-a'+String(i+1).padStart(2,'0')+'.webp');
const pages=adapterChecks?['Clock','Letters','Music','Moments'].map(page=>'os/'+page+'.dc.html'):[];
if(portraits)pages.push('os/Angel.html');
if(portraitsUsed)pages.push(...images);
if(styleUsed)pages.push(...styleFiles);
const modules=['chat','settings','clock','letters','music','moments'].map(key=>'os/adapt/'+key+'.js');
const [roster,rosterSize,rosterDigest]=JSON.parse(current.match(/const ROLE_PACK = (\[[^\n]+\]);/)[1]);
const samePack=packChecks && (await readFile(resolve(previous,'index.html'),'utf8')).includes('data-yw-roster="./'+roster+'"');
let packFault='';
const dayReview=process.env.OFFLINE_SOUL_DAY==='1'?await import('./soul-day-browser.mjs'):null;
const dayProfile=!!dayReview && !process.env.OFFLINE_DAY_COLD;
const memoryReview=process.env.OFFLINE_MEMORY_REVIEW==='1'?await import('./core-memory.mjs'):null;
const weekApp=process.env.OFFLINE_WEEK==='1';
const direct=process.env.OFFLINE_DIRECT==='1';
const roomScripts=direct||process.env.OFFLINE_LINK==='1'?['os/link-guests.js','yw-official.js','yw-cores.js']:[];
const linkPage=new URL('https://offline.invalid/os/Link.html');
// Inspect the dependencies of each installed page in that checkout.
// A new theme script must be available after the switch. It cannot be
// required of the old cache while exercising an interrupted update.
async function linkFiles(folder) {
  if(!direct)return [];
  const html=await readFile(resolve(folder,'os/Link.html'),'utf8');
  return ['os/Link.html',...[...html.matchAll(/(?:src|href)="([^"]+)"/g)]
    .map(m=>new URL(m[1],linkPage).pathname.slice(1))];
}
const directFiles=await linkFiles(root);
const previousDirect=previous===root?directFiles:await linkFiles(previous);
const roomFiles=[...new Set([...roomScripts,...directFiles])];
const previousRoom=[...new Set([...roomScripts,...previousDirect])];
const trialFiles=direct?['os/link-questions.mjs','os/link-correction.mjs','os/link-correction-panel.mjs','os/link-book.mjs','os/link-book-panel.mjs','os/link-profile-review.mjs','os/finder/link.mjs','os/finder/link-panel.mjs','os/link-agenda.mjs','os/link-agenda-panel.mjs','os/link-plans.mjs','os/link-plans-panel.mjs','os/link-practice.mjs','os/link-practice-panel.mjs','os/shared/private-model.mjs']:[];
// Use the public entry point. No credentials, contact data or message
// bodies may be needed to render the offline gate on either release.
async function visitLink() {
  const peer=await context.newPage();
  try {
    await peer.goto(base+'/os/Link.html');
    await peer.locator('.lk-gate [data-a=retry]').waitFor({timeout:12000});
    assert.equal(await peer.evaluate(()=>typeof window.WarmthLink?.rpc),'function');
    if(await peer.locator('script[src="link-directory.js"]').count())
      assert.equal(await peer.evaluate(()=>typeof window.WarmthLinkDirectory),'function');
    assert.equal(await peer.locator('.lk-msg').count(),0);
  } finally {await peer.close();}
}
const report={checks:[],errors:[],requests:{},realPrevious:previous!==root};
const storyView=['visited','cold'].includes(process.env.OFFLINE_STORY)?await import('./offline-story.mjs'):null;
const chatApps=['1','topics'].includes(process.env.OFFLINE_CHAT)?await import('./offline-chat.mjs'):null;
const layouts=process.env.OFFLINE_LAYOUTS==='1'?await import('./offline-layouts.mjs'):null;
const startup=process.env.OFFLINE_STARTUP?await import('./offline-startup.mjs'):null;
const startupFiles=startup?.setup(current,previous===root?current:await readFile(resolve(previous,'sw.js'),'utf8'));
let release=old,offline=false,drop='',loaded=0;
const versions=new Map(), sentBeforeRetry=new Set();
let chatRequests=null, attempt=null;
// WebKit's page-level offline emulation blocks navigation before the
// controlling service worker can respond. Use an actual stopped server
// for the workflow journey (including each interrupted installation).
const disconnect=process.env.OFFLINE_DROP_TEST==='1' ||
    ((imeCheck||process.env.OFFLINE_AGENT==='1'||process.env.OFFLINE_FLOW_CALENDAR==='1') && disconnectOrigin);
if(disconnect)assert.notEqual(process.env.OFFLINE_WARM,'1','requires native offline events');
const currentEntry=(await readFile(resolve(root,'index.html'),'utf8')).match(/\.\/index\.app\.js\?v=[a-f0-9]{20}"/)[0];
const complete=['index.html','index.app.js','yw-sqlite.wasm','warmth-os.js','os/Main.dc.html','os/Home.dc.html','os/bridge.js','os/adapters.js'];
const message='週日去圖書館，記得帶書。';
let brokenPlan,walletBefore;
const recoverPlan=process.env.OFFLINE_PLAN_RECOVERY==='1';
const draft='我會帶上讀書筆記。';
const pass=label=>{report.checks.push(label);console.log('✓',label);};
async function serve(req,res,path,type){
  if (offline) {req.socket.destroy();return true;}
  if (!path){path='index.html';type='text/html';}
  if (path==='check.html'){
    res.writeHead(200,{'content-type':'text/html','cache-control':'no-store'}).end('<!doctype html><title>本機更新測試</title>');
    return true;
  }
  if (release===build && chatRequests && path===startup?.unavailable) {
    chatRequests.push({name:path,status:503,bytes:0});
    res.writeHead(503).end('offline profile script');
    return true;
  }
  if(release===build && path===phoneModule)phoneRequests++;
  if (path===drop) {
    if(attempt?.file===path)attempt.hits++;
    if(path===roster&&packFault){
      const file=await readFile(resolve(root,path));
      file[31]^=1;
      res.writeHead(200,{'content-type':'application/octet-stream','cache-control':'no-cache'})
        .end(packFault==='short'?file.subarray(0,-1):file);
      return true;
    }
    res.writeHead(503,{'cache-control':'no-store'}).end('unavailable');
    return true;
  }
  // Chromium can check for a worker on navigation back from the offline app.
  // Only offer the candidate worker during the chosen interruption. Otherwise
  // one install could cross two failure cases and fetch both files successfully.
  let version=(path==='sw.js' && drop && !attempt) ? old : release;
  if(path==='sw.js'&&attempt){
    if(attempt.defer){
      // Test the same response as a coalesced old-version navigation.
      version=old;attempt.defer=false;attempt.deferred=true;
    }else if(version===build)attempt.offers++;
  }
  const source=version===old?previous:root;
  let body=(version===old && oldFixture.get(path)) || await readFile(resolve(source,path));
  // The connection can disappear during the asynchronous disk read.
  // A response from a pending GET cannot cross the simulated disconnect.
  if(offline){req.socket.destroy();return true;}
  // WPE promotes a rejected service-worker fetch to two page errors.
  // Fail only the marked parser requests with an HTTP status instead.
  // All real shell requests (including repairs) use the unmodified handler.
  if (disconnect && version===build && path==='sw.js' && process.env.OFFLINE_DESKTOP_RETRY==='1'){
    body=Buffer.concat([Buffer.from(`self.addEventListener("fetch",event=>{
      const url=new URL(event.request.url);
      if(url.origin===self.location.origin && url.search==="?interrupted=1" && event.request.destination==="script"){
        event.stopImmediatePropagation();
        event.respondWith(new Response(null,{status:503,headers:{"Cache-Control":"no-store"}}));
      }
    });\n`),body]);
  }
  if (startup && version===old) body=startup.oldVersion(path,body);
  if (layouts && version===old) body=layouts.previous(path,body);
  if (path==='sw.js' && version===old) body=Buffer.from(body.toString().replace(/const VERSION = "[^"]+"/,'const VERSION = "'+old+'"'));
  if (path==='index.html' && release===old) body=Buffer.from(body.toString().replace(/(<meta name="yw-build" content=")[^"]+/, '$1'+old));
  // The fixture appends different markers even if the module bytes match.
  // In that case use the legacy key for the previous synthetic module.
  if(path==='index.html' && version===old &&
      (previous===root || body.toString().includes(currentEntry)))
    body=Buffer.from(body.toString().replace(/\.\/index\.app\.js\?v=[a-f0-9]{20}"/g,'./index.app.js"'));
  // Even a CI run with a single checkout needs two distinguishable bundles.
  if (path==='index.app.js') body=Buffer.concat([body,Buffer.from('\nwindow.offlineBundle='+JSON.stringify(release)+';\n')]);
  if(chatApps && path==='os/chat-tidy.js' && release===old)
    body=Buffer.concat([body,Buffer.from(chatApps.marker)]);
  let tag=versions.get(version+path);
  if (!tag){tag='"'+createHash('sha256').update(body).digest('hex')+'"';versions.set(version+path,tag);}
  const headers={'content-type':type,'cache-control':'no-cache','etag':tag};
  const unchanged=req.headers['if-none-match']===tag;
  if(version===build && startup && req.method==='GET' && !chatRequests && !unchanged)
    sentBeforeRetry.add(path+' '+tag);
  if(chatRequests && req.method==='GET'){
    const hit={name:path,status:unchanged?304:200,bytes:unchanged?0:body.length};
    if(unchanged && sentBeforeRetry.has(path+' '+tag))hit.revalidated=tag;
    chatRequests.push(hit);
  }
  if (unchanged) res.writeHead(304,headers).end();
  else {
    res.writeHead(200,{...headers,'content-length':body.length}).end(body);
    if (req.method==='GET') loaded+=body.length;
  }
  return true;
}
const {browser,context,page,base,srv}=await localBrowser(undefined,[],{serviceWorkers:'allow',persistentWebKit:disconnect,serve,timezoneId:process.env.OFFLINE_PHONE_CLOCKS==='1'?'UTC':undefined});
// Fault injection for a still-connected WebKit device. Keep the
// browser's network stack online but take the entire loopback origin
// down. Repeatedly accepting and tearing down requests in mid-flight
// can restart WPE's network process and discard all tab storage.
const port=srv.address().port;
async function setConnection(up){
  if(!disconnect)return context.setOffline(!up);
  if(srv.listening===up)return;
  if(!up){
    const done=new Promise(ok=>srv.close(ok));
    srv.closeAllConnections();
    await done;
    assert.equal(srv.listening,false);
    return;
  }
  await new Promise((ok,fail)=>{
    const started=()=>{srv.off('error',fail);ok();};
    srv.once('error',fail).listen(port,'127.0.0.1',started);
  });
}
report.browser=browser.version();
const errors=report.errors;
const missing=new Set(),loadFailures=[];
page.on('requestfailed',req=>{
  const u=new URL(req.url());
  if(offline && release===build && !drop && u.origin===base)missing.add(u.pathname);
  if(u.origin===base&&req.resourceType()==='script'){
    loadFailures.push([u.pathname,req.failure()?.errorText]);if(loadFailures.length>15)loadFailures.shift();
  }
});
page.on('pageerror',e=>errors.push(e.message.slice(0,160)));
const log=tag=>{report.requests[tag]={bytes:loaded};console.log(tag,loaded,'bytes');loaded=0;};
const shell=async (name,files=complete)=>page.evaluate(async({name,files})=>{
  const id='yw-shell-'+name;
  const keys=await caches.keys();
  if (!keys.includes(id))return {missing:files,files:0};
  const c=await caches.open(id),paths=new Set((await c.keys()).map(r=>new URL(r.url).pathname.slice(1)));
  return {missing:files.filter(p=>!paths.has(p)),files:paths.size};
},{name,files});
// A canceled preload from the preceding document is not evidence of a
// failed script in this one. Only report local names, without query data.
await page.addInitScript(()=>{
  const missing=[]
  window.__offlineScriptFailures=missing
  window.addEventListener('error',e=>{
    const tag=e.target
    if(tag?.tagName!=='SCRIPT'||!tag.src||missing.length>=20)return
    const u=new URL(tag.src)
    if(u.origin===location.origin)missing.push(u.pathname)
  },true)
})
// Read both public bodies from the installed service worker, then
// simulate the page losing the stream before either reader finishes.
const interruptBoot=process.env.OFFLINE_BOOT_REOPEN==='1';
if (interruptBoot) await page.addInitScript(()=>{
  if (window!==top || !new URL(location.href).searchParams.has('interruptBoot')) return;
  localStorage.setItem('warmth.roles.preload','1');
  const send=window.fetch.bind(window);
  const dropped=window.__interruptedBoot=[];
  window.fetch=async(input,init)=>{
    const u=new URL(input?.url||input,location.href);
    const kind=u.pathname==='/yw-sqlite.wasm'?'engine':u.pathname.startsWith('/roles/packs/')?'roles':'';
    const response=await send(input,init);
    if (!kind || u.origin!==location.origin || u.search || !response.ok || dropped.includes(kind)) return response;
    dropped.push(kind);
    await response.body?.cancel().catch(()=>{});
    return new Response(new ReadableStream({start(s){s.error(new Error('interrupted startup body'));}}));
  };
});
const fallbackRoles=process.env.OFFLINE_ROLES_LEGACY==='1';
if (fallbackRoles) await page.addInitScript(()=>{
  if(window!==top)return;
  Object.defineProperty(window,'DecompressionStream',{value:undefined,configurable:true});
  Object.defineProperty(Uint8Array,'fromBase64',{value:undefined,configurable:true});
});
async function boot(expected) {
  loadFailures.length=0
  const interrupt=interruptBoot && offline && expected===build;
  const response=await page.goto(base+'/index.html?from=intro'+(interrupt?'&interruptBoot':''),{waitUntil:'domcontentloaded'});
  assert.equal(response.status(),200);
  if(offline && fallbackRoles && expected===build){
    await page.waitForFunction(()=>typeof window.fflate?.gunzipSync==='function'&&window.YWVecMemApp?.data.officials?.length>0);
    const {readLibrary}=await import('../roles/library.mjs');
    const actual=await page.evaluate(async()=>{
      const bytes=new TextEncoder().encode(JSON.stringify(window.YWVecMemApp.data.officials));
      return [...new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))].map(x=>x.toString(16).padStart(2,'0')).join('');
    });
    const expectedCards=readLibrary(await readFile(resolve(root,'index.app.js'))).cards;
    assert.equal(actual,createHash('sha256').update(JSON.stringify(expectedCards)).digest('hex'));
    pass('無原生解壓的舊版瀏覽器換版後離線讀到所有角色，逐筆內容與本次建置一致');
  }
  if(offline) assert.ok(response.fromServiceWorker(),'必須由離線快取載入');
  try {
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady && WarmthOS.visible && window.YWVecMemApp,null,
      {timeout:offline&&expected===build?15000:30000});
  } catch(e) {
    report.boot=await page.evaluate(()=>({
      sqlite:window.__yuwenLocal?.ok||false,os:!!window.WarmthOS,home:!!window.WarmthOS?.homeReady,visible:!!window.WarmthOS?.visible,
      startupStage:document.getElementById('boot')?.dataset.startupStage,failed:document.getElementById('boot')?.dataset.startupFailed==='yes',
      scripts:window.__offlineScriptFailures,local:!!window.__yuwenLocal,
      ready:document.readyState,visibility:document.visibilityState,
      rootChildren:document.getElementById('root')?.childElementCount,
      frames:document.querySelectorAll('iframe').length,
      gate:!!document.querySelector('.yid-gate'),ownerCurrent:window.YWIdn?.isCurrent?.(),
      routes:[!!window.WarmthMomentsFeed?.install,!!window.YWMusicAPI?.install,!!window.YWCohabCore?.normalizeState,!!window.YWCohabAPI?.install],
      app:!!window.YWVecMemApp,bundle:window.offlineBundle,body:document.body.innerText.slice(0,100)
    }));
    console.log(report.boot);
    console.log('Startup diagnostics',JSON.stringify({
      build:expected,interrupted:drop,scriptFailures:loadFailures,errors:errors.slice(-5),shell:await shell(expected)
    }));
    throw e;
  }
  if (interrupt) {
    assert.deepEqual(await page.evaluate(()=>window.__interruptedBoot.slice().sort()),['engine','roles']);
    pass('離線啟動時兩份回應中斷，從同版快取驗證角色庫與資料庫引擎並開啟桌面');
  }
  const ids=await page.evaluate(()=>[document.querySelector('meta[name="yw-build"]').content,window.offlineBundle]);
  assert.deepEqual(ids,[expected,expected],'文件與主程式必須來自同一版');
  if (offline && process.env.OFFLINE_FLUID==='1') {
    const path='os/fluid.js';
    const digest=await page.evaluate(async expected=>{
      if (typeof window.WarmthFluid?.sample!=='function') return;
      const cache=await caches.open('yw-shell-'+expected);
      const hit=await cache.match('/os/fluid.js');
      if (!hit?.ok) return;
      const hash=await crypto.subtle.digest('SHA-256',await hit.arrayBuffer());
      return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('');
    },expected);
    const source=await readFile(resolve(expected===old?previous:root,path));
    assert.equal(digest,createHash('sha256').update(source).digest('hex'),expected+' '+path);
  }
  if(offline && roomScripts.length){
    const files=expected===build?[...roomFiles,...trialFiles]:previousRoom;
    const verified=await page.evaluate(async({expected,files})=>{
      const cache=await caches.open('yw-shell-'+expected);
      const result={};
      for(const file of files){
        const r=await cache.match('/'+file);
        if(!r?.ok)continue;
        const hash=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());
        result[file]=[...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('');
      }
      return result;
    },{expected,files});
    for(const file of files){
      const content=await readFile(resolve(expected===old?previous:root,file));
      assert.equal(verified[file],createHash('sha256').update(content).digest('hex'),expected+' '+file);
    }
    if(expected===build)assert.equal(await page.evaluate(()=>typeof window.YWOfficial?.prepareLink),'function');
    (report.roomDigests??={})[expected===old?'previous':'current']=verified;
    if(direct){
      await visitLink();
      if(expected===build)assert.equal(await page.evaluate(async()=>{
        const two=await import('/os/link-questions.mjs');
        if(typeof two.channel!=='function' || two.body(' 問題 ')!=='問題')return false;
        const trial=await import('/os/link-practice.mjs'),panel=await import('/os/link-practice-panel.mjs');
        const meeting=await import('/os/link-agenda.mjs');
        const profile=await import('/os/link-profile-review.mjs');
        const book=await import('/os/link-book.mjs'),topics=await import('/os/link-book-panel.mjs');
        const base='週六',cards=[{keys:['畫展','海報'],body:'海藍'},{keys:['社刊'],body:'遠洋'}];
        const scope={book:book.formatBook(base,cards),book_parts:{base,topics:cards}};
        const sample=book.selectBook(scope,'海報顏色？');
        if(!sample.text.includes('海藍')||sample.text.includes('遠洋')||sample.matches.length!==1)return false;
        const correction=await import('/os/link-correction.mjs'),fix=await import('/os/link-correction-panel.mjs');
        const plans=await import('/os/link-plans.mjs'),poll=await import('/os/link-plans-panel.mjs');
        const proposals=await import('/os/link-agenda-panel.mjs');
        if(typeof proposals.proposalPanel!=='function'||typeof plans.optionsFor!=='function')return false;
        // The device may open a cached room shell without any authority
        // to read a group or compare private calendar data.
        let consulted=0;
        const unavailable=meeting.open({
          clock:Date.now,current:()=>true,
          read:async()=>{throw Error('offline')},
          calendar:()=>{consulted++}
        });
        const now=Date.parse('2030-01-08T14:00:00Z');
        try{
          await unavailable.request({action:'suggest',room:'00000000-0000-4000-8000-000000000001',
            audienceVersion:'1'.repeat(32),minutes:60,starts:[now,now+86400000]});
          return false;
        }catch(error){ if(error.message!=='plan_unavailable'||consulted!==0)return false; }
        const history=await import('/os/finder/link.mjs'),lookup=await import('/os/finder/link-panel.mjs');
        if(typeof history.searchPage!=='function'||typeof lookup.mountLookup!=='function')return false;
        return typeof trial.open==='function'&&typeof panel.open==='function'&&typeof plans.board==='function'&&typeof poll.open==='function'&&typeof meeting.open==='function'&&typeof correction.open==='function'&&typeof fix.open==='function'&&typeof book.selectBook==='function'&&typeof topics.open==='function'&&typeof profile.open==='function';
      }),true);
    }
  }
  if(offline && process.env.OFFLINE_PICKER==='1'){
    const files=['yw-cloud-choice.mjs','yw-cloud-merge.mjs','yw-cloud-save.js','yw-files.js','os/shared/markup.mjs'];
    if(expected===build)files.push('yw-cloud-boards.mjs','yw-cloud-board-view.mjs','os/shared/widget-labels.mjs');
    if(expected===build)files.push('yw-cloud-text.mjs','yw-cloud-memory.mjs','yw-cloud-library.mjs','yw-cloud-notes.mjs','os/notes/book.mjs');
    const found=await page.evaluate(async({files,expected})=>{
      const cache=await caches.open('yw-shell-'+expected);
      const hashes={};
      for(const file of files){
        const hit=await cache.match('/'+file);
        if(!hit?.ok)continue;
        const digest=await crypto.subtle.digest('SHA-256',await hit.arrayBuffer());
        hashes[file]=Array.from(new Uint8Array(digest),n=>n.toString(16).padStart(2,'0')).join('');
      }
      if(files.some(f=>!hashes[f]))return hashes;
      const {openChoice}=await import('/yw-cloud-choice.mjs');
      const {compare}=await import('/yw-cloud-merge.mjs');
      if(files.includes('yw-cloud-boards.mjs') && (typeof (await import('/yw-cloud-boards.mjs')).compareBoards!=='function'||
        typeof (await import('/yw-cloud-board-view.mjs')).boardView?.create!=='function'||typeof window.YWDeskWidgets?.clean!=='function'))return {};
      if(files.includes('yw-cloud-library.mjs') && typeof (await import('/yw-cloud-library.mjs')).compareLibrary!=='function')return {};
      if(files.includes('yw-cloud-memory.mjs') && typeof (await import('/yw-cloud-memory.mjs')).compareMemories!=='function')return {};
      if(files.includes('yw-cloud-text.mjs') && typeof (await import('/yw-cloud-text.mjs')).compareMessages!=='function')return {};
      if(files.includes('yw-cloud-notes.mjs') && typeof (await import('/yw-cloud-notes.mjs')).compareNotes!=='function')return {};
      if(typeof openChoice!=='function'||typeof compare!=='function'||typeof window.YWFiles?.open!=='function')return {};
      return hashes;
    },{expected,files});
    for(const file of files){
      const source=await readFile(resolve(expected===old?previous:root,file));
      assert.equal(found[file],createHash('sha256').update(source).digest('hex'),expected+' '+file);
    }
    (report.pickerDigests??={})[expected===old?'previous':'current']=found;
  }
  if(offline && process.env.OFFLINE_CLOUD==='1'){
    const path='yw-cloud-save.js';
    const digest=createHash('sha256').update(await readFile(resolve(expected===old?previous:root,path))).digest('hex');
    const actual=await page.evaluate(async({expected,path})=>{
      if(typeof window.YWCloud?.syncNow!=='function')return '';
      const cached=await (await caches.open('yw-shell-'+expected)).match('/'+path);
      if(!cached?.ok)return '';
      const hash=await crypto.subtle.digest('SHA-256',await cached.arrayBuffer());
      return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('');
    },{expected,path});
    assert.equal(actual,digest,'離線啟動使用的雲端存檔模組必須屬於同一版本');
    (report.cloudDigests??={})[expected===old?'previous':'current']=actual;
  }
}
async function openOfflineChat() {
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
  await page.locator('.wos-win.top.ready iframe[src*="Main.dc.html"]').waitFor({timeout:25000});
  const chat=page.frames().find(f=>f.url().includes('/Main.dc.html'));
  await chat.waitForFunction(()=>!!window.WOS?.instance()?.__live?.keyOfConv?.offline_room);
  await chat.evaluate(()=>WOS.instance().__openConv('offline_room'));
  await chat.locator('#msglist .xp-bub').filter({hasText:message}).first().waitFor();
  return chat;
}
async function localSendState(frame){
  return frame.evaluate(async text=>{
    const {mode,n,until}=await WOS.api('/api/conversations/offline_room/burst');
    const rows=window.top.YWVecMemApp.db.all(
      "SELECT id FROM messages WHERE conversation_id=? AND sender='user' AND content=?",'offline_room',text);
    const bubbles=[...document.querySelectorAll('#msglist .cr-mine .xp-bub')].filter(b=>b.textContent.includes(text));
    const key='yw.tabDraft.'+JSON.stringify([WOS.draftOwner(),'direct','offline_room']);
    const history=window.top.YWVecMemApp.db.get(
      "SELECT count(*) AS total FROM messages WHERE conversation_id=?",'offline_room').total;
    return {mode,n,until,stored:rows.length,visible:bubbles.length,history,
      cleared:document.querySelector('#draft')?.value==='' && !sessionStorage.getItem(key)};
  },draft);
}
async function sendWhileOffline(chat){
  await chat.evaluate(async()=>{
    await WOS.api('/api/conversations/offline_room',{method:'PUT',body:{settings:{burst:'manual'}}});
  });
  const checkOffline=async room=>{
    // A disconnected context and a connected WebKit device with the
    // origin shut down have different reachability events.
    if(disconnect)assert.equal(srv.listening,false);
    assert.equal(await room.evaluate(()=>navigator.onLine),disconnect);
  };
  await checkOffline(chat);
  await chat.locator('.cr-send').click();
  await chat.waitForFunction(()=>document.querySelector('.xl-burst.on .xl-bt')?.textContent.includes('已傳 1 則'));
  const before=await localSendState(chat);
  assert.deepEqual(before,{mode:'manual',n:1,until:0,stored:1,visible:1,history:2,cleared:true});
  // Wait for the test data to reach IndexedDB. This checks persistence
  // across a reload, not what happens during an unfinished disk write.
  await page.evaluate(()=>__yuwenLocal.flush());
  // Lose just the parser requests, not the real files in Cache Storage.
  // The synthetic query has no worker alias. A fresh canonical script
  // element must recover from the active worker without re-opening SQLite.
  const torn=process.env.OFFLINE_DESKTOP_RETRY==='1';
  const group=['warmth-os.js','os/link-api.js','os/link-guests.js','os/chat-hud.js','os/chat-tools.js',
    'yw-tutorial.js','yw-quick-core.js','yw-quick.js','os/island-skins.js','os/music-mini.js',
    'os/tone-text.js','os/notify-center.js','os/call-pill.js','os/remote-link.js','os/phone-agent.js'];
  if(torn){
    assert.deepEqual((await shell(build,group)).missing,[]);
    await page.evaluate(()=>sessionStorage.setItem('interrupt-desktop','yes'));
    await page.addInitScript(files=>{
      if(window!==top || !sessionStorage.getItem('interrupt-desktop'))return;
      sessionStorage.removeItem('interrupt-desktop');
      const send=Document.prototype.write;
      const mark=window.__testDesktop={ready:0,restored:[]};
      window.addEventListener('warmth:startup-ready',()=>mark.ready++);
      document.addEventListener('load',e=>{
        const tag=e.target;
        if(tag?.localName==='script' && tag.integrity)
          mark.restored.push(new URL(tag.src).pathname.slice(1));
      },true);
      Document.prototype.write=function(value,...rest){
        if(typeof value==='string' && value.includes('warmth-os.js')){
          for(const f of files)value=value.replace('src="./'+f+'"','src="./'+f+'?interrupted=1"');
          Document.prototype.write=send;
        }
        return send.call(this,value,...rest);
      };
    },group);
  }
  await boot(build);
  if(torn){
    await page.waitForLoadState('load');
    const result=await page.evaluate(()=>({
      mark:window.__testDesktop,failures:window.__offlineScriptFailures,
      usable:!!(WarmthOS?.visible && window.WarmthLink && window.WarmthGuests && window.WarmthChatHUD &&
        window.WarmthExtras && window.YWTutorial && window.YWQuickHub && window.WarmthIslandSkins &&
        window.WarmthMini && window.WarmthNotify && window.WarmthCallPill && window.YWPhoneAgent),
      reload:!!document.querySelector('#wos-reload')
    }));
    assert.deepEqual(result.failures.sort(),group.map(f=>'/'+f).sort());
    assert.deepEqual(result.mark,{ready:1,restored:group});
    assert.equal(result.usable,true);
    assert.equal(result.reload,false);
    pass('送出後斷網重開，桌面與 14 支附屬程式中斷，僅從同版快取依序恢復一次');
  }
  const next=await openOfflineChat();
  if(chatApps)assert.deepEqual(await chatApps.inspect(next,false),report.chatActive);
  await next.locator('.xl-burst.on .xl-bgo').waitFor({state:'visible'});
  assert.equal(await next.locator('.xl-burst.on .xl-bgo').innerText(),'說完了');
  await checkOffline(next);
  const reopened=await localSendState(next);
  assert.deepEqual(reopened,before);
  assert.equal(loaded,0,'未連線重開應只用本機資料');
  report.sent={before,reopened};
  pass('斷網按送出，完成本機寫入後再斷網重開，草稿已清空，保留一個氣泡與一則手動等待');
}
const checkNotes=process.env.OFFLINE_NOTES==='1';
const audio=process.env.OFFLINE_AUDIO==='1'?await import('./offline-audio.mjs'):null;
const deviceApps=['1','bottle'].includes(process.env.OFFLINE_DEVICE)?await import('./offline-device.mjs'):null;
const flowCalendar=process.env.OFFLINE_FLOW_CALENDAR==='1';
const agent=flowCalendar||process.env.OFFLINE_AGENT==='1'?await import('./offline-agent.mjs'):null;
const widgets=process.env.OFFLINE_WIDGETS==='1'?await import('./offline-widgets.mjs'):null;
const artworks=process.env.OFFLINE_ARTWORKS==='1'?await import('./offline-artworks.mjs'):null;
const finder=process.env.OFFLINE_FIND==='1'?await import('./offline-finder.mjs'):null;
const stage=process.env.OFFLINE_STAGE==='1'?await import('./offline-stage.mjs'):null;
const academy=process.env.OFFLINE_ACADEMY==='1'?await import('./offline-academy.mjs'):null;
const developer=process.env.OFFLINE_SDK==='1'?await import('./offline-developer.mjs'):null;
const groups=process.env.OFFLINE_GROUP==='1'?await import('./offline-group.mjs'):null;
const fm=process.env.OFFLINE_FM==='1'?await import('./offline-fm.mjs'):null;
const air=process.env.OFFLINE_AIR==='1'?await import('./offline-air.mjs'):null;
const trips=process.env.OFFLINE_TRIPS==='1'?await import('./offline-travel.mjs'):null;
const table=process.env.OFFLINE_TABLE==='1'?await import('./offline-table.mjs'):null;
const calendarImport=process.env.OFFLINE_ICS==='1'?await import('./calendar-import-browser.mjs'):null;
const todoEditor=!!calendarImport||process.env.OFFLINE_TODOS==='1';
const workspace=todoEditor||process.env.OFFLINE_WORKSPACE==='1'?await import('./offline-workspace.mjs'):null;
const phoneClocks=process.env.OFFLINE_PHONE_CLOCKS==='1'?await import('./phone-clock-offline.mjs'):null;
const roleApps=process.env.OFFLINE_ROLES==='1'?await import('./offline-roles.mjs'):null;
const applications=process.env.OFFLINE_APPS==='1'?await import('./offline-apps.mjs'):null;
const noteTools=['os/notes/panel.mjs','os/notes/assistant.mjs','os/shared/private-model.mjs','os/notes/dialog.mjs','os/notes/task-panel.mjs','os/notes/tasks.mjs'];
const imports=['os/Notes.dc.html','os/notes-merge.js','os/skin/Notes.css','os/demo-chars.js','os/notes/book.mjs',...noteTools];
const openNotes=async()=>{
  await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'));
  const root=page.locator('.wos-win.top.ready[data-page="Notes"] iframe');
  const notes=await (await root.elementHandle({timeout:20000})).contentFrame();
  await notes.locator('button[aria-label^="全部備忘錄"]').click();
  return notes;
};
async function prepareNotes(){
  await page.evaluate(()=>{
    const now=Date.now(), note={id:'nOld',title:'升級前的筆記',blocks:[{id:'b1',t:'p',v:'請攜帶鉛筆'}],
      folder:'',smart:'',pin:false,arch:false,lock:false,del:0,tags:[],at:now,made:now,order:0,paper:'cream',
      remind:0,decos:[],share:{},cmts:[],sugs:[]};
    localStorage.setItem('warmth.notes',JSON.stringify({v:2,notes:[note],folders:[],tags:[],tpls:[],sort:{},view:'grid',pass:''}));
  });
  const frame=await openNotes();
  await frame.locator('button[aria-label="升級前的筆記"]').waitFor();
  await page.waitForFunction(async key=>{
    for(const name of await caches.keys()){
      if(name.endsWith('-'+key) && await (await caches.open(name)).match('os/Notes.dc.html'))return true;
    }
    return false;
  },old);
  pass('舊版開啟備忘錄，確認頁面已快取');
}
async function verifyNotes(){
  const check=await shell(build,imports);
  assert.deepEqual(check.missing,[]);
  const chat=page.frames().find(f=>f.url().includes('/Main.dc.html'));
  assert.equal(await chat.evaluate(()=>navigator.onLine),false);
  await chat.locator('#draft').fill('/note 明天還書');
  await chat.locator('.cr-send').click();
  await chat.waitForFunction(()=>WOS.instance().state.draft==='');
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForFunction(()=>WarmthOS.depth===0 && !document.querySelector('.wos-moving'));
  const notes=await openNotes();
  assert.equal(await notes.evaluate(()=>navigator.onLine),false);
  await notes.locator('button[aria-label="明天還書"]').waitFor();
  await notes.locator('button[aria-label="升級前的筆記"]').click();
  await notes.locator('#ntitle').fill('借書清單已確認');
  await notes.waitForFunction(()=>!WOS.instance()._dirty && !WOS.instance().state.noteIssue);
  await boot(build);
  const reopened=await openNotes();
  await reopened.locator('button[aria-label="借書清單已確認"]').waitFor();
  await reopened.locator('button[aria-label="明天還書"]').waitFor();
  report.notes=await reopened.evaluate(()=>{
    const ns=WOS.instance().state.db.notes;
    return {total:ns.length,previous:ns.find(n=>n.id==='nOld')?.blocks?.[0]?.v,
      additions:ns.filter(n=>n.title==='明天還書' && n.blocks[0].v==='明天還書').length,
      offline:!navigator.onLine,merge:!!window.WarmthNoteMerge};
  });
  assert.deepEqual(report.notes,{total:2,previous:'請攜帶鉛筆',additions:1,offline:true,merge:true});
  await reopened.locator('button[aria-label="借書清單已確認"]').click();
  const edit=name=>reopened.getByRole('button',{name,exact:true});
  await edit('WARMTH AI 整理').click();
  await edit('選段請 AI 或角色幫忙').click();
  const picker=reopened.locator('.nr-dialog[data-step="choose"]');
  await picker.waitFor();
  assert.match(await picker.innerText(),/請攜帶鉛筆/);
  await picker.getByRole('button',{name:'關閉',exact:true}).click();
  await edit('WARMTH AI 整理').click();
  await edit('摘要重點').click();
  await edit('建立新筆記').waitFor();
  assert.equal(await reopened.evaluate(()=>WOS.instance().state.ai.ph),'preview');
  pass('斷網後先讀取已升級的筆記選段，取消後立即預覽本機摘要');
  if(process.env.OFFLINE_NOTES_SHOT)await page.screenshot({path:process.env.OFFLINE_NOTES_SHOT,animations:'disabled'});
  await edit('取消，不套用').click();
  await edit('更多').click();
  await edit('從筆記加入待辦').click();
  await picker.getByRole('checkbox',{name:/請攜帶鉛筆/}).check();
  await edit('核對待辦').click();
  await edit('加入 1 件').click();
  await edit('查看待辦').waitFor();
  await edit('返回筆記').click();
  await page.evaluate(()=>window.__yuwenLocal.flush());
  await boot(build);
  const checkTasks=await openNotes();
  const saved=await checkTasks.evaluate(async()=>{
    const {todos}=await WOS.api('/api/todos');
    const copy=await WOS.api('/api/core/note-tasks',{method:'POST',body:{op:'read',id:'nOld'}});
    return {count:todos.filter(r=>r.title==='請攜帶鉛筆'&&r.id.startsWith('td_note_')).length,
      offline:!navigator.onLine,copy:copy.items.map(r=>r.state),source:WOS.instance().state.db.notes.find(n=>n.id==='nOld').blocks[0].v};
  });
  assert.deepEqual(saved,{count:1,offline:true,copy:['linked'],source:'請攜帶鉛筆'});
  pass('離線挑選筆記短句加入待辦。重新啟動後保留一份、辨識已加入，原文沒變');
  assert.equal(loaded,0);
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForFunction(()=>WarmthOS.depth===0 && !document.querySelector('.wos-moving'));
  await openOfflineChat();
  pass('換版後立即斷網，以聊天新增備忘錄、修改舊筆記。再離線重開，兩則都保留');
}
async function openWeekly() {
  await page.evaluate(()=>{
    sessionStorage.setItem('warmth.schedule.char','offline_week');
    WarmthOS.nav('Schedule.html',{});
  });
  const frame=page.frameLocator('.wos-win.top.ready iframe[src*="Schedule.html"]').last();
  await frame.locator('#sd-regen').waitFor({timeout:18000}).catch(async e=>{
    console.log('schedule',await frame.locator('#sd-now').textContent({timeout:1000}).catch(()=>''));throw e;
  });
  return frame;
}
async function weeklyOffline() {
  const frame=await openWeekly();
  await frame.locator('#sd-week').click();
  const btn=key=>frame.locator('[data-week-action="'+key+'"]');
  await btn('day-6').click();
  const read=async()=>page.evaluate(async()=>{
    const r=await fetch('/api/characters/offline_week/schedule/week');
    return (await r.json()).slots[6];
  });
  const slot=await read();
  const when=slot?.wake==='08:20'?'08:10':'08:20';
  await frame.getByRole('radio',{name:'休息日'}).check();
  await frame.locator('input[name=wake]').fill(when);
  await btn('preview').click();
  await btn('activities').click();
  const unavailable=frame.locator('[data-week-stage="activityError"]');
  await unavailable.waitFor();
  assert.match(await unavailable.textContent(),/臨時借閱/);
  assert.deepEqual(await read(),slot);
  await btn('to-review').click();
  await btn('save').click();
  await btn('day-6').waitFor();
  const saved=await read();
  assert.equal(saved.kind,'rest');
  assert.equal(saved.wake,when);
  const snapshot=async()=>page.evaluate(async()=>{
    const r=await fetch('/api/characters/offline_week/schedule/week');
    return r.json();
  });
  const initial=await snapshot();
  const tomorrow=initial.saved[1].date;
  const single={kind:'rest',wake:initial.once[tomorrow]?.wake==='08:12'?'08:15':'08:12',lunch:'12:48',sleep:'23:18'};
  await btn('once').click();
  await btn('date-'+tomorrow).click();
  await frame.getByRole('radio',{name:'休息日'}).check();
  for(const key of ['wake','lunch','sleep'])await frame.locator('input[name='+key+']').fill(single[key]);
  await btn('preview').click();
  await btn('save').click();
  await btn('weekly').waitFor();
  assert.deepEqual((await snapshot()).once[tomorrow],single);
  await page.evaluate(()=>__yuwenLocal.flush());
  await boot(build);
  assert.deepEqual((await snapshot()).once[tomorrow],single);
  assert.deepEqual(await read(),saved);
  // A closed loopback server tests loss of connectivity without changing
  // WebKit's navigator.onLine. Verify that the origin is really down.
  if(disconnect){
    assert.equal(srv.listening,false);
    await assert.rejects(fetch(base+'/check.html',{signal:AbortSignal.timeout(2000)}),
      error=>error.cause?.code==='ECONNREFUSED');
  }
  assert.equal(await page.evaluate(()=>navigator.onLine),disconnect);
  pass('換版後立即斷網，指定每週六和明天的單日作息，再開網頁兩份設定都在');
}
// Keep the real Service Worker, Cache Storage and offline network. Simulate
// the missing export from a failed deferred script on just one navigation.
async function verifyBootRecovery() {
  const path=base+'/os/moments-feed.js'
  const received=[]
  const observe=res=>{
    if(res.url()===path && res.request().resourceType()==='script')
      received.push([res.status(),res.fromServiceWorker()])
  }
  await page.addInitScript(()=>{
    if(window!==top || sessionStorage.getItem('boot-test-drop')!=='once')return
    sessionStorage.removeItem('boot-test-drop')
    window.bootTestLoads=0
    document.addEventListener('load',event=>{
      if(event.target.tagName==='SCRIPT' && event.target.src===location.origin+'/os/moments-feed.js' &&
        ++window.bootTestLoads===1)delete window.WarmthMomentsFeed
    },true)
  })
  await page.evaluate(()=>sessionStorage.setItem('boot-test-drop','once'))
  page.on('response',observe)
  try{
    await boot(build)
    const state=await page.evaluate(()=>[
      navigator.onLine,window.bootTestLoads,!!window.YWMomentsFeed?.backgroundEnabled,
      YWVecMemApp.db.get('SELECT content FROM messages WHERE id=?','offline_msg')?.content
    ])
    // The socket-drop fixture leaves navigator.onLine true. Both paths
    // require two worker responses and the same saved message. The outer
    // check also asserts that the server sent zero bytes while offline.
    assert.deepEqual(state,[disconnect,2,true,message])
    assert.deepEqual(received,[[200,true],[200,true]])
  }finally{page.off('response',observe)}
  pass('冷啟動缺少朋友圈元件，使用同版快取重讀一次，原訊息保留且沒有網路傳輸')
}
const audioChat=process.env.OFFLINE_AUDIO_CHAT==='1'?await import('./offline-audio-chat.mjs'):null;
const firstChat=process.env.OFFLINE_FIRST_CHAT==='1'?await import('./offline-first-chat.mjs'):null;
async function openWalletOffline(expected) {
  if(expected===build){
    const audit=await auditCache(walletAssets.map(path=>'/'+path));
    assert.deepEqual(audit.absent,[]);
    assert.deepEqual(audit.skipped,[]);
    assert.equal(await page.evaluate(async build=>{
      for (const name of ['yw-shell-'+build,'yw-pages-'+build]) {
        if(!(await caches.has(name))) continue;
        const requests=await (await caches.open(name)).keys();
        if(requests.some(r=>/^\/api\/(?:pay|life\/wallet)(?:\/|$)/.test(new URL(r.url).pathname))) return false;
      }
      return true;
    },build),true,'wallet data must not be cached');
  }
  const read=()=>page.evaluate(()=>{
    const {data,db}=YWVecMemApp;
    return {balance:db.getSetting('wallet_user',data.tuning.wallet.userStartBalance),
      ledger:db.get('SELECT count(*) AS n FROM pay_tx').n,
      transfers:db.get("SELECT count(*) AS n FROM wallet_tx WHERE kind='transfer'").n};
  });
  await page.evaluate(()=>WarmthOS.nav('Pay.html'));
  const frame=page.frameLocator('.wos-win.top.ready iframe[src*="Pay.html"]').last();
  const button=frame.locator('.py-acts [data-a="send"][data-v="tf"]');
  await button.waitFor({timeout:30000});
  const before=await read();
  await button.click();
  await frame.locator('.py-sheet [data-in="amt"]').fill('12');
  await frame.locator('.py-sheet [data-in="note"]').fill('測試取消');
  await frame.locator('.py-sheet [data-s="x"]').click();
  await frame.locator('.py-sheet').waitFor({state:'detached'});
  assert.deepEqual(await read(),before);
  await page.waitForFunction(async expected=>{
    const names=(await caches.keys()).filter(n=>n==='yw-shell-'+expected||n==='yw-pages-'+expected);
    return (await Promise.all(names.map(name=>caches.match('/os/Pay.html',{cacheName:name,ignoreVary:true})))).some(r=>r?.ok);
  },expected);
  await page.evaluate(()=>WarmthOS.home());
  await page.waitForFunction(()=>WarmthOS.current==='Home');
  return before;
}
async function checkChat(expected) {
  offline=true;
  await setConnection(false);
  try {
    await boot(expected);
    console.log('offline app opened',expected);
    const restored=await page.evaluate(()=>{
      const db=YWVecMemApp.db;
      return db.get('SELECT content FROM messages WHERE id=?','offline_msg')?.content;
    });
    assert.equal(restored,message);
    if(expected===build){
      const engines=['yw-agency.js','yw-human-sense.js','yw-nl.js','os/vecmem.js'];
      const cached=await auditCache(engines.map(name=>'/'+name));
      assert.deepEqual(cached.absent,[]);
      assert.deepEqual(cached.skipped,[]);
      const check=await page.evaluate(()=>{
        const turn=YWHumanSense.begin({actor:{id:'local',data:{}},input:'別問了。'});
        return [typeof YWAgency.plan, YWHumanSense.visible('（心想：私人內容）到家了。'),
          !!turn.agency,turn.line('所以你到底去哪裡？')];
      });
      assert.deepEqual(check.slice(0,3),['function','到家了。',true]);
      assert.doesNotMatch(check[3],/去哪|[?？]/);
      pass('離線升級後直接使用角色引擎，過濾未說出的心聲並尊重拒絕');
      const names=['yw-diag.js','yw-notice.js','yw-gift.js'];
      assert.deepEqual((await shell(build,names)).missing,[]);
      const audit=await auditCache(names.map(name=>'/'+name));
      assert.deepEqual(audit.absent,[]);
      assert.deepEqual(audit.skipped,[]);
      assert.equal(await page.evaluate(()=>typeof window.YWDiag?.snapshot==='function' &&
        typeof window.YWNotice?.list==='function' && typeof window.YWGift?.check==='function'),true);
      pass('換版立即離線可用同版本的診斷、公告與禮物程式');
      // The first edit, folder or switcher hint can be requested before any
      // background warm-up. Exercise the actual guide while disconnected.
      const guide=await auditCache(['/os/tutorial.json','/yowen-id.css']);
      assert.deepEqual(guide.absent,[],'first-use guide and sign-in stylesheet must ship with the launcher');
      assert.deepEqual(guide.skipped,[]);
      assert.equal(await page.evaluate(()=>window.YWTutorial?.ready),true);
      pass('換版後立即斷網，首次桌面提示與教學共用同版劇本');
    }
    if(expected===build && process.env.OFFLINE_DROP_TEST==='1'){
      const names=['yw-cohab-core.js','yw-cohab-api.js','yw-music-api.js','yw-cover-api.js'];
      const audit=await auditCache(names.map(name=>'/'+name));
      assert.deepEqual(audit.absent,[]);
      assert.deepEqual(audit.skipped,[]);
      // Only validation of an unknown ID and a local status query. A real
      // JSON 404 from the installed handlers differs from a router miss.
      const actions=await page.evaluate(async()=>{
        const local=async (path,opts)=>{
          const r=await fetch('/api/'+path,opts),value=await r.json();
          return [r.status,r.ok?typeof value.key:typeof value.error];
        };
        return Promise.all([
          local('cohab/__unavailable__'),local('sing/status'),
          local('characters/__unavailable__/cover-msg',{method:'POST',body:'{}'})
        ]);
      });
      assert.deepEqual(actions,[[404,'string'],[200,'boolean'],[404,'string']]);
      pass('換版後斷網，首次開啟同住、音樂與音訊訊息時可直接載入已驗證的服務');
    }
    if(expected===build && process.env.OFFLINE_PET==='1'){
      const names=['desktop.mjs','rig.js','look.js','props.js','anims.js','store.js'].map(x=>'/os/pet-'+x);
      const {absent}=await auditCache(['/os/pet.js',...names]);
      assert.deepEqual(absent,[]);
      await page.waitForFunction(()=>window.WarmthPet?.visible && WarmthPet.state[0]?.anim);
      report.petAfter=await page.evaluate(()=>PetStore.pet('fixture-pet').comp);
      assert.equal(report.petBefore,report.petAfter);
      console.log('✓ 桌寵程式離線版本相符，陪伴值保留');
    }
    if(expected===build && classicFiles.length){
      const loaded=await page.evaluate(async list=>Promise.all(list.map(async file=>{
        if(file==='yw-angel.js')return typeof window.YWAngel?.registerRoomTables==='function';
        if(file==='yw-angel-activity.mjs'){
          // Do not trigger a real social task to check an offline binary.
          return typeof (await import('/yw-angel-activity.mjs')).createActivity==='function';
        }
        if(file==='yw-angel-social.mjs'){
          const result=await fetch('/api/an/events');
          return result.status===200 && typeof window.YWAngel?.write==='function';
        }
        if(file==='yw-angel-room.js'){
          const result=await fetch('/api/an/rooms?kind=chat&limit=1');
          return result.status===200 && typeof window.YWAngelRoom?.list==='function';
        }
        const mod=await import(new URL(file,location.href).href);
        if(file==='os/douyin-player.mjs')return typeof mod.createPlayer==='function';
        if(file==='os/link-dialogue.mjs')return ['ywGuestScene','ywLinkNickname','ywLinkHistory','ywLinkTurn','ywLinkText']
          .every(key=>typeof mod[key]==='function');
        if(file==='os/models/anthropic.mjs')return typeof mod.Anthropic==='function';
        return typeof mod.create==='function' && typeof mod.inputs==='string';
      })),classicFiles);
      assert.deepEqual(classicFiles,entryFiles);
      assert.deepEqual(loaded,entryFiles.map(()=>true));
      // Resolve real local reads through the router, including a normal
      // missing-id response. No new release may depend on the origin here.
      const status=await page.evaluate(()=>Promise.all([
        'angel/me','angel/clubs','pets','world','home/absent/house'
      ].map(async path=>(await fetch('/api/'+path)).status)));
      assert.deepEqual(status,[200,200,200,200,404]);
      pass('升級後離線載入角色、生活、個人頁、ANGEL.NET 房間及模型連線元件');
      const sheets=await auditCache(['/index.app.css','/index.classic.css']);
      assert.deepEqual(sheets.absent,[]);
      assert.deepEqual(sheets.skipped,[]);
      assert.equal(await page.locator('link[href*="index.classic.css"]').count(),0);
      const style=page.waitForResponse(r=>new URL(r.url()).pathname==='/index.classic.css');
      assert.equal(await page.evaluate(()=>WarmthOS.openApp('#/me/diagnostics')),true);
      await page.locator('#root .topbar').filter({hasText:'連線診斷'}).first().waitFor();
      assert.ok((await style).fromServiceWorker());
      assert.equal(await page.evaluate(()=>!!document.querySelector('link[href*="index.classic.css"]')?.sheet),true);
      await page.evaluate(()=>history.back());
      await page.waitForFunction(()=>WarmthOS.visible&&!document.documentElement.classList.contains('wos-legacy'));
      pass('離線更新後桌面不預載舊版樣式，開啟連線診斷時從本版快取載入');
    }
    if (recoverPlan && expected===build) {
      const state=await page.evaluate(()=>{
        const {db}=YWVecMemApp;
        return {record:db.get("SELECT * FROM plans WHERE id='pl_offline_day'"),
          jobs:db.all("SELECT run_at FROM jobs WHERE type='plan' AND status='pending' AND json_extract(payload,'$.planId')='pl_offline_day'"),
          online:navigator.onLine};
      });
      assert.deepEqual(state,{record:brokenPlan,jobs:[],online:false});
      pass('重複計畫的時間留空，舊版無法啟動，升級後離線打開並保留每個欄位，沒有建立提醒');
    }
    if(expected===build&&process.env.OFFLINE_BOOT_RETRY==='1')await verifyBootRecovery();
    if (audio && expected===build) {
      report.audio=await audio.verify(page,auditCache,report.audioBefore);
      assert.deepEqual(report.audio.imported,report.audioBefore.imported);
      pass('本機匯入的測試音檔在離線換版後仍指派給聊天，音檔雜湊一致，快取網址無該音檔');
      pass('離線重開配樂設定仍維持關閉，可修改播放模式，已下載且未變更的公開資源沒有重新下載');
    }
    if (deviceApps && expected===build) {
      report.device=await deviceApps.verify(page,build,auditCache,disconnect);
      pass('換版後立即斷網，裝置設定可進入捷徑，主畫面能讀取先前的天氣，程式逐一符合新版');
    }
    if (agent && expected===build) {
      const before=loaded;
      const checkOrigin=()=>{if(disconnect)assert.equal(srv.listening,false,'workflow reached its origin')};
      checkOrigin();
      report.agent=await agent.verify(page,build,()=>{checkOrigin();return boot(build)},disconnect);
      checkOrigin();
      assert.equal(loaded,before,'agent approvals and draft recovery must not transfer any bytes');
      pass('Flow 舊草稿與未核准任務離線保留，重開不沿用檢視票據，逐次確認才產生一次結果');
      if(flowCalendar){
        const {prepareAngel}=await import('./angel-fixture.mjs');
        const {flowCalendar:backup,reopenCalendar}=await import('./flow-calendar.mjs');
        await prepareAngel(page);
        const result=await backup(page,{offline:true});
        await boot(build);
        await reopenCalendar(page,result);
        await boot(build);
        pass('換版斷網後只讀取核准的行程，冷啟動可下載相同備份。清除工作流紀錄保留原始待辦。');
      }
    }
    if (process.env.OFFLINE_HOME_BOARDS==='1' && expected===build) {
      const home=page.frames().find(f=>f.url().includes('/os/Home.dc.html'));
      const {absent}=await auditCache(['/os/home-boards.js','/os/home-boards.css','/os/art/bluu-192.webp']);
      assert.deepEqual(await home.evaluate(async()=>{
        const image=new Image();
        image.src=WarmthDesk.app('bluu').img;
        await image.decode();
        return [new URL(image.src).pathname,image.naturalWidth,image.naturalHeight];
      }),['/os/art/bluu-192.webp',192,192]);
      assert.deepEqual(absent,[]);
      await home.waitForFunction(()=>window.WOS?.instance()?.csHomeBoards()[0]?.id==='clock_board');
      // The stopped-origin fixture leaves WebKit's network interface online.
      if (disconnect) assert.equal(srv.listening,false);
      assert.equal(await home.evaluate(()=>navigator.onLine),disconnect);
      const n=await home.evaluate(()=>WOS.instance().state.L.pages.length+1);
      await home.getByRole('button',{name:'第 '+n+' 頁',exact:true}).click();
      await home.waitForFunction(()=>WOS.instance().csHomeBoard()?.id==='clock_board');
      await home.locator('.cspg .csi .cdtm').first().waitFor();
      await home.getByRole('button',{name:'第 1 頁',exact:true}).click();
      pass('新版啟用後立刻離線，舊版套用的畫板仍可從桌面開啟、顯示數字時鐘和返回');
    }
    if (widgets && expected===build) {
      // WebKit's origin is stopped completely while its network stack stays online.
      if (disconnect) assert.equal(srv.listening,false);
      report.widgets=await widgets.verify(page,build,report.originalWidgets,()=>boot(build),disconnect);
      pass('小組件換版後離線保存排列，關閉私人預覽後再重開，資料保留且預覽未恢復');
    }
    if (artworks && expected===build) {
      report.artworks=await artworks.verify(page,build,report.originalTheme,()=>boot(build));
      pass('舊版主題草稿離線換版，新增桌布畫板並套用，重開後原配色及畫板完整');
    }
    if (finder && expected===build) {
      if(disconnect)assert.equal(srv.listening,false);
      report.finder=await finder.verify(page,build,()=>boot(build));
      if(disconnect)assert.equal(srv.listening,false);
      pass('離線升級後能從搜尋開啟生命檔案、虛擬文件和私聊原文，改過的待辦重開仍在，不留查詢');
    }
    if (stage && expected===build) {
      report.stage=await stage.verify(page,build,report.originalActor,()=>boot(build));
      pass('舊版形象與小劇場更新後斷網，造型可還原，劇本和分支進度可重開');
    }
    if(academy&&expected===build){
      report.academy=await academy.verify(page,build,()=>boot(build));
      pass('學院換版後離線讀取已用的題庫、續答舊練習，新的測驗能保存到下一次開機');
    }
    if(developer&&expected===build){
      report.developer=await developer.verify(page,build,()=>boot(build));
      pass('工坊程式與舊設定在離線更新前後一致。新裝的 SDK 應用重新開機後仍需啟用');
    }
    if(groups&&expected===build){
      report.groups=await groups.verify(page,build,()=>boot(build));
      pass('角色群升級保留草稿與舊訊息，離線建群不會生成開場');
    }
    if(fm&&expected===build){
      report.fm=await fm.verify(page,build,()=>boot(build));
      pass('換版後離線聽原創電台、編輯草稿和儲存節目，重啟保留搭檔、收藏與舊節目，沒有自動記錄歌曲位置');
    }
    if(air&&expected===build){
      report.air=await air.verify(page,build,()=>boot(build));
      pass('群組電台更新後離線重開，未登入不能播出，快取不含節目資料');
    }
    if(trips&&expected===build){
      report.trips=await trips.verify(page,()=>boot(build));
      pass('離線換版保留原有照片，新增遊記後重開，原圖內容及連結一致');
    }
    if (table && expected===build) {
      report.table=await table.verify(page,build,report.originalModule,()=>boot(build));
      pass('跑團換版後斷網，從舊大廳開啟工坊、匯入模組、寫入虛擬檔案，重開後新舊資料完整');
    }
    if (workspace && expected===build) {
      report.workspace=await workspace.verify(page,build,()=>boot(build));
      pass('工作空間離線更新後重開，釘選待辦和隨手記可讀寫、停用分享仍生效');
      if(todoEditor){
        const {prepareAngel}=await import('./angel-fixture.mjs');
        const {verifyTasks}=await import('./todo-workspace.mjs');
        await prepareAngel(page);
        await verifyTasks(page,{offline:true});
        if(process.env.OFFLINE_CALENDAR==='1'){
          const {verifyCalendarFile}=await import('./calendar-file.mjs');
          await verifyCalendarFile(page,{offline:true});
          if(process.env.OFFLINE_AGENDA==='1'){
            const {verifyCalendarSearch}=await import('./calendar-browse.mjs');
            await verifyCalendarSearch(page,{offline:true});
            pass('斷網時跨日搜尋，勾選匯出、改期後在設定頁核對新日期');
          }
          pass('斷網時核對行程與待辦，匯出選取項目及備註，舊選取不可重用');
        }
        if(calendarImport)await calendarImport.offlineImport(page);
        await boot(build);
        if(calendarImport){
          await calendarImport.restoredImport(page);
          pass('斷網匯入勾選行程，關閉並重開後只保留一份私人待辦');
        }
        const tasks=await page.evaluate(async()=>{
          const response=await fetch('/api/todos');
          const list=(await response.json()).todos;
          return [list.some(t=>t.title==='留一份備用書單'&&t.revision&&!t.doneAt),
            list.some(t=>t.title==='挑三本詩集帶去讀書會'),navigator.onLine];
        });
        assert.deepEqual(tasks,[true,false,false]);
        pass('斷網時改期、另存衝突草稿與撤銷待辦回應，冷啟動後沒有恢復已刪除的內容');
      }
    }
    if (dayReview && expected===build){
      report.dayReview=await dayReview.verifyOffline(page,()=>boot(build),dayProfile);
      pass('斷網後由實際排程器產生兩筆跨日紀錄，冷啟動後保留原本的活動時段');
      await boot(build);
    }
    if (memoryReview && expected===build){
      const {prepareAngel}=await import('./angel-fixture.mjs');
      await prepareAngel(page);
      // WebKit can stay "online" while the local origin is down. Verify
      // the actual server is stopped and require zero bytes on both paths.
      if(disconnect)assert.equal(srv.listening,false);
      if(process.env.OFFLINE_MEMORY_COLD){
        await memoryReview.cold(page,disconnect);
        pass('首次斷網仍可核對原文，沒有下載過記憶館時保留原頁');
      }else{
        const receipt=await memoryReview.verifyCorrection(page,{offline:true,disconnect});
        await page.evaluate(()=>__yuwenLocal.flush());
        await boot(build);
        await prepareAngel(page);
        await memoryReview.reopened(page,receipt,disconnect);
        pass('離線核對同名角色的記憶，手動儲存更正後冷啟動，新舊事件只顯示正確的現行版本');
      }
      await boot(build);
    }
    if (weekApp && expected===build) await weeklyOffline();
    if (process.env.OFFLINE_FREE_TIME==='1' && expected===build) {
      const {prepareAngel}=await import('./angel-fixture.mjs');
      const {verifyAvailability}=await import('./angel-personal.mjs');
      assert.deepEqual(await page.evaluate(async build=>{
        const cache=await caches.open('yw-shell-'+build);
        return Promise.all(['os/agenda-availability.mjs','os/Angel.html','os/Link.html'].map(async path=>!!(await cache.match('/'+path))?.ok));
      },build),[true,true,false]);
      await prepareAngel(page);
      await verifyAvailability(page,()=>boot(build),{mode:'access'});
      assert(await page.evaluate(()=>!navigator.onLine));
      pass('社團共同空檔離線比對與取消授權，發起及改期後立即重開仍只有第二版');
    }
    if(phoneClocks) {
      const holding=expected===build && process.env.OFFLINE_PHONE_HOLD==='1';
      if(holding)assert.equal(await page.evaluate(async build=>
        !!(await (await caches.open('yw-shell-'+build)).match('/os/agenda-holds.mjs'))?.ok,build),true);
      const disconnected=disconnect?()=>assert.equal(srv.listening,false,'offline phone reached its origin'):null;
      await phoneClocks.verify(page,expected===build,disconnected);
      disconnected?.();
      if(holding){
        const records=()=>page.evaluate(()=>YWVecMemApp.db.all("SELECT * FROM todos WHERE id LIKE 'td_note_meet_%'"));
        const rows=await records();
        assert.equal(rows.length,1);
        await boot(build);
        assert.deepEqual(await records(),rows);
        pass('離線預留時間後冷啟動，私人待辦仍為同一筆');
      }
      if(expected===build)pass('離線更新後保留原行程與上鎖狀態，角色時差含 45 分鐘、前一天及再次開啟時關閉對照');
    }
    if(walletCheck && expected===build){
      if(disconnect)assert.equal(srv.listening,false);
      assert.deepEqual(await openWalletOffline(expected),walletBefore);
      if(disconnect)assert.equal(srv.listening,false);
      pass('換版立即離線能開啟角色生活錢包。四個公開資源同版，取消轉帳不改餘額，快取未存帳務回應');
    }
    if (roleApps && expected===build) {
      if(disconnect)assert.equal(srv.listening,false);
      report.roleApps=await roleApps.visit(page,build);
      if(disconnect)assert.equal(srv.listening,false);
      if(process.env.OFFLINE_OUTINGS==='1'){
        const {prepareAngel}=await import('./angel-fixture.mjs');
        const {verifyOutings}=await import('./angel-outings.mjs');
        await prepareAngel(page);
        await verifyOutings(page,base,()=>boot(build));
        assert(await page.evaluate(()=>!navigator.onLine));
        pass('斷網時從角色生命檔案回看原文，重開後仍能撤回社交足跡授權');
      }
      if(process.env.OFFLINE_VISITS==='1'){
        const {prepareAngel}=await import('./angel-fixture.mjs');
        const {verifyVisitLinks}=await import('./core-visit.mjs');
        await prepareAngel(page);
        await verifyVisitLinks(page);
        assert(await page.evaluate(()=>!navigator.onLine));
        pass('斷網重開後，從事件簿找到兩場同名活動各自的原文。保留待開草稿，沒有自動報到');
      }
      if(process.env.OFFLINE_REUNION==='1'){
        const {prepareAngel}=await import('./angel-fixture.mjs');
        const {verifyReunion}=await import('./angel-reunion.mjs');
        await prepareAngel(page);
        await verifyReunion(page,base,()=>boot(build));
        assert(await page.evaluate(()=>!navigator.onLine));
        pass('斷網時按實際到場找下一場。撤回和送出均經本機確認，重開後保留兩場及關聯');
      }
      pass('斷網重開角色生命檔案、角色手機、夢境、時鐘與 ANGEL.NET 分享設定，鬧鐘設定保持且程式檔案逐一符合新版');
    }
    if (expected===build) {
      // The subscription and guest listeners load together. Check execution
      // as well as bytes before the reconnect / idle preloader can help.
      const guestScripts=['yowen-supabase.js','os/link-api.js','os/link-guests.js'];
      const expectedGuests=await Promise.all(guestScripts.map(async path=>
        createHash('sha256').update(await readFile(resolve(root,path))).digest('hex')));
      const cached=await page.evaluate(async({build,files})=>{
        const cache=await caches.open('yw-shell-'+build);
        if (!window.YowenSupabaseAuth?.create || !window.WarmthLink?.bindInbox || !window.WarmthGuests?.sync) return [];
        return Promise.all(files.map(async path=>{
          const response=await cache.match('/'+path);
          if (!response?.ok) return '';
          const digest=await crypto.subtle.digest('SHA-256',await response.arrayBuffer());
          return [...new Uint8Array(digest)].map(b=>b.toString(16).padStart(2,'0')).join('');
        }));
      },{build,files:guestScripts});
      assert.deepEqual(cached,expectedGuests);
      if(roomScripts.length)assert.equal(await page.evaluate(()=>typeof window.WarmthGuests.watchDraft),'function');
      report.guestScripts=Object.fromEntries(guestScripts.map((path,i)=>[path,cached[i]]));
      pass('離線啟動已載入即時訂閱、聯機與群聊角色程式，三個快取檔案內容均符合新版');
      assert.equal(await page.evaluate(async()=>{
        if (!window.WarmthChatHUD?.status || !window.WarmthExtras?.prefs || !window.WarmthToolbox?.open) return false;
        await WarmthToolbox.open();
        const tools=!!document.querySelector('#yw-toolbox[open] .tx-grid button');
        WarmthToolbox.close();
        await WarmthChatHUD.settings();
        const hud=!!document.querySelector('#yw-hud-settings[open] [data-sync]');
        WarmthChatHUDView.close();
        return tools && hud && ['chat-hud','chat-tools'].every(name=>
          document.querySelector('link[href$="/'+name+'.css"]')?.sheet);
      }),true);
      pass('更新後立即斷網，對話浮窗和擴充工具模組、樣式均可用');
    }
    if (audioChat && expected===build) {
      await audioChat.check(page,message,true);
      pass("換版斷網，邊聽邊聊重開、舊訊息可讀、草稿保留且沒有自動傳送");
    }
    if (imeCheck && expected===build) {
      const audit=await auditCache(['/os/ime/ime.js','/os/ime/zh.js']);
      assert.deepEqual(audit.absent,[]);
      assert.deepEqual(audit.skipped,[]);
      const before=loaded;
      await checkLocalKeyboard();
      assert.equal(loaded,before);
      pass('離線更新後可用舊詞庫和新版鍵盤輸入拼音與注音，不必重抓詞庫');
    }
    if (firstChat && expected===build) {
      await firstChat.verify(page,disconnect);
      pass('新手教學在換版後斷網可接續，角色、正式聊天與餘額不變');
    }
    if(startup && expected===build)await startup.voiceAfterUpgrade(page,auditCache);
    const chat=await openOfflineChat();
    if(storyView && expected===build)await storyView.after(page,chat,auditCache);
    if(layouts){
      await layouts.verify(chat,expected===build);
      if(expected===build)pass('八套聊天排版可直接切換，保留原本選擇與已用底圖，未載入其他底圖');
    }
    if(startup && expected===build){
      const recentFiles=await auditCache(['/warmth-os.css','/os/app-switcher.js','/os/app-switcher.css']);
      assert.deepEqual(recentFiles.absent,[]);
      assert.deepEqual(recentFiles.skipped,[]);
      await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
      assert.equal(await page.evaluate(()=>WarmthOS.switcher()),true,'switcher opens offline');
      const dialog=page.locator('dialog.wos-sw');
      await dialog.locator('[data-page=Main] .wos-sw-guard').waitFor();
      assert.equal(await dialog.evaluate(d=>getComputedStyle(d).zIndex),'9000');
      await page.keyboard.press('Escape');
      await dialog.waitFor({state:'detached'});
      assert.equal(await page.locator('.wos-win.top[data-page=Main]').evaluate(el=>el.inert),false);
      pass('更新後立即斷網，多工的腳本和樣式都為同一版本，關閉後能回到聊天');
      report.startup=await startup.verify(chat,startupFiles,auditCache,disconnect);
      pass('立即離線後朗讀程式可用，未變更時無需再下載');
      pass('離線開啟角色資料卡程式，逐檔核對啟動資源，未沿用已變更的檔案');
    }
    if(chatApps){
      if(disconnect)assert.equal(srv.listening,false,'chat cannot reach the origin');
      const loadedApps=await chatApps.inspect(chat,expected===old,disconnect);
      if(expected===old)report.chatPrevious=loadedApps;
      else {
        report.chatActive=loadedApps;
        report.chatFiles=await chatApps.verifyFiles(page,build);
        pass('換版立即斷網，九個聊天擴充都掛載，捲動與封檔腳本符合新版，題庫依使用狀態保留');
      }
    }
    const input=chat.locator('#draft');
    assert.equal(await input.count(),1);
    if (release===old) {
      await input.fill(draft);
      await chat.waitForFunction(text=>{
        const key='yw.tabDraft.'+JSON.stringify([WOS.draftOwner(),'direct','offline_room']);
        return sessionStorage.getItem(key)===text && WOS.instance().state.draft===text;
      },draft);
    } else {
      try {
        await chat.waitForFunction(text=>document.querySelector('#draft')?.value===text && WOS.instance().state.draft===text,draft);
      } catch (error) {
        // Separate a lost tab/session from a missed render without logging
        // the account, draft or message text.
        console.log('Draft restore',await chat.evaluate(text=>{
          const key='yw.tabDraft.'+JSON.stringify([WOS.draftOwner(),'direct','offline_room']);
          const stored=sessionStorage.getItem(key);
          return {absent:stored===null,tab:stored===text,model:WOS.instance()?.state?.draft===text,
            input:document.querySelector('#draft')?.value===text,current:window.top.YWIdn?.isCurrent?.()};
        },draft).catch(()=>({detached:true})));
        throw error;
      }
    }
    if (firstChat && expected===build) {
      const stable=await chat.evaluate(async text=>{
        const i=WOS.instance(), k='yw.tabDraft.'+JSON.stringify([WOS.draftOwner(),'direct','offline_room']);
        // A repeated shortcut is not an edit. Check the rendered text and
        // the actual per-tab value after the next render, still offline.
        i.openChat(i.state.who);
        await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve())));
        return [i.state.draft===text,document.querySelector('#draft')?.value===text,sessionStorage.getItem(k)===text];
      },draft);
      assert.deepEqual(stable,[true,true,true]);
    }
    if (process.env.OFFLINE_SHOT && expected===build) await page.screenshot({path:process.env.OFFLINE_SHOT,animations:'disabled'});
    if (process.env.OFFLINE_SEND==='1' && expected===build) await sendWhileOffline(chat);
    if (checkNotes && expected===build) await verifyNotes();
    if (process.env.OFFLINE_LIBRARY==='1' && expected===build) {
      const {verify}=await import('./offline-history-messages.mjs');
      report.library=await verify(page,()=>boot(build),false,true);
      pass('斷網比對已在本機的兩份世界書。重開後保留啟用中的詞條，舊文僅另存一份');
      await openOfflineChat();
    }
    if (process.env.OFFLINE_MANUAL_MEMORY==='1' && expected===build) {
      const {verify}=await import('./offline-history-messages.mjs');
      report.manualMemory=await verify(page,()=>boot(build),true);
      pass('斷網核對手寫記憶的前後版本與舊版鎖定設定。冷啟動後保留更正與一份舊文副本');
      await openOfflineChat();
    }
    if (process.env.OFFLINE_LETTERS==='1' && expected===build) {
      const {verify}=await import('./offline-history-messages.mjs');
      report.letters=await verify(page,()=>boot(build));
      pass('斷網比對本機測試存檔，取回自己寫的舊文，重開時原訊息與文字檔分開保存');
      await openOfflineChat();
    }
    if (process.env.OFFLINE_ITEMS==='1' && expected===build) {
      const {verify}=await import('./offline-history-items.mjs');
      report.items=await verify(page,()=>boot(build));
      pass('斷網核對本機測試存檔，文字檔與待辦副本重開仍在，原件及到期時間不變');
      await openOfflineChat();
    }
    if (applications) {
      if(disconnect)assert.equal(srv.listening,false,'offline apps cannot reach the origin');
      const result=await applications.checkApps(page,expected,expected===build,disconnect);
      if(disconnect)assert.equal(srv.listening,false,'offline apps did not reconnect');
      (report.applications??=[]).push({expected,...result});
      if(expected===build){
        pass('換版即刻斷網，從主畫面開啟設定、世界書與相簿，私密照片保持上鎖，'+result.filesVerified+' 個程式檔內容相符');
        report.privacy=await applications.revokeOffline(page,()=>boot(build),disconnect);
        if(disconnect)assert.equal(srv.listening,false,'offline privacy changes survived a cold restart');
        pass('從設定離線停用主動聯絡與感知、全部暫停裝置權限，斷網重開後仍生效');
      }
      await openOfflineChat();
    }
    if (expected===build && process.env.OFFLINE_WARM==='1') {
      // Let the real 15-second idle timer run while disconnected. Merely
      // waiting for the extensions after an immediate reconnect would be a
      // false positive even without an online listener.
      await page.waitForFunction(()=>{
        const nav=performance.getEntriesByType('navigation')[0];
        return !navigator.onLine && nav?.loadEventEnd>0 && performance.now()-nav.loadEventEnd>=16000;
      },null,{timeout:45000});
      assert.deepEqual(await page.evaluate(()=>window.warmEvents),[]);
      if(process.env.OFFLINE_AUDIT==='1'){
        const paths=[...missing].sort();
        report.audit={paths,before:await auditCache(paths)};
      }
      pass('啟動後離線超過 16 秒，頁面沒有請求背景預載');
    }
    // Count every payload until this point, including any accidental
    // transfer between activation and the first offline navigation. The
    // browser can start an online prefetch before setOffline(false) resolves.
    if(expected===build){
      report.offlineBytes=loaded;
      assert.equal(loaded,0,'離線啟動不應依賴網路');
      pass('恢復連線前核對離線階段的傳輸量為零');
    }
  } finally {
    offline=false;
    await setConnection(true);
  }
}
async function warmCache(name,files,request=true){
  await page.evaluate(async({name,files,request})=>{
    if(request)(await navigator.serviceWorker.ready).active.postMessage({type:'yw-warm'});
    const c=await caches.open('yw-shell-'+name);
    const end=performance.now()+45000;
    while(true){
      const paths=new Set((await c.keys()).map(r=>new URL(r.url).pathname.slice(1)));
      const missing=files.filter(p=>!paths.has(p));
      if(!missing.length)break;
      if(performance.now()>end)throw Error('Missing cached files: '+missing.join(','));
      await new Promise(resolve=>setTimeout(resolve,120));
    }
  },{name,request,files:[...files,'os/market-settle.js','os/Creator.html','os/badge.js']});
}
// A failed browser request and a missing file are different events. Look in
// this build's own caches and compare public static bodies with the checkout.
// Keep navigation parameters and user data out of the report.
async function auditCache(paths){
  const files=paths.filter(p=>p==='/os/tutorial.json' || /^\/[a-zA-Z0-9_.\/-]+\.(?:m?js|html|css|woff2?|png|webp|svg)$/.test(p) &&
    !p.includes('..') && !p.includes('//') && p!=='/sw.js');
  const hashes=await page.evaluate(async({build,files})=>{
    const names=(await caches.keys()).filter(k=>k==='yw-shell-'+build||k==='yw-pages-'+build);
    const stores=await Promise.all(names.map(name=>caches.open(name)));
    const result={};
    for(const path of files){
      for(const store of stores){
        const res=await store.match(path,{ignoreVary:true});
        if(!res?.ok)continue;
        const digest=await crypto.subtle.digest('SHA-256',await res.arrayBuffer());
        result[path]=[...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
        break;
      }
    }
    return result;
  },{build,files});
  for(const [path,hash] of Object.entries(hashes)){
    const body=await readFile(resolve(root,path.slice(1)));
    assert.equal(hash,createHash('sha256').update(body).digest('hex'),'cached bytes '+path);
  }
  return {hashes,absent:files.filter(f=>!hashes[f]),skipped:paths.filter(p=>!files.includes(p))};
}
async function checkPreloadAfterReconnection(){
  // Same-checkout upgrades start with these scripts in the old cache.
  // Reconnection must not be required to get them back.
  const extensions=['call','voice','more','forms','real','topics','whisper','tidy'].map(s=>'os/chat-'+s+'.js');
  const select=async()=>extensions.length-(await shell(build,extensions)).missing.length;
  const before=await select();
  if(chatApps||previous===root)assert.equal(before,extensions.length,'the old chat extensions are available before warming');
  // On a constrained runner (e.g. a single CPU), balanced mode deliberately
  // suppresses background traffic. Confirm that before changing modes in
  // this disposable profile. Still require exactly one real worker warm-up,
  // without a page reload or posting a preload message from the harness.
  await page.waitForFunction(()=>navigator.onLine);
  const constrained=await page.evaluate(()=>window.WarmthFluid?.policy?.adaptive &&
    !WarmthFluid.policy.preload && WarmthFluid.config.mode==='balanced' && WarmthFluid.config.preload);
  if(constrained){
    await page.waitForTimeout(1600);
    const state=await page.evaluate(()=>{
      const silent=window.warmEvents.length===0;
      const saved=WarmthFluid.save(WarmthFluid.preset('fast'));
      return {silent,saved,allowed:WarmthFluid.policy.preload};
    });
    assert.deepEqual(state,{silent:true,saved:true,allowed:true});
    pass('低資源模式下重連仍暫停額外下載，恢復預載須經設定切換');
  }
  await page.waitForFunction(()=>navigator.onLine && window.warmEvents.length>0,null,{timeout:35000});
  await warmCache(build,[...extensions,...(startupFiles?.paths||[])],false);
  if(startup)report.startupReconnected=await startup.reconnected(startupFiles,auditCache);
  report.warmEvents=await page.evaluate(()=>window.warmEvents);
  assert.deepEqual(report.warmEvents,[{online:true}]);
  const after=await select();
  assert.equal(after,extensions.length);
  const expected=await Promise.all(extensions.map(async path=>
    createHash('sha256').update(await readFile(resolve(root,path))).digest('hex')));
  const count=(await shell(build)).files;
  if(report.sent){
    const frame=page.frames().find(f=>f.url().includes('/Main.dc.html'));
    await frame.waitForFunction(()=>navigator.onLine);
    report.sent.reconnected=await localSendState(frame);
    assert.deepEqual(report.sent.reconnected,report.sent.before);
    pass('恢復連線並預載後仍等手動確認，對話保留原訊息與新送出的一則');
  }
  await page.goto(base+'/check.html');
  log('preload');
  offline=true;
  await context.setOffline(true);
  try{
    const received=await page.evaluate(files=>Promise.all(files.map(async path=>{
      const r=await fetch('/'+path,{cache:'no-store'});
      if(!r.ok)throw Error('Offline extension response '+r.status);
      const digest=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());
      return [...new Uint8Array(digest)].map(n=>n.toString(16).padStart(2,'0')).join('');
    })),extensions);
    assert.deepEqual(received,expected);
    if(report.audit){
      const {paths,before}=report.audit;
      const after=report.audit.after=await auditCache(paths);
      report.audit.recovered=before.absent.filter(path=>after.hashes[path]);
      for(const [path,hash] of Object.entries(before.hashes))assert.equal(after.hashes[path],hash,path);
      console.log('Offline audit',JSON.stringify({paths:paths.length,recovered:report.audit.recovered.length,
        alreadyCached:Object.keys(before.hashes).length,unavailable:after.absent,skipped:after.skipped}));
      pass('離線失敗請求逐一核對換版快取與重連後的檔案內容');
    }
    assert.equal(loaded,0);
  }finally{offline=false;await context.setOffline(false);}
  report.more={before,after,matching:expected.length,cacheEntries:count};
  console.log('Optional extensions',JSON.stringify(report.more));
  pass('重連後自動預載一次，再斷網讀取八個聊天擴充檔並比對 SHA-256');
}
// Chromium may start a soft update during the previous navigation. An identical
// second update() can resolve without a new updatefound event. Observe a worker
// already in flight, and require actual controller + versioned cache evidence
// before accepting an update which finished before we could subscribe.
async function update() {
  assert.equal(attempt,null);
  const defer=process.env.OFFLINE_COALESCE==='1'&&drop==='index.app.js';
  attempt={file:drop,hits:0,offers:0,defer,deferred:false};
  try {
    let state=await observeUpdate();
    // A navigation may already have requested the OLD worker. A merged
    // update() then resolves without an install. Only re-issue a request if
    // the server has not yet offered this build or hit the missing asset.
    if(state==='unchanged'){
      assert.equal(attempt.offers,0,'an offered update needs a worker state');
      assert.equal(attempt.hits,0,'do not repeat a failed install');
      assert.deepEqual((await shell(old)).missing,[]);
      state=await observeUpdate();
      assert.notEqual(state,'unchanged','worker still did not request a candidate');
      if(defer){
        assert(attempt.deferred&&attempt.offers&&attempt.hits);
        pass('瀏覽器合併舊版檢查後，重新取得更新並驗證真實缺檔');
      }
    }else if(defer)assert.fail('expected a coalesced update in this fixture');
    if(attempt.file)assert.ok(attempt.hits>0,'expected interrupted request for '+attempt.file);
    return state;
  } finally { attempt=null; }
}
async function observeUpdate() {
  return page.evaluate(async({build,old})=>{
    const registration=await navigator.serviceWorker.getRegistration();
    if(!registration)throw Error('Missing service worker registration');
    const workers=new Set(), container=navigator.serviceWorker;
    return new Promise((resolve,reject)=>{
      let done=false,settle;
      const timer=setTimeout(()=>finish(null,Error('worker update took too long: '+
        [registration.installing?.state,registration.waiting?.state,registration.active?.state].join('/')+
        ' watched='+workers.size)),45000);
      function finish(state,error) {
        if(done)return;
        done=true;
        clearTimeout(timer);clearTimeout(settle);
        registration.removeEventListener('updatefound',observe);
        container.removeEventListener('controllerchange',inspect);
        for(const sw of workers)sw.removeEventListener('statechange',changed);
        if(error)reject(error);
        else resolve(state);
      }
      function changed({target}) {
        if(target.state==='activated'||target.state==='redundant')finish(target.state);
      }
      function observe(){
        const sw=registration.installing || registration.waiting ||
          (registration.active?.state==='activating' && registration.active);
        if(sw&&!workers.has(sw)){
          workers.add(sw);
          sw.addEventListener('statechange',changed);
          changed({target:sw});
        }
        return !!sw;
      }
      async function inspect(){
        if(done || observe())return;
        const active=registration.active;
        if(!active||active.state!=='activated'||container.controller!==active)return;
        try {
          const current='yw-shell-'+build,names=await caches.keys();
          if(names.includes('yw-shell-'+old)||!names.includes(current))return;
          const response=await caches.match('/index.html',{cacheName:current});
          if(response?.ok && (await response.text()).includes('name="yw-build" content="'+build+'"') &&
              container.controller===active && registration.active===active && !observe()) finish('activated');
        } catch(error){finish(null,error);}
      }
      registration.addEventListener('updatefound',observe);
      container.addEventListener('controllerchange',inspect);
      const prior=registration.active;
      if(!observe())registration.update().then(async()=>{
        await inspect();
        if(done||workers.size||!prior)return;
        // Allow queued updatefound/statechange events to run first. This
        // branch cannot satisfy an interrupted or successful install check.
        settle=setTimeout(()=>{
          if(!done&&!workers.size&&!observe()&&registration.active===prior&&prior.state==='activated')
            finish('unchanged');
        },250);
      },error=>finish(null,error));
    });
  },{build,old});
}
try {
  await page.addInitScript(()=>{
    if(window!==top)return;
    window.warmEvents=[];
    const send=ServiceWorker.prototype.postMessage;
    ServiceWorker.prototype.postMessage=function(data,...rest){
      if(data?.type==='yw-warm')window.warmEvents.push({online:navigator.onLine});
      return send.call(this,data,...rest);
    };
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.guide.offer.v1','warmth.beta.welcome.v1'])localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_offline',nick:'離線測試',login:'offline'}));
  });
  await page.goto(base+'/check.html');
  if(deviceApps)await deviceApps.profile(page);
  await page.evaluate(async()=>{
    await navigator.serviceWorker.register('sw.js');
    await navigator.serviceWorker.ready;
  });
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  if(audioChat)await audioChat.seed(page);
  await boot(old);
  await page.evaluate(async text=>{
    const {db}=YWVecMemApp,at=Date.now()-60000;
    db.tx(()=>{
      db.setSetting('yw:initMode','none');
      db.setSetting('angel:sim',false);
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        'offline_char','小禾',JSON.stringify({proactiveOff:true}),at,at);
      db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
        'offline_room','["offline_char"]',at,at,at);
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text',?,?)",
        'offline_msg','offline_room','offline_char',text,at);
    });
    await __yuwenLocal.flush();
  },message);
  if(process.env.OFFLINE_PICKER==='1'&&previous!==root){
    // v1.5.72 only cached its shared renderer after a first online visit.
    // Prime via real imports on older builds. Same-build runs use a cold cache.
    await page.evaluate(async()=>{
      await import('/yw-cloud-choice.mjs');
      await import('/yw-cloud-merge.mjs');
    });
  }
  if (audioChat) await audioChat.check(page,message,false);
  if (imeCheck) {
    await checkLocalKeyboard();
    await page.waitForFunction(async()=>{
      const keys=await (await caches.open(WarmthIME.CACHE)).keys();
      return ['zh','zh-bi'].every(key=>keys.some(r=>new URL(r.url).pathname==='/os/ime/data/'+key+'.bin'));
    });
  }
  if (firstChat) await firstChat.prepare(page);
  if(direct)await visitLink();
  if(layouts)await layouts.prepare(page);
  await warmCache(old,[...complete,...(imeCheck?['os/ime/zh.js']:[]),...previousDirect,...(layouts?.required||[]),...(chatApps?.ensure||[]),...(startupFiles?.regular||[])]);
  if (pages.length) {
    // Fetch through the actual old controller. These documents may be in
    // either the prior installation's shell or its visited-pages cache.
    const seen=await page.evaluate(async ({old,pages})=>{
      const done=[];
      for(const path of pages){
        const res=await fetch('/'+path);
        if(!res.ok) throw Error('Page missing '+path);
        await res.arrayBuffer();
      }
      const end=performance.now()+7000;
      while (performance.now()<end && done.length<pages.length) {
        const stores=(await caches.keys()).filter(n=>n==='yw-shell-'+old||n==='yw-pages-'+old);
        for (const path of pages) if(!done.includes(path)) {
          for(const cacheName of stores) if(await caches.match('/'+path,{cacheName,ignoreVary:true})){
            done.push(path);break;
          }
        }
        if(done.length<pages.length)await new Promise(ok=>setTimeout(ok,60));
      }
      return done;
    },{old,pages});
    assert.deepEqual(seen.sort(),[...pages].sort());
  }
  if(process.env.OFFLINE_PET==='1'){
    await page.evaluate(()=>{
      const id='fixture-pet';
      const pet={id,sp:'mimi',form:'mimi01',name:'測試兔',comp:21,seen:Date.now(),born:Date.now(),desk:true,pers:'chill'};
      localStorage.setItem('warmth.pet2',JSON.stringify({v:2,pets:[pet],active:id,hatched:1}));
      localStorage.setItem('warmth.pet2.cfg',JSON.stringify({sz2:1,avoidBtn:false,avoidKb:false,move:'stay',reduced:true}));
      WarmthPet.reload();
    });
    await page.waitForFunction(()=>WarmthPet.visible && WarmthPet.state[0]?.id==='fixture-pet');
    report.petBefore=await page.evaluate(()=>PetStore.pet('fixture-pet').comp);
  }
  if(startup)report.startupBefore=await startup.prepare(page,openOfflineChat,old,startupFiles);
  if (chatApps) report.chatBefore=await chatApps.prepare(page,old);
  if (audio) report.audioBefore=await audio.prepare(page,old);
  if (deviceApps) report.deviceBefore=await deviceApps.prepare(page,old);
  if (agent) report.originalAgent=await agent.prepare(page,old);
  if (process.env.OFFLINE_HOME_BOARDS==='1') {
    const home=page.frames().find(f=>f.url().includes('/os/Home.dc.html'));
    await home.evaluate(()=>{
      localStorage.setItem('warmth.cs',JSON.stringify({v:1,home:['clock_board'],boards:[{
        id:'clock_board',name:'離線畫板',
        items:[{id:'offline_clock',type:'clock_digital',layout:{x:18,y:120,width:170,height:170}}]
      }]}));
    });
  }
  if (widgets) report.originalWidgets=await widgets.prepare(page,old);
  if (artworks) report.originalTheme=await artworks.prepare(page,old);
  if (stage) report.originalActor=await stage.prepare(page,old);
  if (trips) await trips.prepare(page);
  // Check TABLE's cold cache before visiting PLAY, which legitimately
  // fetches their shared clock and refresh queue (os/shared/live.mjs).
  if (table) report.originalModule=await table.prepare(page,old);
  if (academy) await academy.prepare(page,old);
  if (developer) await developer.prepare(page,old);
  if (groups) await groups.prepare(page,old);
  if (fm) await fm.prepare(page,old);
  if (air) await air.prepare(page,old);
  if (workspace) report.workspaceBefore=await workspace.prepare(page,old);
  // Finder explicitly visits Workspace. Keep its cold-cache assertion first.
  if (finder) await finder.prepare(page);
  if (weekApp) {
    await page.evaluate(async()=>{
      const {db}=YWVecMemApp,at=Date.now()-60000;
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        'offline_week','初夏',JSON.stringify({proactiveOff:true,growth:{enabled:false}}),at,at);
      await __yuwenLocal.flush();
    });
    await openWeekly();
    await page.waitForFunction(async()=>(await caches.match('/os/Schedule.html'))?.ok,{},{timeout:15000});
    await boot(old);
  }
  // Like other optional apps, the hall travels with its previously
  // visited entry point. A fresh installation can still review text.
  if(dayProfile){
    await dayReview.frame(page,'LifeFile',true);
    await page.waitForFunction(async()=>(await caches.match('/os/LifeFile.html'))?.ok);
    await boot(old);
  }
  if(storyView){
    await storyView.before(page,openOfflineChat);
    await boot(old);
  }
  if(memoryReview && !process.env.OFFLINE_MEMORY_COLD){
    await memoryReview.frameFor(page,'Memory',true);
    await page.waitForFunction(async()=>(await caches.match('/os/Memory.html'))?.ok);
    await boot(old);
  }
  if (process.env.OFFLINE_FREE_TIME==='1') {
    await page.evaluate(()=>WarmthOS.nav('Angel.html',{}));
    const social=page.frameLocator('iframe[src*="Angel.html"]').last();
    await social.getByRole('button',{name:'ANGEL.NET 設定',exact:true}).first().waitFor();
    await page.waitForFunction(async()=>(await caches.match('/os/Angel.html'))?.ok);
    // A previously opened virtual club must work without visiting a
    // separate human chat room or downloading its optional client.
    assert.equal(await page.evaluate(async()=>!!await caches.match('/os/Link.html')),false);
    await boot(old);
  }
  if(phoneClocks)await phoneClocks.prepare(page);
  if (walletCheck) walletBefore=await openWalletOffline(old);
  if (roleApps) report.roleBefore=await roleApps.visit(page);
  if (checkNotes) await prepareNotes();
  if (applications) await applications.prepareApps(page,old);
  if(groups && previous===root){
    // Simulate a first visit followed by closing the app and reconnecting.
    // No fixture cache injection or update is allowed before this check.
    offline=true;
    await setConnection(false);
    let reconnected;
    try{
      const before=loaded;
      await boot(old);
      reconnected=await groups.firstMap(page);
      assert.equal(loaded,before,'星圖應可離線打開');
    }finally{
      offline=false;
      await setConnection(true);
    }
    await page.waitForFunction(()=>navigator.onLine);
    // A socket failure has no browser transition. Exercise the shell's
    // existing reconnection signal after the server is reachable again.
    if(disconnect)await page.evaluate(()=>navigator.serviceWorker.controller.postMessage({type:'yw-online'}));
    await reconnected();
  }
  // Main can have a different island skin from Home or Shortcuts. Let
  // the old version open this same conversation online before recording
  // the complete cache for each multi-file interruption test. Otherwise
  // its first idle stylesheet can finish when the connection returns.
  // The gallery check compares the whole original cache too. A late
  // Main skin (e.g. warmth.css after abyss.css) is a legitimate old read.
  // FM also reopens Main offline. Its first online visit is to Angel,
  // which can use the Home skin instead of Main's selection.
  if (audio || deviceApps || applications) await openOfflineChat();
  // Reconnects during rollback can complete an idle skin request from
  // Home, Flow or Main. Take the baseline only after the previous app
  // has loaded each selected skin using its normal stylesheet loader.
  if (disconnect || fm || audio || deviceApps || applications || chatApps || workspace || agent || ['voice','inbox'].includes(report.startupBefore?.mode)) {
    const selected=await page.evaluate(async pages=>{
      const skins=window.WarmthIslandSkins;
      if(!skins)return [];
      const ids=[...new Set(pages.map(name=>skins.current(name).id).filter(Boolean))];
      for(const id of ids)if(!await skins.load(id))throw Error('Previous skin unavailable: '+id);
      return ids;
    },agent?['Home','Flow','Main']:disconnect?['Home','Main']:['Main']);
    for(const id of selected)await page.waitForFunction(async({cacheName,id})=>{
      const hit=await caches.match('/os/island-skins/'+id+'.css',{cacheName});
      return !!hit?.ok && window.WarmthIslandSkins.ready(id);
    },{cacheName:'yw-shell-'+old,id},{timeout:20000});
  }
  const galleryPaths=()=>page.evaluate(async old=>{
    const cache=await caches.open('yw-shell-'+old)
    return (await cache.keys()).map(request=>new URL(request.url).pathname).sort()
  },old)
  const previousGallery=(applications||fm||workspace||agent||report.startupBefore?.mode==='voice')&&await galleryPaths()
  report.original=await shell(old);
  assert.deepEqual(report.original.missing,[]);
  log('baseline');
  await checkChat(old);
  pass('舊版已預載，斷網後能讀取本機對話');
  await page.goto(base+'/check.html');
  release=build;
  drop='index.app.js';
  // Simulate a browser closed during a previous installation. Finding a
  // partially populated cache for this version must not skip validation.
  await page.evaluate(async build=>{
    const abandoned=await caches.open('yw-shell-abandoned');
    await abandoned.put('/index.app.js',new Response('other incomplete release'));
    const partial=await caches.open('yw-shell-'+build);
    await partial.put('/index.app.js',new Response('incomplete'));
  },build);
  const failed=await update();
  report.failed={state:failed,previous:await shell(old)};
  log('interrupted');
  assert.equal(failed,'redundant','必要資源 503 時不能啟用不完整的新版本');
  assert.deepEqual(report.failed.previous.missing,[]);
  assert.equal((await shell(build)).files,0,'清除未完成的暫存版本');
  await checkChat(old);
  pass('更新期間主程式 503，保留可離線開啟的舊版');
  if(process.env.OFFLINE_HUMANSENSE==='1'){
    await page.goto(base+'/check.html');
    for(const file of ['yw-agency.js','yw-human-sense.js']){
      drop=file;
      assert.equal(await update(),'redundant',file+' missing must preserve the previous release');
      assert.equal((await shell(build)).files,0);
      assert.deepEqual((await shell(old)).missing,[]);
    }
    await checkChat(old);
    pass('任一對話引擎下載失敗皆保留舊站和本機對話');
  }
  if(report.startupBefore?.mode==='stale'){
    // The old stylesheet works with the old desktop, but its bytes cannot
    // satisfy this release. Fail the replacement before the successful retry.
    await page.goto(base+'/check.html');
    drop='yowen-id.css';
    assert.equal(await update(),'redundant','missing sign-in stylesheet');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old,[drop])).missing,[]);
    await checkChat(old);
    pass('登入樣式無法更新時，舊版桌面與聊天仍可離線開啟');
  }
  if(classicFiles.length && !(await readFile(resolve(previous,'sw.js'),'utf8')).includes('"yw-role-routes.mjs"')){
    await page.goto(base+'/check.html');
    drop='yw-role-routes.mjs';
    assert.ok(classicFiles.includes(drop));
    assert.equal(await update(),'redundant','missing role services must not replace an offline release');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('更新時角色生活與信件下載中斷，仍能使用原本的程式和聊天');
  }
  if(classicFiles.length && !(await readFile(resolve(previous,'sw.js'),'utf8')).includes('"yw-editor-routes.mjs"')){
    await page.goto(base+'/check.html');
    drop='yw-editor-routes.mjs';
    assert.ok(classicFiles.includes(drop));
    assert.equal(await update(),'redundant','missing editor services must not replace an offline release');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('更新時編輯工具下載中斷，仍能使用原本的程式和聊天');
  }
  for (const entry of angelServices) {
    if ((await readFile(resolve(previous,'sw.js'),'utf8')).includes(JSON.stringify(entry))) continue;
    await page.goto(base+'/check.html');
    drop=entry[0];
    assert.ok(classicFiles.includes(drop));
    assert.equal(await update(),'redundant','missing '+drop+' must not replace an offline release');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('更新時 ANGEL.NET 服務下載中斷，仍能使用原本的程式和聊天 '+drop);
  }
  if(stickerPin && !(await readFile(resolve(previous,'sw.js'),'utf8')).includes(JSON.stringify(stickerPin))){
    await page.goto(base+'/check.html');
    drop='yw-sticker-routes.mjs';
    assert.ok(classicFiles.includes(drop));
    assert.equal(await update(),'redundant','missing sticker editor must not replace an offline release');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('更新時貼圖管理程式下載中斷，仍能使用原本的程式和聊天');
  }
  if(actionPin && !(await readFile(resolve(previous,'sw.js'),'utf8')).includes(JSON.stringify(actionPin))){
    await page.goto(base+'/check.html');
    drop='yw-action-routes.mjs';
    assert.ok(classicFiles.includes(drop));
    assert.equal(await update(),'redundant','missing chat actions must not replace an offline release');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('更新時對話互動程式下載中斷，仍能使用原本的程式和聊天');
  }
  if(historyPin && !(await readFile(resolve(previous,'sw.js'),'utf8')).includes(JSON.stringify(historyPin))){
    await page.goto(base+'/check.html');
    drop='yw-history-routes.mjs';
    assert.ok(classicFiles.includes(drop));
    assert.equal(await update(),'redundant','missing history tools must not replace an offline release');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('更新時對話工具程式下載中斷，仍能使用原本的程式和聊天');
  }
  if(dailyPin && !(await readFile(resolve(previous,'sw.js'),'utf8')).includes(JSON.stringify(dailyPin))){
    await page.goto(base+'/check.html');
    drop='yw-life-routes.mjs';
    assert.ok(classicFiles.includes(drop));
    assert.equal(await update(),'redundant','missing life services must not replace an offline release');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('更新時生活工具程式下載中斷，仍能使用原本的程式和聊天');
  }
  if(archivePin && !(await readFile(resolve(previous,'sw.js'),'utf8')).includes(JSON.stringify(archivePin))){
    await page.goto(base+'/check.html');
    drop='yw-memory-routes.mjs';
    assert.ok(classicFiles.includes(drop));
    assert.equal(await update(),'redundant','missing archive services must not replace an offline release');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('更新時記憶管理程式下載中斷，仍能使用原本的程式和聊天');
  }
  if(classicFiles.length && !(await readFile(resolve(previous,'sw.js'),'utf8')).includes('"yw-classic-routes.mjs"')){
    await page.goto(base+'/check.html');
    drop='yw-classic-routes.mjs';
    assert.ok(classicFiles.includes(drop));
    assert.equal(await update(),'redundant','missing classic services must not replace an offline release');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('更新時經典版服務下載中斷，舊程式與聊天仍可離線開啟');
  }
  if(classicFiles.length && !(await readFile(resolve(previous,'sw.js'),'utf8')).includes('const ENTRY_MODULE_FILES =')){
    await page.goto(base+'/check.html');
    drop='os/models/anthropic.mjs';
    assert.ok(classicFiles.includes(drop));
    assert.equal(await update(),'redundant','missing provider client');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('更新時模型連線元件下載失敗，仍可離線開啟舊版本與原聊天');
  }
  if(classicFiles.length && !(await readFile(resolve(previous,'sw.js'),'utf8')).includes('"index.classic.css"')){
    await page.goto(base+'/check.html');
    drop='index.classic.css';
    assert.equal(await update(),'redundant','missing view styles must not replace a working offline release');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('舊版畫面樣式下載中斷時，仍能離線讀取原對話');
  }
  if(classicFiles.includes('os/classic/renderer.mjs') &&
      !(await readFile(resolve(previous,'sw.js'),'utf8')).includes('"os/classic/renderer.mjs"')){
    await page.goto(base+'/check.html');
    drop='os/classic/renderer.mjs';
    assert.equal(await update(),'redundant','missing account or call renderer must preserve the current version');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('舊版畫面渲染器下載中斷時仍能離線讀取原對話');
  }
  if(classicFiles.includes('os/classic/chat.mjs') &&
      !(await readFile(resolve(previous,'sw.js'),'utf8')).includes('"os/classic/chat.mjs"')){
    await page.goto(base+'/check.html');
    drop='os/classic/chat.mjs';
    assert.equal(await update(),'redundant','missing classic chat must not replace a working offline version');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('經典版聊天室拆分後，模組下載失敗仍能離線讀取原對話');
  }
  if(classicFiles.includes('os/douyin-player.mjs') &&
      !(await readFile(resolve(previous,'sw.js'),'utf8')).includes('"os/douyin-player.mjs"')){
    await page.goto(base+'/check.html');
    drop='os/douyin-player.mjs';
    assert.equal(await update(),'redundant','missing player must keep the prior build');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('播放器下載中斷，保留舊版與原聊天');
  }
  if(classicFiles.includes('yw-angel-social.mjs') &&
      !(await readFile(resolve(previous,'sw.js'),'utf8')).includes('"yw-angel-social.mjs"')){
    await page.goto(base+'/check.html');
    drop='yw-angel-social.mjs';
    assert.equal(await update(),'redundant','missing social operations must keep the prior build');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('社群操作程式未下載完成，保留原本聊天與可用版本');
  }
  if(classicFiles.includes('os/link-dialogue.mjs') &&
      !(await readFile(resolve(previous,'sw.js'),'utf8')).includes('"os/link-dialogue.mjs"')){
    await page.goto(base+'/check.html');
    drop='os/link-dialogue.mjs';
    assert.equal(await update(),'redundant','missing group reply helpers must keep the prior build');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('群聊角色元件未下載完成，保留原本聊天與可用版本');
  }
  if(classicFiles.includes('yw-angel-activity.mjs') &&
      !(await readFile(resolve(previous,'sw.js'),'utf8')).includes('"yw-angel-activity.mjs"')){
    await page.goto(base+'/check.html');
    drop='yw-angel-activity.mjs';
    assert.equal(await update(),'redundant','missing activity planning must keep the prior build');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('社群動態排程未下載完成，保留原本聊天與可用版本');
  }
  if(classicFiles.includes('os/classic/social.mjs') &&
      !(await readFile(resolve(previous,'sw.js'),'utf8')).includes('"os/classic/social.mjs"')){
    await page.goto(base+'/check.html');
    drop='os/classic/social.mjs';
    assert.equal(await update(),'redundant','classic social viewer missing');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('舊版含有動態畫面，新檔下載失敗時保留舊版與原聊天');
  }
  if (adapterChecks) {
    // An incomplete new shell must never replace a complete legacy one.
    for (drop of ['os/adapt/chat.js','os/adapt/clock.js']) {
      await page.goto(base+'/check.html');
      assert.equal(await update(),'redundant',drop+' unavailable');
      assert.equal((await shell(build)).files,0);
      assert.deepEqual((await shell(old)).missing,[]);
      await checkChat(old);
      pass('缺少 '+drop+' 時保留舊版、原來的對話與草稿');
    }
  }
  if(art && !styleUsed){
    await page.goto(base+'/check.html');
    drop=styleFiles[1];
    assert.equal(await update(),'redundant','missing theme art');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('青蘋果主題有圖檔缺漏時，可離線使用內嵌原圖的舊版');
  }
  if(portraits && !portraitsUsed){
    await page.goto(base+'/check.html');
    drop=images[3];
    assert.equal(await update(),'redundant','portrait unavailable');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('已使用的社群頁缺少內建頭像時保留舊版');
  }
  if(packChecks){
    if(samePack)assert.deepEqual((await shell(old,[roster])).missing,[]);
    else for(packFault of ['short','changed']){
      await page.goto(base+'/check.html');
      drop=roster;
      assert.equal(await update(),'redundant','invalid catalog must not activate');
      assert.equal((await shell(build)).files,0,'incomplete update removed');
      assert.deepEqual((await shell(old)).missing,[]);
      await checkChat(old);
      pass('角色包 '+(packFault==='short'?'截斷':'大小相同、內容錯誤')+' 時仍可離線重開舊版、讀取原訊息和草稿');
    }
    packFault='';
  }
  if(recoverPlan){
    // Only run with a known affected checkout. Reproduce the broken
    // write with that version's API. Never alter the store out of band.
    assert.notEqual(previous,root,'use OFFLINE_BASE with an affected prior build');
    offline=true;
    await context.setOffline(true);
    try{
      const oldWrite=await page.evaluate(async()=>{
        const res=await fetch('/api/life/plans',{method:'POST',headers:{'Content-Type':'application/json'},
          body:JSON.stringify({id:'pl_offline_day',title:'整理讀書筆記',characterId:'offline_char',repeat:'daily',time:''})});
        const row=YWVecMemApp.db.get("SELECT * FROM plans WHERE id='pl_offline_day'");
        await __yuwenLocal.flush();
        return {row,status:res.status};
      });
      assert.equal(oldWrite.status,500);
      brokenPlan=oldWrite.row;
      assert.equal(brokenPlan.time,'');
      await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
      await page.waitForFunction(()=>document.querySelector('#boot[data-startup-failed]'),null,{timeout:40000});
      assert.deepEqual(await page.evaluate(()=>[window.offlineBundle,document.querySelector('#boot').dataset.startupStage]),[old,'app']);
      pass('舊版實際寫入空白時間後在應用程式啟動階段中止');
    }finally{ offline=false;await context.setOffline(false); }
  }
  await page.goto(base+'/check.html');
  if(phoneClocks){
    const phoneFiles=['yw-taphone.js','os/ta-phone.js','os/ta-phone.css'];
    if(!phoneReuse)phoneFiles.unshift(phoneModule);
    if(process.env.OFFLINE_PHONE_HOLD==='1')phoneFiles.push('os/agenda-holds.mjs');
    for(drop of phoneFiles){
      assert.equal(await update(),'redundant','missing '+drop);
      assert.equal((await shell(build)).files,0);
      assert.deepEqual((await shell(old)).missing,[]);
    }
    await checkChat(old);
    await page.goto(base+'/check.html');
    pass('角色行事曆及手機資源分別中斷，舊版可讀原有行程');
  }
  if(process.env.OFFLINE_FREE_TIME==='1'){
    for(drop of ['os/agenda-availability.mjs','os/angel/an-club.js']){
      assert.equal(await update(),'redundant','missing '+drop);
      assert.equal((await shell(build)).files,0);
      assert.deepEqual((await shell(old)).missing,[]);
    }
    pass('行程比對和社團程式分別中斷，保留舊版');
  }
  if(finder){
    for(drop of ['os/finder/panel.mjs','os/finder/catalog.mjs','os/workspace.js','os/todo-core.js']){
      assert.equal(await update(),'redundant',drop+' 缺檔不可切換新版');
      assert.equal((await shell(build)).files,0);
      assert.deepEqual((await shell(old)).missing,[]);
    }
    await checkChat(old);
    await page.goto(base+'/check.html');
    pass('搜尋、工作空間及待辦模組更新中斷均保留可啟動的舊版');
  }
  if (process.env.OFFLINE_FLUID==='1') {
    drop='os/fluid.js';
    assert.equal(await update(),'redundant','首頁效能程式缺檔不可切換新版');
    assert.equal((await shell(build)).files,0);
    assert.deepEqual((await shell(old)).missing,[]);
    await checkChat(old);
    pass('首頁效能程式中斷，離線重開仍使用原本版本和聊天紀錄');
  }
  if(academy){
    drop='os/academy/core.mjs';
    assert.equal(await update(),'redundant','學院升級不完整，應保留舊版');
    assert.deepEqual(await shell(old),report.original);
    assert.equal((await shell(build)).files,0);
    offline=true;
    await context.setOffline(true);
    try {await boot(old);await academy.rollback(page);}
    finally {offline=false;await context.setOffline(false);}
    await page.goto(base+'/check.html');
    pass('學院升級中斷時，離線舊版仍能繼續練習');
  }
  if(developer)for(const dependency of ['os/developer/player.mjs','os/developer/handoff.mjs']){
    drop=dependency;
    const state=await update();
    assert.equal(state,'redundant','SDK 缺少權限核對程式時應保留上一版');
    assert.deepEqual(await shell(old),report.original);
    assert.equal((await shell(build)).files,0);
    offline=true;
    await context.setOffline(true);
    try {await boot(old);await developer.rollback(page);}
    finally {offline=false;await context.setOffline(false);}
    await page.goto(base+'/check.html');
    pass(dependency+' 更新中斷時，離線舊版仍可讀工坊檔案');
  }
  if(groups)for(drop of ['os/memory-eyes.js','os/chat-menu.js','os/group.js','os/group-info.js','os/finder/group.mjs','os/group.css','os/skin/Group.css']){
    const state=await update();
    assert.equal(state,'redundant','缺少角色群元件時應保留舊版');
    assert.deepEqual(await shell(old),report.original);
    assert.equal((await shell(build)).files,0);
    offline=true;
    // Under setOffline(true) WebKit bypasses even the controlling worker.
    const before=loaded;
    await setConnection(false);
    try {
      await boot(old);
      if(drop==='os/memory-eyes.js')await groups.notebook(page);
      await groups.rollback(page);
      assert.equal(loaded,before,'離線回退不得用到伺服器資料');
    }
    finally {offline=false;await setConnection(true);}
    await page.goto(base+'/check.html');
    pass(drop+' 更新中斷時，角色群保留原有訊息及草稿');
  }
  if(fm)for(drop of ['os/angel/an-library.js','os/air/carry.mjs','os/air/cue-index.mjs','os/air/repeat.mjs', 'os/air/story.mjs','os/air/offline-story.mjs','os/air/original.mjs','os/air/letters.mjs','os/air/album.mjs','os/air/album-list.mjs','os/air/mixdown.mjs','os/air/dial.css','os/air/dial.mjs','os/air/dial-plan.mjs','os/air/dial-engine.mjs','os/air/dial-point.mjs','os/air/dial-carry.mjs','os/angel/studio.mjs','os/angel/special.mjs', 'os/angel/ensemble.mjs','os/angel/partners.mjs', 'os/angel/relay.mjs', 'os/angel/relay-engine.mjs', 'os/angel/playlist.mjs','os/angel/lineup.mjs', 'os/angel/shelf.mjs', 'os/angel/recording.mjs', 'os/air/voiceover.mjs', 'os/air/compressed.mjs', 'os/air/wav.mjs','os/air/program-file.mjs']){
    const state=await update();
    assert.equal(state,'redundant','缺少原創電台或書籤元件時應保留舊版');
    assert.deepEqual(await shell(old),report.original);
    assert.deepEqual(await galleryPaths(),previousGallery,'keep every existing cache path after FM interruption at '+drop);
    assert.equal((await shell(build)).files,0);
    offline=true;
    await setConnection(false);
    try {await boot(old);await fm.rollback(page);}
    finally {offline=false;await setConnection(true);}
    await page.goto(base+'/check.html');
    pass(drop+' 更新中斷時，斷網仍可重開舊電台並讀取原節目');
  }
  if(air)for(drop of ['os/air/session.mjs','os/air/views.mjs','os/air/program.mjs','os/air/script.mjs','os/air/poll.mjs','os/air/audition.mjs','os/air/replay.mjs','os/air/bookmarks.mjs', 'os/air/questions.mjs']){
    const state=await update();
    assert.equal(state,'redundant','缺少群組電台元件時應保留舊版');
    assert.deepEqual(await shell(old),report.original);
    assert.equal((await shell(build)).files,0);
    offline=true;
    await context.setOffline(true);
    try {await boot(old);await air.rollback(page);}
    finally {offline=false;await context.setOffline(false);}
    await page.goto(base+'/check.html');
    pass(drop+' 更新中斷時，離線啟動舊版不會送出請求');
  }
  if(trips)for(const path of trips.files){
    drop=path;
    assert.equal(await update(),'redundant',path);
    assert.deepEqual(await shell(old),report.original);
    assert.equal((await shell(build)).files,0);
    offline=true;
    await context.setOffline(true);
    try {await boot(old);await trips.rollback(page);}
    finally {offline=false;await context.setOffline(false);}
    await page.goto(base+'/check.html');
    pass(path+' 中斷時可離線開啟舊遊記及相簿原圖');
  }
  if(table){
    drop='os/modules/library.mjs';
    const state=await update();
    report.editionsInterrupted={state,previous:await shell(old)};
    assert.equal(state,'redundant','書庫驗證程式中斷時不可啟用不完整的跑團套件');
    assert.deepEqual(report.editionsInterrupted.previous,report.original);
    assert.equal((await shell(build)).files,0);
    offline=true;
    await context.setOffline(true);
    try {
      await boot(old);
      report.editionsRollback=await table.rollback(page,report.originalModule);
    } finally {
      offline=false;
      await context.setOffline(false);
    }
    await page.goto(base+'/check.html');
    pass('模組書庫更新中斷時保留上一版，離線重開仍可讀取舊稿');
  }
  if(agent)for(drop of ['os/flow/tasks.mjs','os/flow/cloud-metrics.mjs','os/flow/cloud-compare.mjs',
    ...flowCalendar?['os/flow/calendar-access.mjs','os/flow/calendar-panel.mjs']:[]]){
    const state=await update();
    report.agentInterrupted={state,previous:await shell(old)};
    assert.equal(state,'redundant','必須保留有完整執行器與編輯器的上一版');
    assert.deepEqual(await galleryPaths(),previousGallery,'keep every original path after interruption at '+drop);
    assert.deepEqual(report.agentInterrupted.previous,report.original);
    assert.equal((await shell(build)).files,0);
    offline=true;
    const before=loaded;
    await setConnection(false);
    try {
      if(disconnect)assert.equal(srv.listening,false);
      await boot(old);
      report.agentRollback=await agent.rollback(page);
      assert.deepEqual(report.agentRollback,report.originalAgent);
      assert.equal(loaded,before,'agent rollback must stay offline');
    } finally {
      offline=false;
      await setConnection(true);
    }
    await page.goto(base+'/check.html');
    pass(drop+' 更新中斷時，離線重開舊版仍保留草稿與待核准狀態');
  }
  if(workspace){
    if(todoEditor){
      const files=['yw-todo.js','os/todo-core.js','os/todo-editor.css'];
      if(calendarImport)files.push('os/agenda-ics.mjs','os/agenda-import.mjs','os/agenda-import-panel.mjs');
      if(process.env.OFFLINE_AGENDA==='1'||calendarImport)files.push('os/agenda-browser.mjs');
      if(process.env.OFFLINE_CALENDAR==='1')files.push('os/agenda-sheet.mjs','os/agenda-export.mjs','os/flow/calendar-file.mjs');
      for(const file of files){
        drop=file;
        assert.equal(await update(),'redundant',file);
        assert.deepEqual(await shell(old),report.original);
        assert.equal((await shell(build)).files,0);
      }
    }
    drop='os/workspace.js';
    const state=await update();
    report.workspaceInterrupted={state,previous:await shell(old)};
    assert.equal(state,'redundant','工作空間的腳本中斷時不可啟用不完整的版本');
    assert.deepEqual(report.workspaceInterrupted.previous,report.original);
    assert.deepEqual(await galleryPaths(),previousGallery,'keep every previous workspace asset during rollback');
    assert.equal((await shell(build)).files,0);
    offline=true;
    await context.setOffline(true);
    try {
      await boot(old);
      report.workspaceRollback=await workspace.rollback(page);
    } finally {
      offline=false;
      await context.setOffline(false);
    }
    await page.goto(base+'/check.html');
    pass('工作空間腳本中斷，斷網後舊版仍保留待辦、釘選與分享設定');
  }
  for(const [app,key,label] of [
    [audio,'audioInterrupted','配樂程式或設定下載中斷時保留完整舊版'],
    [deviceApps,'deviceInterrupted','捷徑或已使用的天氣模組下載中斷時保留完整舊版']
  ]){
    if(!app)continue;
    report[key]={};
    for(const file of app.interrupted){
      drop=file;
      const state=await update();
      const previous=await shell(old);
      report[key][file]={state,previous};
      assert.equal(state,'redundant',file);
      assert.deepEqual(previous,report.original);
      assert.equal((await shell(build)).files,0);
    }
    pass(label);
  }
  if(report.startupBefore?.mode==='voice'){
    for (const path of ['yw-voice-api.js','yw-stt.js','yw-audio.js']) {
      drop=path;
      assert.equal(await update(),'redundant','缺少 '+path+' 時應保留原版');
      assert.deepEqual(await galleryPaths(),previousGallery,'preserve every original file, including the original voice settings');
      assert.deepEqual(await shell(old),report.original);
      assert.equal((await shell(build)).files,0);
    }
    await checkChat(old);
    assert.equal(await page.evaluate(()=>typeof window.YWVoiceAPI?.install),'function');
    await page.goto(base+'/check.html');
    pass('新版聲音服務或聽寫模組下載中斷，仍可在舊版離線讀取聊天與聲音設定');
  }
  if(report.startupBefore?.mode==='inbox'){
    drop='os/friends.js';
    assert.equal(await update(),'redundant','缺少好友列表程式時應保留原版');
    assert.deepEqual(await shell(old),report.original);
    assert.equal((await shell(build)).files,0);
    await checkChat(old);
    // End the reconnecting chat document before counting the candidate
    // worker's GETs. A late old-page request is not part of an install.
    await page.goto(base+'/check.html');
    pass('聊天列表更新中斷時保留可離線開啟的原版');
  }
  if(report.startupBefore?.replacePlayback && (chatApps || roleApps)){
    drop='yw-voice-out.js';
    const state=await update();
    report.playbackInterrupted={state,previous:await shell(old)};
    assert.equal(state,'redundant','不可啟用缺少語音播放程式的版本');
    assert.deepEqual(report.playbackInterrupted.previous,report.original);
    assert.equal((await shell(build)).files,0);
    await checkChat(old);
    assert.equal(await page.evaluate(()=>!!window.YWVoiceOut),true);
    await page.goto(base+'/check.html');
    pass('新版朗讀程式 503 時保留舊版，斷網可讀對話且播放程式仍在');
  }
  if(chatApps){
    report.chatInterrupted={};
    for(const file of chatApps.interrupted){
      drop=file;
      const state=await update();
      const previous=await shell(old);
      report.chatInterrupted[file]={state,previous};
      log('chat-interrupted-'+file);
      assert.equal(state,'redundant',file+' missing should preserve the old build');
      assert.deepEqual(previous,report.original);
      assert.equal((await shell(build)).files,0,'discard partial cache');
    }
    await checkChat(old);
    await page.goto(base+'/check.html');
    pass('已選取的聊天擴充逐一中斷，清除半成品後仍能斷網開舊版聊天室');
  }
  if(dayProfile){
    for(const file of ['yw-events.js','yw-living-soul.js','os/Universe.html','os/universe.js',
        'os/soul-day.js','os/soul-day.css','os/LifeFile.html','os/lifefile.js','os/i18n.js',
        ...(process.env.OFFLINE_READINGS==='1'?['os/lifefile.css']:[])]){
      drop=file;
      assert.equal(await update(),'redundant',file+' missing must keep the previous app');
      assert.equal((await shell(build)).files,0);
      assert.deepEqual((await shell(old)).missing,[]);
    }
    await checkChat(old);
    await page.goto(base+'/check.html');
    pass('回顧、生命檔案及事件簿的資源各自中斷，舊版仍可離線讀取既有聊天');
  }
  if(memoryReview && !process.env.OFFLINE_MEMORY_COLD){
    for(const file of ['yw-events.js','os/Universe.html','os/universe.js','os/universe.css','os/bridge.js',
      'os/Memory.html','os/memory.js','os/memory-tidy.js','os/i18n.js','os/memory.css']){
      drop=file;
      assert.equal(await update(),'redundant',file+' missing must keep the previous app');
      assert.equal((await shell(build)).files,0);
      assert.deepEqual((await shell(old)).missing,[]);
    }
    await checkChat(old);
    await page.goto(base+'/check.html');
    pass('十項事件簿和記憶館資源逐一中斷，舊版仍可離線讀取既有聊天');
  }
  if(weekApp){
    for(const file of ['os/Schedule.html','os/schedule.js','os/schedule.css','os/schedule-week.mjs']){
      drop=file;
      assert.equal(await update(),'redundant',file+' missing must keep the previous app');
      assert.deepEqual((await shell(old)).missing,[]);
      assert.equal((await shell(build)).files,0);
    }
    await checkChat(old);
    await page.goto(base+'/check.html');
    pass('逐一中斷日程程式與每週作息的下載，舊版仍保留原訊息');
  }
  if(roomScripts.length){
    for(const file of [...roomScripts,...(direct?['os/link.js','os/link-directory.js','os/link.css','os/Link.html',...trialFiles]:[])]){
      drop=file;
      assert.equal(await update(),'redundant',file+' missing must not switch the installed app');
      assert.deepEqual((await shell(old)).missing,[]);
      assert.equal((await shell(build)).files,0);
    }
    await checkChat(old);
    await page.goto(base+'/check.html');
    pass('角色、模型與群聊更新分別中斷，舊版 '+previousRoom.length+' 份資源保持不變，另測 '+trialFiles.length+' 份試句、群世界書、代答核對、更正和揪團檔案');
  }
  if(process.env.OFFLINE_PICKER==='1'){
    for(const file of ['yw-cloud-choice.mjs','yw-cloud-merge.mjs','yw-cloud-text.mjs','yw-cloud-memory.mjs','yw-cloud-library.mjs','yw-cloud-notes.mjs','os/notes/book.mjs','yw-cloud-boards.mjs','yw-cloud-board-view.mjs','os/shared/widget-labels.mjs',...(checkNotes?noteTools:[])]){
      drop=file;
      assert.equal(await update(),'redundant',file+' 缺檔不可啟用半套更新');
      assert.equal((await shell(build)).files,0);
      assert.deepEqual((await shell(old)).missing,[]);
    }
    await checkChat(old);
    await page.goto(base+'/check.html');
    pass('雲端存檔選取頁和合併程式分別中斷，舊版相關模組仍可離線載入');
  }
  if(process.env.OFFLINE_CLOUD==='1'){
    drop='yw-cloud-save.js';
    const state=await update();
    report.cloudInterrupted={state,previous:await shell(old)};
    assert.equal(state,'redundant','雲端存檔模組缺檔不可啟用半套更新');
    assert.deepEqual(report.cloudInterrupted.previous.missing,[]);
    assert.equal((await shell(build)).files,0);
    await checkChat(old);
    // Force the automatic navigation check between two fault injections.
    await page.evaluate(async()=>{
      const reg=await navigator.serviceWorker.getRegistration();
      await reg.update();
      if(reg.installing || reg.waiting)throw Error('unexpected update outside the test attempt');
    });
    pass('雲端存檔模組 503 後仍能離線打開舊版，重新連線檢查更新仍保留原版');
    await page.goto(base+'/check.html');
  }
  if(applications){
    drop='os/proactive.js';
    const blocked=await update();
    report.controlInterrupted={state:blocked,previous:await shell(old)};
    assert.equal(blocked,'redundant','主動聯絡管理程式無法下載時應保留舊版');
    assert.deepEqual(report.controlInterrupted.previous.missing,[]);
    assert.equal((await shell(build)).files,0);
    pass('權限程式 503 時，保留原版並清除未完成的下載');
    if (process.env.OFFLINE_GUESTS==='1') {
      report.guestInterrupted={};
      for (const file of ['yowen-supabase.js','os/link-api.js','os/link-guests.js']) {
        drop=file;
        const state=await update();
        report.guestInterrupted[file]={state,previous:await shell(old)};
        assert.equal(state,'redundant',file);
        assert.deepEqual(report.guestInterrupted[file].previous.missing,[]);
        assert.equal((await shell(build)).files,0);
      }
      pass('即時訂閱、聯機和群聊角色腳本依序中斷，各次安裝均保留舊版，沒有啟用未完成的下載');
    }
  }
  if(walletCheck){
    const prior=await readFile(resolve(previous,walletAssets[0]));
    if(!prior.equals(await readFile(resolve(root,walletAssets[0])))){
      drop=walletAssets[0];
      assert.equal(await update(),'redundant','a changed wallet page is required if previously opened');
      assert.deepEqual((await shell(old)).missing,[]);
      assert.equal((await shell(build)).files,0);
      drop='';
      pass('角色生活錢包頁面更新中斷時保留舊版');
    }
  }
  if (roleApps) {
    report.roleInterrupted={};
    for (const file of ['os/lifefile.js','os/ta-phone.js','os/clock3d.js','os/phone-agent.js','os/dream.js','os/dream-store.js','os/dream-sharing.mjs','os/angel/an-settings.js',
        'os/angel/an-club.js','os/angel/an-core.js','os/angel/angel.css',
        'os/proactive.js','yw-taphone.js','yw-angel.js',
        ...(process.env.OFFLINE_VISITS==='1' || process.env.OFFLINE_THREADS==='1'?['os/angel/an-feed.js']:[]),
        ...(process.env.OFFLINE_VISITS==='1'?['os/angel/an-main.js','os/workspace.js','os/universe.js','os/market-builtin.js']:[])]) {
      drop=file;
      const state=await update();
      report.roleInterrupted[file]={state,previous:await shell(old)};
      assert.equal(state,'redundant',file);
      assert.deepEqual(report.roleInterrupted[file].previous.missing,[]);
      assert.equal((await shell(build)).files,0);
    }
    offline=true;
    await setConnection(false);
    try {
      if (disconnect) assert.equal(srv.listening,false);
      await boot(old);
      const apps=await page.evaluate(async()=>{
        const files=['os/TaPhone.html','os/LifeFile.html','os/Clock.dc.html','os/Dream.html'];
        return Promise.all(files.map(async path=>(await caches.match('/'+path))?.ok || false));
      });
      assert.deepEqual(apps,[true,true,true,true]);
      report.previousAlarm=await page.evaluate(()=>window.YWPhoneAgent?.clock?.list()?.length);
      assert.equal(report.previousAlarm,1);
      pass(Object.keys(report.roleInterrupted).length+' 項角色、鬧鐘與社群資源分別中斷後，舊版和原鬧鐘記錄均保留');
    } finally {
      offline=false;
      await setConnection(true);
    }
    await page.goto(base+'/check.html');
  }
  if(applications){
    // The old gallery has never loaded the new merge module. Its entry in
    // the cache must still make this dependency mandatory for the update.
    report.albumInterrupted={};
    for(const file of ['os/album-store.js','os/album-cloud.js','os/album-sync.mjs']){
      drop=file;
      const state=await update();
      const previous=await shell(old);
      report.albumInterrupted[file]={state,previous};
      assert.equal(state,'redundant',file+' missing must keep the previous gallery');
      assert.deepEqual(previous,report.original);
      assert.deepEqual(await galleryPaths(),previousGallery,'preserve every original file, including the active chat skin');
      assert.equal((await shell(build)).files,0,'discard incomplete gallery installation');
    }
    await checkChat(old);
    await page.goto(base+'/check.html');
    pass('相簿儲存、備份或版本比對模組分別中斷，舊版仍能離線查詢且不顯示私密照片');
    drop='os/album-studio.js';
    const interrupted=await update();
    report.appInterrupted={state:interrupted,previous:await shell(old)};
    log('app-interrupted');
    assert.equal(interrupted,'redundant','已使用的相簿工具缺檔時，應保留原版');
    assert.deepEqual(report.appInterrupted.previous.missing,[]);
    assert.equal((await shell(build)).files,0);
    await checkChat(old);
    pass('相簿工具 503 時舊版仍能離線搜尋照片、世界書與設定');
    await page.goto(base+'/check.html');
  }
  if(layouts){
    drop=layouts.edited;
    assert.equal(await update(),'redundant','已使用的主題更新中斷時必須保留原版');
    assert.equal((await shell(build)).files,0);
    await checkChat(old);
    await page.goto(base+'/check.html');
    pass('新版樣式缺檔，舊版聊天紀錄、主題與底圖仍可在斷網後打開');
  }
  drop='';
  if(chatApps||audio||startup||layouts||packChecks||portraits||adapterChecks||art)chatRequests=[];
  // Exercise missed updatefound deterministically, independent of machine load.
  const race=process.env.OFFLINE_RACE;
  if(race) {
    assert.ok(['installing','activated'].includes(race));
    await page.evaluate(async phase=>{
      const r=await navigator.serviceWorker.getRegistration();
      await r.update();
      if(phase==='installing' && r.installing)window.earlyWorker=r.installing;
    },race);
    if(race==='activated')await page.waitForFunction(async old=>{
      const r=await navigator.serviceWorker.getRegistration();
      return r?.active?.state==='activated' && navigator.serviceWorker.controller===r.active &&
        !(await caches.has('yw-shell-'+old));
    },old,{timeout:45000});
    if(race==='installing')assert.equal(await page.evaluate(()=>!!window.earlyWorker),true);
  }
  const active=await update();
  // Cut the app server off before reading any cache inventory or result.
  // By default also take the browser offline. OFFLINE_DROP_TEST leaves
  // navigator.onLine true with the test origin stopped (WebKit).
  offline=true;
  if(disconnect)await setConnection(false);
  console.log('worker:',active);
  report.upgraded={state:active,cache:await shell(build)};
  log('upgrade');
  assert.equal(active,'activated');
  if(adapterChecks) {
    const files=[...pages,...modules,'os/adapters.js','os/Main.dc.html','os/Settings.dc.html',
      'os/letter-box.js','os/skin/Letters.css'];
    assert.deepEqual((await shell(build,files)).missing,[]);
    const check=await auditCache(files.map(p=>'/'+p));
    assert.deepEqual(check.absent,[]);
    assert.deepEqual(check.skipped,[]);
    pass('六個畫面與所需程式均已換版，逐檔比對內容一致');
  }
  if(art){
    const check=await auditCache(['index.app.css','index.classic.css',...styleFiles].map(p=>'/'+p));
    assert.deepEqual(check.absent,[]);
    assert.deepEqual(check.skipped,[]);
    const downloaded=chatRequests.filter(r=>styleFiles.includes(r.name));
    assert.deepEqual(downloaded.map(r=>r.name).sort(),styleUsed?[]:[...styleFiles].sort());
    pass('離線重開仍保留青蘋果的三張原圖，已驗證的舊圖不用重新下載');
  }
  if(portraits){
    const check=await auditCache(['os/Angel.html',...images].map(p=>'/'+p));
    assert.deepEqual(check.absent,[]);
    assert.deepEqual(check.skipped,[]);
    const downloaded=chatRequests.filter(r=>images.includes(r.name));
    assert.deepEqual(downloaded.map(r=>r.name).sort(),portraitsUsed?[]:images);
    pass('已開過的 ANGEL.NET 可離線讀取全部 16 張原圖，已驗證的舊檔不重載');
  }
  if(packChecks){
    const catalog=chatRequests.filter(r=>r.name===roster);
    assert.equal(catalog.length,samePack?0:1,'verified catalog transfer count');
    if(catalog.length)assert.equal(catalog[0].bytes,rosterSize);
    const actual=await page.evaluate(async({roster,build})=>{
      const response=await (await caches.open('yw-shell-'+build)).match('/'+roster);
      const hash=await crypto.subtle.digest('SHA-256',await response.arrayBuffer());
      return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
    },{roster,build});
    assert.equal(actual,rosterDigest);
    pass(samePack?'新版本沿用內容完全一致的舊角色包，沒有重複下載':'換版後只下載一次角色包，完整比對新版本內容');
  }
  if(layouts)report.layoutRequests=layouts.requests(chatRequests);
  if(audio)audio.checkDownloads(chatRequests);
  if(startup)report.startupRequests=startup.requests(chatRequests,startupFiles,report.startupBefore);
  if(chatApps)report.chatRequests=await chatApps.checkRequests(chatRequests,previous);
  chatRequests=null;
  assert.deepEqual(report.upgraded.cache.missing,[]);
  assert.equal((await shell(old)).files,0);
  assert.equal((await shell('abandoned')).files,0);
  await checkChat(build);
  if(phoneClocks){
    if(phoneReuse)assert.equal(phoneRequests,0,'unchanged phone module must use the validated copy');
    else assert.ok(phoneRequests>0,'a new phone module needs a verified download');
    pass(phoneReuse?'相同的角色手機模組沿用已驗證的舊檔案，全程沒有下載':'新角色手機模組已重新下載並通過離線操作');
  }
  pass('更新成功即刻斷網，不等背景預載，文件與主程式同版，原訊息及本分頁草稿均保留');
  assert.deepEqual(errors,[]);
  assert.equal(report.offlineBytes,0);
  if(process.env.OFFLINE_WARM==='1')await checkPreloadAfterReconnection();
  assert.deepEqual(errors,[]);
} finally {
  report.missingFiles=[...missing].sort();
  if (process.env.OFFLINE_OUT) await writeFile(process.env.OFFLINE_OUT,JSON.stringify(report,null,2)+'\n');
  await browser.close();
  srv.close();
}
