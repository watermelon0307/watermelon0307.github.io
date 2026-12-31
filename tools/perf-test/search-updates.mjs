// SEARCH_UPDATES=1 ROOM_CASE=oversize node tools/perf-test/chat-recovery.e2e.mjs
// Follow a 100k-message archive through an arriving turn, two variants,
// appends, a checkpoint and a recall. Use the real local route and worker.
import assert from 'node:assert/strict';
export async function verifyUpdates(page,cid,baseline) {
  const stalled=process.env.SEARCH_INTERRUPTED==='1';
  const result=await page.evaluate(async ({cid,baseline,stalled})=>{
    const db=YWVecMemApp.db, raw=db.raw;
    const original=db.all, previousGet=db.get, send=Worker.prototype.postMessage;
    const {findPositions}=await import('/os/chat-search-index.mjs');
    const rows=[81000,61000,23000,21000,19000,17000,13000,8500,6500,510];
    if (stalled) rows.push(47500,49200,54000,63000,68000,75000,83201,95502,
      3146,31000,37800,41700,57500,70500,89500,92500);
    rows.sort((a,b)=>b-a);
    const ids=rows.map(n=>'large_'+n);
    const four=[98000,65655,44004,12098].map(n=>'large_'+n);
    const stamp=Date.now()+600000;
    const foreign=db.get('SELECT id FROM conversations WHERE id<>? LIMIT 1',cid).id;
    const observations=[];
    // A message whose turn arrives later is inside a previously excluded
    // block. Looking only beyond max(rowid) cannot discover this message.
    db.tx(()=>{
      for (const id of ids)
        db.run('UPDATE messages SET meta=? WHERE id=?','{"caption":"多處出現"}',id);
      db.run('UPDATE messages SET content=?,turn_id=?,variant=? WHERE id=?','多處出現','arrived',1,'large_99005');
      db.run('UPDATE messages SET content=?,turn_id=?,variant=? WHERE id=?','四處都在','arrived',0,'large_99004');
    });
    await window.__yuwenLocal.flush();

    let pages=0,slices=0,longest=0,reading=0,interrupt,unbounded=0,cursorPages=0;
    let previews=0;
    db.get=function(sql,...args){
      if (sql.includes('yw_unread') && sql.includes('FROM conversations')) previews++;
      return previousGet.call(this,sql,...args);
    };
    Worker.prototype.postMessage=function(data,...args) {
      if(data?.buffers && data.bounded) pages+=data.buffers.length;
      return send.call(this,data,...args);
    };
    db.all=function(sql,...args) {
      if (sql.includes('m.* FROM messages m') && (sql.includes('yw_fold(')||sql.includes('yw_contains(')) &&
          !sql.includes('m.rowid IN (SELECT value FROM json_each(')) unbounded++;
      if (sql.includes('WITH page AS MATERIALIZED')) cursorPages++;
      const part=sql.includes('WHERE m.rowid BETWEEN ? AND ?');
      const start=part?performance.now():0;
      const rows=original.call(this,sql,...args);
      if(part) {
        const span=args[1]-args[0]+1;
        if (span<1 || span>128 || rows.length>span) throw Error('large verification slice '+span);
        slices++;
        reading+=span;
        longest=Math.max(longest,performance.now()-start);
        const once=interrupt;
        interrupt=null;
        once?.(args[0],args[1]);
      }
      return rows;
    };
    function check(ok,reason){if(!ok)throw Error(reason)}
    async function find(stage,q,expected) {
      pages=slices=longest=reading=unbounded=cursorPages=0;
      const start=performance.now();
      const params=new URLSearchParams({q,indexed:'1',kind:'text'});
      const reply=await fetch('/api/conversations/'+encodeURIComponent(cid)+'/search?'+params);
      check(reply.ok,stage+' '+reply.status);
      if(!baseline)check(/no-store/.test(reply.headers.get('cache-control')) && !previews,
        'unexpected inbox preview or cacheable search');
      const got=(await reply.json()).map(r=>r.id);
      check(JSON.stringify(got)===JSON.stringify(expected),stage+' '+JSON.stringify(got));
      check(!raw.chatIndex,stage+' worker retained');
      const item={stage,ms:Math.round(performance.now()-start),pages,slices,reading,unbounded,cursorPages,longest:Math.round(longest)};
      observations.push(item);
      return item;
    }
    async function interruptRead(action) {
      const control=new AbortController();
      let fired=0;
      interrupt=()=>{fired++;action(control);};
      const result=await findPositions(db,cid,{signal:control.signal,needle:'四處都在',
        includeCaption:true,indexed:true,limit:60,
        where:['m.conversation_id=?','m.meta LIKE ?'],bindings:[cid,'%四處都在%']});
      check(fired===1,'not interrupted');
      check(!raw.chatIndex,'worker was not needed');
      return result;
    }
    const add=(id,room,variant,content)=>db.run(
      'INSERT INTO messages(id,conversation_id,turn_id,variant,sender,kind,content,meta,created_at) VALUES(?,?,?,?,?,?,?,?,?)',
      id,room,'incoming',variant,'user','text',content,'{}',stamp);
    const change=(id,content,meta)=>db.run('UPDATE messages SET content = ?, meta = ? WHERE id = ?',content,JSON.stringify(meta),id);
    try {
      const warm=await find('cold','第1則',['large_1']);
      const hint=raw.searchBlocks;
      check(warm.pages>=190 && hint,'missing directory');
      if (stalled) {
        // Keep the real directory, SQL, worker and timeout. Only suppress
        // outgoing requests to the *next* worker to simulate a stalled one.
        let held=0;
        const next=Worker.prototype.postMessage;
        Worker.prototype.postMessage=function(data,...args) {
          if (data?.buffers && data.bounded) { held++; return; }
          return next.call(this,data,...args);
        };
        try {
          await find('timeout','多處出現',ids);
          check(held>0 && raw.searchBlocks===hint,'a timeout must not discard the directory');
          const blocked=held;
          db.run('INSERT INTO turns(id,conversation_id,active_variant,created_at) VALUES(?,?,?,?)','arrived',cid,1,stamp);
          await find('after-turn','多處出現',['large_99005',...ids]);
          await find('few','四處都在',four);
          if (!baseline) {
            const cancelled=await interruptRead(controller=>controller.abort());
            check(cancelled?.length===0,'cancelled recovery returned results');
            const stale=await interruptRead(()=>change('large_12098','已經改寫',{caption:'四處都在'}));
            check(stale===null,'interleaved recovery must not return stale positions');
            await find('changed','四處都在',four);
            check(held===blocked,'another worker during the backoff');
          }
          return observations;
        } finally { Worker.prototype.postMessage=next; }
      }
      await find('four','四處都在',four);
      if(!baseline) {
        const skipped=await interruptRead(c=>c.abort());
        check(skipped?.length===0,'cancelled read returned results');
      }
      await find('before','多處出現',ids);
      db.run('INSERT INTO turns(id,conversation_id,active_variant,created_at) VALUES(?,?,?,?)','arrived',cid,1,stamp);
      const activated=['large_99005',...ids];
      await find('activated','多處出現',activated);
      db.run('INSERT INTO turns(id,conversation_id,created_at) VALUES(?,?,?)','incoming',cid,stamp);
      add('new_match',cid,0,'多處出現，四處都在');
      add('inactive',cid,1,'多處出現，四處都在');
      add('another',foreign,0,'多處出現，四處都在');
      await find('arrivals','多處出現',['new_match',...activated]);
      await find('also-four','四處都在',['new_match',...four]);
      change('new_match','內容已變',{sub:'多處出現'});
      await find('sub','多處出現',['new_match',...activated]);
      change('new_match','內容已變',{recalled:true,sub:'多處出現'});
      await find('recall','多處出現',activated);
      if (!baseline) {
        const stale=await interruptRead(()=>change('large_12098','已經改寫',{caption:'四處都在'}));
        check(stale===null,'an interleaved edit must cancel the hint');
      } else change('large_12098','已經改寫',{caption:'四處都在'});
      await find('edited','四處都在',four);
      // Sparse edits should stay within the bounded SQLite path.
      const more=Array.from({length:18},(_,i)=>'large_'+(95203-4591*i));
      for (const id of more) change(id,'夾頁練習',{});
      await find('wider','夾頁練習',more);
      // Interleave a real write as soon as the first page has been read.
      // A change to an earlier page must also appear in the result.
      async function interleave(list,next,prefix){
        const savedPost=Worker.prototype.postMessage;
        let route='';
        function write(path) {
          if(route)return;
          route=path;
          change(next,'夾頁練習',{});
        }
        interrupt=()=>write('slices');
        Worker.prototype.postMessage=function(data,...args) {
          const r=savedPost.call(this,data,...args);
          if (data?.buffers && data.bounded) write('worker');
          return r;
        };
        try {
          const newer=[...list,next].sort((a,b)=>Number(b.slice(6))-Number(a.slice(6)));
          await find(prefix+'race','夾頁練習',newer);
          check(route && (baseline || route===(prefix?'worker':'slices')),'wrong interrupted path '+route);
          await find(prefix+'recovered','夾頁練習',newer);
          return newer;
        } finally { interrupt=null; Worker.prototype.postMessage=savedPost; }
      }
      const newer=await interleave(more,'large_44004','');
      if (!baseline) {
        // Three writes while reading: an edit in a previously checked
        // range, a recall and a new hit in a formerly excluded range.
        // Rechecking the current SQL is essential, even for earlier IDs.
        let count=0;
        const prior=newer.at(-1), earlier='large_12098', excluded='large_372';
        const pos=db.get('SELECT rowid AS pos FROM messages WHERE id=?',earlier).pos;
        interrupt=(lo,hi)=>{
          check(pos>=lo && pos<=hi,'first edit outside completed slice '+[lo,hi,pos]);
          count++;
          change(earlier,'夾頁練習',{});
          interrupt=()=>{
            count++;
            change(prior,'夾頁練習',{recalled:true});
            interrupt=()=>{
              count++;
              change(excluded,'夾頁練習',{});
            };
          };
        };
        try {
          const visible=[...newer.slice(0,-1),earlier,excluded];
          await find('concurrent','夾頁練習',visible);
          check(count===3,'edits forced a synchronous fallback '+count);
        } finally { interrupt=null; }
        // A burst larger than the revision log must not be silently
        // clipped. The very last edit is the only new visible hit.
        let burst=0;
        interrupt=()=>{
          for(;burst<97;burst++)change('large_'+(1600+burst),burst===96?'夾頁練習':'暫存',{});
        };
        try {
          const visible=[...newer.slice(0,-1),earlier,'large_1696',excluded];
          await find('overflow','夾頁練習',visible);
          check(burst===97,'burst did not interrupt a lookup');
        } finally { interrupt=null; }
        // A denser directory must still start a worker. It may retry once
        // in short slices if the current mask fits the recovery budget.
        const extra=['large_3317','large_16328','large_26811','large_40073',
          'large_47769','large_65200','large_73855','large_79997'];
        for(const id of extra)change(id,'夾頁練習',{});
        await interleave([...newer.slice(0,-1),earlier,'large_1696',excluded,...extra],'large_3000','wide-');
        // The successful scan can rebuild the erased masks as it goes.
        // It must not replace the directory with only the pages it read.
        await find('repaired-untouched','靜謐的海',['large_51001']);
        await find('repaired-fresh','暫存',['large_1695',...Array.from({length:59},(_,i)=>'large_'+(1694-i))]);
        await find('repaired-original','第12098則',[]);
        await find('repaired-caption','四處都在',['large_98000','large_65655']);
        // Check both a control character and a prefix in bound archive IDs.
        const counted='pasted\u0000part';
        add('pasted',cid,0,'近似識別碼');
        add(counted,cid,0,'異體識別碼');
        await find('repaired-counted','異體識別碼',[counted]);
        await find('repaired-prefix','近似識別碼',['pasted']);
        change('large_16328','補上一句',{sub:'核對讀音'});
        await find('repaired-new-edit','核對讀音',['large_16328']);

        // Cancel or edit after the last batch, just before a complete
        // worker answer could be installed. A subsequently requested
        // query must not be allowed to use any of the abandoned masks.
        for(let i=0;i<26;i++) change('large_'+(850+3700*i),'更正這段',{});
        const last='large_45678';
        async function abandon(kind) {
          const controller=new AbortController(), saved=Worker.prototype.postMessage;
          let calls=0;
          Worker.prototype.postMessage=function(data,...args) {
            const result=saved.call(this,data,...args);
            if (data?.takeDirectory) {
              calls++;
              if (kind==='abort') controller.abort();
              else change(last,'交接時更正',{});
            }
            return result;
          };
          let positions;
          try {
            positions=await findPositions(db,cid,{signal:controller.signal,needle:'交接時更正',
              indexed:true,limit:60,includeCaption:false,
              where:['m.conversation_id=?','instr(m.content,?)>0'],bindings:[cid,'交接時更正']});
          } finally { Worker.prototype.postMessage=saved; }
          check(calls===1 && !raw.chatIndex && raw.searchBlocks===hint,'no interrupted repair '+kind);
          check(kind==='abort' ? positions?.length===0 : positions===null,'stale late result '+kind);
        }
        await abandon('abort');
        await abandon('edit');
        await find('repair-again','交接時更正',[last]);
        await find('repaired-again','交接時更正',[last]);
      }
      check(raw.searchBlocks===hint,'unexpected directory replacement');
      // More than the shared allowance of IDs must drop the hint.
      for(let i=0;i<97;i++)add('surplus_'+i,cid,0,'新訊息');
      check(!raw.searchBlocks,'large tail retained');
      return observations;
    } finally {
      Worker.prototype.postMessage=send;
      db.all=original;
      db.get=previousGet;
      raw.chatIndex?.close();
      raw.searchBlocks?.release();
    }
  },{cid,baseline,stalled});
  console.log('Update search',JSON.stringify(result));
  if (!baseline) for(const r of result.slice(1)) {
    assert.equal(r.unbounded,0,r.stage+' full archive read');
    if (stalled) {
      assert.equal(r.pages,0,'no further requests for message bodies');
      const small=['few','changed'].includes(r.stage);
      assert.ok(r.cursorPages<2 && r.slices>=(small?4:18) && r.reading<=(small?1024:4096),r.stage+' used the wrong fallback');
      continue;
    }
    if (r.stage==='repair-again') {
      assert.ok(r.pages>=25 && r.pages<=30 && r.cursorPages===1,r.stage+' '+r.pages);
    } else if (r.stage.startsWith('repaired-')) {
      assert.equal(r.pages+r.cursorPages,0,r.stage+' repeated scan');
      assert.ok(r.reading<=1024,r.stage+' excessive reread');
    } else if (['four','also-four','edited'].includes(r.stage)) {
      assert.equal(r.pages,0,r.stage);
      assert.ok(r.slices>=4 && r.reading<=1024,r.stage);
    } else if (['before','activated','arrivals','sub','recall'].includes(r.stage)) {
      assert.equal(r.pages,0,r.stage+' worker');
      assert.ok(r.slices>=10 && r.reading<=2048 && !r.cursorPages,r.stage+' unexpected span');
    } else if (r.stage==='concurrent') {
      assert.equal(r.pages+r.cursorPages,0,'unexpected restart');
      assert.ok(r.slices>=19 && r.reading<=3072,'bounded revalidation');
    } else if (r.stage==='overflow') {
      assert.ok(!r.pages && r.slices>20 && r.reading<=6144,r.stage);
    } else if (r.stage==='wide-race') {
      assert.ok(r.pages>=1 && r.pages<=28 && r.cursorPages===1,'only the interrupted worker');
      assert.ok(r.slices>=26 && r.reading<=4096,'the revised directory must be checked again');
    } else if (['wider','race','recovered'].includes(r.stage)) {
      assert.equal(r.pages,0,'no worker started for sparse changes');
      assert.ok(r.slices>=19 && r.reading<=3072,r.stage+' '+r.slices);
    } else {
      assert.equal(r.slices,0,r.stage);
      assert.ok(r.stage==='wide-recovered' && r.pages>24 && r.pages<=32,r.stage+' '+r.pages);
    }
  }
}
