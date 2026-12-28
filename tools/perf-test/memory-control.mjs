import assert from 'node:assert/strict';

// Exercise the same SQLite profile and IDB store, before the first full
// vector query. The second character id intentionally contains the first.
export async function checkMemoryControl(page,size) {
  const report=await page.evaluate(async()=>{
    const V=YWVecMem, {owner,second}=pageStats;
    const get=IDBObjectStore.prototype.getAll, keys=IDBObjectStore.prototype.getAllKeys;
    const calls=window.controlIO={full:0,maintenance:0,rows:[],keys:[]};
    let abort;
    IDBObjectStore.prototype.getAll=function(range,n) {
      if (this.name==='v') {
        if (range?.lower===owner+'|mem|' || range?.lower===second+'|mem|') calls.rows.push(n);
        // The independent startup prune walks the entire account in
        // pages of 96. Track it separately, including on slower browsers.
        else if (n===96 && range?.upper===undefined) calls.maintenance++;
        else calls.full++;
      }
      return get.apply(this,arguments);
    };
    IDBObjectStore.prototype.getAllKeys=function(range,n) {
      if (this.name==='v') {
        calls.keys.push(n);
        if (abort) { abort.abort(); abort=null; }
      }
      return keys.apply(this,arguments);
    };
    const t=performance.now();
    const panel=await V.overview(owner);
    const load=performance.now()-t;
    if (!panel) throw Error('missing local overview');
    const {db}=V._app(), all=db.all, sql={pages:0,misses:0};
    db.all=function(query,...args) {
      const result=all.call(this,query,...args);
      if (query.includes('m.rowid AS pos,m.created_at AS stamp')) {
        sql.pages++;
        if (query.includes('m.content')) throw new Error('Re-reading indexed message bodies');
      }
      if (query.includes('m.rowid IN (SELECT value FROM json_each(?))')) {
        sql.misses+=result.length;
        if (result.some(row=>row.id.startsWith('source'))) throw new Error('Re-reading an indexed message');
      }
      return result;
    };
    let remaining;
    try { remaining=await panel.pending(); }
    finally { db.all=all; }
    const estimate=performance.now()-t-load;
    const other=await V.overview(second);
    const cancelled=new AbortController();
    const stop=await V.overview(owner,{signal:cancelled.signal});
    abort=cancelled;
    const interrupted=await stop.pending().then(()=>false,e=>/已停止/.test(e.message));
    pageStats.firstPage=()=>V.setEnabled(owner,false);
    let denied,disabled;
    try {
      denied=await V.overview(owner).then(()=>false,e=>/已停止/.test(e.message));
      const previous=calls.rows.length;
      const off=await V.overview(owner);
      disabled=off?.count.total===panel.count.total && !off?.pending && previous===calls.rows.length;
    } finally { V.setEnabled(owner,true); }
    const auth=localStorage.getItem('yowen_session');
    pageStats.firstPage=()=>localStorage.setItem('yowen_session',JSON.stringify({id:'different',login:'fresh'}));
    let switched;
    try {
      switched=await V.overview(owner).then(()=>false,e=>/已停止/.test(e.message));
    } finally { localStorage.setItem('yowen_session',auth); }
    // One new visible message among many indexed ones. Existing hidden
    // and inactive variants must still be excluded.
    db.run("INSERT INTO messages(id,conversation_id,sender,content,created_at) VALUES('late-page','pa','user','週末整理書單',?)",Date.now());
    const expired=await panel.pending().then(()=>false,e=>/已停止/.test(e.message));
    if (!expired) throw Error('Previous permissions must be invalid after disabling');
    const missing=await (await V.overview(owner)).pending();
    const old=db.get("SELECT content FROM memories WHERE id='pm'").content;
    db.run("UPDATE memories SET content='更正後的內容' WHERE id='pm'");
    let corrected;
    const record=()=>indexRecord(owner+'|mem|pm');
    try {
      const updated=await V.overview(owner);
      corrected=updated.count.mem===1 && (await record()).text==='更正後的內容';
    } finally { db.run("UPDATE memories SET content=? WHERE id='pm'",old); }
    const start=calls.rows.length;
    const loaded=await V.overview(owner);
    const noFull=(await record()).text===old && loaded?.count.total===panel.count.total && calls.rows.length-start===1 && !calls.full;
    sessionStorage.setItem('warmth.memory.char',owner);
    return {load:Math.round(load),estimate:Math.round(estimate),count:panel.count,
      other:other?.count,remaining,missing,sql,interrupted,corrected,noFull,denied,disabled,switched,maintenance:calls.maintenance,
      batches:calls.keys.length,
      keys:Math.max(...calls.keys),limit:Math.max(...calls.rows)};
  });
  console.log('Local memory control counts without reading message vectors',report);
  assert.deepEqual(report.count,{total:size+4,mem:1,msg:size+3,api:0});
  assert.equal(report.other.total,3);
  assert.equal(report.remaining,0);
  assert.ok(report.sql.pages>=size/128 && report.sql.misses<12);
  assert.equal(report.missing,1);
  assert.equal(report.interrupted,true);
  assert.equal(report.corrected,true);
  assert.equal(report.denied,true);
  assert.equal(report.disabled,true);
  assert.equal(report.switched,true);
  assert.equal(report.noFull,true);
  assert.equal(report.keys,512);
  assert.ok(report.batches>=(size+3)/512);
  assert.equal(report.limit,192);

  await page.waitForFunction(()=>window.WarmthOS?.homeReady,null,{timeout:30000});
  await page.evaluate(()=>WarmthOS.nav('Memory.html'));
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page="Memory"]'));
  const frame=page.frames().find(f=>f.url().includes('/Memory.html'));
  await frame.waitForFunction(()=>!!window.MM?.S?.ch && !MM.S.loading);
  await frame.evaluate(()=>MM.go('control',false));
  await frame.locator('#mv-count').waitFor({state:'attached'});
  await frame.waitForFunction(()=>/^\d+ 筆/.test(document.getElementById('mv-count')?.textContent));
  // Opening the hall for the first time adds its real conversation milestone.
  const audit=await page.evaluate(async()=>{
    const {owner}=pageStats, {db}=YWVecMemApp;
    const rows=db.all("SELECT id,kind FROM memories WHERE character_id=? AND scope IS NOT 'me'",owner);
    const stored=await indexRecord(owner,'count');
    const hidden=!!await indexRecord(owner+'|mem|hidden');
    return {full:controlIO.full,added:rows.filter(r=>r.kind==='milestone').length,stored,hidden};
  });
  assert.ok(audit.added>0);
  assert.equal(audit.hidden,false);
  assert.equal(audit.full,0);
  assert.equal(audit.stored,size+4+audit.added);
  assert.ok((await frame.locator('#mv-count').innerText()).startsWith(audit.stored+' 筆'));
  console.log('✓ Actual Memory control view shows the correct local count before reading its message vectors.');

  // Hold the estimate long enough for a real navigation regardless of host
  // speed. Subsequent reads use the original IDB and SQL code.
  await page.evaluate(()=>{
    const V=YWVecMem, read=V.overview;
    const probe=window.controlLife={started:0,stopped:0,done:0};
    V.overview=async (cid,opt)=>{
      const result=await read(cid,opt);
      if (!result?.pending) return result;
      const task=result.pending;
      result.pending=async()=>{
        const {signal}=opt;
        if (++probe.started===1) await new Promise(resolve=>{
          signal.addEventListener('abort',()=>{probe.stopped++;resolve();},{once:true});
        });
        const remaining=await task();
        if (!signal.aborted) probe.done++;
        return remaining;
      };
      return result;
    };
  });
  await frame.evaluate(()=>MM.render());
  await page.waitForFunction(()=>controlLife.started===1);
  await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'));
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page="Notes"]') && controlLife.stopped===1);
  assert.equal(await page.evaluate(()=>controlLife.started),1);
  await page.evaluate(()=>WarmthOS.back());
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page="Memory"]') && controlLife.done>0,null,{timeout:45000});
  assert.equal(await page.evaluate(()=>controlIO.full),0);
  assert.equal(await page.evaluate(()=>controlLife.stopped),1);
  assert.match(await frame.locator('#mv-count').innerText(),/還有 1 則舊訊息沒建索引/);
  console.log('✓ Suspended the estimate behind Notes and recovered after returning to Memory.');
}
