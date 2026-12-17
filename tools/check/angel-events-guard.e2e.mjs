// Real app transaction and scheduler, driven manually for a deterministic crash between writes.
import {readFileSync} from 'node:fs';
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
const src=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const scheduler='e.scheduler.start(5e3)';
assert.equal(src.split(scheduler).length,2);
const code=src.replace(scheduler,"(window.visitLab={ywSoulPulse,ywSoulStep,ywSoulQueues,sc,ywAnD})");
await withAngel(async page=>{
  const result=await page.evaluate(async()=>{
    const H=36e5, app=YWVecMemApp, db=app.db, test=visitLab, a=YWAngel, T=sim.now;
    db.tx(()=>{
      for(const id of ['speaker','reader','disabled','held','future','earlier'])angelAdd(id,{likes:['閱讀']});
      // Give tomorrow its own explicit commitments: one person is free and one has a shift.
      db.run("INSERT INTO daily(date,kind,ref,data) SELECT date(date,'+1 day'),kind,ref,data FROM daily WHERE kind='schedule' AND ref IN ('future','earlier')");
      db.run("INSERT INTO daily(date,kind,ref,data) SELECT date(date,'+1 day'),kind,ref,? FROM daily WHERE kind='schedule' AND ref='speaker'",
        JSON.stringify([{time:'07:00',activity:'起床'},{time:'09:00',activity:'工作',busy:true},{time:'20:00',activity:'休息'}]));
      angelAdd('optout',{autoOff:{share:true}});
      angelAdd('stopped',{proactiveOff:true});
    });
    for(const id of ['speaker','reader','disabled','held','future','earlier'])await api('characters/'+id+'/state');
    await api('an/tick',{syncOnly:true,sync:true});
    await api('an/cfg',{ai:false,freq:'normal',participate:true});
    const make=async(name,members,startsAt,durationMin=90)=>{
      const c=await api('an/community',{name,topic:'閱讀',members});
      return (await api('an/post',{event:true,community:c.id,vis:'public',title:name,text:'一起看書',startsAt,durationMin})).event;
    };
    const id=await make('本週讀書會',['speaker','reader','disabled','held','optout','stopped'],T+H/2);
    const later=await make('明日讀書會',['future','speaker'],T+25*H);
    const short=await make('短篇讀書會',['earlier'],T+25*H,60);
    const answers=ev=>db.all("SELECT account FROM an_rsvp WHERE event=? AND gen='sys' AND state='yes' ORDER BY account",ev).map(a=>a.account);
    const initial=answers(id),before=answers(later);
    const read=id=>db.get('SELECT data FROM inner_state WHERE character_id=?',id).data;
    const save=(id,doc)=>db.run('UPDATE inner_state SET data=? WHERE character_id=?',JSON.stringify(doc),id);
    const held=JSON.parse(read('held'));held.life.hold={action:'rest',until:T+3*H};
    save('held',held);
    test.sc(app,'disabled',{data:{autoOff:{share:true}}});
    sim.now+=H;
    const step=id=>test.ywSoulStep(app,id,sim.now);
    const records=()=>db.all("SELECT account,peer FROM an_visits ORDER BY account");
    const log=()=>db.get("SELECT COUNT(*) n FROM an_log WHERE act='event_meet'").n;
    for(const id of ['speaker','disabled','held','optout','stopped'])step(id);
    const original=read('reader'),saved=db.run;
    let failed=false;
    db.run=function(sql,...args) {
      if(sql.startsWith('INSERT INTO inner_state') && args[0]==='reader')throw Error('simulated-inner-state-fault');
      return saved.call(db,sql,...args);
    };
    try{step('reader');}catch(err){if(err.message!=='simulated-inner-state-fault')throw err;failed=true;}
    finally{db.run=saved;}
    const partial={records:records(),log:log(),same:read('reader')===original,failed};
    step('reader');
    const again=step('reader'),ctx=test.ywAnD(app),chat=who=>a.ctxFor(db,who,sim.now,ctx);
    const accepted=chat('reader'),other=chat('future'),joined=records(),trace=JSON.parse(read('reader')).life.trail;
    const matches=log();
    test.sc(app,'reader',{data:{autoOff:{share:true}}});
    const revoked=chat('reader');
    // No social tab has been opened. Advance to the 24-hour boundary and finish one local scan.
    for(let i=0;i<15 && !answers(later).length;i++)await test.ywSoulPulse(app);
    const background=answers(later),ended=answers(short),declined=db.get("SELECT state FROM an_rsvp WHERE account='speaker' AND event=?",later)?.state;
    await api('an/cfg',{participate:false});
    sim.now+=25*H;
    step('future'); step('earlier');
    const missed=records();
    await api('an/cfg',{participate:true});
    sim.now+=H;
    step('future');step('earlier');
    const reopened=db.all("SELECT account,(arrived_at-?)/60000 AS start,(until_at-?)/60000 AS end FROM an_visits WHERE account IN ('future','earlier')",T,T);
    return {reopened,ended,initial,before,declined,partial,joined,matches,again,background,accepted,other,revoked,trace,missed,restored:records(),calls:sim.calls};
  });
  assert.deepEqual(result.initial,['disabled','held','reader','speaker']);
  assert.deepEqual(result.before,[]);
  assert.deepEqual(result.partial,{records:[{account:'speaker',peer:null}],log:0,same:true,failed:true});
  assert.deepEqual(result.joined,[{account:'reader',peer:'speaker'},{account:'speaker',peer:'reader'}]);
  assert.equal(result.matches,2);
  assert.equal(result.again,false);
  assert.deepEqual(result.background,['future']);
  assert.equal(result.declined,'no');
  assert.deepEqual(result.missed,result.joined);
  assert.deepEqual(result.ended,['earlier']);
  assert.deepEqual(result.reopened,[{account:'future',start:26*60,end:26*60+30}]);
  assert.deepEqual(result.restored,[{account:'future',peer:null},...result.joined]);
  assert.equal(result.trace.filter(x=>x.reason==='event').length,1);
  assert.match(result.accepted,/你參加了：社團活動「本週讀書會」/);
  assert.doesNotMatch(result.other,/本週讀書會/);
  assert.doesNotMatch(result.revoked,/你參加了/);
  assert.doesNotMatch(JSON.stringify(result),/PRIVATE_/);
  assert.equal(result.calls,0);
  console.log('PASS atomic failure/retry, 2 participant histories, hold, disabled, pending invitation, app active with no social tab, no replay or model');
},undefined,async p=>p.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body:code})));
