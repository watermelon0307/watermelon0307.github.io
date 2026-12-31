// Only an isolated localBrowser profile. Keep the original records in a
// second page with no app scripts so reloads cannot change the test image.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv,context}=await localBrowser({width:390,height:844},[],{
  // Ephemeral WebKit contexts cannot commit Blob records on Linux.
  // An empty user data path gives every run a new temporary profile.
  persistentWebKit:true,mobileTouch:true,serve(req,res,path){
    // A local profile returns through the welcome gate on reload. Use
    // its normal return URL here, without loading a 3D scene in this test.
    if(path==='intro'){
      res.writeHead(302,{location:'/index.html?from=intro'}).end();
      return true;
    }
    if(path!=='fixture-records.html')return;
    res.writeHead(200,{'content-type':'text/html'}).end('<!doctype html><title>Test storage</title>');
    return true;
  }
});
const errors=[];
page.on('pageerror',e=>errors.push(e.name));
try{
  await page.addInitScript(()=>{
    if(top!==window||location.pathname!=='/index.html')return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {}},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    const id='u_profile_fixture';
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id,login:id,nick:'測試'})
    }))localStorage.setItem(key,value);
    const open=IDBFactory.prototype.open,tx=IDBDatabase.prototype.transaction;
    const stats=window.storageTest={writes:0};
    IDBFactory.prototype.open=function(name,...args){
      if(/^yuwen-html(?:~|$)/.test(name))stats.name??=name;
      return open.call(this,name,...args);
    };
    IDBDatabase.prototype.transaction=function(stores,mode,...rest){
      if(this.name===stats.name){
        if(mode==='readwrite')stats.writes++;
        if(!stats.link)stats.link=this;
      }
      return tx.call(this,stores,mode,...rest);
    };
  });
  async function open(){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>document.getElementById('boot')?.dataset.startupFailed==='yes'||
      (window.__yuwenLocal&&window.YWVecMemApp?.db&&window.WarmthOS),null,{timeout:45000});
  }
  await open();
  const info=await page.evaluate(async()=>{
    if(!__yuwenLocal.ok)throw Error('No blank save');
    const saved=await fetch('/api/settings/voice',{method:'PUT',headers:{'content-type':'application/json'},
      body:JSON.stringify({elevenlabsKey:'local-fixture'})});
    if(!saved.ok)throw Error('No device setting');
    const raw=YWVecMemApp.db;
    raw.setSetting('integrity-test','原有備註');
    await __yuwenLocal.flush();
    const path='/data/uploads/test-damage.png';
    const bytes=new Uint8Array([18,1,9,104]);
    await __yuwenLocal.put(path,bytes);
    __yuwenLocal.files.set(path,bytes);
    await __yuwenLocal.backupNow();
    const manual=(await __yuwenLocal.backups()).find(item=>item.reason==='manual');
    if(!manual)throw Error('Manual backup missing');
    return {path,key:raw.raw.key,name:storageTest.name,backup:manual.id};
  });
  assert.match(info.name,/^yuwen-html(?:~|$)/);
  const blank=base+'/fixture-records.html';
  await page.goto(blank);
  const snap=await context.newPage();
  await snap.goto(blank);
  await snap.evaluate(async info=>{
    const db=await new Promise((resolve,reject)=>{
      const req=indexedDB.open(info.name);
      req.onupgradeneeded=()=>req.transaction.abort();
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    const read=()=>new Promise((resolve,reject)=>{
      const tx=db.transaction('files'),store=tx.objectStore('files');
      const keys=store.getAllKeys(),values=store.getAll();
      tx.oncomplete=()=>resolve(new Map(keys.result.map((k,i)=>[k,values.result[i]])));
      tx.onabort=()=>reject(tx.error);
    });
    const base=await read(),data=base.get(info.key);
    if(!(data?.byteLength>10000)||!base.get('/data/secret.key')||!base.has(info.path))
      throw Error('Incomplete initial image');
    // Compare the entire temporary store in this isolated page, even
    // after pagehide. Do not print or return a key, database or credential.
    let before;
    window.unchanged=async()=>{
      const snapshot=async()=>{
        const result=[];
        for(const [key,value] of await read()){
          let bytes=value instanceof Blob?await value.arrayBuffer():value;
          if(bytes instanceof Uint8Array||bytes instanceof ArrayBuffer)
            bytes=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)));
          result.push([key,bytes]);
        }
        return JSON.stringify(result);
      };
      if(before==null){before=await snapshot();return;}
      const equal=before===await snapshot();
      before=null;
      return equal;
    };
    window.replace=mode=>new Promise((resolve,reject)=>{
      const tx=db.transaction('files','readwrite'),store=tx.objectStore('files');
      const records=new Map(base);
      if(mode==='empty')records.set(info.key,new Uint8Array(0));
      if(mode==='nil')records.set(info.key,null);
      if(mode==='root'){
        // This is still a page-aligned SQLite image with a valid header.
        const broken=new Uint8Array(data);
        broken[100]=0;
        records.set(info.key,broken);
      }
      if(mode==='device'){
        const key=[...records.keys()].find(k=>Array.isArray(k)&&k[0]==='yw:device-settings');
        records.set(key,new Uint8Array([1]));
      }
      if(mode==='object')records.set(info.key,{type:'invalid'});
      if(mode==='blob')records.set(info.key,new Blob([data]));
      if(mode==='attachment')records.set(info.path,new Blob([base.get(info.path)]));
      if(mode==='corrupt')records.set(info.key,new Uint8Array(4096));
      if(mode==='missing')records.delete('/data/secret.key');
      if(mode==='orphan')records.delete(info.key);
      if(mode==='key')records.set('/data/secret.key',new Uint8Array(1));
      if(mode==='keyBlob')records.set('/data/secret.key',new Blob([base.get('/data/secret.key')]));
      if(mode==='torn')records.set(info.key,new Uint8Array(data).slice(0,-4096));
      if(mode==='badPhoto')records.set(info.path,[18,1,-1,104]);
      if(mode==='array')records.set(info.path,[18,1,9,104]);
      if(mode==='legacy')records.set(info.key,new Uint8Array(data).buffer);
      store.clear();
      for(const [k,v] of records)store.put(v,k);
      tx.oncomplete=()=>resolve();
      tx.onabort=()=>reject(tx.error);
    });
  },info);
  const intact=new Set(['blob','keyBlob','legacy','array','attachment','normal']);
  const damaged=['empty','object','nil','corrupt','torn','orphan','missing','key','badPhoto','device'];
  for(const mode of [...intact,...damaged]){
    await snap.evaluate(mode=>replace(mode),mode);
    await snap.evaluate(()=>unchanged());
    await open();
    const result=await page.evaluate(async path=>{
      const local=window.__yuwenLocal,raw=window.YWVecMemApp?.db;
      const message=raw?.getSetting('integrity-test')==='原有備註';
      const upload=local?.files.get(path)?.join(',')==='18,1,9,104';
      const ok=!!local?.ok;
      const failed=document.getElementById('boot')?.dataset.startupFailed==='yes';
      if(local){
        raw.setSetting('write-probe','試寫');
        await local.flush();
        if(!ok)await local.put('/data/denied',new Uint8Array([1]),true);
      }
      const alert=document.getElementById('yw-notices');
      const notice=/存檔內容異常/.test(alert?.textContent)&&/備份與還原/.test(alert?.textContent);
      const device=/連線設定無法讀取/.test(alert?.textContent);
      return {message,upload,notice,device,ok,failed,writes:storageTest.writes};
    },info.path);
    await page.goto(blank);
    const same=await snap.evaluate(()=>unchanged());
    console.log(mode,JSON.stringify(result),same);
    assert.equal(result.failed,false,mode);
    assert.equal(result.ok,intact.has(mode),mode);
    if(result.ok){
      assert.ok(result.message&&result.upload&&result.writes>0,mode);
      assert.ok(!same,mode);
    }else{
      assert.equal(result.writes,0,mode);
      assert.equal(same,true,mode);
      assert.equal(result.notice,true,mode);
      if(['missing','key','badPhoto','device'].includes(mode))assert.equal(result.message,true,mode);
      if(['missing','key','device'].includes(mode))assert.equal(result.device,true,mode);
    }
  }
  // Recover from both a rejected file and a broken SQLite schema. Use
  // the actual UI and confirmation, including the path before app mount.
  for(const fault of ['empty','root']){
    await snap.evaluate(mode=>replace(mode),fault);
    await snap.evaluate(()=>unchanged());
    await open();
    assert.equal(await page.evaluate(()=>!!window.__yuwenLocal?.ok),false);
    const boot=fault==='root';
    const button=page.locator(boot?'#wos-stuck':'#yw-notices').getByRole('button',{name:'備份與還原'});
    await button.click({timeout:10000});
    const panel=page.locator('#yw-bk');
    const restore=panel.locator('button[data-a="r"][data-id="'+info.backup+'"]');
    await restore.waitFor({state:'visible'});
    if(boot){
      assert.equal(await panel.locator('button[data-a="exp"],button[data-a="cloud"]').count(),0);
      assert.equal(await panel.locator('button[data-a="file"]').count(),1);
    }
    const confirm=async(accept)=>{
      const request=page.waitForEvent('dialog',{timeout:10000}).then(async dialog=>{
        const question=dialog.message();
        await (accept?dialog.accept():dialog.dismiss());
        assert.equal(dialog.type(),'confirm');
        assert.match(question,/無法先備份/);
      });
      await Promise.all([restore.click({timeout:12000}),request]);
    };
    await confirm(false);
    assert.equal(await page.evaluate(()=>storageTest.writes),0);
    assert.equal(await snap.evaluate(()=>unchanged()),true);
    await Promise.all([
      page.waitForNavigation({waitUntil:'domcontentloaded',timeout:40000}),
      confirm(true)
    ]);
    await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady,null,{timeout:45000});
    const restored=await page.evaluate(async path=>{
      const db=YWVecMemApp.db;
      db.setSetting('after-recovery','已復原');
      await __yuwenLocal.flush();
      return [db.getSetting('integrity-test'),__yuwenLocal.files.get(path)?.join(',')];
    },info.path);
    assert.deepEqual(restored,['原有備註','18,1,9,104']);
    await open();
    assert.equal(await page.evaluate(()=>YWVecMemApp.db.getSetting('after-recovery')),'已復原');
    console.log('restored',fault);
  }
  assert.deepEqual(errors,[]);
  console.log('✓ damaged data stays read-only, valid Blob and legacy records reopen, manual recovery persists');
}finally{await browser.close();srv.close();}
