// Exercise the real local dispatcher against a delayed module, including
// a write which must never survive cancellation or an owner change.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';

async function run(changeOwner) {
  let enter, release, downloads=0;
  const asked=new Promise(ok=>{enter=ok;});
  const gate=new Promise(ok=>{release=ok;});
  try{
    await withAngel(async page=>{
      const warm=await page.evaluate(async()=>{
        angelAdd('house');
        window.readClassic=async (path,body,signal)=>{
          const init=body?{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify(body)}:{};
          try{
            const r=await fetch('/api/'+path,{...init,signal});
            return {status:r.status,body:await r.json()};
          }catch(e){return {status:e.name};}
        };
        window.stories=()=>YWVecMemApp.db.all("SELECT content FROM angel_stories WHERE author_type='user'");
        return Promise.all(['home/summary?view=names','home/badges','home/pair','home/catalogs'].map(p=>readClassic(p).then(r=>r.status)));
      });
      assert.deepEqual(warm,[200,200,200,200]);
      assert.equal(downloads,0,'dashboard reads must not import classic services');
      if(!changeOwner){
        const failure=await page.evaluate(()=>readClassic('angel/me'));
        assert.equal(failure.status,503);
        assert.match(failure.body.error,/再試/);
      }
      await page.evaluate(()=>{
        window.outstanding=Promise.all([
          readClassic('angel/me'),readClassic('home/house/house'),
          readClassic('angel/stories',{text:'一起到書店。'})
        ]);
        window.stopClassic=new AbortController();
        window.interrupted=readClassic('angel/stories',{text:'這則已取消'},stopClassic.signal);
      });
      let timer;
      await Promise.race([asked,new Promise((_,reject)=>{
        timer=setTimeout(()=>reject(Error('no classic import')),10000);
      })]).finally(()=>clearTimeout(timer));
      const pending=await page.evaluate(async()=>{
        stopClassic.abort();
        let timer;
        try{return await Promise.race([interrupted,new Promise(ok=>{
          timer=setTimeout(()=>ok({status:'still pending'}),3000);
        })]);}finally{clearTimeout(timer);}
      });
      assert.ok(['AbortError',499].includes(pending.status),JSON.stringify(pending));
      assert.deepEqual(await page.evaluate(()=>stories()),[]);
      if(changeOwner)await page.evaluate(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'u_other'})));
      release();
      const results=await page.evaluate(()=>outstanding);
      const rows=await page.evaluate(()=>stories().map(x=>x.content));
      if(changeOwner){
        assert.deepEqual(results.map(r=>r.status),[409,409,409]);
        assert.deepEqual(rows,[]);
        for(const {body} of results)assert.ok(Object.keys(body).every(k=>k==='code'||k==='error'));
      }else{
        assert.deepEqual(results.map(r=>r.status),[200,200,200]);
        assert.deepEqual(rows,['一起到書店。']);
        const reads=await page.evaluate(async()=>Promise.all([
          'world','pets','angel/clubs','angel/stories','home/catalogs','angel/posts','home/missing/house'
        ].map(p=>readClassic(p).then(r=>r.status))));
        assert.deepEqual(reads,[200,200,200,200,200,200,404]);
        assert.equal(await page.evaluate(()=>sim.calls),0);
      }
      assert.equal(downloads,changeOwner?1:2);
    },undefined,async page=>{
      await page.route('**/yw-classic-routes.mjs*',async route=>{
        downloads++;
        if(!changeOwner && downloads===1)return route.fulfill({status:503,body:'unavailable'});
        enter();
        await gate;
        return route.continue();
      });
    });
  }finally{release();}
}
await run(false);
await run(true);
console.log('Classic services on demand. Shared retry, isolated writes, cancellation and account change verified.');
