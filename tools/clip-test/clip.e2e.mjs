// TA 拍的影片：真的外殼、真的 SQLite、真的聊天畫面走一遍。智譜的網址在測試裡攔下來，不連外、不花錢。
// CLIP_SHOTS=資料夾 會留截圖；CLIP_SIZE=820x1180；CLIP_NIGHT=1 看夜間。
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';
const shots=process.env.CLIP_SHOTS, [W,H]=(process.env.CLIP_SIZE||'390x844').split('x').map(Number); if(shots)mkdirSync(shots,{recursive:true});
const {browser,context,page,base,srv}=await localBrowser({width:W,height:H});
const errors=[]; page.on('pageerror',e=>errors.push(e.message));
const shot=async name=>{if(!shots)return;await page.waitForTimeout(450);await page.screenshot({path:`${shots}/${W}-${name}.png`});};
const step=t=>console.log('ok '+t);
async function until(fn,what,ms=20000){const t=Date.now();let v;while(Date.now()-t<ms){try{v=await fn();}catch{v=null;}if(v)return v;await new Promise(r=>setTimeout(r,120));}throw Error('等不到：'+what);}
const frame=name=>until(()=>page.frames().filter(f=>f.url().includes('/os/'+name)).at(-1),name);
const out=[]; let mode='ok', film=null;
const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*'};
await context.route(/open\.bigmodel\.cn|clip-files\.example/,async r=>{
  const q=r.request(), u=q.url(); if(q.method()==='OPTIONS')return r.fulfill({status:204,headers:cors});
  out.push({m:q.method(),u,body:q.postData(),auth:q.headers().authorization}); const j=(b,status=200)=>r.fulfill({status,headers:cors,contentType:'application/json',body:JSON.stringify(b)});
  if(u.includes('clip-files'))return mode==='nocors'?r.abort():r.fulfill({status:200,headers:cors,contentType:'video/webm',body:film});
  if(q.headers().authorization==='Bearer bad')return j({error:{code:'1002',message:'RAW-ERROR'}},401);
  if(u.endsWith('/warmth-check'))return j({error:{code:'1200',message:'not found'}},400);
  if(q.method()==='POST')return mode==='blocked'?j({error:{code:'1301',message:'RAW-ERROR'}},400):j({id:'task-1',task_status:'PROCESSING'});
  return j(mode==='wait'?{task_status:'PROCESSING'}:{task_status:'SUCCESS',video_result:[{url:'https://clip-files.example/a.webm'}]});
});
try{
  await page.addInitScript(o=>{
    if(top!==window||location.origin!==o)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.create.auto':'off',yowen_session:JSON.stringify({id:'clip_test',login:'tester',nick:'測試'})}))if(localStorage.getItem(k)===null)localStorage.setItem(k,v);
  },new URL(base).origin);
  if(process.env.CLIP_NIGHT)await page.addInitScript(()=>localStorage.setItem('warmth.ui.tone','night'));
  const open=async()=>{await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp&&window.YWClip&&window.WarmthOS?.homeReady,null,{timeout:60000});
    await page.evaluate(()=>{const app=YWVecMemApp; Object.assign(YWClip.T,{first:900,step:500});
      window.T={app,db:app.db,say:'嗯，我在。',seen:[],async api(p,body,method){const r=await fetch('/api/'+p,{method:method||(body?'POST':'GET'),headers:{'Content-Type':'application/json'},body:body&&JSON.stringify(body)});return {status:r.status,...await r.json()};},
        cards:()=>app.db.all("SELECT id,meta FROM messages WHERE kind='action' AND deleted_at IS NULL ORDER BY created_at").map(r=>({id:r.id,...JSON.parse(r.meta).action})).filter(a=>a.type==='clip')};
      app.llm.get=()=>({name:'recording',stream:async(i,cb)=>{if(i.purpose&&i.purpose!=='chat'&&i.purpose!=='reply')return '{}';T.seen.push(JSON.stringify(i));cb?.(T.say);return T.say;}});});};
  await open();
  film=Buffer.from(await page.evaluate(async()=>{const c=document.createElement('canvas');c.width=640;c.height=360;const g=c.getContext('2d'),r=new MediaRecorder(c.captureStream(20),{mimeType:'video/webm'}),b=[];r.ondataavailable=e=>b.push(e.data);const done=new Promise(x=>r.onstop=x);r.start();
    for(let i=0;i<30;i++){g.fillStyle='#9fc3d6';g.fillRect(0,0,640,170);g.fillStyle='#3f7f96';g.fillRect(0,170,640,190);g.fillStyle='#e9dcc0';g.fillRect(0,300-i,640,90);await new Promise(x=>setTimeout(x,45));}r.stop();await done;return Array.from(new Uint8Array(await new Blob(b).arrayBuffer()));}));
  assert.ok(film.length>500);
  await page.evaluate(()=>{const {db}=T,at=Date.now()-9e6;db.setSetting('yw:initMode','none');db.setSetting('angel:sim',false);db.setSetting('yw:voiceMessages',false);db.setSetting('demo:hidden',true);
    db.run('INSERT INTO characters(id,name,data,created_at,updated_at) VALUES(?,?,?,?,?)','mei','林梅',JSON.stringify({proactiveOff:true}),at,at);
    db.run("INSERT INTO conversations(id,type,members,settings,created_at,last_message_at) VALUES('r_mei','direct',?,?,?,?)",JSON.stringify(['mei']),JSON.stringify({burst:'off'}),at,at);
    db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES('h1','r_mei','mei','text','今天海邊的風很大','{}',?)",at);
    YWVecMemApp.data.tuning.media.minStage=0;});

  // ── 設定：假的金鑰說不能用，好的連上；畫面不出現金鑰、模型名稱、對方原文 ──
  await page.evaluate(()=>WarmthOS.nav('AI.html#clips')); let f=await frame('AI.html'); await f.locator('#cl-key').waitFor();
  await f.locator('#cl-key').fill('bad'); await f.locator('[data-act="cl-save"]').click(); await f.locator('#cl-res .bad').waitFor(); assert.match(await f.locator('#cl-res').innerText(),/不能用/);
  await f.locator('#clips').scrollIntoViewIfNeeded(); await shot('01-settings-bad');
  await f.locator('#cl-key').fill('good-key'); await f.locator('[data-act="cl-save"]').click(); await f.locator('#cl-on').waitFor(); await f.locator('#clips').scrollIntoViewIfNeeded(); await shot('02-settings-on');
  const text=await f.locator('body').innerText(); assert.ok(!/RAW-ERROR|cogvideo|good-key/i.test(text)); assert.ok(!(await page.evaluate(()=>JSON.stringify(T.db.all('SELECT * FROM settings')))).includes('good-key'),'金鑰不進存檔');
  await f.locator('#cl-on').click(); await until(()=>page.evaluate(async()=>(await T.api('settings/clip')).on===false),'關掉'); await f.locator('#cl-on').click(); await until(()=>page.evaluate(async()=>(await T.api('settings/clip')).on===true),'打開');
  step('設定：壞的金鑰說清楚、連上、開關');

  // ── 聊天：TA 提議 → 卡片，還沒送 ──
  const say=async(me,ta)=>{const k=await page.evaluate(()=>T.db.get("SELECT count(*) n FROM messages WHERE sender='mei' AND kind='text'").n);await page.evaluate(t=>{T.say=t;},ta);await page.evaluate(t=>T.api('conversations/r_mei/messages',{text:t}),me);await until(()=>page.evaluate(n=>T.db.get("SELECT count(*) n FROM messages WHERE sender='mei' AND kind='text'").n>n,k),'TA 回覆');};
  await f.evaluate(()=>{WOS.conversationIntent.send('r_mei');WOS.go('Main.dc.html');}); const posts=()=>out.filter(x=>x.m==='POST');
  await say('海邊現在怎麼樣','浪好大，想讓你看看。\n[[clip desc=傍晚的海浪一波一波打上沙灘]]');
  assert.match(await page.evaluate(()=>T.seen.join()),/\[\[clip desc=/); const m=await frame('Main.dc.html');
  const card=()=>m.locator('.xmf:has([data-xcl]), .xmf').last(); await until(()=>m.locator('[data-xcl="go"]').isVisible(),'確認卡',30000); await card().scrollIntoViewIfNeeded(); await shot('03-ask');
  assert.deepEqual(await card().locator('button').allInnerTexts(),['開始拍','不用了']); assert.equal(posts().length,0,'沒按就沒送');
  for(const h of await card().locator('button').evaluateAll(l=>l.map(b=>b.getBoundingClientRect().height)))assert.ok(h>=40);
  assert.ok(!(await page.evaluate(()=>T.db.all("SELECT content FROM messages WHERE kind='text'").some(r=>r.content.includes('[[')))));
  step('TA 提議：先放卡片，沒送出');

  // ── 拍到一半關掉重開：接著等，不重送 ──
  mode='wait'; await m.locator('[data-xcl="go"]').click(); await until(async()=>/正在拍/.test(await card().innerText()),'正在拍'); await shot('04-filming');
  await until(()=>page.evaluate(()=>T.cards()[0].task),'編號'); assert.equal(posts().length,1); assert.equal(posts()[0].auth,'Bearer good-key'); assert.match(posts()[0].body,/傍晚的海浪/); assert.ok(!/林梅|測試|浪好大/.test(posts()[0].body),'只送那一句');
  await page.waitForTimeout(600); await open(); mode='ok'; await page.evaluate(()=>{YWVecMemApp.data.tuning.media.minStage=0;});
  await until(()=>page.evaluate(()=>T.cards()[0].st==='done'&&T.cards()[0].doneId),'拍好',45000); assert.equal(posts().length,1,'重開不重送');
  const vid=await page.evaluate(()=>JSON.parse(T.db.get("SELECT meta FROM messages WHERE id=?",T.cards()[0].doneId).meta)); assert.equal(vid.video.w,640); assert.match(vid.action.image,/^\/uploads\/g_/);
  assert.deepEqual((await page.evaluate(()=>T.api('chat-videos'))).keys,[vid.video.key],'清理時認得還在用');
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html'));
  const settings=await frame('Settings.dc.html');
  // iframe 取得網址時，共用的導覽腳本可能還沒載入。
  await settings.waitForFunction(()=>window.WOS?.conversationIntent?.send && typeof WOS.go==='function');
  await settings.evaluate(()=>{WOS.conversationIntent.send('r_mei');WOS.go('Main.dc.html');});
  const m2=await frame('Main.dc.html'), pic=m2.locator('.xp-pic').last(); await pic.waitFor({timeout:30000}); await pic.scrollIntoViewIfNeeded(); await page.waitForTimeout(700); await shot('05-done');
  assert.match(await m2.locator('body').innerText(),/AI 生成/); assert.match(await pic.getAttribute('aria-label'),/影片/);
  await pic.click(); const v=m2.locator('.xp-view video'); await v.waitFor(); await until(()=>v.evaluate(e=>e.readyState>=2&&e.videoWidth===640),'播得出來'); await shot('06-play'); await m2.locator('.xp-view [data-x="close"]').click();
  step('拍好：重開接著等、存在這台裝置、點開播放、標明 AI 生成');

  // ── 對方不給拍、下載不了、不用了 ──
  const last=()=>m2.locator('.xmf').last(), st=s=>until(()=>page.evaluate(x=>T.cards().at(-1).st===x,s),s);
  mode='blocked'; await say('再拍一段影片','好。\n[[clip desc=巷口的路燈閃了一下]]'); await until(()=>m2.locator('[data-xcl="go"]').isVisible(),'第二張'); await m2.locator('[data-xcl="go"]').click(); await st('fail');
  await until(async()=>/不給拍/.test(await last().innerText()),'原因'); assert.ok(!/RAW-ERROR/.test(await m2.locator('body').innerText())); await last().scrollIntoViewIfNeeded(); await shot('07-fail');
  mode='nocors'; await say('再拍一段影片','好。\n[[clip desc=雨滴沿著窗戶滑下來]]'); await until(()=>m2.locator('[data-xcl="go"]').isVisible(),'第三張'); await m2.locator('[data-xcl="go"]').click(); await st('done');
  await until(()=>m2.locator('[data-xcl="open"]').isVisible(),'打開影片'); await last().scrollIntoViewIfNeeded(); await shot('08-link');
  await say('再拍一段影片','好。\n[[clip desc=咖啡冒著熱氣]]'); await until(()=>m2.locator('[data-xcl="no"]').isVisible(),'第四張'); const n=posts().length; await m2.locator('[data-xcl="no"]').click(); await st('no'); await until(async()=>/這次不拍/.test(await last().innerText()),'收起來'); await shot('09-no'); assert.equal(posts().length,n);
  await say('嗯','那下次。\n[[clip desc=晚霞]]'); await page.waitForTimeout(400); assert.equal(await page.evaluate(()=>T.cards().length),4,'剛說不用，一天內不主動問');
  assert.ok(await m2.evaluate(()=>[...document.querySelectorAll('.xmf')].every(e=>e.scrollWidth<=e.clientWidth+1&&e.getBoundingClientRect().right<=innerWidth)),'不超出畫面');
  step('不給拍、下載不了、不用了');
  assert.deepEqual(errors,[]); console.log('全部通過');
}catch(e){if(shots)await page.screenshot({path:`${shots}/${W}-error.png`}).catch(()=>{});throw e;}finally{await browser.close();srv.close();}
