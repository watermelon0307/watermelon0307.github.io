// Local SQLite + IndexedDB. Inject failures at the source update, COMMIT
// and index transaction. Neither a service account nor a model is required.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'forget_fixture',login:'tester',nick:'測試'})
    }))localStorage.setItem(k,v);
  });
  async function open(){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.ywMind?.pm &&
      window.WarmthOS?.homeReady && window.YWVecMem?._app(),null,{timeout:45000});
  }
  await open();
  const result=await page.evaluate(async()=>{
    const app=YWVecMemApp,{db}=app,V=YWVecMem,now=Date.now();
    V.setCfg({mode:'local'});
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    await V.prune();
    const index=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('warmth-vecmem');
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    const store=(fn,mode='readwrite')=>new Promise((resolve,reject)=>{
      const tx=index.transaction('v',mode);
      const req=fn(tx.objectStore('v'));
      tx.oncomplete=()=>resolve(req?.result);
      tx.onerror=tx.onabort=()=>reject(tx.error);
    });
    const keys=async()=>new Set(await store(s=>s.getAllKeys(),'readonly'));
    const put=async list=>store(s=>{
      for(const k of list) {
        const [cid,type,id]=k.split('|');
        s.put({k,cid,type,id,text:'讀書會的日期',h:3});
      }
    });
    const owner=(cid)=>{
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        cid,cid,JSON.stringify({proactiveOff:true}),now,now);
      room(cid,[cid]);
    };
    const room=(id,members)=>db.run("INSERT INTO conversations(id,type,members,created_at) VALUES(?,?,?,?)",
      id,members.length>1?'group':'direct',JSON.stringify(members),now);
    const message=(conv,id,meta={})=>db.run(
      "INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,'user','text','保留原始對話',?,?)",
      id,conv,JSON.stringify(meta),now);
    const memory=(cid,id,src=null,next=null,content='讀書會的日期')=>db.run(
      "INSERT INTO memories(id,character_id,content,source_message_id,superseded_by,retracted_at,created_at) VALUES(?,?,?,?,?,?,?)",
      id,cid,content,src,next,next?now:null,now);
    const remove=async(cid,id)=>{
      const r=await fetch('/api/memories/'+id+'?hard=1&characterId='+cid,{method:'DELETE'});
      return {status:r.status,...await r.json()};
    };
    const meta=id=>JSON.parse(db.get("SELECT meta FROM messages WHERE id=?",id).meta);
    const total=cid=>db.get("SELECT COUNT(*) AS n FROM memories WHERE character_id=?",cid).n;
    const summary=(cid,sources)=>{
      db.run("INSERT INTO threads(conversation_id,summary,upto_message_at,updated_at) VALUES(?,'近期安排有變',?,?)",cid,now,now);
      db.setSetting('mind:sources:'+cid,sources);
      db.setSetting('mind:ep:'+cid,[{t:'上次約的事有了新進展',at:now,sources},{t:'種子正在發芽',at:now,sources:['other']}]);
    };
    const failures=[];
    // All three faults must leave the original records, flags, events and index intact.
    for(const stage of ['abort','ignore','commit']){
      const id='f_'+stage,src=id+'_s';
      owner(id);
      message(id,src);
      memory(id,id,src);
      summary(id,[src]);
      const snapshot=[id+'|mem|'+id,id+'|msg|'+src];
      await put(snapshot);
      await __yuwenLocal.flush();
      let events=0;
      const off=app.bus.subscribe(ev=>{
        if(ev.scope==='conversation:'+id || ev.type==='memory_change' && ev.characterId===id)events++;
      });
      const exec=db.raw.exec;
      let injected=false;
      if(stage!=='commit'){
        const action=stage==='abort'?"RAISE(ABORT,'fixture')":'RAISE(IGNORE)';
        db.raw.db.exec("CREATE TEMP TRIGGER reject_source BEFORE UPDATE OF meta ON messages WHEN OLD.id='"+src+"' BEGIN SELECT "+action+"; END");
      } else {
        db.raw.exec=function(sql,...args){
          if(sql==='COMMIT' && !injected && total(id)===0){injected=true;throw Error('fixture commit');}
          return exec.call(this,sql,...args);
        };
      }
      let response;
      try{response=await remove(id,id);}
      finally{
        db.raw.exec=exec;
        if(stage!=='commit')db.raw.db.exec('DROP TRIGGER IF EXISTS reject_source');
        off?.();
      }
      const retained=await keys();
      failures.push({stage,status:response.status,memories:total(id),events,
        clean:!meta(src).noMem,index:snapshot.every(k=>retained.has(k)),
        summary:!!db.get("SELECT 1 FROM threads WHERE conversation_id=?",id)});
    }
    const n=240;
    const old=i=>'history_'+String(i).padStart(4,'0');
    const text=i=>'圖書館預約編號 '+String(i).padStart(4,'0');
    const source=i=>'src_'+i;
    const group='readers';
    // The boot pruner may run during this test. A superseded version is
    // never eligible for recall. Keep it in SQLite to exercise the bad
    // cross-character version edge, and protect a real, live vector too.
    const expected=[],kept=['peer|msg|other','peer|mem|active','peer|msg|borrowed'];
    db.tx(()=>{
      owner('reader');
      owner('peer');
      room(group,['reader','peer']);
      message('peer','other');
      message('peer','borrowed');
      message('reader','unrelated');
      message(group,'joint');
      memory('peer','foreign','borrowed',old(1));
      memory('peer','active','borrowed');
      memory('peer','linked','joint');
      memory('reader','wrong_link','borrowed',old(1));
      memory('reader','missing_link','missing',old(1));
      memory('reader','joint_link','joint',old(1));
      memory('reader','repeat_link',source(2),old(2));
      expected.push('reader|msg|borrowed','reader|msg|missing','reader|msg|joint','peer|msg|joint','peer|mem|linked');
      for(let i=0;i<n;i++){
        message('reader',source(i),i===1?{noMem:42,preserve:true}:{preserve:true});
        memory('reader',old(i),source(i),i+1<n?old(i+1):null,text(i));
        expected.push('reader|msg|'+source(i));
        db.run("INSERT INTO footprints(id,character_id,kind,title,detail,created_at) VALUES(?,'reader','memory','測試',?,?)",
          'log_'+i,i%12===0?text(i)+'；'+text(i):'無關項目',now);
      }
      expected.push('reader|mem|'+old(n-1));
      summary('reader',[source(1),source(8)]);
      summary('peer',['other']);
    });
    await put([...kept,'peer|mem|foreign']);
    await V.prune();
    const initial=await keys();
    if(initial.has('peer|mem|foreign')||kept.some(k=>!initial.has(k)))
      throw Error('failed to separate active and superseded peer memories before removal');
    await put(expected);
    await __yuwenLocal.flush();
    const originals={all:db.all,get:db.get,run:db.run};
    const transaction=IDBDatabase.prototype.transaction;
    const metrics={statements:0,vectorWrites:0};
    // sql.js resets total_changes() when it exports a snapshot. Measure the
    // transaction itself, before the scheduled storage write can run.
    const exec=db.raw.exec;
    let a;
    db.raw.exec=function(sql,...args){
      if(sql==='BEGIN')a=originals.get.call(db,"SELECT total_changes() AS n").n;
      if(sql==='COMMIT' && a!==undefined && metrics.changed===undefined)
        metrics.changed=originals.get.call(db,"SELECT total_changes() AS n").n-a;
      return exec.call(this,sql,...args);
    };
    for(const name of Object.keys(originals))db[name]=function(...args){
      metrics.statements++;return originals[name].apply(this,args);
    };
    IDBDatabase.prototype.transaction=function(stores,mode,...args){
      if(stores==='v' && mode==='readwrite')metrics.vectorWrites++;
      return transaction.call(this,stores,mode,...args);
    };
    let response;
    const started=performance.now();
    try{response=await remove('reader',old(n-1));}
    finally{db.raw.exec=exec;Object.assign(db,originals);IDBDatabase.prototype.transaction=transaction;}
    metrics.ms=Math.round(performance.now()-started);
    const after=await keys();
    const logRows=db.all("SELECT detail FROM footprints WHERE character_id='reader' AND kind='memory'");
    const chain={response,metrics,versions:n+4,remaining:total('reader'),other:total('peer'),
      missing:kept.filter(k=>!after.has(k)),stale:expected.filter(k=>after.has(k)).length,
      marked:db.get("SELECT count(*) AS n FROM messages WHERE conversation_id='reader' AND json_extract(meta,'$.noMem')>0 AND json_extract(meta,'$.preserve')=1").n,
      hidden:!!meta('joint').noMem,untouched:!meta('borrowed').noMem&&!meta('unrelated').noMem&&meta(source(1)).noMem===42,
      removed:!db.get("SELECT 1 FROM threads WHERE conversation_id='reader'")&&!db.getSetting('mind:sources:reader',null),
      episodes:db.getSetting('mind:ep:reader',[]).map(x=>x.t),
      peer:!!db.get("SELECT 1 FROM threads WHERE conversation_id='peer'")&&db.getSetting('mind:ep:peer',[]).length===2,
      clean:logRows.filter(x=>x.detail==='（已忘記的事）；（已忘記的事）').length,otherLogs:logRows.filter(x=>x.detail==='無關項目').length};
    // A failed index transaction is reported. A later prune can retry without
    // the removed memory row. The retained chat must never re-enter the index.
    owner('retry');
    message('retry','retry_source');
    memory('retry','pending','retry_source');
    const retryKeys=['retry|msg|retry_source','retry|mem|pending'];
    await put(retryKeys);
    const del=IDBObjectStore.prototype.delete;
    let aborted=false;
    IDBObjectStore.prototype.delete=function(k){
      if(this.name==='v'&&k==='retry|msg|retry_source'&&!aborted){
        aborted=true;this.transaction.abort();throw Error('index interrupted');
      }
      return del.apply(this,arguments);
    };
    let retry;
    try{retry=await remove('retry','pending');}
    finally{IDBObjectStore.prototype.delete=del;}
    const beforePrune=await keys();
    await V.prune();
    const pruned=await keys();
    const recovery={aborted,response:retry,before:retryKeys.filter(k=>beforePrune.has(k)).length,
      after:retryKeys.filter(k=>pruned.has(k)).length,flag:!!meta('retry_source').noMem,active:total('retry')};
    await __yuwenLocal.flush();
    index.close();
    return {failures,chain,recovery};
  });
  await open();
  const reload=await page.evaluate(()=>{
    const {db}=YWVecMemApp;
    return {memories:db.get("SELECT count(*) AS n FROM memories WHERE character_id='reader'").n,
      messages:db.get("SELECT count(*) AS n FROM messages WHERE conversation_id='reader' AND content='保留原始對話' AND json_extract(meta,'$.noMem')>0").n,
      peer:db.all("SELECT id,superseded_by AS next FROM memories WHERE character_id='peer' ORDER BY id"),
      rollback:db.get("SELECT count(*) AS n FROM memories WHERE character_id IN ('f_abort','f_ignore','f_commit')").n};
  });
  console.log(JSON.stringify({browser:browser.version(),...result,reload,errors}));
  assert.deepEqual(errors,[]);
  for(const f of result.failures)assert.deepEqual(f,{stage:f.stage,status:500,memories:1,events:0,clean:true,index:true,summary:true});
  console.log('✓ 來源更新報錯、沒有更新、提交失敗時，原版、出處、摘要和索引都保留，也不會發出刪除通知');
  const {metrics,...chain}=result.chain;
  assert.deepEqual(chain,{response:{status:200,ok:true,affected:244,indexed:true},versions:244,
    remaining:0,other:3,missing:[],stale:0,marked:240,hidden:true,untouched:true,removed:true,
    episodes:['種子正在發芽'],peer:true,clean:20,otherLogs:220});
  assert.ok(metrics.statements<55 && metrics.changed<550 && metrics.vectorWrites===1,JSON.stringify(metrics));
  console.log('✓ 244 個版本一起刪除，群聊出處和舊索引一起處理，保留其他角色的記憶、原訊息與無關紀錄');
  assert.deepEqual(result.recovery,{aborted:true,response:{status:200,ok:true,affected:1,indexed:false},
    before:2,after:0,flag:true,active:0});
  assert.deepEqual(reload,{memories:0,messages:240,rollback:3,peer:[
    {id:'active',next:null},{id:'foreign',next:'history_0001'},{id:'linked',next:null}
  ]});
  console.log('✓ 索引中斷如實回報，後續整理可重試。重新開啟後，原訊息和失敗交易的三段記憶都在');
}finally{
  await browser.close();
  srv.close();
}
