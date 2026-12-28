// PERF_ONLY=search PERF_CPU=1 PERF_MSGS=10000 PERF_FIXTURE=sqlite node tools/perf-test/perf.mjs
import assert from 'node:assert/strict';
// Optional repeatable cold-worker benchmark. The page, SQLite database and
// module remain loaded. Use PERF_FIXTURE=sqlite, PERF_MSGS=100000,
// PERF_ONLY=search, PERF_CPU=1, SEARCH_COLD_RUNS=12 [SEARCH_IMPORT=1].
async function coldWorkers(page,cid,n,imported) {
  if(!Number.isInteger(n)||n<1||n>50) throw Error('SEARCH_COLD_RUNS must be 1..50');
  const runs=await page.evaluate(async({cid,n,imported})=>{
    const db=YWVecMemApp.db, times=[];
    if(imported) {
      db.run("UPDATE messages SET meta=? WHERE conversation_id=? AND id GLOB 'perf_*'",
        JSON.stringify({imported:true,source:'paste'}),cid);
      await __yuwenLocal.flush();
    }
    for(let i=0;i<n;i++) {
      db.raw.chatIndex?.close();
      await new Promise(done=>setTimeout(done,80));
      const start=performance.now();
      const hits=await __find('第1則');
      const dt=performance.now()-start;
      if(hits.length!==1 || hits[0].id!=='perf_1' || !await db.raw.chatIndex?.ready)
        throw Error('Cold worker did not resolve the first message');
      times.push(+dt.toFixed(1));
    }
    return times;
  },{cid,n,imported});
  const sorted=runs.slice().sort((a,b)=>a-b);
  const q=p=>sorted[Math.ceil(n*p)-1];
  return {imported,n,p50:q(.5),p75:q(.75),p95:q(.95),runs};
}
export async function verifySearch({p,mf,cid,N,errs,sqlite=false}) {
  if(N<200||(!sqlite&&process.env.PERF_FIXTURE!=='sqlite')) throw Error('需要至少 200 則 SQLite 測試訊息');
  const result=await p.evaluate(async ({cid,N})=>{
    window.__find=async (q,options={},signal)=>{
      const params = new URLSearchParams({q,indexed:'1',...options});
      const r=await fetch('/api/conversations/'+encodeURIComponent(cid)+'/search?'+params,{signal});
      if(!r.ok) throw new Error('search '+r.status);
      return r.json();
    };
    const times=[]; let indexMs = null;
    const samples=Array.from({length:31},(_,i)=>1+(i*47)%Math.floor(N*.4));
    for(const n of samples) {
      const start=performance.now();
      const hits=await __find('第'+n+'則');
      times.push(performance.now()-start);
      if (times.length === 1 && YWVecMemApp.db.raw.chatIndex) {
        const warmAt=performance.now();
        if(!await YWVecMemApp.db.raw.chatIndex.ready) throw Error('索引建立失敗');
        indexMs=+(YWVecMemApp.db.raw.chatIndex.buildMs??(performance.now()-warmAt)).toFixed(1);
      }
      if(hits.length!==1||hits[0].id!=='perf_'+n)throw Error('搜尋結果不符合原文 '+n);
    }
    const cold=+times.shift().toFixed(1);
    times.sort((a,b)=>a-b);
    const q=v=>+times[Math.ceil(times.length*v)-1].toFixed(1);
    return {N,cold,indexMs,n:times.length,p50:q(.5),p95:q(.95),p99:q(.99)};
  },{cid,N});
  console.log('搜尋',result);
  if(process.env.SEARCH_COLD_RUNS) {
    if(N<1536 || process.env.PERF_FIXTURE!=='sqlite') throw Error('Use at least 1536 SQLite test messages');
    result.workers=await coldWorkers(p,cid,Number(process.env.SEARCH_COLD_RUNS),process.env.SEARCH_IMPORT==='1');
    console.log('重建索引後查到第一則訊息（毫秒）',result.workers);
  }
  if(process.env.SEARCH_BASELINE) return result;
  if (N>384) assert.notEqual(result.indexMs,null);
  const checks=await p.evaluate(async ({cid,N})=>{
    const db=YWVecMemApp.db;
    const after=Date.UTC(2019,0,1), until=after+86400000;
    db.tx(()=>{
      db.run('UPDATE messages SET created_at=? WHERE conversation_id=? AND id LIKE ?',
        after+1,cid,'perf_%');
      db.run('UPDATE messages SET content=? WHERE id=?','ａＢＣ　かたかな 調整前','perf_1');
      db.run('UPDATE messages SET content=?,created_at=? WHERE id=?','同日範圍',until,'perf_3');
      db.run('UPDATE messages SET content=?,created_at=? WHERE id=?','同日範圍',after,'perf_2');
      db.run("UPDATE messages SET meta=? WHERE id=?",JSON.stringify({recalled:true}),'perf_4');
    });
    const date={after,until};
    const same=await __find('同日範圍',date);
    const sameTime=await __find('ABC カタカナ',date);
    const folded=await __find('ABC カタカナ');
    await db.raw.chatIndex?.ready;
    const hidden=await __find('第4則');
    db.run('UPDATE messages SET content=? WHERE id=?','調整後','perf_1');
    const old=await __find('調整前');
    const updated=await __find('調整後');
    db.run('UPDATE messages SET deleted_at=? WHERE id=?',Date.now(),'perf_1');
    const deleted=await __find('調整後');
    const mixed=await __find('',date);
    const denied=await fetch('/api/conversations/'+encodeURIComponent(cid)+'/search?after=bad&until=35');
    return [same.length===1&&same[0].id==='perf_2',sameTime[0]?.id==='perf_1',folded[0]?.id==='perf_1',
      !hidden.length,!old.length,updated[0]?.id==='perf_1',!deleted.length,mixed.length===60,
      mixed[0]?.id==='perf_'+N,denied.status===400];
  },{cid,N});
  assert.deepEqual(checks,Array(checks.length).fill(true));
  assert.deepEqual(errs,[]);
  return result;
}

