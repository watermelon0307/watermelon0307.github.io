// 設定 › 待辦與行事曆接上真資料，「讓 TA 知道你的行程」真的有作用（2026-12-17）。真的 App（本機後端、真的 SQLite），假的模型只在測試瀏覽器裡。
//   PLAYWRIGHT_MODULE=/opt/node-tools/node_modules/playwright/index.mjs node tools/perf-test/todos.e2e.mjs
//   TODOS_SHOTS=資料夾  存截圖（手機 390×844、iPad 820×1180 的空的和有資料的樣子）
// 走一遍：
//   1 舊版存在這台裝置的開關（warmth.settings.sync=false）第一次載入搬上後端；後端已經存過的不蓋掉
//   2 空的時候照實說；在畫面上新增一件有到期日的待辦，重新整理之後還在（資料庫裡也在）
//   3 TA 在聊天裡用 add_todo 加了一件：設定頁寫「TA（名字）幫你加的」；後端直接插一筆角色的待辦、發 refresh todos，看得到的設定頁馬上出現
//   4 本週：每一天畫面上的安排＝GET /api/life/calendar 那一週的那一天（你的安排、加上 TA 的一天兩種都比），每一筆有出處標示
//   5 抓送給模型的內容：開著時 list_todos 的回覆有你的和這位 TA 加的，沒有別的 TA 加的；從畫面關掉之後，整個請求裡一個待辦標題都沒有，只有「對方沒有開放待辦」
//   6 刪除一定先問：按「留著」不刪，按「刪除」才刪
//   7 手機、iPad 兩種寬度：沒有左右捲動、按得到的東西至少 44px、沒有「他／她」
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {localBrowser} from '../check/browser-fixture.mjs';

const SHOTS=process.env.TODOS_SHOTS || '';
if (SHOTS) mkdirSync(SHOTS,{recursive:true});
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let pass=0;
const ok=(cond,label,detail)=>{ assert.ok(cond,label+(detail===undefined?'':'：'+JSON.stringify(detail).slice(0,900))); pass++; console.log('  ✓ '+label); };

/* ---------- 假的模型：照你說的話決定叫哪個工具；每一個請求都記下來 ---------- */
const HOST='llm.todos.invalid', LLM={reqs:[]};
const cors={'access-control-allow-origin':'*','access-control-allow-headers':'*','access-control-allow-methods':'*'};
const str=c=>typeof c==='string'?c:JSON.stringify(c);
function sse(model,deltas,finish) {
  return deltas.map(d=>'data: '+JSON.stringify({id:'x',object:'chat.completion.chunk',model,choices:[{index:0,delta:d,finish_reason:null}]})+'\n\n').join('')+
    'data: '+JSON.stringify({id:'x',object:'chat.completion.chunk',model,choices:[{index:0,delta:{},finish_reason:finish||'stop'}],usage:{prompt_tokens:1,completion_tokens:1,total_tokens:2}})+'\n\ndata: [DONE]\n\n';
}
async function mockModel(ctx) {
  await ctx.route('**/'+HOST+'/**',async route=>{
    const req=route.request();
    if (req.method()==='OPTIONS') return route.fulfill({status:204,headers:cors});
    if (/\/models/.test(req.url())) return route.fulfill({status:200,headers:{'content-type':'application/json',...cors},body:JSON.stringify({object:'list',data:[{id:'todos-test',object:'model'}]})});
    if (!/\/chat\/completions/.test(req.url())) return route.fulfill({status:404,headers:cors,body:'{}'});
    let body={}; try { body=JSON.parse(req.postData()||'{}'); } catch { body={}; }
    const msgs=body.messages||[], tools=(body.tools||[]).map(t=>t.function&&t.function.name);
    // 你說的最後一句（後端會在後面接一段給模型的提醒，那段不算）
    const users=msgs.filter(m=>m.role==='user').map(m=>str(m.content)).filter(u=>!/這段提醒|導演提示/.test(u)), lastU=users.slice(-1)[0]||'';
    const toolMsgs=msgs.filter(m=>m.role==='tool').map(m=>str(m.content));
    LLM.reqs.push({at:Date.now(),all:JSON.stringify(body),tools,lastU,toolMsgs,stream:!!body.stream});
    let text='嗯，我在。', call=null;
    if (tools.includes('list_todos')) {
      if (toolMsgs.length) text='好，我看過了';
      else if (/看待辦/.test(lastU)) call={name:'list_todos',args:'{}'};
      else if (/幫我記/.test(lastU)) call={name:'add_todo',args:JSON.stringify({title:'幫你記的：買一束花',due:'2099-01-02 10:00'})};
    } else if (body.response_format || /JSON/.test(str(msgs[0]&&msgs[0].content).slice(0,400))) text='{}';
    if (body.stream) {
      const out=call?sse(body.model,[{tool_calls:[{index:0,id:'call_'+LLM.reqs.length,type:'function',function:{name:call.name,arguments:call.args}}]}],'tool_calls'):sse(body.model,[{content:text}]);
      return route.fulfill({status:200,headers:{'content-type':'text/event-stream; charset=utf-8',...cors},body:out});
    }
    const message=call?{role:'assistant',content:null,tool_calls:[{id:'call_'+LLM.reqs.length,type:'function',function:{name:call.name,arguments:call.args}}]}:{role:'assistant',content:text};
    return route.fulfill({status:200,headers:{'content-type':'application/json; charset=utf-8',...cors},body:JSON.stringify({id:'x',object:'chat.completion',model:body.model,choices:[{index:0,message,finish_reason:call?'tool_calls':'stop'}],usage:{prompt_tokens:1,completion_tokens:1,total_tokens:2}})});
  });
}

