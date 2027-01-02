// 主畫面與「我的」只放真資料：天氣、TA 的近況、TA 的心情、徽章、在線狀態、小組件的範例標示。
// 用真的 SQLite（本機後端）和一個隔離的帳號；不連網、不需要 AI 服務。
//   PLAYWRIGHT_MODULE=/opt/node-tools/node_modules/playwright/index.mjs node tools/perf-test/home-widgets.e2e.mjs
//   HOME_WIDGETS_SHOTS=<資料夾>：另外存 390×844、820×1180 的空狀態與有資料的截圖
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {localBrowser} from '../check/browser-fixture.mjs';

const SHOTS=process.env.HOME_WIDGETS_SHOTS || '';
if (SHOTS) mkdirSync(SHOTS,{recursive:true});
const IDS={a:'hw_alpha_0001',b:'hw_bravo_0002',c:'hw_charl_0003'};
const WIDGETS={v:1,seq:30,list:[
  {id:'w1',k:'wx',sz:'m',p:0},
  {id:'w2',k:'status',sz:'m',p:0},
  {id:'w3',k:'mood',sz:'s',p:0},
  {id:'w4',k:'note',sz:'s',p:0,c:{text:'今天也要開心呀',paper:'line',tape:true}},
  {id:'w7',k:'wx',sz:'s',p:1},
  {id:'w8',k:'count',sz:'s',p:1,c:{t:'新霓市週年',d:'2027-01-20'}},
  {id:'w5',k:'todo',sz:'m',p:1,c:{items:[{t:'買牛奶',d:false},{t:'回沈硯的訊息',d:false},{t:'交房租',d:false}]}},
  {id:'w6',k:'quote',sz:'m',p:1,c:{text:''}}
]};

