// Use the actual Home library. Hash only program files, never the contents of
// the local app databases. The two photos below are solid test colour swatches.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';

const title='離線世界書測試';
const files=[
  'os/home-library.js','os/home-sticky.js','os/Settings.dc.html','os/skin/Settings.css','os/recovery.js',
  'os/recovery.css','os/sing-settings.js','os/settings-hub.js','os/fluid-panel.js','os/fluid-panel.css',
  'os/WorldBook.html','os/world-studio.css','os/vecmem.js','os/context-menu.js','os/world-studio.js','os/world-engine.js',
  'os/Album.html','os/album.js','os/album-store.js','os/album-cloud.js','os/album-tools.js','os/album-studio.js',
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
  const frame=await enter(page,'settings','Settings');
  const query=frame.locator('.sh-search input');
  await query.fill('動畫');
  assert.equal(await query.inputValue(),'動畫');
}
export async function prepareApps(page,previousKey){
  await settings(page);
  const world=await enter(page,'worldbook','WorldBook');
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
  await page.waitForFunction(async id=>{
    const stores=(await caches.keys()).filter(k=>k.endsWith('-'+id));
    for(const path of ['os/Album.html','os/WorldBook.html','os/Settings.dc.html']){
      let found=false;
      for(const k of stores)if(await (await caches.open(k)).match(path,{ignoreVary:true}))found=true;
      if(!found)return false;
    }
    return true;
  },previousKey);
  await home(page);
}
export async function checkApps(page,activeKey,verifyCode){
  await settings(page);
  const world=await enter(page,'worldbook','WorldBook');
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
  assert.deepEqual(counts,{public:1,private:1,offline:true});
  await album.locator('button[data-a="search"]').first().click();
  await album.locator('#al-q').fill('公開範例');
  await album.locator('.pg.on .th[data-id="sample"]').first().waitFor();
  assert.equal(await album.locator('.pg.on .th[data-id="hidden"]').count(),0);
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