async function open(viewport,{preset}={}) {
  const {browser,context,page,base,srv}=await localBrowser(viewport);
  await mockModel(context);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({preset})=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    if (!sessionStorage.getItem('__todos_seeded')) {
      sessionStorage.setItem('__todos_seeded','1');
      for (const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1',
        'warmth.create.auto':'off',yowen_session:JSON.stringify({id:'u_todos',login:'tester',nick:'測試'}),...(preset||{})})) localStorage.setItem(k,v);
    }
  },{preset});
  const boot=async()=>{
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal && window.YWVecMemApp && window.WarmthOS?.homeReady,null,{timeout:45000});
  };
  await boot();
  return {browser,page,base,srv,errors,boot};
}
const frameOf=page=>page.frames().find(f=>f.url().includes('/os/Settings.dc.html'));
async function settings(page,{todo=true}={}) {
  await page.evaluate(()=>WarmthOS.nav('Settings.dc.html'));
  let fr=null;
  for (let i=0;i<120 && !fr;i++) { fr=frameOf(page); if (!fr) await sleep(100); }
  await fr.waitForFunction(()=>window.WOS && WOS.instance() && typeof WOS.instance().lifeLoad==='function');
  if (todo) {
    await fr.evaluate(()=>WOS.instance().push('todo'));
    await fr.waitForFunction(()=>{ const s=WOS.instance().state; return s.page==='todo' && s.todoSt==='ok' && s.cal.st==='ok' && s.share.st==='ok'; },null,{timeout:15000});
    await sleep(600);
  }
  return fr;
}
const api=(page,path,opt)=>page.evaluate(async([path,opt])=>{
  const r=await fetch(path,opt?{method:opt.method||'POST',headers:{'content-type':'application/json'},body:opt.body===undefined?undefined:JSON.stringify(opt.body)}:undefined);
  let j=null; try { j=await r.json(); } catch { j=null; }
  return {status:r.status,body:j};
},[path,opt||null]);
const shot=async(page,name)=>{ if (SHOTS) { await sleep(350); await page.screenshot({path:join(SHOTS,name+'.png')}); } };
// 待辦頁：沒有左右捲動、看得到的按鈕和輸入框至少 44px（開關 52×32，::after 上下各多 6px）、文案沒有他／她
async function layout(fr) {
  return fr.evaluate(()=>{
    const pg=document.getElementById('stpage'), root=pg.querySelector('[data-life="page"]'), small=[];
    // 量畫面上真的大小（設計稿在 iPad 上可能整頁放大，放大後的才是手指碰到的大小）
    for (const el of root.querySelectorAll('button,input')) {
      const r=el.getBoundingClientRect(); if (!r.width) continue;
      const w=r.width, h=r.height, sw=el.classList.contains('sw44');
      if (w<43.5 || (sw ? h+12 : h)<43.5) small.push((el.getAttribute('aria-label')||el.textContent||el.id).trim().slice(0,20)+' '+Math.round(w)+'×'+Math.round(h));
    }
    return {hScroll:pg.scrollWidth-pg.clientWidth, docScroll:document.documentElement.scrollWidth-document.documentElement.clientWidth, small,
      pronoun:/[他她]/.test(root.innerText.replace(/他們|她們/g,'')) || /[他她]們/.test(root.innerText)};
  });
}