async function boot(viewport,{seed}) {
  const {browser,page,base,srv}=await localBrowser(viewport);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    sessionStorage.setItem('warmth.intro.session','1');
    for (const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_home_widgets',login:'tester',nick:'測試'})
    })) localStorage.setItem(key,value);
    // 記下主畫面對本機後端發的每個請求；徽章可以改成失敗或固定的回覆
    let original=window.fetch;
    window.seen=[]; window.badgeMode='';
    Object.defineProperty(window,'fetch',{configurable:true,get(){return original;},set(f){
      original=function measured(url,options){
        const path=typeof url==='string'?url:url?.url;
        if (window.__yuwenLocal && original===measured && typeof path==='string' && path.startsWith('/api/')) {
          seen.push((options?.method||'GET')+' '+path);
          if (path==='/api/home/badges' && badgeMode==='fail')
            return Promise.resolve(new Response('{"error":"測試：徽章讀取失敗"}',{status:500,headers:{'content-type':'application/json'}}));
          if (path==='/api/home/badges' && badgeMode==='mock')
            return Promise.resolve(new Response('{"chat":3,"unread":2,"incoming":null,"sent":null}',{status:200,headers:{'content-type':'application/json'}}));
        }
        return f.apply(this,arguments);
      };
    }});
  });
  const ready=async()=>{
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded',timeout:45000});
    await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000})
      .catch(e=>{console.log(errors);throw e;});
  };
  await ready();
  await page.evaluate(async({IDS,WIDGETS,seed})=>{
    const {db,now}=YWVecMemApp, at=now().getTime();
    db.setSetting('yw:initMode','chatted');
    db.setSetting('angel:sim',false);
    localStorage.setItem('warmth.home.widgets',JSON.stringify(WIDGETS));
    if (!seed) { await __yuwenLocal.flush(); return; }
    const d=now(), ymd=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
    db.tx(()=>{
      const add=(id,name,data,i)=>db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
        id,name,JSON.stringify({proactiveOff:true,growth:{enabled:false},...data}),at+i,at+i);
      add(IDS.a,'林知夏',{emotion:{showMood:true}},1);
      add(IDS.b,'周未眠',{emotion:{showMood:false}},2);
      add(IDS.c,'許星河',{emotion:{off:true}},3);
      // 今天已經排好的行程：A 是 AI 排的（沒有 source），B 是依作息排的（source local）；C 沒有行程
      db.run("INSERT OR REPLACE INTO daily(date,kind,ref,data) VALUES(?,'schedule',?,?)",ymd,IDS.a,
        JSON.stringify([{time:'00:00',activity:'整理書架',place:'書房',busy:false}]));
      db.run("INSERT OR REPLACE INTO daily(date,kind,ref,data) VALUES(?,'schedule',?,?)",ymd,IDS.b,
        JSON.stringify([{time:'00:00',activity:'值夜班',place:'醫院',busy:true,source:'local'}]));
    });
    // 天氣瓶存在這台裝置的天氣（城市＋一份剛抓到的預報）
    const t=Date.now(), day0=new Date(); day0.setHours(0,0,0,0);
    const D=k=>day0.getTime()+k*864e5;
    localStorage.setItem('warmth.bottle.v1',JSON.stringify({v:1,city:{name:'測試市',lat:25.03,lon:121.57},src:'real'}));
    localStorage.setItem('warmth.bottle.wx',JSON.stringify({'25.03,121.57':{at:t,seen:t,tried:t,fails:0,err:'',dust:null,dustAt:0,
      data:{off:-day0.getTimezoneOffset()*60,tz:'',cur:{t,temp:23.4,feels:23,hum:70,code:3,precip:0,wind:8,gust:12,cloud:80,isDay:1},hourly:[],
        daily:[{t:D(0),hi:26,lo:19,code:3},{t:D(1),hi:27,lo:20,code:61},{t:D(2),hi:24,lo:18,code:0},{t:D(3),hi:22,lo:17,code:2}]}}}));
    await __yuwenLocal.flush();
  },{IDS,WIDGETS,seed});
  await ready();
  const home=()=>page.frames().find(f=>f.url().includes('/Home.dc.html'));
  const frame=home();
  const text=id=>frame.locator('[data-wg="'+id+'"]').innerText();
  const wait=(fn,arg)=>frame.waitForFunction(fn,arg,{timeout:15000}).catch(async e=>{
    console.log(await frame.evaluate(()=>[...document.querySelectorAll('[data-wg]')].map(w=>w.dataset.wg+': '+w.innerText.replace(/\s+/g,' ')).join('\n')).catch(()=>''),
      await page.evaluate(()=>window.seen?.slice(-30)).catch(()=>''),errors);
    throw e;
  });
  return {browser,page,srv,frame,text,wait,errors};
}
async function shot(page,name,frame) {
  if (!SHOTS) return;
  await page.waitForTimeout(700);
  await page.screenshot({path:join(SHOTS,name+'.png')});
  if (!frame) return;
  // 第二頁：小尺寸的天氣、倒數日、待辦、文字
  await frame.evaluate(()=>WOS.instance().setState({page:1}));
  await page.waitForTimeout(900);
  await page.screenshot({path:join(SHOTS,name+'-p2.png')});
  await frame.evaluate(()=>WOS.instance().setState({page:0}));
  await page.waitForTimeout(500);
}
async function openMe(page,frame) {
  await frame.evaluate(()=>WOS.go('Settings'));
  await page.waitForFunction(()=>[...document.querySelectorAll('iframe')].some(f=>/Settings\.dc\.html/.test(f.src) && f.contentWindow?.WOS?.instance?.()),null,{timeout:20000});
  const me=page.frames().find(f=>f.url().includes('/Settings.dc.html'));
  await me.waitForFunction(()=>!!WOS.instance(),null,{timeout:15000});
  return me;
}
const result={};

