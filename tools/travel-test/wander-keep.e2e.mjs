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
  await page.waitForTimeout(500);await f.click('#wd-tabs [data-t=mem]');await f.click('[data-sub=journal]');
  await f.waitForFunction(()=>document.querySelectorAll('[data-jd]').length>1);await f.evaluate(()=>[...document.querySelectorAll('[data-jd]')].at(-1).click());
  const b=f.locator('[data-keep]');await b.waitFor({timeout:20000});await b.scrollIntoViewIfNeeded();await shot('journal');await b.click();
  await f.waitForSelector('[data-seetrip]:not([disabled])',{timeout:40000});await shot('kept');
  const trips=await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.travel.v1')).trips);
  assert.equal(trips.length,2);for (const t of trips) {assert.equal(t.copied,true);assert.equal(t.city.zh,'上海');assert.ok(t.stops.every(s=>s.text&&s.place));}
  assert.ok(trips.some(t=>t.stops.some(s=>s.photo)),'旅人拍的照片要跟著過來');
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.get('SELECT count(*) n FROM memories').n),0,'不寫記憶');
  await f.click('[data-seetrip]');let g;for (let i=0;i<100&&!(g=page.frames().find(x=>x.url().includes('/Travel.html')));i++) await page.waitForTimeout(100);
  await g.waitForSelector('#tv-stage.on',{timeout:30000});await g.click('#tab-log');await g.waitForSelector('[data-a=open]:visible');await page.waitForTimeout(1500);await shot('log');
  await g.locator('[data-a=open]:visible').first().click();await page.waitForTimeout(1200);await shot('trip');assert.equal(await g.locator('[data-a=mem]').count(),0,'平行漫遊的事不提供寫進記憶');
  console.log('wander keep e2e ok');
},{size:[390,844]});
