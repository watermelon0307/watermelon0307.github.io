// Offline upgrades use an isolated cache until the new build is complete.
// These policy checks supplement offline-upgrade.e2e.mjs in real Chromium.
import assert from 'node:assert/strict';
import {statSync,readFileSync} from 'node:fs';
import vm from 'node:vm';

const src=readFileSync(new URL('../../sw.js',import.meta.url),'utf8');
const document=readFileSync(new URL('../../index.html',import.meta.url),'utf8');
const scope='https://test.invalid/app/';
const version=document.match(/name="yw-build" content="([^"]+)"/)[1];
const current='yw-shell-'+version;
const ordinary='yw-pages-older';
const notes='os/Notes.dc.html',world='os/WorldBook.html',album='os/Album.html',settings='os/Settings.dc.html';
const connect='os/Connect.html', identity='os/Identity.html';
const life='os/LifeFile.html',phone='os/TaPhone.html',clock='os/Clock.dc.html',dream='os/Dream.html';
const retained={
  dream:[dream],'dream-outage':[dream],'dream-shell-outage':[],life:[life],phone:[phone],clock:[clock],'life-outage':[life],'phone-outage':[phone],'clock-outage':[clock],
  connect:[connect],identity:[identity],'connect-outage':[connect],'identity-outage':[identity],
  notes:[notes],'notes-shell':[notes],'notes-outage':[notes],
  album:[album],settings:[settings],world:[world],combined:[notes,world,album,settings,connect,identity,life,phone,clock,dream],
  abandoned:[notes,album],
  'album-outage':[album,world],'world-outage':[world,settings],'settings-outage':[settings,notes],
  'privacy-outage':[], 'device-outage':[notes], 'collector-outage':[],
  'guest-outage':[], 'link-outage':[], 'agent-outage':[], 'ring-outage':[], 'taphone-outage':[],
  'vault-outage':[], 'mcp-outage':[], 'ocr-outage':[]
};
const outage={
  'dream-outage':'os/dream.js?v=20261217b','dream-shell-outage':'os/dream-store.js',
  'life-outage':'os/lifefile.js?v=20261217b','phone-outage':'os/ta-phone.js','clock-outage':'os/clock3d.js',
  'agent-outage':'os/phone-agent.js','ring-outage':'yw-ring.js','taphone-outage':'yw-taphone.js',
  'connect-outage':'os/connect.js?v=20261216-mobile1','identity-outage':'os/identity.js?v=20261208a',
  'notes-outage':'os/notes-merge.js','album-outage':'os/album-store.js',
  'world-outage':'os/context-menu.js','settings-outage':'os/skin/Settings.css',
  'privacy-outage':'os/proactive.js?v=20261217b','device-outage':'os/device-page.js',
  'collector-outage':'yw-percept-collect.js',
  'link-outage':'os/link-api.js','guest-outage':'os/link-guests.js',
  'vault-outage':'os/mcp-vault.js','mcp-outage':'os/mcp.js','ocr-outage':'os/ocr.js'};
