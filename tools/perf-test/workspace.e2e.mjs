// 個人工作空間（os/Workspace.html，2026-12-17）。真的 App（本機後端、真的 SQLite），不連網、不需要 AI 服務。
//   PLAYWRIGHT_MODULE=/opt/node-tools/node_modules/playwright/index.mjs node tools/perf-test/workspace.e2e.mjs
//   WORKSPACE_SHOTS=資料夾  存截圖（手機 390×844、iPad 820×1180，淺色和夜色）
// 走一遍：
//   1 空的時候每一塊照實說，沒有範例資料；最上面「今天」讀 /api/life/today
//   2 在畫面上新增待辦（寫進 /api/todos）；釘選一則備忘錄、一件待辦；重新整理之後兩個都還在（warmth.workspace.v1）
//   3 上鎖的備忘錄不列在挑選清單；釘選上限 24 項，滿了照實說
//   4 日記寫進 /api/life/journal；隨手記存在這台裝置；「TA 讀得到什麼」的開關寫 /api/life/share，只改按的那一項
//   5 切換身分：小號看不到主身分的釘選和隨手記，小號釘的存在自己的鍵，主身分的沒被動到；舊的 warmth.local.workspace.* 不動
//   6 iPad：存好的工作區（warmth.local.workspace.<帳號>.<名字>）在「布局」列出來，按下去照布局打開那幾個視窗；手機上只打開主視窗
//   7 兩種寬度：沒有左右捲動、按得到的東西至少 44px、沒有「他／她」
import assert from 'node:assert/strict';
import {mkdirSync} from 'node:fs';
import {join} from 'node:path';
import {localBrowser} from '../check/browser-fixture.mjs';

const SHOTS=process.env.WORKSPACE_SHOTS || '';
if (SHOTS) mkdirSync(SHOTS,{recursive:true});
const USER='u_workspace';
const sleep=ms=>new Promise(r=>setTimeout(r,ms));
let pass=0;
const ok=(cond,label,detail)=>{ assert.ok(cond,label+(detail===undefined?'':'：'+JSON.stringify(detail).slice(0,900))); pass++; console.log('  ✓ '+label); };

const NOTES={v:2,notes:[
  {id:'n_shop',title:'週末採買',blocks:[{t:'p',v:'牛奶、雞蛋、洗衣精'}],at:Date.now()-36e5},
  {id:'n_lock',title:'上鎖的那則',blocks:[{t:'p',v:'祕密內容不該出現'}],lock:true,at:Date.now()-72e5},
  {id:'n_idea',title:'',blocks:[{t:'p',v:'一句靈感：下雨天去書店'}],at:Date.now()-1e5}
]};

async function open(viewport) {
  const {browser,context,page,base,srv}=await localBrowser(viewport);
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(({user,origin})=>{
    if (window!==top || location.origin!==origin) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for (const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1','warmth.guide.offer.v1':'1',
      'warmth.create.auto':'off',yowen_session:JSON.stringify({id:user,login:'tester',nick:'測試'})})) if (localStorage.getItem(k)==null) localStorage.setItem(k,v);
  },{user:USER,origin:new URL(base).origin});
  const boot=async()=>{
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal && window.YWVecMemApp && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000})
      .catch(e=>{ console.log(errors); throw e; });
  };
  await boot();
  await page.evaluate(()=>{ YWVecMemApp.db.setSetting('yw:initMode','none'); YWVecMemApp.db.setSetting('angel:sim',false); });
  return {browser,context,page,base,srv,errors,boot};
}
const frameOf=(page,file)=>page.frames().find(f=>f.url().includes('/os/'+file));
// 從外殼打開工作空間，等到每一塊讀完（不在「讀取中」）
async function workspace(page) {
  await page.evaluate(()=>WarmthOS.nav('Workspace.html'));
  let fr=null;
  for (let i=0;i<150 && !fr;i++) { fr=frameOf(page,'Workspace.html'); if (!fr) await sleep(100); }
  ok(!!fr,'（準備）從外殼打開工作空間');
  await settled(fr);
  return fr;
}
const settled=fr=>fr.waitForFunction(()=>document.querySelector('[data-block="todos"] .ws-cb') && !document.querySelector('#ws .ws-wait')
  && !document.querySelector('[data-block="share"] [data-a="share"][disabled]'),null,{timeout:20000});
