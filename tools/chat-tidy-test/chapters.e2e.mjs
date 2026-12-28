// 封一章：在真的外殼、真的 SQLite、真的聊天室走一遍。模型是測試裡的假模型（只在這個分頁裡），不連外。
// 用法：node tools/chat-tidy-test/chapters.e2e.mjs；CHAPTER_SHOTS=資料夾 會留截圖，CHAT_STYLE=排版代號 換一種聊天排版，CHAPTER_SIZE=1180x820 換大小。
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';
const shots=process.env.CHAPTER_SHOTS; if(shots)mkdirSync(shots,{recursive:true});
const [vw,vh]=(process.env.CHAPTER_SIZE||'390x844').split('x').map(Number);
const {browser,page,base,srv}=await localBrowser({width:vw,height:vh},[],shots?{mobileTouch:true}:{});
const errors=[]; page.on('pageerror',e=>errors.push(e.message));
const wait=ms=>new Promise(r=>setTimeout(r,ms));
let shotN=0;
const shot=async name=>{ shotN++; if(!shots)return; await wait(480); await page.screenshot({path:`${shots}/${String(shotN).padStart(2,'0')}-${name}.png`}); };
const step=t=>console.log('ok '+t);
async function until(fn,what,ms=20000){const t=Date.now();let v;while(Date.now()-t<ms){try{v=await fn();}catch{v=null;}if(v)return v;await wait(100);}throw Error('等不到：'+what);}
const frame=name=>until(()=>page.frames().filter(f=>f.url().includes('/os/'+name)).at(-1),name);
const night=on=>page.evaluate(v=>{localStorage.setItem('warmth.tone',v?'night':'day');for(const f of [window,...document.querySelectorAll('iframe')].map(x=>x.contentWindow||x))try{f.document.documentElement.classList.toggle('wk-night',v);}catch{}},on);
try{
  await page.addInitScript(([origin,style])=>{
    if(top!==window||location.origin!==origin)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'chapter_test',login:'tester',nick:'測試'}),...(style?{'warmth.chat.look.style':style}:{})}))if(localStorage.getItem(k)===null)localStorage.setItem(k,v);
  },[new URL(base).origin,process.env.CHAT_STYLE||'']);
  const open=async()=>{await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp&&window.YWChapters&&window.WarmthOS?.homeReady,null,{timeout:60000});};
  const hook=()=>page.evaluate(()=>{
    const app=YWVecMemApp; window.T={app,db:app.db,chat:[],draft:[],say:'嗯，我在。',sum:null,
      async api(p,body,method){const r=await fetch('/api/'+p,{method:method||(body?'POST':'GET'),headers:{'Content-Type':'application/json'},body:body&&JSON.stringify(body)});return {status:r.status,...await r.json()};},
      conv:id=>JSON.parse(app.db.get('SELECT settings FROM conversations WHERE id=?',id).settings),
      chapters:id=>YWChapters.live(app,id).map(c=>[c.no,c.title,c.summary,c.n,c.ai,c.give]),
      recall:id=>app.db.all(`SELECT id FROM memories WHERE character_id=? AND retracted_at IS NULL ${app.db.memorySourceFilter} ORDER BY id`,id).map(r=>r.id)};
    app.llm.get=()=>({name:'recording',stream:async(input,cb)=>{
      const text=JSON.stringify(input);
      if(/收成一章|前情提要的提要|寫一份提要|章名/.test(input.system||'')&&input.purpose==='task'){T.draft.push(text);if(T.sum)return T.sum(input,T.draft.length);return '{"title":"初雪的站台","summary":"阿宇和小雪在站台避雪時認識。小雪借出圍巾，阿宇答應下次還。"}';}
      if(input.purpose&&input.purpose!=='chat'&&input.purpose!=='reply')return '{}';
      T.chat.push(text); cb?.(T.say); return T.say;}});
  });
  await open(); await hook();
  await page.evaluate(()=>{
    const {db}=T, at=Date.now()-20*864e5; db.setSetting('yw:initMode','none'); db.setSetting('angel:sim',false); db.setSetting('yw:voiceMessages',false); db.setSetting('demo:hidden',true);
    db.tx(()=>{for(const [id,name] of [['snow','小雪'],['ann','安安']]){
      db.run('INSERT INTO characters(id,name,data,created_at,updated_at) VALUES(?,?,?,?,?)',id,name,JSON.stringify({proactiveOff:true}),at,at);
      db.run("INSERT INTO conversations(id,type,members,settings,created_at,last_message_at) VALUES(?,'direct',?,?,?,?)",'r_'+id,JSON.stringify([id]),JSON.stringify({burst:'off'}),at,at);}
      const line=['站台好冷，你也在等車嗎','嗯，末班車誤點了。你沒帶圍巾？','出門太急忘了','拿去，我這條比較厚','那我下次還你','好，我記著了','今天的雪停了','外面很亮，要不要出去走走','去河堤吧','等我換鞋','晚上吃什麼','咖哩，多放一點馬鈴薯'];
      line.forEach((t,k)=>db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,'r_snow',?,'text',?,'{}',?)",'m_'+String(k+1).padStart(2,'0'),k%2?'snow':'user',t,at+k*9e6));
      for(const [k,t,m] of [['a','阿宇怕冷','m_03'],['b','喜歡咖哩裡有馬鈴薯','m_12'],['c','生日在冬天',null]])db.run("INSERT INTO memories(id,character_id,kind,content,importance,source,source_message_id,created_at) VALUES(?,'snow','fact',?,3,'chat',?,?)",k,t,m,at);});
  });
  // 舊對話重開時，背景整理和回憶冊都可能補出「初遇」。先透過正式入口補齊，
  // 之後逐一核對這張卡和三筆記憶，避免結果取決於整理工作的完成時間。
  const album=()=>page.evaluate(()=>T.api('characters/snow/album'));
  const initial=await album();
  assert.equal(initial.status,200);
  assert.equal(initial.cards.length,1);
  const firstMeet=initial.cards[0];
  assert.equal(firstMeet.kind,'milestone');
  assert.equal(firstMeet.card.title,'初遇');
  assert.equal(firstMeet.card.sourceMessageId,'m_01');
  const remembered=['a','b','c',firstMeet.id].sort();
  assert.deepEqual(await page.evaluate(()=>T.recall('snow')),remembered);
  await page.evaluate(()=>WarmthOS.nav('Home.dc.html')); let m=await frame('Home.dc.html').catch(()=>null);
  const enter=async()=>{
    // A preloaded iframe may be last on a tablet, and WebKit can expose
    // Home's URL before bridge.js has run. Check the home frame's
    // readiness without sending the conversation intent more than once.
    const h=await until(async()=>{
      const current=page.frames().filter(f=>f.url().includes('/os/Home.dc.html')).at(-1);
      if (current && await current.evaluate(()=>typeof window.WOS?.conversationIntent?.send==='function' &&
          typeof window.WOS?.go==='function')) return current;
    },'聊天室導覽就緒');
    await h.evaluate(()=>{WOS.conversationIntent.send('r_snow');WOS.go('Main.dc.html');}); let seen;
    await until(async()=>{m=page.frames().filter(f=>f.url().includes('/os/Main.dc.html')).at(-1);seen=await m.evaluate(()=>{const I=WOS.instance();return {view:I.state.view,who:I.state.who,n:(I.state.threads[I.state.who]||[]).length,menu:!!I.__xmApi,chap:!!I.__chapters};});return seen.view==='chat'&&seen.n>=12&&seen.menu&&seen.chap;},'聊天室打開',40000).catch(e=>{throw Error(e.message+' '+JSON.stringify(seen));});
    await m.evaluate(()=>{const I=WOS.instance(),f=I.flash;window.__fl=[];I.flash=function(t){window.__fl.push(String(t));return f.apply(this,arguments);};});};
  await enter();
  const press=async sid=>{await until(()=>m.evaluate(s=>{const I=WOS.instance(),x=(I.state.threads[I.state.who]||[]).find(y=>y.sid===s),e=x&&document.querySelector(':is(.xp-bub,.xp-voice,.xp-pic)[data-xmid="'+x.id+'"]');if(!e)return false;e.scrollIntoView({block:'center'});const r=e.getBoundingClientRect();e.dispatchEvent(new MouseEvent('contextmenu',{bubbles:true,cancelable:true,clientX:r.left+5,clientY:r.top+5}));return true;},sid),'泡泡 '+sid);
    await m.locator('.xm-sheet.in .xm-acts').waitFor(); await wait(420);};
  const act=label=>m.locator('.xm-sheet.in .xm-act',{hasText:label}).first().click();
  let sheet=m.locator('.xm-sheet.in .xm-card'); const on=k=>sheet.locator(`[data-xm="${k}"]`).first();
  const text=()=>sheet.innerText(), lines=()=>m.evaluate(()=>[...document.querySelectorAll('.xz-seal')].filter(e=>e.offsetParent).map(e=>e.innerText.replace(/\s+/g,' ').trim()));
  // 抽屜滑進來的動畫停了才算打開：動畫頭兩格位置一樣，太早按會按在還沒到位的地方（按空，什麼都不會發生）
  const head=t=>until(async()=>(await text()).startsWith(t)&&await m.evaluate(()=>!document.querySelector('.xm-sheet.in .xm-card').getAnimations().length),'抽屜「'+t+'」');
  const flashed=t=>until(()=>m.evaluate(x=>window.__fl.some(y=>y.includes(x)),t),'提示「'+t+'」');
  const val=k=>sheet.locator(`[data-in="${k}"]`).inputValue();
  const ask=async t=>{const n=await page.evaluate(()=>T.chat.length); await page.evaluate(x=>T.api('conversations/r_snow/messages',{text:x}),t); await until(()=>page.evaluate(k=>T.chat.length>k,n),'TA 回覆'); await wait(500); return page.evaluate(()=>T.chat.at(-1));};
  const fits=async what=>{const r=await m.evaluate(()=>{const c=document.querySelector('.xm-sheet.in .xm-card'),w=c.getBoundingClientRect();return {over:c.scrollWidth-c.clientWidth,out:[...c.querySelectorAll('*')].filter(e=>e.offsetParent&&e.getBoundingClientRect().right>w.right+1).map(e=>e.className).slice(0,4),small:[...c.querySelectorAll('button')].filter(b=>b.offsetParent&&b.offsetHeight<40).map(b=>b.innerText.slice(0,14)+b.offsetHeight)};});
    assert.ok(r.over<=1&&!r.out.length,what+' 不能左右溢出 '+JSON.stringify(r)); assert.deepEqual(r.small,[],what+' 的按鈕至少 40px');};

  // ── 第一章：長按 → 封成一章 → AI 草稿 → 改 → 封 ──
  await press('m_06'); await act('封檔到這裡'); await head('封到這裡');
  assert.match(await text(),/這一則和它以上，一共 6 則，小雪 之後不會再讀到原文/); assert.equal(await on('mem').getAttribute('aria-checked'),'true'); await fits('選擇'); await shot('choose');
  assert.equal(await page.evaluate(()=>T.draft.length),0,'還沒選就不能用 AI');
  let hold; await page.evaluate(()=>{T.sum=()=>new Promise(r=>{T.go=()=>r('{"title":"初雪的站台","summary":"阿宇和小雪在站台避雪時認識。小雪借出圍巾，阿宇答應下次還。"}');});});
  await on('ok').click(); await head('第 1 章'); await until(()=>sheet.locator('.xzc-run').isVisible(),'整理中'); assert.match(await text(),/正在整理這 6 則/); assert.equal(await on('ok').isDisabled(),true); await shot('drafting');
  await page.evaluate(()=>{T.go();T.sum=null;}); await until(async()=>await val('s'),'草稿'); assert.equal(await val('t'),'初雪的站台'); assert.match(await text(),/AI 整理/); await fits('寫提要'); await shot('draft');
  assert.deepEqual(await page.evaluate(()=>[T.chapters('r_snow').length,T.conv('r_snow').sealAt]),[0,undefined],'沒按之前什麼都沒動');
  const first=await page.evaluate(()=>T.draft[0]); assert.match(first,/站台好冷/); assert.doesNotMatch(first,/今天的雪停了/);
  await sheet.locator('[data-in="s"]').fill('阿宇和小雪在站台避雪時認識。小雪借出圍巾，阿宇答應下次還，到現在還沒還。'); assert.match(await text(),/AI 整理，你改過/);
  await on('ok').click(); await flashed('封好第 1 章：6 則，小雪 會帶著提要'); await until(async()=>(await lines()).length===1,'線出現');
  assert.deepEqual(await lines(),['第 1 章 · 初雪的站台 6 則 · 小雪 帶著提要']); await wait(700); await shot('line');
  assert.deepEqual(await page.evaluate(()=>T.chapters('r_snow').map(c=>[c[0],c[1],c[3],c[4],c[5]])),[[1,'初雪的站台',6,2,true]]);
  let sent=await ask('你還記得圍巾嗎'); assert.match(sent,/前情提要/); assert.match(sent,/到現在還沒還/); assert.doesNotMatch(sent,/末班車誤點/); assert.match(sent,/今天的雪停了/); assert.deepEqual(await page.evaluate(()=>T.recall('snow')),remembered);
  step('第一章：AI 草稿、改過再封、線、之後 TA 帶著提要而不是原文');

  // ── 第二章：從 ＋ 面板進來；AI 失敗照實說，自己寫；寫到一半關掉再開接著寫 ──
  const tile=n=>m.evaluate(x=>{const t=(WOS.instance().renderVals().tools||[]).find(y=>y&&y.n===x);t&&t.run();return !!t;},n);
  await page.evaluate(()=>{T.sum=()=>{throw Error('quota exceeded');};});
  assert.ok(await tile('封一章')); await head('章節'); assert.match(await text(),/第 1 章 · 初雪的站台/); await fits('清單'); await shot('list-1');
  await on('new').click(); await head('第 2 章'); await until(()=>sheet.locator('.xzc-bad').isVisible(),'失敗原因'); assert.match(await text(),/沒有整理成功：/); await shot('draft-failed');
  await on('ok').click(); assert.match(await text(),/提要還是空的/);
  await sheet.locator('[data-in="t"]').fill('河堤'); await sheet.locator('[data-in="s"]').fill('雪停以後一起走河堤。'); await sheet.locator('[data-xm="close"]').click(); await until(async()=>!await m.locator('.xm-sheet').count(),'關掉');
  await tile('封一章'); await head('章節'); await on('new').click(); await head('第 2 章'); assert.deepEqual([await val('t'),await val('s')],['河堤','雪停以後一起走河堤。']); assert.match(await text(),/接著上次寫到一半的/);
  await sheet.locator('[data-in="s"]').fill('雪停以後一起走河堤，晚上煮了咖哩。約好週末去看海。'); assert.doesNotMatch(await text(),/AI 整理$/m); await on('ok').click(); await flashed('封好第 2 章');
  await until(async()=>(await lines()).length===2,'兩條線'); assert.deepEqual(await page.evaluate(()=>T.chapters('r_snow').map(c=>[c[0],c[1],c[4]])),[[1,'初雪的站台',2],[2,'河堤',0]]);
  sent=await ask('週末要去哪'); assert.match(sent,/約好週末去看海/); assert.match(sent,/到現在還沒還/); assert.doesNotMatch(sent,/多放一點馬鈴薯"/);
  step('第二章：AI 失敗說原因、自己寫、關掉再開接著寫、兩章都帶著');

  // ── 一章的內容：不帶、改、清單的狀態 ──
  // 把寫入和抽屜收到回覆分開，穩定重現兩者之間按下「改提要」的時機。
  const holdToggle=(field,fail=false)=>m.evaluate(({field,fail})=>{
    const api=WOS.api;
    const held=new Promise(resolve=>{window.releaseToggle=resolve;});
    WOS.api=async function(path,options){
      if(!path.includes('/chapters/')||options?.method!=='PUT'||typeof options.body?.[field]!=='boolean')
        return api.apply(this,arguments);
      WOS.api=api;
      if(fail){await held;throw new Error('測試寫入失敗');}
      const result=await api.apply(this,arguments);
      await held;
      return result;
    };
  },{field,fail});
  const releaseToggle=()=>m.evaluate(()=>{window.releaseToggle();delete window.releaseToggle;});
  const lineOf=async no=>{
    // This is a programmatic jump. Use the search result path's release()
    // before scrolling, just as a real drag releases follow-latest mode.
    const button=m.locator('.xz-seal-b').filter({hasText:'第 '+no+' 章'}).first()
    await button.evaluate(el=>{
      WOS.chatScroll.release()
      el.scrollIntoView({block:'center',behavior:'instant'})
    })
    await button.click()
  };
  await lineOf(1); await head('第 1 章'); await fits('一章'); await shot('card'); assert.equal(await on('give').getAttribute('aria-checked'),'true');
  await holdToggle('give',true);
  await on('give').click();
  assert.equal(await sheet.locator('.xzc').getAttribute('aria-busy'),'true');
  assert.ok(await on('give').isDisabled()&&await on('edit').isDisabled());
  await releaseToggle();
  await flashed('沒有改成：測試寫入失敗');
  assert.equal(await on('give').getAttribute('aria-checked'),'true');
  assert.ok(await on('give').isEnabled()&&await on('edit').isEnabled());
  assert.equal(await sheet.locator('.xzc').getAttribute('aria-busy'),null);
  await on('give').click(); await until(()=>page.evaluate(()=>T.chapters('r_snow')[0][5]===false),'關掉'); await until(async()=>(await lines()).some(x=>/第 1 章 · 初雪的站台 6 則 · 提要沒帶/.test(x)),'線上寫沒帶');
  sent=await ask('圍巾呢'); assert.doesNotMatch(sent,/到現在還沒還/); assert.match(sent,/約好週末去看海/);
  // Allow the storage transaction to commit but hold the response which
  // updates the sheet. The UI stays busy until the write finishes.
  await m.evaluate(()=>{
    const api=WOS.api
    let release
    const block=new Promise(r=>{release=r})
    const race=window.chapterResponse={release,restore:()=>{WOS.api=api},writes:0,plans:0}
    WOS.api=async function(url,options){
      const plan=url.includes('/chapters/plan?')
      if(plan)race.plans++
      const value=await api.apply(this,arguments)
      if(options?.method==='PUT'&&options.body?.give===true&&url.includes('/chapters/')){
        race.writes++;await block
      }
      return value
    }
  })
  await on('give').click(); await until(()=>page.evaluate(()=>T.chapters('r_snow')[0][5]===true),'再打開');
  await m.waitForFunction(()=>chapterResponse.writes===1)
  assert.ok(await on('edit').isDisabled())
  assert.equal(await on('give').getAttribute('aria-busy'),'true')
  await m.evaluate(()=>chapterResponse.release())
  await until(async()=>await on('edit').isEnabled(),'提要已寫入、可以編輯');
  await on('edit').evaluate(b=>{b.click();b.click()})
  await head('改第 1 章')
  const counts=await m.evaluate(()=>{
    const {plans,writes,restore}=chapterResponse
    restore();delete window.chapterResponse
    return [plans,writes]
  })
  assert.deepEqual(counts,[1,1])
  step('儲存「帶著提要」之後連按編輯，只開一份正確的提要'); assert.equal(await val('t'),'初雪的站台'); await sheet.locator('[data-in="t"]').fill('借圍巾'); await on('ok').click(); await flashed('改好了'); await head('第 1 章 · 借圍巾');
  await until(async()=>(await lines()).some(x=>x.startsWith('第 1 章 · 借圍巾')),'線上的章名跟著改'); await on('all').click(); await head('章節'); assert.match(await text(),/借圍巾[\s\S]*河堤/); await shot('list-2'); await night(true); await shot('list-2-night');
  await sheet.locator('.xzc-ch').nth(1).click(); await head('第 2 章'); await shot('card-night'); await night(false);
  step('一章：不帶就真的不帶、改章名、清單');

  // ── 解開最後一章，線退回上一章；同一個位置再封拿得回來 ──
  await on('un').click(); await head('解開第 2 章？'); await on('ok').click(); await flashed('解開了，退回上一章的線'); await until(async()=>(await lines()).length===1,'只剩一條');
  sent=await ask('剛剛說到哪'); assert.match(sent,/今天的雪停了/); assert.doesNotMatch(sent,/前情提要[\s\S]*第 2 章/);
  // ── 只封檔、長期記憶的開關、補一份提要 ──
  await press('m_12'); await act('封檔線移到這'); await head('封到這裡'); assert.match(await text(),/第 1 章之後到這一則，一共 6 則/); await sheet.locator('[data-v="seal"]').click(); assert.equal(await on('ok').innerText(),'封檔'); await on('mem').click(); assert.equal(await on('mem').getAttribute('aria-checked'),'false'); await shot('choose-seal');
  await on('ok').click(); await flashed('已封檔：以上 6 則，小雪 不再讀取'); await until(async()=>(await lines()).some(x=>/以上已封檔 6 則 · 小雪 不再讀取/.test(x)),'一般的封檔線'); assert.deepEqual(await page.evaluate(()=>T.recall('snow')),['c'],'關掉就先想不起來');
  await m.evaluate(()=>[...document.querySelectorAll('.xz-seal-b')].find(b=>/以上已封檔/.test(b.innerText)).click()); await head('封檔線'); assert.match(await text(),/第 1 章之後到這條線的 6 則對話，小雪 不再讀取/); await fits('封檔線'); await shot('plain');
  await holdToggle('on');
  await on('mem').click(); await until(()=>page.evaluate(ids=>T.recall('snow').join()===ids.join(),remembered),'打開就又想得起來');
  assert.ok(await on('fill').isDisabled()&&await on('close').isEnabled());
  await releaseToggle();
  await page.evaluate(()=>{T.sum=null;}); await m.evaluate(()=>{window.__fl.length=0;}); await on('fill').click(); await head('第 2 章'); await until(async()=>await val('s'),'補提要的草稿'); await on('ok').click(); await flashed('封好第 2 章'); await until(async()=>(await lines()).filter(x=>/^第 \d 章/.test(x)).length===2&&!(await lines()).some(x=>/以上已封檔/.test(x)),'封檔線變成一章');
  // Wait for the original sheet to finish its exit before injecting 400
  // older messages. The previous chapter also emitted a chapter 2 toast.
  await until(()=>m.evaluate(()=>!WOS.instance().__xmApi.sheet() && !document.querySelector('.xm-sheet') && WOS.instance().state.view==='chat'),'補提要後回到聊天室');
  step('解開、只封檔、記憶開關、補一份提要');

  // ── 很長的一段：先說要問幾次；停下來留著寫好的；可以接著整理 ──
  await page.evaluate(()=>{const {db}=T,at=Date.now();db.tx(()=>{for(let k=0;k<400;k++)db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,'r_snow',?,'text',?,'{}',?)",'m_L'+k,k%2?'snow':'user','第'+k+'則'+'今天也聊了很久。'.repeat(12),at+k);});T.draft.length=0;
    T.sum=(q,n)=>n===3?new Promise(()=>{}):'{"title":"長夜","summary":"整理到第'+n+'段。"}';});
  await tile('封一章'); await head('章節'); await on('new').click(); await head('第 3 章'); await wait(300); assert.equal(await page.evaluate(()=>T.draft.length),0,'次數多不會自己開始'); const label=await on('ai').innerText(), times=+/要問 (\d+) 次/.exec(label)[1]; assert.ok(times>3,label); await shot('long');
  await on('ai').click(); await until(()=>page.evaluate(()=>T.draft.length===3),'第三段'); assert.match(await text(),new RegExp('第 3／'+times+' 段')); await shot('long-run'); await on('stop').click(); assert.equal(await val('s'),'整理到第2段。'); assert.match(await text(),/只整理到第 2 段/); assert.match(await on('ai').innerText(),/從第 3 段接著整理/);
  await page.evaluate(()=>{T.sum=(q,n)=>'{"title":"長夜","summary":"整理到第'+(n-1)+'段。"}';}); await on('ai').click(); await until(async()=>await val('s')==='整理到第'+times+'段。','接著整理完'); assert.equal(await page.evaluate(()=>T.draft.length),times+1);
  await sheet.locator('[data-xm="close"]').click(); step('很長的一段：先說次數、停下來、接著整理');

  // ── 聊天設定的入口、窄螢幕、重新打開還在 ──
  await until(async()=>!await m.locator('.xm-sheet').count(),'關掉'); await m.evaluate(()=>{const I=WOS.instance();(I.__chatSettings||I.__openSettings||(()=>{}))(I.state.who);}); await wait(300);
  if(!await m.locator('.xm-sheet.in').count())await m.evaluate(()=>WOS.instance().__chapters(WOS.instance().state.who)); else await on('chapters').click(); await head('章節'); assert.match(await text(),/第 1 章 · 借圍巾/);
  if(vw<700)for(const w of [320,430]){await page.setViewportSize({width:w,height:740}); await wait(300); await fits(w+' 寬的清單');} await page.setViewportSize({width:vw,height:vh});
  await page.evaluate(()=>T.db.run("DELETE FROM messages WHERE id LIKE 'm\\_L%' ESCAPE '\\'")); await wait(900); await open(); await hook(); await enter(); await until(async()=>(await lines()).length===2,'重新打開線還在'); assert.deepEqual(await page.evaluate(()=>T.chapters('r_snow').map(c=>c[1])),['借圍巾','初雪的站台']);
  sheet=m.locator('.xm-sheet.in .xm-card') // enter() restored the room in a new iframe.
  // Simulate a rejected preference change and a transport that ignores
  // AbortSignal. An old plan should never reopen a dismissed sheet.
  await lineOf(1); await head('第 1 章')
  await m.evaluate(()=>{
    const real=WOS.api
    WOS.api=function(url,opts){
      if(url.includes('/chapters/')&&opts?.method==='PUT'&&'give' in opts.body){
        WOS.api=real
        return Promise.reject(Error('章節暫時無法修改'))
      }
      return real.apply(this,arguments)
    }
  })
  await on('give').click()
  await flashed('章節暫時無法修改')
  assert.equal(await on('give').getAttribute('aria-checked'),'true')
  assert.ok(await on('give').isEnabled())
  assert.equal(await page.evaluate(()=>T.chapters('r_snow')[0][5]),true)
  const holdPlan=async()=>{
    await m.evaluate(()=>{
      const real=WOS.api
      let release
      const gate=new Promise(r=>{release=r})
      const stale=window.chapterLate={release,plans:0,ready:false,restore:()=>{WOS.api=real}}
      WOS.api=async function(url,opts){
        if(!url.includes('/chapters/plan?'))return real.apply(this,arguments)
        stale.plans++
        const value=await real.apply(this,arguments)
        stale.ready=true
        stale.signal=opts?.signal
        await gate
        return value
      }
    })
    await on('edit').click()
    await m.waitForFunction(()=>chapterLate.ready)
    await on('edit').click()
    assert.equal(await m.evaluate(()=>chapterLate.plans),1)
  }
  const releasePlan=()=>m.evaluate(async()=>{
    const stale=chapterLate
    stale.release()
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)))
    stale.restore();delete window.chapterLate
    return stale.signal?.aborted
  })
  await holdPlan()
  await m.evaluate(()=>WOS.instance().__xmApi.closeSheet())
  await lineOf(2); await head('第 2 章')
  assert.equal(await releasePlan(),true)
  assert.match(await text(),/^第 2 章/)
  await holdPlan()
  // Check *inside* navigation. Waiting for React to paint first hid a race
  // where the response could settle before renderVals disposed the drawer.
  assert.deepEqual(await m.evaluate(()=>{
    const I=WOS.instance(), previous=I.__xmApi.sheet();
    I.__openConv('r_ann');
    return [I.__viewingConv(),chapterLate.signal?.aborted,!I.__xmApi.sheet(),previous.isConnected];
  }),['r_ann',true,true,false]);
  await m.waitForFunction(()=>WOS.instance().__viewingConv()==='r_ann')
  assert.equal(await releasePlan(),true)
  assert.equal(await m.locator('.xm-sheet.in .xzc').count(),0)
  assert.equal(await m.locator('.xm-sheet.in').filter({hasText:'借圍巾'}).count(),0)
  // Opening a list starts with no drawer at all. Enter another chat and
  // return before the same frame. Even a transport that ignores cancellation
  // must not restore the previous list.
  assert.deepEqual(await m.evaluate(async()=>{
    const I=WOS.instance(), api=WOS.api;
    let signal, release, read;
    const gate=new Promise(accept=>{release=accept});
    try {
      I.__openConv('r_snow');
      WOS.api=function(url,options){
        if (!url.endsWith('/conversations/r_snow/chapters')) return api.apply(this,arguments);
        signal=options.signal;
        read=api.apply(this,arguments);
        return read.then(async data=>{await gate;return data;});
      };
      I.__chapters(I.state.who);
      await read;
      const active=signal && !signal.aborted && !I.__xmApi.sheet();
      I.__openConv('r_ann'); I.__openConv('r_snow');
      const stopped=signal?.aborted;
      release();
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const state=[active,stopped,I.__viewingConv(),!I.__xmApi.sheet()];
      I.__openConv('r_ann');
      return state;
    } finally { release(); WOS.api=api; }
  }),[true,true,'r_snow',true]);
  step('偏好寫入失敗會還原、連按編輯只讀一次、關閉、換人或立即切回後不重開舊章節')
  // ── 刪除聊天：章節跟著清；選「保留 TA 記得的事」真的還記得 ──
  // 第四輪會排入 memory_extract，重開後核對原來的初遇卡，不能重建或產生副本。
  const openedAlbum=await album();
  assert.equal(openedAlbum.status,200);
  assert.equal(openedAlbum.cards.length,1);
  const [meet]=openedAlbum.cards;
  assert.equal(meet.kind,'milestone');
  assert.equal(meet.card.title,'初遇');
  assert.equal(meet.card.sourceMessageId,'m_01');
  assert.equal(meet.card.conversationId,'r_snow');
  assert.equal(meet.card.line,'站台好冷，你也在等車嗎');
  assert.deepEqual((await album()).cards.map(row=>row.id),[meet.id]);
  assert.equal(meet.id,firstMeet.id);
  const kept=await page.evaluate(async()=>{
    const read=()=>T.db.all("SELECT id,kind,content,character_id FROM memories WHERE character_id='snow' AND retracted_at IS NULL ORDER BY id");
    const before=read(), b=T.recall('snow');
    const {status}=await T.api('conversations/r_snow/wipe',{forget:false});
    return {before,after:read(),state:{status,b,a:T.recall('snow'),n:T.chapters('r_snow').length,seal:T.conv('r_snow').sealAt}};
  });
  assert.deepEqual(kept.before.map(row=>row.id),remembered);
  assert.deepEqual(kept.after,kept.before);
  assert.deepEqual(kept.state,{status:200,b:remembered,a:remembered,n:0,seal:undefined});
  step('聊天設定進得去、重新打開還在、刪除聊天');
  assert.deepEqual(errors,[]); console.log('ok chapters e2e');
}catch(e){ if(shots)await page.screenshot({path:shots+'/zz-fail.png'}).catch(()=>{});
  for(const f of page.frames().filter(f=>f.url().includes('/os/Main.dc.html')))console.error('畫面上',await f.evaluate(()=>({sheet:[...document.querySelectorAll('.xm-sheet')].map(x=>x.innerText.replace(/\s+/g,' ').slice(0,300)),flash:(window.__fl||[]).slice(-4)})).catch(()=>''));
  console.error('頁面錯誤',errors,await page.evaluate(()=>window.T&&{ch:T.chapters('r_snow'),set:T.conv('r_snow'),drafts:T.draft.length,chat:T.chat.length}).catch(()=>'')); throw e; }
finally{await browser.close();srv.close();}
