// The previous window must not send a late Back to a new top-level document.
// Hold only the new response until the previous Home transition finishes.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

let finish,release,requested=false,timer;
const closed=new Promise(r=>{finish=r});
const hold=new Promise(r=>{release=r});
const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true,
  async serve(req,res,path){
    if(path==='index.html' && req.url.includes('reopen=1')){
      requested=true;
      await hold;
    }
    return false;
  }
});
const errors=[],events=[],docs=[];
page.on('pageerror',e=>errors.push(e.message));
page.on('request',r=>{
  if(r.isNavigationRequest()&&r.frame()===page.mainFrame()){
    const url=new URL(r.url());
    docs.push(url.pathname+(url.searchParams.has('reopen')?' next':''));
  }
});
page.on('console',m=>{
  const s=m.text();
  if(!s.startsWith('HOME_CLOSE '))return;
  const mark=s.slice(11);
  events.push(mark);
  if(mark==='end')finish();
});
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.fx.trans','classic');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_home',login:'local',nick:'月光'}));
    window.reopened=new URL(location.href).searchParams.has('reopen');
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
  await page.evaluate(()=>WarmthOS.nav('Workspace.html'));
  await page.waitForFunction(()=>WarmthOS.depth===1 && history.state?.wos===1 &&
    document.querySelector('.wos-win.top.ready[data-page=Workspace]')&&!document.querySelector('.wos-moving'));
  await page.evaluate(()=>{
    const mark=s=>console.log('HOME_CLOSE '+s);
    const orig=history.go;
    history.go=function(delta){
      mark('back '+delta);
      return orig.apply(this,arguments);
    };
    addEventListener('beforeunload',()=>mark('depart'),{once:true});
    requestAnimationFrame(()=>{
      WarmthOS.home();
      mark(document.querySelector('.wos-moving')?'moving':'idle');
      const check=()=>{
        if(WarmthOS.depth||document.querySelector('.wos-moving'))requestAnimationFrame(check);
        else mark('end');
      };
      requestAnimationFrame(()=>{
        mark('navigate');
        location.assign('/index.html?from=intro&reopen=1');
        check();
      });
    });
  });
  try{
    await Promise.race([closed,new Promise((_,reject)=>{timer=setTimeout(()=>reject(new Error('Home transition did not finish')),9000)})]);
    assert.ok(events.includes('moving') && events.includes('navigate'),JSON.stringify(events));
    assert.deepEqual(events.filter(s=>s.startsWith('back')),['back -1']);
    assert.ok(events.indexOf('back -1')<events.indexOf('navigate'),'A previous animation issued Back after a new navigation');
  }finally{release();clearTimeout(timer)}
  await page.waitForFunction(()=>window.reopened && window.__yuwenLocal?.ok && window.WarmthOS?.homeReady,null,{timeout:45000});
  assert.ok(requested);
  assert.deepEqual(docs,['/index.html','/index.html next']);
  assert.deepEqual(await page.evaluate(()=>[WarmthOS.depth,history.state?.wos??0,location.pathname]),[0,0,'/index.html']);
  assert.deepEqual(errors,[]);
  console.log('✓ Returning Home and reopening during the animation keeps the new document',browser.browserType().name());
}finally{
  release();
  console.log({events,docs});
  await browser.close();srv.close();
}
