// TA 自己挑日子出發、請 TA 拍照（生圖服務換成固定圖）：照片進相簿標「AI 生成」；沒設定生圖時照實說
// 跑法：PLAYWRIGHT_MODULE=… timeout 200 node tools/travel-test/photos.e2e.mjs（TRAVEL_SHOTS=資料夾 時順便截圖）
import assert from 'node:assert/strict';
import {withTravel} from './fixture.mjs';
const SHOTS=process.env.TRAVEL_SHOTS,tag=process.env.TAG||'photo';
await withTravel(async({page,nav})=>{
  const shot=async n=>{if (SHOTS) {await page.waitForTimeout(900);await page.screenshot({path:SHOTS+'/'+tag+'-'+n+'.png'});}};
  const day=864e5,trips=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.travel.v1')||'{}').trips||[]);
  // 剛打開開關（未滿間隔）不會出門；夠久了，一打開頁面就自己出發，一次只有一位
  await page.evaluate(day=>localStorage.setItem('warmth.travel.v1',JSON.stringify({v:1,trips:[],set:{auto:{shen:Date.now()-day,tang:Date.now()-9*day}}})),day);
  const f=await nav();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('warmth.travel.v1')).trips[0]?.status==='done',null,{timeout:30000});
  let t=(await trips());assert.equal(t.length,1);assert.equal(t[0].cid,'tang');await shot('auto');
  await f.click('#tab-log');await f.locator('[data-a=open]:visible').first().click();
  // 沒設定生圖：照實說，圖不會用別的頂替
  const first=f.locator('[data-a=shoot]').first();await first.click();await f.click('[data-a=ask-yes]');
  await f.waitForSelector('.tv-note p');assert.match(await f.textContent('.tv-note'),/生圖|設定/);assert.equal((await trips())[0].stops.some(s=>s.photo),false);await shot('none');
  // 接好之後
  await f.evaluate(()=>{const api=WOS.api;WOS.api=(p,o)=>/photos\/take$/.test(p)?(window.desc=(window.desc||[]).concat(o.body.desc),Promise.resolve({url:'/avatars/shenyan.webp',createdAt:Date.now()})):api.call(WOS,p,o);});
  await first.click();await page.waitForFunction(()=>JSON.parse(localStorage.getItem('warmth.travel.v1')).trips[0].stops[0].photo?.ai);
  await f.waitForFunction(()=>/AI 生成/.test(document.querySelector('.tv-ai')?.textContent||''));await shot('one');
  assert.match((await f.evaluate(()=>window.desc))[0],/沒有人/);
  const p=await f.evaluate(async()=>(await WarmthAlbum.all()).map(x=>({ai:x.ai,kind:x.kind,place:x.place})));assert.equal(p.length,1);assert.equal(p[0].ai,true);assert.deepEqual([].concat(p[0].kind),['travel']);assert.equal(p[0].place,'京都');
  await f.evaluate(()=>{document.querySelector('#tv-page').scrollTop=99999;});await shot('card');
  console.log('travel photos e2e ok');
},{tone:process.env.TONE||'mist'});
