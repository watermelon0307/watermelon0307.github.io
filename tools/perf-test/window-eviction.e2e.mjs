// Exercising the real shell and tab-only draft store, with no account or provider.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
const errors=[];
page.on('pageerror',e=>errors.push(e.message.slice(0,120)));
try{
  await page.addInitScript(()=>{
    if(self!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.fluid.v1',JSON.stringify({lowMemory:true,motion:false}));
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_evict',login:'check',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok &&
    window.YWVecMemApp?.db && !document.getElementById('boot'),null,{timeout:45000});
  const r=await page.evaluate(async()=>{
    const OS=WarmthOS,state={},wait=ms=>new Promise(r=>setTimeout(r,ms));
    const topFrame=()=>document.querySelector('.wos-win.top.ready iframe');
    const idle=()=>!document.querySelector('.wos-moving,.wos-slash');
    async function until(check,name) {
      const start=performance.now();
      while(!check()){
        if(performance.now()-start>25000)throw Error('Timed out '+name+' '+OS.current);
        await wait(18);
      }
    }
    async function open(url) {
      OS.nav(url);
      await until(()=>idle()&&topFrame()?.src.endsWith(url)&&topFrame().contentDocument.readyState==='complete','open '+url);
      return topFrame();
    }
    async function home(frame,probe=false) {
      OS.home();
      await until(()=>idle()&&!OS.depth&&OS.homeReady,'home');
      if(probe)state.closing=!OS.readyForUpdate();
      await until(()=>!frame.isConnected || frame.closest('.wos-win').classList.contains('warm'),'park');
    }
    const hold=(frame,key)=>{
      const f=frame.contentWindow,orig=f.Storage.prototype.setItem;
      const store=f.WOS.tabDraftStore('direct',4000),text='保留未送出的草稿'+key;
      f.Storage.prototype.setItem=function(k,v){
        if(v===text)throw new DOMException('full','QuotaExceededError');
        return orig.apply(this,arguments);
      };
      store.set(key,text);
      return {alive:()=>frame.isConnected && frame.contentWindow?.WOS && store.get(key)===text,
        unlock:()=>{if(frame.isConnected)f.Storage.prototype.setItem=orig;},text};
    };
    // A return transition has its own brief pending state outside the stack.
    const a=await open('Main.dc.html'),pending=hold(a,'eviction');
    state.blocked=!OS.readyForUpdate()&&pending.alive();
    // Only capture the parked editor's four-minute timer. Trigger its
    // real callback now, without speeding up unrelated events or writes.
    const schedule=window.setTimeout;
    let expire;
    window.setTimeout=function(fn,ms,...args){
      if(ms===240000 && fn.name==='expire'){expire=fn;return schedule(()=>{},ms);}
      return schedule.call(this,fn,ms,...args);
    };
    try{await home(a,true);}finally{window.setTimeout=schedule;}
    state.parked=!OS.readyForUpdate()&&pending.alive();
    if(!expire)throw Error('No cache deadline');
    expire();
    state.expiry=!!pending.alive()&&!OS.readyForUpdate();
    // With one slot, an automatic trim may reclaim the clean app only.
    const b=await open('Clock.dc.html');
    await home(b);
    state.pressure=!!pending.alive()&&!b.isConnected&&!OS.readyForUpdate();
    if(!state.pressure)return state;
    // A new entry point cannot inherit the wrong draft or replace its editor.
    const c=await open('Main.dc.html?thread=2');
    state.route=c!==a && pending.alive() && !c.contentWindow.WOS.tabDraftStore('direct',4000).get('eviction');
    const second=hold(c,'other');
    await home(c);
    const d=await open('Main.dc.html');
    state.same=d===a && pending.alive() && second.alive();
    second.unlock();
    await open('Clock.dc.html');
    await open('Album.html');
    await open('Settings.dc.html');
    state.deep=!!pending.alive()&&a.contentWindow?.WOS?.page==='Main'&&!OS.readyForUpdate();
    pending.unlock();
    state.retry=OS.readyForUpdate()&&Object.values(sessionStorage).includes(pending.text);
    await home(topFrame());
    const f=await open('Main.dc.html');
    state.saved=f.contentWindow.WOS.tabDraftStore('direct',4000).get('eviction')===pending.text;
    await home(f);
    const g=await open('Clock.dc.html');
    await home(g);
    state.reclaimed=!f.isConnected;
    return state;
  });
  console.log('Window pressure',JSON.stringify(r));
  assert.deepEqual(r,{blocked:true,closing:true,parked:true,expiry:true,pressure:true,route:true,same:true,deep:true,
    retry:true,saved:true,reclaimed:true});
  assert.deepEqual(errors,[]);
}finally{await browser.close();srv.close();}
