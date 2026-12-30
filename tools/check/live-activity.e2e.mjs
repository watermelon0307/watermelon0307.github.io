// Real SQLite, role calendar and planner, deterministic local model boundary.
// A live turn must never wait on another provider request.
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {withAngel} from './angel-fixture.mjs';

const source=readFileSync(new URL('../../index.app.js',import.meta.url),'utf8');
const marker='e.scheduler.start(5e3)';
assert.equal(source.split(marker).length,2);
const body=source.replace(marker,'window.activityTest={Cc,Wo,zA,ywWeekKey,ywOncePrefix,ywScheduleDay,PeA,ywHushRoom,Vi}');
await withAngel(async page=>{
  const result=await page.evaluate(async()=>{
    const e=YWVecMemApp,{db}=e;
    const {Cc,Wo,zA,ywWeekKey,ywOncePrefix,ywScheduleDay,PeA,ywHushRoom,Vi}=activityTest;
    // Friday 10am for the role, still Thursday on the device.
    const day='2027-01-01',zone='Asia/Taipei',id='reader';
    sim.now=Date.parse(day+'T02:00:00Z');
    const routine={wake:'07:00',work:'08:30',lunch:'12:30',off:'17:30',sleep:'22:30'};
    const work={kind:'work',...routine},study={kind:'study',...routine};
    angelAdd(id,{timezone:zone,routine});
    angelAdd('other',{timezone:zone});
    angelAdd('locked',{timezone:zone,growth:{enabled:true,startRelation:'stranger'}});
    const put=(ref,text)=>db.run("INSERT OR REPLACE INTO daily(date,kind,ref,data) VALUES(?,'schedule',?,?)",day,ref,text);
    for(const role of ['other','locked'])put(role,JSON.stringify([{time:'00:00',activity:'PRIVATE_'+role}]));
    const role=zA(db,id);
    const base={v:1,rev:'r1',born:role.createdAt};
    const read=()=>Cc(e,id,true);
    const samples=[await read()];
    db.setSetting(ywWeekKey(id),{...base,slots:[null,null,null,null,null,work,null]});
    samples.push(await read());
    db.setSetting(ywOncePrefix(id)+day,{...base,rule:study});
    const count=()=>db.get('SELECT total_changes() n').n;
    const first=count();
    const overnight=await read();
    const locked=await Cc(e,'locked',true);
    const changes=count()-first;
    const stored=JSON.stringify([{time:'00:00',activity:'整理樂譜',place:'閱覽室',inner:'PRIVATE_NOTES',mood:'PRIVATE_MOOD'}]);
    put(id,stored);
    samples.push(await read());
    put(id,'{invalid');
    samples.push(await read());
    const preserved=db.get("SELECT data FROM daily WHERE ref=? AND date=? AND kind='schedule'",id,day).data;
    // The owner starts a manual job. Reading an activity while it is in
    // flight must not join it, cancel it or fabricate a finished result.
    db.run("DELETE FROM daily WHERE kind='schedule' AND ref='other' AND date=?",day);
    let release,started,signal;
    const gate=new Promise(resolve=>{release=resolve;});
    const begin=new Promise(resolve=>{started=resolve;});
    e.llm.get=()=>({name:'local-test',stream:async input=>{
      ++sim.calls;
      signal=input.signal;
      started();
      await gate;
      return JSON.stringify(['00:00','08:00','19:00'].map(time=>({
        time,activity:'裝訂手稿',place:'畫室',inner:'PRIVATE_DRAFT'
      })));
    }});
    const job=Wo(e,'other',ywScheduleDay(day),{regen:true});
    await Promise.race([begin,job]);
    let idTimer;
    const pending=await Promise.race([Cc(e,'other',true),
      new Promise(resolve=>{idTimer=setTimeout(()=>resolve('BLOCKED'),1500);})]);
    clearTimeout(idTimer);
    release();
    await job;
    const current=await Cc(e,'other',true);
    const conversation='activity_isolated';
    db.run("INSERT INTO conversations(id,type,members,settings,created_at) VALUES(?,'direct',?,?,?)",
      conversation,JSON.stringify(['other']),JSON.stringify({quiet:true,noRecall:true}),sim.now);
    const seeds=await PeA(e,'other',{});
    const hush=[{quiet:true},{noRecall:true},{branchOf:'main',quiet:true},{}]
      .map(settings=>ywHushRoom({type:'direct',settings}));
    Vi.afterTurn(e,conversation,'other');
    return {samples,overnight,locked,changes,preserved,pending,current,cancelled:signal?.aborted,calls:sim.calls,
      seeds:seeds.map(item=>item.kind),hush};
  });
  console.log('Live turn and calendar',result);
  assert.match(result.samples[0],/作息/);
  assert.deepEqual(result.samples.slice(1),['開始工作','整理樂譜（閱覽室）',null]);
  assert.equal(result.overnight,'上課');
  assert.equal(result.locked,null);
  assert.equal(result.changes,0);
  assert.equal(result.preserved,'{invalid');
  assert.equal(result.pending,null);
  assert.equal(result.current,'裝訂手稿（畫室）');
  assert.equal(result.cancelled,false);
  assert.equal(result.calls,1);
  assert.deepEqual(result.seeds,['timeOfDay']);
  assert.deepEqual(result.hush,[true,true,true,false]);
},undefined,page=>page.route('**/index.app.js*',r=>r.fulfill({contentType:'text/javascript',body})),
{timezoneId:'America/Los_Angeles'});
