/* 「我的」（os/Settings.dc.html＋os/me/*）：2026-12-25 起「我的」和「設定」是同一頁。
   真的 App、拋棄式資料：版面順序、舊連結、改名、好友、分組、桌面捷徑、身份底板的在線開關、搜尋、上一頁。 */
import assert from 'node:assert/strict';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { localBrowser } from './browser-fixture.mjs';
const SHOTS=process.env.SHOTS; if(SHOTS)mkdirSync(SHOTS,{recursive:true});
// 用法：node tools/check/me-page.e2e.mjs [390|820|1180]（沒給＝三種都跑）
const SIZES=[[390,844],[820,1180],[1180,820]].filter(([w])=>!process.argv[2]||+process.argv[2]===w);
for(const [w,h] of SIZES){
 const {browser,page:p,base:url,srv}=await localBrowser({width:w,height:h},[],{mobileTouch:true});
 try{
  const errs=[]; p.setDefaultTimeout(15000); p.on('pageerror',e=>errs.push(e.message));
  await p.addInitScript(()=>{if(window!==top)return;Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});try{sessionStorage.setItem('warmth.intro.session','1');for(const [k,v] of Object.entries({'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.create.auto':'off','warmth.guide.offer.v1':'1','warmth.beta.welcome.v1':'1','warmth.intro.v3':'1',yowen_session:JSON.stringify({id:'me_test',login:'fixture',nick:'小滿'})}))localStorage.setItem(k,v);}catch{}});
  await p.goto(url+'/index.html?from=intro',{waitUntil:'domcontentloaded',timeout:30000});
  await p.waitForFunction(()=>window.WarmthOS?.homeReady&&window.YWVecMemApp?.db,null,{timeout:30000});
  for(const name of ['林語晨','周以安'])await p.evaluate(async name=>{await fetch('/api/characters',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({name,data:{age:27,relation:'朋友',persona:'愛拍照的插畫師',growth:{enabled:false}}})});},name);
  const shot=async n=>{if(SHOTS){await p.waitForTimeout(500);await p.screenshot({path:join(SHOTS,`me-${w}-${n}.png`)});}};
  const wide=w>1000;

  // 舊的「我的」連結走到同一頁
  await p.evaluate(()=>WarmthOS.nav('Me.dc.html'));
  await p.waitForSelector('.wos-win.top.ready[data-page="Settings"]');
  const f=await (await p.waitForSelector('.wos-win.top.ready[data-page="Settings"] iframe')).contentFrame();
  await f.waitForSelector('#sthub .sh-cat[data-cat="help"]');
  assert.equal(await f.locator('#sthub h1').innerText(),'我的');
  assert.deepEqual(await f.locator('#sthub .sh-cat').evaluateAll(a=>a.map(x=>x.dataset.cat)),['friends','collect','desk','look','notify','companion','account','service','device','help']);
  assert.equal(await f.locator('#stlayer nav').count(),0,'沒有底部導覽');
  assert.ok(await f.locator('.me-exit').isVisible(),'左上角回得去');
  assert.equal(await p.locator('.wos-win.top .wos-crumb').isVisible(),false,'不重複放返回鍵');
  await f.locator('.me-exit').click(); await p.waitForFunction(()=>document.querySelector('.wos-win.top')?.dataset.page!=='Settings');
  await p.evaluate(()=>WarmthOS.nav('Settings.dc.html')); await p.waitForSelector('.wos-win.top.ready[data-page="Settings"]');
  await f.waitForFunction(()=>/2\s*好友/.test(document.querySelector('#sthub').innerText));
  await shot('hub');
  const open=async k=>{if(!wide&&await f.locator('.sh-back').isVisible())await f.locator('.sh-back').click();await f.locator('.sh-cat[data-cat="'+k+'"]').click();};
  // 每一類：不撐寬、每一列都點得到
  for(const k of ['collect','look','notify','companion','account','service','device','help']){
    await open(k);await p.waitForTimeout(350);
    const r=await f.evaluate(()=>{const m=document.querySelector('#stmain');return{over:m.scrollWidth-m.clientWidth,n:[...m.querySelectorAll('.row')].filter(x=>x.offsetParent).length,raw:[...m.querySelectorAll('.rt,.rs')].filter(x=>x.offsetParent&&/^(me|set|lang)\./.test(x.textContent)).map(x=>x.textContent)}});
    assert.ok(r.over<=1&&r.n>=3&&!r.raw.length,k+' '+JSON.stringify(r));
  }
  // 改名：個人主頁、首頁、身份三處一起換
  if(!wide)await f.locator('.sh-back').click();
  await f.locator('#sthub').getByText('編輯個人資料與主頁').click();
  await f.locator('[data-wos="p-name"]').click();
  await f.locator('.me-pane[data-pane=profile] form input').fill('阿落落');
  await f.locator('.me-pane[data-pane=profile] form').getByRole('button').last().click();
  await f.waitForFunction(()=>[...document.querySelectorAll('.me-name b')].every(x=>x.textContent==='阿落落')&&/阿落落/.test(document.querySelector('.me-idn').innerText));
  assert.equal((await p.evaluate(()=>JSON.parse(localStorage.getItem('warmth.profile')).name)),'阿落落');
  await shot('profile');
  // 好友：名單、資料卡、分組、黑名單
  await open('friends');
  await f.locator('.me-frow').first().click(); await f.locator('.ms-sbody .ms-quick button').first().waitFor(); await shot('friend');
  assert.equal(await f.evaluate(()=>WOS.handleBack()),true); await f.waitForFunction(()=>!document.querySelector('.ms-sbody')?.offsetParent);
  const seg=f.locator('.me-pane[data-pane=friends] .wk-seg button');
  await seg.nth(1).click(); await shot('groups');
  assert.equal(await f.locator('#stblock').isVisible(),false);
  await seg.nth(2).click(); assert.equal(await f.locator('#stblock').isVisible(),true);
  // 桌面捷徑：選兩個、套用、復原
  await open('desk'); await f.locator('[data-pane=desk]').getByText('專注番茄鐘').first().waitFor();
  const before=await p.evaluate(()=>localStorage.getItem('warmth.home.layout'));
  const wallet=f.locator('[data-pane=desk] .dk-app[data-id=sc_ledger]');
  assert.equal(await wallet.locator('b').innerText(),'起司錢包');
  assert.equal(await wallet.getAttribute('aria-pressed'),'false');
  await f.locator('[data-pane=desk]').getByText('專注番茄鐘',{exact:true}).click();
  await wallet.click();
  assert.match(await f.locator('[data-pane=desk]').innerText(),/已選擇 2 個/);
  await shot('desk');
  await f.locator('[data-pane=desk]').getByRole('button',{name:'套用桌面捷徑'}).click();
  await p.waitForFunction(b=>localStorage.getItem('warmth.home.layout')!==b,before);
  assert.equal(await wallet.getAttribute('aria-pressed'),'true');
  assert.match(await p.evaluate(()=>localStorage.getItem('warmth.home.layout')),/"sc_ledger"/);
  await f.getByRole('button',{name:'復原'}).click();
  await f.locator('[data-pane=desk] .dk-app[data-id=sc_ledger][aria-pressed=false]').waitFor();
  assert.doesNotMatch(await p.evaluate(()=>localStorage.getItem('warmth.home.layout')||''),/"sc_ledger"/);
  // 身份底板：在線 ⇄ 隱身，首頁跟著換
  if(!wide)await f.locator('.sh-back').click();
  await f.locator('.me-idn').getByText('切換身份').click();
  const sw=p.locator('.wos-idn [data-x=online]'); await sw.waitFor(); await shot('identity');
  await sw.click(); await p.waitForFunction(()=>document.querySelector('.wos-idn [data-x=online]')?.getAttribute('aria-checked')==='false');
  assert.equal(await p.evaluate(async()=>(await(await fetch('/api/proactive')).json()).mode),'none');
  await f.waitForFunction(()=>/隱身/.test(document.querySelector('.me-idn').innerText));
  await sw.click(); await p.waitForFunction(()=>document.querySelector('.wos-idn [data-x=online]')?.getAttribute('aria-checked')==='true');
  assert.notEqual(await p.evaluate(async()=>(await(await fetch('/api/proactive')).json()).mode),'none');
  await p.locator('.wos-idn .wos-inst-x').click(); await p.waitForFunction(()=>!document.querySelector('.wos-idn'));
  // 搜尋：找得到收在分類裡的項目，點了直接走
  await f.locator('#sthub input').fill('備份到'); await f.locator('[data-hit="backup"]').waitFor(); await shot('search');
  await f.locator('#sthub input').fill('');
  // 震動總開關：關了就不送，停止震動照常放行
  assert.deepEqual(await f.evaluate(()=>{YWPreferences.save({vibe:false});const a=navigator.vibrate(5);YWPreferences.save({vibe:true});return a;}),false);
  // 深連結
  await p.evaluate(()=>WarmthOS.nav('Settings.dc.html#friends/group')); await f.waitForFunction(()=>document.querySelector('.me-pane[data-pane=friends] .wk-seg button[aria-selected=true]')?.dataset.t==='group');
  assert.deepEqual(errs,[]);
  console.log(`✓ ${w}×${h} 我的：版面、舊連結、改名、好友、桌面捷徑、在線開關、搜尋`);
 }finally{await browser.close();srv.close();}
}
