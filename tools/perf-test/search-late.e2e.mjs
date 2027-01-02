// Hold the real index until SQLite has already yielded to user input.
// No mock search responses, network from a provider or production account.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

let gate, release, loads=0;
const paths=[];
const {browser,page,srv,base}=await localBrowser(undefined,[],{async serve(req,res,path){
  if (!path.endsWith('os/chat-search-index.mjs')) return;
  loads++;
  paths.push(req.url);
  await gate;
}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  await page.exposeFunction('releaseIndex',()=>{release();});
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for (const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_search',login:'test',nick:'測試'})
    })) localStorage.setItem(key,value);
  });
  for (const mode of ['join','edit','cancel','leave','no-index','deep','archive','wide-id']) {
    gate=new Promise(resolve=>{release=resolve;});
    loads=0;
    paths.length=0;
    await page.goto(base+'/index.html?from=intro&round='+mode,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady&&WarmthOS.visible,
      null,{timeout:45000});
    assert.equal(loads,0);
    const result=await page.evaluate(async mode=>{
      const raw=YWVecMemApp.db.raw, db=YWVecMemApp.db, stamp=Date.UTC(2023,1,1);
      if (!db.get("SELECT id FROM conversations WHERE id='late'")) {
        db.tx(()=>{
          db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('z','測試','custom','{}',?,?)",stamp,stamp);
          for (const room of ['late','unrelated']) db.run("INSERT INTO conversations(id,type,title,members,created_at) VALUES(?,'direct','','[\"z\"]',?)",room,stamp);
          db.run("INSERT INTO turns(id,conversation_id,active_variant,created_at) VALUES('tlate','late',1,?)",stamp);
          db.run("WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<24000) "+
            "INSERT INTO messages(id,conversation_id,sender,kind,content,created_at,variant,meta) "+
            "SELECT 'r'||i,'late','z','text',?||i,?+i,0,'{}' FROM seq",'窗外下雨。'.repeat(8),stamp);
          db.run("UPDATE messages SET content='雨過天晴' WHERE id IN ('r1','r8','r9','r10','r11','r12','r13','r14')");
          db.run("UPDATE messages SET turn_id='tlate' WHERE id IN ('r8','r9')");
          db.run("UPDATE messages SET variant=1 WHERE id='r8'");
          db.run("UPDATE messages SET conversation_id='unrelated' WHERE id='r10'");
          db.run("UPDATE messages SET meta=? WHERE id='r11'",'{"recalled":true}');
          db.run("UPDATE messages SET meta=? WHERE id='r12'",'{"hidden":true}');
          db.run("UPDATE messages SET deleted_at=? WHERE id='r13'",stamp);
          db.run("UPDATE messages SET meta='{' WHERE id='r14'");
        });
        await __yuwenLocal.flush();
      }
      // 64 × 192 rows is too far into a 24k conversation, but early
      // for an archive. Keep a match on each side of the current cursor.
      const room=mode==='archive'?'archive':'late';
      if (mode==='archive') {
        db.tx(()=>{
          db.run("INSERT INTO conversations(id,type,title,members,created_at) VALUES('archive','direct','','[\"z\"]',?)",stamp);
          db.run("WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<100000) "+
            "INSERT INTO messages(id,conversation_id,sender,kind,content,created_at,variant,meta) "+
            "SELECT 'h'||i,'archive','z','text',CASE WHEN i IN (1,100000) THEN '雨過天晴' ELSE ?||i END,?+i,0,'{}' FROM seq",
            '午後看海。'.repeat(16),stamp);
        });
        await __yuwenLocal.flush();
      }
      // A SQLite integer outside JS's exact range makes the index decline
      // the request. Preserve the match above the current cursor and read
      // the remainder without returning to the first page.
      if (mode==='wide-id') {
        db.run("UPDATE messages SET rowid=9007199254742001 WHERE id='r24000'");
        await __yuwenLocal.flush();
      }
      const read=db.all, post=Worker.prototype.postMessage, next=WarmthSearch.nextTask;
      let slices=0,batches=0,started=false,ready=false,unbounded=0,direct=0;
      const ctrl=new AbortController();
      db.all=function(sql,...args){
        if (sql.includes('WITH slice AS MATERIALIZED')) slices++;
        if (sql.includes('WITH page AS MATERIALIZED')) direct++;
        if (sql.includes('yw_contains(') && sql.includes('SELECT m.* FROM messages m') && !sql.includes('m.rowid IN')) unbounded++;
        return read.call(this,sql,...args);
      };
      Worker.prototype.postMessage=function(data,...args){
        if (data?.bounded && data.buffers) batches++;
        return post.call(this,data,...args);
      };
      // Resume at the same yield in either engine. Keep the real network
      // timeout, database, worker, revision checks and ownership signals.
      WarmthSearch.nextTask=async function(){
        if (started || !slices || (mode==='deep' && slices<=32) ||
            (mode==='archive' && slices<64)) return next();
        started=true;
        await window.releaseIndex();
        // Observe the original request. Never issue a second import from
        // this test or change the interactive wait budget.
        const end=performance.now()+9000;
        while (!WarmthSearch.loadedIndex && performance.now()<end)
          await new Promise(r=>setTimeout(r,10));
        ready=typeof WarmthSearch.loadedIndex?.findPositions==='function';
        if (mode==='edit') {
          db.run("UPDATE messages SET content='重新修改' WHERE id='r8'");
          db.run("UPDATE messages SET content='雨過天晴' WHERE id='r24000'");
        } else if (mode==='leave') document.dispatchEvent(new Event('yw:writer-paused'));
        else if (mode==='cancel') ctrl.abort();
      };
      // Hold the real response at the server. Only the synchronous choice
      // of queue is observed. Both implementations must actually yield.
      function checkTurn(expected) {
        const host=globalThis.scheduler;
        if(typeof host?.yield!=='function')return;
        const saved=Object.getOwnPropertyDescriptor(host,'yield');
        const native=host.yield;
        let used=false,result;
        try {
          Object.defineProperty(host,'yield',{configurable:true,value(){
            used=true;
            return native.call(host);
          }});
          result=next();
        } finally {
          if(saved)Object.defineProperty(host,'yield',saved);
          else delete host.yield;
        }
        if (used!==expected)throw Error('unexpected boosted search continuation '+used);
        return result;
      }
      if(mode==='join'){
        await checkTurn(true);
        // A second reader will share this import, and must let the browser
        // process an arriving response before the end of a long SQL scan.
        void WarmthSearch.indexModule(ctrl.signal);
        await checkTurn(false);
      }
      let rows;
      const start=performance.now();
      try {
        const res=await fetch('/api/conversations/'+room+'/search?'+new URLSearchParams({q:'雨過天晴',indexed:mode==='no-index'?'0':'1',visibleOnly:'1'}),{signal:ctrl.signal});
        if(!res.ok) throw Error('search status '+res.status);
        rows=(await res.json()).map(x=>x.id);
      } catch (e) {
        if(mode!=='cancel'||e.name!=='AbortError') throw e;
        rows=[];
      } finally {
        db.all=read;
        Worker.prototype.postMessage=post;
        WarmthSearch.nextTask=next;
      }
      if(mode==='join')await checkTurn(true);
      if(mode==='edit')await __yuwenLocal.flush();
      const snapshot=WarmthFluid.snapshot();
      const timing=snapshot['search-load'], recovery=snapshot.searchRecovery||null;
      if(mode==='wide-id'){
        document.dispatchEvent(new Event('yw:owner-leaving'));
        WarmthFluid.countSearchRecovery(true);
        WarmthFluid.note('search-load',12);
        const clean=WarmthFluid.snapshot();
        if(clean['search-load']||clean.searchRecovery)throw Error('search counters survived sign-out');
      }
      return {timing,recovery,rows,ready,batches,slices,direct,unbounded,active:!!raw.chatIndex,ms:Math.round(performance.now()-start)};
    },mode);
    console.log(mode,JSON.stringify(result),paths);
    assert.equal(loads,1);
    assert.equal(result.ready,true);
    assert.equal(result.unbounded,0);
    assert.equal(result.timing.n,1);
    assert.ok(Number.isFinite(result.timing.p50) && result.timing.p50>0);
    const adopted=mode==='join'||mode==='edit'||mode==='archive';
    assert.deepEqual(result.recovery,adopted||mode==='wide-id'||mode==='deep'
      ? {scans:1,adopted:Number(adopted)} : null);
    assert.doesNotMatch(JSON.stringify([result.timing,result.recovery]),/late|雨過天晴|u_search/);
    assert.ok(result.slices>0);
    if(mode==='join'||mode==='edit'){
      assert.deepEqual(result.rows,mode==='join'?['r8','r1']:['r24000','r1']);
      assert.ok(result.batches>0 && result.slices<=8,'late code must help the active query');
    }else if(mode==='archive'){
      assert.deepEqual(result.rows,['h100000','h1']);
      assert.ok(result.slices>=64 && result.slices<68);
      assert.ok(result.batches>0,'a sufficiently early search should pick up the worker');
    }else if(mode==='deep'||mode==='no-index'||mode==='wide-id'){
      assert.deepEqual(result.rows,['r24000','r1']);
      assert.equal(result.batches,0);
      assert.equal(result.slices,125);
      assert.equal(result.direct,mode==='wide-id'?1:0);
    }else{
      assert.deepEqual(result.rows,[]);
      assert.equal(result.batches,0);
      assert.equal(result.active,false);
      assert.ok(result.slices<=4);
    }
    release();
  }
  assert.deepEqual(errors,[]);
  console.log('✓ A delayed index rejoins only a current query, including edit, abort and profile changes');
} finally {release?.();await browser.close();srv.close();}
