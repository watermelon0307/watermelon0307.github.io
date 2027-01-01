// Synthetic records only. Exercise the real local HTTP handlers and
// SQLite transaction boundaries. The test provider returns references.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

await withAngel(async page=>{
  const result=await page.evaluate(async()=>{
    const A=YWVecMemApp, db=A.db, now=Date.now();
    angelAdd('reader',{proactiveOff:true});
    db.run("UPDATE characters SET avatar=? WHERE id='reader'",'a'.repeat(900000));
    db.tx(()=>{
      for(let i=1;i<=82;i++){
        db.run("INSERT INTO memories(id,character_id,kind,content,source,created_at,image,image_name,scope) VALUES(?,?,?,?,?,?,?,?,?)",
          'old'+i,'reader','event','手作日記'+i,'user',now-i,'/uploads/page-'+i+'.png','圖片'+i,i===82?'me':'');
      }
    });
    const batch=Array.from({length:20},(_,i)=>'m'+(i+3)).reverse();
    let suggestion;
    A.llm.get=()=>({name:'local-test',stream:async({messages})=>{
      if(messages[0].content.includes('手作日記82'))throw Error('private memory read');
      return JSON.stringify(suggestion);
    }});
    const call=async(body={},signal)=>{
      const r=await fetch('/api/characters/reader/memories/tidy'+(body.planId?'/apply':''),{
        method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body),signal
      });
      return {status:r.status,...await r.json()};
    };
    function approve(p) {return call({planId:p.planId,accept:p.items.map(x=>x.id)});}
    const selected=p=>Array.from(window.tidyCache.get(p.planId)?.originals.keys()||[]);
    const get=db.get, all=db.all;
    let faces=0, reads=0, rewrites=0;
    db.get=function(sql,...args){
      const data=get.call(this,sql,...args);
      if(data?.avatar?.length===900000)faces++;
      if(/^SELECT \* FROM memories WHERE id=\? AND character_id=\?$/i.test(sql))rewrites++;
      return data;
    };
    db.all=function(sql,...args){
      if(/json_each\(\?\) wanted CROSS JOIN memories/i.test(sql))reads++;
      return all.call(this,sql,...args);
    };
    try{
      // The second valid edit on m1 must see the first. No row in the
      // unrelated part of the 80-item candidate set belongs to this plan.
      suggestion={retag:[{ref:'m1',kind:'fact'}],
        keywords:[{ref:'m1',keys:['紙張']},{ref:'m2',keys:['折紙']}],
        merges:[{refs:batch,content:'整理手作筆記'}]};
      const plan=await call(), held=selected(plan).length;
      const applied=await approve(plan);
      const measure={faces,reads,rewrites,held};
      const again=await approve(plan);
      const first=get.call(db,"SELECT kind,kwords FROM memories WHERE id='old1'");
      const merged=get.call(db,"SELECT image FROM memories WHERE content='整理手作筆記'");
      const before=get.call(db,"SELECT count(*) n FROM memories WHERE retracted_at IS NOT NULL").n;
      // Keep stale rows out even if only one selected member changed.
      suggestion={merges:[{refs:['m3','m4'],content:'不可寫入'}]};
      const stale=await call();
      const id=stale.items[0].refs[0].id;
      db.run("UPDATE memories SET scope='me' WHERE id=?",id);
      const checked=await approve(stale);
      const after=get.call(db,"SELECT count(*) n FROM memories WHERE retracted_at IS NOT NULL").n;
      // Dismissal after the model returns must release the entire plan.
      suggestion={keywords:[{ref:'m1',keys:['讀書']} ]};
      const stop=new AbortController();
      const cancelled=await call({},stop.signal), ids=selected(cancelled);
      stop.abort();
      const retained=window.tidyCache.has(cancelled.planId);
      const stopped=await approve(cancelled);
      // Reusing a role ID does not authorize a previous incarnation's plan.
      suggestion={keywords:[{ref:'m2',keys:['舊版']} ]};
      const remade=await call();
      db.run("UPDATE characters SET created_at=created_at+1 WHERE id='reader'");
      const changed=await approve(remade);
      // Unrecognised labels cannot become memory kinds.
      suggestion={retag:[{ref:'m1',kind:'constructor'},{ref:'m2',kind:['fact']}]};
      const malformed=await call();
      const refuse=malformed.items.length;
      // Even with no outstanding UI, a shared tab must retain only bounded
      // proposals. Replacing a save invalidates every abandoned snapshot.
      suggestion={keywords:[{ref:'m1',keys:['任務']}]};
      const firstSlot=await call();
      for(let i=0;i<24;i++)await call();
      const capacity=tidyCache.size;
      const evicted=await approve(firstSlot);
      const fresh=await call();
      resetFileReaders();
      const cleared=tidyCache.size;
      const restored=await approve(fresh);
      return {capacity,evicted:evicted.status,cleared,restored:restored.status,measure,done:applied.done,replay:again.status,first,merged,before,after,skipped:checked.skipped.length,
        ids:ids.length,retained,stopped:stopped.status,changed:changed.status,malformed:refuse};
    }finally{db.get=get;db.all=all;}
  });
  console.log('TIDY',JSON.stringify(result));
  assert.deepEqual(result,{
    capacity:24,evicted:400,cleared:0,restored:400,
    measure:{faces:0,reads:4,rewrites:1,held:22},
    done:4,replay:400,first:{kind:'fact',kwords:'["紙張"]'},
    merged:{image:'/uploads/page-22.png'},before:20,after:20,skipped:1,
    ids:1,retained:false,stopped:400,changed:400,malformed:0
  });
  console.log('✓ Only referenced rows retained, no portrait reads, one authorization query per change and no stale plans.');
},undefined,async page=>{
  await page.route('**/index.app.js*',async route=>{
    const response=await route.fetch();
    await route.fulfill({response,body:await response.text()+'\nwindow.tidyCache=ywTidyPlans;window.resetFileReaders=ywStopMediaWrites;'});
  });
});
