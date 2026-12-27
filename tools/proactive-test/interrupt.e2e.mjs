// Exercise the shipped scheduler and SQLite routes. Pause the mock provider before
// it returns, even if its caller aborts. No provider, credentials or network needed.
import assert from 'node:assert/strict';
import {readFile} from 'node:fs/promises';
import {localBrowser} from '../check/browser-fixture.mjs';

const {browser,page,base,srv}=await localBrowser();
const errors=[];
try {
  page.on('pageerror',e=>errors.push(e.message));
  const source=await readFile(new URL('../../index.app.js',import.meta.url),'utf8');
  const start='e.scheduler.start(5e3)';
  assert.equal(source.split(start).length,2);
  await page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',
    body:source.replace(start,'(window.contactJobs=e.scheduler)')+
      '\nwindow.contactProbe={zA,sc,Rt,N1,HC,Kf,ou,SAA,bAA,zeA,KeA,PSA,DxA,TFA,OFA,rp,ywPushDeliver,ywPushPrepare,ywInitSweep};'}));
  await page.addInitScript(()=>{
    if(window!==top)return;
    Object.defineProperty(window,'YOWEN_AUTH_CONFIG',{get:()=>({}),set(){}});
    for(const k of ['warmth.intro.v2','warmth.intro.seen','warmth.beta.welcome.v1','warmth.guide.offer.v1'])
      localStorage.setItem(k,'1');
    localStorage.setItem('warmth.create.auto','off');
    localStorage.setItem('yowen_session',JSON.stringify({id:'init_fixture',login:'tester',nick:'測試'}));
    sessionStorage.setItem('warmth.intro.session','1');
  });
  await page.goto(base+'/index.html?from=intro',{waitUntil:'domcontentloaded'});
  await page.waitForFunction(()=>window.__yuwenLocal?.ok && window.contactJobs && window.contactProbe && window.YWVecMemApp,null,{timeout:45000});
  await page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e,p=contactProbe;
    const time=new Date(2026,6,13,14,0);
    e.now=()=>new Date(time);
    e.rand=()=>.95;
    db.setSetting('angel:sim',false);
    db.setSetting('user',{...db.getSetting('user',{}),autoRhythm:false,sleepStart:'23:00',sleepEnd:'08:00'});
    e.data.tuning.chat.voiceMessageChance=0;
    const request=async(path,body,method='PUT')=>{
      const res=await fetch(path,body===undefined?{}:{method,headers:{'content-type':'application/json'},body:JSON.stringify(body)});
      return {status:res.status,data:await res.json()};
    };
    const create=async name=>{
      const {status,data}=await request('/api/characters',{name,data:{persona:'喜歡畫畫。',relation:'同學',
        proactiveDailyCap:4,activeness:75,proactiveCallOff:true,opening:''}},'POST');
      if(status!==200)throw Error('Could not set up fixture '+status);
      return {id:data.character.id,conv:data.conversationId};
    };
    const one=await create('林杉'),two=await create('徐穗');
    const prefs=async patch=>{
      const {data,status}=await request('/api/proactive',patch);
      if(status!==200)throw Error('Contact settings '+status);
      return data;
    };
    const messages=actor=>db.all("SELECT sender,kind,content FROM messages WHERE conversation_id=? AND deleted_at IS NULL ORDER BY rowid",actor.conv);
    const log=actor=>db.get("SELECT COUNT(*) n FROM jobs WHERE type='proactive_log' AND character_id=?",actor.id).n;
    const reset=async()=>{
      time.setHours(14,0,0,0);
      db.setSetting('yw:spaceUntil',null);
      for (const actor of [one,two]) {
        db.setSetting('pstate:'+actor.id,{unanswered:0});
        p.sc(e,actor.id,{data:{rel:null,blocked:null,proactiveOff:false,activeness:75,proactiveDailyCap:4,proactiveCallOff:true}});
        db.run('UPDATE conversations SET settings=? WHERE id=?','{}',actor.conv);
      }
      db.run("DELETE FROM jobs WHERE type='proactive_log'");
      await prefs({mode:'all',quiet:{enabled:false,start:'23:00',end:'08:00'}});
      db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'");
    };
    const queue=(actor,type='greeting',payload={when:'morning'},offset=-1)=>{
      const id='test'+crypto.randomUUID(),now=e.now().getTime();
      db.run('INSERT INTO jobs(id,type,character_id,run_at,payload,created_at) VALUES(?,?,?,?,?,?)',
        id,type,actor.id,now+offset,JSON.stringify(payload),now);
      return id;
    };
    function provider({hold=false,split=false,fail=false}={}) {
      const gate=Promise.withResolvers(), seen=Promise.withResolvers();
      const info={calls:0,signals:[],release:gate.resolve,started:seen.promise};
      let seq=0;
      e.llm.get=()=>({name:'offline',model:'local',stream:async(input,write)=>{
        if(input.purpose!=='chat')return '';
        const n=++seq;
        info.calls++;
        info.signals.push(input.signal);
        const first='窗邊的植物長新葉了。'+n;
        if(split)write?.(first+'\n');
        seen.resolve();
        if(hold&&n===1)await gate.promise;
        if(fail)throw Error('mock interrupted');
        const last='看見一隻灰色小鳥。'+n;
        write?.(last);
        return split?first+'\n'+last:last;
      }});
      return info;
    }
    window.contactLab={e,db,p,request,one,two,prefs,messages,log,reset,queue,provider,time};
  });
  const revoked=await page.evaluate(async()=>{
    const {one,prefs,messages,log,reset,queue,provider,db}=contactLab;
    await reset();
    const before=messages(one).length;
    const mock=provider({hold:true}),id=queue(one);
    const job=contactJobs.tick();
    const started=await Promise.race([mock.started.then(()=>true),job.then(()=>false)]);
    if(!started)throw Error('Greeting did not contact the isolated model '+JSON.stringify(db.get('SELECT status,last_error FROM jobs WHERE id=?',id)));
    await prefs({mode:'none'});
    const aborted=!!mock.signals[0]?.aborted;
    mock.release();
    await job;
    return {calls:mock.calls,aborted,newRows:messages(one).length-before,log:log(one),
      emptyTurns:db.get('SELECT COUNT(*) n FROM turns t WHERE conversation_id=? AND NOT EXISTS(SELECT 1 FROM messages m WHERE m.turn_id=t.id)',one.conv).n,
      remaining:db.get("SELECT COUNT(*) n FROM jobs WHERE character_id=? AND type='proactive' AND status='pending'",one.id).n};
  });
  console.log('In-flight global opt-out',revoked);
  assert.deepEqual(revoked,{calls:1,aborted:true,newRows:0,log:0,emptyTurns:0,remaining:0});

  const changes=await page.evaluate(async()=>{
    const {e,db,p,one,two,prefs,request,messages,log,reset,provider,time}=contactLab;
    const scenarios={
      role:()=>prefs({chars:[{id:one.id,allow:false}]}),
      cap:()=>prefs({chars:[{id:one.id,cap:0}]}),
      quiet:()=>prefs({quiet:{enabled:true,start:'13:30',end:'17:00'}}),
      relation:()=>request('/api/characters/'+one.id+'/rel',{restrict:{proactive:false}},'POST'),
      revokeAndRestore:async()=>{await prefs({mode:'none'});await prefs({mode:'all'});},
      inProse:()=>prefs({mode:'none'}),
      interrupted:()=>prefs({mode:'none'}),
      clock:()=>time.setHours(22,30),
      sleep:()=>time.setHours(23,0),
      newLimit:()=>db.run("INSERT INTO jobs(id,type,character_id,status,run_at,created_at,payload) VALUES(?, 'proactive_log',?,'done',?,?,'{}')",
        'competing',one.id,time.getTime(),time.getTime()),
      other:()=>prefs({chars:[{id:two.id,allow:false}]})
    };
    const results={};
    for (const [key,change] of Object.entries(scenarios)) {
      await reset();
      if(key==='clock')await prefs({quiet:{enabled:true,start:'22:30',end:'07:00'}});
      if(key==='inProse')db.run('UPDATE conversations SET settings=? WHERE id=?',JSON.stringify({mode:'novel'}),one.conv);
      const mock=provider({hold:true,split:key!=='other',fail:key==='interrupted'});
      const before=messages(one).length;
      const hold=p.N1(e,one.id,'greeting','分享今天的天氣');
      const sent=await Promise.race([mock.started.then(()=>true),hold.then(()=>false)]);
      if(!sent)throw Error('No mock request at '+key);
      await change();
      const aborted=mock.signals[0]?.aborted;
      mock.release();
      const out=await hold;
      results[key]=[mock.calls,aborted,out.outcome,messages(one).length-before,log(one)];
    }
    return results;
  });
  console.log('Permission changes during generation',changes);
  for (const [key,value] of Object.entries(changes)){
    if(key==='other') {
      assert.deepEqual(value.slice(0,3),[1,false,'sent']);
      assert.ok(value[3]>0);
      assert.equal(value[4],1);
    } else assert.deepEqual(value,[1,!['clock','sleep','newLimit'].includes(key),'skipped',0,Number(key==='newLimit')],key);
  }

  const limits=await page.evaluate(async()=>{
    const {e,db,p,one,two,prefs,request,messages,log,reset,provider,time,queue}=contactLab;
    await reset();
    const old=e.data.tuning.proactive.hourlyCap;
    e.data.tuning.proactive.hourlyCap=1;
    const stub=provider({hold:true});
    const first=p.N1(e,one.id,'greeting','散步');
    await stub.started;
    const [same,second]=await Promise.all([p.N1(e,one.id,'care','聽音樂'),p.N1(e,two.id,'greeting','看書')]);
    stub.release();
    const sent=await first;
    const full=await p.N1(e,two.id,'care','散步');
    const outcomes=[same.outcome,second.outcome,sent.outcome,full.outcome,stub.calls,log(one),log(two)];
    e.data.tuning.proactive.hourlyCap=old;
    await reset();
    const quiet={enabled:true,start:'22:30',end:'07:15'},testDates=[];
    await prefs({quiet});
    for(const [h,m] of [[22,29],[22,30],[23,59],[0,0],[7,14],[7,15],[12,0]]) {
      time.setHours(h,m);
      const q=(await prefs()).quiet;
      const end=new Date(q.until);
      testDates.push([q.active,q.active?(end.getTime()-time.getTime())/60000:null]);
    }
    const bad=[];
    for (const patch of [{quiet:{...quiet,start:'22:61'}},{quiet:{...quiet,end:'22:30'}},
         {quiet:{...quiet,enabled:'false'}},{mode:'any'},{chars:[{id:one.id,cap:-1}]},
         {chars:[{id:one.id,allow:false},{id:one.id,allow:true}]}]) {
      bad.push((await request('/api/proactive',{mode:'none',...patch})).status);
    }
    const still=(await prefs()).mode;
    const q=await prefs({quiet:{enabled:true,start:'12:00',end:'15:01'}});
    const alternate=[q.quiet.active,(q.quiet.until-time.getTime())/60000];
    const test=provider();
    const start=messages(one).length;
    const scheduled=await p.zeA(e,one.id), promised=await p.ywPushDeliver(e,one.id);
    db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'");
    queue(one,'proactive',{},30*60000);
    queue(two,'reminder',{kind:'call',label:'讀書會'},20*60000);
    const kinds=p.ywPushPrepare(e,{hours:4}).items.map(m=>m.kind);
    queue(one,'greeting');
    await contactJobs.tick();
    const quietCounts=[scheduled,promised,test.calls,log(one),messages(one).length-start,kinds];
    await prefs({mode:'none'});
    queue(one,'reminder',{kind:'message',reason:'讀書會'});
    await contactJobs.tick();
    const planned=[test.calls,messages(one).length>start,log(one)];
    await reset();
    await prefs({chars:[{id:one.id,cap:0,allow:false}]});
    const zero=await prefs({chars:[{id:one.id,allow:true}]});
    const c=zero.chars.find(row=>row.id===one.id);
    return {outcomes,testDates,bad,still,alternate,quietCounts,planned,zero:[c.cap,c.remaining,c.nextAt]};
  });
  console.log('Hourly reservation, midnight, delayed push, explicit reminder',limits);
  assert.deepEqual(limits,{
    outcomes:['skipped','skipped','sent','skipped',1,1,0],
    testDates:[[false,null],[true,525],[true,436],[true,435],[true,1],[false,null],[false,null]],
    bad:[400,400,400,400,400,400],still:'all',alternate:[true,181],
    quietCounts:[false,false,0,0,0,['call']],planned:[1,true,0],zero:[0,0,null]
  });
  const reschedule=await page.evaluate(async()=>{
    const {e,db,p,one,prefs,messages,log,reset,provider,queue}=contactLab;
    const cases={};
    for(const type of ['greeting','festival','care','proactive','answered']) {
      await reset();
      const incoming=type==='answered';
      const mock=provider({hold:true,split:true}),before=messages(one).length;
      const id=queue(one,incoming?'proactive':type,{when:'morning',name:'春日',said:'在練習做麵包'});
      const run=contactJobs.tick();
      const seen=await Promise.race([mock.started.then(()=>true),run.then(()=>false)]);
      if(!seen)throw Error('Missing scheduled '+type+' '+JSON.stringify(db.get('SELECT status,last_error FROM jobs WHERE id=?',id)));
      const next=()=>db.all("SELECT id FROM jobs WHERE status='pending' AND type='proactive' AND character_id=?",one.id).map(x=>x.id);
      if(incoming)p.KeA(e,one.id);
      else {await prefs({mode:'none'});await prefs({mode:'all'});}
      const earlier=next();
      const cut=mock.signals[0]?.aborted;
      mock.release();
      await run;
      const after=next();
      cases[type]=[mock.calls,cut,messages(one).length-before,log(one),after.length,earlier.length===0 || earlier[0]===after[0]];
    }
    return cases;
  });
  console.log('Cancel, re-enable, preserve next contact',reschedule);
  for(const [name,row] of Object.entries(reschedule))assert.deepEqual(row,[1,true,0,0,1,true],name);

  const care=await page.evaluate(async()=>{
    const {e,one,p,messages,log,reset}=contactLab;
    await reset();
    const before=messages(one).length, rules=e.data.tuning.outreach.care, saved=rules.coldWords;
    rules.coldWords=['冷言測試'];
    let attempts=0;
    e.llm.get=()=>({name:'offline',model:'local',stream:async(q,write)=>{
      if (q.purpose!=='chat') return '';
      const line=++attempts===1?'冷言測試。':'烤好的麵包聞起來好香。';
      write?.(line);
      return line;
    }});
    try {
      const result=await p.DxA(e,one.id,{said:'在練習做麵包'},e.now().getTime());
      const rows=messages(one).slice(before);
      return [result,attempts,rows.length,rows.some(m=>m.content.includes('冷言測試')),log(one)];
    } finally {rules.coldWords=saved;}
  });
  console.log('Care rewording logs just the accepted result',care);
  assert.deepEqual(care,[true,2,1,false,1]);

  const ring=await page.evaluate(async()=>{
    const {e,db,p,one,two,prefs,messages,log,reset,provider,queue,time}=contactLab;
    const out={};
    for (const kind of ['off','scope','quiet','sleep','cap','other','missed','declined']) {
      await reset();
      const mock=provider(), n=messages(one).length;
      await prefs({chars:[{id:one.id,callOff:false}]});
      const invite=await p.Kf(e,one.id,{kind:'proactive',reason:'使用者點選'});
      const alarm=await p.Kf(e,one.id,{kind:'wake',reason:'使用者預約'});
      const auto=await p.Kf(e,one.id,{kind:'proactive',reason:'自發聯絡',autonomous:true,seed:'來電試驗'});
      if (!auto||!invite||!alarm) throw Error('Could not start ringing');
      if (kind==='off') await prefs({chars:[{id:one.id,callOff:true}]});
      if (kind==='scope') await prefs({mode:'none'});
      if (kind==='quiet') await prefs({quiet:{enabled:true,start:'13:00',end:'15:00'}});
      if (kind==='sleep') {time.setHours(23,0);await p.SAA(e,auto.id);}
      if (kind==='cap') await prefs({chars:[{id:one.id,cap:0}]});
      if (kind==='other') await prefs({chars:[{id:two.id,allow:false}]});
      if (kind==='missed') await p.SAA(e,auto.id);
      if (kind==='declined') await p.bAA(e,auto.id);
      const states=[auto,invite,alarm].map(x=>p.ou(e,x.id).status);
      if (states[0]==='ended') await p.SAA(e,auto.id);
      const pending=db.get("SELECT COUNT(*) n FROM jobs WHERE type='call_timeout' AND status='pending' AND payload=?",JSON.stringify({callId:auto.id})).n;
      out[kind]=[...states,log(one),mock.calls,messages(one).length-n,pending];
      db.run("DELETE FROM collection WHERE kind='call'");
    }
    await reset();
    const original=e.data.tuning.proactive.hourlyCap;
    e.data.tuning.proactive.hourlyCap=1;
    queue(one,'proactive',{},10*60000);
    queue(two,'proactive',{},30*60000);
    queue(two,'reminder',{kind:'call'},31*60000);
    queue(two,'proactive',{},70*60000);
    out.forecast=p.ywPushPrepare(e,{hours:4,max:10}).items.map(x=>[x.kind,(x.at-e.now().getTime())/60000]);
    e.data.tuning.proactive.hourlyCap=original;
    return out;
  });
  console.log('Automatic vs. invited calls',ring);
  for(const key of ['off','scope','quiet','sleep','cap'])
    assert.deepEqual(ring[key],['ended','ringing','ringing',1,0,0,0],key);
  assert.deepEqual(ring.other,['ringing','ringing','ringing',1,0,0,1]);
  for(const key of ['missed','declined'])assert.deepEqual(ring[key],[key,'ringing','ringing',1,0,1,1]);
  assert.deepEqual(ring.forecast,[['message',10],['call',31],['message',70]]);

  const sleeping=await page.evaluate(async()=>{
    const {e,db,p,one,prefs,queue,reset,time,provider,messages,log}=contactLab;
    const result={}, original=p.zA(db,one.id).data.growth;
    // Same fixture as the scheduler test. Ensure the daytime control can actually run.
    p.sc(e,one.id,{data:{growth:{...original,enabled:false}}});
    if (!p.rp(e,one.id)) throw Error('Inactive hint fixture');
    for(const key of ['start','midnight','beforeWake','awake','exception','global','reminder']){
      await reset();
      const except=key==='exception'||key==='global';
      p.sc(e,one.id,{data:{quietOff:except,proactiveCallOff:false}});
      if (key==='global') await prefs({quiet:{enabled:true,start:'00:00',end:'06:00'}});
      time.setHours(...({start:[23,0],beforeWake:[7,59],awake:[8,0]}[key]||[1,0]));
      const n=messages(one).length, mock=provider();
      const job=key==='reminder'
        ? queue(one,'reminder',{kind:'message',reason:'讀書會'})
        : queue(one,'gift_hint',{itemId:e.data.mall.items[0].id});
      await contactJobs.tick();
      if(db.get('SELECT status FROM jobs WHERE id=?',job)?.status!=='done')throw Error('missing '+key);
      result[key]=[mock.calls,messages(one).length>n,log(one)];
      if(key==='midnight'){
        const autonomous=await p.Kf(e,one.id,{kind:'proactive',reason:'自發聯絡',autonomous:true});
        const alarm=await p.Kf(e,one.id,{kind:'wake',reason:'事先預約'});
        result.ringing=[!!autonomous,alarm?.status,log(one)];
        db.run("DELETE FROM collection WHERE kind='call'");
      }
    }
    p.sc(e,one.id,{data:{growth:original,quietOff:false}});
    return result;
  });
  console.log('Sleep hours, scheduled hints, explicit reminders and calls',sleeping);
  for(const key of ['start','midnight','beforeWake','global']) assert.deepEqual(sleeping[key],[0,false,0],key);
  for(const key of ['awake','exception']) assert.deepEqual(sleeping[key],[1,true,1],key);
  assert.deepEqual(sleeping.reminder,[1,true,0]);
  assert.deepEqual(sleeping.ringing,[false,'ringing',0]);

  const sensing=await page.evaluate(async()=>{
    const {e,db,p,one,two,prefs,log,messages,queue,reset}=contactLab;
    const P=window.YWPercept, results={};
    for (const key of ['source','who','master','wipe','device','role','answer','granted']) {
      await reset(); P.wipe();
      const before=messages(one).length;
      P.configure({on:true,quiet:false,who:[one.id],src:{steps:{on:true,wake:true}}});
      P.report({source:'steps',value:{today:21400}});
      const w=P.take();
      if (!w) throw Error('missing fixture wake');
      const seen=Promise.withResolvers(), gate=Promise.withResolvers();
      const events=[];
      let signal, leaked=false;
      e.llm.get=()=>({name:'offline',model:'local',stream:async(q,write)=>{
        if(q.tag!=='percept' && q.purpose!=='chat') return '';
        leaked ||= JSON.stringify(q).includes('過時私人事件');
        const phase=q.tag==='percept'?'plan':'chat';
        events.push(phase);
        if (phase===(key==='answer'?'chat':'plan')) {
          signal=q.signal;seen.resolve(true); await gate.promise;
        }
        if (phase==='plan') return key==='answer' || key==='granted'?'{"do":"speak"}':'{"do":"look","look":["steps"]}';
        write?.('午後的陽光很好。');
        return '午後的陽光很好。';
      }});
      const jobId=queue(one,'percept',{wakeId:w.id,note:'過時私人事件',events:[{text:'過時私人事件'}]});
      const run=contactJobs.tick();
      if (!await Promise.race([seen.promise,run.then(()=>false)]))
        throw Error('Missing sensing call '+key+' '+JSON.stringify(db.get('SELECT status,last_error FROM jobs WHERE id=?',jobId)));
      if (key==='source' || key==='answer') P.configure({src:{steps:{on:false}}});
      if (key==='who') P.configure({who:[two.id]});
      if (key==='master') P.configure({on:false});
      if (key==='wipe') P.wipe();
      if (key==='role') await prefs({mode:'none'});
      if (key==='device') YWDevice.privacy.pauseAll(true);
      const cut=!!signal?.aborted;
      gate.resolve();
      await run;
      results[key]=[cut,events,leaked,P.status().reads.length,messages(one).length-before,log(one)];
      if (key==='device') YWDevice.privacy.pauseAll(false);
    }
    P.wipe();
    return results;
  });
  console.log('Real sensing scheduler',sensing);
  for(const [key,v] of Object.entries(sensing)){
    const phases=['answer','granted'].includes(key)?['plan','chat']:['plan'];
    assert.deepEqual(v,[key!=='granted',phases,false,0,Number(key==='granted'),Number(key==='granted')],key);
  }
  const background=await page.evaluate(async()=>{
    const {e,db,p,one,two,prefs,queue,reset}=contactLab;
    const post='social-owner',comment='user-reply',note='user-note';
    const jobs={
      char_comment:{postId:post},npc_comment:{postId:post,name:'書店朋友'},char_post:{},home_note:{},
      reply:{postId:post,replyTo:comment},home_reply:{noteId:note},
    };
    function prepare(){
      db.run("DELETE FROM comments WHERE post_id=?",post);
      db.run("DELETE FROM posts WHERE author_id=?",one.id);
      db.run("DELETE FROM collection WHERE kind='home_note'");
      db.run("INSERT INTO posts(id,author_type,author_id,content,created_at) VALUES(?,'character',?,'河邊的花開了',?)",post,one.id,e.now().getTime()-864e5);
      db.run("INSERT INTO comments VALUES(?,?,'user','user','好漂亮',NULL,?)",comment,post,e.now().getTime()-1000);
      db.run("INSERT INTO collection(kind,id,data,created_at) VALUES('home_note',?,?,?)",note,
        JSON.stringify({id:note,characterId:one.id,from:'user',text:'在書店看到新書',at:e.now().getTime()-1000}),e.now().getTime()-1000);
      p.sc(e,one.id,{data:{circle:[{name:'書店朋友',role:'朋友'}]}});
    }
    function count(){
      return db.get(`SELECT (SELECT COUNT(*) FROM comments WHERE post_id=? AND author_type<>'user')+
        (SELECT COUNT(*) FROM posts WHERE id<>? AND author_id=?)+
        (SELECT COUNT(*) FROM collection WHERE kind='home_note' AND id<>?) AS n`,post,post,one.id,note).n;
    }
    const result={};
    for (const label of ['char_comment','npc_comment','char_post','home_note','reply','home_reply','deleted','friendRemoved','blocked','other']) {
      await reset();
      prepare();
      const type=({deleted:'reply',blocked:'home_reply',friendRemoved:'npc_comment',other:'char_comment'})[label]||label;
      const gate=Promise.withResolvers(),started=Promise.withResolvers(),signals=[];
      e.llm.get=()=>({name:'offline',stream:async(input)=>{
        if(!['post','homenote','comment','netizen'].includes(input.mock?.kind))return '';
        signals.push(input.signal);
        started.resolve(true);
        await gate.promise;
        return '圖書館旁的花也開了。';
      }});
      const id=queue(one,type==='reply'?'char_comment':type,jobs[type]);
      const job=contactJobs.tick();
      if (!await Promise.race([started.promise,job.then(()=>false)]))
        throw Error('missing '+label+' '+JSON.stringify(db.get('SELECT status,last_error FROM jobs WHERE id=?',id)));
      if(label==='deleted')db.run("DELETE FROM comments WHERE id=?",comment);
      else if(label==='friendRemoved')p.sc(e,one.id,{data:{circle:[]}});
      else if(label==='blocked')p.sc(e,one.id,{data:{blocked:{at:e.now().getTime()}}});
      else if(label==='other')p.sc(e,two.id,{data:{proactiveOff:true}});
      else {
        await prefs({mode:'none'});
        await prefs({mode:'all'});
      }
      gate.resolve();
      await job;
      result[label]=[signals.length,signals[0]?.aborted,count()];
    }
    await reset();
    prepare();
    await prefs({mode:'none'});
    let calls=0;
    e.llm.get=()=>({name:'offline',stream:async()=>{calls++;return '不應使用';}});
    queue(one,'char_comment',{replyTo:comment,postId:'different'});
    queue(two,'home_reply',{noteId:note});
    queue(one,'home_reply',{noteId:'missing'});
    await contactJobs.tick();
    result.orphan=[calls,count()];
    return result;
  });
  console.log('Automatic posts, comments and notes',background);
  for(const type of ['char_comment','npc_comment','char_post','home_note','blocked','friendRemoved','deleted'])
    assert.deepEqual(background[type],[1,true,0],type);
  for(const type of ['reply','home_reply','other']) assert.deepEqual(background[type],[1,false,1],type);
  assert.deepEqual(background.orphan,[0,0]);
  // Rendering the inbox must not spend a role's contact allowance.
  // Recheck the user's latest settings on the action route, including the
  // race where a preceding relationship read was still allowed.
  const offers=await page.evaluate(async()=>{
    const {e,db,p,request,one,two,prefs,messages,reset,provider,time,log}=contactLab;
    const post=(actor=one.id)=>request('/api/conversations/'+one.conv+'/action',
      {type:'bond_invite',title:'搭檔',actor},'POST');
    const lookup=async()=> (await request('/api/characters/'+one.id+'/relationship?invite=1')).data.canInvite;
    const result={};
    const restrictions={
      global:()=>prefs({mode:'none'}),
      character:()=>prefs({chars:[{id:one.id,allow:false}]}),
      quota:()=>prefs({chars:[{id:one.id,cap:0}]}),
      quiet:()=>prefs({quiet:{enabled:true,start:'13:00',end:'15:00'}}),
      sleeping:()=>time.setHours(23,35),
      privacy:()=>request('/api/characters/'+one.id+'/rel',{restrict:{proactive:false}},'POST'),
      privateChat:()=>request('/api/characters/'+one.id+'/rel',{restrict:{dm:false}},'POST'),
      blocked:()=>p.sc(e,one.id,{data:{blocked:{at:e.now().getTime()}}}),
      gap:()=>db.run("INSERT INTO jobs(id,type,character_id,status,run_at,created_at,payload) VALUES('bond-check', 'proactive_log',?,'done',?,?,'{}')",
        one.id,time.getTime(),time.getTime()),
      wrongActor:()=>{}
    };
    for (const [key,restrict] of Object.entries(restrictions)) {
      await reset();
      const allowed=await lookup(),mock=provider(),before=messages(one).length;
      await restrict();
      const res=await post(key==='wrongActor'?two.id:one.id);
      result[key]=[allowed,res.status,res.data.delivered,mock.calls,messages(one).length-before];
    }
    await reset();
    const mock=provider({hold:true});
    const before=messages(one).length;
    const first=await post();
    const started=await Promise.race([mock.started.then(()=>true),new Promise(r=>setTimeout(()=>r(false),3000))]);
    const duplicate=await post();
    await prefs({mode:'none'});
    const cancelled=mock.signals[0]?.aborted;
    mock.release();
    for (let n=0;n<70 && log(one)<1;n++) await new Promise(ok=>setTimeout(ok,10));
    await prefs({mode:'all'});
    time.setHours(17,0);
    const reopened=await post();
    result.authorized=[first.data.delivered,started,duplicate.data.delivered,cancelled,
      mock.calls,log(one),messages(one).length-before,reopened.data.delivered];
    return result;
  });
  console.log('Invitation permission and delivery',offers);
  for (const [k,v] of Object.entries(offers)) {
    const expected=k==='authorized'?[true,true,false,true,1,1,1,false]:[true,200,false,0,0];
    assert.deepEqual(v,expected,k);
  }
  assert.deepEqual(errors,[]);
} finally {await browser.close();srv.close();}
