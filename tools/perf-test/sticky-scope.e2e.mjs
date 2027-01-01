// SQLite, Home, API and role permissions run normally. Substitute only the
// provider discovery response and model output. No real account or tokens.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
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
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_notes_test',login:'local',nick:'測試'}));
    localStorage.setItem('warmth.sticky.v1',JSON.stringify({who:'off'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady && window.YWVecMemApp?.db && WarmthOS.visible);
  const frame=page.frames().find(f=>f.url().includes('/Home.dc.html'));
  await frame.waitForFunction(()=>window.WarmthSticky && document.querySelector('.hs-note'));
  await page.evaluate(()=>{
    const {db,llm}=YWVecMemApp;
    const stamp=Date.now();
    const data={persona:'喜歡天文，說話簡短',speech:{notes:'簡短'},privateNote:'NEVER_SEND',extra:'x'.repeat(16384)};
    db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES('note-a','晴空','custom',?,?,?)",
      JSON.stringify(data),stamp,stamp);
    db.setSetting('yw:initMode','all');
    db.setSetting('yw:initQuiet',{enabled:false,start:'23:00',end:'08:00'});
    const provider=llm.get.bind(llm);
    window.noteCalls=0;
    llm.get=(...args)=>{
      const client=provider(...args);
      return new Proxy(client,{get(obj,key){
        if(key!=='stream')return Reflect.get(obj,key,obj);
        return async options=>{
          window.noteCalls++;
          if(options.prompt?.includes('NEVER_SEND'))throw Error('unrelated data');
          return '今天記得看月亮。';
        };
      }});
    };
  });
  await frame.evaluate(()=>{
    const original=WOS.api;
    window.noteReads=[];
    window.noteStart=(id='note-a')=>{
      localStorage.setItem('warmth.sticky.v1', JSON.stringify({who:id}));
      for(let i=0;i<3;i++)document.dispatchEvent(new Event('wos:shown'));
    };
    WOS.api=async function(path,opts){
      if(path==='/api/providers')return {active:{provider:'local-test'}};
      if(path==='/api/ai/design')window.lastNote=opts.body.homeNote;
      if(path.startsWith('/api/characters')||path==='/api/couple')noteReads.push(path);
      if(path==='/api/couple' && window.pauseLookup) {
        const rows=await window.pauseLookup;
        window.lookupDone=true;
        return rows;
      }
      if(window.holdRead && path.startsWith('/api/characters/note-a')) {
        window.held=true;
        await window.holdRead;
      }
      return original.call(this,path,opts);
    };
  });
  const setting=(key,value)=>page.evaluate(([key,value])=>YWVecMemApp.db.setSetting(key,value),[key,value]);
  const begin=()=>frame.evaluate(()=>noteStart());
  const count=()=>page.evaluate(()=>noteCalls);
  const idle=()=>frame.waitForFunction(()=>!document.querySelector('.hs-note.busy'));
  const written=()=>frame.evaluate(()=>WarmthSticky.read().note?.text);
  // Check the actual restricted projection with a large unrelated private field.
  const projection=await frame.evaluate(()=>WOS.api('/api/characters/note-a?view=home-note'));
  assert.equal(projection.data.persona,'喜歡天文，說話簡短');
  assert.ok(JSON.stringify(projection).length<1024);
  assert.equal(projection.data.privateNote,undefined);
  await setting('yw:pauseAll',{at:Date.now(),prev:{}});
  // A default desktop with no designated writer may not enumerate contacts.
  await frame.evaluate(()=>{noteReads.length=0; noteStart('auto');});
  await frame.waitForFunction(()=>noteReads.includes('/api/couple'));
  await frame.evaluate(()=>new Promise(r=>requestAnimationFrame(()=>requestAnimationFrame(r))));
  assert.deepEqual(await frame.evaluate(()=>noteReads),['/api/couple']);
  // Even a late reply from the host must not trigger a roster read after
  // the selection has changed or the note has been switched off.
  await frame.evaluate(()=>{
    noteReads.length=0;
    window.pauseLookup=new Promise(resolve=>{ window.finishLookup=resolve; });
    noteStart('auto');
  });
  await frame.waitForFunction(()=>noteReads.includes('/api/couple'));
  await frame.evaluate(()=>{noteStart('off');finishLookup([{characterId:'note-a'}]);});
  await frame.waitForFunction(()=>window.lookupDone);
  assert.deepEqual(await frame.evaluate(()=>noteReads),['/api/couple']);
  await frame.evaluate(()=>{delete window.pauseLookup;noteReads.length=0;});
  assert.equal(await count(),0);
  await begin();
  await frame.waitForFunction(()=>noteReads.some(path=>path.startsWith('/api/characters')));
  await page.waitForTimeout(240);
  await idle();
  assert.equal(await count(),0,'Pause all must prevent the automatic request');
  assert.equal(await written(),undefined,'No simulated replacement during pause');
  await setting('yw:pauseAll',null);
  await setting('yw:initMode','none');
  await begin();
  await page.waitForTimeout(260);
  await idle();
  assert.equal(await count(),0);
  assert.equal(await written(),undefined);
  await setting('yw:initMode','all');
  await frame.evaluate(()=>{
    window.holdRead=new Promise(ok=>window.unhold=ok);
    window.held=false;
    noteStart();
  });
  await frame.waitForFunction(()=>held);
  await page.waitForFunction(()=>!document.querySelector('.wos-moving,.wos-slash'));
  assert.equal(await page.evaluate(()=>YWTutorial.startChat()),true);
  await page.waitForFunction(()=>WarmthOS.current==='FirstChat' && !document.querySelector('.wos-moving,.wos-slash'));
  await frame.waitForFunction(()=>document.documentElement.classList.contains('wos-covered'));
  await frame.evaluate(()=>{unhold();window.holdRead=null;});
  await page.waitForTimeout(250);
  assert.equal(await count(),0,'Do not start a delayed note during the scripted lesson');
  await page.evaluate(()=>WarmthOS.home());
  await frame.waitForFunction(()=>WarmthSticky.read().note?.text==='今天記得看月亮。');
  assert.equal(await count(),1);
  await frame.evaluate(()=>{
    window.noteReads.length=0;
    for(let i=0;i<6;i++)document.dispatchEvent(new Event('wos:shown'));
  });
  await frame.waitForFunction(()=>noteReads.length);
  await page.waitForTimeout(200);
  assert.equal(await count(),1,'No duplicate generation after foreground notifications');
  assert.deepEqual(await frame.evaluate(()=>noteReads),['/api/characters?view=labels&onlyId=note-a']);
  const drag=await frame.evaluate(async()=>{
    const n=document.querySelector('.hs-note');
    const start=[n.style.left,n.style.top];
    const fire=(type,x,id=1)=>n.dispatchEvent(new PointerEvent(type,{isPrimary:true,bubbles:true,
      pointerId:id,clientX:x,clientY:381,pointerType:'touch'}));
    const frame=()=>new Promise(requestAnimationFrame);
    fire('pointerdown',256);
    for(let x=255;x>185;x--)fire('pointermove',x);
    await frame();
    const moving=[n.style.left,n.style.top,n.style.translate||n.style.transform];
    fire('pointercancel',170);
    await frame();
    const end=[n.style.left,n.style.top,n.style.translate||n.style.transform,!!WarmthSticky.read().pos];
    fire('pointerdown',256);
    fire('pointermove',185);
    fire('pointerup',160);
    await frame();
    return {start,moving,end,left:parseFloat(n.style.left),saved:WarmthSticky.read().pos?.x};
  });
  assert.deepEqual(drag.moving.slice(0,2),drag.start);
  assert.ok(drag.moving[2]);
  assert.deepEqual(drag.end,[...drag.start,'',false]);
  assert.ok(drag.saved===drag.left && drag.left<parseFloat(drag.start[0])-50);
  // Also drive real capture and release outside the moving button.
  const box=await frame.locator('.hs-note').boundingBox();
  await page.mouse.move(box.x+40,box.y+40);
  await page.mouse.down();
  await page.mouse.move(box.x-65,box.y+68,{steps:5});
  await page.mouse.up();
  await frame.waitForFunction(left=>WarmthSticky.read().pos?.x<left-20,drag.left);
  assert.equal(await frame.locator('.hs-dim').count(),0);
  const use=await frame.evaluate(()=>lastNote);
  assert.ok(use?.automatic);
  const denied=()=>frame.evaluate(async()=>{
    try{await WOS.api('/api/ai/design',{body:{homeNote:window.lastNote,prompt:'測試',maxTokens:200}});return false;}
    catch(e){return e.status===409||e.status===403;}
  });
  assert.ok(await denied(),'A second automatic attempt must be declined without contacting a model');
  assert.equal(await count(),1);
  // Test the preflight even after clearing the receipt in our disposable DB.
  await setting('yw:desktopNoteRuns',null);
  const q=await page.evaluate(()=>{
    const hour=YWVecMemApp.now().getHours();
    const hm=offset=>String((hour+offset+24)%24).padStart(2,'0')+':00';
    return {enabled:true,start:hm(-1),end:hm(2)};
  });
  await setting('yw:initQuiet',q);
  assert.equal(await denied(),true,'Active quiet hours must block automatic notes');
  await setting('yw:initQuiet',{enabled:true,start:'bad',end:'bad'});
  assert.equal(await denied(),true,'Malformed enabled quiet schedule must fail closed');
  await setting('yw:initQuiet',{enabled:false,start:'23:00',end:'08:00'});
  await page.evaluate(()=>YWVecMemApp.db.run("UPDATE characters SET data=json_set(data,'$.proactiveOff',1) WHERE id='note-a'"));
  assert.equal(await denied(),true,'Revoked after the first read');
  await page.evaluate(()=>YWVecMemApp.db.run("UPDATE characters SET data=json_remove(data,'$.proactiveOff'),created_at=created_at+1000 WHERE id='note-a'"));
  assert.equal(await denied(),true,'Identity changed while the note was waiting');
  assert.equal(await count(),1);
  // No duplicate generation on storage quota failure, and the unsaved text
  // remains usable. A later write should persist it with its history.
  await frame.evaluate(()=>{
    const put=Storage.prototype.setItem;
    window.restorePut=()=>{Storage.prototype.setItem=put};
    localStorage.setItem('warmth.sticky.v1',JSON.stringify({who:'note-a'}));
    Storage.prototype.setItem=function(key,...rest){
      if(String(key).includes('sticky.v1'))throw new DOMException('quota','QuotaExceededError');
      return put.call(this,key,...rest);
    };
    document.dispatchEvent(new Event('wos:shown'));
  });
  await frame.waitForFunction(()=>WarmthSticky.read().note?.text==='今天記得看月亮。');
  assert.equal(await count(),2);
  assert.equal(await frame.evaluate(()=>WarmthSticky.history().length),1);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.sticky.v1')).note),undefined);
  await frame.evaluate(()=>{
    window.restorePut();
    document.dispatchEvent(new Event('wos:shown'));
  });
  await page.waitForTimeout(250);
  assert.equal(await count(),2);
  assert.equal(await page.evaluate(()=>JSON.parse(localStorage.getItem('warmth.sticky.v1')).note?.text),'今天記得看月亮。');
  assert.equal(await frame.evaluate(()=>WarmthSticky.history().length),1);
  await frame.evaluate(()=>{
    localStorage.setItem('warmth.sticky.v1','broken');
    window.noteReads.length=0;
    document.dispatchEvent(new Event('wos:shown'));
  });
  await page.waitForTimeout(200);
  assert.deepEqual(await frame.evaluate(()=>[noteReads,localStorage.getItem('warmth.sticky.v1')]),[[],'broken']);
  assert.deepEqual(errors,[]);
  console.log('✓ Desk note respects pause, quiet hours, profile and role changes, and six simultaneous refreshes');
}finally{
  await browser.close();
  srv.close();
}
