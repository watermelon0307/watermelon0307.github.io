// ROOM_CASE=oversize node tools/perf-test/chat-recovery.e2e.mjs
// A first search that cannot keep every normalized page in memory.
// Fixture creation, SQLite flushes and UI startup stay outside the timings.
import assert from 'node:assert/strict';
export async function verifyLargeSearch(page,cid,baseline) {
  await page.evaluate(async cid=>{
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
    });
    await __yuwenLocal.flush();
  },cid);
  const result=await page.evaluate(async ({cid,baseline})=>{
    const db=YWVecMemApp.db, raw=db.raw;
    const saved=db.all;
    let direct=0;
    db.all=function(sql,...values) {
      if(sql.includes('WITH page AS MATERIALIZED')) direct++;
      return saved.call(this,sql,...values);
    };
    const output=[];
    async function cancelLargeSearch() {
      const controller=new AbortController();
      const {findPositions}=await import('/os/chat-search-index.mjs');
      const pending=findPositions(db,cid,{needle:'取消本次查詢',includeCaption:false,
        indexed:true,limit:20,signal:controller.signal,
        where:['m.conversation_id=?','instr(m.content,?)>0'],bindings:[cid,'取消本次查詢']});
      const index=raw.chatIndex;
      if(!index?.probe?.scanOnly)throw Error('large search did not switch to bounded mode');
      controller.abort();
      const ids=await pending;
      if(ids?.length!==0 || raw.chatIndex || !index.closed || index.probe || index.pending.size)
        throw Error('a cancelled query retained application state');
    }
    async function find(q,params={}) {
      direct=0;
      const start=performance.now();
      const req=await fetch('/api/conversations/'+encodeURIComponent(cid)+'/search?'+new URLSearchParams({q,indexed:'1',...params}));
      if(!req.ok)throw Error('search '+req.status);
      const rows=await req.json();
      output.push({ids:rows.map(x=>x.id),ms:Math.round(performance.now()-start),direct,
        active:!!raw.chatIndex});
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
      return output;
    } finally { db.all=saved;raw.chatIndex?.close(); }
  },{cid,baseline});
  console.log('Oversize',JSON.stringify(result));
  assert.deepEqual(result.map(r=>r.ids),[['large_1'],['large_51001'],['large_95000','large_25000'],[],[],[],['large_96005']]);
  if (!baseline) for(const run of result) {
    assert.equal(run.active,false,'discard consumed large pages and query terms');
    assert.ok(run.direct<=1,'do not repeat the worker scan on the UI thread');
  }
}
