// A stylesheet can stall without failing. Exercise the real HTML parser,
// local identity, lock and SQLite. No network services or model credentials.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {page,browser,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const errors=[];
page.on('pageerror',err=>errors.push(err.name));
let release,hit,attempts=0,mode='slow';
const paused=new Promise(resolve=>release=resolve);
const stalled=new Promise(resolve=>hit=resolve);
const closed=async()=>assert.deepEqual(await page.evaluate(()=>({
  owner:!!window.YWIdn,backend:!!window.__yuwenLocal,home:!!window.WarmthOS?.homeReady,
  inputs:document.querySelectorAll('#root input,iframe').length
})),{owner:true,backend:false,home:false,inputs:0});
const home=async()=>{
  await page.waitForFunction(()=>!!window.__yuwenLocal?.ok && window.WarmthOS?.homeReady,null,{timeout:45000});
  assert.equal(await page.evaluate(()=>!window.wosStylesReady &&
    !document.querySelector('#wos-reload,#wos-start-wait') &&
    !!document.querySelector('link[href="./index.app.css"]')?.sheet),true);
};
try {
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.home.widgets',JSON.stringify({v:1,seq:1,list:[]}));
    localStorage.setItem('yowen_supabase_auth_v1',JSON.stringify({
      user:{id:'u_progress'},refresh_token:'loopback-fixture'
    }));
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_progress',login:'local',nick:'測試'}));
  });
  await page.route('**/index.app.css*',async route=>{
    const turn=++attempts;
    if(mode==='slow'){hit();await paused;}
    if(mode==='fail'||(mode==='once'&&turn===1))return route.abort();
    await route.continue();
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'commit'});
  let timer;
  try {
    await Promise.race([stalled,new Promise((_,reject)=>{
      timer=setTimeout(()=>reject(Error('Missing stylesheet request')),12000);
    })]);
    await page.locator('#wos-start-wait').waitFor({state:'visible',timeout:6000});
    const status=await page.evaluate(()=>new Promise(resolve=>{
      const stop=setTimeout(()=>resolve(false),3000);
      requestAnimationFrame(()=>requestAnimationFrame(()=>{
        clearTimeout(stop);
        resolve(document.documentElement.classList.contains('wos-boot') &&
          document.getElementById('wos-start-wait')?.getAttribute('role')==='status');
      }));
    }));
    assert.equal(status,true,'the inline cover must paint while CSS is held');
    await closed();
  } finally {clearTimeout(timer);release();}
  await home();
  assert.equal(attempts,1);
  attempts=0;mode='once';
  await page.reload({waitUntil:'domcontentloaded'});
  await home();
  assert.equal(attempts,2);
  attempts=0;mode='fail';
  await page.reload({waitUntil:'domcontentloaded'});
  await page.locator('#wos-reload').waitFor({state:'visible',timeout:6000});
  assert.equal(await page.evaluate(()=>window.wosStylesReady),false);
  await closed();
  assert.equal(attempts,2);
  attempts=0;mode='recover';
  await Promise.all([page.waitForEvent('domcontentloaded'),page.locator('#wos-reload').click()]);
  await home();
  assert.equal(attempts,1);
  assert.deepEqual(errors,[]);
  console.log('PASS first paint, gated startup, single CSS request, bounded retry and manual recovery');
} finally { release();await browser.close();srv.close(); }
