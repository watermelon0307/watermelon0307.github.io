// Migrate an existing App Lab app, while access to the web is disabled.
import {readFile} from 'node:fs/promises';
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import release from '../../yw-release.js';
import demo from '../../os/developer/example.mjs';

const code='<h1 id="legacy">舊 App</h1><script>document.getElementById("legacy").textContent=window.appStorage.getItem("entry")</script>';
const text='留在原始應用 · PRIVATE_075';
const files=['os/Developer.html','yw-release.js','os/market-api.js',...['editions.mjs','keys.mjs','handoff.mjs','app.mjs','example.mjs','player.mjs','strings.mjs','styles.css'].map(n=>'os/developer/'+n),
  'os/myapps.js','os/MyApp.html','os/myapp.js','os/applab.css','os/skin/MyApp.css','os/AppLab.html','os/applab.js','os/lab-run.js','os/lab-run.css',
  'os/applab-tpl.js','os/ai-maker.js','os/skin/AppLab.css','yw-sdk.js','yw-extensions.js','os/shared/markup.mjs'];
let aid;
async function visit(page,name,hash=''){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth&&!document.querySelector('.wos-moving'));
  await page.evaluate(path=>WarmthOS.nav(path,{}),name+'.html'+hash);
  const f=page.frameLocator('.wos-win.top.ready[data-page="'+name+'"] iframe');
  await f.locator('[data-wos-root]').first().waitFor();
  return f;
}
export async function prepare(page,old) {
  const lab=await visit(page,'AppLab','#mine');
  aid=await lab.locator('#al-list').evaluate((el,{code,text})=>{
    const app=YWApps.save({html:code,name:'舊程式'});
    if(!app.ok||!YWApps.setData(app.id,{entry:text}))throw Error('legacy save');
    return app.id;
  },{code,text});
  await page.waitForFunction(async old=>!!await caches.match('/os/AppLab.html',{cacheName:'yw-pages-'+old})||
    !!await caches.match('/os/AppLab.html',{cacheName:'yw-shell-'+old}),old);
  await page.evaluate(()=>__yuwenLocal.flush());
}
export async function rollback(page) {
  const lab=await visit(page,'AppLab','#mine');
  assert.equal(await page.evaluate(()=>navigator.onLine),false);
  const state=await lab.locator('#al-list').evaluate((_,id)=>[YWApps.get(id)?.html,YWApps.data(id).entry],aid);
  assert.deepEqual(state,[code,text]);
}
export async function verify(page,build,boot) {
  const hashes=await page.evaluate(async({build,files})=>{
    const cache=await caches.open('yw-shell-'+build),result={};
    for(const key of await cache.keys())if(/\/api\/|\/rest\/|PRIVATE_075/.test(key.url))throw Error('private cache entry');
    for(const path of files) {
      const r=await cache.match('/'+path);
      if(!r)throw Error('missing asset '+path);
      const digest=await crypto.subtle.digest('SHA-256',await r.arrayBuffer());
      result[path]=Array.from(new Uint8Array(digest),b=>b.toString(16).padStart(2,'0')).join('');
    }
    return result;
  },{build,files});
  for(const [path,hash] of Object.entries(hashes)){
    const body=await readFile(new URL('../../'+path,import.meta.url));
    assert.equal(hash,createHash('sha256').update(body).digest('hex'),path);
  }
  await rollback(page);
  const run=await visit(page,'MyApp','#'+aid);
  assert.equal(await run.frameLocator('#ma-stage iframe').locator('#legacy').textContent(),text);
  const f=await visit(page,'Developer');
  await f.locator('[data-do=sample]').click();
  await f.locator('[data-do=install]').click();
  await f.locator('#accept').check();
  await f.locator('[data-do=approve]').click();
  await f.locator('[data-do=access]').waitFor();
  assert.equal(await f.locator('[data-do=open]').count(),0);
  // Seed a previously validated signed installation through the real
  // installer. Offline imports themselves must never auto-install.
  const a=await release.newKey(),b=await release.newKey(),H=release.handoff;
  const signed=await release.sign({...demo,html:'<h2 id="verified">風的圖鑑</h2>',
    sdk:{...demo.sdk,id:'test.example.offline',permissions:[]}},
    await release.issuer('offline fixture'),'original',a);
  const signedId=await f.locator('#content').evaluate((_,{pkg,seal})=>
    YWApps.installSDK(pkg,seal.pin,'',()=>true,seal),signed);
  // Carry a locally verified transfer through a full worker restart. Keys
  // stay in the test runner. There is no publisher endpoint here.
  const request=await H.endorse({format:H.protocol,issuer:signed.seal.issuer,app:signed.pkg.sdk.id,
    seq:1,version:signed.pkg.sdk.version,previous:signed.seal.key,replacement:await release.publicKey(b),
    nonce:crypto.randomUUID().replaceAll('-',''),expires:Math.floor(Date.now()/1000)+900},'request',b);
  const approval=await H.endorse(request,'approval',a);
  const history=[await H.endorse(approval,'activation',b)];
  const update=await release.sign({...signed.pkg,sdk:{...signed.pkg.sdk,version:'1.0.1'}},signed.seal.issuer,'original',b);
  const installed=await f.locator('#content').evaluate((_,{pkg,seal,previous,history})=>
    YWApps.installSDK(pkg,seal.pin,previous,()=>true,seal,history,true),{...update,previous:signed.seal.pin,history});
  assert.equal(installed,signedId);
  await page.evaluate(()=>__yuwenLocal.flush());
  await boot();
  await rollback(page);
  const again=await visit(page,'Developer');
  const card=again.locator('[data-id="'+signedId+'"]');
  await card.locator('[data-do=access]').waitFor();
  assert.deepEqual(await card.evaluate((_,id)=>YWApps.meta(id).handoffs,signedId),history);
  assert.equal(await again.locator('[data-do=access]').count(),2);
  assert.equal(await again.locator('[data-do=open]').count(),0);
  assert(!((await again.locator('body').textContent())||'').includes('PRIVATE_075'));
  await card.locator('[data-do=access]').click();
  await again.locator('#accept').check();
  await again.locator('[data-do=approve]').click();
  await card.locator('[data-do=open]').click();
  const player=page.frameLocator('.wos-win.top.ready[data-page="MyApp"] iframe').first();
  await player.locator('[data-start]').click();
  assert.equal(await player.frameLocator('.running iframe').locator('#verified').textContent(),'風的圖鑑');
  assert.equal(await page.evaluate(()=>navigator.onLine),false);
  return {checked:files.length,signed:true,handedOff:true};
}