// ---------- 空狀態：沒有角色、天氣瓶還沒有資料 ----------
{
  const {browser,page,srv,frame,text,wait,errors}=await boot({width:390,height:844},{seed:false});
  try {
    await wait(()=>!!WOS.instance()?.wosPhone && WOS.instance().wosPhone.status!=='loading');
    const roles=await page.evaluate(()=>YWVecMemApp.db.get("SELECT COUNT(*) n FROM characters WHERE kind<>'npc'").n);
    await wait(()=>!/讀取中/.test(document.querySelector('[data-wg="w1"]')?.innerText||'讀取中'));
    const wx=await text('w1'), st=await text('w2'), md=await text('w3');
    result.empty={roles,wx,st,md};
    for (const fake of ['新霓市','小雨','晴朗','16°','22°','19°']) assert.ok(!wx.includes(fake),'空的天氣不能有假資料：'+fake);
    assert.match(wx,/還沒有天氣資料|還沒選城市|天氣服務|連不上/);
    if (!roles) {
      assert.match(st,/還沒有角色/); assert.match(st,/建立角色後就會出現/);
      assert.match(md,/還沒有角色/);
    }
    for (const demo of ['沈硯','江逾白','顧聞舟','睡著了','在事務所畫圖']) assert.ok(!st.includes(demo) && !md.includes(demo),'不放設計稿的示範角色：'+demo);
    // 新增的便條、文字是空的，不放假句子
    const blank=await frame.evaluate(()=>{ const i=WOS.instance(); return [i.wDefCfg('note').text,i.wDefCfg('quote').text,i.wDefCfg('count').t,i.wDefCfg('todo').items.length]; });
    assert.deepEqual(blank,['','','',0]);
    assert.match(await text('w6'),/還沒有文字/);
    await shot(page,'home-empty-390',frame);
    const me=await openMe(page,frame);
    await me.locator('.sh-cat[data-cat="friends"]').click();
    // 載入中和載入失敗也會顯示 .me-empty，要等「好友與關係」真正顯示結果。
    const friends=me.locator('#stmain.sh-mode-f .me-pane.sh-on[data-pane=friends]');
    if (!roles) await friends.getByText('還沒有好友',{exact:true}).waitFor();
    else await friends.locator('.me-frow').first().waitFor();
    const meText=await friends.innerText();
    for (const demo of ['沈硯','江逾白','顧聞舟','陌生帳號']) assert.ok(!meText.includes(demo),'「我的」不放示範名單：'+demo);
    if (!roles) assert.match(meText,/還沒有好友/);
    await shot(page,'me-empty-390');
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); srv.close(); }
}