const api=(page,path,opt)=>page.evaluate(async([path,opt])=>{
  const r=await fetch(path,opt?{method:opt.method||'POST',headers:{'content-type':'application/json'},body:opt.body===undefined?undefined:JSON.stringify(opt.body)}:undefined);
  let j=null; try { j=await r.json(); } catch { j=null; }
  return {status:r.status,body:j};
},[path,opt||null]);
const blockText=(fr,k)=>fr.evaluate(k=>document.querySelector('[data-block="'+k+'"]')?.innerText||'',k);
const shot=async(page,name)=>{ if (SHOTS) { await sleep(400); await page.screenshot({path:join(SHOTS,name+'.png')}); } };
async function shots(page,fr,name) {
  if (!SHOTS) return;
  await fr.evaluate(()=>{ document.activeElement?.blur?.(); document.getElementById('ws-scroll').scrollTop=0; });
  await shot(page,name+'-light');
  await fr.evaluate(()=>{ document.getElementById('ws-scroll').scrollTop=document.getElementById('ws-scroll').scrollHeight*0.45; });
  await shot(page,name+'-light-mid');
  await fr.evaluate(()=>{ localStorage.setItem('warmth.ui.tone','night'); dispatchEvent(new StorageEvent('storage',{key:'warmth.ui.tone'})); document.getElementById('ws-scroll').scrollTop=0; });
  await fr.waitForFunction(()=>document.documentElement.classList.contains('wk-night'),null,{timeout:5000}).catch(()=>{});
  await shot(page,name+'-night');
  await fr.evaluate(()=>{ document.getElementById('ws-scroll').scrollTop=document.getElementById('ws-scroll').scrollHeight*0.45; });
  await shot(page,name+'-night-mid');
  await fr.evaluate(()=>{ localStorage.removeItem('warmth.ui.tone'); dispatchEvent(new StorageEvent('storage',{key:'warmth.ui.tone'})); document.getElementById('ws-scroll').scrollTop=0; });
}
// 沒有左右捲動、看得到的按鈕和輸入框至少 44px（開關 52×32 加上 ::after 的範圍，跟設定頁一樣算 +12）、文案沒有他／她
async function layout(fr) {
  return fr.evaluate(()=>{
    const root=document.getElementById('ws'), sc=document.getElementById('ws-scroll'), small=[];
    for (const el of root.querySelectorAll('button,input,textarea')) {
      if (el.closest('[hidden]') || el.closest('.ws-sheet:not(.on)')) continue;
      const r=el.getBoundingClientRect(); if (!r.width || !r.height) continue;
      const sw=el.classList.contains('wk-switch'), h=sw ? r.height+12 : r.height;
      if (r.width<43.5 || h<43.5) small.push((el.getAttribute('aria-label')||el.textContent||el.id).trim().slice(0,20)+' '+Math.round(r.width)+'×'+Math.round(r.height));
    }
    const text=root.innerText;
    return {hScroll:sc.scrollWidth-sc.clientWidth, docScroll:document.documentElement.scrollWidth-document.documentElement.clientWidth, small,
      pronoun:/[他她]/.test(text)};
  });
}

