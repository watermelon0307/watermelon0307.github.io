// ROOM_CASE=oversize node tools/perf-test/chat-recovery.e2e.mjs
// A first search that cannot keep every normalized page in memory.
// Fixture creation, SQLite flushes and UI startup stay outside the timings.
import assert from 'node:assert/strict';
export async function verifyLargeSearch(page,cid,baseline,frame) {
  const variant=process.env.SEARCH_VARIANT || 'dense';
  assert.ok(['dense','sparse','small','picker','handoff'].includes(variant));
  await page.evaluate(async ({cid,variant})=>{
    if (variant==='small') {
      if (!WarmthFluid.save({...WarmthFluid.config,lowMemory:true}) || WarmthFluid.policy.preload)
        throw Error('low memory policy not applied');
    }
    const db=YWVecMemApp.db;
    const stamp=Date.now();
    db.tx(()=>{
      db.run(`WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<100000)
        INSERT INTO messages(id,conversation_id,sender,kind,content,created_at,variant,meta)
        SELECT 'large_'||i,?, 'user','text','第'||i||'則 '||?||i,?+i,0,'{}' FROM seq`,
        cid,'午後散步去看海。'.repeat(16),stamp);
      db.run("UPDATE messages SET meta=? WHERE id='large_51001'",JSON.stringify({caption:'靜謐的海',sub:'ＡＢＣＤ'}));
      db.run("UPDATE messages SET meta=? WHERE id='large_27008'",JSON.stringify({recalled:true}));
      db.run("UPDATE messages SET deleted_at=? WHERE id='large_77009'",stamp);
      db.run("UPDATE messages SET meta=? WHERE id='large_96005'",JSON.stringify({hidden:true}));
      db.run("UPDATE messages SET content=? WHERE id IN ('large_25000','large_95000')",'遠方。');
      db.run("UPDATE messages SET meta=? WHERE id IN ('large_12098','large_44004','large_65655','large_98000')",
        JSON.stringify({caption:'四處都在'}));
      if (variant==='sparse')
        db.run("UPDATE messages SET rowid=rowid+190000 WHERE id='large_99999'");
    });
    await __yuwenLocal.flush();
  },{cid,variant});
  if (variant==='handoff') return verifyPickerHandoff(page,cid);
  if (variant==='picker') return verifyWarmPicker(page,frame,cid,baseline);
  const result=await page.evaluate(async ({cid,baseline,variant})=>{
    const db=YWVecMemApp.db, raw=db.raw;
    const saved=db.all;
    const post=Worker.prototype.postMessage;
    let direct=0, pages=0;
    Worker.prototype.postMessage=function(data,...rest) {
      if (data?.buffers && data.bounded) pages+=data.buffers.length;
      return post.call(this,data,...rest);
    };
    db.all=function(sql,...values) {
      if(sql.includes('WITH page AS MATERIALIZED')) direct++;
      return saved.call(this,sql,...values);
    };
    const output=[];
    async function cancelLargeSearch() {
      const controller=new AbortController();
      const {findPositions}=await import('/os/chat-search-index.mjs');
      // A common prefix sends this one through the real bounded worker,
      // rather than returning a short rowid range immediately.
      const needle='午後散步去看海。'.repeat(9)+'取消本次查詢';
      const pending=findPositions(db,cid,{needle,includeCaption:false,
        indexed:true,limit:20,signal:controller.signal,
        where:['m.conversation_id=?','instr(m.content,?)>0'],bindings:[cid,needle]});
      const index=raw.chatIndex;
      if(!index?.probe?.scanOnly)throw Error('large search did not switch to bounded mode');
      controller.abort();
      const ids=await pending;
      if(ids?.length!==0 || raw.chatIndex || !index.closed || index.probe || index.pending.size)
        throw Error('a cancelled query retained application state');
    }
    async function find(q,params={}) {
      direct=pages=0;
      const start=performance.now();
      const req=await fetch('/api/conversations/'+encodeURIComponent(cid)+'/search?'+new URLSearchParams({q,indexed:'1',...params}));
      if(!req.ok)throw Error('search '+req.status);
      const rows=await req.json();
      output.push({ids:rows.map(x=>x.id),ms:Math.round(performance.now()-start),direct,
        active:!!raw.chatIndex,pages});
    }
    try {
      await find('第1則');
      if(!baseline)await cancelLargeSearch();
      await find('abcd');
      await find('遠方');
      await find('第27008則');
      await find('第77009則');
      await find('第96005則',{visibleOnly:1});
      await find('第96005則');
      if (!baseline) {
        await find('靜謐的海',{kind:'text'});
        await find('靜謐的海');
        await find('不存在的罕見搜尋資料');
        const enabled=navigator.deviceMemory>2 || !navigator.deviceMemory;
        if (variant!=='dense') {
          if (raw.searchBlocks || output.some(r=>r.pages<190))
            throw Error('retained unexpected directory on '+variant+' '+JSON.stringify(output));
        } else if (enabled && globalThis.WarmthFluid?.policy?.preload!==false && !document.hidden) {
          if (!raw.searchBlocks || output[0].pages<190 ||
              output.slice(1).some(r=>r.pages>0 || r.direct>0))
            throw Error('dense pages not excluded '+JSON.stringify(output));
        }
        await find('四處都在',{kind:'text'});
        if (raw.searchBlocks && (output.at(-1).pages<4 || output.at(-1).pages>15))
          throw Error('did not limit worker to possible blocks');
        const recent=raw.searchBlocks;
        const now=Date.now();
        db.run('INSERT INTO turns(id,conversation_id,created_at) VALUES(?,?,?)','spill_turn',cid,now);
        const add=(id,variant,content)=>db.run('INSERT INTO messages(id,conversation_id,turn_id,variant,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?,?,?)',
          id,cid,'spill_turn',variant,'user','text',content,'{}',now);
        add('spill_new',0,'新訊息還在串流');
        add('spill_alt',1,'尚未切換的版本');
        await find('新訊息還在串流');
        await find('尚未切換的版本');
        db.run('UPDATE messages SET content = ?, meta = ? WHERE id = ?',
          '串流結束',JSON.stringify({sub:'新增轉寫',caption:'新增圖說'}),'spill_new');
        await find('新訊息還在串流');
        await find('新增轉寫');
        await find('新增圖說',{kind:'text'});
        if (recent && (recent!==raw.searchBlocks || output.slice(-5).some(r=>r.pages || r.direct)))
          throw Error('new messages or checkpoints discarded the directory');
        db.run("UPDATE messages SET content=? WHERE id='large_22010'",'原本不存在的早春新芽');
        if (raw.searchBlocks) throw Error('an edit retained a stale directory');
        await find('早春新芽');
        if (output.at(-1).pages<190) throw Error('used a directory across edits');
        if (raw.searchBlocks) {
          Object.defineProperty(document,'hidden',{configurable:true,value:true});
          try { document.dispatchEvent(new Event('visibilitychange')); }
          finally { delete document.hidden; }
          if (raw.searchBlocks) throw Error('retained a background directory');
        }
      }
      return output;
    } finally {
      db.all=saved;
      Worker.prototype.postMessage=post;
      raw.chatIndex?.close();
      raw.searchBlocks?.release();
    }
  },{cid,baseline,variant});
  console.log('Oversize',JSON.stringify(result));
  const expected=[['large_1'],['large_51001'],['large_95000','large_25000'],[],[],[],['large_96005']];
  if (!baseline) expected.push(['large_51001'],[],[],['large_98000','large_65655','large_44004','large_12098'],
    ['spill_new'],[],[],['spill_new'],['spill_new'],['large_22010']);
  assert.deepEqual(result.map(r=>r.ids),expected);
  if (!baseline) for(const run of result) {
    assert.equal(run.active,false,'discard consumed large pages and query terms');
    assert.ok(run.direct<=1,'do not repeat the worker scan on the UI thread');
  }
}

