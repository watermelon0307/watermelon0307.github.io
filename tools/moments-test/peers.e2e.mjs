// Real local storage changes from a second same-origin document. All
// actor and post data is disposable. No external sharing or model calls.
import assert from 'node:assert/strict';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser({width:390,height:844},[],{mobileTouch:true});
try {
  const errors=[];
  page.on('pageerror',e=>errors.push(e.message));
  page.setDefaultTimeout(40000);
  await page.addInitScript(()=>{
    if(top!==window || location.protocol!=='http:')return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const key of ['warmth.intro.v3','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(key,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('warmth.frames.equip',JSON.stringify({chars:{unrelated:{}}}));
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_feed',login:'fixture',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.WarmthOS?.homeReady && WarmthOS.visible,null,{timeout:45000});
  const role=await page.evaluate(async()=>{
    YWVecMemApp.db.setSetting('angel:sim',false);
    YWVecMemApp.db.setSetting('yw:initMode','none');
    const friend=await fetch('/api/characters',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({name:'沈硯',data:{age:25,occupation:'編輯'}})});
    if(!friend.ok)throw Error('friend creation failed');
    const res=await fetch('/api/characters',{method:'POST',headers:{'content-type':'application/json'},
      body:JSON.stringify({name:'森青',data:{age:24,occupation:'編輯'}})});
    if(!res.ok)throw Error('creation failed');
    const id=(await res.json()).character.id;
    YWVecMemApp.db.run("INSERT INTO posts(id,author_type,author_id,content,created_at) VALUES('start-feed','character',?,'校刊到囉',?)",id,Date.now());
    return id;
  });
  assert.ok(await page.evaluate(()=>WarmthOS.nav('Moments.dc.html')));

  await page.waitForFunction(()=>document.querySelector('.wos-win.top.ready[data-page=Moments] iframe'));
  const child=page.frames().find(f=>f.url().includes('/Moments.dc.html'));
  await child.waitForFunction(()=>window.WOS?.instance()?.state.data.posts.some(p=>p.srv==='start-feed'))
  await child.waitForFunction(()=>JSON.parse(localStorage.getItem('warmth.moments')||'null')?.posts.some(p=>p.srv==='start-feed'));
  const key='warmth.moments';
  const refs=await child.evaluate(key=>{
    const inst=WOS.instance(), db=top.YWVecMemApp.db;
    const make=text=>({...inst.buildPost({...inst.CD0,vis:'all',text}),at:Date.now()});
    const news=inst.publishPost(make('雨後的街角'));
    const original=inst.post(news);
    if(!original?.srv||!db.get('SELECT id FROM posts WHERE id=?',original.srv))
      throw Error('local mirror not created');
    const other=inst.state.data.posts.find(p=>p.srv==='start-feed');
    // A delayed, unrelated save should not undo a withdrawal performed
    // by another document in the same account before its timer fires.
    inst.toggleSave(other.id);
    const data=JSON.parse(top.localStorage.getItem(key));
    const p=data.posts.find(p=>p.id===news);
    Object.assign(p,{vis:2,visK:'me',hide:[...inst.NPCS]});
    data.drafts=[{id:'elsewhere',at:Date.now(),cd:{...inst.CD0,text:'先別發出'}}];
    data.sig='另一個分頁';
    top.localStorage.setItem(key,JSON.stringify(data));
    top.YWMomentsFeed.reconcile();
    if(db.get('SELECT id FROM posts WHERE id=?',original.srv))
      throw Error('local mirror not withdrawn');
    return {id:news,srv:original.srv,other:other.id};
  },key);
  await child.waitForFunction(({other})=>JSON.parse(localStorage.getItem('warmth.moments')).saved[other],refs,{timeout:8000});
  const snapshot=()=>child.evaluate(({id,srv,other})=>{
    const inst=WOS.instance(), d=JSON.parse(localStorage.getItem('warmth.moments'));
    top.YWMomentsFeed.reconcile();
    return {
      local:d.posts.find(p=>p.id===id)?.vis,active:inst.post(id)?.vis,
      mirror:!!top.YWVecMemApp.db.get('SELECT id FROM posts WHERE id=?',srv),
      draft:d.drafts?.find(x=>x.id==='elsewhere')?.cd?.text,
      sig:d.sig, saved:!!d.saved[other]
    };
  },refs);
  const delayed=await snapshot();
  console.log('Pending save after external privacy change',delayed);
  assert.deepEqual(delayed,{local:2,active:2,mirror:false,draft:'先別發出',sig:'另一個分頁',saved:true});
  // A separate page exercises actual storage event delivery. Preserve
  // an unsaved edit without silently replacing the other editor's draft.
  await child.evaluate(()=>{
    const inst=WOS.instance();
    inst.openComp(); inst.useDraft('elsewhere'); inst.cdSet({text:'本頁的修改'});
  });
  const peer=await page.context().newPage();
  await peer.route(base+'/moments-peer',r=>r.fulfill({status:200,contentType:'text/html',body:'<title>第二頁</title>'}));
  await peer.goto(base+'/moments-peer');
  await peer.evaluate(id=>{
    const key=Object.keys(localStorage).find(k=>(k==='warmth.moments'||k.endsWith(':warmth.moments')) &&
      JSON.parse(localStorage.getItem(k))?.posts.some(p=>p.id===id));
    const d=JSON.parse(localStorage.getItem(key));
    d.drafts[0].cd.text='第二頁的修改';
    d.sig='編輯草稿';
    d.posts=d.posts.filter(p=>p.id!==id);
    const news=JSON.parse(localStorage.getItem(key)).posts.find(p=>p.id===id);
    d.removedMirrors=[news.srv];
    localStorage.setItem(key,JSON.stringify(d));
  },refs.id);
  await page.bringToFront();
  await child.waitForFunction(id=>!WOS.instance().post(id) && WOS.instance().state.data.sig==='編輯草稿',refs.id,{timeout:9000});
  const drafts=await child.evaluate(()=>{
    const inst=WOS.instance();
    if(!inst.state.comp||inst.state.cd?.text!=='本頁的修改')throw Error('editor lost the input');
    inst.saveDraft(true);
    const data=JSON.parse(localStorage.getItem('warmth.moments'));
    return [data.drafts.find(d=>d.id==='elsewhere').cd.text,data.drafts.find(d=>d.id!=='elsewhere')?.cd.text,!!inst.state.comp];
  });
  assert.deepEqual(drafts,['第二頁的修改','本頁的修改',false]);
  await peer.close();
  const after=await snapshot();
  assert.equal(after.active,undefined);
  assert.equal(after.local,undefined);
  assert.equal(after.mirror,false);
  // Read and update within one task, before the storage event can arrive.
  // The previous timer must not be allowed to publish a cancelled job.
  const cancelled=await child.evaluate(key=>{
    const inst=WOS.instance(), text='已取消的公開排程';
    const job={id:'schedule',at:Date.now()-500,post:inst.buildPost({...inst.CD0,text,vis:'all'})};
    if(!inst.storeMoments({...inst.state.data,sched:[job]}))throw Error('schedule');
    const d=JSON.parse(top.localStorage.getItem(key));
    d.sched=[];
    top.localStorage.setItem(key,JSON.stringify(d));
    inst.clock();
    return [JSON.parse(localStorage.getItem(key)).posts.some(p=>p.text===text),
      !!top.YWVecMemApp.db.get('SELECT id FROM posts WHERE content=?',text),inst.state.data.sched.length];
  },key);
  assert.deepEqual(cancelled,[false,false,0]);
  // Never overwrite an unrecognised release, malformed snapshot, or
  // deliberate removal with a stale post or an automatic delayed save.
  for (const raw of ['{"v":47,"posts":[]}','{"v":1,"posts":[',null]) {
    const protectedData=await child.evaluate(({key,raw})=>{
      const inst=WOS.instance(), db=top.YWVecMemApp.db, text='仍然留在輸入框';
      const valid=localStorage.getItem(key);
      inst.openComp({text});
      inst.toggleSave(inst.state.data.posts[0].id);
      if(raw==null)top.localStorage.removeItem(key);else top.localStorage.setItem(key,raw);
      const blocked=inst.publishPost({...inst.buildPost({...inst.CD0,vis:'all',text}),at:Date.now()})===false;
      return {blocked,valid,mirror:!!db.get('SELECT id FROM posts WHERE content=?',text)};
    },{key,raw});
    assert.ok(protectedData.blocked&&!protectedData.mirror);
    await page.waitForTimeout(520);
    const preserved=await child.evaluate(({key,valid,raw})=>{
      const inst=WOS.instance();
      const result=[localStorage.getItem(key)===raw,inst.state.cd?.text,inst.state.comp];
      top.localStorage.setItem(key,valid);
      return result;
    },{key,valid:protectedData.valid,raw});
    assert.deepEqual(preserved,[true,'仍然留在輸入框',true]);
    await child.waitForFunction(()=>WOS.instance().state.data.posts.some(p=>p.srv==='start-feed')&&!WOS.instance()._momentBlocked);
  }
  const overlap=await child.evaluate(key=>{
    const inst=WOS.instance(),db=top.YWVecMemApp.db, storage=localStorage;
    const before=storage.getItem(key), read=inst.ls;
    const remote=JSON.parse(before);
    remote.sig='寫入前的另一項更新';
    let attempts=0;
    inst.ls=()=>({
      getItem(k) {
        if(k===key && ++attempts===2) top.localStorage.setItem(key,JSON.stringify(remote));
        return storage.getItem(k);
      },
      setItem(k,v) { storage.setItem(k,v); },
      removeItem(k) { storage.removeItem(k); }
    });
    const text='提交過程更換了內容';
    try {
      const refused=inst.publishPost({...inst.buildPost({...inst.CD0,text,vis:'all'}),at:Date.now()})===false;
      return {refused,attempts,owner:JSON.parse(storage.getItem(key)).sig,
        mirrored:!!db.get('SELECT id FROM posts WHERE content=?',text)};
    } finally { inst.ls=read; }
  },key);
  assert.deepEqual(overlap,{refused:true,attempts:2,owner:'寫入前的另一項更新',mirrored:false});
  await child.waitForFunction(()=>WOS.instance().state.data.sig==='寫入前的另一項更新');
  const rollback=await child.evaluate(key=>{
    const inst=WOS.instance(), db=top.YWVecMemApp.db, tx=db.tx;
    const text='提交後的復原';
    const d=JSON.parse(localStorage.getItem(key));
    let written=false;
    db.tx=function (fn,...args) {
      return tx.call(this,(...params)=>{
        const result=fn(...params);
        if (JSON.parse(localStorage.getItem(key)).posts.some(p=>p.text===text)) {
          written=true;
          d.sig='不要覆蓋這一筆';
          top.localStorage.setItem(key,JSON.stringify(d));
          throw Error('rollback fixture');
        }
        return result;
      },...args);
    };
    try {
      const refused=inst.publishPost({...inst.buildPost({...inst.CD0,text,vis:'all'}),at:Date.now()})===false;
      return {refused,written,peer:JSON.parse(localStorage.getItem(key)).sig,
        mirrored:!!db.get('SELECT id FROM posts WHERE content=?',text)};
    } finally { db.tx=tx; }
  },key);
  assert.deepEqual(rollback,{refused:true,written:true,peer:'不要覆蓋這一筆',mirrored:false});
  await child.waitForFunction(()=>WOS.instance().state.data.sig==='不要覆蓋這一筆');
  const pending=await child.evaluate(()=>{
    const inst=WOS.instance();
    const old=inst.timers.size, untouched=inst.later(30000,()=>{throw Error('uncancelled timer')});
    for(let i=0;i<250;i++)inst.persist();
    const after=inst.timers.size;
    inst.flushMoments();
    const retained=inst.timers.has(untouched);
    inst.cancelLater(untouched);
    return {change:after-old,retained,net:inst.timers.size-old};
  });
  assert.deepEqual(pending,{change:2,retained:true,net:0});
  assert.deepEqual(errors,[]);
  console.log('✓ Distinct saves, withdrawal, draft fork, cancelled schedule, newer, invalid and removed data');
}finally{await browser.close();srv.close();}
