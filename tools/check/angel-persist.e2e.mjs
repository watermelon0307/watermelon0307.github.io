// Use a disposable local account. Pause the real snapshot boundary, then
// simulate a full disk. No external service or account is involved.
import {withAngel} from './angel-fixture.mjs';
import assert from 'node:assert/strict';

await withAngel(async(page,base)=>{
  const results=await page.evaluate(async()=>{
    const db=YWVecMemApp.db,raw=db.raw;
    angelAdd('neighbour');
    await api('an/tick',{syncOnly:true,sync:true});
    const {id}=await api('an/post',{text:'SYNTHETIC_A',vis:'friends',operationId:'p'.repeat(64)});
    const other=await api('an/post',{text:'SYNTHETIC_B',vis:'private'});
    // Start at a known state for the follow and block transitions.
    await api('an/follow',{target:'neighbour',on:false});
    db.run("INSERT INTO an_comments(id,post,author,text,gen,created_at) VALUES('old',?,'neighbour','SYNTHETIC_HIDDEN','user',?)",id,sim.now);
    db.run("INSERT INTO an_reacts(post,actor,kind,why,created_at) VALUES(?,'neighbour','like','',?)",id,sim.now);
    const transitions=[];
    for(const [path,body] of [
      ['post/'+id+'/vis',{vis:'private'}],
      ['follow',{target:'neighbour',on:true}],
      ['block',{target:'neighbour',kind:'block'}],
      ['post/'+other.id,null]
    ]){
      await raw.flush();
      const submit=()=>fetch('/api/an/'+path,body===null ? {method:'DELETE'} :
        {method:'POST',body:JSON.stringify(body),headers:{'content-type':'application/json'}});
      const writer=raw.writeSnapshot;
      let enter,release;
      const pending=new Promise(ok=>enter=ok),canFinish=new Promise(ok=>release=ok);
      try {
        raw.writeSnapshot=async function(bytes,automatic){
          if(automatic)return writer.apply(this,arguments);
          enter('saving');
          await canFinish;
          throw new DOMException('synthetic full disk','QuotaExceededError');
        };
        const call=submit();
        const step=await Promise.race([pending,call.then(()=> 'early')]);
        release();
        const failure=await call;
        const warned=!!document.getElementById('yw-write-failure');
        const msg=await failure.text();
        raw.writeSnapshot=writer;
        const retry=await submit();
        transitions.push([step,failure.status,warned,/還沒存好/.test(msg)&&!msg.includes('SYNTHETIC_'),
          retry.status,!raw.saveFailed&&!document.getElementById('yw-write-failure')]);
      } finally {release();raw.writeSnapshot=writer;}
    }
    const rejected=await fetch('/api/an/post/'+id+'/comment',{method:'POST',
      body:JSON.stringify({text:'SYNTHETIC_STALE',replyTo:'old'}),headers:{'content-type':'application/json'}});
    const detail=await api('an/post/'+id);
    const hidden=[detail.thread.length,detail.comments,detail.likers.length,detail.likes,rejected.status];
    return {transitions,calls:sim.calls,id,removed:other.id,hidden};
  });
  assert.equal(results.calls,0);
  assert.deepEqual(results.transitions,Array.from({length:4},()=>['saving',507,true,true,200,true]));
  assert.deepEqual(results.hidden,[0,0,0,0,409]);
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady);
  const state=await page.evaluate(({id,removed})=>{
    const db=YWVecMemApp.db;
    return [db.get('SELECT vis FROM an_posts WHERE id=?',id)?.vis,
      db.get('SELECT deleted FROM an_posts WHERE id=?',removed)?.deleted,
      db.get("SELECT kind FROM an_blocks WHERE target='neighbour'")?.kind,
      db.get("SELECT follow FROM an_ties WHERE a='me' AND b='neighbour'")?.follow];
  },results);
  assert.deepEqual(state,['private',1,'block',0]);
  console.log('✓ 儲存失敗時保護可見範圍、追蹤、封鎖和刪文。逐一重試，立即重開後狀態正確');
});
