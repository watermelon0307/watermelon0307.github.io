// Use the actual shell and local documents. No external accounts or app actions.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const errors=[];
page.setDefaultTimeout(25000);
page.on('pageerror',e=>errors.push(e.message.slice(0,100)));
try{
  await page.addInitScript(()=>{
    if(window===top)return;
    const p=Storage.prototype,set=p.setItem,remove=p.removeItem;
    window.probe={writes:0,removals:0,deny:false,failures:0};
    p.setItem=function(key,val){
      if(key==='warmth.icons.draft'){
        if(probe.deny){probe.failures++;throw new DOMException('storage full','QuotaExceededError');}
        probe.writes++;
      }
      return set.call(this,key,val);
    };
    p.removeItem=function(key){
      if(key==='warmth.icons.draft')probe.removals++;
      return remove.call(this,key);
    };
  });
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_multitask',login:'local',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  const settle=()=>page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  const launch=async (url,name=url.split('.')[0])=>{
    await settle();
    await page.evaluate(u=>WarmthOS.nav(u),url);
    await page.locator('.wos-win.top.ready[data-page='+name+'] iframe').waitFor();
    await settle();
  };
  const frameOf=()=>page.frames().find(f=>f.url().includes('/IconStudio.html'));
  await launch('IconStudio.html');
  const f=frameOf();
  console.log('editor',f.url().split('/').pop());
  const select=f=>f.locator('[data-style][aria-pressed=false]').first();
  await select(f).waitFor();
  await page.waitForTimeout(840);
  const initial=await f.evaluate(()=>({...probe,style:WarmthIcons.load().style}));
  console.log('idle',JSON.stringify(initial));
  await f.evaluate(()=>{probe.deny=true;});
  const style=await select(f).getAttribute('data-style');
  await select(f).tap();
  await f.waitForFunction(()=>probe.failures>0);
  const state=()=>f.evaluate(()=>({keep:!!window.__wosKeep?.(),dirty:WarmthTool.state().dirty,
    style:document.querySelector('[data-style][aria-pressed=true]')?.dataset.style,
    draft:JSON.parse(localStorage.getItem('warmth.icons.draft'))?.cfg.style,applied:WarmthIcons.load().style}));
  console.log('storage failure',JSON.stringify(await state()));
  await page.evaluate(()=>WarmthFluid.save({mode:'eco'}));
  await launch('Album.html');
  await launch('Clock.dc.html');
  console.log('attached after depth trim',!f.isDetached());
  assert.equal(f.isDetached(),false,'failed local write keeps the draft alive');
  assert.equal((await state()).keep,true);
  assert.equal((await state()).style,style);
  assert.equal((await state()).applied,initial.style);
  await f.evaluate(()=>{probe.deny=false;});
  await page.evaluate(()=>WarmthOS.nav('IconStudio.html'));
  await page.locator('.wos-win.top.ready[data-page=IconStudio]').waitFor();
  await settle();
  await f.waitForFunction(()=>localStorage.getItem('warmth.icons.draft')&&!window.__wosKeep?.());
  assert.equal((await state()).draft,style);
  assert.equal((await state()).applied,initial.style);
  assert.equal(initial.removals,0,'no write on a clean render');
  assert.equal(initial.writes,0);
  await f.locator('#apply').tap();
  assert.equal((await state()).applied,style);
  assert.equal((await state()).dirty,false);
  assert.equal((await state()).draft,undefined);
  // Two editors share the existing storage key. An older clean tab must
  // not remove a draft, and a subsequent edit must not silently replace it.
  const other=await page.context().newPage();
  other.setDefaultTimeout(18000);
  try {
    await other.goto(base+'/os/IconStudio.html');
    await select(other).waitFor();
    await page.waitForTimeout(800);
    const newer=await select(f).getAttribute('data-style');
    await select(f).tap();
    await f.waitForFunction(v=>JSON.parse(localStorage.getItem('warmth.icons.draft'))?.cfg?.style===v,newer);
    const snapshot=()=>f.evaluate(()=>localStorage.getItem('warmth.icons.draft'));
    const newerBytes=await snapshot();
    await other.locator('#apply').tap();
    await page.waitForTimeout(740);
    assert.equal(await snapshot(),newerBytes);
    await other.locator('[data-style][aria-pressed=false]').last().tap();
    await other.waitForFunction(()=>document.querySelector('#toast').textContent.includes('另一個視窗'));
    assert.equal(await other.evaluate(()=>!!window.__wosKeep?.()),true);
    assert.equal(await snapshot(),newerBytes);
    assert.equal((await state()).applied,style);
  }finally{await other.close();}
  assert.deepEqual(errors,[]);
  console.log('✓ icon draft survives failed storage and navigation, retries on return and applies only on request');
}finally{
  await browser.close();
  srv.close();
}
