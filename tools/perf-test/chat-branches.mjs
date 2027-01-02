// Exercise real loopback branch creation, edit, compare and transaction
// rollback. Every history, attachment reference and profile is disposable.
import assert from 'node:assert/strict';

export async function verifyBranches(page,baseline) {
  const n=Number(process.env.BRANCH_ROWS||1200);
  assert.ok(Number.isSafeInteger(n) && n>=1000 && n<=100000);
  const reopen=process.env.BRANCH_REOPEN==='1';
  const result=await page.evaluate(async ({n,baseline,reopen})=>{
    const db=YWVecMemApp.db, cid='room_17';
    const t=Date.now();
    function check(ok,reason){ if(!ok)throw Error(reason) }
    // Ignore the original 150 rows through the normal seal marker.
    db.tx(()=>{
      db.run("UPDATE conversations SET settings=? WHERE id=?",JSON.stringify({
        sealAt:t-1,noRecall:true,quiet:true
      }),cid);
      db.run("INSERT INTO turns(id,conversation_id,active_variant,created_at) VALUES('branch-turn',?,1,?)",cid,t);
      db.run(`WITH RECURSIVE seq(i) AS (SELECT 1 UNION ALL SELECT i+1 FROM seq WHERE i<?)
        INSERT INTO messages(id,conversation_id,turn_id,variant,sender,kind,content,created_at,meta,deleted_at)
        SELECT 'note_'||i,?,CASE WHEN i IN (7,8) THEN 'branch-turn' END,i=8,
          CASE WHEN i=3 THEN 'someone' WHEN i%11=0 THEN 'reader_17' ELSE 'user' END,
          CASE WHEN i=4 THEN 'image' ELSE 'text' END,
          '海風拂過第'||i||'間窗。'||?,?+(i-1)/4,
          CASE WHEN i=5 THEN '{"visit":true}' WHEN i=6 THEN '{"error":true}'
          WHEN i=9 THEN '{"recalled":true}' WHEN i=10 THEN ? ELSE '{}' END,
          CASE WHEN i=2 THEN ? END FROM seq ORDER BY i`,
        n,cid,'測試字句。'.repeat(reopen?180:6),t,JSON.stringify({files:[{url:'/uploads/fd_1',name:'紙船.txt'}],
          caption:'檔案仍在',fdHead:true,whisper:{t:'不分享'},original:'之前的文字'}),t);
    });
    const masked=['{"hidden":true}','{"rejected":true}','null','["partial"]','"invalid"'];
    for (const [i,meta] of masked.entries()) db.run(
      "INSERT INTO messages(id,conversation_id,sender,content,created_at,meta) VALUES(?,?,?,?,?,?)",
      'masked_'+i,cid,'user','只留在原對話 '+i,t+1,meta);
    const request=async(path,body,method='POST')=>{
      const r=await fetch('/api/'+path,{method,headers:{'Content-Type':'application/json'},
        ...(body==null?{}:{body:JSON.stringify(body)})});
      return {status:r.status,data:await r.json()};
    };
    const create=messageId=>request('conversations/'+cid+'/branches',{messageId,title:'星期六'});
    const edit=(id,text)=>request('messages/'+id,{text},'PUT');
    const text=id=>db.get("SELECT content FROM messages WHERE id=?",id)?.content;
    const counts=()=>db.get('SELECT (SELECT COUNT(*) FROM messages) AS messages, (SELECT COUNT(*) FROM conversations) AS rooms');
    const originalCounts=counts();
    const checkRejected=(attempt,id,before)=>{
      const after=counts();
      const delta={messages:after.messages-before.messages,rooms:after.rooms-before.rooms};
      // Status alone cannot distinguish a failed module load from an
      // accepted branch. Never log chat content or credentials.
      check(!delta.messages&&!delta.rooms,'unexpected branch writes for '+id+' HTTP '+attempt.status+' '+JSON.stringify(delta));
      check(attempt.status===404,'expected 404 for '+id+', received '+attempt.status+' with no new rows');
    };
    for (const id of [...masked.map((_,i)=>'masked_'+i),'read_17_1','note_2','note_3','note_4','note_5','note_6','note_7','note_9','read_15_150']) {
      const attempt=await create(id);
      checkRejected(attempt,id,originalCounts);
    }
    db.run("INSERT INTO messages(id,conversation_id,sender,content,created_at,meta) VALUES(?,?,?,?,?,?)",
      'incomplete',cid,'user','舊備份不完整',t+1,'{');
    const beforeIncomplete=counts();
    checkRejected(await create('incomplete'),'incomplete',beforeIncomplete);
    const start=counts();
    if (!baseline) {
      // Lock the disposable fixture before dispatch, then restore it. A
      // denied request must not write even if it requests an inbox row.
      const agent=window.YWPhoneAgent;
      try {
        window.YWPhoneAgent={locked:true};
        const denied=await request('conversations/'+cid+'/branches',{
          messageId:'note_601',title:'授權失效',inboxRow:true});
        check(denied.status===409 && !denied.data.inboxRow &&
          JSON.stringify(counts())===JSON.stringify(start),'locked account saved a branch');
      } finally { window.YWPhoneAgent=agent; }
    }
    const original=text('note_601'), prior=db.run;
    // Simulate a storage failure after the copy has begun. Both writes
    // and the pre-edit backup must disappear, even with a savepoint.
    let writes=0;
    db.run=function(sql,...args){
      if (/INSERT INTO messages\(id,conversation_id,sender,content/i.test(sql) && ++writes===2)
        throw Error('fixture: storage full');
      return prior.call(this,sql,...args);
    };
    let failed;
    try { failed=await edit('note_601','未完成'); }
    finally { db.run=prior; }
    check(failed.status===500 && writes===2 && text('note_601')===original &&
      JSON.stringify(start)===JSON.stringify(counts()),'an interrupted edit changed the room');
    const checkRoom=(id,pivot,count)=>{
      const settings=JSON.parse(db.get('SELECT settings FROM conversations WHERE id=?',id).settings);
      check(settings.branchOf===cid && settings.branchPoint===pivot && settings.quiet===true &&
        settings.noRecall===true,'did not keep branch isolation');
      const state=db.get(`SELECT count(*) AS n,sum(CASE WHEN
          json_extract(meta,'$.branchCopy') AND json_extract(meta,'$.noMem') AND
          turn_id IS NULL AND kind='text' AND sender IN ('user','reader_17')
        THEN 0 ELSE 1 END) AS bad FROM messages WHERE conversation_id=?`,id);
      check(state.n===count && !state.bad,'invalid copied rows '+state.n+' / '+count);
      const file=JSON.parse(db.get("SELECT meta FROM messages WHERE conversation_id=? AND content LIKE '海風拂過第10間%' LIMIT 1",id).meta);
      check(file.files?.[0]?.url==='/uploads/fd_1' && file.caption==='檔案仍在' && file.fdHead===true &&
        !file.whisper && !file.original,'file fields did not match the copy policy');
    };
    if (!baseline) {
      // A successful SQL statement can still have written fewer rows.
      // Never expose a partial room, even through explicit branch creation.
      // A snapshot reopens sql.js and drops TEMP triggers. Keep the
      // failure fixture on the disposable database and exercise that
      // reopen before checking rollback, even on a fast machine.
      db.run(`CREATE TRIGGER skip_copy BEFORE INSERT ON messages
        WHEN json_extract(NEW.meta,'$.branchCopy')=1 AND NEW.content LIKE '海風拂過第10間%'
        BEGIN SELECT RAISE(IGNORE); END`);
      let short;
      try {
        await window.__yuwenLocal.flush();
        check(db.get("SELECT 1 AS armed FROM sqlite_master WHERE type='trigger' AND name='skip_copy'")?.armed===1,
          'short write fixture missing');
        short=await create('note_601');
      }
      finally { db.run("DROP TRIGGER IF EXISTS skip_copy"); }
      check(short.status===500 && short.data.error &&
        JSON.stringify(start)===JSON.stringify(counts()),'incomplete branch committed');
    }
    const rows=await create('note_601');
    check(rows.status===200 && rows.data.count===594,'invalid copy boundary '+rows.status+' / '+rows.data.count);
    checkRoom(rows.data.id,'note_601',594);
    check(!Object.hasOwn(rows.data,'inboxRow'),'receipt unexpectedly included a private preview');
    const get=(id,off)=>db.get(`SELECT content FROM messages WHERE conversation_id=?
      ORDER BY created_at,rowid LIMIT 1 OFFSET ?`,id,off)?.content;
    check(get(rows.data.id,0)===text('note_1') && get(rows.data.id,1)===text('note_8') &&
      get(rows.data.id,593)===original,'tie order changed');
    await window.__yuwenLocal.flush(); // export reopens the sql.js handle
    const all=db.all;
    let across=0;
    writes=0;
    db.run=function(sql,...args){
      if (/INSERT INTO messages\(id,conversation_id,sender,content/i.test(sql)) ++writes;
      return prior.call(this,sql,...args);
    };
    db.all=function(sql,...args){
      const result=all.call(this,sql,...args);
      if (result.some(r=>r.id==='note_601')) across+=result.reduce((sum,r)=>sum+(r.content?.length||0),0);
      return result;
    };
    const begin=performance.now();
    let backup;
    try { backup=await edit('note_601','更正後'); }
    finally {db.all=all;db.run=prior;}
    const ms=Math.round(performance.now()-begin), id=backup.data.branchId;
    check(backup.status===200 && id && text('note_601')==='更正後','edit did not create backup');
    checkRoom(id,'note_601',n-7);
    check(get(id,593)===original && get(id,n-8)===text('note_'+n),'original text changed');
    const made=counts();
    const again=await edit('note_601','更正後');
    check(again.status===200 && JSON.stringify(made)===JSON.stringify(counts()),
      'retry duplicated the pre-edit backup');
    let materialized=0;
    db.all=function(sql,...args){
      const rows=all.call(this,sql,...args);
      if(rows.length>100 && rows[0]?.content) materialized+=rows.length;
      return rows;
    };
    let compare;
    const cmpStart=performance.now();
    try { compare=await request('conversations/'+cid+'/compare/'+id,null,'GET'); }
    finally { db.all=all; }
    const cmp=Math.round(performance.now()-cmpStart);
    const c=compare.data;
    check(compare.status===200 && c.common===593 && c.left.total===n-7 && c.right.total===n-7 &&
      c.left.lines[0].text==='更正後' && c.right.lines[0].text===original,'wrong branch comparison');
    if (!baseline) {
      check(writes===Math.ceil((n-7)/512),'unexpected number of insert batches '+writes);
      check(!across,'loaded entire bodies '+across);
      check(!materialized,'loaded both histories '+materialized);
    }
    check(c.left.lines.length===10 && c.right.lines.length===10,'preview size');
    const prefix=await request('conversations/'+rows.data.id+'/compare/'+id,null,'GET');
    check(prefix.data.common===594 && !prefix.data.left.lines.length && prefix.data.right.lines.length===10,
      'shorter branch is a strict prefix');
    const same=await request('conversations/'+rows.data.id+'/compare/'+rows.data.id,null,'GET');
    check(same.data.common===594 && !same.data.left.lines.length && !same.data.right.lines.length,'same branch');
    check((await request('conversations/'+cid+'/compare/room_16',null,'GET')).status===400,
      'unrelated room reached preview');
    check(db.get("SELECT COUNT(*) AS n FROM messages WHERE id LIKE 'masked_%' AND conversation_id=?",cid).n===masked.length &&
      text('incomplete')==='舊備份不完整','originals were modified');
    check(!db.get("SELECT id FROM messages WHERE conversation_id<>? AND (content LIKE '只留在原對話%' OR content='舊備份不完整') LIMIT 1",cid),
      'unavailable rows appeared in another conversation');
    if (!baseline) {
      // Equal bytes are a fast path only. Preserve the normal decoder for
      // embedded NUL, a leading BOM, legacy data, and sender-only changes.
      const pair=(left,right)=>{
        const sql='SELECT ?,?', a=db.raw.prepare(sql).stmt(left),b=db.raw.prepare(sql).stmt(right);
        try {
          check(!a.sameTextPair(b),'read without a row');
          check(a.step() && b.step(),'missing input');
          return a.sameTextPair(b);
        } finally { a.free(); b.free(); }
      };
      const v=['user','\uFEFF有\u0000漏掉嗎？🍂'];
      check(pair(v,v) && pair(['', ''],['','']) && !pair(v,['reader_17',v[1]]) &&
        !pair(v,['user',v[1].slice(1)]) && !pair(v,['user','\uFEFF有\u0000漏掉嗎？🍁']) &&
        !pair(['a',1],['a',1]),'incorrect comparison of counted bytes');
      db.run("UPDATE messages SET content=? WHERE id='note_601'",original);
      const path='conversations/'+cid+'/compare/'+id;
      const equal=await request(path,null,'GET');
      check(equal.data.common===n-7 && equal.data.left.lines.length===0,'full prefix lost');
      db.run("UPDATE messages SET sender=CASE WHEN sender='user' THEN 'reader_17' ELSE 'user' END WHERE id=?",'note_'+n);
      const near=await request(path,null,'GET');
      check(near.data.common===n-8 && near.data.left.lines.length===1 &&
        near.data.left.lines[0].mine!==near.data.right.lines[0].mine,'late sender change lost');
    }
    // Label lookup is used by the local queue after a room changes.
    // Never pay for (or disclose) thread titles, profiles or past messages.
    db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES('lookup-group','group','書友會',?,1,1,1)",
      JSON.stringify(['reader_17','private-member']));
    db.run("UPDATE conversations SET members='{' WHERE id='room_16'");
    let labelsBytes=0;
    if (!baseline) {
      const r=await fetch('/api/conversations?view=message-labels');
      check(r.ok && /no-store/.test(r.headers.get('cache-control') || ''),'label query must be private');
      const body=await r.text();
      labelsBytes=new TextEncoder().encode(body).length;
      const {names,rooms}=JSON.parse(body);
      check(names.length && names.every(x=>Object.keys(x).sort().join()==='id,name') &&
        names.find(x=>x.id==='reader_17')?.name===db.get("SELECT name FROM characters WHERE id='reader_17'").name,
        'missing or oversized contact');
      const by=new Map(rooms.map(x=>[x.id,x]));
      check(rooms.every(x=>Object.keys(x).sort().join()==='contact,id,title,type') &&
        by.get(cid)?.contact==='reader_17' && by.get(id)?.contact==='reader_17' &&
        by.get(id)?.title===null && by.get('lookup-group')?.title==='書友會' &&
        by.get('lookup-group')?.contact===null && by.get('room_16')?.contact===null &&
        !body.includes('private-member'),'unexpected room or membership disclosure');
    }
    let length=0;
    if (reopen) {
      db.run("UPDATE conversations SET members=? WHERE id='room_16'",JSON.stringify(['reader_16']));
      db.run("UPDATE messages SET content='更正後' WHERE id='note_601'");
      await __yuwenLocal.flush();
      length=db.raw.savedBytes?.length;
      check(length>=128*1024*1024,'incomplete large save');
    }
    return {n,ms,copied:n-7,writes,across,common:c.common,cmp,materialized,labelsBytes,
      ...(reopen?{id,length}:{})};
  },{n,baseline,reopen});
  if(reopen){
    // Re-enter via the same app entry as the fixture. The intro strips
    // its query on first boot and the static fixture serves no directories.
    await page.goto(new URL('/index.html?from=intro',page.url()).href,{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady &&
      window.YWVecMemApp?.db,null,{timeout:90000});
    const state=await page.evaluate(id=>{
      const db=YWVecMemApp.db;
      return [db.get("PRAGMA quick_check").quick_check,
        db.get("SELECT content FROM messages WHERE id='note_601'").content,
        db.get('SELECT count(*) n FROM messages WHERE conversation_id=?',id).n,
        db.get('SELECT content FROM messages WHERE conversation_id=? ORDER BY created_at,rowid LIMIT 1 OFFSET 593',id).content,
        db.get("SELECT count(*) n FROM messages WHERE conversation_id='room_17' AND id LIKE 'note_%'").n];
    },result.id);
    assert.deepEqual(state,['ok','更正後',n-7,'海風拂過第601間窗。'+'測試字句。'.repeat(180),n]);
    delete result.id;
  }
  console.log('Branch edit',JSON.stringify(result));
}
