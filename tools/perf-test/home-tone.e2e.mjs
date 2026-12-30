// A cached shell can supply one immutable phrase table to many windows.
// The active locale, palette and live listeners belong to each document.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,srv,base}=await localBrowser();
page.setDefaultTimeout(45000);
const errors=[],hits=[];
let outage='none';
page.on('pageerror',e=>errors.push(e.message.slice(0,126)));
try{
  // Routing disables the browser's HTTP cache. Count actual script requests.
  // Direct desktop loads retry a failed critical tag using its pinned
  // content key. Cover both a successful repair and loss of both URLs.
  await page.route(url=>url.pathname==='/os/tone-text.js',route=>{
    const request=route.request();
    const source=request.frame()===page.mainFrame()?'shell':'child';
    const key=new URL(request.url()).search;
    hits.push({source,key});
    const drop=source==='shell' && (outage==='both' || outage==='first' && !key);
    return drop ? route.fulfill({status:503,body:''}) : route.continue();
  });
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get(){return {}},set(){}});
    for(const k of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.lang','zh-Hant');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_tone',login:'local',nick:'文字驗收'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  async function frame(file){
    await page.waitForFunction(f=>[...document.querySelectorAll('iframe')].some(tag=>{
      return tag.src.includes('/os/'+f) && tag.contentWindow?.WarmthTone?.greet;
    }),file);
    return page.frames().find(f=>f.url().includes('/os/'+file));
  }
  for(const mode of ['none','first','both']){
    outage=mode;
    const fail=mode==='both';
    hits.length=0;
    await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
    await page.waitForFunction(()=>window.WarmthOS?.homeReady && WarmthOS.visible && !document.querySelector('#wos-splash'));
    const home=await frame('Home.dc.html');
    if(mode==='first')await page.waitForFunction(()=>!!window.WarmthTone);
    assert.equal(await page.evaluate(()=>!!window.WarmthTone),!fail);
    const palette=await home.evaluate(()=>{
      const t=WarmthTone,topTone=top.WarmthTone,cls=document.documentElement.classList;
      const before=cls.contains('wk-night'),outer=topTone?.night(),values=[];
      try{
        for(const night of [false,true]){
          cls.toggle('wk-night',night);
          values.push(t.greet(new Date(2026,0,1,10)));
          if(topTone?.night()!==outer)throw Error('cross-window palette');
        }
        topTone?.mount(window);
        if(t!==WarmthTone)throw Error('duplicate listeners');
        return values;
      }finally{cls.toggle('wk-night',before);}
    });
    assert.ok(palette.every(Boolean));
    assert.notEqual(...palette);
    await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
    const main=await frame('Main.dc.html');
    await main.waitForFunction(()=>!!window.WarmthI18n);
    // Even while the room covers the desktop, the first uncovered frame
    // must already have the matching line. Do not wake the whole home view.
    await home.waitForFunction(()=>!!document.querySelector('.hmood')?.textContent, null, {polling:50});
    await home.evaluate(()=>{
      const cls=document.documentElement.classList, initial=cls.contains('wk-night');
      const line=document.querySelector('.hmood'), leaf=(line.querySelector('.sc-interp') || line).firstChild;
      const view=WOS.instance(), update=view.setState;
      let redraws=0;
      try {
        view.setState=()=>{++redraws;};
        for(const dark of [!initial,initial,!initial,initial]){
          cls.toggle('wk-night',dark);
          document.dispatchEvent(new CustomEvent('wos:night',{detail:{night:dark}}));
          if(!line.contains(leaf) || line.textContent!==WarmthTone.greet(new Date(view.state.now)))
            throw Error('stale greeting');
        }
        if(redraws)throw Error('theme re-rendered the whole desktop');
      } finally {
        cls.toggle('wk-night',initial);
        view.setState=update;
      }
    });
    const mainCopy=await main.evaluate(()=>{
      const key='mood.chat.day';
      return [WarmthI18n.t(key),WarmthTone.dict()[key][WarmthI18n.lang()]];
    });
    assert.equal(mainCopy[0],mainCopy[1]);
    await page.waitForFunction(()=>WarmthOS.current==='Main' && !document.querySelector('.wos-moving'));
    await page.evaluate(()=>WarmthOS.nav('LockScreen.html'));
    const lock=await frame('LockScreen.html');
    assert.ok(await lock.evaluate(()=>WarmthTone.text('lock')));
    const parent=hits.filter(row=>row.source==='shell').map(row=>row.key);
    const children=hits.filter(row=>row.source==='child').map(row=>row.key);
    assert.equal(parent[0],'');
    assert.equal(parent.length,mode==='none'?1:2);
    if (mode!=='none') assert.match(parent[1],/^\?v=[0-9a-f]{20}$/);
    // Home can race a successful repair. Both later windows open only
    // after the shell has recovered and must share that copy.
    if(mode==='first')assert.ok(children.length<=1 && children.every(key=>!key));
    else assert.deepEqual(children,fail?['','','']:[]);
    assert.equal(await home.evaluate(()=>{
      localStorage.setItem('warmth.lang','en');
      try{return WarmthTone.label('desk.boardRetry');}
      finally{localStorage.setItem('warmth.lang','zh-Hant');}
    }),'Retry board');
  }
  assert.deepEqual(errors,[]);
  console.log('✓ Shared phrases, separate palettes and language, plus local fallback in Home, chat and lock settings');
}finally{
  await browser.close();
  srv.close();
}
