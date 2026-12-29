// Force the connection used by the shipped file store to close, after
// a successful boot. The test uses real SQL, device records and IndexedDB.
import {strict as assert} from 'node:assert';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,browser,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',err=>errors.push(err.name));
try {
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_probe',login:'probe',nick:'測試'})
    })) localStorage.setItem(k,v);
    const orig=IDBDatabase.prototype.transaction;
    const probe=window.probe={attempts:new Set(),writes:0};
    IDBDatabase.prototype.transaction=function(...args){
      const tx=orig.apply(this,args);
      if(this.name.includes('yuwen-html')&&tx.objectStoreNames.contains('files')){
        if(!probe.other)probe.current=this;
        if(probe.closed&&!probe.other){
          probe.attempts.add(this);
          if(tx.mode==='readwrite')probe.writes++;
        }
      }
      return tx;
    };
  });
  async function open(value){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady&&window.__yuwenLocal?.ok&&window.YWVecMemApp?.db,null,{timeout:45000});
    if(value)assert.equal(await page.evaluate(()=>YWVecMemApp.db.getSetting('lost-write')),value);
    await page.evaluate(async()=>{
      const {db}=YWVecMemApp;
      db.setSetting('lost-write','確認儲存');
      db.setSetting('voice_keys',{slot:'synthetic-device-record'});
      await __yuwenLocal.flush();
      if(!db.raw.savedBytes)throw Error('unconfirmed baseline');
      probe.old=probe.current;
    });
  }
  async function drop(mode){
    const report=await page.evaluate(async mode=>{
      const local=__yuwenLocal, {db}=YWVecMemApp;
      // Simulate a concurrent import or update before receiving the close.
      if(mode==='device'||mode==='conflict'||mode==='secret'){
        probe.other=true;
        await new Promise((resolve,reject)=>{
          const tx=probe.old.transaction('files','readwrite'),store=tx.objectStore('files');
          tx.oncomplete=resolve;
          tx.onabort=()=>reject(tx.error);
          if(mode==='device')store.put({slot:'other-device'},['yw:device-settings',db.raw.key]);
          if(mode==='secret')store.put(new Uint8Array(32),'/data/test/secret.key');
          if(mode==='conflict'){
            db.setSetting('lost-write','另一份較新存檔');
            store.put(db.raw.exportSnapshot(),db.raw.key);
          }
        });
        probe.other=false;
      }
      probe.old.close();
      probe.closed=true;
      probe.old.dispatchEvent(new Event('close'));
      const disconnected=!local.ok;
      if(mode==='owner')localStorage.setItem('yowen_session',JSON.stringify({id:'another'}));
      if(mode==='pause')document.dispatchEvent(new Event('yw:writer-paused'));
      if(mode==='idle')return {disconnected};
      db.setSetting('lost-write','中斷時的修改');
      let rejected=false;
      try {await local.flush();}catch {rejected=true;}
      return {disconnected,rejected,dirty:db.raw.changed&&db.raw.saveFailed};
    },mode);
    assert.ok(report.disconnected,mode);
    if(mode!=='idle')assert.ok(report.rejected&&report.dirty,mode);
    if(['idle','recover'].includes(mode)){
      await page.waitForFunction(()=>__yuwenLocal.ok&&!YWVecMemApp.db.raw.saveFailed&&
        !YWVecMemApp.db.raw.changed&&!document.getElementById('yw-write-failure'),null,{timeout:8000});
      assert.equal(await page.evaluate(()=>probe.attempts.size),1);
      if(mode==='recover')assert.ok(await page.evaluate(()=>probe.writes>0));
    }else{
      await page.waitForTimeout(700);
      const retry=page.locator('#yw-write-failure [data-i]').nth(1);
      await retry.click();
      await page.locator('#yw-write-failure').getByText(/仍無法/).waitFor({timeout:5000});
      const result=await page.evaluate(()=>({
        ok:__yuwenLocal.ok,failed:YWVecMemApp.db.raw.saveFailed,
        attempts:probe.attempts.size,writes:probe.writes
      }));
      assert.equal(result.ok,false,mode);
      assert.equal(result.failed,true,mode);
      assert.equal(result.writes,0,mode);
      if(mode==='owner'||mode==='pause')assert.equal(result.attempts,0,mode);
      else assert.ok(result.attempts>=1,mode);
    }
    console.log('PASS',mode);
  }
  await open();
  // A large gallery must not become a second in-memory gallery on recovery.
  await page.evaluate(()=>new Promise((resolve,reject)=>{
    const tx=probe.old.transaction('files','readwrite');
    tx.oncomplete=resolve;
    tx.onabort=()=>reject(tx.error);
    const files=tx.objectStore('files');
    for(let i=0;i<768;i++)files.put(Uint8Array.of(8),'/uploads/fixture/'+i);
  }));
  await drop('idle');
  await open('確認儲存');
  await drop('recover');
  // Two process losses in the same window must not start a loop.
  await page.evaluate(()=>{
    probe.old=probe.current;
    probe.attempts.clear();
    probe.writes=0;
    probe.old.close();
    probe.old.dispatchEvent(new Event('close'));
  });
  await page.locator('#yw-write-failure').waitFor();
  await page.waitForTimeout(350);
  assert.equal(await page.evaluate(()=>probe.attempts.size),0);
  await page.locator('#yw-write-failure').getByRole('button',{name:'重試儲存'}).click();
  await page.waitForFunction(()=>__yuwenLocal.ok&&!document.getElementById('yw-write-failure'));
  assert.equal(await page.evaluate(()=>probe.attempts.size),1);
  console.log('PASS repeated loss waits for manual recovery');
  await open('中斷時的修改');
  for(const mode of ['conflict','device','secret','pause','owner']){
    await drop(mode);
    await open(mode==='conflict'?'另一份較新存檔':'確認儲存');
  }
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
