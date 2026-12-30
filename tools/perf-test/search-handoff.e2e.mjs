// Exercise the real /search route and worker, with a disposable account only.
// A held response reproduces a logout mid-query even on fast test machines.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,srv,base}=await localBrowser();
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
  const report=await page.evaluate(async()=>{
    const {db}=YWVecMemApp, raw=db.raw;
    const stamp=Date.UTC(2022,6,17), n=3777;
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    db.tx(()=>{
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('r','角色','custom',?,?,?)",
        JSON.stringify({proactiveOff:true}),stamp,stamp);
      db.run("INSERT INTO conversations(id,type,title,members,created_at) VALUES('h','direct','',?,?)",
        JSON.stringify(['r']),stamp);
      db.run("INSERT INTO turns(id,conversation_id,active_variant,created_at) VALUES('tv','h',1,?)",stamp);
      const imported={imported:true,source:'paste'};
    // A large partial tie surrounded by distinct timestamps. Include a
      // range of labels, literal control bytes and more
      // than one worker batch.
      for (let i=1;i<=n;i++) {
        const content=({
          1:'最舊消息',2:'T資料\x1eL跨行\x1eD',3:'特別字幕',4:'刪除排除',5:'撤回排除',6:'舊版排除',
          7:'新版保留',8:'隱藏檢查',9:'例外內容'+'語'.repeat(7000),10:'[0, "資料頁"]',
          11:'\uFEFF標記「🎒」',12:'最後\x00一段'
        })[i]||('頁碼'+i+'。');
        const meta=({3:{...imported,caption:'照片標題',sub:'附加文字'},5:{...imported,recalled:true},8:{hidden:true}})[i]||
          (i%2?imported:{});
        const at=stamp+(i<723?i:i<=3350?723:i);
        db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at,meta,deleted_at,turn_id,variant) VALUES(?,'h','r','text',?,?,?,?,?,?)",
          'h_'+i,content,at,JSON.stringify(meta),i===4?stamp:null,i===6||i===7?'tv':null,i===7?1:0);
      }
    });
    await __yuwenLocal.flush();
    window.queryIds=async(q,extra={})=>{
      const p=new URLSearchParams({q,visibleOnly:'1',indexed:'1',...extra});
      const r=await fetch('/api/conversations/h/search?'+p);
      if(!r.ok) throw Error('search '+r.status);
      return (await r.json()).map(x=>x.id);
    };
    // Preloading waits for the module, so a simultaneous writer pause
    // must not resurrect the previous profile's worker on import.
    const prep=new AbortController();
    const warming=WarmthSearch.prepare('h',prep.signal);
    document.dispatchEvent(new Event('yw:writer-paused'));
    await warming;
    if(raw.chatIndex) throw Error('old preload continued');
    prep.abort();
    const sql=raw.db, prepare=sql.prepare;
    let open=0,stale=0,statements=0;
    sql.prepare=function(q,...rest) {
      const stmt=prepare.call(this,q,...rest);
      if(!q.includes('json_group_array(pos)')) return stmt;
      statements++;
      open++;
      const free=stmt.free;
      let released=false;
      stmt.free=function() {
        if(!released){released=true;open--}
        return free.call(this);
      };
      queueMicrotask(()=>{if(!released) stale++});
      return stmt;
    };
    let oldest;
    try {
      oldest=await queryIds('最舊消息');
      if(!await raw.chatIndex?.ready)throw Error('worker not ready');
    } finally {sql.prepare=prepare}
    const index=raw.chatIndex;
    const hits=await Promise.all([
      queryIds('跨行'),queryIds('照片標題'),queryIds('照片標題',{kind:'text'}),queryIds('附加文字'),
      queryIds('排除'),queryIds('新版保留'),queryIds('隱藏檢查'),queryIds('隱藏檢查',{visibleOnly:'0'}),
      queryIds('例外內容'),queryIds('資料頁'),queryIds('標記「🎒」'),queryIds('最後')
    ]);
    const mismatch=[];
    for (const i of [722,723,724,1024,1729,2241,2753,3265,3350,3351,3777]) {
      const q='頁碼'+i+'。';
      const found=await queryIds(q), direct=await queryIds(q,{indexed:'0'});
      if(found.length!==1||found[0]!=='h_'+i||direct.join()!==found.join()) mismatch.push(i);
    }
    // Drain the exact tie then continue to earlier messages with a day filter.
    const boundary=await queryIds('最舊消息',{after:stamp,until:stamp+3500});
    if(boundary.join()!=='h_1') mismatch.push(1);
    const outlier=db.get("SELECT rowid AS pos FROM messages WHERE id='h_9'").pos;
    // SQL may still need to check the one oversized row. It must not receive
    // obsolete, recalled or deleted records from the worker.
    const includesPrivate=(await index.send({needle:'排除'})).some(id=>id!==outlier);
    return {oldest,hits,mismatch,open,stale,statements,includesPrivate,count:index.count};
  });
  assert.deepEqual(report.oldest,['h_1']);
  assert.deepEqual(report.hits,[['h_2'],[],['h_3'],['h_3'],[],['h_7'],[],['h_8'],['h_9'],['h_10'],['h_11'],['h_12']]);
  assert.deepEqual(report.mismatch,[]);
  assert.equal(report.count,3777-4);
  assert.ok(report.statements>0);
  assert.equal(report.open+report.stale,0);
  assert.equal(report.includesPrivate,false);
  console.log('PASS ordered tied and untied pages, full SQL parity, outlier, labels, cursor release');
  // Drop an idle index immediately. With a request in flight keep only
  // the time needed to deliver the answer, even if the policy changes.
  await page.evaluate(async()=>{
    const raw=YWVecMemApp.db.raw, index=raw.chatIndex;
    if(!index || !WarmthFluid.save({...WarmthFluid.config,lowMemory:true}) ||
        raw.chatIndex || !index.closed) throw Error('idle search survived memory pressure');
    WarmthFluid.save({...WarmthFluid.config,lowMemory:false});
    await queryIds('最舊消息');
    const active=raw.chatIndex, deliver=active.worker.onmessage;
    active.worker.onmessage=event=>{
      active.worker.onmessage=deliver;
      if(!WarmthFluid.save({...WarmthFluid.config,lowMemory:true}) ||
         active.closed || !active.pending.size) throw Error('active search lost');
      deliver(event);
    };
    const result=await queryIds('最舊消息');
    if (result.join()!=='h_1') throw Error('result lost while trimming');
  });
  await page.waitForFunction(()=>!YWVecMemApp.db.raw.chatIndex,null,{timeout:6000});
  assert.deepEqual(await page.evaluate(async()=>{
    WarmthFluid.save({...WarmthFluid.config,lowMemory:false});
    return queryIds('最舊消息');
  }),['h_1']);
  console.log('PASS memory pressure drops idle and speculative state without losing a requested answer');
  await page.evaluate(()=>{
    const index=YWVecMemApp.db.raw.chatIndex, got=index.worker.onmessage;
    index.worker.onmessage=e=>{window.deliver=()=>got(e)};
    window.outstanding=queryIds('最舊消息');
  });
  await page.waitForFunction(()=>!!window.deliver,null,{timeout:8000});
  const result=await page.evaluate(async()=>{
    const raw=YWVecMemApp.db.raw,index=raw.chatIndex;
    document.dispatchEvent(new Event('yw:owner-leaving'));
    deliver();
    const ids=await outstanding;
    return {ids,closed:index.closed,pending:index.pending.size,cached:!!raw.chatIndex};
  });
  assert.deepEqual(result,{ids:[],closed:true,pending:0,cached:false});
  assert.deepEqual(errors,[]);
  console.log('PASS owner change terminates worker, clears pending callbacks and suppresses late fallback');
}finally{await browser.close();srv.close()}
