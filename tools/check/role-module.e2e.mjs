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
      assert.equal(downloads,0,'Home should not download role services');
      await page.evaluate(()=>{
        angelAdd('reader',{secrets:[{text:'尚未揭露',revealed:false}]});
        window.read=async(path,body,signal)=>{
          try{
            const r=await fetch('/api/'+path,{signal,...body&&{
              method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify(body)
            }});
            return [r.status,await r.json()];
          }catch(e){return [e.name]}
        };
        window.draft=requestId=>({requestId,characterId:'reader',status:'draft',title:'記下來',body:'海上的一座小島。'});
        window.count=()=>YWVecMemApp.db.get('SELECT COUNT(*) AS n FROM letter_dispatch').n;
      });
      if(!leave){
        const failure=await page.evaluate(()=>read('letters',draft('local_mail_0001')));
        assert.equal(failure[0],503);
        assert.match(failure[1].error,/再試/);
        assert.equal(await page.evaluate(()=>count()),0);
      }
      await page.evaluate(()=>{
        window.stopDraft=new AbortController();
        window.pending=Promise.all([
          read('characters/reader/life?limit=2'),
          read('characters/reader/photos'),
          read('letters',draft('local_mail_0001'))
        ]);
        window.cancelled=read('letters',draft('local_mail_0002'),stopDraft.signal);
      });
      await Promise.race([started,new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(Error('no module request')),15000);
      })]);
      clearTimeout(timer);
      const stopped=await page.evaluate(async()=>{
        stopDraft.abort();
        let timer;
        try{return await Promise.race([cancelled,new Promise(ok=>{timer=setTimeout(()=>ok(['pending']),2800)})])}
        finally{clearTimeout(timer)}
      });
      assert.ok([499,'AbortError'].includes(stopped[0]),JSON.stringify(stopped));
      assert.equal(await page.evaluate(()=>count()),0);
      if(leave)await page.evaluate(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'u_switched'})));
      release();
      const rows=await page.evaluate(()=>pending);
      const statuses=rows.map(r=>r[0]);
      if(leave){
        assert.deepEqual(statuses,[409,409,409]);
        for(const [,result] of rows)assert.ok(Object.keys(result).every(k=>k==='error'||k==='code'));
        assert.equal(await page.evaluate(()=>count()),0);
      }else{
        assert.deepEqual(statuses,[200,200,200]);
        assert.equal(rows[0][1].id,'reader');
        assert.equal(rows[0][1].story.secretsKept,1);
        assert.ok(!JSON.stringify(rows).includes('尚未揭露'));
        const retry=await page.evaluate(()=>read('letters',draft('local_mail_0001')));
        assert.deepEqual(retry,rows[2]);
        assert.equal(await page.evaluate(()=>count()),1);
        assert.equal((await page.evaluate(()=>read('characters/absent/life')))[0],404);
      }
      assert.equal(await page.evaluate(()=>sim.calls),0);
      assert.equal(downloads,leave?1:2);
    },undefined,async page=>{
      await page.route('**/yw-role-routes.mjs*',async route=>{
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
console.log('✓ Desktop stays light. Retry, concurrent reads, one cancelled draft, one saved draft, no cross-account write or model call.');
