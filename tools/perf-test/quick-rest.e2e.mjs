// Local guest. The fixture blocks external network calls, including model requests.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';

const {srv,browser,page,base}=await localBrowser();
const errors=[];
try{
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const key of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1']) localStorage.setItem(key,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.ost','{"on":false}');
    localStorage.setItem('yowen_session',JSON.stringify({id:'profile_local',login:'demo',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro');
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.WarmthOS?.homeReady);
  await page.waitForFunction(()=>window.YWQuickHub&&window.YWVecMemApp);

  const rows=Number(process.env.QUICK_ROWS||250);
  assert(Number.isInteger(rows)&&rows>=64&&rows<=2000);
  const compare=process.env.QUICK_COMPARE==='1';
  await page.evaluate(async rows=>{
    const {db,now}=YWVecMemApp, t=now().getTime(), table={};
    db.setSetting('yw:initMode','none');
    db.setSetting('angel:sim',false);
    const data=JSON.stringify({proactiveOff:true});
    db.tx(()=>{
      for(let n=0;n<rows;++n){
        const id='rest_'+n;
        db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
          id,'本機訪客 '+n,data,t+n,t+n);
        table[id]={rk:'備註 '+n};
        db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
          'room_'+n,JSON.stringify([id]),t+n,t+n,t+n);
      }
    });
    localStorage.setItem(YWQuick.KEYS.chars,JSON.stringify(table));
    await __yuwenLocal.flush();
    WarmthOS.nav('Main.dc.html',{});
  },rows);
  await page.waitForFunction(rows=>{
    const w=document.querySelector('.wos-win.top[data-page="Main"] iframe')?.contentWindow;
    if(!w?.YWQuickChat || Object.keys(w.WOS.instance()?.__live?.convOf||{}).length<rows)return false;
    window.hostedChat=w;
    return true;
  },rows,{timeout:30000});
  await page.evaluate(()=>{
    const w=hostedChat, q=w.YWQuick;
    const sample=window.restProbe={reads:0,chars:0,foreground:true};
    w.WOS.onVisibility(shown=>{sample.foreground=shown;});
    const get=w.Storage.prototype.getItem;
    w.Storage.prototype.getItem=function(k){
      if(String(k).endsWith(q.KEYS.chars))sample.reads++;
      return get.apply(this,arguments);
    };
    const char=q.char;
    q.char=function(){sample.chars++;return char.apply(this,arguments);};
  });
  // A 3.4 s window covers at least two executions of the former 1.5 s poll.
  const sample=async active=>{
    await page.waitForFunction(active=>restProbe.foreground===active,active);
    await page.waitForTimeout(550);
    await page.evaluate(()=>{restProbe.reads=restProbe.chars=0;restProbe.at=performance.now();});
    await page.waitForTimeout(3400);
    return page.evaluate(()=>{
      if(!hostedChat.frameElement?.isConnected)throw Error('Main was evicted instead of being measured');
      const {foreground,reads,chars,at}=restProbe;
      return {foreground,reads,chars,ms:Math.round(performance.now()-at)};
    });
  };
  const visible=await sample(true);
  await page.evaluate(()=>{WarmthOS.nav('Widgets.dc.html',{});});
  await page.waitForFunction(()=>WarmthOS.current==='Widgets');
  const covered=await sample(false);
  console.log(JSON.stringify({rows,visible,covered}));
  assert(visible.foreground&&!covered.foreground);
  if(!compare){
    for(const entry of [visible,covered]){
      assert(entry.chars<rows,'no full roster walk at rest');
      assert(entry.reads<rows,'no per-chat storage loop at rest');
    }
  }
  // Changing a stored row under an inactive app must not instantiate
  // another list. On resume, the existing window must show the new head.
  await page.evaluate(()=>{
    const db=YWVecMemApp.db, t=Date.now();
    db.tx(()=>{
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,created_at) VALUES('late','room_0','rest_0','text','已送達的本機測試',?)",t);
      db.run("UPDATE conversations SET last_message_at=? WHERE id='room_0'",t);
    });
    YWVecMemApp.bus.publish({type:'refresh',scope:'conversations'});
  });
  await page.waitForTimeout(375);
  assert.equal(await page.evaluate(()=>hostedChat.document.querySelector('.wf-window')?.textContent.includes('已送達的本機測試')),false);
  await page.evaluate(()=>WarmthOS.back());
  await page.waitForFunction(()=>{
    const first=hostedChat.document.querySelector('.wf-window [data-wx="open"]');
    return restProbe.foreground && first?.textContent.includes('已送達的本機測試') && first.querySelector('.cs-badge')?.textContent==='1';
  });
  // A same-length edit changes the preview, even though the unread count
  // and ordering are unchanged.
  await page.evaluate(()=>{
    const db=YWVecMemApp.db;
    db.run("UPDATE messages SET content='已修訂的本機測試' WHERE id='late'");
    YWVecMemApp.bus.publish({type:'refresh',scope:'conversations'});
  });
  await page.waitForFunction(()=>hostedChat.document.querySelector('.wf-window [data-wx="open"]')?.textContent.includes('已修訂的本機測試'));
  console.log('✓ covered app, late event, resume, unread badge, ordering and edited preview');
  const scroll=await page.evaluate(async ()=>{
    const w=hostedChat, d=w.document, sc=d.querySelector('.wx-pane.on .wx-scroll');
    const box=sc.querySelector('.wf-window');
    const wait=()=>new Promise(resolve=>w.requestAnimationFrame(()=>w.requestAnimationFrame(()=>w.requestAnimationFrame(resolve))));
    const buttons=()=>Array.from(box.querySelectorAll('[data-wx="open"]'));
    await wait();
    sc.scrollTop=80*12;
    await wait();
    const before=buttons();
    const first=before[8];
    first.focus({preventScroll:true});
    restProbe.reads=restProbe.chars=0;
    sc.scrollTop+=80;
    await wait();
    const after=buttons(), stable=after.filter(n=>before.includes(n)).length;
    const result={mounted:after.length,stable,focus:d.activeElement===first,reads:restProbe.reads,chars:restProbe.chars};
    // Compare a long jump and the return, including the final partial page.
    sc.scrollTop=sc.scrollHeight;
    await wait();
    result.end=buttons().some(n=>w.WOS.instance().__live.convOf[n.dataset.k]?.id==='room_1');
    sc.scrollTop=0;
    await wait();
    result.start=buttons()[0]?.textContent.includes('已修訂的本機測試');
    return result;
  });
  console.log(JSON.stringify(scroll));
  if(!compare){
    assert(scroll.mounted>5&&scroll.mounted<40);
    assert(scroll.stable>=scroll.mounted-1);
    assert(scroll.focus&&scroll.start&&scroll.end);
    assert(scroll.reads<16);
  }
  assert.deepEqual(errors,[]);
}finally{
  await browser.close();
  srv.close();
}
