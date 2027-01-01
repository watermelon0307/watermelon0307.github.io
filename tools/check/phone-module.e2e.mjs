// Local profile only. Let real requests cross a failed or delayed import.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
const path='**/yw-phone-routes.mjs*';
async function run(leave) {
  let unblock,entered;
  const started=new Promise(ok=>{entered=ok;});
  const gate=new Promise(ok=>{unblock=ok;});
  let downloads=0;
  try {
    await withAngel(async page=>{
      assert.equal(downloads,0,'the desktop may not import phone routes');
      await page.evaluate(()=>{
        angelAdd('locked',{privacyLock:{phone:true}});
        angelAdd('open',{privacyLock:{phone:false}});
        window.readPhone=(name,signal)=>fetch('/api/characters/'+name+'/phone/contacts',{signal})
          .then(async r=>[r.status,await r.json()],e=>[e.name]);
      });
      if(!leave){
        const first=await page.evaluate(()=>readPhone('locked'));
        assert.equal(first[0],503);
        assert.match(first[1].error,/重試|再試/);
        assert.equal(downloads,1);
      }
      await page.evaluate(()=>{
        window.stopPhone=new AbortController();
        window.openLog=()=>YWVecMemApp.db.getSetting('snoop:open',null);
        if(openLog()!=null)throw Error('expected an empty activity log');
        window.waiting=Promise.all([
          readPhone('open'),readPhone('locked'),
          fetch('/api/characters/open/phone/open',{method:'POST',headers:{'content-type':'application/json'},
            body:JSON.stringify({app:'calendar'})}).then(r=>r.status)
        ]);
        window.cancelled=readPhone('locked',stopPhone.signal);
      });
      let guard;
      try{
        await Promise.race([started,new Promise((_,reject)=>{
          guard=setTimeout(()=>reject(Error('no retry after failed import')),15000);
        })]);
      }finally{clearTimeout(guard);}
      const state=await page.evaluate(async()=>{
        stopPhone.abort();
        let timer;
        try{return await Promise.race([cancelled,new Promise(ok=>{timer=setTimeout(()=>ok(['pending']),3000);})]);}
        finally{clearTimeout(timer);}
      });
      assert.ok(['AbortError',499].includes(state[0]),String(state[0]));
      if(leave)await page.evaluate(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'u_different'})));
      unblock();
      const [open,locked,write]=await page.evaluate(()=>waiting);
      const wrote=await page.evaluate(()=>openLog()!=null);
      if(leave){
        assert.deepEqual([open[0],locked[0],write,wrote],[409,409,409,false]);
        for(const [,payload] of [open,locked]){
          assert.deepEqual(Object.keys(payload).sort(),['code','error']);
          assert.equal(payload.code,'READ_STALE');
        }
      }else{
        assert.deepEqual([open[0],locked[0],write,wrote],[200,200,200,true]);
        assert.equal(!!open[1].locked,false);
        assert.equal(locked[1].locked,true);
        assert.deepEqual(Object.keys(locked[1]).sort(),['locked','privacy']);
        assert.equal(await page.evaluate(async()=>(await readPhone('open'))[0]),200);
      }
      assert.equal(downloads,leave?1:2);
    },undefined,async page=>{
      await page.route(path,async route=>{
        downloads++;
        if(!leave && downloads===1)return route.fulfill({status:503,body:'unavailable'});
        entered();
        await gate;
        return route.continue();
      });
    });
  }finally{unblock();}
}
await run(false);
await run(true);
console.log('Phone service loads on demand. Concurrent calls share a retry. Cancellation, locks and account changes remain isolated.');