/** Also run in the isolated scroll suite. Keep measurements separate from
 * SQL seeding and IndexedDB flushes. Only counts and timings leave the page. */
export async function verifyLongThread(p,cid,errs) {
  const N=100000;
  const created=await p.evaluate(async({cid,N})=>{
    const db=YWVecMemApp.db;
    const start=Date.now()+1000;
    const phrase='午後散步去看海。';
    db.tx(()=>{
      db.run(`WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<?)
        INSERT INTO messages(id,conversation_id,sender,kind,content,created_at,variant,meta)
        SELECT 'perf_'||i,?, 'user','text','第'||i||'則 '||substr(?,1,(1+i%7)*?),?+i,0,'{}'
        FROM seq`,N,cid,phrase.repeat(7),phrase.length,start);
      db.run('UPDATE conversations SET last_message_at=?,last_read_at=? WHERE id=?',start+N,start+N,cid);
    });
    await __yuwenLocal.flush();
    return db.get("SELECT COUNT(*) AS n FROM messages WHERE conversation_id=? AND id GLOB 'perf_*'",cid).n;
  },{cid,N});
  assert.equal(created,N);
  const measurements=await verifySearch({p,cid,N,errs,sqlite:true});
  const tests=await p.evaluate(async cid=>{
    const db=YWVecMemApp.db, raw=db.raw, now=Date.now();
    const before=db.get("SELECT count(*) AS n FROM messages WHERE conversation_id=?",cid).n;
    const timed=async (q,options)=>{
      const start=performance.now();
      const hits=await window.__find(q,options);
      return {id:hits[0]?.id,ms:Math.round((performance.now()-start)*10)/10};
    };
    const sql=await timed('第23則',{indexed:0});
    const found=await timed('第23則');
    const index=raw.chatIndex;
    if(!index||!await index.ready)throw Error('index absent');
    const get=async q=>(await window.__find(q)).map(hit=>hit.id);
    const explain=db.all(`EXPLAIN QUERY PLAN SELECT m.id FROM messages m NOT INDEXED LEFT JOIN turns t ON t.id=m.turn_id
       WHERE m.conversation_id=? AND m.rowid IN (SELECT value FROM json_each(?))
       ORDER BY m.created_at DESC,m.rowid DESC LIMIT 60`,cid,'[4,21]').map(row=>row.detail);
    db.run('INSERT INTO turns(id,conversation_id,created_at) VALUES(?,?,?)','indexed_turn',cid,now);
    const add=(id,room,content,meta={},turn=null,variant=0,kind='text')=>{
      db.run('INSERT INTO messages(id,conversation_id,turn_id,variant,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?,?,?)',
        id,room,turn,variant,'user',kind,content,JSON.stringify(meta),now);
    };
    add('added_one',cid,'晨光',{},'indexed_turn');
    add('added_two',cid,'其他分支',{},'indexed_turn',1);
    add('outside','room_18','晨光');
    add('private',cid,'收起文字',{hidden:true});
    add('photo_caption',cid,'相片',{caption:'風中的樹'},null,0,'image');
    const of=async(q,params)=>(await window.__find(q,params)).map(row=>row.id);
    const checks=[
      sql.id==='perf_23',found.id===sql.id,
      (await get('晨光')).join()==='added_one', !(await get('其他分支')).length,
      !(await of('收起文字',{visibleOnly:1})).length,
      !(await get('風中的樹')).length,
      (await of('風中的樹',{kind:'image'})).join()==='photo_caption'
    ];
    db.run('UPDATE messages SET content = ?, meta = ? WHERE id = ?','新增內容',JSON.stringify({sub:'秋天到了'}),'added_one');
    checks.push((await get('新增內容')).join()==='added_one',!(await get('晨光')).length,
      (await get('秋天到了')).join()==='added_one',raw.chatIndex===index);
    db.run('UPDATE turns SET active_variant=? WHERE id=?',1,'indexed_turn');
    checks.push(index.closed===true,raw.chatIndex==null,
      (await get('其他分支')).join()==='added_two',!(await get('新增內容')).length);
    const newIndex=raw.chatIndex;
    try {
      db.tx(()=>{
        add('rolled_back',cid,'不該留存');
        throw Error('rollback');
      });
    } catch(e) {if(e.message!=='rollback')throw e;}
    checks.push(newIndex.closed===true,raw.chatIndex==null);
    const controller=new AbortController();
    const {findPositions}=await import('/os/chat-search-index.mjs');
    const promise=findPositions(db,cid,{signal:controller.signal,indexed:true,needle:'取消查詢',limit:20,
      where:['m.conversation_id=?','instr(m.content,?)>0'],bindings:[cid,'取消查詢']});
    controller.abort();
    checks.push((await promise)?.length===0);
    raw.chatIndex?.close();
    const absent=await window.__find('不該留存',{indexed:0});
    checks.push(!absent.length, raw.chatIndex==null,
      db.get("SELECT count(*) AS n FROM messages WHERE conversation_id=?",cid).n===before+4);
    return {checks,explain,orderedSqlMs:sql.ms,withIndexMs:found.ms};
  },cid);
  console.log('同時間訊息、索引追加與撤回、隔離、取消',tests);
  assert.deepEqual(tests.checks,Array(tests.checks.length).fill(true));
  assert.ok(tests.explain.some(s=>s.includes('INTEGER PRIMARY KEY')));
  assert.deepEqual(errs,[]);
  return {measurements,...tests};
}

