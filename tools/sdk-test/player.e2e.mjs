// Real worker, clean guest IndexedDB and no previously visited player.
// The local server interrupts just the requested public frame asset.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {withAngel} from '../check/angel-fixture.mjs';

const src=await readFile(new URL('../../sw.js',import.meta.url),'utf8');
const paths=JSON.parse(src.split('const SDK_PLAYER_COPIES = ')[1].split('; // sdk player copies')[0]);
const build=src.match(/const VERSION = "([^"]+)"/)[1],shell='yw-shell-'+build;
let offline=false,broken='fail';
const traffic=[];
async function serve(req,res,path,type){
  if(offline){req.socket.destroy();return true;}
  if(path!=='os/MyApp.html'&&path!=='os/myapp.js')return;
  // The frame should never be requested with a user's credentials.
  traffic.push([path,req.headers.cookie||'',req.headers.authorization||'']);
  if(path==='os/MyApp.html'&&broken==='fail'){
    req.socket.destroy();return true;
  }
  if(path==='os/MyApp.html'&&broken==='mixed'){
    const body=await readFile(new URL('../../os/MyApp.html',import.meta.url));
    body[2]^=1;
    res.writeHead(200,{'content-type':type}).end(body);return true;
  }
  if(path==='os/MyApp.html'&&broken==='private'){
    res.writeHead(200,{'content-type':type,'Cache-Control':'private'})
      .end(await readFile(new URL('../../os/MyApp.html',import.meta.url)));
    return true;
  }
}
await withAngel(async page=>{
  page.setDefaultTimeout(18000);
  // A live registered worker, not a prefilled CacheStorage.
  await page.evaluate(async()=>{
    if(!navigator.serviceWorker.controller)await navigator.serviceWorker.register('/sw.js');
    await navigator.serviceWorker.ready;
    document.cookie='testOnly=not-to-be-sent; Path=/; SameSite=Strict';
  });
  await page.waitForFunction(()=>!!navigator.serviceWorker.controller);
  await page.evaluate(()=>WarmthOS.nav('Developer.html'));
  const f=page.frameLocator('iframe[src*="Developer.html"]').last();
  const btn=k=>f.locator('[data-do="'+k+'"]');
  const ready=f.locator('#runtime-state');
  const note=async()=>console.log('SDK player:',await ready.innerText(),traffic.map(([path])=>path));
  const stored=()=>page.evaluate(async shell=>{
    const c=await caches.open(shell);
    return Promise.all(['/os/myapp.js','/os/MyApp.html'].map(async p=>!!await c.match(p)));
  },shell);
  await btn('sample').click();await btn('install').click();
  await f.locator('#accept').check();await btn('approve').click();
  await btn('access').waitFor();
  const id=await f.locator('[data-id]').getAttribute('data-id');
  try{
    await btn('retry-runtime').waitFor();await note();
    assert.deepEqual(await stored(),[true,false]);
    assert.equal(await btn('open').count(),0);
    for(const state of ['mixed','private','']){
      broken=state;
      await btn('retry-runtime').click();
      if(broken){
        await btn('retry-runtime').waitFor();await note();
        assert.deepEqual(await stored(),[true,false]);
      }
    }
    await ready.filter({hasText:'已備妥離線'}).waitFor();
    await note();
    assert.equal(traffic.filter(([p])=>p==='os/myapp.js').length,1);
    assert(traffic.filter(([p])=>p==='os/MyApp.html').length>=4);
    assert(traffic.every(([,cookie,auth])=>!cookie&&!auth));
    const files=await page.evaluate(async({shell,paths})=>{
      const cache=await caches.open(shell);
      return Promise.all(paths.map(async([p])=>{
        const body=await cache.match('/'+p);
        if(!body)return null;
        const hash=await crypto.subtle.digest('SHA-256',await body.arrayBuffer());
        return Array.from(new Uint8Array(hash),b=>b.toString(16).padStart(2,'0')).join('');
      }));
    },{shell,paths});
    for(const [i,[path,,expected]] of paths.entries()){
      assert.equal(files[i],expected,path);
      assert.equal(files[i],createHash('sha256').update(await readFile(new URL('../../'+path,import.meta.url))).digest('hex'));
    }
    const frame=page.frames().find(x=>x.url().includes('/os/Developer.html'));
    const request=({build,extra})=>new Promise(resolve=>{
      const c=new MessageChannel();
      c.port1.onmessage=e=>{c.port1.close();resolve(e.data);};
      navigator.serviceWorker.controller.postMessage({type:'yw-sdk-offline',build,...extra},[c.port2]);
    });
    assert.equal(await frame.evaluate(request,{build:'old'}),false);
    assert.equal(await frame.evaluate(request,{build,extra:{path:'/api/example'}}),false);
    assert.equal(await page.evaluate(request,{build}),false);
    assert.equal(await frame.evaluate(request,{build}),true);
    assert.equal(await f.locator('[data-id]').getAttribute('data-id'),id);
    await btn('access').click();
    await f.locator('#accept').check();await btn('approve').click();
    await btn('open').waitFor();
    offline=true;
    await page.context().setOffline(true);
    await btn('open').click();
    const app=page.frameLocator('iframe[src*="MyApp.html"]').last();
    await app.locator('[data-start]').click();
    await app.frameLocator('.running iframe').locator('body').waitFor();
    assert.equal(await page.evaluate(()=>navigator.onLine),false);
    console.log('Verified first offline launch, interruption, same-size wrong file, private response and exact retry.');
  }catch(e){
    console.log('SDK diagnostic',traffic.map(([path])=>path),await stored(),
      await ready.textContent({timeout:600}).catch(()=>'no status'),
      await f.locator('#developer').evaluate(()=>[location.pathname,!!navigator.serviceWorker.controller,top.document.querySelector('meta[name=yw-build]')?.content]).catch(()=>null),
      await page.frames().find(frame=>frame.url().includes('MyApp.html'))?.evaluate(()=>document.body?.innerText.slice(0,100)).catch(()=>null));
    throw e;
  }
},{width:360,height:790},null,{serviceWorkers:'allow',serve});
