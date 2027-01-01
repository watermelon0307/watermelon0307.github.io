// AI 付：在真的外殼、真的 SQLite、真的畫面走一遍（TA 提出 → 聊天卡 → 確認 → 扣款 → 卡包設定）。
// 模型是測試裡的假模型，不連外；官方頁面攔下來，不真的打開。SHOT=資料夾 會留截圖。
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';
const shots=process.env.SHOT; if(shots)mkdirSync(shots,{recursive:true});
const {browser,context,page,base,srv}=await localBrowser({width:390,height:844});
const errors=[]; page.on('pageerror',e=>errors.push(e.message));
const step=t=>console.log('ok '+t);
async function until(fn,what,ms=20000){const t=Date.now();let v;while(Date.now()-t<ms){try{v=await fn();}catch{v=null;}if(v)return v;await new Promise(r=>setTimeout(r,120));}throw Error('等不到：'+what);}
const frame=name=>until(()=>page.frames().filter(f=>f.url().includes('/os/'+name)).at(-1),name);
const night=on=>page.evaluate(v=>{localStorage.setItem('warmth.tone',v?'night':'day');for(const f of [window,...document.querySelectorAll('iframe')].map(x=>x.contentWindow||x))try{f.document.documentElement.classList.toggle('wk-night',v);for(const g of f.document.querySelectorAll('iframe'))g.contentDocument.documentElement.classList.toggle('wk-night',v);}catch{}},on);
const shot=async name=>{ if(!shots)return; await page.evaluate(()=>{const e=document.getElementById('wos-island');if(e)e.style.display='none';});
  for(const [w,h,tag] of [[390,844,'phone'],[820,1180,'ipad']])for(const dark of [false,true]){await page.setViewportSize({width:w,height:h});await night(dark);await page.waitForTimeout(650);await page.screenshot({path:`${shots}/${name}-${tag}-${dark?'night':'day'}.png`});}
  await page.setViewportSize({width:390,height:844});await night(false);await page.waitForTimeout(250); };
