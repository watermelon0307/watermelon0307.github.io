// Count transfers through the production cloud controller. Each profile has
// a separate browser store and synthetic media. Network is loopback only.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
import {cloud,mockCloud} from './local-cloud.mjs';

const {browser,context,base,srv}=await localBrowser();
const errors=[],profiles=[],db=cloud();
const account='00000000-0000-4000-8000-000000000001';
const results={browser:browser.version()};
const sync=p=>p.evaluate(()=>YWCloud.syncNow().then(()=>YWCloud.status().state));
async function profile(complete){
  const c=await browser.newContext({serviceWorkers:'block'});
  profiles.push(c);
  const pause=await mockCloud(c,base,db);
  const p=await c.newPage();
  p.on('pageerror',e=>errors.push(e.message));
  p.setDefaultTimeout(10000);
  const requests={downloads:[],uploads:[],sizes:[]};
  p.on('request',req=>{
    const path=new URL(req.url()).pathname, name=path.split('/').at(-1);
    if(!path.startsWith('/storage/v1/object/')||!/^[a-f0-9]{64}(\.gz)?$/.test(name))return;
    if(req.method()==='GET')requests.downloads.push(name);
    if(req.method()==='POST'){
      requests.uploads.push(name);
      requests.sizes.push(req.postDataBuffer()?.length||0);
    }
  });
  await p.goto(base+'/sync-test');
  await p.evaluate(({base,account,complete})=>{
    const encode=s=>new TextEncoder().encode(s);
    window.YOWEN_AUTH_CONFIG={supabaseUrl:base};
    window.YWIdn={scope:'origin',account,isCurrent:()=>true};
    window.YowenID={accessToken:async()=>'.'+btoa(JSON.stringify({sub:YWIdn.account}))+'.'};
    localStorage.setItem('warmth.cloud.on',account);
    localStorage.setItem('warmth.theme','glacier');
    function filesFor(text,media){
      const files=new Map([['sqlite:main',encode(text)]]);
      if(media){
        for(let i=0;i<20;i++)files.set('/uploads/album/'+i+'.webp',new Uint8Array(64*1024).fill(33));
        for(let i=0;i<8;i++)files.set('/data/notes/'+i+'.json',encode('test-reading-group-'.repeat(220)));
        // Two different filename types can refer to one byte-identical object.
        for(let i=0;i<6;i++)files.set('/uploads/mixed/'+i+(i%2?'.mp3':'.dat'),new Uint8Array(4096).fill(37));
        for(let i=0;i<2;i++)files.set('/data/empty/'+i+'.txt',new Uint8Array());
      }
      return files;
    }
    const initial=filesFor(complete?'first':'new reader',complete);
    initial.set('/data/tts/local.ogg',encode('device-only-audio'));
    window.__yuwenLocal={
      files:initial,flush:async()=>{},put:async(k,v)=>initial.set(k,v),
      restoreFiles:async files=>{
        const got=new Map(files), expected=filesFor('second',true);
        let match=got.size===expected.size;
        for(const [path,data] of expected){
          const b=got.get(path);
          match=match && b?.length===data.length && b.every((v,i)=>v===data[i]);
        }
        const left=got.get('/uploads/album/0.webp'),right=got.get('/uploads/album/19.webp');
        if(left)left[0]=0;
        const independent=right?.[0]===33 && right.buffer!==left?.buffer && initial.get('/uploads/album/0.webp')?.[0]!==0;
        sessionStorage.setItem('applied',JSON.stringify({count:got.size,match,independent}));
      }
    };
  },{base,account,complete});
  await p.addScriptTag({url:base+'/yw-cloud-save.js'});
  return {p,requests,pause};
}

