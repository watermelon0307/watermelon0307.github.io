// Exercise the real nested timeline and local SQLite API. Hold one reply to
// model a late read. No timers are advanced and external traffic is blocked.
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
  // Isolate the visibility-only measurement from the independent ANGEL.NET
  // simulator. Exercise genuine changes separately below with the local bus.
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
  await child.evaluate(()=>{
    const api=WOS.api,take=YWCharAlts.takeQueue;
    window.counts={characters:0,feed:0,queue:0};
    window.sameTimeline=document;
    const i=WOS.instance();
    // A user-initiated update and an autonomous post are separate triggers.
    if(!i.storeMoments({...i.state.data,cfg:{...i.state.data.cfg,bg:false}}))throw Error('background preference');
    window.updates=[];
    WOS.on(ev=>{ if(ev && (ev.type==='feed'||ev.type==='refresh'))updates.push([ev.type,ev.scope]); });
    WOS.api=async function(path,options){
      if(path==='/api/characters')counts.characters++;
      if(path==='/api/feed')counts.feed++;
      const list=await api.call(this,path,options);
      if(path==='/api/feed'&&window.hold){
        window.signal=options?.signal;
        window.waiting++;
        await window.lateReplies;
      }
      return list;
    };
    YWCharAlts.takeQueue=function(...args){counts.queue++;return take.apply(this,args);};
  });
  const counters=()=>child.evaluate(()=>({...counts}));
  const clear=()=>child.evaluate(()=>{for(const k of Object.keys(counts))counts[k]=0;});
  async function hide(){
    assert.equal(await main.evaluate(()=>WOS.closeNested()),true);
    await child.waitForFunction(()=>document.documentElement.classList.contains('wos-covered'),null,{polling:50});
  }
  await hide();
  await clear();
  for(let i=0;i<3;i++){
    await page.evaluate(()=>WarmthOS.home());
    await page.waitForFunction(()=>document.querySelector('[data-page=Main].warm'));
    await chat();
    // Longer than both the previous 200ms queue wake and 600ms list debounce.
    await page.waitForTimeout(900);
    assert.ok(await child.evaluate(()=>window.sameTimeline===document&&document.documentElement.classList.contains('wos-covered')));
  }
  const hidden=await counters();
  await create('第二位編輯');
  await page.waitForTimeout(900);
  const dirty=await counters();
  await clear();
  await child.evaluate(()=>{updates.length=0;});
  await show();
  await child.waitForFunction(()=>!document.documentElement.classList.contains('wos-covered'),null,{polling:50});
  await page.waitForTimeout(1000);
  const visible=await counters();
  const notifications=await child.evaluate(()=>updates.slice());
  const fresh=await child.evaluate(()=>{
    const i=WOS.instance();
    return i.NPCS.some(k=>i.WHO[k]?.who==='第二位編輯');
  });
  // Send four real feed events in one burst. A roster *edit* in the next
  // burst must still update names while the page is visible.
  await clear();
  await page.evaluate(uid=>{
    const app=YWVecMemApp;
    app.db.run("INSERT INTO posts(id,author_type,author_id,content,created_at) VALUES('feed-pulse','character',?,'校刊截稿',?)",uid,Date.now());
    for(let n=0;n<4;n++)app.bus.publish({type:'feed',postId:'feed-pulse'});
  },uid);
  await child.waitForFunction(()=>WOS.instance().state.data.posts.some(p=>p.srv==='feed-pulse'));
  const feedBurst=await counters();
  await clear();
  await page.evaluate(uid=>{
    const app=YWVecMemApp;
    app.db.run('UPDATE characters SET name=? WHERE id=?','主編',uid);
    app.bus.publish({type:'refresh',scope:'characters'});
    app.bus.publish({type:'feed',postId:'feed-pulse'});
  },uid);
  await sees('主編');
  await child.waitForFunction(()=>counts.feed>0);
  const mixedBurst=await counters();
  await clear();
  await child.evaluate(()=>{
    window.hold=true;
    window.lateReplies=new Promise(resolve=>window.releaseReply=resolve);
    window.waiting=0;
    const i=WOS.instance();
    for(let n=0;n<4;n++)i.refresh();
  });
  await child.waitForFunction(()=>window.waiting===counts.feed && counts.feed>0,null,{polling:50});
  await hide();
  const late=await child.evaluate(()=>{
    const aborted=window.signal?.aborted===true;
    window.releaseReply();
    return {aborted,calls:counts.feed};
  });
  const delivery=await verifyDelivery({child,show,hide,page,uid});
  const results={hidden,dirty,visible,fresh,late,notifications,feedBurst,mixedBurst,delivery,errors};
  console.log(JSON.stringify(results));
  if(process.env.MOMENTS_OUT)writeFileSync(process.env.MOMENTS_OUT,JSON.stringify(results,null,2)+'\n');
  assert.deepEqual(errors,[]);
  assert.deepEqual(hidden,{characters:0,feed:0,queue:0});
  assert.deepEqual(dirty,hidden);
  assert.equal(visible.characters,1);
  assert.equal(visible.feed,1);
  assert.equal(visible.queue,1);
  assert.ok(fresh);
  assert.deepEqual(feedBurst,{characters:0,feed:1,queue:0});
  assert.deepEqual(mixedBurst,{characters:1,feed:1,queue:0});
  assert.deepEqual(late,{aborted:true,calls:1});
  assert.deepEqual(delivery.schedule,{pending:0,posts:1,public:0});
  assert.deepEqual(delivery.full,{pending:1,posts:0,stored:0,logged:0});
  assert.deepEqual(delivery.retry,{pending:0,posts:1,stored:1,logged:1});
  assert.deepEqual(delivery.replay,delivery.retry);
  assert.deepEqual(delivery.backlog,{pending:0,unique:55,posts:55,ordered:true,logged:16});
} finally {await context.close();await browser.close();srv.close();}

