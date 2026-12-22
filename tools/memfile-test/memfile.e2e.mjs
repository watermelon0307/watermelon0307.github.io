// 記憶檔案、確認卡、整理過去的聊天：在真的外殼、真的 SQLite、真的畫面走一遍。
// 模型是測試裡的假模型（只在這個瀏覽器分頁裡），不連外。MEMFILE_SHOTS=資料夾 會留截圖。
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';
const shots=process.env.MEMFILE_SHOTS; if(shots)mkdirSync(shots,{recursive:true});
const {browser,context,page,base,srv}=await localBrowser({width:390,height:844});
const errors=[]; page.on('pageerror',e=>errors.push(e.message));
const shot=async(name)=>{ if(!shots)return; await page.waitForTimeout(450); await page.evaluate(()=>{for(const e of document.elementsFromPoint(110,52)){const c=getComputedStyle(e);if(c.position==='fixed'&&e.offsetHeight<130&&/現在/.test(e.textContent)){e.style.visibility='hidden';e.querySelectorAll('*').forEach(x=>x.style.visibility='hidden');}}}); await page.screenshot({path:`${shots}/${name}.png`}); };
const step=t=>console.log('ok '+t);
async function until(fn,what,ms=20000){const t=Date.now();let v;while(Date.now()-t<ms){try{v=await fn();}catch{v=null;}if(v)return v;await new Promise(r=>setTimeout(r,120));}throw Error('等不到：'+what);}
const frame=name=>until(()=>page.frames().filter(f=>f.url().includes('/os/'+name)).at(-1),name);
const night=on=>page.evaluate(v=>{localStorage.setItem('warmth.tone',v?'night':'day');for(const f of [window,...document.querySelectorAll('iframe')].map(x=>x.contentWindow||x))try{f.document.documentElement.classList.toggle('wk-night',v);}catch{}},on);
try{
  await page.route('**/index.app.js*',async route=>{
    const r=await route.fetch();
    await route.fulfill({response:r,body:await r.text()+'\n;window.mfT={DAA,ru,OJ,ywListenLogDo,_GA,DB:dCA};'});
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
      if(input.mock?.kind==='extract'&&T.sum)return T.sum(input);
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

  // ── 頁面：新增（預設誰都看不到）、代稱提醒、選角色、紀錄復原 ──
  await page.evaluate(()=>WarmthOS.nav('MemFile.html'));
  let f=await frame('MemFile.html'); await f.locator('.mf-tabs').waitFor();
  await shot('01-empty-phone-day');
  await f.locator('[data-m="new"]').click(); await f.locator('#mf-content').fill('養了一隻柴犬，很怕打雷');
  await f.locator('#mf-name').fill('小狗'); await f.locator('#mf-alias').fill('豆豆'); await f.locator('#mf-alias').press('Enter');
  await f.locator('#mf-alias').fill('狗'); await f.locator('#mf-alias').press('Enter');
  assert.match(await f.locator('#mf-als').innerText(),/太容易誤會/);
  assert.equal(await f.locator('#mf-roles [aria-checked="true"]').count(),0,'預設不勾任何角色');
  await f.locator('#mf-roles [data-id="mei"]').click();
  await shot('02-editor-phone-day');
  await f.locator('[data-m="save"]').click(); await f.locator('.mf-it').first().waitFor();
  const dog=await page.evaluate(()=>T.api('memfile').then(r=>r.entries[0]));
  assert.deepEqual([dog.name,dog.scope,dog.level],['小狗',['mei'],'topic']);
  for(const e of [['you','always','','對花生和蝦過敏',['mei','chen']],['you','always','','平日晚上十一點後才有空，早上叫不醒',['mei']],['you','asked','前公司','以前在一間小出版社做了三年編輯，去年離開',['mei']],['you','topic','妹妹','在讀護理系，下個月實習',[]],['mind','topic','面試','下週三要面試書店的企劃',['mei','chen']],['past','asked','老家','小時候住在港邊，外婆開雜貨店',['mei']]])
    assert.equal(await page.evaluate(([tab,level,name,content,scope])=>T.api('memfile',{tab,level,name,content,scope}).then(r=>r.ok),e),true);
  await until(async()=>await f.locator('.mf-it').count()===5,'事件更新清單');
  await f.locator('[data-m="who"][data-id="mei"]').click(); await f.locator('.mf-meter').waitFor();
  assert.equal(await f.locator('.mf-it').count(),4);
  await shot('03-file-phone-day'); await night(true); await shot('04-file-phone-night');
  await f.locator('.mf-it',{hasText:'柴犬'}).click(); await shot('05-editor-phone-night'); await night(false);
  await f.locator('#mf-content').fill('養了一隻柴犬，怕打雷，愛吃地瓜'); await f.locator('[data-m="save"]').click();
  await f.locator('.mf-it',{hasText:'地瓜'}).click(); await f.locator('[data-m="log"]').click(); await f.locator('.mf-log li').nth(1).waitFor();
  await shot('06-log-phone-day'); await f.locator('[data-m="undo"]').click(); await f.locator('.mf-it',{hasText:'很怕打雷'}).waitFor();
  await f.locator('.mf-it',{hasText:'柴犬'}).click(); await f.locator('[data-m="del"]').click();
  await f.locator('[data-m="bin"]').click(); await f.locator('[data-m="back1"]').first().click(); await f.locator('.mf-it',{hasText:'柴犬'}).waitFor();
  await f.locator('#mf-set').click(); await shot('07-settings-phone-day'); await f.locator('[data-m="budget"][data-v="400"]').click();
  await until(()=>page.evaluate(()=>T.db.getSetting('memfile.budget')===400),'字數存好'); await f.locator('[data-m="budget"][data-v="800"]').click(); await f.locator('#mf-sheet-x').click();
  // 觸控範圍、窄螢幕不左右捲
  for(const w of [320,430]){await page.setViewportSize({width:w,height:800});await page.waitForTimeout(250);
    assert.ok(await f.evaluate(()=>document.querySelector('#mf-scroll').scrollWidth<=document.querySelector('#mf-scroll').clientWidth+1),w+' 寬不能左右捲');
    const small=await f.evaluate(()=>[...document.querySelectorAll('#mf button:not(.wk-round,.wk-switch)')].filter(b=>b.offsetParent&&b.getBoundingClientRect().height<39.5).map(b=>b.outerHTML.slice(0,90)));
    assert.deepEqual(small,[],'按鈕至少 40px');}
  await page.setViewportSize({width:390,height:844}); step('記憶檔案頁：新增、代稱、級別、角色、紀錄、復原、設定');

  // ── 聊天：帶入、提議、三個按鈕 ──
  const send=(room,text)=>page.evaluate(([r,t])=>T.api('conversations/'+r+'/messages',{text:t}),[room,text]);
  const settle=(room,n)=>until(()=>page.evaluate(([r,k])=>T.db.get("SELECT count(*) n FROM messages WHERE conversation_id=? AND sender<>'user' AND kind='text' AND deleted_at IS NULL",r).n>=k,[room,n]),'TA 回覆');
  await f.evaluate(()=>{WOS.conversationIntent.send('r_mei');WOS.go('Main.dc.html');});
  const base0=65; await page.evaluate(()=>{T.calls.length=0;T.say='那豆豆還好嗎？\n[[memfile tab=mind name=打雷 text=這幾天打雷，豆豆睡不好]]';});
  await send('r_mei','昨晚打雷，豆豆嚇壞了'); await settle('r_mei',base0+1);
  const sent=await page.evaluate(()=>T.calls.map(c=>c.text).join('\n'));
  assert.match(sent,/這次說的「豆豆」就是小狗/); assert.match(sent,/對花生和蝦過敏/); assert.ok(!/小出版社/.test(sent),'問到才帶的沒帶');
  const cards=await until(()=>page.evaluate(()=>T.cards('r_mei').length&&T.cards('r_mei')),'確認卡');
  assert.equal(cards[0].st,'open'); const before=await page.evaluate(()=>T.n());
  assert.ok(!(await page.evaluate(()=>T.db.all("SELECT content FROM messages WHERE conversation_id='r_mei' AND kind='text'").some(r=>r.content.includes('[[')))),'標記不出現在訊息裡');
  const m=await frame('Main.dc.html');
  await until(()=>m.locator('.xmf').last().isVisible(),'聊天室裡的卡',30000);
  const c=m.locator('.xmf').last(); await c.scrollIntoViewIfNeeded(); await shot('10-card-phone-day'); await night(true); await shot('11-card-phone-night'); await night(false);
  assert.equal(await page.evaluate(()=>T.n()),before,'沒按之前沒有寫');
  assert.deepEqual(await c.locator('.xmf-act button').allInnerTexts(),['記下來','改一下','不要']);
  for(const h of await c.locator('.xmf-act button').evaluateAll(l=>l.map(b=>b.getBoundingClientRect().height)))assert.ok(h>=40);
  await c.locator('[data-xmf="edit"]').click(); const ed=m.locator('.xm-sheet'); await ed.waitFor(); await shot('12-card-edit-phone-day');
  await ed.locator('[data-in="content"]').fill('打雷的晚上豆豆會睡不好'); await ed.locator('[data-xm="ok"]').click();
  await m.locator('.xmf-saved').waitFor(); await shot('13-card-saved-phone-day');
  assert.equal(await page.evaluate(()=>T.n()),before+1);
  const id=cards[0].id, twice=await page.evaluate(i=>Promise.all([T.api('memfile/card/'+i,{act:'save'}),T.api('memfile/card/'+i,{act:'save'})]),id);
  assert.ok(twice.every(x=>x.again)); assert.equal(await page.evaluate(()=>T.n()),before+1,'重按不重複寫');
  await page.evaluate(()=>{T.say='好呀。\n[[memfile text=喜歡下雨天]]';}); await send('r_mei','今天下雨'); await until(()=>page.evaluate(()=>T.cards('r_mei').length===2),'第二張卡');
  await m.locator('.xmf-open [data-xmf="no"]').last().click(); await m.locator('.xmf-no').waitFor(); assert.equal(await page.evaluate(()=>T.n()),before+1);
  step('聊天：帶入檔案與代稱、確認卡、改一下、不要、重按不重複');

  // ── 只看不記／完全隔離／小說 ──
  await page.evaluate(()=>{T.say='好，我知道了。\n[[memfile text=TA 自己想記]]';});
  const flags=s=>page.evaluate(x=>T.api('conversations/r_chen/settings',x,'POST').catch(()=>null).then(()=>T.db.run("UPDATE conversations SET settings=? WHERE id='r_chen'",JSON.stringify({burst:'off',...x}))),s);
  let said=0; const turn=async t=>{await page.evaluate(()=>{T.calls.length=0;});await send('r_chen',t);await settle('r_chen',++said);await page.waitForTimeout(500);return page.evaluate(()=>({n:T.n(),cards:T.cards('r_chen'),text:T.calls.map(c=>c.text).join('\n')}));};
  const n0=await page.evaluate(()=>T.n());
  await flags({quiet:true}); let r=await turn('今天好累'); assert.equal(r.cards.length,0); assert.match(r.text,/對花生和蝦過敏/);
  r=await turn('記住，我下個月要搬家'); assert.equal(r.cards.length,1); assert.equal(r.cards[0].content,'我下個月要搬家'); assert.equal(r.n,n0,'只看不記：沒按就沒寫');
  await page.evaluate(i=>T.api('memfile/card/'+i,{act:'save'}),r.cards[0].id); assert.equal(await page.evaluate(()=>T.n()),n0+1);
  await flags({quiet:true,noRecall:true}); r=await turn('記住這件事，我換了電話'); assert.ok(!/對花生和蝦過敏/.test(r.text),'完全隔離不帶檔案'); assert.equal(r.cards.length,2);
  await flags({mode:'novel'}); r=await turn('記住，我是公主'); assert.equal(r.cards.length,2,'小說不出卡'); assert.ok(!/對花生和蝦過敏/.test(r.text)); assert.equal(r.n,n0+1);
  step('只看不記、完全隔離、小說模式');

  // ── 通話：帶檔案；不寫記憶的聊天裡說「記住」，掛斷後出一張卡，還沒按就沒寫；一起聽也不寫 ──
  await flags({quiet:true});
  const call=await page.evaluate(async()=>{
    const {app,db}=T,mem=()=>db.get("SELECT count(*) n FROM memories WHERE character_id='chen'").n,now=Date.now(),m0=mem(),n0=T.n(),c0=T.cards('r_chen').length;
    const c={id:'call_t1',characterId:'chen',kind:'user',status:'active',createdAt:now,startedAt:now-60000,transcript:[{who:'user',text:'我換到出版社上班了'},{who:'char',text:'恭喜你'},{who:'user',text:'幫我記住這件事'}]};
    mfT.ru(app,c); T.calls.length=0; T.say='恭喜。'; await mfT.OJ(app,c,'我對什麼過敏',{}); const prompt=T.calls.map(x=>x.text).join('');
    mfT.ru(app,{...c,status:'active'}); await mfT.DAA(app,c.id);
    const cards=T.cards('r_chen'); mfT.ywListenLogDo(app,{id:'chen',name:'陳朔'},{songs:['河岸'],minutes:3,chat:[]});
    return {prompt:prompt.length,file:prompt.includes('對花生和蝦過敏'),added:cards.length-c0,last:cards.at(-1),mem:mem()-m0,n:T.n()-n0};});
  assert.ok(call.prompt>0&&call.file,'通話帶著檔案'); assert.deepEqual([call.added,call.last.content,call.last.why,call.last.st,call.mem,call.n],[1,'我換到出版社上班了','call','open',0,0]);
  step('通話與一起聽：帶檔案、不偷寫、掛斷後才問');

  // ── 整理過去的聊天 ──
  await page.evaluate(()=>{let k=0;T.sums=0;T.sum=async()=>{T.sums++;k++;if(k===2)return new Promise((ok,no)=>setTimeout(()=>no(Error('連線中斷')),200));if(k===3)return '{"memories":[]}';await new Promise(r=>setTimeout(r,500));return JSON.stringify({memories:[{content:'常去河岸圖書館看書',kind:'preference',importance:3},{content:'第一次聊到河岸圖書館那天',kind:'event',importance:2}]});};});
  await page.evaluate(()=>WarmthOS.nav('MemFile.html#sum&c=mei')); f=await frame('MemFile.html');
  await f.locator('.mf-cost').waitFor(); await f.locator('[data-m="span"][data-v="all"]').click(); await f.locator('[data-m="start"]').waitFor();
  assert.match(await f.locator('.mf-cost').innerText(),/會用 3 次模型/); await shot('20-sum-phone-day'); await night(true); await shot('21-sum-phone-night'); await night(false);
  assert.equal(await page.evaluate(()=>T.sums),0,'先說次數，還沒用模型');
  await f.locator('[data-m="start"]').click(); await f.locator('[data-m="stop"]').waitFor(); await shot('22-sum-running-phone-day');
  await f.locator('[data-m="saveall"]').waitFor(); assert.equal(await page.evaluate(()=>T.sums),3);
  assert.match(await f.locator('.mf-bs').innerText(),/連線中斷/); await shot('23-sum-drafts-phone-day');
  const mems=()=>page.evaluate(()=>T.db.get("SELECT count(*) n FROM memories WHERE character_id='mei' AND source='user'").n);
  const mem0=await mems(); assert.equal(mem0,0,'沒按之前沒有存');
  // 關掉重開：草稿還在，存的時候不再用模型
  await page.waitForTimeout(600); await open(); await hook(); await page.evaluate(()=>{T.sums=0;T.sum=async()=>{T.sums++;return '{"memories":[{"content":"第二批的草稿","kind":"event","importance":3}]}';};});
  await page.evaluate(()=>WarmthOS.nav('MemFile.html#sum&c=mei')); f=await frame('MemFile.html'); await f.locator('[data-m="saveall"]').waitFor();
  await f.locator('.mf-drafts li').nth(0).locator('textarea').fill('週末常去河岸圖書館'); await f.locator('.mf-drafts li').nth(1).locator('[data-v="file"]').click();
  const n1=await page.evaluate(()=>T.n()); await f.locator('[data-m="saveall"]').click(); await f.locator('.mf-kept li').nth(1).waitFor();
  assert.deepEqual([await mems(),await page.evaluate(()=>T.n()),await page.evaluate(()=>T.sums)],[1,n1+1,0]);
  assert.equal(await page.evaluate(()=>T.db.get("SELECT content FROM memories WHERE character_id='mei' AND source='user'").content),'週末常去河岸圖書館');
  await f.locator('[data-m="go"]').click(); await f.locator('.mf-drafts').waitFor(); assert.equal(await page.evaluate(()=>T.sums),1,'只補沒做完的那一批');
  await f.locator('.mf-ck').click(); await f.locator('[data-m="saveall"]').click(); await f.locator('[data-m="finish"]').waitFor(); assert.equal(await mems(),1); await shot('24-sum-done-phone-day');
  await f.locator('[data-m="finish"]').click(); await f.locator('[data-m="span"][data-v="all"]').click(); await until(async()=>/跳過整理過的 60 則/.test(await f.locator('.mf-cost').innerText()),'跳過整理過的');
  step('整理過去的聊天：先說次數、分批、失敗照說、關掉再續、改過挑過才存');

  // ── 平板 ──
  await page.setViewportSize({width:1024,height:1180}); await page.evaluate(()=>WarmthOS.nav('MemFile.html#c=mei')); f=await frame('MemFile.html'); await f.locator('.mf-it').first().waitFor(); await shot('30-file-ipad');
  await f.locator('.mf-it').first().click(); await shot('31-editor-ipad');
  // ── 舊存檔遷移、備份還原、刪除角色、清除帳號資料 ──
  const life=await page.evaluate(async()=>{
    const {app,db}=T,out={},rows=()=>db.get('SELECT count(*) n FROM mem_file').n,has=()=>db.get("SELECT count(*) n FROM sqlite_master WHERE name IN ('mem_file','mem_file_log')").n;
    const n=rows(); db.migrate(); out.again=rows()===n;
    const dump=await fetch('/api/export').then(r=>r.json()); out.dump=JSON.stringify(dump).includes('對花生和蝦過敏');
    const del=await fetch('/api/characters/chen',{method:'DELETE'}); out.del=del.ok&&db.get("SELECT count(*) n FROM mem_file WHERE instr(scope,'\"chen\"')").n===0&&rows()===n;
    db.run('DROP TABLE mem_file_log'); db.run('DROP TABLE mem_file'); out.rolled=(await T.api('memfile')).status; db.migrate(); out.back=has()===2&&(await T.api('memfile')).entries.length===0;
    await T.api('memfile',{content:'清除前的一條'}); await fetch('/api/data?confirm='+encodeURIComponent('清除'),{method:'DELETE'}); out.cleared=rows()===0; return out;});
  assert.deepEqual(life,{again:true,dump:true,del:true,rolled:503,back:true,cleared:true}); step('遷移、回滾、匯出、刪除角色、清除資料');
  assert.deepEqual(errors,[]);
  console.log('ok memfile e2e');
}catch(e){ if(shots)await page.screenshot({path:shots+'/zz-fail.png'}).catch(()=>{}); console.error('頁面錯誤',errors,await page.evaluate(()=>window.T&&{calls:T.calls.map(c=>[c.purpose,c.text.length]),last:T.db.all('SELECT id,conversation_id c,sender,kind,content,substr(meta,1,160) meta FROM messages ORDER BY created_at DESC LIMIT 6')}).catch(()=>'')); throw e; }
finally{await browser.close();srv.close();void context;}
