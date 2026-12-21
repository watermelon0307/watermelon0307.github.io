// Real local API adapter and SQLite. No remote accounts or models.
import assert from 'node:assert/strict';
import {withAngel} from './angel-fixture.mjs';
await withAngel(async page=>{
  const report=await page.evaluate(async()=>{
    const app=YWVecMemApp,{db}=app;
    const first=sim.now+30*60000;
    const actors=Array.from({length:12},(_,i)=>'slot_person_'+i);
    db.tx(()=>{
      for(const [i,id] of actors.entries()){
        angelAdd(id,{timezone:i%2?'UTC':'Africa/Abidjan',likes:['閱讀']},'讀書');
      }
      db.run("UPDATE jobs SET status='cancelled' WHERE status='pending'");
    });
    await api('an/tick',{sync:true,syncOnly:true});
    await api('an/cfg',{freq:'normal',ai:false,participate:true,quiet:{on:false}});
    const club=await api('an/community',{name:'十二人社',topic:'閱讀',members:actors});
    const path='/api/an/community/'+encodeURIComponent(club.id)+'/slots';
    async function compare(body={durationMin:120}) {
      const response=await fetch(path,{method:'POST',body:JSON.stringify(body),headers:{'Content-Type':'application/json'}});
      const r=await response.json();
      if(/PRIVATE|slot_person|timezone|讀書|twelve|Abidjan|渡口|username|location|手機/.test(JSON.stringify(r)))throw Error('privacy');
      return {...r,status:response.status};
    }
    const before=db.all("SELECT date,ref,data FROM daily WHERE kind='schedule'");
    const pending=await compare(),times=[];
    let best;
    for(let i=0;i<5;i++){
      const t=performance.now();
      best=await compare();
      times.push(Math.round(performance.now()-t));
    }
    const after=db.all("SELECT date,ref,data FROM daily WHERE kind='schedule'");
    const malformed=await compare({durationMin:83});
    const values=async()=>{const v=await compare();return [v.status,v.slots?.[0]?.available??null,v.slots?.[0]?.estimated??null];};
    for(const id of actors.slice(2))db.run("UPDATE characters SET data=json_set(data,'$.rel.hidden',json('true')) WHERE id=?",id);
    const hidden=await values();
    // Busy status in a different timezone must refer to the same instant.
    // The local fixture runs in UTC. Tokyo is 23:30 when our first slot begins.
    const custom=(who,data)=>db.run("UPDATE characters SET data=json_patch(data,?) WHERE id=?",JSON.stringify(data),who);
    custom(actors[0],{timezone:'Asia/Tokyo',routine:null});
    const shifted=await compare();
    custom(actors[0],{timezone:'UTC',activeness:0});
    const still=await values();
    custom(actors[0],{activeness:90,proactiveDailyCap:0});
    const limit=await values();
    custom(actors[0],{proactiveDailyCap:2,timezone:'Bad/Timezone'});
    const invalidZone=await values();
    custom(actors[0],{timezone:'UTC',rel:{restrict:{group:false}}});
    const refused=await values();
    custom(actors[0],{rel:{restrict:{group:true}}});
    db.run("UPDATE daily SET data='[5]' WHERE kind='schedule' AND ref=?",actors[1]);
    const broken=await compare();
    db.run("DELETE FROM daily WHERE kind='schedule'");
    const empty=await values();
    const remain=db.get("SELECT COUNT(*) AS n FROM daily WHERE kind='schedule'").n;
    await api('an/cfg',{participate:false});
    const off=await values();
    const posted=db.get("SELECT COUNT(*) AS n FROM an_events WHERE community=?",club.id).n;
    return {median:times.sort((x,y)=>x-y)[2],times,n:before.length,unchanged:JSON.stringify(after)===JSON.stringify(before),
      ready:pending.status,best:best.slots?.[0]?.available,malformed:malformed.status,hidden,still,limit,invalidZone,refused,off,empty,
      shifted:shifted.slots?.every(s=>s.startsAt>first),broken:broken.slots?.every(s=>s.startsAt>first),
      remain,posted,calls:sim.calls,offset:new Date().getTimezoneOffset()};
  });
  console.log(JSON.stringify(report));
  assert.equal(report.offset,0);
  assert.equal(report.n,12);
  assert(report.unchanged);
  assert.equal(report.ready,200);
  assert.equal(report.best,12);
  assert.equal(report.malformed,400);
  assert.deepEqual(report.hidden,[200,2,false]);
  for(const k of ['still','limit','invalidZone','refused','off'])assert.deepEqual(report[k],[403,null,null],k);
  assert(report.shifted&&report.broken);
  assert.deepEqual(report.empty,[200,2,true]);
  assert.deepEqual([report.remain,report.calls,report.posted],[0,0,0]);
},undefined,undefined,{timezoneId:'UTC'});