// ---------- 有資料：3 位角色、2 份行程、天氣瓶的天氣 ----------
{
  const {browser,page,srv,frame,text,wait,errors}=await boot({width:390,height:844},{seed:true});
  try {
    await wait(()=>WOS.instance()?.wosPhone?.status==='ready' && Object.keys(WOS.instance().WHO).length===3);
    // 天氣：天氣瓶的資料，不是寫死的新霓市
    await wait(()=>/測試市/.test(document.querySelector('[data-wg="w1"]')?.innerText||''));
    const wx=await text('w1');
    assert.match(wx,/23°/); assert.match(wx,/高 26° 低 19°/); assert.match(wx,/明天/); assert.match(wx,/27°/);
    for (const fake of ['新霓市','小雨 ','16°']) assert.ok(!wx.includes(fake),'天氣不能有假資料：'+fake);
    // 同步：真的問天氣瓶（剛更新過就說等一下），不會換成另一筆假天氣
    await frame.locator('[data-wg="w1"] button.wxs').click();
    await wait(()=>!WOS.instance().state.wxBusy && /天氣/.test(WOS.instance().state.toast?.text||''));
    result.syncToast=await frame.evaluate(()=>WOS.instance().state.toast.text);
    const wx2=await text('w1');
    assert.equal(wx2,wx,'按同步後天氣不會輪播');
    // 近況：已經排好的行程；C 沒有行程就說沒有
    await wait(()=>/整理書架/.test(document.querySelector('[data-wg="w2"]')?.innerText||'') && /今天還沒有行程/.test(document.querySelector('[data-wg="w2"]')?.innerText||''));
    const st=await text('w2');
    result.status=st;
    assert.match(st,/林知夏[\s\S]*整理書架 · 書房[\s\S]*AI 生成/);
    assert.match(st,/周未眠[\s\S]*值夜班 · 醫院[\s\S]*依資料整理/);
    assert.match(st,/許星河[\s\S]*今天還沒有行程/);
    // peek：主畫面只發 peek=1；沒有行程的 C 不會被排、不呼叫模型
    const peek=await page.evaluate(async id=>{
      const app=YWVecMemApp, streams=[], get=app.llm.get.bind(app.llm);
      app.llm.get=o=>{ const p=get(o); return new Proxy(p,{get(t,k){ if (k==='stream') return (...a)=>{ streams.push(o?.characterId||''); return t.stream(...a); }; const v=t[k]; return typeof v==='function'?v.bind(t):v; }}); };
      const rows=()=>app.db.get("SELECT COUNT(*) n FROM daily WHERE kind='schedule' AND ref=?",id).n;
      const before=rows();
      const r=await (await fetch('/api/characters/'+id+'/schedule?peek=1')).json();
      const after=rows(), peekStreams=streams.length;
      const full=await (await fetch('/api/characters/'+id+'/schedule')).json();   // 對照：不帶 peek 會排
      app.llm.get=get;
      return {before,after,today:r.today,peekStreams,made:rows(),fullToday:full.today.length,
        homeSchedule:seen.filter(p=>p.includes('/schedule')).filter(p=>!p.endsWith('?peek=1') && !p.includes('/'+id+'/schedule')).length};
    },IDS.c);
    result.peek=peek;
    assert.equal(peek.before,0); assert.equal(peek.after,0); assert.deepEqual(peek.today,[]); assert.equal(peek.peekStreams,0);
    assert.equal(peek.made,1,'對照組：不帶 peek 時會替 TA 排好今天'); assert.ok(peek.fullToday>0);
    assert.equal(peek.homeSchedule,0,'主畫面只用 peek=1 讀行程');
    // 心情：A 顯示情緒引擎的心情；B 設定不顯示心情；C 關掉情緒引擎
    const moodA=await page.evaluate(async id=>(await (await fetch('/api/characters/'+id+'/state')).json()).label,IDS.a);
    await wait(l=>(document.querySelector('[data-wg="w3"]')?.innerText||'').includes('現在 · '+l),moodA);
    const mdA=await text('w3');
    assert.match(mdA,/林知夏/); assert.match(mdA,/依資料整理/);
    const pick=async id=>frame.evaluate(id=>{ const i=WOS.instance(); const k=[...i.wosPhone.rows].find(([,c])=>c.id===id)[0]; i.wCfg('w3',{who:k}); },id);
    await pick(IDS.b);
    await wait(()=>/已設定不顯示心情/.test(document.querySelector('[data-wg="w3"]')?.innerText||''));
    const mdB=await text('w3');
    const labelB=await page.evaluate(async id=>(await (await fetch('/api/characters/'+id+'/state')).json()).label,IDS.b);
    assert.ok(!mdB.includes('現在 · ') && !mdB.includes('依資料整理') && !mdB.includes(labelB+'\n'),'showMood=false 時不顯示心情：'+mdB);
    await pick(IDS.c);
    await wait(()=>/沒有開啟心情功能/.test(document.querySelector('[data-wg="w3"]')?.innerText||''));
    result.mood={a:mdA,b:mdB};
    await pick(IDS.a);
    // 舊版塞的示範內容標「範例」；使用者自己的待辦不標
    assert.match(await text('w4'),/範例/);
    const todo=await text('w5');
    assert.match(todo,/買牛奶\s*範例/); assert.ok(!/交房租\s*範例/.test(todo));
    // 徽章：讀取失敗不放數字；回 3 和 2 就顯示 3 和 2；之後再失敗保留上一次的真數字
    const tiles=()=>frame.evaluate(()=>[...document.querySelectorAll('#dc-root a.app')].map(a=>a.getAttribute('aria-label')).filter(n=>/^(聊天|信箱|電話)/.test(n)));
    const bump=mode=>page.evaluate(mode=>{ window.badgeMode=mode; YWVecMemApp.bus.publish({type:'refresh',scope:'conversations'}); },mode);
    await bump('fail');
    await page.waitForFunction(()=>seen.filter(p=>p.endsWith('/api/home/badges')).length>=1);
    await frame.waitForTimeout(400);
    const failed=await tiles();
    result.badgeFail=failed;
    assert.ok(failed.every(n=>!/則通知/.test(n)),'徽章讀取失敗時沒有數字：'+failed);
    // 沒有寫死的 7、1：只會是之前真的讀到的數字（這裡是 0）或沒有
    assert.deepEqual(await frame.evaluate(()=>[WOS.instance().A.chat.badge||0,WOS.instance().A.mail.badge||0,WOS.instance().state.missed]),[0,0,0]);
    await bump('mock');
    await wait(()=>WOS.instance().A.chat.badge===3 && WOS.instance().A.mail.badge===2);
    const shown=await tiles();
    assert.ok(shown.includes('聊天，3 則通知') || !shown.some(n=>n.startsWith('聊天')),'聊天徽章是 3：'+shown);
    await bump('fail');
    await frame.waitForTimeout(400);
    assert.deepEqual(await frame.evaluate(()=>[WOS.instance().A.chat.badge,WOS.instance().A.mail.badge]),[3,2]);
    await page.evaluate(()=>{ window.badgeMode=''; });
    await shot(page,'home-seeded-390',frame);
    // 「我的」：在線狀態跟著 /api/proactive 的 mode，好友是真的名單
    const me=await openMe(page,frame),idn=me.locator('.me-idn');
    const says=re=>me.waitForFunction(r=>new RegExp(r).test(document.querySelector('.me-idn')?.innerText||''),re);
    const mode=()=>page.evaluate(()=>YWVecMemApp.db.getSetting('yw:initMode','all'));
    await says('在線');
    await idn.getByText('切換身份').click();
    const sw=page.locator('.wos-idn [data-x=online]');
    const set=v=>page.waitForFunction(v=>{const b=document.querySelector('.wos-idn [data-x=online]');return b?.getAttribute('aria-checked')===v && !b.disabled;},v);
    await set('true');
    await sw.click(); await set('false');
    assert.equal(await mode(),'none');
    await says('隱身');
    await shot(page,'me-hidden-390');
    await sw.click(); await set('true');
    assert.equal(await mode(),'chatted','回到在線時還原隱身前的選擇');
    await says('在線');
    await page.locator('.wos-idn .wos-inst-x').click();
    await page.waitForFunction(()=>!document.querySelector('.wos-idn'));
    // 別的地方改了（例如「誰可以主動找你」頁）：回來時照後端
    await page.evaluate(async()=>{ await fetch('/api/proactive',{method:'PUT',headers:{'content-type':'application/json'},body:'{"mode":"none"}'}); });
    await says('隱身');
    await me.locator('.sh-cat[data-cat="friends"]').click();
    // 分頁滑入期間已有 DOM，visibility 仍可能是 hidden。等指定好友真的可見，
    // 並核對每個識別碼對應的名字，不能只數包含其他角色的名單列。
    const friends=me.locator('#stmain.sh-mode-f .me-pane.sh-on[data-pane=friends]');
    for (const [id,n] of [[IDS.a,'林知夏'],[IDS.b,'周未眠'],[IDS.c,'許星河']]) {
      const label=friends.locator(`.me-frow[data-id="${id}"] b`);
      await label.waitFor({state:'visible'});
      assert.equal(await label.innerText(),n);
    }
    const names=await friends.innerText();
    assert.ok(!names.includes('陌生帳號'));
    await shot(page,'me-seeded-390');
    assert.deepEqual(errors,[]);
  } finally { await browser.close(); srv.close(); }
}

