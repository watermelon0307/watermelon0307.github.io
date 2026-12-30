// A real WOS desktop can start without the hidden React renderer. Exercise
// promotion through the public router with the real offline-capable engine.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
const assets=[], sibling=[], errors=[];
const modules=['os/classic/renderer.mjs','os/classic/shell.mjs','index.classic.css'];
const selected=modules[process.env.CLASSIC_STYLE==='1'?2:process.env.CLASSIC_SHELL==='1'?1:0];
const cssMode=selected==='index.classic.css';
const bytes=cssMode ? await readFile(new URL('../../index.classic.css',import.meta.url)) : null;
const afterRetry=['',cssMode?'?v='+createHash('sha256').update(bytes).digest('hex').slice(0,20):''];
let fail=false, damaged=false, blocked=null;
function delayRenderer(){
  let resolve;
  blocked=new Promise(ok=>{resolve=ok;});
  return ()=>{blocked=null;resolve();};
}
const {page,browser,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true,
  serve:async(req,res,path,type)=>{
    if (path==='index.app.js') {
      // Exercise the gap between scheduling render and mounting routing/auth.
      // Instrument only this local response, without delaying React effects.
      const src=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
      const point=/app\.render\(M\.createElement\(M\.StrictMode,.*?TWA,.*?;[^\n]*/;
      assert.match(src,point);
      res.writeHead(200,{'content-type':type}).end(src.replace(point,line=>line+'\n      queueMicrotask(()=>window.onScheduled?.());'));
      return true;
    }
    if (path!==selected) {
      if (modules.includes(path)) sibling.push(path);
      return;
    }
    assets.push(new URL(req.url,'http://localhost').search);
    if(blocked) await blocked;
    if(damaged){
      damaged=false;
      const body=Buffer.from(bytes);
      body[0]^=1;
      res.writeHead(200,{'Content-Type':'text/css','Cache-Control':'no-store'}).end(body);
      return true;
    }
    if(fail){
      fail=false;
      res.writeHead(503,{'Content-Type':'text/plain','Cache-Control':'no-store'}).end('offline');
      return true;
    }
  }});
page.on('pageerror',error=>errors.push(error.message));
try{
  page.setDefaultTimeout(35000);
  await page.addInitScript(()=>{
    if (window!==top) return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {};},set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [k,v] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off','warmth.ost':'{"on":false}',
      yowen_session:JSON.stringify({id:'u_lazy',login:'local',nick:'測試'})
    })) localStorage.setItem(k,v);
    window.prompts=0;
    Object.defineProperty(navigator,'mediaDevices',{configurable:true,value:{
      getUserMedia(){window.prompts++;throw Error('Unexpected media request');}
    }});
    const requests=window.requests=[];
    const track=()=>{
      const orig=window.fetch;
      if(!window.__yuwenLocal?.ok || window.hasTracked)return;
      window.hasTracked=true;
      window.fetch=function(path,...rest){
        if(typeof path==='string'&&path.startsWith('/api/bootstrap')) requests.push(path);
        return orig.call(this,path,...rest);
      }
    };
    window.addEventListener("warmth:startup-ready",track);
  });
  const home=async()=>{
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady && WarmthOS.visible && window.__yuwenLocal?.ok);
  };
  await home();
  assert.equal(await page.locator('#root canvas').count(),0);
  assert.deepEqual(assets,[]);
  assert.deepEqual(sibling,[]);
  await page.evaluate(()=>{YWVecMemApp.db.setSetting('rendererProof','kept');});
  const route=()=>page.evaluate(()=>WarmthOS.openApp('#/me/diagnostics'));
  const loaded=()=>page.locator('#root .topbar').filter({hasText:'連線診斷'}).first().waitFor();
  // On first use, WOS may legitimately reread the profile after writing
  // onboarded=true. Count promotion only after the desktop is ready.
  const bootReads=await page.evaluate(()=>requests.length);
  fail=true;
  assert.equal(await route(),true);
  await page.locator('#root .yw-view-state button').first().waitFor();
  assert.deepEqual(assets,['']);
  await page.locator('#root .yw-view-state button').first().click();
  await loaded();
  assert.deepEqual(assets,afterRetry);
  assert.equal(await page.evaluate(()=>YWVecMemApp.db.getSetting('rendererProof')),'kept');
  await page.evaluate(()=>history.back());
  await page.waitForFunction(()=>WarmthOS.visible&&!document.documentElement.classList.contains('wos-legacy'));
  await route();await loaded();
  assert.deepEqual(assets,afterRetry);
  assert.equal(await page.evaluate(()=>requests.length),bootReads,'promotion must reuse the desktop account load');
  assert.deepEqual(sibling.slice().sort(),modules.filter(file=>file!==selected).sort(),'do not replay companion downloads');
  assert.deepEqual(await page.evaluate(()=>{
    const links=[...document.head.querySelectorAll('link[rel=stylesheet]')];
    const classic=links.filter(link=>link.href.includes('/index.classic.css'));
    const base=links.find(link=>link.href.endsWith('/index.app.css'));
    return [classic.length,!!classic[0]?.sheet,!!base?.sheet,links.indexOf(classic[0])<links.indexOf(base)];
  }),[1,true,true,true]);
  console.log('✓ Desktop, retry, state retention and second open',selected);
  await home();
  const release=delayRenderer();
  const count=assets.length;
  await page.evaluate(()=>{window.mounts=0;window.onScheduled=()=>mounts++;});
  try{
    await route();
    await page.locator('#root .yw-view-state[role=status]').waitFor();
    await page.evaluate(()=>history.back());
    await page.waitForFunction(()=>WarmthOS.visible && !WarmthOS.legacy && ['','#','#/'].includes(location.hash));
  }finally{release();}
  await page.waitForFunction(()=>document.querySelector('#root .yw-view-state:not([role])'));
  assert.equal(await page.evaluate(()=>mounts),0,'late rendering after desktop return');
  await route();await loaded();
  assert.equal(await page.evaluate(()=>mounts),1);
  assert.equal(assets.length,count+1,'use the previously fetched module on return');
  console.log('✓ Back during a delayed load keeps the desktop idle, next open reuses the download');
  await home();
  await page.evaluate(()=>{
    window.onScheduled=()=>{
      navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{data:{type:'navigate',url:'/me/diagnostics?via=notification'}}));
    };
  });
  await route();await loaded();
  await page.waitForFunction(()=>location.hash.includes('via=notification'),null,{timeout:6000});
  console.log('✓ Notification route received during promotion');
  await home();
  await page.evaluate(()=>{window.onScheduled=()=>window.dispatchEvent(new CustomEvent('yw-auth'));});
  await route();
  await page.locator('#root .welcome input[type=password]').waitFor({timeout:7500});
  console.log('✓ Session expired during promotion');
  await home();
  const key='desktop_lazy_call';
  await page.evaluate(async id=>{
    const {character}=await (await fetch('/api/characters',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({name:'曉文',data:{opening:'你好。'}})})).json();
    const now=Date.now(),characterId=character.id;
    const state={id,status:'ringing',kind:'wake',attempt:1,reason:'本機測試',transcript:[],characterId,createdAt:now,ringingAt:now};
    YWVecMemApp.db.run("INSERT INTO collection(kind,id,data,created_at) VALUES('call',?,?,?)",id,JSON.stringify(state),now);
    YWVecMemApp.bus.publish({type:'call',callId:id,characterId,reason:state.reason});
  },key);
  await page.waitForFunction(id=>location.hash.includes('/call/'+id),key);
  const decline=page.locator('#root .call button').filter({hasText:'拒接'}).first();
  await decline.waitFor({state:'attached'});
  // The island can own the prompt on a desktop with calls enabled.
  if(!await decline.isVisible()) await page.evaluate(id=>WarmthOS.openApp('#/call/'+id),key);
  await decline.click();
  await page.waitForFunction(()=>!document.querySelector('#root .call'));
  assert.equal(await page.evaluate(async id=>(await (await fetch('/api/calls/'+id)).json()).status,key),'declined');
  assert.equal(await page.evaluate(()=>prompts),0);
  assert.deepEqual(errors,[]);
  console.log('✓ Incoming call reached the real call view and was declined without device access');
  if(cssMode){
    // Inspect a same-length wrong response with both a stale shell and
    // a corrupt current shell. Only bytes matching this build may recover.
    for (const valid of [false,true]) {
      await home();
      const name=await page.evaluate(async({text,valid})=>{
        const version=document.querySelector('meta[name="yw-build"]').content;
        const key='yw-shell-'+version;
        const store=async (k,v)=>(await caches.open(k)).put('/index.classic.css',
          new Response(v,{headers:{'Content-Type':'text/css'}}));
        await store(key+'-previous',text);
        await store(key,valid?text:'x'+text.slice(1));
        return key;
      },{text:bytes.toString(),valid});
      damaged=true;
      await route();
      if (valid) {
        await loaded();
        const restored=page.locator('style[data-wos-restored="./index.classic.css"]');
        assert.equal(await restored.count(),1);
        assert.equal(await restored.evaluate(el=>el.textContent.length),bytes.toString().length);
        assert.ok(await restored.evaluate(el=>el.sheet.cssRules.length>100 &&
          !!(el.compareDocumentPosition(document.querySelector('link[href="./index.app.css"]')) & Node.DOCUMENT_POSITION_FOLLOWING)));
      } else {
        await page.locator('#root .yw-view-state[role=alert]').waitFor();
        assert.equal(await page.locator('style[data-wos-restored="./index.classic.css"]').count(),0);
      }
      assert.equal(await page.locator('link[href*="index.classic.css"]').count(),0);
      await page.evaluate(async key=>Promise.all([caches.delete(key),caches.delete(key+'-previous')]),name);
    }
    console.log('✓ Damaged styles rejected. Recovery requires an intact stylesheet in this release.');
  }
  await home();
  const finish=delayRenderer();
  await page.evaluate(()=>{window.mounts=0;window.onScheduled=()=>mounts++;});
  const response=page.waitForResponse(r=>new URL(r.url()).pathname==='/'+selected);
  try{
    await route();
    await page.locator('#root .yw-view-state[role=status]').waitFor();
    await page.evaluate(()=>document.dispatchEvent(new CustomEvent('yw:owner-leaving')));
  }finally{finish();}
  await (await response).finished();
  // Await the same module evaluation and the bridge microtasks.
  assert.equal(await page.evaluate(async()=>{
    await Promise.all([import('./os/classic/renderer.mjs'),import('./os/classic/shell.mjs')]);
    await new Promise(ok=>requestAnimationFrame(ok));
    return mounts;
  }),0);
  assert.deepEqual(errors,[]);
  console.log('✓ An in-flight download cannot mount the retired account');
}catch(e){
  console.error(assets,errors,await page.evaluate(()=>[location.hash,document.documentElement.className,document.getElementById('root')?.children[0]?.className,document.querySelector('#root .yw-view-state')?.textContent,window.requests]));
  throw e;
}finally{await browser.close();srv.close();}
