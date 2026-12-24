// 平行漫遊的手帳「收進遊記」：文字與照片複製到旅行頁，不寫角色記憶，收過不會再放一次
// 跑法：PLAYWRIGHT_MODULE=… timeout 300 node tools/travel-test/wander-keep.e2e.mjs（TRAVEL_SHOTS=資料夾 時順便截圖）
import assert from 'node:assert/strict';
import {withTravel} from './fixture.mjs';
const SHOTS=process.env.TRAVEL_SHOTS;
await withTravel(async({page})=>{
  const shot=async n=>{if (SHOTS) {await page.waitForTimeout(700);await page.screenshot({path:SHOTS+'/wander-'+n+'.png'});}};
  const open=async()=>{await page.evaluate(()=>WarmthOS.nav('Wander.html'));let f;for (let i=0;i<150&&!(f=page.frames().find(x=>x.url().includes('/Wander.html')));i++) await page.waitForTimeout(100);return f;};
  await page.evaluate(()=>localStorage.setItem('warmth.wander.go','off'));let f=await open();
  await f.waitForFunction(()=>/沈硯/.test(document.querySelector('#wd-card')?.textContent||''),null,{timeout:120000}).catch(async e=>{await shot('stuck');throw e;});await page.waitForTimeout(2500);
  // 讓時間過一天多：把存檔的時刻往前撥，再打開時由原本的補算流程跑完
  await f.evaluate(()=>window.dispatchEvent(new Event('pagehide')));
  await f.waitForFunction(()=>localStorage.getItem('warmth.wander.v1'));
  await f.evaluate(()=>{const set=Storage.prototype.setItem,v=JSON.parse(localStorage.getItem('warmth.wander.v1'));v.at-=40*36e5;set.call(localStorage,'warmth.wander.v1',JSON.stringify(v));Storage.prototype.setItem=function(k,x) {if (k!=='warmth.wander.v1') set.call(this,k,x);};location.reload();});
  await page.waitForTimeout(3000);f=page.frames().find(x=>x.url().includes('/Wander.html'));
  await f.waitForFunction(()=>/你不在的時候/.test(document.body.textContent),null,{timeout:90000});await f.evaluate(()=>document.querySelector('.wd-pop [data-ok],.wd-pop button,#wd-pop button')?.click());
  await page.waitForTimeout(500);
  await f.click('#wd-tabs [data-t=mem]');
  if (process.env.READING_PROOF) {
    const state=()=>f.evaluate(()=>({
      low: Wander3D.W3D.gpu.soft||Wander3D.W3D.Q.tier==='low',
      running: Wander.V.stage.running, frames: Wander.V.stage.frame, minutes: Wander.sim.S.t
    }));
    const a=await state();
    // A busy software compositor may delay the first 500 ms timer. Wait
    // for the real simulation clock, with a bound, without advancing it.
    if (a.low) await f.waitForFunction(start=>Wander.sim.S.t>start,a.minutes,{polling:100,timeout:10000});
    const b=await state();
    if(a.low) {
      assert.equal(a.running,false);
      assert.equal(b.running,false);
      assert.equal(a.frames,b.frames,'background renderer stayed quiet');
      assert.ok(b.minutes>a.minutes,'the traveller clock still advanced');
      const paused=await f.evaluate(()=>{Wander.ui.paused=true;return Wander.sim.S.t;});
      await page.waitForTimeout(720);
      assert.equal((await state()).minutes,paused,'pause is still respected');
      const resumed=await f.evaluate(()=>{
        Wander.ui.paused=false;
        document.querySelector('#wd-panel [data-close]').click();
        const active=Wander.V.stage.running;
        document.querySelector('#wd-tabs [data-t=mem]').click();
        return active;
      });
      assert.equal(resumed,true,'closing the album resumes the 3D stage');
      assert.equal((await state()).running,false);
    }
    console.log('Reading clock and renderer',a,b);
  }
  const start=Date.now();
  await f.click('[data-sub=journal]');
  console.log('Journal tab clicked in ms',Date.now()-start);
  await f.waitForFunction(()=>document.querySelectorAll('[data-jd]').length>1);await f.evaluate(()=>[...document.querySelectorAll('[data-jd]')].at(-1).click());
  const b=f.locator('[data-keep]');await b.waitFor({timeout:20000});await b.scrollIntoViewIfNeeded();await shot('journal');
  if (process.env.READING_PROOF) {
    // No trip or album write when a requested camera capture fails.
    await f.evaluate(()=>{
      const snap=Wander.V.snap;
      Wander.V.snap=function(){Wander.V.snap=snap;window.cameraFailed=true;return '';};
    });
    await b.click();
    await f.waitForFunction(()=>window.cameraFailed&&!document.querySelector('[data-keep]')?.disabled);
    assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.travel.v1')||'{}').trips?.length||0),0);
    await b.scrollIntoViewIfNeeded();
  }
  const clicked=Date.now();
  await b.click();
  console.log('Keep click acknowledged in ms',Date.now()-clicked);
  await f.waitForSelector('[data-seetrip]:not([disabled])',{timeout:40000});await shot('kept');
  assert.equal(await f.locator('#wd-toast').textContent(),'收進「旅行」的遊記了');
  const trips=await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.travel.v1')).trips);
  assert.equal(trips.length,2);for (const t of trips) {assert.equal(t.copied,true);assert.equal(t.city.zh,'上海');assert.ok(t.stops.every(s=>s.text&&s.place));}
  assert.ok(trips.some(t=>t.stops.some(s=>s.photo)),'旅人拍的照片要跟著過來');
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get('SELECT count(*) n FROM memories').n),0,'不寫記憶');
  await f.click('[data-seetrip]');let g;for (let i=0;i<100&&!(g=page.frames().find(x=>x.url().includes('/Travel.html')));i++) await page.waitForTimeout(100);
  await g.waitForSelector('#tv-stage.on',{state:'attached',timeout:30000});await g.click('#tab-log');await g.waitForSelector('[data-a=open]:visible');await page.waitForTimeout(1500);await shot('log');
  await g.locator('[data-a=open]:visible').first().click();await page.waitForTimeout(1200);await shot('trip');assert.equal(await g.locator('[data-a=mem]').count(),0,'平行漫遊的事不提供寫進記憶');
  console.log('wander keep e2e ok');
},{size:[390,844]});