// The scheduled entry is private and local. Keep a real interval running
// while hidden. A full store and lost queue acknowledgement exercise replay.
async function verifyDelivery({child,show,hide,page,uid}){
  const text='測試用排程，僅自己可見';
  await child.evaluate(text=>{
    window.hold=false;
    const i=WOS.instance(),data=i.state.data;
    const at=Date.now()+50;
    const post={by:'me',t:'text',text,imgs:[],vis:2,likes:[],comments:[],hide:[],seen:[],at};
    if(!i.storeMoments({...data,cfg:{...data.cfg,bg:false},sched:[{id:'private-job',at,post}]}))throw Error('private schedule');
  },text);
  await page.waitForTimeout(6200);
  const schedule=await child.evaluate(async text=>{
    const d=WOS.instance().state.data;
    const feed=await WOS.api('/api/feed');
    return {pending:d.sched.length,posts:d.posts.filter(p=>p.text===text).length,
      public:feed.filter(p=>p.content===text).length};
  },text);
  await child.evaluate(uid=>{
    const i=WOS.instance(),A=YWCharAlts;
    const a=A.put({cid:uid,nick:'校刊小編'});
    if(!a||!A.enqueue(a.id,'新的校刊企劃'))throw Error('queue insert');
    window.pending=A.load().queue.slice();
    window.savedLs=i.ls;
    const ls=i.ls();
    i.ls=()=>({getItem:key=>ls.getItem(key),setItem(){throw new DOMException('full','QuotaExceededError');}});
  },uid);
  const inspect=async()=>{
    await show();
    await child.waitForFunction(()=>!document.documentElement.classList.contains('wos-covered'),null,{polling:50});
    await page.waitForTimeout(900);
    const count=await child.evaluate(()=>{
      const posts=d=>d?.posts?.filter(p=>p.text==='新的校刊企劃').length||0;
      const db=YWCharAlts.load();
      const logged=db.alts[0].log.filter(x=>x.t==='新的校刊企劃').length;
      return {pending:db.queue.length,logged,posts:posts(WOS.instance().state.data),
        stored:posts(JSON.parse(localStorage.getItem('warmth.moments')||'null'))};
    });
    await hide();
    return count;
  };
  const full=await inspect();
  await child.evaluate(()=>{WOS.instance().ls=window.savedLs;});
  const retry=await inspect();
  await child.evaluate(()=>{
    const a=YWCharAlts.load();
    if(!YWCharAlts.save({...a,queue:window.pending})) throw Error('restore pending queue');
  });
  const replay=await inspect();
  await child.evaluate(()=>{
    const A=YWCharAlts,alt=A.load().alts[0];
    for(let i=0;i<55;i++)if(!A.enqueue(alt.id,'校刊進度 '+i))throw Error('queue sequence');
  });
  await show();
  await child.waitForFunction(()=>!document.documentElement.classList.contains('wos-covered'),null,{polling:50});
  await page.waitForTimeout(1300);
  const backlog=await child.evaluate(()=>{
    const db=YWCharAlts.load();
    const rows=JSON.parse(localStorage.getItem('warmth.moments')||'null')?.posts
      ?.filter(x=>x.text?.startsWith('校刊進度 ')) || [];
    return {pending:db.queue.length,unique:new Set(rows.map(x=>x.text)).size,posts:rows.length,
      ordered:rows.every((x,i)=>x.text==='校刊進度 '+(54-i)),logged:db.alts[0].log.length};
  });
  await hide();
  return {schedule,full,retry,replay,backlog};
}
