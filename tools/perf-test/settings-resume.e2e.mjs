// Use the live shell, private local DB and parked Settings document.
// Read names only for old drafts. Search, category links and ordinary
// navigation must each refresh before offering a recovery action.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser({width:390,height:734},[],{mobileTouch:true});
const errors=[];
try {
  page.setDefaultTimeout(30000);
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(top!==window)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(key,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'me_resume',login:'fixture',nick:'設定測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  await page.evaluate(()=>{
    const send=window.fetch;
    window.voiceReads=0;
    window.fetch=function(input,...args){
      if(new URL(input.url||input,location.href).pathname==='/api/settings/voice-messages') voiceReads++;
      return send.call(this,input,...args);
    };
  });
  const ready=()=>page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page="Settings"]') &&
    !document.querySelector('.wos-moving,.wos-slash'));
  async function open(){
    assert.ok(await page.evaluate(()=>WarmthOS.nav('Settings.dc.html')));
    await ready();
  }
  async function park(){
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>WarmthOS.depth===0 && document.querySelector('.wos-win.warm[data-page="Settings"]'));
  }
  await open();
  const settings=await (await page.waitForSelector('.wos-win.top.ready iframe')).contentFrame();
  const hub=settings.locator('#sthub');
  await hub.locator('[data-cat=device]').waitFor();
  await park();
  await settings.evaluate(()=>{
    const owner=WOS.draftOwner();
    if(!owner || WOS.localDrafts()!==false)throw Error('new profile required');
    const draft='yw.tabDraft.'+JSON.stringify([owner,'group','seed']);
    const prefix='yw.localDraft.'+JSON.stringify(owner)+'.';
    for(let i=0;i<180;i++)localStorage.setItem('fixture.'+i,'1');
    localStorage.setItem(prefix+draft,JSON.stringify({v:1,text:'private fixture',time:Date.now()}));
    localStorage.setItem('yw.localDraft."other".'+draft,'unrelated');
    const node=document.querySelector('#sthub');
    const scroll=Object.getOwnPropertyDescriptor(Element.prototype,'scrollTop');
    window.reads={keys:0,bodies:0,scrollWrites:0};
    Object.defineProperty(node,'scrollTop',{...scroll,set(value){reads.scrollWrites++;scroll.set.call(this,value)}});
    const p=Storage.prototype,key=p.key,get=p.getItem;
    p.key=function(...args){if(this===localStorage)reads.keys++;return key.apply(this,args)};
    p.getItem=function(k){if(this===localStorage && k===prefix+draft)reads.bodies++;return get.call(this,k)};
  });
  await open();
  assert.equal(await settings.locator('[data-wos=localdraft]').getAttribute('aria-pressed'),'false');
  const first=await settings.evaluate(()=>window.reads);
  const voice=()=>page.evaluate(()=>window.voiceReads);
  console.log('Home',first,await voice());
  assert.deepEqual(first,{keys:0,bodies:0,scrollWrites:0});
  assert.equal(await voice(),0);
  const old=settings.locator('[data-wos=localdraft] .rs');
  await hub.locator('[data-cat=device]').click();
  await old.waitFor({state:'visible'});
  assert.match(await old.textContent(),/有 1 筆舊紀錄/);
  assert.equal(await voice(),0);
  await settings.locator('.sh-back').click();
  await hub.locator('[data-cat=companion]').click();
  await settings.locator('[data-wos=voicebars] [role=switch]:enabled').waitFor();
  assert.equal(await voice(),1);
  await settings.locator('.sh-back').click();
  const pos=await hub.evaluate(el=>new Promise(resolve=>{
    el.addEventListener('scroll',()=>resolve(el.scrollTop),{once:true});
    el.scrollTop=el.scrollTop>50?31:104;
  }));
  assert.ok(pos>0);
  await page.evaluate(()=>WarmthOS.nav('Notes.dc.html'));
  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page="Notes"]') &&
    !document.querySelector('.wos-moving'));
  await page.evaluate(()=>WarmthOS.back());
  await ready();
  assert.equal(await hub.evaluate(el=>el.scrollTop),pos);
  await park();
  await open();
  assert.equal(await hub.evaluate(el=>el.scrollTop),0);
  assert.equal(await voice(),1);
  const search=hub.locator('input');
  await search.fill('draft');
  await hub.locator('[data-hit=localdraft]').waitFor();
  await page.waitForFunction(()=>voiceReads===2);
  const scans=await settings.evaluate(()=>reads.keys);
  await search.fill('草稿');
  await hub.locator('[data-hit=localdraft]').waitFor();
  assert.equal(await settings.evaluate(()=>reads.keys),scans);
  await park();
  await settings.evaluate(()=>localStorage.setItem('warmth.settings.open','device'));
  await open();
  await old.waitFor({state:'visible'});
  assert.match(await old.textContent(),/有 1 筆舊紀錄/);
  assert.equal(await search.inputValue(),'');
  assert.equal(await settings.evaluate(()=>reads.bodies),0);
  assert.equal(await voice(),2);
  // On narrow phones a scroll-to-result must not shift the scaled canvas
  // or move the sticky title over the recovery button.
  await page.setViewportSize({width:320,height:686});
  await settings.waitForFunction(()=>Math.abs(document.querySelector('#stroot').getBoundingClientRect().width-320)<1);
  const draft=settings.locator('[data-wos=localdraft]');
  const fixed=await draft.evaluate(async el=>{
    const root=document.querySelector('#stroot');
    el.scrollIntoView({block:'start',inline:'nearest',behavior:'instant'});
    const top=el.getBoundingClientRect().top;
    await new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r)));
    const bar=document.querySelector('.sh-bar').getBoundingClientRect(),r=el.getBoundingClientRect();
    return [root.scrollTop,root.scrollLeft,document.body.scrollTop,document.body.scrollLeft,
      Math.abs(top-r.top)<1,r.top>=bar.bottom-1,bar.top>=-1];
  });
  assert.deepEqual(fixed,[0,0,0,0,true,true,true]);
  await draft.tap();
  const dialog=settings.locator('dialog.yw-recovery[open]');
  await dialog.waitFor();
  await dialog.getByRole('button',{name:'關閉',exact:true}).tap();
  await dialog.waitFor({state:'detached'});
  assert.equal(await settings.evaluate(()=>reads.bodies),0);
  await settings.locator('.sh-back').tap();
  await hub.locator('input').waitFor({state:'visible'});
  assert.deepEqual(errors,[]);
  console.log('Settings resume, section links, search, old draft isolation and scroll passed');
} finally {
  await browser.close();
  srv.close();
}
