// Exercise the real parser. The logo must be visible while a core script
// is in flight. Never let the application run ahead of identity or locks.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser();
const errors=[];
page.setDefaultTimeout(40000);
page.on('pageerror',e=>errors.push(e.message.slice(0,100)));
let unblock,hit;
const blocked=new Promise(resolve=>unblock=resolve);
const started=new Promise(resolve=>hit=resolve);
const urls=[];
try {
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.home.widgets',JSON.stringify({v:1,seq:1,list:[]}));
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_progress',login:'local',nick:'測試'}));
  });
  await page.route('**/yw-angel.js*',async route=>{
    hit();await blocked;
    await route.continue();
  });
  page.on('request',r=>{
    const {origin,pathname}=new URL(r.url());
    if(origin===base)urls.push(pathname);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'commit'});
  let timer;
  try {
    await Promise.race([started,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('No core script request')),20000);
    })]);
    const message=page.locator('#boot .logo');
    await message.waitFor({state:'visible',timeout:5000});
    assert.equal(await message.innerText(),'餘溫');
    const status=await page.evaluate(()=>({
      owner:!!window.YWIdn, active:!!window.__yuwenLocal, running:!!window.WarmthOS?.homeReady,
      inputs:document.querySelectorAll('#root input,iframe').length
    }));
    assert.deepEqual(status,{owner:true,active:false,running:false,inputs:0});
  } finally {clearTimeout(timer);unblock()}
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && !!window.__yuwenLocal?.ok);
  assert.deepEqual(await page.evaluate(()=>({
    language:typeof window.ywNL?.code==='function'&&!!window.ywNL?.LANGS,
    tone:!!window.ywTone?.real, lock:!!window.ywLock?.real && window.ywLock.writable(),
    social:typeof window.YWAngel?.cfg==='function',
    posts:typeof window.WarmthMomentsStories?.publicItems==='function',
    live:!!window.WOS||!!window.WarmthOS?.visible
  })),{language:true,tone:true,lock:true,social:true,posts:true,live:true});
  for(const path of ['/yw-angel.js','/yw-lock.js','/yw-nl.js','/index.app.js'])
    assert.equal(urls.filter(u=>u===path).length,1,path);
  assert.deepEqual(errors,[]);
  console.log('PASS paint before runtime, ordered dependencies, single writer and no repeat downloads');
}finally {
  unblock(); await browser.close(); srv.close();
}
