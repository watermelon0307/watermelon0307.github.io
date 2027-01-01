// 通知中心與控制中心（os/notify-center.js、os/island.js、os/statusbar.js，2026-12-17）。
// 真的本機 SQLite 後端、隔離的帳號；不連網、不需要 AI 服務。通知都是後端真的事件與資料（訊息、待辦、靈動島的計時器），沒有範例。
//   PLAYWRIGHT_MODULE=/opt/node-tools/node_modules/playwright/index.mjs node tools/perf-test/notify-center.e2e.mjs
//   NOTIFY_SHOTS=<資料夾>：另存 390×844、820×1180 的空狀態、有通知、控制中心截圖
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {localBrowser} from '../check/browser-fixture.mjs';

const SHOTS=process.env.NOTIFY_SHOTS || '';
if (SHOTS) mkdirSync(SHOTS,{recursive:true});
const KEY='warmth.local.notify.v1';

async function boot(viewport,user) {
  const env=await localBrowser(viewport,[],{mobileTouch:true});
  const {page}=env;
  env.errors=[];
  page.on('pageerror',e=>env.errors.push(e.message));
  await page.addInitScript(u=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    sessionStorage.setItem('warmth.intro.session','1');
    for (const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:localStorage.getItem('yowen_nc_test_user')||u,login:'tester',nick:'測試'})
    })) localStorage.setItem(key,value);
  },user);
  await page.goto(env.base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await ready(page);
  if (env.browser.browserType().name()==='chromium') env.cdp=await env.context.newCDPSession(page);
  return env;
}
async function ready(page) {
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible && window.WarmthNotify && window.WarmthIsland,null,{timeout:60000});
  await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    await __yuwenLocal.flush();
  });
}
const home=page=>page.frames().find(f=>f.url().includes('/Home.dc.html'));
async function pillReady(page) {
  const f=home(page);
  await f.waitForFunction(()=>{const p=document.getElementById('ync');return p && !p.hidden && p.getBoundingClientRect().width>40;},null,{timeout:15000});
  return f;
}
const ncOpen=page=>page.evaluate(()=>!!window.WarmthNotify?.isOpen() && !document.getElementById('wos-nc').hidden);
async function waitOpen(page,view) {
  await page.waitForFunction(v=>WarmthNotify.isOpen() && WarmthNotify.view===v && !document.getElementById('wos-nc').hidden &&
    Math.abs(document.querySelector('.wos-nc-sheet').getBoundingClientRect().top)<2,view,{timeout:8000});
}
async function waitClosed(page) { await page.waitForFunction(()=>!WarmthNotify.isOpen() && document.getElementById('wos-nc').hidden,null,{timeout:8000}); }
async function touchDrag(env,from,to,steps=10) {
  const {cdp,page}=env;
  // Playwright WebKit has no CDP input session. Exercise real hit-testing,
  // pointer capture and the same drawer with its native mouse sequence.
  if (!cdp) {
    await page.mouse.move(...from);
    await page.mouse.down();
    try {
      for (let i=1;i<=steps;i++) {
        await page.mouse.move(from[0]+(to[0]-from[0])*i/steps,from[1]+(to[1]-from[1])*i/steps);
        await page.waitForTimeout(16);
      }
    } finally { await page.mouse.up(); }
    return;
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchStart',touchPoints:[{x:from[0],y:from[1]}]});
  for (let i=1;i<=steps;i++) {
    await cdp.send('Input.dispatchTouchEvent',{type:'touchMove',touchPoints:[{x:from[0]+(to[0]-from[0])*i/steps,y:from[1]+(to[1]-from[1])*i/steps}]});
    await new Promise(r=>setTimeout(r,16));
  }
  await cdp.send('Input.dispatchTouchEvent',{type:'touchEnd',touchPoints:[]});
}
// 版面：沒有左右捲動、每個按鈕至少 44px（比 44 小的看得見部分，用透明的觸控範圍補足）
async function layout(page,label) {
  const r=await page.evaluate(()=>{
    const root=document.getElementById('wos-nc'), out=[];
    const over=[document.documentElement,...root.querySelectorAll('.wos-nc-pane:not([hidden])')].filter(el=>el.scrollWidth>el.clientWidth+1).map(el=>el.className||el.tagName);
    for (const b of root.querySelectorAll('button')) {
      const rc=b.getBoundingClientRect();
      if (!rc.width || b.closest('[hidden]')) continue;
      if (rc.height>=44 && rc.width>=44) continue;
      // 補上的觸控範圍：上下 ±5px 仍點得到同一顆
      const cx=rc.left+rc.width/2, hit=y=>document.elementFromPoint(cx,y)?.closest('button')===b;
      const top=rc.top-(44-rc.height)/2+1, bottom=rc.bottom+(44-rc.height)/2-1;
      if (rc.width>=44 && hit(top) && hit(bottom)) continue;
      out.push((b.getAttribute('aria-label')||b.textContent).trim().slice(0,20)+' '+Math.round(rc.width)+'×'+Math.round(rc.height));
    }
    return {over,small:out,body:document.body.scrollWidth-innerWidth};
  });
  assert.deepEqual(r.over,[],label+'：沒有左右捲動');
  assert.ok(r.body<=0,label+'：頁面沒有變寬');
  assert.deepEqual(r.small,[],label+'：按鈕至少 44px');
}
async function seed(page) {
  return page.evaluate(async()=>{
    const {db,now,bus}=YWVecMemApp,at=now().getTime();
    const ch=(id,name)=>db.run("INSERT OR IGNORE INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",id,name,JSON.stringify({proactiveOff:true}),at,at);
    ch('nc_yan','沈硯'); ch('nc_sun','日光');
    const conv=(id,c)=>db.run("INSERT OR IGNORE INTO conversations(id,type,title,members,settings,created_at,last_message_at) VALUES(?,'direct','',?,'{}',?,?)",id,JSON.stringify([c]),at,at);
    conv('nc_cv_yan','nc_yan'); conv('nc_cv_sun','nc_sun');
    await __yuwenLocal.flush();
    return at;
  });
}
// 跟後端 Et() 一樣：寫進 messages、發 message 事件
async function say(page,id,conv,sender,content) {
  await page.evaluate(([id,conv,sender,content])=>{
    const {db,now,bus}=YWVecMemApp,t=now().getTime();
    db.run("INSERT INTO messages(id,conversation_id,variant,sender,kind,content,meta,created_at) VALUES(?,?,0,?,'text',?,'{}',?)",id,conv,sender,content,t);
    db.run("UPDATE conversations SET last_message_at=? WHERE id=?",t,conv);
    bus.publish({type:'message',message:{id,conversationId:conv,turnId:null,variant:0,sender,kind:'text',content,meta:{},createdAt:t}});
  },[id,conv,sender,content]);
}
// 跟後端 PiA()（TA 的 add_todo 工具）一樣：寫進 todos、發 refresh todos 事件
async function taTodo(page,id,title,by) {
  await page.evaluate(([id,title,by])=>{
    const {db,now,bus}=YWVecMemApp,t=now().getTime();
    db.run("INSERT INTO todos(id,title,note,due_at,created_by,created_at) VALUES(?,?,?,?,?,?)",id,title,'',t+86400000,by,t);
    bus.publish({type:'refresh',scope:'todos'});
  },[id,title,by]);
}
// 通知是延遲 120ms 才寫進 localStorage：等到筆數對了再看
const storedLen=(page,n)=>page.waitForFunction(([k,n])=>(JSON.parse(localStorage.getItem(k)||'null')?.list||[]).length===n,[KEY,n],{timeout:5000});
const stored=page=>page.evaluate(k=>JSON.parse(localStorage.getItem(k)||'null'),KEY);
const shot=async(page,name)=>{ if (SHOTS) await page.screenshot({path:join(SHOTS,name+'.png')}); };

// ================================================================ 手機 390×844
{
  const env=await boot({width:390,height:844},'u_nc_one');
  const {page}=env;
  try {
    // 1. 主畫面最上面的小膠囊：看得到、觸控範圍 44px、點下去打開空的通知中心
    const f=await pillReady(page);
    const pill=await f.evaluate(()=>{
      const out={};
      for (const b of document.querySelectorAll('#ync .ync-b')) {
        const r=b.getBoundingClientRect(), cx=r.left+r.width/2;
        out[b.dataset.v]={w:r.width,top:document.elementFromPoint(cx,r.top-7)?.closest('.ync-b')===b,bottom:document.elementFromPoint(cx,r.bottom+7)?.closest('.ync-b')===b,label:b.getAttribute('aria-label')};
      }
      return out;
    });
    for (const v of ['n','c']) assert.ok(pill[v].w>=44 && pill[v].top && pill[v].bottom,'膠囊的觸控範圍至少 44×44：'+JSON.stringify(pill[v]));
    assert.equal(pill.n.label,'通知中心');
    await shot(page,'phone-home');
    await f.locator('#ync .ync-n').click();
    await waitOpen(page,'n');
    await page.getByText('沒有通知',{exact:true}).waitFor();
    assert.match(await page.locator('#wos-nc .wos-nc-empty p').textContent(),/TA 傳訊息、打電話/);
    assert.equal(await page.locator('#wos-nc .wos-nc-card').count(),0,'沒有任何範例通知');
    assert.equal(await page.evaluate(()=>document.querySelector('.wos-win').inert),true,'底下的視窗暫時點不到');
    await layout(page,'手機空狀態');
    await shot(page,'phone-empty');
    await page.locator('#wos-nc .wos-nc-x').click();
    await waitClosed(page);
    assert.equal(await page.evaluate(()=>document.querySelector('.wos-win').inert),false,'收起後還原');

    // 2. 從主畫面頂端往下拉：左邊＝通知，右邊＝控制中心；往上滑收起；Esc 收起
    await touchDrag(env,[90,24],[90,420]);
    await waitOpen(page,'n');
    await touchDrag(env,[195,830],[195,300],8);   // 底部橫條往上滑
    await waitClosed(page);
    await touchDrag(env,[330,22],[330,460]);
    await waitOpen(page,'c');
    await page.keyboard.press('Escape');
    await waitClosed(page);
    // 拉一點點就放開：不打開
    await touchDrag(env,[90,24],[90,60],3);
    await page.waitForTimeout(600);
    assert.equal(await ncOpen(page),false,'拉太短不打開');
    // 中間下拉交給桌面搜尋，不能同時打開通知。收起搜尋再檢查新通知。
    await touchDrag(env,[200,520],[200,800]);
    const library=f.locator('.hl-pane');
    await library.locator('input').waitFor();
    assert.equal(await ncOpen(page),false,'從中間下滑只打開搜尋');
    await library.locator('.hl-close').click();
    await library.waitFor({state:'hidden'});
    await pillReady(page);

    // 3. 真的事件：TA 傳了三則訊息（兩段聊天）、TA 在聊天裡加了一個待辦
    await seed(page);
    await say(page,'nc_m1','nc_cv_yan','nc_yan','今天下班早一點嗎？我在樓下的書店等你。');
    await say(page,'nc_m2','nc_cv_yan','nc_yan','記得帶傘，晚上會下雨。');
    await say(page,'nc_m3','nc_cv_sun','nc_sun','早安！');
    await taTodo(page,'nc_td_1','週五前把報告交給主管','nc_yan');
    await page.waitForFunction(k=>{const s=JSON.parse(localStorage.getItem(k)||'null');return s && s.list.length===3 && s.list.every(e=>e.name);},KEY,{timeout:10000});
    let st=await stored(page);
    const yan=st.list.find(e=>e.key==='msg:nc_cv_yan');
    assert.equal(yan.n,2,'同一段聊天疊成一則');
    assert.equal(yan.text,'記得帶傘，晚上會下雨。');
    const todo=st.list.find(e=>e.kind==='todo');
    assert.deepEqual([todo.title,todo.charId,todo.name],['週五前把報告交給主管','nc_yan','沈硯']);
    // 你自己加的待辦不算通知
    await page.evaluate(()=>fetch('/api/todos',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({title:'自己的待辦'})}));
    await page.waitForTimeout(700);
    assert.equal((await stored(page)).list.length,3,'自己加的待辦不算');
    // 膠囊上寫新通知的則數
    await f.waitForFunction(()=>document.querySelector('#ync .ync-n b').textContent==='3' && document.getElementById('ync').classList.contains('has'));
    assert.equal(await f.locator('#ync .ync-n').getAttribute('aria-label'),'通知中心，3 則新通知');
    await f.locator('#ync .ync-n').click();
    await waitOpen(page,'n');
    await page.waitForFunction(()=>document.querySelectorAll('#wos-nc .wos-nc-card').length===3);
    const cards=await page.locator('#wos-nc .wos-nc-card').allTextContents();
    assert.ok(cards.some(t=>t.includes('沈硯 幫你加了待辦') && t.includes('週五前把報告交給主管') && t.includes('點一下打開和沈硯的聊天')),cards.join('|'));
    assert.ok(cards.some(t=>t.includes('沈硯') && t.includes('記得帶傘') && t.includes('共 2 則新訊息')),cards.join('|'));
    assert.ok(cards.some(t=>t.includes('日光') && t.includes('早安')),cards.join('|'));
    assert.equal(await page.evaluate(()=>WarmthNotify.count()),0,'打開就算看過了');
    await f.waitForFunction(()=>!document.getElementById('ync').classList.contains('has'));
    await layout(page,'手機有通知');
    await shot(page,'phone-filled');
    const caught=await page.locator('#wos-nc .wos-nc-card').first().evaluate(el=>{
      const send=(type,x)=>el.dispatchEvent(new PointerEvent(type,{pointerId:31,pointerType:'touch',
        clientX:x,clientY:300,isPrimary:true,bubbles:true,cancelable:true}));
      send('pointerdown',280);send('pointermove',190);
      const dx=()=>new DOMMatrixReadOnly(getComputedStyle(el).transform).e;
      const first=dx();
      send('pointercancel',190);
      const a=el.getAnimations().find(a=>a.transitionProperty==='transform');
      if (!a) throw Error('Missing notification card return');
      a.pause();a.currentTime=45;
      const before=dx();
      send('pointerdown',210);send('pointermove',184);
      const again=dx()-before;
      send('pointerup',184);
      return {first,before,again};
    });
    assert.ok(Math.abs(caught.first+90)<.5 && caught.before<-5 && Math.abs(caught.again+26)<.5,JSON.stringify(caught));
    await page.locator('#wos-nc .wos-nc-card').first().evaluate(el=>Promise.allSettled(el.getAnimations().map(a=>a.finished)));
    assert.equal(await page.locator('#wos-nc .wos-nc-card').count(),3);

    // 4. 點待辦通知：打開和沈硯的聊天（TA 是在那裡加的），那則通知拿掉
    await page.locator('#wos-nc .wos-nc-card',{hasText:'幫你加了待辦'}).locator('[data-a="open"]').click();
    await waitClosed(page);
    await page.waitForFunction(()=>WarmthOS.current==='Main' && WarmthIsland.viewing()==='nc_cv_yan',null,{timeout:20000});
    await storedLen(page,2);
    st=await stored(page);
    assert.equal(st.list.some(e=>e.kind==='todo'),false,'點過的通知拿掉');
    // 正在看的那段聊天：新訊息不記
    await say(page,'nc_m4','nc_cv_yan','nc_yan','我到了。');
    await page.waitForTimeout(600);
    assert.equal((await stored(page)).list.find(e=>e.key==='msg:nc_cv_yan').mid,'nc_m2','正在看的聊天不記新的');

    // 5. 回主畫面打開：沈硯那段已經在聊天裡讀過，自己拿掉；點日光那則打開日光的聊天
    // A native history traversal can finish after the home animation.
    // Hold that real traversal until the new drawer is already in front.
    await page.evaluate(()=>{
      const go=history.go;
      history.go=function(delta){
        delete history.go;
        window.finishHomeHistory=()=>go.call(history,delta);
      };
      WarmthOS.home();
    });
    await page.waitForFunction(()=>WarmthOS.current==='Home');
    await page.evaluate(()=>WarmthNotify.open('n'));
    await page.evaluate(()=>new Promise((resolve,reject)=>{
      if (!window.finishHomeHistory) return reject(new Error('missing home traversal'));
      const clock=setTimeout(()=>reject(new Error('home traversal did not finish')),3000);
      addEventListener('popstate',()=>{clearTimeout(clock);resolve();},{once:true});
      window.finishHomeHistory();
      delete window.finishHomeHistory;
    }));
    assert.ok(await ncOpen(page),'返回桌面的歷程延後送達，不能關掉剛打開的通知中心');
    await waitOpen(page,'n');
    await page.waitForFunction(()=>document.querySelectorAll('#wos-nc .wos-nc-card').length===1,null,{timeout:8000});
    assert.match(await page.locator('#wos-nc .wos-nc-card').textContent(),/日光/);
    await page.locator('#wos-nc .wos-nc-card [data-a="open"]').click();
    await waitClosed(page);
    await page.waitForFunction(()=>WarmthOS.current==='Main' && WarmthIsland.viewing()==='nc_cv_sun',null,{timeout:20000});
    await storedLen(page,0);

    // 6. 返回（iOS 左緣滑回、Android 返回鍵）：只收起通知中心，App 還在
    await page.evaluate(()=>WarmthNotify.open('c'));
    await waitOpen(page,'c');
    await page.goBack();
    await waitClosed(page);
    assert.equal(await page.evaluate(()=>WarmthOS.current),'Main','返回只收起面板');
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>WarmthOS.current==='Home');

    // 7. 靈動島：計時器時間到（時鐘不在畫面上）記一則；靈動島往下滑打開通知中心
    await page.evaluate(()=>WarmthIsland.timer.sync({run:true,total:60000,endAt:Date.now()+60000}));
    await page.waitForFunction(()=>{const m=document.querySelector('#wos-island .isl');return m && !m.classList.contains('gone') && m.getBoundingClientRect().width>100;});
    const isl=await page.evaluate(()=>{const r=document.querySelector('#wos-island .isl').getBoundingClientRect();return [r.left+r.width/2,r.top+r.height/2];});
    // 靈動島出現時膠囊讓到左邊（不重疊、還點得到）
    await f.waitForFunction(()=>{const p=document.getElementById('ync');return p.classList.contains('left') && !p.hidden;},null,{timeout:5000});
    // 靈動島有彈跳動畫：停在同一個位置之後才量（不然會量到半路衝出去的寬度）
    await page.evaluate(async()=>{const i=document.querySelector('#wos-island .isl');let last=-1,same=0;for(let n=0;n<240&&same<12;n++){const x=i.getBoundingClientRect().left;same=x===last?same+1:0;last=x;await new Promise(requestAnimationFrame);}});
    const gap=await page.evaluate(()=>{
      const f=[...document.querySelectorAll('.wos-win iframe')].find(x=>x.contentWindow.location.pathname.endsWith('/Home.dc.html')), fr=f.getBoundingClientRect();
      const p=f.contentDocument.getElementById('ync').getBoundingClientRect(), i=document.querySelector('#wos-island .isl').getBoundingClientRect();
      return {pillRight:fr.left+p.right, islLeft:i.left, pillBottom:fr.top+p.bottom, islTop:i.top};
    });
    assert.ok(gap.pillRight<=gap.islLeft || gap.pillBottom<=gap.islTop,'膠囊不被靈動島蓋住：'+JSON.stringify(gap));
    assert.equal(await f.evaluate(()=>{const p=document.getElementById('ync');return p.classList.contains('left')&&!p.hidden&&getComputedStyle(p).display!=='none';}),true,'靈動島展開後膠囊還在左邊');
    await shot(page,'phone-island');
    await touchDrag(env,isl,[isl[0],isl[1]+120],6);
    await waitOpen(page,'n');
    await page.keyboard.press('Escape');
    await waitClosed(page);
    await page.evaluate(()=>WarmthIsland.timer.sync({run:true,total:2000,endAt:Date.now()+800}));
    await page.waitForFunction(k=>(JSON.parse(localStorage.getItem(k)||'null')?.list||[]).some(e=>e.kind==='timer'),KEY,{timeout:8000});
    await page.evaluate(()=>{ document.querySelector('[data-a="timerstop"]')?.click(); WarmthIsland.timer.sync({run:false}); });
    await f.waitForFunction(()=>{const p=document.getElementById('ync');return !p.classList.contains('left') && !p.hidden;},null,{timeout:8000});

    // 8. 通知預覽「只顯示名字」：內容不寫進這台裝置
    await page.evaluate(()=>YWPreferences.save({preview:'name'}));
    await say(page,'nc_m5','nc_cv_yan','nc_yan','這是一段私密的話');
    await page.waitForFunction(k=>(JSON.parse(localStorage.getItem(k)||'null')?.list||[]).some(e=>e.mid==='nc_m5'),KEY);
    const raw=await page.evaluate(k=>localStorage.getItem(k),KEY);
    assert.ok(!raw.includes('私密'),'只顯示名字時不存內容');
    assert.equal((await stored(page)).list.find(e=>e.mid==='nc_m5').text,'傳了一則訊息');
    await page.evaluate(()=>WarmthNotify.open('n'));
    await waitOpen(page,'n');
    await page.getByText('「通知預覽」是「只顯示名字」，所以這裡不記訊息內容。').waitFor();
    await page.evaluate(()=>YWPreferences.save({preview:'full'}));

    // 9. 清除：× 一則、往左滑一則、全部清除要按兩次
    await say(page,'nc_m6','nc_cv_sun','nc_sun','午安');
    await page.waitForFunction(()=>document.querySelectorAll('#wos-nc .wos-nc-card').length===3);
    await page.locator('#wos-nc .wos-nc-card',{hasText:'計時器'}).locator('[data-a="del"]').click();
    await page.waitForFunction(()=>document.querySelectorAll('#wos-nc .wos-nc-card').length===2);
    const card=await page.locator('#wos-nc .wos-nc-card',{hasText:'午安'}).boundingBox();
    await touchDrag(env,[card.x+card.width-70,card.y+card.height/2],[card.x+20,card.y+card.height/2+4],8);
    await page.waitForFunction(()=>document.querySelectorAll('#wos-nc .wos-nc-card').length===1);
    assert.equal(await ncOpen(page),true,'往左滑清除時面板不收起、不打開聊天');
    await page.locator('#wos-nc [data-a="clear"]').click();
    await page.getByRole('button',{name:'確定清除 1 則'}).waitFor();
    await storedLen(page,1);
    await page.waitForTimeout(300);
    assert.equal((await stored(page)).list.length,1,'第一下只是確認');
    await page.getByRole('button',{name:'確定清除 1 則'}).click();
    await page.getByText('沒有通知',{exact:true}).waitFor();
    await storedLen(page,0);

    // 10. 控制中心：每個開關都改到真的設定（看 API／偏好設定讀回來的值）
    await page.locator('#wos-nc [role="tab"][data-v="c"]').click();
    const pauseTile=page.locator('#wos-nc [data-a="pause"]');
    await page.waitForFunction(()=>!document.querySelector('#wos-nc [data-a="pause"]').disabled);
    assert.equal(await pauseTile.getAttribute('aria-checked'),'false');
    await pauseTile.click();
    await page.waitForFunction(()=>document.querySelector('#wos-nc [data-a="pause"]').getAttribute('aria-checked')==='true');
    let api=await page.evaluate(()=>fetch('/api/autonomy/pause').then(r=>r.json()));
    assert.equal(api.paused,true,'暫停所有自主活動＝G1 的 /api/autonomy/pause');
    assert.equal(await page.evaluate(()=>YWVecMemApp.db.getSetting('yw:initMode')),'none');
    await page.locator('#wos-nc .wos-nc-status',{hasText:'所有自主活動都暫停了'}).waitFor();
    await pauseTile.click();
    await page.waitForFunction(()=>document.querySelector('#wos-nc [data-a="pause"]').getAttribute('aria-checked')==='false');
    api=await page.evaluate(()=>fetch('/api/autonomy/pause').then(r=>r.json()));
    assert.equal(api.paused,false,'恢復');
    // 別的地方（誰可以主動找你）暫停：控制中心跟著變（autonomy 事件）
    await page.evaluate(()=>fetch('/api/autonomy/pause',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({paused:true})}));
    await page.waitForFunction(()=>document.querySelector('#wos-nc [data-a="pause"]').getAttribute('aria-checked')==='true');
    await page.evaluate(()=>fetch('/api/autonomy/pause',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({paused:false})}));
    await page.waitForFunction(()=>document.querySelector('#wos-nc [data-a="pause"]').getAttribute('aria-checked')==='false');
    // 深夜勿擾
    const dnd=page.locator('#wos-nc [data-a="dnd"]');
    const before=await page.evaluate(()=>YWPreferences.notifications().dnd);
    assert.equal(await dnd.getAttribute('aria-checked'),String(before),'顯示現在的設定');
    await dnd.click();
    await page.waitForFunction(b=>YWPreferences.notifications().dnd===!b,before);
    assert.equal(await dnd.getAttribute('aria-checked'),String(!before));
    await dnd.click();
    await page.waitForFunction(b=>YWPreferences.notifications().dnd===b,before);
    // 主題
    await page.locator('#wos-nc [data-a="theme"]').click();
    await page.locator('#wos-nc [data-a="pick"][data-v="vapor"]').click();
    await page.waitForFunction(()=>WarmthOS.themeSetting==='vapor');
    await page.waitForFunction(()=>document.querySelector('#wos-nc [data-a="pick"][data-v="vapor"]').getAttribute('aria-checked')==='true');
    assert.match(await page.locator('#wos-nc [data-a="theme"]').textContent(),/蒸汽夢境/);
    await layout(page,'手機控制中心');
    await shot(page,'phone-control');
    await page.locator('#wos-nc [data-a="pick"][data-v="abyss"]').click();
    await page.waitForFunction(()=>WarmthOS.themeSetting==='abyss');
    // 「誰可以主動找你」打開真的頁面
    await page.locator('#wos-nc [data-a="proactive"]').click();
    await waitClosed(page);
    await page.waitForFunction(()=>WarmthOS.current==='Proactive',null,{timeout:15000});
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>WarmthOS.current==='Home');

    // 11. 「訊息通知」關掉：不記，空狀態說原因
    await page.evaluate(()=>YWPreferences.save({notify:false}));
    await say(page,'nc_m7','nc_cv_sun','nc_sun','晚安');
    await page.waitForTimeout(500);
    assert.equal((await stored(page)).list.length,0,'訊息通知關掉不記');
    await page.evaluate(()=>WarmthNotify.open('n'));
    await waitOpen(page,'n');
    await page.getByText(/「訊息通知」關著/).waitFor();
    await page.keyboard.press('Escape');
    await waitClosed(page);
    await page.evaluate(()=>YWPreferences.save({notify:true}));

    // 12. 減少動態：沒有動畫
    await page.emulateMedia({reducedMotion:'reduce'});
    const still=await page.evaluate(()=>{ WarmthNotify.open('n'); const s=document.querySelector('.wos-nc-sheet'); return {top:s.getBoundingClientRect().top,anims:s.getAnimations().length}; });
    assert.ok(Math.abs(still.top)<1 && still.anims===0,'減少動態時直接出現：'+JSON.stringify(still));
    await waitOpen(page,'n');
    assert.equal(await page.evaluate(()=>{
      WarmthNotify.close();
      return document.getElementById('wos-nc').hidden;
    }),true,'減少動態時直接收起');
    await page.emulateMedia({reducedMotion:'no-preference'});

    // 13. 上限 100 則：滿了拿掉最舊的，畫面照實說拿掉幾則
    await page.evaluate(k=>{
      const at=Date.now()-3600000, list=[];
      for (let i=0;i<100;i++) list.push({id:'msg:old'+i,kind:'msg',key:'msg:old'+i,convId:'old'+i,charId:'nc_sun',mid:'o'+i,mk:'text',at:at-i*1000,text:'舊的 '+i,priv:false,n:1,seen:true,name:'日光'});
      localStorage.setItem(k,JSON.stringify({v:1,list,dropped:0,todoAt:Date.now()}));
    },KEY);
    await page.goto(env.base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await ready(page);
    await say(page,'nc_m8','nc_cv_sun','nc_sun','新的一則');
    await page.waitForFunction(k=>JSON.parse(localStorage.getItem(k)).list[0].mid==='nc_m8',KEY);
    st=await stored(page);
    assert.equal(st.list.length,100);
    assert.equal(st.dropped,1);
    assert.equal(st.list.some(e=>e.mid==='o99'),false,'拿掉的是最舊的');
    await page.evaluate(()=>WarmthNotify.open('n'));
    await waitOpen(page,'n');
    await page.getByText('通知中心只留最近 100 則，更早的 1 則已經拿掉（訊息本身還在聊天裡）。').waitFor();
    await page.evaluate(()=>WarmthNotify.close(true));

    // 14. 讀不懂的舊資料：先另存 .bak 再重新開始
    await page.evaluate(k=>localStorage.setItem(k,'{壞掉'),KEY);
    await page.goto(env.base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await ready(page);
    // The shell can be ready before the deferred, lock-serialized write.
    // Check the original backup as soon as the primary entry changes.
    await page.waitForFunction(k=>localStorage.getItem(k)!=='{壞掉',KEY,{timeout:5000});
    assert.equal(await page.evaluate(k=>localStorage.getItem(k+'.bak'),KEY),'{壞掉');
    assert.deepEqual((await stored(page)).list,[]);
    await say(page,'nc_m9','nc_cv_sun','nc_sun','只屬於第一個帳號');
    await page.waitForFunction(k=>(JSON.parse(localStorage.getItem(k)||'null')?.list||[]).length===1,KEY);

    // 15. 身分隔離：換到另一個帳號看不到，換回來還在
    await page.evaluate(()=>localStorage.setItem('yowen_nc_test_user','u_nc_two'));
    await page.goto(env.base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await ready(page);
    assert.equal(await page.evaluate(()=>YWIdn.account),'u_nc_two');
    assert.deepEqual((await stored(page))?.list||[],[],'另一個帳號沒有第一個帳號的通知');
    await page.evaluate(()=>WarmthNotify.open('n'));
    await waitOpen(page,'n');
    await page.getByText('沒有通知',{exact:true}).waitFor();
    await page.evaluate(()=>WarmthNotify.close(true));
    await page.evaluate(()=>localStorage.setItem('yowen_nc_test_user','u_nc_one'));
    await page.goto(env.base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await ready(page);
    assert.equal(await page.evaluate(()=>YWIdn.account),'u_nc_one');
    assert.equal((await stored(page)).list[0].text,'只屬於第一個帳號','換回來還在');

    assert.deepEqual(env.errors,[]);
    console.log('notify-center phone: ok');
  } finally { await env.browser.close(); env.srv.close(); }
}

// ================================================================ 平板 820×1180
{
  const env=await boot({width:820,height:1180},'u_nc_tab');
  const {page}=env;
  try {
    const f=await pillReady(page);
    await shot(page,'tablet-home');
    await f.locator('#ync .ync-n').click();
    await waitOpen(page,'n');
    await page.getByText('沒有通知',{exact:true}).waitFor();
    await layout(page,'平板空狀態');
    await shot(page,'tablet-empty');
    await page.evaluate(()=>WarmthNotify.close(true));
    await seed(page);
    await say(page,'nc_t1','nc_cv_yan','nc_yan','今天下班早一點嗎？我在樓下的書店等你，順便幫你挑了一本新出的小說。');
    await say(page,'nc_t2','nc_cv_sun','nc_sun','早安！');
    await taTodo(page,'nc_td_t','週五前把報告交給主管','nc_yan');
    await page.waitForFunction(k=>(JSON.parse(localStorage.getItem(k)||'null')?.list||[]).filter(e=>e.name).length===3,KEY,{timeout:10000});
    await f.waitForFunction(()=>document.querySelector('#ync .ync-n b').textContent==='3');
    // 平板也能從頂端往下拉（右邊＝控制中心）
    await touchDrag(env,[700,22],[700,560]);
    await waitOpen(page,'c');
    await page.waitForFunction(()=>!document.querySelector('#wos-nc [data-a="pause"]').disabled);
    await page.locator('#wos-nc [data-a="theme"]').click();
    await page.waitForFunction(()=>[...document.querySelectorAll('#wos-nc .wos-nc-themes img')].every(i=>i.complete && i.naturalWidth>0),null,{timeout:10000});
    await layout(page,'平板控制中心');
    await shot(page,'tablet-control');
    await page.locator('#wos-nc [role="tab"][data-v="n"]').click();
    await page.waitForFunction(()=>document.querySelectorAll('#wos-nc .wos-nc-card').length===3);
    const w=await page.evaluate(()=>document.querySelector('#wos-nc .wos-nc-card').getBoundingClientRect().width);
    assert.ok(w<=560 && w>=500,'平板上內容欄最寬 560px：'+w);
    await layout(page,'平板有通知');
    await shot(page,'tablet-filled');
    assert.deepEqual(env.errors,[]);
    console.log('notify-center tablet: ok');
  } finally { await env.browser.close(); env.srv.close(); }
}