const firstUse=['new','new-private','new-vary','new-wrong-mime','new-offline'];
const successful=['life','phone','clock','dream','connect','identity',...firstUse,'ok','notes','notes-shell','album','settings','world','combined','abandoned'];
function resource(path,content='',headers={}){
  path=path.split('?')[0];
  const type=path.endsWith('.wasm')?'application/wasm':path.endsWith('.css')?'text/css':path.endsWith('.html')?'text/html':'text/javascript';
  const res=new Response(content,{headers:{'content-type':type,etag:'"fixture"',...headers}});
  return Object.defineProperty(res,'type',{value:'basic'});
}
function fixture(mode){
  const previous='yw-shell-older';
  const stores=new Map();
  if(!firstUse.includes(mode)){
    stores.set(previous,new Map(['index.html','index.app.js','yw-sqlite.wasm'].map(path=>[scope+path,resource(path,path)])));
    stores.set('yw-pages-older',new Map());
    for(const entry of retained[mode]||[]){
      const fromShell=mode==='notes-shell'||(mode==='combined'&&[world,settings].includes(entry));
      stores.get(fromShell?previous:ordinary).set(scope+entry,resource(entry));
    }
  }
  if (mode==='abandoned') {
    stores.set('yw-shell-halfway',new Map([[scope+'index.app.js',resource('index.app.js','partial')]]));
    stores.set('yw-shell-empty',new Map());
  }
  const unrelated='separate-app-data';
  const intact=new Map();
  stores.set(unrelated,intact);
  let skips=0,claimed=0,conditional=0;
  const network=[],listeners={};
  const caches={
    async keys(){
      if(mode==='unreadable')throw Error('cache directory unavailable');
      return [...stores.keys()];
    },
    async delete(name){return stores.delete(name);},
    async open(name){
      if(!stores.has(name))stores.set(name,new Map());
      const items=stores.get(name);
      return {
        async match(url){return items.get(url);},
        async add(){assert.fail('the offline page must be checked before writing');},
        async put(url,file){
          if(mode==='full'&&url.endsWith('/os/Main.dc.html'))throw new DOMException('full','QuotaExceededError');
          items.set(url,file);
        }
      };
    }
  };
  const self={
    registration:{scope},location:new URL(scope),
    navigator:{onLine:mode!=='disconnected',storage:{async estimate(){return {quota:100,usage:mode==='low'?81:12};}},connection:{saveData:mode==='save-data'}},
    skipWaiting(){skips++;}, clients:{async claim(){claimed++;}},
    addEventListener(name,fn){listeners[name]=fn;}
  };
  async function fetch(url,init){
    assert.ok(url.startsWith(scope));
    const path=url.slice(scope.length);
    network.push(path);
    if(firstUse.includes(mode)){
      if(mode==='new-offline')throw new TypeError('offline');
      if(mode==='new-private')return resource(path,'account',{'Cache-Control':'private'});
      if(mode==='new-vary')return resource(path,'account',{Vary:'Cookie'});
      if(mode==='new-wrong-mime')return resource(path,'unavailable',{'Content-Type':'text/plain'});
    }
    if(path==='index.html')return resource(path,mode==='mismatch'?'old build':document);
    if(mode==='versioned-type'&&path.startsWith('os/proactive.js?'))return resource(path,'error page',{'content-type':'text/html'});
    if(outage[mode]===path)return new Response('busy',{status:503});
    if(path==='index.app.js'){
      if(mode==='outage')return new Response('unavailable',{status:503});
      if(mode==='private')return resource(path,'private',{'cache-control':'private, no-store'});
      if(mode==='wrong-type')return resource(path,'error page',{'content-type':'text/html'});
      if(mode==='cut')throw new TypeError('disconnected');
    }
    if(init?.headers?.['If-None-Match']==='"fixture"'){conditional++;return new Response(null,{status:304});}
    return resource(path,path);
  }
  const required=vm.runInNewContext(src+'\n;({REOPEN,SHELL_LIST,APP_REOPEN,ALBUM_BUNDLE,WARM_LIST})',{self,caches,fetch,URL,Response,AbortController,setTimeout,clearTimeout});
  async function dispatch(name,data){
    const jobs=[];
    listeners[name]({data,waitUntil(job){jobs.push(job);}});
    await Promise.all(jobs);
  }
  return {required,network,stores,dispatch,previous,verify(){
    assert.equal(stores.get(unrelated),intact);
    if(firstUse.includes(mode)){
      assert.deepEqual([...(stores.get(current)?.keys()||[])],mode==='new'?[scope+'offline.html']:[]);
      assert.deepEqual(network,['offline.html']);
    }else if(successful.includes(mode)){
      const apps=retained[mode]||[];
      assert.equal(conditional,2+apps.length);
      const expected=new Set(required.REOPEN);
      for(const bundle of required.APP_REOPEN){
        const wanted=apps.includes(bundle[0]);
        assert.equal(stores.get(current).has(scope+bundle[0]),wanted,bundle[0]);
        if(wanted)for(const path of bundle)expected.add(scope+path);
      }
      assert.deepEqual([...stores.get(current).keys()].sort(),[...expected].sort());
      assert.equal(network.length,expected.size,'shared code must be staged only once');
      assert.equal(network.at(-1),'index.html');
      assert.equal([...stores.get(current).keys()].at(-1),scope+'index.html');
      assert.ok(!stores.has('yw-shell-halfway')&&!stores.has('yw-shell-empty'));
      assert.ok(!stores.has(previous) && !stores.has('yw-pages-older'));
    }else{
      assert.ok(!stores.has(current),mode);
      assert.equal(stores.get(previous).size,3);
      assert.ok(stores.has('yw-pages-older'));
      if(['unreadable','save-data','low'].includes(mode))assert.deepEqual(network,[]);
    }
    if(outage[mode]){
      assert.ok(network.includes(outage[mode]));
      for(const entry of retained[mode])assert.ok(stores.get(ordinary).has(scope+entry));
    }
    assert.equal(skips,Number(successful.includes(mode)));
    assert.equal(claimed,skips);
  }};
}