// ---------- iPad：820×1180 ----------
if (SHOTS) {
  for (const seed of [false,true]) {
    const {browser,page,srv,frame,wait}=await boot({width:820,height:1180},{seed});
    try {
      await wait(()=>!!WOS.instance()?.wosPhone && WOS.instance().wosPhone.status!=='loading');
      if (seed) await wait(()=>/整理書架/.test(document.querySelector('[data-wg="w2"]')?.innerText||''));
      const wide=await frame.evaluate(()=>document.documentElement.scrollWidth-document.documentElement.clientWidth);
      assert.ok(wide<=0,'沒有橫向捲動');
      await shot(page,'home-'+(seed?'seeded':'empty')+'-820',frame);
      await openMe(page,frame);
      await shot(page,'me-'+(seed?'seeded':'empty')+'-820');
    } finally { await browser.close(); srv.close(); }
  }
}
console.log(JSON.stringify(result));
console.log('home-widgets ok');

// Keep the launcher interactions in the desktop suite. Screenshot-only
// runs use the widget fixtures above. CDP touch is Chromium-specific.
if (!SHOTS) {
  await import('./home-folders.test.mjs');
  const {verifyHomeDrag}=await import('./home-drag.e2e.mjs');
  const touch=process.env.CHECK_WEBKIT!=='1';
  const failures=[];
  for (const options of [{},{touch},{touch,folder:true},{touch,search:true},{touch,flow:true}]) {
    try { await verifyHomeDrag(options); }
    catch (error) {
      console.error('Desktop gesture case',options,error);
      failures.push(error);
    }
  }
  if(failures.length)throw new AggregateError(failures,'Home drag failed');
}
