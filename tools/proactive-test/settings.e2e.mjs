// Mobile and desktop controls on a private profile, using the real local API.
import assert from 'node:assert/strict';
import {writeFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser();
const errors=[];
try {
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'contact_ui',login:'tester',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  const boot=async()=>{
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.YWVecMemApp && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
    await page.evaluate(()=>{
      const now=new Date(2026,6,12,21,25);
      YWVecMemApp.now=()=>new Date(now);
    });
  };
  await boot();
  const counts=await page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e,at=e.now().getTime();
    db.setSetting('angel:sim',false);
    db.setSetting('yw:initMode','none');
    db.tx(()=>{
      for(let i=0;i<321;i++){
        const id='profile_'+i,name=['青禾','秋山','<b>照月</b>'][i]||'讀書會成員 '+i;
        const data={proactiveOff:i>=2,activeness:65,proactiveCallOff:i===0,proactiveDailyCap:i===1?2:4};
        db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",id,name,JSON.stringify(data),at+i,at+i);
        db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
          'test_'+i,JSON.stringify([id]),at-100,at-100,at-300);
      }
      db.run("INSERT INTO messages(id,conversation_id,kind,sender,content,meta,created_at) VALUES('m_a','test_0','text','user','私人測試內容','{}',?)",at-200);
      db.run("INSERT INTO messages(id,conversation_id,kind,sender,content,meta,created_at) VALUES('m_b','test_1','text','user','另一個測試內容',?,?)",JSON.stringify({imported:true}),at-150);
      for(const [n,id] of ['profile_0','profile_1','profile_1'].entries())
        db.run("INSERT INTO jobs(id,type,character_id,run_at,payload,status,created_at) VALUES(?,'proactive_log',?,?,?,'done',?)",
          'log'+n,id,at-36e5,JSON.stringify({text:'私人紀錄內容',call:n===0}),at-36e5);
      db.run("INSERT INTO jobs(id,type,character_id,run_at,payload,created_at) VALUES('due','proactive','profile_0',?,'{}',?)",at+90*60000,at);
      db.setSetting('yw:initMode','chatted');
    });
    const read={get:0,all:0},restore=[];
    for(const key of ['get','all']){
      const original=db[key];
      db[key]=function(...args){read[key]++;return original.apply(this,args);};
      restore.push(()=>db[key]=original);
    }
    let value;
    try{value=await (await fetch('/api/proactive')).json();}
    finally{for(const fn of restore)fn();}
    return {count:value.chars.length,chatted:value.chars.filter(c=>c.chatted).map(x=>x.id),
      leaked:/私人測試|另一個測試|私人紀錄/.test(JSON.stringify(value)),read,quiet:value.quiet.enabled};
  });
  console.log('Proactive settings API',counts);
  assert.deepEqual({...counts,read:null},{count:321,chatted:['profile_0'],leaked:false,read:null,quiet:false});
  assert.ok(counts.read.get+counts.read.all<24,'settings may not scan the message table separately per character');
  const open=async()=>{
    await page.evaluate(()=>WarmthOS.nav('Proactive.html'));
    await page.locator('.wos-win.top.ready iframe[src*="Proactive.html"]').waitFor({timeout:25000});
    const frame=page.frames().find(f=>f.url().includes('/os/Proactive.html'));
    await frame.locator('.pv-quiet').waitFor();
    return frame;
  };
  let f=await open();
  const field=key=>f.locator('[data-time="'+key+'"]');
  const button=k=>f.locator('[data-b="'+k+'"]');
  const row=i=>f.locator('[data-cid="profile_'+i+'"]');
  const toggle=async value=>f.waitForFunction(value=>document.querySelector('[data-b="quiet"]')?.getAttribute('aria-checked')===value,String(value));
  assert.equal(await row(2).locator('.pv-tx b').innerText(),'<b>照月</b>');
  assert.match(await row(0).locator('.pv-usage').innerText(),/已聯絡 1 次/);
  assert.match(await row(0).locator('.pv-usage').innerText(),/22:55/);
  await button('jump').click();
  assert.equal(await f.evaluate(()=>document.activeElement.id),'pv-people');
  const search=button('search');
  await search.fill('不存在的名字');
  assert.match(await f.locator('.pv-matches').innerText(),/找不到/);
  assert.equal(await button('all-on').isVisible(),false);
  await search.fill('　讀書會成員 ３２０ ');
  assert.equal(await f.locator('.pv-row[data-cid]:not([hidden])').count(),1);
  assert.equal(await button('all-off').isVisible(),false);
  const last=row(320).locator('[data-b="one"]');
  await last.click();
  await row(320).locator('[data-b="one"][aria-checked="true"]').waitFor();
  assert.equal(await search.inputValue(),'　讀書會成員 ３２０ ');
  assert.equal(await row(319).locator('[data-b="one"]').getAttribute('aria-checked'),'false');
  await last.click();
  await row(320).locator('[data-b="one"][aria-checked="false"]').waitFor();
  await search.fill('<b>照月</b>');
  assert.equal(await row(2).isVisible(),true);
  assert.equal(await row(2).locator('.pv-tx b b').count(),0);
  await search.fill('');
  assert.equal(await button('all-off').isVisible(),true);
  const radio=value=>f.locator('[data-b="mode"][data-v="'+value+'"]');
  const chosen=value=>f.locator('[data-b="mode"][data-v="'+value+'"][aria-checked=true]').waitFor();
  await f.locator('[data-help="usage"] summary').click();
  await radio('chatted').press('ArrowLeft');
  await chosen('all');
  assert.equal(await f.evaluate(()=>document.activeElement.dataset.v),'all');
  assert.equal(await f.locator('[data-help="usage"]').evaluate(el=>el.open),true);
  await radio('all').press('ArrowRight');
  await chosen('chatted');
  await f.locator('[data-help="usage"] summary').click();
  await field('end').fill('23:00');
  assert.equal(await button('save-time').isDisabled(),true);
  assert.match(await f.locator('.pv-info').innerText(),/不同的時間/);
  await field('start').fill('20:45');
  await field('end').fill('07:15');
  await button('save-time').click();
  await f.locator('.pv-actions').waitFor({state:'hidden'});
  await toggle(false);
  await button('quiet').click();
  await toggle(true);
  assert.match(await f.locator('.pv-current').innerText(),/安靜中.*07:15/);
  assert.match(await f.locator('.pv-info').innerText(),/跨日.*10 小時 30 分鐘/);
  assert.doesNotMatch(await row(0).innerText(),/22:55/);
  await field('start').fill('07:15');
  await button('quiet').click();
  await toggle(false);
  assert.equal(await field('start').inputValue(),'20:45');
  await button('quiet').click();
  await toggle(true);
  await f.locator('[data-b="mode"][data-v="all"]').click();
  await f.locator('[data-b="mode"][data-v="all"][aria-checked="true"]').waitFor();
  assert.match(await row(1).innerText(),/今天已達上限/);
  const widths=[];
  for(const width of [390,320,844,1440]){
    await page.setViewportSize({width,height:width===844?390:844});
    const state=await f.evaluate(async()=>{
      const quiet=document.querySelector('.pv-quiet');
      quiet.scrollIntoView({block:'start',behavior:'instant'});
      await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
      const controls=[...quiet.querySelectorAll('input,[role=switch]')];
      return {viewport:innerWidth,width:quiet.clientWidth,overflow:quiet.scrollWidth-quiet.clientWidth,
        fits:controls.every(el=>el.getBoundingClientRect().right<=innerWidth+1 && el.getBoundingClientRect().left>=0)};
    });
    widths.push(state);
    assert.ok(state.overflow<=1 && state.fits,JSON.stringify(state));
    if(process.env.CONTACT_SHOTS)await writeFile(process.env.CONTACT_SHOTS+'/policy-'+width+'.png',await page.screenshot({animations:'disabled'}));
  }
  await page.setViewportSize({width:390,height:844});
  await page.evaluate(()=>__yuwenLocal.flush());
  await boot();
  f=await open();
  await toggle(true);
  assert.equal(await field('start').inputValue(),'20:45');
  assert.equal(await field('end').inputValue(),'07:15');
  await f.locator('[data-b="mode"][data-v="none"]').click();
  await f.locator('[data-b="mode"][data-v="none"][aria-checked="true"]').waitFor();
  await button('all-on').click();
  await row(320).locator('[data-b="one"][aria-checked="true"]').waitFor({state:'attached'});
  await button('all-off').click();
  await row(320).locator('[data-b="one"][aria-checked="false"]').waitFor({state:'attached'});
  assert.equal(await page.evaluate(async()=>(await (await fetch('/api/proactive')).json()).chars.filter(c=>c.allow).length),0);
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:logout')));
  await f.waitForFunction(()=>document.querySelector('#pvview')?.childElementCount===0);
  console.log('Quiet hours UI, reload, 321-role bulk opt-out, logout',widths);
  assert.deepEqual(errors,[]);
} finally { await browser.close();srv.close(); }