for(const mode of [...successful,...Object.keys(outage),'unreadable','low','save-data','outage','wrong-type','versioned-type','private','full','cut','mismatch']){
  const t=fixture(mode);
  if(mode==='new'){
    const {REOPEN,SHELL_LIST}=t.required;
    assert.equal(new Set(REOPEN).size,REOPEN.length);
    assert.equal(new Set(SHELL_LIST).size,SHELL_LIST.length);
    const listed=new Set(SHELL_LIST);
    const {APP_REOPEN,ALBUM_BUNDLE,WARM_LIST}=t.required;
    assert.deepEqual(Array.from(APP_REOPEN,b=>b[0]).sort(),[notes,world,album,connect,identity,life,phone,clock,dream].sort());
    const controls=[settings,'os/Percept.html','os/Proactive.html','os/Device.html'];
    for(const asset of [...controls,'yw-ring.js','yw-phone-tools.js','os/remote-link.js','os/phone-agent.js','yw-taphone.js','os/dream-store.js',
      'os/link-api.js','os/link-guests.js','os/mcp-vault.js','os/mcp.js','os/ocr.js','yw-percept-collect.js','yw-device-android.js','yw-device-ios.js',
      'yw-device-iphone.js','yw-device-web.js','os/island.js','os/call-pill.js']){
      assert.ok(REOPEN.includes(scope+asset),asset);
      assert.ok(WARM_LIST.includes(scope+asset),asset);
    }
    for(const rel of ALBUM_BUNDLE)assert.ok(!WARM_LIST.includes(scope+rel),'album stays on demand');
    for(const bundle of APP_REOPEN.filter(b=>[connect,identity].includes(b[0]))){
      for(const path of bundle)assert.ok(!WARM_LIST.includes(scope+path),'no background preload for '+path);
    }
    for(const entry of [phone,clock,dream])assert.ok(!WARM_LIST.includes(scope+entry),'no background preload for '+entry);
    assert.ok(REOPEN.includes(scope+'os/home-library.js'));
    for (const asset of ['chat-hud.js','chat-hud-ui.js','chat-hud.css','chat-tools.js','chat-tools-ui.js','chat-tools.css'])
      assert.ok(REOPEN.includes(scope+'os/'+asset),asset);
    // A cached app must keep its own scripts and styles plus dependencies
    // shared with the boot path. A different optional app cannot supply them.
    for(const bundle of [...APP_REOPEN,...controls.map(entry=>[entry])]){
      const doc=readFileSync(new URL('../../'+bundle[0],import.meta.url),'utf8');
      const dependencies=new Set([...REOPEN,...bundle.map(p=>scope+p)]);
      for(const match of doc.matchAll(/<(?:link|script)\b[^>]*?\b(?:src|href)="([^"]+)"/g)){
        const url=new URL(match[1],scope+bundle[0]).href;
        if(url.startsWith(scope))assert.ok(dependencies.has(url),bundle[0]+' needs '+url);
      }
    }
    for(const url of [...REOPEN,...APP_REOPEN.flat().map(path=>scope+path)]){
      assert.ok(listed.has(url),url);
      assert.ok(statSync(new URL('../../'+url.slice(scope.length),import.meta.url)).isFile(),url);
    }
  }
  if(successful.includes(mode)){
    await t.dispatch('install');
    await t.dispatch('activate');
  }else await assert.rejects(t.dispatch('install'));
  t.verify();
  console.log('✓',mode);
}
for(const mode of ['disconnected','low','save-data']){
  const t=fixture(mode);
  await t.dispatch('message',{type:'yw-warm'});
  assert.deepEqual(t.network,[],'no idle download in '+mode);
  console.log('✓ deferred idle downloads',mode);
}
