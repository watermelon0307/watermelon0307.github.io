// Disposable local chat database, no model calls. Exercise history reload with an actual chat iframe.
import {localBrowser} from '../check/browser-fixture.mjs';
import assert from 'node:assert/strict';
const {page,srv,base,browser}=await localBrowser({width:370,height:740},[],{
  serve(req,res,path){
    if(/\.(mp3|wav|m4a|ogg|aac|flac)$/i.test(path)){res.writeHead(410);res.end();return true;}
  }
});
page.setDefaultTimeout(75000);
const errors=[];
page.on('pageerror',e=>errors.push(e.message.slice(0,96)));
try{
  await page.addInitScript(theme=>{
    if(top!==window||location.protocol!=='http:')return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(key,'1');
    sessionStorage.setItem('warmth.intro.session','1');
    localStorage.setItem('warmth.intro.settings',JSON.stringify({v:3,theme,quality:'low',sound:false}));
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.livewall','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_live',login:'live',nick:'測試'}));
    Object.defineProperty(navigator,'deviceMemory',{value:8});
  },'abyss');
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.WarmthOS?.homeReady);
  await page.evaluate(()=>{
    const {db}=YWVecMemApp,ts=Date.now()-10000;
    db.tx(()=>{
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES ('clear','漫遊','custom','{}',?,?)",ts,ts);
      db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES('walk','direct','',?,?,?,?)",
        JSON.stringify(['clear']),ts+1600,ts+1600,ts);
      for(let i=0;i<1600;i++) db.run(
        "INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,'walk','clear','text',?,?)",
        'step'+i,'第 '+i+' 段 · '+'旅途'.repeat(24),ts+i);
    });
  });
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
  const el=page.locator('.wos-win.top.ready iframe[src*="Main.dc.html"]');
  await el.waitFor();
  const f=page.frames().find(f=>f.url().includes('/Main.dc.html'));
  await f.waitForFunction(()=>WOS.instance()?.__live?.keyOfConv?.walk && document.querySelector('[data-wx="open"]'));
  await f.evaluate(()=>WOS.instance().__openConv('walk'));
  await f.waitForFunction(()=>{
    const i=WOS.instance(),key=i.state.who;
    return WOS.chatScroll?.readyFor?.(key) && i.__viewingConv()==='walk' && i.__threadLoaded(key) && i.state.threads[key].length===60;
  });
  const report=await f.evaluate(async()=>{
    const i=WOS.instance(), key=i.state.who, list=()=>i.state.threads[key];
    const db=top.YWVecMemApp.db;
    const original=WOS.api;
    let pages=0,records=0, delayFirst=false, release;
    WOS.api=async function(path,...args){
      const r=await original.call(this,path,...args);
      if(path.startsWith('/api/conversations/walk/messages?limit=')){
        ++pages;records+=r.length;
        if(delayFirst && path.includes('&before=')){
          delayFirst=false;
          await new Promise(resolve=>{ release=resolve; });
        }
      }
      return r;
    };
    try{
      const read=async()=>{
        pages=records=0;
        const first=list()[0],size=list().length;
        await i.__live.reload();
        const after=list();
        return {pages,records,size,same:first===after[0],start:after[0].sid,count:after.length,
          loaded:i.__threadLoaded(key),duplicate:new Set(after.map(m=>m.sid)).size!==after.length};
      };
      const settle=async()=>{
        for(let step=0;step<5;step++)await new Promise(r=>requestAnimationFrame(()=>r()));
      };
      const anchor=()=>{
        const box=document.querySelector('#msglist'), top=box.getBoundingClientRect().top;
        const el=[...box.querySelectorAll('[data-xmid]')].find(n=>n.getBoundingClientRect().top>=top);
        const rect=el?.getBoundingClientRect();
        return el && rect.top<box.getBoundingClientRect().bottom ?
          {id:el.dataset.xmid,y:Math.round(rect.top-top),scroll:Math.round(box.scrollTop)} : null;
      };
      await settle();
      WOS.chatScroll.release();
      const box=document.querySelector('#msglist');
      box.scrollTop=Math.round(box.scrollHeight*0.42);
      await settle();
      if(WOS.chatScroll.atLatest())throw Error('Could not leave latest');
      for(let k=0;k<6;k++)await i.__loadOlder(key);
      await settle();
      WOS.chatScroll.release();
      box.scrollTop=Math.round(box.scrollHeight*0.42);
      await settle();
      const start=list()[0].sid, pixel=anchor();
      db.run("UPDATE conversations SET pinned=1 WHERE id='walk'");
      const pinned=await read();
      await settle();
      pinned.before=pixel;
      pinned.after=anchor();
      const originalRow=list()[5].sid;
      db.run("UPDATE messages SET content='已修訂' WHERE id=?",originalRow);
      const edited=await read();
      edited.visible=list().some(m=>m.sid===originalRow && m.text==='已修訂');
      const repeat=await read();
      db.run("UPDATE messages SET deleted_at=? WHERE id=?",Date.now(),originalRow);
      const removed=await read();
      removed.visible=list().some(m=>m.sid===originalRow);
      const after=await read();
      const before=list().length;
      delayFirst=true;
      const loading=i.__loadOlder(key);
      for(let n=0;n<100 && !release;n++)await new Promise(resolve=>setTimeout(resolve,10));
      if(!release)throw Error('Older request did not start');
      db.run("UPDATE conversations SET pinned=0 WHERE id='walk'");
      const parallel=await read();
      release();
      const older=await loading;
      const last=list();
      return {start,pinned,edited,repeat,removed,after,parallel,older,before,last:last.length,
        first:last[0].sid,unique:new Set(last.map(m=>m.sid)).size};
    }finally{WOS.api=original;}
  });
  console.log(JSON.stringify({browser:browser.version(),...report}));
  await f.evaluate(()=>WOS.chatScroll.force());
  await f.waitForFunction(()=>{
    const i=WOS.instance();
    return WOS.chatScroll.atLatest() && i.state.threads[i.state.who].length===60;
  },null,{timeout:15000});
  const {pinned,edited,repeat,removed,after,older,before,last,start}=report;
  for(const r of [pinned,edited,repeat,removed,after]){
    assert.equal(r.size,r===after?299:300);
    assert.equal(r.count,r===after||r===removed?299:300);
    assert.ok(r.loaded && !r.duplicate);
    assert.equal(r.start,start);
  }
  assert.ok(pinned.before?.scroll>0);
  assert.equal(pinned.before.id,pinned.after?.id);
  assert.ok(Math.abs(pinned.before.y-pinned.after.y)<=2);
  assert.ok(edited.pages && edited.visible && removed.pages && !removed.visible);
  assert.ok(older>0 && last===before+older);
  assert.equal(report.first,'step1260');
  assert.equal(report.unique,last);
  assert.equal(report.parallel.pages,0);
  assert.deepEqual(errors,[]);
  for(const r of [pinned,repeat,after]){
    assert.ok(r.same);
    assert.equal(r.pages,0);
  }
  console.log('✓ 刷新聊天名單時保留已載入的長對話，編輯與刪除都能更新，繼續往上翻不重複');
}finally{await browser.close();srv.close();}
