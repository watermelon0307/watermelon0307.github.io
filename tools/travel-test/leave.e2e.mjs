// 容易出事的地方：寫到一半離開頁面、年份打錯、面板開著時的提示、拉黑的角色、沒按存好就傳給 TA、刪掉角色後不留地點
// 跑法：PLAYWRIGHT_MODULE=… timeout 240 node tools/travel-test/leave.e2e.mjs
import assert from 'node:assert/strict';
import {withTravel} from './fixture.mjs';
await withTravel(async({page,nav})=>{
  const errors=[];page.on('pageerror',e=>errors.push(e.message));
  await page.context().grantPermissions(['geolocation']);await page.context().setGeolocation({latitude:25.0478,longitude:121.5319,accuracy:18});
  const trips=()=>page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.travel.v1')||'{}').trips||[]);
  let f=await nav();
  // 年份打錯：說清楚，不出發，也不會偷偷換成別的年份
  await f.click('[data-a=depart]');await f.waitForSelector('#tv-dfoot .wk-btn:not([disabled])');await f.click('[data-a=d-era][data-v=year]');
  await f.fill('#tv-y','');await f.locator('#tv-y').pressSequentially('3500');await f.click('#tv-dfoot .wk-btn');
  assert.equal(await f.inputValue('#tv-y'),'3500');assert.match(await f.textContent('.tv-tip'),/年份要在/);assert.equal((await trips()).length,0);assert.equal(await page.evaluate(()=>window.asked.length),0);
  // 寫遊記時離開頁面、連開三個別的 App：畫面留著寫完，不會白花已經送出去的用量
  await page.evaluate(()=>{window.gate=new Promise(r=>{window.open_=r;});sim.model.stream=async q=>{sim.calls++;const t=window.reply(q);if (/剛好/.test(JSON.stringify(q))) await window.gate;return t;};});
  await f.fill('#tv-y','794');await f.click('#tv-dfoot .wk-btn');await page.waitForFunction(()=>window.asked.length===2,null,{timeout:20000});
  assert.equal(await f.evaluate(()=>window.__wosKeep()),true);
  await page.evaluate(()=>WarmthOS.home());await page.waitForTimeout(900);
  for (const n of ['Help.html','Feedback.html','Guide.html','Album.html']) {await page.evaluate(n=>WarmthOS.nav(n),n);await page.waitForTimeout(900);await page.evaluate(()=>WarmthOS.home());await page.waitForTimeout(900);}
  await page.evaluate(()=>window.open_());
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('warmth.travel.v1')).trips[0].status==='done',null,{timeout:15000});
  assert.equal(await page.evaluate(()=>window.asked.length),2,'一趟只用兩次 AI');assert.equal((await trips())[0].year,794);
  f=await nav();await f.waitForTimeout(600);assert.equal(await f.evaluate(()=>window.__wosKeep()),false,'寫完就不佔著');
  // 平行漫遊收進來的城市不送進出發的提示
  await page.evaluate(()=>{const s=JSON.parse(localStorage.getItem('warmth.travel.v1'));s.trips.push({...s.trips[0],id:'tw-x',copied:true,at:1,city:{zh:'漫遊城',en:'W',iso:'CN',lat:1,lng:1}});localStorage.setItem('warmth.travel.v1',JSON.stringify(s));});
  if (await f.locator('#tv-page [data-a=close]').isVisible()) await f.click('#tv-page [data-a=close]');
  await f.click('#tab-map');await f.click('[data-a=depart]');await f.waitForSelector('#tv-dfoot .wk-btn:not([disabled])');const n=await page.evaluate(()=>window.asked.length);await f.click('#tv-dfoot .wk-btn');
  await page.waitForFunction(()=>JSON.parse(localStorage.getItem('warmth.travel.v1')).trips.every(t=>t.status==='done'),null,{timeout:20000});
  const plan=await page.evaluate(n=>window.asked[n],n);assert.match(plan,/最近去過的城市/);assert.match(plan,/京都/);assert.doesNotMatch(plan,/漫遊城/);
  await f.click('#tv-page [data-a=close]');
  // 剛打的字沒按「存好」就按「傳給 TA」：字要留著，而且傳得出去的選項跟著出現
  await f.click('#tab-steps');await f.click('[data-a=locate]');await f.waitForSelector('.tv-sheet input[name=area]');await f.fill('.tv-sheet input[name=area]','大安');await f.click('[data-a=s-send]');
  await f.waitForSelector('[data-go]');assert.equal(await f.locator('.tv-sheet [data-lv=area]').isEnabled(),true);assert.equal(await f.evaluate(()=>YWSteps.list()[0].area),'大安');
  // 還沒有聊天室：照實說
  await f.click('[data-go]');await f.waitForFunction(()=>/還沒有和/.test(document.querySelector('.tv-sheet .tv-err')?.textContent||''));await page.keyboard.press('Escape');await page.waitForTimeout(400);
  // 群聊的提示詞不帶行跡；長地名照預覽的完整送出
  await f.evaluate(()=>{YWSteps.share('shen','door');YWSteps.share('tang','city');});
  await page.evaluate(()=>{const d=YWVecMemApp.db,n=Date.now();for (const [id,type,m] of [['g1','group',['shen','tang']],['c1','direct',['shen']]]) d.run("INSERT INTO conversations(id,type,title,members,settings,created_at,last_message_at) VALUES(?,?,'',?,'{}',?,?)",id,type,JSON.stringify(m),n,n);});
  const say=async(id)=>{const n=await page.evaluate(()=>window.asked.length);await page.evaluate(id=>api('conversations/'+id+'/messages',{text:'今天好累',content:'今天好累',kind:'text'}),id);await page.waitForFunction(n=>window.asked.length>n,n,{timeout:20000});await page.waitForTimeout(800);return page.evaluate(n=>window.asked.slice(n).join('\n'),n);};
  assert.doesNotMatch(await say('g1'),/user_places|大安/);assert.match(await say('c1'),/user_places/);
  const long='城'.repeat(30)+'・'+'街'.repeat(40)+'・'+'門'.repeat(60);await page.evaluate(p=>api('conversations/c1/action',{type:'location',place:p}),long);
  assert.ok((await page.evaluate(()=>YWVecMemApp.db.get("SELECT content FROM messages WHERE conversation_id='c1' AND kind='action' ORDER BY rowid DESC LIMIT 1").content)).includes(long),'預覽的字要整段送出');
  // 拉黑的角色不出現在出發名單，也不會自己出門
  await page.evaluate(()=>api('characters/tang/block',{on:true,blocked:true}));
  f=await page.evaluate(()=>{document.querySelectorAll('iframe').forEach(i=>{if (/Travel/.test(i.contentWindow.location.href)) i.contentWindow.location.reload();});}).then(()=>page.waitForTimeout(2500)).then(()=>page.frames().find(x=>x.url().includes('/Travel.html')));
  await f.waitForSelector('#tv-stage.on',{state:'attached',timeout:30000});await f.click('#tab-map');await page.waitForTimeout(600);await f.click('[data-a=depart]');await f.waitForSelector('.tv-people');
  assert.equal(await f.locator('.tv-people [data-id=tang]').count(),0);assert.equal(await f.locator('.tv-people [data-id=shen]').count(),1);
  // 刪掉角色：給過 TA 的那幾行地點一起拿掉，使用者自己的行跡還在
  const by=()=>page.evaluate(()=>Object.keys(JSON.parse(localStorage.getItem('warmth.local.travel.share')).by));
  assert.deepEqual((await by()).sort(),['shen','tang']);await page.evaluate(()=>YWCharGone('tang','夏棠',{dup:true}));assert.deepEqual(await by(),['shen']);assert.equal(await f.evaluate(()=>YWSteps.list().length),1);
  assert.deepEqual(errors,[]);
  console.log('travel leave e2e ok');
});
