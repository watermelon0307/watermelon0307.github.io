// Check real WASM SQLite, not a query count estimate. No requests to remote services.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';
const {browser,page,base,srv}=await localBrowser();
const errors=[];
try {
  const source=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
  const start='e.scheduler.start(5e3)';
  assert.equal(source.split(start).length,2);
  await page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',
    body:source.replace(start,'(window.visitLab=e)')+
      '\nwindow.visitProbe={ywCatchups,ywVisitTick,ywVisitBoot,expiry(ms){ywVisitAutoAt=0;localStorage.setItem(ywVisitLockKey,JSON.stringify({id:"peer",at:Date.now()-ms}));},epoch(){++ywFileEpoch;},go:ywVisitGo,running:()=>ywVisitPub(ywVisitActive())};'}));
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'resume_fixture',login:'tester',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp&&window.visitProbe&&window.visitLab&&window.WarmthOS?.homeReady&&window.WarmthTasks?.run,null,{timeout:45000});
  const count=Number(process.env.VISIT_ROWS||8192);
  assert.ok(Number.isInteger(count)&&count>=1000&&count<=100000);
  const result=await page.evaluate(async rows=>{
    const e=YWVecMemApp,{db}=e,p=visitProbe,at=new Date(2026,10,18,13,45).getTime();
    await p.ywCatchups.get(db)?.result;
    e.now=()=>new Date(at);
    db.setSetting('angel:sim',false);
    db.setSetting('yw:initMode','none');
    db.setSetting('yw:initQuiet',{enabled:false});
    const check=(v,m)=>{if(!v) throw Error(m);};
    const room=(id,owner='owner',settings={})=>db.run(
      "INSERT INTO conversations(id,type,members,settings,created_at) VALUES (?,'direct',?,?,1)",
      id,JSON.stringify([owner]),JSON.stringify(settings));
    room('visit_archive');
    room('other','somebody_else');
    room('sealed','owner',{sealAt:at});
    const put=(id,conv,extra={},gone=null,meta)=>{
      const v={visit:{id:'v'+id,host:'owner',guest:'friend',head:1,st:'run'},...extra};
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at,deleted_at) "+
        "VALUES(?,?,'system','system','串門',?,?,?)",id,conv,meta??JSON.stringify(v),at-20,gone);
    };
    db.run("WITH RECURSIVE seq(i) AS (VALUES(1) UNION ALL SELECT i+1 FROM seq WHERE i<?) "+
        "INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) "+
        "SELECT 'r_'||i,'visit_archive',CASE WHEN i%13<6 THEN 'user' ELSE 'actor' END,"+
        "CASE WHEN i%97=0 THEN 'system' ELSE 'text' END,'既有聊天紀錄，不應參與復原',"+
        "CASE WHEN i%993=0 THEN '{\"visit\":{\"st\":\"done\"}}' ELSE '{}' END,?+i FROM seq",rows,at-400000);

    db.tx(()=>{
      for(let i=0;i<23;i++) put('open'+i,'visit_archive');
      put('foreign','other');
      put('gone','visit_archive',{},at);
      put('private','sealed');
      put('hidden','visit_archive',{hidden:true});
      put('recall','visit_archive',{recalled:true});
      put('damaged','visit_archive',{},null,'{"visit":');
    });
    const read=id=>db.get('SELECT meta FROM messages WHERE id=?',id)?.meta;
    const keep=['foreign','gone','private','hidden','recall','damaged'];
    const untouched=keep.map(read);
    const result=()=>db.all("SELECT id,meta FROM messages WHERE kind='system' AND deleted_at IS NULL "+
      "AND instr(meta,'\"visit\"')>0 AND json_valid(meta)").map(r=>({...r,v:JSON.parse(r.meta).visit}));
    const ends=()=>result().filter(r=>r.v?.end==='cut');
    const oldAll=db.all, run=db.run, publish=e.bus.publish, events=[];
    const scans=[];
    e.bus.publish=function(evt) {
      if (evt.message?.meta?.visit) events.push([evt.type,evt.message.meta.visit.id,db.txDepth]);
      return publish.apply(this,arguments);
    };
    db.all=function(sql,...params) {
      if(sql.includes('$.visit.st')) scans.push({sql,params});
      return oldAll.call(this,sql,...params);
    };
    const tick=()=>p.ywVisitTick(e);
    p.expiry(10);
    tick();tick();
    check(!scans.length&&!events.length&&!ends().length,'opened live visit');
    p.expiry(181000);
    let fault=0;
    db.run=function(sql,...args) {
      if(sql.startsWith('INSERT INTO messages')&&++fault===2)throw Error('fixture write interruption');
      return run.call(this,sql,...args);
    };
    try{tick();}finally{db.run=run;}
    check(fault===2&&!ends().length&&!events.length,'partial recovery escaped rollback');
    check(result().filter(r=>r.v?.st==='cut').length===0,'rollback changed a head');
    tick();
    const first=ends().length;
    check(first>0&&first<=20,'unbounded or absent recovery');
    tick();tick();
    const complete=ends(), closed=new Set(complete.map(r=>r.v.id));
    check(closed.size===23&&complete.length===23,'duplicate or lost closing message');
    check(events.length===46&&events.every(x=>x[2]===0),'events fired inside transaction or twice');
    check(result().filter(r=>r.v?.st==='cut').length===23,'wrong head count');
    check(keep.every((id,i)=>read(id)===untouched[i]),'archived, corrupt or unrelated entry changed');
    const settled=scans.length;
    tick();tick();
    check(scans.length===settled&&events.length===46,'idle work after successful pass');
    put('after_restore','visit_archive');
    p.epoch();tick();tick();
    check(ends().length===24&&JSON.parse(read('after_restore')).visit.st==='cut','new save was skipped');
    const plans=scans.map(({sql,params})=>db.all('EXPLAIN QUERY PLAN '+sql,...params).map(r=>r.detail));
    check(plans.every(p=>p.some(d=>d.includes('idx_messages_visit_pair'))),'full scan '+JSON.stringify(plans));
    db.all=oldAll;
    e.bus.publish=publish;
    check(db.get("SELECT COUNT(*) AS n FROM messages WHERE id LIKE 'r\\_%' ESCAPE '\\'").n===rows,'lost history');
    const create=async name=>{
      const res=await fetch('/api/characters',{method:'POST',headers:{'Content-Type':'application/json'},
        body:JSON.stringify({name,data:{age:26,persona:'記錄觀察的插畫家'}})});
      const body=await res.json();
      check(res.ok&&body.character?.id,'create');
      return body.character.id;
    };
    const a=await create('小林'),b=await create('小秋');
    const set=await fetch('/api/characters/'+a+'/visit',{method:'PUT',headers:{'Content-Type':'application/json'},
      body:JSON.stringify({freq:'off',friends:[{id:b,on:true,note:''}]})});
    check(set.ok,'configure contacts');
    const start=p.go(e,a,'user');
    check(p.running()?.host===a,'missing host');
    p.epoch();
    check(!p.running()&&(await start).error,'stale pick launched a chat');
    const go=await p.go(e,a,'user');
    check(go.ok&&p.running()?.id===go.id,'new chat after file change');
    const snapshot=()=>result().filter(x=>x.v?.id===go.id).map(x=>x.meta).join('|');
    const saved=snapshot();
    check(saved&&saved.includes('"run"'),'live headers');
    p.epoch();
    const publicState=await (await fetch('/api/visits/now')).json();
    check(!publicState.running,'exposed old visit');
    await new Promise(r=>setTimeout(r,2300));
    check(saved===snapshot(),'stale job wrote into new save');
    tick();
    check(ends().length===26,'did not recover both sides exactly once');
    return {rows,first,scans:settled,restored:closed.size,plan:plans[0]};
  },count);
  assert.deepEqual(errors,[]);
  console.log('✓ visit recovery, stale lease, atomic retry, two owners, archived and hidden messages',JSON.stringify(result));
} finally {await browser.close();srv.close()}
