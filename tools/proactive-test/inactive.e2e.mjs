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
    body:source.replace(start,'(window.rhythmLab=e)')+
      '\nwindow.rhythmProbe={Tx,ywCatchups,ywCplTick,ywInitOf,En,ywScheduleRoster,checkVisits(){ywVisitBooted=ywFileEpoch;ywVisitAutoAt=0;ywVisitTick(YWVecMemApp)}};'}));
  page.on('pageerror',e=>errors.push(e.message));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'rhythm_fixture',login:'tester',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp&&window.rhythmProbe&&window.rhythmLab&&window.WarmthOS?.homeReady&&window.WarmthTasks?.run,null,{timeout:45000});
  const result=await page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e,p=rhythmProbe,at=new Date(2026,10,18,13,45).getTime();
    await p.ywCatchups.get(db)?.result;
    e.now=()=>new Date(at);
    db.setSetting('angel:sim',false);
    db.setSetting('yw:initMode','all');
    db.setSetting('yw:initQuiet',{enabled:false});
    const count=640;
    const portrait='local-image-'.padEnd(16384,'z');
    const profile='角色'.repeat(960);
    db.tx(()=>{
      for(let i=0;i<count;i++){
        const flags=i%4?{proactiveOff:true}:{sandbox:true};
        db.run("INSERT INTO characters(id,name,kind,avatar,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?,?)",
          'skip_'+i,'fixture '+i,portrait,JSON.stringify({...flags,persona:profile+i,visit:{friends:[{id:'skip_1',on:true}]}}),at+i,at);
      }
    });
    const columns=db.get("SELECT count(*) n, sum(length(avatar)) avatars, sum(length(data)) data FROM characters");
    const stats={slices:0,fields:0,avatars:0,modeReads:0,ids:0,index:false,visits:false,ms:0,scheduleMs:0};
    const all=db.all, setting=db.getSetting;
    let query;
    const started=performance.now();
    db.all=function(sql,...args){
      const rows=all.call(this,sql,...args);
      if(/FROM json_each\(\?\) pick JOIN characters/.test(sql))stats.slices++;
      if(sql.includes("json_array_length(data,'$.visit.friends')"))stats.visits=true;
      if(sql.startsWith('SELECT id FROM characters WHERE')&&sql.includes('ORDER BY pinned')){
        stats.ids+=rows.length;
        query=sql;
      }
      if(sql.includes('characters'))for(const row of rows){
        stats.fields+=row.data?.length||0;
        stats.avatars+=row.avatar?.length||0;
      }
      return rows;
    };
    db.getSetting=function(key,...rest){
      if(key==='yw:initMode')stats.modeReads++;
      return setting.call(this,key,...rest);
    };
    try{
      await p.Tx(e,true);
      stats.scheduleMs=performance.now()-started;
      p.checkVisits();
      if(await p.ywCplTick(e))throw Error('disabled contact was scheduled');
    }finally{ db.all=all;db.getSetting=setting; }
    stats.ms=performance.now()-started;
    if(query)stats.index=db.all('EXPLAIN QUERY PLAN '+query).some(row=>row.detail.includes('idx_role_wake'));
    if(db.get("SELECT 1 FROM jobs WHERE character_id LIKE 'skip_%'")||
      db.get("SELECT 1 FROM inner_state WHERE character_id LIKE 'skip_%'"))throw Error('disabled role received a job');
    const shape=db.get("SELECT count(*) n, sum(length(avatar)) avatars, sum(length(data)) data FROM characters");

    // Compare with the same Q7/permission decisions as the full settings
    // list, including ties, older field types, role edits and SQL rollback.
    const mixed=[
      {sandbox:true},{proactiveOff:true},{proactiveOff:false},{sandbox:false},
      {proactiveOff:1},{proactiveOff:0},{proactiveOff:null},{proactiveOff:'false'},
      {sandbox:'true'},{sandbox:1},{persona:'"proactiveOff":true'},{}
    ];
    db.tx(()=>{
      mixed.forEach((data,i)=>db.run("UPDATE characters SET kind=?,pinned=?,data=?,created_at=? WHERE id=?",
        i===11?'npc':i%3===0?'official':'custom',i%2,JSON.stringify(data),at,'skip_'+i));
    });
    const actual=()=>p.En(db,{fields:'data',wakeOnly:true}).filter(ch=>p.ywInitOf(e,ch).ok).map(ch=>ch.id);
    const prior=()=>p.En(db,{fields:'data'}).filter(ch=>p.ywInitOf(e,ch).ok).map(ch=>ch.id);
    const order=prior(), fast=actual(), selected=db.all(query).map(row=>row.id);
    db.run("UPDATE characters SET data='{}' WHERE id='skip_1'");
    db.run("UPDATE characters SET data=? WHERE id='skip_2'",JSON.stringify({proactiveOff:true}));
    try{
      db.tx(()=>{
        db.run("UPDATE characters SET data='{}' WHERE id='skip_0'");
        throw Error('rollback fixture');
      });
    }catch(err){if(err.message!=='rollback fixture')throw err;}
    const changed=actual(), expected=prior();
    db.setSetting('yw:initMode','none');
    const stopped=p.ywScheduleRoster(e,false,changed).size;
    return {columns,shape,stats,order,fast,selected,changed,expected,stopped};
  });
  const {columns,shape,stats,order,fast,selected,changed,expected,stopped}=result;
  console.log('candidate scan',JSON.stringify(stats));
  assert.equal(columns.n,640);
  assert.deepEqual(shape,columns);
  assert.deepEqual(fast,order);
  assert.ok(order.length>2);
  assert.ok(selected.length<12 && order.every(id=>selected.includes(id)));
  assert.deepEqual(changed,expected);
  assert.ok(changed.includes('skip_1')&&!changed.includes('skip_2')&&!changed.includes('skip_0'));
  assert.equal(stopped,0);
  assert.equal(stats.slices,0);
  assert.equal(stats.avatars+stats.fields+stats.ids,0);
  assert.ok(stats.modeReads<6);
  assert.ok(stats.index && stats.visits);
  assert.deepEqual(errors,[]);
  console.log('✓ 640 inactive profiles skipped, permission order preserved after edits and rollback');
}finally{await browser.close();srv.close();}
