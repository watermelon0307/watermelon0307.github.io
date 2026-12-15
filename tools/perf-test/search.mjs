// PERF_ONLY=search PERF_CPU=1 PERF_MSGS=10000 PERF_FIXTURE=sqlite node tools/perf-test/perf.mjs
import assert from 'node:assert/strict';
export async function verifySearch({p,mf,cid,N,errs}) {
  if(N<200||process.env.PERF_FIXTURE!=='sqlite') throw Error('需要至少 200 則 SQLite 測試訊息');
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
        indexMs=+(performance.now()-warmAt).toFixed(1);
      }
      if(hits.length!==1||hits[0].id!=='perf_'+n)throw Error('搜尋結果不符合原文 '+n);
    }
    const cold=+times.shift().toFixed(1);
    times.sort((a,b)=>a-b);
    const q=v=>+times[Math.ceil(times.length*v)-1].toFixed(1);
    return {N,cold,indexMs,n:times.length,p50:q(.5),p95:q(.95),p99:q(.99)};
  },{cid,N});
  console.log('搜尋',result);
  if(process.env.SEARCH_BASELINE) return result;
  assert.notEqual(result.indexMs,null);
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
