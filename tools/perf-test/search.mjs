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
  // A nested panel sends a document cover with no window park. The
  // warm index was used, so retain it, but not any visible matches.
  const covered=await frame.evaluate(()=>{
    const el=WOS.instance().__xmApi.sheet(), node=document.documentElement;
    node.classList.add('wos-covered');
    try {
      document.dispatchEvent(new CustomEvent('wos:covered'));
      el.querySelector('[data-xm="go"]').click();
      return {input:el.querySelector('[data-in="q"]').value, visible:!!el.querySelector('[data-xm="hit"]'),
        running:!!el.searchRequest};
    } finally {
      node.classList.remove('wos-covered');
      document.dispatchEvent(new CustomEvent('wos:uncovered'));
    }
  });
  assert.deepEqual(covered,{input:'第46則',visible:false,running:false});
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
  await verifySnippet(p,frame,cid);
  await compareOrder(p,cid);
  return {count,ms:match.ms};
}

// An import's rowids need not agree with its message dates. Exercise a
// second, sparse room after the large dense one. Multiple complete pages
// share a time, with older and newer dates on either side of those ties.
async function compareOrder(p,primary) {
  const result=await p.evaluate(async primary=>{
    const db=YWVecMemApp.db, peer='room_18', tag='跨頁定位';
    const ids=async (room,indexed) => {
      const response=await fetch('/api/conversations/'+encodeURIComponent(room)+'/search?'+new URLSearchParams({q:tag,indexed}));
      if(!response.ok) throw Error('search '+response.status);
      return (await response.json()).map(x=>x.id);
    };
    db.tx(()=>{
      db.run(`WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<6144)
        INSERT INTO messages(id,conversation_id,sender,kind,content,created_at,variant,meta,deleted_at)
        SELECT 'review_'||i,?, 'user','text',CASE WHEN i%347=0 THEN ?||i ELSE '普通文字' END,
          CASE WHEN i%5=1 THEN 20000-i ELSE 10000+(i%2) END,0,
          CASE WHEN i=347 THEN '{"recalled":true}' ELSE '{}' END,
          CASE WHEN i=694 THEN 50000 ELSE NULL END
        FROM seq`,peer,tag);
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES('review_private',?,'user','text',?,10000)",primary,tag);
    });
    const reference=await ids(peer,0), actual=await ids(peer,1);
    if (!await db.raw.chatIndex?.ready || db.raw.chatIndex.conversation!==peer)
      throw Error('sparse room did not finish indexing');
    const home=await ids(primary,1);
    if(!await db.raw.chatIndex?.ready || db.raw.chatIndex.conversation!==primary)
      throw Error('large room did not finish indexing');
    db.raw.chatIndex.close();
    return {reference,actual,home};
  },primary);
  assert.ok(result.reference.length>=10);
  assert.deepEqual(result.actual,result.reference);
  assert.ok(!result.actual.some(id=>['review_347','review_694','review_private'].includes(id)));
  assert.deepEqual(result.home,['review_private']);
  console.log('✓ 倒序日期與大量同時刻訊息，換聊天室後索引結果及順序仍與直接查詢一致');
}