// Open the actual per-room picker, wait for preparation, then look for
// the oldest row. Keep opening and typing clocks separate. Also exercise
// queue handoff, expiry and invalidation with real SQLite writes.
async function verifyWarmPicker(page,frame,cid,baseline) {
  await frame.waitForFunction(()=>typeof WOS.instance()?.__findInChat==='function');
  await frame.evaluate(id=>WOS.instance().__openConv(id),cid);
  await frame.waitForFunction(id=>WOS.instance().__viewingConv?.()===id,cid);
  await page.evaluate(()=>{
    const post=Worker.prototype.postMessage;
    const probe=window.__pickerBench={pages:0,bytes:0,post};
    Worker.prototype.postMessage=function(payload,...rest){
      if(payload?.bounded && payload.buffers){
        probe.pages+=payload.buffers.length;
        for(const part of payload.buffers)probe.bytes+=part.byteLength;
      }
      return post.call(this,payload,...rest);
    };
  });
  const open=async()=>{
    await page.evaluate(()=>Object.assign(window.__pickerBench,{pages:0,bytes:0,start:performance.now()}));
    await frame.evaluate(()=>WOS.instance().__findInChat());
    await page.waitForFunction(()=>!!window.__pickerBench?.pages);
    await page.waitForFunction(()=>!YWVecMemApp.db.raw.chatIndex);
    return page.evaluate(()=>{
      const raw=YWVecMemApp.db.raw, {pages,bytes,start}=__pickerBench;
      return {ms:Math.round(performance.now()-start),pages,bytes,ready:!!raw.searchBlocks};
    });
  };
  const close=()=>frame.evaluate(()=>WOS.instance().__xmApi.closeSheet());
  try{
    assert.equal(await page.evaluate(()=>WarmthFluid.policy.preload),true);
    const first=await open();
    let prepared=first;
    if(!baseline) {
      await close();
      assert.equal(await page.evaluate(()=>!!YWVecMemApp.db.raw.searchBlocks),false,'closed unused picker');
      prepared=await open();
    }
    const typed=await frame.evaluate(async()=>{
      const el=WOS.instance().__xmApi.sheet(), input=el.querySelector('[data-in="q"]');
      input.value='第1則';
      const t=performance.now();
      el.querySelector('[data-xm="go"]').click();
      while(!el.querySelector('[data-xm="hit"]') && performance.now()-t<12000)
        await new Promise(done=>requestAnimationFrame(done));
      const hit=el.querySelector('[data-xm="hit"]');
      return {ms:Math.round(performance.now()-t),id:hit?.dataset.sid,highlight:hit?.querySelector('mark')?.textContent};
    });
    await close();
    const after=await page.evaluate(()=>{
      const {pages,bytes}=__pickerBench;
      return {pages,bytes,ready:!!YWVecMemApp.db.raw.searchBlocks};
    });
    console.log('Warm picker',JSON.stringify({first,prepared,typed,after}));
    assert.equal(typed.id,'large_1');
    assert.equal(typed.highlight,'第1則');
    if(baseline)return;
    assert.ok(first.ready && prepared.ready && after.ready,'dense run should prepare compact hints');
    assert.ok(first.pages>=190 && prepared.pages>=190);
    assert.equal(after.pages,prepared.pages,'no second scan after preparation');
    assert.equal(after.bytes,prepared.bytes);
  } finally {
    await page.evaluate(()=>{
      Worker.prototype.postMessage=__pickerBench.post;
      delete window.__pickerBench;
      const raw=YWVecMemApp.db.raw;
      raw.chatIndex?.close();
      raw.searchBlocks?.release();
    });
  }
}