const TITLE={mine:'寄回借來的書',a:'幫你記的：買一束花',aDb:'練習口琴（林知夏記的）',b:'周未眠記的：偷偷準備的禮物'};
let code=0;
const run=async()=>{
  console.log('\n設定 › 待辦與行事曆（手機 390×844）');
  // 舊版只存在這台裝置的開關：關著
  const {browser,page,srv,errors,boot}=await open({width:390,height:844},{preset:{'warmth.settings':JSON.stringify({sync:false,notify:true})}});
  try {
    const prov=await api(page,'/api/providers',{body:{kind:'openai',name:'測試用模型',baseUrl:'https://'+HOST+'/v1',apiKey:'todos-dummy',model:'todos-model',makeDefault:true}});
    ok(prov.status===200,'（準備）接上測試用的假模型',prov.status);
    const made=await page.evaluate(async()=>{
      const mk=async(name)=>{ const r=await fetch('/api/characters',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name,data:{age:26,persona:'安靜的室友'}})}); return r.json(); };
      return [await mk('林知夏'),await mk('周未眠')];
    });
    const A=made[0].character||made[0], B=made[1].character||made[1];
    ok(A && A.id && B && B.id,'（準備）兩位角色',made.map(m=>m.error));
    const convA=await page.evaluate(async id=>{ const l=await (await fetch('/api/conversations')).json(); return (l.find(c=>c.type==='direct' && c.members[0]===id)||{}).id; },A.id);
    ok(!!convA,'（準備）林知夏的私聊',convA);
    await api(page,'/api/conversations/'+convA,{method:'PUT',body:{settings:{burst:'off'}}});

    // ---- 1 搬舊的開關 ----
    let fr=await settings(page);
    let sh=await api(page,'/api/life/share');
    ok(sh.body.saved===true && sh.body.todos===false && sh.body.from==='local','第一次載入：舊版這台裝置的「關」搬上後端',sh.body);
    ok(await fr.evaluate(()=>!!YWPreferences.read().lifeShareMoved && YWPreferences.read().sync===false),'搬過記在 warmth.settings（舊的值留著，沒有刪）');
    ok(await fr.evaluate(()=>document.querySelector('[data-life="share"] [role="switch"]').getAttribute('aria-checked'))==='false','開關照後端的值顯示「關」');
    // 後端已經有比較新的值：就算這台裝置又寫了舊的「關」、還沒搬過，也不蓋掉
    await api(page,'/api/life/share',{method:'PUT',body:{todos:true}});
    await fr.evaluate(()=>{ const p=JSON.parse(localStorage.getItem('warmth.settings')); delete p.lifeShareMoved; p.sync=false; localStorage.setItem('warmth.settings',JSON.stringify(p)); WOS.instance().lifeLoad(); });
    await fr.waitForFunction(()=>!!YWPreferences.read().lifeShareMoved);
    sh=await api(page,'/api/life/share');
    ok(sh.body.todos===true && !sh.body.from?.startsWith('local'),'後端已經存過的值不會被這台裝置的舊值蓋掉',sh.body);
    const ifUnset=await api(page,'/api/life/share',{method:'PUT',body:{todos:false,ifUnset:true}});
    ok(ifUnset.body.kept===true && ifUnset.body.todos===true,'PUT ifUnset：已經存過就不寫',ifUnset.body);
    ok((await api(page,'/api/life/share',{method:'PUT',body:{todos:'no'}})).status===400,'PUT 格式錯 400');

    // ---- 2 空的、新增、重新整理後還在 ----
    await fr.evaluate(()=>WOS.instance().lifeLoad());
    await fr.waitForFunction(()=>WOS.instance().state.share.todos===true);
    const empty=await fr.evaluate(()=>({todo:document.querySelector('[data-life="todo-msg"]')?.textContent||'',week:document.querySelector('[data-life="week-msg"]')?.textContent||'',ev:document.querySelectorAll('[data-life="events"] .ev').length,rows:document.querySelectorAll('[data-todo]').length}));
    ok(/還沒有待辦/.test(empty.todo) && empty.rows===0,'沒有待辦：照實說，沒有示範資料',empty);
    ok(/這週沒有安排/.test(empty.week) && empty.ev===0,'這週沒有安排：照實說怎麼樣會排進來',empty);
    ok(!/顧醫師|江逾白|雨傘|轉角冰室|沈硯/.test(await fr.evaluate(()=>document.body.innerText)),'寫死的示範行程和待辦都拿掉了');
    let lay=await layout(fr);
    ok(lay.hScroll<=0 && lay.docScroll<=0,'空的：沒有左右捲動',lay);
    ok(!lay.small.length,'空的：按鈕和輸入框至少 44px',lay.small);
    await shot(page,'todos-390-empty');

    const due=await page.evaluate(()=>{ const d=new Date(YWVecMemApp.now().getTime()+3*36e5); d.setSeconds(0,0); const p=n=>String(n).padStart(2,'0'); return {local:d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate())+'T'+p(d.getHours())+':'+p(d.getMinutes()),ms:d.getTime()}; });
    await fr.fill('#sttodo',TITLE.mine);
    await fr.waitForSelector('#sttododue');
    await fr.fill('#sttododue',due.local);
    await fr.click('[data-life="todos"] button.pbtn');
    await fr.waitForFunction(t=>[...document.querySelectorAll('[data-todo]')].some(r=>r.textContent.includes(t)),TITLE.mine);
    const row=await page.evaluate(t=>YWVecMemApp.db.get('SELECT title,due_at,created_by FROM todos WHERE title=?',t),TITLE.mine);
    ok(row && row.created_by==='user' && Number(row.due_at)===due.ms,'畫面上新增的待辦寫進資料庫（到期時間＝這台裝置的那個時間）',row);
    await page.evaluate(()=>__yuwenLocal.flush());   // 跟其他重新整理的測試一樣：先等本機資料庫寫進儲存空間
    await boot();
    fr=await settings(page);
    const after=await fr.evaluate(()=>[...document.querySelectorAll('[data-todo]')].map(r=>r.textContent));
    ok(after.some(r=>r.includes(TITLE.mine) && /今天|明天/.test(r)),'重新整理之後還在，寫著到期時間',after);

    // ---- 3 TA 加的 ----
    let t0=Date.now();
    await api(page,'/api/conversations/'+convA+'/messages',{body:{text:'幫我記一下要買花'}});
    for (let i=0;i<80 && !(await page.evaluate(t=>!!YWVecMemApp.db.get('SELECT id FROM todos WHERE title=?',t),TITLE.a));i++) await sleep(250);
    const byA=await page.evaluate(t=>YWVecMemApp.db.get('SELECT created_by FROM todos WHERE title=?',t),TITLE.a);
    ok(byA && byA.created_by===A.id,'聊天時模型叫 add_todo：待辦記在林知夏名下',{byA,reqs:LLM.reqs.filter(r=>r.at>=t0).map(r=>r.tools.length)});
    fr=await settings(page);
    const taRow=await fr.evaluate(t=>[...document.querySelectorAll('[data-todo]')].find(r=>r.textContent.includes(t))?.textContent||'',TITLE.a);
    ok(/TA（林知夏）幫你加的/.test(taRow),'設定頁寫「TA（林知夏）幫你加的」',taRow);
    // 設定頁開著時，後端插一筆角色的待辦並發 refresh todos：不用重新整理就出現
    await page.evaluate(([a,b,t1,t2])=>{
      const {db,now}=YWVecMemApp, at=now().getTime();
      db.run("INSERT INTO todos(id,title,note,due_at,created_by,created_at) VALUES('td_e2e_a',?,'',NULL,?,?)",t1,a,at);
      db.run("INSERT INTO todos(id,title,note,due_at,created_by,created_at) VALUES('td_e2e_b',?,'',?,?,?)",t2,at+864e5,b,at);
      YWVecMemApp.bus.publish({type:'refresh',scope:'todos'});
    },[A.id,B.id,TITLE.aDb,TITLE.b]);
    await fr.waitForFunction(t=>[...document.querySelectorAll('[data-todo]')].some(r=>r.textContent.includes(t) && r.textContent.includes('TA（林知夏）幫你加的')),TITLE.aDb,{timeout:8000});
    ok(true,'後端插入角色的待辦、發 refresh todos：開著的設定頁馬上出現「TA 幫你加的」');
    ok(await fr.evaluate(t=>[...document.querySelectorAll('[data-todo]')].some(r=>r.textContent.includes(t) && r.textContent.includes('TA（周未眠）幫你加的')),TITLE.b),'周未眠加的寫周未眠');

    // ---- 4 本週＝行事曆 API ----
    await page.evaluate(([a])=>{
      const {db,now}=YWVecMemApp, at=now().getTime(), d=now(), p=n=>String(n).padStart(2,'0'), ymd=d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate());
      db.run("INSERT INTO plans(id,character_id,title,repeat,time,active,created_at) VALUES('pl_e2e',?,'睡前伸展','daily','23:59',1,?)",a,at-7*864e5);
      // 行程看得到的角色（跟 life-calendar.e2e 一樣直接寫進資料庫，沒有關係門檻）；林知夏剛認識，行程還看不到（API 的 notes 說原因）
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('td_c','陳以寧','custom',?,?,?)",JSON.stringify({proactiveOff:true,growth:{enabled:false}}),at,at);
      db.run("INSERT OR REPLACE INTO daily(date,kind,ref,data) VALUES(?,'schedule','td_c',?)",ymd,JSON.stringify([{time:'23:58',activity:'整理書架',place:'書房',inner:'不能給你看的內心話'}]));
      YWVecMemApp.bus.publish({type:'refresh',scope:'all'});
    },[A.id]);
    await sleep(800);
    for (const mode of ['mine','all']) {
      await fr.click('[data-mode="'+mode+'"]');
      await fr.waitForFunction(m=>{ const s=WOS.instance().state; return s.wkMode===m && s.cal.st==='ok' && s.cal.key.endsWith('|'+m); },mode);
      const range=await fr.evaluate(()=>[...document.querySelectorAll('[data-day]')].map(b=>b.getAttribute('data-day')));
      const q='/api/life/calendar?from='+range[0]+'&to='+range[6]+(mode==='mine'?'&src=todo,plan,reminder,date,birthday,anniversary,event':'')+'&limit=500';
      const cal=(await api(page,q)).body;
      const want={}; for (const it of cal.items) (want[it.date]=want[it.date]||[]).push([it.id,it.title,it.label]);
      const got={};
      for (const day of range) {
        await fr.click('[data-day="'+day+'"]');
        await sleep(120);
        const evs=await fr.evaluate(()=>[...document.querySelectorAll('[data-life="events"] .ev')].map(e=>[e.getAttribute('data-id'),e.querySelector('.evn').textContent,e.querySelector('.tag').textContent]));
        if (evs.length) got[day]=evs;
      }
      ok(JSON.stringify(got)===JSON.stringify(want),'本週（'+(mode==='mine'?'你的安排':'加上 TA 的一天')+'）：每一天畫面上的＝GET /api/life/calendar 的那一天（'+cal.total+' 筆）',{got,want});
      ok(cal.items.every(i=>['AI 生成','依資料整理','作者設定'].includes(i.label)),'每一筆都有出處標示');
      if (mode==='all') {
        ok(cal.items.some(i=>i.src==='schedule' && i.label==='AI 生成' && i.title==='整理書架') && !JSON.stringify(got).includes('內心話'),'加上 TA 的一天：AI 排的行程標「AI 生成」，TA 的內心話不給',cal.items.map(i=>i.src));
        const gate=cal.notes.find(n=>n.why==='gate' && n.char===A.id), note=await fr.evaluate(()=>document.querySelector('[data-life="week-note"]')?.textContent||'');
        ok(!gate || note.includes('林知夏：'+gate.text),'還看不到行程的 TA：照 API 的 notes 寫原因',{gate,note});
      }
      else ok(!cal.items.some(i=>i.src==='schedule'),'你的安排：不含 TA 自己的一天');
    }
    const today=await fr.evaluate(()=>WOS.instance().ymd(new Date()));
    await fr.click('[data-day="'+today+'"]');
    lay=await layout(fr);
    ok(lay.hScroll<=0 && lay.docScroll<=0 && !lay.small.length && !lay.pronoun,'有資料：沒有左右捲動、44px、沒有他／她',lay);
    await shot(page,'todos-390-filled');
    await fr.evaluate(()=>{ document.getElementById('stpage').scrollTop=9999; });
    await shot(page,'todos-390-filled-bottom');

    // ---- 5 送給模型的內容 ----
    const ask=async(text)=>{
      const t1=Date.now();
      await api(page,'/api/conversations/'+convA+'/messages',{body:{text}});
      let hit=null;
      for (let i=0;i<100 && !hit;i++) { hit=LLM.reqs.find(r=>r.at>=t1 && r.toolMsgs.length && r.tools.includes('list_todos')); if (!hit) await sleep(200); }
      await sleep(400);
      return {hit,all:LLM.reqs.filter(r=>r.at>=t1)};
    };
    let cap=await ask('你幫我看待辦');
    ok(!!cap.hit,'開著：模型叫了 list_todos，第二個請求帶著工具結果',cap.all.length);
    const onTool=cap.hit.toolMsgs.join('\n');
    ok(onTool.includes(TITLE.mine) && onTool.includes(TITLE.a) && onTool.includes(TITLE.aDb),'開著：工具結果有你記的和林知夏幫你記的',onTool);
    ok(!onTool.includes(TITLE.b) && !cap.all.some(r=>r.all.includes(TITLE.b)),'開著：周未眠幫你記的不會進林知夏的請求',onTool);
    ok(/（你幫對方記的）/.test(onTool),'開著：標出哪些是這位 TA 自己幫你記的');
    // 從畫面關掉
    fr=await settings(page);
    await fr.click('[data-life="share"] [role="switch"]');
    await fr.waitForFunction(()=>{ const s=WOS.instance().state.share; return s.st==='ok' && s.todos===false; });
    sh=await api(page,'/api/life/share');
    ok(sh.body.todos===false && sh.body.saved,'從畫面關掉：後端存成關',sh.body);
    ok(/關著/.test(await fr.evaluate(()=>document.querySelector('[data-life="share-sub"]').textContent)),'說明換成「關著」的說法');
    cap=await ask('再幫我看待辦');
    ok(!!cap.hit,'關掉後：模型叫了 list_todos',cap.all.map(r=>({u:r.lastU.slice(-60),tools:r.tools.length,tm:r.toolMsgs.map(x=>x.slice(0,40))})));
    const offTool=cap.hit.toolMsgs.slice(-1)[0]||'';
    ok(offTool.includes('對方沒有開放待辦'),'關掉後：工具結果是「對方沒有開放待辦」',offTool);
    const leaked=Object.values(TITLE).filter(t=>cap.all.some(r=>r.all.includes(t)));
    ok(!leaked.length,'關掉後：這一輪送給模型的內容裡沒有任何待辦標題',leaked);
    // 關掉時 complete_todo 只找得到這位 TA 自己幫你記的
    const done=await page.evaluate(([a,mine])=>{
      const todos=YWVecMemApp.db.all('SELECT title,done_at,created_by FROM todos');
      return todos.filter(t=>t.title===mine).map(t=>t.done_at);
    },[A.id,TITLE.mine]);
    ok(done.length===1 && done[0]==null,'你的待辦沒有被動到');
    // 打開回來
    await fr.click('[data-life="share"] [role="switch"]');
    await fr.waitForFunction(()=>{ const s=WOS.instance().state.share; return s.st==='ok' && s.todos===true; });
    ok((await api(page,'/api/life/share')).body.todos===true,'再打開：後端存成開');

    // ---- 6 刪除先問 ----
    const delSel='[data-todo="td_e2e_a"]';
    await fr.click(delSel+' button[aria-label^="刪除"]');
    await fr.waitForSelector(delSel+' [data-act="del-yes"]');
    await shot(page,'todos-390-delete-ask');
    await fr.click(delSel+' button.gbtn');
    await sleep(300);
    ok(await page.evaluate(()=>!!YWVecMemApp.db.get("SELECT id FROM todos WHERE id='td_e2e_a'")),'按「留著」：沒有刪');
    await fr.click(delSel+' button[aria-label^="刪除"]');
    await fr.click(delSel+' [data-act="del-yes"]');
    await fr.waitForFunction(()=>!document.querySelector('[data-todo="td_e2e_a"]'));
    ok(await page.evaluate(()=>!YWVecMemApp.db.get("SELECT id FROM todos WHERE id='td_e2e_a'")),'按「刪除」才真的刪');
    // 勾完成
    const mineId=await page.evaluate(t=>YWVecMemApp.db.get('SELECT id FROM todos WHERE title=?',t).id,TITLE.mine);
    await fr.click('[data-todo="'+mineId+'"] [role="checkbox"]');
    // A collapsed completed section requests totals, not its rows.
    // Wait for the committed count, then check the actual item after expanding.
    await fr.waitForFunction(id=>{
      const s=WOS.instance().state;
      return s.todoMeta?.done===1 && !s.busy[id] && s.todoSt==='ok' &&
        !document.querySelector('[data-todo="'+id+'"]') &&
        document.querySelector('[data-act="done-toggle"]')?.getAttribute('aria-expanded')==='false';
    },mineId);
    ok(await page.evaluate(id=>YWVecMemApp.db.get('SELECT done_at FROM todos WHERE id=?',id).done_at!=null,mineId),'勾選：資料庫記成做完了');
    ok(await fr.evaluate(()=>/做完的 1 件/.test(document.querySelector('[data-act="done-toggle"]')?.textContent||'')),'做完的收在「看做完的 1 件」');
    await fr.click('[data-act="done-toggle"]');
    const mineDone='[data-todo="'+mineId+'"] [role="checkbox"][aria-checked="true"]';
    await fr.waitForSelector(mineDone);
    ok(await fr.getAttribute(mineDone,'aria-label')===TITLE.mine,'展開完成清單，正確的待辦已勾選');
    await fr.click('[data-act="done-toggle"]');
    await fr.waitForSelector(mineDone,{state:'detached'});
    await fr.waitForFunction(()=>WOS.instance().state.todoSt==='ok' && WOS.instance().state.sumN!=null);
    const sub=await fr.evaluate(()=>WOS.instance().renderVals().td.sub), openN=await page.evaluate(()=>YWVecMemApp.db.get('SELECT COUNT(*) n FROM todos WHERE done_at IS NULL').n);
    ok(sub.startsWith(openN+' 件待辦・') && /・\d+ 個日程$/.test(sub),'設定首頁那一列寫真的件數',{sub,openN});
    assert.deepEqual(errors,[],'沒有頁面錯誤');
  } finally { await browser.close(); srv.close(); }

  // ---- 7 iPad ----
  console.log('\n設定 › 待辦與行事曆（iPad 820×1180）');
  const ipad=await open({width:820,height:1180});
  try {
    let fr=await settings(ipad.page);
    let lay=await layout(fr);
    ok(lay.hScroll<=0 && lay.docScroll<=0 && !lay.small.length,'iPad 空的：沒有左右捲動、44px',lay);
    await shot(ipad.page,'todos-820-empty');
    await ipad.page.evaluate(()=>{
      const {db,now}=YWVecMemApp, at=now().getTime();
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('ip_a','林知夏','custom',?,?,?)",JSON.stringify({proactiveOff:true,growth:{enabled:false}}),at,at);
      db.run("INSERT INTO todos(id,title,note,due_at,created_by,created_at) VALUES('ip1','一件很長很長的待辦：把這學期所有的課堂筆記整理成一本，順便把借來的參考書一本一本還回圖書館','',?,'user',?)",at+2*36e5,at);
      db.run("INSERT INTO todos(id,title,note,due_at,created_by,created_at) VALUES('ip2','晚上記得喝水','',NULL,'ip_a',?)",at);
      db.run("INSERT INTO todos(id,title,note,due_at,created_by,created_at,done_at) VALUES('ip3','回覆房東的訊息','',NULL,'user',?,?)",at-864e5,at-36e5);
      YWVecMemApp.bus.publish({type:'refresh',scope:'todos'});
    });
    await fr.waitForFunction(()=>document.querySelectorAll('[data-todo]').length===2);
    await fr.click('[data-act="done-toggle"]');
    await fr.waitForSelector('[data-todo="ip3"] [role="checkbox"][aria-checked="true"]');
    lay=await layout(fr);
    ok(lay.hScroll<=0 && lay.docScroll<=0 && !lay.small.length && !lay.pronoun,'iPad 有資料：沒有左右捲動、44px、沒有他／她',lay);
    await shot(ipad.page,'todos-820-filled');
    assert.deepEqual(ipad.errors,[],'沒有頁面錯誤');
  } finally { await ipad.browser.close(); ipad.srv.close(); }
  console.log('\n✓ todos.e2e：'+pass+' 項');
};
try { await run(); } catch (e) { console.error('✗',e?.message||e); code=1; }
process.exit(code);
