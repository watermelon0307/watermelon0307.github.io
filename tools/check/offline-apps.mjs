// Use the actual Home library. Hash only program files, never the contents of
// the local app databases. The two photos below are solid test colour swatches.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';

const title='離線世界書測試';
const files=[
  'yw-cloud-save.js','os/mcp-vault.js','os/mcp.js','yw-idn.js',
  'os/Connect.html','os/connect.css?v=20261216-mobile1','os/mcp.js?v=20261216-mobile1',
  'os/mcp-cards.js?v=20261215-flow3','os/didi.js?v=20261216-mobile1',
  'os/connect-mobile.js?v=20261216-mobile1','os/connect-rest.js','os/rest-tools.mjs','os/connect.js?v=20261216-mobile1',
  'os/Identity.html','os/identity.css?v=20261207b','os/identity.js?v=20261208a',
  'os/home-library.js','os/finder/panel.mjs','os/finder/catalog.mjs','os/home-sticky.js','os/Settings.dc.html','os/skin/Settings.css','os/recovery.js',
  'os/recovery.css','os/sing-settings.js','os/settings-hub.js','os/me/me.css','os/me/text.js','os/me/hub.js','os/me/profile.mjs','os/me/friends.mjs','os/me/desk.mjs','os/me/wallet.mjs','os/fluid-panel.js','os/fluid-panel.css',
  'os/Device.html','os/device-page.js','icons/icon-96.png','os/Percept.html','os/Proactive.html','os/proactive.js?v=20261217b',
  'yw-percept.js','yw-locate.js','os/locate-panel.js','yw-percept-collect.js','yw-device.js','yw-device-iphone.js','yw-device-web.js',
  'yw-device-android.js','yw-device-ios.js','os/island.js','os/island-skins.js','os/call-pill.js',
  'os/WorldBook.html','os/world-studio.css','os/vecmem.js','os/context-menu.js','os/world-studio.js','os/world-engine.js',
  'os/Album.html','os/album.js','os/album-store.js','os/album-cloud.js','os/album-sync.mjs','os/album-tools.js','os/album-studio.js',
  'os/album.css','os/favorites.js'
];
async function home(page) {
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth && !document.querySelector('.wos-moving,.wos-slash') &&
    !!document.querySelector('.wos-win.top.ready[data-page="Home"]'));
}
async function enter(page,id,name){
  await home(page);
  const shell=page.frameLocator('.wos-win.top.ready[data-page="Home"] iframe');
  await shell.locator('.hl-btn:not(.hl-manor)').click();
  await shell.locator('.hl-pane.on .hl-app[data-id="'+id+'"]').click();
  const doc=page.locator('.wos-win.top.ready[data-page="'+name+'"] iframe');
  const frame=await (await doc.elementHandle({timeout:20000})).contentFrame();
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  return frame;
}
async function settings(page){
  const frame=await enter(page,'me','Settings');
  const query=frame.locator('.sh-search input');
  await query.fill('動畫');
  assert.equal(await query.inputValue(),'動畫');
}
async function openControl(page,id,name){
  const settings=await enter(page,'me','Settings');
  const terms={initpolicy:'主動找你',percept:'感知',device:'這台手機'};
  await settings.locator('.sh-search input').fill(terms[id]);
  await settings.locator('[data-hit="'+id+'"]').click();
  const doc=page.locator('.wos-win.top.ready[data-page="'+name+'"] iframe');
  const frame=await (await doc.elementHandle({timeout:12000})).contentFrame();
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  return frame;
}
// Only this temporary browser profile is used. No device permission, signal source,
// real account, network push or external app is requested by this fixture.
// A disconnected origin leaves the device online. The caller separately
// checks the listening socket and the response byte count in that mode.
export async function revokeOffline(page,restart,disconnect=false){
  const read=()=>page.evaluate(async()=>{
    const p=await (await fetch('/api/proactive')).json();
    return {mode:p.mode,percept:YWPercept.settings().on,paused:YWDevice.privacy.paused,
      chosen:YWDevice.privacy.chosen('apps.open'),enabled:YWDevice.privacy.enabled('apps.open'),offline:!navigator.onLine};
  });
  await page.evaluate(()=>{
    YWPercept.configure({on:true});
    YWDevice.privacy.set('apps.open',true);
  });
  assert.deepEqual(await read(),{mode:'none',percept:true,paused:false,chosen:true,enabled:true,offline:!disconnect});
  const policy=await openControl(page,'initpolicy','Proactive');
  // The single synthetic actor is opted out throughout, independently of the global setting.
  await policy.locator('[data-b="mode"][data-v="chatted"]').click();
  await policy.locator('[data-b="mode"][data-v="chatted"][aria-checked=true]').waitFor();
  assert.equal((await read()).mode,'chatted');
  await policy.locator('[data-b="mode"][data-v="none"]').click();
  await policy.locator('[data-b="mode"][data-v="none"][aria-checked=true]').waitFor();
  const perception=await openControl(page,'percept','Percept');
  await perception.locator('#master').click();
  await page.waitForFunction(()=>!YWPercept.settings().on);
  const device=await openControl(page,'device','Device');
  await device.waitForFunction(()=>{
    const icon=document.querySelector('#push .dv-ban img');
    return icon?.complete && icon.naturalWidth===96;
  },null,{timeout:12000});
  await device.locator('[data-pause]').click();
  await page.waitForFunction(()=>YWDevice.privacy.paused);
  const saved=await read();
  assert.deepEqual(saved,{mode:'none',percept:false,paused:true,chosen:true,enabled:false,offline:!disconnect});
  await page.evaluate(()=>__yuwenLocal.flush());
  await restart();
  const reopened=await read();
  assert.deepEqual(reopened,saved);
  return {saved,reopened};
}
export async function prepareApps(page,previousKey){
  await settings(page);
  const world=await enter(page,'sc_book','WorldBook');
  await world.locator('button[data-action="create"]').click();
  await world.locator('input[data-field="title"][data-owner="book"]').fill(title);
  await world.waitForFunction(()=>document.querySelector('#status')?.textContent==='已儲存');
  const saved=await world.evaluate(async title=>(await WOS.api('/api/world-studio')).books.filter(b=>b.title===title).length,title);
  assert.equal(saved,1);
  await page.evaluate(()=>__yuwenLocal.flush());
  const album=await enter(page,'photos','Album');
  await album.locator('button[data-a="search"]').first().waitFor();
  await album.evaluate(async()=>{
    const db=WarmthAlbum;
    await db.setLock('5738');
    db.lock();
    for(const priv of [false,true]){
      const canvas=document.createElement('canvas');
      canvas.width=canvas.height=30;
      const g=canvas.getContext('2d');
      g.fillStyle=priv?'#802044':'#607ea6';g.fillRect(0,0,30,30);
      const file=await new Promise(accept=>canvas.toBlob(accept));
      await db.add(file,{id:priv?'hidden':'sample',priv,name:priv?'隱藏色票.png':'測試色票.png',note:priv?'不顯示':'公開範例'});
    }
  });
  await album.locator('.th[data-id="sample"]').first().waitFor();
  // Cache only the old, same-origin app entry documents. The replacement must
  // discover and fetch their current, version-specific dependencies by itself.
  assert.deepEqual(await page.evaluate(()=>Promise.all(['os/Connect.html','os/Identity.html']
    .map(async path=>(await fetch(path)).status))),[200,200]);
  await page.waitForFunction(async id=>{
    const stores=(await caches.keys()).filter(k=>k.endsWith('-'+id));
    for(const path of ['os/Album.html','os/WorldBook.html','os/Settings.dc.html','os/Connect.html','os/Identity.html']){
      let found=false;
      for(const k of stores)if(await (await caches.open(k)).match(path,{ignoreVary:true}))found=true;
      if(!found)return false;
    }
    return true;
  },previousKey);
  await home(page);
}
export async function checkApps(page,activeKey,verifyCode,disconnect=false){
  await settings(page);
  const world=await enter(page,'sc_book','WorldBook');
  await world.locator('#query').fill(title);
  const result=world.locator('button[data-action="open"]').filter({hasText:title});
  await result.waitFor();
  assert.equal(await result.count(),1);
  await result.click();
  await world.locator('main h2').filter({hasText:title}).first().waitFor();
  const album=await enter(page,'photos','Album');
  await album.locator('.th[data-id="sample"]').first().waitFor();
  assert.equal(await album.locator('.th[data-id="hidden"]').count(),0);
  assert.doesNotMatch(await album.locator('#al').innerText(),/隱藏色票|不顯示/);
  const counts=await album.evaluate(async()=>{
    const rows=await WarmthAlbum.all();
    return {public:rows.filter(r=>!r.priv).length,private:rows.filter(r=>r.priv).length,offline:!navigator.onLine};
  });
  assert.deepEqual(counts,{public:1,private:1,offline:!disconnect});
  await album.locator('button[data-a="search"]').first().click();
  await album.locator('#al-q').fill('公開範例');
  await album.locator('.pg.on .th[data-id="sample"]').first().waitFor();
  assert.equal(await album.locator('.pg.on .th[data-id="hidden"]').count(),0);
  if(verifyCode){
    const proof=await album.evaluate(async()=>{
      const db=WarmthAlbum;
      async function pixel(id){
        const data=await db.fullBlob(id);
        if(!data)return null;
        const image=await createImageBitmap(data);
        const target=document.createElement('canvas').getContext('2d');
        target.drawImage(image,0,0);
        image.close();
        return [...target.getImageData(0,0,1,1).data];
      }
      const visible=await pixel('sample'),before=await pixel('hidden');
      let opened,privatePixel;
      try{
        opened=await db.unlock('5738');
        privatePixel=await pixel('hidden');
      }finally{db.lock();}
      return {visible,before,opened,privatePixel,after:await pixel('hidden'),locked:!db.isUnlocked()};
    });
    assert.deepEqual(proof,{visible:[96,126,166,255],before:null,opened:true,
      privatePixel:[128,32,68,255],after:null,locked:true});
  }
  await home(page);
  if(verifyCode){
    const wanted=await Promise.all(files.map(async path=>createHash('sha256')
      .update(await readFile(new URL('../../'+path,import.meta.url))).digest('hex')));
    const digests=await page.evaluate(async([tag,files])=>{
      const cache=await caches.open('yw-shell-'+tag);
      return Promise.all(files.map(async path=>{
        const response=await cache.match(path,{ignoreVary:true});
        if(!response||!response.ok)throw Error('Missing program file '+path);
        const hash=await crypto.subtle.digest('SHA-256',await response.arrayBuffer());
        return [...new Uint8Array(hash)].map(n=>n.toString(16).padStart(2,'0')).join('');
      }));
    },[activeKey,files]);
    assert.deepEqual(digests,wanted);
  }
  return {settings:true,book:true,album:counts,filesVerified:verifyCode?files.length:0};
}