// Submit while the final directory transfer is held. All pages come from
// real SQLite and are processed by the same dedicated worker as the UI.
async function verifyPickerHandoff(page,cid) {
  const result=await page.evaluate(async cid=>{
    const db=YWVecMemApp.db, raw=db.raw;
    const post=Worker.prototype.postMessage, read=db.all;
    const log=[];
    for(const mode of ['single','several','cancel','edit','cover']) {
      // Each observed revision must be independent.
      db.run("UPDATE messages SET content=? WHERE id='large_55555'","準備 "+mode);
      const prep=new AbortController(), query=new AbortController();
      let resume,waiting,hold=true,selects=0;
      const gate=new Promise(resolve=>waiting=resolve);
      Worker.prototype.postMessage=function(payload,...rest){
        if(hold && payload?.finishBlocks) {
          hold=false;
          resume=()=>{ if(!resume)return;resume=null;post.call(this,payload,...rest); };
          waiting(true);
          return;
        }
        return post.call(this,payload,...rest);
      };
      try {
        await WarmthSearch.prepare(cid,prep.signal);
        const index=raw.chatIndex;
        if (!index || !await Promise.race([gate,index.ready.then(()=>false)]))
          throw Error(mode+' did not reach the directory handoff');
        if(mode==='edit' || mode==='cover') {
          if(mode==='edit') db.run("UPDATE messages SET content=? WHERE id='large_55555'",'新版本關鍵字');
          else prep.abort();
          if(await index.ready || !index.closed || raw.chatIndex || raw.searchBlocks || index.pending.size)
            throw Error(mode+' held a stale directory');
          log.push(mode);
          continue;
        }
        db.all=function(sql,...values) {
          const rows=read.call(this,sql,...values);
          if(sql.includes('WITH page AS MATERIALIZED')) {
            ++selects;
            if(mode==='cancel')query.abort();
            else resume?.();
          }
          return rows;
        };
        const many=mode==='several';
        const params=new URLSearchParams({q:many?'四處都在':'第1則',indexed:'1'});
        if(many)params.set('kind','text');
        const res=await fetch('/api/conversations/'+encodeURIComponent(cid)+'/search?'+params,{signal:query.signal})
          .catch(err=>{if(!query.signal.aborted || err.name!=='AbortError')throw err;});
        if(mode==='cancel') {
          if(!query.signal.aborted || res?.ok && (await res.json()).length)
            throw Error('cancelled handoff returned rows');
        } else {
          if(!res.ok || !raw.searchBlocks)throw Error('handoff lost prepared data');
          const ids=(await res.json()).map(row=>row.id).join();
          if(ids!==(many?'large_98000,large_65655,large_44004,large_12098':'large_1'))
            throw Error(mode+' incomplete handoff');
        }
        if(selects!==1 || raw.chatIndex || !index.closed || index.pending.size || index.probe)
          throw Error(mode+' stale worker or duplicate full read');
        log.push(mode);
      } finally {
        db.all=read;
        Worker.prototype.postMessage=post;
        query.abort();prep.abort();
        raw.chatIndex?.close();raw.searchBlocks?.release();
      }
    }
    return log;
  },cid);
  assert.deepEqual(result,['single','several','cancel','edit','cover']);
  console.log('✓ Prepared room search while typing, cancelling, editing and leaving the picker');
}