try{
  await context.route(/^https:\/\/(www\.12306\.cn|m\.taobao\.com)/,r=>r.fulfill({contentType:'text/html',body:'official'}));
  await page.addInitScript(origin=>{
    if(top!==window||location.origin!==origin)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'payask_test',login:'tester',nick:'測試'})}))if(localStorage.getItem(k)===null)localStorage.setItem(k,v);
  },new URL(base).origin);
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp&&window.YWPayAsk&&window.WarmthOS?.homeReady,null,{timeout:60000});
  await page.evaluate(()=>{
    const app=YWVecMemApp, db=app.db; window.T={app,db,calls:[],say:'嗯，我在。',tool:null,got:null,
      async api(p,body,method){const r=await fetch('/api/'+p,{method:method||(body?'POST':'GET'),headers:{'Content-Type':'application/json'},body:body&&JSON.stringify(body)});return {status:r.status,...await r.json()};},
      bal:()=>db.getSetting('wallet_user'), asks:()=>db.all("SELECT * FROM pay_drafts WHERE kind='request' ORDER BY at,rowid"),
      acts:()=>db.all("SELECT meta FROM messages WHERE kind='action' ORDER BY created_at,rowid").map(r=>JSON.parse(r.meta).action).filter(a=>a?.type==='payreq'), spent:()=>db.all("SELECT amount,title FROM pay_tx WHERE kind='pay_ask'")};
    app.llm.get=()=>({name:'recording',tools:true,stream:async(input,cb)=>{
      T.calls.push({purpose:input.purpose,text:JSON.stringify(input),tools:(input.tools||[]).map(t=>t.name)});
      if(input.purpose&&input.purpose!=='chat'&&input.purpose!=='reply')return '{}';
      if(T.tool){const a=T.tool;T.tool=null;const t=(input.tools||[]).find(x=>x.name==='wallet_request_pay');T.got=t?await t.run(a):{missing:true};}
      const s=T.say;T.say='嗯，我在。';cb?.(s);return s;}});
    const at=Date.now()-864e5; db.setSetting('yw:initMode','none'); db.setSetting('angel:sim',false); db.setSetting('yw:voiceMessages',false); db.setSetting('demo:hidden',true); db.setSetting('wallet_user',1280);
    db.tx(()=>{for(const [id,name] of [['shen','沈硯'],['yu','小雨']]){
      db.run('INSERT INTO characters(id,name,data,created_at,updated_at) VALUES(?,?,?,?,?)',id,name,JSON.stringify({proactiveOff:true}),at,at);
      db.run("INSERT INTO conversations(id,type,members,settings,created_at,last_message_at) VALUES(?,'direct',?,?,?,?)",'r_'+id,JSON.stringify([id]),JSON.stringify({burst:'off'}),at,at);}
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES('h1','r_shen','shen','text','週五晚上有空嗎','{}',?)",at);});
  });
  const send=(text)=>page.evaluate(t=>T.api('conversations/r_shen/messages',{text:t}),text);
  const st=()=>page.evaluate(()=>({bal:T.bal(),asks:T.asks(),acts:T.acts(),spent:T.spent(),got:T.got}));

  // ── TA 用工具提出 ──
  await page.evaluate(()=>WarmthOS.nav('Pay.html')); let f=await frame('Pay.html'); await f.locator('.py-acts').waitFor();
  await f.evaluate(()=>{WOS.conversationIntent.send('r_shen');WOS.go('Main.dc.html');});
  await page.evaluate(()=>{T.tool={title:'雙人晚餐訂位',amount:128,reason:'上次說好要補你一頓，結果我錢包放在公司'};T.say='位子我訂好了，靠窗那桌。';});
  await send('好呀，去哪吃'); await until(async()=>(await st()).acts.length===1,'付款單');
  let s=await st(); assert.equal(s.bal,1280,'提出不扣款'); assert.equal(s.asks[0].status,'ask'); assert.match(s.got.content,/還沒有付款/);
  assert.match((await page.evaluate(()=>T.calls.map(c=>c.text).join())),/請對方付】/);
  const m=await frame('Main.dc.html'), card=m.locator('.cr-pay').last(); await until(()=>card.isVisible(),'聊天裡的卡',30000);
  await card.scrollIntoViewIfNeeded(); await page.waitForTimeout(400);
  assert.match(await card.innerText(),/FOR TA[\s\S]*沈硯 請你付[\s\S]*雙人晚餐訂位[\s\S]*¥ 128[\s\S]*不付[\s\S]*付款[\s\S]*再跟你確認一次/);
  for(const h of await card.locator('.cr-pcno,.cr-pcyes').evaluateAll(l=>l.map(b=>b.offsetHeight)))assert.ok(h>=40);
  await shot('ask-card'); if(shots){await page.setViewportSize({width:320,height:640});await page.waitForTimeout(500);await page.screenshot({path:shots+'/ask-card-320.png'});await page.setViewportSize({width:390,height:844});}

  // ── 按付款只是打開確認；關掉不扣；再確認才扣；連按只扣一次 ──
  await card.locator('.cr-pcyes').click(); const sh=m.locator('.pa-sheet'); await sh.locator('.pa-rows').waitFor();
  assert.equal((await st()).bal,1280,'第一下不扣款'); assert.match(await sh.innerText(),/確認付款[\s\S]*付完剩[\s\S]*1,152[\s\S]*模擬餘額，不是真錢/);
  await shot('ask-confirm');
  await page.keyboard.press('Escape'); await sh.waitFor({state:'detached'}); assert.equal((await st()).bal,1280);
  await card.locator('.cr-pcyes').click(); await sh.locator('[data-k="pay"]').waitFor();
  for(const w of [320,430]){await page.setViewportSize({width:w,height:700});await page.waitForTimeout(300);if(shots)await page.screenshot({path:`${shots}/ask-confirm-${w}.png`});assert.ok(await sh.evaluate(e=>e.scrollWidth<=e.clientWidth+1),w+' 寬不能左右捲');assert.deepEqual(await sh.locator('button,a').evaluateAll(l=>l.filter(b=>b.offsetHeight<40).map(b=>b.outerHTML)),[]);}
  await page.setViewportSize({width:390,height:844});
  await sh.locator('[data-k="pay"]').evaluate(b=>{b.click();b.click();}); await sh.waitFor({state:'detached'});
  s=await st(); assert.equal(s.bal,1152); assert.equal(s.spent.length,1); assert.equal(s.asks[0].status,'paid');
  const again=await page.evaluate(id=>Promise.all([1,2].map(()=>T.api('pay/ask/'+id+'/pay',{confirm:true,amount:128}))),s.asks[0].id); assert.ok(again.every(x=>x.again)); assert.equal((await st()).bal,1152,'重試不重複扣');
  await until(async()=>/已付款/.test(await card.innerText()),'卡片變成已付款'); assert.equal(await card.locator('.cr-pcyes').count(),0);
  await until(()=>page.evaluate(()=>T.calls.some(c=>/導演提示/.test(c.text)&&/付了你提的/.test(c.text))),'TA 知道付了');
  step('提出、確認、扣款、重按只扣一次');

  // ── 扣好了但存不進這台裝置：照實說，留「再存一次」，不會重複扣 ──
  await page.evaluate(()=>{T.db.run("UPDATE pay_drafts SET at=at-86400000 WHERE kind='request'");localStorage.removeItem('yw_daigou_v1');T.tool={title:'熱可可',amount:2};}); await send('有點冷'); await until(async()=>(await st()).acts.length===2,'熱可可');
  const c1=m.locator('.cr-pay').last(); await until(async()=>/熱可可/.test(await c1.innerText()),'熱可可的卡'); await page.evaluate(()=>{const raw=T.db.raw;T.flush=raw.flush;raw.flush=async()=>{throw new Error('quota');};});
  await c1.locator('.cr-pcyes').click(); await sh.locator('[data-k="pay"]').click(); await sh.locator('[data-k="redo"]').waitFor(); assert.match(await sh.innerText(),/已經扣款，但還沒存進/); assert.equal((await st()).bal,1150); await shot('ask-save');
  await page.evaluate(()=>{delete T.db.raw.flush;if(T.db.raw.flush!==T.flush)T.db.raw.flush=T.flush;}); await sh.locator('[data-k="redo"]').click(); await sh.waitFor({state:'detached'}); s=await st(); assert.equal(s.bal,1150); assert.equal(s.spent.length,2);
  await page.evaluate(()=>{T.db.run("DELETE FROM messages WHERE id=(SELECT msg_id FROM pay_drafts WHERE title='熱可可')");T.db.run("DELETE FROM pay_drafts WHERE title='熱可可'");T.db.run("UPDATE pay_drafts SET at=at+86400000 WHERE kind='request'");localStorage.removeItem('yw_daigou_v1');T.db.setSetting('wallet_user',1152);});
  step('存不進裝置時照實說');

  // ── 不支援工具時用標記；標記不顯示；餘額不夠照實說；不付 ──
  await page.evaluate(()=>{T.say='那這個也想要。\n[[付款 名目=電影票兩張 金額=90 原因=想跟你看]]';}); await send('還想做什麼'); await until(async()=>(await st()).acts.length===2,'標記的付款單');
  await until(()=>m.evaluate(()=>document.body.innerText.includes('那這個也想要')),'訊息'); assert.ok(!(await m.evaluate(()=>document.body.innerText.includes('[[付款'))),'標記不顯示');
  await page.evaluate(()=>T.db.setSetting('wallet_user',20)); const c2=m.locator('.cr-pay').last(); await c2.locator('.cr-pcyes').click(); await sh.locator('.pa-err').waitFor();
  assert.match(await sh.innerText(),/餘額不夠，還差 ¥ 70/); assert.ok(await sh.locator('[data-k="pay"]').isDisabled()); await shot('ask-short');
  await sh.locator('[data-k="no"]').click(); await sh.waitFor({state:'detached'}); s=await st(); assert.equal(s.bal,20); assert.equal(s.asks[1].status,'no'); await until(async()=>/沒有付/.test(await c2.innerText()),'卡片變成沒有付');
  await page.evaluate(()=>{T.db.setSetting('wallet_user',1152);T.tool={title:'宵夜',amount:30};T.got=null;}); await send('餓了'); await until(async()=>(await st()).got,'第三次'); assert.match((await st()).got.content,/2 次/);
  step('標記、餘額不夠、不付、每天的次數');

  // ── 真錢：只帶到官方頁面 ──
  await page.evaluate(()=>{T.db.run("UPDATE pay_drafts SET at=at-172800000, done_at=done_at-172800000 WHERE kind='request'");localStorage.removeItem('yw_daigou_v1');T.tool={title:'去海邊的火車票',amount:553,reason:'想跟你看一次海',platform:'12306'};T.got=null;}); await send('想出去走走'); await until(async()=>(await st()).acts.length===3,'真錢的單');
  const c3=m.locator('.cr-pay').last(); await until(async()=>/看怎麼付/.test(await c3.innerText()),'真錢的卡'); await c3.locator('.cr-pcyes').click(); const go=sh.locator('a[data-k="lead"]'); await go.waitFor();
  assert.equal(await go.getAttribute('href'),'https://www.12306.cn/'); assert.match(await go.getAttribute('rel'),/noopener/); assert.match(await sh.innerText(),/餘溫不扣款、不代付/); await shot('ask-real');
  const [pop]=await Promise.all([context.waitForEvent('page'),go.click()]); await pop.close(); await sh.locator('[data-k="self"]').click(); await sh.waitFor({state:'detached'});
  s=await st(); assert.equal(s.bal,1152,'真錢不動模擬餘額'); assert.equal(s.asks[2].status,'self');
  step('真錢只帶到官方頁面');

  // ── 卡包：額度、凍結、收回、紀錄 ──
  await page.evaluate(()=>{T.db.run("UPDATE pay_drafts SET at=at-172800000 WHERE kind='request'");localStorage.removeItem('yw_daigou_v1');T.tool={title:'生日蛋糕',amount:168,reason:'想提早幫你過'};T.got=null;}); await send('快生日了'); await until(async()=>(await st()).acts.length===4,'第四張');
  await page.evaluate(()=>WarmthOS.nav('Pay.html')); f=await frame('Pay.html'); await f.locator('.py-alert',{hasText:'生日蛋糕'}).waitFor(); await f.locator('.py-tabs [data-t="cards"]').click(); await f.locator('#paFor .pa-gift').first().waitFor(); assert.equal(await f.locator('#paFor .pa-gift').count(),2);
  await f.locator('#paFor').evaluate(e=>e.scrollIntoView({block:'start'})); await shot('pay-cards'); await f.locator('.py-tabs [data-t="wallet"]').click(); await shot('pay-wallet'); for(const t of ['assets','me']){await f.locator(`.py-tabs [data-t="${t}"]`).click();await shot('pay-'+t);} await f.locator('.py-tabs [data-t="wallet"]').click(); await f.locator('[data-a="ledger"]').first().click(); await shot('pay-ledger'); await f.locator('.py-ic[data-a="bill"]').click(); await f.locator('.py-sheet').waitFor(); await shot('pay-bill'); await f.locator('.py-sheet [data-s="x"]').click(); await f.locator('.py-tabs [data-t="cards"]').click();
  await f.locator('#paFor .pa-gift',{hasText:'沈硯'}).click(); const se=f.locator('.pa-sheet'); await se.locator('.pa-log').waitFor(); await shot('pay-settings'); if(shots){await page.setViewportSize({width:320,height:640});await page.waitForTimeout(500);await page.screenshot({path:shots+'/pay-settings-320.png'});await page.setViewportSize({width:390,height:844});}
  assert.deepEqual(await se.locator('button').evaluateAll(l=>l.filter(b=>b.offsetHeight<40).map(b=>b.outerHTML)),[]);
  const cfg=()=>page.evaluate(()=>T.db.getSetting('pay:forTa:shen',{}));
  await se.locator('[data-k="frozen"]').click(); await until(async()=>(await cfg()).frozen,'凍結'); const id4=(await st()).asks[3].id;
  let r=await page.evaluate(i=>T.api('pay/ask/'+i+'/pay',{confirm:true,amount:168}),id4); assert.equal(r.code,'FROZEN'); assert.equal((await st()).bal,1152);
  await until(async()=>/凍結中/.test(await se.innerText()),'凍結中'); await shot('pay-frozen');
  await page.evaluate(()=>{T.calls.length=0;}); await send('在嗎'); await until(()=>page.evaluate(()=>T.calls.length),'回覆'); assert.ok(!(await page.evaluate(()=>T.calls.some(c=>c.tools.includes('wallet_request_pay')||/請對方付】/.test(c.text)))),'凍結時 TA 不知道可以請你付');
  await se.locator('[data-k="frozen"]').click(); await until(async()=>!(await cfg()).frozen,'解凍'); await se.locator('[data-k="limit"][data-v="300"]').click(); await until(async()=>(await cfg()).limit===300,'額度');
  await until(()=>se.locator('[data-k="face"][data-v="rose"]').isEnabled(),'可以按'); await page.waitForTimeout(300); await se.locator('[data-k="face"][data-v="rose"]').click(); await until(async()=>(await cfg()).face==='rose','卡面');
  await page.waitForTimeout(300); await se.locator('.pa-amt input').fill('0'); await se.locator('.pa-amt button').click(); assert.match(await se.locator('.pa-err').innerText(),/1～/);
  await se.locator('[data-k="on"]').click(); await until(async()=>(await cfg()).on===false,'收回'); r=await page.evaluate(i=>T.api('pay/ask/'+i+'/pay',{confirm:true,amount:168}),id4); assert.equal(r.code,'REVOKED');
  await page.keyboard.press('Escape'); await se.waitFor({state:'detached'}); await until(async()=>/已收回/.test(await f.locator('#paFor').innerText()),'已收回');
  step('卡包：額度、凍結、收回、卡面');

  // ── 舊的記帳單照舊；重開之後都還在 ──
  await page.evaluate(()=>T.db.run("INSERT INTO pay_drafts(id,at,amount,dir,cat,title,status) VALUES('draft_x',?,35,'out','餐飲','早餐','pending')",Date.now())); r=await page.evaluate(()=>Promise.all([1,2].map(()=>T.api('pay/drafts/draft_x/ok',{})))); assert.deepEqual(r.map(x=>x.status).sort(),[200,400]); assert.equal((await st()).bal,1117);
  await page.evaluate(()=>T.db.raw.flush()); await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'}); await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp,null,{timeout:60000});
  assert.deepEqual(await page.evaluate(()=>[YWVecMemApp.db.getSetting('wallet_user'),YWVecMemApp.db.getSetting('pay:forTa:shen').on,YWVecMemApp.db.get("SELECT count(*) n FROM pay_drafts WHERE kind='request'").n]),[1117,false,4]);
  step('舊記帳單、重開');
  const cleared=await page.evaluate(async()=>{
    const db=YWVecMemApp.db,at=Date.now();
    db.tx(()=>{
      for(const id of ['pay_old','pay_old2']){
        db.run("INSERT INTO characters(id,name,data,created_at,updated_at) VALUES(?,?,?,?,?)",
          id,id,JSON.stringify({proactiveOff:true}),at,at);
        db.setSetting('pay:forTa:'+id,{on:true,limit:123});
        db.setSetting('letters:log:'+id,['紀錄']);
      }
    });
    const result=await fetch('/api/characters/pay_old',{method:'DELETE'});
    return [result.status,db.getSetting('pay:forTa:pay_old',null),db.getSetting('letters:log:pay_old',null),
      db.getSetting('pay:forTa:pay_old2',null),db.getSetting('letters:log:pay_old2',null),
      db.getSetting('wallet_user'),db.get("SELECT count(*) n FROM pay_drafts WHERE kind='request'").n];
  });
  assert.deepEqual(cleared,[200,null,null,{on:true,limit:123},['紀錄'],1117,4]);
  step('刪除角色只清除該角色的代付設定和信件紀錄，保留其他角色、餘額和既有請求');
  assert.deepEqual(errors,[]);
  console.log('PASS pay-ask e2e');
}catch(e){ if(shots)await page.screenshot({path:shots+'/_fail.png'}).catch(()=>{}); throw e; }
finally{ await browser.close(); srv.close(); }
