// Disposable local chat database, no model calls. Read-all uses the real inbox and intentionally held or failed local writes.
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
    const {db}=YWVecMemApp,t=Date.now()-50000;
    db.tx(()=>{
      for(let i=0;i<=121;i++){
        const id='r'+i,actor='p'+i;
        db.run('INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES (?,?,?,?,?,?)',
          actor,'成員'+i,'custom','{}',t,t);
        db.run("INSERT INTO conversations(id,type,title,members,last_read_at,last_message_at,created_at) VALUES(?,'direct','',?,0,?,?)",
          id,JSON.stringify([actor]),t+i,t);
        if(i) db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES(?,?,?,'text','剛收到',?)",
          'm'+i,id,actor,t+i);
      }
    });
  });
  await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
  const el=page.locator('.wos-win.top.ready iframe[src*="Main.dc.html"]');
  await el.waitFor();
  const f=page.frames().find(f=>f.url().includes('/Main.dc.html'));
  await f.waitForFunction(()=>!!window.WXM?.kit && !!window.WCS?.set && window.YWQL && WOS.instance().__live?.keyOfConv?.r0);
  await f.evaluate(()=>{
    WCS.set('lime');
    YWQL.unread('r0',true);
    WXM.hide('r121');WXM.kit.repaint();
  });
  const btn=f.locator('button[data-wx="readall"]:visible').first();
  await btn.waitFor();
  await f.evaluate(()=>{
    const original=WOS.api,db=top.YWVecMemApp.db,write=db.run;
    const q=window.qa={toasts:[],calls:0,writes:0,done:0,finish:[],path:[],error:true};
    WOS.toast=v=>q.toasts.push(String(v));
    db.run=function(sql,...args){
      if(/UPDATE\s+conversations\s+SET\s+last_read_at/i.test(sql))q.writes++;
      return write.call(this,sql,...args);
    };
    WOS.api=async function(path,...args){
      if(!/\/read(?:-batch)?$/.test(path))return original.call(this,path,...args);
      q.calls++;q.path.push(path);
      try{
        await new Promise(resolve=>q.finish.push(resolve));
        if(q.error)throw Error('local write unavailable');
        return await original.call(this,path,...args);
      }finally{q.done++;}
    };
    q.release=()=>q.finish.splice(0).forEach(r=>r());
    q.stats=()=>{
      const i=WOS.instance(),k=WXM.kit,l=i.__live, rows=k.convs().filter(c=>c.unread);
      return {requests:q.calls,writes:q.writes,done:q.done,toasts:q.toasts.slice(-2),visible:rows.length,
        manual:!!YWQuick.local().un?.r0,hidden:!!i.state.unread[l.keyOfConv.r121],
        marked:db.get("SELECT COUNT(*) n FROM conversations WHERE last_read_at>0 AND id GLOB 'r[0-9]*'").n};
    };
  });
  const settle=async()=>{
    await f.waitForFunction(()=>qa.calls>0 && qa.calls===qa.done);
    return f.evaluate(async()=>{
      for(let t=0;t<4;t++)await new Promise(resolve=>requestAnimationFrame(()=>resolve()));
      return qa.stats();
    });
  };
  const start=await f.evaluate(()=>qa.stats());
  await btn.evaluate(b=>{b.click();b.click()});
  await f.waitForFunction(()=>qa.calls>0);
  const waiting=await f.evaluate(()=>qa.stats());
  await f.evaluate(()=>qa.release());
  const failed=await settle();
  await f.evaluate(async()=>{
    await WOS.instance().__live.reload();
    Object.assign(qa,{error:false,toasts:[],calls:0,writes:0,done:0});
  });
  await btn.click();
  await f.waitForFunction(()=>qa.calls>0);
  await f.evaluate(()=>{
    const db=top.YWVecMemApp.db;
    db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES('late','r2','p2','text','稍後收到',?)",Date.now());
    qa.release();
  });
  const saved=await settle();
  await f.waitForFunction(()=>WXM.kit.find(WOS.instance().__live.keyOfConv.r2).unread===2);
  const restored=await f.evaluate(async()=>{
    await WOS.instance().__live.reload();
    return {...qa.stats(),newCount:WXM.kit.find(WOS.instance().__live.keyOfConv.r2).unread};
  });
  console.log(JSON.stringify({browser:browser.version(),start,waiting,failed,saved,restored}));
  assert.equal(start.visible,121);
  assert.equal(waiting.requests,1);
  assert.equal(waiting.visible,121);
  assert.deepEqual(waiting.toasts,[]);
  assert.equal(failed.visible,121);
  assert.equal(failed.marked,0);
  assert.ok(failed.manual && failed.toasts.length===1 && !failed.toasts[0].includes('已全部'));
  assert.equal(saved.requests,1);
  assert.equal(saved.writes,1);
  assert.equal(saved.marked,119);
  assert.ok(!saved.manual && saved.hidden);
  assert.equal(restored.visible,1);
  assert.equal(restored.newCount,2);
  assert.ok(restored.hidden && !restored.manual);
  assert.deepEqual(errors,[]);
  console.log('✓ 連按一次處理，失敗保留未讀。成功後清除舊標記，封存與新抵達的訊息維持未讀');
}finally{await browser.close();srv.close();}
