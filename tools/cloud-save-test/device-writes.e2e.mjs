// Write only synthetic values on an isolated loopback origin. No real provider calls.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser();
const errors=[],outbound=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',req=>{if (new URL(req.url()).hostname.endsWith('.fixture.invalid')) outbound.push(req.method());});
try {
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:new URL(location.href).searchParams.get('test-owner')||'u_test',login:'test',nick:'測試'})
    })) localStorage.setItem(k,v);
    const cases=[],seen=new WeakMap();
    const state=window.deviceLab={cases,block:'key'};
    const p=IDBObjectStore.prototype;
    for(const op of ['put','add']){
      const original=p[op];
      p[op]=function(bytes,k){
        const req=original.apply(this,arguments);
        if(this.name!=='files') return req;
        const part=Array.isArray(k)&&k[0]==='yw:device-settings'?'device':
          typeof k==='string'&&k.endsWith('/secret.key')?'key':
          typeof k==='string'&&k.startsWith('sqlite:')?'sqlite':null;
        if(!part) return req;
        const tx=this.transaction;
        if(!seen.has(tx)){
          const row={parts:[],end:'pending'};
          cases.push(row);seen.set(tx,row);
          tx.addEventListener('complete',()=>row.end='commit');
          tx.addEventListener('abort',()=>row.end='abort');
        }
        const row=seen.get(tx);
        row.parts.push(part);
        // Reproduce a late failure. An individual request can succeed while
        // the transaction containing the key, credentials and DB aborts.
        // 存檔會主動 commit()，提交後就不能再 abort()：先讓這一筆的 commit() 不作用，再中止。
        if(state.block===part){tx.commit=()=>{};req.addEventListener('success',()=>tx.abort());}
        return req;
      };
    }
    state.call=async(path,method='GET',body)=>{
      const req={method,headers:{'Content-Type':'application/json'}};
      if(body) req.body=JSON.stringify(body);
      const r=await fetch('/api/'+path,req);
      const data=await r.json();
      if(JSON.stringify(data).includes('fixture-value-')) throw Error('unmasked fixture value');
      return {status:r.status,code:data.code,id:data.id};
    };
    state.read=async()=>{
      const {db}=YWVecMemApp;
      return new Promise((resolve,reject)=>{
        const req=indexedDB.open('yuwen-html');
        req.onerror=()=>reject(req.error);
        req.onsuccess=()=>{
          const storage=req.result;
          const tx=storage.transaction('files','readonly'), files=tx.objectStore('files');
          const key=files.get('/data/secret.key'), device=files.get(['yw:device-settings',db.raw.key]);
          tx.onabort=()=>{storage.close();reject(tx.error);};
          tx.oncomplete=()=>{
            storage.close();
            const data=device.result||{};
            const saved=JSON.parse(data.providers||'[]');
            resolve({key:!!key.result,providers:saved.length,encrypted:!!saved[0]?.apiKey?.startsWith('enc:v1:'),
              localOnly:!JSON.stringify(data).includes('fixture-value-'),sameKey:key.result?.toString()===__yuwenLocal.files.get('/data/secret.key')?.toString()});
          };
        };
      });
    };
    state.summary=()=>{
      const {db,box}=YWVecMemApp;
      const saved=db.getSetting('providers',[]), audio=db.getSetting('voice_keys',{}),image=db.getSetting('image_gen',{}),tools=db.getSetting('mcp_servers',[]);
      return {providers:saved.length,provider:saved.length===1&&box.decrypt(saved[0].apiKey)==='fixture-value-provider',
        selected:saved.length===1&&db.getSetting('default_provider',null)===saved[0].id,
        voice:box.decrypt(audio.fishKey)==='fixture-value-voice',image:box.decrypt(image.apiKey)==='fixture-value-image',
        mcp:tools.length===1&&box.decrypt(tools[0].token)==='fixture-value-tools',note:db.getSetting('ordinary-note',null)};
    };
  });
  let nextOwner='u_test';
  async function open() {
    await page.goto(base+'/index.html?from=intro&test-owner='+encodeURIComponent(nextOwner),{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp?.db && window.WarmthOS?.homeReady,null,{timeout:45000});
  }
  await open();
  const baseline=await page.evaluate(async()=>{
    YWVecMemApp.db.setSetting('ordinary-note','還書');
    await __yuwenLocal.flush();
    return {state:deviceLab.summary(),disk:await deviceLab.read(),aborted:deviceLab.cases.some(t=>t.end==='abort'&&t.parts.includes('key'))};
  });
  assert.equal(baseline.aborted,true);
  assert.equal(baseline.state.note,'還書');
  assert.equal(baseline.disk.key,false);
  console.log('✓ 首次金鑰寫入失敗時，一般 SQLite 資料仍然能保存');
  const provider={name:'本機驗證',kind:'openai',baseUrl:'https://model.fixture.invalid/v1',model:'stub',apiKey:'fixture-value-provider',makeDefault:true};
  const call=(...args)=>page.evaluate(a=>deviceLab.call(...a),args);
  const fail=async(...args)=>{
    const r=await call(...args);
    assert.equal(r.status,507);
    assert.equal(r.code,'DEVICE_SAVE');
    assert.equal(r.id,undefined);
  };
  await fail('providers','POST',provider);
  const first=await page.evaluate(async()=>{
    await __yuwenLocal.flush();
    return {state:deviceLab.summary(),disk:await deviceLab.read(),transactions:deviceLab.cases};
  });
  assert.deepEqual(first.state,baseline.state);
  assert.equal(first.disk.providers,0);
  assert.equal(first.disk.key,false);
  const combined=t=>['key','device','sqlite'].every(x=>t.parts.includes(x));
  assert.ok(first.transactions.some(t=>t.end==='abort'&&combined(t)));
  console.log('✓ 在交易結束前中斷，回傳 507，沒有新服務或孤立的加密設定');
  await page.evaluate(()=>deviceLab.block='');
  const created=await call('providers','POST',provider);
  assert.ok(created.id&&created.status===200);
  const good=await page.evaluate(async()=>({state:deviceLab.summary(),disk:await deviceLab.read(),transactions:deviceLab.cases}));
  assert.equal(good.state.provider,true);
  assert.equal(good.state.selected,true);
  assert.deepEqual(good.disk,{key:true,providers:1,encrypted:true,localOnly:true,sameKey:true});
  assert.ok(good.transactions.some(t=>t.end==='commit'&&combined(t)));
  console.log('✓ 重試只建立一筆服務，首次金鑰、加密設定、SQLite 整筆提交後才回傳成功');
  await page.evaluate(()=>deviceLab.block='device');
  await fail('providers','POST',{...provider,id:created.id,apiKey:'fixture-value-change'});
  await fail('providers/'+created.id,'DELETE');
  await fail('settings/voice','PUT',{fishKey:'fixture-value-voice'});
  await fail('settings/image','PUT',{baseUrl:'https://images.fixture.invalid',model:'fixture',apiKey:'fixture-value-image'});
  await fail('mcp','POST',{name:'測試',url:'https://tools.fixture.invalid',enabled:false,token:'fixture-value-tools'});
  assert.deepEqual(await page.evaluate(()=>deviceLab.summary()),good.state);
  assert.deepEqual(await page.evaluate(()=>deviceLab.read()),good.disk);
  console.log('✓ 更新、刪除與工具金鑰交易失敗時，先前設定和預設模型均保留');
  const parallel=await page.evaluate(async()=>{
    deviceLab.block='';
    return Promise.all([
      deviceLab.call('settings/voice','PUT',{fishKey:'fixture-value-voice'}),
      deviceLab.call('settings/image','PUT',{baseUrl:'https://images.fixture.invalid',model:'fixture',apiKey:'fixture-value-image'}),
      deviceLab.call('mcp','POST',{name:'測試',url:'https://tools.fixture.invalid',enabled:false,token:'fixture-value-tools'})
    ]);
  });
  assert.ok(parallel.every(x=>x.status===200));
  const all={...good.state,image:true,voice:true,mcp:true};
  assert.deepEqual(await page.evaluate(()=>deviceLab.summary()),all);
  assert.deepEqual(await page.evaluate(()=>{
    const files=__yuwenLocal.portableFiles(),db=YWVecMemApp.db;
    const copy=new db.raw.db.constructor(files.get(db.raw.key).slice());
    try {
      return {secret:[...files.keys()].some(k=>k.endsWith('/secret.key')),
        rows:copy.exec("SELECT count(*) FROM settings WHERE key IN ('providers','voice_keys','image_gen','mcp_servers','default_provider')")[0].values[0][0]};
    }finally{copy.close();}
  }),{secret:false,rows:0});
  await open();
  assert.deepEqual(await page.evaluate(()=>deviceLab.summary()),all);
  assert.deepEqual(await page.evaluate(()=>deviceLab.read()),good.disk);
  console.log('✓ 並行保存的四類服務重新開啟後皆可解密。可攜式 SQLite 與檔案清單不含這些設定或金鑰');
  const switchTo=async owner=>{
    nextOwner=owner;
    await open();
    assert.equal(await page.evaluate(()=>YWIdn.account),owner);
  };
  await switchTo('second-owner');
  const empty=await page.evaluate(()=>deviceLab.summary());
  assert.equal(empty.providers,0);
  assert.equal(empty.note,null);
  assert.ok(!empty.voice && !empty.image && !empty.mcp);
  // A different writer has established its own key after this tab's failed
  // first transaction. Never replace that key with the stale in-memory one.
  await page.evaluate(async()=>{
    deviceLab.block='';
    await __yuwenLocal.flush();
    const key=new TextEncoder().encode(btoa('B'.repeat(32)));
    await new Promise((resolve,reject)=>{
      const req=indexedDB.open('yuwen-html');
      req.onerror=()=>reject(req.error);
      req.onsuccess=()=>{
        const storage=req.result,tx=storage.transaction('files','readwrite');
        tx.onabort=()=>{storage.close();reject(tx.error);};
        tx.oncomplete=()=>{storage.close();resolve();};
        tx.objectStore('files').add(key,'/data/secret.key');
      };
    });
  });
  await fail('providers','POST',provider);
  const conflict=await page.evaluate(()=>deviceLab.read());
  assert.ok(conflict.key && !conflict.sameKey && conflict.providers===0);
  await open();
  assert.ok((await page.evaluate(()=>deviceLab.read())).sameKey);
  assert.ok((await call('providers','POST',{...provider,apiKey:'fixture-value-second'})).id);
  const second=()=>page.evaluate(()=>{
    const {db,box}=YWVecMemApp,rows=db.getSetting('providers',[]);
    return rows.length===1 && box.decrypt(rows[0].apiKey)==='fixture-value-second' && !db.getSetting('ordinary-note',null);
  });
  assert.ok(await second());
  console.log('✓ 另一筆交易已經建立不同金鑰時，保留磁碟原值，重新載入後可繼續儲存');
  await switchTo('u_test');
  assert.deepEqual(await page.evaluate(()=>deviceLab.summary()),all);
  await switchTo('second-owner');
  assert.ok(await second());
  console.log('✓ 同一瀏覽器來回切換兩個帳號，各自只讀到本帳號的金鑰與一般資料');
  assert.deepEqual(errors,[]);
  assert.deepEqual(outbound,[]);
} finally {await browser.close();srv.close();}