function counts(names){
  return {requests:names.length,objects:new Set(names).size,bytes:names.reduce((n,k)=>n+(db.blobs.get(k)?.length||0),0)};
}
async function startPull(x,auto=false){
  if(auto)await x.p.evaluate(()=>{void YWCloud.syncNow();});
  else {
    assert.equal(await sync(x.p),'wait');
    for(const id of ['use-cloud','yes'])await x.p.locator('#ywcl [data-a="'+id+'"]').last().click();
  }
}
async function readRestore(x){
  await x.p.waitForFunction(()=>(!window.YWCloud && sessionStorage.getItem('applied')!==null) ||
    (window.YWCloud && YWCloud.status().state==='error'));
  await x.p.waitForLoadState('domcontentloaded');
  return x.p.evaluate(()=>JSON.parse(sessionStorage.getItem('applied')));
}

try{
  const source=await profile(true),warm=await profile(true);
  assert.equal(await sync(source.p),'idle');
  results.initial=counts(source.requests.uploads);
  assert.equal(results.initial.bytes,source.requests.sizes.reduce((sum,n)=>sum+n,0));
  results.paths=db.meta.manifest.files.length;
  results.mediaSkipped=db.meta.manifest.files.every(f=>!f.p.includes('/tts/'));
  assert.equal(db.uploads,source.requests.uploads.length);
  assert.equal(await sync(warm.p),'idle');
  assert.equal(warm.requests.uploads.length+warm.requests.downloads.length,0);
  await source.p.evaluate(()=>{
    __yuwenLocal.files.set('sqlite:main',new TextEncoder().encode('second'));
    __yuwenDirty('sqlite:main');
  });
  assert.equal(await sync(source.p),'idle');
  results.next=counts(source.requests.uploads.slice(results.initial.requests));
  results.commits=db.commits;
  await startPull(warm,true);
  results.reused=await readRestore(warm);
  results.warm=counts(warm.requests.downloads);
  const cold=await profile(false);
  await startPull(cold);
  results.restored=await readRestore(cold);
  results.cold=counts(cold.requests.downloads);
  // Duplicate names must not allow an inconsistent length to pass because a
  // sibling had the correct digest. Reject before starting any new download.
  const item=db.meta.manifest.files.find(f=>f.p.endsWith('19.webp'));
  item.n++;
  const broken=await profile(false);
  await startPull(broken);
  results.rejected=(await readRestore(broken))===null;
  results.invalidDownloads=broken.requests.downloads.length;
  item.n--;
  const media=db.blobs.get(item.h);
  media[0]^=1;
  const changed=await profile(false);
  await startPull(changed);
  results.corruptRejected=(await readRestore(changed))===null;
  media[0]^=1;
  const stale=await profile(false);
  const hold=stale.pause('download');
  await startPull(stale);
  await hold.entered();
  await stale.p.evaluate(()=>document.dispatchEvent(new Event('yowen:logout')));
  hold.resume();
  await stale.p.waitForFunction(()=>window.YWCloud?.status().state==='signedout');
  results.logout=await stale.p.evaluate(()=>sessionStorage.getItem('applied')===null);
  results.errors=errors;
  console.log(JSON.stringify(results));
  assert.equal(results.paths,37);
  assert.ok(results.mediaSkipped && results.rejected && results.corruptRejected && results.logout);
  assert.equal(results.commits,2);
  for(const restore of [results.reused,results.restored])assert.deepEqual(restore,{count:37,match:true,independent:true});
  assert.equal(results.next.requests,1);
  assert.equal(results.next.bytes,6);
  assert.deepEqual(errors,[]);
  assert.deepEqual([results.initial.requests,results.cold.requests,results.warm.requests],[6,6,2]);
  assert.equal(results.invalidDownloads,0);
  assert.equal(results.initial.objects,6);
  assert.equal(results.warm.objects,2);
  assert.equal(results.cold.objects,6);
  assert.ok(results.initial.bytes<80000 && results.cold.bytes<80000 && results.warm.bytes<1024);
}finally{
  for(const c of profiles){await c.unrouteAll({behavior:'ignoreErrors'});await c.close();}
  await context.close();await browser.close();srv.close();
}
