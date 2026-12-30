// A stylesheet can stall without failing. Exercise the real HTML parser,
// local identity, lock and SQLite. No network services or model credentials.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
// A persistent test profile retains the Cache API across WebKit reloads.
const {page,browser,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true,persistentWebKit:true});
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
    // Without a cache, a late but valid stylesheet must still work.
    await page.locator('#wos-reload').waitFor({state:'visible',timeout:18000});
    await closed();
  } finally {clearTimeout(timer);release();}
  await home();
  assert.equal(attempts,1);
  attempts=0;mode='once';
  await page.reload({waitUntil:'domcontentloaded'});
  await home();
  assert.equal(attempts,2);
  {
    let resume,requested;
    const busy=new Promise(ok=>{resume=ok;});
    const request=new Promise(ok=>{requested=ok;});
    const dialog='**/yw-sing.css*';
    mode='ready';
    await page.route(dialog,async route=>{
      requested();
      await busy;
      await route.continue();
    });
    try{
      await page.reload({waitUntil:'commit'});
      await Promise.race([request,page.waitForTimeout(6500)]);
      await page.waitForFunction(()=>!!document.querySelector('link[href="./yw-sing.css"]') &&
        !document.querySelector('link[href="./yw-sing.css"]').sheet && !window.wosStylesReady,
        null,{timeout:6000});
      await home();
      assert.equal(await page.evaluate(()=>!!document.querySelector('link[href="./yw-sing.css"]').sheet),false);
    }finally{resume();}
    await page.waitForFunction(()=>!!document.querySelector('link[href="./yw-sing.css"]')?.sheet);
    await page.unroute(dialog);
    console.log('PASS desktop ready before slow auxiliary sheet, late styles still applied');
  }
  // A full stylesheet in the wrong version or a single corrupt byte in the
  // active shell must never make it into the document.
  const css=await readFile(new URL('../../index.app.css',import.meta.url),'utf8');
  const prime=async invalid=>page.evaluate(async ({invalid,css})=>{
    const v=document.querySelector('meta[name="yw-build"]').content;
    const copy=text=>new Response(text,{headers:{'Content-Type':'text/css; charset=UTF-8'}});
    const name='yw-shell-'+v;
    if(invalid)await (await caches.open(name+'-other')).put('/index.app.css',copy(css));
    await (await caches.open(name)).put('/index.app.css',copy(invalid?css.replace(/[a-zA-Z]/,c=>c==='x'?'y':'x'):css));
  },{invalid,css});
  await prime(true);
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
  await prime(false);
  for (const stuck of [false,true]) {
    let unstall;
    const settled=new Promise(resolve=>unstall=resolve);
    if(stuck)await page.route('**/index.app.css*',async r=>{
      attempts++;
      await settled;
      await r.abort().catch(()=>{});
    });
    attempts=0; mode='fail';
    try {
      await page.reload({waitUntil:'commit'});
      await page.waitForFunction(()=>!!document.querySelector('style[data-wos-restored]')?.sheet?.cssRules.length,null,{timeout:18000});
      await page.waitForFunction(()=>!!window.__yuwenLocal?.ok && window.WarmthOS?.homeReady,null,{timeout:30000});
      assert.deepEqual(await page.evaluate(()=>[
        document.querySelectorAll('style[data-wos-restored="./index.app.css"]').length,
        !!document.querySelector('#wos-reload,#wos-start-wait'),!!window.wosStylesReady,
        !!(document.querySelector('style[data-wos-restored]').compareDocumentPosition(
          document.querySelector('link[href="./warmth-os.css"]')) & Node.DOCUMENT_POSITION_FOLLOWING)
      ]),[1,false,false,true]);
      assert.equal(attempts,stuck?1:2);
    } finally { unstall(); }
  }
  console.log('PASS keep CSS order on failed or hung links, use only verified bytes from the same shell');
  assert.deepEqual(errors,[]);
  console.log('PASS first paint, gated startup, single CSS request, bounded retry and manual recovery');
} finally { release();await browser.close();srv.close(); }
