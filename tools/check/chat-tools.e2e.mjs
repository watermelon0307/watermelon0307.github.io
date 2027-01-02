// Isolated browser, real local role DB. External requests are blocked or explicitly
// intercepted with deterministic responses. Does not sign in to any outside service.
import assert from 'node:assert/strict';
import {localBrowser} from './browser-fixture.mjs';
const {srv,page,base,browser}=await localBrowser();
const errors=[], box=page.locator('#yw-toolbox');
const hud=page.locator('#yw-hud-settings'), panel=page.locator('#yw-hud');
const hudPrefs=()=>page.evaluate(()=>WarmthChatHUD.status().prefs);
const btn=name=>box.getByRole('button',{name,exact:true});
const back=async()=>btn('返回工具').click();
const text=()=>box.locator('.tx-body').innerText();
async function shot(name) {
  if (process.env.HUD_SHOTS) await page.screenshot({path:process.env.HUD_SHOTS+'/'+name+'.png'});
}
try {
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for (const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1']) localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'tool_test',login:'tester',nick:'工具測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.WarmthToolbox && window.__yuwenLocal && document.querySelector('.wos-win.ready'));
  const [a,b]=await page.evaluate(async()=>{
    const results=[];
    for (const name of ['小秋','海音']) {
      const r=await WarmthExtras.local('/api/characters',{name,data:{age:25,persona:'插畫家'}});
      results.push({id:r.character.id,chat:r.conversationId});
    }
    return results;
  });
  const checks=await page.evaluate(async({a,b})=>{
    const E=WarmthExtras;
    let blocked=false;
    try {await E.history(a.id,b.chat);} catch {blocked=true;}
    const formats=['![一](https://img.example.com/1.jpg)','[img]https://img.example.com/2.gif[/img]',
      '<img src="https://img.example.com/3.png" alt="三">','https://img.example.com/4.png',
      '{"images":[{"src":"https://img.example.com/5.jpg","title":"五","category":"測試"}]}'];
    const cfg=await E.local(E.rolePath(a.id)+'/wake');
    return [blocked,(await E.chats(a.id)).length,formats.map(x=>E.memes(x).length),
      E.memes('javascript:abc http://127.0.0.1/s http://insecure.net/test').length,
      E.guard('我認為看守記得阻擋').hits.length,cfg.prefs.mode,cfg.prefs.pulse,E.delay(a.id,17,Math.random)];
  },{a,b});
  assert.deepEqual(checks,[true,1,[1,1,1,1,1],0,4,'off',false,17]);
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html#companion'));
  // Frame creation and app readiness are distinct. A slow first load
  // shouldn't consume the click's actionability deadline, and a parked
  // copy is not a valid target for either check.
  async function front(path){
    const win=page.locator('.wos-win.top.ready iframe[src*="'+path+'"]');
    await win.waitFor({state:'visible',timeout:45000});
    return win.contentFrame();
  }
  const settings=await front('Settings.dc.html');
  const toolboxEntry=settings.locator('[data-wos=chattools]');
  await toolboxEntry.click();
  await btn('角色對話').waitFor();
  assert.equal(await box.locator('.tx-grid button').count(),13);
  assert.equal(await box.locator('.tx-grid button').first().getAttribute('aria-label'),'對話浮窗');
  await box.locator(':scope > select').selectOption(a.id);
  await shot('tools-home');
  await btn('對話浮窗').click();
  await hud.waitFor();
  assert.equal(await box.isVisible(),false);
  assert.equal(await hud.locator('[data-bind]').innerText(),'在「小秋」開啟');
  assert.equal((await hudPrefs()).enabled,false);
  await hud.locator('[data-done]').last().click();
  assert.equal((await hudPrefs()).boundChatId,'');
  await toolboxEntry.click();
  await box.locator(':scope > select').selectOption(a.id);
  await btn('AI 自主喚醒').click();
  await box.getByLabel('喚醒模式').selectOption('sleep');
  await btn('儲存設定').click();
  await box.getByText('請先檢查角色的主動聯絡權限',{exact:true}).waitFor();
  assert.equal(await page.evaluate(id=>WarmthExtras.prefs(id).mode,a.id),'off');
  await back();
  const allowed=await page.evaluate(async()=>{
    const res=await fetch('/api/proactive',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:'all'})});
    return res.ok && (await res.json()).mode;
  });
  assert.equal(allowed,'all');
  await btn('AI 自主喚醒').click();
  await box.getByLabel('喚醒模式').selectOption('sleep');
  await btn('儲存設定').click();
  await box.getByText('已儲存',{exact:true}).waitFor();
  assert.equal(await page.evaluate(id=>WarmthExtras.delay(id,20,()=>.5),a.id),180);
  assert.equal(await page.evaluate(id=>WarmthExtras.prefs(id).mode,b.id),'off');
  await back();await btn('想念脈衝').click();
  await box.getByLabel('啟用輕問候').check();
  await btn('儲存設定').click();
  await box.getByText('已儲存',{exact:true}).waitFor();
  const pulse=await page.evaluate(id=>{
    const test=(delta,n)=>WarmthExtras.probability(id,{lastUserAt:Date.now()-delta*60000,unanswered:n},Date.now());
    return [test(15,0),test(450,0),test(450,1)];
  },a.id);
  assert.deepEqual(pulse,[0,.5,0]);
  await back();await btn('表情包站').click();
  await box.getByLabel('貼上圖床內容').fill('![微笑](https://img.example.com/happy.png)\n[img]https://img.example.com/happy.png[/img]');
  await btn('預覽匯入清單').click();
  await btn('匯入 1 張到角色貼圖庫').click();
  await box.getByText('微笑',{exact:true}).waitFor();
  await shot('tools-memes');
  assert.equal(await page.evaluate(async id=>(await WarmthExtras.local(WarmthExtras.rolePath(id)+'/stickers')).own.length,b.id),0);
  await back();await btn('角色對話').click();
  await page.evaluate(async({a,b})=>{
    for (const [who,word] of [[a,'風景觀察筆記'],[b,'風景不屬於小秋']])
      await WarmthExtras.local('/api/conversations/'+who.chat+'/messages',{text:word});
  },{a,b});
  await btn('讀取對話').click();
  await box.getByText('風景觀察筆記',{exact:true}).waitFor();
  await box.getByLabel('搜尋訊息',{exact:false}).fill('不存在的顏色');
  await btn('讀取對話').click();
  await box.getByText('0 則可見訊息',{exact:true}).waitFor();
  await box.getByLabel('搜尋訊息',{exact:false}).fill('風景');
  await btn('讀取對話').click();
  await box.getByText('風景觀察筆記',{exact:true}).waitFor();
  assert.doesNotMatch(await text(),/不屬於小秋/);
  await shot('tools-history');
  await box.locator('summary').click();
  await box.getByLabel('新標題').fill('小秋的分鏡');
  await btn('更改標題').click();
  await box.locator('option',{hasText:'小秋的分鏡'}).first().waitFor({state:'attached'});
  assert.equal(await page.evaluate(async id=>(await WarmthExtras.chats(id))[0].title,b.id),'海音');
  await back();await btn('用詞檢查').click();
  await box.getByLabel('要檢查的文字').fill('我認為要記得。');
  await btn('檢查用詞與語氣').click();
  assert.match(await text(),/找到 2 處/);
  await back();await btn('鷹眼').click();
  await box.getByLabel('城市、國家或景點名稱').fill('倫敦');
  await btn('搜尋景點').click();
  await btn('載入公開畫面').waitFor();
  assert.match(await text(),/日出約/);
  await shot('tools-camera');
  await back();await btn('世界窗').click();
  const fixtures=[
    ['geocoding-api.open-meteo.com',{results:[{name:'倫敦',latitude:51.5,longitude:-.14,timezone:'Europe/London'}]}],
    ['api.open-meteo.com',{current:{temperature_2m:16,weather_code:0,wind_speed_10m:5}}],
    ['api.inaturalist.org',{results:[{taxon:{name:'Parus major'}}]}]
  ];
  for (const [host,json] of fixtures) await page.route('https://'+host+'/**',route=>route.fulfill({json,headers:{'Access-Control-Allow-Origin':'*'}}));
  await box.getByLabel('城市或地名').fill('倫敦');
  await btn('查看當地').click();
  await box.getByText(/附近物種紀錄.*Parus/).waitFor();
  assert.match(await text(),/16 °C/);
  await back();await btn('網頁搜尋').click();
  await box.getByLabel('關鍵字或公開 HTTPS 網址').fill('https://localhost/');
  await btn('讀取網頁').click();
  assert.match(await box.innerText(),/請使用完整/);
  await back();await btn('嗶哩嗶哩').click();
  await box.getByLabel('影片 BV',{exact:false}).fill('BV1xx411c7mD?p=2');
  await btn('讀取影片').click();
  assert.equal(await box.getByText('在 B 站開啟這部影片').getAttribute('href'),'https://www.bilibili.com/video/BV1xx411c7mD?p=2');
  assert.match(await box.innerText(),/尚未設定影片資料服務/);
  await back();await btn('專注計時').click();await btn('開始計時').click();
  assert.match(await text(),/15:00|14:59/);await btn('立即結束').click();assert.match(await text(),/尚未開始/);
  await btn('關閉工具').click();
  // A branch and its source share the role ID, but must not share the HUD binding.
  const branch=await page.evaluate(async chat=>{
    const path='/api/conversations/'+chat;
    const first=(await WarmthExtras.local(path+'/messages')).find(m=>m.sender==='user');
    return WarmthExtras.local(path+'/branches',{messageId:first.id,title:'海音的素描本'});
  },b.chat);
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html',{}));
  const main=await front('Main.dc.html');
  await main.locator('.wx-ibody [data-k="branch_'+branch.id+'"]').click();
  await main.locator('.cr-inbar button.cr-plus:visible').click();
  await main.getByText('擴充工具',{exact:true}).click();
  await btn('對話浮窗').click();
  await hud.waitFor();
  assert.equal(await hud.locator('[data-bind]').innerText(),'在「海音的素描本」開啟');
  await shot('tools-hud');
  await hud.locator('[data-bind]').click();
  await panel.waitFor();
  assert.equal((await hudPrefs()).boundChatId,branch.id);
  assert.equal(await box.isVisible(),false);
  await panel.locator('[data-hide]').click();
  await page.evaluate(()=>WarmthToolbox.open());
  await box.locator(':scope > select').selectOption(a.id);
  await btn('對話浮窗').click();
  await hud.locator('[data-done]').last().click();
  assert.equal((await hudPrefs()).boundChatId,branch.id);
  await main.locator('.cr-inbar button.cr-plus:visible').click();
  await main.getByText('擴充工具',{exact:true}).click();
  await btn('視覺助手').click();
  await box.getByLabel('或貼上 Base64 圖片').fill('data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=');
  await btn('前往傳送前預覽').click();
  await main.locator('.xp-pv img').waitFor();
  assert.deepEqual(errors,[]);
  console.log('✓ 13 tools, HUD from settings and chat, branch binding, two-role isolation, wake schedules, opt-in pulse, stickers, voice rules, cameras, weather fixtures, capability errors, focus, image preview');
} catch(e) {
  console.error((await box.innerText().catch(()=>''))?.slice(-350),errors.slice(0,3));
  await shot('tools-error');
  throw e;
} finally { await browser.close();srv.close(); }
