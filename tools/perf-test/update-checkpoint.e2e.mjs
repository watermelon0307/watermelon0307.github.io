// Real in-page SQL, writer and update button. Only loopback HEAD and
// contention/failure of the device store are controlled by the test.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
let heads=0,build=1;
const {browser,page,base,srv}=await localBrowser({width:320,height:568},[],{mobileTouch:true,
  serve(req,res,path){
    if(path==='index.html'&&req.method==='HEAD'){
      ++heads;
      res.writeHead(200,{'etag':'"test-'+build+'"','cache-control':'no-store'}).end();
      return true;
    }
  }
});
const errors=[];
page.on('pageerror',e=>errors.push(e.message.slice(0,120)));
const ready=()=>page.waitForFunction(()=>window.WarmthOS?.homeReady && window.__yuwenLocal?.ok &&
  window.YWVecMemApp?.db && window.YWUpdate && !document.getElementById("boot"),null,{timeout:45000});
try {
  await page.addInitScript(()=>{
    if(self!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_check',login:'check',nick:'測試'}));
    sessionStorage.visit=String(Number(sessionStorage.visit||0)+1);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await ready();
  await page.evaluate(async()=>{
    history.replaceState(history.state,'','/index.html?from=intro');
    YWVecMemApp.db.setSetting('checkpoint','原本資料');
    await __yuwenLocal.flush();
  });
  async function show(){
    const count=heads;
    await page.evaluate(()=>YWUpdate.check());
    assert.equal(heads,count+1);
    build++;
    await page.evaluate(()=>Promise.all([YWUpdate.check(),YWUpdate.check(),YWUpdate.check()]));
    await page.waitForSelector('#yw-upd.on .go');
    assert.equal(heads,count+2);
    assert.equal(await page.locator('#yw-upd').count(),1);
    assert.equal(await page.locator('#yw-upd').evaluate(el=>{
      const r=el.getBoundingClientRect();
      return r.width>0 && el.scrollWidth<=el.clientWidth+1 && r.width<=innerWidth;
    }),true);
  }
  function hold(value) {
    return page.evaluate(async value=>{
      const {db}=YWVecMemApp,raw=db.raw,write=raw.writeSnapshot;
      window.pause=new Promise(resolve=>window.release=resolve);
      window.held=0;
      raw.writeSnapshot=async function(...args){
        if(!held++)await pause;
        return write.apply(this,args);
      };
      db.setSetting('checkpoint',value);
      window.saving=__yuwenLocal.flush();
    },value);
  }
  const go=page.locator('#yw-upd .go');
  const again=async()=>{
    await page.waitForFunction(()=>document.querySelector('#yw-upd .go:enabled')?.textContent==='重試');
    assert.equal(await page.evaluate(()=>sessionStorage.visit),'1');
    return page.locator('#yw-upd span').innerText();
  };
  await show();
  // A call or a running generation may start after the prompt appeared.
  await page.evaluate(()=>document.documentElement.classList.add('wos-oncall'));
  await go.click();
  assert.match(await again(),/通話/);
  await page.evaluate(()=>{
    document.documentElement.classList.remove('wos-oncall');
    (window.__ywGen??=new Set()).add(window.sample=new AbortController());
  });
  await go.click();
  assert.match(await again(),/完成/);
  await page.evaluate(()=>{
    __ywGen.delete(sample);
    Object.defineProperty(navigator,'onLine',{configurable:true,value:false});
  });
  await go.click();
  assert.match(await again(),/連線/);
  await page.evaluate(()=>{delete navigator.onLine;});
  // A private composer could have only its in-memory fallback if quota
  // was exhausted. Preserve the tab until that draft is actually readable.
  assert.equal(await page.evaluate(()=>{
    const f=document.querySelector('.wos-win.top iframe').contentWindow;
    const proto=f.Storage.prototype, put=proto.setItem;
    window.resumeStorage=()=>{proto.setItem=put;};
    proto.setItem=function(k,v){
      if(v==='草稿留在分頁')throw new DOMException('full','QuotaExceededError');
      return put.apply(this,arguments);
    };
    window.testDraft=f.WOS.draftStore('direct',4000,true);
    testDraft.set('local','草稿留在分頁');
    return testDraft.get('local');
  }),'草稿留在分頁');
  await go.click();
  assert.match(await again(),/完成/);
  assert.equal(await page.evaluate(()=>{
    resumeStorage();
    return WarmthOS.readyForUpdate();
  }),true);
  // Failed writes retain the dirty edit. A retry must still drain it.
  await page.evaluate(async()=>{
    const {db}=YWVecMemApp,raw=db.raw;
    await __yuwenLocal.flush();
    window.write=raw.writeSnapshot;
    raw.writeSnapshot=async()=>false;
    db.setSetting('checkpoint','仍然保留');
  });
  await go.click();
  assert.match(await again(),/尚未確認存檔/);
  assert.equal(await page.evaluate(async()=>{
    const {db}=YWVecMemApp;
    db.raw.writeSnapshot=write;
    const failed=db.raw.saveFailed;
    await __yuwenLocal.flush();
    return failed && !db.raw.saveFailed && db.getSetting('checkpoint')==='仍然保留';
  }),true);
  // Hide/return must not resume a stale reload. A second press while
  // saving cannot start a second checkpoint.
  await hold('手動保留');
  await page.evaluate(()=>{
    const local=__yuwenLocal, prepare=local.prepareUpdate;
    window.tries=0;
    local.prepareUpdate=async current=>{tries++;return prepare(current);};
    const go=document.querySelector('#yw-upd .go');
    go.click();go.click();
  });
  await page.waitForFunction(()=>document.querySelector('#yw-upd .go').disabled && window.held>0);
  assert.equal(await page.evaluate(async()=>{
    document.dispatchEvent(new Event('visibilitychange'));
    release();await saving;
    return tries;
  }),1);
  assert.match(await again(),/暫停/);
  await page.evaluate(()=>{YWVecMemApp.db.raw.writeSnapshot=write;});
  // An edit inside an embedded app doesn't bubble into the shell.
  await hold('繼續編輯');
  await go.click();
  await page.waitForFunction(()=>document.querySelector('#yw-upd .go').disabled && window.held>0);
  await page.evaluate(async()=>{
    const f=document.querySelector('.wos-win.top iframe').contentWindow;
    f.document.dispatchEvent(new f.Event('input',{bubbles:true}));
    release();await saving;
    YWVecMemApp.db.raw.writeSnapshot=write;
  });
  assert.match(await again(),/暫停/);
  // A late owner handover must invalidate even an already resolved disk
  // checkpoint. Keep the test account and actual stored data unchanged.
  await hold('等待切換');
  await go.click();
  await page.waitForFunction(()=>document.querySelector('#yw-upd .go').disabled && window.held>0);
  await page.evaluate(async()=>{
    const get=Storage.prototype.getItem;
    Storage.prototype.getItem=function(key){
      return key==='yowen_session' ? '{"id":"someone-else"}' : get.apply(this,arguments);
    };
    window.allowOwner=()=>{Storage.prototype.getItem=get;};
    release();await saving;
    YWVecMemApp.db.raw.writeSnapshot=write;
  });
  assert.match(await again(),/完成/);
  await page.evaluate(()=>allowOwner());
  // Recheck the editor as well as the writer at completion.
  await hold('編輯器有工作');
  await go.click();
  await page.waitForFunction(()=>document.querySelector('#yw-upd .go').disabled && window.held>0);
  await page.evaluate(async()=>{
    const doc=document.querySelector('.wos-win.top iframe').contentDocument;
    doc.addEventListener('wos:before-update',ev=>ev.preventDefault(),{once:true});
    release();await saving;
    YWVecMemApp.db.raw.writeSnapshot=write;
  });
  assert.match(await again(),/完成/);
  // Keep a new commit pending, then edit while it is in flight.
  await hold('第一筆');
  await go.click();
  await page.waitForFunction(()=>document.querySelector('#yw-upd .go').disabled && window.held>0);
  await page.evaluate(()=>{
    YWVecMemApp.db.setSetting('checkpoint','最後一筆');
  });
  const moved=page.waitForEvent('framenavigated',f=>f===page.mainFrame(),{timeout:25000});
  await page.evaluate(()=>{release();});
  await moved;
  await ready();
  assert.deepEqual(await page.evaluate(()=>{
    const f=document.querySelector('.wos-win.top iframe').contentWindow;
    return [sessionStorage.visit,YWVecMemApp.db.getSetting('checkpoint'),f.WOS.draftStore('direct',4000,true).get('local')];
  }),['2','最後一筆','草稿留在分頁']);
  await show();
  // A request dismissed during a slow write can't navigate later.
  await hold('稍後再說');
  await go.click();
  await page.waitForFunction(()=>document.querySelector('#yw-upd .go').disabled && window.held>0);
  await page.locator('#yw-upd .x').click();
  await page.evaluate(async()=>{release();await saving;});
  await page.waitForSelector('#yw-upd',{state:'detached'});
  assert.equal(await page.evaluate(()=>sessionStorage.visit),'2');
  const previous=heads;
  await page.evaluate(()=>YWUpdate.check());
  await page.waitForSelector('#yw-upd.on .go');
  assert.equal(heads,previous+1);
  assert.equal(await page.locator('#yw-upd').count(),1);
  assert.deepEqual(errors,[]);
  console.log('Update waits for disk, retries failures, keeps late edits and tab drafts, respects calls, cancellation and dismissal.');
} finally { await browser.close();srv.close(); }
