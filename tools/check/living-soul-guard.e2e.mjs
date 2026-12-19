// Real SQLite, real cancellation paths. The test-only hook replaces the interval
// with a manual trigger and delays the synthetic provider beyond revocation.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {localBrowser} from './browser-fixture.mjs';
const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const start='e.scheduler.start(5e3)';
assert.equal(source.split(start).length,2);
const fixture=source.replace(start,'(window.soulLab={LY,Wo,sc,Ye,RS,zA,ywSoulPulse,ywSoulStep,ywPauseSet,ywSoulQueues,ywInitSweep,ywSoulMode,ywBackgroundWriters})');
const {browser,page,base,srv}=await localBrowser();
const errors=[];
try {
  page.on('pageerror',e=>errors.push(e.message));
  page.on('console',m=>{if (m.text().includes('[inner]')) errors.push(m.text().slice(0,80));});
  await page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body:fixture}));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    sessionStorage.setItem('warmth.intro.session','1');
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'u_soul_guard',login:'local',nick:'測試'}));
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.YWVecMemApp && window.soulLab && window.WarmthOS?.homeReady,null,{timeout:45000});
  const results=await page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e,p=soulLab,H=36e5;
    let t=new Date(2026,11,17,14).getTime();
    e.now=()=>new Date(t);e.rand=()=>.36;
    db.setSetting('angel:sim',false);
    db.setSetting('yw:initMode','all');
    let date=p.Ye(e.now());
    const schedule=[
      {time:'07:00',activity:'起床'},{time:'09:00',activity:'工作',busy:true},{time:'12:00',activity:'午餐'},
      {time:'13:00',activity:'看書'},{time:'18:00',activity:'晚餐'},{time:'22:30',activity:'準備休息'}
    ];
    const life=()=>({energy:90,fatigue:0,needs:Object.fromEntries(['好奇','生產','放鬆','社交','創作','學習','反思','娛樂'].map(k=>[k,55])),
      doing:'study',steppedAt:t,day:date,footprintsToday:0,copyToday:0,hold:null});
    function add(id,caseName) {
      const room='conv_'+id;
      db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",id,id,
        JSON.stringify({growth:{enabled:false},persona:'練習繪畫',likes:['素描']}),t-10*24*H,t);
      db.run("INSERT INTO conversations(id,type,members,settings,created_at) VALUES(?,'direct',?,'{}',?)",room,JSON.stringify([id]),t-24*H);
      db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,'user','text',?,'{}',?)",'msg_'+id,room,'公園寫生',t-1);
      if (caseName!=='schedule') db.run("INSERT INTO daily(date,kind,ref,data) VALUES(?,'schedule',?,?)",date,id,JSON.stringify(schedule));
      const doc={version:1,life:life(),bornAt:caseName==='self'?t-20*24*H:t-2*H,dreamTriedAt:t};
      if (caseName==='life') doc.lifeLog=[0,1].map(n=>({id:'act'+n,at:t-H+n,action:'create',reason:'need',day:date,text:'畫畫',label:'畫畫',copy:true,writtenAt:null}));
      if (caseName==='artifact') doc.artifacts=[{at:t-H,id:'art',goalType:'創作',form:'心得',title:'寫生',text:''}];
      if (caseName==='dream') { doc.bornAt=t-24*H; delete doc.dreamTriedAt; }
      db.run("INSERT INTO inner_state(character_id,data,updated_at) VALUES(?,?,?)",id,JSON.stringify(doc),t);
    }
    const log=[];
    const raw=id=>db.get('SELECT data FROM inner_state WHERE character_id=?',id).data;
    const set=(id,on)=>p.sc(e,id,{data:{proactiveOff:!on}});
    const delay=()=>new Promise(r=>setTimeout(r,0));
    for (const tag of ['schedule','life','artifact','self','dream']) {
      const id='local_'+tag;
      if (tag==='dream') t=new Date(2026,11,18,3,0).getTime();
      date=p.Ye(e.now());
      db.tx(()=>add(id,tag));
      let resolve,signal,began;
      const wait=new Promise(r=>began=r),late=new Promise(r=>resolve=r),calls=[];
      e.llm.get=()=>({name:'test-provider',stream:async input=>{
        calls.push(input.tag||'schedule'); signal=input.signal; began('started');
        await late;
        return tag==='schedule'?JSON.stringify(schedule):'LATE_ROLE_TEXT';
      }});
      const work=p.LY(e,id);
      await Promise.race([wait,work]);
      if (!signal) throw Error('expected model request for '+tag+', observed '+JSON.stringify(calls));
      const repeated=p.LY(e,id);
      await delay();
      set(id,false);
      t+=H;
      set(id,true);
      // The shared day reader cancels its provider in finally once no reader remains.
      await delay();
      const aborted=signal.aborted;
      const before=raw(id);
      resolve();
      await Promise.all([work,repeated]);
      await delay();
      const after=raw(id);
      log.push({tag,calls,aborted,unchanged:before===after,thaw:JSON.parse(before).life.steppedAt===t,
        noLateText:!after.includes('LATE_ROLE_TEXT'),active:p.ywBackgroundWriters.get(db)?.size||0,
        extra:db.get("SELECT COUNT(*) n FROM footprints WHERE character_id=?",id).n,
        schedule:db.get("SELECT COUNT(*) n FROM daily WHERE ref=? AND kind='schedule'",id).n});
    }
    // Force a transaction error on the progress update after writing footprints.
    const id='rollback';
    db.tx(()=>add(id,'life'));
    const before=raw(id),run=db.run;
    t+=4*H;
    e.llm.get=()=>({name:'mock'});
    let thrown=false;
    db.run=function(sql,...args) {
      if(sql.startsWith('INSERT INTO inner_state') && args[0]===id)throw Error('synthetic-write-error');
      return run.call(db,sql,...args);
    };
    try{p.ywSoulStep(e,id,t);}catch(err){thrown=err.message==='synthetic-write-error';}
    finally{db.run=run;}
    const clean=before===raw(id)&&!db.get('SELECT id FROM footprints WHERE character_id=?',id);
    const once=p.ywSoulStep(e,id,t),again=p.ywSoulStep(e,id,t);
    const steps=JSON.parse(raw(id)).life.trail.length;
    const only=JSON.parse(raw('local_life')).life.steppedAt;
    // A global opt-out and a per-character opt-out use the same no-replay rule.
    const mode=async m=>{
      const r=await fetch('/api/proactive',{method:'PUT',headers:{'Content-Type':'application/json'},body:JSON.stringify({mode:m})});
      if(!r.ok) throw Error('mode '+r.status);
    };
    await mode('none');
    t+=4*H;
    const stopped=p.ywSoulStep(e,id,t);
    await mode('all');
    const resumed=JSON.parse(raw(id)).life.steppedAt===t && JSON.parse(raw('local_life')).life.steppedAt===t;
    return {log,thrown,clean,once,again,steps,stopped,resumed,wasIndependent:only<t-4*H};
  });
  console.log(JSON.stringify(results));
  for(const x of results.log) {
    assert.deepEqual(x.calls,[x.tag]);
    assert.equal(x.aborted,true,x.tag);
    assert.equal(x.unchanged && x.noLateText && x.thaw,true,x.tag);
    assert.equal(x.active,0);
    assert.equal(x.extra,0);
    assert.equal(x.schedule,x.tag==='schedule'?0:1);
  }
  const {log,...other}=results;
  assert.equal(log.length,5);
  assert.deepEqual(other,{thrown:true,clean:true,once:true,again:false,steps:8,stopped:false,resumed:true,wasIndependent:true});
  assert.deepEqual(errors,[]);
  console.log('✓ 作息、生活小記、作品、自我描述、夢境中止與拒收，單次寫入及回滾，角色獨立停用和全域暫停。');
} finally {
  await browser.close();srv.close();
}
