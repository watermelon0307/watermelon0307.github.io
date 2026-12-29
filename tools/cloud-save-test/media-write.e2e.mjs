// A fresh account and a private loopback origin. No personal files or paid calls.
// MEDIA_QUOTA=1 exercises a real Chromium origin quota with incompressible
// bytes. WebKit has no CDP quota override, so explicitly exercise a synchronous
// QuotaExceededError there and also check that the real transaction aborted.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,context,base,srv}=await localBrowser();
const quota=process.env.MEDIA_QUOTA==='1', errors=[];
let generated=0;
page.on('pageerror',error=>errors.push(error.message));
try {
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for (const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'test',nick:'測試'})
    })) localStorage.setItem(k,v);
  });
  const webkit=browser.browserType().name()==='webkit';
  const cdp=quota&&!webkit ? await context.newCDPSession(page) : null;
  async function space(mib) {
    const quotaSize=mib*1024*1024;
    await cdp.send('Storage.overrideQuotaForOrigin',{origin:base,quotaSize});
    const result=await cdp.send('Storage.getUsageAndQuota',{origin:base});
    assert.ok(result.overrideActive && result.quota===quotaSize);
  }
  if (cdp) await space(4);
  async function open() {
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp?.db && window.WarmthOS?.homeReady,null,{timeout:45000});
  }
  await open();
  const initial=await page.evaluate(async quota=>{
    const {db}=YWVecMemApp;
    const key='media_probe';
    db.run("INSERT INTO characters(id,name,avatar,kind,pinned,data,created_at,updated_at) VALUES(?,?,?,'custom',0,'{}',1,1)",key,'讀書會','');
    await __yuwenLocal.flush();
    const audio=new Uint8Array(quota?7*1024*1024:173);
    for (let i=0;i<audio.length;i+=65536) crypto.getRandomValues(audio.subarray(i,i+65536));
    audio.set([0x49,0x44,0x33,4,0,0,0,0,0,0]);
    const sound=new Blob([audio],{type:'audio/mpeg'});
    const canvas=document.createElement('canvas');
    canvas.width=canvas.height=16;
    const ctx=canvas.getContext('2d');
    ctx.fillStyle='#216084';
    ctx.fillRect(0,0,16,16);
    const image=await new Promise(ok=>canvas.toBlob(ok));
    const digest=async bytes=>Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes)),v=>v.toString(16).padStart(2,'0')).join('');
    const avatar=()=>db.get('SELECT avatar FROM characters WHERE id=?',key).avatar;
    const list=()=>[...__yuwenLocal.files.keys()].filter(k=>k.startsWith('/data/uploads/')).sort();
    const path={image:'/api/upload',audio:'/api/upload/audio',avatar:'/api/characters/'+key+'/avatar',take:'/api/characters/'+key+'/photos/take'};
    const writes=[],notify=[],dirty=window.__yuwenDirty;
    window.__yuwenDirty=function(k) {
      if (typeof k==='string'&&k.startsWith('/data/uploads/')) notify.push(k);
      return dirty?.apply(this,arguments);
    };
    const state={action:'',writes,notify,list,avatar};
    const proto=IDBObjectStore.prototype;
    for (const op of ['put','add']) {
      const original=proto[op];
      proto[op]=function(bytes,key){
        if (this.name!=='files' || typeof key!=='string' || !key.startsWith('/data/uploads/')) return original.apply(this,arguments);
        const tx=this.transaction, action=state.action;
        const row={key,action,outcome:'pending'};
        writes.push(row);
        // Observe the real event before the app's oncomplete resolves its
        // promise. WebKit may drain microtasks between event listeners.
        tx.addEventListener('complete',()=>row.outcome='commit',true);
        tx.addEventListener('abort',()=>row.outcome=tx.error?.name||'AbortError',true);
        if (action==='quota') {
          state.declined=bytes.byteLength;
          throw new DOMException('controlled failure','QuotaExceededError');
        }
        if (action==='throw') throw new DOMException('controlled failure','DataCloneError');
        const req=original.apply(this,arguments);
        if (action==='abort') tx.abort();
        if (action==='signal') state.ctrl.abort();
        if (action==='restore') {
          // The restore also writes files. Inject this interruption only once.
          state.action='';
          state.restore=__yuwenLocal.restoreFiles(new Map(__yuwenLocal.files));
        }
        if (action==='leave') document.dispatchEvent(new CustomEvent('yw:owner-leaving'));
        if (action==='pause') document.dispatchEvent(new CustomEvent('yw:writer-paused'));
        if (action==='switch') {
          const before=localStorage.getItem('yowen_session');
          localStorage.setItem('yowen_session',JSON.stringify({id:'other',login:'other'}));
          tx.addEventListener('abort',()=>localStorage.setItem('yowen_session',before));
          tx.addEventListener('complete',()=>localStorage.setItem('yowen_session',before));
        }
        if (action==='after-request') req.addEventListener('success',()=>tx.abort());
        return req;
      };
    }
    state.upload=async(kind,extra={})=>{
      const body=new FormData();
      const ctrl=new AbortController();
      state.ctrl=ctrl;
      const {blob=kind==='audio'?sound:image,name=kind==='audio'?'record.mp3':'sample.png'}=extra;
      body.append('file',blob,name);
      const req=kind==='take'?{headers:{'Content-Type':'application/json'},body:JSON.stringify({desc:'窗邊的一盆薄荷'})}:{body};
      const response=await fetch(path[kind],{method:'POST',signal:ctrl.signal,...req});
      const data=await response.json();
      const url=kind==='avatar'?avatar():data.url;
      const row=writes.find(x=>x.key==='/data'+url);
      return {status:response.status,url,code:data.code,error:!!data.error,
        committed:row?.outcome==='commit',published:notify.includes('/data'+url),
        badBody:!response.ok && /\/data\/|\/uploads\/|controlled failure|fixture-only/.test(JSON.stringify(data))};
    };
    window.media=state;
    return {audio:await digest(audio),image:await digest(await image.arrayBuffer()),png:canvas.toDataURL().split(',')[1],count:list().length};
  },quota);
  const upload=(kind,action='')=>page.evaluate(async ([k,a])=>{
    media.action=a;
    return media.upload(k);
  },[kind,action]);
  const snapshot=()=>page.evaluate(()=>({
    files:media.list(),avatar:media.avatar(),notified:media.notify.length,
    writes:media.writes.map(x=>x.outcome),photos:YWVecMemApp.db.get("SELECT count(*) n FROM ai_photos WHERE character_id='media_probe'").n
  }));
  const success=r=>{
    assert.equal(r.status,200,JSON.stringify(r));
    assert.ok(r.committed && r.published && /^\/uploads\/[\w.-]+$/.test(r.url),JSON.stringify(r));
    return r.url;
  };
  const rejected=(r,stale=false)=>{
    assert.equal(r.status,stale?409:507,JSON.stringify(r));
    assert.equal(r.code,stale?'MEDIA_STALE':'MEDIA_SAVE');
    assert.ok(r.error && !r.badBody);
  };
  const saved={};
  assert.equal(initial.count,0);
  if (quota) {
    const r=await upload('audio',webkit?'quota':'');
    rejected(r);
    if (webkit) {
      assert.equal(await page.evaluate(()=>media.declined),7*1024*1024);
      await page.waitForFunction(()=>media.writes[0]?.outcome!=='pending');
    }
    const state=await snapshot();
    assert.deepEqual(state.writes,[webkit?'AbortError':'QuotaExceededError']);
    assert.equal(state.notified,0);
    assert.deepEqual(state.files,[]);
    if (cdp) await space(48);
    saved[success(await upload('audio'))]=initial.audio;
    if (webkit) console.log('✓ WebKit 注入 QuotaExceededError，7 MiB 音訊交易中止，再試成功');
    else console.log('✓ Chromium 4 MiB 空間限制確實拒絕 7 MiB 音訊，解除限制後重試同一檔案成功');
  } else {
    const original=success(await upload('avatar'));
    saved[original]=initial.image;
    for (const action of ['abort','throw','after-request']) {
      for (const kind of ['image','audio','avatar']) {
        const r=await upload(kind,action);
        rejected(r);
        if (kind!=='avatar') assert.equal(r.url,undefined);
        const state=await snapshot();
        assert.equal(state.avatar,original);
        assert.deepEqual(state.files,['/data'+original]);
        assert.equal(state.notified,1);
      }
    }
    console.log('✓ 圖片、頭像、音訊共九次寫入失敗，包含請求成功後交易中斷。舊頭像、檔案與同步通知均未變動');
    for (const action of ['signal','switch']) {
      rejected(await upload('avatar',action),true);
      assert.deepEqual((await snapshot()).files,['/data'+original]);
    }
    console.log('✓ 取消請求與改變登入帳號都會中斷未完成的寫入');
    const invalid=await page.evaluate(async()=>{
      media.action='';
      const uploaded=await media.upload('image',{blob:new Blob(['invalid'],{type:'image/png'})});
      const svg=await media.upload('image',{blob:new Blob(['<svg/>'],{type:'image/svg+xml'})});
      const type=await media.upload('audio',{blob:new Blob(['abc'],{type:'text/plain'})});
      const tooLarge=await media.upload('image',{blob:new Blob([new Uint8Array(5*1024*1024+1)],{type:'image/png'})});
      return [uploaded,svg,type,tooLarge].map(x=>x.status);
    });
    assert.deepEqual(invalid,[400,400,400,400]);
    const race=await page.evaluate(async()=>{
      let resume,entered;
      const gate=new Promise(ok=>resume=ok),seen=new Promise(ok=>entered=ok);
      const read=File.prototype.arrayBuffer;
      File.prototype.arrayBuffer=async function(){
        if (this.name==='slow.png') { entered(); await gate; }
        return read.call(this);
      };
      let timer;
      try {
        const old=media.upload('avatar',{name:'slow.png'});
        await Promise.race([seen,new Promise((_,fail)=>timer=setTimeout(()=>fail(Error('file not read')),5000))]);
        const latest=await media.upload('avatar',{name:'latest.png'});
        resume();
        return {latest,old:await old,current:media.avatar()};
      } finally {
        clearTimeout(timer); resume(); File.prototype.arrayBuffer=read;
      }
    });
    saved[success(race.latest)]=initial.image;
    rejected(race.old,true);
    assert.equal(race.current,race.latest.url);
    console.log('✓ 保留格式與尺寸限制，先選的頭像晚到時仍保留最新一次選擇');
    await context.route('https://images.fixture.invalid/**',async route=>{
      generated++;
      await route.fulfill({status:200,headers:{'Access-Control-Allow-Origin':'*','Content-Type':'application/json'},
        body:JSON.stringify({data:[{b64_json:initial.png}]})});
    });
    assert.equal(await page.evaluate(async()=>(await fetch('/api/settings/image',{method:'PUT',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({baseUrl:'https://images.fixture.invalid/v1',apiKey:'fixture-only',model:'fixture'})})).status),200);
    rejected(await upload('take','after-request'));
    assert.equal((await snapshot()).photos,0);
    saved[success(await upload('take'))]=initial.image;
    assert.equal((await snapshot()).photos,1);
    assert.equal(generated,2);
    console.log('✓ 相簿使用測試替身，儲存失敗不建立照片紀錄，明確重試後一筆');
    const concurrent=await page.evaluate(()=>Promise.all(Array.from({length:8},(_,n)=>media.upload(n%2?'image':'audio'))));
    concurrent.forEach((r,i)=>saved[success(r)]=i%2?initial.image:initial.audio);
    assert.equal(Object.keys(saved).length,11);
    for (const action of ['pause','leave']) rejected(await upload('image',action),true);
    assert.equal((await snapshot()).notified,11);
    console.log('✓ 八次並行上傳各自取得已提交的檔案，分頁移交與帳號離開會停止寫入');
  }
  await page.evaluate(()=>__yuwenLocal.flush());
  if (!quota) {
    rejected(await upload('avatar','restore'),true);
    await page.evaluate(()=>media.restore);
    console.log('✓ 還原開始時撤回未完成的頭像寫入，還原後沿用原有檔案');
  }
  const before=await snapshot();
  assert.deepEqual(before.files,Object.keys(saved).map(x=>'/data'+x).sort());
  await open();
  const restored=await page.evaluate(async()=>{
    const files={};
    for (const key of __yuwenLocal.files.keys()) {
      if (!key.startsWith('/data/uploads/')) continue;
      const url=key.slice('/data'.length),r=await fetch(url);
      if (!r.ok) throw Error('missing file');
      files[url]=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',await r.arrayBuffer())),v=>v.toString(16).padStart(2,'0')).join('');
    }
    const {db}=YWVecMemApp;
    return {files,avatar:db.get("SELECT avatar FROM characters WHERE id='media_probe'").avatar,
      photos:db.all("SELECT url FROM ai_photos WHERE character_id='media_probe'").map(x=>x.url)};
  });
  assert.deepEqual(restored.files,saved);
  assert.equal(restored.avatar,before.avatar);
  assert.equal(restored.photos.length,before.photos);
  assert.ok(restored.photos.every(url=>saved[url]));
  assert.deepEqual(errors,[]);
  console.log('✓ 重新開啟後逐一比對 '+Object.keys(saved).length+' 個檔案的 SHA-256、角色頭像與相簿關聯');
} finally {await browser.close();srv.close();}