// A long hit must travel to the drawer as a small, match-centred excerpt.
// The full reader remains available and crossing its 40-page horizon must
// not inflate the mounted transcript or transfer thousands of other rows.
async function verifySnippet(p,frame,cid) {
  const original=await p.evaluate(async id=>{
    const q='超出長度的結尾',db=YWVecMemApp.db;
    const full=await __find(q), mini=await __find(q,{preview:1});
    if(full.length!==1 || mini.length!==1 || full[0].id!=='perf_46' ||
       mini[0].id!==full[0].id || full[0].clip!==undefined || !full[0].text.startsWith('長篇開頭') ||
       !full[0].text.endsWith(q) || !mini[0].text.includes(q) || mini[0].clip!==1)
      throw Error('unexpected source or excerpt');
    const anchor=db.get('SELECT created_at AS t FROM messages WHERE id=?','perf_9000');
    const base='/api/conversations/'+encodeURIComponent(id)+'/messages?limit=100&before='+anchor.t+'&beforeId=perf_9000';
    const seek=async extra=>{
      const res=await fetch(base+extra);
      if(!res.ok) throw Error('seek failed');
      return (await res.json()).map(row=>row.id);
    };
    const adjacent=await seek('');
    if(adjacent.length!==100 || (await seek('&seekId=perf_5000')).join()!==adjacent.join() ||
       (await seek('&seekId=perf_4999')).length || (await seek('&seekId=outside')).length)
      throw Error('incorrect page horizon');
    const bytes=a=>new TextEncoder().encode(JSON.stringify(a)).length;
    return {full:bytes(full),mini:bytes(mini),length:full[0].text.length};
  },cid);
  assert.ok(original.full>50000 && original.mini<800);
  const result=await frame.evaluate(async()=>{
    const inst=WOS.instance(), panel=()=>inst.__xmApi.sheet();
    const before=inst.state.threads[inst.state.who].length;
    const api=WOS.api;
    let pages=0,probes=0,lookups=0,done,dom;
    const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    try{
      WOS.api=async function(path,...args){
        const text=String(path);
        if(text.includes('messages?limit=100')){
          pages++;
          if(text.includes('&seekId=perf_46'))probes++;
        }
        const data=await api.call(this,path,...args);
        if(text.includes('/search?') && text.includes('preview=1')){lookups++;done=performance.now();}
        return data;
      };
      inst.__findInChat();
      const sheet=panel(), start=performance.now();
      sheet.querySelector('[data-in="q"]').value='超出長度的結尾';
      const observer=new MutationObserver(()=>{
        if(sheet.querySelector('[data-xm="hit"]'))dom??=performance.now();
      });
      observer.observe(sheet.querySelector('.xm-results'),{childList:true});
      try{
        sheet.querySelector('[data-xm="go"]').click();
        while(!dom && performance.now()-start<6000)await next();
      } finally {observer.disconnect();}
      const hit=sheet.querySelector('[data-xm="hit"]');
      const mark=hit?.querySelector('mark')?.textContent==='超出長度的結尾';
      const size=hit?.querySelector('p')?.textContent.length;
      if(!hit||!dom||!done)throw Error('no excerpt painted');
      const click=performance.now();
      hit.click();
      let body;
      do {await next();body=panel()?.querySelector('.xo-long')?.textContent;}
      while(!body && performance.now()-click<7000);
      if(!body?.startsWith('長篇開頭') || !body.endsWith('超出長度的結尾')) throw Error('original unavailable');
      const elapsed=Math.round(performance.now()-click);
      const after=inst.state.threads[inst.state.who].length;
      panel().querySelector('[data-xm="close"]').click();
      return {lookups,pages,probes,mark,size,complete:body.length,stable:before===after,
        responseMs:Math.round(done-start),domMs:Math.round(dom-start),
        frameMs:Math.round(click-start),readerMs:elapsed};
    } finally {WOS.api=api;}
  });
  assert.equal(result.lookups,1);
  assert.equal(result.pages,1);
  assert.equal(result.probes,1);
  assert.ok(result.mark && result.size<140 && result.stable);
  assert.equal(result.complete,original.length);
  const check=await frame.evaluate(async()=>{
    const inst=WOS.instance(), X=inst.__xmApi, api=WOS.api, copy=X.copyText;
    const original=inst.state.replyTo;
    const next=()=>new Promise(resolve=>requestAnimationFrame(resolve));
    async function waitFor(test) {
      const time=performance.now();
      while(!test()) {
        if(performance.now()-time>8000)throw Error('search action interrupted');
        await next();
      }
    }
    const choose=async()=>{
      inst.__findInChat();
      const el=X.sheet(), hit=()=>el.querySelector('[data-xm="hit"]');
      el.querySelector('[data-in="q"]').value='超出長度的結尾';
      el.querySelector('[data-xm="go"]').click();
      await waitFor(hit);
      hit().click();
    };
    let release,ready=false,settled=false,reads=0,copied='';
    const hold=new Promise(r=>{release=r;});
    try{
      // Delay the real query, then let the user open and dismiss a second
      // panel before the original response arrives.
      WOS.api=async function(path,...args){
        const data=await api.call(this,path,...args);
        if(String(path).includes('&seekId=perf_46')){
          ready=true;
          await hold;
          settled=true;
        }
        if(String(path).endsWith('/messages/perf_46'))reads++;
        return data;
      };
      await choose();
      await waitFor(()=>ready);
      inst.__findInChat();
      X.closeSheet();
      release();
      await waitFor(()=>settled);
      await next();
      if(X.sheet()||reads)throw Error('closed panel reopened');
      WOS.api=api;
      // Inspect the exact payload at the clipboard boundary. No browser
      // permissions or personal clipboard contents are required.
      X.copyText=text=>{copied=text;};
      await choose();
      await waitFor(()=>X.sheet()?.querySelector('.xo-long'));
      X.sheet().querySelector('[data-xm="cp"]').click();
      if(X.sheet()||!copied.endsWith('超出長度的結尾'))throw Error('copy did not receive the full text');
      await choose();
      await waitFor(()=>X.sheet()?.querySelector('.xo-long'));
      X.sheet().querySelector('[data-xm="q"]').click();
      const reply=inst.state.replyTo;
      return {copied:copied.length,reply:reply?.sid,complete:reply?.full===copied,closed:!X.sheet()};
    }finally{
      release();
      WOS.api=api;
      X.copyText=copy;
      inst.setState({replyTo:original});
    }
  });
  assert.deepEqual(check,{copied:original.length,reply:'perf_46',complete:true,closed:true});
  console.log('✓ Long search and original',JSON.stringify({original,result}));
}
