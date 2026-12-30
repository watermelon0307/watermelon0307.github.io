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
      '\nwindow.rhythmProbe={Tx,ywCatchups,ywReviewEarlier,ywCplTick,zE,EyA,ywRhythmSamples,ywInitSweep,M1,d$,ywQuietHours,ywQuietEnd,KeA,ur,EmA,fc,zA,vnA,MxA,ywScheduleRoster,ywContactMotivation,ywNextContact,ywPerceptWho};'}));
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
  await page.waitForFunction(()=>window.__yuwenLocal?.ok&&window.YWVecMemApp&&window.rhythmProbe&&window.rhythmLab,null,{timeout:45000});
  const result=await page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e,p=rhythmProbe,at=new Date(2026,10,18,13,45).getTime(),day=86400000;
    // Boot recovery runs even when the periodic scheduler is disabled. Let
    // it finish on the empty profile before inserting the 321 test roles.
    // Otherwise the asynchronous flush can book r2 before the missing-only query.
    await p.ywCatchups.get(db)?.result;
    e.now=()=>new Date(at); e.rand=()=>.3;
    db.setSetting('angel:sim',false);
    db.setSetting('user',{...db.getSetting('user',{}),autoRhythm:true});
    db.setSetting('yw:initQuiet',{enabled:true,start:'22:00',end:'07:15'});
    db.setSetting('yw:initMode','chatted');
    db.tx(()=>{
      for(let n=0;n<321;n++){
        const id='r'+n,c='c'+n;
        const data={emotion:{off:n===6},activeness:n===318?0:70,proactiveOff:n===317,proactiveDailyCap:n===319?0:4,
          rel:n===316?{pause:{at:at-864e5,autoResume:false}}:undefined,sandbox:n===320};
        db.run("INSERT INTO characters(id,name,kind,data,created_at,updated_at) VALUES(?,?,'custom',?,?,?)",
          id,'成員 '+n,JSON.stringify(data),at+n,at+n);
        db.run("INSERT INTO conversations(id,type,title,members,last_message_at,last_read_at,created_at) VALUES(?,'direct','',?,?,?,?)",
          c,JSON.stringify([id]),at-1,at-1,at-day);
        if(n===312)continue;
        const meta=n===313?{imported:true}:n===314?{recalled:true}:n===315?{rejected:true}:{};
        db.run("INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at) VALUES(?,?,'user','text','測試',?,?)",
          'm'+n,c,JSON.stringify(meta),at-1);
      }
      db.run(`WITH RECURSIVE items(n) AS (SELECT 1 UNION ALL SELECT n+1 FROM items WHERE n<50000)
        INSERT INTO messages(id,conversation_id,sender,kind,content,meta,created_at)
        SELECT 'row_'||n,'c2','user','text','測試','{}',?-((n%13)*86400000)-((n*3571)%48000000)
        FROM items`,at);
      for (let n=2;n<20;n++) {
        const id='r'+n,state=p.EmA(at,p.zA(db,id).data.personality,e.data.tuning.emotion);
        state.drives.miss=n*.035;
        p.fc(e,id,state);
      }
      db.run("UPDATE char_state SET data='{}' WHERE character_id='r3'");
      db.setSetting('pstate:r5',{unanswered:3,lastUserAt:at-60000});
      db.setSetting('pstate:r316',{lastUserAt:at-1});
      db.run("INSERT INTO comments VALUES('mine','post','user','me','留言',NULL,?)",at);
      const job=(id,type,c,payload={},status='pending')=>db.run("INSERT INTO jobs(id,type,character_id,run_at,payload,status,created_at) VALUES(?,?,?,?,?,?,?)",
        id,type,c,at+300000,JSON.stringify(payload),status,at);
      job('running','proactive','r0',{},'running');
      job('existing','proactive','r1');
      job('mineReply','char_comment','r1',{postId:'post',replyTo:'mine'});
      job('wrongPost','char_comment','r1',{postId:'wrong',replyTo:'mine'});
      job('post','char_comment','r1');
      job('appointment','reminder','r1');
      job('alarm','reminder','r2',{kind:'call'});
      job('blocked','proactive','r317');
    });
    await __yuwenLocal.flush();
    function measure(fn) {
      const tracker={reads:0,writes:0,rhythm:0},restore=[];
      for(const k of ['all','get','run']) {
        const saved=db[k];
        db[k]=function(sql,...args) {
          tracker[k==='run'?'writes':'reads']++;
          if(sql.includes('WITH spans AS'))tracker.rhythm++;
          return saved.call(this,sql,...args);
        };
        restore.push(()=>db[k]=saved);
      }
      const start=performance.now();
      try {fn();tracker.ms=+(performance.now()-start).toFixed(1);return tracker;}
      finally {restore.forEach(f=>f());}
    }
    const roster=p.ywScheduleRoster(e,true), map=p.ywContactMotivation(e,roster);
    if (!roster.has('r2') || roster.has('r0') || roster.has('r1'))
      throw Error('Missing-only roster must include r2 and exclude the running and pending roles');
    const compared=[...roster.values()].filter(({role})=>Number(role.id.slice(1))<22);
    const parity=compared.every(({role})=>p.MxA(e,role.id)===p.MxA(e,role.id,map) &&
      JSON.stringify(p.vnA(e,role.id))===JSON.stringify(p.vnA(e,role.id,map)));
    const pick={settings:()=>({on:true,who:'auto'})};
    let selected;
    const choose=measure(()=>{selected=p.ywPerceptWho(e,pick)?.id;});
    pick.settings=()=>({on:true,who:['r316','r317','r312']});
    const none=p.ywPerceptWho(e,pick)===null;
    const fill=measure(()=>p.ywInitSweep(e));
    const again=measure(()=>p.M1(e));
    const scheduled=db.all("SELECT id,character_id,run_at FROM jobs WHERE type='proactive' AND status IN ('pending','running') ORDER BY character_id");
    const quiet=p.ywQuietHours(e);
    const invalid=scheduled.filter(x=>p.ywQuietEnd(quiet,new Date(x.run_at)));
    const old=()=>p.EyA(db.all("SELECT created_at t FROM messages WHERE sender='user' AND created_at>? AND json_extract(meta,'$.imported') IS NULL AND NOT coalesce(json_extract(meta,'$.recalled'),0) AND NOT coalesce(json_extract(meta,'$.rejected'),0)",at-14*day).map(x=>x.t),e.now());
    const current=()=>p.EyA(p.ywRhythmSamples(db,e.now()),e.now());
    const a=old(),b=current(), samples=[[],[]];
    for(let i=0;i<8;i++)for(const key of (i%2?[1,0]:[0,1])){
      const start=performance.now();
      (key?current:old)();
      samples[key].push(+(performance.now()-start).toFixed(2));
    }
    // Compare a full settings sweep with the asynchronous boot path.
    // Only the schedule is under test. The independent life simulation is
    // paused through the real resume guard and no provider is contacted.
    const pendingRoles=()=>db.all("SELECT character_id,status,run_at FROM jobs WHERE type='proactive' AND status IN ('pending','running') ORDER BY character_id");
    const baseline=pendingRoles();
    const clearGenerated=()=>db.run("DELETE FROM jobs WHERE type='proactive' AND id NOT IN ('existing','running')");
    async function recover(afterFirstSlice) {
      const tasks=window.WarmthTasks;
      if(!tasks?.run)throw Error('task runner missing');
      const stats={slices:0,spans:0,unneeded:0,inserts:0,avatars:0};
      let tracing=false;
      window.WarmthTasks={...tasks,run(work,options){
        if(options.key!=='proactive-recovery')return tasks.run(work,options);
        return tasks.run(signal=>{
          let result;
          tracing=true;
          try {result=work(signal);}
          finally {tracing=false;}
          if(++stats.slices===1 && afterFirstSlice)queueMicrotask(afterFirstSlice);
          return result;
        },options);
      }};
      const restore=[];
      for(const key of ['all','get','run']){
        const original=db[key];
        db[key]=function(sql,...args){
          if(tracing){
            if(sql.includes('WITH spans AS'))stats.spans++;
            if(sql.includes("SET status = 'cancelled'"))stats.unneeded++;
            if(sql.startsWith('INSERT INTO jobs'))stats.inserts++;
            if(sql.includes('SELECT * FROM characters'))stats.avatars++;
          }
          return original.call(this,sql,...args);
        };
        restore.push(()=>db[key]=original);
      }
      try {
        const task=p.Tx(e,true);
        p.ywCatchups.get(db).resumed(null);
        await task;
        return stats;
      } finally {
        window.WarmthTasks=tasks;
        for(const undo of restore)undo();
      }
    }
    clearGenerated();
    const boot=await recover(), same=()=>JSON.stringify(pendingRoles())===JSON.stringify(baseline);
    if(!same())throw Error('Boot recovery differs from the complete schedule');
    const booked=await recover();
    if(!same())throw Error('Reopening moved a running or pending job');
    clearGenerated();
    const recheck=await recover(()=>{
      db.run("UPDATE characters SET data=json_set(data,'$.proactiveOff',json('true')) WHERE id='r100'");
      db.run("UPDATE messages SET deleted_at=? WHERE id='m101'",at);
      db.run("INSERT INTO jobs(id,type,character_id,run_at,payload,status,created_at) VALUES('new_job','proactive','r102',?,'{}','running',?)",at+1,at);
    });
    const after=pendingRoles();
    if(after.length!==baseline.length-2 || after.some(x=>x.character_id==='r100'||x.character_id==='r101') ||
        after.filter(x=>x.character_id==='r102'&&x.status==='running'&&x.run_at===at+1).length!==1)
      throw Error('Latest opt-out, removed chat or concurrent job ignored');
    clearGenerated();
    const paused=await recover(()=>db.setSetting('yw:initMode','none'));
    if(pendingRoles().some(x=>Number(x.character_id.slice(1))>=8))
      throw Error('Scheduling continued after the user paused it');
    db.setSetting('yw:initMode','chatted');
    const recovery={boot,booked,recheck,paused};
    db.setSetting('user',{...db.getSetting('user',{}),autoRhythm:false,sleepStart:'23:00',sleepEnd:'06:00'});
    const checks={motivation:map};
    const times=compared.every(item=>p.ywNextContact(e,item.role,item,null,undefined,checks)===p.ywNextContact(e,item.role));
    const manual=p.ywNextContact(e,roster.get('r2').role,null,null,11*60);
    const shifted=new Date(at); shifted.setDate(shifted.getDate()+1); shifted.setHours(7,15,0,0);
    // A strong motivation and an old conversation make this a real early
    // candidate. It must not cross either quiet boundary, even at 13:45
    // when the current minute still permits sending.
    function checkEarlier(){
      clearGenerated();
      const id='r17', key='jump_day:'+id;
      const state=p.EmA(at,p.zA(db,id).data.personality,e.data.tuning.emotion);
      state.drives.miss=1; state.drives.worry=1; state.fatigue=0;
      p.fc(e,id,state);
      db.run("UPDATE messages SET created_at=? WHERE id='m17'",at-day);
      const book=(job,status='pending')=>db.run("INSERT INTO jobs(id,type,character_id,run_at,created_at,status) VALUES(?,'proactive','r17',?,?,?)",job,at+3600000,at,status);
      const test=(job,expected,count,reason)=>{
        const report=measure(()=>p.ywReviewEarlier(e));
        const due=db.get("SELECT run_at FROM jobs WHERE id=?",job).run_at;
        const used=db.getSetting(key,null)?.n??0;
        if(due!==expected || used!==count)throw Error(reason+' '+JSON.stringify({due,expected,count,used}));
        return report;
      };
      const untouched=why=>test('later',at+3600000,0,why);
      const data=patch=>db.run("UPDATE characters SET data=json_patch(data,?) WHERE id='r17'",JSON.stringify(patch));
      const quiet=(enabled,start='13:46',end='16:00')=>db.setSetting('yw:initQuiet',{enabled,start,end});
      const sleep=(start='13:46',end='15:00')=>db.setSetting('user',{...db.getSetting('user',{}),sleepStart:start,sleepEnd:end});
      book('later');
      quiet(true,'25:00'); untouched('invalid');
      quiet(true); untouched('upcoming quiet');
      data({quietOff:true}); untouched('global quiet even when role awake');
      data({quietOff:false}); quiet(false); sleep(); untouched('upcoming sleep');
      data({quietOff:true,proactiveDailyCap:0}); untouched('zero cap');
      data({proactiveDailyCap:4,proactiveOff:true}); untouched('off');
      data({proactiveOff:false,rel:{pause:{at:at-day,autoResume:false}}}); untouched('paused');
      data({rel:null});
      book('occupied','running'); untouched('running');
      db.run("DELETE FROM jobs WHERE id='occupied'");
      db.setSetting('yw:initMode','none');
      const idle=untouched('global off');
      db.setSetting('yw:initMode','chatted');
      const first=test('later',at+132000,1,'role awake');
      e.rand=()=>0;
      const next=test('later',at+132000,1,'same booking');
      sleep('23:00','06:00'); data({quietOff:false});
      book('tomorrow');
      db.run("DELETE FROM jobs WHERE id='later'");
      test('tomorrow',at+60000,2,'new booking');
      db.run("DELETE FROM jobs WHERE id='tomorrow'");
      book('limited');
      test('limited',at+3600000,2,'daily limit');
      db.run("UPDATE messages SET created_at=? WHERE id='m17'",at-1);
      e.rand=()=>.3; quiet(true,'22:00','07:15');
      return {idle,first,next};
    }
    const earlier=checkEarlier();
    db.setSetting('yw:initMode','none');
    const stop=measure(()=>p.ywInitSweep(e));
    const kept=db.all("SELECT id FROM jobs WHERE status='pending' AND character_id LIKE 'r%' ORDER BY id").map(r=>r.id);
    async function checkDisabled(){
      // 只比對這次工作前後的 SQLite 匯出。不能讓另一個分頁任務的非同步磁碟提交混入。
      const before=db.raw.exportSnapshot(),saved=db.raw.dirty;
      let writes=0,count,run,next;
      db.raw.dirty=function(...args){writes++;return saved.apply(this,args);};
      try{
        const counters=measure(()=>{run=p.ywCplTick(e);});
        count=counters.reads;
        if(await run!==0)throw Error('unexpected automatic event');
        next=db.raw.exportSnapshot();
      }finally{db.raw.dirty=saved;}
      return {reads:count,writes,unchanged:before.byteLength===next.byteLength &&
        before.every((b,i)=>next[i]===b)};
    }
    const disabled=[await checkDisabled()];
    db.setSetting('yw:initMode','all');
    db.setSetting('yw:initQuiet',{enabled:true,start:'12:00',end:'14:00'});
    disabled.push(await checkDisabled());
    db.setSetting('yw:initQuiet',{enabled:false,start:'12:00',end:'14:00'});
    db.run("UPDATE characters SET data=json_set(data,'$.proactiveOff',json('true'))");
    disabled.push(await checkDisabled());
    db.setSetting('yw:initMode','chatted');
    disabled.push(await checkDisabled());
    return {earlier,recovery,disabled,fill,again,stop,choose,selected,none,valid:map.size,parity,times,shifted:manual===shifted.getTime(),count:scheduled.length,invalid:invalid.length,unique:new Set(scheduled.map(x=>x.character_id)).size,
      correct:scheduled.every(x=>Number(x.character_id.slice(1))<312),kept,hadBoth:['running','existing'].every(id=>scheduled.some(r=>r.id===id)),
      full:a,indexed:b,samples};
  });
  console.log(JSON.stringify(result));
  const {boot,booked,recheck,paused}=result.recovery;
  for (const pass of Object.values(result.recovery)){
    assert.equal(pass.unneeded,0);
    assert.equal(pass.avatars,0);
    assert.ok(pass.inserts<=pass.slices);
  }
  assert.ok(boot.slices>1 && boot.inserts>0);
  assert.equal(boot.spans,1);
  assert.equal(booked.inserts,0);
  assert.equal(booked.spans,0);
  assert.equal(recheck.spans,2);
  assert.ok(paused.slices<=2);
  assert.ok(result.earlier.idle.reads<=1 && !result.earlier.idle.writes);
  assert.ok(result.earlier.first.reads<12 && result.earlier.first.writes===2);
  assert.equal(result.earlier.next.writes,0);
  assert.equal(result.disabled.length,4);
  for(const run of result.disabled)assert.ok(run.reads<=8 && run.writes===0 && run.unchanged);
  assert.equal(result.selected,'r5');
  assert.ok(result.none && result.choose.reads<8 && result.choose.writes===0);
  assert.equal(result.valid,16);
  assert.ok(result.parity && result.times && result.shifted);
  assert.equal(result.count,312);
  assert.equal(result.unique,312);
  assert.ok(result.correct && result.hadBoth);
  assert.equal(result.invalid,0);
  assert.equal(result.fill.rhythm,1);
  assert.ok(result.fill.reads<20&&result.fill.writes<=2);
  assert.equal(result.again.writes,0);
  assert.equal(result.again.rhythm,0);
  assert.ok(result.stop.reads<12&&result.stop.writes===1);
  assert.deepEqual(result.kept,['alarm','appointment','mineReply']);
  assert.deepEqual(result.full,result.indexed);
  assert.deepEqual(errors,[]);
} finally {await browser.close();srv.close();}
