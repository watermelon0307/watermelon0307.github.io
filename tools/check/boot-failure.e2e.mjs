// Disposable origin only. Exercise real IndexedDB, directly block the WASM
// request, then fail in app setup after SQLite opens but before the root mounts.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';
let fault='',release;
const hold=new Promise(ok=>{release=ok;});
const {browser,page,base,srv}=await localBrowser({width:320,height:640},[],{
  mobileTouch:true,
  async serve(req,res,path,type) {
    const headers={'content-type':type,'cache-control':'no-store'};
    if(fault==='engine'&&path==='yw-sqlite.wasm'){
      await hold;
      res.writeHead(503,headers).end('offline');
      return true;
    }
  }
});
async function ready(){
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok && window.YWVecMemApp?.db!=null,null,{timeout:45000});
  assert.equal(await page.locator('#boot,#wos-stuck').count(),0);
}
async function failed(stage,reason){
  await page.waitForFunction(stage=>{
    const boot=document.getElementById('boot');
    return boot?.dataset.startupStage===stage&&boot.dataset.startupFailed==='yes';
  },stage,{timeout:30000});
  await page.locator('#wos-stuck .go').waitFor({state:'visible',timeout:5000});
  assert.equal(await page.locator('#wos-stuck .t').textContent(),'餘溫未能啟動');
  const text=await page.locator('#boot .boot-msg[role=alert]').textContent();
  assert.ok(text.startsWith(reason),text);
  assert.equal(await page.locator('#wos-stuck .s').textContent(),text);
  assert.doesNotMatch(await page.locator('#wos-stuck').innerText(),/PRIVATE_|一直打不開嗎|還沒開始執行/);
  assert.equal(await page.locator('#wos-stuck .r button').count(),2);
  const local=page.locator('#wos-stuck #yw-boot-backups');
  assert.equal(await local.count(),stage==='app'?1:0);
  if(stage==='app'){
    assert.equal(await local.textContent(),'備份與還原');
    await local.click();
    const panel=page.locator('#yw-bk');
    await panel.locator('[data-a="file"]').waitFor({state:'visible'});
    assert.equal(await panel.locator('[data-a="exp"],[data-a="cloud"],[data-a="now"]').count(),0);
    await panel.locator('[data-a="x"]').click();
  }
}
async function recover(pos){
  fault='';
  await Promise.all([
    page.waitForEvent('domcontentloaded'),
    page.locator('#wos-stuck .r button').nth(pos).click()
  ]);
  await ready();
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.getSetting('boot-test')),'存檔仍在');
}
try {
  await page.addInitScript(()=>{
    if(window!==top)return;
    // Module preloads can survive a WebKit reload. Exercise the unmodified
    // app and fail once at local storage publication, independent of the cache.
    if(sessionStorage.getItem('test-boot-once')){
      sessionStorage.removeItem('test-boot-once');
      // Simulate the shell arriving after the one-shot failure event.
      // The recorded failure must also work when that event was missed.
      window.addEventListener('warmth:startup-failed',e=>e.stopImmediatePropagation(),
        {capture:true,once:true});
      Object.defineProperty(window,'__yuwenLocal',{configurable:true,set(ctx){
        Object.defineProperty(window,'__yuwenLocal',{value:ctx,writable:true,configurable:true});
        throw new Error('PRIVATE_FIXTURE_DETAILS');
      }});
    }
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1',
      'warmth.create.auto':'off','warmth.ost':'{"on":false}',yowen_session:JSON.stringify({id:'u_boot',login:'local',nick:'測試'})}))localStorage.setItem(k,v);
  });
  // Keep the fixture query across reloads. ?from=intro is stripped by
  // index.html, and a clean signed-out URL goes to the separate login site.
  await page.goto(base+'/index.html?fixture=boot',{waitUntil:'domcontentloaded'});
  await ready();
  await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    db.setSetting('boot-test','存檔仍在');
    await __yuwenLocal.flush();
  });
  fault='engine';
  await page.reload({waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>document.getElementById('boot')?.dataset.startupStage==='engine',null,{timeout:30000});
  await page.locator('#wos-stuck .s').waitFor({state:'visible',timeout:30000});
  assert.match(await page.locator('#wos-stuck .s').textContent(),/正在啟動本機資料庫引擎/);
  release();
  await failed('engine','無法啟動本機資料庫引擎。');
  await recover(0);
  console.log('✓ 引擎延遲後中斷，提示改為具體階段，重新整理後讀回原存檔');
  await page.evaluate(()=>sessionStorage.setItem('test-boot-once','1'));
  await page.reload({waitUntil:'domcontentloaded'});
  await failed('app','開啟餘溫主程式時發生錯誤。');
  // The fault fires after both objects were published. The stored
  // database is readable, but a failed app may never grant write access.
  assert.deepEqual(await page.evaluate(()=>[!!window.YWVecMemApp?.db,!!window.__yuwenLocal,window.__yuwenLocal?.ok]),[true,true,false]);
  // Both 15s watchdogs have expired. Neither may overwrite the cause.
  await page.waitForTimeout(16000);
  await failed('app','開啟餘溫主程式時發生錯誤。');
  await recover(1);
  console.log('✓ 主程式出錯後等待 16 秒仍保留階段，不顯示私密錯誤，略過開場也能讀回原存檔');
} finally { release();await browser.close();srv.close(); }
