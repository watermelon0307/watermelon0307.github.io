// 主畫面的「日程」小組件：真的主畫面、真的 SQLite、真的授權（yw-widgets.js 的 agenda）。
// 沒同意 → 只有「允許顯示行程」，請求與畫面都沒有內容；同意 → 看板補上卡片、三種尺寸都顯示；待辦不混進來；離開主畫面與撤回後不留文字。
import assert from 'node:assert/strict';
import {mkdir} from 'node:fs/promises';
import {localBrowser} from './browser-fixture.mjs';
const width=+(process.env.AGENDA_WIDTH||390),tone=process.env.AGENDA_TONE||'';
const {browser,page,base,srv}=await localBrowser({width,height:width>700?1100:844});
const errors=[];page.on('pageerror',e=>errors.push(e.message));
const shot=async name=>{if(!process.env.AGENDA_SHOTS)return;await mkdir(process.env.AGENDA_SHOTS,{recursive:true});await page.waitForTimeout(500);await page.screenshot({path:process.env.AGENDA_SHOTS+'/agenda-'+name+'-'+width+(tone?'-'+tone:'')+'.png'});};
const home=async()=>(await page.locator('.wos-win[data-page="Home"] iframe').first().elementHandle({timeout:20000})).contentFrame();
const plan='去看<b>海</b>邊的展覽',todo='PRIVATE_TODO_TITLE';
try{
  await page.addInitScript(tone=>{
    if(top!==self)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    const mk=(id,sz,p)=>({id,k:'agenda',sz,p,st:{sk:'glass',c:0,op:100,r:28,f:'sans',ink:'auto'},c:{}});
    const o={'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.livewall':'off',
      yowen_session:JSON.stringify({id:'agenda_home',login:'agenda',nick:'測試'})};
    if(tone)o['warmth.ui.tone']=tone;
    if(!localStorage.getItem('warmth.home.widgets'))o['warmth.home.widgets']=JSON.stringify({v:1,seq:9,list:[mk('w1','m',0),mk('w2','s',0),mk('w3','l',1)]});
    for(const [k,v] of Object.entries(o))localStorage.setItem(k,v);
  },tone);
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady&&WarmthOS.visible&&window.YWVecMemApp,null,{timeout:45000});
  // 先有一塊自己排過、沒有「七天行程」的看板：允許時要補上卡片，其他卡片不能動
  const kept=await page.evaluate(async([plan,todo])=>{
    const db=YWVecMemApp.db,t=Date.now(),d=n=>{const x=new Date(t+n*864e5);return x.getFullYear()+'-'+String(x.getMonth()+1).padStart(2,'0')+'-'+String(x.getDate()).padStart(2,'0')};
    const cols=db.all('PRAGMA table_info(plans)').map(x=>x.name);
    const add=(id,title,n,time)=>{const row={id,title,repeat:'once',time,date:d(n),done_dates:'[]',active:1,created_at:t-5000,character_id:''};const k=cols.filter(c=>c in row);db.run('INSERT INTO plans('+k.join(',')+') VALUES('+k.map(()=>'?').join(',')+')',...k.map(c=>row[c]));};
    add('p1',plan,1,'14:30');add('p2','跟朋友吃晚餐，地點還沒決定，記得先訂位',2,'19:00');add('p3','牙醫回診',3,'10:15');add('p4','交報告',4,'');add('p5','整理行李',5,'21:00');
    db.run('INSERT INTO todos(id,title,note,due_at,created_by,created_at) VALUES(?,?,?,?,?,?)','ag',todo,'',t+7200000,'me',t);
    const w=await(await fetch('/api/core/widgets')).json();
    const items=w.board.items.filter(x=>x.kind!=='agenda');
    await fetch('/api/core/widgets',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({op:'layout',desk:w.board.id,revision:w.board.revision,items})});
    await __yuwenLocal.flush();return items;
  },[plan,todo]);
  let h=await home();
  const wag=n=>h.locator('.wag[data-ag="'+n+'"]');
  await wag('w1').getByText('允許顯示行程').waitFor();
  assert.ok(!(await h.locator('body').innerText()).includes('展覽'),'還沒允許就不能有內容');
  assert.deepEqual((await page.evaluate(async()=>(await(await fetch('/api/core/widgets?preview=1')).json()).data)),{});
  const box=await wag('w2').locator('button').boundingBox();assert.ok(box.height*320/Math.min(width,390)>=39.5,'主畫面會跟著螢幕縮小：320 寬時按鈕也要有 40，現在 '+box.height);
  // Keep the preview API, board, media and permissions real. Intercept
  // only the agenda minute clock so a boundary cannot race a slow CI run.
  await h.evaluate(()=>{
    const old=WOS.api, schedule=window.setTimeout, clear=window.clearTimeout;
    const timers=new Map();
    const audit=window.agendaAudit={reads:0,hold:false,delayed:false,signal:null,burst(){
      for(let n=0;n<12;n++)window.dispatchEvent(new StorageEvent('storage',{key:'warmth.local.widget-view.test'}));
    },pending:()=>timers.size, advance(){
      for(const [key,fn] of [...timers]){window.clearTimeout(key); fn();}
    }};
    window.setTimeout=function(fn,ms,...args){
      if(fn?.name!=='read'||ms>60080||ms<80)return schedule.call(window,fn,ms,...args);
      const key=schedule.call(window,()=>{},120000);
      timers.set(key,fn);
      return key;
    };
    window.clearTimeout=function(key){timers.delete(key);return clear.call(window,key)};
    WOS.api=async function(path,...args){
      if(path!=='/api/core/widgets?preview=1')return old.call(this,path,...args);
      ++audit.reads;
      const res=await old.call(this,path,...args);
      if(audit.hold){
        audit.hold=false; audit.delayed=true; audit.signal=args[0]?.signal;
        await new Promise(resolve=>{audit.release=resolve});
      }
      return res;
    };
    audit.burst();
  });
  await h.waitForFunction(()=>agendaAudit.reads>=1 && document.querySelector('.wag-in [data-ag-ask]'));
  assert.deepEqual(await h.evaluate(()=>[agendaAudit.reads,agendaAudit.pending()]),[1,0],
    '未授權時合併刷新，不能啟動每分鐘讀取');
  await shot('ask');
  await wag('w2').locator('button').click();
  const dialog=h.locator('dialog.wag-dlg');
  await dialog.waitFor();await shot('confirm');
  await dialog.getByRole('button',{name:'先不要',exact:true}).click();
  // close 事件在下一輪才移除對話框。等清理完成後再核對權限和重新開啟。
  await dialog.waitFor({state:'detached'});
  assert.equal((await page.evaluate(async()=>(await(await fetch('/api/core/widgets')).json()).allowed.agenda)),false,'按「先不要」不能開');
  assert.deepEqual(await page.evaluate(async()=>(await(await fetch('/api/core/widgets?preview=1')).json()).data),{},'拒絕後預覽不能有內容');
  assert.ok(!(await h.locator('body').innerText()).includes('展覽'),'拒絕後不能顯示行程');
  await wag('w2').locator('button').click();await dialog.getByRole('button',{name:'允許',exact:true}).click();
  await dialog.waitFor({state:'detached'});
  await wag('w1').getByText(plan,{exact:true}).waitFor();
  assert.equal(await h.locator('.wag li b').count(),0,'標題要當文字放');
  const board=await page.evaluate(async()=>(await(await fetch('/api/core/widgets')).json()).board);
  assert.deepEqual(board.items,[...kept,{kind:'agenda',size:'m'}]);
  await wag('w3').locator('li').nth(3).waitFor();   // 三個小組件各自畫，等最後一個
  assert.equal(await wag('w1').locator('li').count(),3);assert.equal(await wag('w3').locator('li').count(),4);
  assert.ok(!(await h.locator('.wag').allInnerTexts()).join().includes(todo),'待辦另有權限');
  assert.match(await wag('w2').innerText(),/明天[\s\S]*14:30/);
  assert.match(await wag('w3').innerText(),/交報告[\s\S]*整天/);
  await shot('list');
  const beforeTick=await h.evaluate(()=>agendaAudit.reads);
  assert.equal(await h.evaluate(()=>agendaAudit.pending()),1);
  await h.evaluate(()=>agendaAudit.advance());
  await h.waitForFunction(()=>agendaAudit.pending()===1);
  assert.equal(await h.evaluate(()=>agendaAudit.reads),beforeTick+1,'三個行程小組件共用整分刷新');
  // 每一行都沒有撐破格子
  assert.deepEqual(await h.evaluate(()=>[...document.querySelectorAll('.wag-in')].filter(e=>!e.closest('x-dc')).map(e=>e.scrollHeight<=e.clientHeight+1&&e.scrollWidth<=e.clientWidth+1)),[true,true,true]);
  console.log('✓ 沒同意只顯示「允許顯示行程」；同意後補上看板卡片、三種尺寸照真的行程顯示，待辦不混進來');
  // 點小組件本身＝打開行事曆；離開主畫面，文字不留著
  const b=await wag('w1').boundingBox();await page.mouse.click(b.x+b.width/2,b.y+b.height/2);
  await page.waitForFunction(()=>WarmthOS.current==='Settings');
  await h.waitForFunction(()=>!agendaAudit.pending());
  await h.waitForFunction(()=>!/展覽|牙醫/.test([...document.querySelectorAll('.wag')].map(e=>e.innerText).join()));
  await page.evaluate(()=>WarmthOS.home());await wag('w1').getByText(plan,{exact:true}).waitFor();
  // 翻到第二頁看大尺寸
  await h.evaluate(()=>WOS.instance().setState({page:1}));await shot('large');await h.evaluate(()=>WOS.instance().setState({page:0}));
  // 編輯面板可以關掉
  await h.evaluate(()=>{const i=WOS.instance();i.setState({edit:true,wed:'w1'});});
  const sw=h.locator('[data-ag-sw]');await sw.waitFor();assert.equal(await sw.getAttribute('aria-checked'),'true');
  await sw.scrollIntoViewIfNeeded();await shot('edit');
  await h.evaluate(()=>{agendaAudit.hold=true;agendaAudit.advance()});
  await h.waitForFunction(()=>agendaAudit.delayed);
  await sw.click();
  await h.waitForFunction(()=>document.querySelector('[data-ag-sw]')?.getAttribute('aria-checked')==='false');
  assert.ok(!(await h.locator('body').innerText()).includes('展覽'));
  assert.equal((await page.evaluate(async()=>(await(await fetch('/api/core/widgets')).json()).allowed.agenda)),false);
  await h.waitForFunction(()=>document.querySelector('.wag-in [data-ag-ask]'));
  assert.equal(await h.evaluate(()=>agendaAudit.signal?.aborted),true);
  const late=await h.evaluate(async()=>{
    agendaAudit.release();
    await new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(resolve)));
    return [agendaAudit.pending(),document.body.innerText.includes('展覽')];
  });
  assert.deepEqual(late,[0,false],'過期預覽不能在撤權後重新顯示行程或重新啟動定時器');
  assert.deepEqual(errors,[]);
  console.log('✓ 點開行事曆、離開不留文字、編輯面板能關掉');
}catch(e){console.error(errors);process.env.AGENDA_SHOTS&&await shot('fail').catch(()=>{});throw e;}
finally{await browser.close();srv.close();}
