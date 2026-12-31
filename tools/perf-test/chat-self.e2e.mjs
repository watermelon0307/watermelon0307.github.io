// Exercise the real SQLite profile, upload bridge, chat bubbles and inbox.
// Hold one read past a newer write; only the transient outage is injected.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

// Read only the local shell state in this fixture. No observer is shipped.
import {readFile} from 'node:fs/promises';
const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true,
  serve:async(req,res,path,type)=>{
    if (path!=='index.app.js') return;
    const code=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
    res.writeHead(200,{'content-type':type}).end(code+'\nwindow.__shellProfile=()=>Cs.boot?.user;\n');
    return true;
  }
});
const errors=[];
page.on('pageerror',e=>errors.push(e.message.slice(0,100)));
try{
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    for(const key of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1','warmth.create.auto','warmth.sticky.v1','warmth.chat.look.style','warmth.wx.lq']){
      const value=localStorage.getItem(key);
      if(value) localStorage.setItem('acct:u-u_other_test:'+key,value);
    }
    if(!localStorage.getItem('yowen_session'))
      localStorage.setItem('yowen_session',JSON.stringify({id:'u_self_test',login:'local',nick:'測試'}));
    localStorage.setItem('warmth.sticky.v1',JSON.stringify({who:'off'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.YWVecMemApp?.db && WarmthOS.visible);
  await page.waitForFunction(()=>window.__shellProfile?.()?.onboarded);
  await page.evaluate(async()=>{
    const real=window.fetch;
    const t=window.__avatar={reads:0,boots:0,fail:false,hold:false};
    window.fetch=async function(input,init) {
      const p=new URL(input?.url||input,location.href);
      if(p.pathname==='/api/bootstrap') t.boots++;
      if(p.pathname!=='/api/home/summary'||p.search!=='?view=avatar')return real.call(this,input,init);
      t.reads++;
      if(t.fail){t.fail=false;throw Error('brief outage');}
      const body=await real.call(this,input,init);
      if(t.hold){
        t.hold=false;
        t.signal=init.signal;
        await new Promise(go=>t.resume=go);
        t.resume=null;
      }
      return body;
    };
    window.__save=async(avatar,nickname)=>{
      const r=await real('/api/user',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({avatar,nickname})});
      if(!r.ok)throw Error('save');
      window.dispatchEvent(new Event('yw-user-changed'));
      localStorage.setItem('warmth.local.meav.at',String(performance.now()));
    };
    localStorage.setItem('warmth.chat.look.style','warmth');
    localStorage.setItem('warmth.wx.lq','{"on":false}');
    await __save('', '小方');
    WarmthOS.nav('Main.dc.html');
  });
  await page.locator('.wos-win.top.ready iframe[src*="Main.dc.html"]').waitFor();
  page.setDefaultTimeout(20000);
  const frame=page.frames().find(f=>f.url().includes('/Main.dc.html'));
  await frame.getByRole("button",{name:"我",exact:true}).click();
  const name=nickname=>frame.waitForFunction(n=>document.querySelector('.cs-pn b')?.textContent===n,nickname);
  const count=()=>page.evaluate(()=>__avatar.reads);
  await name('小方');
  assert.equal(await count(),1,'one summary for both views');
  assert.equal(await frame.evaluate(()=>!!document.querySelector('script[src*="me-avatar.js"]')),false,'empty profile does not load editor');
  console.log('one summary, no editor');
  await page.evaluate(async()=>{
    __avatar.hold=true;
    await __save('/avatars/old.svg','過期');
  });
  await page.waitForFunction(()=>!!__avatar.resume);
  const picture=await page.evaluate(async()=>{
    const c=document.createElement('canvas');c.width=c.height=16;
    c.getContext('2d').fillRect(0,0,16,16);
    const fd=new FormData();
    fd.append('file',new File([await new Promise(r=>c.toBlob(r))],'portrait.png',{type:'image/png'}));
    const r=await fetch('/api/upload',{method:'POST',body:fd});
    const {url}=await r.json();
    if(!r.ok||!url)throw Error('upload');
    await __save(url,'小雨');
    return c.toDataURL();
  });
  await name('小雨');
  await page.waitForFunction(()=>__shellProfile()?.nickname==='小雨' && __shellProfile()?.avatar?.startsWith('/uploads/'));
  await frame.waitForFunction(()=>{
    const img=document.querySelector('.cs-prof img');
    return img && img.naturalWidth===16 && img.src.startsWith('blob:') && img.src===WOS.instance().imgs.meav;
  });
  await frame.evaluate(()=>{
    const old=WOS.instance().imgs.meav, revoke=URL.revokeObjectURL;
    URL.revokeObjectURL=function(url) {
      if(url===old) parent.__avatar.revoked=true;
      return revoke.call(this,url);
    };
  });
  await page.evaluate(()=>__avatar.resume());
  await page.waitForFunction(()=>!__avatar.resume);
  await page.waitForTimeout(120);
  assert.equal(await frame.locator('.cs-pn b').textContent(),'小雨');
  assert.equal(await count(),3,'coalesced invalidation and stale result dropped');
  await page.evaluate(p=>localStorage.setItem('warmth.chat.meav',p),picture);
  await frame.waitForFunction(p=>WOS.instance().imgs.meav===p,picture);
  assert.ok((await frame.locator('.cs-prof img').getAttribute('src')).startsWith('blob:'));
  await frame.evaluate(()=>window.dispatchEvent(new Event('wos:cover')));
  await page.evaluate(async()=>{
    await __save('','已移除');
    for(let i=0;i<6;i++)dispatchEvent(new Event('yw-user-changed'));
  });
  await page.waitForTimeout(120);
  assert.equal(await count(),3,'no covered refresh');
  await frame.evaluate(()=>window.dispatchEvent(new Event('wos:uncover')));
  await name('已移除');
  await page.waitForFunction(()=>__shellProfile()?.nickname==='已移除' && !__shellProfile()?.avatar);
  assert.equal(await page.evaluate(()=>__avatar.boots),0,'editing the profile does not bootstrap the whole app');
  assert.equal(await frame.locator('.cs-prof img').count(),0);
  assert.equal(await frame.evaluate(()=>WOS.instance().imgs.meav),picture);
  await page.evaluate(()=>localStorage.removeItem('warmth.chat.meav'));
  await frame.waitForFunction(()=>!WOS.instance().imgs.meav && document.documentElement.classList.contains('wos-meav-none'));
  assert.equal(await count(),4,'one resumed read');
  console.log('rename, uploaded image, latest wins, covered, removal and bubble override');
  await page.evaluate(async()=>{__avatar.fail=true;await __save('','恢復後');});
  await page.waitForFunction(()=>!__avatar.fail);
  await frame.evaluate(()=>{dispatchEvent(new Event('wos:cover'));dispatchEvent(new Event('wos:uncover'));});
  await name('恢復後');
  assert.equal(await count(),6,'retry on resume');
  await page.evaluate(async()=>{__avatar.hold=true;await __save('','前使用者');});
  await page.waitForFunction(()=>!!__avatar.resume);
  // Hold the upload response before the local profile PUT as well.
  await frame.evaluate(picture=>{
    const t=parent.__avatar, real=parent.fetch;
    parent.fetch=async function(input,init) {
      if (input==='/api/user' && init?.method==='PUT') t.staleWrite=true;
      const r=await real.call(this,input,init);
      if (input==='/api/upload') await new Promise(go=>t.resumeUpload=go);
      return r;
    };
    t.attempt=WarmthAvatar.setProfile(picture).then(()=>false,e=>e.name==='AbortError');
  },picture);
  await page.waitForFunction(()=>!!__avatar.resumeUpload);
  // Simulate restoring an old document after a session change. Observe
  // cancellation in the old document *before* storage triggers a shell reload.
  const retired=await page.evaluate(async()=>{
    const key='yowen_session';
    const oldValue=localStorage.getItem(key),newValue=JSON.stringify({id:'u_other_test',login:'other',nick:'其他'});
    // The shared test server only serves files, the public host also serves /.
    history.replaceState(history.state,'','/index.html?from=intro');
    localStorage.setItem(key,newValue);
    const fr=document.querySelector('.wos-win.top.ready iframe').contentWindow;
    fr.dispatchEvent(new fr.PageTransitionEvent('pageshow',{persisted:true}));
    const result=[__avatar.signal?.aborted,__avatar.reads,fr.WOS.instance().imgs.meav||''];
    __avatar.resume();
    __avatar.resumeUpload();
    result.push(await __avatar.attempt,!!__avatar.revoked,!!__avatar.staleWrite);
    window.dispatchEvent(new StorageEvent('storage',{key,oldValue,newValue}));
    return result;
  });
  assert.deepEqual(retired,[true,7,'',true,true,false]);
  await page.waitForFunction(()=>!window.__avatar && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:25000});
  assert.equal(await page.evaluate(()=>YowenID.session()?.id),'u_other_test');
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
  await page.locator('.wos-win.top.ready iframe[src*="Main.dc.html"]').waitFor();
  const next=page.frames().find(f=>f.url().includes('/Main.dc.html'));
  await next.getByRole('button',{name:'我',exact:true}).click();
  await next.locator('.cs-pn b').waitFor();
  await next.waitForFunction(()=>document.querySelector('.cs-pn b')?.textContent==='其他');
  assert.doesNotMatch(await next.locator('body').textContent(),/前使用者|恢復後|小雨/);
  assert.deepEqual(errors,[]);
  console.log('retry during resume, account switch and no profile bleed');
}finally{await browser.close();srv.close();}
