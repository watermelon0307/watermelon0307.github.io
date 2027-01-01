// Only isolated loopback profiles. A shared module request must not merge
// operations, run cancelled writes, or carry data into a different save.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

async function run(leave){
  let entered,release,timer,downloads=0;
  const started=new Promise(ok=>{entered=ok});
  const held=new Promise(ok=>{release=ok});
  try{
    await withAngel(async page=>{
      assert.equal(downloads,0,'The desktop and normal role reads do not need the archive');
      await page.evaluate(()=>{
        const db=YWVecMemApp.db;
        angelAdd('reader');
        angelAdd('other');
        for(const [id,cid] of [['first','reader'],['second','reader'],['third','reader'],['outside','other']])
          db.run("INSERT INTO memories(id,character_id,content,source,reviewed_at,created_at) VALUES(?,?,?,'chat',0,?)",id,cid,'圖書館 '+id,Date.now());
        window.read=async(path,body,signal)=>{
          try{
            const r=await fetch('/api/'+path,{signal,...body&&{
              method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)
            }});
            return [r.status,await r.json()];
          }catch(e){return [e.name]}
        };
        window.review='characters/reader/memories/review';
        window.approved=()=>db.all('SELECT id FROM memories WHERE reviewed_at>0 ORDER BY id').map(r=>r.id);
      });
      if(!leave){
        const failure=await page.evaluate(()=>read(review,{ids:['first']}));
        assert.equal(failure[0],503);
        assert.match(failure[1].error,/再試/);
        assert.deepEqual(await page.evaluate(()=>approved()),[]);
      }
      await page.evaluate(()=>{
        window.cancelOne=new AbortController();
        window.pending=Promise.all([
          read('characters/reader/memories?view=hall'),
          read('characters/reader/memories?view=recall'),
          read(review,{ids:['first','outside']})
        ]);
        window.cancelled=read(review,{ids:['second']},cancelOne.signal);
      });
      await Promise.race([started,new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(Error('no module request')),15000);
      })]);
      clearTimeout(timer);
      const stopped=await page.evaluate(async()=>{
        cancelOne.abort();
        let timer;
        try{return await Promise.race([cancelled,new Promise(ok=>{timer=setTimeout(()=>ok(['pending']),2800)})])}
        finally{clearTimeout(timer)}
      });
      assert.ok([499,'AbortError'].includes(stopped[0]),JSON.stringify(stopped));
      assert.deepEqual(await page.evaluate(()=>approved()),[]);
      if(leave)await page.evaluate(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'u_switched'})));
      release();
      const rows=await page.evaluate(()=>pending);
      const statuses=rows.map(r=>r[0]);
      if(leave){
        assert.deepEqual(statuses,[409,409,409]);
        for(const [,result] of rows)assert.ok(Object.keys(result).every(k=>k==='error'||k==='code'));
        assert.deepEqual(await page.evaluate(()=>approved()),[]);
      }else{
        assert.deepEqual(statuses,[200,200,200]);
        assert.equal(rows[0][1].hall.characterId,'reader');
        assert.equal(rows[0][1].memories.length,3);
        assert.equal(rows[1][1].memories.length,3);
        assert.ok(!JSON.stringify(rows).includes('圖書館 outside'));
        assert.deepEqual(rows[2][1].reviewed,['first']);
        assert.deepEqual(await page.evaluate(()=>approved()),['first']);
        // A warmed handler must also recheck the save after reading the body.
        // Delay only the real local request and let an obsolete body arrive.
        const states=await page.evaluate(async()=>{
          const original=Request.prototype.text;
          const old=localStorage.getItem('yowen_session');
          let seen=0;
          async function late(switchOwner){
            const controller=new AbortController();
            Request.prototype.text=async function(){
              const text=await original.call(this);
              if(this.url.endsWith('/api/'+review)){
                seen++;
                if(switchOwner)localStorage.setItem('yowen_session',JSON.stringify({id:'u_replaced'}));
                else controller.abort();
              }
              return text;
            };
            try{return (await read(review,{ids:[switchOwner?'third':'second']},controller.signal))[0]}
            finally{
              Request.prototype.text=original;
              localStorage.setItem('yowen_session',old);
            }
          }
          return {cancelled:await late(false),switched:await late(true),seen,ids:approved()};
        });
        console.log('REVISION',JSON.stringify(states));
        assert.equal(states.seen,2);
        assert.ok([409,499,'AbortError'].includes(states.cancelled));
        assert.equal(states.switched,409);
        assert.deepEqual(states.ids,['first']);
        const next=await page.evaluate(()=>read(review,{ids:['second']}));
        assert.deepEqual(next,[200,{reviewed:['second']}]);
        assert.deepEqual(await page.evaluate(()=>approved()),['first','second']);
      }
      assert.equal(await page.evaluate(()=>sim.calls),0);
      assert.equal(downloads,leave?1:2);
    },undefined,async page=>{
      await page.route('**/yw-memory-routes.mjs*',async route=>{
        downloads++;
        if(!leave&&downloads===1)return route.fulfill({status:503,body:'unavailable'});
        entered();
        await held;
        return route.continue();
      });
    });
  }finally{clearTimeout(timer);release()}
}
await run(false);
await run(true);
console.log('✓ Desktop stays light. Retry, concurrent reads, cancelled review, selected role, late body, no cross-account write or model call.');
