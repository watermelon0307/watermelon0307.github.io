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
      const balance=await page.evaluate(async()=>{
        const result=await fetch('/api/life/wallet?view=balance');
        return [result.status,Object.keys(await result.json()).sort()];
      });
      assert.deepEqual(balance,[200,['currency','user']]);
      assert.equal(downloads,0,'The desktop and chat balance read do not need life tools');
      await page.evaluate(()=>{
        const db=YWVecMemApp.db;
        window.readDaily=async(method,path,body,signal)=>{
          try {
            const r=await fetch('/api/life/'+path,{method,signal,...body&&{
              headers:{'content-type':'application/json'},body:JSON.stringify(body)
            }});
            return [r.status,await r.json()];
          }catch(e){return [e.name]}
        };
        window.written=()=>db.all('SELECT date,note FROM journal ORDER BY date');
        window.record=(day,signal)=>readDaily('PUT','journal/2027-01-0'+day,{note:'手帳 '+day},signal);
      });
      if(!leave){
        const failure=await page.evaluate(()=>record(1));
        assert.equal(failure[0],503);
        assert.match(failure[1].error,/再試/);
        assert.deepEqual(await page.evaluate(()=>written()),[]);
      }
      await page.evaluate(()=>{
        window.cancelOne=new AbortController();
        window.pending=Promise.all([
          readDaily('GET','journal?month=2027-01'),
          readDaily('GET','plans'),
          record(1),record(2)
        ]);
        window.cancelled=record(3,cancelOne.signal);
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
      assert.deepEqual(await page.evaluate(()=>written()),[]);

      if(leave==='account')await page.evaluate(()=>localStorage.setItem('yowen_session',JSON.stringify({id:'u_switched'})));
      if(leave==='handoff')await page.evaluate(()=>document.dispatchEvent(new Event('yw:writer-paused')));
      release();
      const rows=await page.evaluate(()=>pending);
      const statuses=rows.map(r=>r[0]);
      if(leave){
        assert.deepEqual(statuses,[409,409,409,409]);
        for(const [,result] of rows)assert.ok(Object.keys(result).every(k=>k==='error'||k==='code'));
        assert.deepEqual(await page.evaluate(()=>written()),[]);
      }else{
        assert.deepEqual(statuses,[200,200,200,200]);
        const saved=[1,2].map(i=>({date:'2027-01-0'+i,note:'手帳 '+i}));
        assert.deepEqual(await page.evaluate(()=>written()),saved);
        // Resolve the real local JSON body just as the owner changes or the reader cancels.
        const states=await page.evaluate(async()=>{
          const original=Request.prototype.text;
          const old=localStorage.getItem('yowen_session');
          let seen=0;
          async function late(why,method='PUT',path='journal/2027-01-04'){
            const controller=new AbortController();
            Request.prototype.text=async function(){
              const text=await original.call(this);
              if(this.url.endsWith('/api/life/'+path)){
                seen++;
                if(why==='owner')localStorage.setItem('yowen_session',JSON.stringify({id:'u_replaced'}));
                else if(why==='pause')document.dispatchEvent(new Event('yw:writer-paused'));
                else controller.abort();
              }
              return text;
            };
            try{return (await readDaily(method,path,{note:'過期草稿'},controller.signal))[0]}
            finally{
              Request.prototype.text=original;
              localStorage.setItem('yowen_session',old);
            }
          }
          const stopped={};
          for(const path of ['daily/draw','plans','period','trackers','plant/water','wallet/transfer',
              'vocab/quiz','wardrobe/pick','mall/buy','gift-live','days','share','wardrobe/example']){
            const method=path==='share'||path==='wardrobe/example'?'PUT':'POST';
            stopped[path]=await late('cancel',method,path);
          }
          return {cancelled:await late('cancel'),switched:await late('owner'),handoff:await late('pause'),stopped,seen};
        });
        console.log('daily guards',JSON.stringify(states));
        assert.equal(states.seen,16);
        assert.ok([409,499,'AbortError'].includes(states.cancelled));
        assert.equal(states.switched,409);
        assert.equal(states.handoff,409);
        for(const [path,status] of Object.entries(states.stopped))assert.ok([409,499,'AbortError'].includes(status),path);
        assert.deepEqual(await page.evaluate(()=>written()),saved);
        assert.deepEqual(await page.evaluate(()=>record(5)),[200,{ok:true}]);
        assert.deepEqual(await page.evaluate(()=>written()),saved.concat({date:'2027-01-05',note:'手帳 5'}));
      }
      assert.equal(await page.evaluate(()=>sim.calls),0);
      assert.equal(downloads,leave?1:2);
    },undefined,async page=>{
      await page.route('**/yw-life-routes.mjs*',async route=>{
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
await run('account');
await run('handoff');
console.log('✓ 桌面不載入生活工具。模組下載可重試，同時寫入兩天日記，取消與切換身分不會寫入過期內容。');
