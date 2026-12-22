// 聊天「＋ → 位置」：挑行跡、選精細度、當場定位、傳出去只有文字；改字不動行跡
// 跑法：PLAYWRIGHT_MODULE=… timeout 240 node tools/travel-test/chat-travel.e2e.mjs（TRAVEL_SHOTS=資料夾 時順便截圖）
import assert from 'node:assert/strict';
import {withTravel} from './fixture.mjs';
const SHOTS=process.env.TRAVEL_SHOTS,tag=process.env.TAG||'chat',size=(process.env.SIZE||'390x844').split('x').map(Number);
await withTravel(async({page})=>{
  const shot=async n=>{if (SHOTS) {await page.waitForTimeout(700);await page.screenshot({path:SHOTS+'/'+tag+'-'+n+'.png'});}};
  await page.context().grantPermissions(['geolocation']);await page.context().setGeolocation({latitude:25.0478,longitude:121.5319,accuracy:18});
  await page.evaluate(()=>{const n=Date.now();YWVecMemApp.db.run("INSERT INTO conversations(id,type,title,members,settings,created_at,last_message_at) VALUES('c1','direct','','[\"shen\"]','{}',?,?)",n,n);
    localStorage.setItem('warmth.local.travel.steps',JSON.stringify({v:1,steps:[{id:'a',at:n-7e6,lat:22.32,lng:114.17,acc:9,city:'香港',area:'旺角',door:'二樓書店',note:'只有我看得到',iso:'HK'}]}));});
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
  let f;for (let i=0;i<150&&!(f=page.frames().find(x=>x.url().includes('/Main.dc.html')));i++) await page.waitForTimeout(100);
  await f.waitForFunction(()=>window.WOS?.instance?.()?.__live?.convOf&&WOS.instance().__xpTv&&WOS.instance().__xmApi,null,{timeout:25000}).catch(async e=>{throw Error(JSON.stringify(await f.evaluate(()=>{const I=window.WOS?.instance?.();return {url:location.href,inst:!!I,live:!!I?.__live,keys:Object.keys(I?.__live||{}).slice(0,20),tv:!!I?.__xpTv,scr:!!window.__xpTravel,api:!!I?.__xmApi};}))+e.message);});
  await f.waitForFunction(()=>Object.values(WOS.instance().__live.convOf).some(c=>c?.id==='c1'),null,{timeout:20000});
  await f.evaluate(()=>{const I=WOS.instance(),w=Object.keys(I.__live.convOf).find(k=>I.__live.convOf[k]?.id==='c1');I.setState({who:w,view:'chat'});});
  await page.waitForTimeout(800);await f.evaluate(()=>WOS.instance().setState({sheet:'more'}));await page.waitForTimeout(900);await shot('tools');
  assert.ok(await f.evaluate(()=>WOS.instance().renderVals().tools.some(t=>t.n==='位置')));
  const tool=()=>f.evaluate(()=>WOS.instance().renderVals().tools.find(t=>t.n==='位置').run());
  await tool();await f.waitForSelector('.xm-sheet [data-out]');await shot('place');
  assert.match(await f.textContent('[data-out]'),/香港$/);
  await f.click('[data-xm=lv][data-k=area]');assert.match(await f.textContent('[data-out]'),/香港・旺角$/);
  await f.fill('[data-f=area]','太子');assert.match(await f.textContent('[data-out]'),/香港・太子$/);
  assert.equal(await f.evaluate(()=>YWSteps.list()[0].area),'旺角','改字只影響這次');
  await f.fill('[data-f=say]','等你');await f.click('[data-xm=send]');await f.waitForSelector('.xm-sheet',{state:'detached',timeout:8000});
  await page.waitForFunction(()=>window.asked.some(x=>/傳了一個位置給你/.test(x)));
  const m=await page.evaluate(()=>YWVecMemApp.db.get("SELECT content,meta FROM messages WHERE conversation_id='c1' AND kind='action'"));
  assert.match(m.content,/香港・太子；等你/);assert.doesNotMatch(JSON.stringify(m),/114\.|只有我看得到|二樓/);
  await page.waitForTimeout(2200);await shot('sent');
  assert.match(await f.evaluate(()=>document.body.textContent),/香港・太子/);
  // 當場定位：城市從內建座標表來，街區留空；要記進行跡由使用者決定
  await tool();await f.click('[data-xm=here]');await f.waitForFunction(()=>/離「台北」最近/.test(document.querySelector('.xm-sheet')?.textContent||''));await shot('here');
  assert.equal(await f.inputValue('[data-f=area]'),'');await f.click('[data-xm=send]');
  await f.waitForFunction(()=>YWSteps.list().some(s=>s.city==='台北'));
  // 沒有權限：照實說，不會送出
  await page.context().clearPermissions();await tool();await f.click('[data-xm=here]');await f.waitForSelector('.xm-sheet [role=alert]');await shot('denied');
  // 拉黑之後不能傳
  await page.evaluate(()=>api('characters/shen/block',{on:true,blocked:true}));
  await f.click('[data-xm=step]');await f.click('[data-xm=send]');await f.waitForFunction(()=>/拉黑/.test(document.querySelector('.xm-sheet [role=alert]')?.textContent||''));
  console.log('chat-travel e2e ok');
},{size,tone:process.env.TONE||'mist'});