let code=0;
const run=async()=>{
  console.log('\n工作空間（手機 390×844）');
  const {browser,context,page,base,srv,errors,boot}=await open({width:390,height:844});
  try {
    // ---- 1 空的 ----
    let fr=await workspace(page);
    const today=(await api(page,'/api/life/today')).body;
    const hero=await fr.evaluate(()=>document.getElementById('ws-hero').innerText);
    ok(hero.includes((new Date().getMonth()+1)+' 月 '+new Date().getDate()+' 日') && hero.includes(String(today.trackers.water)) && /今天還沒抽|完成了/.test(hero),'最上面「今天」：日期、喝水杯數＝/api/life/today、每日小事',{hero,trackers:today.trackers});
    ok(/還沒有待辦/.test(await blockText(fr,'todos')),'待辦空的：照實說');
    ok(/還沒有釘選/.test(await blockText(fr,'pins')),'釘選空的：照實說');
    ok(/沒有排定的安排/.test(await blockText(fr,'week')),'接下來 7 天空的：照實說');
    ok(/還沒有請 TA 提醒你的事/.test(await blockText(fr,'remind')),'TA 的提醒空的：照實說怎麼請 TA 提醒');
    ok(/還沒有存過工作區/.test(await blockText(fr,'layouts')),'布局：沒有存過工作區時照實說');
    ok(/還沒用過時光研究所/.test(await blockText(fr,'timelab')),'時光研究所沒用過：照實說');
    const sh0=await fr.evaluate(()=>[...document.querySelectorAll('[data-a="share"][data-k]')].map(b=>b.dataset.k+':'+b.getAttribute('aria-checked')));
    ok(JSON.stringify(sh0)===JSON.stringify(['todos:true','plans:false','journal:false','mood:false']),'TA 讀得到什麼：預設只開待辦',sh0);
    let lay=await layout(fr);
    ok(lay.hScroll<=0 && lay.docScroll<=0 && !lay.small.length && !lay.pronoun,'空的：沒有左右捲動、44px、沒有他／她',lay);
    await shots(page,fr,'workspace-390-empty');

    // ---- 2 新增待辦、釘選、重新整理後還在 ----
    await fr.fill('#ws-td-in','繳電話費');
    await fr.click('[data-f="todo"] .ws-add-b');
    await fr.waitForFunction(()=>[...document.querySelectorAll('[data-block="todos"] .ws-td-t')].some(e=>e.textContent==='繳電話費'));
    const row=await page.evaluate(()=>YWVecMemApp.db.get("SELECT id,created_by FROM todos WHERE title='繳電話費'"));
    ok(row && row.created_by==='user','畫面上新增的待辦寫進資料庫（和設定 › 待辦同一張表）',row);
    ok(await fr.inputValue('#ws-td-in')==='','成功新增待辦後清除已送出的標題');
    await fr.fill('#ws-td-in','未送出的下一件待辦');
    await page.evaluate(()=>{
      const {db,now}=YWVecMemApp, at=now().getTime();
      db.run("INSERT INTO todos(id,title,note,due_at,created_by,created_at) VALUES('td_ws_2','回覆房東的訊息','',?,'user',?)",at+2*36e5,at);
      YWVecMemApp.bus.publish({type:'refresh',scope:'todos'});
    });
    await fr.waitForFunction(()=>document.querySelectorAll('[data-block="todos"] .ws-td').length===2);
    ok(true,'後端發 refresh todos：開著的工作空間馬上出現');
    ok(await fr.inputValue('#ws-td-in')==='未送出的下一件待辦','新待辦到達時保留正在輸入的內容');
    await fr.click('[data-a="pin-todo"][data-id="'+row.id+'"]');
    ok(await fr.evaluate(id=>document.querySelector('[data-a="pin-todo"][data-id="'+id+'"]').getAttribute('aria-pressed'),row.id)==='true','按圖釘：待辦釘上了（aria-pressed）');
    ok(await fr.inputValue('#ws-td-in')==='未送出的下一件待辦','釘選不清空尚未送出的待辦');
    await fr.fill('#ws-td-in','');
    // 備忘錄（外殼和工作空間同一個網域、同一個身分：直接寫 warmth.notes，跟備忘錄存的格式一樣）
    await fr.evaluate(n=>localStorage.setItem('warmth.notes',JSON.stringify(n)),NOTES);
    await fr.click('[data-a="pick-note"]');
    await fr.waitForFunction(()=>document.getElementById('ws-sheet').classList.contains('on'));
    const pick=await fr.evaluate(()=>[...document.querySelectorAll('#ws-sheet-b [data-a="pin-note"]')].map(b=>b.dataset.id));
    ok(pick.includes('n_shop') && pick.includes('n_idea') && !pick.includes('n_lock'),'挑選備忘錄：上鎖的不列',pick);
    ok(!(await fr.evaluate(()=>document.getElementById('ws-sheet').innerText)).includes('祕密內容'),'上鎖的內容沒有出現在畫面上');
    await shot(page,'workspace-390-pick');
    await fr.click('#ws-sheet-b [data-a="pin-note"][data-id="n_shop"]');
    ok(await fr.evaluate(()=>document.querySelector('#ws-sheet-b [data-a="pin-note"][data-id="n_shop"]').getAttribute('aria-pressed'))==='true','挑選清單裡打勾');
    await fr.click('#ws-sheet-x');
    await fr.waitForFunction(()=>document.getElementById('ws-sheet').hidden);
    const pinsNow=await blockText(fr,'pins');
    ok(pinsNow.includes('週末採買') && pinsNow.includes('繳電話費'),'釘選區有那則備忘錄和那件待辦',pinsNow);
    const saved=await fr.evaluate(()=>JSON.parse(localStorage.getItem('warmth.workspace.v1')));
    ok(saved.v===1 && saved.pins.length===2 && saved.pins.some(p=>p.type==='note' && p.ref==='n_shop') && saved.pins.some(p=>p.type==='todo' && p.ref===row.id),'存在 warmth.workspace.v1 = {pins:[{type,ref}]}',saved);
    // 隨手記
    await fr.fill('#ws-s','門口的密碼 0420');
    await fr.evaluate(()=>document.getElementById('ws-s').blur());
    ok(await fr.evaluate(()=>JSON.parse(localStorage.getItem('warmth.workspace.v1')).scratch)==='門口的密碼 0420','隨手記存在這台裝置');
    // 重新整理
    await page.evaluate(()=>__yuwenLocal.flush());
    await boot();
    fr=await workspace(page);
    const pinsAfter=await blockText(fr,'pins');
    ok(pinsAfter.includes('週末採買') && pinsAfter.includes('繳電話費'),'重新整理之後：釘選的備忘錄和待辦都還在',pinsAfter);
    ok(await fr.evaluate(()=>document.getElementById('ws-s').value)==='門口的密碼 0420','重新整理之後：隨手記還在');
    // 點釘選的備忘錄：在備忘錄打開那一則
    await fr.click('[data-block="pins"] [data-a="note-open"][data-id="n_shop"]');
    let nf=null; for (let i=0;i<100 && !nf;i++) { nf=frameOf(page,'Notes.dc.html'); if (!nf) await sleep(100); }
    ok(!!nf,'點釘選的備忘錄：打開備忘錄');
    await page.evaluate(()=>WarmthOS.back && WarmthOS.back());
    await sleep(500);
    fr=await workspace(page);
    // 勾釘選區裡的待辦：資料庫記成做完，待辦區同步
    await fr.click('[data-block="pins"] [data-a="todo-tog"][data-id="'+row.id+'"]');
    await fr.waitForFunction(id=>document.querySelector('[data-block="pins"] [data-a="todo-tog"][data-id="'+id+'"]')?.getAttribute('aria-checked')==='true' && !document.querySelector('[data-block="todos"] [data-id="'+id+'"]'),row.id,{timeout:8000});
    ok(await page.waitForFunction(id=>YWVecMemApp.db.get('SELECT done_at FROM todos WHERE id=?',id).done_at!=null,row.id,{timeout:8000}).then(()=>true,()=>false),'在釘選區勾掉：資料庫記成做完、待辦區拿掉');

    // ---- 3 釘選上限 ----
    await fr.evaluate(()=>{ const d=JSON.parse(localStorage.getItem('warmth.workspace.v1')); while (d.pins.length<24) d.pins.push({type:'todo',ref:'gone_'+d.pins.length,at:1}); localStorage.setItem('warmth.workspace.v1',JSON.stringify(d)); dispatchEvent(new StorageEvent('storage',{key:'warmth.workspace.v1'})); });
    await fr.click('[data-a="pick-note"]');
    await fr.waitForFunction(()=>document.getElementById('ws-sheet').classList.contains('on'));
    await fr.click('#ws-sheet-b [data-a="pin-note"][data-id="n_idea"]');
    const full=await fr.evaluate(()=>JSON.parse(localStorage.getItem('warmth.workspace.v1')).pins.length);
    const toastText=await fr.waitForFunction(()=>/最多釘選 24 項/.test(document.querySelector('.wos-toast')?.textContent||''),null,{timeout:4000}).then(()=>true,()=>false);
    await shot(page,'workspace-390-full');
    ok(full===24 && toastText,'滿 24 項：不再加，照實說',{full});
    await fr.click('#ws-sheet-x');
    await fr.waitForFunction(()=>document.getElementById('ws-sheet').hidden);
    ok(/這件待辦已經不在了/.test(await blockText(fr,'pins')),'釘的待辦刪掉了：照實說，可以取消釘選');
    await fr.evaluate(()=>{ const d=JSON.parse(localStorage.getItem('warmth.workspace.v1')); d.pins=d.pins.filter(p=>!p.ref.startsWith('gone_')); localStorage.setItem('warmth.workspace.v1',JSON.stringify(d)); dispatchEvent(new StorageEvent('storage',{key:'warmth.workspace.v1'})); });
    fr=await workspace(page);
    ok(!/這件待辦已經不在了/.test(await blockText(fr,'pins')),'取消之後（別處改了 warmth.workspace.v1）：釘選區跟著變');

    // ---- 4 日記、TA 讀得到什麼 ----
    await fr.fill('#ws-j','今天把房間整理好了');
    await fr.click('[data-a="j-save"]');
    await fr.waitForFunction(()=>/已存/.test(document.getElementById('ws-j-st')?.textContent||''));
    const ymd=await fr.evaluate(()=>{ const d=new Date(), p=n=>String(n).padStart(2,'0'); return d.getFullYear()+'-'+p(d.getMonth()+1)+'-'+p(d.getDate()); });
    const jr=(await api(page,'/api/life/journal?month='+ymd.slice(0,7))).body;
    ok(jr.days.some(d=>d.date===ymd && d.note==='今天把房間整理好了'),'日記寫進 /api/life/journal',jr.days);
    await fr.click('[data-a="share"][data-k="journal"]');
    await fr.waitForFunction(()=>document.querySelector('[data-a="share"][data-k="journal"]').getAttribute('aria-checked')==='true' && !document.querySelector('[data-a="share"][disabled]'));
    let sh=(await api(page,'/api/life/share')).body;
    ok(sh.journal===true && sh.todos===true && sh.plans===false && sh.mood===false,'打開「日記」：後端只改這一項',sh);
    await fr.click('[data-a="share"][data-k="todos"]');
    await fr.waitForFunction(()=>document.querySelector('[data-a="share"][data-k="todos"]').getAttribute('aria-checked')==='false' && !document.querySelector('[data-a="share"][disabled]'));
    sh=(await api(page,'/api/life/share')).body;
    ok(sh.todos===false && sh.journal===true,'關掉「待辦」：跟設定 › 待辦與行事曆是同一個開關',sh);
    await api(page,'/api/life/share',{method:'PUT',body:{todos:true}});
    await fr.waitForFunction(()=>document.querySelector('[data-a="share"][data-k="todos"]').getAttribute('aria-checked')==='true',null,{timeout:8000});
    ok(true,'別的地方改了開關（refresh life:share）：工作空間跟著變');

    // ---- 有資料的樣子 ----
    await page.evaluate(()=>{
      const {db,now}=YWVecMemApp, at=now().getTime();
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('ws_c','林知夏','custom',?,?,?)",JSON.stringify({proactiveOff:true,growth:{enabled:false}}),at,at);
      db.run("INSERT INTO plans(id,character_id,title,repeat,time,active,created_at) VALUES('pl_ws','ws_c','睡前伸展','daily','22:30',1,?)",at);
      db.run("INSERT INTO todos(id,title,note,due_at,created_by,created_at) VALUES('td_ws_3','練習口琴','',NULL,'ws_c',?)",at);
      YWVecMemApp.bus.publish({type:'refresh',scope:'all'});
    });
    await fr.evaluate(()=>{
      const d=new Date(), k=d.getFullYear()+'-'+String(d.getMonth()+1).padStart(2,'0')+'-'+String(d.getDate()).padStart(2,'0');
      localStorage.setItem('warmth.mood.v1',JSON.stringify({v:1,days:{[k]:{mood:0,note:'晴天',lock:false,at:Date.now()}}}));
      dispatchEvent(new StorageEvent('storage',{key:'warmth.mood.v1'}));
    });
    await fr.waitForFunction(()=>/睡前伸展/.test(document.querySelector('[data-block="remind"]')?.innerText||'') && /TA（林知夏）幫你加的/.test(document.querySelector('[data-block="todos"]')?.innerText||''),null,{timeout:10000});
    ok(/林知夏會傳訊息/.test(await blockText(fr,'remind')),'TA 的提醒：列出你請 TA 盯的計畫和是哪一位');
    ok(/TA（林知夏）幫你加的/.test(await blockText(fr,'todos')),'待辦：TA 加的寫「TA（名字）幫你加的」');
    fr=await workspace(page);
    ok(/今天：/.test(await blockText(fr,'mood')),'心情：讀心情日曆的今天',await blockText(fr,'mood'));
    lay=await layout(fr);
    ok(lay.hScroll<=0 && lay.docScroll<=0 && !lay.small.length && !lay.pronoun,'有資料：沒有左右捲動、44px、沒有他／她',lay);
    await shots(page,fr,'workspace-390-filled');

    // ---- 5 切換身分 ----
    const raw=await context.newPage();
    await raw.route(base+'/raw-storage',r=>r.fulfill({contentType:'text/html',body:'<!doctype html><title>raw</title>'}));
    raw.on('pageerror',e=>errors.push(e.message));
    await raw.goto(base+'/raw-storage');   // 這一頁沒有 yw-idn：看得到真正的鍵
    await raw.evaluate(u=>localStorage.setItem('warmth.local.workspace.'+encodeURIComponent(u)+'.舊的範本',JSON.stringify({mode:'',items:[{page:'Notes'}],active:'Notes'})),USER);
    const before=await raw.evaluate(()=>localStorage.getItem('warmth.workspace.v1'));
    const asIdn=active=>raw.evaluate(({user,active})=>{
      localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({user:{id:user},access_token:'x'}));
      localStorage.setItem('yw.idn',JSON.stringify({acct:user,active,origin:'main',list:[{identity_id:'main',status:'active',is_origin:true},{identity_id:'side',status:'active'}]}));
    },{user:USER,active});
    const standalone=async()=>{
      const p=await context.newPage();
      p.on('pageerror',e=>errors.push(e.message));
      await p.goto(base+'/os/Workspace.html',{waitUntil:'domcontentloaded'});
      await p.waitForFunction(()=>document.querySelector('[data-block="pins"] .ws-cb')?.textContent,null,{timeout:20000});
      return p;
    };
    await asIdn('side');
    await raw.evaluate(()=>localStorage.setItem('idn:side:warmth.notes',JSON.stringify({v:2,notes:[{id:'n_side',title:'小號的備忘錄',blocks:[],at:Date.now()}]})));
    let side=await standalone();
    ok(await side.evaluate(()=>YWIdn.scope)==='side','（準備）小號');
    const sidePins=await side.evaluate(()=>document.querySelector('[data-block="pins"]').innerText);
    ok(/還沒有釘選/.test(sidePins) && !sidePins.includes('週末採買'),'小號：看不到主身分的釘選',sidePins);
    ok(await side.evaluate(()=>document.getElementById('ws-s').value)==='','小號：看不到主身分的隨手記');
    ok(/要從餘溫主畫面打開/.test(await side.evaluate(()=>document.querySelector('[data-block="todos"]').innerText)),'單獨打開（沒有外殼）：待辦這類要後端的照實說');
    await side.click('[data-a="pick-note"]');
    await side.waitForFunction(()=>document.getElementById('ws-sheet').classList.contains('on'));
    const sidePick=await side.evaluate(()=>[...document.querySelectorAll('#ws-sheet-b [data-a="pin-note"]')].map(b=>b.dataset.id));
    ok(JSON.stringify(sidePick)==='["n_side"]','小號：挑選清單只有小號自己的備忘錄',sidePick);
    await side.click('#ws-sheet-b [data-a="pin-note"][data-id="n_side"]');
    await side.close();
    const keys=await raw.evaluate(()=>({main:localStorage.getItem('warmth.workspace.v1'),side:JSON.parse(localStorage.getItem('idn:side:warmth.workspace.v1')),
      legacy:Object.keys(localStorage).filter(k=>k.startsWith('warmth.local.workspace.'))}));
    ok(keys.main===before,'主身分的 warmth.workspace.v1 沒被動到');
    ok(keys.side && keys.side.pins.length===1 && keys.side.pins[0].ref==='n_side','小號釘的存在 idn:side:warmth.workspace.v1',keys.side);
    ok(keys.legacy.length===1,'舊的 warmth.local.workspace.* 原樣留著',keys.legacy);
    await asIdn('main');
    const main=await standalone();
    const mainPins=await main.evaluate(()=>document.querySelector('[data-block="pins"]').innerText);
    ok(mainPins.includes('週末採買') && !mainPins.includes('小號的備忘錄'),'回到主身分：看到自己的釘選，看不到小號的',mainPins);
    await main.close();
    await raw.evaluate(()=>{ localStorage.removeItem('yw.idn'); localStorage.removeItem('yowen_supabase_auth_v1'); });
    await raw.close();

    // ---- 手機上的布局：只打開主視窗 ----
    await boot();
    fr=await workspace(page);
    const phoneLays=await fr.evaluate(()=>[...document.querySelectorAll('[data-a="layout"]')].map(b=>b.dataset.name));
    ok(phoneLays.includes('舊的範本'),'手機：存好的工作區列在「布局」',phoneLays);
    await fr.click('[data-a="layout"][data-name="舊的範本"]');
    nf=null; for (let i=0;i<100 && !nf;i++) { nf=frameOf(page,'Notes.dc.html'); if (!nf) await sleep(100); }
    ok(!!nf,'手機：按下去打開工作區的主視窗（備忘錄）');
    assert.deepEqual(errors,[],'沒有頁面錯誤');
  } finally { await browser.close(); srv.close(); }

  // ---- 6 iPad：照布局打開 ----
  console.log('\n工作空間（iPad 820×1180）');
  const ipad=await open({width:820,height:1180});
  try {
    const {page}=ipad;
    await page.evaluate(u=>{
      localStorage.setItem('warmth.local.workspace.'+encodeURIComponent(u)+'.讀書',JSON.stringify({mode:'cols',items:[{page:'Notes'},{page:'Clock'}],active:'Notes'}));
      localStorage.setItem('warmth.notes',JSON.stringify({v:2,notes:[{id:'n_a',title:'讀書計畫',blocks:[{t:'p',v:'第三章'}],at:Date.now()}]}));
    },USER);
    let fr=await workspace(page);
    const lays=await fr.evaluate(()=>[...document.querySelectorAll('[data-a="layout"]')].map(b=>({n:b.dataset.name,t:b.innerText})));
    ok(lays.length===1 && lays[0].n==='讀書' && /備忘錄、時鐘/.test(lays[0].t) && /已保存/.test(lays[0].t),'iPad：存好的工作區列出名字、裡面的 App、已保存',lays);
    let lay=await layout(fr);
    ok(lay.hScroll<=0 && lay.docScroll<=0 && !lay.small.length && !lay.pronoun,'iPad：沒有左右捲動、44px、沒有他／她',lay);
    await shots(page,fr,'workspace-820');
    await fr.click('[data-a="layout"][data-name="讀書"]');
    await page.waitForFunction(()=>{
      const f=[...document.querySelectorAll('iframe')].map(x=>x.src);
      return f.some(s=>s.includes('/os/Notes.dc.html')) && f.some(s=>s.includes('/os/Clock.dc.html')) && document.querySelectorAll('.wos-tiled').length===2;
    },null,{timeout:15000});
    ok(true,'套用布局：備忘錄和時鐘並排打開（兩個視窗 wos-tiled）');
    await shot(page,'workspace-820-layout');
    const tpl=await page.evaluate(u=>JSON.parse(localStorage.getItem('warmth.local.workspace.'+encodeURIComponent(u)+'.讀書')),USER);
    ok(tpl.mode==='cols' && tpl.items.length===2,'範本沒有被改',tpl);
    assert.deepEqual(ipad.errors,[],'沒有頁面錯誤');
  } finally { await ipad.browser.close(); ipad.srv.close(); }
  console.log('\n✓ workspace.e2e：'+pass+' 項');
};
try { await run(); } catch (e) { console.error('✗',e?.message||e); code=1; }
process.exit(code);