// Drive the real search drawer. A pending speculative index belongs to that
// drawer, but an actual search may reuse it for subsequent keystrokes.
export async function verifySearchDrawer(p,frame,cid) {
  const open=()=>frame.evaluate(()=>WOS.instance().__findInChat());
  const close=()=>frame.evaluate(()=>WOS.instance().__xmApi.closeSheet());
  const tick=()=>frame.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
  const noIndex=()=>p.evaluate(()=>!YWVecMemApp.db.raw.chatIndex);
  await frame.waitForFunction(()=>typeof WOS.instance()?.__findInChat==='function');
  await p.evaluate(()=>YWVecMemApp.db.raw.chatIndex?.close());
  await frame.evaluate(id=>WOS.instance().__openConv(id),cid);
  await frame.waitForFunction(id=>WOS.instance().__viewingConv?.()===id,cid);
  await tick();
  assert.ok(await noIndex(),'opening a large chat is not a request to search');
  const config=await p.evaluate(()=>WarmthFluid.config);
  await p.evaluate(()=>WarmthFluid.save(WarmthFluid.preset('eco')));
  try {
    await open();
    await tick();
    assert.ok(await noIndex(),'no speculative work in eco mode');
    await close();
  } finally { await p.evaluate(c=>WarmthFluid.save(c),config); }
  assert.ok(await p.evaluate(()=>WarmthFluid.policy.preload));
  await open();
  await p.waitForFunction(()=>!!YWVecMemApp.db.raw.chatIndex);
  await close();
  assert.ok(await noIndex(),'closing the idle picker cancels its worker');
  await open();
  await p.waitForFunction(()=>!!YWVecMemApp.db.raw.chatIndex);
  // In actual use the OS applies wos-covered before firing the event.
  await frame.evaluate(()=>{
    const node=document.documentElement;
    node.classList.add('wos-covered');
    try { document.dispatchEvent(new CustomEvent('wos:covered')); }
    finally {
      node.classList.remove('wos-covered');
      document.dispatchEvent(new CustomEvent('wos:uncovered'));
    }
  });
  assert.ok(await noIndex(),'parking the chat cancels the pending build');
  await close();
  await open();
  await p.waitForFunction(id=>YWVecMemApp.db.raw.chatIndex?.conversation===id,cid);
  const count=await p.evaluate(async()=>{
    const index=YWVecMemApp.db.raw.chatIndex;
    if (!await index.ready) throw Error('preparing the chat index failed');
    return index.count;
  });
  assert.ok(count>=100000);
  const match=await frame.evaluate(async()=>{
    const el=WOS.instance().__xmApi.sheet(), input=el.querySelector('[data-in="q"]');
    const t=performance.now();
    input.value='第46則';
    el.querySelector('[data-xm="go"]').click();
    while(!el.querySelector('[data-xm="hit"]') && performance.now()-t<4500)
      await new Promise(ok=>requestAnimationFrame(ok));
    const hit=el.querySelector('[data-xm="hit"]');
    return {text:hit?.querySelector('mark')?.textContent,id:hit?.dataset.sid,ms:Math.round(performance.now()-t)};
  });
  assert.equal(match.text,'第46則');
  assert.equal(match.id,'perf_46');
  await close();
  assert.equal(await p.evaluate(()=>YWVecMemApp.db.raw.chatIndex?.conversation),cid);
  await p.evaluate(()=>YWVecMemApp.db.raw.chatIndex.close());
  const limits=await p.evaluate(async id=>{
    const controller=new AbortController();
    await WarmthSearch.prepare('room_2',controller.signal);
    const db=YWVecMemApp.db, small=!db.raw.chatIndex;
    controller.abort();
    await WarmthSearch.prepare(id,controller.signal);
    const cancelled=!db.raw.chatIndex;
    // Direct searches that finish on the first SQL page should not
    // allocate a two-minute worker, including an empty result.
    const rows=await window.__find('午後');
    const common=rows.length>0&&!db.raw.chatIndex;
    const sr=await fetch('/api/conversations/room_2/search?q='+encodeURIComponent('未輸入的字串')+'&indexed=1');
    const short=sr.ok&&(await sr.json()).length===0&&!db.raw.chatIndex;
    db.run('UPDATE messages SET content=? WHERE id=?','長篇開頭'.repeat(4600)+'超出長度的結尾','perf_46');
    const hits=await __find('超出長度的結尾');
    const included=hits.length===1&&hits[0].id==='perf_46'&&await db.raw.chatIndex?.ready;
    db.raw.chatIndex?.close();
    return {small,cancelled,included,common,short};
  },cid);
  assert.deepEqual(limits,{small:true,cancelled:true,included:true,common:true,short:true});
  console.log('搜尋面板 · 低耗電、閒置中斷、原文定位與長文覆核',count,match.ms,limits);
  return {count,ms:match.ms};
}
