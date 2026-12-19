import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';
import kit from '../../yw-sdk.js';
import demo from '../../os/developer/example.mjs';

const app={...demo,sdk:{...demo.sdk,id:'org.example.draft',permissions:[]},html:'<p>第一版</p>\r\n'};
await withAngel(async page=>{
  await page.evaluate(()=>WarmthOS.nav('Developer.html'));
  const f=page.frameLocator('iframe[src*="Developer.html"]').last();
  const main=f.locator('#content');
  const btn=k=>f.locator('[data-do="'+k+'"]');
  await btn('sample').waitFor();
  const upload=p=>f.locator('#upload').setInputFiles({name:'import.json',mimeType:'application/json',buffer:Buffer.from(JSON.stringify(p))});
  await upload({...app,sdk:{...app.sdk,permissions:['contacts.read']}});
  await f.locator('#status:not([hidden])').waitFor();
  assert.equal(await main.evaluate(()=>YWApps.list().length),0);
  await upload(app);
  await f.locator('#source').waitFor();
  await btn('install').click();
  await btn('approve').waitFor();
  assert.equal(await f.locator('dialog code').textContent(),await kit.digest(app));
  await f.locator('#accept').check();await btn('approve').click();await btn('access').waitFor();
  const id=await main.evaluate(()=>YWApps.list().find(m=>m.sdk).id);
  const checks=await main.evaluate(async(_,aid)=>{
    const a=YWApps,k=YWDevKit;
    const item=a.get(aid),pkg=a.exportObj(aid),str=a.exportText(aid);
    const newDoc={...pkg,html:'<p>第二版</p>',sdk:{...pkg.sdk,version:'1.1.0'}};
    const pin=await k.digest(newDoc);
    const save=a.save({id:aid,html:'new'}),removed=a.remove(aid),reverted=a.revert(aid);
    const edited=a.patch(aid,{name:'new'});
    const imported=a.importText(str);
    const ls=Storage.prototype.setItem;
    let failure='';
    try {
      Storage.prototype.setItem=function(key,v) {
        if(key==='warmth.myapps')throw new DOMException('full','QuotaExceededError');
        return ls.call(this,key,v);
      };
      await a.installSDK(newDoc,pin,item.pin);
    }catch(err){failure=err.message;}
    finally{Storage.prototype.setItem=ls;}
    const unchanged=str===a.exportText(aid);
    let mismatch=false;
    try {await a.installSDK(newDoc,pin,'a'.repeat(64));}catch(err){mismatch=err.message==='changed';}
    let partial=false;
    const raw=localStorage.getItem('warmth.myapp.'+aid);
    try{
      localStorage.setItem('warmth.myapp.'+aid,JSON.stringify({html:pkg.html}));
      partial=a.get(aid)===null;
    }finally{localStorage.setItem('warmth.myapp.'+aid,raw);}
    return [save.ok,!!removed,!!reverted,!!edited,imported.ok,failure,unchanged,mismatch,partial,a.list().length];
  },id);
  assert.deepEqual(checks,[false,false,false,false,false,'storage',true,true,true,1]);
  assert.equal(await page.evaluate(()=>sim.calls),0);
  console.log('real JSON file import, undeclared tool blocked, CRLF, user version protection, quota rollback, partial restore');
},{width:360,height:800});
