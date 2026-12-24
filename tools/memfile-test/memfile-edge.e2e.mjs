// 記憶檔案的邊角：主動訊息與旁路、明說「記住」、沒存就關、字數放不下、幾千則聊天分次整理、額度用完、訊息後來刪掉。
// 模型是測試裡的假模型，不連外。MEMFILE_SHOTS=資料夾 會留截圖。
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';
const shots=process.env.MEMFILE_SHOTS; if(shots)mkdirSync(shots,{recursive:true});
const {browser,context,page,base,srv}=await localBrowser({width:390,height:844});
const errors=[]; page.on('pageerror',e=>errors.push(e.message));
const shot=async(name)=>{ if(!shots)return; await page.waitForTimeout(450); await page.evaluate(()=>{const e=document.getElementById('wos-island');if(e)e.style.display='none';}); await page.screenshot({path:`${shots}/${name}.png`}); };
const step=t=>console.log('ok '+t);
async function until(fn,what,ms=20000){const t=Date.now();let v;while(Date.now()-t<ms){try{v=await fn();}catch{v=null;}if(v)return v;await new Promise(r=>setTimeout(r,120));}throw Error('等不到：'+what);}
const frame=name=>until(()=>page.frames().filter(f=>f.url().includes('/os/'+name)).at(-1),name);
const night=on=>page.evaluate(v=>{localStorage.setItem('warmth.tone',v?'night':'day');for(const f of [window,...document.querySelectorAll('iframe')].map(x=>x.contentWindow||x))try{f.document.documentElement.classList.toggle('wk-night',v);}catch{}},on);
try{
  await page.route('**/index.app.js*',async route=>{
    const r=await route.fetch();
    await route.fulfill({response:r,body:await r.text()+'\n;window.mfT={ywMemoSys,extract:u$,ta,DAA,ru,OJ,ywListenLogDo,ki,bnA,skA,mnA,Rt,conv:Xn};'});
  });
  await page.addInitScript(origin=>{
    if(top!==window||location.origin!==origin)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'memfile_test',login:'tester',nick:'測試'})}))if(localStorage.getItem(k)===null)localStorage.setItem(k,v);
  },new URL(base).origin);
  const open=async()=>{await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp&&window.YWMemFile&&window.WarmthOS?.homeReady,null,{timeout:60000});};
  const hook=()=>page.evaluate(()=>{
    const app=YWVecMemApp; window.T={app,db:app.db,calls:[],say:'嗯，我在。',sum:null,
      async api(p,body,method){const r=await fetch('/api/'+p,{method:method||(body?'POST':'GET'),headers:{'Content-Type':'application/json'},body:body&&JSON.stringify(body)});return {status:r.status,...await r.json()};},
      n:()=>app.db.get('SELECT count(*) n FROM mem_file').n,
      cards:room=>app.db.all("SELECT id,meta FROM messages WHERE conversation_id=? AND kind='action' AND deleted_at IS NULL ORDER BY created_at",room).map(r=>({id:r.id,...JSON.parse(r.meta).action})).filter(a=>a.type==='memfile')};
    app.llm.get=()=>({name:'recording',stream:async(input,cb)=>{
      const text=JSON.stringify(input); T.calls.push({purpose:input.purpose,text});
      // Automatic extraction also uses mock.kind='extract'. Only intercept manual batches.
      if(input.system===mfT.ywMemoSys&&T.sum)return T.sum(input);
      if(input.purpose&&input.purpose!=='chat'&&input.purpose!=='reply')return '{}';
      cb?.(T.say); return T.say;}});
  });
  await open(); await hook();
  await page.evaluate(()=>{
    const {db}=T, at=Date.now()-40*864e5; db.setSetting('yw:initMode','none'); db.setSetting('angel:sim',false); db.setSetting('yw:voiceMessages',false); db.setSetting('demo:hidden',true);
    db.tx(()=>{for(const [id,name] of [['mei','林梅'],['chen','陳朔'],['yu','小雨']]){
      db.run('INSERT INTO characters(id,name,data,created_at,updated_at) VALUES(?,?,?,?,?)',id,name,JSON.stringify({proactiveOff:true,memoryPrefs:{longTerm:id!=='yu'}}),at,at);
      db.run("INSERT INTO conversations(id,type,members,settings,created_at,last_message_at) VALUES(?,'direct',?,?,?,?)",'r_'+id,JSON.stringify([id]),JSON.stringify({burst:'off'}),at,at);}
      for(let i=0;i<130;i++)db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,'r_mei',?,'text',?,'{}',?)",'h'+String(i).padStart(3,'0'),i%2?'mei':'user',i%2?'原來是這樣':'這是第 '+(i+1)+' 句，說到河岸圖書館',at+i*6e5);});
  });


  const mem=cid=>page.evaluate(c=>T.db.get('SELECT count(*) n FROM memories WHERE character_id=?',c).n,cid);
  const set=(room,s)=>page.evaluate(([r,x])=>T.db.run('UPDATE conversations SET settings=? WHERE id=?',JSON.stringify({burst:'off',...x}),r),[room,s]);
  // ── 主動訊息、通話、串門以外的角色：完全隔離不帶；沒給看的角色絕對看不到 ──
  await page.evaluate(()=>T.api('memfile',{tab:'you',level:'always',content:'對花生和蝦過敏',scope:['chen']}));
  const push=async()=>page.evaluate(async()=>{T.calls.length=0;T.say='在忙嗎？';await mfT.ki(T.app,'chen','（想起對方，傳一則訊息）');return T.calls.map(c=>c.text).join('\n');});
  let txt=await push(); assert.match(txt,/花生和蝦/,'主動訊息帶著允許的那幾條'); assert.ok(!/\[\[memfile/.test(txt),'主動訊息不提議');
  await set('r_chen',{quiet:true,noRecall:true}); assert.ok(!/花生和蝦/.test(await push()),'完全隔離：主動訊息也不帶');
  await set('r_chen',{mode:'novel'}); assert.ok(!/花生和蝦/.test(await push()),'小說：主動訊息也不帶');
  const other=await page.evaluate(async()=>{T.calls.length=0;await mfT.ki(T.app,'mei','（傳一則訊息）');return T.calls.map(c=>c.text).join('\n');}); assert.ok(other.length>200&&!/花生和蝦/.test(other),'沒勾的角色看不到');
  step('主動訊息：隔離、小說、別的角色都拿不到檔案');

  // ── 旁路寫入：小說、只看不記、完全隔離時，一起聽、看隱私、收禮物、約會都不寫 ──
  for(const s of [{mode:'novel'},{quiet:true},{quiet:true,noRecall:true}]){
    await set('r_chen',s); const m0=await mem('chen');
    await page.evaluate(async()=>{const {app,db}=T,now=Date.now();
      mfT.ywListenLogDo(app,{id:'chen',name:'陳朔'},{songs:['河岸'],minutes:3,chat:[]});
      mfT.bnA(app,'chen','你送的圍巾','送了一條圍巾','r_chen',null);
      db.run("DELETE FROM settings WHERE key LIKE 'privacy%'"); await mfT.skA(app,'chen','diary',{signal:undefined,check(){}});});
    assert.equal(await mem('chen'),m0,JSON.stringify(s)+' 不寫');}
  await set('r_chen',{}); const m1=await mem('chen'); await page.evaluate(()=>mfT.bnA(T.app,'chen','你送的圍巾','送了一條圍巾','r_chen',null)); assert.equal(await mem('chen'),m1+1,'照常的聊天還是會寫');
  step('旁路寫入：不該記的時候都不記，平常照舊');

  // ── 一般聊天：TA 沒照格式提議，你明說「記住」也有卡；關掉提議之後也是 ──
  const say=async t=>{const n=await page.evaluate(()=>T.db.get("SELECT count(*) n FROM messages WHERE conversation_id='r_chen' AND sender='chen' AND kind='text'").n);await page.evaluate(x=>{T.calls.length=0;T.say=x.plain?'好呀。':'好呀。\n[[memfile text=TA 自己想記]]';return T.api('conversations/r_chen/messages',{text:x.t});},t);
    await until(()=>page.evaluate(k=>T.db.get("SELECT count(*) n FROM messages WHERE conversation_id='r_chen' AND sender='chen' AND kind='text'").n>k,n),'回覆');await page.waitForTimeout(400);return page.evaluate(()=>T.cards('r_chen'));};
  let cards=await say({t:'記住，我不吃辣',plain:true}); assert.deepEqual([cards.length,cards[0].content,cards[0].why],[1,'我不吃辣','asked']);
  await page.evaluate(()=>WarmthOS.nav('MemFile.html')); let f=await frame('MemFile.html'); await f.locator('.mf-tabs').waitFor();
  await f.locator('#mf-set').click(); await f.locator('[data-m="ask"]').click(); await until(()=>page.evaluate(()=>T.db.getSetting('memfile.ask')===false),'關掉提議'); await f.locator('#mf-sheet-x').click();
  cards=await say({t:'今天好累'}); assert.equal(cards.length,1,'關掉之後 TA 不能自己提');
  cards=await say({t:'幫我記住我搬到三樓了'}); assert.deepEqual([cards.length,cards[1].content],[2,'我搬到三樓了']);
  await page.evaluate(()=>T.api('memfile/settings',{ask:true},'PUT'));
  const ref=await page.evaluate(()=>YWMemFile.code(T.db.get("SELECT id FROM mem_file WHERE content LIKE '%花生%'").id));
  await page.evaluate(x=>{T.say='好，那我記一下。\n[[memfile text=對花生、蝦和螃蟹過敏 ref='+x+']]';T.api('conversations/r_chen/messages',{text:'原來我對螃蟹也過敏'});},ref); await until(()=>page.evaluate(()=>T.cards('r_chen').length===3),'更新卡');
  await page.evaluate(()=>{WarmthOS.nav('MemFile.html#c=chen');}); await f.evaluate(()=>{WOS.conversationIntent.send('r_chen');WOS.go('Main.dc.html');});
  const room=await frame('Main.dc.html'); await until(()=>room.locator('.xmf').last().isVisible(),'卡片',30000); const up=room.locator('.xmf').last(); await up.scrollIntoViewIfNeeded();
  assert.match(await up.innerText(),/想更新一條記憶[\s\S]*誰看得到不變/); await shot('44-card-update-phone-day'); await night(true); await shot('45-card-update-phone-night'); await night(false);
  await page.evaluate(()=>WarmthOS.nav('MemFile.html')); f=await frame('MemFile.html'); await f.locator('.mf-tabs').waitFor();
  step('你明說「記住」一定有卡，關掉提議也一樣');

  // ── 編輯到一半要關掉：先提醒，再按一次才丟 ──
  await f.locator('[data-m="new"]').click(); await f.locator('#mf-content').fill('寫到一半'); await f.locator('#mf-sheet-x').click();
  assert.match(await f.locator('#mf-leave').innerText(),/還沒存/); await shot('40-unsaved-phone-day'); await f.locator('#mf-content').fill('寫到一半，繼續寫'); assert.equal(await f.locator('#mf-leave').count(),0,'接著寫就收起提醒');
  await f.locator('#mf-sheet-x').click(); await f.locator('#mf-leave').waitFor(); await f.locator('#mf-sheet-x').click(); await until(()=>f.evaluate(()=>!document.querySelector('#mf-sheet').classList.contains('on')),'收起來');
  // 字數條：放不下的說得清楚
  await page.evaluate(async()=>{for(let i=0;i<9;i++)await T.api('memfile',{tab:'you',level:'always',content:`第 ${i+1} 件一直要記得的事，寫得很長很長，`+'把前因後果都寫進來，'.repeat(8),scope:['mei']});});
  await f.locator('[data-m="who"][data-id="mei"]').click(); await until(()=>f.locator('.mf-meter').innerText().then(t=>/放不下/.test(t)),'放不下'); 
  const m2=await f.locator('.mf-meter .wk-num').innerText(); assert.match(m2,/^\d+／560 字$/); assert.ok(await f.locator('.mf-it .mf-warn').count()>0);
  await shot('41-over-phone-day'); await night(true); await f.locator('.mf-it .mf-warn').first().scrollIntoViewIfNeeded(); await shot('42-over-phone-night'); await night(false);
  await page.setViewportSize({width:320,height:640}); await f.evaluate(()=>{document.querySelector('#mf-scroll').scrollTop=0;}); await shot('43-over-320'); await page.setViewportSize({width:390,height:844});
  step('沒存先提醒、字數條說得清楚');

  // ── 整理過去的聊天：超過一次上限可以接著後面的；連續失敗會停；刪掉的訊息不會卡住整批 ──
  const cost=await page.evaluate(()=>{const {db}=T,at=Date.now()-20*864e5;db.tx(()=>{for(let i=0;i<7000;i++)db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,'r_yu',?,'text',?,'{}',?)",'y'+String(i).padStart(5,'0'),i%2?'yu':'user','第 '+(i+1)+' 句，聊到河岸圖書館和今天的晚餐',at+i*6e4);
      db.run("UPDATE characters SET data=json_set(data,'$.memoryPrefs.longTerm',json('true')) WHERE id='yu'");}); return fetch('/api/conversations/r_yu/memo-range?from=0&to='+Date.now()+'&skip=1').then(async r=>{const t=performance.now();const j=await r.json();const a=performance.now();const b=await fetch('/api/conversations/r_yu/memo-range?from=0&to='+Date.now()+'&skip=1').then(x=>x.json());return {ms:performance.now()-a,n:b.items.length,count:b.count,over:b.over,t};});});
  console.log('  7000 則要算',Math.round(cost.ms),'ms'); assert.deepEqual([cost.n,cost.count,cost.over],[1200,6000,true]);
  await page.evaluate(()=>{T.sums=0;T.quota=[];T.sum=async i=>{T.sums++;T.quota.push(i.messages[0].content);throw Object.assign(Error('API 錯誤 429: {"error":{"code":"insufficient_quota","message":"You exceeded your current quota sk-abcdefghijklmnop1234567890"}}'),{status:429});};});
  // The normal chat extractor also calls stream with mock.kind=extract.
  // Run a separate conversation while the manual quota fixture is armed.
  const background=await page.evaluate(async()=>{
    const n=T.calls.length;
    await mfT.extract(T.app,'r_mei','mei',mfT.ta(T.db,'r_mei',Date.now(),8));
    return T.calls.slice(n).filter(c=>c.text.includes('河岸圖書館')&&c.purpose==='task').length;
  });
  assert.equal(background,1,'另一個聊天室確實有一次背景擷取');
  assert.equal(await page.evaluate(()=>T.sums),0,'另一個聊天室的背景擷取不算手動整理');
  await page.evaluate(()=>WarmthOS.nav('MemFile.html#sum&c=yu')); f=await frame('MemFile.html'); await f.locator('[data-m="span"][data-v="all"]').click(); await f.locator('[data-m="start"]').waitFor();
  assert.match(await f.locator('.mf-cost').innerText(),/會用 20 次模型[\s\S]*後面還有 4800 則以上/); await shot('50-sum-many-phone-day');
  await f.locator('[data-m="start"]').click(); await f.locator('.mf-note').waitFor();
  assert.equal(await page.evaluate(()=>T.sums),2,'連續兩批失敗就停');
  const quota=await page.evaluate(()=>T.quota);
  assert.deepEqual(quota.map(s=>Array.from(s.matchAll(/第 (\d+) 句/g),m=>Number(m[1]))),
    [0,60].map(n=>Array.from({length:60},(_,i)=>n+i+1)),'只嘗試前兩批各 60 則，不重送也不跳批');
  const err=await f.locator('.mf-bs').innerText(); assert.match(err,/額度用完/); assert.ok(!/sk-abc/.test(err),'金鑰不出現在畫面'); await shot('51-sum-quota-phone-day');
  // 刪掉第一批裡的幾則、整批第二批，再接著做：都不會卡住
  await page.evaluate(()=>{T.db.run("UPDATE messages SET deleted_at=1 WHERE id IN ('y00000','y00001') OR id BETWEEN 'y00060' AND 'y00119'"); T.sums=0;T.sent=[];T.sum=async i=>{T.sums++;T.sent.push(JSON.stringify(i));return '{"memories":[]}';};});
  await f.locator('[data-m="go"]').click(); await f.locator('[data-m="next"]').waitFor({timeout:40000}); assert.equal(await page.evaluate(()=>T.sums),19);
  assert.match(await f.locator('.mf-bs li').nth(1).innerText(),/刪掉/); await shot('52-sum-next-phone-day');
  await page.evaluate(()=>{const now=T.sum;T.sum=async i=>{const r=await now(i);await new Promise(ok=>setTimeout(ok,250));return r;};});
  await f.locator('[data-m="next"]').click(); await f.locator('[data-m="start"]').waitFor(); assert.equal(await f.locator('[data-v="next"]').getAttribute('aria-checked'),'true');
  await f.locator('[data-m="start"]').click(); await until(()=>page.evaluate(()=>T.sent.length>19),'後面的'); assert.match(await page.evaluate(()=>T.sent[19]),/第 1201 句/,'從上次最後一則之後開始，不從頭來');
  const stop=await f.evaluate(()=>{window.__stop=document.querySelector('[data-m="stop"]');return !!window.__stop;}), k=await page.evaluate(()=>T.sent.length); await until(()=>page.evaluate(n=>T.sent.length>n+1,k),'又過了兩批');
  assert.ok(stop&&await f.evaluate(()=>window.__stop.isConnected),'整理中「停在這裡」不會被換掉'); await f.locator('[data-m="stop"]').click(); await f.locator('[data-m="go"]').waitFor(); await shot('53-sum-stopped-phone-day');
  step('整理：七千則分次做、額度用完就停、刪掉的訊息不卡');

  await page.setViewportSize({width:1024,height:1180}); await shot('54-sum-ipad');
  await page.setViewportSize({width:390,height:844}); await page.evaluate(()=>WarmthOS.nav('Main.dc.html')); 
  assert.deepEqual(errors,[]); console.log('ok memfile edge e2e');
}catch(e){ if(shots)await page.screenshot({path:shots+'/zz-fail.png'}).catch(()=>{}); console.error('頁面錯誤',errors); throw e; }
finally{await browser.close();srv.close();void context;}
