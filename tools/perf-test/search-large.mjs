// ROOM_CASE=oversize node tools/perf-test/chat-recovery.e2e.mjs
// A first search that cannot keep every normalized page in memory.
// Fixture creation, SQLite flushes and UI startup stay outside the timings.
import assert from 'node:assert/strict';
export async function verifyLargeSearch(page,cid,baseline,frame) {
  const variant=process.env.SEARCH_VARIANT || 'dense';
  assert.ok(['dense','sparse','small','blocked','delivery','offline','picker','handoff','previews','focus','stall','arrival'].includes(variant));
  const gaps=process.env.SEARCH_GAPS==='1';
  const symbols=process.env.SEARCH_RECORDS==='symbols';
  const mixed=symbols || process.env.SEARCH_RECORDS==='mixed';
  await page.evaluate(async ({cid,variant,mixed,symbols,gaps})=>{
    if (variant==='small') {
      if (!WarmthFluid.save({...WarmthFluid.config,lowMemory:true}) || WarmthFluid.policy.preload)
        throw Error('low memory policy not applied');
    }
    const db=YWVecMemApp.db;
    const stamp=Date.now();
    db.tx(()=>{
      // The handoff fixture only needs the worker to switch from text to
      // blocks, then surrender the complete directory while a query arrives.
      // Keep the long prefix for its size projection and short records after
      // that. The picker and dense variants still use 100k full-size rows.
      const projected=variant==='handoff';
      db.run(`WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<?)
        INSERT INTO messages(id,conversation_id,sender,kind,content,created_at,variant,meta)
        SELECT 'large_'||i,?, 'user','text','第'||i||'則 '||CASE WHEN i<=? THEN ? ELSE '' END||i,?+i,0,? FROM seq`,
        ['arrival','stall','blocked','delivery','offline'].includes(variant)?6000:100000,cid,projected?8192:100000,
        symbols?'本週，寫作課。第１次 Meeting 開始了！サクラ '.repeat(4)+' 🌊 こんにちは 👩🏽‍🔧 週六 ☀️ 카페 🌸 CAFÉ 🇹🇼 '.repeat(2):
          mixed?'本週，寫作課。第１次 Meeting 開始了！サクラ '.repeat(6):'午後散步去看海。'.repeat(16),stamp,
        mixed?JSON.stringify({model:'fixture',usage:{input:8},status:'sent'}):'{}');
      if(gaps){
        // Exactly one omitted record per 128 messages. Keep all positive
        // searches as well as the original recall and visibility checks.
        db.run("UPDATE messages SET deleted_at=? WHERE conversation_id=? AND id GLOB 'large_[0-9]*' AND CAST(substr(id,7) AS INTEGER)%128=3",stamp,cid);
      }
      if(symbols){
        db.run("UPDATE messages SET content='長假🏳️‍🌈寫真 여름 CAFÉ'||content WHERE id='large_44926'");
        db.run("UPDATE messages SET content=content||'星🌠🫧夜' WHERE id='large_99489'");
        db.run("UPDATE messages SET content='👩🏽‍🔧カ\u3099試驗'||content WHERE id='large_55222'");
      }
      if(mixed) {
        db.run("UPDATE messages SET content='Ｃａｆｅ'||content||'カタカナ' WHERE id='large_31555'");
        db.run("UPDATE messages SET meta=? WHERE id='large_31556'",'{"\\u0073ub":"異體讀音","caption":"照片文字"}');
      }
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
  },{cid,variant,mixed,symbols,gaps});
  if (process.env.SEARCH_UPDATES==='1') return (await import('./search-updates.mjs')).verifyUpdates(page,cid,baseline);
  if (process.env.SEARCH_EDITED==='1') return verifyEdits(page,cid,baseline);
  if (['blocked','delivery','offline'].includes(variant)) return verifyFailure(page,cid,variant,baseline);
  if (variant==='arrival') return verifyFirstAck(page,cid);
  if (variant==='stall') return verifyStall(page,cid,baseline);
  if (variant==='focus') return (await import('./search-inbox-prepare.mjs')).verifySearchFocus(page,frame,cid,baseline);
  if (variant==='previews') return (await import('./search-previews.mjs')).verifyPreviews(page,cid,baseline);
  if (variant==='handoff') return verifyPickerHandoff(page,cid);
  if (variant==='picker') return verifyWarmPicker(page,frame,cid,baseline);
  const result=await page.evaluate(async ({cid,baseline,variant,mixed,symbols,gaps})=>{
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
      const prefix=mixed ? WarmthSearch.fold('本週，寫作課。第１次 Meeting 開始了！サクラ '.repeat(4)) : '午後散步去看海。'.repeat(9);
      const needle=prefix+'取消本次查詢';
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
      if(mixed) {
        await find('ＣＡＦＥ');
        await find('かたかな');
        await find('異體讀音');
        await find('照片文字',{kind:'text'});
      }
      if(symbols) {
        await find('🏳️‍🌈寫真 여름 café');
        await find('🌠🫧');
        await find('🔧が試驗');
      }
      if(!baseline)await cancelLargeSearch();
      await find('abcd');
      await find('遠方');
      if(gaps)await find('第131則');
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
        if (raw.searchBlocks && (output.at(-1).pages || output.at(-1).direct))
          throw Error('expected a local search of four ranges');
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
  },{cid,baseline,variant,mixed,symbols,gaps});
  console.log('Oversize',JSON.stringify(result));
  const expected=[['large_1'],['large_51001'],['large_95000','large_25000'],[],[],[],['large_96005']];
  if(gaps) expected.splice(3,0,[]);
  if(mixed) expected.splice(1,0,['large_31555'],['large_31555'],['large_31556'],['large_31556']);
  if(symbols) expected.splice(5,0,['large_44926'],['large_99489'],['large_55222']);
  if (!baseline) expected.push(['large_51001'],[],[],['large_98000','large_65655','large_44004','large_12098'],
    ['spill_new'],[],[],['spill_new'],['spill_new'],['large_22010']);
  assert.deepEqual(result.map(r=>r.ids),expected);
  if (!baseline) for(const run of result) {
    assert.equal(run.active,false,'discard consumed large pages and query terms');
    assert.ok(run.direct<=1,'do not repeat the worker scan on the UI thread');
  }
}

// Editing a real message, rechecking a changed block and recording a
// streaming checkpoint all use the same room and SQLite owner. Compare
// ordered matches with the original cold path, never just the timing.
async function verifyEdits(page,cid,baseline) {
  const results=await page.evaluate(async ({cid,baseline})=>{
    const db=YWVecMemApp.db, raw=db.raw;
    const send=Worker.prototype.postMessage, all=db.all;
    let pages=0,largest=0;
    const times=[];
    Worker.prototype.postMessage=function(data,...args){
      if(data?.buffers && data.bounded) pages+=data.buffers.length;
      return send.call(this,data,...args);
    };
    db.all=function(sql,...args){
      const rows=all.call(this,sql,...args);
      largest=Math.max(largest,rows.length);
      return rows;
    };
    async function find(name,q,expected,flags={}) {
      pages=0;
      const start=performance.now();
      const rq=new URLSearchParams({q,indexed:'1',...flags});
      const req=await fetch('/api/conversations/'+encodeURIComponent(cid)+'/search?'+rq);
      if(!req.ok) throw Error('lookup '+req.status);
      const ids=(await req.json()).map(r=>r.id);
      if (JSON.stringify(ids)!==JSON.stringify(expected))
        throw Error(name+' hit mismatch '+JSON.stringify(ids));
      // The digits in the old term occur in several blocks even when
      // the full term has disappeared. Only recheck those candidate pages.
      if (name!=='cold' && !baseline && pages>(name==='stale'?8:0)) throw Error(name+' copied '+pages+' pages');
      times.push({name,pages,ms:Math.round(performance.now()-start)});
    }
    try {
      await find('cold','第1則',['large_1']);
      const hint=raw.searchBlocks;
      if (!hint) throw Error('expected a bounded directory');
      const last='large_100000';
      largest=0;
      const start=performance.now();
      const updated=await fetch('/api/messages/'+last,{
        method:'PUT',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({text:'一盞藍燈照著紙船'})
      });
      if (!updated.ok) throw Error('edit '+updated.status);
      const edited=await updated.json();
      if (edited.branchId || edited.id!==last || !edited.meta?.original?.includes('第100000則'))
        throw Error('unexpected branch or missing original');
      times.push({name:'edit',rows:largest,ms:Math.round(performance.now()-start)});
      if (!baseline && (raw.searchBlocks!==hint || largest>512)) throw Error('unnecessary edit scan '+largest);
      await find('new','紙船',[last]);
      await find('stale','第100000則',[]);
      // Additional historical updates on the same page use real bound SQL.
      const id='large_99995';
      db.run('UPDATE messages SET content = ?, meta = ? WHERE id = ?','另一盞藍燈',
        JSON.stringify({sub:'楓樹轉寫',caption:'青色圖說'}),id);
      await find('tie','藍燈',[last,id]);
      await find('sub','楓樹轉寫',[id]);
      await find('caption','青色圖說',[id],{kind:'text'});
      db.run('UPDATE messages SET meta=? WHERE id=?',JSON.stringify({recalled:true}),id);
      await find('recalled','另一盞藍燈',[]);
      await find('old-caption','青色圖說',[],{kind:'text'});
      if (!baseline && raw.searchBlocks!==hint) throw Error('lost unrelated pages');
      db.run('UPDATE messages SET content=? WHERE id=?','另一張紙船','large_31555');
      await find('other-block','紙船',[last,'large_31555']);
      if (!baseline && raw.searchBlocks!==hint) throw Error('expected two changed blocks');
      const other=db.get('SELECT id FROM messages WHERE conversation_id<>? LIMIT 1',cid);
      if (!other) throw Error('expected a different room');
      db.run('UPDATE messages SET content=? WHERE id=?','隔壁的紙船',other.id);
      await find('other-room','紙船',[last,'large_31555']);
      if (!baseline && raw.searchBlocks!==hint) throw Error('lost index during unrelated edit');
      const stop=Error('abort edit');
      try {
        db.tx(()=>{
          db.run('UPDATE messages SET content=? WHERE id=?','不存在的訊息',last);
          throw stop;
        });
      } catch (error) {
        if (error!==stop) throw error;
      }
      if (raw.searchBlocks) throw Error('rollback retained the edited index');
      await find('cold','紙船',[last,'large_31555']);
      db.run("UPDATE messages SET content='new' WHERE id='large_55555'");
      if (raw.searchBlocks) throw Error('unknown statement kept directory');
      return times;
    } finally {
      Worker.prototype.postMessage=send;
      db.all=all;
      raw.chatIndex?.close();
      raw.searchBlocks?.release();
    }
  },{cid,baseline});
  console.log('Edited search',JSON.stringify(results));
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
      assert.equal(await page.evaluate(()=>WarmthFluid.snapshot()['search-index']?.n),1);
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
    assert.equal(await page.evaluate(()=>WarmthFluid.snapshot()['search-index']?.n),2);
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

// Keep the local database and endpoint real. Only deny the worker. An
// unavailable module must not be fetched again on every keystroke.
async function verifyFailure(page,cid,variant,baseline) {
  const pattern='**/os/chat-search-worker.js*';
  const reject=route=>route.abort();
  if (variant==='offline') await page.route(pattern,reject);
  try {
    const result=await page.evaluate(async ({cid,variant})=>{
      const db=YWVecMemApp.db,raw=db.raw,Native=Worker;
      let attempts=0,at=0;
      const query=async q=>{
        const params=new URLSearchParams({q,indexed:'1'});
        const r=await fetch('/api/conversations/'+encodeURIComponent(cid)+'/search?'+params);
        if (!r.ok) throw Error('search failed '+r.status);
        return (await r.json()).map(row=>row.id);
      };
      window.Worker=class extends Native {
        constructor(url,opts) {
          if(!new URL(url,location.href).pathname.endsWith('/os/chat-search-worker.js')) return new Native(url,opts);
          ++attempts;
          if(!at)at=performance.now();
          if(variant==='blocked') throw new DOMException('Private fixture','SecurityError');
          super(url,opts);
        }
        postMessage(...args) {
          if (variant==='delivery') throw new DOMException('Private fixture','DataCloneError');
          return super.postMessage(...args);
        }
      };
      try {
        const first=await query('第1則');
        if(raw.chatIndex || raw.searchBlocks || !attempts)throw Error('expected worker failure and release');
        db.run("UPDATE messages SET content=? WHERE id='large_1'",'復原後的新文字');
        const fresh=await query('復原後的新文字');
        const old=await query('第1則');
        return {first,fresh,old,attempts,elapsed:Math.round(performance.now()-at)};
      } finally {
        window.Worker=Native;
      }
    },{cid,variant});
    console.log('Unavailable worker',variant,JSON.stringify(result));
    if (!baseline) assert.deepEqual(await page.evaluate(()=>WarmthFluid.snapshot().searchWorker),{failures:1,timeouts:0});
    assert.deepEqual(result.first,['large_1']);
    assert.deepEqual(result.fresh,['large_1']);
    assert.deepEqual(result.old,[]);
    if (!baseline) assert.equal(result.attempts,1,'the next keystroke retried a failed worker');
    if (!baseline && variant==='blocked') {
      // Use the real cooldown. No clock override or replacement answers.
      await page.waitForTimeout(15100);
      const recovery=await page.evaluate(async cid=>{
        const r=await fetch('/api/conversations/'+encodeURIComponent(cid)+'/search?'+new URLSearchParams({q:'復原後的新文字',indexed:'1'}));
        if (!r.ok) throw Error('recovery failed '+r.status);
        const rows=await r.json(),active=YWVecMemApp.db.raw.chatIndex;
        return [rows.map(row=>row.id),!!active && !active.closed && active.conversation===cid && active.received>0];
      },cid);
      assert.deepEqual(recovery,[['large_1'],true]);
      console.log('✓ Recovered a working index after cooldown');
    }
  } finally {
    if (variant==='offline') await page.unroute(pattern,reject);
  }
}

// Release real response events only when the live query has resumed its
// own SQL cursor. Do not replace the worker, the clock or the result set.
async function verifyFirstAck(page,cid) {
  const runs=await page.evaluate(async cid=>{
    const db=YWVecMemApp.db, raw=db.raw, send=Worker.prototype.postMessage, read=db.all;
    if (!await WarmthSearch.indexModule(undefined,true)) throw Error('index not ready');
    const output=[];
    for (const mode of ['late','cancel','edit']) {
      raw.chatIndex?.close();
      raw.searchBlocks?.release();
      const ctrl=new AbortController(), held=[];
      let count=0,pages=0,target,listener,index,released=false,useful=false;
      function resume(){
        released=true;
        target.onmessage=listener;
        for(const event of held.splice(0))listener.call(target,event);
      }
      Worker.prototype.postMessage=function(payload,...rest){
        if (payload?.bounded && payload.buffers) {
          if (!target) {
            index=raw.chatIndex;
            listener=this.onmessage;
            target=this;
            this.onmessage=event=>held.push(event);
          } else if(target!==this) throw Error('unexpected second worker');
          count++;
        }
        return send.call(this,payload,...rest);
      };
      db.all=function(sql,...args) {
        const result=read.call(this,sql,...args);
        if (sql.includes('WITH page AS MATERIALIZED') && ++pages===2 && target) {
          useful=!index.closed;
          if(mode==='cancel')ctrl.abort();
          if(mode==='edit')db.run('UPDATE messages SET content=? WHERE id=?','剛更新的文字','large_1');
          resume();
        }
        return result;
      };
      const find=async q=>{
        const r=await fetch('/api/conversations/'+encodeURIComponent(cid)+'/search?'+new URLSearchParams({q,indexed:'1'}),{signal:ctrl.signal});
        if (!r.ok)throw Error('lookup '+r.status);
        return (await r.json()).map(row=>row.id);
      };
      try {
        let ids;
        try { ids=await find('第1則'); }
        catch(error) {
          if(mode!=='cancel' || error.name!=='AbortError')throw error;
          ids=[];
        }
        if(!target || !released || !useful)throw Error('worker discarded before SQL could take over');
        if(mode==='late'){
          const before=count;
          const next=await find('第6000則');
          if(!index.received || index!==raw.chatIndex || before!==count || next.join()!=='large_6000')
            throw Error('first delivery did not recover the existing index');
        } else if (raw.chatIndex || !index.closed || index.pending.size) {
          throw Error('old worker retained after '+mode);
        }
        output.push({mode,ids,pages,failed:!!WarmthFluid.snapshot().searchWorker?.failures});
      } finally {
        if(target&&!released)resume();
        db.all=read;
        Worker.prototype.postMessage=send;
        ctrl.abort();
        raw.chatIndex?.close();
      }
    }
    return output;
  },cid);
  console.log('Late worker',JSON.stringify(runs));
  for(const {mode,ids,pages,failed} of runs) {
    assert.equal(failed,false,'a late ack, cancellation or edit is not an outage');
    assert.deepEqual(ids,mode==='late'?['large_1']:[]);
    assert.ok(pages>=2);
  }
}

// Stop delivery to a real Worker. Verify fallback against the local database,
// including an origin edit. The worker is never supplied synthetic answers.
async function verifyStall(page,cid,baseline) {
  const result=await page.evaluate(async cid=>{
    const db=YWVecMemApp.db, raw=db.raw;
    let blocked=0, started=0, captured;
    const post=Worker.prototype.postMessage;
    const search=async q=>{
      const t=performance.now();
      const params=new URLSearchParams({q,indexed:'1'});
      const r=await fetch('/api/conversations/'+encodeURIComponent(cid)+'/search?'+params);
      if (!r.ok) throw Error('search failed '+r.status);
      const rows=await r.json();
      return {ms:Math.round(performance.now()-t),ids:rows.map(row=>row.id)};
    };
    Worker.prototype.postMessage=function(payload,...rest){
      if (payload?.bounded && payload.buffers) {
        if(!blocked)started=performance.now();
        ++blocked;
        captured=raw.chatIndex;
        return;
      }
      return post.call(this,payload,...rest);
    };
    const prep=new AbortController();
    try {
      await WarmthSearch.prepare(cid,prep.signal);
      const first=await search('第1則');
      const elapsed=Math.round(performance.now()-started);
      if(!blocked || !captured || !captured.closed || captured.pending.size || raw.chatIndex || raw.searchBlocks)
        throw Error('unreleased worker after no reply');
      const held=blocked;
      db.run("UPDATE messages SET content=? WHERE id='large_1'",'停頓後的修改');
      const changed=await search('停頓後的修改');
      const absent=await search('第1則');
      return {first,changed,absent,elapsed,held,blocked};
    } finally {
      Worker.prototype.postMessage=post;
      prep.abort();
    }
  },cid);
  console.log('Unresponsive search worker',JSON.stringify(result));
  if (!baseline) assert.deepEqual(await page.evaluate(()=>WarmthFluid.snapshot().searchWorker),{failures:1,timeouts:1});
  assert.deepEqual(result.first.ids,['large_1']);
  assert.deepEqual(result.changed.ids,['large_1']);
  assert.deepEqual(result.absent.ids,[]);
  if(!baseline)assert.equal(result.blocked,result.held,'do not reopen a stalled worker for the next keystroke');
}

// Submit while the final directory transfer is held. All pages come from
// real SQLite and are processed by the same dedicated worker as the UI.
async function verifyPickerHandoff(page,cid) {
  const result=await page.evaluate(async cid=>{
    const db=YWVecMemApp.db, raw=db.raw;
    const post=Worker.prototype.postMessage, read=db.all;
    const log=[];
    const stats=()=>WarmthFluid.snapshot()['search-index']?.n||0;
    for(const mode of ['single','several','cancel','edit','cover','disable','data','low']) {
      const before=stats(),policy=WarmthFluid.config,scans=WarmthFluid.snapshot()['search-scan']?.n||0;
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
        const option=({disable:'preload',data:'saveData',low:'lowMemory'})[mode];
        if(option || mode==='edit' || mode==='cover') {
          if(mode==='edit') db.run("UPDATE messages SET content=? WHERE id='large_55555'",'新版本關鍵字');
          else if(option) {
            if(!WarmthFluid.save({...policy,[option]:option!=='preload'}) || WarmthFluid.policy.preload)
              throw Error('resource policy not applied');
          } else prep.abort();
          if(await index.ready || !index.closed || raw.chatIndex || raw.searchBlocks || index.pending.size)
            throw Error(mode+' held a stale directory');
          if(stats()!==before)throw Error('abandoned index counted as ready');
          if (option) {
            await WarmthSearch.prepare(cid,prep.signal);
            if(raw.chatIndex || raw.searchBlocks)throw Error('prepared despite the resource policy');
          }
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
        if(stats()!==before+(mode==='cancel'?0:1))throw Error(mode+' incorrect indexing sample count '+[before,stats()]);
        if((WarmthFluid.snapshot()['search-scan']?.n||0)!==scans+(mode==='several'?1:0))
          throw Error(mode+' counts a one-off scan as another index');
        log.push(mode);
      } finally {
        if(WarmthFluid.config!==policy)WarmthFluid.save(policy);
        db.all=read;
        Worker.prototype.postMessage=post;
        query.abort();prep.abort();
        raw.chatIndex?.close();raw.searchBlocks?.release();
      }
    }
    return log;
  },cid);
  assert.deepEqual(result,['single','several','cancel','edit','cover','disable','data','low']);
  console.log('✓ Prepared room search while typing, cancelling, editing and leaving the picker');
}
