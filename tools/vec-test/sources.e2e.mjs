// Confirm permanent deletion against the committed file, not the in-memory
// export. Abort real IndexedDB transactions at put and at request success.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
const errors=[];
page.on('pageerror',err=>errors.push(err.message));
try {
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'durability_fixture',login:'tester',nick:'測試'})
    }))localStorage.setItem(k,v);
  });
  async function open(){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.ywMind?.pm &&
      window.WarmthOS?.homeReady && window.YWVecMem?._app(),null,{timeout:45000});
  }
  await open();
  const result=await page.evaluate(async()=>{
    const app=YWVecMemApp,{db}=app,{raw}=db,now=app.now().getTime();
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    YWVecMem.setCfg({mode:'local'});
    const store=await new Promise((resolve,reject)=>{
      const req=indexedDB.open('yuwen-html');
      req.onsuccess=()=>resolve(req.result);
      req.onerror=()=>reject(req.error);
    });
    const committed=async cid=>{
      const image=await new Promise((resolve,reject)=>{
        const tx=store.transaction('files'),req=tx.objectStore('files').get(raw.key);
        tx.oncomplete=()=>resolve(req.result);
        tx.onabort=()=>reject(tx.error);
      });
      const copy=new raw.db.constructor(image);
      try {
        if(copy.exec("PRAGMA quick_check")[0].values[0][0]!=='ok')throw Error('corrupt');
        return copy.exec("SELECT count(*) FROM memories WHERE character_id='"+cid+"'")[0].values[0][0];
      }finally{copy.close();}
    };
    const seed=async cid=>{
      db.tx(()=>{
        db.run("INSERT INTO characters(id,name,data,created_at,updated_at) VALUES(?,?,?,?,?)",cid,cid,
          JSON.stringify({proactiveOff:true}),now,now);
        db.run("INSERT INTO conversations(id,type,members,created_at) VALUES(?,'direct',?,?)",cid,JSON.stringify([cid]),now);
        db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,'user','text','保留對話','{}',?)",
          'src_'+cid,cid,now);
        db.run("INSERT INTO memories(id,character_id,content,source_message_id,created_at) VALUES(?,?,'讀書筆記',?,?)",
          'fact_'+cid,cid,'src_'+cid,now);
        db.run("INSERT INTO memories(id,character_id,kind,content,created_at) VALUES(?,?,'dream','紙飛機',?)",'dream_'+cid,cid,now);
        db.run("INSERT INTO unresolved(id,character_id,content,created_at,source_message_id) VALUES(?,?,'還書',?,?)",
          'hook_'+cid,cid,now,'src_'+cid);
        db.setSetting('diarylock:'+cid,{opened:['2026-12-11'],attempts:{day:'2026-12-12',wrong:1},quiz:{
          '2026-12-14':{q:'問題一',a:'答案一',sourceId:'fact_'+cid},'2026-12-15':{q:'問題二',a:'答案二',sourceId:'other'}
        }});
        const thoughts={fleeting:[{source:'memory',sourceId:'fact_'+cid},{source:'interest',text:'看書'}],
          lingering:[{source:'hook',sourceId:'hook_'+cid},{source:'memory',sourceId:'other'}]};
        db.run("INSERT INTO inner_state(character_id,data,updated_at) VALUES(?,?,?)",cid,JSON.stringify({thoughts,kept:7}),now);
      });
      try {await raw.flush();} catch(e){throw Error("seed "+cid+" "+e.message);}
    };
    const remaining=cid=>db.get("SELECT count(*) AS n FROM memories WHERE character_id=?",cid).n;
    const caches=cid=>{
      const diary=db.getSetting('diarylock:'+cid,null);
      const doc=JSON.parse(db.get("SELECT data FROM inner_state WHERE character_id=?",cid).data);
      return {dates:Object.keys(diary.quiz).sort(),rights:diary.attempts.wrong===1&&diary.opened[0]==='2026-12-11',
        skipped:doc.kept===7&&doc.thoughts.fleeting.some(x=>x.text==='看書'),
        links:[...doc.thoughts.fleeting,...doc.thoughts.lingering].map(x=>x.sourceId).filter(Boolean)};
    };
    const remove=async(cid,wipe,signal)=>{
      const response=wipe ? await fetch('/api/characters/'+cid+'/memories/wipe',{method:'POST',
        headers:{'Content-Type':'application/json'},body:JSON.stringify({name:cid}),signal}) :
        await fetch('/api/memories/fact_'+cid+'?hard=1&characterId='+cid,{method:'DELETE',signal});
      const body=await response.json();
      return {status:response.status,code:body.code||'',ok:body.ok===true};
    };
    const puts=IDBObjectStore.prototype.put;
    const traces=[],results=[];
    let fault=null;
    IDBObjectStore.prototype.put=function(value,key){
      const action=this.name==='files'&&key===raw.key ? fault : null;
      if(action==='throw')throw new DOMException('fixture','DataCloneError');
      const req=puts.apply(this,arguments);
      if(!action)return req;
      const tx=this.transaction;
      tx.addEventListener('complete',()=>traces.push('commit'));
      tx.addEventListener('abort',()=>traces.push('abort'));
      if(action==='abort')tx.abort();
      // 存檔會主動 commit()，提交後就不能再 abort()：先讓這一筆的 commit() 不作用，再在寫入成功時中止。
      if(action==='success'){tx.commit=()=>{};req.addEventListener('success',()=>tx.abort());}
      if(action==='paused')document.dispatchEvent(new CustomEvent('yw:writer-paused'));
      if(typeof action==='function')action();
      return req;
    };
    try {
      for(const wipe of [false,true]) {
        for(const kind of ['abort','success','throw']){
          const id=(wipe?'wipe_':'hard_')+kind;
          await seed(id);
          const start=await committed(id);
          fault=kind;
          const response=await remove(id,wipe).catch(e=>{throw Error("remove "+id+" "+e.message);});
          const dirty=raw.changed&&raw.saveFailed;
          const queued=!!raw.pendingSave || raw.idleSave!=null;
          const onDisk=await committed(id);
          const live=remaining(id);
          fault=null;
          if(raw.pendingSave)await raw.pendingSave.catch(()=>{});
          try {await raw.flush();} catch(e){throw Error("retry "+id+" "+e.message);}
          const saved=await committed(id);
          const recovered=!raw.saveFailed;
          results.push({id,response,start,onDisk,dirty,queued,live,saved,recovered,caches:caches(id)});
        }
      }
      const races=[];
      for(const kind of ['paused','signal','session']) {
        const id='stale_'+kind;
        await seed(id);
        const ctrl=new AbortController();
        const old=localStorage.getItem('yowen_session');
        fault=kind==='signal'?()=>ctrl.abort():kind==='session'?()=>localStorage.setItem('yowen_session',JSON.stringify({id:'other'})):kind;
        let response;
        try{response=await remove(id,false,ctrl.signal);}
        catch(error){if(error.name!=='AbortError')throw error;response={status:0,code:'AbortError',ok:false};}
        finally{fault=null;localStorage.setItem('yowen_session',old);}
        races.push({kind,response});
        try {await raw.flush();} catch(e){throw Error("recover "+id+" "+e.message);}
      }
      return {results,races,traces};
    }finally{
      IDBObjectStore.prototype.put=puts;
      store.close();
    }
  });
  await open();
  const reload=await page.evaluate(()=>{
    const {db}=YWVecMemApp;
    return db.all("SELECT character_id,kind FROM memories WHERE character_id LIKE 'hard_%' OR character_id LIKE 'wipe_%' ORDER BY character_id")
      .filter(row=>/^(hard|wipe)_(abort|success|throw)$/.test(row.character_id));
  });
  console.log(JSON.stringify({browser:browser.version(),...result,reload,errors}));
  assert.deepEqual(errors,[]);
  assert.equal(result.results.length,6);
  for(const {id,response,start,onDisk,dirty,queued,live,saved,recovered,caches} of result.results){
    assert.deepEqual(response,{status:507,code:'MEMORY_SAVE',ok:false},id);
    assert.equal(queued,false,id+" already attempted its save");
    assert.deepEqual({start,onDisk,dirty,live,saved,recovered},{start:2,onDisk:2,dirty:true,live:1,saved:1,recovered:true},id);
    const wipe=id.startsWith('wipe_');
    assert.deepEqual(caches,{dates:wipe?[]:['2026-12-15'],rights:true,skipped:true,links:wipe?['hook_'+id]:['other']},id);
  }
  for(const {kind,response} of result.races) {
    if(kind==='signal'&&response.status===0)continue;
    assert.deepEqual(response,{status:409,code:'MEMORY_STALE',ok:false},kind);
  }
  assert.ok(result.traces.filter(kind=>kind==='abort').length>=4);
  assert.equal(reload.length,6);
  assert.ok(reload.every(row=>row.kind==='dream'));
  console.log('✓ 永久刪除與清空各 3 種 IndexedDB 寫入故障均回報未保存，原檔完整，重試後重新載入只保留夢境');
  console.log('✓ 同步清理已有來源的話題和日記題目，保留無關資料、解鎖日期和答錯紀錄');
  console.log('✓ 寫入途中暫停、取消或切換帳號，舊請求不會回報成功');
}finally{
  await browser.close();
  srv.close();
}
