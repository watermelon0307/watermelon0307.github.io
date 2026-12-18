// Exercise only local role data and a disabled alarm under a fresh origin.
// No browser notification, remote call, sound or background alarm is needed.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {readFile} from 'node:fs/promises';

const files=[
  "os/Angel.html", "os/ncm-client.js", "os/angel/angel.css?v=20261217bkf",
  "os/angel/an-core.js?v=20261217contacts1", "os/angel/an-feed.js?v=20261217vis", "os/angel/an-people.js?v=20261217contacts1",
  "os/angel/an-club.js?v=20261217agenda1", "os/angel/an-room.js?v=20261217af", "os/angel/an-fm.js?v=20261217sb2",
  "os/angel/an-space.js?v=20261217vis", "os/angel/an-settings.js?v=20261217world1", "os/angel/an-main.js?v=20261217world1",
  'yw-angel.js','yw-angel-room.js',
  'yw-events.js','os/Universe.html','os/universe.js','os/universe.css',
  'yw-living-soul.js','yw-taphone.js','yw-ring.js','yw-phone-tools.js','os/remote-link.js','os/phone-agent.js',
  'os/LifeFile.html','os/lifefile.css?v=20261218hit1','os/lifefile.js?v=20261217soul','os/skin/LifeFile.css',
  'os/TaPhone.html','os/ta-phone.css','os/ta-phone.js','os/skin/TaPhone.css',
  'os/Clock.dc.html','os/skin/Clock.css','os/clock3d.js','os/slash.js','os/demo-chars.js',
  'os/Dream.html','os/dream.css?v=20261217b','os/dream-store.js?v=20261217d','os/dream.js?v=20261217e',
  'os/rating.js','os/skin/Dream.css','os/dream-store.js'
];
const label='借書提醒';
async function back(page){
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  await page.evaluate(()=>{if(WarmthOS.depth)WarmthOS.home();});
  await page.waitForFunction(()=>!WarmthOS.depth && !document.querySelector('.wos-moving,.wos-slash') &&
    !!document.querySelector('.wos-win.top.ready[data-page="Home"]'));
}
async function enter(page,path){
  await back(page);
  await page.evaluate(path=>WarmthOS.nav(path,{}),path);
  const doc=page.locator('.wos-win.top.ready iframe[src*="'+path.split('?')[0]+'"]');
  const frame=await (await doc.elementHandle({timeout:22000})).contentFrame();
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  return frame;
}
export async function visit(page,build=null){
  if (build) await page.waitForFunction(()=>!!window.YWLivingSoul?.snapshot);
  await page.waitForFunction(()=>!!(window.YWPhoneAgent?.clock?.list && window.YWTaPhone?.diarySrc &&
    window.YWRing?.play && window.YWPhoneTools && window.YWRemoteLink));
  if (!build) {
    const saved=await page.evaluate(label=>YWPhoneAgent.clock.add({h:9,m:25,label,on:false}),label);
    assert.ok(saved.ok);
  }
  const alarms=await page.evaluate(()=>YWPhoneAgent.clock.list().map(x=>[x.label,x.h,x.m,x.on]));
  assert.deepEqual(alarms,[[label,9,25,false]]);
  let hashes=null;
  if (build) {
    const expected=await Promise.all(files.map(async path=>{
      const body=await readFile(new URL('../../'+path.split('?')[0],import.meta.url));
      return createHash('sha256').update(body).digest('hex');
    }));
    hashes=await page.evaluate(async ({build,files})=>{
      const cache=await caches.open('yw-shell-'+build);
      return Promise.all(files.map(async path=>{
        const response=await cache.match('/'+path);
        if (!response?.ok) return null;
        const digest=await crypto.subtle.digest('SHA-256',await response.arrayBuffer());
        return [...new Uint8Array(digest)].map(x=>x.toString(16).padStart(2,'0')).join('');
      }));
    },{build,files});
    for(let i=0;i<files.length;i++)assert.equal(hashes[i],expected[i],files[i]);
  }
  const life=await enter(page,'LifeFile.html?c=offline_char');
  await life.waitForFunction(()=>document.querySelector('.lf-cv-n h2')?.textContent==='小禾');
  const phone=await enter(page,'TaPhone.html?c=offline_char');
  await phone.waitForFunction(()=>!!document.querySelector('.tp-grid,.tp-lock')&&
    document.getElementById('tptitle')?.textContent.includes('小禾'));
  if(build) {
    assert.ok(await page.evaluate(()=>typeof YWAngel.phonePeers==='function'));
    const locked=await phone.evaluate(async()=>{
      const values=await Promise.all(['contacts','activity'].map(t=>WOS.api('/api/characters/offline_char/phone/'+t)));
      return values.every(x=>x.locked && !x.contacts && !x.items);
    });
    assert.ok(locked,'離線升級後預設仍須先申請查看聯絡人與 App 紀錄');
    assert.equal(await phone.locator('[data-a="directory"]').count(),0);
  }
  if (build) {
    const hub=await enter(page,'Universe.html');
    const opt=hub.locator('#permissions [data-cmd="agenda"]');
    await opt.waitFor();
    assert.equal(await opt.getAttribute('aria-checked'),'false');
    await opt.click();
    await hub.locator('#permissions [data-cmd="agenda"][aria-checked="true"]').waitFor();
    page.once('dialog',dialog=>dialog.accept());
    await opt.click();
    await hub.locator('#permissions [data-cmd="agenda"][aria-checked="false"]').waitFor();
  }
  const dream=await enter(page,'Dream.html');
  await dream.waitForFunction(()=>!!window.YWDream?.load && !!document.querySelector('#drview [data-t="new"]'));
  if (build) {
    assert.ok(await dream.evaluate(()=>!!window.YWDream?.exportData));
    assert.ok(await page.evaluate(()=>!!window.YWDream?.exportData));
  }
  const social=await enter(page,'Angel.html');
  await social.waitForFunction(()=>window.AN?.S?.cfg && typeof window.AN.openSettings==='function');
  if (build) {
    await social.evaluate(()=>AN.openSettings());
    const visits=social.locator('button[data-k="participate"]');
    assert.equal(await visits.getAttribute('aria-checked'),'false');
    await visits.click();
    await page.waitForFunction(()=>YWVecMemApp.db.getSetting('an:cfg',{}).participate===true);
    await visits.click();
    await page.waitForFunction(()=>YWVecMemApp.db.getSetting('an:cfg',{}).participate===false);
    assert.ok(await page.evaluate(()=>!!YWVecMemApp.db.get("SELECT 1 FROM sqlite_master WHERE type='table' AND name='an_visits'")));
    const world=social.locator('button[data-k="world"]'), actors=social.locator('button[data-k="worldActors"]');
    assert.equal(await world.getAttribute('aria-checked'),'false');
    assert.equal(await actors.getAttribute('aria-checked'),'false');
    await world.click();
    await social.waitForFunction(()=>AN.S.cfg.world===true && !AN.S.cfg.worldActors);
    await actors.click();
    await social.waitForFunction(()=>AN.S.cfg.worldActors===true);
    await world.click();
    await social.waitForFunction(()=>!AN.S.cfg.world && !AN.S.cfg.worldActors);
    assert.equal(await actors.getAttribute('aria-checked'),'false');
    assert.ok(await page.evaluate(()=>!!YWVecMemApp.db.get("SELECT 1 FROM sqlite_master WHERE type='table' AND name='an_world'")));
    const sw=social.locator('button[data-k="soul"]');
    assert.equal(await sw.getAttribute('aria-checked'),'false');
    await sw.click();
    await page.waitForFunction(()=>YWVecMemApp.db.getSetting('an:cfg',{}).soul===true);
    await sw.click();
    await page.waitForFunction(()=>YWVecMemApp.db.getSetting('an:cfg',{}).soul===false);
  }
  const clock=await enter(page,'Clock.dc.html');
  await clock.waitForFunction(label=>!!window.WOS?.instance()?.state?.alarms?.some(x=>x.label===label && !x.on),label);
  await back(page);
  return {roles:2,dream:true,angel:true,alarms:alarms.length,files:hashes?Object.fromEntries(files.map((k,i)=>[k,hashes[i]])):{}};
}
