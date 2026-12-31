// Standalone editors, real localStorage/IndexedDB. No account, AI or network storage.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser({width:960,height:720});
const errors=[];
page.on('pageerror',e=>errors.push(e.message.slice(0,120)));
const ready=()=>page.evaluate(()=>document.dispatchEvent(new Event('wos:before-update',{cancelable:true})));
try {
  const mode=process.env.UPDATE_PROJECTS;
  if(!mode||mode==='board') {
    await page.goto(base+'/os/BoardWorkshop.html',{waitUntil:'domcontentloaded'});
    await page.locator('button[data-a="new"]').first().click();
    await page.waitForFunction(()=>window.BGWorkshop?.app?.H);
    assert.equal(await ready(),true);
    // Capture the exact debounce window, then wait for a real readback.
    const changed=await page.evaluate(()=>{
      const app=BGWorkshop.app;
      app.edit('命名',p=>{p.manifest.name='更新前的企劃';});
      return [app.H.dirty(),document.dispatchEvent(new Event('wos:before-update',{cancelable:true}))];
    });
    assert.deepEqual(changed,[true,false]);
    await page.waitForFunction(()=>!BGWorkshop.app.H.dirty());
    assert.equal(await page.evaluate(async()=>(await BGStore.projects.get(BGWorkshop.app.rec.id)).name),'更新前的企劃');
    assert.equal(await ready(),true);
    console.log('Board project pending and durable readback passed');
  }
  if(!mode||mode==='game') {
    await page.goto(base+'/os/GameCreator.html',{waitUntil:'domcontentloaded'});
    await page.locator('#h-blank').click();
    await page.locator('#ask-in').fill('空間不足時的企劃');
    await page.evaluate(()=>{
      const native=Storage.prototype.setItem;
      window.rejectProject='wgc_p_';
      Storage.prototype.setItem=function(key,value){
        if(rejectProject && key.startsWith(rejectProject)) throw new DOMException('quota','QuotaExceededError');
        return native.call(this,key,value);
      };
    });
    await page.locator('#ok').click();
    await page.locator('#pname').waitFor();
    assert.equal(await ready(),false,'a failed initial save must keep the editor open');
    assert.match(await page.locator('#status').innerText(),/無法儲存/);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.wgc_index||'[]').length),0);
    await page.evaluate(()=>{rejectProject='wgc_index';});
    await page.keyboard.press('Control+s');
    assert.equal(await ready(),false,'missing index is not a saved project');
    await page.evaluate(()=>{rejectProject='';});
    await page.keyboard.press('Control+s');
    await page.waitForFunction(()=>JSON.parse(localStorage.wgc_index||'[]').length===1);
    assert.equal(await ready(),true);
    const proof=await page.evaluate(()=>{
      const name=document.querySelector('#pname');
      name.value='重試成功';
      name.dispatchEvent(new Event('change',{bubbles:true}));
      const ok=document.dispatchEvent(new Event('wos:before-update',{cancelable:true}));
      const index=JSON.parse(localStorage.wgc_index);
      const saved=JSON.parse(localStorage.getItem('wgc_p_'+index[0].id));
      return [ok,index.length,index[0].name,saved.name];
    });
    assert.deepEqual(proof,[true,1,'重試成功','重試成功']);
    await page.reload({waitUntil:'domcontentloaded'});
    await page.locator('[data-open]').first().click();
    assert.equal(await page.locator('#pname').inputValue(),'重試成功');
    console.log('Creation failure, missing index, rename, reload and retry passed');
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();srv.close();}
