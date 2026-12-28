// Exercise the real SQLite history and the existing v1 IndexedDB schema.
// Synthetic, disposable account. No remote embeddings or model access.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const size=Number(process.env.MEMORY_ROWS||3200);
assert(Number.isSafeInteger(size) && size>=800 && size<=100000);
const {browser,page,base,srv}=await localBrowser();
const requests=[],errors=[];
const check=(name,pass)=>assert.equal(pass,true,name);
async function verify(){
  page.on('pageerror',error=>errors.push(error.message));
  page.on('request',r=>{if (/\/embeddings(?:[?#]|$)/.test(r.url())) requests.push(r.method());});
  await page.addInitScript(()=>{
    if(top!==window) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for (const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'mem_pages',login:'pages',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
    const stats=window.pageStats={reads:[],deletes:[],owner:'mem__pages',second:'mem__pages|2'};
    const read=IDBObjectStore.prototype.getAll, keys=IDBIndex.prototype.getAllKeys;
    IDBObjectStore.prototype.getAll=function(range,limit) {
      if (this.name==='v' && String(range?.upper||'').startsWith(stats.owner)) {
        stats.reads.push(limit||Infinity);
        const hook=stats.firstPage;
        stats.firstPage=null;
        hook?.();
      }
      return read.apply(this,arguments);
    };
    IDBIndex.prototype.getAllKeys=function(range,limit) {
      if (this.name==='cid' && range===stats.owner) stats.deletes.push(limit||Infinity);
      return keys.apply(this,arguments);
    };
    window.indexRecord=async(k,op='get')=>{
      const d=await new Promise((res,rej)=>{
        const req=indexedDB.open('warmth-vecmem');
        req.onsuccess=()=>res(req.result);
        req.onerror=()=>rej(req.error);
      });
      try {
        return await new Promise((res,rej)=>{
          const s=d.transaction('v').objectStore('v');
          const req=op==='count'?s.index('cid').count(k):s.get(k);
          req.onsuccess=()=>res(req.result);
          req.onerror=()=>rej(req.error);
        });
      } finally { d.close(); }
    };
  });
  const open=async()=>{
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMem?._app(),null,{timeout:45000});
    await page.evaluate(()=>{
      YWVecMem.setCfg({mode:'local'});
      const {db}=YWVecMem._app();
      db.setSetting('yw:initMode','none');
      db.setSetting('angel:sim',false);
    });
  };
  await open();
  const seeded=await page.evaluate(async size=>{
    const V=YWVecMem, {db}=V._app(), {owner,second}=pageStats;
    const stamp=Date.now()-86400000;
    for (const [cid,id] of [[owner,'pa'],[second,'pb']]) {
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        cid,'角色 '+cid,JSON.stringify({proactiveOff:true}),stamp,stamp);
      db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
        id,JSON.stringify([cid]),stamp+10,stamp+10,stamp);
    }
    db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES('pg','group','',?,?,?,?)",
      JSON.stringify([owner,second]),stamp+10,stamp+10,stamp);
    // Exercise a long timestamp collision plus the transition into the next range.
    db.run(`WITH RECURSIVE seq(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM seq WHERE n<?)
      INSERT INTO messages(id,conversation_id,sender,content,created_at)
      SELECT 'source'||n,'pa','user',CASE WHEN n=? THEN '植物園的黃花風鈴木已經開花'
        ELSE '寫下第'||n||'段閱讀筆記' END, ?+(n>?)*2 FROM seq`,size,size,stamp,size-257);
    const message=(id,room,sender,meta='{}')=>db.run(
      "INSERT INTO messages(id,conversation_id,sender,content,meta,created_at) VALUES(?,?,?,'整理今天的讀書清單',?,?)",id,room,sender,meta,stamp);
    message('pg1','pg',owner);
    message('pg2','pg','user');
    message('pg3','pg',second);
    message('other','pb','user');
    for (const [i,meta] of ['{"recalled":true}','{"noMem":true}','{"forgot":true}','{"visit":false}','{"error":true}','[1]','{'].entries())
      message('hide'+i,'pa','user',meta);
    db.run("INSERT INTO turns(id,conversation_id,active_variant,created_at) VALUES('v','pa',1,?)",stamp);
    for (const i of [0,1]) db.run(`INSERT INTO messages(id,conversation_id,sender,content,turn_id,variant,created_at)
      VALUES(?,'pa','user','小組練習新曲目','v',?,?)`,'branch'+i,i,stamp);
    db.run("INSERT INTO memories(id,character_id,kind,content,created_at) VALUES('pm',?,'event','門口有兩盆綠色植物',?)",owner,stamp);
    db.run("INSERT INTO memories(id,character_id,kind,content,scope,created_at) VALUES('hidden',?,'event','這是私密筆記','me',?)",owner,stamp);
    const all=db.all, measured={pages:0,largest:0}, blocked=new AbortController();
    let probe=false, pages=0;
    db.all=function(sql,...args){
      if (!/m\.rowid AS pos,m\.created_at AS stamp/.test(sql)) return all.call(this,sql,...args);
      if (probe && ++pages===3) throw Error('page unavailable');
      const r=all.call(this,sql,...args);
      measured.pages++;
      measured.largest=Math.max(measured.largest,r.length);
      if (!blocked.signal.aborted) blocked.abort();
      return r;
    };
    try {
      const stop=await V.pending(owner,{signal:blocked.signal}).then(()=>false,e=>/已停止/.test(e.message));
      const interrupt=measured.pages===1 && stop;
      const expected=await V.pending(owner);
      const start=performance.now();
      const progress=[];
      const result=await V.rebuild(owner,p=>{if (p.phase==='local') progress.push(p.done);});
      const milliseconds=Math.round(performance.now()-start);
      const remaining=await V.pending(owner);
      const secondResult=await V.rebuild(second);
      const stored=await indexRecord(owner+'|msg|source'+size);
      const original=V.embedLocal(stored.text);
      const compatible=stored.lv instanceof Float32Array && stored.lv.length===512 &&
        stored.lv.every((v,i)=>Object.is(v,original[i]));
      const absent=await Promise.all(['pg3','other','branch0','hide0','hide1','hide2','hide3','hide4','hide5','hide6']
        .map(id=>indexRecord(owner+'|msg|'+id)));
      const privateRows=absent.every(x=>!x) && !await indexRecord(owner+'|mem|hidden');
      const secret=await indexRecord(second+'|msg|pg1');
      const before=(await V.count(owner)).total;
      // A failed source read must not retire entries still awaiting verification.
      probe=true;
      const refused=await V.rebuild(owner).then(()=>false,e=>e.message==='page unavailable');
      probe=false;
      const intact=before===(await V.count(owner)).total && before===await indexRecord(owner,'count');
      // Keep malformed envelope tests isolated from unrelated startup tasks.
      db.run("UPDATE messages SET meta=? WHERE id IN ('hide5','hide6')",JSON.stringify({noMem:true}));
      await __yuwenLocal.flush();
      return {...measured,interrupt,expected,remaining,result,secondResult,compatible,privateRows,
        isolated:!secret,refused,intact,milliseconds,progress:progress.length>3 &&
          progress.every((n,i)=>!i || n>=progress[i-1]) && progress.at(-1)===size+4};
    } finally { db.all=all; }
  },size);
  console.log('Scoped memory pages',seeded);
  assert.equal(seeded.expected,size+3);
  assert.equal(seeded.remaining,0);
  assert.equal(seeded.result.msg,size+3);
  assert.equal(seeded.result.mem,1);
  assert.equal(seeded.secondResult.total,3);
  assert(seeded.pages>size/128 && seeded.largest===128);
  for (const key of ['interrupt','compatible','privateRows','isolated','refused','intact','progress']) check(key,seeded[key]);
  if (process.env.MEMORY_CONTROL==='1') {
    await open();
    await (await import('./memory-control.mjs')).checkMemoryControl(page,size);
    return;
  }
  if (size>=2048) {
    await open();
    const warmed=await page.evaluate(async size=>{
      const V=YWVecMem, app=V._app(), {reads,owner}=pageStats, f=WarmthFluid;
      const room=id=>V.prepare(id,new AbortController().signal);
      f.save({mode:'eco'});
      const quiet=!await room('pa');
      f.save({mode:'fast',preload:true});
      const restricted=!await room('pg') && !await room('pb') && !await room('not-found');
      V.setEnabled(owner,false);
      const refused=!await room('pa');
      V.setEnabled(owner,true);
      const empty=reads.length===0;
      const c=new AbortController();
      pageStats.firstPage=()=>c.abort();
      const stopped=!await V.prepare('pa',c.signal) && reads.length===1;
      const off=new AbortController();
      pageStats.firstPage=()=>V.setEnabled(owner,false);
      const changed=!await V.prepare('pa',off.signal) && reads.length===2;
      V.setEnabled(owner,true);
      const controller=new AbortController();
      let demand;
      const q='植物園的黃花風鈴木已經開花';
      pageStats.firstPage=()=>{
        demand=V.search(owner,q,{conversation:'pa',types:['msg'],localOnly:true});
        controller.abort();
      };
      const start=performance.now();
      const ready=await V.prepare('pa',controller.signal);
      const results=await demand;
      const oneReader=results?.[0]?.id==='source'+size && reads.length-2===Math.floor((size+4)/192)+1;
      const duration=Math.round(performance.now()-start);
      // A different view can cancel a completed preview. It cannot evict a
      // promoted cache used by real chat. Verify the actual 2.8 s note path.
      const begin=performance.now();
      const note=await V.note(app,{id:owner},{type:'direct',id:'pa'},[
        {id:'current',sender:'user',kind:'text',content:'還記得植物園的黃花風鈴木嗎？',createdAt:Date.now()}
      ]);
      const latency=Math.round(performance.now()-begin);
      const recalled=note.includes('黃花風鈴木') && !await room('pa');
      return {quiet,restricted,refused,empty,stopped,changed,ready,oneReader,duration,latency,recalled};
    },size);
    console.log('Consent and ownership of index preparation',warmed);
    for (const key of ['quiet','restricted','refused','empty','stopped','changed','ready','oneReader','recalled'])
      check(key,warmed[key]);
  }
  if (size>=2048 && size<=10000) {
    await open();
    const budget=await page.evaluate(async size=>{
      const V=YWVecMem, {db}=V._app(), {reads,owner,second}=pageStats, f=WarmthFluid;
      const room=()=>V.prepare('pa',new AbortController().signal);
      const total=()=>V.count(owner).then(r=>r.total);
      const before=await indexRecord(owner,'count');
      f.save({...f.config,mode:'fast',preload:true,lowMemory:false,saveData:false});
      pageStats.firstPage=()=>f.save({...f.config,lowMemory:true});
      const stopped=!await room() && reads.length===1 && !await room();
      f.save({...f.config,lowMemory:false,preload:true});
      const ready=await room();
      const afterPreview=reads.length;
      f.save({...f.config,saveData:true});
      const quiet=!await room();
      // Simulate an IndexedDB read error in the middle of a run. The
      // next request must start over, not use a partial in-memory map.
      pageStats.firstPage=()=>{
        pageStats.firstPage=()=>{throw new Error('second read unavailable');};
      };
      const refused=await total().then(()=>false,e=>e?.message==='second read unavailable');
      const retry=refused && await total()===before;
      const dropped=quiet && reads.length>afterPreview;
      // Reading either room again is free in normal mode. Shrinking the
      // budget keeps only the most recent demand, even before another load.
      f.save({...f.config,saveData:false,preload:true});
      const other=await V.count(second), both=reads.length;
      const warm=await total()===before && (await V.count(second)).total===3 && reads.length===both;
      f.save({...f.config,lowMemory:true});
      const latest=(await V.count(second)).total===3 && reads.length===both;
      const cold=await total()===before && reads.length>both;
      // Hold a real asynchronous history walk open while reading the other
      // room. A second consumer must join the in-use index without rereading.
      const all=db.all;
      let concurrent;
      db.all=function(sql,...args){
        const result=all.call(this,sql,...args);
        if (!concurrent && /m\.rowid AS pos,m\.created_at AS stamp/.test(sql)) {
          const n=reads.length;
          concurrent=Promise.all([V.count(second),total()]).then(([c,count])=>
            c.total===other.total && count===before && reads.length-n===1);
        }
        return result;
      };
      let joined;
      try { joined=await V.pending(owner)===0 && await concurrent; }
      finally { db.all=all; }
      const once=reads.length;
      await V.count(second);
      const released=reads.length>once;
      const hits=await V.search(owner,'植物園的黃花風鈴木已經開花',
        {conversation:'pa',types:['msg'],localOnly:true});
      const preserved=hits[0]?.id==='source'+size && before===size+4 &&
        await indexRecord(owner,'count')===before && await indexRecord(second,'count')===3;
      f.save({...f.config,lowMemory:false,preload:true});
      return {ready,stopped,dropped,retry,warm,latest,cold,joined,released,preserved};
    },size);
    console.log('Idle indexes, claim, concurrent readers and storage after budget changes',budget);
    for (const [key,value] of Object.entries(budget)) check(key,value);
  }
  if (size>=2048 && process.env.MEMORY_UI!=='0') {
    await open();
    await (await import('./memory-open.mjs')).checkVisibleRoom(page,size);
  }
  // Start again with the same local account and empty in-memory indexes.
  await open();
  const reopened=await page.evaluate(async size=>{
    const V=YWVecMem, app=V._app(), {db}=app, {owner,second,reads,deletes}=pageStats;
    const stamp=Date.now()-2000;
    const live='新到圖書館的植物誌',queued='這是修改前的內文';
    const emit=(id,event,content=queued)=>{
      app.bus.publish({type:event,message:{id,content,meta:{},conversationId:'pa',sender:'user',kind:'text',createdAt:stamp}});
    };
    for (const id of ['added','revoked','erased']) {
      db.run("INSERT INTO messages(id,conversation_id,sender,content,created_at) VALUES(?,'pa','user',?,?)",id,queued,stamp);
      emit(id,'message');
    }
    db.run("UPDATE messages SET content=? WHERE id='added'",live);
    db.run("UPDATE messages SET meta=? WHERE id='revoked'",JSON.stringify({noMem:true}));
    db.run("UPDATE messages SET deleted_at=? WHERE id='erased'",stamp);
    const key=id=>owner+'|msg|'+id;
    let saved, start=performance.now();
    do {
      await new Promise(ok=>setTimeout(ok,60));
      saved=await indexRecord(key('added'));
    } while (!saved && performance.now()-start<8000);
    const exact=saved?.text===live && saved.lv.length===512 && !await indexRecord(key('revoked')) && !await indexRecord(key('erased'));
    const cold=reads.length===0;
    start=performance.now();
    const query='植物園的黃花風鈴木已經開花';
    const options={conversation:'pa',types:['msg'],limit:4,localOnly:true};
    const found=await V.search(owner,query,options);
    const first=Math.round(performance.now()-start);
    const bounded=reads.length>=Math.ceil(size/192) && Math.max(...reads)===192;
    const known=(await V.count(owner)).total;
    start=performance.now();
    const secondPass=await V.search(owner,query,options);
    const repeat=Math.round(performance.now()-start);
    const consistent=found[0]?.id==='source'+size && found[0].via==='local' &&
        JSON.stringify(found)===JSON.stringify(secondPass);
    const cross=await V.search(second,query,options);
    const privateScope=cross.length===0 && known===size+5 && (await V.count(second)).total===3;
    const abort=new AbortController();
    const search=V.search(owner,query,{...options,signal:abort.signal});
    abort.abort();
    const stopped=!(await search).length;
    const late=V.search(owner,query,options);
    V.setEnabled(owner,false);
    const optedOut=!(await late).length && !(await V.search(owner,query,options)).length;
    V.setEnabled(owner,true);
    // An authorization lookup failure cannot be treated as implied consent.
    const get=db.get;
    let failClosed;
    db.get=function(sql,...args){
      if (sql.includes('SELECT data FROM characters')) throw Error('preferences unavailable');
      return get.call(this,sql,...args);
    };
    try { failClosed=!(await V.search(owner,query,options)).length; }
    finally { db.get=get; }
    // Simulate the runtime handing ownership to a fresh app while a read is live.
    const oldRequest=V.search(owner,query,options);
    V.attach(Object.create(app));
    const invalidated=!(await oldRequest).length;
    const fetches=reads.length;
    const cleared=await V.clear(owner);
    const clean=reads.length===fetches && deletes.length>=Math.ceil(known/512) &&
        Math.max(...deletes)===512 && cleared===known && !await indexRecord(owner,'count') &&
        await indexRecord(second,'count')===3;
    const original=db.get("SELECT count(*) n FROM messages WHERE conversation_id='pa' AND id LIKE 'source%'").n===size &&
      db.get("SELECT content FROM messages WHERE id=?", 'source'+size).content===query &&
      db.get("SELECT content FROM memories WHERE id='pm'").content==='門口有兩盆綠色植物';
    return {exact,cold,bounded,first,repeat,known,fetches,consistent,privateScope,stopped,optedOut,
      failClosed,invalidated,clean,original,cleared};
  },size);
  console.log('Local index after reload',reopened);
  for (const key of ['exact','cold','bounded','consistent','privateScope','stopped','optedOut','failClosed','invalidated','clean','original'])
    check(key,reopened[key]);
  // The three rows for the second character remain after clearing the
  // first. Feed synthetic vectors through an in-process transport, without
  // any provider credentials or network request.
  const providers=await page.evaluate(async()=>{
    const V=YWVecMem,{second}=pageStats, {llm}=V._app(), f=WarmthFluid;
    const config=V.cfg(), original=window.ywFx, configs=llm.configs, defaultId=llm.defaultId;
    let calls=0;
    try {
      llm.configs=()=>[{id:'unit-test',kind:'openai',name:'測試',apiKey:'local-only',baseUrl:location.origin+'/test'}];
      llm.defaultId=()=>'unit-test';
      window.ywFx=(url,req)=>{
        if (url!==location.origin+'/test/embeddings') throw new Error('unexpected route');
        calls++;
        const input=JSON.parse(req.body).input;
        return Promise.resolve(new Response(JSON.stringify({data:input.map((_,index)=>(
          {index,embedding:[1,index+1,.2]}))})));
      };
      V.setCfg({mode:'auto',model:'sample-a'});
      const first=await V.rebuild(second), noChange=await V.rebuild(second);
      V.setCfg({model:'sample-b'});
      const before=(await V.count(second)).api;
      const next=await V.rebuild(second);
      V.setCfg({model:'sample-a'});
      const old=(await V.count(second)).api;
      V.setCfg({model:'sample-b'});
      f.save({...f.config,lowMemory:true});
      await V.count(pageStats.owner);
      const after=(await V.count(second)).api;
      await V.clear(second);
      const empty=await V.count(second);
      return {first:first.api,noChange:noChange.apiNew,before,next:next.api,old,after,
        empty:empty.api,total:empty.total,calls};
    } finally {
      window.ywFx=original; llm.configs=configs; llm.defaultId=defaultId;
      V.setCfg(config);
    }
  });
  assert.deepEqual(providers,{first:3,noChange:0,before:0,next:3,old:0,after:3,empty:0,total:0,calls:2});
  console.log('Per-model vector counts survive updates, eviction, reload and clear.',providers);
}
try {
  await verify();
  assert.deepEqual(requests,[]);
  assert.deepEqual(errors,[]);
} finally {
  await browser.close();
  srv.close();
}
