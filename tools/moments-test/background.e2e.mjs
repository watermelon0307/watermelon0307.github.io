// Verify the real local feed, scheduling gate, preference and database.
// Only the generation itself is controlled. A reply can arrive after abort.
import assert from 'node:assert/strict';
import {writeFileSync} from 'node:fs';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,context,page,base,srv}=await localBrowser();
try {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    Object.defineProperty(navigator,'deviceMemory',{value:8});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const [key,value] of Object.entries({
      'warmth.intro.v2':'1','warmth.intro.seen':'1','warmth.beta.welcome.v1':'1',
      'warmth.guide.offer.v1':'1','warmth.create.auto':'off',
      yowen_session:JSON.stringify({id:'u_test',login:'tester',nick:'測試'})
    }))localStorage.setItem(key,value);
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
  const create=async name=>page.evaluate(async name=>{
    const r=await fetch('/api/characters',{method:'POST',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({name,data:{age:24,occupation:'校刊編輯'}})});
    if(!r.ok)throw Error('create failed '+r.status);
    return (await r.json()).character.id;
  },name);
  // Isolate the feed from the independent ANGEL.NET simulator.
  await page.evaluate(()=>{
    YWVecMemApp.db.setSetting('angel:sim',false);
    YWVecMemApp.db.setSetting('yw:initMode','none');
  });
  const uid=await create('第一位編輯');
  async function chat(){
    await page.evaluate(()=>WarmthOS.nav('Main.dc.html'));
    await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page=Main]')&&
      !document.querySelector('.wos-moving,.wos-slash'));
  }
  await chat();
  const main=page.frames().find(f=>f.url().includes('Main.dc.html'));
  const show=()=>main.evaluate(()=>WOS.openNested('Moments'));
  await show();
  await page.waitForFunction(()=>document.querySelector('[data-page=Main] iframe')
    ?.contentDocument?.querySelector('.wos-nest iframe')?.contentWindow?.WOS?.instance()?.__live,null,{timeout:30000});
  const child=page.frames().find(f=>f.url().includes('Moments.dc.html'));
  const sees=async name=>child.waitForFunction(name=>{
    const i=WOS.instance();
    return i.NPCS.some(k=>i.WHO[k]?.who===name);
  },name,{polling:70});
  await sees('第一位編輯');
  await page.evaluate(uid=>{
    const app=YWVecMemApp;
    const settings=app.data.tuning.living.moments;
    // Exactly one missed post regardless of this machine's local time.
    Object.assign(settings,{dayStartHour:0,dayEndHour:0,postsMin:1,postsMax:1,minGapHours:0});
    window.responses=[];
    const get=app.llm.get.bind(app.llm);
    app.llm.get=(options)=>{
      if(options?.characterId!==uid)return get(options);
      return {name:'mock',stream:async request=>{
        if(request.mock?.kind!=='post')return '';
        return new Promise(done=>responses.push({signal:request.signal,done}));
      }};
    };
    window.catchUp=async()=>{
      const r=await fetch('/api/feed');
      if(!r.ok||!Array.isArray(await r.json()))throw Error('feed unavailable');
    };
    window.arm=()=>{
      app.db.setSetting('moments_done:'+uid,{date:'',done:[]});
      app.db.setSetting('yw:initMode','all');
    };
    window.countPost=text=>app.db.get("SELECT COUNT(*) n FROM posts WHERE author_type='character' AND author_id=? AND content=?",uid,text).n;
  },uid);
  async function toggle(enabled){
    const immediate=await child.evaluate(value=>{
      const i=WOS.instance();
      i.cfgSet('bg',value);
      return JSON.parse(localStorage.getItem('warmth.moments')||'null')?.cfg?.bg===value;
    },enabled);
    await child.waitForFunction(value=>WOS.instance().state.data.cfg.bg===value&&
      JSON.parse(localStorage.getItem('warmth.moments')||'null')?.cfg?.bg===value,enabled);
    return immediate;
  }
  const trigger=async n=>page.evaluate(async n=>{
    arm();
    await Promise.all(Array.from({length:n},()=>catchUp()));
  },n);
  const pending=()=>page.waitForFunction(()=>responses.length>0,null,{timeout:15000});
  const release=async text=>{
    const result=await page.evaluate(text=>{
      const batch=responses.splice(0),aborted=batch.filter(r=>r.signal?.aborted).length;
      for(const r of batch)r.done(text);
      return {calls:batch.length,aborted};
    },text);
    await page.waitForTimeout(450);
    return {...result,posts:await page.evaluate(text=>countPost(text),text)};
  };
  console.log('disabled');
  const immediate=await toggle(false);
  await trigger(4);
  await page.waitForTimeout(850);
  const disabled=await release('');
  console.log('enabled then disabled while pending');
  await toggle(true);
  await trigger(4);
  await pending();
  await toggle(false);
  const cancelled=await release('切換後的遲到回覆');
  console.log('foreground and deduplication');
  await toggle(true);
  await page.evaluate(()=>{window.releaseHold=WarmthTasks.foreground();});
  await trigger(8);
  await page.waitForTimeout(400);
  const duringInput=await page.evaluate(()=>{const n=responses.length;releaseHold();return n;});
  await pending();
  const success=await release('正常的校刊動態');
  console.log('role permission withdrawn');
  await toggle(false);
  // A post notification can refresh the feed just after re-enabling it.
  // Prepare the missed post first. Otherwise that read sees a completed
  // day and consumes the new controller's 30-second sweep window.
  await page.evaluate(()=>arm());
  await toggle(true);
  await page.evaluate(()=>catchUp());
  await pending();
  await page.evaluate(()=>catchUp());
  await page.evaluate(()=>YWVecMemApp.db.setSetting('yw:initMode','none'));
  const revoked=await release('撤回權限後的回覆');
  await toggle(false);
  const edge={};
  if (await page.evaluate(()=>!!YWMomentsFeed.backgroundEnabled)) {
    await toggle(true);
    // A second document writes the actual origin's account-scoped key.
    // The shell must propagate storage events into an already open overlay.
    const peer=await context.newPage();
    await peer.route(base+'/preference-test',route=>route.fulfill({status:200,contentType:'text/html',body:'<title>測試設定</title>'}));
    await peer.goto(base+'/preference-test');
    const remote=enabled=>peer.evaluate(value=>{
      const key=Object.keys(localStorage).find(k=>k==='warmth.moments'||k.endsWith(':warmth.moments'));
      if(!key)throw Error('missing local timeline');
      const data=JSON.parse(localStorage.getItem(key));
      data.cfg.bg=value;
      localStorage.setItem(key,JSON.stringify(data));
    },enabled);
    const follows=value=>child.waitForFunction(value=>WOS.instance().state.data.cfg.bg===value &&
      top.YWMomentsFeed.backgroundEnabled()===value,value,{timeout:8000});
    await remote(false);
    await follows(false);
    await remote(true);
    await follows(true);
    edge.peer=true;
    await peer.close();
    await page.bringToFront();
    console.log('storage quota');
    await child.evaluate(()=>{
      const inst=WOS.instance();
      window.restoreStorage=inst.ls;
      inst.ls=()=>({setItem(){throw new DOMException('no space','QuotaExceededError');}});
      inst.cfgSet('bg',false);
    });
    await follows(false);
    await trigger(3);
    await page.waitForTimeout(900);
    edge.full=await release('儲存空間不足後');
    edge.full.saved=await child.evaluate(()=>{
      const i=WOS.instance();
      i.ls=window.restoreStorage;
      return JSON.parse(localStorage.getItem('warmth.moments')).cfg.bg;
    });
    assert.deepEqual(edge.full,{calls:0,aborted:0,posts:0,saved:true});
    await toggle(false);
    // A failed turn-on cannot enable the task.
    edge.onFailure=await child.evaluate(()=>{
      const inst=WOS.instance(), ls=inst.ls;
      inst.ls=()=>({setItem(){throw new DOMException('no space','QuotaExceededError');}});
      try {
        inst.cfgSet('bg',true);
        return {background:top.YWMomentsFeed.backgroundEnabled(),saved:JSON.parse(localStorage.getItem('warmth.moments')).cfg.bg};
      } finally {inst.ls=ls;}
    });
    assert.deepEqual(edge.onFailure,{background:false,saved:false});
    console.log('per-person exclusions');
    const edit=async(k,v)=>{
      await child.evaluate(({k,v})=>WOS.instance().cfgSet(k,v),{k,v});
      await child.waitForFunction(({k,v})=>JSON.stringify(WOS.instance().state.data.cfg[k])===JSON.stringify(v),{k,v});
    };
    const editor=await child.evaluate(()=>WOS.instance().NPCS.find(k=>WOS.instance().WHO[k].who==='第一位編輯'));
    const per=await child.evaluate(()=>WOS.instance().state.data.cfg.per);
    await edit('per',{...per,[editor]:{on:false,f:1}});
    await edit('mode',1);
    await toggle(true);
    await trigger(2);
    await page.waitForTimeout(850);
    edge.excluded=await release('已關閉的角色');
    assert.deepEqual(edge.excluded,{calls:0,aborted:0,posts:0});
    await toggle(false);
    await edit('per',{...per,[editor]:{on:true,f:1}});
    await toggle(true);
    await trigger(2);
    await pending();
    await edit('per',{...per,[editor]:{on:false,f:1}});
    edge.excludedLater=await release('遲到的角色貼文');
    assert.deepEqual(edge.excludedLater,{calls:1,aborted:1,posts:0});
    await toggle(false);
    await edit('mode',0);
    // A quick off/on must not revive the previous permission or response.
    await toggle(true);
    await trigger(3);
    await pending();
    await toggle(false);
    await toggle(true);
    edge.stale=await release('再次啟用後的過時動態');
    assert.deepEqual(edge.stale,{calls:1,aborted:1,posts:0});
    await toggle(false);
    await page.evaluate(()=>YWVecMemApp.db.setSetting('yw:initMode','none'));
  }
  const results={immediate,disabled,cancelled,duringInput,success,revoked,edge,errors};
  console.log(JSON.stringify(results));
  if(process.env.BG_OUT)writeFileSync(process.env.BG_OUT,JSON.stringify(results,null,2)+'\n');
  assert.deepEqual(errors,[]);
  assert.ok(immediate);
  assert.deepEqual(disabled,{calls:0,aborted:0,posts:0});
  assert.deepEqual(cancelled,{calls:1,aborted:1,posts:0});
  assert.equal(duringInput,0);
  assert.deepEqual(success,{calls:1,aborted:0,posts:1});
  assert.equal(revoked.calls,1);
  assert.equal(revoked.posts,0);
} finally {await context.close();await browser.close();srv.close();}
