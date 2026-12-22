// 地球儀：撥得動、有慣性、減少動態時放手就停；沒有 WebGL 時用平面圖；窄螢幕不溢出、按鈕夠大；沒接 AI 時照實說
// 跑法：PLAYWRIGHT_MODULE=… timeout 300 node tools/travel-test/map.e2e.mjs（TRAVEL_SHOTS=資料夾 時順便截圖）
import assert from 'node:assert/strict';
import {withTravel} from './fixture.mjs';
const SHOTS=process.env.TRAVEL_SHOTS;
const shot=async(page,n)=>{if (SHOTS) {await page.waitForTimeout(900);await page.screenshot({path:SHOTS+'/map-'+n+'.png'});}};
const turn=(x,y)=>((y-x+540)%360+360)%360-180;
const at=f=>f.evaluate(()=>{const m=document.querySelector('#tv-stage').map;return {lat:m.lat,lng:m.lng,z:m.z,flat:m.isFlat,globe:m.hasGlobe};});
const flick=async page=>{await page.mouse.move(280,420);await page.mouse.down();for (let i=1;i<=6;i++) {await page.mouse.move(280-i*22,420);await page.waitForTimeout(16);}await page.mouse.up();};
const small=f=>f.evaluate(()=>[...document.querySelectorAll('button,[role=button]')].filter(b=>b.offsetParent&&!b.closest('[hidden]')).map(b=>{const r=b.getBoundingClientRect(),g=Math.max(0,...['::before','::after'].map(k=>getComputedStyle(b,k)).filter(a=>a.content!=='none'&&a.position==='absolute').map(a=>-parseFloat(a.top)||0));return {t:(b.getAttribute('aria-label')||b.textContent).trim().slice(0,20),w:r.width+2*g,h:r.height+2*g};}).filter(x=>x.w&&(x.w<39.5||x.h<39.5)));
await withTravel(async({page,nav})=>{
  const f=await nav();await page.waitForTimeout(1800);
  const a=await at(f);assert.equal(a.globe,true);await flick(page);const b=await at(f);await page.waitForTimeout(500);const c=await at(f);
  assert.ok(turn(a.lng,b.lng)>12,'撥得動 '+turn(a.lng,b.lng));assert.ok(turn(b.lng,c.lng)>3,'放手後還會轉 '+turn(b.lng,c.lng));
  assert.equal(await f.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(await small(f),[]);
  await f.click('[data-a=more]');await page.waitForTimeout(500);assert.deepEqual(await small(f),[]);await shot(page,'more');await page.keyboard.press('Escape');
  // 示範模式：說清楚沒有接 AI，不拿內建句子當遊記
  await page.waitForTimeout(400);await f.click('[data-a=depart]');await f.waitForFunction(()=>/AI/.test(document.querySelector('#tv-dfoot')?.textContent||''));await page.waitForTimeout(500);
  assert.equal(await f.locator('#tv-dfoot .wk-btn[type=submit]').isDisabled(),true);assert.deepEqual(await small(f),[]);await shot(page,'demo');
  await page.keyboard.press('Escape');await f.click('#tab-log');await shot(page,'empty');await f.click('#tab-steps');await shot(page,'steps-empty');await page.waitForTimeout(500);assert.deepEqual(await small(f),[]);
},{size:[320,640],ai:false});
await withTravel(async({page,nav})=>{
  const f=await nav();await page.waitForTimeout(1500);
  const a=await at(f);assert.equal(a.globe,false);assert.equal(a.flat,true);await flick(page);const b=await at(f);await page.waitForTimeout(400);const c=await at(f);
  assert.ok(Math.abs(b.lng-a.lng)>5);assert.ok(Math.abs(c.lng-b.lng)<.01,'減少動態時沒有慣性');await shot(page,'nogl');
},{size:[430,900],tone:'night',prepare:async page=>{await page.emulateMedia({reducedMotion:'reduce'});await page.addInitScript(()=>{const g=HTMLCanvasElement.prototype.getContext;HTMLCanvasElement.prototype.getContext=function(t,...a) {return /webgl/.test(t)?null:g.call(this,t,...a);};});}});
console.log('travel map e2e ok');
