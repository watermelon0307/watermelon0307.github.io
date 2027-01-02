// A missing optional index must never make SQLite fold the whole room
// synchronously or show data from an earlier profile.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
let mode='error',release;
const held=new Promise(resolve=>{release=resolve;});
const loads=[];
const {browser,page,srv,base}=await localBrowser(undefined,[],{async serve(req,res,path){
  if(!path.endsWith('os/chat-search-index.mjs'))return;
  loads.push(req.url);
  if(mode==='slow'){
    await new Promise(resolve=>setTimeout(resolve,360));
    return;
  }
  if(mode==='stall')await held;
  res.writeHead(503,{'Cache-Control':'no-store'}).end();
  return true;
}});
const errors=[];
page.on('pageerror',e=>errors.push(e.message));
try {
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    localStorage.setItem('warmth.fluid.v1',JSON.stringify({mode:'fast',preload:true}));
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_index',login:'test',nick:'測試'})
    }))localStorage.setItem(k,v);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady&&WarmthOS.visible,
    null,{timeout:45000});
  assert.equal(loads.length,0,'index fetched at startup');
  const n=Number(process.env.SEARCH_FALLBACK_ROWS||16384);
  assert.ok(Number.isSafeInteger(n)&&n>=9000);
  const first=await page.evaluate(async n=>{
    const {db}=YWVecMemApp, stamp=Date.UTC(2022,6,17);
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    window.stamp=stamp;
    db.tx(()=>{
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('r','角色','custom',?,?,?)",
        JSON.stringify({proactiveOff:true}),stamp,stamp);
      for(const id of ['h','other'])
        db.run("INSERT INTO conversations(id,type,title,members,created_at) VALUES(?,'direct','',?,?)",id,'["r"]',stamp);
      db.run("INSERT INTO turns(id,conversation_id,active_variant,created_at) VALUES('tv','h',1,?)",stamp);
      db.run(`WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<?)
        INSERT INTO messages(id,conversation_id,sender,kind,content,created_at,variant,meta)
        SELECT 'h'||i,'h','r','text',?||i,?+CASE WHEN i BETWEEN 5 AND 5900 THEN 5 ELSE i END,0,'{}' FROM seq`,
        n,'昨夜的雨停了。'.repeat(10),stamp);
      db.run(`INSERT INTO messages(id,conversation_id,sender,kind,content,created_at,variant,meta)
        VALUES('foreign','other','r','text','關鍵',?,0,'{}')`,stamp+10000);
      db.run("UPDATE messages SET content='關鍵' WHERE id IN ('h1','h2','h3','h4','h5','h100','h3000','h5900','h7000','h8000')");
      db.run("UPDATE messages SET meta=? WHERE id='h3'",'{"hidden":true}');
      db.run("UPDATE messages SET meta=? WHERE id='h100'",'{"recalled":true}');
      db.run("UPDATE messages SET meta=? WHERE id='h7000'",'{');
      db.run("UPDATE messages SET deleted_at=? WHERE id='h8000'",stamp);
      db.run("UPDATE messages SET turn_id='tv' WHERE id IN ('h2','h4')");
      db.run("UPDATE messages SET variant=1 WHERE id='h4'");
      db.run("UPDATE messages SET kind='image',meta=? WHERE id='h10'",'{"caption":"行李箱"}');
      db.run("UPDATE messages SET meta=? WHERE id='h5901'",'{"sub":"舊字幕"}');
    });
    await __yuwenLocal.flush();
    const read=db.all;
    const stats=window.stats={pages:0,full:0,reads:0,max:0};
    db.all=function(sql,...args){
      const t=performance.now(), result=read.call(this,sql,...args);
      if(sql.includes('yw_contains(')){
        ++stats.reads;
        stats.max=Math.max(stats.max,Math.round(performance.now()-t));
        if(sql.includes('SELECT m.* FROM messages m')&&!sql.includes('m.rowid IN'))++stats.full;
        if(sql.includes('AS MATERIALIZED')) {
          ++stats.pages;
          if(window.interrupt){
            const next=window.interrupt;
            window.interrupt=null;
            queueMicrotask(next);
          }
        }
      }
      return result;
    };
    window.query=async (q,extra={},signal)=>{
      const p=new URLSearchParams({q,visibleOnly:'1',indexed:'1',...extra});
      const r=await fetch('/api/conversations/h/search?'+p,{signal});
      if(!r.ok) throw Error('search '+r.status);
      return (await r.json()).map(x=>x.id);
    };
    const ids=await query('關鍵');
    return {ids,...stats};
  },n);
  console.log({n,first,loads:loads.length});
  assert.deepEqual(first.ids,['h5900','h3000','h5','h4','h1']);
  assert.equal(first.full,0,'unbounded SQL after an import error');
  assert.ok(first.pages>8);
  assert.equal(loads.length,1);
  const filtered=await page.evaluate(async()=>{
    const tied=await query('關鍵',{after:stamp+5,until:stamp+6});
    const caption=await query('行李箱',{kind:'image',after:stamp,until:stamp+6});
    const sub=await query('舊字幕',{after:stamp+5901,until:stamp+5902});
    return {tied,caption,sub};
  });
  assert.deepEqual(filtered,{tied:['h5900','h3000','h5'],caption:['h10'],sub:['h5901']});

  // A hanging transfer is shared by all callers. One cancellation must
  // not cancel the other searches, and no query should wait for the server.
  mode='stall';
  const prior=loads.length;
  const stalled=await page.evaluate(async()=>{
    dispatchEvent(new Event('online'));
    const a=new AbortController(),b=new AbortController();
    const one=WarmthSearch.indexModule(a.signal);
    const two=WarmthSearch.prepare('h',b.signal);
    const three=query('關鍵',{after:stamp,until:stamp+5});
    const four=query('行李箱',{kind:'image',after:stamp,until:stamp+6});
    a.abort();
    const stopped=await one;
    let timer;
    const deadline=new Promise(done=>{timer=setTimeout(()=>done('timeout'),4000);});
    const answers=await Promise.race([Promise.all([three,four]),two.then(()=>'blocked'),deadline]);
    await Promise.race([two,deadline]);
    clearTimeout(timer);
    b.abort();
    return {stopped,answers};
  });
  assert.deepEqual(stalled,{stopped:null,answers:[['h4','h1'],['h10']]});
  assert.equal(loads.length,prior+1);
  // Confirmed failures change the module fragment, not the HTTP address.
  const asset='/os/chat-search-index.mjs';
  assert.deepEqual(loads,Array(prior+1).fill(asset));
  // Restored SQLite databases can include integers outside JS's exact
  // range. Keep the page boundary and the candidate ids lossless.
  const wide=await page.evaluate(async n=>{
    const db=YWVecMemApp.db;
    db.tx(()=>{
      db.run("UPDATE messages SET rowid=9007199254740993,content='邊界' WHERE id=?",'h'+(n-191));
      db.run("UPDATE messages SET rowid=9007199254740994,content='邊界' WHERE id=?",'h'+(n-192));
    });
    const result=await query('邊界',{after:stamp+n-255,until:stamp+n+1});
    db.tx(()=>{
      db.run("UPDATE messages SET rowid=?,content='測試' WHERE id=?",n-191,'h'+(n-191));
      db.run("UPDATE messages SET rowid=?,content='測試' WHERE id=?",n-192,'h'+(n-192));
    });
    return result;
  },n);
  assert.deepEqual(wide,['h'+(n-191),'h'+(n-192)]);
  const cancelled=await page.evaluate(async()=>{
    const before=stats.pages;
    const controller=new AbortController();
    window.interrupt=()=>controller.abort();
    const result=await query('關鍵',{},controller.signal).catch(e=>{
      if(e.name!=='AbortError')throw e;
      return [];
    });
    return {result,pages:stats.pages-before};
  });
  assert.deepEqual(cancelled.result,[]);
  assert.ok(cancelled.pages>0&&cancelled.pages<=4,'cancellation ignored');
  const edit=await page.evaluate(async n=>{
    // Only the second revision may be shown, including a hit inserted
    // *above* the page the reader already passed.
    const db=YWVecMemApp.db;
    window.interrupt=()=>db.run("UPDATE messages SET content=? WHERE id=?",'關鍵已改','h'+n);
    return await query('關鍵');
  },n);
  assert.deepEqual(edit,['h'+n,...first.ids]);
  const edits=await page.evaluate(async()=>{
    const db=YWVecMemApp.db;
    let changes=0;
    window.interrupt=function midway(){
      ++changes;
      db.run("UPDATE messages SET content=? WHERE id='h11'",'變動'+changes);
      if(changes===1)window.interrupt=midway;
    };
    const r=await fetch('/api/conversations/h/search?'+new URLSearchParams({q:'關鍵',visibleOnly:'1'}));
    return {changes,status:r.status};
  });
  assert.deepEqual(edits,{changes:2,status:409});
  const change=await page.evaluate(async()=>{
    const before=stats.pages;
    window.interrupt=()=>document.dispatchEvent(new Event('yw:writer-paused'));
    const rows=await query('關鍵');
    return {rows,pages:stats.pages-before,unbounded:stats.full};
  });
  assert.deepEqual(change.rows,[]);
  assert.equal(change.unbounded,0);
  assert.ok(change.pages>0&&change.pages<=4,'read continued after a profile change');
  // Keep the old request hung throughout recovery. Its 503 must neither
  // block nor poison the next application-level attempt.
  mode='slow';
  const recovered=await page.evaluate(async()=>{
    dispatchEvent(new Event('online'));
    // Background warming can wait longer than an interactive query. A
    // delayed success stays reusable even if its original scope expired.
    const prep=new AbortController();
    const warming=WarmthSearch.prepare('h',prep.signal);
    document.dispatchEvent(new Event('yw:writer-paused'));
    await warming;
    if(YWVecMemApp.db.raw.chatIndex)throw Error('late preload opened a stale worker');
    prep.abort();
    const code=await WarmthSearch.indexModule();
    return {ready:typeof code?.findPositions==='function',
      same:!!code&&code===(await WarmthSearch.indexModule()),
      rows:await query('關鍵')};
  });
  assert.deepEqual(recovered,{ready:true,same:true,rows:edit});
  const resumed=asset+'?resume='+(prior+1);
  assert.deepEqual(loads,[...Array(prior+1).fill(asset),resumed]);
  release();
  assert.equal(await page.evaluate(async url=>{
    const code=await WarmthSearch.indexModule();
    return code===await import(url);
  },resumed),true);
  assert.equal(loads.length,prior+2,'extra module requests');
  assert.deepEqual(errors,[]);
  console.log('PASS optional module failure, stalled download, cancellation, timestamp ties, visibility, edits, profile handoff and recovery');
}finally{release();await browser.close();srv.close()}
