// The desktop must work before, during and after an optional board download.
// Keep the real shell, Home, styles, page indicators and profile handoff.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
page.setDefaultTimeout(40000);
const failed=process.env.CHECK_WEBKIT==='1'?'css':'js',errors=[];
const loads={js:0,css:0};
let pending,hold=false;
let started,notify;
function pauseScript(){
  hold=true;
  started=new Promise(resolve=>{notify=resolve;});
}
const board=(id,applied=true)=>JSON.stringify({v:1,home:applied?[id]:[],boards:[{
  id,name:'閱讀畫板',items:[{id:'my_time',type:'clock_digital',layout:{x:22,y:114,width:168,height:168}}]
}]});
page.on('pageerror',err=>errors.push(err.message.slice(0,140)));
try{
  await page.route('**/home-boards.*',async route=>{
    const kind=route.request().url().split('.').pop();
    loads[kind]++;
    if(kind===failed && loads[kind]===1) return route.fulfill({status:503,body:'unavailable'});
    if(kind==='js' && hold) await new Promise(resolve=>{pending=resolve;notify();});
    await route.continue();
  });
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_boards',login:'local',nick:'測試'}));
  });
  async function open(){
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady && WarmthOS.visible && !document.querySelector('#wos-splash'));
    const home=page.frames().find(f=>f.url().includes('/Home.dc.html'));
    await home.waitForFunction(()=>!!window.WOS?.instance()?.tick);
    return home;
  }
  let home=await open();
  const apply=raw=>home.evaluate(raw=>{
    localStorage.setItem('warmth.cs',raw);
    const i=WOS.instance();
    for(let n=0;n<6;n++)i.csCheckBoards();
  },raw);
  await apply(board('draft',false));
  await apply('{');
  assert.equal(await home.evaluate(()=>localStorage.getItem('warmth.cs')),'{');
  assert.deepEqual(loads,{js:0,css:0});
  assert.equal(await home.evaluate(()=>typeof WOS.instance().csInitState),'undefined');
  const initial=board('first');
  await apply(initial);
  const retry=home.getByRole('button',{name:'重試載入畫板'});
  await retry.waitFor();
  await apply(initial);
  assert.equal(await home.evaluate(()=>localStorage.getItem('warmth.cs')),initial);
  assert.deepEqual(loads,{js:1,css:1});
  await retry.click();
  await home.waitForFunction(()=>WOS.instance().csHomeN()===1);
  await retry.waitFor({state:'hidden'});
  const ind=await home.evaluate(()=>WOS.instance().state.L.pages.length+1);
  const dot=home.getByRole('button',{name:'第 '+ind+' 頁',exact:true});
  await dot.click();
  await home.waitForFunction(()=>WOS.instance().csHomeBoard()?.id==='first');
  const tile=home.locator('.cspg .csi').filter({has:home.locator('.cdtm')}).first();
  await tile.waitFor();
  assert.equal(await tile.evaluate(e=>getComputedStyle(e).position),'absolute');
  await apply(board('second'));
  await home.waitForFunction(()=>WOS.instance().csHomeBoard()?.id==='second');
  await apply(board('second',false));
  await home.waitForFunction(()=>!WOS.instance().csHomeN() && WOS.instance().state.page<WOS.instance().state.L.pages.length);
  assert.deepEqual(loads,{js:1+Number(failed==='js'),css:1+Number(failed==='css')});
  // The next two opens exercise the saved-board path without a Studio visit.
  await home.evaluate(raw=>localStorage.setItem('warmth.cs',raw),board('saved'));
  pauseScript();
  home=await open();
  await home.getByText('載入畫板中…',{exact:true}).waitFor();
  await apply(board('new'));
  await home.waitForFunction(()=>!!document.querySelector('script[data-wos-src="home-boards.js"]'));
  await started;
  pending();pending=null;
  await home.waitForFunction(()=>WOS.instance().csHomeBoards()[0]?.id==='new');
  assert.equal(await home.evaluate(()=>localStorage.getItem('warmth.cs')),board('new'));
  pauseScript();
  home=await open();
  await home.getByText('載入畫板中…',{exact:true}).waitFor();
  await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yowen:authenticated',{detail:{id:'other'}})));
  await home.waitForFunction(()=>WOS.instance()._homeRetired);
  await started;
  pending();pending=null;
  await home.waitForFunction(()=>!WOS.instance()._csJob);
  assert.equal(await home.evaluate(()=>WOS.instance().csHomeN()),0);
  assert.deepEqual(errors,[]);
  console.log('✓ Draft and malformed settings skip board assets, '+failed+' retry, page gestures, update during load and owner change');
} finally {
  pending?.();
  await browser.close();
  srv.close();
}
