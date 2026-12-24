// 旅行頁的「世界」：清單和 3D 城市的資料對得上、進城市、另存、重新開始、接回；開著的平行漫遊不會把舊的一趟寫回來
// 跑法：node tools/travel-test/worlds.e2e.mjs
import assert from 'node:assert/strict';
import {existsSync} from 'node:fs';
import {createRequire} from 'node:module';
import {withTravel,GL} from './fixture.mjs';
globalThis.window={};
const D=createRequire(import.meta.url)('../../os/wander-data.js'),KEY='warmth.wander.v1.kyoto';
await withTravel(async({page,nav})=>{
  await page.evaluate(()=>localStorage.setItem('warmth.wander.go','off'));
  const f=await nav(false);await f.waitForSelector('.tv-wcity');
  const mine=await f.evaluate(async()=>(await import('./travel/worlds.mjs')).CITIES.map(({id,zh,lat,lng,land})=>({id,zh,lat,lng,land})));
  const real=D.WORLD.flatMap(r=>r.cities.filter(c=>c.ready&&D.cities[c.id]).map(c=>D.cities[c.id]));
  const sort=l=>l.sort((a,b)=>a.id<b.id?-1:1);
  assert.deepEqual(sort(mine),sort(real.map(c=>({id:c.id,zh:c.name,lat:c.lat,lng:c.lng,land:c.country}))));
  for (const c of mine) assert.ok(existsSync(new URL('../../os/travel/cities/'+c.id+'.webp',import.meta.url)),c.id);
  assert.equal(await f.locator('.tv-wlast').count(),0,'還沒走過就不假裝有');
  const enter=async()=>{
    await f.click('#tv-sheet [data-a=w-enter]');let w;
    for (let i=0;i<150&&!(w=page.frames().find(x=>x.url().includes('/Wander.html')));i++) await page.waitForTimeout(100);
    await w.waitForFunction(()=>window.Wander?.sim&&Wander.V,null,{timeout:45000});return w;
  };
  const read=()=>f.evaluate(k=>localStorage.getItem(k),KEY);
  await f.click('[data-a=w-city][data-id=kyoto]');let w=await enter();
  assert.match(await w.textContent('#wd-cityname'),/京都/);
  await w.click('#wd-back');await f.waitForSelector('.tv-wlast:visible');
  await f.click('[data-a=w-city][data-id=kyoto]');await f.click('[data-a=w-copy]');await f.waitForSelector('[data-a=w-load]');
  const kept=await read();assert.ok(kept);
  await f.click('[data-a=w-reset]');await f.click('[data-a=ask-yes]');await f.waitForSelector('[data-a=w-load]');
  await w.evaluate(()=>Wander.save()).catch(()=>{});   // 背景裡的平行漫遊存檔時，不能把清掉的那一趟寫回來
  assert.equal(await read(),null);
  await f.click('[data-a=w-load]');await f.waitForSelector('[data-a=w-copy]');assert.equal(await read(),kept);
  const t=JSON.parse(kept).S.t;w=await enter();
  await page.waitForTimeout(500);await w.waitForFunction(()=>window.Wander?.sim&&Wander.V,null,{timeout:45000});
  assert.ok(await w.evaluate(()=>Wander.sim.S.t)>=t);
  await w.click('#wd-back');await f.waitForSelector('.tv-wlast:visible');
  await f.click('[data-a=w-city][data-id=kyoto]');await f.click('[data-a=w-drop]');await f.click('[data-a=ask-yes]');await f.waitForSelector('.tv-wsaves');
  assert.equal(await f.locator('[data-a=w-load]').count(),0);
  console.log('worlds e2e ok');
},{options:{launch:{args:GL}}});
