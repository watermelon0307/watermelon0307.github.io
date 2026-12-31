// SEARCH_VARIANT=previews ROOM_CASE=oversize node tools/perf-test/chat-recovery.e2e.mjs
// Real chat preview route on the isolated local database. Time only the read,
// not seeding or a tap. Record page counts, never return queries or bodies.
import assert from 'node:assert/strict';

export async function verifyPreviews(page,cid,baseline){
  const samples=await page.evaluate(async cid=>{
    const rooms=[[cid,'reader_17']],out=[];
    const db=YWVecMemApp.db,read=db.get;
    let calls=0;
    db.get=function(sql,...args){
      if(sql.includes(' AS possible')) calls++;
      return read.call(this,sql,...args);
    };
    try {
      for(const v of [2,1]){
        for(const q of ['第1則','看海','第96005則','遠方。','無對照一組']){
          calls=0;
          const t=performance.now();
          const r=await fetch('/api/chat/previews',{method:'POST',headers:{'Content-Type':'application/json'},
            body:JSON.stringify({v,rooms,q,kind:''})});
          const data=await r.json();
          if(!r.ok||data.failed) throw Error([r.status,data.error,data.failed].join('/'));
          const hits=v===2?data.groups[0]?.hits||[]:data.hits;
          out.push({v,calls,stored:db.raw.previewPages?.size||0,ms:Math.round(performance.now()-t),
            n:hits.length,first:hits[0]?.id??null});
        }
      }
      return out;
    } finally { db.get=read; }
  },cid);
  console.log('Long previews',JSON.stringify(samples));
  assert.deepEqual(samples.map(r=>r.first),[...Array(2)].flatMap(()=>['large_1','large_100000',null,'large_95000',null]));
  assert.deepEqual(samples.map(r=>r.n),[1,3,0,2,0,1,60,0,2,0]);
  if(baseline)return;
  for(const start of [0,5]){
    const [cold,common,...warm]=samples.slice(start,start+5);
    assert.ok(cold.stored>0 && cold.calls>0);
    assert.equal(common.calls,0,'do not prepare common recent hits');
    assert.ok(warm.every(r=>r.calls<cold.calls/3),'reused bounds for different terms');
  }
  await page.evaluate(async cid=>{
    const db=YWVecMemApp.db,raw=db.raw;
    const send=(q,opts={})=>fetch('/api/chat/previews',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({v:2,rooms:[[cid,'reader_17']],q,kind:'',...opts})});
    const check=async(q,expected,opts={})=>{
      const r=await send(q,opts),data=await r.json();
      const hits=(opts.v===1?data.hits:data.groups?.[0]?.hits)||[];
      const ids=hits.map(h=>h.id).join(',');
      if(!r.ok || data.failed || ids!==expected || JSON.stringify(data).includes('never_show_me'))
        throw Error('Preview mismatch '+JSON.stringify([r.status,ids,expected]));
    };
    // Restrict the rest of the checks to an old range. Give many rows the
    // same timestamp to exercise the tied cursor and the older rows below it.
    const state=raw.previewPages;
    const base=db.get("SELECT created_at AS t FROM messages WHERE id='large_1'").t;
    const update=(n,patch={})=>{
      const {text='平常訊息',meta={},kind='text',from='user'}=patch;
      db.run("UPDATE messages SET kind=?,content=?,meta=?,sender=? WHERE id=?",kind,text,
        typeof meta==='string'?meta:JSON.stringify(meta),from,'large_'+n);
    };
    db.tx(()=>{
      db.run("UPDATE messages SET created_at=? WHERE conversation_id=? AND created_at BETWEEN ? AND ?",base+6500,cid,base+3200,base+6500);
      update(7,{text:'海上日落'});
      update(800,{text:'春日散步',meta:{sub:'A\u0301ＢＣ',private_note:'never_show_me'}});
      update(1000,{kind:'image',text:'never_show_me',meta:{caption:'雲朵相片',url:'never_show_me'}});
      update(1450,{kind:'voice',meta:{transcript:'ｱｵｿﾞﾗ',audio:'never_show_me'}});
      update(1600,{kind:'text',text:'never_show_me',meta:{files:[{name:'沉默清單',url:'never_show_me'}]}});
      update(1770,{text:'失效紀錄',meta:{hidden:true}});
      update(1990,{text:'失效紀錄',meta:{recalled:true}});
      update(2011,{text:'失效紀錄',from:'reader_9'});
      update(2690,{text:'失效紀錄',meta:'{'});
      update(3355,{text:'同刻結果'});
      update(5200,{text:'同刻結果'});
      update(6050,{text:'許'.repeat(1100)+'雨後的小船'});
      update(6193,{text:'短句\u0000之後'});
      update(6400,{text:'含有\u0001控制'});
      update(7100,{text:'同刻結果'});
      update(8221,{text:'心願🪄'});
      db.run("UPDATE messages SET created_at=? WHERE conversation_id=? AND created_at>?",base-1000,cid,base+9000);
      db.run('UPDATE conversations SET settings=? WHERE id=?',JSON.stringify({sealAt:base-1}),cid);
    });
    if(raw.previewPages || state.size) throw Error('edits retained a preview');
    await __yuwenLocal.flush();
    await check('找不到的字','');
    if(!raw.previewPages?.size)throw Error('misses did not produce any page hints');
    await check('ábc','large_800');
    await check('雲朵相片','large_1000');
    await check('あおぞら','large_1450');
    await check('沉默清單','large_1600');
    await check('之後','large_6193');
    await check('之後','large_6193',{v:1});
    await check('控制','large_6400');
    if(db.get("SELECT content FROM messages WHERE id='large_6193'").content!=='短句\u0000之後')
      throw Error('snapshot truncated the message at NUL');
    await check('失效紀錄','');
    await check('never_show_me','');
    await check('同刻結果','large_7100,large_5200,large_3355');
    await check('雨後的小船','large_6050');
    await check('心願🪄','large_8221');
    await check('海上日落','large_7');
    // The general drawer deliberately matches a different projection.
    await check('雲朵相片','',{v:1});
    await check('あおぞら','',{v:1});
    await check('ábc','large_800',{v:1});
    await check('雲朵相片','large_1000',{v:1,kind:'image'});
    await check('同刻結果','large_5200,large_3355',{v:1,after:base+6500,until:base+6501});
    if(JSON.stringify(WarmthFluid.snapshot()).includes('海上日落'))throw Error('sensitive diagnostic');
    const counters=WarmthFluid.snapshot().searchPages;
    if(!(counters?.checked>counters?.skipped && counters.skipped>60))
      throw Error('real page reuse missing from diagnostics');
    if(raw.previewPages.size>320 || Object.keys(raw.previewPages).sort().join()!=='release,size')
      throw Error('private page evidence exposed');
    const original=WarmthFluid.config;
    try {
      if(!WarmthFluid.save({...original,lowMemory:true}) || raw.previewPages)throw Error('low memory');
      await check('海上日落','large_7');
      if(raw.previewPages)throw Error('built hints under pressure');
    } finally { WarmthFluid.save(original); }
    const previousCount=WarmthFluid.snapshot().searchPages;
    if(previousCount.checked!==counters.checked)throw Error('diagnostics counted an ineligible page');
    await check('省電模式','');
    if(!raw.previewPages)throw Error('preparation not restored');
    db.run("UPDATE messages SET content='完全不同' WHERE id='large_7'");
    if(raw.previewPages)throw Error('message edit retained old proof');
    await check('海上日落','');
    await check('完全不同','large_7');
    db.run('UPDATE conversations SET settings=? WHERE id=?',JSON.stringify({sealAt:base+10}),cid);
    if(raw.previewPages)throw Error('seal change retained old proof');
    await check('完全不同','');
    // A committed write between slices must stop both cached and normal
    // passes. It must not turn a stale page into a valid negative result.
    raw.previewPages?.release();
    const get=db.get;
    let interrupted=false;
    try {
      db.get=function(sql,...values){
        const result=get.call(this,sql,...values);
        if(!interrupted && sql.includes(' AS possible')){
          interrupted=true;
          queueMicrotask(()=>update(1010,{text:'封存前的紙條'}));
        }
        return result;
      };
      const response=await send('封存前的紙條');
      if(!interrupted || response.status!==409 || (await response.json()).groups || raw.previewPages)
        throw Error('interrupted read reused a stale page');
    } finally { db.get=get; }
    await check('封存前的紙條','large_1010');
    if(!raw.previewPages)throw Error('no hints before leaving');
    document.dispatchEvent(new Event('yw:guest-changed'));
    if(raw.previewPages)throw Error('identity change retained old proof');
  },cid);
  console.log('✓ Long previews, tied timestamps, projections, export, edit, seals, pressure and identity release');
}
